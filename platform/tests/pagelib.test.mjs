import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The page library (pagelib.ts): templates of pages that lay themselves out from a class's own fields.
const {at}=scratch('pagelib-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),lib=await at('pagelib');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),out=layers.callerFor('io_out','agent:io_out'),data=layers.callerFor('data','agent:data');
const member={writes:[],sees:[],by:'user:m',user:'m'};const call=(t,a,c=boss)=>o.callTool(db,c,t,a);
await call('class.define',{reason:'trial',source:`class site_ {\n  @layer data\n  x: text\n}\nclass peak {\n  @layer data\n  name: text, required, searchable\n  country: text, indexed\n  kind: text, indexed\n  height: number\n  first_climbed: date\n  spot: place\n  photo: text\n  description: text\n  wikipedia: text\n}\nclass memo {\n  @layer data\n  title: text, required, searchable\n  author: text, indexed\n  body: text\n}\nclass tie {\n  @layer data\n  buyer: text\n  seller: text\n  amount: number\n}\nclass unit {\n  @layer data\n  name: text, required\n  part_of: text\n  staff: number\n}\nclass reading {\n  @layer data\n  taken: date\n  level: number\n}`});
await call('peak.create',{items:[{id:'p1',data:{name:'Fuji',country:'Japan',kind:'volcano',height:3776,first_climbed:'1868-01-01',spot:{lat:35.36,lon:138.73},photo:'https://example.org/fuji.jpg',description:'# Fuji\nA cone.'}},{id:'p2',data:{name:'Eiger',country:'Switzerland',kind:'mountain',height:3967,first_climbed:'1858-08-11',spot:{lat:46.58,lon:8.0}}},{id:'p3',data:{name:'Aso',country:'Japan',kind:'volcano',height:1592}}],reason:'three'});
await call('memo.create',{id:'m1',data:{title:'On peaks',author:'ana',body:'## Peaks\nThey are high.'},reason:'one'});
await call('tie.create',{items:[{id:'t1',data:{buyer:'a',seller:'b',amount:5}},{id:'t2',data:{buyer:'a',seller:'c',amount:2}}],reason:'two'});
await call('unit.create',{items:[{id:'co',data:{name:'Company',staff:9}},{id:'eng',data:{name:'Engineering',part_of:'co',staff:5}}],reason:'two'});
await call('reading.create',{items:[{id:'r1',data:{taken:'2024-01-01',level:3}},{id:'r2',data:{taken:'2024-01-02',level:5}}],reason:'two'});

test('the library lists its pages, shows one, and says which fit a class',async()=>{
 const l=await call('page.library',{},out);assert.equal(l.total,Object.keys(lib.PATTERNS).length);assert.ok(l.total>=13);assert.deepEqual(l.rows.find(r=>r.id==='site').params,['class']);
 assert.deepEqual((await call('page.library',{q:'numbered circles'},out)).rows.map(r=>r.id),['map']);assert.match((await call('page.library',{id:'detail'},out)).means,/serves every object/);
 const fit=Object.fromEntries((await call('page.library',{class:'tie'},out)).rows.map(r=>[r.id,r]));assert.equal(fit.browse.fits,true);assert.equal(fit.map.fits,false);assert.match(fit.map.note,/nothing says where/);assert.equal(fit.timeline.fits,false);assert.match(fit.network.note,/It is told from and to/);
 await assert.rejects(call('page.library',{id:'nope'},out),/has no page "nope"/);
});

test('a whole set of pages for a class, laid out from its fields, that lead to one another',async()=>{
 await assert.rejects(call('page.install',{id:'site',params:{class:'peak'}},data),/Pages are kept by the way out/);
 const r=await call('page.install',{id:'site',params:{class:'peak'},audience:'members'},out);
 assert.deepEqual(r.made.map(m=>m.id),['peak_page','peak_list','peak_overview','peak_map','peak_world','peak_timeline']);
 // the page of one, named after it: its facts, its picture, its text, its place
 const one=await call('page.show',{id:'peak_page',params:{id:'p1'}},member);assert.equal(one.title,'Fuji');assert.deepEqual(one.blocks.map(b=>b.show),['record','image','text','map']);assert.equal(one.blocks[0].rows[0].country,'Japan');assert.equal(one.blocks[0].rows[0].description,undefined);
 // the list: searched, narrowed by what the class is indexed by, each row leading to the page of one; counts lead back narrowed
 const list=await call('page.show',{id:'peak_list'},member);assert.equal(list.title,'Peaks');assert.equal(list.blocks[0].search,true);assert.deepEqual(list.blocks[0].filters,['country','kind']);assert.deepEqual(list.blocks[0].open,{page:'peak_page',param:'id'});
 assert.deepEqual(list.blocks[0].rows.map(x=>x.name),['Aso','Eiger','Fuji']);assert.equal(list.blocks[0].rows[0].spot,undefined);assert.equal(list.blocks[1].show,'bar');assert.deepEqual(list.blocks[1].links.country,{page:'peak_list',block:0,filter:'country'});
 assert.deepEqual((await call('page.show',{id:'peak_list',block:0,filters:{country:'Japan'}},member)).blocks[0].rows.map(x=>x.name),['Aso','Fuji']);
 const ov=await call('page.show',{id:'peak_overview'},member);assert.deepEqual(ov.blocks.map(b=>b.show||'table'),['numbers','bar','pie','ranking','table']);assert.equal(ov.blocks[0].rows[0].peaks,3);assert.equal(ov.blocks[3].rows[0].name,'Eiger');
 const map=await call('page.show',{id:'peak_map'},member);assert.deepEqual(map.blocks.map(b=>b.show||'table'),['clusters','density','table']);assert.equal(map.blocks[0].rows.length,3);assert.deepEqual(map.blocks[0].open,{page:'peak_page',param:'id'});
 const world=await call('page.show',{id:'peak_world'},member);assert.equal(world.blocks[0].show,'countries');assert.ok(world.blocks[0].rows.length>=1);assert.ok(world.blocks[0].rows.every(r=>r.n>=1));
 const tl=await call('page.show',{id:'peak_timeline'},member);assert.equal(tl.blocks[0].show,'timeline');assert.equal(tl.blocks[0].rows[0].name,'Fuji');
 // they name one another
 assert.ok(list.related.some(x=>x.id==='peak_map')&&list.related.some(x=>x.id==='peak_overview'));
 // again: refused, unless asked to lay them out again
 await assert.rejects(call('page.install',{id:'site',params:{class:'peak'}},out),/There are pages "peak_page", "peak_list".*renew: true/);
 assert.equal((await call('page.install',{id:'site',params:{class:'peak'},audience:'members',renew:true},out)).made.every(m=>m.renewed),true);
});

test('each pattern fits the classes it is for, and says so when it does not',async()=>{
 const ok=async(id,params,name)=>{const r=await call('page.install',{id,params,audience:'staff',...(name?{name}:{})},out);for(const m of r.made){const p=await call('page.show',{id:m.id,...(m.params?{params:{id:params.example||(params.class==='memo'?'m1':'p1')}}:{})},boss);assert.ok(p.blocks.length>=1,m.id);}return r.made.map(m=>m.id);};
 assert.deepEqual(await ok('cards',{class:'peak'}),['peak_cards']);assert.deepEqual(await ok('gallery',{class:'peak'}),['peak_gallery']);assert.deepEqual(await ok('board',{class:'peak',by:'kind'}),['peak_board']);
 assert.deepEqual(await ok('trend',{class:'reading'}),['reading_trend']);assert.deepEqual(await ok('reader',{class:'memo'}),['memo_reader_one','memo_reader']);
 assert.deepEqual(await ok('network',{class:'tie',from:'buyer',to:'seller',value:'amount'}),['tie_web']);assert.deepEqual(await ok('tree',{class:'unit',parent:'part_of'}),['unit_tree']);
 assert.deepEqual(await ok('browse',{class:'tie'},'deals'),['deals_list']);assert.deepEqual(await ok('detail',{class:'unit',example:'co'}),['unit_page']);
 // a list made after the page of one leads to it
 const b=await call('page.install',{id:'browse',params:{class:'unit'},audience:'staff'},out);assert.deepEqual((await call('page.show',{id:b.made[0].id},boss)).blocks[0].open,{page:'unit_page',param:'id'});
 const reader=await call('page.show',{id:'memo_reader_one',params:{id:'m1'}},boss);assert.equal(reader.title,'On peaks');assert.equal(reader.blocks[0].show,'text');
 await assert.rejects(call('page.install',{id:'map',params:{class:'tie'}},out),/does not fit: "tie" has no field of type place.*page\.library\(\{class: "tie"\}\)/);
 await assert.rejects(call('page.install',{id:'timeline',params:{class:'peak',date:'height'}},out),/"height" is a field of type number; this is a field of type date/);
 await assert.rejects(call('page.install',{id:'network',params:{class:'tie',from:'buyer'}},out),/needs to:/);
 await assert.rejects(call('page.install',{id:'board',params:{class:'peak',by:'colour'}},out),/"peak" has no field "colour"/);
 await assert.rejects(call('page.install',{id:'browse',params:{class:'nothing'}},out),/There is no class "nothing"/);
 await assert.rejects(call('page.install',{id:'browse',params:{class:'peak',colour:'red'}},out),/is not told colour/);
});

test('a reader narrows a number or a date by a range as well as by one value',async()=>{
 const out=layers.callerFor('io_out','agent:io_out');
 await call('page.create',{id:'peak_heights',data:{title:'Peaks by height',audience:'members',blocks:[{title:'Peaks',class:'peak',fields:['name','height','first_climbed'],filters:['height','first_climbed','country'],sort:'name',limit:50}]},reason:'to narrow by numbers'},out);
 const names=async f=>(await call('page.show',{id:'peak_heights',block:0,filters:f},member)).blocks[0].rows.map(x=>x.name);
 assert.deepEqual(await names({height:'>= 3776'}),['Eiger','Fuji']);assert.deepEqual(await names({height:'< 3000'}),['Aso']);assert.deepEqual(await names({height:'3700..3800'}),['Fuji']);assert.deepEqual(await names({height:3967}),['Eiger']);
 assert.deepEqual(await names({first_climbed:'>= 1860-01-01'}),['Fuji']);assert.deepEqual(await names({country:'Japan',height:'> 2000'}),['Fuji']);
 assert.deepEqual(await names({country:'>= nowhere'}),[]);       // not a number or a date: the value as written
});

test('a chart over months may name its column either way, and the reader is given the name the rows carry',async()=>{
 for(const [id,x] of [['by_month_a','taken:month'],['by_month_b','taken_month']]){
  await call('page.create',{id,data:{title:'Readings by month',audience:'members',blocks:[{title:'By month',class:'reading',group:['taken:month'],agg:{n:'count'},sort:'taken_month',show:'column',with:{x,y:'n'}}]},reason:'months'},out);
  const b=(await call('page.show',{id},member)).blocks[0];assert.deepEqual([b.with.x,b.rows[0].taken_month,b.rows[0].n],['taken_month','2024-01',2]);}
});

test('findings in plain sentences: a class of sentences becomes a page to read, in its order, with its parts counted',async()=>{
 await call('class.define',{reason:'findings',source:'class safety_brief {\n  @layer data\n  sentence: text, required\n  section: text, indexed\n  position: number\n  asof: date\n}'});
 await call('safety_brief.create',{items:[['b2','Fire is the hazard named most often.','hazards',2],['b1','Recalls fell from 152 to 128.','trend',1],['b3','Check stock for 48 notices.','stock',3],['b4','Electric shock comes second.','hazards',4]].map(([id,sentence,section,position])=>({id,data:{sentence,section,position,asof:'2026-12-22'}})),reason:'four'});
 assert.ok((await call('page.library',{class:'safety_brief'},out)).rows.some(r=>r.id==='findings'));
 await call('page.install',{id:'findings',params:{class:'safety_brief'},audience:'members'},out);
 const p=await call('page.show',{id:'safety_brief_findings'},member);assert.equal(p.blocks[0].show,'list');assert.deepEqual(p.blocks[0].rows.map(r=>r.sentence.slice(0,7)),['Recalls','Fire is','Check s','Electri']);assert.deepEqual(p.blocks[0].with,{title:'sentence',note:'section',value:'asof'});
 assert.deepEqual(p.blocks[1].rows[0],{section:'hazards',n:2});assert.deepEqual((await call('page.show',{id:'safety_brief_findings',block:0,filters:{section:'stock'}},member)).blocks[0].rows.length,1);
 await assert.rejects(call('page.install',{id:'findings',params:{class:'peak'}},out),/no field named sentence, says, finding/);
});

test('steady: a number against its usual range, with the kinds that make most of it',async()=>{
 await call('class.define',{reason:'checks',source:'class qcheck {\n  @layer data\n  name: text\n  day: date\n  rate: number\n  defect: text, indexed\n}'});
 await call('qcheck.create',{reason:'ten',items:Array.from({length:10},(_,i)=>({id:'q'+i,data:{name:'Batch '+i,day:'2026-12-'+String(i+1).padStart(2,'0'),rate:i<8?1+i%2*0.2:6,defect:i%3?'seal':'label'}}))});
 assert.ok((await call('page.library',{class:'qcheck'},out)).rows.some(r=>r.id==='steady'));await call('page.install',{id:'steady',params:{class:'qcheck'},audience:'members'},out);
 const p=await call('page.show',{id:'qcheck_steady'},member);assert.deepEqual(p.blocks.map(b=>b.show||'table'),['control','numbers','pareto','table']);assert.equal(p.blocks[0].rows.length,10);assert.deepEqual(p.blocks[2].rows[0],{defect:'seal',n:6});assert.equal(p.blocks[3].rows[0].rate,6);
 await assert.rejects(call('page.install',{id:'steady',params:{class:'qcheck',base:'six'}},out),/base is a number above zero/);await call('page.install',{id:'steady',params:{class:'qcheck',base:6},audience:'members',renew:true},out);assert.equal((await call('page.get',{id:'qcheck_steady'},out)).blocks[0].with.base,6);
 await call('class.define',{reason:'words only',source:'class remark {\n  @layer data\n  said: text\n  on: date\n}'});await assert.rejects(call('page.install',{id:'steady',params:{class:'remark'}},out),/no number to watch/);
});

test('a page of one object made after the lists of its class: the maker is told which lists do not lead to it yet',async()=>{
 await call('class.define',{reason:'late',source:'class late_thing {\n  @layer data\n  name: text\n  size: number\n}'});await call('late_thing.create',{reason:'one',items:[{id:'t1',data:{name:'A',size:1}}]});
 await call('page.install',{id:'browse',params:{class:'late_thing'},audience:'members'},out);const r=await call('page.install',{id:'detail',params:{class:'late_thing'},audience:'members'},out);
 assert.deepEqual(r.apart,['late_thing_list']);assert.match(r.note,/do not lead to it/);
 const again=await call('page.install',{id:'browse',params:{class:'late_thing'},audience:'members',renew:true},out);assert.equal(again.apart,undefined);assert.deepEqual((await call('page.get',{id:'late_thing_list'},out)).blocks[0].open,{page:'late_thing_page',param:'id'});
});

test('what a row points to is shown by its name: the block carries the names, the value stays the id',async()=>{
 await call('class.define',{reason:'tree',source:'class org_unit {\n  @layer data\n  name: text\n  above: ref org_unit\n}'});
 await call('org_unit.create',{reason:'three',items:[{id:'u0',data:{name:'Head office'}},{id:'u1',data:{name:'Sales',above:'u0'}},{id:'u2',data:{name:'Field',above:'u1'}}]});
 await call('page.install',{id:'browse',params:{class:'org_unit'},audience:'members'},out);const b=(await call('page.show',{id:'org_unit_list'},member)).blocks[0];
 assert.deepEqual(b.names,{above:{u0:'Head office',u1:'Sales'}});assert.equal(b.rows.find(r=>r.name==='Field').above,'u1');
 // the tree finds what sits above by itself: the one field of the class that points to the class
 const lib=(await call('page.library',{class:'org_unit'},out)).rows.find(r=>r.id==='tree');assert.notEqual(lib.fits,false);
 const t=await call('page.install',{id:'tree',params:{class:'org_unit'},audience:'members'},out);const tb=(await call('page.show',{id:t.made[0].id},member)).blocks[0];
 assert.equal(tb.show,'tree');assert.equal(tb.with.parent,'above');
 await assert.rejects(call('page.install',{id:'tree',params:{class:'peak'},audience:'members'},out),/no field that points to its own class.*"parent"/);
});

test('by country, alone and after the list: its bars lead to the list only when the list is there',async()=>{
 await call('class.define',{reason:'sent',source:'class parcel {\n  @layer data\n  name: text\n  country: text, indexed\n  worth: number\n}'});await call('parcel.create',{reason:'two',items:[{id:'p1',data:{name:'A',country:'France',worth:5}},{id:'p2',data:{name:'B',country:'Kenya',worth:7}}]});
 await call('page.install',{id:'world',params:{class:'parcel'},audience:'members'},out);assert.equal((await call('page.get',{id:'parcel_world'},out)).blocks[0].links,undefined);
 await call('page.install',{id:'browse',params:{class:'parcel'},audience:'members'},out);await call('page.install',{id:'world',params:{class:'parcel'},audience:'members',renew:true},out);
 assert.deepEqual((await call('page.get',{id:'parcel_world'},out)).blocks[0].links,{country:{page:'parcel_list',block:0,filter:'country'}});assert.equal((await call('page.show',{id:'parcel_world'},member)).blocks.length,3);
});

test('every page of the library is made on its own, on a class with nothing else made for it, and shows',async()=>{
 const lib=await at('pagelib');const told={tree:{parent:'above'},network:{from:'name',to:'head'},schedule:{start:'day',end:'ended'},workload:{opened:'day',closed:'ended'},stock:{stock:'amount'},results:{top:'amount',bottom:'rating'},targets:{target:'rating'},upcoming:{date:'day'},tally:{count:'amount'}};
 for(const id of Object.keys(lib.PATTERNS)){const cls='solo_'+id;
  await call('class.define',{reason:'alone',source:'class '+cls+' {\n  @layer data\n  @entries members\n  done: flag\n  url: text\n  receipt: text\n  name: text\n  role: text\n  head: text\n  above: ref '+cls+'\n  photo: text\n  day: date\n  ended: date\n  amount: number\n  rating: number\n  kind: text, indexed\n  country: text, indexed\n  spot: place\n  body: text\n  says: text\n}'});
  await call(cls+'.create',{reason:'three',items:[0,1,2].map(i=>({id:'o'+i,data:{name:'Thing '+i,head:'Head '+(i%2),...(i?{above:'o0'}:{}),photo:'https://example.com/'+i+'.png',day:'2026-12-0'+(i+1),amount:10+i,kind:i%2?'a':'b',country:i?'France':'Kenya',spot:{lat:10+i,lon:20+i},body:'Words '+i,says:'Thing '+i+' is fine.'}}))});
  const r=await call('page.install',{id,params:{class:cls,...(told[id]||{})},audience:'members'},out);assert.ok(r.made.length>=1,id);
  for(const m of r.made){const p=await call('page.show',{id:m.id,...(m.params?{params:{[m.params[0]]:'o1'}}:{})},member);assert.ok(p.blocks.length>=1&&p.blocks.every(b=>b.text!==undefined||Array.isArray(b.rows)||Array.isArray(b.inputs)),id+': '+m.id);}}
});

// Every page made for one class has a title of its own: two tabs of the same words cannot be told apart.
test('the pages of the library, all made for one class, each have their own title',async()=>{
 const lib=await at('pagelib');const cls='every_one';
 await call('class.define',{reason:'all at once',source:'class '+cls+' {\n  @layer data\n  @entries members\n  done: flag\n  url: text\n  receipt: text\n  name: text\n  role: text\n  head: text\n  above: ref '+cls+'\n  photo: text\n  day: date\n  ended: date\n  amount: number\n  rating: number\n  kind: text, indexed\n  country: text, indexed\n  spot: place\n  body: text\n  says: text\n}'});
 await call(cls+'.create',{reason:'two',items:[0,1].map(i=>({id:'o'+i,data:{name:'Thing '+i,head:'H',photo:'https://example.com/'+i+'.png',day:'2026-12-0'+(i+1),amount:10+i,kind:'a',country:'France',spot:{lat:10,lon:20},body:'Words',says:'Fine.'}}))});
 const titles={};
 for(const id of Object.keys(lib.PATTERNS)){if(id==='site')continue;const r=await call('page.install',{id,params:{class:cls,...(id==='network'?{from:'name',to:'head'}:id==='schedule'?{start:'day',end:'ended'}:id==='workload'?{opened:'day',closed:'ended'}:id==='stock'?{stock:'amount'}:id==='results'?{top:'amount',bottom:'rating'}:id==='targets'?{target:'rating'}:id==='upcoming'?{date:'day'}:id==='tally'?{count:'amount'}:{})},audience:'members'},out);
  for(const m of r.made){const pg=await call('page.get',{id:m.id},out);(titles[pg.title]||=[]).push(m.id);}}
 assert.deepEqual(Object.entries(titles).filter(([t,ids])=>ids.length>1&&!/\{/.test(t)),[]);
});

test('spread, top and cross: the fields are found from the class or said, and a class that lacks them is told what to say',async()=>{
 await call('class.define',{reason:'three more',source:'class visit {\n  @layer data\n  name: text\n  clinic: text, indexed\n  cause: text, indexed\n  day: date\n  wait: number\n}\nclass bare_note {\n  @layer data\n  name: text\n}'});
 await call('visit.create',{reason:'rows',items:[0,1,2,3].map(i=>({id:'v'+i,data:{name:'Visit '+i,clinic:i%2?'North':'South',cause:i<2?'flu':'fall',day:'2026-12-0'+(i+1),wait:10+i*5}}))});
 const show=async(id,params)=>{const r=await call('page.install',{id,params,audience:'members'},out);return (await call('page.show',{id:r.made[0].id},member)).blocks;};
 const sp=await show('spread',{class:'visit'});assert.deepEqual(sp.map(b=>b.show||'table'),['histogram','numbers','boxplot','table','table']);assert.deepEqual(sp[2].with,{x:'clinic',y:'wait'});assert.equal(sp[3].rows[0].wait,25);assert.equal(sp[4].rows[0].wait,10);
 const tp=await show('top',{class:'visit',by:'cause'});assert.deepEqual(tp.map(b=>b.show||'table'),['ranking','numbers','pareto','table']);assert.equal(tp[0].rows[0].name,'Visit 3');assert.deepEqual(tp[2].rows.map(r=>[r.cause,r.wait]),[['fall',45],['flu',25]]);
 const st=await show('stages',{class:'visit',by:'cause',value:'wait'});assert.deepEqual(st.map(b=>b.show||'table'),['bar','numbers','table','board']);assert.deepEqual(st[0].rows.map(r=>[r.cause,r.wait]),[['fall',45],['flu',25]]);assert.deepEqual(st[3].with,{by:'cause',title:'name',note:'wait'});assert.equal(st[3].rows[0].name,'Visit 3');
 const sc=await call('page.install',{id:'stages',params:{class:'visit'},audience:'members',renew:true},out);assert.deepEqual((await call('page.show',{id:sc.made[0].id},member)).blocks[0].with,{x:'clinic',y:'counted'});await assert.rejects(call('page.install',{id:'stages',params:{class:'bare_note'},audience:'members'},out),/says the stage.*by: "stage"/);
 const cr=await show('cross',{class:'visit'});assert.deepEqual(cr.map(b=>b.show),['heatmap','crosstab','bar','column']);assert.deepEqual(cr[1].with,{x:'cause',y:'clinic',value:'counted'});assert.equal(cr[1].rows.length,4);
 const cv=await call('page.install',{id:'cross',params:{class:'visit',across:'day',down:'cause',value:'wait'},audience:'members',renew:true},out);assert.deepEqual((await call('page.show',{id:cv.made[0].id},member)).blocks[0].with,{x:'day',y:'cause',value:'wait'});
 const mo=await show('monthly',{class:'visit',value:'wait'});assert.deepEqual(mo.map(b=>b.show||'table'),['column','numbers','crosstab','table','table']);assert.deepEqual(mo[0].rows,[{day_month:'2026-12',wait:70}]);assert.deepEqual(mo[2].with,{x:'day_month',y:'clinic',value:'wait'});assert.deepEqual(mo[4].rows[0],{day_year:'2026',wait:70,counted:4,average:17.5});
 const mc=await call('page.install',{id:'monthly',params:{class:'visit'},audience:'members',renew:true},out);assert.deepEqual((await call('page.show',{id:mc.made[0].id},member)).blocks[0].rows,[{day_month:'2026-12',counted:4}]);await assert.rejects(call('page.install',{id:'monthly',params:{class:'bare_note'},audience:'members'},out),/no field of type date/);
 await call('class.define',{reason:'cash',source:'class bank_line {\n  @layer data\n  name: text\n  on: date\n  sum: number\n  kind: text, indexed\n}'});
 await call('bank_line.create',{reason:'rows',items:[['2026-01-05',5000,'sale'],['2026-01-20',-9000,'rent'],['2026-02-03',6000,'sale'],['2026-02-18',-2500,'wages'],['2026-02-19',-500,'rent']].map(([on,sum,kind],i)=>({id:'b'+i,data:{name:'Line '+i,on,sum,kind}}))});
 const my=await show('money',{class:'bank_line'});assert.deepEqual(my.map(b=>b.show||'table'),['column','numbers','column','column','table','table']);
 assert.deepEqual(my[0].rows,[{on_month:'2026-01',net:-4000},{on_month:'2026-02',net:3000}]);assert.deepEqual(my[1].rows,[{net:-1000,movements:5}]);assert.deepEqual(my[2].rows,[{on_month:'2026-01',in:5000,movements:1},{on_month:'2026-02',in:6000,movements:1}]);
 assert.deepEqual(my[3].rows,[{on_month:'2026-01',out:-9000,movements:1},{on_month:'2026-02',out:-3000,movements:2}]);assert.deepEqual(my[4].rows.map(r=>[r.kind,r.net]),[['rent',-9500],['wages',-2500],['sale',11000]]);assert.deepEqual(my[5].rows.map(r=>r.sum),[-9000,-2500,-500]);
 await assert.rejects(call('page.install',{id:'money',params:{class:'bare_note'},audience:'members'},out),/a movement of money has a day and an amount/);
 await assert.rejects(call('page.install',{id:'money',params:{class:'visit'},audience:'members'},out),/say which number is the money — amount: "wait"/);assert.equal((await call('page.install',{id:'money',params:{class:'visit',amount:'wait'},audience:'members'},out)).made.length,1);
 {const lib=await at('pagelib');void lib;const f=Object.fromEntries((await call('page.library',{class:'bank_line'},out)).rows.map(x=>[x.id,x.fits]));assert.equal(f.money,true);}
 await call('class.define',{reason:'scores',source:'class review {\n  @layer data\n  name: text\n  product: text, indexed\n  given: date\n  helpful: number\n  rating: number\n}'});
 await call('review.create',{reason:'rows',items:[[5,'Kettle','2026-11-03'],[4,'Kettle','2026-11-20'],[1,'Toaster','2026-12-02'],[2,'Toaster','2026-12-05'],[5,'Kettle','2026-12-09'],[null,'Toaster','2026-12-10']].map(([rating,product,given],i)=>({id:'r'+i,data:{name:'Review '+i,product,given,helpful:i,...(rating===null?{}:{rating})}}))});
 const ra=await show('ratings',{class:'review'});assert.deepEqual(ra.map(b=>b.show||'table'),['column','numbers','bar','line','table']);assert.deepEqual(ra[0].rows,[{rating:1,counted:1},{rating:2,counted:1},{rating:4,counted:1},{rating:5,counted:2}]);
 assert.deepEqual(ra[1].rows,[{average:3.4,counted:5,lowest:1,highest:5}]);assert.deepEqual(Object.keys(ra[1].rows[0]),['average','counted','lowest','highest'],'figures stand in the order they were written');assert.deepEqual(ra[2].rows.map(r=>[r.product,r.average,r.counted]),[['Toaster',1.5,2],['Kettle',4.666666667,3]]);assert.deepEqual(ra[3].rows.map(r=>[r.given_month,r.average]),[['2026-11',4.5],['2026-12',2.666666667]]);assert.deepEqual(ra[4].rows.slice(0,2).map(r=>[r.name,r.rating]),[['Review 2',1],['Review 3',2]]);
 await assert.rejects(call('page.install',{id:'ratings',params:{class:'bare_note'},audience:'members'},out),/a rating has a score/);
 await assert.rejects(call('page.install',{id:'ratings',params:{class:'visit'},audience:'members'},out),/say which number is the score people gave — score: "wait"/);assert.equal((await show('ratings',{class:'visit',score:'wait'}))[1].rows[0].counted,4);
 {const fits=Object.fromEntries((await call('page.library',{class:'visit'},out)).rows.map(x=>[x.id,x.fits]));assert.deepEqual([fits.ratings,fits.workload,fits.monthly],[false,false,true]);const f2=Object.fromEntries((await call('page.library',{class:'review'},out)).rows.map(x=>[x.id,x.fits]));assert.equal(f2.ratings,true);}
 await call('class.define',{reason:'work',source:'class chore {\n  @layer data\n  name: text\n  owner: text, indexed\n  since: date\n  resolved_at: date\n}'});
 await call('chore.create',{reason:'rows',items:[['2026-10-05','2026-10-20','Ana'],['2026-10-28','2026-11-03','Ben'],['2026-11-10',null,'Ana'],['2026-11-15','2026-12-01','Ben'],['2026-12-02',null,'Ana'],['2026-12-08',null,'Ben']].map(([since,done,owner],i)=>({id:'w'+i,data:{name:'Chore '+i,owner,since,...(done?{resolved_at:done}:{})}}))});
 const wl=await show('workload',{class:'chore'});assert.deepEqual(wl.map(b=>b.show||'table'),['numbers','column','column','bar','table']);assert.deepEqual(wl[0].rows.map(r=>[r.open,String(r.oldest).slice(0,10)]),[[3,'2026-11-10']]);
 assert.deepEqual(wl[1].rows,[{since_month:'2026-10',came:2},{since_month:'2026-11',came:2},{since_month:'2026-12',came:2}]);assert.deepEqual(wl[2].rows,[{resolved_at_month:'2026-10',done:1},{resolved_at_month:'2026-11',done:1},{resolved_at_month:'2026-12',done:1}]);
 assert.deepEqual(wl[3].rows.map(r=>[r.owner,r.open]),[['Ana',2],['Ben',1]]);assert.deepEqual(wl[4].rows.map(r=>r.name),['Chore 2','Chore 4','Chore 5']);
 await assert.rejects(call('page.install',{id:'workload',params:{class:'visit'},audience:'members'},out),/not two dates.*opened, closed/);
 await call('class.define',{reason:'two dates, neither a day of ending',source:'class slot {\n  @layer data\n  name: text\n  starts: date\n  since: date\n}'});await assert.rejects(call('page.install',{id:'workload',params:{class:'slot'},audience:'members'},out),/say which date is the day it was done — closed: "since"/);
 assert.equal((await call('page.install',{id:'workload',params:{class:'slot',opened:'since',closed:'starts'},audience:'members'},out)).made.length,1);
 await call('class.define',{reason:'spans',source:'class stay {\n  @layer data\n  name: text\n  room: text, indexed\n  starts: date\n  ends: date\n}'});
 await call('stay.create',{reason:'rows',items:[['2026-12-01','2026-12-04','A'],['2026-12-03','2026-12-10','B'],['2026-12-20','2027-01-02','A']].map(([starts,ends,room],i)=>({id:'s'+i,data:{name:'Stay '+i,room,starts,ends}}))});
 const sched=await show('schedule',{class:'stay'});assert.deepEqual(sched.map(b=>b.show||'table'),['numbers','gantt','calendar','bar','table']);assert.deepEqual(sched[0].rows.map(r=>[r.count,String(r.first).slice(0,10),String(r.last).slice(0,10)]),[[3,'2026-12-01','2027-01-02']]);
 assert.deepEqual(sched[1].rows.map(r=>r.name),['Stay 2','Stay 1','Stay 0']);assert.deepEqual(sched[1].with,{title:'name',start:'starts',end:'ends'});assert.deepEqual(sched[3].rows.map(r=>[r.room,r.n]),[['A',2],['B',1]]);
 await assert.rejects(call('page.install',{id:'schedule',params:{class:'visit'},audience:'members'},out),/not two dates.*start, end/);await assert.rejects(call('page.install',{id:'schedule',params:{class:'chore'},audience:'members'},out),/say which are the first day and the last — start: "since", end: "resolved_at"/);
 assert.equal((await call('page.install',{id:'schedule',params:{class:'chore',start:'since',end:'resolved_at'},audience:'members'},out)).made.length,1);
 {const f=Object.fromEntries((await call('page.library',{class:'stay'},out)).rows.map(x=>[x.id,x.fits]));assert.deepEqual([f.schedule,f.workload],[true,false]);const g=Object.fromEntries((await call('page.library',{class:'chore'},out)).rows.map(x=>[x.id,x.fits]));assert.equal(g.schedule,false);}
 for(const q of ['gantt','排班','roster']){const l=await call('page.library',{q},out);assert.ok(l.rows.slice(0,3).some(x=>x.id==='schedule'),q+' → '+l.rows.slice(0,3).map(x=>x.id));}
 await call('class.define',{reason:'goods',source:'class part {\n  @layer data\n  name: text\n  bin: text, indexed\n  stock: number\n  weight: number\n}'});
 await call('part.create',{reason:'rows',items:[['Bolt',120,'A'],['Nut',0,'A'],['Washer',3,'B'],['Gear',40,'B'],['Belt',null,'B']].map(([name,stock,bin],i)=>({id:'q'+i,data:{name,bin,weight:1,...(stock===null?{}:{stock})}}))});
 const stk=await show('stock',{class:'part'});assert.deepEqual(stk.map(b=>b.show||'table'),['numbers','numbers','table','bar','histogram','table']);assert.deepEqual(stk[0].rows,[{counted:4,units:163}]);assert.deepEqual(stk[1].rows,[{run_out:1}]);
 assert.deepEqual(stk[2].rows.map(r=>[r.name,r.stock]),[['Nut',0],['Washer',3]]);assert.deepEqual(stk[3].rows.map(r=>[r.bin,r.units]),[['A',120],['B',43]]);assert.deepEqual(stk[5].rows.map(r=>r.name),['Bolt','Gear','Washer','Nut']);
 {const r2=await call('page.install',{id:'stock',params:{class:'part',low:40},audience:'members',renew:true},out);assert.deepEqual((await call('page.show',{id:r2.made[0].id},member)).blocks[2].rows.map(r=>r.name),['Nut','Washer','Gear']);}
 await assert.rejects(call('page.install',{id:'stock',params:{class:'visit'},audience:'members'},out),/say which number is how many are in stock — stock: "wait"/);await assert.rejects(call('page.install',{id:'stock',params:{class:'bare_note'},audience:'members'},out),/what is in stock is counted/);
 for(const q of ['inventory','库存','out of stock']){const l=await call('page.library',{q},out);assert.ok(l.rows.slice(0,3).some(x=>x.id==='stock'),q+' → '+l.rows.slice(0,3).map(x=>x.id));}
 // results: rates taken of the totals, by kind and month by month; fits on its own only where the numbers' names say one follows from the other
 await call('class.define',{reason:'ads',source:'class ad_day {\n  @layer data\n  campaign: text, indexed\n  day: date, indexed\n  spend: number\n  impressions: number\n  clicks: number\n  revenue: number\n}'});
 await call('ad_day.create',{reason:'rows',items:[['Spring','2026-01-10',100,10000,200,300],['Spring','2026-02-10',100,10000,300,500],['Brand','2026-01-12',50,1000,100,0],['Idle','2026-02-01',0,0,0,0]].map(([campaign,day,spend,impressions,clicks,revenue],i)=>({id:'a'+i,data:{campaign,day,spend,impressions,clicks,revenue}}))});
 const res=await show('results',{class:'ad_day'});assert.deepEqual(res.map(b=>b.show||'table'),['numbers','numbers','table','bar','line','line','line']);
 assert.deepEqual(res[0].rows,[{impressions:21000,clicks:600,spend:250,revenue:800}]);assert.deepEqual(res[1].rows,[{click_rate_percent:2.8571,cost_per_click:0.416667,return_on_spend:3.2}]);
 assert.deepEqual(res[2].rows.map(r=>[r.campaign,r.click_rate_percent,r.return_on_spend]),[['Spring',2.5,4],['Brand',10,0],['Idle',null,null]]);assert.deepEqual(res[4].rows,[{day_month:'2026-01',click_rate_percent:2.7273},{day_month:'2026-02',click_rate_percent:3}]);
 {const fit=Object.fromEntries((await call('page.library',{class:'ad_day'},out)).rows.map(x=>[x.id,x]));assert.equal(fit.results.fits,true);const pf=Object.fromEntries((await call('page.library',{class:'part'},out)).rows.map(x=>[x.id,x]));assert.equal(pf.results.fits,false);assert.match(pf.results.note,/say them — top: "stock", bottom: "weight"/);
  const own=await call('page.install',{id:'results',params:{class:'part',top:'stock',bottom:'weight'},audience:'members'},out);assert.deepEqual((await call('page.show',{id:own.made[0].id},member)).blocks[1].rows,[{stock_per_weight:40.75}]);}
 assert.deepEqual((await call('ad_day.list',{group:['day:week'],agg:{n:'count',rate:'ratio:clicks/impressions'}},out)).rows,[{day_week:'2026-01-05',n:1,rate:0.02},{day_week:'2026-01-12',n:1,rate:0.1},{day_week:'2026-01-26',n:1,rate:null},{day_week:'2026-02-09',n:1,rate:0.03}]);
 await assert.rejects(call('ad_day.list',{group:[],agg:{r:'ratio:clicks'}},out),/one number field over another/);await assert.rejects(call('ad_day.list',{group:[],agg:{r:'ratio:clicks/campaign'}},out),/ratio needs number fields; "campaign" is text/);
 for(const q of ['click rate','转化率','campaign performance']){const l=await call('page.library',{q},out);assert.ok(l.rows.slice(0,3).some(x=>x.id==='results'),q+' → '+l.rows.slice(0,3).map(x=>x.id));}
 for(const id of ['spread','top'])await assert.rejects(call('page.install',{id,params:{class:'bare_note'},audience:'members'},out),/no number/);
 await assert.rejects(call('page.install',{id:'cross',params:{class:'bare_note'},audience:'members'},out),/not two fields.*"across" and "down"/);
});

test('the page library is found by the words people of the trade use',async()=>{
 const P={pipeline:'stages',backlog:'workload','open tickets':'workload',reviews:'ratings',nps:'ratings',workflow:'stages',distribution:'spread',histogram:'spread',ranking:'top',leaderboard:'top',pivot:'cross',crosstab:'cross',matrix:'cross',dashboard:'overview',kanban:'board',calendar:'timeline',directory:'cards',photos:'gallery',article:'reader',hierarchy:'tree','org chart':'tree',graph:'network',kpi:'overview','control chart':'steady',spc:'steady','time series':'trend',search:'browse',table:'browse',profile:'detail',geography:'map',country:'world'};
 const miss=[];for(const [q,want] of Object.entries(P)){const ids=(await call('page.library',{q},out)).rows.map(x=>x.id);if(!ids.includes(want))miss.push(q+' → '+want+' (got '+ids.slice(0,3).join(', ')+')');}
 const Z={'现金流':'money','积压':'workload','待办':'workload','满意度':'ratings','评分':'ratings','收支':'money','月报':'monthly','销售管道':'stages','阶段':'stages','看板':'board','仪表盘':'overview','透视表':'cross','排行榜':'top','分布':'spread','地图':'map','组织架构':'tree','时间线':'timeline','详情页':'detail','列表':'browse','图库':'gallery','关系图':'network','控制图':'steady','趋势':'trend','知识库':'reader'};
 for(const [q,want] of Object.entries(Z)){const ids=(await call('page.library',{q},out)).rows.map(x=>x.id);if(!ids.includes(want))miss.push(q+' → '+want);}
 assert.deepEqual(miss,[]);const lib=await at('pagelib');assert.deepEqual(Object.keys(lib.PATTERNS).filter(id=>!lib.ALSO[id]),[]);
});

test('pages of the components worked in place: a sheet, a tally, questions, a directory, what is coming, targets, answers, voices',async()=>{
 await call('class.define',{reason:'to try',source:'class seat {\n  @layer data\n  @entries members\n  name: text, required, searchable\n  role: text, indexed\n  email: text\n  body: text\n  renews: date\n  units: number\n  quota: number\n}'},boss);
 const soon=new Date(Date.now()+5*864e5).toISOString().slice(0,10),past=new Date(Date.now()-9*864e5).toISOString().slice(0,10);
 await call('seat.create',{items:[{id:'s1',data:{name:'Ada Byron',role:'lead',email:'ada@example.org',body:'Counts everything twice.',renews:soon,units:7,quota:5}},{id:'s2',data:{name:'Max Born',role:'member',body:'Rarely wrong.',renews:past,units:2,quota:5}}],reason:'two'},boss);
 const fit=Object.fromEntries((await call('page.library',{class:'seat'},out)).rows.map(r=>[r.id,r.fits]));
 assert.deepEqual(['sheet','tally','questionnaire','directory','upcoming','targets','answers','voices'].map(k=>fit[k]),Array(8).fill(true));
 const tie=Object.fromEntries((await call('page.library',{class:'tie'},out)).rows.map(r=>[r.id,r]));assert.equal(tie.targets.fits,false);assert.match(tie.targets.note,/no number that is a target/);assert.equal(tie.directory.fits,false);
 for(const id of ['sheet','tally','questionnaire','directory','upcoming','targets','answers','voices'])await call('page.install',{id,params:{class:'seat'},audience:'members',reason:'to try'},out);
 const show=async id=>(await call('page.show',{id},boss)).blocks;
 const sheet=await show('seat_sheet');assert.deepEqual([sheet[0].show,sheet[0].edit.map(e=>e.key),sheet[0].rows.length,sheet[1].show],['grid',['name','role','email','renews','units','quota'],2,'quick']);
 const tally=await show('seat_tally');assert.deepEqual([tally[0].rows[0].total,tally[1].show,tally[1].with.count],[9,'counter','units']);
 await call('page.enter',{id:'seat_tally',block:1,object:tally[1].keys[0],data:{units:8}},boss);assert.equal((await call('seat.get',{id:'s1'},boss)).units,8);
 await assert.rejects(call('page.enter',{id:'seat_tally',block:1,object:tally[1].keys[0],data:{quota:1}},boss),/quota/);
 const q=await show('seat_questions');assert.deepEqual([q[0].show,q[0].can,q[0].inputs[0].key],['survey',true,'name']);
 const dir=await show('seat_directory');assert.deepEqual([dir[0].show,dir[0].with,dir[0].rows.map(r=>r.name),dir[1].with],['people',{title:'name',note:'role',fields:['email','renews','units']},['Ada Byron','Max Born'],{x:'role',y:'n'}]);
 // "$today" in a block's where is the day the page is opened
 const up=await show('seat_upcoming');assert.deepEqual([up[0].show,up[0].rows.map(r=>r.name),up[1].rows.map(r=>r.name)],['countdown',['Ada Byron'],['Max Born']]);
 const tg=await show('seat_targets');assert.deepEqual([tg[0].rows[0],tg[1].show,tg[1].with,tg[2].with],[{reached:10,aimed_at:10},'bullet',{x:'name',y:'units',target:'quota'},{x:'role',y:'reached',target:'aimed_at'}]);
 assert.deepEqual([(await show('seat_answers'))[0].show,(await show('seat_voices'))[0].with],['faq',{text:'body',by:'name',note:'renews'}]);
});
test('files in folders: a folder is an object with no file, each names the folder it is in; one page serves every folder — the way down, what is in it, a file dropped or a folder made lands in it', async()=>{
 await call('class.define',{reason:'a drive',source:'class shelf {\n  @layer data\n  @entries members\n  name: text, required, searchable\n  parent: ref shelf\n  file: text\n  note: text\n}'});
 assert.equal((await call('page.library',{class:'shelf'},out)).rows.find(r=>r.id==='folders').fits,true);
 await call('class.define',{reason:'flat',source:'class flatfile {\n  @layer data\n  @entries members\n  name: text, required\n  file: text\n}'});await assert.rejects(call('page.install',{id:'folders',params:{class:'flatfile'}},out),/no field that points to its own class/);
 await call('shelf.create',{reason:'top',items:[{id:'root',data:{name:'Company'}},{id:'hr',data:{name:'HR',parent:'root'}},{id:'f1',data:{name:'Handbook.pdf',parent:'hr',file:'https://files.example/handbook.pdf',note:'2026'}}]});
 await call('page.install',{id:'folders',params:{class:'shelf'},audience:'members',reason:'to try'},out);
 const top=(await call('page.show',{id:'shelf_folders'},boss)).blocks;assert.deepEqual([top[0].show,top[0].rows.map(r=>r.name).sort(),top[0].open,top[2].rows.map(r=>r.name)],['tree',['Company','HR'],{page:'shelf_folders_one',param:'id'},['Handbook.pdf']]);
 const show=async id=>(await call('page.show',{id:'shelf_folders_one',params:{id}},boss));
 let p=await show('hr');assert.equal(p.title,'HR');assert.deepEqual([p.blocks[0].show,p.blocks[0].with.at,p.blocks[0].rows.length,p.blocks[1].show,p.blocks[1].rows.map(r=>r.name),p.blocks[2].show,p.blocks[3].show],['path','hr',2,'folder',['Handbook.pdf'],'upload','quick']);
 // a folder made on the page of a folder is under it; so is a file handed in there
 await call('page.enter',{id:'shelf_folders_one',params:{id:'hr'},block:3,data:{name:'Contracts'}},boss);
 await call('page.enter',{id:'shelf_folders_one',params:{id:'hr'},block:2,data:{name:'Leave policy',file:'https://files.example/leave.pdf'}},boss);
 p=await show('hr');assert.equal((await show('root')).title,'Company');assert.deepEqual(p.blocks[1].rows.map(r=>[r.name,!!r.file]),[['Contracts',false],['Handbook.pdf',true],['Leave policy',true]]);
 const made=(await call('shelf.list',{where:{name:'Contracts'}},boss)).rows[0];assert.equal(made.parent,'hr');
 // moved by changing the folder it names: nothing else moves
 const i=p.blocks[1].rows.findIndex(r=>r.name==='Leave policy');await call('page.enter',{id:'shelf_folders_one',params:{id:'hr'},block:1,object:p.blocks[1].keys[i],data:{parent:made.id}},boss);
 assert.deepEqual([(await show('hr')).blocks[1].rows.map(r=>r.name),(await show(made.id)).blocks[1].rows.map(r=>r.name),(await show(made.id)).blocks[0].rows.length],[['Contracts','Handbook.pdf'],['Leave policy'],3]);
});
test('a wiki: pages under pages — the tree, a search, and one page for each with the way down, its text, what is under it, a desk to rewrite it and a line to start one under it',async()=>{
 await call('class.define',{reason:'a wiki',source:'class leaf {\n  @layer data\n  @entries members\n  title: text, required, searchable\n  body: text, searchable\n  section: text, indexed\n  parent: ref leaf\n}'});
 assert.equal((await call('page.library',{class:'leaf'},out)).rows.find(r=>r.id==='wiki').fits,true);assert.equal((await call('page.library',{class:'flatfile'},out)).rows.find(r=>r.id==='wiki').fits,false);
 await call('leaf.create',{reason:'pages',items:[{id:'home',data:{title:'Handbook',body:'# Welcome\nStart here.'}},{id:'pay',data:{title:'Pay',body:'Paid on the 25th.',parent:'home',section:'people'}}]});
 await call('page.install',{id:'wiki',params:{class:'leaf'},audience:'members',reason:'to try'},out);
 const top=(await call('page.show',{id:'leaf_wiki'},boss)).blocks;assert.deepEqual([top[0].show,top[0].rows.length,top[1].search,top[2].show],['tree',2,true,'quick']);
 const show=async id=>(await call('page.show',{id:'leaf_wiki_one',params:{id}},boss));let p=await show('home');
 assert.deepEqual([p.title,p.blocks.map(b=>b.show||'table'),p.blocks[1].rows[0].body,p.blocks[2].rows.map(r=>r.title)],['Handbook',['path','text','list','write','table','quick'],'# Welcome\nStart here.',['Pay']]);
 await call('page.enter',{id:'leaf_wiki_one',params:{id:'pay'},block:5,data:{title:'Bonuses'}},boss);await call('page.enter',{id:'leaf_wiki_one',params:{id:'pay'},block:3,object:(await show('pay')).blocks[3].keys[0],data:{body:'Paid on the 26th.'}},boss);
 p=await show('pay');assert.deepEqual([p.title,p.blocks[0].rows.length,p.blocks[1].rows[0].body,p.blocks[2].rows.map(r=>r.title)],['Pay',3,'Paid on the 26th.',['Bonuses']]);
});
