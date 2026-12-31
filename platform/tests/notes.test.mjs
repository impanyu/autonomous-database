// What people say about an object (notes.ts): whoever may read the object reads and adds its comments; a comment is
// taken back by the one who said it or an administrator; nobody reaches the comments of what they may not read.
import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
const {at}=scratch('notes-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),layers=await at('layers'),o=await at('objects'),files=await at('files');
files.useFileStore(files.memoryStore());const db=await openDb({memory:true});const s=await serve(db,{});test.after(async()=>{await s.close();await db.close();});
await access.firstAdmin(db);const boss=layers.callerFor('work','user:admin');for(const id of ['amy','bo'])await access.addUser(db,boss,{id,name:id,role:'data'});await access.addUser(db,boss,{id:'cy',name:'cy',role:'member'});
const key={};for(const id of ['admin','amy','bo','cy'])key[id]=await access.issueKey(db,boss,id);key.reads=(await access.newKey(db,boss,'amy',{readOnly:true})).key;const url='http://127.0.0.1:'+s.port;
const call=async(who,method,args)=>{const r=await fetch(url+'/call',{method:'POST',headers:{authorization:'Bearer '+key[who],'content-type':'application/json'},body:JSON.stringify({method,args})});const j=await r.json();if(!j.ok)throw new Error(j.error);return j.result;};
await o.callTool(db,boss,'class.define',{reason:'to try',source:'class depot {\n  @layer data\n  name: text, searchable\n}'});
await o.callTool(db,boss,'depot.create',{reason:'rows',items:[{id:'d1',data:{name:'North'}},{id:'d2',data:{name:'South'}}]});
const mine=await (await fetch(url+'/files?name=plan.txt&at=mine',{method:'POST',headers:{authorization:'Bearer '+key.amy},body:'the plan\n'})).json();

test('whoever may read an object reads and adds what is said about it, oldest first, each with who said it',async()=>{
 assert.deepEqual(await call('amy','comment.of',{about:'depot:d1'}),{about:'depot:d1',rows:[],total:0});
 const a=await call('amy','comment.add',{about:'depot:d1',text:'  The gate is stuck again.  '});assert.deepEqual([a.text,a.by,a.mine],['The gate is stuck again.','amy',true]);assert.match(a.at,/^\d{4}-\d\d-\d\dT/);
 await call('bo','comment.add',{about:'depot:d1',text:'Fixed on Monday.'});await call('bo','comment.add',{about:'depot:d2',text:'Other depot.'});
 const seen=await call('bo','comment.of',{about:'depot:d1'});assert.deepEqual(seen.rows.map(r=>[r.text,r.by,!!r.mine]),[['The gate is stuck again.','amy',false],['Fixed on Monday.','bo',true]]);assert.equal(seen.total,2);
 assert.deepEqual((await call('admin','comment.of',{about:'depot:d1'})).rows.map(r=>!!r.mine),[true,true],'an administrator may take any back');
});
test('a comment is taken back by the one who said it or an administrator, and is kept in the history',async()=>{
 const rows=(await call('amy','comment.of',{about:'depot:d1'})).rows;
 await assert.rejects(call('amy','comment.remove',{id:rows[1].id}),/taken back by the one who said it, or by an administrator/);
 assert.deepEqual(await call('bo','comment.remove',{id:rows[1].id}),{id:rows[1].id,removed:true});assert.deepEqual(await call('admin','comment.remove',{id:rows[0].id}),{id:rows[0].id,removed:true});
 assert.equal((await call('amy','comment.of',{about:'depot:d1'})).total,0);await assert.rejects(call('amy','comment.remove',{id:rows[0].id}),/There is no comment/);
 const h=await o.callTool(db,boss,'comment.history',{id:rows[0].id});assert.deepEqual(h.versions.map(v=>v.action).sort(),['create','delete']);
});
test('nobody reaches the comments of what they may not read; what is asked wrongly is refused in plain words',async()=>{
 const f='file:'+mine.file.id;await call('amy','comment.add',{about:f,text:'Mine alone.'});
 const plainly=re=>e=>{assert.match(e.message,re);assert.doesNotMatch(e.message,/undefined|NaN|Cannot read|\[object/);return true;};
 await assert.rejects(call('bo','comment.of',{about:f}),e=>!/Mine alone/.test(e.message));await assert.rejects(call('bo','comment.add',{about:f,text:'x'}),e=>!/undefined/.test(e.message));
 const got=await call('bo','comment.list',{}).then(r=>r.rows,()=>[]);assert.ok(!got.some(r=>r.text==='Mine alone.'),'the plain list of the class gives nobody another person\'s comment');
 await assert.rejects(call('cy','comment.of',{about:'depot:d1'}),plainly(/not open to members/));await assert.rejects(call('cy','comment.add',{about:'depot:d1',text:'x'}),plainly(/not open to members/));
 await assert.rejects(call('amy','comment.of',{}),plainly(/about names the object/));await assert.rejects(call('amy','comment.of',{about:'Depot d1'}),plainly(/about names the object/));
 await assert.rejects(call('amy','comment.of',{about:'depot:nope'}),plainly(/There is no depot "nope"/));await assert.rejects(call('amy','comment.add',{about:'depot:d1'}),plainly(/text is what is said/));
 await assert.rejects(call('amy','comment.add',{about:'depot:d1',text:'x'.repeat(4001)}),plainly(/4,000 characters at most/));await assert.rejects(call('amy','comment.add',{about:'comment:x',text:'x'}),plainly(/not about another comment/));
 await assert.rejects(call('reads','comment.add',{about:'depot:d1',text:'x'}),plainly(/only reads/));await assert.rejects(call('amy','comment.remove',{}),plainly(/Name the comment/));
});
