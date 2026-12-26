const test=require('node:test');
const assert=require('node:assert/strict');
const editor=require('../tier-editor.js');
const original=[{name:'S',color:'#ff0000'},{name:'A',color:'#00ff00'},{name:'F',color:'#0000ff'}];
test('draft edits survive adds/deletes and ranked items map to surviving tiers',()=>{
  const draft=editor.makeDraft(original);
  draft[1].name='Excellent';draft[1].color='#112233';
  draft.push({name:'New tier',color:'#abcdef',originalIndex:null});
  draft[3].name='Not for me';draft.splice(0,1);
  assert.equal(original[1].name,'A');
  const result=editor.applyDraft(draft,original,[{tier:0,item:{id:'removed'}},{tier:1,item:{id:'keep'}},{tier:2,item:{id:'other'}}],[{id:'waiting'}]);
  assert.deepEqual(result.tiers,[{name:'Excellent',color:'#112233'},{name:'F',color:'#0000ff'},{name:'Not for me',color:'#abcdef'}]);
  assert.deepEqual(result.ranked.map(x=>[x.item.id,x.tier]),[['keep',0],['other',1]]);
  assert.deepEqual(result.remaining.map(x=>x.id),['removed','waiting']);
  assert.equal(result.structureChanged,true);
});
test('rename-only edits are not structural and drafts do not mutate saved tiers',()=>{
  const draft=editor.makeDraft(original);draft[0].name='Great';
  const result=editor.applyDraft(draft,original,[],[]);
  assert.equal(result.structureChanged,false);assert.equal(original[0].name,'S');assert.equal(result.tiers[0].name,'Great');
});
