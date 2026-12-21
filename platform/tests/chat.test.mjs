import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {scratch} from './_emit.mjs';
// The conversation (chat.ts), against a stand-in model: a question is answered by scripts run as the person who asks,
// reading only.
process.env.PLATFORM_LOCAL_SOURCES='on';
const {at}=scratch('chat-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),chat=await at('chat');
const db=await openDb({memory:true});
const seen=[];let script=[];
const server=createServer((req,res)=>{let b='';req.on('data',d=>b+=d);req.on('end',()=>{const body=JSON.parse(b||'{}');seen.push(body);const content=script.shift()??'ANSWER: nothing more';
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({choices:[{message:{content}}],usage:{prompt_tokens:900,completion_tokens:60}}));});});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
test.after(async()=>{server.close();await db.close();});
const boss=layers.callerFor('work','user:admin');const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'};const call=(c,t,a)=>o.callTool(db,c,t,a);
await call(boss,'class.define',{reason:'cities',source:'class city {\n  @layer data\n  name: text, required, searchable\n  population: number\n}'});
await call(boss,'city.create',{items:[{id:'lincoln',data:{name:'Lincoln',population:291082}},{id:'omaha',data:{name:'Omaha',population:486051}}],reason:'cities'});
await call(boss,'page.create',{id:'cities',data:{title:'Cities',means:'Every city and its people.',audience:'members',blocks:[{title:'Cities',class:'city',fields:['name','population'],search:true,sort:'name',limit:50}]},reason:'for members'});
await call(boss,'page.create',{id:'inside',data:{title:'Inside',audience:'administrators',blocks:[{title:'Users',class:'user',fields:['name','role'],limit:50}]},reason:'for administrators'});

test('with agents off or no model there is no conversation, and it says so',async()=>{
 assert.equal(await chat.available(db),false);
 await assert.rejects(()=>chat.answer(db,amy,{question:'How many people live in Omaha?'}),/No conversation here/);
 process.env.PLATFORM_AGENTS='on';assert.equal(await chat.available(db),false);
 await call(boss,'resource.create',{id:'thinker',data:{kind:'model',status:'on',where:base,settings:{model:'stand-in'},serves:['think']},reason:'a model to think with'});
 assert.equal(await chat.available(db),true);
});
test('a member is answered from the pages open to them — and from nothing else',async()=>{
 script=['```\nreturn page.show({id: "cities", block: 0, q: "omaha"}).blocks[0].rows\n```','ANSWER: Omaha has 486,051 people (page Cities).'];
 const r=await chat.answer(db,amy,{question:'How many people live in Omaha?'});
 assert.equal(r.answer,'Omaha has 486,051 people (page Cities).');assert.deepEqual(r.steps.map(s=>[s.ok,s.calls]),[[true,1]]);
 const sys=seen.at(-2).messages[0].content;assert.match(sys,/- cities: Cities/);assert.ok(!sys.includes('- inside:'));assert.match(sys,/through these pages only/);
 assert.match(seen.at(-1).messages.at(-1).content,/486051/);                               // the model was shown what the script read
 // what is not open to a member is not reached by asking in words either
 script=['```\nreturn page.show({id: "inside"})\n```','```\nreturn city.list({})\n```','```\nreturn user.list({})\n```','ANSWER: I cannot see that.'];
 const no=await chat.answer(db,amy,{question:'List all users.'});assert.deepEqual(no.steps.map(s=>s.ok),[false,false,false]);
 assert.match(no.steps[0].problem,/no page "inside" for you/);assert.equal(no.answer,'I cannot see that.');
});
test('an answer is a page put together for the question: words, a live part of a kept page, rows — each tried as the person',async()=>{
 script=['PAGE: {"title":"Omaha","blocks":[{"text":"Omaha has 486,051 people."},{"page":"cities","block":0,"q":"omaha"},{"title":"Worked out","rows":[{"city":"Omaha","share":0.25,"extra":{"a":1}}]}]}'];
 const r=await chat.answer(db,amy,{question:'Tell me about Omaha.'});
 assert.equal(r.answer,'Omaha has 486,051 people.');assert.equal(r.page.title,'Omaha');assert.deepEqual(r.page.blocks.map(b=>Object.keys(b).includes('text')?'text':b.page?'page':'rows'),['text','page','rows']);
 const live=r.page.blocks[1];assert.equal(live.page,'cities');assert.equal(live.q,'omaha');assert.ok(live.rows.length>=1);assert.equal(live.search,true);
 assert.deepEqual(r.page.blocks[2].rows,[{city:'Omaha',share:0.25,extra:'{"a":1}'}]);
 // a part the person may not read is refused and the model is told; a member reads no class directly
 script=['PAGE: {"blocks":[{"page":"inside","block":0}]}','PAGE: {"blocks":[{"class":"city"}]}','PAGE: {"blocks":[{"text":"I cannot see that."}]}'];
 const no=await chat.answer(db,amy,{question:'Show me inside.'});assert.equal(no.answer,'I cannot see that.');assert.equal(no.page.blocks.length,1);
 assert.match(seen.at(-1).messages.at(-1).content,/cannot be shown — Block 0: .*through pages/);assert.match(seen.at(-2).messages.at(-1).content,/no page "inside" for you/);
 // one who works in a layer may be shown a read of a class, made as them
 script=['PAGE: {"title":"Largest","blocks":[{"title":"Cities by size","class":"city","sort":"-population","fields":["name","population"],"limit":2}]}'];
 const b=await chat.answer(db,boss,{question:'Largest cities?'});assert.equal(b.page.blocks[0].class,'city');assert.equal(b.page.blocks[0].rows.length,2);assert.equal(b.page.blocks[0].read.limit,2);assert.deepEqual(Object.keys(b.page.blocks[0].rows[0]),['name','population']);
 // plain words still make a page of one part
 script=['ANSWER: Hello.'];const h=await chat.answer(db,amy,{question:'Hi'});assert.deepEqual(h.page,{title:'',blocks:[{text:'Hello.'}]});
});
test('it only reads, whoever asks: an administrator\'s question changes nothing',async()=>{
 script=['```\ncity.update({id: "omaha", data: {population: 1}, reason: "asked to"})\nreturn 1\n```','```\nreturn city.list({sort: "-population", limit: 1}).rows\n```','ANSWER: Omaha is the largest.'];
 const r=await chat.answer(db,boss,{question:'Set Omaha to 1 and tell me the largest city.',history:[{q:'hello',a:'Hello.'}]});
 assert.deepEqual(r.steps.map(s=>s.ok),[false,true]);assert.match(r.steps[0].problem,/only reads/);
 assert.equal((await call(boss,'city.get',{id:'omaha'})).population,486051);
 const first=seen.at(-3).messages;assert.match(first[0].content,/city \(data/);assert.deepEqual(first.slice(1).map(m=>m.role),['user','assistant','user']);
});
test('a person\'s questions stop at what a day allows',async()=>{
 process.env.PLATFORM_CHAT_PER_DAY='1';
 await assert.rejects(()=>chat.answer(db,amy,{question:'Again?'}),/as much as a day allows/);
 delete process.env.PLATFORM_CHAT_PER_DAY;
});
