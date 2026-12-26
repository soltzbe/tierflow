// Pure tier editor helpers. Draft rows retain their original index after adds/deletes.
(function(root){
  'use strict';
  function makeDraft(tiers){return tiers.map((tier,originalIndex)=>({name:tier.name,color:tier.color,originalIndex}));}
  function applyDraft(draft,previousTiers,ranked,remaining){
    const tiers=draft.map((row,i)=>({name:String(row.name||'').trim()||'Tier '+(i+1),color:/^#[0-9a-f]{6}$/i.test(row.color)?row.color:'#cccccc'}));
    const indexMap=new Map(draft.map((row,index)=>[row.originalIndex,index]).filter(([original])=>Number.isInteger(original)));
    const removed=[],kept=[];
    for(const entry of ranked){
      if(indexMap.has(entry.tier))kept.push({...entry,tier:indexMap.get(entry.tier)});
      else removed.push(entry.item);
    }
    return {tiers,ranked:kept,remaining:[...removed,...remaining],structureChanged:draft.length!==previousTiers.length||draft.some((row,i)=>row.originalIndex!==i)};
  }
  const api={makeDraft,applyDraft};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.TierFlowTierEditor=api;
})(typeof window==='undefined'?globalThis:window);
