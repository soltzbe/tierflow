// Readable, local-only item labels. The original filenames and image URLs
// are retained separately; guesses never alter the source image.
(function(root){
  'use strict';

  const COMMON_WORDS = 'dog dogs breed breeds cat cats golden retriever retrievers german shepherd shepherds puppy puppies football soccer baseball basketball team teams player players world history rock music food foods chicken wing wings burger burgers french fries ice cream coffee chocolate peanut butter apple apples banana bread cheese pizza toppings hot cold red blue green black white brown orange yellow purple pink silver gold classic car cars truck trucks sports sport video game games character characters movie movies film films final finals season seasons episode episodes number edition deluxe new york city united states state countries country map flag flags fruit fruits vegetable vegetables animals animal wild domestic mountain mountains dessert desserts snack snacks candy candies potato potatoes sweet sour sauce sauces super mario star wars face faces happy sad action figure figures pokemon music artist artists album albums song songs band bands guitar guitars comic comics college university baseball basketball hockey tennis shirt shirts shoes watch watches phone phones computer computers water bottle bottles fish birds bird sea ocean beach beaches tree trees flower flowers forest forests park parks'.split(' ');
  const TYPOS = Object.freeze({
    accomodate:'accommodate', accomodation:'accommodation', acheive:'achieve',
    aggresive:'aggressive', alot:'a lot', apparant:'apparent', arguement:'argument',
    avacado:'avocado', bannana:'banana', bananna:'banana', becuase:'because',
    beleive:'believe', calender:'calendar', camoflage:'camouflage',
    carachter:'character', charachter:'character', charactor:'character',
    chocholate:'chocolate', choclate:'chocolate', chocolatte:'chocolate',
    collegue:'colleague', comming:'coming', commitee:'committee',
    definately:'definitely', definitly:'definitely', diferent:'different',
    dissapoint:'disappoint', embarass:'embarrass', enviroment:'environment',
    equiptment:'equipment', exersize:'exercise', expresso:'espresso',
    familar:'familiar', favourate:'favorite', favorate:'favorite',
    febuary:'February', finaly:'finally', firemens:'firemen',
    foriegn:'foreign', freind:'friend', freinds:'friends', goverment:'government',
    gaurd:'guard', happyness:'happiness', heigth:'height', heros:'heroes',
    hte:'the', independant:'independent',
    ingrediant:'ingredient', ingrediants:'ingredients', inteligent:'intelligent',
    jewlery:'jewelry', knowlege:'knowledge', langauge:'language',
    lieutenent:'lieutenant', lisence:'license',
    maintenence:'maintenance', managment:'management', marrage:'marriage',
    millenium:'millennium', minature:'miniature', mispell:'misspell',
    mispelled:'misspelled', missle:'missile', neccessary:'necessary',
    nostaliga:'nostalgia', occassion:'occasion',
    occured:'occurred', oportunity:'opportunity', paralell:'parallel',
    permanant:'permanent', persue:'pursue', picutre:'picture',
    piza:'pizza', portraite:'portrait', posession:'possession',
    prefered:'preferred', recieve:'receive', reciever:'receiver',
    recomend:'recommend', reccomend:'recommend', refridgerator:'refrigerator',
    rember:'remember', restaraunt:'restaurant', resturant:'restaurant',
    retriver:'retriever', retrieverr:'retriever', sacrafice:'sacrifice',
    sandwhich:'sandwich', sandwitch:'sandwich', seperate:'separate',
    sieze:'seize', similiar:'similar',
    straberry:'strawberry', strawberrys:'strawberries', strenght:'strength',
    succesful:'successful', sucessful:'successful', suprise:'surprise',
    swicth:'switch', teh:'the', thier:'their', tomatos:'tomatoes',
    tommorow:'tomorrow', tommorrow:'tomorrow', tounge:'tongue',
    truely:'truly', untill:'until', usefull:'useful', vegatable:'vegetable',
    vegtables:'vegetables', wierd:'weird', widespead:'widespread',
    wihte:'white', writting:'writing', yelow:'yellow'
  });
  // Common proper names, initialisms and alphanumeric models should not be
  // broken up or "corrected" as if they were ordinary English words.
  const CANONICAL = Object.freeze({
    minecraft:'Minecraft', pokemon:'Pokémon', pikachu:'Pikachu',
    charizard:'Charizard', spongebob:'SpongeBob', roblox:'Roblox',
    playstation:'PlayStation', xbox:'Xbox', iphone:'iPhone', ipad:'iPad',
    ipod:'iPod', ebay:'eBay', youtube:'YouTube', tiktok:'TikTok',
    macbook:'MacBook', thinkpad:'ThinkPad', nintendo:'Nintendo',
    spiderman:'Spider-Man', batman:'Batman', superman:'Superman',
    starwars:'Star Wars', newyork:'New York', newyorkcity:'New York City',
    unitedstates:'United States', losangeles:'Los Angeles',
    mcdonalds:"McDonald's", disneyland:'Disneyland', disneyworld:'Disney World',
    cocacola:'Coca-Cola'
  });
  const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
  // Restrict generic typo guesses to a few reversible typo types, not arbitrary
  // fuzzy matches (which are especially risky for people's names and brands).
  const protectedCode=/^(?:[A-Z]{1,5}\d{1,4}[A-Z]?(?:\d{1,3})?|\d{1,3}[DK]|R2D2|C3PO|B2B|PS[1-5]|[1-9]\d*(?:st|nd|rd|th))$/i;
  const codePattern=/^(?:F1|F2|F3|PS[1-5]|PSP|N64|R2D2|C3PO|B2B|3D|2D|4K|8K|1080p|720p|WW[12]|GTA[1-6]|NBA2K\d{2}|MP[34]|XBOX\d{3}|[1-9]\d*(?:st|nd|rd|th))$/i;

  function rawFilename(src){
    try {
      const url=new URL(src);
      const name=url.pathname.split('/').filter(Boolean).pop()||'';
      try{return decodeURIComponent(name)}catch{return name}
    } catch {return ''}
  }

  function makeFormatter(words=[]) {
    const dictionary=new Set([...COMMON_WORDS,...words].map(w=>String(w).trim().toLowerCase()).filter(Boolean));
    function known(word){
      if(dictionary.has(word) || own(CANONICAL,word))return true;
      if(word.length<5)return false;
      if(word.endsWith('ies')&&dictionary.has(word.slice(0,-3)+'y'))return true;
      if(word.endsWith('es')&&dictionary.has(word.slice(0,-2)))return true;
      if(word.endsWith('s')&&dictionary.has(word.slice(0,-1)))return true;
      if(word.endsWith('ed')&&(dictionary.has(word.slice(0,-2))||dictionary.has(word.slice(0,-1))))return true;
      if(word.endsWith('ing')&&(dictionary.has(word.slice(0,-3))||dictionary.has(word.slice(0,-3)+'e')))return true;
      return false;
    }
    function matchesCase(original,corrected){
      if(original===original.toUpperCase())return corrected.toUpperCase();
      if(/^[A-Z]/.test(original))return corrected[0].toUpperCase()+corrected.slice(1);
      return corrected;
    }
    function correct(word){
      const low=word.toLowerCase();
      if(own(CANONICAL,low))return CANONICAL[low];
      // Don't turn a valid ordinary word or a capitalized proper name into
      // something else simply because it resembles a different word.
      if(own(TYPOS,low)&&!known(low))return matchesCase(word,TYPOS[low]);
      if(known(low)||word!==low||!/^([a-z]){5,24}$/.test(word))return word;
      const candidates=new Set();
      // Common accidents: a repeated letter or two swapped adjacent letters.
      for(let i=0;i<word.length-1;i++){
        if(word[i]===word[i+1]) {
          const option=word.slice(0,i)+word.slice(i+1);
          if(known(option))candidates.add(option);
        } else if(i>0&&i<word.length-2){
          const option=word.slice(0,i)+word[i+1]+word[i]+word.slice(i+2);
          if(known(option))candidates.add(option);
        }
      }
      return candidates.size===1?[...candidates][0]:word;
    }
    function splitJoined(word){
      const low=word.toLowerCase();
      if(!/^[a-z]{6,48}$/.test(low)||word===word.toUpperCase()||known(low)||own(TYPOS,low))return [word];
      // Prefer a few substantial, recognizable words. Ambiguous decompositions
      // stay untouched instead of inventing a label.
      const memo=new Map();
      function best(i){
        if(i===low.length)return {score:0,parts:[],ambiguous:false};
        if(memo.has(i))return memo.get(i);
        let result=null;
        for(let j=i+3;j<=Math.min(low.length,i+24);j++){
          const part=low.slice(i,j);
          if(!known(part)&&!own(TYPOS,part))continue;
          // Three-letter uncommon fragments often create accidental splits.
          const cost=10+(part.length===3?3:0)-(COMMON_WORDS.includes(part)?1:0);
          const tail=best(j);
          if(!tail||tail.parts.length>=4)continue;
          const score=cost+tail.score;
          if(!result||score<result.score)result={score,parts:[word.slice(i,j),...tail.parts],ambiguous:tail.ambiguous};
          else if(score===result.score)result.ambiguous=true;
        }
        memo.set(i,result);return result;
      }
      const result=best(0);
      return result&&result.parts.length>1&&!result.ambiguous?result.parts:[word];
    }
    function formatName(raw,fallback='Item'){
      let value=String(raw||'').normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
      if(!value)return fallback;
      value=value.replace(/\.(?:jpe?g|png|webp|gif|avif|bmp|svg|tiff?|heic|heif)$/i,'');
      // TierMaker often prefixes uploaded filenames with a Unix timestamp.
      // Only remove a clearly delimited modern timestamp with a readable tail.
      value=value.replace(/^(?:1[4-9]\d{8}|2[0-2]\d{8})(?:\d{3})?[-_. ]+(?=.*[A-Za-z])/,'');
      value=value.replace(/[_-]+/g,' ').replace(/(?<=[A-Za-z])\.(?=[A-Za-z])/g,' ').replace(/\s+/g,' ').trim();
      // Preserve exact branded forms/models before separating camel case and
      // letters from numbers. Decimal values and ordinal suffixes are retained.
      const pieces=[];
      for(const token of value.split(' ')){
        if(!token)continue;
        if(codePattern.test(token)||own(CANONICAL,token.toLowerCase())||/^[A-Fa-f0-9]{24,}$/.test(token)){
          pieces.push(own(CANONICAL,token.toLowerCase())?CANONICAL[token.toLowerCase()]:token);
          continue;
        }
        const model=token.match(/^([A-Za-z]+)(\d+)$/);
        if(model&&own(CANONICAL,model[1].toLowerCase())){
          pieces.push(CANONICAL[model[1].toLowerCase()],model[2]);continue;
        }
        const separated=token.replace(/([A-Z])([A-Z][a-z])/g,'$1 $2')
          .replace(/([a-z])([A-Z])/g,'$1 $2')
          .replace(/([A-Za-z])(\d)/g,'$1 $2')
          .replace(/(\d)([A-Za-z])/g,'$1 $2')
          .replace(/\b(\d+)\s+(st|nd|rd|th)\b/gi,'$1$2');
        for(const part of separated.split(' ')){
          if(codePattern.test(part)||protectedCode.test(part)||!part) {if(part)pieces.push(part);continue;}
          for(const chunk of splitJoined(part))pieces.push(correct(chunk));
        }
      }
      return pieces.join(' ').trim().slice(0,140)||fallback;
    }
    function imageItems(images){
      if(!Array.isArray(images))return [];
      const seen=new Set(),items=[];
      for(const entry of images){
        const source=typeof entry==='string'?entry:entry?.src||entry?.url;
        if(typeof source!=='string'||!source.trim()||seen.has(source))continue;
        seen.add(source);
        const explicit=typeof entry==='object'&&(entry.name||entry.label||entry.alt);
        const originalName=typeof explicit==='string'&&explicit.trim()?explicit.trim():rawFilename(source);
        const id='i'+items.length;
        items.push({id,src:source,name:formatName(originalName,'Item '+(items.length+1)),originalName,sourceFilename:rawFilename(source)});
      }
      return items;
    }
    return {formatName,imageItems};
  }
  let formatter=makeFormatter();
  let pending=null;
  function loadDictionary(fetcher,path='assets/english-words.txt?v=1'){
    if(!pending)pending=(async()=>{
      const controller=typeof AbortController==='function'?new AbortController():null;
      const timeout=setTimeout(()=>controller?.abort(),3500);
      try{
        const response=await fetcher(path,{signal:controller?.signal});
        if(!response.ok)throw new Error('Dictionary unavailable');
        const words=(await response.text()).split(/\s+/).filter(w=>/^[a-z]{3,24}$/.test(w));
        if(words.length)formatter=makeFormatter(words);
      }catch{}finally{clearTimeout(timeout)}
      return formatter;
    })();
    return pending;
  }
  const api={makeFormatter,loadDictionary,formatName:(...args)=>formatter.formatName(...args),imageItems:(...args)=>formatter.imageItems(...args),rawFilename};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.TierFlowNames=api;
})(typeof window==='undefined'?globalThis:window);
