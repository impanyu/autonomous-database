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
