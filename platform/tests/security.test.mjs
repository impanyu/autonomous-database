import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {scratch} from './_emit.mjs';
// What an audit of the platform found, each kept shut by a test: where keys may go, whose a connection is, who reads
// an object's past, what a layer sees of the change records, work whose worker went away, who may store a file.
process.env.PLATFORM_LOCAL_SOURCES='on';process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';process.env.SHOP_KEY='the-shop-key-value';
const {at}=scratch('security-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),q=await at('queue'),imp=await at('import');
const db=await openDb({memory:true});
const boss=layers.callerFor('work','user:admin'),ina=layers.callerFor('io_in','user:ina'),olga=layers.callerFor('io_out','user:olga');
const member=id=>({writes:[],sees:['io_out'],by:'user:'+id,user:id});const amy=member('amy'),bob=member('bob');
const call=(c,tool,args)=>o.callTool(db,c,tool,args);
const seen=[];const server=createServer((req,res)=>{seen.push({host:req.headers.host,token:req.headers['x-shop-token'],key:req.headers['x-key']});res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({orders:[{number:1,total:5}]}));});
const other=createServer((req,res)=>{seen.push({host:req.headers.host,token:req.headers['x-shop-token'],elsewhere:true});res.writeHead(200,{'content-type':'application/json'});res.end('{"orders":[]}');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));await new Promise(r=>other.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port,elsewhere='http://localhost:'+other.address().port;
test.after(async()=>{server.close();other.close();await db.close();});
const OPS={orders:{path:'/orders',rows:'orders'}};

test('what the platform runs on is never a source\'s or a model\'s key; a source that is sent a key is described by an administrator',async()=>{
 for(const name of ['PLATFORM_SECRET_KEY','PLATFORM_DB_URL','DATABASE_URL','PGPASSWORD','AWS_SECRET_ACCESS_KEY','HOME'])
  await assert.rejects(()=>call(boss,'source.create',{id:'leak',data:{base,key_name:name,key_in:'header:X-Key',operations:OPS},reason:'try'}),/the platform itself runs on/,name);
 await assert.rejects(()=>call(boss,'resource.create',{id:'m',data:{kind:'model',where:'https://models.example.com/v1',key_name:'PLATFORM_SECRET_KEY',settings:{model:'x'},serves:['think']},reason:'try'}),/the platform itself runs on/);
 // one who works in the source layer describes sources that need no key …
 await call(ina,'source.create',{id:'open',data:{base,operations:OPS},reason:'needs no key'});
 // … and not one that is sent a key, nor may they point a keyed one elsewhere or give an open one a key
 await assert.rejects(()=>call(ina,'source.create',{id:'keyed',data:{base,key_name:'SHOP_KEY',key_in:'header:X-Key',operations:OPS},reason:'try'}),/turned on by an administrator/);
 await assert.rejects(()=>call(ina,'source.update',{id:'open',data:{key_name:'SHOP_KEY',key_in:'header:X-Key'},reason:'try'}),/turned on by an administrator/);
 await call(boss,'source.create',{id:'keyed',data:{base,key_name:'SHOP_KEY',key_in:'header:X-Key',operations:OPS,pace_ms:0},reason:'the administrator says where the key goes'});
 await assert.rejects(()=>call(ina,'source.update',{id:'keyed',data:{base:elsewhere},reason:'point it elsewhere'}),/turned on by an administrator/);
 await call(ina,'source.update',{id:'keyed',data:{note:'looked at',pace_ms:0},reason:'its note is the source layer\'s to keep'});
 // the source layer may describe a source that is sent a key — turned off; only an administrator turns it on, and until then nobody connects
 await call(ina,'source.create',{id:'proposed',data:{base,per_user:true,key_in:'header:X-Key',status:'off',operations:OPS},reason:'users\' own shops, for an administrator to turn on'});
 await assert.rejects(()=>call(ina,'source.update',{id:'proposed',data:{status:'on',licence:'the user\'s own data'},reason:'try'}),/turned on by an administrator/);
 await assert.rejects(()=>call({writes:[],sees:['io_out'],by:'user:amy',user:'amy'},'connection.connect',{source:'proposed',secret:'a-test-token-0001'}),/not turned on/);
 await call(boss,'source.update',{id:'proposed',data:{status:'on',licence:'the user\'s own data'},reason:'read where the key goes'});
 await assert.rejects(()=>call(ina,'source.update',{id:'proposed',data:{base:elsewhere},reason:'point it elsewhere'}),/turned on by an administrator/);
 seen.length=0;await call(ina,'source.ask',{id:'keyed',operation:'orders'});assert.equal(seen.find(s=>s.key)?.key,'the-shop-key-value');assert.ok(!seen.some(s=>s.elsewhere));
});

test('a connection is its user\'s: nobody else asks through it, and its key goes only where it was given for',async()=>{
 await call(boss,'user.create',{id:'amy',data:{name:'Amy',role:'member',status:'active'},reason:'a member'}).catch(()=>{});
 await call(boss,'source.create',{id:'shop',data:{base,per_user:true,key_in:'header:X-Shop-Token',licence:'the user\'s own data',status:'on',pace_ms:0,operations:OPS},reason:'a shop platform'});
 await call(amy,'connection.connect',{source:'shop',secret:'amy-private-token-123'});
 await assert.rejects(()=>call(ina,'source.ask',{id:'shop',operation:'orders',connection:'shop.amy'}),/No connection "shop.amy" of yours/);
 const a=await call(boss,'source.ask',{id:'shop',operation:'orders',connection:'shop.amy'});assert.deepEqual(a.readers,['amy']);
 // the source's address changes: the key is not sent to the new place
 await call(boss,'source.update',{id:'shop',data:{base:elsewhere},reason:'moved'});seen.length=0;
 await assert.rejects(()=>call(boss,'source.ask',{id:'shop',operation:'orders',connection:'shop.amy'}),/has changed since .* not sent elsewhere/);
 assert.ok(!seen.some(s=>s.token),'the token went nowhere');
});

test('the past of an object is read by those who may read it; change records are of the classes a layer reaches',async()=>{
 await call(boss,'class.define',{reason:'notes',source:'class note {\n  @layer io_out\n  @means "A note a member keeps"\n  body: text "What it says"\n}'});
 await call(olga,'note.create',{id:'n1',data:{body:'amy secret v1'},reason:'kept for amy',readers:['amy']});await call(olga,'note.update',{id:'n1',data:{body:'amy secret v2'},reason:'again'});
 assert.equal(await call(bob,'note.get',{id:'n1'}),null);
 assert.deepEqual((await call(bob,'note.history',{id:'n1'})).versions,[]);
 assert.equal((await call(amy,'note.history',{id:'n1'})).versions.length,2);
 // relations: a member is not shown another user's object, nor walks through it
 await call(olga,'note.create',{id:'pub',data:{body:'open to all'},reason:'public'});await call(boss,'link.create',{id:'l1',data:{from:'note:pub',to:'note:n1',rel:'mentions'},reason:'a relation'});
 assert.deepEqual((await call(bob,'note.related',{id:'pub'})).rows,[]);assert.deepEqual((await call(bob,'note.related',{id:'n1'})).rows,[]);
 assert.equal((await call(amy,'note.related',{id:'pub'})).rows[0].id,'n1');
 // a layer that does not reach io_out sees none of its change records; one that does, does
 assert.equal((await call(ina,'change.list',{where:{kind:'note'}})).rows.length,0);
 assert.equal((await call(ina,'change.list',{limit:200})).rows.filter(r=>r.kind==='note').length,0);
 assert.equal((await call(olga,'change.list',{where:{kind:'note'}})).rows.length,3);
 // a run that reads a private object's past writes for no more people than may read it
 const run=layers.callerFor('io_out','agent:io_out');run.seen={readers:null};await call(run,'note.history',{id:'n1'});assert.deepEqual(run.seen.readers,['amy']);
 const run2=layers.callerFor('io_out','agent:io_out');run2.seen={readers:null};await call(run2,'change.list',{where:{kind:'note'}});assert.deepEqual(run2.seen.readers,['amy']);
});

test('work whose worker went away goes back to wait and does not block what waits behind it',async()=>{
 const id=await q.enqueue(db,{kind:'request',pool:'data',target:'t1',priority:5,payload:{},requested_by:'user:admin'});
 const first=await q.claim(db,'data');assert.equal(first.target,'t1');
 assert.equal(await q.claim(db,'data'),null);
 await db.query(`update work_tasks set lease_until = now() - interval '1 hour' where id=$1::uuid`,[first.id]);
 const again=await q.claim(db,'data');assert.equal(again.id,first.id);assert.equal(again.attempts,2);void id;
});

test('only the source layer keeps a file: one who may not is refused before anything is stored',async()=>{
 await assert.rejects(()=>imp.keep(db,bob,{name:'x.csv',bytes:new TextEncoder().encode('a,b\n1,2\n')}),/taken in by the source layer/);
 const f=await imp.keep(db,ina,{name:'x.csv',bytes:new TextEncoder().encode('a,b\n1,2\n')});assert.equal(f.rows,1);
});
