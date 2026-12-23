// Google Programmable Search Element integration. No automated TierMaker
// crawling: search the public web index, then check one selected template.
(function(root) {
  'use strict';
  const NAME='tierflow-web';
  const ID_KEY='tierflow-search-engine-id';
  const validId = value=>/^[a-zA-Z0-9_:-]{5,100}$/.test(value);
  function create({discovery,libraryItems,visibleLibraryItems=libraryItems,catalogOptions,openTemplate}) {
    const $=selector=>document.querySelector(selector);
    const settings=$('#searchSettings'), field=$('#searchEngineId');
    const settingsStatus=$('#searchSettingsStatus'), button=$('#webSearchButton');
    const section=$('#webSearchSection'), status=$('#webSearchStatus');
    let engineId=String(root.TIERFLOW_SEARCH_ENGINE_ID||'').trim();
    try { const local=localStorage.getItem(ID_KEY); if(local&&validId(local)) engineId=local; } catch {}
    if(!validId(engineId)) engineId='';
    field.value=engineId;
    const updateButton=()=>{button.textContent=engineId?'Search templates':'Connect search';$('#filteredSearch').hidden=false;};
    updateButton();
    settingsStatus.textContent=engineId?'In-page search is connected.':'Search is not connected yet. Create and save a public Search Engine ID to search beyond the starter library.';
    $('#searchConnection').textContent=engineId?'Web search connected':'Web search not connected — starter library only';
    $('#saveSearchEngine').addEventListener('click',()=>{
      const value=field.value.trim();
      if(value&&!validId(value)){settingsStatus.textContent='Enter a valid public Search Engine ID, or clear it.';return;}
      try { if(value) localStorage.setItem(ID_KEY,value); else localStorage.removeItem(ID_KEY); }
      catch {settingsStatus.textContent='Browser storage is unavailable. The site owner can configure an ID in search-config.js.';return;}
      root.location.reload();
    });
    let enginePromise=null, liveQuery='', lastResults=[], rawResults=[], liveMount=null, waitTimer=null, debounceTimer=null, searchSerial=0, issuedQuery='';
    function refresh(){
      if(!liveMount) return;
      const options=catalogOptions();
      liveMount.replaceChildren();
      if(options.query!==liveQuery){
        status.textContent='Search again for the new keyword.';
        return;
      }
      if(options.max<options.min){status.textContent='Maximum items must be at least the minimum.';return;}
      const matches=discovery.webMatches(lastResults,libraryItems(),{...options,visibleLibrary:visibleLibraryItems()});
      status.textContent=`${matches.length} of ${lastResults.length} indexed templates match on this page · ${options.min}–${Number.isFinite(options.max)?options.max:'unlimited'} items. Uncounted, duplicate and excluded results are hidden.`;
      if(!matches.length){
        const message=document.createElement('p');message.className='catalog-empty';
        message.textContent='No eligible templates on this results page. Try the next results page, widen the item range, or use TierMaker search and paste its counted results.';
        liveMount.append(message);return;
      }
      const grid=document.createElement('div');grid.className='template-grid web-card-grid';
      for(const item of matches){
        const card=document.createElement('article');card.className='template-card';
        const body=document.createElement('div');body.className='template-card-body';
        const meta=document.createElement('div');meta.className='template-card-top';
        const label=document.createElement('span');label.className='template-category';label.textContent=item.category;
        const count=document.createElement('span');count.className='template-count';
        count.textContent=item.itemCount+' items';
        meta.append(label,count);
        const heading=document.createElement('h2');heading.textContent=item.title;
        const preview=document.createElement('a');preview.className='web-source-link';preview.href=item.url;
        preview.target='_blank';preview.rel='noopener noreferrer';preview.textContent='Preview on TierMaker ↗';
        const open=document.createElement('button');open.type='button';open.className='btn primary load-template';
        open.textContent='Open in TierFlow →';
        open.addEventListener('click',()=>openTemplate(item));
        body.append(meta,heading,preview,open);card.append(body);grid.append(card);
      }
      liveMount.append(grid);
    }
    function receiveResults(name,q,promos,results) {
      if(name!==NAME) return false;
      if(q&&q.trim()!==issuedQuery.trim()&&q.trim()!==liveQuery.trim())return true;
      rawResults=Array.from(results||[]);
      // Let the Search Element render its results first. Its documented
      // rendered callback exposes the formatted titles, links and snippets.
      return false;
    }
    function receiveRendered(name,q,promos,resultElts) {
      if(name!==NAME || !liveQuery) return;
      if(q&&q.trim()!==issuedQuery.trim()&&q.trim()!==liveQuery.trim())return;
      if(waitTimer){clearTimeout(waitTimer);waitTimer=null;}
      button.disabled=false;updateButton();
      const elements=Array.from(resultElts||[]);
      const rows=elements.length?elements:Array.from(document.querySelectorAll('#webResults .gsc-webResult.gsc-result'));
      // The structured result fields can omit formatting or use a different
      // snippet than the displayed result. Prefer the visible provider text.
      lastResults=rows.length?rows.map((el,index)=>{
        const raw=rawResults[index]||{};
        const link=el.querySelector('a.gs-title');
        const snippet=el.querySelector('.gs-snippet');
        return {
          url:link?.href||raw.url||'',
          titleNoFormatting:link?.textContent||raw.titleNoFormatting||raw.title||'',
          contentNoFormatting:snippet?.textContent||raw.contentNoFormatting||raw.content||''
        };
      }):rawResults;
      liveMount=$('#webMatchesGrid');
      refresh();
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
                  attributes:{mobileLayout:'disabled',enableOrderBy:false,enableImageSearch:false,safeSearch:'active',webSearchSafesearch:'active',lr:'lang_en',webSearchResultSetSize:'filtered_cse',resultSetSize:'filtered_cse',autoSearchOnLoad:false}});
                const api=root.google.search.cse.element.getElement(NAME);
                if(!api) throw new Error('Search Engine ID did not initialize.');
                clearTimeout(timeout);resolve(api);
              }catch(error){clearTimeout(timeout);reject(error);}
            };
            if(document.readyState==='complete') initialize();
            else root.google.setOnLoadCallback(initialize,true);
          },
          searchCallbacks:{web:{ready:receiveResults,rendered:receiveRendered}}
        };
        const script=document.createElement('script');
        script.src='https://cse.google.com/cse.js?'+new URLSearchParams({cx:engineId});
        script.async=true;
        script.onerror=()=>{clearTimeout(timeout);reject(new Error('Could not load the web search engine.'));};
        document.head.append(script);
      });
      return enginePromise;
    }
    async function search(){
      clearTimeout(debounceTimer);
      const options=catalogOptions();
      if(!engineId){settings.open=true;field.focus();return;}
      if(!options.query){$('#catalogSearch').focus();return;}
      if(options.max<options.min){status.textContent='Maximum items must be at least the minimum.';section.hidden=false;return;}
      const serial=++searchSerial;
      clearTimeout(waitTimer);
      liveQuery=options.query;
      issuedQuery=discovery.webQuery(liveQuery);
      liveMount?.replaceChildren();
      liveMount=null;lastResults=[];rawResults=[];
      section.hidden=false;
      status.textContent='Searching indexed TierMaker templates…';
      button.disabled=true;button.textContent='Searching…';
      try{
        const api=await loadEngine();
        if(serial!==searchSerial)return;
        api.clearAllResults();
        waitTimer=setTimeout(()=>{
          if(serial!==searchSerial)return;
          button.disabled=false;updateButton();
          status.textContent='Web search has not returned results. Try again or use TierMaker search.';
        },18000);
        api.execute(issuedQuery);
      } catch(error){
        if(serial!==searchSerial)return;
        if(waitTimer){clearTimeout(waitTimer);waitTimer=null;}
        status.textContent=error.message+' You can still use the TierMaker search or paste a template link.';
        button.disabled=false;updateButton();
      }
    }
    button.addEventListener('click',search);
    $('#catalogSearch').addEventListener('input',()=>{
      clearTimeout(debounceTimer);
      if(!engineId)return;
      const query=catalogOptions().query;
      if(!query){searchSerial++;clearTimeout(waitTimer);liveQuery='';issuedQuery='';liveMount?.replaceChildren();section.hidden=true;button.disabled=false;updateButton();return;}
      // Submit automatically once typing pauses; filters rerender the current
      // results without requesting another page from the provider.
      if(query!==liveQuery)debounceTimer=setTimeout(search,700);
    });
    return {refresh, connected:Boolean(engineId)};
  }
  root.TierFlowWebSearch={create};
})(window);
