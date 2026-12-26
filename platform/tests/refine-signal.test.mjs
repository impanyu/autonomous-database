import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The refinery's tools for reading signals (refine-signal.ts) — words, places and numbers over time — called as they
// are, each a plain function.
const {at}=scratch('refine-signal-test');
const {SIGNAL}=await at('refine-signal'),t=(tool,a)=>SIGNAL[tool].run(a);
// rows that carry a value a day, from 1 January 2026
const days=vs=>vs.map((v,i)=>({d:'2026-01-'+String(i+1).padStart(2,'0'),v}));

test('how hard a text reads, a text in another case, cut to fit, a number in words, near copies',()=>{
 assert.equal(Object.keys(SIGNAL).length,20);for(const [name,k] of Object.entries(SIGNAL))assert.ok(/^(text|geo|series)\.[a-z]+$/.test(name)&&k.title.length>40&&k.args.startsWith('{')&&typeof k.run==='function',name);
 // every argument a tool takes is spoken of in what it says of itself, and none is one of the words kept for every call
 for(const [name,k] of Object.entries(SIGNAL))for(const n of k.args.replace(/[{}?\s]/g,'').split(',')){assert.ok(new RegExp('\\b'+n+'\\b','i').test(k.title),name+' does not say what '+n+' is');assert.ok(!['dry','read_only','count','all','renew'].includes(n),name);}
 // "The cat sat on the mat. It was happy.": 9 words, 2 sentences; every word one syllable but hap-py: 10.
 // ease = 206.835 − 1.015 × 9 ÷ 2 − 84.6 × 10 ÷ 9 = 206.835 − 4.5675 − 94 = 108.2675; grade = 0.39 × 4.5 + 11.8 × 1.1111 − 15.59 = 1.755 + 13.1111 − 15.59 = −0.7239.
 assert.deepEqual(t('text.readability',{text:'The cat sat on the mat. It was happy.'}),{texts:[{words:9,sentences:2,syllables:10,per_sentence:4.5,per_word:1.11,long_words:0,ease:108.27,grade:-0.72,level:'very easy'}],n:1,ease:108.27});
 // "Make table whale jumped wanted boxes." — a silent e (make 1), -ble said (ta-ble 2), whale 1, jumped 1, want-ed 2, box-es 2: 9 syllables in 6 words, none long.
 // ease = 206.835 − 1.015 × 6 − 84.6 × 1.5 = 73.845 ("fairly easy"); grade = 0.39 × 6 + 11.8 × 1.5 − 15.59 = 4.45. A text with no words scores nothing.
 const r=t('text.readability',{rows:[{b:'Make table whale jumped wanted boxes.'},{b:''},{}],field:'b'});assert.deepEqual([r.rows[0].b_readability,r.rows[1].b_readability.ease,r.rows[2].b_readability.words,r.ease],[{words:6,sentences:1,syllables:9,per_sentence:6,per_word:1.5,long_words:0,ease:73.85,grade:4.45,level:'fairly easy'},null,0,73.85]);
 assert.throws(()=>t('text.readability',{}),/Give text: "…", or values/);assert.throws(()=>t('text.readability',{values:'a text'}),/values is a list: \{values: \["first", "second"\]\}/);assert.throws(()=>t('text.readability',{rows:[{b:'x'}]}),/field is the name of a field of the rows/);

 const lord=to=>t('text.case',{text:'the lord of the rings',to}).texts[0];
 assert.deepEqual(['upper','lower','title','sentence','snake','kebab','camel','pascal','constant'].map(lord),['THE LORD OF THE RINGS','the lord of the rings','The Lord of the Rings','The lord of the rings','the_lord_of_the_rings','the-lord-of-the-rings','theLordOfTheRings','TheLordOfTheRings','THE_LORD_OF_THE_RINGS']);
 // code names are cut where a small letter meets a capital, and a run of capitals ends before the last of them that begins a word: order|ID, HTTP|Server
 assert.deepEqual(t('text.case',{values:['orderID total-amount','HTTPServer error'],to:'snake'}),{texts:['order_id_total_amount','http_server_error'],n:2,to:'snake'});
 // a word all in capitals inside a text that is not stays (NASA, EU); a text all in capitals is taken down; "i" alone gets its capital
 assert.deepEqual([t('text.case',{text:'a report for NASA on the EU. it is done! i think so.',to:'sentence'}).texts[0],t('text.case',{text:'QUARTERLY REPORT OF THE BOARD',to:'title'}).texts[0],t('text.case',{rows:[{t:'north-west sales'}],field:'t',to:'title'}).rows[0]],['A report for NASA on the EU. It is done! I think so.','Quarterly Report of the Board',{t:'north-west sales',t_case:'North-West Sales'}]);
 assert.throws(()=>t('text.case',{text:'x'}),/to is the case wanted: one of upper, lower, title/);assert.throws(()=>t('text.case',{text:'x',to:'loud'}),/to is the case wanted/);

 // 25 characters into 15: the ending takes 1, leaving 14 — "The quick brow" stops inside a word, so back to "The quick" (9) + "…" = 10.
 assert.deepEqual(t('text.shorten',{text:'The quick brown fox jumps',to:15}),{texts:['The quick…'],n:1,cut:1});
 // fits as it is at 25; with an ending of 7 into 20 there is room for 13 ("The quick bro" → "The quick"); one word too long is cut inside; a comma before the cut goes
 assert.deepEqual([t('text.shorten',{text:'The quick brown fox jumps',to:25}).cut,t('text.shorten',{text:'The quick brown fox jumps',to:20,end:' [more]'}).texts[0],t('text.shorten',{text:'Supercalifragilistic',to:8}).texts[0],t('text.shorten',{rows:[{t:'Invoices, late and unpaid'}],field:'t',to:10,as:'s'}).rows[0].s],[0,'The quick [more]','Superca…','Invoices…']);
 assert.throws(()=>t('text.shorten',{text:'x'}),/to is the most characters the text may have: a whole number from 1 to 10000/);assert.throws(()=>t('text.shorten',{text:'x',to:3,end:'...'}),/too small for an end of 3 characters/);assert.throws(()=>t('text.shorten',{text:'x',to:9,end:7}),/end is what is put where the text was cut/);

 // 1,234.56: one thousand | two hundred | thirty-four, then the digits after the point; 1,000,001 skips the empty thousands; "1,200" is read as written
 assert.deepEqual(t('text.spell',{values:[1234.56,1000001,-15,0.05,21,0,'q','1,200',1e15]}),{texts:['one thousand two hundred thirty-four point five six','one million one','minus fifteen','zero point zero five','twenty-one','zero',null,'one thousand two hundred',null],n:9,unread:2});
 // as money is written: two places as a fraction; 0.999 rounds up to a whole one
 assert.deepEqual([t('text.spell',{number:1234.56,hundredths:true}).texts[0],t('text.spell',{number:0.999,hundredths:true}).texts[0],t('text.spell',{rows:[{a:110}],field:'a'}).rows[0]],['one thousand two hundred thirty-four and 56/100','one and 00/100',{a:110,a_words:'one hundred ten'}]);
 assert.throws(()=>t('text.spell',{}),/Give number: 1234.56, or values/);assert.throws(()=>t('text.spell',{number:5,hundredths:'yes'}),/hundredths is true to write two decimal places as a fraction/);

 // Pairs of words. 1: the quick | quick brown | brown fox | fox jumps; 2 ends "fox sleeps": 3 shared of 5 in either = 0.6. 4 is 1 with signs and capitals changed: 4 of 4 = 1. 3 shares nothing.
 assert.deepEqual(t('text.copies',{values:['The quick brown fox jumps','the quick brown fox sleeps','Something else entirely here','The quick, brown fox jumps!'],size:2}),{pairs:[{a:1,b:4,score:1,shared:4},{a:1,b:2,score:0.6,shared:3},{a:2,b:4,score:0.6,shared:3}],n:4,found:3,size:2,least:0.5});
 // Threes: "please reset my | reset my password | my password today" against "… | my password now": 2 shared of 4 = 0.5 — kept at the default; not at 0.6. "hi" is one run by itself.
 const tickets=[{k:'t1',b:'please reset my password today'},{k:'t2',b:'please reset my password now'},{k:'t3',b:'hi'}];
 assert.deepEqual([t('text.copies',{rows:tickets,field:'b',id:'k'}).pairs,t('text.copies',{rows:tickets,field:'b',id:'k',least:0.6}).found],[[{a:'t1',b:'t2',score:0.5,shared:2}],0]);
 assert.throws(()=>t('text.copies',{values:['a'],size:9}),/size is how many words side by side make a run: a whole number from 1 to 5/);assert.throws(()=>t('text.copies',{values:['a'],least:0}),/least is the lowest score a pair is kept at/);assert.throws(()=>t('text.copies',{values:Array(1001).fill('a')}),/at most 1,000 at a time/);
});

test('the bearing between places, the place reached, every distance, the centre of gravity, a thinner path, speed on a track',()=>{
 // Due north along a meridian, 10°: 6371.0088 × 10 × π ÷ 180 = 6371.0088 × 0.17453293 = 1111.951 km; half way is 5° north.
 assert.deepEqual(t('geo.bearing',{from:{lat:0,lon:0},to:{lat:10,lon:0}}),{bearing:0,compass:'N',final:0,km:1111.951,middle:{lat:5,lon:0}});
 // A quarter of the way round the equator, due east: 6371.0088 × π ÷ 2 = 10007.557 km. Across the date line 179°E to 179°W is 2° east, not 358° west.
 assert.deepEqual([t('geo.bearing',{from:{lat:0,lon:0},to:{lat:0,lon:90}}),t('geo.bearing',{from:{lat:0,lon:179},to:{lat:0,lon:-179}})],[{bearing:90,compass:'E',final:90,km:10007.557,middle:{lat:0,lon:45}},{bearing:90,compass:'E',final:90,km:222.39,middle:{lat:0,lon:-180}}]);
 // London to New York sets out west-north-west and arrives heading south-west: the bearing turns on the way
 const ny=t('geo.bearing',{from:{lat:51.5074,lon:-0.1278},to:{lat:40.7128,lon:-74.006}});assert.deepEqual([ny.bearing,ny.compass,ny.final,ny.km],[288.33,'WNW',231.21,5570.23]);
 assert.deepEqual(t('geo.bearing',{from:{lat:1,lon:1},to:{lat:1,lon:1}}),{bearing:null,compass:null,final:null,km:0,middle:{lat:1,lon:1}});
 assert.throws(()=>t('geo.bearing',{from:{lat:1,lon:1}}),/to is a place: \{lat: 35.68, lon: 139.69\}/);assert.throws(()=>t('geo.bearing',{from:{lat:91,lon:1},to:{lat:1,lon:1}}),/from is a place/);

 // East along the equator by the length of 10° (1111.951 km) is 10°E, and the way back is due west (270); 111.195 km north is 1°N; past the date line the longitude comes round
 assert.deepEqual([t('geo.project',{from:{lat:0,lon:0},bearing:90,km:6371.0088*Math.PI/18}),t('geo.project',{from:{lat:0,lon:0},bearing:0,km:111.195}),t('geo.project',{from:{lat:0,lon:179.5},bearing:90,km:111.195}),t('geo.project',{from:{lat:0,lon:0},bearing:0,km:0})],[{lat:0,lon:10,back:270},{lat:1,lon:0,back:180},{lat:0,lon:-179.5,back:270},{lat:0,lon:0,back:null}]);
 assert.throws(()=>t('geo.project',{from:{lat:0,lon:0},bearing:400,km:5}),/bearing is the way to go, in degrees from north, clockwise: a number from 0 to 360/);assert.throws(()=>t('geo.project',{from:{lat:0,lon:0},bearing:40}),/km is how far to go: a number from 0 to 20000/);

 // On the equator a degree is 111.195 km: 0° to 1° is 111.2, 1° to 3° is 222.4, 0° to 3° is 333.6 (333.585). The row with no place is left out.
 const eq=[{n:'a',place:{lat:0,lon:0}},{n:'b',place:{lat:0,lon:1}},{n:'c',lat:0,lon:3},{n:'d'}];
 assert.deepEqual(t('geo.matrix',{rows:eq,name:'n'}),{from:['a','b','c'],to:['a','b','c'],km:[[0,111.2,333.6],[111.2,0,222.4],[333.6,222.4,0]],nearest:[{name:'a',nearest:'b',km:111.2},{name:'b',nearest:'a',km:111.2},{name:'c',nearest:'b',km:222.4}],left_out:1});
 // against a second list: each row to each of those, named by their place in the list
 assert.deepEqual(t('geo.matrix',{rows:eq.slice(0,2),to:[{lat:0,lon:2}]}),{from:[1,2],to:[1],km:[[222.4],[111.2]],nearest:[{name:1,nearest:1,km:222.4},{name:2,nearest:1,km:111.2}]});
 assert.throws(()=>t('geo.matrix',{rows:Array.from({length:301},(_,i)=>({lat:0,lon:i/10}))}),/rows holds 301 places; at most 300 on a side/);assert.throws(()=>t('geo.matrix',{rows:eq,to:'depots'}),/to is a list of rows/);

 // (0°, 0°) counted 3 times and (0°, 90°E) once: the points (1, 0, 0) × 3 + (0, 1, 0) add to (3, 1, 0), which lies at atan(1 ÷ 3) = 18.43495°E on the equator.
 // That is 18.43495 × 111.19508 = 2049.9 km from the first and 71.56505 × 111.19508 = 7957.7 from the second: (3 × 2049.9 + 7957.7) ÷ 4 = 3526.8. A weight of 0 is left out.
 assert.deepEqual(t('geo.centre',{rows:[{place:{lat:0,lon:0},w:3},{place:{lat:0,lon:90},w:1},{place:{lat:5,lon:5},w:0}],weight:'w'}),{centre:{lat:0,lon:18.43495},n:2,weight:4,average_km:3526.8,farthest_km:7957.7,nearest:{row:{place:{lat:0,lon:0},w:3},km:2049.9},left_out:1});
 // either side of the date line the centre is on it (not at 0°, as averaging 179 and −179 would say); opposite sides of the earth balance: no centre
 assert.deepEqual([t('geo.centre',{rows:[{lat:0,lon:179},{lat:0,lon:-179}]}).centre,t('geo.centre',{rows:[{lat:0,lon:0},{lat:0,lon:180}]}),t('geo.centre',{rows:[]})],[{lat:0,lon:180},{centre:null,n:2,weight:2},{centre:null,n:0,weight:0}]);
 assert.throws(()=>t('geo.centre',{rows:[],weight:7}),/weight is the name of the field that says how much each place counts/);assert.throws(()=>t('geo.centre',{rows:[],place:7}),/place is the name of the field that holds each row's place/);

 // Three points along the equator, the middle one 0.001° north of the line: 0.001 × 111.195 = 0.111 km off. Allowed 1 km off it goes; allowed 0.05 km it stays.
 // The length is twice 111.195 = 222.39 either way (the detour adds under a metre).
 const path=[{i:1,lat:0,lon:0},{i:2,lat:0.001,lon:1},{i:3,lat:0,lon:2}];
 assert.deepEqual(t('geo.simplify',{rows:path,km:1}),{rows:[path[0],path[2]],kept:2,dropped:1,km_before:222.39,km_after:222.39});
 assert.deepEqual([t('geo.simplify',{rows:path,km:0.05}).kept,t('geo.simplify',{rows:[path[2],path[0],path[1],{i:9}],km:1,order:'i'})],[3,{rows:[path[0],path[2]],kept:2,dropped:1,km_before:222.39,km_after:222.39,left_out:1}]);
 assert.throws(()=>t('geo.simplify',{rows:path}),/km is how far a point may lie from the path that is left: a number above 0/);assert.throws(()=>t('geo.simplify',{rows:Array.from({length:10001},(_,i)=>({lat:0,lon:i/1000})),km:1}),/at most 10,000 at a time/);

 // 1° of the equator (111.195 km) in an hour: 111.2 km/h. Half an hour without moving: stopped. Then 111.195 km in half an hour (13:00 at +01:00 is 12:00 UTC): 222.39 km/h.
 // In all 222.39 km in 2 hours — 111.2 km/h; moving 1.5 hours — 148.26 km/h. The row whose time cannot be read is left out.
 const track=[{t:'2026-03-01T10:00:00Z',lat:0,lon:0},{t:'2026-03-01T11:00:00Z',lat:0,lon:1},{t:'2026-03-01 11:30',lat:0,lon:1},{t:'2026-03-01T13:00:00+01:00',lat:0,lon:2},{t:'soon',lat:0,lon:2}];
 const sp=t('geo.speed',{rows:track,time:'t'});assert.deepEqual(sp.rows.map(x=>[x.leg_km,x.leg_minutes,x.kmh,x.state]),[[null,null,null,'start'],[111.195,60,111.2,'moving'],[0,30,0,'stopped'],[111.195,30,222.39,'moving']]);
 assert.deepEqual({...sp,rows:0},{rows:0,n:4,km:222.39,hours:2,moving_hours:1.5,stopped_hours:0.5,average_kmh:111.2,moving_kmh:148.26,top_kmh:222.39,stops:1,jumps:0,left_out:1});
 // nothing real does 200 km/h here: the last leg is a wrong fix — out of the distance and the top speed: 111.195 km in 2 hours is 55.6, in 1 hour moving 111.2
 const sj=t('geo.speed',{rows:track,time:'t',most:200});assert.deepEqual([sj.rows[3].state,sj.km,sj.average_kmh,sj.moving_hours,sj.moving_kmh,sj.top_kmh,sj.jumps],['jump',111.195,55.6,1,111.2,111.2,1]);
 assert.throws(()=>t('geo.speed',{rows:track}),/time is the name of a field of the rows/);assert.throws(()=>t('geo.speed',{rows:track,time:'t',stop:5,most:3}),/most is a speed, in km\/h, that nothing real exceeds — a number above stop/);
});

test('a series smoothed, its peaks and troughs, its beat, its runs, a year before',()=>{
 // 10, 20, 30, 20 with alpha 0.5: 10; 0.5 × 20 + 0.5 × 10 = 15; 0.5 × 30 + 0.5 × 15 = 22.5; 0.5 × 20 + 0.5 × 22.5 = 21.25.
 assert.deepEqual(t('series.smooth',{rows:days([10,20,30,20]),date:'d',value:'v',alpha:0.5}).rows.map(x=>x.v_smooth),[10,15,22.5,21.25]);
 // centred on three: (10 + 20) ÷ 2 = 15 at the edge, (10 + 20 + 30) ÷ 3 = 20, (20 + 30 + 20) ÷ 3 = 23.333333, (30 + 20) ÷ 2 = 25.
 // The median of three takes the spike of 100 out whole: [1, 100] → 50.5 at the edge, [1, 100, 3] → 3, [100, 3, 4] → 4, [3, 4] → 3.5. Rows come back in order of date.
 assert.deepEqual([t('series.smooth',{rows:days([10,20,30,20]).reverse(),date:'d',value:'v',method:'centred'}).rows.map(x=>x.v_smooth),t('series.smooth',{rows:[...days([1,100,3,4]),{d:'never',v:5}],date:'d',value:'v',method:'median',as:'m'})],
  [[15,20,23.333333,25],{rows:[{d:'2026-01-01',v:1,m:50.5},{d:'2026-01-02',v:100,m:3},{d:'2026-01-03',v:3,m:4},{d:'2026-01-04',v:4,m:3.5}],n:4,method:'median',left_out:1}]);
 assert.throws(()=>t('series.smooth',{rows:[],date:'d',value:'v',window:4}),/window is how many rows are taken together, the row in the middle: an odd whole number from 3 to 999/);assert.throws(()=>t('series.smooth',{rows:[],date:'d',value:'v',alpha:0}),/alpha is how much the newest value counts: a number above 0, up to 1/);assert.throws(()=>t('series.smooth',{rows:[],date:'d',value:'v',method:'best'}),/method is "exponential"/);

 // 1, 3, 2, 5, 1, 4, 2. The 3: to its left the lowest is 1, to its right 2 before the 5 stands higher — 3 − 2 = 1. The 5: lowest 1 on both sides — 4.
 // The 4: left, 1 before the 5; right, 2 — 4 − 2 = 2. Troughs, turned over: the 2 has 3 on its left and 5 on its right before something lower — 3 − 2 = 1;
 // the 1 on the 5th has nothing lower either side: the highest are 5 and 4 — 4 − 1 = 3.
 const hills=days([1,3,2,5,1,4,2]);
 assert.deepEqual(t('series.peaks',{rows:hills,date:'d',value:'v'}),{peaks:[{date:'2026-01-02',value:3,prominence:1},{date:'2026-01-04',value:5,prominence:4},{date:'2026-01-06',value:4,prominence:2}],troughs:[{date:'2026-01-03',value:2,prominence:1},{date:'2026-01-05',value:1,prominence:3}],n:7});
 // a prominence of at least 2 drops the bump of 3 and the dip of 2; at least 3 rows apart only the 5 is left (the 3 and the 4 are 2 rows from it)
 assert.deepEqual([t('series.peaks',{rows:hills,date:'d',value:'v',least:2}).peaks.map(p=>p.value),t('series.peaks',{rows:hills,date:'d',value:'v',least:2}).troughs.map(p=>p.value),t('series.peaks',{rows:hills,date:'d',value:'v',apart:3}).peaks.map(p=>p.value)],[[5,4],[1],[5]]);
 // a flat top counts once, at its first row; a flat end is no trough's far side: 1, 3, 3, 1, 2, 2 has the peak 3 (above 1 and 1: 2) and the trough 1 (under 3 and 2: 1)
 assert.deepEqual(t('series.peaks',{rows:days([1,3,3,1,2,2]),date:'d',value:'v'}),{peaks:[{date:'2026-01-02',value:3,prominence:2}],troughs:[{date:'2026-01-04',value:1,prominence:1}],n:6});
 assert.throws(()=>t('series.peaks',{rows:hills,date:'d',value:'v',least:-1}),/least is the smallest prominence kept/);assert.throws(()=>t('series.peaks',{rows:Array.from({length:20001},(_,i)=>({d:i,v:i})),date:'d',value:'v'}),/at most 20,000 at a time here/);

 // 1, 2 six times over: mean 1.5, each 0.5 off, Σ squares = 12 × 0.25 = 3. One step on, 11 pairs of opposite signs: −11 × 0.25 ÷ 3 = −0.9167;
 // two steps, 10 pairs of the same: 2.5 ÷ 3 = 0.8333; then −0.75, 0.6667, −0.5833, 0.5. The beat is 2, and 0.8333 is above 2 ÷ √12 = 0.5774.
 assert.deepEqual(t('series.cycle',{rows:days([1,2,1,2,1,2,1,2,1,2,1,2]),date:'d',value:'v'}),{lags:[{lag:1,r:-0.9167},{lag:2,r:0.8333},{lag:3,r:-0.75},{lag:4,r:0.6667},{lag:5,r:-0.5833},{lag:6,r:0.5}],strongest:{lag:2,r:0.8333},threshold:0.5774,repeats:true,n:12});
 // only three rounds of it: Σ squares 1.5, two steps on 4 × 0.25 ÷ 1.5 = 0.6667 — under 2 ÷ √6 = 0.8165: too few rows to be sure. A series that never moves has no beat.
 const short=t('series.cycle',{rows:days([1,2,1,2,1,2]),date:'d',value:'v'});assert.deepEqual([short.lags.map(l=>l.r),short.strongest,short.repeats,t('series.cycle',{rows:days([5,5,5,5]),date:'d',value:'v'})],[[-0.8333,0.6667,-0.5],{lag:2,r:0.6667},false,{lags:[],strongest:null,threshold:1,repeats:false,n:4}]);
 assert.throws(()=>t('series.cycle',{rows:[],date:'d',value:'v',most:0}),/most is the longest step looked at: a whole number from 1 to 400/);assert.throws(()=>t('series.cycle',{rows:[],date:'d'}),/value is the name of a field of the rows/);

 // 1, 2, 3, 2, 1, 1, 5: up, up | down, down | flat | up — a run sets out from the row before its first step.
 const steps=days([1,2,3,2,1,1,5]);
 assert.deepEqual(t('series.runs',{rows:steps,date:'d',value:'v'}),{runs:[{kind:'up',from:'2026-01-01',to:'2026-01-03',length:2,change:2},{kind:'down',from:'2026-01-03',to:'2026-01-05',length:2,change:-2},{kind:'flat',from:'2026-01-05',to:'2026-01-06',length:1,change:0},{kind:'up',from:'2026-01-06',to:'2026-01-07',length:1,change:4}],longest:{up:2,down:2,flat:1},current:{kind:'up',from:'2026-01-06',to:'2026-01-07',length:1,change:4},n:7});
 // above 1.5: the 2nd to the 4th (2, 3, 2), and the 7th, which the series ends in; below 1.5: the 1st, and the 5th and 6th — the last row is not under it, so no current run
 const over=t('series.runs',{rows:steps,date:'d',value:'v',above:1.5}),under=t('series.runs',{rows:steps,date:'d',value:'v',below:1.5});
 assert.deepEqual([over.runs.map(x=>[x.from,x.to,x.length]),over.longest,over.current.from,under.runs.map(x=>[x.from,x.to,x.length]),under.current],[[['2026-01-02','2026-01-04',3],['2026-01-07','2026-01-07',1]],{above:3},'2026-01-07',[['2026-01-01','2026-01-01',1],['2026-01-05','2026-01-06',2]],null]);
 assert.throws(()=>t('series.runs',{rows:steps,date:'d',value:'v',above:1,below:5}),/Give above or below, one of the two/);assert.throws(()=>t('series.runs',{rows:steps,date:'d',value:'v',above:'high'}),/above is the level the value stays over: a number/);

 // January 2026 holds 60 + 60 = 120 against 100 a year before: +20, 0.2. February 60 against 80: −20, −0.25. 2025 has no year before it here.
 assert.deepEqual(t('series.yoy',{rows:[{d:'2025-01-10',v:100},{d:'2025-02-03',v:80},{d:'2026-01-05',v:60},{d:'2026-01-20',v:60},{d:'2026-02',v:60},{d:'x',v:1}],date:'d',value:'v'}),
  {periods:[{period:'2025-01',value:100,year_before:null,change:null,change_share:null},{period:'2025-02',value:80,year_before:null,change:null,change_share:null},{period:'2026-01',value:120,year_before:100,change:20,change_share:0.2},{period:'2026-02',value:60,year_before:80,change:-20,change_share:-0.25}],n:4,matched:2,every:'month',left_out:1});
 // by quarter: down from 100 to 0 is −1; up from 0 has no share. By day: 29 February has no day a year before; 1 March 2024 has 1 March 2023 (6 against 5: 0.2)
 const q=t('series.yoy',{rows:[{d:'2025-02-10',v:100},{d:'2026-05-05',v:150},{d:'2026-03-31',v:0},{d:'2025-05-01',v:0}],date:'d',value:'v',every:'quarter'}),dd=t('series.yoy',{rows:[{d:'2023-03-01',v:5},{d:'2024-02-29',v:7},{d:'2024-03-01',v:6}],date:'d',value:'v',every:'day'});
 assert.deepEqual([q.periods.map(p=>[p.period,p.change,p.change_share]),dd.periods.map(p=>[p.period,p.year_before,p.change_share]),dd.matched],[[['2025-Q1',null,null],['2025-Q2',null,null],['2026-Q1',-100,-1],['2026-Q2',150,null]],[['2023-03-01',null,null],['2024-02-29',null,null],['2024-03-01',5,0.2]],1]);
 assert.throws(()=>t('series.yoy',{rows:[],date:'d',value:'v',every:'week'}),/every is "month" \(the default\), "quarter" or "day"/);assert.throws(()=>t('series.yoy',{rows:[],value:'v'}),/date is the name of a field of the rows/);
});

test('falls from a peak, crossings of a line, periods missing, a series thinned for a chart',()=>{
 // 100, 120, 90, 110, 130, 104: the high so far is 100, 120, 120, 120, 130, 130. From 120 down to 90 is 30 — a quarter of the peak; 110 is 10 under (0.0833);
 // back above 120 on the 5th. From 130 to 104 is 26, a fifth: where it stands now.
 const fall=t('series.drawdown',{rows:days([100,120,90,110,130,104]),date:'d',value:'v'});
 assert.deepEqual(fall.rows.map(x=>[x.peak,x.drawdown,x.drawdown_share]),[[100,0,0],[120,0,0],[120,-30,-0.25],[120,-10,-0.0833],[130,0,0],[130,-26,-0.2]]);
 assert.deepEqual({...fall,rows:0},{rows:0,deepest:{peak_date:'2026-01-02',peak:120,trough_date:'2026-01-03',trough:90,fall:30,share:0.25,recovered:'2026-01-05'},current:{peak_date:'2026-01-05',peak:130,value:104,fall:26,share:0.2},by:'share',n:6});
 // a balance that goes under zero is judged by amount: 10 down to −5 is 15; a series that only rises has no fall; one not yet back has no day of recovery
 assert.deepEqual([t('series.drawdown',{rows:days([10,-5,20]),date:'d',value:'v'}).by,t('series.drawdown',{rows:days([10,-5,20]),date:'d',value:'v'}).deepest.fall,t('series.drawdown',{rows:days([1,2,3]),date:'d',value:'v'}).deepest,t('series.drawdown',{rows:days([50,40,45]),date:'d',value:'v'}).deepest.recovered,t('series.drawdown',{rows:[],date:'d',value:'v'})],['amount',15,null,null,{rows:[],deepest:null,current:null,by:'amount',n:0}]);
 assert.throws(()=>t('series.drawdown',{rows:[],date:'d'}),/value is the name of a field of the rows/);assert.throws(()=>t('series.drawdown',{date:'d',value:'v'}),/rows is a list of rows/);

 // Against 10: 8, 9 under; 10 on the line; 12 over — up, on the 4th; 11 over; 9 under — down, on the 6th; 10 on; 8 under still: no crossing. 2 above, 4 below, 2 on.
 assert.deepEqual(t('series.cross',{rows:days([8,9,10,12,11,9,10,8]),date:'d',value:'v',level:10}),{crossings:[{date:'2026-01-04',way:'up',value:12,level:10},{date:'2026-01-06',way:'down',value:9,level:10}],n:2,above:2,below:4,on:2,now:'below'});
 // against another field: 5 under 6, 7 over 6 (up), the row with no line left out, 5 under 8 (down)
 assert.deepEqual(t('series.cross',{rows:[{d:1,v:5,b:6},{d:2,v:7,b:6},{d:3,v:7,b:null},{d:4,v:5,b:8}],date:'d',value:'v',against:'b'}),{crossings:[{date:2,way:'up',value:7,level:6},{date:4,way:'down',value:5,level:8}],n:2,above:1,below:2,on:0,now:'below',left_out:1});
 assert.throws(()=>t('series.cross',{rows:[],date:'d',value:'v'}),/Give level \(a number: \{level: 100\}\) or against/);assert.throws(()=>t('series.cross',{rows:[],date:'d',value:'v',level:1,against:'b'}),/one of the two/);

 // The 1st, 2nd, 5th (twice) and 9th of nine days: the 3rd–4th (2) and the 6th–8th (3) are missing — 4 of 9 there, 0.4444; one day holds two rows.
 assert.deepEqual(t('series.gaps',{rows:['2026-01-01','2026-01-02','2026-01-05','2026-01-05','2026-01-09',null].map(d=>({d})),date:'d'}),{gaps:[{from:'2026-01-03',to:'2026-01-04',periods:2},{from:'2026-01-06',to:'2026-01-08',periods:3}],n:2,present:4,missing:5,span:9,complete:0.4444,longest:3,doubled:1,first:'2026-01-01',last:'2026-01-09',every:'day',left_out:1});
 // weeks by their Monday: 5 and 7 January fall in the week of the 5th, the 28th in that of the 26th — the weeks of the 12th and 19th are missing. Months: December and January between November and February.
 const w=t('series.gaps',{rows:['2026-01-05','2026-01-07','2026-01-28'].map(d=>({d})),date:'d',every:'week'}),m=t('series.gaps',{rows:['2025-11-15','2026-02-01'].map(d=>({d})),date:'d',every:'month'});
 assert.deepEqual([w.gaps,w.first,w.last,w.doubled,m.gaps,m.complete,t('series.gaps',{rows:[],date:'d'}).complete],[[{from:'2026-01-12',to:'2026-01-19',periods:2}],'2026-01-05','2026-01-26',1,[{from:'2025-12',to:'2026-01',periods:2}],0.5,null]);
 assert.throws(()=>t('series.gaps',{rows:[],date:'d',every:'hour'}),/every is "day" \(the default\), "week" or "month"/);assert.throws(()=>t('series.gaps',{rows:[]}),/date is the name of a field of the rows/);

 // Five points (0,0) (1,10) (2,1) (3,2) (4,0) down to three: the ends stay; the three between are one bucket, set against the last point (4,0).
 // Twice the triangle with (0,0) and (4,0) is 4 × the height: 40 for (1,10), 4 for (2,1), 8 for (3,2) — the spike of 10 is kept.
 const five=[0,10,1,2,0].map((v,i)=>({d:i,v}));
 assert.deepEqual(t('series.thin',{rows:five,date:'d',value:'v',to:3}),{rows:[five[0],five[1],five[4]],n:3,from:5});
 // Ten points to four: two buckets of four. First, against the middle of the next bucket (6.5, −1.75) from (0,0): |−6.5 × v − d × 1.75| is 8.25, 62, 11.75, 7 — (2,9).
 // Then from (2,9) against the last point (9,1): |−7 × (v − 9) − 8 × (d − 2)| is 32, 31, 79, 15 — (7,−8). The peak and the dip both stay.
 const ten=[0,1,9,1,0,1,0,-8,0,1].map((v,i)=>({d:i,v}));
 assert.deepEqual([t('series.thin',{rows:ten,date:'d',value:'v',to:4}).rows.map(x=>x.d),t('series.thin',{rows:five.slice(0,2),date:'d',value:'v',to:3}),t('series.thin',{rows:Array.from({length:100000},(_,i)=>({d:i,v:i%97})),date:'d',value:'v',to:5000}).n],[[0,2,7,9],{rows:[five[0],five[1]],n:2,from:2},5000]);
 assert.throws(()=>t('series.thin',{rows:five,date:'d',value:'v'}),/to is how many points to keep: a whole number from 3 to 5000/);assert.throws(()=>t('series.thin',{rows:five,date:'d',value:'v',to:2}),/to is how many points to keep: a whole number from 3 to 5000/);
});

// Whatever it is handed, a tool answers with a result made of real numbers or refuses in plain words that say what
// the argument should be — never with the engine's own complaint.
const BAD=['undefined','nan','cannot read','is not a function','is not iterable','not defined','of null','column','relation','[object','syntax error','maximum call','invalid array'];
const numbersOk=v=>typeof v==='number'?Number.isFinite(v):Array.isArray(v)?v.every(numbersOk):v&&typeof v==='object'?Object.values(v).every(numbersOk):true;
test('given nothing, junk or sevens, every tool answers or refuses in plain words',()=>{
 for(const id of Object.keys(SIGNAL))for(const w of BAD)assert.ok(!id.includes(w),id);
 const junk=[null,7,'q',{},{a:{}}],junk2=[{a:null,b:null},{a:'q',b:5},{},{a:{}},{b:[null,{}]},{a:7,b:'2026-01-05'}];let answered=0,refused=0;
 for(const [id,tool] of Object.entries(SIGNAL)){const names=tool.args.replace(/[{}?\s]/g,'').split(','),sevens=Object.fromEntries(names.map(n=>[n,7])),ab=Object.fromEntries(names.map((n,i)=>[n,i%2?'b':'a']));
  const tries=[{},{rows:[]},{rows:junk},sevens,{rows:junk2},{...ab,rows:junk2},{...sevens,rows:junk2},{...ab,rows:[]},{values:junk},{...ab,values:junk},{...sevens,values:junk,text:null},...names.map(n=>({...sevens,[n]:'a'})),...names.map(n=>({...ab,rows:junk2,[n]:7})),...names.map(n=>({...sevens,[n]:{a:7,b:'q'}})),...names.map(n=>({...sevens,[n]:[7,'q',null]})),...names.map(n=>({...sevens,[n]:-7})),...names.map(n=>({...sevens,[n]:1e308})),...names.map(n=>({...sevens,[n]:0})),...names.map(n=>({...ab,rows:junk2,[n]:null})),...names.map(n=>({...ab,rows:junk2,[n]:true}))];
  for(const args of tries){let r;try{r=tool.run(args);}catch(e){refused++;const said=String(e&&e.message).toLowerCase();assert.ok(e&&e.constructor===Error,id+' threw '+(e&&e.constructor&&e.constructor.name)+': '+said+' for '+JSON.stringify(args));
    for(const w of BAD)assert.ok(!said.includes(w),id+' says "'+said+'" for '+JSON.stringify(args));assert.ok(said.length>15,id+': '+said);continue;}
   answered++;assert.ok(r&&typeof r==='object'&&numbersOk(r),id+' gives a number that is none for '+JSON.stringify(args));assert.ok(!/\[object/.test(JSON.stringify(r)),id);}}
 assert.ok(answered>=5&&refused>200,answered+' answered, '+refused+' refused');
 // each tool on rows that hold nothing of use, with arguments otherwise sound: an answer, with real numbers in it
 const spot={lat:7,lon:7};
 const ok={'text.readability':{rows:junk2,field:'a',as:'b'},'text.case':{rows:junk2,field:'a',to:'title'},'text.shorten':{rows:junk2,field:'b',to:7,end:'q'},'text.spell':{rows:junk2,field:'a',hundredths:true},'text.copies':{rows:junk2,field:'b',id:'a',size:1,least:0.7,top:7},
  'geo.bearing':{from:spot,to:{lat:'7',lon:-7}},'geo.project':{from:spot,bearing:7,km:7},'geo.matrix':{rows:junk2,place:'a',name:'b',to:junk2},'geo.centre':{rows:junk2,place:'a',weight:'b'},'geo.simplify':{rows:junk2,place:'a',km:7,order:'b'},'geo.speed':{rows:junk2,time:'b',place:'a',stop:7,most:70},
  'series.smooth':{rows:junk2,date:'b',value:'a',method:'median',alpha:0.7,window:7,as:'q'},'series.peaks':{rows:junk2,date:'b',value:'a',least:7,apart:7},'series.cycle':{rows:junk2,date:'b',value:'a',most:7},'series.runs':{rows:junk2,date:'b',value:'a',above:7},'series.yoy':{rows:junk2,date:'b',value:'a',every:'day'},
  'series.drawdown':{rows:junk2,date:'b',value:'a'},'series.cross':{rows:junk2,date:'b',value:'a',against:'b'},'series.gaps':{rows:junk2,date:'b',every:'week'},'series.thin':{rows:junk2,date:'b',value:'a',to:7}};
 assert.deepEqual(Object.keys(ok).sort(),Object.keys(SIGNAL).sort());for(const [name,args] of Object.entries(ok)){const r=SIGNAL[name].run(args);assert.ok(r&&typeof r==='object'&&numbersOk(r)&&!/\[object/.test(JSON.stringify(r)),name);}
});

// The same question twice gives the same answer, and what was handed in is left as it was.
test('each tool is a pure function: the same answer twice, the arguments untouched',()=>{
 const rows=[{a:3,b:1,d:'2026-03-05',n:'the late invoice was paid',t:'2026-03-05T10:00:00Z',lat:1,lon:3},{a:5,b:2,d:'2026-01-05',n:'the late invoice was sent',t:'2026-03-05T09:00:00Z',lat:2,lon:1},{a:2,b:4,d:'2026-02-05',n:'Nothing alike',t:'2026-03-05T11:00:00Z',lat:3,lon:2},{a:4,b:3,d:'2025-02-07',n:'',t:'2026-03-05T12:00:00Z',lat:2,lon:2}];
 const calls={'text.readability':{rows,field:'n'},'text.case':{rows,field:'n',to:'title'},'text.shorten':{rows,field:'n',to:12},'text.spell':{rows,field:'a'},'text.copies':{rows,field:'n',size:2,least:0.1},
  'geo.bearing':{from:rows[0],to:rows[1]},'geo.project':{from:rows[0],bearing:45,km:100},'geo.matrix':{rows,name:'d'},'geo.centre':{rows,weight:'a'},'geo.simplify':{rows,km:10,order:'d'},'geo.speed':{rows,time:'t'},
  'series.smooth':{rows,date:'d',value:'a'},'series.peaks':{rows,date:'d',value:'a'},'series.cycle':{rows,date:'d',value:'a'},'series.runs':{rows,date:'d',value:'a'},'series.yoy':{rows,date:'d',value:'a'},'series.drawdown':{rows,date:'d',value:'a'},'series.cross':{rows,date:'d',value:'a',against:'b'},'series.gaps':{rows,date:'d',every:'month'},'series.thin':{rows,date:'d',value:'a',to:3}};
 assert.deepEqual(Object.keys(calls).sort(),Object.keys(SIGNAL).sort());
 for(const [id,args] of Object.entries(calls)){const before=JSON.stringify(args),first=JSON.stringify(SIGNAL[id].run(args));assert.equal(JSON.stringify(SIGNAL[id].run(args)),first,id);assert.equal(JSON.stringify(args),before,id);assert.ok(first.length>20,id);}
 // nothing here reads the clock, draws a chance or reaches out: the source names none of the ways to
 const src=String(Object.values(SIGNAL).map(k=>k.run)).concat(String(SIGNAL['text.case'].run));assert.ok(!/Date\.now|new Date\(\)|Math\.random|fetch\(|require\(|process\./.test(src));
});
