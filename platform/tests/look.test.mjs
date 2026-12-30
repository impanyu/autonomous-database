// What a file holds, read for looking at it (drive.ts: file.look): the sheets of a workbook, the words of a Word file,
// the slides of a presentation, the entries of a zip and one of them, the lines of a text — for whoever may read it.
import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';import {xlsx,docx,pptx,pack} from './_office.mjs';
const {at}=scratch('look-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),layers=await at('layers'),files=await at('files');
files.useFileStore(files.memoryStore());const db=await openDb({memory:true});const s=await serve(db,{});test.after(async()=>{await s.close();await db.close();});
await access.firstAdmin(db);const boss=layers.callerFor('work','user:admin');for(const id of ['amy','bo'])await access.addUser(db,boss,{id,name:id,role:'member'});
const key={};for(const id of ['amy','bo'])key[id]=await access.issueKey(db,boss,id);const url='http://127.0.0.1:'+s.port;
const send=async(who,name,body,q='at=mine')=>{const r=await fetch(url+'/files?name='+encodeURIComponent(name)+'&'+q,{method:'POST',headers:{authorization:'Bearer '+key[who]},body});const j=await r.json();assert.ok(j.ok,j.error);return j.file;};
const call=async(who,method,args)=>{const r=await fetch(url+'/call',{method:'POST',headers:{authorization:'Bearer '+key[who],'content-type':'application/json'},body:JSON.stringify({method,args})});const j=await r.json();if(!j.ok)throw new Error(j.error);return j.result;};
const book=await send('amy','budget.xlsx',xlsx),word=await send('amy','handbook.docx',docx),deck=await send('amy','review.pptx',pptx),zipped=await send('amy','week.zip',pack),note=await send('amy','note.txt','one\n\ntwo\n'),csv=await send('amy','t.csv','a,b\n1,x\n2,y\n');

test('a workbook answers its sheets and the rows of the one asked for; a Word file its words; a presentation its slides in order',async()=>{
 const b=await call('amy','file.look',{id:book.id});assert.deepEqual([b.kind,b.parts,b.part,b.columns,b.total],['workbook',['Budget','Staff'],'Budget',['item','quarter','planned','spent'],5]);assert.deepEqual(b.rows[1],{item:'Travel',quarter:'Q1',planned:3000,spent:2150.5});
 const st=await call('amy','file.look',{id:book.id,how:{sheet:'Staff'}});assert.deepEqual([st.part,st.rows],['Staff',[{name:'Ada',team:'Ops'},{name:'Bo',team:'Sales'}]]);
 const w=await call('amy','file.look',{id:word.id});assert.equal(w.kind,'word');assert.equal(w.tables,1);assert.deepEqual(w.rows.slice(0,3).map(r=>r.text),['Depot handbook','Every depot opens at eight & closes at six.','Keys are signed for at the desk.']);
 assert.deepEqual((await call('amy','file.look',{id:word.id,how:{table:1}})).rows,[{depot:'North',staff:'12'}]);
 const d=await call('amy','file.look',{id:deck.id});assert.equal(d.kind,'slides');assert.deepEqual(d.rows,[{slide:1,title:'The year in short',text:'Sales up 12% in the north\nFlat in the south'},{slide:2,title:'What comes next',text:'A depot in the east\nLonger hours on Saturdays'}]);
});
test('a zip answers what is in it, and one entry read; a text its lines; a table its rows',async()=>{
 const z=await call('amy','file.look',{id:zipped.id});assert.equal(z.kind,'zip');assert.deepEqual(z.rows.map(r=>r.name),['data/orders.csv','readme.txt']);assert.ok(z.rows.every(r=>typeof r.size==='number'));
 const e=await call('amy','file.look',{id:zipped.id,how:{entry:'data/orders.csv'}});assert.deepEqual([e.part,e.rows],['data/orders.csv',[{order:'A1',amount:'10'},{order:'A2',amount:'25.5'}]]);
 assert.deepEqual((await call('amy','file.look',{id:zipped.id,how:{entry:'readme.txt'}})).rows.map(r=>r.text),['Orders of the week.','Sent on Friday.']);
 await assert.rejects(call('amy','file.look',{id:zipped.id,how:{entry:'nothing.csv'}}),/holds no "nothing.csv"/);
 const n=await call('amy','file.look',{id:note.id});assert.deepEqual([n.kind,n.rows.map(r=>r.text)],['text',['one','two']]);
 const t=await call('amy','file.look',{id:csv.id});assert.deepEqual([t.kind,t.columns,t.total],['table',['a','b'],2]);
});
test('an earlier content is read by its version; a folder, a wrong part and a file of another person are refused in plain words',async()=>{
 const r=await fetch(url+'/files?replace='+encodeURIComponent(note.id),{method:'POST',headers:{authorization:'Bearer '+key.amy},body:'three\n'});assert.ok((await r.json()).ok);
 assert.deepEqual((await call('amy','file.look',{id:note.id})).rows.map(x=>x.text),['three']);const vs=(await call('amy','file.versions',{id:note.id})).versions;
 assert.deepEqual((await call('amy','file.look',{id:note.id,version:vs[vs.length-1].version})).rows.map(x=>x.text),['one','two']);
 await assert.rejects(call('amy','file.look',{id:note.id,version:99}),/has no version 99/);
 const f=await call('amy','file.folder',{name:'Box'});await assert.rejects(call('amy','file.look',{id:f.id}),/is a folder/);
 await assert.rejects(call('amy','file.look',{id:book.id,how:'Staff'}),/how names a part/);
 await assert.rejects(call('bo','file.look',{id:book.id}),e=>{assert.doesNotMatch(e.message,/undefined|NaN|Cannot read/);return true;});
 await call('amy','file.share',{id:book.id,with:['bo']});assert.equal((await call('bo','file.look',{id:book.id})).kind,'workbook');
});
