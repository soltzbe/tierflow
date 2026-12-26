(() => {
  'use strict';

  const palette = ['#ff7f7f','#ffbf7f','#ffdf7f','#ffff7f','#bfff7f','#7fff7f','#7fffff','#7fbfff','#7f7fff','#bf7fff','#ff7fff','#cfcfcf'];
  const $ = selector => document.querySelector(selector);
  const state = { title:'', source:'', tiers:[], remaining:[], ranked:[], history:[] };
  let draggedRankedId = null;
  let selectedRankedId = null;
  let tierDraft = null;

  function setStatus(text, isError=false){ const el=$('#status'); el.textContent=text; el.className=`status${isError?' error':''}`; }
  function normalizeInputUrl(value){
    let raw=String(value||'').trim().replace(/^<|>$/g,'').trim();
    if(!raw)return null;
    if(!/^https?:\/\//i.test(raw))raw=`https://${raw}`;
    try{
      const url=new URL(raw);
      const host=url.hostname.toLowerCase();

      const isTemplate=(host==='tiermaker.com'||host==='www.tiermaker.com')&&/^\/create\/[^/]+/i.test(url.pathname);
      const isLive=host==='live.tiermaker.com'&&/^\/[^/]+\/?$/i.test(url.pathname)&&url.pathname!=='/';

      if(!isTemplate&&!isLive)return null;
      url.protocol='https:';
      url.hash='';
      return url.href;
    }catch{
      return null;
    }
  }
  const WORKER_BASE = 'https://tierflow-importer.marcusoltzberg-4a1.workers.dev';
  const IMPORT_ENDPOINT = `${WORKER_BASE}/api/import`;
  const IMAGE_PROXY_ENDPOINT = `${WORKER_BASE}/api/image`;
  const itemNames=window.TierFlowNames;
  function sanitizeImages(images){ return itemNames.imageItems(images); }
  function itemTooltip(item){
    const original=item.sourceFilename||item.originalName;
    return original&&original!==item.name?`${item.name} — original: ${original}`:item.name;
  }
  function rerankItem(itemId){
    const entry=state.ranked.find(entry=>entry.item.id===itemId);
    if(!entry)return;
    selectedRankedId=itemId;
    setStatus(`Re-ranking ${entry.item.name}. It stays in ${state.tiers[entry.tier]?.name||'its current tier'} until you choose a different tier.`);
    render();
  }

  function moveRankedItem(itemId, targetTier){
    const entry=state.ranked.find(e=>e.item.id===itemId); if(!entry||!state.tiers[targetTier])return;
    const previousTier=entry.tier; if(previousTier===targetTier)return;
    entry.tier=targetTier;
    if(selectedRankedId===itemId)selectedRankedId=null;
    state.history.push({type:'move-ranked',itemId,from:previousTier,to:targetTier});
    setStatus(`Moved ${entry.item.name} to ${state.tiers[targetTier].name}.`);
    render();
  }

  function fitVoteButtonText(button, text){
  if(!button) return;
  button.textContent = text;
  button.title = text;
}

function fitBoardLabel(label){
  if(!label) return;
  let size = 21;
  label.style.fontSize = size + 'px';

  // Shrink until the renamed tier fits inside the fixed-height label.
  while (
    size > 10 &&
    (label.scrollHeight > label.clientHeight || label.scrollWidth > label.clientWidth)
  ){
    size -= 1;
    label.style.fontSize = size + 'px';
  }
}

function getSkipKey(){
  const count=state.tiers.length;
  if(count<9)return String(count+1);
  if(count===9)return '0';
  return 's';
}

function updateShortcutLabels(){
  const skipKey=getSkipKey();
  const skip=$('#skip');
  if(skip){
    skip.textContent=`SKIP · ${skipKey.toUpperCase()}`;
    skip.title=`Skip (${skipKey.toUpperCase()})`;
    skip.setAttribute('aria-keyshortcuts',skipKey);
  }
}

async function loadExportImage(src){
  const proxyUrl=`${IMAGE_PROXY_ENDPOINT}?url=${encodeURIComponent(src)}`;
  const response=await fetch(proxyUrl);
  if(!response.ok)throw new Error(`Could not load an image for export (HTTP ${response.status}).`);
  const blob=await response.blob();
  if('createImageBitmap' in window){
    try{return await createImageBitmap(blob)}catch{}
  }
  const objectUrl=URL.createObjectURL(blob);
  try{
    return await new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(new Error('Could not decode an image for export.'));
      img.src=objectUrl;
    });
  } finally {
    setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
  }
}

function drawFittedLabel(ctx,text,x,y,w,h){
  const value=String(text||'');
  let size=28;
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font=`900 ${size}px Arial, sans-serif`;
  while(size>12 && ctx.measureText(value).width>w-14){
    size-=1;
    ctx.font=`900 ${size}px Arial, sans-serif`;
  }
  let draw=value;
  if(ctx.measureText(draw).width>w-12){
    while(draw.length>1 && ctx.measureText(draw+'…').width>w-12)draw=draw.slice(0,-1);
    draw+='…';
  }
  ctx.fillStyle='#161816';
  ctx.fillText(draw,x+w/2,y+h/2);
}

async function downloadTierList(){
  if(!state.ranked.length){setStatus('Rank at least one item before downloading.',true);return}
  const button=$('#downloadPng');
  button.disabled=true;
  const oldText=button.textContent;
  button.textContent='Preparing…';
  setStatus('Preparing PNG…');
  try{
    const labelWidth=190;
    const rowHeight=108;
    const thumb=96;
    const gap=0;
    const minItemsWidth=720;
    const perTier=state.tiers.map((_,i)=>state.ranked.filter(entry=>entry.tier===i));
    const maxCount=Math.max(1,...perTier.map(items=>items.length));
    const itemsWidth=Math.max(minItemsWidth,maxCount*(thumb+gap));
    const width=labelWidth+itemsWidth;
    const titleHeight=70;
    const height=titleHeight+state.tiers.length*rowHeight;
    const scale=Math.min(2,Math.max(1,window.devicePixelRatio||1));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(width*scale);
    canvas.height=Math.round(height*scale);
    const ctx=canvas.getContext('2d');
    ctx.scale(scale,scale);
    ctx.fillStyle='#0b0c0b';
    ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#f5f5f3';
    ctx.font='900 30px Arial, sans-serif';
    ctx.textAlign='left';
    ctx.textBaseline='middle';
    const title=String(state.title||'Tier List');
    ctx.fillText(title.slice(0,80),20,titleHeight/2);

    const imageMap=new Map();
    const unique=[...new Set(state.ranked.map(entry=>entry.item.src))];
    await Promise.all(unique.map(async src=>{
      try{imageMap.set(src,await loadExportImage(src))}catch(error){console.warn(error)}
    }));

    state.tiers.forEach((tier,tierIndex)=>{
      const y=titleHeight+tierIndex*rowHeight;
      ctx.fillStyle=tier.color;
      ctx.fillRect(0,y,labelWidth,rowHeight-4);
      drawFittedLabel(ctx,tier.name,0,y,labelWidth,rowHeight-4);
      ctx.fillStyle='#181a18';
      ctx.fillRect(labelWidth,y,itemsWidth,rowHeight-4);
      const entries=perTier[tierIndex];
      entries.forEach((entry,index)=>{
        const img=imageMap.get(entry.item.src);
        if(!img)return;
        const x=labelWidth+index*thumb+6;
        const iy=y+6;
        const box=thumb-12;
        const iw=img.width||img.naturalWidth||box;
        const ih=img.height||img.naturalHeight||box;
        const ratio=Math.min(box/iw,box/ih);
        const dw=iw*ratio, dh=ih*ratio;
        ctx.drawImage(img,x+(box-dw)/2,iy+(box-dh)/2,dw,dh);
      });
    });

    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw new Error('The browser could not create the PNG.');
    const a=document.createElement('a');
    const safe=(state.title||'tier-list').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase()||'tier-list';
    a.href=URL.createObjectURL(blob);
    a.download=`${safe}.png`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),1500);
    setStatus('Downloaded tier list PNG.');
  }catch(error){
    setStatus(error?.message||'Could not download the tier list.',true);
  }finally{
    button.disabled=false;
    button.textContent=oldText;
  }
}

function render(){
    const done=state.ranked.length, total=done+state.remaining.length;
    const selectedEntry=selectedRankedId?state.ranked.find(entry=>entry.item.id===selectedRankedId):null;
    const current=selectedEntry?.item||state.remaining[0];
    $('#workspace').hidden=!(current||done); $('#title').textContent=state.title||'Imported Tier List'; $('#progress').textContent=`${done} / ${total}`; $('#progressFill').style.width=`${total?Math.round(done/total*100):0}%`;
    const source=$('#source'); source.href=state.source||'#'; source.textContent=state.source||''; source.hidden=!state.source;
    const currentImg=$('#currentImg'); currentImg.src=current?.src||''; currentImg.alt=current?.name||'No remaining item'; currentImg.hidden=!current;
    $('#currentHeading').textContent=current?.name||(total?'All items ranked':'No items');$('#currentHeading').title=current?itemTooltip(current):'';$('#itemIndex').textContent=current?(selectedEntry?`Currently in ${state.tiers[selectedEntry.tier]?.name||'tier'}`:`${done+1} of ${total}`):'';
    $('#undo').disabled=state.history.length===0; $('#skip').disabled=selectedEntry?false:state.remaining.length<2; $('#shuffle').disabled=state.remaining.length<2; updateShortcutLabels();

    // Reuse vote buttons while ranking so a mobile browser never loses focus
    // and anchors to a different part of the newly rendered board.
    const tierButtons=$('#tierButtons');
    if(tierButtons.children.length!==state.tiers.length){
      tierButtons.replaceChildren();
      state.tiers.forEach((_,i)=>{
        const button=document.createElement('button');button.type='button';button.className='tier-btn';
        const label=document.createElement('span');label.className='tier-btn-label';button.append(label);
        button.addEventListener('click',()=>rank(i));tierButtons.append(button);
      });
    }
    state.tiers.forEach((tier,i)=>{
      const button=tierButtons.children[i],label=button.firstElementChild;
      if(button.title!==tier.name){button.title=tier.name;label.textContent=tier.name;}
      button.style.background=tier.color;button.disabled=!current;
    });

    const queue=$('#queue'); queue.replaceChildren();
    if(!state.remaining.length){const empty=document.createElement('div');empty.className='queue-empty';empty.textContent=total?'All items ranked.':'No items loaded.';queue.append(empty)}
    else state.remaining.forEach((item,i)=>{const cell=document.createElement('div');cell.className=`queue-thumb${i===0?' current':''}`;cell.title=itemTooltip(item);const img=document.createElement('img');img.src=item.src;img.alt=item.name;img.loading=i<10?'eager':'lazy';cell.append(img);queue.append(cell)});

    const board=$('#board'); board.replaceChildren();
    // Grow the LEFT tier-label column when a renamed tier has a longer title.
    // The compact vote buttons on the right intentionally remain unchanged.
    const longestTierName = state.tiers.reduce((max,tier)=>Math.max(max,String(tier.name||'').length),1);
    const tierLabelWidth = Math.min(155, Math.max(92, 70 + longestTierName * 4.2));
    board.style.setProperty('--tier-label-width', `${tierLabelWidth}px`);
    state.tiers.forEach((tier,tierIndex)=>{
      const row=document.createElement('div'); row.className='board-row'; row.dataset.tier=String(tierIndex);
      const label=document.createElement('div'); label.className='board-label'; label.style.background=tier.color; label.textContent=tier.name;
      const items=document.createElement('div'); items.className='board-items';

      row.addEventListener('dragover',e=>{if(!draggedRankedId)return;e.preventDefault();row.classList.add('drag-over')});
      row.addEventListener('dragleave',e=>{if(!row.contains(e.relatedTarget))row.classList.remove('drag-over')});
      row.addEventListener('drop',e=>{e.preventDefault();row.classList.remove('drag-over');const id=e.dataTransfer?.getData('text/plain')||draggedRankedId;if(id)moveRankedItem(id,tierIndex)});

      state.ranked.filter(entry=>entry.tier===tierIndex).forEach(entry=>{
        const cell=document.createElement('button'); cell.type='button'; cell.className=`thumb${selectedRankedId===entry.item.id?' selected':''}`; cell.title=`${itemTooltip(entry.item)} — click to re-rank or drag to another tier`; cell.draggable=true; cell.dataset.itemId=entry.item.id;
        const img=document.createElement('img'); img.src=entry.item.src; img.alt=entry.item.name; img.loading='lazy'; cell.append(img);
        cell.addEventListener('click',()=>rerankItem(entry.item.id));
        cell.addEventListener('dragstart',e=>{draggedRankedId=entry.item.id;cell.classList.add('dragging');if(e.dataTransfer){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',entry.item.id)}});
        cell.addEventListener('dragend',()=>{draggedRankedId=null;cell.classList.remove('dragging');document.querySelectorAll('.board-row.drag-over').forEach(el=>el.classList.remove('drag-over'))});
        items.append(cell);
      });
      row.append(label,items); board.append(row); fitBoardLabel(label);
    });
  }

  function rank(tierIndex){
    if(!state.tiers[tierIndex])return;
    if(selectedRankedId){
      const entry=state.ranked.find(e=>e.item.id===selectedRankedId);
      if(!entry){selectedRankedId=null;render();return;}
      const from=entry.tier;
      if(from!==tierIndex){
        entry.tier=tierIndex;
        state.history.push({type:'move-ranked',itemId:entry.item.id,from,to:tierIndex});
        setStatus(`Moved ${entry.item.name} to ${state.tiers[tierIndex].name}.`);
      }else{
        setStatus(`${entry.item.name} stays in ${state.tiers[from].name}.`);
      }
      selectedRankedId=null;
      render();
      return;
    }
    const item=state.remaining.shift();
    if(!item)return;
    state.ranked.push({item,tier:tierIndex});
    state.history.push({type:'rank',item,tier:tierIndex});
    if(!state.remaining.length)rememberCompletedTemplate();
    render();
  }
  function undo(){
    const action=state.history.pop(); if(!action)return;
    if(action.type==='rank'){const index=state.ranked.findIndex(entry=>entry.item.id===action.item.id);if(index>=0)state.ranked.splice(index,1);state.remaining.unshift(action.item)}
    else if(action.type==='skip'){state.remaining=[...action.before]}
    else if(action.type==='move-ranked'){const entry=state.ranked.find(e=>e.item.id===action.itemId);if(entry)entry.tier=action.from}
    else if(action.type==='rerank-open'){state.remaining=state.remaining.filter(item=>item.id!==action.entry.item.id);const insertAt=Math.max(0,Math.min(action.index,state.ranked.length));state.ranked.splice(insertAt,0,action.entry)}
    render();
  }
  function skip(){
    if(selectedRankedId){
      const entry=state.ranked.find(e=>e.item.id===selectedRankedId);
      selectedRankedId=null;
      if(entry)setStatus(`${entry.item.name} stays in ${state.tiers[entry.tier]?.name||'its current tier'}.`);
      render();
      return;
    }
    if(state.remaining.length<2)return;
    const before=[...state.remaining];
    state.remaining.push(state.remaining.shift());
    state.history.push({type:'skip',before});
    render();
  }
  function shuffleRemaining(){ for(let i=state.remaining.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[state.remaining[i],state.remaining[j]]=[state.remaining[j],state.remaining[i]]} render(); }

  let importSequence = 0;
  async function importTemplate(event, range=null){
    event?.preventDefault();
    const tierMakerUrl=normalizeInputUrl($('#url').value);
    if(!tierMakerUrl){setStatus('Paste a TierMaker template link or a live.tiermaker.com event link.',true);return}
    const requestId=++importSequence;
    setStatus(range?'Checking template and item count…':'Importing template…');
    try {
      const dictionaryReady=itemNames.loadDictionary(fetch);
      const response=await fetch(IMPORT_ENDPOINT,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:tierMakerUrl})});
      let data;
      try { data=await response.json() } catch { throw new Error(`Importer returned HTTP ${response.status} instead of JSON.`); }
      if(requestId!==importSequence) return;
      if(!response.ok) throw new Error(data.error||'Import failed.');
      await dictionaryReady;
      if(requestId!==importSequence)return;
      const images=sanitizeImages(data.images);
      if(!images.length) throw new Error('The importer did not return any candidate images.');
      if(range && (images.length<range.min || images.length>range.max)) {
        throw new Error(`This template has ${images.length} items, outside your selected ${range.min}–${Number.isFinite(range.max)?range.max:'unlimited'} range. Adjust the filters or choose another template.`);
      }
      if(range && !discovery.isAllowed(data.title || range.title,'',tierMakerUrl)) {
        throw new Error('This template did not pass the discovery content filters.');
      }
      // Never replace the current board until the incoming template passes validation.
      if($('#tierDialog').open)$('#tierDialog').close();
      state.title=data.title||'Imported Tier List';
      state.source=data.source||tierMakerUrl;
      state.tiers=discovery.defaultTiers(palette);
      state.remaining=images;state.ranked=[];state.history=[];selectedRankedId=null;draggedRankedId=null;
      setStatus(`Imported ${images.length} images. Rank one item at a time.`);
      render();
      $('#workspace').scrollIntoView({behavior:'smooth',block:'start'});
    } catch(error) {
      if(requestId===importSequence) setStatus(error?.message||String(error),true);
    }
  }

  function openTierEditor(){
    if($('#tierDialog').open)return;
    tierDraft=window.TierFlowTierEditor.makeDraft(state.tiers);
    renderTierEditor();$('#tierDialog').showModal();
  }
  function syncTierDraft(){
    if(!tierDraft)return;
    document.querySelectorAll('#tierEditor input').forEach(input=>{
      const row=tierDraft[Number(input.dataset.index)];
      if(row&&(input.dataset.role==='name'||input.dataset.role==='color'))row[input.dataset.role]=input.value;
    });
  }
  function renderTierEditor(){
    const editor=$('#tierEditor');editor.replaceChildren();
    tierDraft.forEach((tier,i)=>{
      const row=document.createElement('div');row.className='editor-row';
      const color=document.createElement('input');color.type='color';color.value=/^#[0-9a-f]{6}$/i.test(tier.color)?tier.color:'#cccccc';
      color.dataset.index=String(i);color.dataset.role='color';color.setAttribute('aria-label','Tier '+(i+1)+' color');
      const name=document.createElement('input');name.type='text';name.value=tier.name;
      name.dataset.index=String(i);name.dataset.role='name';name.setAttribute('aria-label','Tier '+(i+1)+' name');
      const remove=document.createElement('button');remove.type='button';remove.className='btn danger delete-tier';remove.textContent='Delete';
      remove.setAttribute('aria-label','Delete tier '+(i+1));remove.disabled=tierDraft.length<=2;
      remove.addEventListener('click',()=>deleteTier(i));row.append(color,name,remove);editor.append(row);
    });
    $('#addTier').disabled=tierDraft.length>=12;
  }
  function deleteTier(index){
    if(!tierDraft||tierDraft.length<=2)return;
    syncTierDraft();tierDraft.splice(index,1);renderTierEditor();
  }
  function addTier(){
    if(!tierDraft||tierDraft.length>=12)return;
    syncTierDraft();tierDraft.push({name:'New tier',color:palette[tierDraft.length%palette.length],originalIndex:null});
    renderTierEditor();$('#tierEditor').lastElementChild.querySelector('input[type="text"]').focus({preventScroll:true});
  }
  function saveTiers(event){
    event.preventDefault();if(!tierDraft)return;
    syncTierDraft();
    const result=window.TierFlowTierEditor.applyDraft(tierDraft,state.tiers,state.ranked,state.remaining);
    state.tiers=result.tiers;state.ranked=result.ranked;state.remaining=result.remaining;
    if(result.structureChanged)state.history=[];
    if(selectedRankedId&&!state.ranked.some(entry=>entry.item.id===selectedRankedId))selectedRankedId=null;
    tierDraft=null;$('#tierDialog').close();render();
  }


  // Curated discovery catalog plus user-pasted public search result cards.
  const catalogState = { all: [], pasted: [], loaded: false, error: '', suggestionOrder: [], recent:[], rememberBatch:false };
  const discovery = window.TierFlowDiscovery;
  const SUGGESTIONS_KEY='tierflow-recent-suggestions-v1', COMPLETED_KEY='tierflow-completed-templates-v1';
  function readStoredUrls(key){
    try{const urls=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(urls)?urls.map(discovery.templateUrl).filter(Boolean):[];}catch{return [];}
  }
  function writeStoredUrls(key,urls){try{localStorage.setItem(key,JSON.stringify(urls));}catch{}}
  const completedTemplates=new Set(readStoredUrls(COMPLETED_KEY));
  function rememberCompletedTemplate(){
    const url=discovery.templateUrl(state.source);
    if(!url)return;
    completedTemplates.add(url);writeStoredUrls(COMPLETED_KEY,[...completedTemplates]);
  }
  function rememberSuggestionBatch(items){
    const recent=[...new Set([...items.map(item=>item.url),...catalogState.recent])].slice(0,27);
    catalogState.recent=recent;writeStoredUrls(SUGGESTIONS_KEY,recent);
  }
  const catalogEl = {
    search: $('#catalogSearch'), category: $('#categoryFilter'),
    min: $('#minItems'), max: $('#maxItems'), sort: $('#sortCatalog'),
    grid: $('#templateGrid'), count: $('#catalogCount')
  };

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    })[char]);
  }

  function catalogOptions() {
    return {query:catalogEl.search.value.trim(),category:catalogEl.category.value,
      min:Math.max(1,Number(catalogEl.min.value)||1),
      max:catalogEl.max.value.trim()===''?Infinity:Number(catalogEl.max.value),
      sort:catalogEl.sort.value};
  }
  function openDiscoveredTemplate(item) {
    const range=catalogOptions();
    if (range.max<range.min) { setStatus('Maximum items must be at least the minimum.',true); return; }
    $('#url').value=item.url;
    $('#status').scrollIntoView({block:'center',behavior:'smooth'});
    importTemplate(null,{...range,title:item.title});
  }
  const libraryItems=()=>[...catalogState.all,...catalogState.pasted];
  let webSearch = null;
  // A keyword search shows indexed results, not the starter library.
  // Explicitly pasted templates remain available as an optional fallback.
  const usingWebSearch=()=>Boolean(webSearch?.connected && catalogEl.search.value.trim());
  const visibleLibraryItems=()=>usingWebSearch()?catalogState.pasted:libraryItems();

  function renderCatalog() {
    if (!catalogEl.grid) return;
    const query = catalogEl.search.value.trim();
    $('#fullSearch').href = discovery.searchUrl(query);
    $('#filteredSearch').href = discovery.filteredSearchUrl(query);
    webSearch?.refresh();
    const localCatalog = $('#localCatalog');
    const webOnly = usingWebSearch();
    $('#refreshCatalog').hidden=Boolean(query);
    const category = catalogEl.category.value;
    const min = Math.max(1, Number(catalogEl.min.value) || 1);
    const max = catalogEl.max.value.trim() === '' ? Infinity : Number(catalogEl.max.value);
    if (Number.isFinite(max) && max < min) {
      catalogEl.max.setCustomValidity('Maximum must be greater than or equal to minimum.');
      catalogEl.max.reportValidity();
      localCatalog.hidden = webOnly;
      catalogEl.count.textContent = 'Check your item-count range';
      catalogEl.grid.innerHTML = '<div class="catalog-empty">Maximum items must be at least the minimum.</div>';
      return;
    }
    catalogEl.max.setCustomValidity('');
    let items = discovery.matching(visibleLibraryItems(), {
      query, category, min, max, sort: catalogEl.sort.value
    });
    const rotating=!query&&!catalogState.pasted.length;
    if(rotating){
      items=discovery.pickSuggestions(items,{order:catalogState.suggestionOrder,completed:[...completedTemplates],sort:catalogEl.sort.value,limit:9});
      if(catalogState.rememberBatch&&items.length){rememberSuggestionBatch(items);catalogState.rememberBatch=false;}
    }
    const total = visibleLibraryItems().length;
    localCatalog.hidden = webOnly && !items.length;
    catalogEl.count.textContent = webOnly
      ? `${items.length.toLocaleString()} pasted templates match`
      : catalogState.loaded || total
        ? `${items.length.toLocaleString()} suggested templates`
        : 'Template library unavailable';
    if (!items.length) {
      catalogEl.grid.innerHTML = webOnly ? '' : '<div class="catalog-empty">No new suggestions match these filters. Try another item range or search for more templates.</div>';
      return;
    }
    catalogEl.grid.innerHTML = items.map(item => {
      const thumb = item.thumbnail
        ? `<img src="${escapeHtml(item.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : '<span class="template-placeholder" aria-hidden="true">TF</span>';
      return `<article class="template-card">
        <a class="template-preview" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" aria-label="Preview ${escapeHtml(item.title)} on TierMaker">${thumb}<span class="preview-hint">Preview source ↗</span></a>
        <div class="template-card-body">
          <div class="template-card-top"><span class="template-category">${escapeHtml(item.category)}</span><span class="template-count">${Number(item.itemCount).toLocaleString()} items</span></div>
          <h2>${escapeHtml(item.title)}</h2>
          <button class="btn primary load-template" type="button" data-url="${escapeHtml(item.url)}">Open in TierFlow <span aria-hidden="true">→</span></button>
        </div>
      </article>`;
    }).join('');
    catalogEl.grid.querySelectorAll('.load-template').forEach(button => {
      button.addEventListener('click', () => {
        openDiscoveredTemplate(items.find(item=>item.url===button.dataset.url));
      });
    });
  }

  async function loadCatalog() {
    const refresh = $('#refreshCatalog');
    if (refresh) { refresh.disabled = true; refresh.textContent = 'Loading…'; }
    catalogEl.count.textContent = 'Loading templates…';
    try {
      const response = await fetch(`catalog.json?v=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Catalog request failed (HTTP ${response.status}).`);
      const data = await response.json();
      catalogState.all = Array.isArray(data.templates) ? data.templates : [];
      const recent=readStoredUrls(SUGGESTIONS_KEY);
      catalogState.recent=recent.length?recent:(data.previousStarterUrls||[]);
      catalogState.suggestionOrder=discovery.suggestionOrder(catalogState.all,catalogState.recent);
      catalogState.rememberBatch=true;
      catalogState.loaded = true;
      catalogState.error = '';
      updateCategories();
      const footnote = $('#catalogFootnote');
      if (data.updatedAt) footnote.textContent = `Library updated ${new Date(data.updatedAt).toLocaleDateString()}. Curated links and pasted results; title-based filters are approximate.`;
      renderCatalog();
    } catch (error) {
      catalogState.loaded = false;
      catalogState.error = error.message;
      catalogEl.count.textContent = 'Could not load template library';
      renderCatalog();
    } finally {
      if (refresh) { refresh.disabled = false; refresh.textContent = 'More suggestions'; }
    }
  }

  function updateCategories() {
    const categories = [...new Set([...catalogState.all, ...catalogState.pasted]
      .map(discovery.cleanItem).filter(Boolean).map(item => item.category))].sort();
    const previous = catalogEl.category.value;
    catalogEl.category.innerHTML = '<option value="">All categories</option>' +
      categories.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
    if (categories.includes(previous)) catalogEl.category.value = previous;
  }
  $('#refreshCatalog').addEventListener('click', loadCatalog);
  $('#pasteResultsButton').addEventListener('click', () => {
    const panel = $('#pastePanel');
    panel.hidden = !panel.hidden;
    $('#pasteResultsButton').setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) $('#pasteResults').focus();
  });
  $('#pasteResults').addEventListener('paste', event => {
    event.preventDefault();
    const entries = discovery.fromClipboard(event.clipboardData?.getData('text/html'), document);
    if (!entries.length) {
      $('#pasteStatus').textContent = 'No eligible result cards with known item counts were found. Copy the actual search results in your browser, or paste an individual template link at the top.';
      return;
    }
    const saved = new Map(catalogState.pasted.map(item => [item.url,item]));
    for (const item of entries) saved.set(item.url,item);
    catalogState.pasted = [...saved.values()];
    $('#pasteStatus').textContent = `Added ${entries.length} eligible cards. Use the filters above to pick a template; duplicate titles are grouped.`;
    $('#clearResults').hidden = false;
    catalogEl.category.value = '';
    updateCategories();
    renderCatalog();
  });
  $('#clearResults').addEventListener('click', () => {
    catalogState.pasted = [];
    $('#clearResults').hidden = true;
    $('#pasteStatus').textContent = 'Pasted results cleared.';
    updateCategories();
    renderCatalog();
  });
  catalogEl.search.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      $('#webSearchButton').click();
    }
  });

  [catalogEl.search, catalogEl.category, catalogEl.min, catalogEl.max, catalogEl.sort].forEach(control => {
    control.addEventListener('input', renderCatalog);
    control.addEventListener('change', renderCatalog);
  });

  $('#importForm').addEventListener('submit',importTemplate);$('#downloadPng').addEventListener('click',downloadTierList);$('#undo').addEventListener('click',undo);$('#skip').addEventListener('click',skip);$('#shuffle').addEventListener('click',shuffleRemaining);$('#editTiers').addEventListener('click',openTierEditor);$('#addTier').addEventListener('click',addTier);$('#tierEditorForm').addEventListener('submit',saveTiers);$('#cancelTiers').addEventListener('click',()=>$('#tierDialog').close());$('#tierDialog').addEventListener('close',()=>{tierDraft=null;});
  document.addEventListener('keydown',event=>{if(/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)||document.querySelector('dialog[open]'))return;const key=event.key.toLowerCase();const skipKey=getSkipKey();if(key===skipKey){event.preventDefault();skip();return}if(event.key>='1'&&event.key<='9'){const i=Number(event.key)-1;if(state.tiers[i]){event.preventDefault();rank(i)}return}if(key==='z'){event.preventDefault();undo();return}if(key==='s'){event.preventDefault();skip()}});
  webSearch = window.TierFlowWebSearch.create({discovery,libraryItems,visibleLibraryItems,catalogOptions,openTemplate:openDiscoveredTemplate});
  render();
  loadCatalog();
})();
