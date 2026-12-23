// Shared discovery rules: no network requests or persistent clipboard storage.
(function(root) {
  'use strict';
  const BASE = 'https://tiermaker.com';
  const blocked = /\b(anime|manga|waifus?|hentai|ecchi|nsfw|nudes?|porn|xxx|r34|rule\s*34|lewd|fetish|sex(?:ual)?|adult|genshin|hon[k]?ai|naruto|one\s+piece|dragon\s+ball|demon\s+slayer|jujutsu\s+kaisen|attack\s+on\s+titan|bleach|goyslop)\b/i;
  const foreign = /\b(pel[ií]culas|juegos|personajes|filmes|tierliste|los|las|una|del|und|mit|für|avec|dans)\b/i;
  const titleKey = title => title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/\btier\s*list\b/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  function templateUrl(value) {
    try {
      const url = new URL(value, BASE);
      if (!['https:','http:'].includes(url.protocol) || !['tiermaker.com','www.tiermaker.com'].includes(url.hostname) ||
          url.port || url.username || url.password || !/^\/create\/[^/]+-\d+\/?$/.test(url.pathname)) return null;
      return BASE + url.pathname.replace(/\/$/,'');
    } catch { return null; }
  }
  function cleanItem(raw) {
    if (!raw || typeof raw.title !== 'string') return null;
    const title = raw.title.replace(/\s+/g,' ').trim();
    const category = typeof raw.category === 'string' ? raw.category.trim() : 'Search results';
    const url = templateUrl(raw.url);
    const itemCount = Number(raw.itemCount);
    if (!url || !title || !Number.isInteger(itemCount) || itemCount < 1 || itemCount > 3000 ||
        blocked.test(title+' '+category) || foreign.test(title) || /[^\x00-\x7f\u00a0-\u024f]/.test(title) ||
        !/[a-z]/i.test(title) || !titleKey(title)) return null;
    let thumbnail = '';
    try {
      const image = new URL(raw.thumbnail);
      if (image.protocol === 'https:' && ['tiermaker.com','www.tiermaker.com'].includes(image.hostname)) thumbnail = image.href;
    } catch {}
    return { title, category: category || 'Search results', url, itemCount, thumbnail, score: Number(raw.score) || 0 };
  }
  function matching(items, {query='',category='',min=15,max=75,sort='recommended'}={}) {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const visible = items.map(cleanItem).filter(item => item && item.itemCount >= min && item.itemCount <= max &&
      (!category || item.category === category) &&
      terms.every(term => (item.title+' '+item.category).toLowerCase().includes(term)));
    // Prefer the larger version that actually fits the current range.
    visible.sort((a,b) => b.itemCount-a.itemCount || b.score-a.score);
    const ids = new Set(), titles = new Set(), unique = [];
    for (const item of visible) {
      const id = item.url.match(/-(\d+)$/)[1], key = titleKey(item.title);
      if (ids.has(id) || titles.has(key)) continue;
      ids.add(id); titles.add(key); unique.push(item);
    }
    if (sort === 'largest') return unique.sort((a,b)=>b.itemCount-a.itemCount);
    if (sort === 'smallest') return unique.sort((a,b)=>a.itemCount-b.itemCount);
    if (sort === 'az') return unique.sort((a,b)=>a.title.localeCompare(b.title));
    return unique.sort((a,b)=>b.score-a.score || a.title.localeCompare(b.title));
  }
  function searchUrl(query) {
    const value = query.trim();
    return value ? BASE+'/search?'+new URLSearchParams({q:value}) : BASE+'/categories/';
  }
  function parseCard(href, text, explicitTitle, explicitCount) {
    // TierMaker's visible card format is "[count] [title]". Do not guess
    // counts when the visible count is missing.
    const match = String(text || '').trim().match(/^([\d,]+)\s+(.+)$/s);
    const hasCard = typeof explicitTitle === 'string' && explicitTitle.trim().length > 0;
    if (hasCard && !/^\s*[\d,]+\s*$/.test(explicitCount || '')) return null;
    const title = hasCard ? explicitTitle : match?.[2];
    const count = hasCard ? explicitCount : match?.[1];
    if (!count || !title) return null;
    return cleanItem({url:href,title,itemCount:Number(count.replace(/,/g,'')),category:'Search results'});
  }
  function fromClipboard(html, doc) {
    if (!html || html.length > 2_000_000) return [];
    // Template contents remain inert; copied markup is never inserted in the page.
    const template = doc.createElement('template');
    template.innerHTML = html;
    const entries = [];
    for (const anchor of template.content.querySelectorAll('a[href]')) {
      const count = anchor.querySelector('.image-count-container');
      const title = anchor.querySelector('.cat-header');
      const text = Array.from(anchor.childNodes).map(n=>n.textContent).join(' ');
      const entry = parseCard(anchor.getAttribute('href'),text,title?.textContent,count?.textContent);
      if (entry) entries.push(entry);
    }
    return entries;
  }
  const api = {searchUrl, templateUrl, cleanItem, matching, parseCard, fromClipboard};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TierFlowDiscovery = api;
})(typeof window === 'undefined' ? globalThis : window);
