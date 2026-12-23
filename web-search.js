// Google Programmable Search Element integration. No automated TierMaker
// crawling: search the public web index, then check one selected template.
(function(root) {
  'use strict';
  const NAME='tierflow-web';
  const ID_KEY='tierflow-search-engine-id';
  const validId = value=>/^[a-zA-Z0-9_:-]{5,100}$/.test(value);
  function create({discovery,libraryItems,catalogOptions,openTemplate}) {
    const $=selector=>document.querySelector(selector);
    const settings=$('#searchSettings'), field=$('#searchEngineId');
    const settingsStatus=$('#searchSettingsStatus'), button=$('#webSearchButton');
    const section=$('#webSearchSection'), status=$('#webSearchStatus');
    let engineId=String(root.TIERFLOW_SEARCH_ENGINE_ID||'').trim();
    try { const local=localStorage.getItem(ID_KEY); if(local&&validId(local)) engineId=local; } catch {}
    if(!validId(engineId)) engineId='';
    field.value=engineId;
    const updateButton=()=>{button.textContent=engineId?'Search web':'Search filtered web ↗';$('#filteredSearch').hidden=!engineId;};
    updateButton();
    settingsStatus.textContent=engineId?'In-page web search is enabled.':'In-page web search needs a public Search Engine ID.';
    $('#saveSearchEngine').addEventListener('click',()=>{
      const value=field.value.trim();
      if(value&&!validId(value)){settingsStatus.textContent='Enter a valid public Search Engine ID, or clear it.';return;}
      try { if(value) localStorage.setItem(ID_KEY,value); else localStorage.removeItem(ID_KEY); }
      catch {settingsStatus.textContent='Browser storage is unavailable. The site owner can configure an ID in search-config.js.';return;}
      root.location.reload();
    });
    let enginePromise=null, liveQuery='', lastResults=[], liveMount=null, waitTimer=null;
    function refresh(){
      if(!liveMount) return;
      const options=catalogOptions();
      liveMount.replaceChildren();
      if(options.query!==liveQuery){
        status.textContent='Search again for the new keyword.';
        return;
      }
      if(options.max<options.min){status.textContent='Maximum items must be at least the minimum.';return;}
      const matches=discovery.webMatches(lastResults,libraryItems(),options);
      const unknown=matches.filter(x=>x.itemCount===null).length;
      status.textContent=`${matches.length} additional filtered matches on this page. ${unknown?unknown+' require an item-count check before opening. ':''}Results are web-indexed, not a complete TierMaker catalog.`;
      if(!matches.length){
        const message=document.createElement('p');message.className='catalog-empty';
        message.textContent='No additional matches on this results page. Try another keyword, the next results page, or TierMaker search.';
        liveMount.append(message);return;
      }
      const grid=document.createElement('div');grid.className='template-grid web-card-grid';
      for(const item of matches){
        const card=document.createElement('article');card.className='template-card';
        const body=document.createElement('div');body.className='template-card-body';
        const meta=document.createElement('div');meta.className='template-card-top';
        const label=document.createElement('span');label.className='template-category';label.textContent=item.category;
        const count=document.createElement('span');count.className='template-count';
        count.textContent=item.itemCount===null?'Count to check':item.itemCount+' items';
        meta.append(label,count);
        const heading=document.createElement('h2');heading.textContent=item.title;
        const preview=document.createElement('a');preview.className='web-source-link';preview.href=item.url;
        preview.target='_blank';preview.rel='noopener noreferrer';preview.textContent='Preview on TierMaker ↗';
        const open=document.createElement('button');open.type='button';open.className='btn primary load-template';
        open.textContent=item.itemCount===null?'Check count & open →':'Open in TierFlow →';
        open.addEventListener('click',()=>openTemplate(item));
        body.append(meta,heading,preview,open);card.append(body);grid.append(card);
      }
      liveMount.append(grid);
    }
    function receiveResults(name,q,promos,results,div) {
      if(name!==NAME) return false;
      if(waitTimer){clearTimeout(waitTimer);waitTimer=null;}
      button.disabled=false;
      button.textContent='Search web';
      liveMount=document.createElement('div');
      // Use the documented custom result renderer. The Search Element keeps
      // its own pagination, attribution, and separate advertisements.
      div.replaceChildren(liveMount);
      lastResults=Array.isArray(results)?results:[];
      refresh();
      return true;
    }
    function loadEngine(){
      if(enginePromise) return enginePromise;
      enginePromise=new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('Web search took too long to load. Try filtered web search instead.')),15000);
        root.__gcse={
          parsetags:'explicit',
          initializationCallback(){
            const initialize=()=>{
              try{
                root.google.search.cse.element.render({div:'webResults',tag:'searchresults-only',gname:NAME,
                  attributes:{safeSearch:'active',webSearchSafesearch:'active',resultSetSize:'large',autoSearchOnLoad:false}});
                const api=root.google.search.cse.element.getElement(NAME);
                if(!api) throw new Error('Search Engine ID did not initialize.');
                clearTimeout(timeout);resolve(api);
              }catch(error){clearTimeout(timeout);reject(error);}
            };
            if(document.readyState==='complete') initialize();
            else root.google.setOnLoadCallback(initialize,true);
          },
          searchCallbacks:{web:{ready:receiveResults}}
        };
        const script=document.createElement('script');
        script.src='https://cse.google.com/cse.js?'+new URLSearchParams({cx:engineId});
        script.async=true;
        script.onerror=()=>{clearTimeout(timeout);reject(new Error('Could not load the web search engine.'));};
        document.head.append(script);
      });
      return enginePromise;
    }
    button.addEventListener('click',async()=>{
      const options=catalogOptions();
      if(!options.query){$('#catalogSearch').focus();return;}
      if(!engineId){
        $('#filteredSearch').href=discovery.filteredSearchUrl(options.query);
        $('#filteredSearch').click();
        return;
      }
      if(options.max<options.min){status.textContent='Maximum items must be at least the minimum.';section.hidden=false;return;}
      liveQuery=options.query;
      liveMount?.replaceChildren();
      liveMount=null;
      section.hidden=false;
      status.textContent='Searching indexed TierMaker templates…';
      button.disabled=true;button.textContent='Searching…';
      try{
        const api=await loadEngine();
        api.clearAllResults();
        waitTimer=setTimeout(()=>{
          button.disabled=false;updateButton();
          status.textContent='Web search has not returned results. Try again or use filtered web search.';
        },18000);
        api.execute(discovery.webQuery(liveQuery));
      } catch(error){
        if(waitTimer){clearTimeout(waitTimer);waitTimer=null;}
        status.textContent=error.message+' You can still use the TierMaker search or paste a template link.';
        button.disabled=false;updateButton();
      }
    });
    return {refresh};
  }
  root.TierFlowWebSearch={create};
})(window);
