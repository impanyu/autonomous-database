import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// More of the refinery's tools (refine-more.ts): each does one thing on rows the caller holds.
const {at}=scratch('refine-more-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),more=await at('refine-more');
const db=await openDb({memory:true});test.after(()=>db.close());
const data=layers.callerFor('data','agent:data'),t=(tool,a,c=data)=>o.callTool(db,c,tool,a);
const near=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<=e,x+' is not '+y);
const sales=[{region:'north',month:'2024-01',amount:10},{region:'north',month:'2024-02',amount:20},{region:'north',month:'2024-03',amount:40},{region:'south',month:'2024-01',amount:5},{region:'south',month:'2024-02',amount:null},{region:'south',month:'2024-03',amount:15}];

test('rows chosen, ordered and reshaped',async()=>{
 const f=await t('calc.filter',{rows:sales,where:{region:'NORTH',amount:{gte:20}}});assert.deepEqual(f.rows.map(r=>r.amount),[20,40]);assert.equal(f.dropped,4);
 assert.equal((await t('calc.filter',{rows:sales,where:{amount:{empty:true}}})).kept,1);assert.equal((await t('calc.filter',{rows:sales,where:{month:{starts:'2024-0'},region:{ne:'north'},amount:[5,15]}})).kept,2);
 assert.equal((await t('calc.filter',{rows:[{tags:['a','b']},{tags:['c']}],where:{tags:{contains:'b'}}})).kept,1);
 await assert.rejects(t('calc.filter',{rows:sales,where:{amount:{above:3}}}),/not "above"/);
 assert.deepEqual((await t('calc.sort',{rows:sales,by:['-amount'],top:2})).rows.map(r=>r.amount),[40,20]);
 assert.deepEqual((await t('calc.sort',{rows:sales,by:'amount'})).rows.map(r=>r.amount),[5,10,15,20,40,null]);
 assert.deepEqual((await t('calc.select',{rows:sales.slice(0,1),keep:['region','amount'],rename:{amount:'total'}})).rows,[{region:'north',total:10}]);
 assert.deepEqual((await t('calc.select',{rows:sales.slice(0,1),drop:'month'})).rows,[{region:'north',amount:10}]);
 const u=await t('calc.union',{lists:[[{a:1}],[{a:2},{a:3}]],tag:'source'});assert.deepEqual(u.rows,[{a:1,source:1},{a:2,source:2},{a:3,source:2}]);
 assert.deepEqual((await t('calc.flatten',{rows:[{id:1,tags:['x','y']},{id:2,tags:[]},{id:3,tags:'z'}],field:'tags'})).rows,[{id:1,tags:'x'},{id:1,tags:'y'},{id:2,tags:null},{id:3,tags:'z'}]);
 const s1=await t('calc.sample',{rows:Array.from({length:100},(_,i)=>({i})),n:5,seed:7}),s2=await t('calc.sample',{rows:Array.from({length:100},(_,i)=>({i})),n:5,seed:7});assert.deepEqual(s1.rows,s2.rows);assert.equal(s1.rows.length,5);assert.equal(s1.of,100);
 const p=await t('calc.profile',{rows:[{id:1,name:'a',when:'2024-01-02',n:'1,200',ok:true},{id:2,name:'a',when:'2024-03-02',n:'7'},{id:3,name:'b',when:null,n:null}]});
 const pf=Object.fromEntries(p.fields.map(x=>[x.field,x]));assert.equal(pf.id.kind,'number');assert.equal(pf.id.unique,true);assert.equal(pf.name.distinct,2);assert.deepEqual(pf.name.commonest[0],{value:'a',n:2});assert.equal(pf.when.kind,'date');assert.equal(pf.when.missing,1);assert.equal(pf.n.kind,'number as text');assert.equal(pf.n.max,1200);assert.equal(pf.ok.kind,'yes/no');
 const c=await t('calc.compare',{before:[{id:1,price:5,name:'a'},{id:2,price:6,name:'b'},{id:3,price:7,name:'c'}],after:[{id:1,price:5,name:'a'},{id:2,price:9,name:'b'},{id:4,price:1,name:'d'}],key:'id'});
 assert.deepEqual(c.counts,{added:1,removed:1,changed:1,same:1});assert.deepEqual(c.changed[0],{id:2,changes:{price:{was:6,is:9}}});assert.equal(c.added[0].id,4);assert.equal(c.removed[0].id,3);
});

test('a number among the others, and over time',async()=>{
 const r=await t('calc.rank',{rows:[{n:'a',v:10},{n:'b',v:30},{n:'c',v:30},{n:'d',v:null}],field:'v'});assert.deepEqual(r.rows.map(x=>x.rank),[3,1,1,null]);assert.equal(r.rows[1].percentile,100);near(r.rows[0].percentile,33.3333,1e-3);
 assert.deepEqual((await t('calc.rank',{rows:sales,field:'amount',by:'region',lowest:true})).rows.map(x=>x.rank),[1,2,3,1,null,2]);
 const sh=await t('calc.share',{rows:sales,field:'amount',by:'region'});near(sh.rows[2].share,40/70);near(sh.rows[5].share_percent,75);assert.equal(sh.rows[4].share,null);
 assert.deepEqual((await t('calc.running',{rows:sales,field:'amount',order:'month',by:'region'})).rows.map(x=>x.running),[10,30,70,5,5,20]);
 assert.deepEqual((await t('calc.moving',{rows:sales.slice(0,3),field:'amount',order:'month',window:2})).rows.map(x=>x.moving),[10,15,30]);
 const ch=await t('calc.change',{rows:sales.slice(0,3),field:'amount',order:'month'});assert.deepEqual(ch.rows.map(x=>[x.change,x.change_percent]),[[null,null],[10,100],[20,100]]);
 assert.deepEqual((await t('calc.index',{rows:sales.slice(0,3),field:'amount',order:'month'})).rows.map(x=>x.index),[100,200,400]);
 assert.deepEqual((await t('calc.index',{rows:sales.slice(0,3),field:'amount',order:'month',base:'2024-02'})).rows.map(x=>x.index),[50,100,200]);
 const g=await t('calc.growth',{rows:[{year:2020,v:100},{year:2021,v:150},{year:2022,v:121}],field:'v',order:'year'});assert.equal(g.change_percent,21);near(g.rate_percent,10,1e-6);assert.equal(g.periods,2);
 assert.equal((await t('calc.growth',{rows:sales,field:'amount',order:'month',by:'region'})).groups.length,2);
 assert.deepEqual((await t('calc.ratio',{rows:[{d:5,p:1000},{d:1,p:0}],top:'d',bottom:'p',as:'rate',per:100000})).rows.map(x=>x.rate),[500,null]);
 assert.deepEqual((await t('calc.scale',{rows:[{v:10},{v:20},{v:30}],field:'v'})).rows.map(x=>x.v_scaled),[0,0.5,1]);
 assert.deepEqual((await t('calc.scale',{rows:[{v:10},{v:20},{v:30}],field:'v',method:'z'})).rows.map(x=>x.v_scaled),[-1,0,1]);
 const b=await t('calc.bins',{values:[1,2,2,3,9,10],edges:[0,5,10]});assert.deepEqual(b.bins.map(x=>x.n),[4,2]);near(b.bins[0].share,4/6);
 const b2=await t('calc.bins',{values:[1,12,25,37,49],bins:5});assert.equal(b2.bins.reduce((s,x)=>s+x.n,0),5);assert.equal(b2.bins[0].from,0);assert.equal(b2.bins[0].to,10);
 assert.deepEqual((await t('calc.quantiles',{values:[1,2,3,4,5],at:[0,0.5,1]})).quantiles.map(q=>q.value),[1,3,5]);
 const fl=await t('calc.fill',{rows:[{d:1,v:10},{d:2,v:null},{d:3,v:null},{d:4,v:40}],field:'v',with:'linear',order:'d'});assert.deepEqual(fl.rows.map(x=>x.v),[10,20,30,40]);assert.equal(fl.filled,2);assert.equal(fl.rows[1].filled,true);assert.equal(fl.rows[0].filled,undefined);
 assert.deepEqual((await t('calc.fill',{rows:[{d:1,v:'a'},{d:2,v:''}],field:'v',with:'previous',order:'d'})).rows.map(x=>x.v),['a','a']);
 assert.deepEqual((await t('calc.fill',{rows:[{v:null}],field:'v',with:{value:'unknown'}})).rows[0].v,'unknown');
});

test('what goes with what: tables, tests, lines, groups, what comes next',async()=>{
 const ct=await t('calc.crosstab',{rows:[{s:'f',a:'y'},{s:'f',a:'n'},{s:'m',a:'y'},{s:'m',a:'y'}],row:'s',column:'a'});assert.deepEqual(ct.columns,['n','y']);assert.deepEqual(ct.rows,[{s:'f',n:1,y:1,total:2},{s:'m',n:0,y:2,total:2}]);assert.deepEqual(ct.totals,{s:'total',n:1,y:3,total:4});
 assert.deepEqual((await t('calc.crosstab',{rows:[{s:'f',a:'y'},{s:'f',a:'n'},{s:'m',a:'y'},{s:'m',a:'y'}],row:'s',column:'a',share:'row'})).rows[0],{s:'f',n:0.5,y:0.5,total:2});
 const tt=await t('calc.test',{a:[5.1,4.9,5.0,5.2,4.8,5.0],b:[6.1,5.9,6.0,6.2,5.8,6.0]});assert.equal(tt.differ,true);assert.ok(tt.p<0.0001);near(tt.difference,-1,1e-9);
 const same=await t('calc.test',{rows:[{g:'x',v:1},{g:'x',v:2},{g:'x',v:3},{g:'y',v:1.1},{g:'y',v:2.1},{g:'y',v:2.9}],field:'v',by:'g'});assert.equal(same.differ,false);assert.ok(same.p>0.8);
 // a known value: t = 2.0 with 10 degrees of freedom has a two-sided p of 0.0734
 const known=await t('calc.test',{a:[1,2,3,4,5,6],b:[1,2,3,4,5,6].map(v=>v-2.160247)});near(known.t,2,1e-4);near(known.df,10,1e-6);near(known.p,0.0734,5e-4);
 const rg=await t('calc.regress',{rows:[[1,2],[2,1],[3,5],[4,3],[5,8],[6,2]].map(([a,b])=>({a,b,y:3+2*a-0.5*b})),y:'y',x:['a','b']});near(rg.intercept,3,1e-6);near(rg.coefficients[0].adds,2,1e-6);near(rg.coefficients[1].adds,-0.5,1e-6);near(rg.r2,1,1e-6);
 await assert.rejects(t('calc.regress',{rows:[1,2,3,4].map(a=>({a,b:2*a,y:a})),y:'y',x:['a','b']}),/move together exactly/);
 const cl=await t('calc.cluster',{rows:[{x:1,y:1},{x:1.2,y:0.9},{x:0.9,y:1.1},{x:9,y:9},{x:9.1,y:8.8},{x:null,y:1}],fields:['x','y'],k:2});
 assert.deepEqual(cl.rows.map(r=>r.cluster),[1,1,1,2,2,null]);assert.equal(cl.clusters[0].n,3);assert.equal(cl.left_out,1);
 const fc=await t('calc.forecast',{rows:[10,12,14,16,18,20].map((v,i)=>({m:'2024-0'+(i+1),v})),date:'m',value:'v',ahead:2});assert.deepEqual(fc.forecast.map(x=>[x.m,x.v]),[['2024-07',22],['2024-08',24]]);assert.equal(fc.trend_per_period,2);assert.equal(fc.forecast[0].forecast,true);
 const season=await t('calc.forecast',{rows:Array.from({length:8},(_,i)=>({q:i,v:100+i*2+(i%4===3?40:0)})),date:'q',value:'v',season:4,ahead:4});assert.ok(season.forecast[3].v>season.forecast[2].v+30);assert.equal(season.forecast[0].q,8);
 const an=await t('calc.anomalies',{rows:[...[10,11,10,12,11,10,11,10].map((v,i)=>({d:'2024-01-'+String(i+1).padStart(2,'0'),v})),{d:'2024-01-09',v:60},{d:'2024-01-10',v:11}],date:'d',value:'v'});assert.equal(an.found,1);assert.equal(an.anomalies[0].d,'2024-01-09');assert.equal(an.anomalies[0].direction,'above');
});

test('dates',async()=>{
 const p=await t('date.parse',{values:['March 5, 2024','5 Mar 2024','05/03/2024','2024.03.05','20240305','2024年3月5日','2019','Tuesday, 5th March 2024','31/12/2023','not a date','2024-02-30',null]});
 assert.deepEqual(p.dates,['2024-03-05','2024-03-05','2024-05-03','2024-03-05','2024-03-05','2024-03-05','2019-01-01','2024-03-05','2023-12-31',null,null,null]);assert.equal(p.unread,2);
 assert.equal((await t('date.parse',{values:['05/03/2024'],first:'day'})).dates[0],'2024-03-05');
 assert.deepEqual((await t('date.parse',{rows:[{d:'Jan 2, 1999'}],field:'d'})).rows[0],{d:'Jan 2, 1999',d_date:'1999-01-02'});
 assert.deepEqual((await t('date.parts',{rows:[{d:'2024-03-05'},{d:'2021-01-03'},{d:null}],field:'d',parts:['year','quarter','month','week','weekday']})).rows,[{d:'2024-03-05',year:2024,quarter:'2024-Q1',month:'2024-03',week:'2024-W10',weekday:'Tuesday'},{d:'2021-01-03',year:2021,quarter:'2021-Q1',month:'2021-01',week:'2020-W53',weekday:'Sunday'},{d:null,year:null,quarter:null,month:null,week:null,weekday:null}]);
 assert.deepEqual(await t('date.diff',{from:'2024-01-15',to:'2024-03-01'}),{days:46});assert.deepEqual(await t('date.diff',{from:'2020-02-29',to:'2024-02-29',unit:'years'}),{years:4});
 assert.deepEqual((await t('date.diff',{rows:[{a:'2024-01-01',b:'2024-01-31'}],from:'a',to:'b',as:'open_days'})).rows[0].open_days,30);
 assert.deepEqual(await t('date.diff',{from:'2026-12-21',to:'2026-12-25',unit:'workdays'}),{workdays:4});assert.deepEqual(await t('date.diff',{from:'2026-12-18',to:'2026-12-21',unit:'workdays'}),{workdays:1});              // Monday to Friday; Friday to Monday
 assert.deepEqual(await t('date.diff',{from:'2026-12-21',to:'2027-01-04',unit:'workdays',off:['2026-12-25','2027-01-01','2026-12-26']}),{workdays:8});assert.deepEqual(await t('date.diff',{from:'2026-12-25',to:'2026-12-21',unit:'workdays'}),{workdays:-4});
 await assert.rejects(t('date.diff',{from:'2026-12-21',to:'2026-12-25',off:['2026-12-25']}),/goes with/);
 assert.deepEqual(await t('date.shift',{date:'2024-01-31',by:'1 month'}),{date:'2024-02-29'});assert.deepEqual(await t('date.shift',{date:'2024-03-01',by:'-90 days'}),{date:'2023-12-02'});
 assert.deepEqual((await t('date.shift',{rows:[{due:'2024-11-30'}],field:'due',by:'1 quarter',as:'next'})).rows[0].next,'2025-02-28');
 const r=await t('date.range',{from:'2024-01-31',to:'2024-05-01',every:'month'});assert.deepEqual(r.dates,['2024-01-31','2024-02-29','2024-03-31','2024-04-30']);assert.deepEqual(r.periods,['2024-01','2024-02','2024-03','2024-04']);
 assert.equal((await t('date.range',{from:'2024-01-01',to:'2024-01-29',every:'2 weeks'})).n,3);
});

test('words',async()=>{
 const x=await t('text.extract',{values:['Write to ana@example.org or see https://example.org/a?b=1. It cost $1,200 (up 12.5%) on 2024-03-05, call +1 402-555-0199 #open @ana doi 10.1000/xyz.123'],what:['email','url','money','percent','date','phone','hashtag','mention','doi']});
 assert.deepEqual(x.found[0],{email:['ana@example.org'],url:['https://example.org/a?b=1'],money:['$1,200'],percent:['12.5%'],date:['2024-03-05'],phone:['+1 402-555-0199'],hashtag:['#open'],mention:['@ana'],doi:['10.1000/xyz.123']});
 assert.deepEqual((await t('text.extract',{rows:[{s:'3 of 1,250 in 2021'}],field:'s',what:'number'})).rows[0].number,[3,1250,2021]);
 assert.deepEqual((await t('text.clean',{values:['<p>Tom &amp; Ann&#39;s <b>caf&eacute;</b></p><script>x()</script><p>Second   line</p>']})).texts,["Tom & Ann's caf&eacute;\nSecond line"]);
 assert.deepEqual((await t('text.clean',{values:['See https://a.io now 😀!'],drop:['urls','emoji','punctuation']})).texts,['See now']);
 const kw=await t('text.keywords',{values:['Clean air rules for power plants','New air quality rule','Water quality and the air'],top:3});assert.deepEqual(kw.keywords[0],{word:'air',texts:3,share:1});assert.ok(kw.keywords.some(k=>k.word==='quality'&&k.texts===2));
 assert.ok((await t('text.keywords',{values:['air quality rule','air quality index'],words:2})).keywords[0].word==='air quality');
 const kg=await t('text.keywords',{rows:[{k:'a',s:'river water flows'},{k:'a',s:'water and rivers'},{k:'b',s:'clean air'},{k:'b',s:'air rules'}],field:'s',by:'k',top:1});assert.deepEqual(kg.groups.map(g=>[g.k,g.keywords[0].word]),[['a','water'],['b','air']]);
 const lb=await t('text.label',{rows:[{t:'National Emission Standards for Hazardous Air Pollutants'},{t:'Drinking water: lead and copper'},{t:'Meeting notice'},{t:'Air and water permits for emissions'}],field:'t',kinds:{air:['air','emission','ozone'],water:['water','drinking water','wetland']}});
 assert.deepEqual(lb.rows.map(r=>r.kind),['air','water','other','air']);assert.deepEqual(lb.rows[0].kind_because,['air','emission']);assert.deepEqual(lb.counts,{air:2,water:1,other:1});
 assert.deepEqual((await t('text.label',{values:['Air and water'],kinds:{air:['air'],water:['water']},all:true})).kinds,[['air','water']]);
 assert.deepEqual((await t('text.split',{text:'One. Two! Is it three? Yes',into:'sentences'})).parts,['One.','Two!','Is it three?','Yes']);
 const ch=await t('text.split',{rows:[{id:1,body:Array.from({length:30},(_,i)=>'Sentence number '+i+' is here.').join(' ')}],field:'body',into:'chunks',size:200});assert.ok(ch.rows.length>=4);assert.ok(ch.rows.every(r=>r.body.length<=200&&r.id===1));assert.deepEqual(ch.rows.map(r=>r.part),ch.rows.map((_,i)=>i+1));
 assert.deepEqual((await t('text.count',{values:['One two three. Four five.']})).counts[0].words,5);
 assert.deepEqual((await t('text.fill',{rows:[{name:'Fuji',country:'Japan',year:null}],template:'{name} ({country}), founded {year}',as:'caption'})).rows[0].caption,'Fuji (Japan), founded');
 const d=await t('text.diff',{before:'a\nb\nc',after:'a\nx\nc\nd'});assert.equal(d.same,2);assert.deepEqual(d.changes,[{taken_out:'b',at:2},{put_in:'x',at:2},{put_in:'d',at:4}]);
});

test('places',async()=>{
 const g=await t('geo.parse',{values:['40.44, -79.99','40°26′46″N 79°58′56″W','POINT(-79.99 40.44)','48.85 N, 2.35 E','nowhere']});assert.deepEqual(g.places[0],{lat:40.44,lon:-79.99});near(g.places[1].lat,40.446111,1e-5);near(g.places[1].lon,-79.982222,1e-5);assert.deepEqual(g.places[2],{lat:40.44,lon:-79.99});assert.deepEqual(g.places[3],{lat:48.85,lon:2.35});assert.equal(g.unread,1);
 const cities=[{n:'Lincoln',lat:40.81,lon:-96.7},{n:'Omaha',lat:41.26,lon:-95.93},{n:'Denver',lat:39.74,lon:-104.99},{n:'Nowhere'}];
 const w=await t('geo.within',{rows:cities,center:{lat:40.8,lon:-96.7},km:120});assert.deepEqual(w.rows.map(r=>r.n),['Lincoln','Omaha']);assert.equal(w.unplaced,1);assert.equal(w.outside,1);assert.ok(w.rows[1].km>70&&w.rows[1].km<90);
 assert.deepEqual((await t('geo.within',{rows:cities,box:{south:39,west:-106,north:40,east:-104}})).rows.map(r=>r.n),['Denver']);
 const square={type:'Polygon',coordinates:[[[-97,40],[-95,40],[-95,42],[-97,42],[-97,40]]]};assert.deepEqual((await t('geo.within',{rows:cities,shape:{type:'Feature',geometry:square}})).rows.map(r=>r.n),['Lincoln','Omaha']);
 assert.deepEqual((await t('geo.within',{rows:[{p:{lat:41,lon:-96}}],place:'p',shape:square})).inside,1);
 const b=await t('geo.bounds',{rows:cities});assert.deepEqual(b.box,{south:39.74,west:-104.99,north:41.26,east:-95.93});assert.equal(b.n,3);
 const gr=await t('geo.grid',{rows:cities,cell_km:150});assert.equal(gr.cells[0].n,2);assert.equal(gr.cells.length,2);
 const cl=await t('geo.cluster',{rows:cities,km:100});assert.deepEqual(cl.rows.map(r=>r.group),[1,1,null,null]);assert.equal(cl.groups[0].n,2);assert.equal(cl.alone,1);
 const pa=await t('geo.path',{rows:cities.slice(0,3)});assert.equal(pa.stops,3);assert.ok(pa.km>800&&pa.km<900);assert.ok(pa.straight_km<pa.km);
 const ar=await t('geo.area',{shape:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1],[0,0]]]}});assert.ok(ar.area_km2>12300&&ar.area_km2<12400);near(ar.center.lat,0.4,0.11);
});

test('ties',async()=>{
 const ties=[{a:'x',b:'y'},{a:'y',b:'z'},{a:'x',b:'z'},{a:'p',b:'q'}];
 const d=await t('graph.degree',{rows:ties,from:'a',to:'b'});assert.equal(d.things,5);assert.deepEqual(d.rows.find(r=>r.thing==='z'),{thing:'z',out:0,in:2,neighbours:2});
 const r=await t('graph.rank',{rows:ties,from:'a',to:'b'});assert.equal(r.rows[0].thing,'z');near(r.rows.reduce((s,x)=>s+x.score,0),1,1e-3);
 const g=await t('graph.groups',{rows:ties,from:'a',to:'b'});assert.equal(g.count,2);assert.deepEqual(g.groups.map(x=>x.n),[3,2]);
 assert.deepEqual((await t('graph.path',{rows:[{a:'x',b:'y'},{a:'y',b:'z'},{a:'z',b:'w'}],from:'a',to:'b',start:'x',end:'w'})).path,['x','y','z','w']);
 assert.equal((await t('graph.path',{rows:ties,from:'a',to:'b',start:'z',end:'x'})).found,false);assert.equal((await t('graph.path',{rows:ties,from:'a',to:'b',start:'z',end:'x',either_way:true})).steps,1);
 assert.deepEqual((await t('graph.path',{rows:[{a:'x',b:'z',km:10},{a:'x',b:'y',km:2},{a:'y',b:'z',km:3}],from:'a',to:'b',value:'km',start:'x',end:'z'})).path,['x','y','z']);
 const tr=await t('graph.tree',{rows:[{id:'co',up:null,staff:1},{id:'eng',up:'co',staff:10},{id:'be',up:'eng',staff:5},{id:'ops',up:'co',staff:4},{id:'l1',up:'l2'},{id:'l2',up:'l1'}],id:'id',parent:'up',value:'staff'});
 const by=Object.fromEntries(tr.rows.map(x=>[x.id,x]));assert.equal(by.co.total,20);assert.equal(by.co.under,3);assert.equal(by.be.depth,3);assert.deepEqual(by.be.path,['co','eng','be']);assert.deepEqual(tr.in_a_circle.sort(),['l1','l2']);
});

test('every one of these tools is an operation of the refinery that any layer may call',async()=>{
 const ops=(await at('operations')).PLATFORM_OPERATIONS;for(const n of Object.keys(more.MORE)){assert.equal(ops[n].layer,'refine',n);assert.equal(ops[n].tool,true);assert.ok(ops[n].title.length>40,n);}
 assert.ok(Object.keys(more.MORE).length>=45);
});

test('which groups stand out: one bad driver is found once, and a zone that is slow on one weekday only as that pair',async()=>{
 // eight weeks of a courier's deliveries: Dev runs late everywhere; Millard is slow on Fridays and at no other time
 const rows=JSON.parse((await import('node:fs')).readFileSync(new URL('./data/deliveries.json',import.meta.url),'utf8'));
 const r=await t('calc.standouts',{rows,field:'late',by:['driver','zone','weekday']});
 assert.deepEqual(r.rows.map(x=>x.group),['zone: Millard · weekday: Fri','driver: Dev']);assert.equal(r.of,535);near(r.mean,78/535,1e-4);
 const dev=r.rows[1];assert.deepEqual([dev.driver,dev.zone,dev.weekday,dev.n],['Dev',null,null,110]);near(dev.mean,0.5273,1e-3);   // the larger difference first: every Friday delivery in Millard was late; Dev's three of those are counted thereassert.ok(dev.p<1e-6&&dev.difference>0.4);
 // in minutes, not as a rate: the same two
 const m=await t('calc.standouts',{rows,field:'minutes',by:['driver','zone','weekday']});assert.deepEqual(m.rows.map(x=>x.group).sort(),['driver: Dev','zone: Millard · weekday: Fri']);
 // without pairs the Friday problem is seen only as far as one field shows it: Millard as a whole
 const single=await t('calc.standouts',{rows,field:'late',by:['driver','zone','weekday'],pairs:false});assert.deepEqual(single.rows.map(x=>x.group),['driver: Dev','zone: Millard']);
 // where nothing differs, nothing is said
 const flat=await t('calc.standouts',{rows:rows.filter(x=>x.driver!=='Dev'&&!(x.zone==='Millard'&&x.weekday==='Fri')),field:'late',by:['driver','zone','weekday']});assert.equal(flat.found,0);assert.match(flat.note,/None of the \d+ groups tried/);
 await assert.rejects(()=>t('calc.standouts',{rows:rows.slice(0,10),field:'late',by:['driver']}),/at least 16 are needed/);
});

test('standouts: the words yes and no are a rate, and of a field with two kinds it is the few that stand out',async()=>{
 // 300 visits: of the 60 booked long ahead 24 are missed, of the 240 others 12
 const rows=Array.from({length:300},(_,i)=>({lead:i<60?'long':'short',site:Math.floor(i/3)%2?'east':'west',missed:(i<60?i%5<2:i%20===0)?'yes':'no'}));
 const r=await t('calc.standouts',{rows,field:'missed',by:['lead','site']});
 assert.deepEqual(r.rows.map(x=>[x.group,x.n,x.mean]),[['lead: long',60,0.4]]);assert.equal(r.rows[0].others,0.05);
});

test('standouts: a small group far out comes before a large group a little off — a line\'s night shift three times worse, before a line slightly better',async()=>{
 // 4 lines × 3 shifts × 60 batches: L1 is a little and very steadily better; L3 at night is far worse and uneven
 let k=0;const noise=()=>{k=(k*1103515245+12345)%2147483648;return k/2147483648-0.5;};const rows=[];
 for(const line of ['L1','L2','L3','L4'])for(const shift of ['day','evening','night'])for(let i=0;i<60;i++)rows.push({line,shift,rate:line==='L3'&&shift==='night'?(i%2?5.2:1.2)+noise():line==='L1'?1.0+noise()*0.2:1.4+noise()});
 const r=await t('calc.standouts',{rows,field:'rate',by:['line','shift']});assert.equal(r.rows[0].group,'line: L3 · shift: night');assert.ok(r.rows.some(x=>x.group==='line: L1'));
});

test('when a level shifted: the day a line went bad is found, a steady line gives nothing, and two shifts are both found',async()=>{
 let k=7;const noise=()=>{k=(k+0x6D2B79F5)|0;let x=Math.imul(k^(k>>>15),1|k);x=(x+Math.imul(x^(x>>>7),61|x))^x;return (((x^(x>>>14))>>>0)/4294967296-0.5)*0.6;};const day=i=>new Date(Date.UTC(2026,8,1)+i*86400000).toISOString().slice(0,10);
 const rows=[];for(let i=0;i<90;i++){rows.push({line:'L1',day:day(i),rate:1.2+noise()});rows.push({line:'L3',day:day(i),rate:(i<60?1.1:5.3)+noise()});rows.push({line:'L5',day:day(i),rate:(i<30?2:i<55?4:1)+noise()});}
 const r=await t('calc.shifts',{rows,date:'day',value:'rate',by:'line'});assert.equal(r.series,3);assert.deepEqual(r.rows.map(x=>[x.line,x.from,x.direction]),[['L3',day(60),'up'],['L5',day(55),'down'],['L5',day(30),'up']]);
 const l3=r.rows[0];assert.equal(l3.last_before,day(59));assert.deepEqual([l3.rows_before,l3.rows_after],[60,30]);near(l3.before,1.1,0.1);near(l3.after,5.3,0.1);assert.ok(l3.p<1e-6);
 assert.equal((await t('calc.shifts',{rows:rows.filter(x=>x.line==='L1'),date:'day',value:'rate'})).found,0);
});

// A fall too small against its noise to be sure of is not found — but the week it most likely began is still said,
// with its chance, so an answer can say "likely from 2 November" and not only "no shift".
test('calc.shifts says where a series most likely moved when nothing is sure enough',async()=>{
 const n=[2,4,3,3,4,5,2,2,5,3,4,4,3,0,4,2,4,5,0,3,3,1,2,1],d=new Date('2026-06-29T00:00:00Z');
 const rows=n.map((v,i)=>({week:new Date(d.getTime()+i*7*864e5).toISOString().slice(0,10),hires:v}));
 const r=await t('calc.shifts',{rows,date:'week',value:'hires'});assert.equal(r.found,0);assert.deepEqual(r.rows,[]);
 assert.equal(r.likeliest.length,1);assert.equal(r.likeliest[0].from,'2026-11-02');assert.equal(r.likeliest[0].direction,'down');assert.ok(r.likeliest[0].p>=0.01&&r.likeliest[0].p<0.5);assert.match(r.note,/likely, not as found/);
 const flat=await t('calc.shifts',{rows:rows.map((x,i)=>({...x,hires:3+(i%2)})),date:'week',value:'hires'});assert.equal(flat.found,0);assert.equal(flat.likeliest,undefined);
});
