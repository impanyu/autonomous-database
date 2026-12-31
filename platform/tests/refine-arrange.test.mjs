// The refinery's tools for arranging work and reading a table before it is kept (refine-arrange.ts), called as they
// are; every expected figure is worked out by hand in the comment beside it.
import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
const {at}=scratch('refine-arrange-test');
const {ARRANGE}=await at('refine-arrange'),t=(tool,a)=>ARRANGE[tool].run(a);

test('the tools say what they take, and every argument is told about in the title',()=>{
 assert.equal(Object.keys(ARRANGE).length,6);
 for(const [name,k] of Object.entries(ARRANGE)){assert.ok(/^(calc|geo)\.[a-z]+$/.test(name)&&k.title.length>40&&k.args.startsWith('{')&&typeof k.run==='function',name);
  for(const n of k.args.replace(/[{}?\s]/g,'').split(','))assert.ok(k.title.includes('{'+n)||new RegExp('\\b'+n+'\\b','i').test(k.title),name+' does not say what '+n+' is');}
 const src=String(Object.values(ARRANGE).map(k=>k.run));assert.ok(!/Date\.now|new Date\(\)|Math\.random|fetch\(|require\(|process\./.test(src));
});
test('calc.project: the longest chain of tasks decides the end; the others have slack',()=>{
 // A 3 → B 2 → D 4, and A → C 1 → D. Through B: 3+2+4 = 9; through C: 3+1+4 = 8. Length 9; C may slip 1; E (5, alone) may slip 4.
 const rows=[{id:'A',days:3},{id:'B',days:2,after:'A'},{id:'C',days:1,after:['A']},{id:'D',days:4,after:'B, C'},{id:'E',days:5}];
 const r=t('calc.project',{rows,id:'id',days:'days',after:'after'});assert.equal(r.length,9);assert.deepEqual(r.critical,['A','B','D']);
 const by=Object.fromEntries(r.rows.map(x=>[x.id,x]));assert.deepEqual([by.C.start,by.C.end,by.C.latest_start,by.C.slack,by.C.critical],[3,4,4,1,false]);assert.deepEqual([by.D.start,by.D.end,by.D.slack],[5,9,0]);assert.deepEqual([by.E.slack,by.E.latest_end],[4,9]);
 assert.throws(()=>t('calc.project',{rows:[{id:'A',days:1,after:'B'},{id:'B',days:1,after:'A'}],id:'id',days:'days',after:'after'}),/wait for each other in a ring/);
 assert.throws(()=>t('calc.project',{rows:[{id:'A',days:1,after:'Z'}],id:'id',days:'days',after:'after'}),/"Z", which is not among the tasks/);
 assert.throws(()=>t('calc.project',{rows:[{id:'A',days:-1}],id:'id',days:'days'}),/no number, 0 or more/);assert.throws(()=>t('calc.project',{rows:[{id:'A',days:1},{id:'A',days:2}],id:'id',days:'days'}),/Two tasks are called "A"/);
 assert.deepEqual(t('calc.project',{rows:[{id:1,days:2,what:'Dig'},{id:2,days:3,after:1,what:'Pour'}],id:'id',days:'days',after:'after',name:'what'}).critical,['Dig','Pour']);
});
test('calc.pack: the largest first, each into the first container with room',()=>{
 // Capacity 10; sizes 7 5 4 3 3 2 (sum 24 → at least 3). 7; 5 new; 4 → with 5 (9); 3 → with 7 (10); 3 new; 2 → with 3 (5). Three containers: [7,3] [5,4] [3,2].
 const rows=[4,7,3,5,2,3].map((size,i)=>({item:'p'+i,size}));const r=t('calc.pack',{rows,size:'size',capacity:10,name:'item'});
 assert.deepEqual([r.containers,r.fewest_possible,r.filled],[3,3,0.8]);assert.deepEqual(r.rows.map(b=>[b.used,b.free,b.items]),[[10,0,['p1','p2']],[9,1,['p3','p0']],[5,5,['p5','p4']]]);
 const odd=t('calc.pack',{rows:[{size:12},{size:0},{size:6}],size:'size',capacity:10});assert.deepEqual([odd.containers,odd.too_large,odd.skipped],[1,[1],1]);assert.deepEqual(odd.rows[0].items,[3]);
 assert.throws(()=>t('calc.pack',{rows,size:'size',capacity:0}),/capacity is what one container holds/);
});
test('geo.route: from the first place to the nearest each time, crossings undone',()=>{
 // Four places on the equator at 0°, 3°, 1°, 2° east: 1° is 111.2 km. As given 0→3→1→2: 333.6+222.4+111.2 = 667.2 km. In order 0→1→2→3: 333.6 km — half.
 const rows=[0,3,1,2].map(lon=>({stop:'s'+lon,place:{lat:0,lon}}));const r=t('geo.route',{rows,name:'stop'});
 assert.deepEqual(r.order,['s0','s1','s2','s3']);assert.deepEqual([r.km,r.km_as_given,r.shorter_by],[333.6,667.2,0.5]);assert.deepEqual(r.legs.map(l=>l.km),[111.2,111.2,111.2]);
 const loop=t('geo.route',{rows,name:'stop',loop:true});assert.equal(loop.km,667.2,'there and back along the line');assert.equal(loop.legs.length,4);assert.equal(loop.legs[3].to,'s0');
 // a square walked as a bow-tie is put right: corners (0,0) (1,1) (0,1) (1,0) — the round is the four sides
 const sq=t('geo.route',{rows:[[0,0],[1,1],[0,1],[1,0]].map(([lat,lon])=>({lat,lon})),loop:true});assert.ok(Math.abs(sq.km-4*111.2)<0.5,String(sq.km));assert.ok(sq.shorter_by>0.1);
 assert.equal(t('geo.route',{rows:[{lat:1,lon:1},{x:1}]}).note,'A way needs two places at least.');assert.throws(()=>t('geo.route',{rows,loop:'yes'}),/loop is true/);
});
test('calc.bom: quantities multiply down the levels and add up where a part is used twice',()=>{
 // 1 bike = 2 wheels + 1 frame; 1 wheel = 32 spokes + 1 rim; 1 frame = 4 bolts; 1 rim = 2 bolts. For 3 bikes: 6 wheels, 3 frames, 192 spokes, 6 rims, bolts 3×4 + 6×2 = 24.
 const rows=[['bike','wheel',2],['bike','frame',1],['wheel','spoke',32],['wheel','rim',1],['frame','bolt',4],['rim','bolt',2]].map(([parent,part,quantity])=>({parent,part,quantity}));
 const r=t('calc.bom',{rows,parent:'parent',part:'part',quantity:'quantity',of:'bike',count:3});const q=Object.fromEntries(r.rows.map(x=>[x.part,x.quantity]));
 assert.deepEqual(q,{wheel:6,frame:3,spoke:192,rim:6,bolt:24});assert.deepEqual(r.to_buy,[{part:'spoke',quantity:192},{part:'bolt',quantity:24}]);assert.equal(r.rows.find(x=>x.part==='bolt').depth,3);
 assert.throws(()=>t('calc.bom',{rows:[...rows,{parent:'bolt',part:'bike',quantity:1}],parent:'parent',part:'part',quantity:'quantity',of:'bike'}),/"bike" is made of itself/);
 assert.throws(()=>t('calc.bom',{rows,parent:'parent',part:'part',quantity:'quantity',of:'car'}),/is called "car"/);
});
test('calc.schema: what each column holds, which could be the key, and a class to start from',()=>{
 const rows=[{'Order No':'A-1',region:'North',amount:12.5,day:'2026-12-01',paid:true,note:'x'.repeat(130)},{'Order No':'A-2',region:'South',amount:'7',day:'2026-12-02',paid:false},{'Order No':'A-3',region:'North',amount:3,day:'2026-12-03',paid:'yes'},{'Order No':'A-4',region:'South',amount:9,day:'soon',paid:true}];
 const r=t('calc.schema',{rows});const f=Object.fromEntries(r.fields.map(x=>[x.field,x]));
 assert.deepEqual([f['Order No'].type,f['Order No'].unique,f['Order No'].required],['text',true,true]);assert.deepEqual([f.region.type,f.region.distinct,f.region.indexed],['text',2,true]);
 assert.deepEqual([f.amount.type,f.amount.mixed],['number',undefined],'a number written as words is still a number');assert.deepEqual([f.day.type,f.day.mixed],['text',['date','text']],'one value that is no date makes the column text');
 assert.equal(f.paid.type,'flag');assert.deepEqual([f.note.filled,f.note.required,f.note.searchable],[1,false,true]);assert.deepEqual(r.keys,['Order No']);
 assert.equal(r.class,'class thing {\n  @layer data\n  order_no: text, required, unique\n  region: text, required, indexed\n  amount: number, required\n  day: text, required\n  paid: flag, required\n  note: text, searchable\n}');
 assert.throws(()=>t('calc.schema',{rows:[]}),/rows is empty/);
});
test('calc.confidence: a mean with Student\'s range, a share with Wilson\'s',()=>{
 // 2 4 4 4 5 5 7 9: n 8, mean 5, sample stdev √(32/7) = 2.13809; t(0.975, 7) = 2.3646 (tables); margin 2.3646 × 2.13809 / √8 = 1.7875.
 const m=t('calc.confidence',{values:[2,4,4,4,5,5,7,9]});assert.deepEqual([m.n,m.mean,m.stdev],[8,5,2.1381]);assert.ok(Math.abs(m.t-2.3646)<0.01,String(m.t));assert.ok(Math.abs(m.margin-1.7875)<0.01,String(m.margin));assert.ok(Math.abs(m.low+m.high-10)<1e-3);
 // 40 of 200 at 95%: Wilson's centre (0.2 + 1.96²/400)/(1 + 1.96²/200) = 0.20565, half-width 1.96·√(0.2·0.8/200 + 1.96²/160000)/1.01921 = 0.05493 → 0.1507 to 0.2606.
 const s=t('calc.confidence',{hits:40,of:200});assert.equal(s.share,0.2);assert.ok(Math.abs(s.low-0.1507)<0.0006&&Math.abs(s.high-0.2606)<0.0006,JSON.stringify(s));
 const none=t('calc.confidence',{hits:0,of:10});assert.equal(none.low,0);assert.ok(none.high>0.25&&none.high<0.31,'nothing in ten still leaves room: about 0.28');
 assert.ok(t('calc.confidence',{values:[2,4,4,4,5,5,7,9],level:0.99}).margin>m.margin);assert.equal(t('calc.confidence',{rows:[{v:1},{v:3}],field:'v'}).mean,2);
 assert.throws(()=>t('calc.confidence',{values:[1,2],level:0.8}),/level is 0\.9, 0\.95 or 0\.99/);assert.throws(()=>t('calc.confidence',{hits:5,of:3}),/hits is how many/);assert.equal(t('calc.confidence',{values:[1]}).note,'A range needs two numbers at least.');
});
