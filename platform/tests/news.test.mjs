import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// What is new for one person (news.ts): read from the change records of shares and from their own ended requests.
const {at}=scratch('news-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),layers=await at('layers'),files=await at('files');
files.useFileStore(files.memoryStore());
const db=await openDb({memory:true});const s=await serve(db,{});test.after(async()=>{await s.close();await db.close();});
await access.firstAdmin(db);const boss=layers.callerFor('work','user:admin');
for(const id of ['amy','bo','cy'])await access.addUser(db,boss,{id,name:id,role:'member'});
const key={};for(const id of ['amy','bo','cy'])key[id]=await access.issueKey(db,boss,id);
const url='http://127.0.0.1:'+s.port;
const call=async(who,method,args={})=>{const r=await (await fetch(url+'/call',{method:'POST',headers:{authorization:'Bearer '+key[who],'content-type':'application/json'},body:JSON.stringify({method,args})})).json();if(!r.ok)throw new Error(r.error);return r.result;};
const send=async(who,name,body)=>(await (await fetch(url+'/files?'+new URLSearchParams({name,at:'mine'}),{method:'POST',headers:{authorization:'Bearer '+key[who]},body})).json()).file;

test('a file shared with a person is new for them, not for the one who shared it nor for anyone else; taken back or binned, it is gone from there',async()=>{
 assert.deepEqual(await call('bo','account.news'),{days:14,total:0,rows:[]});
 const plan=await send('amy','plan.md','# Plan\n'),all=await send('amy','rules.md','# Rules\n');
 await call('amy','file.share',{id:plan.id,with:['bo']});await call('amy','file.share',{id:all.id,with:'members'});
 const bo=await call('bo','account.news');assert.deepEqual(bo.rows.map(r=>[r.what,r.title,r.says,r.by,r.folder,r.file]).sort(),[['shared','plan.md','amy shared this file with you','amy',false,plan.id],['shared','rules.md','amy shared this file with you','amy',false,all.id]]);
 assert.deepEqual((await call('cy','account.news')).rows.map(r=>r.title),['rules.md']);assert.equal((await call('amy','account.news')).total,0);
 await call('amy','file.share',{id:plan.id,with:[]});await call('amy','file.trash',{id:all.id,reason:'old'}).catch(()=>call('amy','file.trash',{id:all.id}));
 assert.equal((await call('bo','account.news')).total,0);
});
test('what a person asked for is new for them when it has ended, with how it ended; since counts what came after a moment',async()=>{
 await db.query(`insert into work_tasks(kind,pool,target,status,payload,requested_by,result,finished_at) values
  ('message','io_out','request:page:ships-late','done',$1::jsonb,'chat:user:bo',$2::jsonb,now() - interval '2 hours'),
  ('message','refine','question','failed','{"title":"Why did March dip?"}'::jsonb,'user:bo','{"summary":"No model answered."}'::jsonb,now() - interval '1 hour'),
  ('message','refine','later','queued','{}'::jsonb,'user:bo',null,null),
  ('message','refine','old','done','{}'::jsonb,'user:bo','{}'::jsonb,now() - interval '40 days'),
  ('message','refine','hers','done','{}'::jsonb,'user:amy','{}'::jsonb,now())`,[JSON.stringify({kind:'page',page_wanted:'ships that are late',question:'which ships are late?'}),JSON.stringify({summary:'Made the page ships_late.'})]);
 const r=await call('bo','account.news');
 assert.deepEqual(r.rows.map(x=>[x.what,x.title,x.says,x.ended,x.of,x.told]),[['request','Why did March dip?','What you asked of refine: failed — No model answered.','failed','refine','No model answered.'],['page','ships that are late','The page you asked for: done — Made the page ships_late.','done','io_out','Made the page ships_late.']]);
 assert.equal((await call('bo','account.news',{since:new Date(Date.now()-90*60000).toISOString()})).new,1);assert.equal((await call('bo','account.news',{days:90})).total,3);
 await assert.rejects(()=>call('bo','account.news',{days:0}),/from 1 to 90/);await assert.rejects(()=>call('bo','account.news',{since:'yesterday'}),/since is a moment/);
});

test('a colleague is found by a few letters: the id and the name, never oneself nor someone suspended, and never everyone at once',async()=>{
 assert.deepEqual((await call('amy','account.people',{q:'bo'})).rows,[{id:'bo',name:'bo'}]);assert.deepEqual((await call('bo','account.people',{q:'bo'})).rows,[]);
 assert.deepEqual((await call('amy','account.people',{q:'AD'})).rows.map(r=>r.id),['admin']);assert.deepEqual((await call('amy','account.people',{q:'%%'})).rows,[]);
 await assert.rejects(()=>call('amy','account.people',{q:'b'}),/two at least/);await assert.rejects(()=>call('amy','account.people',{}),/two at least/);
 await db.query(`update objects set data=data||'{"status":"suspended"}'::jsonb where kind='user' and id='cy'`);assert.deepEqual((await call('amy','account.people',{q:'cy'})).rows,[]);
});
