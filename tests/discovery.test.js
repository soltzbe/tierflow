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
test('web matches are title screened, deduped, domain restricted, and counts never guessed',()=>{
  const indexed = [
    {titleNoFormatting:'Create a Pizza Toppings Tier List - TierMaker',url:'https://tiermaker.com/create/pizza-toppings-123'},
    {titleNoFormatting:'Pizza Toppings Tier List - TierMaker',url:'https://tiermaker.com/create/pizza-toppings-124'},
    {titleNoFormatting:'Create a 100 Pizza Restaurants Tier List - TierMaker',url:'https://tiermaker.com/create/100-pizza-restaurants-125'},
    {titleNoFormatting:'Pizza Anime Waifus',url:'https://tiermaker.com/create/pizza-waifus-126'},
    {titleNoFormatting:'Pizza Girls',url:'https://tiermaker.com/create/nsfw-pizza-girls-127'},
    {titleNoFormatting:'Pizza',url:'https://evil.example/create/pizza-128'},
    {titleNoFormatting:'Pizza',url:'https://tiermaker.com/categories/pizza-128'},
    {titleNoFormatting:'Películas',url:'https://tiermaker.com/create/peliculas-129'},
  ];
  const results=d.webMatches(indexed,[],{query:'pizza'});
  assert.deepEqual(results.map(x=>x.title),['Pizza Toppings','100 Pizza Restaurants']);
  assert(results.every(x=>x.itemCount===null));
  assert.equal(d.webMatches(indexed,[{...item('Pizza Toppings',120,123),url:indexed[0].url}],{query:'pizza'})[0].url,indexed[1].url);
  assert.equal(d.webMatches(indexed,[],{category:'Food and Drink'}).length,0);
});
test('search snippets that identify excluded categories are screened',()=>{
  const results=[
    {titleNoFormatting:'Characters',url:'https://tiermaker.com/create/characters-177',contentNoFormatting:'Check out our other Anime tier list templates.'},
    {titleNoFormatting:'Classic Cars',url:'https://tiermaker.com/create/classic-cars-178',contentNoFormatting:'Rank your favorite cars'}
  ];
  assert.deepEqual(d.webMatches(results,[],{query:'cars'}).map(x=>x.title),['Classic Cars']);
});
