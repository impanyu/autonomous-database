import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {scratch} from './_emit.mjs';
// The front page's box (route.ts), against stand-in models: the nearest pages are found, the router names one of them
// or none, and when none a page is asked for from the presentation layer. A fixed flow with a model as one step — not an agent.
const {at}=scratch('route-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),{route}=await at('route');
const db=await openDb({memory:true});
const seen=[];let says=[];
// the stand-in gives vectors by which of three words a text holds, and answers a choice with what the test queued
const vector=t=>['cit','drug','user'].map(w=>String(t).toLowerCase().includes(w)?1:0.01);
const server=createServer((req,res)=>{let b='';req.on('data',d=>b+=d);req.on('end',()=>{const body=JSON.parse(b||'{}');seen.push({path:req.url,body});res.writeHead(200,{'content-type':'application/json'});
  if(req.url.endsWith('/embeddings'))return res.end(JSON.stringify({data:body.input.map(t=>({embedding:vector(t)})),usage:{prompt_tokens:10}}));
  res.end(JSON.stringify({choices:[{message:{content:says.shift()??'{"page":null}'}}],usage:{prompt_tokens:300,completion_tokens:10}}));});});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
test.after(async()=>{server.close();await db.close();});
const boss=layers.callerFor('work','user:admin');const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'};const call=(c,t,a)=>o.callTool(db,c,t,a);
await call(boss,'class.define',{reason:'cities',source:'class city {\n  @layer data\n  name: text, required, searchable\n  population: number\n}'});
await call(boss,'class.define',{reason:'drugs',source:'class drug {\n  @layer data\n  name: text, required, searchable\n}'});
await call(boss,'city.create',{items:[{id:'lincoln',data:{name:'Lincoln',population:291082}},{id:'omaha',data:{name:'Omaha',population:486051}}],reason:'cities'});
await call(boss,'page.create',{id:'cities',data:{title:'Cities',means:'Every city and its people.',audience:'members',blocks:[{title:'Find a city',class:'city',fields:['name','population'],search:true,sort:'name',limit:50}]},reason:'for members'});
await call(boss,'page.create',{id:'drugs',data:{title:'Drug lookup',means:'Find a drug by its name.',audience:'members',blocks:[{title:'By name',class:'drug',fields:['name'],limit:50}]},reason:'for members'});
await call(boss,'page.create',{id:'inside',data:{title:'Inside',means:'The users of this place.',audience:'administrators',blocks:[{title:'Users',class:'user',fields:['name','role'],limit:50}]},reason:'for administrators'});

test('with no model: a page named exactly so is opened, and otherwise the nearest by words are offered',async()=>{
 await assert.rejects(()=>route(db,amy,{q:' '}),/Say where to/);
 const r=await route(db,amy,{q:'cities'});assert.deepEqual(r.page,{id:'cities',title:'Cities',means:'Every city and its people.'});
 const n=await route(db,amy,{q:'where do people live'});assert.deepEqual([n.page,n.preparing,n.routed,n.candidates[0].id,n.candidates.map(c=>c.id).includes('inside')],[null,false,false,'cities',false]);
 assert.equal(seen.length,0);
});
test('the router is shown the nearest pages the reader may open and names one: it is opened, searched where that helps',async()=>{
 await call(boss,'resource.create',{id:'light',data:{kind:'model',status:'on',where:base,settings:{model:'stand-in'},serves:['extract','embed']},reason:'a light model to route and embed with'});
 says=['{"page":"cities","q":"Omaha"}'];
 const r=await route(db,amy,{q:'how many people in the city of Omaha'});
 assert.deepEqual([r.page.id,r.block,r.search,r.candidates[0].id,r.model],['cities',0,'Omaha','cities','light']);
 const asked=seen.at(-1).body.messages;assert.match(asked[0].content,/router of a data platform/);assert.match(asked[1].content,/- cities: Cities — Every city and its people\. Parts: Find a city \(city\) \(searchable\)/);
 assert.ok(!asked[1].content.includes('- inside:'),'a page the reader may not open is not shown to the router');assert.match(asked[1].content,/The reader typed:\nhow many people in the city of Omaha$/);
 // the pages' vectors are kept: the next question embeds only itself
 const before=seen.filter(s=>s.path.endsWith('/embeddings')).length;says=['{"page":"drugs","q":"aspirin"}'];
 const d=await route(db,amy,{q:'a drug called aspirin'});assert.deepEqual([d.page.id,d.search,d.candidates[0].id],['drugs',undefined,'drugs'],'a page with no searchable part is opened as it is');
 const embeds=seen.filter(s=>s.path.endsWith('/embeddings')).slice(before);assert.deepEqual(embeds.map(e=>e.body.input.length),[1]);
 // an administrator's pages are theirs to be routed to
 says=['{"page":"inside"}'];assert.equal((await route(db,boss,{q:'the users here'})).page.id,'inside');
 // a page the router makes up is no page
 says=['{"page":"secrets"}'];assert.equal((await route(db,amy,{q:'the users here'})).page,null);
});
test('with no model for meaning, the router is shown more pages, each more briefly — a question in other words still finds its page',async()=>{
 await call(boss,'resource.update',{id:'light',data:{serves:['extract']},reason:'no vectors for a while'});
 for(let i=0;i<14;i++)await call(boss,'page.create',{id:'filler'+i,data:{title:'Filler '+i,means:'Something else.',audience:'members',blocks:[{title:'Drugs',class:'drug',fields:['name'],limit:5}]},reason:'more pages than ten'});
 says=['{"page":"cities"}'];const r=await route(db,amy,{q:'城市人口'});assert.equal(r.page.id,'cities');
 const shown=seen.at(-1).body.messages[1].content;assert.match(shown,/- cities: Cities — Every city and its people\. \(searchable\)/);assert.equal((shown.match(/^- /gm)||[]).length-(shown.match(/\(ready-made\)$/gm)||[]).length,16);assert.match(shown,/^- city_top: .*\(ready-made\)$/m);
 for(let i=0;i<14;i++)await call(boss,'page.delete',{id:'filler'+i,reason:'done'});
 await call(boss,'resource.update',{id:'light',data:{serves:['extract','embed']},reason:'vectors again'});
});
test('when the router names none, the presentation layer is asked for the page — once — and the reader is told it is being prepared',async()=>{
 says=['{"page":null}'];const off=await route(db,amy,{q:'rainfall by month'});assert.deepEqual([off.page,off.preparing],[null,false]);assert.match(off.why,/no agent is at work/);
 process.env.PLATFORM_AGENTS='on';says=['{"page":null}'];
 const r=await route(db,amy,{q:'rainfall by month'});assert.deepEqual([r.page,r.preparing,r.why],[null,true,undefined]);assert.ok(r.candidates.length>=1);
 assert.equal((await db.query(`select count(*)::int n from work_tasks where target like '%rainfall-by-month'`)).rows[0].n,1);
 says=['{"page":null}'];const again=await route(db,amy,{q:'rainfall by month'});assert.deepEqual([again.preparing,/already/.test(again.why)],[false,true]);
 delete process.env.PLATFORM_AGENTS;
});

test('a page the library could make at once stands beside those that are here: named by the router it is made on the spot and opened; a tile of one makes it too',async()=>{
 says=['{"page":"city_top"}'];const before=(await call(amy,'page.show',{})).pages.map(p=>p.id);assert.ok(!before.includes('city_top'));
 const r=await route(db,amy,{q:'which cities are the largest'});assert.deepEqual([r.page.id,r.made,r.page.ready],['city_top',true,undefined]);
 const page=await call(amy,'page.show',{id:'city_top'});assert.ok(page.blocks.length>0);
 const made=await call(boss,'page.get',{id:'city_top'});assert.equal(made.audience,'members');
 // made once: it is now a page like any other, named by the router as one that is here
 says=['{"page":"city_top"}'];const again=await route(db,amy,{q:'which cities are the largest'});assert.deepEqual([again.page.id,again.made],['city_top',undefined]);
 const t=await route(db,amy,{make:'city_spread'});assert.deepEqual([t.page.id,t.made],['city_spread',true]);assert.ok((await call(amy,'page.show',{id:'city_spread'})).blocks.length>0);
 await assert.rejects(route(db,amy,{make:'inside'}),/could not be made/);await assert.rejects(route(db,amy,{make:'nothing_such'}),/could not be made/);
});

test('an address typed into the box is kept on the page that keeps addresses — made on the spot when it is not here — and the page of that one address is opened',async()=>{
 await call(boss,'class.define',{reason:'to read',source:'class reading {\n  @layer data\n  @entries members\n  url: text, required, indexed\n  title: text, searchable\n  summary: text, searchable\n  my_note: text\n}'});
 const r=await route(db,amy,{q:'https://example.org/a-long-read'});assert.deepEqual([r.page.id,r.kept,Object.keys(r.params)],['reading_clip_one',true,['id']]);
 const kept=await call(boss,'reading.get',{id:r.params.id});assert.equal(kept.url,'https://example.org/a-long-read');
 const one=await call(amy,'page.show',{id:'reading_clip_one',params:r.params});assert.ok(one.blocks.some(b=>(b.rows||[]).some(x=>x.url==='https://example.org/a-long-read')));
 // the list it is in leads to it
 const list=await call(amy,'page.show',{id:'reading_clip'});assert.deepEqual([list.blocks[1].open,list.blocks[1].rows.length],[{page:'reading_clip_one',param:'id'},1]);
});
