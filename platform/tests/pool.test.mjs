import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Models on machines of one's own (pool.ts): a model resource whose where is "pool" is asked through a queue its
// workers pull from. Here a worker is played by the test, speaking the workers' two calls.
const {at}=scratch('pool-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),pool=await at('pool'),models=await at('models');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin');const call=(t,a)=>o.callTool(db,boss,t,a);

test('a pool model with no worker checking in is passed over at once; a worker that pulls is asked and answers',async()=>{
 await assert.rejects(()=>call('resource.create',{id:'bad',data:{kind:'model',where:'somewhere',settings:{model:'m'},serves:['think']},reason:'wrong'}),/address of its API.*or "pool"/);
 await assert.rejects(()=>call('resource.create',{id:'bad',data:{kind:'model',where:'pool',settings:{model:'small',extra:3},serves:['think']},reason:'wrong'}),/settings\.extra is an object/);
 await call('resource.create',{id:'ours',data:{kind:'model',status:'on',where:'pool',settings:{model:'small',extra:{chat_template_kwargs:{enable_thinking:false}}},serves:['think','embed']},reason:'our own GPU'});
 await assert.rejects(()=>models.think(db,'user:amy',[{role:'user',content:'hi'}]),/ours — no worker of the pool is checking in for "small"/);
 // a worker checks in (a heartbeat), then pulls
 assert.deepEqual(await pool.claim(db,{worker:'gpu-1',models:['small'],max:0},()=>false),{jobs:[]});
 const asked=models.think(db,'user:amy',[{role:'user',content:'hi'}]);
 const got=await pool.claim(db,{worker:'gpu-1',models:['small'],max:4,info:{slots:4}},()=>false);
 assert.equal(got.jobs.length,1);assert.deepEqual([got.jobs[0].model,got.jobs[0].path,got.jobs[0].body.messages[0].content,got.jobs[0].body.chat_template_kwargs],['small','/chat/completions','hi',{enable_thinking:false}]);
 assert.deepEqual(await pool.result(db,{worker:'someone-else',id:got.jobs[0].id,ok:true,response:{}}),{saved:false},'only the worker that took it answers it');
 assert.deepEqual(await pool.result(db,{worker:'gpu-1',id:got.jobs[0].id,ok:true,response:{choices:[{message:{content:'hello'}}],usage:{prompt_tokens:3,completion_tokens:1}}}),{saved:true});
 assert.deepEqual(await asked,{text:'hello',model:'ours'});
 // a path beyond chat goes only to a worker that says it serves it
 await assert.rejects(()=>models.embed(db,boss,{texts:['a']}),/no worker of the pool is checking in/);
 await pool.claim(db,{worker:'gpu-2',models:['small'],max:0,info:{paths:['/embeddings']}},()=>false);
 const e=models.embed(db,boss,{texts:['a']});
 assert.deepEqual((await pool.claim(db,{worker:'gpu-1',models:['small'],max:4},()=>true)).jobs,[],'not given to the worker that serves chat only');
 const j=(await pool.claim(db,{worker:'gpu-2',models:['small'],max:4,info:{paths:['/embeddings']}},()=>false)).jobs[0];assert.equal(j.path,'/embeddings');
 await pool.result(db,{worker:'gpu-2',id:j.id,ok:true,response:{data:[{embedding:[1,0]}],usage:{prompt_tokens:1}}});assert.deepEqual((await e).vectors,[[1,0]]);
 // a worker that fails says why
 const f=models.think(db,'user:amy',[{role:'user',content:'again'}]);const fj=(await pool.claim(db,{worker:'gpu-1',models:['small'],max:1},()=>false)).jobs[0];
 await pool.result(db,{worker:'gpu-1',id:fj.id,ok:false,error:'out of memory'});await assert.rejects(()=>f,/its worker said: out of memory/);
 assert.deepEqual((await pool.workers(db)).map(w=>[w.id,w.alive]).sort(),[['gpu-1',true],['gpu-2',true]]);
});
test('the workers show the pool\'s token, compared whole',()=>{
 delete process.env.PLATFORM_POOL_TOKEN;assert.equal(pool.authorized('Bearer anything'),false);
 process.env.PLATFORM_POOL_TOKEN='made-up-pool-token';assert.equal(pool.authorized('Bearer made-up-pool-token'),true);assert.equal(pool.authorized('Bearer made-up-pool-tokeN'),false);assert.equal(pool.authorized(undefined),false);
});
