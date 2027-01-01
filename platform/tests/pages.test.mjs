import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Pages (objects.ts): what the presentation layer shows people. One class; audience says who may open it; a block is a fixed read
// of a class that the reader may search and narrow where the block allows — never choosing the class, the fields or the rule.
const {at}=scratch('pages-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),access=await at('access');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin');const call=(t,a,c=boss)=>o.callTool(db,c,t,a);
const out={...layers.callerFor('io_out','user:otto')},clerk={...layers.callerFor('io_in','user:ina')},member=access.callerOfUser({id:'mona',role:'member'}),other=access.callerOfUser({id:'max',role:'member'});
await call('class.define',{reason:'to try',source:'class drug {\n  @layer data\n  name: text, searchable\n  ingredient: text, searchable\n  form: text, indexed\n  dose: number\n}\nclass note {\n  @layer refine\n  text: text\n}'});
await call('drug.create',{items:[{id:'d1',data:{name:'Ozempic',ingredient:'semaglutide',form:'injection',dose:1}},{id:'d2',data:{name:'Rybelsus',ingredient:'semaglutide',form:'tablet',dose:7}},{id:'d3',data:{name:'Humira',ingredient:'adalimumab',form:'injection',dose:40}}],reason:'three drugs'});
await call('drug.create',{id:'d4',data:{name:'Private trial drug',ingredient:'semaglutide',form:'tablet'},readers:['mona'],reason:'hers alone'});
const page=(id,data,c=out)=>call('page.create',{id,data,reason:'a page to try'},c);

test('the presentation layer makes a page; who may open it is its audience; a reader searches and narrows only where a block allows',async()=>{
 await page('lookup',{title:'Drug lookup',means:'Find a drug',audience:'members',blocks:[{title:'Find a drug',class:'drug',fields:['name','ingredient','form'],search:true,filters:['form'],sort:'name',limit:2},{title:'By form',class:'drug',group:['form'],agg:{n:'count'}}]});
 await page('desk',{title:'Desk',audience:'staff',blocks:[{title:'All drugs',class:'drug',fields:['name']}]});
 await page('queue',{title:'Waiting work',blocks:[{title:'Tasks',class:'task',fields:['kind','status']}]});
 assert.deepEqual((await call('page.show',{},member)).pages.map(p=>p.id),['lookup']);assert.deepEqual((await call('page.show',{},clerk)).pages.map(p=>p.id).sort(),['desk','lookup']);assert.deepEqual((await call('page.show',{})).pages.map(p=>p.id).sort(),['desk','lookup','queue']);
 await assert.rejects(call('page.show',{id:'desk'},member),/no page "desk" for you/);await assert.rejects(call('page.show',{id:'queue'},clerk),/no page "queue" for you/);assert.equal((await call('page.show',{id:'queue'})).blocks[0].class,'task');
 const p=await call('page.show',{id:'lookup'},member);assert.equal(p.title,'Drug lookup');assert.deepEqual(p.blocks[0].rows.map(r=>r.name),['Humira','Ozempic']);assert.equal(p.blocks[0].total,4);assert.match(p.blocks[0].more,/offset: 2/);
 assert.equal(p.blocks[0].search,true);assert.deepEqual(p.blocks[0].filters,['form']);assert.deepEqual(Object.keys(p.blocks[0].rows[0]),['name','ingredient','form']);
 assert.deepEqual(p.blocks[1].rows.map(r=>r.form+':'+r.n).sort(),['injection:2','tablet:2']);
 // an object that names its readers is shown to them only
 assert.equal((await call('page.show',{id:'lookup'},other)).blocks[0].total,3);
 const found=await call('page.show',{id:'lookup',block:0,q:'semaglutide',filters:{form:'tablet'}},member);assert.deepEqual(found.blocks[0].rows.map(r=>r.name).sort(),['Private trial drug','Rybelsus']);
 assert.deepEqual((await call('page.show',{id:'lookup',block:0,offset:2},member)).blocks[0].rows.map(r=>r.name),['Private trial drug','Rybelsus']);
 // the reader gives words and values, nothing else
 await assert.rejects(call('page.show',{id:'lookup',block:0,filters:{dose:7}},member),/not narrowed by "dose"\. It is narrowed by: form/);await assert.rejects(call('page.show',{id:'lookup',block:1,q:'x'},member),/not searched by words/);
 await assert.rejects(call('page.show',{id:'lookup',q:'x'},member),/name it with block/);await assert.rejects(call('page.show',{id:'lookup',block:0,filters:{form:{ne:'tablet'}}},member),/narrowed by one value/);
 // a program reads the classes themselves
 await assert.rejects(call('page.show',{id:'lookup'},layers.callerFor('io_in','agent:io_in')),/opened by a person/);
 // those who make and check pages try them as a reader would see them
 const tried=await call('page.show',{id:'lookup',block:0,q:'humira'},layers.callerFor('io_out','agent:io_out'));assert.deepEqual(tried.blocks[0].rows.map(r=>r.name),['Humira']);
 await assert.rejects(call('page.show',{id:'queue'},layers.callerFor('io_out','agent:io_out')),/no page "queue" for you/);assert.equal((await call('page.show',{id:'desk'},layers.callerFor('audit','agent:audit'))).blocks.length,1);
});
test('a page is checked when it is saved; a page for staff or members shows nothing administrative, and only the presentation layer makes one',async()=>{
 await assert.rejects(page('bad1',{title:'x',audience:'members',blocks:[{title:'Tasks',class:'task'}]}),/"task" is of the work layer\. A page for members shows classes of the data layer and of the presentation layer/);
 await assert.rejects(page('bad2',{title:'x',audience:'everyone',blocks:[{title:'t',class:'drug'}]}),/audience is who may open the page/);
 await assert.rejects(page('bad3',{title:'x',blocks:[{title:'t',class:'drug',filters:['colour']}]}),/no field "colour" to narrow by/);
 await assert.rejects(page('bad4',{title:'x',blocks:[{title:'t',class:'drug',group:['form'],agg:{n:'count'},search:true}]}),/search needs a list/);
 await assert.rejects(page('bad5',{title:'x',blocks:[{title:'t',class:'drug',where:{form:'tablet'},filters:['form']}]}),/fixed by the block's where already/);
 await assert.rejects(page('bad6',{title:'x',blocks:[{title:'t',class:'nothing'}]}),/no class "nothing"/);
 await assert.rejects(page('bad7',{title:'x',blocks:[{title:'t',class:'drug'}]},clerk),/io_out/);
});

test('counts by group go on from an offset, and say where the next ones start',async()=>{
 const boss=layers.callerFor('work','user:admin');
 await o.callTool(db,boss,'class.define',{reason:'to try',source:'class tally {\n  @layer io_out\n  kind: text\n  n: number\n}'});
 await o.callTool(db,boss,'tally.create',{reason:'rows',items:Array.from({length:230},(_,i)=>({id:'t'+i,data:{kind:'k'+String(i).padStart(3,'0'),n:i}}))});
 await o.callTool(db,boss,'page.create',{id:'tallies',data:{title:'Tallies',audience:'staff',blocks:[{title:'By kind',class:'tally',group:['kind'],agg:{n:'count'},sort:'kind',limit:100}]},reason:'to try'});
 const first=await o.callTool(db,boss,'page.show',{id:'tallies'});assert.equal(first.blocks[0].rows.length,100);assert.equal(first.blocks[0].more,'offset: 100');
 const second=await o.callTool(db,boss,'page.show',{id:'tallies',block:0,offset:100});assert.equal(second.blocks[0].rows[0].kind,'k100');assert.equal(second.blocks[0].more,'offset: 200');
 const last=await o.callTool(db,boss,'page.show',{id:'tallies',block:0,offset:200});assert.equal(last.blocks[0].rows.length,30);assert.equal(last.blocks[0].more,undefined);
});
test('a block is drawn by a component, told which columns to draw; words stand alone; a value may lead on to another page',async()=>{
 await call('page.create',{id:'forms',data:{title:'Forms',audience:'members',layout:'tabs',blocks:[
   {title:'About',text:'# Drugs by form\nHow many of each. See [the lookup](page:lookup).'},
   {title:'By form',class:'drug',group:['form'],agg:{n:'count'},show:'bar',with:{x:'form',y:'n'},links:{form:{page:'lookup',filter:'form'}}},
   {title:'In all',class:'drug',group:[],agg:{drugs:'count'},show:'numbers'},
   {title:'Old way',class:'drug',group:['form'],agg:{n:'count'},show:'chart',chart:{type:'line',x:'form',y:'n'}}]},reason:'an overview'},out);
 const p=await call('page.show',{id:'forms'},member);assert.equal(p.layout,'tabs');
 assert.deepEqual(p.blocks.map(b=>[b.block,b.show||(b.text!==undefined?'words':'table')]),[[0,'words'],[1,'bar'],[2,'numbers'],[3,'line']]);
 assert.match(p.blocks[0].text,/page:lookup/);assert.deepEqual(p.blocks[1].with,{x:'form',y:'n'});assert.deepEqual(p.blocks[3].with,{x:'form',y:'n'});assert.deepEqual(p.blocks[1].links,{form:{page:'lookup',filter:'form'}});assert.ok(p.blocks[1].rows.length>=2);
 await assert.rejects(call('page.show',{id:'forms',block:0,q:'x'},member),/is words: it is not searched/);
 const bad=(blocks,re,more={})=>assert.rejects(call('page.create',{id:'bad',data:{title:'Bad',audience:'members',blocks,...more},reason:'wrong'},out),re);
 await bad([{title:'c',class:'drug',fields:['name'],show:'hologram'}],/show names a component: table, list, cards/);
 await bad([{title:'c',class:'drug',group:['form'],agg:{n:'count'},show:'bar',with:{x:'form',y:'dose'}}],/told to draw "dose", which the block does not read\. It reads: form, n/);
 await bad([{title:'c',class:'drug',group:['form'],agg:{n:'count'},show:'pie',with:{x:'form'}}],/lacks "y" .*"pie" is told with "with": \{"x": <field>, "y": <field>\}/);
 await bad([{title:'c',class:'drug',group:['form'],agg:{n:'count'},show:'bar',with:{x:'form',y:'n',colour:'red'}}],/unknown colour in "with"/);
 await bad([{title:'c',class:'drug',show:'timeline',with:{date:'name',title:'name'}}],/draws named columns: give the block fields/);
 await bad([{title:'c',class:'drug',fields:['name'],search:true,show:'cards',with:{title:'name'}}],/only a table is searched by words/);
 await bad([{title:'c',class:'drug',fields:['name']}],/layout is how the blocks are laid out: scroll, tabs, slides/,{layout:'carousel'});
 await bad([{title:'w',text:'See [x](page:nowhere).'}],/link to a page "nowhere" that is not there/);
 await bad([{title:'c',class:'drug',fields:['name','form'],links:{form:{page:'lookup',filter:'dose'}}}],/page "lookup" is not narrowed by "dose"/);
 await bad([{title:'w',text:'words',class:'drug'}],/text is for a block of words alone/);
 // a report kept as an object is shown as words
 await call('class.define',{reason:'reports',source:'class report {\n  @layer data\n  body: text\n}'});await call('report.create',{id:'r1',data:{body:'# Findings\nTwo forms.'},reason:'written by the refinery'});
 await call('page.create',{id:'findings',data:{title:'Findings',audience:'members',layout:'slides',blocks:[{title:'Report',class:'report',where:{id:'r1'},fields:['body'],show:'text'}]},reason:'the report'},out);
 const f=await call('page.show',{id:'findings'},member);assert.equal(f.blocks[0].show,'text');assert.equal(f.layout,'slides');assert.deepEqual(f.blocks[0].rows,[{body:'# Findings\nTwo forms.'}]);
});
test('the components are kept as objects to choose from; every example of the platform\'s own is a block that works; the presentation layer keeps its own',async()=>{
 await (await at('jobs')).syncBuiltins(db);await db.query(`update jobs set status='paused' where owner in ('platform','project')`);
 const comps=await at('components');
 // each of the platform's components, tried with its own example on a class that has such columns
 await call('class.define',{reason:'to draw',source:'class sale {\n  @layer data\n  @entries members\n  paid: flag\n  name: text\n  spot: place\n  outline: json\n  region: text\n  month: text\n  day: date\n  status: text\n  amount: number\n  units: number\n  goal: number\n  photo: text\n  body: text\n  tags: list\n}'});
 await call('sale.create',{items:[{id:'s1',data:{spot:{lat:40.8,lon:-96.7},outline:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,0]]]},name:'A',region:'N',month:'2026-01',day:'2026-01-05',status:'open',amount:5,units:2,goal:9,photo:'https://example.com/a.png',body:'# A'}},{id:'s2',data:{name:'B',region:'S',month:'2026-02',day:'2026-02-07',status:'done',amount:8,units:3,goal:9,photo:'https://example.com/b.png',body:'# B'}}],reason:'two'});
 const fit={upload:{fields:['photo','name'],with:{accept:'.pdf'}},sketch:{fields:['photo','name'],with:{height:200}},voice:{fields:['photo','name']},write:{fields:['name','body'],with:{title:'name',body:'body'},edit:['body']},form:{fields:['name','region','amount'],choices:{region:['N','S']},with:{button:'Add'}},quick:{fields:['name'],with:{placeholder:'A new one…'}},rate:{fields:['amount','name'],with:{most:5}},check:{fields:['name','paid','region'],with:{title:'name',done:'paid',note:'region'},edit:['paid']},table:{fields:['name','amount']},list:{fields:['name','region','amount'],with:{title:'name',note:'region',value:'amount'}},cards:{fields:['name','region','amount','units'],with:{title:'name',note:'region',fields:['amount','units']}},record:{where:{id:'s1'},fields:['name','amount']},compare:{fields:['name','amount','units'],with:{name:'name'}},
  numbers:{group:[],agg:{n:'count',total:'sum:amount'}},progress:{fields:['name','amount','goal'],with:{x:'name',y:'amount',target:'goal'}},bar:{group:['region'],agg:{a:'sum:amount',u:'sum:units'},with:{x:'region',y:['a','u']}},column:{group:['month'],agg:{a:'sum:amount'},with:{x:'month',y:'a'}},
  stacked:{group:['region'],agg:{a:'sum:amount',u:'sum:units'},with:{x:'region',y:['a','u']}},line:{group:['month'],agg:{a:'sum:amount'},sort:'month',with:{x:'month',y:'a'}},area:{group:['month'],agg:{a:'sum:amount'},sort:'month',with:{x:'month',y:'a'}},pie:{group:['region'],agg:{a:'sum:amount'},with:{x:'region',y:'a'}},
  scatter:{fields:['name','amount','units'],with:{x:'amount',y:'units',name:'name'}},heatmap:{group:['region','month'],agg:{a:'sum:amount'},with:{x:'month',y:'region',value:'a'}},ranking:{fields:['name','amount'],sort:'-amount',with:{x:'name',y:'amount'}},tags:{group:['status'],agg:{n:'count'},with:{x:'status',y:'n'}},
  map:{fields:['name','spot','amount'],with:{place:'spot',title:'name',value:'amount'}},density:{fields:['amount','units'],with:{lat:'amount',lon:'units'}},clusters:{fields:['name','spot'],with:{place:'spot',title:'name'}},track:{fields:['day','spot','region'],sort:'day',with:{place:'spot',title:'day',by:'region'}},shapes:{fields:['name','outline','amount'],with:{shape:'outline',title:'name',value:'amount'}},scatter3d:{fields:['name','amount','units','goal'],with:{x:'amount',y:'units',z:'goal',name:'name'}},model:{fields:['photo','name'],with:{src:'photo',title:'name'}},
  image:{fields:['photo','name'],with:{src:'photo',title:'name'}},video:{fields:['photo','name'],with:{src:'photo',title:'name'}},audio:{fields:['photo','name','region'],with:{src:'photo',title:'name',note:'region'}},document:{fields:['photo','name'],with:{src:'photo',title:'name'}},files:{fields:['photo','name','region'],with:{src:'photo',title:'name',note:'region'}},
  timeline:{fields:['day','name','region'],sort:'day',with:{date:'day',title:'name',note:'region'}},calendar:{fields:['day','amount'],with:{date:'day',value:'amount'}},board:{fields:['status','name','region'],with:{by:'status',title:'name',note:'region'}},gallery:{fields:['photo','name'],with:{image:'photo',title:'name'}},tree:{fields:['id','name','region','amount'],with:{title:'name',parent:'region',value:'amount'}},network:{fields:['name','region','amount'],with:{from:'name',to:'region',value:'amount'}},flow:{group:['region','status'],agg:{a:'sum:amount'},with:{from:'region',to:'status',value:'a'}},flows:{fields:['name','spot','amount'],with:{from:'spot',to:'spot',value:'amount',title:'name'}},text:{where:{id:'s1'},fields:['body']},
  countries:{group:['region'],agg:{n:'count'},with:{country:'region',value:'n'}},gridmap:{fields:['spot','amount'],with:{place:'spot',value:'amount'}},
  world:{fields:['photo','name'],limit:1,with:{src:'photo',title:'name'}},
  bars3d:{group:['region','status'],agg:{n:'count'},with:{x:'region',y:'status',value:'n'}},surface:{fields:['amount','units','goal'],with:{x:'amount',y:'units',z:'goal'}},globe:{fields:['name','spot'],with:{place:'spot',title:'name'}},
  histogram:{fields:['amount'],with:{x:'amount'}},boxplot:{fields:['region','amount'],with:{x:'region',y:'amount'}},gauge:{group:[],agg:{a:'sum:amount'},with:{y:'a',max:100}},funnel:{group:['status'],agg:{n:'count'},sort:'-n',with:{x:'status',y:'n'}},treemap:{group:['region'],agg:{a:'sum:amount'},with:{x:'region',y:'a'}},
  radar:{fields:['name','amount','units'],with:{x:'name',y:['amount','units']}},waterfall:{fields:['name','amount'],with:{x:'name',y:'amount'}},pareto:{group:['status'],agg:{n:'count'},with:{x:'status',y:'n'}},range:{group:['region'],agg:{lo:'min:amount',hi:'max:amount',av:'avg:amount'},with:{x:'region',low:'lo',high:'hi',mid:'av'}},pyramid:{fields:['name','amount','units'],with:{x:'name',y:['amount','units']}},control:{fields:['day','amount'],sort:'day',with:{x:'day',y:'amount',base:3}},gantt:{fields:['name','day'],with:{title:'name',start:'day'}},wordcloud:{group:['status'],agg:{n:'count'},with:{x:'status',y:'n'}},change:{fields:['name','amount','goal'],with:{x:'name',y:'amount',was:'goal'}},
  candlestick:{fields:['day','amount','units','goal'],sort:'day',with:{date:'day',open:'amount',high:'goal',low:'units',close:'amount'}},sparklines:{fields:['region','month','amount'],sort:'month',with:{by:'region',x:'month',y:'amount'}},bubble:{fields:['name','amount','units','goal','region'],with:{x:'amount',y:'units',size:'goal',name:'name',by:'region'}},
  slope:{fields:['name','amount','goal'],with:{x:'name',y:['amount','goal']}},code:{where:{id:'s1'},fields:['outline']},crosstab:{group:['region','status'],agg:{a:'sum:amount'},with:{x:'status',y:'region',value:'a'}},layers:{group:['month'],agg:{a:'sum:amount',u:'sum:units'},sort:'month',with:{x:'month',y:['a','u']}},links:{fields:['name','photo','region'],with:{title:'name',url:'photo',note:'region'}},
  poll:{fields:['region'],choices:{region:['N','S']},with:{question:'Which region?'}},slider:{fields:['amount'],with:{min:0,max:10}},survey:{fields:['name','region','amount'],choices:{region:['N','S']}},grid:{fields:['name','amount','units'],edit:['amount','units']},pick:{fields:['name','status'],with:{title:'name',field:'status',options:'open, done'},edit:['status']},counter:{fields:['name','units'],with:{title:'name',count:'units'},edit:['units']},
  path:{fields:['id','name','region'],with:{title:'name',parent:'region',at:'s1'}},folder:{fields:['name','photo','region'],with:{title:'name',src:'photo',note:'region'}},
  paste:{fields:['name','region','amount']},sorter:{fields:['name','units','region'],sort:'units',with:{title:'name',order:'units',note:'region'},edit:['units']},tagger:{fields:['name','tags'],with:{title:'name',tags:'tags'},edit:['tags']},timer:{fields:['amount','name'],with:{minutes:'amount'}},pin:{fields:['spot','name'],with:{place:'spot'}},snooze:{fields:['name','day','region'],sort:'day',with:{title:'name',date:'day',note:'region'},edit:['day']},
  month:{fields:['day','name','region'],sort:'day',with:{date:'day',title:'name',note:'region'}},week:{fields:['day','name','region'],sort:'day',with:{start:'day',title:'name',note:'region'}},orgchart:{fields:['id','name','region','status'],with:{title:'name',parent:'region',note:'status'}},swipe:{fields:['photo','name'],limit:2,with:{before:'photo',after:'photo',title:'name'}},qr:{fields:['photo','name'],with:{text:'photo',title:'name'}},barcode:{fields:['name','region'],with:{text:'name',title:'region'}},
  invoice:{fields:['name','units','goal','amount'],with:{title:'name',qty:'units',price:'goal',amount:'amount',unit:'USD'}},thread:{fields:['body','name','day'],sort:'day',with:{text:'body',by:'name',date:'day',me:'A'}},waffle:{group:['region'],agg:{a:'sum:amount'},with:{x:'region',y:'a'}},stars:{fields:['name','amount','units'],with:{x:'name',y:'amount',max:10,count:'units'}},
  faq:{fields:['name','body'],with:{title:'name',body:'body'}},steps:{fields:['name','paid','day'],sort:'day',with:{title:'name',done:'paid',note:'day'}},bullet:{fields:['name','amount','goal'],with:{x:'name',y:'amount',target:'goal'}},quote:{fields:['body','name','region'],with:{text:'body',by:'name',note:'region'}},diff:{fields:['name','body','status'],with:{title:'name',before:'status',after:'body'}},people:{fields:['name','region','photo','status'],with:{title:'name',note:'region',image:'photo',fields:['status']}},countdown:{fields:['name','day','region'],sort:'day',with:{title:'name',date:'day',note:'region'}},
  ticket:{fields:['name','photo','day','region','units'],limit:12,with:{title:'name',code:'photo',date:'day',note:'region',fields:['units']}},ladder:{fields:['name','amount','units'],sort:'-amount',with:{x:'name',y:'amount',was:'units'}},seats:{fields:['region','units','paid','name'],with:{row:'region',seat:'units',taken:'paid',title:'name'}},spec:{fields:['region','name','amount','status'],with:{by:'region',title:'name',value:'amount',unit:'status'}},ticks:{fields:['name','paid','units'],with:{title:'name',fields:['paid','units']}},
  lights:{fields:['name','status','region'],with:{title:'name',state:'status',note:'region',warn:'open'}},prices:{fields:['region','name','amount','body'],with:{by:'region',title:'name',price:'amount',note:'body',unit:'USD'}},notices:{fields:['name','body','status','day'],sort:'-day',with:{title:'name',body:'body',level:'status',date:'day',warn:'open'}},
  likert:{fields:['amount','units','name'],with:{low:'Poor',high:'Excellent'}},keypad:{fields:['amount','name'],with:{amount:'amount',unit:'USD'}},approve:{fields:['name','status','body','region'],with:{title:'name',field:'status',reason:'body',note:'region'},edit:['status','body']},period:{fields:['name','day','region'],sort:'day',with:{title:'name',start:'day',end:'day',note:'region'},edit:['day']},
  band:{group:['month'],agg:{a:'avg:amount',lo:'min:amount',hi:'max:amount'},sort:'month',with:{x:'month',y:'a',low:'lo',high:'hi'}},parallel:{fields:['name','amount','units','goal'],with:{x:'name',y:['amount','units','goal']}},overlap:{fields:['name','tags'],with:{x:'tags'}},
  marimekko:{group:['region','status'],agg:{a:'sum:amount'},with:{x:'region',by:'status',value:'a'}},sunburst:{group:['region','status'],agg:{a:'sum:amount'},with:{x:'region',by:'status',value:'a'}},yearmap:{group:['day'],agg:{a:'sum:amount'},with:{date:'day',value:'a'}},cohort:{group:['region','month'],agg:{a:'sum:amount'},with:{cohort:'region',period:'month',value:'a'}},bump:{group:['month','region'],agg:{a:'sum:amount'},sort:'month',with:{x:'month',by:'region',y:'a',low:'yes'}},pictogram:{fields:['name','units'],with:{x:'name',y:'units',per:1,icon:'person',unit:'sold'}},multiples:{group:['region','month'],agg:{a:'sum:amount'},sort:'month',with:{by:'region',x:'month',y:'a'}},
  letter:{where:{id:'s1'},fields:['name','body','region','day'],with:{body:'body',title:'name',from:'region',date:'day'}},certificate:{fields:['name','body','region','day'],with:{title:'name',note:'body',by:'region',date:'day',heading:'Award'}},recipe:{fields:['name','tags','body','region','units'],with:{title:'name',steps:'body',ingredients:'tags',note:'region',fields:['units']}},vcard:{fields:['name','region','photo'],with:{title:'name',note:'region',url:'photo'}},
  changelog:{fields:['name','body','day','status'],sort:'-day',with:{version:'name',text:'body',date:'day',kind:'status'}},glossary:{fields:['name','body','region'],sort:'name',with:{title:'name',body:'body',note:'region'}},plans:{fields:['name','amount','region','tags','paid','units'],with:{title:'name',price:'amount',note:'region',features:'tags',fields:['units'],best:'paid',unit:'USD'}},
  between:{fields:['units','goal','name'],with:{low:'units',high:'goal',min:0,max:50,step:5,unit:'kg'}},duration:{fields:['amount','name'],with:{minutes:'amount',quick:'15, 30, 60'}},swatch:{fields:['status','name'],with:{colour:'status',options:'#e03131, #2f9e44'}},address:{fields:['name','body','region','month','status'],with:{street:'body',city:'region',postcode:'month',country:'status'}},
  scan:{fields:['name','units'],with:{code:'name'}},dates:{fields:['day','name'],with:{date:'day',most:5}},choose:{fields:['tags','name'],choices:{tags:['new','hot','cold']},with:{field:'tags',most:2}},allot:{fields:['amount','units','goal','name'],with:{total:100,unit:'points'}},repeater:{fields:['region','name','units'],with:{shared:['region'],lines:2}},
  buckets:{fields:['name','status','region'],with:{by:'status',title:'name',note:'region',options:'open, doing, done'},edit:['status']},marks:{fields:['photo','amount','units','name','region'],with:{src:'photo',x:'amount',y:'units',title:'name',note:'region'},edit:['amount','units']},annotate:{fields:['amount','units','name'],with:{src:'https://example.com/a.png',x:'amount',y:'units'}}};
 assert.deepEqual(Object.keys(fit).sort(),Object.keys(comps.COMPONENTS).sort());
 const ids=Object.keys(fit);for(let i=0;i<ids.length;i+=9)await call('page.create',{id:'all'+i,data:{title:'All '+i,audience:'members',blocks:ids.slice(i,i+9).map(id=>({title:id,class:'sale',show:id,...fit[id]}))},reason:'each component'},out);
 const shown=[];for(let i=0;i<ids.length;i+=9)shown.push(...(await call('page.show',{id:'all'+i},member)).blocks);assert.equal(shown.length,146);assert.ok(shown.every(b=>b.inputs?b.can===true:b.rows.length>=1));
 // the components a reader works with send what the platform takes: a place as {lat, lon}, minutes as a number, a pasted row as its fields; a row of one's own takes a list, a date, a place in an order
 {const where=id=>({id:'all'+(ids.indexOf(id)-ids.indexOf(id)%9),block:ids.indexOf(id)%9}),part=async id=>(await call('page.show',where(id),member)).blocks[0];
  const pinned=await call('page.enter',{...where('pin'),data:{spot:{lat:40.8,lon:-96.7},name:'Pinned'}},member);assert.equal(pinned.entered,true);
  assert.equal((await call('page.enter',{...where('timer'),data:{amount:12.5,name:'Timed'}},member)).entered,true);assert.equal((await call('page.enter',{...where('paste'),data:{name:'Pasted',region:'N',amount:3}},member)).entered,true);
  assert.equal((await call('page.enter',{...where('likert'),data:{amount:4,units:2,name:'Judged'}},member)).entered,true);assert.equal((await call('page.enter',{...where('keypad'),data:{amount:12.5,name:'Keyed'}},member)).entered,true);await assert.rejects(call('page.enter',{...where('keypad'),data:{amount:'12'}},member),/./);
  // the twelve newest: a low and a high end, minutes, a colour, an address in its parts, a code, a day (and days as a list), several of a set, a total shared out, a line with what the lines share, a mark
  for(const [id,data] of [['between',{units:10,goal:35,name:'Band'}],['duration',{amount:90,name:'Job'}],['swatch',{status:'#2f9e44',name:'Green'}],['address',{body:'1 High Street',region:'Leeds',month:'LS1 4AP',status:'UK',name:'Depot'}],['scan',{name:'5012345678900',units:2}],['dates',{day:'2026-04-02',name:'Off'}],
    ['choose',{tags:['new','cold'],name:'Chosen'}],['allot',{amount:50,units:30,goal:20,name:'Split'}],['repeater',{region:'N',name:'Line 1',units:3}],['annotate',{amount:41.5,units:62,name:'Crack'}]]){
   const r=await call('page.enter',{...where(id),data},member);assert.equal(r.entered,true,id);const kept=await call('sale.get',{id:r.object});for(const [f,v] of Object.entries(data))assert.deepEqual(f==='day'?String(kept[f]).slice(0,10):kept[f],v,id+' keeps '+f);}
  await assert.rejects(call('page.enter',{...where('between'),data:{amount:1}},member),/takes units, goal, name/);await assert.rejects(call('page.enter',{...where('choose'),data:{tags:'new'}},member),/./);await assert.rejects(call('page.enter',{...where('annotate'),data:{amount:'left'}},member),/./);
  await assert.rejects(call('page.enter',{...where('pin'),data:{spot:{lat:140,lon:0}}},member),/is a place/);
  for(const [id,data,field,want] of [['tagger',{tags:['new','hot']},'tags',['new','hot']],['snooze',{day:'2026-03-09'},'day','2026-03-09T00:00:00.000Z'],['sorter',{units:1},'units',1],['approve',{status:'rejected',body:'Over budget'},'body','Over budget'],['approve',{status:'approved'},'status','approved'],['period',{day:'2026-03-12'},'day','2026-03-12T00:00:00.000Z'],['buckets',{status:'doing'},'status','doing'],['marks',{amount:40.5,units:61},'units',61]]){
   const b=await part(id),i=b.keys.indexOf(pinned.object);assert.ok(i>=0&&b.yours[i]===true,id+' shows the reader their own row');assert.equal(b.yours[b.keys.indexOf('s1')],false);
   assert.equal((await call('page.enter',{...where(id),object:pinned.object,data},member)).changed,true);assert.deepEqual((await call('sale.get',{id:pinned.object}))[field],want);
   await assert.rejects(call('page.enter',{...where(id),object:'s1',data},member),/./);}}
 await assert.rejects(call('page.create',{id:'nomap',data:{title:'M',audience:'members',blocks:[{title:'m',class:'sale',fields:['name','amount'],show:'map',with:{title:'name',lat:'amount'}}]},reason:'x y z'},out),/"map" is told where each row is/);
 // a component that draws every row reads far more rows than a list shows
 await call('class.define',{reason:'many',source:'class dot {\n  @layer data\n  lat: number\n  lon: number\n}'});
 for(let i=0;i<3;i++)await call('dot.create',{items:Array.from({length:400},(_,j)=>({id:'d'+(i*400+j),data:{lat:(j%90),lon:i*10+j%100}})),reason:'many dots'});
 await call('page.create',{id:'dots',data:{title:'Dots',audience:'members',blocks:[{title:'All',class:'dot',fields:['lat','lon'],show:'density',with:{lat:'lat',lon:'lon'}},{title:'List',class:'dot',fields:['lat','lon'],limit:5000}]},reason:'many rows'},out);
 const dots=await call('page.show',{id:'dots'},member);assert.equal(dots.blocks[0].rows.length,1000);assert.equal(dots.blocks[1].rows.length,200);
 await call('page.update',{id:'dots',data:{blocks:[{title:'All',class:'dot',fields:['lat','lon'],limit:5000,show:'density',with:{lat:'lat',lon:'lon'}}]},reason:'all of them'},out);
 assert.equal((await call('page.show',{id:'dots'},member)).blocks[0].rows.length,1200);
 // every need a component declares is a key its example gives when required
 for(const [id,c] of Object.entries(comps.COMPONENTS))for(const n of c.needs)if(n.required)assert.ok(c.example.with&&c.example.with[n.key]!==undefined,id+' example lacks '+n.key);
 // a component is only a way of drawing: none is made of blocks, and a page does not use one by name — the blocks go in the page
 await assert.rejects(call('component.create',{id:'kind_overview',data:{title:'Counts of a kind',means:'How many of each.',params:['class','field'],example:{class:'sale',field:'status'},
   blocks:[{title:'By $field',class:'$class',group:['$field'],agg:{n:'count'},sort:'-n',show:'bar',with:{x:'$field',y:'n'}}]},reason:'used often'},out),/A component is a way of drawing one block.*none is made here\. Put the blocks in the page/);
 await assert.rejects(call('component.get',{id:'kind_overview'},out).then(r=>{if(!r)throw new Error('none');}),/none|no component|No component/i);
 await assert.rejects(call('page.create',{id:'kinds',data:{title:'Kinds',audience:'members',blocks:[{use:'kind_overview',with:{class:'sale',field:'region'}},{title:'Rows',class:'sale',fields:['name']}]},reason:'uses it'},out),/blocks\[0\]: a page holds its own blocks — there is no component made of blocks to use\. Put the blocks in the page/);
 await call('page.create',{id:'kinds',data:{title:'Kinds of $class',audience:'members',params:['class','field'],example:{class:'sale',field:'status'},blocks:[{title:'By $field',class:'$class',group:['$field'],agg:{n:'count'},sort:'-n',show:'bar',with:{x:'$field',y:'n'}},{title:'All $class',class:'$class',group:[],agg:{n:'count'},show:'numbers'}]},reason:'one page for every class and field'},out);
 const k=await call('page.show',{id:'kinds',params:{class:'sale',field:'region'}},member);assert.deepEqual(k.blocks.map(b=>[b.title,b.show||'table']),[['By region','bar'],['All sale','numbers']]);assert.deepEqual(k.blocks[0].with,{x:'region',y:'n'});
 await assert.rejects(call('component.create',{id:'bar',data:{title:'Mine',blocks:[{title:'x',class:'sale'}]},reason:'x y z'},out),/already has "bar"/);
 await assert.rejects(call('component.update',{id:'bar',data:{title:'Mine'},reason:'x y z'},out),/one of the platform's components/);
 await assert.rejects(call('component.delete',{id:'bar',reason:'x y z'},out),/used, not deleted/);{const r=await call('component.delete',{where:{kind:'drawn'},reason:'x y z'},out);assert.equal(r.deleted,0);assert.match(r.failed[0].error,/used, not deleted/);}await assert.rejects(call('component.delete',{id:'bar',reason:'x y z'}),/used, not deleted/);assert.equal((await call('component.list',{where:{id:'bar'},fields:['title']},out)).rows.length,1);
 await assert.rejects(call('component.create',{id:'c3',data:{title:'C',blocks:[{title:'x',class:'sale'}]},reason:'x y z'},clerk),/./);
});
test('a file\'s bytes are opened by whoever reads files, and by whoever is shown the file on a page they may open — no one else',async()=>{
 const files=await at('files'),imp=await at('import'),comps=await at('components');files.useFileStore(files.memoryStore());
 const f=await imp.keep(db,clerk,{name:'scan.png',bytes:new Uint8Array([137,80,78,71])}),g=await imp.keep(db,clerk,{name:'secret.pdf',bytes:new Uint8Array([37,80,68,70])});
 await call('class.define',{reason:'things with files',source:'class paper {\n  @layer data\n  name: text\n  scan: text\n}'});
 await call('paper.create',{id:'p1',data:{name:'One',scan:f.id},reason:'for all'});await call('paper.create',{id:'p2',data:{name:'Hers',scan:g.id},readers:['mona'],reason:'hers alone'});
 await call('page.create',{id:'papers',data:{title:'Papers',audience:'members',blocks:[{title:'Scans',class:'paper',fields:['scan','name'],show:'gallery',with:{image:'scan',title:'name'}},{title:'Names',class:'paper',fields:['name','scan']}]},reason:'shows scans'},out);
 // the source layer reads files; a member does not, but is shown this one on the page
 assert.equal((await o.openFile(db,clerk,{id:f.id})).type,'image/png');
 await assert.rejects(o.openFile(db,member,{id:f.id}),/There is no file/);
 const got=await o.openFile(db,member,{id:f.id,page:'papers',block:0});assert.equal(got.name,'scan.png');assert.deepEqual([...got.bytes],[137,80,78,71]);
 // an object only one reader may see: its file opens for her, not for another member
 assert.equal((await o.openFile(db,member,{id:g.id,page:'papers',block:0})).type,'application/pdf');
 await assert.rejects(o.openFile(db,other,{id:g.id,page:'papers',block:0}),/There is no file/);
 // who may read is said for one item of several as well as for all of them
 await call('paper.create',{items:[{id:'p3',data:{name:'Also hers'},readers:['mona']},{id:'p4',data:{name:'Open'}}],reason:'two more'});
 const names=async who=>(await call('page.show',{id:'papers',block:1},who)).blocks[0].rows.map(r=>r.name).sort();
 assert.deepEqual(await names(other),['One','Open']);assert.deepEqual(await names(member),['Also hers','Hers','One','Open']);
 // a block that draws no file shows none, a file no object names is not there, and a page not for the reader opens nothing
 await assert.rejects(o.openFile(db,member,{id:f.id,page:'papers',block:1}),/There is no file/);
 const h=await imp.keep(db,clerk,{name:'other.txt',bytes:new Uint8Array([104,105])});await assert.rejects(o.openFile(db,member,{id:h.id,page:'papers',block:0}),/There is no file/);
 await call('page.create',{id:'desk_scans',data:{title:'Desk scans',audience:'staff',blocks:[{title:'Scans',class:'paper',fields:['scan'],show:'image',with:{src:'scan'}}]},reason:'for staff'},out);
 await assert.rejects(o.openFile(db,member,{id:f.id,page:'desk_scans',block:0}),/There is no file/);assert.equal((await o.openFile(db,out,{id:f.id,page:'desk_scans',block:0})).name,'scan.png');
 // what a file is served as goes by its name, and only to kinds that run nothing
 assert.equal(comps.kindOf('a.html'),'application/octet-stream');assert.equal(comps.kindOf('a.SVG'),'image/svg+xml');assert.equal(comps.kindOf('clip.mp4'),'video/mp4');
});
test('a page is a template: a visit fills in its params, so one page serves every object of a kind — and a list leads to it',async()=>{
 await call('page.create',{id:'drug',data:{title:'Drug $id',audience:'members',params:['id'],example:{id:'d1'},blocks:[{title:'The drug',class:'drug',where:{id:'$id'},fields:['name','ingredient','form'],show:'record'},{title:'Same form',class:'drug',where:{form:'injection'},fields:['name']}]},reason:'one page for every drug'},out);
 const a=await call('page.show',{id:'drug',params:{id:'d2'}},member);assert.equal(a.title,'Drug d2');assert.deepEqual(a.params,{id:'d2'});assert.deepEqual(a.blocks[0].rows,[{name:'Rybelsus',ingredient:'semaglutide',form:'tablet'}]);
 assert.equal((await call('page.show',{id:'drug',params:{id:'d3'}},member)).blocks[0].rows[0].name,'Humira');
 // what only one reader may see stays so, whatever the address says
 assert.equal((await call('page.show',{id:'drug',params:{id:'d4'}},member)).blocks[0].rows.length,1);assert.equal((await call('page.show',{id:'drug',params:{id:'d4'}},other)).blocks[0].rows.length,0);
 await assert.rejects(call('page.show',{id:'drug'},member),/is opened with params: \{"id": …\}.*it lacks id.*For example \{"id":"d1"\}/);
 await assert.rejects(call('page.show',{id:'drug',params:{id:'d1',form:'x'}},member),/it takes no form/);
 await assert.rejects(call('page.show',{id:'drug',params:{id:{gte:''}}},member),/it lacks id/);
 await assert.rejects(call('page.show',{id:'lookup',params:{id:'d1'}},member),/takes no params/);
 // the list of pages says which take params; a list leads to the page, the value clicked filling the param
 const listed=(await call('page.show',{},member)).pages.find(p=>p.id==='drug');assert.deepEqual(listed.params,['id']);assert.deepEqual(listed.example,{id:'d1'});
 await call('page.create',{id:'drugs',data:{title:'Drugs',audience:'members',blocks:[{title:'All',class:'drug',fields:['id','name'],links:{id:{page:'drug',param:'id'}}}]},reason:'leads to each'},out);
 assert.deepEqual((await call('page.show',{id:'drugs'},member)).blocks[0].links,{id:{page:'drug',param:'id'}});
 const bad=(data,re)=>assert.rejects(call('page.create',{id:'badp',data:{title:'B',audience:'members',...data},reason:'wrong'},out),re);
 await bad({blocks:[{title:'x',class:'drug',where:{id:'$id'},fields:['name']}]},/uses \$id, which params does not name/);
 await bad({params:['id'],blocks:[{title:'x',class:'drug',where:{id:'$id'},fields:['name']}]},/gives an example/);
 await bad({params:['kind'],example:{kind:'nothing'},blocks:[{title:'x',class:'$kind',fields:['name']}]},/there is no class "nothing"/);
 await bad({blocks:[{title:'x',class:'drug',fields:['name'],links:{name:{page:'drug',param:'nope'}}}]},/page "drug" takes no "nope"\. It takes: id/);
 await bad({blocks:[{title:'x',class:'drug',fields:['name'],links:{name:{page:'drug'}}}]},/page "drug" takes id: the link says which the value fills/);
 // one page for every class of a kind: the class itself is a param — read, as ever, with the reader's own reach
 await call('page.create',{id:'any',data:{title:'All of $class',audience:'members',params:['class'],example:{class:'drug'},blocks:[{title:'Rows',class:'$class',limit:3}]},reason:'one list page'},out);
 assert.equal((await call('page.show',{id:'any',params:{class:'drug'}},member)).blocks[0].rows.length,3);
 await assert.rejects(call('page.show',{id:'any',params:{class:'note'}},member),/./);
});
test('a reader finds the way on a page as on a site: a row leads to the page of its thing, a column sorts, a filter offers its values',async()=>{
 await call('page.create',{id:'drug_list',data:{title:'Drug list',audience:'members',blocks:[{title:'All',class:'drug',fields:['id','name','form','dose'],sort:'name',filters:['form'],open:{page:'drug',param:'id'}},{title:'By form',class:'drug',group:['form'],agg:{n:'count'}}]},reason:'the list leads to each'},out);
 const p=await call('page.show',{id:'drug_list'},other);assert.deepEqual(p.blocks[0].open,{page:'drug',param:'id'});assert.deepEqual(p.blocks[0].rows.map(r=>r.name),['Humira','Ozempic','Rybelsus']);
 // the reader's own order, by a column that is shown — and by nothing else
 assert.deepEqual((await call('page.show',{id:'drug_list',block:0,sort:'-dose'},other)).blocks[0].rows.map(r=>r.name),['Humira','Rybelsus','Ozempic']);
 assert.deepEqual((await call('page.show',{id:'drug_list',block:1,sort:'-n'},other)).blocks[0].rows[0],{form:'injection',n:2});
 await assert.rejects(call('page.show',{id:'drug_list',block:0,sort:'ingredient'},member),/put in order by a column it shows: id, name, form, dose/);
 // the values a filter may take, with how many — counted as the reader may read (d4 is hers alone)
 assert.deepEqual((await call('page.show',{id:'drug_list',block:0,options:'form'},other)).options,[{value:'injection',n:2},{value:'tablet',n:1}]);
 assert.deepEqual((await call('page.show',{id:'drug_list',block:0,options:'form'},member)).options.find(o=>o.value==='tablet'),{value:'tablet',n:2});
 await assert.rejects(call('page.show',{id:'drug_list',block:0,options:'name'},member),/is not narrowed by "name"/);
 const bad=(open,re,fields=['id','name'])=>assert.rejects(call('page.create',{id:'bado',data:{title:'B',audience:'members',blocks:[{title:'x',class:'drug',fields,open}]},reason:'wrong'},out),re);
 await bad({page:'drug',param:'id'},/fills "id" from "id", which the block does not show/,['name']);
 await bad({page:'drug',param:'nope'},/page "drug" takes no "nope"/);
 await bad({page:'nowhere',param:'id'},/open leads to a page "nowhere" that is not there/);
 await bad({page:'drug'},/open is \{"page"/);
 // a page leads only where its own readers may go
 await call('page.create',{id:'drug_admin',data:{title:'Drug $id, for the desk',audience:'staff',params:['id'],example:{id:'d1'},blocks:[{title:'x',class:'drug',where:{id:'$id'},fields:['name']}]},reason:'for staff'},out);
 await bad({page:'drug_admin',param:'id'},/page "drug_admin" is for staff, and this page is for members: its readers could not open it/);
 await assert.rejects(call('page.create',{id:'bado',data:{title:'B',audience:'members',blocks:[{title:'x',class:'drug',fields:['id'],links:{id:{page:'drug_admin',param:'id'}}}]},reason:'wrong'},out),/its readers could not open it/);
 await assert.rejects(call('page.create',{id:'bado',data:{title:'B',audience:'members',blocks:[{title:'w',text:'See [the desk](page:desk).'}]},reason:'wrong'},out),/page "desk" is for staff/);
});
test('a page and the class it shows lead to one another, and to the other pages of the same things',async()=>{
 const p=await call('page.show',{id:'drug_list'},out);assert.deepEqual(p.classes,[{class:'drug',layer:'data'}]);assert.ok(p.related.length&&p.related.every(r=>r.id!=='drug_list'&&!r.params));
 // a member is not sent to the database's view of a layer she does not read, nor to a page she may not open
 const m=await call('page.show',{id:'drug_list'},member);assert.equal(m.classes,undefined);assert.ok(!(m.related||[]).some(r=>r.id==='drug_admin'));
 const c=await o.describe(db,out,{name:'drug'});assert.ok(c.pages.some(x=>x.id==='drug_list'));assert.deepEqual(c.pages.find(x=>x.id==='drug').params,['id']);
});
test('the title of a page may carry what it shows, and a class names the page of one of its objects',async()=>{
 await call('page.create',{id:'drug_named',data:{title:'{name} · {form}',audience:'members',params:['id'],example:{id:'d1'},blocks:[{title:'It',class:'drug',where:{id:'$id'},fields:['name','form'],show:'record'}]},reason:'named by what it shows'},out);
 assert.equal((await call('page.show',{id:'drug_named',params:{id:'d1'}},member)).title,'Ozempic · injection');
 assert.equal((await call('page.show',{id:'drug_named',params:{id:'nothing'}},member)).title,'·');
 await assert.rejects(call('page.create',{id:'bado',data:{title:'{dose}',audience:'members',blocks:[{title:'x',class:'drug',fields:['name']}]},reason:'wrong'},out),/The title holds \{dose\}.*it shows: name/);
 const c=await o.describe(db,out,{name:'drug'});const pg=c.pages.find(x=>x.id==='drug_named');assert.equal(pg.of,'id');assert.equal(pg.title,'… · …');assert.equal(c.pages.find(x=>x.id==='drug_list').of,undefined);
});

// A component is found by the name people know the chart by, in English and Chinese, not only by the platform's own.
test('the components are found by what people call them',async()=>{
 const comps=await at('components');assert.deepEqual(Object.keys(comps.COMPONENTS).filter(k=>!comps.KNOWN_AS[k]),[]);
 assert.equal((await call('component.list',{where:{kind:'drawn'},limit:200,fields:['title']},out)).rows.length,Object.keys(comps.COMPONENTS).length);assert.deepEqual(Object.keys(comps.KNOWN_AS).filter(k=>!comps.COMPONENTS[k]),[]);
 const W={sankey:'flow',donut:'pie',kpi:'numbers',choropleth:'countries','org chart':'tree',kanban:'board',pivot:'crosstab',sparkline:'sparklines',leaderboard:'ranking','word cloud':'wordcloud',stock:'candlestick',roadmap:'gantt',pdf:'document',metric:'numbers',distribution:'histogram',hierarchy:'tree',dumbbell:'range','80 20':'pareto',timetable:'week','qr code':'qr',barcode:'barcode',invoice:'invoice','star rating':'stars',marimekko:'marimekko',retention:'cohort','bump chart':'bump',isotype:'pictogram','small multiples':'multiples',memo:'letter',diploma:'certificate','business card':'vcard','release notes':'changelog','colour picker':'swatch','range slider':'between','multi select':'choose','timesheet':'duration','postcode':'address','floor plan':'marks','drag and drop':'buckets','add another':'repeater','constant sum':'allot','扫码录入':'scan','多选日期':'dates','标注图片':'annotate',pricing:'plans','术语表':'glossary','名片':'vcard','更新日志':'changelog','菜谱':'recipe','证书':'certificate','留存':'cohort','二维码':'qr','条形码':'barcode','课程表':'week','组织架构图':'orgchart','发票':'invoice','聊天记录':'thread',
  '漏斗':'funnel','饼图':'pie','看板':'board','地图':'map','折线':'line','热力图':'heatmap','排行':'ranking','甘特':'gantt','词云':'wordcloud','透视表':'crosstab','K线':'candlestick','桑基':'flow','雷达':'radar','瀑布':'waterfall','仪表盘':'gauge','指标':'numbers'};
 const miss=[];for(const [q,want] of Object.entries(W)){const r=await call('component.list',{q,limit:8,fields:['title']},out);if(!r.rows.some(x=>x.id===want))miss.push(q+' → '+want+' (got '+r.rows.map(x=>x.id).join(', ')+')');}
 assert.deepEqual(miss,[]);
});
