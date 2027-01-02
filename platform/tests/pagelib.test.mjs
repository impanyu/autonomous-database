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
 const fit=Object.fromEntries((await call('page.library',{class:'tie'},out)).rows.map(r=>[r.id,r]));assert.equal(fit.browse.fits,true);assert.equal(fit.map.fits,false);assert.match(fit.map.note,/nothing says where/);assert.equal(fit.timeline.fits,false);assert.equal(fit.network.fits,true,'a buyer and a seller are the two ends of a tie, found by their names');
 await assert.rejects(call('page.library',{id:'nope'},out),/has no page "nope"/);
});

test('a whole set of pages for a class, laid out from its fields, that lead to one another',async()=>{
 await assert.rejects(call('page.install',{id:'site',params:{class:'peak'}},data),/Pages are kept by the presentation layer/);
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
 assert.deepEqual(await ok('network',{class:'tie',from:'buyer',to:'seller',value:'amount'}),['tie_web']);assert.deepEqual(await ok('network',{class:'tie'},'tie_found'),['tie_found_web'],'the ends are found by their names when none is told');assert.deepEqual(await ok('tree',{class:'unit',parent:'part_of'}),['unit_tree']);
 assert.deepEqual(await ok('browse',{class:'tie'},'deals'),['deals_list']);assert.deepEqual(await ok('detail',{class:'unit',example:'co'}),['unit_page']);
 // a list made after the page of one leads to it
 const b=await call('page.install',{id:'browse',params:{class:'unit'},audience:'staff'},out);assert.deepEqual((await call('page.show',{id:b.made[0].id},boss)).blocks[0].open,{page:'unit_page',param:'id'});
 const reader=await call('page.show',{id:'memo_reader_one',params:{id:'m1'}},boss);assert.equal(reader.title,'On peaks');assert.equal(reader.blocks[0].show,'text');
 await assert.rejects(call('page.install',{id:'map',params:{class:'tie'}},out),/does not fit: "tie" has no field of type place.*page\.library\(\{class: "tie"\}\)/);
 await assert.rejects(call('page.install',{id:'timeline',params:{class:'peak',date:'height'}},out),/"height" is a field of type number; this is a field of type date/);
 await assert.rejects(call('page.install',{id:'network',params:{class:'tie',from:'buyer'}},out),/no two fields that hold the ends of a tie/);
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

// What the catch-all class of the two tests below is told for the patterns that fit by a field's name only: its fields are named for none of them.
const TOLD={tree:{parent:'above'},network:{from:'name',to:'head'},schedule:{start:'day',end:'ended'},workload:{opened:'day',closed:'ended'},stock:{stock:'amount'},results:{top:'amount',bottom:'rating'},targets:{target:'rating'},upcoming:{date:'day'},tally:{count:'amount'},
 approvals:{decision:'role'},periods:{start:'day',end:'ended'},timetable:{start:'day'},keyed:{amount:'amount'},survey_scale:{scores:['amount','rating']},status_board:{state:'kind'},price_list:{price:'amount'},tickets:{code:'head'},labels:{code:'head'},seating:{seat:'role',taken:'done'},standings:{was:'rating',value:'amount'},matrix:{flags:['done']},notice_board:{body:'body'},
 tagging:{tags:'words'},postpone:{date:'day'},timed:{minutes:'amount'},ordering:{order:'amount'},bill:{amount:'amount',of:'head'},conversation:{text:'says',by:'role',date:'day'},shares:{by:'kind'},starred:{score:'rating'},before_after:{before:'photo',after:'receipt'},reporting:{parent:'above'},
 mosaic:{x:'kind',by:'country'},retention:{cohort:'kind',period:'rating',value:'amount'},overtaking:{x:'day',value:'amount'},pictogram:{value:'amount'},small_charts:{by:'kind',value:'amount',x:'day'},letters:{to:'role'},certificates:{for:'role',date:'day'},methods:{steps:'body'},contact_cards:{phone:'head'},changelog:{version:'head'},glossary:{term:'name'},plans:{price:'amount'},moved:{before:'rating',after:'amount'},funnel:{step:'kind'},candles:{open:'amount',high:'amount',low:'rating',close:'rating'},ranges:{low:'rating',high:'amount'},completion:{done:'rating'},two_sides:{left:'rating',right:'amount'}};
test('every page of the library is made on its own, on a class with nothing else made for it, and shows',async()=>{
 const lib=await at('pagelib');const told=TOLD;
 for(const id of Object.keys(lib.PATTERNS)){const cls='solo_'+id;
  await call('class.define',{reason:'alone',source:'class '+cls+' {\n  @layer data\n  @entries members\n  done: flag\n  url: text\n  receipt: text\n  name: text\n  role: text\n  head: text\n  above: ref '+cls+'\n  photo: text\n  day: date\n  ended: date\n  amount: number\n  rating: number\n  kind: text, indexed\n  country: text, indexed\n  spot: place\n  body: text\n  says: text\n  words: list\n}'});
  await call(cls+'.create',{reason:'three',items:[0,1,2].map(i=>({id:'o'+i,data:{name:'Thing '+i,head:'Head '+(i%2),...(i?{above:'o0'}:{}),photo:'https://example.com/'+i+'.png',day:'2026-12-0'+(i+1),amount:10+i,kind:i%2?'a':'b',country:i?'France':'Kenya',spot:{lat:10+i,lon:20+i},body:'Words '+i,says:'Thing '+i+' is fine.'}}))});
  const r=await call('page.install',{id,params:{class:cls,...(told[id]||{})},audience:'members'},out);assert.ok(r.made.length>=1,id);
  for(const m of r.made){const p=await call('page.show',{id:m.id,...(m.params?{params:Object.fromEntries(m.params.map(k=>[k,'o1']))}:{})},member);const flat=bs=>bs.flatMap(b=>Array.isArray(b.blocks)?flat(b.blocks):[b]);assert.ok(p.blocks.length>=1&&flat(p.blocks).every(b=>b.text!==undefined||Array.isArray(b.rows)||Array.isArray(b.inputs)),id+': '+m.id);}}
});

// Every page made for one class has a title of its own: two tabs of the same words cannot be told apart.
test('the pages of the library, all made for one class, each have their own title',async()=>{
 const lib=await at('pagelib');const cls='every_one';
 await call('class.define',{reason:'all at once',source:'class '+cls+' {\n  @layer data\n  @entries members\n  done: flag\n  url: text\n  receipt: text\n  name: text\n  role: text\n  head: text\n  above: ref '+cls+'\n  photo: text\n  day: date\n  ended: date\n  amount: number\n  rating: number\n  kind: text, indexed\n  country: text, indexed\n  spot: place\n  body: text\n  says: text\n  words: list\n}'});
 await call(cls+'.create',{reason:'two',items:[0,1].map(i=>({id:'o'+i,data:{name:'Thing '+i,head:'H',photo:'https://example.com/'+i+'.png',day:'2026-12-0'+(i+1),amount:10+i,kind:'a',country:'France',spot:{lat:10,lon:20},body:'Words',says:'Fine.'}}))});
 const titles={};
 for(const id of Object.keys(lib.PATTERNS)){if(id==='site')continue;const r=await call('page.install',{id,params:{class:cls,...(id==='tree'?{}:TOLD[id]||{})},audience:'members'},out);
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

// The pages of the components that decide, hand over or hang up: each fits by itself only by the names of the fields.
const fitsOf=async cls=>Object.fromEntries((await call('page.library',{class:cls},out)).rows.map(r=>[r.id,r]));
const made=async(id,params)=>{const r=await call('page.install',{id,params,audience:'members',reason:'to try'},out);return (await call('page.show',{id:r.made[0].id},boss)).blocks;};
test('approvals and periods: a yes or a no in the class\'s own words, kept with its reason; two dates set together',async()=>{
 await call('class.define',{reason:'requests',source:'class ask_off {\n  @layer data\n  @entries members\n  person: text, required\n  status: text, indexed "asked, agreed, refused or withdrawn"\n  starts_on: date\n  ends_on: date\n  why_not: text\n}\nclass plain_log {\n  @layer data\n  @entries members\n  name: text, required\n  status: text "open or closed"\n  seen: date\n  noted: date\n  size: number\n  wide: number\n}'});
 await call('ask_off.create',{reason:'four',items:[['Ana','asked','2026-12-01','2026-12-03'],['Ben',null,'2026-12-10','2026-12-12'],['Cy','agreed','2026-11-02','2026-11-04'],['Di','withdrawn','2026-11-20','2026-11-21']].map(([person,status,starts_on,ends_on],i)=>({id:'a'+i,data:{person,starts_on,ends_on,...(status?{status}:{})}}))});
 const f=await fitsOf('ask_off');assert.deepEqual([f.approvals.fits,f.periods.fits],[true,true]);
 const g=await fitsOf('plain_log');assert.equal(g.approvals.fits,false);assert.match(g.approvals.note,/no text field that takes a yes or a no.*decision: "…"/);assert.equal(g.periods.fits,false);assert.match(g.periods.note,/start: "seen", end: "noted"/);
 assert.match((await fitsOf('tie')).approvals.note,/takes no entries/);
 let a=await made('approvals',{class:'ask_off'});assert.deepEqual(a.map(b=>b.show),['approve','bar','approve']);assert.deepEqual(a[0].with,{title:'person',field:'status',reason:'why_not',yes:'agreed',no:'refused',note:'starts_on'});
 assert.deepEqual([a[0].rows.map(r=>r.person),a[2].rows.map(r=>r.person)],[['Ana','Ben'],['Cy']]);      // waiting: asked, or nothing said yet — not what was withdrawn
 await call('page.enter',{id:'ask_off_approvals',block:0,object:a[0].keys[0],data:{status:'refused',why_not:'Short of hands that week.'}},boss);
 await assert.rejects(call('page.enter',{id:'ask_off_approvals',block:0,object:a[0].keys[1],data:{person:'X'}},boss),/person/);
 a=(await call('page.show',{id:'ask_off_approvals'},boss)).blocks;assert.deepEqual([a[0].rows.map(r=>r.person),a[2].rows.map(r=>[r.person,r.status,r.why_not||'']).sort()],[['Ben'],[['Ana','refused','Short of hands that week.'],['Cy','agreed','']]]);
 // told the field, a status of any words takes the decision, as approved and rejected
 const own=await made('approvals',{class:'plain_log',decision:'status'});assert.deepEqual(own[0].with,{title:'name',field:'status',note:'seen'});
 // whose yes it is: what was sent out and accepted or refused by the other side (a quote) is not approved here; a claim taken in and accepted or refused is.
 // Told the field it is shown all the same — and a draft, not yet put forward, does not wait for an answer.
 await call('class.define',{reason:'two more',source:'class offer_out {\n  @layer data\n  @entries members\n  title: text, required\n  status: text, indexed "draft, sent, accepted, refused or expired"\n}\nclass claim_in {\n  @layer data\n  @entries members\n  title: text, required\n  status: text, indexed "new, checked, accepted, repaired or refused"\n}\nclass invite_out {\n  @layer data\n  @entries members\n  title: text, required\n  status: text, indexed "asked, accepted or declined"\n}'});
 const oo=await fitsOf('offer_out');assert.equal(oo.approvals.fits,false);assert.match(oo.approvals.note,/sent out and accepted by the other side.*decision: "…"/);assert.equal((await fitsOf('claim_in')).approvals.fits,true);assert.equal((await fitsOf('invite_out')).approvals.fits,false);
 await call('offer_out.create',{reason:'four',items:[['Being written','draft'],['With the customer','sent'],['Taken','accepted'],['No word',null]].map(([title,status],i)=>({id:'q'+i,data:{title,...(status?{status}:{})}}))});
 const q=await made('approvals',{class:'offer_out',decision:'status'});assert.deepEqual([q[0].with,q[0].rows.map(r=>r.title).sort(),q[2].rows.map(r=>r.title)],[{title:'title',field:'status',yes:'accepted',no:'refused'},['No word','With the customer'],['Taken']]);
 const p=await made('periods',{class:'ask_off'});assert.deepEqual(p.map(b=>b.show),['period','month','quick']);assert.deepEqual([p[0].with,p[0].edit.map(e=>e.key),p[1].with,p[2].inputs.map(i=>i.key)],[{title:'person',start:'starts_on',end:'ends_on',note:'status'},['starts_on','ends_on'],{date:'starts_on',title:'person',note:'status'},['person','starts_on','ends_on']]);
 await call('page.enter',{id:'ask_off_dates',block:0,object:p[0].keys[0],data:{starts_on:'2026-12-14',ends_on:'2026-12-18'}},boss);await call('page.enter',{id:'ask_off_dates',block:2,data:{person:'Eve',starts_on:'2027-01-04',ends_on:'2027-01-05'}},boss);
 assert.equal((await call('page.show',{id:'ask_off_dates'},boss)).blocks[0].rows.length,5);assert.equal((await made('periods',{class:'plain_log',start:'seen',end:'noted'})).length,3);
});
test('a week by the hour, a figure keyed in, several marks on one scale',async()=>{
 await call('class.define',{reason:'three',source:'class lesson_slot {\n  @layer data\n  name: text, required\n  room: text, indexed\n  starts_at: date\n  ends_at: date\n}\nclass gauge_read {\n  @layer data\n  @entries members\n  meter: text, required\n  read_on: date\n  reading: number, required\n  in_range: flag\n  note: text\n}\nclass supplier_review {\n  @layer data\n  @entries members\n  supplier: text, required\n  quality: number "The goods were as ordered"\n  speed: number "They came when promised"\n  comment: text\n}'});
 await call('lesson_slot.create',{reason:'two',items:[{id:'l1',data:{name:'Maths',room:'A',starts_at:'2026-12-21T09:00:00Z',ends_at:'2026-12-21T10:00:00Z'}},{id:'l2',data:{name:'Art',room:'B',starts_at:'2026-12-22T13:00:00Z',ends_at:'2026-12-22T14:30:00Z'}}]});
 assert.equal((await fitsOf('lesson_slot')).timetable.fits,true);const st=await fitsOf('stay');assert.equal(st.timetable.fits,false);assert.match(st.timetable.note,/no date called for a time of day.*start: "starts"/);
 const w=await made('timetable',{class:'lesson_slot'});assert.deepEqual([w.map(b=>b.show),w[0].with,w[0].rows.map(r=>r.name),w[1].with],[['week','month'],{start:'starts_at',title:'name',end:'ends_at',note:'room'},['Maths','Art'],{date:'starts_at',title:'name',note:'room'}]);
 assert.equal((await made('timetable',{class:'stay',start:'starts',end:'ends'}))[0].with.end,'ends');
 // keyed: the class's own reading; a class whose numbers are named for nothing read off is told what to say
 assert.equal((await fitsOf('gauge_read')).keyed.fits,true);const pl=await fitsOf('plain_log');assert.equal(pl.keyed.fits,false);assert.match(pl.keyed.note,/say which \(\{amount: "size"\}\)/);
 const k=await made('keyed',{class:'gauge_read'});assert.deepEqual([k.map(b=>b.show||'table'),k[0].with,k[0].inputs.map(i=>i.key)],[['keypad','table'],{amount:'reading'},['reading','meter','read_on','in_range','note']]);
 await call('page.enter',{id:'gauge_read_keypad',block:0,data:{reading:1042,meter:'Hall'}},boss);assert.deepEqual((await call('page.show',{id:'gauge_read_keypad'},boss)).blocks[1].rows.map(r=>[r.meter,r.reading]),[['Hall',1042]]);
 assert.equal((await made('keyed',{class:'plain_log',amount:'size'}))[0].with.amount,'size');
 // several marks: two numbers named for marks; one alone, or numbers named for something else, is not a sheet of statements
 assert.equal((await fitsOf('supplier_review')).survey_scale.fits,true);assert.match(pl.survey_scale.note,/not two numbers that are marks.*scores/);assert.equal((await fitsOf('review')).survey_scale.fits,false);
 const sc=await made('survey_scale',{class:'supplier_review'});assert.deepEqual([sc.map(b=>b.show||'table'),sc[0].with,sc[0].inputs.map(i=>i.key)],[['likert','numbers','table'],{most:5,low:'Low',high:'High'},['quality','speed','supplier','comment']]);
 await call('page.enter',{id:'supplier_review_scales',block:0,data:{supplier:'Acme',quality:4,speed:2}},boss);assert.deepEqual((await call('page.show',{id:'supplier_review_scales'},boss)).blocks[1].rows,[{quality:4,speed:2,answers:1}]);
 await assert.rejects(call('page.install',{id:'survey_scale',params:{class:'plain_log',scores:['size','name']},audience:'members'},out),/not numbers \(name\)/);assert.equal((await made('survey_scale',{class:'plain_log',scores:['size','wide'],most:7}))[0].with.most,7);
});
test('lights by a status that says what is fine, a price list, tickets and labels by a code',async()=>{
 await call('class.define',{reason:'four',source:'class machine {\n  @layer data\n  name: text, required\n  status: text, indexed "running, in repair or stopped"\n  line: text, indexed\n}\nclass menu_dish {\n  @layer data\n  name: text, required\n  course: text, indexed\n  price: number\n  description: text\n}\nclass haircut {\n  @layer data\n  name: text, required\n  price: number\n  day: date\n}\nclass pass_card {\n  @layer data\n  holder: text, required, searchable\n  code: text, required, indexed\n  valid_until: date\n  kind: text, indexed\n}'});
 await call('machine.create',{reason:'three',items:[['Press','running','1'],['Lathe','in repair','1'],['Saw','stopped','2']].map(([name,status,line],i)=>({id:'m'+i,data:{name,status,line}}))});
 await call('menu_dish.create',{reason:'three',items:[['Soup','starters',6],['Stew','mains',14.5],['Bread','starters',null]].map(([name,course,price],i)=>({id:'d'+i,data:{name,course,description:'Made today.',...(price===null?{}:{price})}}))});
 await call('pass_card.create',{reason:'two',items:[{id:'c1',data:{holder:'Ana Lee',code:'PX-1001',valid_until:'2027-06-30',kind:'gold'}},{id:'c2',data:{holder:'Ben Roy',code:'PX-1002',kind:'day'}}]});
 // a status whose meaning lists what is fine and what is not; a yes/no named for being in order; not any status
 assert.equal((await fitsOf('machine')).status_board.fits,true);assert.equal((await fitsOf('gauge_read')).status_board.fits,true);const pl=await fitsOf('plain_log');assert.equal(pl.status_board.fits,false);assert.match(pl.status_board.note,/no field that says how each stands.*state: "…"/);
 const li=await made('status_board',{class:'machine'});assert.deepEqual([li.map(b=>b.show),li[0].with,li[0].rows.map(r=>r.status),li[1].rows.length],[['lights','bar'],{title:'name',state:'status',note:'line',good:'running',warn:'in repair',bad:'stopped'},['in repair','running','stopped'],3]);
 assert.deepEqual((await made('status_board',{class:'plain_log',state:'status'}))[0].with,{title:'name',state:'status',note:'seen'});
 // the condition of a thing, not a stage of work: a status that runs from asked to agreed, or from new to done, is for the board — unless said
 await call('class.define',{reason:'two more',source:'class job_card {\n  @layer data\n  name: text, required\n  status: text, indexed "new, in progress, done or failed"\n}\nclass crate {\n  @layer data\n  name: text, required\n  condition: text, indexed "good, worn or damaged"\n}'});
 for(const w of ['ask_off','job_card','offer_out']){const x=await fitsOf(w);assert.equal(x.status_board.fits,false,w);assert.match(x.status_board.note,/a stage of work.*"board" and "stages"/);assert.equal(x.board.fits,true);}
 assert.equal((await fitsOf('crate')).status_board.fits,true);assert.deepEqual((await made('status_board',{class:'job_card',state:'status'}))[0].with,{title:'name',state:'status',good:'done',warn:'new',bad:'failed'});
 // a price in a class of things on offer; the price one thing came to is not a price list unless said
 assert.equal((await fitsOf('menu_dish')).price_list.fits,true);const hc=await fitsOf('haircut');assert.equal(hc.price_list.fits,false);assert.match(hc.price_list.note,/no price of things on offer.*price: "price"/);assert.match((await fitsOf('part')).price_list.note,/price: "stock"/);
 const pr=await made('price_list',{class:'menu_dish'});assert.deepEqual([pr.map(b=>b.show),pr[0].rows,pr[1].with,pr[1].rows.map(r=>[r.course,r.name,r.price])],[['numbers','prices'],[{offered:2,cheapest:6,dearest:14.5}],{title:'name',price:'price',by:'course',note:'description'},[['mains','Stew',14.5],['starters','Soup',6]]]);
 assert.equal((await made('price_list',{class:'haircut',price:'price'}))[1].with.price,'price');
 // tickets: a code a person shows and a date; labels: a code a thing carries
 const pc=await fitsOf('pass_card');assert.deepEqual([pc.tickets.fits,pc.labels.fits],[true,true]);const pk=await fitsOf('peak');assert.match(pk.tickets.note,/a code a person shows/);assert.match(pk.labels.note,/a code a thing carries/);
 const tk=await made('tickets',{class:'pass_card'});assert.deepEqual([tk.map(b=>b.show||'table'),tk[0].with,tk[0].rows.map(r=>r.code)],[['ticket','table'],{title:'holder',code:'code',date:'valid_until',note:'kind'},['PX-1001','PX-1002']]);
 const lb=await made('labels',{class:'pass_card'});assert.deepEqual([lb.map(b=>b.show),lb[0].with,lb[1].rows.length],[['barcode','qr'],{text:'code',title:'holder'},2]);
 assert.equal((await made('labels',{class:'machine',code:'line'}))[0].with.text,'line');
});
test('seats taken and free, places moved, ticks and crosses, notices',async()=>{
 await call('class.define',{reason:'four',source:'class hall_seat {\n  @layer data\n  row: text, indexed\n  seat: number\n  booked: flag\n  guest: text\n}\nclass team_rank {\n  @layer data\n  name: text, required\n  rank: number\n  last_rank: number\n  points: number\n}\nclass van_check {\n  @layer data\n  van: text, required, searchable\n  tyres_ok: flag\n  lights_ok: flag\n  brakes_ok: flag\n}\nclass site_notice {\n  @layer data\n  title: text, required\n  body: text\n  severity: text, indexed "low, medium or high"\n  day: date\n}'});
 await call('hall_seat.create',{reason:'four',items:[['A',1,true,'Ana'],['A',2,false,''],['B',1,false,''],['B',2,true,'Ben']].map(([row,seat,booked,guest],i)=>({id:'h'+i,data:{row,seat,booked,...(guest?{guest}:{})}}))});
 await call('team_rank.create',{reason:'three',items:[['Reds',2,1,30],['Blues',1,3,34],['Greens',3,2,21]].map(([name,rank,last_rank,points],i)=>({id:'t'+i,data:{name,rank,last_rank,points}}))});
 await call('van_check.create',{reason:'two',items:[{id:'v1',data:{van:'Van 1',tyres_ok:true,lights_ok:false,brakes_ok:true}},{id:'v2',data:{van:'Van 2',tyres_ok:true}}]});
 await call('site_notice.create',{reason:'two',items:[{id:'n1',data:{title:'Lift out of order',body:'Use the stairs.',severity:'high',day:'2026-12-20'}},{id:'n2',data:{title:'New canteen hours',body:'From 8 to 3.',severity:'low',day:'2026-12-22'}}]});
 const pk=await fitsOf('peak');
 assert.equal((await fitsOf('hall_seat')).seating.fits,true);assert.match(pk.seating.note,/no place with what says it is taken.*seat, taken/);
 const se=await made('seating',{class:'hall_seat'});assert.deepEqual([se.map(b=>b.show||'table'),se[0].with,se[0].rows.length,se[1].rows],[['seats','bar','table'],{seat:'seat',row:'row',taken:'booked',title:'guest'},4,[{row:'A',places:2},{row:'B',places:2}]]);
 assert.equal((await fitsOf('team_rank')).standings.fits,true);assert.match(pk.standings.note,/no place held before.*was, and rank or value/);
 const sd=await made('standings',{class:'team_rank'});assert.deepEqual([sd.map(b=>b.show),sd[0].with,sd[0].rows.map(r=>[r.name,r.last_rank])],[['ladder','numbers'],{x:'name',was:'last_rank',y:'points'},[['Blues',3],['Reds',1],['Greens',2]]]);
 assert.equal((await fitsOf('van_check')).matrix.fits,true);const gr=await fitsOf('gauge_read');assert.equal(gr.matrix.fits,false);assert.match(gr.matrix.note,/fewer than three yes\/no fields \(in_range\)/);
 const mx=await made('matrix',{class:'van_check'});assert.deepEqual([mx.map(b=>b.show),mx[0].with,mx[0].rows.map(r=>[r.van,r.lights_ok])],[['ticks','numbers'],{title:'van',fields:['tyres_ok','lights_ok','brakes_ok']},[['Van 1',false],['Van 2',null]]]);
 assert.deepEqual((await made('matrix',{class:'gauge_read',flags:['in_range']}))[0].with,{title:'meter',fields:['in_range']});
 // a severity makes a notice only in a class named for notices; a memo is told what to say
 assert.equal((await fitsOf('site_notice')).notice_board.fits,true);const me=await fitsOf('memo');assert.equal(me.notice_board.fits,false);assert.match(me.notice_board.note,/no day it was put up.*level: "…"/);
 const nb=await made('notice_board',{class:'site_notice'});assert.deepEqual([nb.map(b=>b.show),nb[0].with,nb[0].rows.map(r=>r.title)],[['notices','bar'],{title:'title',body:'body',level:'severity',date:'day',warn:'medium',bad:'high'},['New canteen hours','Lift out of order']]);
 assert.equal((await made('notice_board',{class:'memo',level:'author'}))[0].with.level,'author');
 const Q={approve:'approvals','审批':'approvals','date range':'periods','课程表':'timetable',keypad:'keyed','抄表':'keyed',likert:'survey_scale','红绿灯':'status_board','traffic lights':'status_board',menu:'price_list','价目表':'price_list',voucher:'tickets','门票':'tickets',barcode:'labels','二维码':'labels','seat map':'seating','座位图':'seating',standings:'standings','排名变化':'standings','training matrix':'matrix','公告':'notice_board',announcements:'notice_board'};
 const miss=[];for(const [q,want] of Object.entries(Q)){const ids=(await call('page.library',{q},out)).rows.map(x=>x.id);if(!ids.includes(want))miss.push(q+' → '+want+' (got '+ids.slice(0,3).join(', ')+')');}assert.deepEqual(miss,[]);
});

// The pages of the components worked by hand or read as a picture: each fits by itself only by the names of the fields.
test('a pin on the map, tags put on and off, a date put off',async()=>{
 await call('class.define',{reason:'three',source:'class fault_spot {\n  @layer data\n  @entries members\n  title: text, required\n  site: place\n  kind: text, indexed\n}\nclass tip {\n  @layer data\n  @entries members\n  title: text, required\n  tags: list\n  people: list\n}\nclass chase {\n  @layer data\n  @entries members\n  name: text, required\n  follow_up_on: date\n  starts_on: date\n  done: flag\n}'});
 const pl=await fitsOf('plain_log');
 assert.equal((await fitsOf('fault_spot')).spot.fits,true);assert.equal(pl.spot.fits,false);assert.match(pl.spot.note,/no field of type place.*place: "…"/);assert.match((await fitsOf('peak')).spot.note,/takes no entries/);
 let sp=await made('spot',{class:'fault_spot'});assert.deepEqual([sp.map(b=>b.show||'table'),sp[0].with,sp[0].inputs.map(i=>i.key),sp[1].with],[['pin','map','table'],{place:'site'},['site','title','kind'],{place:'site',title:'title',by:'kind'}]);
 await call('page.enter',{id:'fault_spot_pin',block:0,data:{site:{lat:48.1,lon:11.5},title:'Lamp out',kind:'light'}},boss);await assert.rejects(call('page.enter',{id:'fault_spot_pin',block:0,data:{site:{lat:1,lon:2}}},boss),/title/);
 sp=(await call('page.show',{id:'fault_spot_pin'},boss)).blocks;assert.deepEqual([sp[1].rows.map(r=>[r.title,r.site.lat]),sp[2].rows.length,sp[2].edit.map(e=>e.key)],[[['Lamp out',48.1]],1,['title','kind']]);
 await assert.rejects(call('page.install',{id:'spot',params:{class:'fault_spot',place:'kind'},audience:'members',name:'x1'},out),/"kind" is not one/);
 // tags: a list named for words put on by hand — not any list; told the list, any
 await call('tip.create',{reason:'two',items:[{id:'t1',data:{title:'Oil the hinge',tags:['door']}},{id:'t2',data:{title:'Bleed the radiator'}}]});
 assert.equal((await fitsOf('tip')).tagging.fits,true);assert.equal(pl.tagging.fits,false);assert.match(pl.tagging.note,/no list of words to put on and take off.*tags: "…"/);
 let tg=await made('tagging',{class:'tip'});assert.deepEqual([tg.map(b=>b.show),tg[0].with,tg[0].edit.map(e=>e.key),tg[0].rows.length,tg[1].rows.map(r=>r.title),tg[2].inputs.map(i=>i.key)],[['tagger','tagger','quick'],{title:'title',tags:'tags'},['tags'],2,['Bleed the radiator'],['title','tags']]);
 await call('page.enter',{id:'tip_tags',block:1,object:tg[1].keys[0],data:{tags:['heating','winter']}},boss);await assert.rejects(call('page.enter',{id:'tip_tags',block:0,object:tg[0].keys[0],data:{title:'X'}},boss),/title/);
 tg=(await call('page.show',{id:'tip_tags'},boss)).blocks;assert.deepEqual([tg[1].rows.length,tg[0].rows.map(r=>r.tags)],[0,[['heating','winter'],['door']]]);
 await call('page.install',{id:'tagging',params:{class:'tip',tags:'people'},name:'tip_people',audience:'members'},out);assert.equal((await call('page.get',{id:'tip_people_tags'},out)).blocks[0].with.tags,'people');await assert.rejects(call('page.install',{id:'tagging',params:{class:'tip',tags:'title'},audience:'members',name:'x2'},out),/no list of words/);
 // a date put off: one named for a day to do or take up again — not a day it starts; what is done is left out
 await call('chase.create',{reason:'four',items:[['Ana','2020-01-01',false],['Ben','2099-01-01',null],['Cy',null,null],['Di','2021-01-01',true]].map(([name,follow_up_on,done],i)=>({id:'c'+i,data:{name,...(follow_up_on?{follow_up_on}:{}),...(done===null?{}:{done})}}))});
 assert.equal((await fitsOf('chase')).postpone.fits,true);assert.equal(pl.postpone.fits,false);assert.match(pl.postpone.note,/no date that is put off.*date: "seen"/);assert.equal((await fitsOf('stay')).postpone.fits,false);
 let po=await made('postpone',{class:'chase'});assert.deepEqual([po.map(b=>b.show),po[0].with,po[0].edit.map(e=>e.key),po.map(b=>b.rows.map(r=>r.name))],[['snooze','countdown','snooze'],{title:'name',date:'follow_up_on',note:'starts_on'},['follow_up_on'],[['Ana','Ben'],['Ben'],['Cy']]]);
 await call('page.enter',{id:'chase_later',block:0,object:po[0].keys[0],data:{follow_up_on:'2099-02-01'}},boss);await call('page.enter',{id:'chase_later',block:2,object:po[2].keys[0],data:{follow_up_on:'2098-01-01'}},boss);
 po=(await call('page.show',{id:'chase_later'},boss)).blocks;assert.deepEqual(po.map(b=>b.rows.map(r=>r.name)),[['Cy','Ben','Ana'],['Cy','Ben','Ana'],[]]);
 assert.equal((await made('postpone',{class:'plain_log',date:'seen'}))[0].with.date,'seen');
});
test('time by the stopwatch, an order made by hand, rows pasted at once',async()=>{
 await call('class.define',{reason:'four',source:'class call_log {\n  @layer data\n  @entries members\n  who: text, required\n  called_on: date\n  minutes: number\n  kind: text, indexed\n}\nclass job_plan {\n  @layer data\n  @entries members\n  name: text, required\n  day: date\n  minutes: number\n}\nclass agenda_item {\n  @layer data\n  @entries members\n  title: text, required\n  position: number\n}\nclass blob_note {\n  @layer data\n  @entries members\n  name: text\n  payload: json, required\n}'});
 const pl=await fitsOf('plain_log');
 // minutes that were spent, in a class with a day it was done; what a plan should take is not timed unless said
 assert.equal((await fitsOf('call_log')).timed.fits,true);const jp=await fitsOf('job_plan');assert.equal(jp.timed.fits,false);assert.match(jp.timed.note,/no number of minutes that were spent.*minutes: "minutes"/);assert.match(pl.timed.note,/minutes: "size"/);
 let tm=await made('timed',{class:'call_log'});assert.deepEqual([tm.map(b=>b.show||'table'),tm[0].with,tm[0].inputs.map(i=>i.key)],[['timer','numbers','column','bar','table'],{minutes:'minutes'},['minutes','who','called_on','kind']]);
 await call('page.enter',{id:'call_log_timer',block:0,data:{minutes:12.5,who:'Ana',called_on:'2026-12-22',kind:'sales'}},boss);await call('page.enter',{id:'call_log_timer',block:0,data:{minutes:7.5,who:'Ben',called_on:'2026-12-23',kind:'sales'}},boss);
 tm=(await call('page.show',{id:'call_log_timer'},boss)).blocks;assert.deepEqual([tm[1].rows,tm[2].rows,tm[3].rows,tm[4].rows.map(r=>r.who)],[[{timed:2,minutes:20,average:10,longest:12.5}],[{called_on_week:'2026-12-21',minutes:20}],[{kind:'sales',minutes:20,timed:2}],['Ben','Ana']]);
 assert.equal((await made('timed',{class:'job_plan',minutes:'minutes'}))[0].with.minutes,'minutes');
 // an order made by hand: a number named for a place in it
 await call('agenda_item.create',{reason:'three',items:[['Any other business',3],['Welcome',1],['Budget',2]].map(([title,position],i)=>({id:'g'+i,data:{title,position}}))});
 assert.equal((await fitsOf('agenda_item')).ordering.fits,true);assert.equal(pl.ordering.fits,false);assert.match(pl.ordering.note,/no number that keeps a place in an order made by hand.*order: "size"/);
 let od=await made('ordering',{class:'agenda_item'});assert.deepEqual([od.map(b=>b.show),od[0].with,od[0].edit.map(e=>e.key),od[0].rows.map(r=>r.title),od[1].inputs.map(i=>i.key)],[['sorter','quick'],{title:'title',order:'position'},['position'],['Welcome','Budget','Any other business'],['title']]);
 await call('page.enter',{id:'agenda_item_order',block:0,object:od[0].keys[2],data:{position:1}},boss);await call('page.enter',{id:'agenda_item_order',block:0,object:od[0].keys[0],data:{position:3}},boss);
 assert.deepEqual((await call('page.show',{id:'agenda_item_order'},boss)).blocks[0].rows.map(r=>r.title),['Any other business','Budget','Welcome']);
 assert.equal((await made('ordering',{class:'plain_log',order:'wide'}))[0].with.order,'wide');
 // pasted: any class people enter into; one that requires what is not typed into a cell is told so
 assert.equal((await fitsOf('agenda_item')).bulk.fits,true);assert.match((await fitsOf('tie')).bulk.note,/takes no entries/);assert.match((await fitsOf('blob_note')).bulk.note,/required field of type json \(payload\)/);
 let bk=await made('bulk',{class:'agenda_item'});assert.deepEqual([bk.map(b=>b.show||'table'),bk[0].inputs.map(i=>i.key),bk[1].rows],[['paste','numbers','table'],['title','position'],[{rows:3}]]);
 await call('page.enter',{id:'agenda_item_paste',block:0,data:{title:'Dates',position:4}},boss);await call('page.enter',{id:'agenda_item_paste',block:0,data:{title:'Close',position:5}},boss);
 bk=(await call('page.show',{id:'agenda_item_paste'},boss)).blocks;assert.deepEqual([bk[1].rows,bk[2].rows.length,bk[2].edit.map(e=>e.key)],[[{rows:5}],5,['title','position']]);
});
test('lines that add up, turns of talk, shares of a hundred',async()=>{
 await call('class.define',{reason:'five',source:'class invoice_line {\n  @layer data\n  @entries members\n  invoice_no: text, indexed\n  item: text, required\n  qty: number\n  unit_price: number\n  amount: number\n}\nclass order_head {\n  @layer data\n  name: text, required\n  order_no: text\n  total: number\n}\nclass ticket_reply {\n  @layer data\n  @entries members\n  ticket: text, indexed\n  message: text, required\n  sender: text\n  sent_at: date\n}\nclass lead_in {\n  @layer data\n  name: text, required\n  source: text, indexed\n  kind: text, indexed\n}\nclass spend {\n  @layer data\n  what: text, required\n  category: text, indexed\n  amount: number\n}'});
 await call('invoice_line.create',{reason:'three',items:[['INV-1','Paper',2,5,10],['INV-1','Ink',1,30,30],['INV-2','Pens',3,2,6]].map(([invoice_no,item,qty,unit_price,amount],i)=>({id:'l'+i,data:{invoice_no,item,qty,unit_price,amount}}))});
 // the lines of a bill: an amount, the document it belongs to, a quantity and a price; an order with its own number and total is the document itself
 assert.equal((await fitsOf('invoice_line')).bill.fits,true);const oh=await fitsOf('order_head');assert.equal(oh.bill.fits,false);assert.match(oh.bill.note,/no lines of a bill.*amount, of/);
 const r=await call('page.install',{id:'bill',params:{class:'invoice_line'},audience:'members'},out);assert.deepEqual(r.made.map(m=>[m.id,m.params||null]),[['invoice_line_bill_one',['doc']],['invoice_line_bill',null]]);
 const all=(await call('page.show',{id:'invoice_line_bill'},boss)).blocks;assert.deepEqual([all.map(b=>b.show||'table'),all[0].rows,all[0].links,all[1].rows],[['table','numbers','bar'],[{invoice_no:'INV-1',lines:2,total:40},{invoice_no:'INV-2',lines:1,total:6}],{invoice_no:{page:'invoice_line_bill_one',param:'doc'}},[{lines:3,total:46}]]);
 let one=await call('page.show',{id:'invoice_line_bill_one',params:{doc:'INV-1'}},boss);assert.deepEqual([one.title,one.blocks.map(b=>b.show),one.blocks[0].with,one.blocks[0].rows.map(x=>x.item),one.blocks[1].rows,one.blocks[2].inputs.map(i=>i.key)],['Invoice no INV-1',['invoice','numbers','quick'],{title:'item',amount:'amount',qty:'qty',price:'unit_price'},['Paper','Ink'],[{lines:2,total:40}],['item','qty','unit_price','amount']]);
 await call('page.enter',{id:'invoice_line_bill_one',params:{doc:'INV-1'},block:2,data:{item:'Clips',qty:2,unit_price:1,amount:2}},boss);one=await call('page.show',{id:'invoice_line_bill_one',params:{doc:'INV-1'}},boss);assert.deepEqual(one.blocks[1].rows,[{lines:3,total:42}]);
 assert.equal((await call('page.install',{id:'bill',params:{class:'order_head',of:'order_no',amount:'total'},audience:'members'},out)).made.length,2);
 // turns of talk: a message, its sender, when it was sent; a text with an author is a writing
 await call('ticket_reply.create',{reason:'two',items:[{id:'m2',data:{ticket:'T1',message:'Try turning it off.',sender:'Support',sent_at:'2026-12-20T10:05:00Z'}},{id:'m1',data:{ticket:'T1',message:'It will not start.',sender:'Ana',sent_at:'2026-12-20T09:00:00Z'}}]});
 assert.equal((await fitsOf('ticket_reply')).conversation.fits,true);const me=await fitsOf('memo');assert.equal(me.conversation.fits,false);assert.match(me.conversation.note,/no turns of talk.*text, by, date/);
 let th=await made('conversation',{class:'ticket_reply'});assert.deepEqual([th.map(b=>b.show),th[0].with,th[0].filters,th[0].rows.map(x=>x.sender),th[1].inputs.map(i=>i.key)],[['thread','quick','bar'],{text:'message',by:'sender',date:'sent_at'},['ticket'],['Ana','Support'],['message','sender','sent_at']]);
 await call('page.enter',{id:'ticket_reply_thread',block:1,data:{message:'That did it.',sender:'Ana',sent_at:'2026-12-20T11:00:00Z'}},boss);th=(await call('page.show',{id:'ticket_reply_thread'},boss)).blocks;assert.deepEqual([th[0].rows.length,th[2].rows],[3,[{sender:'Ana',said:2},{sender:'Support',said:1}]]);
 assert.deepEqual((await made('conversation',{class:'memo',text:'body',by:'author'}))[0].with,{text:'body',by:'author'});
 // shares: a field named for what was chosen or why; a category where money is held; not any kind or status
 await call('lead_in.create',{reason:'three',items:[['A','web'],['B','web'],['C','fair']].map(([name,source],i)=>({id:'d'+i,data:{name,source,kind:'firm'}}))});await call('spend.create',{reason:'three',items:[['Rent','housing',900],['Bread','food',40],['Milk','food',60]].map(([what,category,amount],i)=>({id:'s'+i,data:{what,category,amount}}))});
 assert.equal((await fitsOf('lead_in')).shares.fits,true);const mc=await fitsOf('machine');assert.equal(mc.shares.fits,false);assert.match(mc.shares.note,/no field the whole divides by.*by: "status"/);assert.equal((await fitsOf('visit')).shares.fits,true);assert.equal((await fitsOf('menu_dish')).shares.fits,false);
 const sh=await made('shares',{class:'lead_in'});assert.deepEqual([sh.map(b=>b.show||'table'),sh[0].with,sh[0].rows,sh[1].rows],[['waffle','table'],{x:'source',y:'lead_ins'},[{source:'web',lead_ins:2},{source:'fair',lead_ins:1}],[{source:'web',lead_ins:2},{source:'fair',lead_ins:1}]]);
 const sm=await made('shares',{class:'spend'});assert.deepEqual([sm.map(b=>b.show||'table'),sm[0].title,sm[0].rows,sm[2].rows],[['waffle','waffle','table'],'Of every hundred of amount, by category',[{category:'housing',amount:900},{category:'food',amount:100}],[{category:'housing',spends:1,total:900},{category:'food',spends:2,total:100}]]);
 assert.deepEqual((await made('shares',{class:'machine',by:'line'}))[0].with,{x:'line',y:'machines'});
});
test('scores as stars, pictures before and after, who reports to whom',async()=>{
 await call('class.define',{reason:'five',source:'class eatery {\n  @layer data\n  name: text, required\n  area: text, indexed\n  rating: number "How good it was, 1 (poor) to 5 (very good)"\n}\nclass exam_paper {\n  @layer data\n  name: text, required\n  score: number "The mark it got, 0 to 100"\n}\nclass dive {\n  @layer data\n  name: text, required\n  grade: number "How hard it was, from 1 to 10"\n}\nclass site_fix {\n  @layer data\n  name: text, required\n  photo_before: text\n  photo_after: text\n}\nclass staff {\n  @layer data\n  name: text, required\n  role: text\n  reports_to: ref staff\n}'});
 await call('eatery.create',{reason:'three',items:[['Luna','north',4.5],['Sol','north',3],['Mar','south',5],['New','south',null]].map(([name,area,rating],i)=>({id:'e'+i,data:{name,area,...(rating===null?{}:{rating})}}))});
 // a rating, or a score whose meaning says it runs to 10 or less; points out of 100 are not stars unless said
 assert.equal((await fitsOf('eatery')).starred.fits,true);const ex=await fitsOf('exam_paper');assert.equal(ex.starred.fits,false);assert.match(ex.starred.note,/no score on a short scale.*score: "score"/);assert.equal((await fitsOf('reading')).starred.fits,false);
 const sr=await made('starred',{class:'eatery'});assert.deepEqual([sr.map(b=>b.show),sr[0].with,sr[0].rows.map(x=>x.name),sr[1].with,sr[1].rows,sr[2].rows],[['stars','stars','numbers'],{x:'name',y:'rating'},['Mar','Luna','Sol'],{x:'area',y:'average',count:'given'},[{area:'south',average:5,given:1},{area:'north',average:3.75,given:2}],[{average:4.166666667,given:3,lowest:3,highest:5}]]);
 assert.deepEqual((await made('starred',{class:'dive'}))[0].with,{x:'name',y:'grade',max:10});assert.deepEqual((await made('starred',{class:'exam_paper',score:'score',most:10}))[0].with,{x:'name',y:'score',max:10});
 // two pictures named for before and after
 await call('site_fix.create',{reason:'two',items:[{id:'f1',data:{name:'Roof',photo_before:'https://example.org/b1.jpg',photo_after:'https://example.org/a1.jpg'}},{id:'f2',data:{name:'Wall',photo_before:'https://example.org/b2.jpg'}}]});
 assert.equal((await fitsOf('site_fix')).before_after.fits,true);const pk=await fitsOf('peak');assert.equal(pk.before_after.fits,false);assert.match(pk.before_after.note,/no pair of pictures before and after.*before, after/);
 const ba=await made('before_after',{class:'site_fix'});assert.deepEqual([ba.map(b=>b.show||'table'),ba[0].with,ba[0].rows.map(x=>x.name),ba[1].rows.map(x=>x.name)],[['swipe','table'],{before:'photo_before',after:'photo_after',title:'name'},['Roof'],['Wall']]);
 assert.deepEqual((await made('before_after',{class:'peak',before:'photo',after:'wikipedia'}))[0].with,{before:'photo',after:'wikipedia',title:'name'});
 // boxes for who reports to whom: a field that points to its own class, named for the one above; any other tree is the outline
 await call('staff.create',{reason:'three',items:[{id:'s1',data:{name:'Bo',role:'Head'}},{id:'s2',data:{name:'Al',role:'Sales',reports_to:'s1'}},{id:'s3',data:{name:'Cy',role:'Works',reports_to:'s1'}}]});
 const sf=await fitsOf('staff');assert.deepEqual([sf.reporting.fits,sf.tree.fits],[true,true]);const lf=await fitsOf('leaf');assert.deepEqual([lf.reporting.fits,lf.tree.fits],[false,true]);assert.match(lf.reporting.note,/no field that says who is above whom.*"parent"/);
 const rp=await made('reporting',{class:'staff'});assert.deepEqual([rp.map(b=>b.show),rp[0].with,rp[0].rows.length,rp[1].rows.map(x=>x.name)],[['orgchart','list'],{title:'name',parent:'reports_to',note:'role'},3,['Bo']]);
 assert.equal((await made('reporting',{class:'unit',parent:'part_of'}))[0].with.parent,'part_of');
 const Q={'drop a pin':'spot','地图选点':'spot','tag editor':'tagging','打标签':'tagging',snooze:'postpone','改期':'postpone',stopwatch:'timed','计时':'timed','drag and drop':'ordering','拖拽排序':'ordering','import from spreadsheet':'bulk','批量导入':'bulk','line items':'bill','发票':'bill',chat:'conversation','聊天记录':'conversation','waffle':'shares','占比':'shares','star rating':'starred','星级':'starred','photo comparison':'before_after','前后对比':'before_after','reporting lines':'reporting','组织架构图':'reporting'};
 const miss=[];for(const [q,want] of Object.entries(Q)){const ids=(await call('page.library',{q},out)).rows.map(x=>x.id);if(!ids.includes(want))miss.push(q+' → '+want+' (got '+ids.slice(0,3).join(', ')+')');}assert.deepEqual(miss,[]);
});
test('two shares at once, how many stay, who overtook whom',async()=>{
 await call('class.define',{reason:'four',source:'class share_row {\n  @layer data\n  brand: text, required\n  segment: text, indexed\n  sales: number\n}\nclass signup_group {\n  @layer data\n  @entries members\n  cohort: text, required, indexed\n  months_after: number, required\n  active: number\n}\nclass seller_month {\n  @layer data\n  seller: text, required\n  period: text, indexed\n  sales: number\n}\nclass chart_week {\n  @layer data\n  name: text, required\n  week: text\n  position: number\n}'});
 // a mosaic: what the whole divides into, the parts of each, and its size — by their names; two kinds of any class are said
 await call('share_row.create',{reason:'three',items:[['A','north',10],['B','north',30],['A','south',20]].map(([brand,segment,sales],i)=>({id:'s'+i,data:{brand,segment,sales}}))});
 assert.equal((await fitsOf('share_row')).mosaic.fits,true);const pk=await fitsOf('peak');assert.equal(pk.mosaic.fits,false);assert.match(pk.mosaic.note,/no whole that divides two ways.*x, by, and value/);
 const mo=await made('mosaic',{class:'share_row'});assert.deepEqual([mo.map(b=>b.show),mo[0].with,mo[0].rows.length,mo[2].rows],[['marimekko','crosstab','bar'],{x:'segment',by:'brand',value:'sales'},3,[{segment:'north',sales:40},{segment:'south',sales:20}]]);
 assert.deepEqual((await made('mosaic',{class:'peak',x:'country',by:'kind'}))[0].with,{x:'country',by:'kind',value:'counted'});
 // those that began together, how long after, and how many are left — by their names
 await call('signup_group.create',{reason:'four',items:[['2026-01',0,100],['2026-01',1,60],['2026-02',0,80],['2026-02',1,40]].map(([cohort,months_after,active],i)=>({id:'g'+i,data:{cohort,months_after,active}}))});
 assert.equal((await fitsOf('signup_group')).retention.fits,true);const ti=await fitsOf('tie');assert.equal(ti.retention.fits,false);assert.match(ti.retention.note,/no groups followed from their start.*cohort, period, value/);
 const re=await made('retention',{class:'signup_group'});assert.deepEqual([re.map(b=>b.show||'table'),re[0].with,re[0].rows.length,re[1].rows,re[2].rows,re[3].edit.map(e=>e.key)],[['cohort','column','line','table'],{cohort:'cohort',period:'months_after',value:'active'},4,[{cohort:'2026-01',active:100},{cohort:'2026-02',active:80}],[{months_after:0,active:180},{months_after:1,active:100}],['active']]);
 const rp=await made('retention',{class:'peak',cohort:'country',period:'first_climbed',value:'height'});assert.deepEqual([rp.map(b=>b.show||'table'),rp[2].edit],[['cohort','line','table'],undefined]);
 // the same things at one step after another, ranked by a number named for it — or by their place itself, the smallest first
 await call('seller_month.create',{reason:'four',items:[['Ana','2026-01',5],['Bo','2026-01',9],['Ana','2026-02',12],['Bo','2026-02',7]].map(([seller,period,sales],i)=>({id:'m'+i,data:{seller,period,sales}}))});
 assert.equal((await fitsOf('seller_month')).overtaking.fits,true);assert.equal(pk.overtaking.fits,false);assert.match(pk.overtaking.note,/nothing ranked at one step of time after another.*x, value/);
 const ov=await made('overtaking',{class:'seller_month'});assert.deepEqual([ov.map(b=>b.show||'table'),ov[0].with,ov[0].rows.length,ov[1].rows,ov[2].filters],[['bump','table','table'],{x:'period',by:'seller',y:'sales'},4,[{seller:'Ana',total:17,best:12,steps:2},{seller:'Bo',total:16,best:9,steps:2}],undefined]);
 await call('chart_week.create',{reason:'two',items:[{id:'c1',data:{name:'Song',week:'2026-W01',position:2}},{id:'c2',data:{name:'Song',week:'2026-W02',position:1}}]});
 const cw=await made('overtaking',{class:'chart_week'});assert.deepEqual([cw[0].with,cw[1].rows],[{x:'week',by:'name',y:'position',low:'yes'},[{name:'Song',best:1,steps:2}]]);
 assert.deepEqual((await made('overtaking',{class:'tie',x:'buyer',by:'seller',value:'amount'}))[0].with,{x:'buyer',by:'seller',y:'amount'});
});
test('counted out in pictures, one small chart for each, letters, certificates',async()=>{
 await call('class.define',{reason:'five',source:'class depot {\n  @layer data\n  name: text, required\n  region: text, indexed\n  vehicles: number\n}\nclass party {\n  @layer data\n  name: text, required\n  guests: number\n}\nclass gauge_log {\n  @layer data\n  gauge: text, required, indexed\n  read_on: date\n  level: number\n}\nclass notice_sent {\n  @layer data\n  subject: text, required\n  recipient: text, indexed\n  body: text\n  sender: text\n  sent_on: date\n  signed_by: text\n  signatory_role: text\n}\nclass course_done {\n  @layer data\n  person: text, required\n  course: text, indexed\n  provider: text\n  completed_on: date\n  passed: flag\n  certificate_no: text\n}'});
 // a number named for the people or things each has; how many came to one booking is not that
 await call('depot.create',{reason:'three',items:[['East','n',12],['West','n',3],['Old','s',0]].map(([name,region,vehicles],i)=>({id:'d'+i,data:{name,region,vehicles}}))});
 assert.deepEqual([(await fitsOf('depot')).pictogram.fits,(await fitsOf('unit')).pictogram.fits],[true,true]);const pa=await fitsOf('party');assert.equal(pa.pictogram.fits,false);assert.match(pa.pictogram.note,/no number that counts people or things.*value: "guests"/);
 const pi=await made('pictogram',{class:'depot'});assert.deepEqual([pi.map(b=>b.show),pi[0].with,pi[0].rows.map(x=>x.name),pi[1].rows,pi[2].with,pi[2].rows],[['pictogram','numbers','pictogram'],{x:'name',y:'vehicles',icon:'square',unit:'vehicles'},['East','West'],[{vehicles:15,counted:2,most:12}],{x:'region',y:'vehicles',icon:'square',unit:'vehicles'},[{region:'n',vehicles:15}]]);
 assert.deepEqual([(await made('pictogram',{class:'unit'}))[0].with,(await made('pictogram',{class:'party',value:'guests'}))[0].with,(await made('pictogram',{class:'peak',value:'height',by:'country'}))[0].with],[{x:'name',y:'staff',icon:'person',unit:'staff'},{x:'name',y:'guests',icon:'person',unit:'guests'},{x:'country',y:'height',icon:'square',unit:'height'}]);
 // one measure for several things: what each is, the figure and the day — by their names; one number over time is the page "trend"
 await call('gauge_log.create',{reason:'three',items:[['G1','2026-01-01',3],['G1','2026-01-02',5],['G2','2026-01-01',10]].map(([gauge,read_on,level],i)=>({id:'r'+i,data:{gauge,read_on,level}}))});
 assert.equal((await fitsOf('gauge_log')).small_charts.fits,true);const rd=await fitsOf('reading');assert.equal(rd.small_charts.fits,false);assert.match(rd.small_charts.note,/no measure followed for several things.*by, value, x/);
 const sc=await made('small_charts',{class:'gauge_log'});assert.deepEqual([sc.map(b=>b.show||'table'),sc[0].with,sc[0].rows.length,sc[1].rows],[['multiples','table','table'],{by:'gauge',x:'read_on',y:'level'},3,[{gauge:'G1',readings:2,lowest:3,average:4,highest:5},{gauge:'G2',readings:1,lowest:10,average:10,highest:10}]]);
 assert.deepEqual((await made('small_charts',{class:'peak',by:'country',value:'height',x:'first_climbed'}))[0].with,{by:'country',x:'first_climbed',y:'height'});
 // a letter: its words, and whom it is to; a text with an author and no one it is to is a writing
 await call('notice_sent.create',{reason:'two',items:[{id:'n1',data:{subject:'Rent',recipient:'Ms Lee',body:'Dear Ms Lee,\n\nThe rent changes.',sender:'The office',sent_on:'2026-05-01',signed_by:'J. Roe',signatory_role:'Manager'}},{id:'n2',data:{subject:'Works',recipient:'Mr Kay',body:'The lift is repaired on Monday.',sent_on:'2026-06-01'}}]});
 assert.equal((await fitsOf('notice_sent')).letters.fits,true);const me=await fitsOf('memo');assert.equal(me.letters.fits,false);assert.match(me.letters.note,/no field that names whom it is to.*to: "…"/);assert.match((await fitsOf('unit')).letters.note,/no text that is the words of a letter/);
 const le=await made('letters',{class:'notice_sent'});assert.deepEqual([le.map(b=>b.show||'table'),le[0].with,le[0].filters,le[0].rows.map(x=>x.subject),le[1].rows.length],[['letter','table'],{body:'body',title:'subject',from:'sender',to:'recipient',date:'sent_on',sign:'signed_by',note:'signatory_role'},['recipient'],['Works','Rent'],2]);
 assert.deepEqual((await made('letters',{class:'memo',body:'body'}))[0].with,{body:'body',title:'title',from:'author'});
 // a certificate: what it is for and the day it was given, made out to the one the class names; what was not passed has none
 await call('course_done.create',{reason:'three',items:[{id:'t1',data:{person:'Ana',course:'First aid',provider:'Red Cross',completed_on:'2026-03-01',passed:true,certificate_no:'C-1'}},{id:'t2',data:{person:'Bo',course:'First aid',provider:'Red Cross',completed_on:'2026-03-02',passed:false}},{id:'t3',data:{person:'Cy',course:'Forklift'}}]});
 assert.equal((await fitsOf('course_done')).certificates.fits,true);const pk=await fitsOf('peak');assert.equal(pk.certificates.fits,false);assert.match(pk.certificates.note,/nothing awarded or attested.*for, date, holder/);assert.equal((await fitsOf('menu_dish')).certificates.fits,false);
 const ce=await made('certificates',{class:'course_done'});assert.deepEqual([ce.map(b=>b.show||'table'),ce[0].with,ce[0].filters,ce[0].rows.map(x=>x.person),ce[1].rows,ce[2].rows.length],[['certificate','bar','table'],{title:'person',note:'course',by:'provider',date:'completed_on',code:'certificate_no'},['course'],['Ana'],[{course:'First aid',given:1}],3]);
 assert.deepEqual((await made('certificates',{class:'peak',for:'kind',date:'first_climbed'}))[0].with,{title:'name',note:'kind',date:'first_climbed'});
});
test('what it takes and how it is done, contact cards, what changed, words from A to Z, plans to choose between',async()=>{
 await call('class.define',{reason:'nine',source:'class dish {\n  @layer data\n  name: text, required\n  course: text, indexed\n  ingredients: list\n  body: text\n  minutes: number\n}\nclass set_up {\n  @layer data\n  name: text, required\n  steps: list\n  tools: list\n}\nclass rep {\n  @layer data\n  name: text, required\n  role: text\n  company: text\n  phone: text\n  email: text\n  website: text\n}\nclass callback {\n  @layer data\n  name: text, required\n  phone: text\n  company: text\n}\nclass release_line {\n  @layer data\n  @entries members\n  change: text, required\n  release: text, required, indexed\n  kind: text, indexed\n  released_on: date\n}\nclass word_list {\n  @layer data\n  @entries members\n  term: text, required\n  description: text\n  section: text, indexed\n  checked: flag, indexed\n}\nclass abbr {\n  @layer data\n  abbreviation: text, required\n  stands_for: text\n  checked: flag, indexed\n}\nclass hosting_plan {\n  @layer data\n  name: text, required\n  price: number\n  period: text\n  includes: list\n  popular: flag\n  backups: flag\n  available: flag\n}\nclass add_on {\n  @layer data\n  name: text, required\n  price: number\n  recommended: flag\n  valid_from: date\n}'});
 // steps by their name — or, beside a list of ingredients, the class's own text; a text to read is not a method
 await call('dish.create',{reason:'one',items:[{id:'d1',data:{name:'Pancakes',course:'breakfast',ingredients:['2 eggs','200 g flour'],body:'Mix.\nFry.',minutes:20}}]});await call('set_up.create',{reason:'one',items:[{id:'u1',data:{name:'Printer',steps:['Unpack','Plug in'],tools:['Screwdriver']}}]});
 assert.deepEqual([(await fitsOf('dish')).methods.fits,(await fitsOf('set_up')).methods.fits],[true,true]);const me=await fitsOf('memo');assert.equal(me.methods.fits,false);assert.match(me.methods.note,/no steps to follow.*steps: "…"/);
 const mt=await made('methods',{class:'dish'});assert.deepEqual([mt.map(b=>b.show||'table'),mt[0].with,mt[0].filters,mt[0].rows.map(x=>x.name)],[['recipe','table'],{title:'name',steps:'body',ingredients:'ingredients',note:'course',fields:['minutes']},['course'],['Pancakes']]);
 assert.deepEqual([(await made('methods',{class:'set_up'}))[0].with,(await made('methods',{class:'memo',steps:'body'}))[0].with],[{title:'name',steps:'steps',ingredients:'tools'},{title:'title',steps:'body',note:'author'}]);
 // a card to hand over: a telephone number or an email address, in a class of people or with a role; a number to ring back is not a contact
 await call('rep.create',{reason:'one',items:[{id:'r1',data:{name:'Ana Ng',role:'Account manager',company:'Acme',phone:'+1 555 0100',email:'ana@example.com',website:'https://example.com'}}]});
 assert.equal((await fitsOf('rep')).contact_cards.fits,true);const cb=await fitsOf('callback');assert.equal(cb.contact_cards.fits,false);assert.match(cb.contact_cards.note,/nothing that says its objects are people or firms.*phone: "…"/);assert.match((await fitsOf('peak')).contact_cards.note,/no telephone number and no email address/);
 const cc=await made('contact_cards',{class:'rep'});assert.deepEqual([cc.map(b=>b.show||'table'),cc[0].with,cc[0].rows.map(x=>x.name)],[['vcard','table'],{title:'name',note:'role',org:'company',phone:'phone',email:'email',url:'website'},['Ana Ng']]);
 assert.deepEqual((await made('contact_cards',{class:'callback',phone:'phone'}))[0].with,{title:'name',org:'company',phone:'phone'});
 // what changed: a version by its name and the words for it, the newest first, with a line to add one
 await call('release_line.create',{reason:'three',items:[['Faster search','2.1','changed','2026-05-01'],['Dark mode','2.1','added','2026-05-01'],['Login fix','2.0','fixed','2026-04-01']].map(([change,release,kind,released_on],i)=>({id:'c'+i,data:{change,release,kind,released_on}}))});
 assert.equal((await fitsOf('release_line')).changelog.fits,true);const pk=await fitsOf('peak');assert.equal(pk.changelog.fits,false);assert.match(pk.changelog.note,/no field that says which version a row is of.*version: "…"/);
 let ch=await made('changelog',{class:'release_line'});assert.deepEqual([ch.map(b=>b.show),ch[0].with,ch[0].filters,ch[0].rows.map(x=>x.release),ch[1].rows.length,ch[2].inputs.map(i=>i.key)],[['changelog','bar','quick'],{version:'release',text:'change',date:'released_on',kind:'kind'},['kind'],['2.1','2.1','2.0'],3,['release','change','released_on','kind']]);
 await call('page.enter',{id:'release_line_changes',block:2,data:{release:'2.2',change:'Exports',kind:'added',released_on:'2026-06-01'}},boss);ch=(await call('page.show',{id:'release_line_changes'},boss)).blocks;assert.deepEqual(ch[0].rows.map(x=>x.release),['2.2','2.1','2.1','2.0']);
 assert.deepEqual((await made('changelog',{class:'memo',version:'author'}))[0].with,{version:'author',text:'body'});
 // a glossary: a class named by a term, with its meaning; the line under a term is never a yes or no
 await call('word_list.create',{reason:'two',items:[{id:'w1',data:{term:'Margin',description:'What is left of the price.',section:'finance',checked:true}},{id:'w2',data:{term:'Accrual',description:'A cost booked before it is billed.',section:'finance'}}]});
 assert.equal((await fitsOf('word_list')).glossary.fits,true);assert.equal(me.glossary.fits,false);assert.match(me.glossary.note,/no term its objects are named by.*term: "title"/);
 let gl=await made('glossary',{class:'word_list'});assert.deepEqual([gl.map(b=>b.show),gl[0].with,gl[0].rows.map(x=>x.term),gl[1].rows,gl[2].inputs.map(i=>i.key)],[['glossary','bar','quick'],{title:'term',body:'description',note:'section'},['Accrual','Margin'],[{section:'finance',terms:2}],['term','description']]);
 await call('page.enter',{id:'word_list_glossary',block:2,data:{term:'Budget',description:'What may be spent.'}},boss);gl=(await call('page.show',{id:'word_list_glossary'},boss)).blocks;assert.deepEqual(gl[0].rows.map(x=>x.term),['Accrual','Budget','Margin']);
 assert.deepEqual([(await made('glossary',{class:'abbr'}))[0].with,(await made('glossary',{class:'memo',term:'title'}))[0].with],[{title:'abbreviation',body:'stands_for'},{title:'title',body:'body',note:'author'}]);
 // plans: a price of things on offer in a class named for plans, or beside a yes/no that marks the one to take; a menu is a price list
 await call('hosting_plan.create',{reason:'three',items:[['Pro',15,['10 sites','Support'],true,true,true],['Basic',5,['1 site'],false,false,true],['Old',2,[],false,false,false]].map(([name,price,includes,popular,backups,available],i)=>({id:'h'+i,data:{name,price,period:'month',includes,popular,backups,available}}))});
 assert.deepEqual([(await fitsOf('hosting_plan')).plans.fits,(await fitsOf('add_on')).plans.fits],[true,true]);const md=await fitsOf('menu_dish');assert.equal(md.plans.fits,false);assert.match(md.plans.note,/no plans to choose between.*price: "price"/);
 const pl=await made('plans',{class:'hosting_plan'});assert.deepEqual([pl.map(b=>b.show||'table'),pl[0].with,pl[0].rows.map(x=>x.name),pl[1].rows.length],[['plans','table'],{title:'name',price:'price',features:'includes',fields:['period','backups'],best:'popular'},['Basic','Pro'],3]);
 assert.deepEqual((await made('plans',{class:'menu_dish',price:'price'}))[0].with,{title:'name',price:'price',note:'course',features:'description'});
 const Q={marimekko:'mosaic','市场份额':'mosaic','cohort analysis':'retention','留存':'retention','bump chart':'overtaking','排名趋势':'overtaking',isotype:'pictogram','象形图':'pictogram','small multiples':'small_charts','分面图':'small_charts',memo:'letters','信函':'letters',diploma:'certificates','证书':'certificates','work instruction':'methods','菜谱':'methods','business card':'contact_cards','名片':'contact_cards','release notes':'changelog','更新日志':'changelog',abbreviations:'glossary','术语表':'glossary','pricing table':'plans','套餐':'plans'};
 const miss=[];for(const [q,want] of Object.entries(Q)){const ids=(await call('page.library',{q},out)).rows.map(x=>x.id);if(!ids.includes(want))miss.push(q+' → '+want+' (got '+ids.slice(0,3).join(', ')+')');}assert.deepEqual(miss,[]);
});

test('six layouts every kind of work comes back to: a dashboard on a grid, a list with the one chosen beside it, the same rows several ways, two side by side, the reader\'s own, and what changed lately',async()=>{
 await call('class.define',{reason:'six',source:'class six_order {\n  @layer data\n  @entries members\n  name: text\n  status: text, indexed\n  region: text, indexed\n  amount: number\n  day: date\n  photo: text\n  spot: place\n  notes: text\n}'});
 await call('six_order.create',{reason:'rows',items:[0,1,2,3].map(i=>({id:'s'+i,data:{name:'Order '+i,status:i%2?'open':'done',region:i<2?'north':'south',amount:10*(i+1),day:'2026-12-0'+(i+1),photo:'https://example.com/'+i+'.png',spot:{lat:40+i,lon:-96},notes:'Note '+i}}))});
 const made=async id=>(await call('page.install',{id,params:{class:'six_order'},audience:'members'},out)).made;
 const d=await call('page.get',{id:(await made('dashboard'))[0].id},out);assert.equal(d.layout,'grid');assert.deepEqual(d.blocks.map(b=>b.show||'table'),['numbers','numbers','line','bar','pie','ranking','table']);assert.deepEqual(d.blocks.map(b=>b.span||null),[6,6,null,null,null,8,null],'the figures share a row of their own; a chart left short of its row is widened');
 const shown=await call('page.show',{id:'six_order_dashboard'},member);assert.deepEqual(shown.blocks[0].rows,[{count:4}]);assert.deepEqual(shown.blocks[1].rows,[{total_amount:100}]);assert.equal(shown.blocks[2].rows.length,4);
 const md=(await made('master_detail'))[0];assert.deepEqual(md.params,['id']);const m=await call('page.get',{id:md.id},out);assert.equal(m.blocks.length,1);assert.equal(m.blocks[0].show,'side');assert.deepEqual(m.blocks[0].blocks[0].open,{page:md.id,param:'id'});
 const ms=await call('page.show',{id:md.id,params:{id:'s2'}},member);assert.equal(ms.blocks[0].blocks[0].rows.length,4,'the list is whole');assert.equal(ms.blocks[0].blocks[1].rows[0].name,'Order 2','and beside it the one chosen');
 const fv=await call('page.get',{id:(await made('full_view'))[0].id},out);assert.equal(fv.layout,'tabs');assert.deepEqual(fv.blocks.map(b=>b.title),['Table','Cards','Board','Over time','Pictures','Map']);
 const vs=(await made('versus'))[0];assert.deepEqual(vs.params,['a','b']);const v=await call('page.show',{id:vs.id,params:{a:'s0',b:'s3'}},member);assert.deepEqual([v.blocks[0].rows[0].name,v.blocks[1].rows[0].name],['Order 0','Order 3']);{const pick=v.blocks.filter(b=>b.open);assert.deepEqual(pick.map(b=>b.open),[{page:vs.id,param:'a',with:{b:'s3'}},{page:vs.id,param:'b',with:{a:'s0'}}],'a click on a list changes one side and keeps the other');}
 const mi=await call('page.get',{id:(await made('mine'))[0].id},out);assert.deepEqual(mi.blocks.map(b=>b.show||'table'),['numbers','numbers','bar','table','form']);
 const hi=await call('page.show',{id:(await made('history'))[0].id},member);assert.deepEqual(hi.blocks.map(b=>b.title),['Added, day by day','Changed last','Added last']);assert.equal(hi.blocks[1].rows.length,4);
 for(const [q,want] of Object.entries({'split view':'master_detail','对比':'versus','最近改动':'history','多视图':'full_view','我的记录':'mine'})){const ids=(await call('page.library',{q},out)).rows.slice(0,4).map(x=>x.id);assert.ok(ids.includes(want),q+' → '+ids);}
});

test('a page of the library that names no layout goes on the grid when it has blocks narrower than the page, and no row ends in a gap',async()=>{
 const lib=await at('pagelib'),lay=await at('layout');const b=show=>({title:show,class:'x',show,...(show==='numbers'?{group:['k'],agg:{n:'count'}}:{})});
 assert.equal(lib.onGrid([b('table'),b('map')],lay.spanOf),null,'full-width blocks stay one under the other');assert.equal(lib.onGrid([b('table'),b('bar')],lay.spanOf),null,'one chart alone is not a grid');
 const rows=bs=>{const out=[];let row=[],used=0;for(const x of bs){const w=lay.spanOf(x);if(used+w>12){out.push(row);row=[];used=0;}row.push(w);used+=w;}out.push(row);return out;};
 assert.deepEqual(rows(lib.onGrid([b('line'),b('numbers'),b('bar'),b('pie'),b('table')],lay.spanOf)),[[12],[12],[6,6],[12]],'a chart left alone in its row is widened to fill it');
 assert.deepEqual(rows(lib.onGrid([b('bar'),b('pie'),b('gauge'),b('table'),b('bar')],lay.spanOf)),[[6,6],[12],[12],[12]]);
 assert.ok(rows(lib.onGrid([b('gauge'),b('gauge'),b('gauge'),b('bar'),b('table'),b('pie')],lay.spanOf)).every(r=>r.reduce((a,x)=>a+x,0)===12));
 const made=(await call('page.install',{id:'overview',params:{class:'six_order'},audience:'members'},out)).made[0];const p=await call('page.get',{id:made.id},out);assert.equal(p.layout,'grid');
 assert.ok(rows(p.blocks).every(r=>r.reduce((a,x)=>a+x,0)===12),JSON.stringify(rows(p.blocks)));
});

test('when an object was created is told to a listing that asks for it by name, and only then',async()=>{
 const asked=(await call('peak.list',{fields:['name','created_at'],limit:2})).rows;assert.ok(asked.length&&asked.every(r=>/^\d{4}-\d\d-\d\dT/.test(String(r.created_at))),'created_at comes as a moment');
 const plain=(await call('peak.list',{limit:2})).rows;assert.ok(plain.every(r=>!('created_at' in r)),'a listing that did not ask is as before');
});

test('a number held at two moments: the page "moved" finds the two by their names and joins each across',async()=>{
 await call('class.define',{reason:'two moments',source:'class shop_score {\n  @layer data\n  name: text, required\n  region: text, indexed\n  before: number\n  after: number\n}\nclass price_step {\n  @layer data\n  name: text, required\n  old_price: number\n  new_price: number\n}\nclass lone_number {\n  @layer data\n  name: text, required\n  after: number\n}'});
 await call('shop_score.create',{reason:'three',items:[{id:'a',data:{name:'A',region:'n',before:50,after:70}},{id:'b',data:{name:'B',region:'s',before:60,after:55}},{id:'c',data:{name:'C',region:'n',before:40,after:40}}]});
 const fit=async cls=>(await call('page.library',{class:cls})).rows.find(r=>r.id==='moved');
 assert.equal((await fit('shop_score')).fits,true);assert.equal((await fit('price_step')).fits,true);assert.equal((await fit('lone_number')).fits,false);
 const made=await call('page.install',{id:'moved',params:{class:'shop_score'},reason:'before and after'});assert.deepEqual(made.made.map(m=>m.id),['shop_score_moved']);
 const p=await call('page.show',{id:'shop_score_moved'});const slope=p.blocks.find(b=>b.show==='slope');assert.deepEqual(slope.with.y,['before','after']);assert.deepEqual(slope.rows.map(r=>r.name),['A','B','C']);
 assert.deepEqual(p.blocks[0].rows[0],{total_before:150,total_after:165});assert.ok(p.blocks.some(b=>b.title==='By region'&&b.show==='slope'));
});

test('a funnel, the prices of a day, the days of a year and a low beside a high are each found by the names of the fields',async()=>{
 await call('class.define',{reason:'four kinds',source:'class lead_x {\n  @layer data\n  name: text, required\n  stage: text, indexed\n  amount: number\n  created: date\n}\nclass quote_day {\n  @layer data\n  date: date\n  open: number\n  high: number\n  low: number\n  close: number\n  volume: number\n}\nclass pay_band {\n  @layer data\n  name: text, required\n  salary_min: number\n  salary_max: number\n}'});
 await call('lead_x.create',{reason:'leads',items:[['a','new',10,'2026-03-01'],['b','new',20,'2026-03-01'],['c','won',50,'2026-03-05']].map(([id,stage,amount,created])=>({id,data:{name:id,stage,amount,created}}))});
 await call('quote_day.create',{reason:'days',items:[{id:'d1',data:{date:'2026-03-02',open:10,high:12,low:9,close:11,volume:100}},{id:'d2',data:{date:'2026-03-03',open:11,high:13,low:10,close:12,volume:90}}]});
 await call('pay_band.create',{reason:'bands',items:[{id:'j',data:{name:'Junior',salary_min:30,salary_max:50}},{id:'s',data:{name:'Senior',salary_min:60,salary_max:95}}]});
 const fits=async cls=>Object.fromEntries((await call('page.library',{class:cls})).rows.map(r=>[r.id,r.fits]));
 const L=await fits('lead_x'),Q=await fits('quote_day'),B=await fits('pay_band');
 assert.deepEqual([L.funnel,L.days,L.candles,L.ranges],[true,true,false,false]);assert.deepEqual([Q.candles,Q.funnel],[true,false]);assert.deepEqual([B.ranges,B.days,B.funnel],[true,false,false]);
 const show=async(id,cls)=>{const m=await call('page.install',{id,params:{class:cls},reason:'to see'});return call('page.show',{id:m.made[0].id});};
 const f=await show('funnel','lead_x');assert.deepEqual(f.blocks[0].rows,[{stage:'new',n:2},{stage:'won',n:1}]);assert.equal(f.blocks[1].show,'funnel');assert.deepEqual(f.blocks[1].rows[0],{stage:'won',amount:50});
 const d=await show('days','lead_x');assert.equal(d.blocks[0].show,'yearmap');assert.deepEqual(d.blocks[0].rows.map(r=>r.n).sort(),[1,2]);
 const k=await show('candles','quote_day');assert.deepEqual(k.blocks[0].with,{date:'date',open:'open',high:'high',low:'low',close:'close'});assert.equal(k.blocks[0].rows.length,2);assert.ok(k.blocks.some(b=>b.title==='Volume'));
 const r=await show('ranges','pay_band');assert.deepEqual(r.blocks[0].with,{x:'name',low:'salary_min',high:'salary_max'});assert.deepEqual(r.blocks[0].rows.map(x=>x.name),['Senior','Junior']);
});

test('a whole divided twice, how far each has come, two sides and a route are each found by what the class holds',async()=>{
 await call('class.define',{reason:'four more',source:'class spend_x {\n  @layer data\n  name: text, required\n  department: text, indexed\n  item: text, indexed\n  amount: number\n}\nclass project_x {\n  @layer data\n  name: text, required\n  progress: number\n}\nclass batch_x {\n  @layer data\n  name: text, required\n  completed: number\n  planned: number\n}\nclass age_x {\n  @layer data\n  name: text, required\n  female: number\n  male: number\n}\nclass stop_x {\n  @layer data\n  name: text, required\n  vehicle: text, indexed\n  at: date\n  lat: number\n  lon: number\n}'});
 await call('spend_x.create',{reason:'rows',items:[['a','it','laptops',5],['b','it','phones',3],['c','hr','training',2]].map(([id,department,item,amount])=>({id,data:{name:id,department,item,amount}}))});
 await call('batch_x.create',{reason:'rows',items:[{id:'a',data:{name:'A',completed:3,planned:10}},{id:'b',data:{name:'B',completed:9,planned:10}}]});
 await call('age_x.create',{reason:'rows',items:[{id:'a',data:{name:'0-9',female:5,male:6}},{id:'b',data:{name:'10-19',female:7,male:4}}]});
 await call('stop_x.create',{reason:'rows',items:[{id:'a',data:{name:'One',vehicle:'v1',at:'2026-03-02',lat:31.2,lon:121.5}},{id:'b',data:{name:'Two',vehicle:'v1',at:'2026-03-01',lat:30.3,lon:120.2}}]});
 const fits=async cls=>Object.fromEntries((await call('page.library',{class:cls})).rows.map(r=>[r.id,r.fits]));
 assert.deepEqual([(await fits('spend_x')).breakdown,(await fits('project_x')).completion,(await fits('batch_x')).completion,(await fits('age_x')).two_sides,(await fits('stop_x')).route],[true,true,true,true,true]);
 assert.deepEqual([(await fits('project_x')).breakdown,(await fits('spend_x')).completion,(await fits('spend_x')).two_sides,(await fits('spend_x')).route],[false,false,false,false]);
 const show=async(id,cls)=>{const m=await call('page.install',{id,params:{class:cls},reason:'to see'});return call('page.show',{id:m.made[0].id});};
 await call('class.define',{reason:'three kinds',source:'class sale_y {\n  @layer data\n  name: text, required\n  customer: text, indexed\n  product: text, indexed\n  category: text, indexed\n}'});await call('sale_y.create',{reason:'rows',items:[{id:'a',data:{name:'a',customer:'c1',product:'p1',category:'k1'}}]});
 assert.deepEqual((await show('breakdown','sale_y')).blocks[0].with,{x:'category',by:'product',value:'n'},'a product lies within its category, whatever the order of the fields');
 const b=await show('breakdown','spend_x');assert.deepEqual(b.blocks[0].with,{x:'department',by:'item',value:'amount'});assert.equal(b.blocks[0].rows.length,3);
 const c=await show('completion','batch_x');assert.deepEqual(c.blocks[0].with,{x:'name',y:'completed',target:'planned'});assert.deepEqual(c.blocks[1].rows[0],{done:12,whole:20});
 const pc=await show('completion','project_x');assert.deepEqual(pc.blocks[0].with,{x:'name',y:'progress',max:100});
 const t2=await show('two_sides','age_x');assert.deepEqual(t2.blocks[0].with,{x:'name',y:['female','male']});assert.deepEqual(t2.blocks[1].rows[0],{total_female:12,total_male:10});
 const r=await show('route','stop_x');assert.equal(r.blocks[0].show,'track');assert.equal(r.blocks[0].with.by,'vehicle');assert.deepEqual(r.blocks[0].rows.map(x=>x.name),['Two','One'],'in the order of the dates');
});

test('addresses on the web as tiles, and places counted square by square',async()=>{
 await call('class.define',{reason:'two more',source:'class source_x {\n  @layer data\n  name: text, required, searchable\n  kind: text, indexed\n  url: text\n}'});
 await call('source_x.create',{reason:'rows',items:[{id:'a',data:{name:'A',kind:'paper',url:'https://example.org/a'}},{id:'b',data:{name:'B',kind:'site',url:''}}]});
 const fits=async cls=>Object.fromEntries((await call('page.library',{class:cls})).rows.map(r=>[r.id,r.fits]));
 assert.deepEqual([(await fits('source_x')).bookmarks,(await fits('source_x')).squares,(await fits('stop_x')).squares,(await fits('stop_x')).bookmarks],[true,false,true,false]);
 const show=async(id,cls)=>{const m=await call('page.install',{id,params:{class:cls},reason:'to see'});return call('page.show',{id:m.made[0].id});};
 const l=await show('bookmarks','source_x');assert.deepEqual(l.blocks[0].with,{title:'name',url:'url',note:'kind'});assert.deepEqual(l.blocks[0].rows.map(r=>r.name),['A'],'only those with an address');
 const g=await show('squares','stop_x');assert.equal(g.blocks[0].show,'gridmap');assert.equal(g.blocks[0].rows.length,2);
});
