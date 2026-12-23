const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const names=require('../item-names.js');
const words=fs.readFileSync(path.join(__dirname,'../assets/english-words.txt'),'utf8').split(/\s+/);
const f=names.makeFormatter(words);

test('readable filenames: concatenated words, casing, separators, counts, and upload timestamps',()=>{
  const examples=[
    ['dogbreed2.jpg','dog breed 2'],
    ['GoldenRetriever2.png','Golden Retriever 2'],
    ['NBAFinals2024.jpg','NBA Finals 2024'],
    ['1698765432_choclate_cake.png','chocolate cake'],
    ['chickenwings6.jpeg','chicken wings 6'],
    ['footballteams.png','football teams'],
    ['worldhistory10.webp','world history 10'],
    ['TheBestDogBreeds','The Best Dog Breeds'],
    ['waterbottle','water bottle'],
    ['newyorkcity.jpg','New York City'],
    ['red-apple__2.png','red apple 2'],
    ['version2.5.png','version 2.5']
  ];
  for(const [input,expected] of examples) assert.equal(f.formatName(input),expected,input);
});

test('conservative spelling, labels and model names',()=>{
  for(const [input,expected] of [
    ['bannana','banana'],['choclatecake','chocolate cake'],
    ['definately','definitely'],['retriver','retriever'],
    ['restaraunt','restaurant'],['recieve','receive'],
    ['pikachu','Pikachu'],['Minecraft','Minecraft'],
    ['iphone12.png','iPhone 12'],['R2D2.png','R2D2'],
    ['NBA2K24.png','NBA2K24'],['football','football'],
    ['Amaterasu','Amaterasu'],['Gryffindor','Gryffindor'],
    ['aabbccddeeff00112233445566778899','aabbccddeeff00112233445566778899']
  ]) assert.equal(f.formatName(input),expected,input);
});

test('uses readable metadata, retains source URLs and raw filename, and deduplicates',()=>{
  const url='https://tiermaker.com/images/Golden%20Retriever2.png?size=120';
  const source2='https://tiermaker.com/images/unnamed.png';
  const result=f.imageItems([url,url,null,{src:source2,name:'DogBreed3'}]);
  assert.equal(result.length,2);
  assert.deepEqual(result[0],{
    id:'i0',src:url,name:'Golden Retriever 2',originalName:'Golden Retriever2.png',
    sourceFilename:'Golden Retriever2.png'
  });
  assert.equal(result[1].src,source2);
  assert.equal(result[1].name,'Dog Breed 3');
  assert.equal(result[1].originalName,'DogBreed3');
  assert.equal(result[1].sourceFilename,'unnamed.png');
  assert.deepEqual(f.imageItems(null),[]);
});

test('basic formatting works if the dictionary cannot load',()=>{
  const basic=names.makeFormatter();
  assert.equal(basic.formatName('dogbreed2.jpg'),'dog breed 2');
  assert.equal(basic.formatName('GoldenRetriever2.png'),'Golden Retriever 2');
  assert.equal(basic.formatName('choclate_cake.jpg'),'chocolate cake');
});
