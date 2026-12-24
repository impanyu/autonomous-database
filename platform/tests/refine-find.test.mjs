import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The refinery's tools for finding, matching and cleaning (refine-find.ts) — called as they are, each a plain function.
const {at}=scratch('refine-find-test');
const {FIND}=await at('refine-find'),t=(tool,a)=>FIND[tool].run(a);

test('rows ranked against a query, the passage that shows why, a search box read',()=>{
 assert.equal(Object.keys(FIND).length,20);for(const [name,k] of Object.entries(FIND))assert.ok(/^(text|match|clean|rows)\.[a-z]+$/.test(name)&&k.title.length>40&&k.args.startsWith('{')&&typeof k.run==='function',name);
 // Three rows of 2, 3 and 2 words: mean length 7 ÷ 3 = 2.3333. "apple" is in 2 of 3: ln(1 + 1.5 ÷ 2.5) = ln 1.6 = 0.470004; "red" in 1: ln(1 + 2.5 ÷ 1.5) = 0.980829.
 // "red apple" (2 words): 1 × 2.2 ÷ (1 + 1.2 × (0.25 + 0.75 × 2 ÷ 2.3333)) = 2.2 ÷ 2.071429 = 1.062069 → apple 0.4992, red 1.0417: 1.5409.
 // "green apple pie" (3 words): 2.2 ÷ (1 + 1.2 × (0.25 + 0.75 × 3 ÷ 2.3333)) = 2.2 ÷ 2.457143 = 0.895349 × 0.470004 = 0.4208.
 const docs=[{t:'red apple'},{t:'green apple pie'},{t:'blue sky'}];
 assert.deepEqual(t('text.search',{rows:docs,query:'Red  apple!'}),{rows:[{t:'red apple',score:1.5409,matched:['red','apple']},{t:'green apple pie',score:0.4208,matched:['apple']}],n:2,of:3,words:[{word:'red',rows:1},{word:'apple',rows:2}],k1:1.2,b:0.75});
 // with b = 0 length does not count: tf 1 gives 1 × 2.2 ÷ 2.2 = 1, so the score is the words' weights: 0.980829 + 0.470004 = 1.4508, and 0.47
 assert.deepEqual(t('text.search',{rows:docs,query:'red apple',b:0,as:'bm'}).rows.map(r=>r.bm),[1.4508,0.47]);
 // every word wanted: only the first; top 1; a field that counts three times has tf 3 and length 6 (the mean 7, so the same 0.892857): 0.470004 × 3 × 2.2 ÷ (3 + 1.2 × 0.892857) = 0.470004 × 1.621053 = 0.7619
 assert.deepEqual([t('text.search',{rows:docs,query:'red apple',match:'every'}).n,t('text.search',{rows:docs,query:'apple',top:1}).rows.length,t('text.search',{rows:docs,query:'apple',weights:{t:3}}).rows[0].score],[1,1,0.7619]);
 assert.deepEqual(t('text.search',{rows:[],query:'apple'}),{rows:[],n:0,of:0,words:[{word:'apple',rows:0}],k1:1.2,b:0.75});
 assert.deepEqual(t('text.search',{rows:[{t:'数据平台'},{t:'平台'}],query:'数据'}).rows.map(r=>r.t),['数据平台']);
 assert.throws(()=>t('text.search',{rows:docs}),/query is what is looked for/);assert.throws(()=>t('text.search',{rows:docs,query:'?!'}),/no word to look for/);assert.throws(()=>t('text.search',{rows:docs,query:'a',b:2}),/b is how much a long text is marked down/);
 assert.throws(()=>t('text.search',{rows:docs,query:'a',match:'most'}),/match is "any"/);assert.throws(()=>t('text.search',{rows:docs,query:'a',weights:{t:0}}),/weights says which fields count for more/);
 // "Late" begins at 29 and "invoices" ends at 42: 13 characters. A window of 30 leaves 17 over, 8 before: from 21 ("Monday.") to 51, which falls
 // inside "chased" and is drawn back to the space at 46. The first "Invoices" (0–8) is outside; the window from it would hold one word, not two.
 const body='Invoices are sent on Monday. Late invoices are chased by phone after ten days. Nobody likes a late payment.';
 assert.deepEqual(t('text.snippet',{text:body,query:'late invoices',size:30}),{snippet:'…Monday. **Late** **invoices** are…',found:['late','invoices'],hits:2,from:21});
 // one word found (the first of the two "late"): 4 characters, 13 before it: from 16, inside "sent", moved on to "on" at 18; to 46. "invoices" was not asked for.
 assert.deepEqual(t('text.snippet',{text:body,query:'LATE zebra',size:30,mark:['<b>','</b>']}),{snippet:'…on Monday. <b>Late</b> invoices are…',found:['late'],hits:1,from:18});
 // none of the words: the beginning, cut at the space at 20, nothing marked; a text shorter than the window comes whole
 assert.deepEqual(t('text.snippet',{text:body,query:'zebra',size:20}),{snippet:'Invoices are sent on…',found:[],hits:0,from:0});
 assert.deepEqual(t('text.snippet',{text:'A café in town',query:'cafe'}),{snippet:'A **café** in town',found:['cafe'],hits:1,from:0});
 assert.deepEqual(t('text.snippet',{rows:[{b:'pay the late fee'},{b:'nothing here'},{b:null}],field:'b',query:'late',as:'why'}),{rows:[{b:'pay the late fee',why:'pay the **late** fee'},{b:'nothing here',why:'nothing here'},{b:null,why:null}],n:1});
 assert.throws(()=>t('text.snippet',{query:'late'}),/Give a text/);assert.throws(()=>t('text.snippet',{text:body,query:'late',size:5}),/size is a whole number from 20 to 2000/);assert.throws(()=>t('text.snippet',{text:body,query:'late',mark:'*'}),/mark is what goes before and after/);
 // Row 1 has "invoice", "acme corp" side by side, no "draft", and is open. Row 3 has "draft". Row 2 has no "acme corp". Row 4 no "invoice".
 const R=[{t:'Late invoice from Acme Corp',s:'open',amt:120},{t:'Invoice paid late',s:'closed',amt:80},{t:'Acme corp draft invoice',s:'open',amt:300},{t:'Reminder for Beta Ltd',s:'open',amt:50}];
 assert.deepEqual(t('text.query',{rows:R,query:'invoice "acme corp" -draft s:open'}),{parts:[{says:'invoice',kind:'word'},{says:'acme corp',kind:'phrase'},{says:'draft',kind:'word',not:true},{says:'open',kind:'word',field:'s'}],rows:[R[0]],n:1,of:4});
 // "late" or "reminder", and at least 80: rows 1 (late, 120) and 2 (late, 80); row 4 is a reminder but of 50
 const either=t('text.query',{rows:R,query:'late OR reminder amt:>=80'});assert.deepEqual([either.parts,either.rows],[[{says:'late',kind:'word',either:1},{says:'reminder',kind:'word',either:1},{says:'>=80',kind:'compare',field:'amt'}],[R[0],R[1]]]);
 assert.deepEqual([t('text.query',{rows:R,query:'remind*'}).rows,t('text.query',{rows:R,query:'-invoice'}).rows,t('text.query',{rows:R,query:'paid',fields:['s']}).n,t('text.query',{rows:R,query:'http://x'}).parts],[[R[3]],[R[3]],0,[{says:'http://x',kind:'phrase'}]]);
 assert.deepEqual(t('text.query',{rows:[{d:'2026-03-05'},{d:'2026-04-01'}],query:'d:<=2026-03-31'}).n,1);
 // with no rows, only what was understood; signs with no letters are named
 assert.deepEqual(t('text.query',{query:'a:b !! -c'}),{parts:[{says:'b',kind:'word',field:'a'},{says:'c',kind:'word',not:true}],not_read:['!!']});
 assert.throws(()=>t('text.query',{query:'!!'}),/no word to look for/);assert.throws(()=>t('text.query',{}),/query is what is looked for/);assert.throws(()=>t('text.query',{query:'a',rows:'x'}),/rows is a list of rows/);
});

test('a misspelt word put right, completions, synonyms, runs of letters, names by their sound',()=>{
 // Known: receive ×2, recipe, relieve, invoice ×3, voice. "recieve" → receive by one swap (1 edit, used twice), relieve by one letter (1, once),
 // recipe by two (e→p, v out). "invoise" → invoice (s→c); voice is 3 away. "now" (3 letters: 1 edit allowed) has nothing near. Digits are left.
 const known=['receive','receive','recipe','relieve','invoice','invoice','invoice','voice'];
 assert.deepEqual(t('text.suggest',{query:'Recieve invoise now 2026',known}),{words:[{word:'recieve',known:false,suggestions:[{word:'receive',distance:1,uses:2},{word:'relieve',distance:1,uses:1},{word:'recipe',distance:2,uses:1}]},{word:'invoise',known:false,suggestions:[{word:'invoice',distance:1,uses:3}]},{word:'now',known:false,suggestions:[]},{word:'2026',known:true}],did_you_mean:'receive invoice now 2026',vocabulary:5});
 assert.deepEqual(t('text.suggest',{query:'recieve',known,most:1,top:1}).words[0].suggestions,[{word:'receive',distance:1,uses:2}]);
 // nothing to put right: null; the words of a field of rows serve as well
 assert.deepEqual([t('text.suggest',{query:'voice recipe',known}).did_you_mean,t('text.suggest',{query:'acmee',rows:[{n:'Acme Corp'},{n:'Beta'}],field:'n'}).did_you_mean,t('text.suggest',{query:'x',known:[]}).words],[null,'acme',[{word:'x',known:false,suggestions:[]}]]);
 assert.throws(()=>t('text.suggest',{query:'x'}),/Give the words or names that exist/);assert.throws(()=>t('text.suggest',{query:'x',known:'invoice'}),/known is the list of words or names/);assert.throws(()=>t('text.suggest',{query:'x',known,most:5}),/most is a whole number from 1 to 3/);
 // "Inventory" three times, "Invoice" twice (any capitals) begin with "inv"; "Late invoice" has a later word that does; "Index" does not.
 const names=[{n:'Invoice',w:10},{n:'invoice',w:5},{n:'Inventory',w:3},{n:'Late invoice',w:1},{n:'Index',w:9},{n:'Inventory',w:1},{n:'Inventory',w:null},{n:null,w:4}];
 assert.deepEqual(t('text.autocomplete',{prefix:'Inv',rows:names,field:'n'}),{completions:[{value:'Inventory',uses:3,at:'start'},{value:'Invoice',uses:2,at:'start'},{value:'Late invoice',uses:1,at:'word'}],n:3});
 // by the weight of each: Invoice 10 + 5 = 15, Inventory 3 + 1 + nothing = 4
 assert.deepEqual(t('text.autocomplete',{prefix:'inv',rows:names,field:'n',weight:'w',top:2}),{completions:[{value:'Invoice',uses:15,at:'start'},{value:'Inventory',uses:4,at:'start'}],n:3});
 assert.deepEqual([t('text.autocomplete',{prefix:'z',known:['Alpha']}),t('text.autocomplete',{prefix:'be',known:['Beta','Bern','beta']}).completions.map(c=>c.value)],[{completions:[],n:0},['Beta','Bern']]);
 assert.throws(()=>t('text.autocomplete',{known:['a']}),/prefix is what has been typed so far/);assert.throws(()=>t('text.autocomplete',{prefix:'a'}),/Give the words or names that exist/);assert.throws(()=>t('text.autocomplete',{prefix:'a',known:['a'],top:0}),/top is a whole number from 1 to 100/);
 // "late" takes overdue; "invoice" bill and receipt; the phrase "new york" takes NYC before "new" alone could: four added.
 const synonyms={late:['overdue'],invoice:['bill','receipt'],'new york':'NYC'};
 assert.deepEqual(t('text.synonyms',{query:'Late invoice New York',synonyms}),{terms:[{term:'late',also:['overdue']},{term:'invoice',also:['bill','receipt']},{term:'new york',also:['nyc']}],expanded:'late OR overdue invoice OR bill OR receipt "new york" OR nyc',flat:'late overdue invoice bill receipt new york nyc',added:4});
 // one way unless said: "bill" brings nothing — both ways it brings "invoice" and its fellow "receipt"
 assert.deepEqual([t('text.synonyms',{query:'bill paid',synonyms}),t('text.synonyms',{query:'bill',synonyms,both_ways:true}).terms],[{terms:[{term:'bill'},{term:'paid'}],expanded:'bill paid',flat:'bill paid',added:0},[{term:'bill',also:['invoice','receipt']}]]);
 // what it gives is read by text.query as it was meant: the row with "bill" is found by "invoice"
 assert.deepEqual(t('text.query',{rows:[{t:'An overdue bill'},{t:'A late lunch'}],query:t('text.synonyms',{query:'late invoice',synonyms}).expanded}).rows,[{t:'An overdue bill'}]);
 assert.throws(()=>t('text.synonyms',{query:'a'}),/synonyms maps a word or phrase/);assert.throws(()=>t('text.synonyms',{query:'a',synonyms:{a:[1]}}),/synonyms maps a word or phrase/);assert.throws(()=>t('text.synonyms',{synonyms}),/query is what is looked for/);
 // banana: ba an na an na; bandana: ba an nd da an na. an 2 + 2 = 4, na 2 + 1 = 3, ba 1 + 1 = 2, da 1, nd 1 — each in both texts but da and nd.
 assert.deepEqual(t('text.ngrams',{values:['Banana','bandana'],n:2}),{grams:[{gram:'an',uses:4,texts:2},{gram:'na',uses:3,texts:2},{gram:'ba',uses:2,texts:2},{gram:'da',uses:1,texts:1},{gram:'nd',uses:1,texts:1}],n:5,texts:2,by:'letters'});
 assert.deepEqual(t('text.ngrams',{rows:[{s:'late invoice sent'},{s:'Late invoice paid'},{s:null}],field:'s',by:'words',top:1}),{grams:[{gram:'late invoice',uses:2,texts:2}],n:3,texts:2,by:'words'});
 // threes by default: "ab" is too short for any
 assert.deepEqual([t('text.ngrams',{values:['ab']}),t('text.ngrams',{values:['abcd']}).grams.map(g=>g.gram)],[{grams:[],n:0,texts:0,by:'letters'},['abc','bcd']]);
 assert.throws(()=>t('text.ngrams',{values:['a'],n:9}),/n is a whole number from 1 to 5/);assert.throws(()=>t('text.ngrams',{values:['a'],by:'lines'}),/by is "letters"/);assert.throws(()=>t('text.ngrams',{}),/Give values/);
 // Soundex. Robert: R, b 1, r 6, t 3. Rupert: R, p 1, r 6, t 3. Ashcraft: A, s 2 (h does not part it from c 2), r 6, f 1. Tymczak: T, m 5, c 2 (z the same), k 2 after
 // the vowel. Pfister: P (f is of P's kind), s 2, t 3, r 6. Honeyman: H, n 5, m 5, n 5. O'Brien Smith: OBRIEN is O, b 1, r 6, n 5; SMITH is S, m 5, t 3, 0.
 assert.deepEqual(t('text.phonetic',{values:['Robert','Rupert','Ashcraft','Tymczak','Pfister','Honeyman','王',''," O'Brien Smith"]}),{values:['R163','R163','A261','T522','P236','H555',null,null,'O165 S530'],same:[{key:'R163',values:['Robert','Rupert']}],not_read:1});
 // Metaphone. Smith, Smyth: S M and TH as 0. Philip(p): PH as F, L, P. (K)night: N, GH silent, T. Wright: R T. Catherine, Katherine: K, TH as 0, R, N.
 assert.deepEqual(t('text.phonetic',{values:['Smith','Smyth','Philip','Phillip','Knight','Night','Wright','Catherine','Katherine'],method:'metaphone'}).values,['SM0','SM0','FLP','FLP','NT','NT','RT','K0RN','K0RN']);
 assert.deepEqual(t('text.phonetic',{rows:[{who:'Zoë'},{who:null}],field:'who'}),{rows:[{who:'Zoë',who_sound:'Z000'},{who:null,who_sound:null}],same:[]});
 assert.throws(()=>t('text.phonetic',{values:['a'],method:'nysiis'}),/method is "soundex"/);assert.throws(()=>t('text.phonetic',{values:'Smith'}),/values is a list/);
});

test('two lists matched on several fields, the copies of one thing merged',()=>{
 // name counts twice. 1: "acme corp" and "paris" both the same once normalised: 1. 2: against "Lyons" the city is 1 − 1 ÷ 5 = 0.8: (2 + 0.8) ÷ 3 = 0.9333;
 // against "Beta Ltd." in "Lyon" 1 — ahead by 0.0667, more than 0.05: matched. 3: two right rows at 1: ambiguous. 4: nothing near. Right rows 2, 4, 5 unused.
 const left=[{name:'Acme Corp',city:'Paris'},{name:'Beta Ltd',city:'Lyon'},{name:'Gamma',city:'Nice'},{name:'Delta',city:'Rome'}];
 const right=[{name:'ACME Corp.',city:'paris',id:1},{name:'Beta Ltd',city:'Lyons',id:2},{name:'Beta Ltd.',city:'Lyon',id:3},{name:'Gamma',city:'Nice',id:4},{name:'GAMMA',city:'nice',id:5}];
 assert.deepEqual(t('match.records',{left,right,on:['name','city'],weights:{name:2},take:['id']}),{rows:[
  {name:'Acme Corp',city:'Paris',id:1,match_state:'matched',match_score:1,match_row:1,match_by:{name:1,city:1}},{name:'Beta Ltd',city:'Lyon',id:3,match_state:'matched',match_score:1,match_row:3,match_by:{name:1,city:1}},
  {name:'Gamma',city:'Nice',match_state:'ambiguous',match_score:1,candidates:[{row:4,score:1},{row:5,score:1}]},{name:'Delta',city:'Rome',match_state:'none',match_score:null}],matched:2,ambiguous:1,none:1,right_unused:3,twice:[]});
 // the runner-up must be 0.1 behind: 0.0667 is not enough
 assert.deepEqual(t('match.records',{left:left.slice(1,2),right,on:['name','city'],weights:{name:2},gap:0.1}).rows[0],{name:'Beta Ltd',city:'Lyon',match_state:'ambiguous',match_score:1,candidates:[{row:3,score:1},{row:2,score:0.9333}]});
 // fields under other names; empty on both sides is left out (1), empty on one side counts 0 ((1 + 0) ÷ 2 = 0.5, under 0.8); two left rows on one right row
 const m=t('match.records',{left:[{n:'Acme',c:null},{n:'ACME',c:''},{n:'Acme',c:'Oslo'}],right:[{company:'acme',town:''}],on:{n:'company',c:'town'},take:['town','company']});
 assert.deepEqual([m.rows.map(r=>[r.match_state,r.match_score]),m.twice,m.rows[0].town,m.right_unused],[[['matched',1],['matched',1],['none',null]],[{right:1,left:[1,2]}],'',0]);
 assert.deepEqual(t('match.records',{left:[],right:[],on:'name'}),{rows:[],matched:0,ambiguous:0,none:0,right_unused:0,twice:[]});
 assert.throws(()=>t('match.records',{left,right}),/on says which fields are compared/);assert.throws(()=>t('match.records',{left,right,on:['name'],weights:{city:2}}),/weights says which of the fields in on/);
 assert.throws(()=>t('match.records',{left,right,on:['name'],least:2}),/least is the lowest score/);assert.throws(()=>t('match.records',{left:Array.from({length:1001},()=>({})),right:Array.from({length:1000},()=>({})),on:'name'}),/more than 1,000,000 pairs/);
 // Rows 1, 2, 3 share an email (capitals aside). In order of "seen": 1 (Jan), 3 (Feb), 2 (Mar). email: "a@x.com" twice against "A@x.com" once. name: the longest.
 // phone: the last filled — row 2 has none, so row 3's. seen: all differ, so the first. note: only row 2 has one. Four fields disagreed.
 const copies=[{email:'A@x.com',name:'Ann Lee',phone:'111',seen:'2026-01-01'},{email:'a@x.com',name:'Ann Marie Lee',phone:null,seen:'2026-03-01',note:'vip'},{email:'a@x.com',name:'Ann L.',phone:'222',seen:'2026-02-01'},{email:'b@x.com',name:'Bob',phone:'333',seen:'2026-01-05'},{email:null,name:'No mail'}];
 assert.deepEqual(t('match.merge',{rows:copies,by:'email',prefer:{phone:'last',name:'longest',otherwise:'commonest'},order:'seen'}),{rows:[{email:'a@x.com',name:'Ann Marie Lee',phone:'222',seen:'2026-01-01',note:'vip'},copies[3],copies[4]],n:3,merged:2,groups:[{rows:[1,2,3],differed:['email','name','phone','seen']}],conflicts:4});
 // one rule for every field, as given: "last" takes row 3's, but the name of row 3 and the note of row 2 (the only one)
 assert.deepEqual(t('match.merge',{rows:copies.slice(0,3),by:['email'],prefer:'last'}).rows,[{email:'a@x.com',name:'Ann L.',phone:'222',seen:'2026-02-01',note:'vip'}]);
 assert.deepEqual([t('match.merge',{rows:[{k:'a',v:3},{k:'A',v:'10'},{k:'a',v:null}],by:'k',prefer:{v:'highest'}}).rows,t('match.merge',{rows:[{k:null},{k:''}],by:'k'}).n,t('match.merge',{rows:[],by:'k'})],[[{k:'a',v:'10'}],2,{rows:[],n:0,merged:0,groups:[],conflicts:0}]);
 assert.throws(()=>t('match.merge',{rows:copies}),/by is a field, or a list of fields/);assert.throws(()=>t('match.merge',{rows:copies,by:'email',prefer:'best'}),/prefer is how a field's value is chosen/);assert.throws(()=>t('match.merge',{rows:copies,by:'email',prefer:{phone:'newest'}}),/prefer is how a field's value is chosen/);
});

test('names of people, addresses, check digits, quantities with their units',()=>{
 const n=t('clean.names',{values:['  dr. john  ronald SMITH jr ','van der Berg, anna','ludwig van beethoven',"o'BRIEN-smith, MARY",'Madonna','John Smith, Jr.','mcdonald, ronald','J. R. R. Tolkien','王小明',7,null]});
 // a title, a given name, a middle name, a family name and a suffix; "Family, Given" turned round; "van" goes with the family name
 assert.deepEqual(n.values.slice(0,3),[{full:'Dr John Ronald Smith Jr',title:'Dr',given:'John',middle:'Ronald',family:'Smith',suffix:'Jr',initials:'JRS',sort:'Smith, John Ronald'},
  {full:'Anna van der Berg',title:null,given:'Anna',middle:null,family:'van der Berg',suffix:null,initials:'AB',sort:'van der Berg, Anna'},{full:'Ludwig van Beethoven',title:null,given:'Ludwig',middle:null,family:'van Beethoven',suffix:null,initials:'LB',sort:'van Beethoven, Ludwig'}]);
 assert.deepEqual(n.values.slice(3,8).map(p=>[p.full,p.given,p.family,p.suffix,p.initials]),[["Mary O'Brien-Smith",'Mary',"O'Brien-Smith",null,'MO'],['Madonna','Madonna',null,null,'M'],['John Smith Jr','John','Smith','Jr','JS'],['Ronald McDonald','Ronald','McDonald',null,'RM'],['J. R. R. Tolkien','J.','Tolkien',null,'JRRT']]);
 // a Chinese name is kept whole; a number is not a name; nothing stays nothing
 assert.deepEqual([n.values[8],n.values.slice(9),n.not_split,n.not_read],[{full:'王小明',title:null,given:null,middle:null,family:null,suffix:null,initials:null,sort:'王小明'},[null,null],1,1]);
 assert.deepEqual(t('clean.names',{rows:[{who:'DeShawn JONES'},{who:''}],field:'who'}),{rows:[{who:'DeShawn JONES',who_full:'DeShawn Jones',who_title:null,who_given:'DeShawn',who_middle:null,who_family:'Jones',who_suffix:null,who_initials:'DJ',who_sort:'Jones, DeShawn'},
  {who:'',who_full:null,who_title:null,who_given:null,who_middle:null,who_family:null,who_suffix:null,who_initials:null,who_sort:null}]});
 assert.throws(()=>t('clean.names',{}),/Give values/);assert.throws(()=>t('clean.names',{values:'Ann'}),/values is a list/);
 // "st" before a name is Saint, at the end of its part Street; "apt" is written out; the UK postcode is found, set in capitals with its space, and taken out of the parts
 assert.deepEqual(t('clean.address',{values:['  12 st james ST.,apt 4 ,  LONDON  sw1a1aa '],country:'UK'}),{values:[{address:'12 Saint James Street, Apartment 4, London SW1A 1AA',postcode:'SW1A 1AA',parts:['12 Saint James Street','Apartment 4','London'],key:'12 saint james street apartment 4 london sw1a 1aa'}],with_postcode:1});
 // "nw" in capitals, "DC" kept; a house number of five digits at the start is not a postcode
 assert.deepEqual(t('clean.address',{values:['1600 pennsylvania ave nw, washington, DC 20500-0003','5 high rd','12345 main st',null,'..'],country:'us'}).values.map(v=>v&&[v.address,v.postcode]),[['1600 Pennsylvania Avenue NW, Washington, DC 20500-0003','20500-0003'],['5 High Road',null],['12345 Main Street',null],null,['..',null]]);
 // no country said: the UK form and the Japanese one are recognised; the caller's own short forms; a postcode before the town stays before it
 assert.deepEqual([t('clean.address',{values:['10 downing st, london SW1A 2AA','1 chome, tokyo 100-0001']}).values.map(v=>v.postcode),t('clean.address',{rows:[{a:'haupt str 5, 10115 berlin'}],field:'a',country:'DE',abbreviations:{str:'Straße'}})],
  [['SW1A 2AA','100-0001'],{rows:[{a:'haupt str 5, 10115 berlin',a_clean:'Haupt Straße 5, 10115 Berlin',a_postcode:'10115',a_key:'haupt straße 5 10115 berlin'}],with_postcode:1}]);
 assert.throws(()=>t('clean.address',{values:['x'],country:'Narnia'}),/country is the country whose form of postcode/);assert.throws(()=>t('clean.address',{values:['x'],abbreviations:['st']}),/abbreviations says how the caller's own short forms/);
 // EAN-13 4006381333931: from the right before the last, × 3 and × 1: (3+3+3+8+6+0) × 3 = 69, + (9+3+1+3+0+4) = 20: 89 → the last is 1.
 assert.deepEqual(t('clean.codes',{values:['4006381333931','4006381333932','400638133393','40063813339AB',' ',null],kind:'ean13'}),{values:[{value:'4006381333931',ok:true},{value:'4006381333932',ok:false,why:'check digit'},{value:'400638133393',ok:false,why:'length'},{value:'40063813339AB',ok:false,why:'not digits'},null,null],ok:1,not_ok:3,empty:2});
 // EAN-8 7351353: 3×(3+3+5+7) = 54 + (5+1+3) = 63 → 7. UPC 03600029145: 3×(5+1+2+0+6+0) = 42 + (4+9+0+0+3) = 16: 58 → 2.
 assert.deepEqual([t('clean.codes',{values:['73513537'],kind:'ean8'}).ok,t('clean.codes',{values:['036000291452','036000291453'],kind:'upc'}).values.map(v=>v.ok)],[1,[true,false]]);
 // ISBN-10 0-306-40615-2: 0×10 + 3×9 + 0×8 + 6×7 + 4×6 + 0×5 + 6×4 + 1×3 + 5×2 + 2×1 = 132 = 12 × 11. ISBN-13 978-0-306-40615-7: (9+8+3+6+0+1) + 3×(7+0+0+4+6+5) = 27 + 66 = 93 → 7.
 assert.deepEqual([t('clean.codes',{values:['0-306-40615-2','ISBN 978-0-306-40615-7','0-306-40615-3'],kind:'isbn'}).values,t('clean.codes',{values:['4006381333931'],kind:'isbn13'}).values[0].why,t('clean.codes',{values:['030640615X'],kind:'isbn10'}).values[0].why],
  [[{value:'0306406152',ok:true},{value:'9780306406157',ok:true},{value:'0306406153',ok:false,why:'check digit'}],'prefix','check digit']);
 // Luhn 79927398713, from the right: 3, 1→2, 7, 8→16→7, 9, 3→6, 7, 2→4, 9, 9→18→9, 7: 3+2+7+7+9+6+7+4+9+9+7 = 70.
 assert.deepEqual(t('clean.codes',{rows:[{c:'7992 7398 713'},{c:'79927398710'},{c:'1234'}],field:'c',kind:'luhn'}),{rows:[{c:'7992 7398 713',c_ok:true},{c:'79927398710',c_ok:false,c_why:'check digit'},{c:'1234',c_ok:false,c_why:'length'}],ok:1,not_ok:2,empty:0});
 // The IBAN every guide shows, GB82 WEST 1234 5698 7654 32: 22 characters as Britain uses, and 3214282912345698765432161182 leaves 1 over 97.
 assert.deepEqual(t('clean.codes',{values:['GB82 WEST 1234 5698 7654 32','gb82west12345698765433','DE89370400440532013000','GB82WEST123456987654','xx'],kind:'iban'}).values.map(v=>v.ok||v.why),[true,'check digit',true,'length','form']);
 assert.throws(()=>t('clean.codes',{values:['1']}),/kind is the sort of code checked/);assert.throws(()=>t('clean.codes',{values:['1'],kind:'toString'}),/kind is the sort of code checked/);
 // To kg: 12; 500 g = 0.5; 2.5 lb × 0.45359237 = 1.133981; 1,200 g = 1.2: 14.833981 in all. Litres, fluid ounces and m² are not masses. "two kg" and a bare 7 are not read.
 assert.deepEqual(t('clean.units',{values:['12 kg','500g','2.5 lbs','1,200 grams','3.5 l','two kg',7,null,'3 fl oz','12 m²'],to:'KG'}),{values:[{amount:12,unit:'kg',family:'mass',converted:12},{amount:500,unit:'g',family:'mass',converted:0.5},{amount:2.5,unit:'lb',family:'mass',converted:1.133981},{amount:1200,unit:'g',family:'mass',converted:1.2},
  {amount:3.5,unit:'l',family:'volume',converted:null},null,null,null,{amount:3,unit:'floz',family:'volume',converted:null},{amount:12,unit:'m2',family:'area',converted:null}],read:7,not_read:2,empty:1,units:{kg:1,g:2,lb:1,l:1,floz:1,m2:1},to:'kg',total:14.833981,other_family:3});
 // the continental way: the comma is the decimal mark; 5 ft = 1.524 m, 12 in = 0.3048 m
 assert.deepEqual([t('clean.units',{values:['1,5 kg','1.200,5 g'],decimal:','}).values.map(v=>v.amount),t('clean.units',{rows:[{h:'5 feet'},{h:'12 in'},{h:'tall'}],field:'h',to:'m'})],[[1.5,1200.5],{rows:[{h:'5 feet',h_amount:5,h_unit:'ft',h_m:1.524},{h:'12 in',h_amount:12,h_unit:'in',h_m:0.3048},{h:'tall',h_amount:null,h_unit:null,h_m:null}],read:2,not_read:1,empty:0,units:{ft:1,in:1},to:'m',total:1.8288,other_family:0}]);
 assert.deepEqual(t('clean.units',{values:[]}),{values:[],read:0,not_read:0,empty:0,units:{}});
 assert.throws(()=>t('clean.units',{values:['1 kg'],to:'stone'}),/to is the unit the amounts are brought to/);assert.throws(()=>t('clean.units',{values:['1 kg'],decimal:';'}),/decimal is the decimal mark/);
});

test('nothing, yes and no, web addresses, characters that look alike',()=>{
 // a: " x " trimmed, "-" and the caller's "TBC" emptied. b: "N/A" emptied. c: only spaces and "none" emptied; the 0 is an answer and stays.
 assert.deepEqual(t('clean.blanks',{rows:[{a:' x ',b:'N/A',c:0},{a:'-',b:'ok',c:'  '},{a:'TBC',b:null,c:'none'}],also:['tbc']}),{rows:[{a:'x',b:null,c:0},{a:null,b:'ok',c:null},{a:null,b:null,c:null}],fields:[{field:'a',blanked:2,trimmed:1},{field:'b',blanked:1,trimmed:0},{field:'c',blanked:2,trimmed:0}],blanked:5,trimmed:1});
 assert.deepEqual([t('clean.blanks',{rows:[{a:' x ',b:'n/a'}],fields:'b',trim:false}),t('clean.blanks',{rows:[{a:' x '}],trim:false}),t('clean.blanks',{rows:[]})],[{rows:[{a:' x ',b:null}],fields:[{field:'b',blanked:1,trimmed:0}],blanked:1,trimmed:0},{rows:[{a:' x '}],fields:[],blanked:0,trimmed:0},{rows:[],fields:[],blanked:0,trimmed:0}]);
 assert.throws(()=>t('clean.blanks',{rows:[{}],also:[{}]}),/also is a list of up to 100 words/);assert.throws(()=>t('clean.blanks',{rows:[{}],fields:[]}),/fields is a field, or a list of fields/);
 // true: Yes, y, TRUE, 1, on — five. false: no, N, 0, false — four. Empty: "" and null. "maybe" and "2" are neither.
 assert.deepEqual(t('clean.flags',{values:['Yes',' y ','TRUE',1,'no','N',0,false,'maybe','',null,'on','2']}),{values:[true,true,true,true,false,false,false,false,null,null,null,true,null],yes:5,no:4,empty:2,not_read:['maybe','2'],left_out:2});
 assert.deepEqual(t('clean.flags',{rows:[{p:'Paid'},{p:'owing'},{p:'是'}],field:'p',yes:['paid'],no:'owing'}),{rows:[{p:'Paid',p_flag:true},{p:'owing',p_flag:false},{p:'是',p_flag:true}],yes:2,no:1,empty:0});
 // the caller's word comes first: here "x" means no
 assert.deepEqual([t('clean.flags',{values:['x'],no:['x']}).values,t('clean.flags',{values:[]})],[[false],{values:[],yes:0,no:0,empty:0}]);
 assert.throws(()=>t('clean.flags',{values:['x'],yes:[[1]]}),/yes is a list of up to 100 words/);assert.throws(()=>t('clean.flags',{rows:[{p:1}],field:'p',as:'Is Paid'}),/as is the name the new field takes/);
 // small letters for scheme and host, port 443 and #top off, utm_source and fbclid off, a before b, no slash at the end; the bare "www.example.com/Path?b=2&a=1" comes to the same page
 const u=t('clean.urls',{values:[' HTTPS://WWW.Example.com:443/Path/?utm_source=x&b=2&a=1&fbclid=zz#top ','www.example.com/Path?b=2&a=1','example.com','not a url','mailto:a@b.c','hello',null,'shop.example.com:8080/a?ref=1']});
 assert.deepEqual(u,{values:[{url:'https://www.example.com/Path?a=1&b=2',domain:'example.com',ok:true},{url:'https://www.example.com/Path?a=1&b=2',domain:'example.com',ok:true},{url:'https://example.com/',domain:'example.com',ok:true},{url:null,domain:null,ok:false},{url:null,domain:null,ok:false},{url:null,domain:null,ok:false},null,
  {url:'https://shop.example.com:8080/a?ref=1',domain:'shop.example.com',ok:true}],ok:4,not_ok:3,empty:1,distinct:3});
 assert.deepEqual(t('clean.urls',{rows:[{l:'http://Example.com/a/?REF=9&q=1'},{l:''}],field:'l',drop:['ref']}),{rows:[{l:'http://Example.com/a/?REF=9&q=1',l_clean:'http://example.com/a?q=1',l_domain:'example.com',l_ok:true},{l:'',l_clean:null,l_domain:null,l_ok:null}],ok:1,not_ok:0,empty:1,distinct:1});
 assert.throws(()=>t('clean.urls',{values:['a.com'],drop:[{}]}),/drop is a list of up to 100 words/);assert.throws(()=>t('clean.urls',{rows:[{}]}),/Give values/);
 // one zero-width space out, the accent joined to its e, two curly quotes, one no-break space, one long dash, two full-width letters
 assert.deepEqual(t('clean.chars',{values:['Zo\u200Be\u0301 said \u201Chi\u201D\u00A0\u2014 \uFF4F\uFF4B',5,'plain']}),{values:['Zoé said "hi" - ok',5,'plain'],changed:1,invisible:1,spaces:1,quotes:2,dashes:1,width:2,composed:1});
 // what the caller keeps is left; Chinese punctuation is not narrowed; written back to the field, or beside it
 assert.deepEqual([t('clean.chars',{values:['\u201Ca\u201D \u2013 b'],keep:['quotes']}).values,t('clean.chars',{values:['好\uFF0C\uFF21']}).values,t('clean.chars',{rows:[{s:' a\uFEFF '},{s:null}],field:'s'}).rows,t('clean.chars',{rows:[{s:'a\r\nb'}],field:'s',as:'tidy'}).rows],
  [['\u201Ca\u201D - b'],['好\uFF0CA'],[{s:'a'},{s:null}],[{s:'a\r\nb',tidy:'a\nb'}]]);
 assert.throws(()=>t('clean.chars',{values:['a'],keep:['accents']}),/keep names what is left as it is/);assert.throws(()=>t('clean.chars',{}),/Give values/);
});

test('the counts of a filter panel, rows ranked on several measures',()=>{
 // Five rows: open 3, closed 2; Paris 3, Lyon 1, one with no city; tag a on rows 1 and 2, b on 1 and 4, rows 3 and 5 with none.
 const F=[{s:'open',c:'Paris',t:['a','b']},{s:'open',c:'Lyon',t:['a']},{s:'closed',c:'Paris',t:[]},{s:'open',c:'Paris',t:['b']},{s:'closed',c:null}];
 assert.deepEqual(t('rows.facets',{rows:F,fields:['s','c','t']}),{n:5,of:5,facets:[{field:'s',values:[{value:'open',n:3},{value:'closed',n:2}]},{field:'c',values:[{value:'Paris',n:3},{value:'Lyon',n:1}],empty:1},{field:'t',values:[{value:'a',n:2},{value:'b',n:2}],empty:2}]});
 // "open" chosen: three rows are in. The status counts stay as they were (its own choice does not narrow it); cities and tags are counted over the open rows.
 assert.deepEqual(t('rows.facets',{rows:F,fields:['s','c','t'],where:{s:'open'}}),{n:3,of:5,facets:[{field:'s',values:[{value:'open',n:3,chosen:true},{value:'closed',n:2}]},{field:'c',values:[{value:'Paris',n:2},{value:'Lyon',n:1}]},{field:'t',values:[{value:'a',n:2},{value:'b',n:2}]}]});
 // "open" and "Lyon": one row. Status over the Lyon rows: open 1. City over the open rows: Paris 2, Lyon 1. Tags over both: a 1.
 assert.deepEqual(t('rows.facets',{rows:F,fields:['s','c','t'],where:{s:'open',c:['Lyon']}}),{n:1,of:5,facets:[{field:'s',values:[{value:'open',n:1,chosen:true}]},{field:'c',values:[{value:'Paris',n:2},{value:'Lyon',n:1,chosen:true}]},{field:'t',values:[{value:'a',n:1}]}]});
 assert.deepEqual([t('rows.facets',{rows:F,fields:'c',top:1}).facets,t('rows.facets',{rows:F,fields:'t',where:{t:['a','b']}}).n,t('rows.facets',{rows:[],fields:'c'})],[[{field:'c',values:[{value:'Paris',n:3}],more:1,empty:1}],3,{n:0,of:0,facets:[{field:'c',values:[]}]}]);
 assert.throws(()=>t('rows.facets',{rows:F}),/fields is a field, or a list of fields/);assert.throws(()=>t('rows.facets',{rows:F,fields:'s',where:['open']}),/where says what has been chosen so far/);assert.throws(()=>t('rows.facets',{rows:F,fields:'s',top:0}),/top is a whole number from 1 to 1000/);
 // Among A, B, C (D has no price): rating from 3 to 4.5 — A 1, B 0.6667, C 0; price from 50 to 100, less being better — A 0, B 1, C 0.5.
 // Shares 0.6 and 0.4: B = 0.4 + 0.4 = 0.8; A = 0.6 + 0 = 0.6; C = 0 + 0.2 = 0.2.
 const offers=[{id:'A',r:4.5,p:100},{id:'B',r:4,p:50},{id:'C',r:3,p:75},{id:'D',r:5,p:null}];
 assert.deepEqual(t('rows.rank',{rows:offers,by:{r:0.6,p:-0.4}}),{rows:[{id:'B',r:4,p:50,score:0.8,rank:1,why:{r:0.4,p:0.4}},{id:'A',r:4.5,p:100,score:0.6,rank:2,why:{r:0.6,p:0}},{id:'C',r:3,p:75,score:0.2,rank:3,why:{r:0,p:0.2}},{id:'D',r:5,p:null,score:null,rank:null,missing:['p']}],n:3,
  fields:[{field:'r',weight:0.6,better:'higher',least:3,most:4.5},{field:'p',weight:0.4,better:'lower',least:50,most:100}],left_out:1});
 // weights are taken by their share: 3 and −2 are 0.6 and 0.4 again; the fields alone count equally, more being better: A 0.5 + 0.5, C 0 + 0.25, B 0.3333 + 0
 assert.deepEqual([t('rows.rank',{rows:offers,by:{r:3,p:-2},top:1}).rows.map(r=>[r.id,r.score]),t('rows.rank',{rows:offers.slice(0,3),by:['r','p']}).rows.map(r=>[r.id,r.score,r.rank])],[[['B',0.8]],[['A',1,1],['B',0.3333,2],['C',0.25,3]]]);
 // all the same tells nothing (0.5 each), and equal scores share a place
 assert.deepEqual([t('rows.rank',{rows:[{v:2},{v:2},{v:'x'}],by:'v'}).rows.map(r=>[r.score,r.rank]),t('rows.rank',{rows:[],by:'v'})],[[[0.5,1],[0.5,1],[null,null]],{rows:[],n:0,fields:[{field:'v',weight:1,better:'higher',least:null,most:null}]}]);
 assert.throws(()=>t('rows.rank',{rows:offers}),/by says what counts and how much/);assert.throws(()=>t('rows.rank',{rows:offers,by:{r:0}}),/by says what counts and how much/);assert.throws(()=>t('rows.rank',{rows:offers,by:'r',top:0}),/top is a whole number/);
});

// Every call may carry the platform's own true-or-false arguments (dry, read_only, count, all, renew): a tool that
// used one of those names for something else would be refused before it ran.
test('no tool here takes one of the platform\'s own arguments for its own use, and none takes more rows or longer texts than the refinery allows',()=>{
 for(const [id,tool] of Object.entries(FIND))assert.ok(!/[{ ,](dry|read_only|count|all|renew)\??[,}]/.test(tool.args),id+' takes '+tool.args);
 const many=Array.from({length:100001},()=>({}));
 for(const [id,tool] of Object.entries(FIND)){if(/\{rows[,}]/.test(tool.args))assert.throws(()=>tool.run({rows:many}),/at most 100000 at a time/,id);
  if(/values\?/.test(tool.args))assert.throws(()=>tool.run({values:many,kind:'luhn'}),/values holds more than 100000/,id);}
 assert.throws(()=>t('match.records',{left:many,right:[],on:'a'}),/at most 100000 at a time/);assert.throws(()=>t('text.search',{rows:'x',query:'a'}),/rows is a list of rows/);
 const long='word '.repeat(40001);
 assert.throws(()=>t('text.search',{rows:[{t:long}],query:'word'}),/longer than 200,000 characters/);assert.throws(()=>t('text.snippet',{text:long,query:'word'}),/longer than 200,000 characters/);assert.throws(()=>t('text.ngrams',{values:[long]}),/longer than 200,000 characters/);
 assert.throws(()=>t('text.query',{query:'a '.repeat(600)}),/up to 1,000 characters/);assert.throws(()=>t('text.suggest',{query:'a',known:{length:5}}),/known is the list of words or names/);
});

// What refine-robust.test.mjs does to every registered tool, done here to these as plain functions: nothing, no rows,
// one row, rows of junk, things that are not rows, and every argument of the wrong kind. A tool answers or says in
// words what it lacks — it never fails as a program does, and never gives a number that is not one.
test('no tool here breaks on nothing, on junk, or on the wrong kind of argument',()=>{
 const ugly=/Cannot read|is not a function|is not iterable|undefined|NaN|of null|Maximum call|Invalid array|not defined|\[object|syntax error|violates|relation|column|duplicate key|invalid input/i,bad=[];
 const one=[{a:1,b:'x',d:'2026-01-01'}],junk=[{a:null,b:null,d:null},{a:'q',b:5,d:'never'},{},{a:{}},{b:{c:[1]},a:[null,{}]}],notRows=[null,7,'q',{},{a:{}}];
 for(const [name,tool] of Object.entries(FIND)){assert.ok(!ugly.test(name),name);const keys=String(tool.args).match(/[a-z_]+/gi)||[];
  const fill=(rows,v)=>Object.fromEntries(keys.map(k=>[k,k==='rows'||k==='left'||k==='right'?rows:k==='values'||k==='flows'?v:k==='today'?'2026-12-22':['amount','value','actual','plan','x','y','rate','periods'].includes(k)?'a':['date','due','start','end','from','to'].includes(k)?'d':'b']));
  const some=(rows,v,more)=>({rows,left:rows,right:rows,values:v,field:'b',fields:['a','b'],query:'x q',text:'x q',prefix:'x',known:v,on:['a','b'],by:keys.includes('n')?undefined:['a','b'],synonyms:{x:['q']},kind:'luhn',...more});
  const cases=[['nothing',{}],['empty rows',{rows:[]}],['no rows',fill([],[])],['one row',fill(one,[1])],['junk',fill(junk,[null,'q',{}])],['rows only',{rows:junk}],['not rows',{rows:notRows}],['not rows, filled',fill(notRows,notRows)],['wrong kinds',Object.fromEntries(keys.map(k=>[k,7]))],
   ['lists',Object.fromEntries(keys.map(k=>[k,[null,{a:[1]}]]))],['odd words',Object.fromEntries(keys.map(k=>[k,'x\'; drop \u0000 "y"']))],['junk with what it needs',some(junk,[null,7,'q',{},{a:{}},[],true,'x q'])],['one with what it needs',some(one,['x','q q',1])],['nothing with what it needs',some([],[])]];
  for(const [label,args] of cases){
   try{const r=tool.run(args);if(/NaN|Infinity/.test(JSON.stringify(r)))bad.push(name+' ['+label+'] gave a number that is not one');}
   catch(e){const m=String(e&&e.message);if(ugly.test(m)||e instanceof TypeError||e instanceof RangeError||e instanceof SyntaxError)bad.push(name+' ['+label+'] '+m.slice(0,140));}}}
 assert.deepEqual(bad,[]);
 // and with what it needs, junk is answered, not refused: every tool gets through rows of nothing, numbers, lists and objects
 const junk2=[{a:null,b:null},{a:'q',b:5},{},{a:{}},{b:[null,{}]}],v=[null,7,'q',{},[],true];
 const ok={'text.search':{rows:junk2,query:'q'},'text.snippet':{rows:junk2,field:'a',query:'q'},'text.query':{rows:junk2,query:'q -z b:>1'},'text.suggest':{query:'q',known:v},'text.autocomplete':{prefix:'q',known:v},'text.synonyms':{query:'q',synonyms:{q:'z'}},'text.ngrams':{values:v},'text.phonetic':{values:v},
  'match.records':{left:junk2,right:junk2,on:['a','b']},'match.merge':{rows:junk2,by:['a','b']},'clean.names':{values:v},'clean.address':{values:v},'clean.codes':{values:v,kind:'iban'},'clean.units':{values:v,to:'kg'},'clean.blanks':{rows:junk2},'clean.flags':{values:v},'clean.urls':{values:v},'clean.chars':{values:v},
  'rows.facets':{rows:junk2,fields:['a','b'],where:{a:'q'}},'rows.rank':{rows:junk2,by:['a','b']}};
 assert.deepEqual(Object.keys(ok).sort(),Object.keys(FIND).sort());for(const [name,args] of Object.entries(ok)){const r=FIND[name].run(args);assert.ok(r&&typeof r==='object'&&!/NaN|Infinity|\[object/.test(JSON.stringify(r)),name);}
});

// "leak" finds "leaking": the row about the leak comes before the one that only shares "kitchen".
test('text.search compares English words without their endings unless told exact',async()=>{
 const {FIND}=await at('refine-find');const rows=[{t:'Leaking tap in kitchen',b:'water under the sink'},{t:'Broken window',b:'glass cracked'},{t:'Kitchen light out',b:'bulb gone'}];
 const r=FIND['text.search'].run({rows,query:'kitchen leak'});assert.equal(r.rows[0].t,'Leaking tap in kitchen');assert.deepEqual(r.rows[0].matched,['kitchen','leak']);assert.equal(r.n,2);
 const e=FIND['text.search'].run({rows,query:'kitchen leak',exact:true});assert.deepEqual(e.rows.map(x=>x.matched),[['kitchen'],['kitchen']]);
 const p=FIND['text.search'].run({rows:[{t:'three invoices'},{t:'one invoice'},{t:'ran running'}],query:'invoice runs'});assert.equal(p.n,3);
 assert.throws(()=>FIND['text.search'].run({rows,query:'x',exact:'yes'}),/exact is true/);
});
