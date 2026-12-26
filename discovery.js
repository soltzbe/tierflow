// Shared discovery rules: no network requests or persistent clipboard storage.
(function(root) {
  'use strict';
  const BASE = 'https://tiermaker.com';
  const blocked = /\b(anime|manga|waifus?|husbandos?|hentai|ecchi|nsfw|nsfl|nudes?|nudity|porn(?:ography)?|xxx|r34|rule\s*34|lewd|fetish|sex(?:ual)?|adult|onlyfans|ahegao|loli|shota|smash\s+or\s+pass|bikinis?|sexy|genshin|hon[k]?ai|naruto|one\s+piece|dragon\s+ball|demon\s+slayer|jujutsu\s+kaisen|attack\s+on\s+titan|my\s+hero\s+academia|bleach|tokyo\s+ghoul|chainsaw\s+man|jojo|azur\s+lane|goyslop)\b/i;
  const foreign = /\b(pel[ií]culas|juegos|personajes|filmes|tierliste|los|las|una|del|und|mit|für|avec|dans)\b/i;
  const titleKey = title => title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/\btier\s*lists?\b/g,'').replace(/[^a-z0-9]+/g,' ').trim();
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
      .replace(/\s+Tier\s*List(?: Template| Maker)?$/i,'').trim();
  }
  function templateId(url) { return templateUrl(url)?.match(/-(\d+)$/)?.[1] || ''; }
  const genericTitle=/^(?:my|new|the|a|just|random|test|testing|untitled|template|rank|ranking|tier|tier\s*list|tiermaker|stuff|things|misc|other|list|best|worst)$/i;
  function readableTitle(title) {
    const words=String(title||'').normalize('NFKC').match(/[a-z]+/gi)||[];
    const substantive=words.filter(w=>!genericTitle.test(w)&&w.length>=2);
    if(!substantive.length)return false;
    for(const word of substantive){
      const low=word.toLowerCase();
      if(/^(?:asdf+|qwer+|zxcv+|hjkl+|sdfg+|fghj+|abcde+)$/i.test(low))return false;
      if(low.length>=7&&(/(.)\1{3,}/.test(low)||/(?:asdf|qwer|zxcv|hjkl|sdfg|fghj|lkjh)/.test(low)))return false;
      if(low.length>=10&&word!==word.toUpperCase()){
        const vowelCount=(low.match(/[aeiouy]/g)||[]).length;
        if(vowelCount/low.length<0.17||/[bcdfghjklmnpqrstvwxz]{5,}/.test(low))return false;
      }
    }
    return true;
  }
  function queryMatches(title,category,query) {
    const terms=String(query||'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
    const haystack=(title+' '+category).toLowerCase();
    return terms.every(term=>haystack.includes(term));
  }
  function isAllowed(title, category='', url='') {
    const normalized = String(title || '').normalize('NFKC').trim();
    let slug = '';
    try { slug = decodeURIComponent(new URL(url, BASE).pathname).replace(/[_-]/g,' '); } catch {}
    return !!normalized && !blocked.test(normalized+' '+category+' '+slug) &&
      !foreign.test(normalized) && !/[^\x00-\x7f\u00a0-\u024f]/.test(normalized) &&
      /[a-z]/i.test(normalized) && !!titleKey(normalized) && readableTitle(normalized);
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
    const visible = items.map(cleanItem).filter(item => item && item.itemCount >= min && item.itemCount <= max &&
      (!category || item.category === category) &&
      queryMatches(item.title,item.category,query));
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
      ' site:tiermaker.com/create/ "This template has" images -anime -manga -waifu -nsfw -hentai';
  }
  function filteredSearchUrl(query) {
    return 'https://www.google.com/search?' + new URLSearchParams({
      q: webQuery(query), safe:'active', hl:'en', lr:'lang_en'
    });
  }
  // The indexed TierMaker template pages publish a sentence such as
  // "This template has 40 images". Only an explicit, consistent count is
  // accepted; other numbers in a title, URL or search snippet are not counts.
  function publishedCount(snippet) {
    const matches=[...String(snippet||'').matchAll(/\bthis template has\s+([\d,]+)\s+images?\b/gi)]
      .map(m=>Number(m[1].replace(/,/g,'')));
    const unique=[...new Set(matches)];
    return unique.length===1&&Number.isInteger(unique[0])&&unique[0]>=1&&unique[0]<=3000?unique[0]:null;
  }
  function webCategory(snippet) {
    const match=String(snippet||'').match(/\bour other ([a-z][a-z &/'-]{1,48}) tier list templates\b/i);
    return match?match[1].trim():'Web result';
  }
  // Unknown item counts are never displayed as matches. Every displayed
  // result has an observed count and is rechecked by the importer on open.
  function webMatches(results, library, options = {}) {
    const {category='', min=15, max=75, sort='recommended', query='', visibleLibrary=library} = options;
    const known = new Map(library.map(cleanItem).filter(Boolean).map(item => [templateId(item.url),item]));
    const local = matching(visibleLibrary,{query,category,min,max,sort});
    const ids = new Set(local.map(item=>templateId(item.url)));
    const titles = new Set(local.map(item=>titleKey(cleanTitle(item.title))));
    const candidates=[];
    for (const result of results || []) {
      const url = templateUrl(result?.url);
      const id = templateId(url);
      const title = cleanTitle(result?.titleNoFormatting || result?.title || '');
      const item = known.get(id);
      const key = titleKey(title);
      const snippet=String(result?.contentNoFormatting||result?.content||'').replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;|&#xa0;/gi,' ').replace(/\s+/g,' ');
      const badSnippet=/\b(nsfw|hentai|waifus?|husbandos?|explicit content|pornography)\b|\b(?:other|category|more)\s+(?:anime|manga)\b/i.test(snippet);
      const itemCount=publishedCount(snippet)??item?.itemCount??null;
      const resultCategory=item?.category||webCategory(snippet);
      if (!url || badSnippet || !isAllowed(title,resultCategory,url) ||
          ids.has(id) || titles.has(key) || !queryMatches(title,resultCategory,query)) continue;
      if (category && resultCategory!==category) continue;
      if (itemCount===null||itemCount<min||itemCount>max) continue;
      candidates.push({url,title,itemCount,category:resultCategory,id,key});
    }
    // Retain the largest eligible version of duplicate titles, regardless
    // of what order they arrived in. Preserve relevance order otherwise.
    const largest=new Map();
    for(const item of candidates)if(!largest.has(item.key)||largest.get(item.key).itemCount<item.itemCount)largest.set(item.key,item);
    const matches=[];
    for(const item of candidates){
      if(largest.get(item.key)!==item||ids.has(item.id)||titles.has(item.key))continue;
      ids.add(item.id);titles.add(item.key);
      matches.push({url:item.url,title:item.title,itemCount:item.itemCount,category:item.category});
    }
    if (sort==='az') matches.sort((a,b)=>a.title.localeCompare(b.title));
    if (sort==='largest') matches.sort((a,b)=>b.itemCount-a.itemCount);
    if (sort==='smallest') matches.sort((a,b)=>a.itemCount-b.itemCount);
    return matches;
  }
  function suggestionOrder(items,recent=[],random=Math.random) {
    const previouslySeen=new Set(recent.map(templateUrl).filter(Boolean));
    const urls=[...new Set(items.map(item=>templateUrl(item.url)).filter(Boolean))];
    for(let i=urls.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[urls[i],urls[j]]=[urls[j],urls[i]];}
    return urls.sort((a,b)=>Number(previouslySeen.has(a))-Number(previouslySeen.has(b)));
  }
  function pickSuggestions(items,{order=[],completed=[],sort='recommended',limit=9}={}) {
    const done=new Set(completed.map(templateUrl).filter(Boolean));
    const available=items.filter(item=>!done.has(templateUrl(item.url)));
    if(sort==='recommended'){
      const byUrl=new Map(order.map((url,i)=>[url,i]));
      available.sort((a,b)=>(byUrl.get(a.url)??Infinity)-(byUrl.get(b.url)??Infinity));
    }
    return available.slice(0,limit);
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
  const api = {searchUrl, filteredSearchUrl, webQuery, webMatches, publishedCount, readableTitle, templateUrl, cleanItem, matching, parseCard, fromClipboard, isAllowed, defaultTiers, suggestionOrder, pickSuggestions};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TierFlowDiscovery = api;
})(typeof window === 'undefined' ? globalThis : window);
