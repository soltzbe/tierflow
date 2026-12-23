// Shared discovery rules: no network requests or persistent clipboard storage.
(function(root) {
  'use strict';
  const BASE = 'https://tiermaker.com';
  const blocked = /\b(anime|manga|waifus?|husbandos?|hentai|ecchi|nsfw|nsfl|nudes?|nudity|porn(?:ography)?|xxx|r34|rule\s*34|lewd|fetish|sex(?:ual)?|adult|onlyfans|ahegao|loli|shota|smash\s+or\s+pass|bikinis?|sexy|genshin|hon[k]?ai|naruto|one\s+piece|dragon\s+ball|demon\s+slayer|jujutsu\s+kaisen|attack\s+on\s+titan|my\s+hero\s+academia|bleach|tokyo\s+ghoul|chainsaw\s+man|jojo|azur\s+lane|goyslop)\b/i;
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
  function cleanTitle(value) {
    return String(value || '').replace(/\s+/g,' ').trim()
      .replace(/\s*[-|–—]\s*TierMaker\s*$/i,'')
      .replace(/^Create (?:a |an )?/i,'')
      .replace(/\s+Tier List(?: Template| Maker)?$/i,'').trim();
  }
  function templateId(url) { return templateUrl(url)?.match(/-(\d+)$/)?.[1] || ''; }
  function isAllowed(title, category='', url='') {
    const normalized = String(title || '').normalize('NFKC').trim();
    let slug = '';
    try { slug = decodeURIComponent(new URL(url, BASE).pathname).replace(/[_-]/g,' '); } catch {}
    return !!normalized && !blocked.test(normalized+' '+category+' '+slug) &&
      !foreign.test(normalized) && !/[^\x00-\x7f\u00a0-\u024f]/.test(normalized) &&
      /[a-z]/i.test(normalized) && !!titleKey(normalized);
  }
  function cleanItem(raw) {
    if (!raw || typeof raw.title !== 'string') return null;
    const title = raw.title.replace(/\s+/g,' ').trim();
    const category = typeof raw.category === 'string' ? raw.category.trim() : 'Search results';
    const url = templateUrl(raw.url);
    const itemCount = Number(raw.itemCount);
    if (!url || !Number.isInteger(itemCount) || itemCount < 1 || itemCount > 3000 ||
        !isAllowed(title, category, url)) return null;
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
      const id = templateId(item.url), key = titleKey(cleanTitle(item.title));
      if (ids.has(id) || titles.has(key)) continue;
      ids.add(id); titles.add(key); unique.push(item);
    }
    if (sort === 'largest') return unique.sort((a,b)=>b.itemCount-a.itemCount);
    if (sort === 'smallest') return unique.sort((a,b)=>a.itemCount-b.itemCount);
    if (sort === 'az') return unique.sort((a,b)=>a.title.localeCompare(b.title));
    return unique.sort((a,b)=>b.score-a.score || a.title.localeCompare(b.title));
  }
  function webQuery(query) {
    return String(query || '').trim().slice(0,160) +
      ' site:tiermaker.com/create/ -anime -manga -waifu -waifus -husbando -hentai -nsfw -porn -lewd -onlyfans -genshin';
  }
  function filteredSearchUrl(query) {
    return 'https://www.google.com/search?' + new URLSearchParams({
      q: webQuery(query), safe:'active', hl:'en', lr:'lang_en'
    });
  }
  // Indexed results usually have no reliable count. Never infer it from a
  // number in the URL, title or snippet; only use a known catalog count.
  function webMatches(results, library, options = {}) {
    const {category='', min=15, max=75, sort='recommended', query=''} = options;
    const known = new Map(library.map(cleanItem).filter(Boolean).map(item => [templateId(item.url),item]));
    const local = matching(library,{query,category,min,max,sort});
    const ids = new Set(local.map(item=>templateId(item.url)));
    const titles = new Set(local.map(item=>titleKey(cleanTitle(item.title))));
    const matches = [];
    for (const result of results || []) {
      const url = templateUrl(result?.url);
      const id = templateId(url);
      const title = cleanTitle(result?.titleNoFormatting || result?.title || '');
      const item = known.get(id);
      const key = titleKey(title);
      const snippet=String(result?.contentNoFormatting || '');
      const badSnippet=/\b(nsfw|hentai|waifus?|husbandos?|explicit content|pornography)\b|\b(?:other|category|more)\s+(?:anime|manga)\b/i.test(snippet);
      if (!url || badSnippet || !isAllowed(title,item?.category||'',url) || ids.has(id) || titles.has(key)) continue;
      if (category && (!item || item.category!==category)) continue;
      if (item && (item.itemCount<min || item.itemCount>max)) continue;
      ids.add(id); titles.add(key);
      matches.push({url,title,itemCount:item?.itemCount ?? null,category:item?.category || 'Web result'});
    }
    if (sort==='az') matches.sort((a,b)=>a.title.localeCompare(b.title));
    if (sort==='largest' || sort==='smallest') matches.sort((a,b)=>{
      if (a.itemCount===null || b.itemCount===null) return Number(a.itemCount===null)-Number(b.itemCount===null);
      return sort==='largest' ? b.itemCount-a.itemCount : a.itemCount-b.itemCount;
    });
    return matches;
  }
  function defaultTiers(palette) {
    return ['S','A','B','C','D','F'].map((name,i)=>({name,color:palette[i%palette.length]}));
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
  const api = {searchUrl, filteredSearchUrl, webQuery, webMatches, templateUrl, cleanItem, matching, parseCard, fromClipboard, isAllowed, defaultTiers};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TierFlowDiscovery = api;
})(typeof window === 'undefined' ? globalThis : window);
