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
test('every import gets fresh S through F tiers regardless of source labels',()=>{
  const palette=['red','orange','yellow','green','blue','purple'];
  const first=d.defaultTiers(palette);
  assert.deepEqual(first.map(x=>x.name),['S','A','B','C','D','F']);
  first[0].name='Changed';
  assert.deepEqual(d.defaultTiers(palette).map(x=>x.name),['S','A','B','C','D','F']);
});
test('general web search includes site scope and explicit adult/anime exclusions',()=>{
  for(const term of ['basketball','pizza toppings','US presidents','rock music']){
    const url=new URL(d.filteredSearchUrl(term));
    assert(url.searchParams.get('q').includes(term));
    assert(url.searchParams.get('q').includes('site:tiermaker.com/create/'));
    assert(url.searchParams.get('q').includes('-waifu'));
    assert(url.searchParams.get('q').includes('-nsfw'));
    assert.equal(url.searchParams.get('safe'),'active');
  }
});
test('web search filters any keyword before displaying results, never guessing counts',()=>{
  const result=(title,id,count,category='Animals')=>({
    titleNoFormatting:'Create a '+title+' Tier List - TierMaker',
    url:'https://tiermaker.com/create/template-'+id,
    contentNoFormatting:count===null?'A template about dogs.':`Check out our other ${category} tier list templates. This template has ${count} images and was last modified 08/18/2024.`
  });
  const indexed=[
    result('Dog Breeds',15315828,40),
    result('Dog Breeds',17557776,77),
    result('Domestic dog breeds',17404088,206),
    result('Dog Tierlist',17582797,19),
    result('Doggo NWB Template',19091572,6),
    result('Dog food',1234,32),
    result('Dog jdsfheiufhfer',1235,20),
    result('Dog waifu',1236,20),
    result('Dog NSFW',1237,20),
    result('Dog Unknown Count',1238,null),
    result('Favorite Animals',1239,40),
    result('Pizza Toppings',1240,30,'Food and Drink'),
    result('Pizza Toppings',1241,45,'Food and Drink'),
    result('Pizza Anime',1242,30,'Anime'),
    {...result('Dog photos',1243,25),url:'https://example.com/create/dog-1243'},
  ];
  const dogs=d.webMatches(indexed,[],{query:'dog'});
  assert(dogs.length===3);
  assert(dogs.every(x=>x.itemCount>=15&&x.itemCount<=75&&x.title.toLowerCase().includes('dog')));
  assert(dogs.some(x=>x.title==='Dog Breeds'&&x.itemCount===40));
  assert(dogs.some(x=>x.title==='Dog food'&&x.itemCount===32));
  assert(!dogs.some(x=>/waifu|nsfw|jdsf|unknown/i.test(x.title)));
  assert.deepEqual(d.webMatches(indexed,[],{query:'dog',min:35,max:50}).map(x=>x.itemCount),[40]);
  assert.deepEqual(d.webMatches(indexed,[],{query:'pizza'}).map(x=>x.itemCount),[45]);
  assert(d.webMatches(indexed,[],{query:'dog',category:'Food and Drink'}).length===0);
});
test('only explicit published template counts are accepted',()=>{
  assert.equal(d.publishedCount('This template has 40 images and was last modified 08/18/2024.'),40);
  assert.equal(d.publishedCount('This template has 1,123 images.'),1123);
  assert.equal(d.publishedCount('Dog photos 40 favorite breeds and 100 pictures'),null);
  assert.equal(d.publishedCount('This template has 40 images. This template has 60 images.'),null);
  assert.equal(d.publishedCount('This template has 0 images'),null);
});
test('gibberish, generic title-only entries and excluded category snippets are rejected',()=>{
  const result=(title,slug,snippet)=>({titleNoFormatting:title,url:'https://tiermaker.com/create/'+slug,contentNoFormatting:snippet});
  assert(!d.readableTitle('jdsfheiufhfer'));
  assert(!d.readableTitle('Dog asdfasdf'));
  assert(!d.readableTitle('Untitled Tier List'));
  assert(d.readableTitle('Golden Retriever Breeds'));
  assert(d.readableTitle('NBA Teams'));
  const results=[
    result('Cars Characters','cars-177','Check out our other Anime tier list templates. This template has 20 images.'),
    result('Classic Cars','classic-cars-178','Rank your favorite cars. This template has 40 images.')
  ];
  assert.deepEqual(d.webMatches(results,[],{query:'cars'}).map(x=>x.title),['Classic Cars']);
});

test('realistic indexed dog snippets yield eligible matches even with highlighted counts',()=>{
  const results=[
    {titleNoFormatting:'Create a Dog Breeds Tier List - TierMaker',url:'https://tiermaker.com/create/dog-breeds-6339',contentNoFormatting:'Check out our other Animals tier list templates. This template has 198 images.'},
    {titleNoFormatting:'Create a Dog Tierlist Tier List - TierMaker',url:'https://tiermaker.com/create/dog-tierlist-19083230',content:'This template has <b>18</b>&nbsp;images and was last modified 01/21/2026.'},
    {titleNoFormatting:'Create a Popular Dog Breeds Tier List - TierMaker',url:'https://tiermaker.com/create/popular-dog-breeds-19502684',contentNoFormatting:'This template has 17 images and was last modified 05/22/2026.'},
    {titleNoFormatting:'Create a Dog Tier List - TierMaker',url:'https://tiermaker.com/create/dog-tier-list-17943611',contentNoFormatting:'This template has 28 images and was last modified.'}
  ];
  assert.deepEqual(d.webMatches(results,[],{query:'dog'}).map(x=>x.itemCount),[17,28]);
  assert.deepEqual(d.webMatches(results,[],{query:'dog',min:20,max:30}).map(x=>x.itemCount),[28]);
});

test('hidden starter suggestions do not suppress matching web results',()=>{
  const known={title:'Dog Breeds',category:'Animals',itemCount:30,url:'https://tiermaker.com/create/dog-breeds-42'};
  const result={titleNoFormatting:'Create a Dog Breeds Tier List - TierMaker',url:known.url,contentNoFormatting:'Explore the Dog Breeds tier list.'};
  assert.deepEqual(d.webMatches([result],[known],{query:'dog'}),[]);
  assert.deepEqual(d.webMatches([result],[known],{query:'dog',visibleLibrary:[]}).map(x=>x.itemCount),[30]);
  assert.deepEqual(d.webMatches([result],[known],{query:'dog',visibleLibrary:[known]}),[]);
});

test('rotating suggestions avoid recent cards and skip completed ones',()=>{
  const candidates=Array.from({length:12},(_,i)=>({title:'Topic '+i,url:'https://tiermaker.com/create/topic-'+(100+i),itemCount:30,category:'Random'}));
  const recent=candidates.slice(0,3).map(x=>x.url),done=[candidates[3].url];
  const order=d.suggestionOrder(candidates,recent,()=>0.5);
  assert(order.slice(0,9).every(url=>!recent.includes(url)));
  const selected=d.pickSuggestions(candidates,{order,completed:done,limit:5});
  assert.equal(selected.length,5);assert(selected.every(x=>!recent.includes(x.url)&&!done.includes(x.url)));
  assert.deepEqual(d.pickSuggestions(candidates,{order,completed:done,limit:5}),selected);
  assert.deepEqual(d.pickSuggestions(candidates,{order,completed:done,sort:'az',limit:2}),candidates.slice(0,2));
});
test('expanded catalog contains many eligible, unique suggestions beyond the original library',()=>{
  const eligible=d.matching(catalog.templates,{min:15,max:75});
  assert(eligible.length>=35);assert.equal(new Set(eligible.map(x=>x.url)).size,eligible.length);
});
