const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../discovery.js');
const catalog = require('../catalog.json');
const item = (title,itemCount,id=1,category='Food and Drink') => ({title,itemCount,url:'https://tiermaker.com/create/example-'+id,category});
test('verified Jewish food and holiday entries match the default range',()=>{
  const matches=d.matching(catalog.templates,{query:'jewish'});
  assert.equal(matches.length,5);
  assert(matches.every(x=>x.itemCount>=15 && x.itemCount<=75));
  assert(d.matching(catalog.templates,{query:'jewish',min:1,max:75}).some(x=>x.itemCount===14));
});
test('only the largest eligible duplicate is retained, even if a bigger one is excluded',()=>{
  const items=[item('Best Snacks',25,1),item('Best Snacks Tier List',65,2),item('best snacks',120,3)];
  assert.deepEqual(d.matching(items).map(x=>x.itemCount),[65]);
  assert.deepEqual(d.matching(items,{min:15,max:40}).map(x=>x.itemCount),[25]);
});
test('safety, language, URL, and known count filters',()=>{
  const items=[item('Anime waifu',40,1),item('NSFW photos',20,2),item('Películas',30,3),item('Jewish Desserts',34,4),{...item('Other',30,5),url:'javascript:alert(1)'},item('Unknown',null,6)];
  assert.deepEqual(d.matching(items).map(x=>x.title),['Jewish Desserts']);
});
test('actual search URL and visible count extraction',()=>{
  assert.equal(d.searchUrl('jewish foods'),'https://tiermaker.com/search?q=jewish+foods');
  assert.equal(d.parseCard('/create/jewish-desserts-18098674','34 jewish desserts','jewish desserts','34').itemCount,34);
  assert.equal(d.parseCard('/create/no-count-7','Jewish Snacks','Jewish Snacks',''),null);
  assert.equal(d.parseCard('https://example.com/create/a-1','40 Test'),null);
  assert.equal(d.templateUrl('https://www.tiermaker.com/create/snacks-123?foo=bar'),'https://tiermaker.com/create/snacks-123');
});
