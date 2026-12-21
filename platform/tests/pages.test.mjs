import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Pages (objects.ts): what the way out shows people. One class; audience says who may open it; a block is a fixed read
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

test('the way out makes a page; who may open it is its audience; a reader searches and narrows only where a block allows',async()=>{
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
test('a page is checked when it is saved; a page for staff or members shows nothing administrative, and only the way out makes one',async()=>{
 await assert.rejects(page('bad1',{title:'x',audience:'members',blocks:[{title:'Tasks',class:'task'}]}),/"task" is of the work layer\. A page for members shows classes of the data layer and of the way out/);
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
test('a block is drawn as the page says — a chart, numbers, words — and a value may lead on to another page',async()=>{
 await call('page.create',{id:'forms',data:{title:'Forms',audience:'members',blocks:[
   {title:'About',text:'# Drugs by form\nHow many of each. See [the lookup](page:lookup).'},
   {title:'By form',class:'drug',group:['form'],agg:{n:'count'},show:'chart',chart:{type:'bar',x:'form',y:'n'},links:{form:{page:'lookup',filter:'form'}}},
   {title:'In all',class:'drug',group:[],agg:{drugs:'count'},show:'numbers'}]},reason:'an overview'},out).catch(async e=>{throw e;});
 const p=await call('page.show',{id:'forms'},member);
 assert.deepEqual(p.blocks.map(b=>[b.block,b.show||(b.text!==undefined?'words':'table')]),[[0,'words'],[1,'chart'],[2,'numbers']]);
 assert.match(p.blocks[0].text,/page:lookup/);assert.deepEqual(p.blocks[1].chart,{type:'bar',x:'form',y:'n'});assert.deepEqual(p.blocks[1].links,{form:{page:'lookup',filter:'form'}});assert.ok(p.blocks[1].rows.length>=2);
 await assert.rejects(call('page.show',{id:'forms',block:0,q:'x'},member),/is words: it is not searched/);
 const bad=(blocks,re)=>assert.rejects(call('page.create',{id:'bad',data:{title:'Bad',audience:'members',blocks},reason:'wrong'},out),re);
 await bad([{title:'c',class:'drug',group:['form'],agg:{n:'count'},show:'chart',chart:{type:'pie',x:'form',y:'n'}}],/"type": "bar" or "line"/);
 await bad([{title:'c',class:'drug',group:['form'],agg:{n:'count'},show:'chart',chart:{type:'bar',x:'form',y:'dose'}}],/draws "dose", which the block does not read\. It reads: form, n/);
 await bad([{title:'c',class:'drug',fields:['name'],show:'slides'}],/show is one of table, chart, numbers, text/);
 await bad([{title:'w',text:'See [x](page:nowhere).'}],/link to a page "nowhere" that is not there/);
 await bad([{title:'c',class:'drug',fields:['name','form'],links:{form:{page:'lookup',filter:'dose'}}}],/page "lookup" is not narrowed by "dose"/);
 await bad([{title:'c',class:'drug',fields:['name'],links:{name:{page:'gone'}}}],/leads to a page "gone" that is not there/);
 await bad([{title:'w',text:'words',class:'drug'}],/text is for a block of words alone/);
 // a report kept as an object is shown as words
 await call('class.define',{reason:'reports',source:'class report {\n  @layer data\n  body: text\n}'});await call('report.create',{id:'r1',data:{body:'# Findings\nTwo forms.'},reason:'written by the refinery'});
 await call('page.create',{id:'findings',data:{title:'Findings',audience:'members',blocks:[{title:'Report',class:'report',where:{id:'r1'},fields:['body'],show:'text'}]},reason:'the report'},out);
 const f=await call('page.show',{id:'findings'},member);assert.equal(f.blocks[0].show,'text');assert.deepEqual(f.blocks[0].rows,[{body:'# Findings\nTwo forms.'}]);
});
