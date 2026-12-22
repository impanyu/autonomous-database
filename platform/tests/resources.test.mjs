import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The resources (resources.ts): what the platform runs on, as objects an administrator sees and decides about.
const {at}=scratch('resources-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),res=await at('resources'),files=await at('files'),{installed}=await at('application');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana');
const call=(c,tool,args)=>o.callTool(db,c,tool,args);

test('the platform writes down what it actually runs on; reading it again changes nothing that did not change',async()=>{
 const first=await res.check(db);assert.equal(first.checked,2);assert.deepEqual(first.changed.sort(),['database','files']);assert.deepEqual(first.unreachable,[]);
 const d=await call(boss,'resource.get',{id:'database'});
 assert.equal(d.kind,'database');assert.match(d.provider,/PostgreSQL/);assert.equal(d.status,'on');assert.ok(d.can.includes('relational'));assert.equal(d.reading.reachable,true);assert.equal(typeof d.reading.used.objects,'number');
 const f=await call(boss,'resource.get',{id:'files'});assert.equal(f.kind,'files');assert.match(f.where,/in memory/);assert.deepEqual(f.reading.used,{files:0,bytes:0});
 const again=await res.check(db);assert.deepEqual(again.changed.filter(x=>x==='files'),[]);            // the same reading is not a new version
 assert.equal((await call(boss,'resource.get',{id:'files'})).version,f.version);
 // a file arrives: the next reading says so
 await (await files.fileStore()).put(new TextEncoder().encode('id,name\n1,Bolt\n'));
 assert.deepEqual((await call(boss,'resource.check',{id:'files'})).changed,['files']);assert.equal((await call(boss,'resource.get',{id:'files'})).reading.used.files,1);
});
test('an address is written down without the name and password in it',()=>{
 assert.equal(res.placeOf('postgres://someone:hidden@db.example.org:5432/main'),'db.example.org:5432/main');assert.equal(res.placeOf(undefined),'given by the application');
});
test('an administrator decides; what is decided is kept, checked, and never a secret',async()=>{
 await call(boss,'resource.update',{id:'files',data:{limit:{bytes:5e10},note:'the attached disk'},reason:'set a ceiling'});
 await res.check(db);const f=await call(boss,'resource.get',{id:'files'});assert.deepEqual(f.limit,{bytes:5e10});assert.equal(f.note,'the attached disk');
 // every layer reads it, only the manager writes it
 assert.equal((await call(dana,'resource.get',{id:'database'})).kind,'database');
 await assert.rejects(()=>call(dana,'resource.update',{id:'files',data:{note:'mine'},reason:'let me'}),/not one of your tools|only|layer/i);
 // what cannot be decided
 await assert.rejects(()=>call(boss,'resource.update',{id:'database',data:{status:'off'},reason:'turn it off'}),/cannot be turned off from inside/);
 await assert.rejects(()=>call(boss,'resource.update',{id:'files',data:{status:'off'},reason:'turn it off'}),/holds 1 file in use: move them/);
 await assert.rejects(()=>call(boss,'resource.update',{id:'files',data:{status:'maybe'},reason:'try this'}),/status is on or off/);
 await assert.rejects(()=>call(boss,'resource.create',{id:'archive',data:{kind:'files',where:'s3://someone:hidden@bucket'},reason:'a second store'}),/must not carry a name and password/);
 await assert.rejects(()=>call(boss,'resource.create',{id:'thing',data:{kind:'spaceship'},reason:'a new kind'}),/kind is one of/);
 // one the administrator adds
 await call(boss,'resource.create',{id:'archive',data:{kind:'files',provider:'object storage',where:'bucket archive, region us-central1',key_name:'ARCHIVE_KEY',status:'off'},reason:'a second store'});
 assert.equal((await call(boss,'resource.list',{where:{kind:'files'}})).rows.length,2);
});
test('the platform brings the job that reads its resources every hour; an application cannot replace it',async()=>{
 const app=await installed();const j=app.jobs.find(x=>x.id==='work.resources');assert.ok(j);assert.deepEqual(j.triggers,[{every:'1h'}]);
 const {install}=await at('application');assert.throws(()=>install({jobs:[{id:'work.resources',layer:'work',title:'mine',triggers:[],script:'return 1'}]}),/one of the platform's own jobs/);
 const jobs=await at('jobs');await jobs.syncBuiltins(db);
 const r=await call(boss,'job.run',{id:'work.resources'});assert.equal(r.ok,true,JSON.stringify(r).slice(0,300));assert.equal(r.returned.checked,2);
});

test('the platform may name its own database by the variable it was started with; no other resource may name a variable of the platform',async()=>{
 const {checkResource}=await at('resources');
 await checkResource('database',{kind:'database',provider:'PostgreSQL',where:'here',key_name:'PLATFORM_DB_URL',status:'on'},null);
 await assert.rejects(checkResource('archive',{kind:'files',provider:'x',where:'y',key_name:'PLATFORM_DB_URL'},null),/names something the platform itself runs on/);
 await assert.rejects(checkResource('database',{kind:'database',provider:'x',where:'y',key_name:'PLATFORM_SECRET_KEY'},null),/names something the platform itself runs on/);
 await assert.rejects(checkResource('second',{kind:'database',provider:'x',where:'y',key_name:'PLATFORM_DB_URL'},null),/names something the platform itself runs on/);
});

// The whole path as a PostgreSQL deployment walks it (the tests' own database is in memory, which never named a key):
// the first reading makes the database resource with its key name, and a later reading that differs is written back.
test('on PostgreSQL the reading of the database is written again with the key it is named by',async()=>{
 const was=Object.getOwnPropertyDescriptor(db,'kind'),before=process.env.PLATFORM_DB_URL;Object.defineProperty(db,'kind',{value:'postgres',configurable:true,writable:true});process.env.PLATFORM_DB_URL='postgres://db.example:5432/app';
 try{
  const a=await res.check(db);assert.ok(a.changed.includes('database'),'the reading differs and is written back');assert.deepEqual(a.unreachable,[]);
  const made=await call(boss,'resource.get',{id:'database'});assert.deepEqual([made.provider,made.key_name],['PostgreSQL','PLATFORM_DB_URL']);
  assert.deepEqual((await res.check(db)).changed.filter(x=>x==='database'),[]);
 }finally{if(before===undefined)delete process.env.PLATFORM_DB_URL;else process.env.PLATFORM_DB_URL=before;if(was)Object.defineProperty(db,'kind',was);else delete db.kind;await res.check(db);}
});

// What the agents could not settle waits for a person, who can see it and answer it; the answer ends it.
test('an administrator sees what waits for people and answers it; an agent cannot answer, nor is anything answered twice',async()=>{
 const jobs=await at('jobs');const body={title:'The hourly check is paused',tried:'Ran the check three times and each resource on its own.',cannot:'The check refuses a key name the platform itself wrote.',needed:'Repair the platform\'s check of its own key name.'};
 await jobs.send(db,{topic:'request',to:'admin',target:'work.resources',body,from:'agent:work'});
 const w=await call(boss,'task.waiting',{});assert.equal(w.total,1);assert.deepEqual([w.rows[0].title,w.rows[0].needed,w.rows[0].about],[body.title,body.needed,'work.resources']);
 const agent=layers.callerFor('work','agent:work');await assert.rejects(call(agent,'task.answer',{id:w.rows[0].id,says:'done it',reason:'testing'}),/answered by a person/);
 await assert.rejects(call(dana,'task.waiting',{}),/work|layer/i);await assert.rejects(call(boss,'task.answer',{id:w.rows[0].id,says:'',reason:'testing'}),/says tells what was done/);
 const r=await call(boss,'task.answer',{id:w.rows[0].id,says:'Repaired in the platform; the check runs again.',reason:'the fault was the platform\'s'});assert.deepEqual([r.answered,r.waiting],[w.rows[0].id,0]);
 assert.equal((await call(boss,'task.waiting',{})).total,0);await assert.rejects(call(boss,'task.answer',{id:w.rows[0].id,says:'again',reason:'testing'}),/is done already/);
 const t=(await call(boss,'task.list',{where:{id:w.rows[0].id}})).rows[0];assert.deepEqual([t.status,t.result.summary,t.result.by],['done','Repaired in the platform; the check runs again.','user:admin']);
});
