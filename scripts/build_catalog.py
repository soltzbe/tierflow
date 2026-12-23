#!/usr/bin/env python3
"""Build a curated, static TierMaker template catalog from public category pages.

This crawler only reads public pages, follows their pagination links, and writes
metadata. It does not download template images or bypass access controls.
"""
from __future__ import annotations

import html
import json
from difflib import SequenceMatcher
import re
import time
import unicodedata
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

BASE = "https://tiermaker.com"
OUT = Path("catalog.json")
MAX_CATEGORIES = 65
MAX_PAGES_PER_CATEGORY = 3
MIN_CRAWL_COUNT = 15
MAX_CRAWL_COUNT = 3000
DELAY_SECONDS = 0.45

# Categories that are clearly outside the requested general-interest scope.
BLOCKED_CATEGORY = re.compile(
    r"\b(anime|manga|waifu|waifus|hentai|ecchi|nsfw|adult)\b", re.I
)
BLOCKED_TITLE = re.compile(
    r"\b(anime|manga|waifu|waifus|hentai|ecchi|nsfw|nude|nudes|"
    r"porn|xxx|r34|rule\s*34|lewd|fetish|sex(?:ual)?|"
    r"my\s+hero\s+academia|genshin|hon[k]?ai|naruto|one\s+piece|"
    r"dragon\s+ball|demon\s+slayer|jujutsu\s+kaisen|"
    r"attack\s+on\s+titan|bleach|pokemon\s+waifu)\b", re.I
)
NON_ENGLISH_CATEGORY = re.compile(
    r"\b(brasil|espa[nñ]a|france|germany|japan|russia|mexico|"
    r"argentina|chile|india|philippines|saudi arabia)\b", re.I
)
NON_LATIN = re.compile(r"[^\x00-\x7f\u00a0-\u024f]")
COUNT_PREFIX = re.compile(r"^\s*([\d,]+)\s+(.+?)\s*$")

# Only include categories likely to yield broadly useful English lists.
PREFERRED = {
    "movies", "tv", "tv-and-movies", "food-and-drink", "fast-food",
    "video-games", "sports", "music", "animals", "books", "cartoons",
    "cars-and-racing", "celebrities", "characters", "disney", "marvel",
    "nfl", "nba", "football-soccer", "technology", "history", "nature",
    "brands", "board-games", "dinosaurs", "horror", "pixar",
    "super-smash-bros", "star-wars", "harry-potter", "youtube-and-streaming",
    "memes", "fashion", "products", "theme-parks-rides", "wrestling",
}

def fetch(url: str) -> str:
    req = Request(url, headers={
        "User-Agent": "TierFlowCatalogBot/1.0 (+https://github.com/soltzbe/tierflow)",
        "Accept": "text/html,application/xhtml+xml",
    })
    with urlopen(req, timeout=25) as response:
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status} for {url}")
        return response.read().decode("utf-8", "replace")

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.current = None
        self.capture = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and attrs.get("href"):
            href = urljoin(BASE, attrs["href"])
            self.current = {"url": href, "text": "", "image": ""}
            self.capture = True
        elif tag == "img" and self.current and not self.current["image"]:
            self.current["image"] = attrs.get("data-src") or attrs.get("src") or attrs.get("data-original") or ""

    def handle_data(self, data):
        if self.capture and self.current is not None:
            self.current["text"] += data

    def handle_endtag(self, tag):
        if tag == "a" and self.current is not None:
            self.current["text"] = re.sub(r"\s+", " ", self.current["text"]).strip()
            self.links.append(self.current)
            self.current = None
            self.capture = False

def clean_title(text: str) -> tuple[int | None, str]:
    text = html.unescape(text).strip()
    match = COUNT_PREFIX.match(text)
    if not match:
        return None, text
    return int(match.group(1).replace(",", "")), match.group(2).strip()

def category_links(page: str):
    parser = PageParser()
    parser.feed(page)
    found = {}
    for link in parser.links:
        path = urlparse(link["url"]).path.strip("/")
        if not path.startswith("categories/") or path == "categories":
            continue
        slug = path.split("/")[-1]
        label = link["text"]
        if not label or BLOCKED_CATEGORY.search(label) or BLOCKED_CATEGORY.search(slug):
            continue
        if NON_ENGLISH_CATEGORY.search(label) or NON_ENGLISH_CATEGORY.search(slug):
            continue
        found[slug] = label
    return found

NON_ENGLISH_MARKERS = re.compile(
    r"\\b(de|del|los|las|una|para|con|que|por|pel[ií]culas|juegos|"
    r"personajes|filmes|tierliste|alle|der|die|das|und|mit|für|"
    r"des|les|une|avec|dans|pour|sur|et)\\b", re.I
)

def is_english_title(title: str) -> bool:
    if NON_LATIN.search(title) or NON_ENGLISH_MARKERS.search(title):
        return False
    # A lightweight title-level heuristic; category language filtering is also
    # applied. Ambiguous proper names are retained rather than guessed at.
    words = re.findall(r"[A-Za-z]+", title)
    return bool(words) and sum(len(w) for w in words) / max(1, len(title)) > 0.35

def add_without_duplicate(templates: dict, item: dict):
    key = re.sub(r"[^a-z0-9]+", " ", item["title"].casefold()).strip()
    if not key:
        return
    # Exact normalized titles and very close title variants are grouped.
    duplicate_key = None
    for existing_key, existing in templates.items():
        if key == existing_key or (
            key[:5] == existing_key[:5]
            and SequenceMatcher(None, key, existing_key).ratio() >= 0.92
        ):
            duplicate_key = existing_key
            break
    if duplicate_key is None or item["itemCount"] > templates[duplicate_key]["itemCount"]:
        if duplicate_key is not None:
            del templates[duplicate_key]
        templates[key] = item

def main():
    categories_html = fetch(BASE + "/categories/")
    categories = category_links(categories_html)
    selected = sorted(
        categories.items(),
        key=lambda pair: (pair[0] not in PREFERRED, pair[1].casefold())
    )[:MAX_CATEGORIES]

    templates = {}
    failed = []
    for slug, category_name in selected:
        page_url = f"{BASE}/categories/{slug}"
        for page_no in range(MAX_PAGES_PER_CATEGORY):
            url = page_url if page_no == 0 else f"{page_url}?page={page_no + 2}"
            try:
                source = fetch(url)
            except Exception as exc:
                failed.append(f"{url}: {exc}")
                break
            parser = PageParser()
            parser.feed(source)
            page_items = 0
            for link in parser.links:
                path = urlparse(link["url"]).path
                if not path.startswith("/create/"):
                    continue
                count, title = clean_title(link["text"])
                if count is None or not (MIN_CRAWL_COUNT <= count <= MAX_CRAWL_COUNT):
                    continue
                if not title or BLOCKED_TITLE.search(title) or not is_english_title(title):
                    continue
                canonical = urljoin(BASE, path.rstrip("/"))
                item = {
                    "title": title,
                    "url": canonical,
                    "itemCount": count,
                    "category": category_name,
                    "thumbnail": urljoin(BASE, link["image"]) if link["image"] else "",
                    "score": count,
                }
                # Keep the version with the most items when names collide.
                add_without_duplicate(templates, item)
                page_items += 1
            # Category pages usually show a finite first page; stop if no further
            # template links were discovered instead of probing arbitrary URLs.
            if page_items == 0:
                break
            time.sleep(DELAY_SECONDS)

    result = {
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "source": "TierMaker public category pages",
        "templateCount": len(templates),
        "templates": sorted(templates.values(), key=lambda item: (-item["score"], item["title"].casefold())),
        "crawlWarnings": failed[:20],
    }
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(templates)} templates from {len(selected)} categories.")
    if failed:
        print(f"{len(failed)} category fetch warnings.")

if __name__ == "__main__":
    main()
