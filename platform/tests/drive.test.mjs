import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// A person's own files (drive.ts): a root of their own with folders under it, what others share with them, the files
// records name, what the source layer took, and a bin — over the class "file", through the calls everything goes through.
const {at}=scratch('drive-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),layers=await at('layers'),o=await at('objects'),files=await at('files'),drive=await at('drive');
const store=files.memoryStore();files.useFileStore(store);
const db=await openDb({memory:true});const s=await serve(db,{});test.after(async()=>{await s.close();await db.close();});
await access.firstAdmin(db);const boss=layers.callerFor('work','user:admin');
for(const [id,role] of [['amy','member'],['bo','member'],['cy','member'],['ivo','io_in'],['dana','data'],['rita','refine']])await access.addUser(db,boss,{id,name:id,role});
const key={};for(const id of ['admin','amy','bo','cy','ivo','dana','rita'])key[id]=await access.issueKey(db,boss,id);
key.amyReads=(await access.newKey(db,boss,'amy',{readOnly:true})).key;
const url='http://127.0.0.1:'+s.port;
const api=async(who,method,args={})=>{const r=await fetch(url+'/call',{method:'POST',headers:{authorization:'Bearer '+key[who],'content-type':'application/json'},body:JSON.stringify({method,args})});return r.json();};
const call=async(who,method,args={})=>{const r=await api(who,method,args);if(!r.ok)throw new Error(r.error);return r.result;};
const send=async(who,name,body,more={})=>{const q=new URLSearchParams({name,...more});const r=await fetch(url+'/files?'+q,{method:'POST',headers:{authorization:'Bearer '+key[who]},body});return {status:r.status,...await r.json()};};
const fetchFile=async(who,id,q='')=>{const r=await fetch(url+'/files/'+encodeURIComponent(id)+q,{headers:{authorization:'Bearer '+key[who]}});return {status:r.status,how:r.headers.get('content-disposition')||'',text:r.status===200?await r.text():''};};
const names=r=>r.rows.map(x=>x.name);
let docs,deep,plan,notes,photo;

test('a member sends files into their own root and folders; folders first, then by name; the path leads there',async()=>{
 docs=await call('amy','file.folder',{name:'Docs'});assert.deepEqual([docs.name,docs.folder,docs.type,docs.owner,docs.parent,docs.items,docs.from],['Docs',true,'folder','amy',null,0,'made']);
 deep=await call('amy','file.folder',{name:'2026',parent:docs.id});assert.equal(deep.parent,docs.id);
 const up=await send('amy','plan.md','# Plan\nDredge the harbour in spring.\n',{at:'mine'});assert.equal(up.status,200,JSON.stringify(up));plan=up.file;assert.match(up.run,/^run_/);
 assert.deepEqual([plan.name,plan.folder,plan.type,plan.kind,plan.size,plan.owner,plan.parent,plan.from,plan.shared],['plan.md',false,'text','text/plain',37,'amy',null,'upload',[]]);
 notes=(await send('amy','notes.txt','Lighthouse keepers meet on Tuesday.',{folder:deep.id})).file;assert.equal(notes.parent,deep.id);
 photo=(await send('amy','照片 1.png',new Uint8Array([137,80,78,71,1,2,3]),{folder:docs.id})).file;assert.deepEqual([photo.name,photo.type,photo.kind],['照片 1.png','image','image/png']);assert.match(photo.id,/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/);
 const root=await call('amy','file.browse');assert.deepEqual([root.at,root.folder,root.path,names(root),root.total,root.write],['mine',null,[{id:null,name:'My files'}],['Docs','plan.md'],2,true]);
 assert.equal(root.rows[0].items,2);assert.equal(root.of,undefined);
 const in26=await call('amy','file.browse',{folder:deep.id});assert.deepEqual(in26.path.map(p=>p.name),['My files','Docs','2026']);assert.deepEqual(names(in26),['notes.txt']);assert.deepEqual(in26.path[1],{id:docs.id,name:'Docs'});
 // paging and another order
 const one=await call('amy','file.browse',{limit:1});assert.deepEqual([names(one),one.next,one.limit],[['Docs'],1,1]);assert.deepEqual(names(await call('amy','file.browse',{limit:1,offset:1})),['plan.md']);
 assert.deepEqual(names(await call('amy','file.browse',{folder:docs.id,sort:'-name'})),['2026','照片 1.png']);
 // the folders alone, for a tree
 const t=await call('amy','file.tree');assert.deepEqual(t.rows.map(r=>[r.name,r.parent]),[['2026',docs.id],['Docs',null]]);assert.deepEqual(t.root,{id:null,name:'My files'});
 // what is asked wrongly is said plainly
 assert.match((await api('amy','file.browse',{at:'everywhere'})).error,/at is one of mine, shared, attached, sources, bin/);
 assert.match((await api('amy','file.browse',{limit:0})).error,/limit is a whole number, 1 or more/);
 assert.match((await api('amy','file.browse',{folder:'no-such'})).error,/There is no file "no-such" for you/);
 assert.match((await api('amy','file.folder',{name:'  '})).error,/Give it a name/);
 assert.match((await api('amy','file.browse',{depth:2})).error,/"depth" is not one of them/);
 assert.equal((await send('amy','x.txt','x',{at:'sources'})).status,400);assert.match((await send('amy','empty.txt','',{at:'mine'})).error,/The file is empty/);
});

test('a name taken in the same folder gets " (2)" — uploads, folders, renaming and moving alike',async()=>{
 const again=(await send('amy','plan.md','another plan',{at:'mine'})).file;assert.equal(again.name,'plan (2).md');assert.notEqual(again.id,plan.id);
 assert.equal((await send('amy','PLAN.md','a third',{at:'mine'})).file.name,'PLAN (3).md');
 assert.equal((await call('amy','file.folder',{name:'docs'})).name,'docs (2)');
 const r=await call('amy','file.rename',{id:again.id,name:'plan.md'});assert.equal(r.name,'plan (2).md');assert.equal(r.unchanged,undefined);
 assert.equal((await call('amy','file.rename',{id:again.id,name:'draft.md'})).name,'draft.md');assert.equal((await call('amy','file.rename',{id:again.id,name:'draft.md'})).unchanged,true);
 // the same name in another folder is free; moving it back beside its namesake renames it
 const other=(await send('amy','plan.md','the plan of 2026',{folder:deep.id})).file;assert.equal(other.name,'plan.md');
 const moved=await call('amy','file.move',{id:other.id});assert.deepEqual([moved.parent,moved.name],[null,'plan (2).md']);
 // the same bytes under two names are two files of one content
 const twin=(await send('amy','copy of plan.md','# Plan\nDredge the harbour in spring.\n',{at:'mine'})).file;assert.notEqual(twin.id,plan.id);
 const k=async id=>(await call('admin','file.get',{id})).key;assert.equal(await k(twin.id),await k(plan.id));
});

test('moving: into a folder or to the top; never into itself or what is inside it; never deeper than folders go',async()=>{
 const m=await call('amy','file.move',{id:plan.id,to:docs.id});assert.equal(m.parent,docs.id);assert.equal((await call('amy','file.move',{id:plan.id,to:docs.id})).unchanged,true);
 assert.match((await api('amy','file.move',{id:docs.id,to:docs.id})).error,/A folder is not moved into itself/);
 assert.match((await api('amy','file.move',{id:docs.id,to:deep.id})).error,/is not moved into a folder that is inside it/);
 assert.match((await api('amy','file.move',{id:plan.id,to:notes.id})).error,/is a file, not a folder/);
 assert.match((await api('amy','file.move',{id:plan.id,to:'nowhere'})).error,/There is no file "nowhere" for you/);
 // twelve deep and no deeper — for a new folder and for one moved with what is in it
 let at=null;const chain=[];for(let i=1;i<=drive.MAX_DEPTH;i++){at=(await call('amy','file.folder',{name:'level '+i,...(at?{parent:at}:{})})).id;chain.push(at);}
 assert.match((await api('amy','file.folder',{name:'too deep',parent:at})).error,/Folders go 12 deep at most/);
 assert.equal((await send('amy','leaf.txt','a leaf',{folder:at})).status,200);                      // a file sits in the deepest folder
 assert.match((await api('amy','file.move',{id:docs.id,to:chain[10]})).error,/Folders go 12 deep at most/);     // Docs holds 2026: two levels under the eleventh
 assert.equal((await call('amy','file.move',{id:docs.id,to:chain[9]})).parent,chain[9]);await call('amy','file.move',{id:docs.id});
 assert.deepEqual((await call('amy','file.browse',{folder:chain[11]})).path.length,13);
 await call('amy','file.trash',{id:chain[0]});await call('amy','file.erase',{id:chain[0]});
});

test('a member acts on their own files only; staff see the sources; an administrator opens anyone\'s with of',async()=>{
 // another member: nothing of amy's, in a listing, by id, or by sending into her folder
 assert.deepEqual(names(await call('bo','file.browse')),[]);
 for(const [m,a] of [['file.browse',{folder:docs.id}],['file.rename',{id:plan.id,name:'mine now.md'}],['file.move',{id:plan.id}],['file.trash',{id:plan.id}],['file.share',{id:plan.id,with:['bo']}],['file.versions',{id:plan.id}],['file.revert',{id:plan.id,version:1}],['file.erase',{id:plan.id}],['file.folder',{name:'in hers',parent:docs.id}]])
  assert.match((await api('bo',m,a)).error,/There is no file ".*" for you/,m);
 assert.match((await send('bo','x.txt','x',{folder:docs.id})).error,/There is no file/);assert.match((await send('bo','x.txt','x',{replace:plan.id})).error,/There is no file/);
 assert.equal((await fetchFile('bo',plan.id)).status,404);
 assert.match((await api('bo','file.browse',{of:'amy'})).error,/Only an administrator opens another person's files/);assert.match((await api('bo','file.tree',{of:'amy'})).error,/Only an administrator/);
 assert.match((await api('bo','file.folder',{name:'hers',of:'amy'})).error,/Only an administrator/);assert.deepEqual(names(await call('bo','file.browse',{of:'bo'})),[]);
 assert.match((await api('bo','file.browse',{at:'sources'})).error,/opened by those who read the source layer/);
 // a key that only reads: reads, changes nothing
 assert.ok(names(await call('amyReads','file.browse')).includes('Docs'));assert.equal((await call('amyReads','file.browse')).write,false);assert.ok((await call('amyReads','file.find',{q:'plan'})).total>=1);
 assert.match((await api('amyReads','file.folder',{name:'no'})).error,/This key only reads/);assert.match((await api('amyReads','file.trash',{id:plan.id})).error,/This key only reads/);
 assert.equal((await send('amyReads','x.txt','x',{at:'mine'})).status,403);assert.equal((await fetchFile('amyReads',plan.id)).status,200);
 // the source layer still takes files as it did: no owner, among the sources
 const src=await send('ivo','ports 2026.csv','port,ships\nHull,40\nDover,90\n');assert.equal(src.status,200);assert.match(src.file.id,/^ports_2026-[0-9a-f]{8}$/);assert.equal(src.file.owner,undefined);assert.equal(src.file.format,'csv');
 assert.equal((await send('amy','ports.csv','a,b\n1,2\n')).status,403);                             // a member with no folder named: the source layer, as before
 for(const who of ['ivo','dana','admin']){const r=await call(who,'file.browse',{at:'sources'});assert.deepEqual([names(r),r.write,r.rows[0].owner],[['ports 2026.csv'],false,null],who);}
 assert.match((await api('rita','file.browse',{at:'sources'})).error,/opened by those who read the source layer/);              // the refinery does not reach the source layer
 assert.match((await api('ivo','file.rename',{id:src.file.id,name:'mine.csv'})).error,/belongs to no one: it is changed there/);
 // staff have a root of their own like anyone, and do not see into a member's
 assert.deepEqual(names(await call('dana','file.browse')),[]);assert.match((await api('dana','file.browse',{folder:docs.id})).error,/There is no file/);
 assert.match((await api('dana','file.rename',{id:plan.id,name:'x.md'})).error,/There is no file/);
 // an administrator enters amy's root, and acts there for her
 const hers=await call('admin','file.browse',{of:'amy'});assert.equal(hers.of,'amy');assert.ok(names(hers).includes('Docs'));
 assert.deepEqual((await call('admin','file.browse',{folder:deep.id})).path.map(p=>p.name),['My files','Docs','2026']);assert.equal((await call('admin','file.browse',{folder:deep.id})).of,'amy');
 const made=await call('admin','file.folder',{name:'From the office',of:'amy'});assert.equal(made.owner,'amy');
 const sent=(await send('admin','memo.txt','A memo from the office.',{folder:made.id})).file;assert.equal(sent.owner,'amy');
 assert.ok(names(await call('amy','file.browse')).includes('From the office'));
 const h=(await call('admin','file.history',{id:made.id})).versions[0];assert.deepEqual([h.by,h.reason],['user:admin','folder made by an administrator, for amy']);
 assert.equal((await call('admin','file.history',{id:docs.id})).versions.at(-1).reason,'folder made by its owner');
 assert.match((await api('admin','file.browse',{of:'nobody-here',folder:docs.id})).error,/There is no file/);
});

test('sharing: with people or with everyone signed in; a shared folder shares what is in it, to read and to download',async()=>{
 assert.match((await api('amy','file.share',{id:docs.id,with:['zed']})).error,/No user "zed"/);assert.match((await api('amy','file.share',{id:docs.id,with:'bo'})).error,/with says who else reads it/);
 const sh=await call('amy','file.share',{id:docs.id,with:['bo','amy']});assert.deepEqual(sh.shared,['bo']);
 const mine=await call('bo','file.browse',{at:'shared'});assert.deepEqual([names(mine),mine.write,mine.rows[0].owner,mine.path],[['Docs'],false,'amy',[{id:null,name:'Shared with me'}]]);
 const inside=await call('bo','file.browse',{at:'shared',folder:deep.id});assert.deepEqual(names(inside),['notes.txt']);assert.deepEqual(inside.path.map(p=>p.name),['Shared with me','Docs','2026']);
 assert.deepEqual((await call('bo','file.tree',{at:'shared'})).rows.map(r=>[r.name,r.parent]),[['2026',docs.id],['Docs',null]]);
 const got=await fetchFile('bo',notes.id);assert.deepEqual([got.status,got.text],[200,'Lighthouse keepers meet on Tuesday.']);assert.match(got.how,/^inline/);assert.match((await fetchFile('bo',notes.id,'?download=1')).how,/^attachment; filename\*=UTF-8''notes\.txt/);
 assert.equal((await call('bo','file.versions',{id:notes.id})).versions.length,1);
 // read, not changed; what is not in the shared folder stays out of reach
 assert.match((await api('bo','file.rename',{id:notes.id,name:'x.txt'})).error,/is not yours to change: you may read it/);assert.match((await send('bo','x.txt','x',{folder:docs.id})).error,/not yours to change/);
 assert.match((await send('bo','x.txt','x',{replace:notes.id})).error,/not yours to change/);
 assert.equal((await fetchFile('bo',(await call('amy','file.browse')).rows.find(r=>r.name==='draft.md').id)).status,404);assert.equal((await fetchFile('cy',notes.id)).status,404);
 assert.deepEqual(names(await call('cy','file.browse',{at:'shared'})),[]);assert.match((await api('cy','file.browse',{at:'shared',folder:deep.id})).error,/There is no file/);
 assert.match((await api('bo','file.share',{id:docs.id,with:['cy']})).error,/not yours to change/);
 // a file inside shared by itself as well is listed once, inside; an administrator sees what is shared with bo
 await call('amy','file.share',{id:notes.id,with:['bo']});assert.deepEqual(names(await call('bo','file.browse',{at:'shared'})),['Docs']);
 assert.deepEqual(names(await call('admin','file.browse',{at:'shared',of:'bo'})),['Docs']);
 // everyone signed in
 const draft=(await call('amy','file.browse')).rows.find(r=>r.name==='draft.md');await call('amy','file.share',{id:draft.id,with:'members'});
 assert.deepEqual(names(await call('cy','file.browse',{at:'shared'})),['draft.md']);assert.equal((await fetchFile('cy',draft.id)).status,200);assert.deepEqual(names(await call('bo','file.browse',{at:'shared'})),['Docs','draft.md']);
 assert.deepEqual(names(await call('amy','file.browse',{at:'shared'})),[]);                              // one's own is not "shared with me"
 // taken back
 await call('amy','file.share',{id:docs.id,with:[]});await call('amy','file.share',{id:notes.id,with:[]});
 assert.deepEqual(names(await call('bo','file.browse',{at:'shared'})),['draft.md']);assert.equal((await fetchFile('bo',notes.id)).status,404);assert.match((await api('bo','file.browse',{at:'shared',folder:deep.id})).error,/There is no file/);
 await call('admin','file.share',{id:docs.id,with:['bo']});assert.deepEqual((await call('amy','file.browse')).rows.find(r=>r.id===docs.id).shared,['bo']);   // an administrator may say it too
});

test('the bin: a folder goes with what is in it and comes back with it; deleting for good is from the bin only',async()=>{
 const early=(await send('amy','early.txt','binned before its folder',{folder:deep.id})).file;await call('amy','file.trash',{id:early.id});
 const t=await call('amy','file.trash',{id:docs.id});assert.equal(t.binned,5);assert.ok(t.trashed);assert.equal((await call('amy','file.trash',{id:docs.id})).unchanged,true);
 assert.ok(!names(await call('amy','file.browse')).includes('Docs'));assert.match((await api('amy','file.browse',{folder:docs.id})).error,/There is no file/);
 const bin=await call('amy','file.browse',{at:'bin'});assert.deepEqual([names(bin),bin.path],[['Docs'],[{id:null,name:'Bin'}]]);assert.equal(bin.rows[0].items,3);
 const inBin=await call('amy','file.browse',{at:'bin',folder:docs.id});assert.deepEqual(names(inBin),['2026','plan.md','照片 1.png']);assert.deepEqual(inBin.path.map(p=>p.name),['Bin','Docs']);
 assert.deepEqual(names(await call('bo','file.browse',{at:'bin'})),[]);
 // what is in the bin is not shared, found, moved or filled
 assert.ok(!names(await call('bo','file.browse',{at:'shared'})).includes('Docs'));assert.equal((await fetchFile('bo',notes.id)).status,404);
 assert.equal((await call('amy','file.find',{q:'notes'})).total,0);
 assert.match((await api('amy','file.move',{id:notes.id})).error,/is in the bin: put it back first/);assert.match((await send('amy','x.txt','x',{folder:docs.id})).error,/is in the bin/);
 assert.match((await api('amy','file.erase',{id:(await call('amy','file.browse')).rows[0].id})).error,/Only what is in the bin is deleted for good: file\.trash/);
 // back, with what went with it — and not with what was binned before
 const back=await call('amy','file.put_back',{id:docs.id});assert.deepEqual([back.put_back,back.trashed,back.parent],[5,undefined,null]);
 assert.deepEqual(names(await call('amy','file.browse',{folder:deep.id})),['notes.txt']);assert.deepEqual(names(await call('amy','file.browse',{at:'bin'})),['early.txt']);
 assert.equal((await fetchFile('bo',notes.id)).status,200);
 // put back when its folder is gone: to the top; when its name was taken meanwhile: beside it
 const tmp=await call('amy','file.folder',{name:'Temp'}),a=(await send('amy','a.txt','first a',{folder:tmp.id})).file;
 await call('amy','file.trash',{id:a.id});await call('amy','file.trash',{id:tmp.id});
 assert.deepEqual([(await call('amy','file.put_back',{id:a.id})).parent],[null]);
 const b=(await send('amy','b.txt','first b',{at:'mine'})).file;await call('amy','file.trash',{id:b.id});await send('amy','b.txt','second b',{at:'mine'});
 assert.equal((await call('amy','file.put_back',{id:b.id})).name,'b (2).txt');
 // deleted for good: the bytes go, unless another file holds the same
 const twinId=(await call('amy','file.browse')).rows.find(r=>r.name==='copy of plan.md').id,planKey=(await call('admin','file.get',{id:plan.id})).key,earlyKey=(await call('admin','file.get',{id:early.id})).key;
 await call('amy','file.trash',{id:twinId});const e1=await call('amy','file.erase',{id:twinId});assert.deepEqual([e1.erased,e1.contents_removed],[1,0]);assert.equal(await store.has(planKey),true);
 assert.equal((await fetchFile('amy',plan.id)).text,'# Plan\nDredge the harbour in spring.\n');
 const e2=await call('amy','file.erase',{all:true});assert.deepEqual([e2.erased,e2.contents_removed],[2,1]);assert.equal(await store.has(earlyKey),false);     // early.txt and the folder Temp
 assert.deepEqual(names(await call('amy','file.browse',{at:'bin'})),[]);assert.equal(await call('admin','file.get',{id:early.id}),null);
 assert.match((await api('amy','file.erase',{id:early.id})).error,/There is no file/);assert.match((await api('amy','file.erase',{id:plan.id,all:true})).error,/not both/);
 assert.match((await api('bo','file.put_back',{id:docs.id})).error,/not yours to change/);
});

test('new content on the same file is a new version; an earlier one is read and brought back',async()=>{
 const f=(await send('amy','report.txt','first words about anchors',{at:'mine'})).file;
 const r2=await send('amy','ignored.bin','second words about barges',{replace:f.id});assert.equal(r2.status,200);assert.deepEqual([r2.file.id,r2.file.name,r2.file.size,r2.file.version],[f.id,'report.txt',25,2]);
 assert.equal((await send('amy','x','second words about barges',{replace:f.id})).file.unchanged,true);
 await call('amy','file.rename',{id:f.id,name:'report 2026.txt'});                                   // a change that is not of the content is no version of it
 const v=(await call('amy','file.versions',{id:f.id})).versions;assert.deepEqual(v.map(x=>[x.version,x.size,x.current,x.by]),[[2,25,true,'user:amy'],[1,25,false,'user:amy']]);assert.equal(v[0].why,'new content sent by its owner');assert.ok(Date.parse(v[0].at)>0);
 assert.equal((await fetchFile('amy',f.id)).text,'second words about barges');assert.equal((await fetchFile('amy',f.id,'?version=1')).text,'first words about anchors');
 assert.equal((await fetchFile('amy',f.id,'?version=7')).status,404);assert.equal((await fetchFile('amy',f.id,'?version=x')).status,404);
 // found by what it says now
 assert.deepEqual(names(await call('amy','file.find',{q:'barges'})),['report 2026.txt']);assert.equal((await call('amy','file.find',{q:'anchors'})).total,0);
 const back=await call('amy','file.revert',{id:f.id,version:1});assert.equal(back.version,4);assert.equal((await fetchFile('amy',f.id)).text,'first words about anchors');
 assert.deepEqual((await call('amy','file.versions',{id:f.id})).versions.map(x=>[x.version,x.current]),[[4,true],[2,false],[1,false]]);
 assert.equal((await call('amy','file.revert',{id:f.id,version:1})).unchanged,true);assert.deepEqual(names(await call('amy','file.find',{q:'anchors'})),['report 2026.txt']);
 assert.match((await api('amy','file.revert',{id:f.id,version:3})).error,/Version 3 of this file is not kept/);assert.match((await api('amy','file.revert',{id:f.id,version:'one'})).error,/version is a whole number/);
 assert.match((await api('amy','file.versions',{id:docs.id})).error,/is a folder: a file has versions/);assert.match((await send('amy','x','y',{replace:docs.id})).error,/only a file takes new content/);
 assert.equal((await fetchFile('amy',docs.id)).status,404);
 // the general history of the object is the same record
 assert.deepEqual((await call('admin','file.history',{id:f.id})).versions.map(x=>x.version),[4,3,2,1]);
});

test('find: by the words of the name or the content, narrowed by kind, owner, place, time and size; each hit says where it sits',async()=>{
 const hit=await call('amy','file.find',{q:'lighthouse'});assert.deepEqual(names(hit),['notes.txt']);
 assert.deepEqual([hit.rows[0].at,hit.rows[0].match,hit.rows[0].path],['mine','content',[{id:null,name:'My files'},{id:docs.id,name:'Docs'},{id:deep.id,name:'2026'}]]);
 assert.deepEqual((await call('amy','file.find',{q:'NOTES'})).rows.map(r=>[r.name,r.match]),[['notes.txt','name']]);assert.deepEqual(names(await call('amy','file.find',{q:'照片'})),['照片 1.png']);
 assert.deepEqual(names(await call('amy','file.find',{type:['image']})),['照片 1.png']);assert.deepEqual(names(await call('amy','file.find',{type:['folder'],q:'20'})),['2026']);
 assert.ok(names(await call('amy','file.find',{type:['text','image']})).includes('plan.md'));assert.match((await api('amy','file.find',{type:['pictures']})).error,/type names kinds of file: table, text, image/);
 await send('amy','odd.xyz','what is this',{at:'mine'});assert.deepEqual(names(await call('amy','file.find',{type:'other'})),['odd.xyz']);
 assert.deepEqual(names(await call('amy','file.find',{size:{lte:7},type:['image']})),['照片 1.png']);assert.equal((await call('amy','file.find',{size:{gte:8},type:['image']})).total,0);assert.ok((await call('amy','file.find',{size:{gte:20,lte:40}})).rows.every(r=>!r.folder&&r.size>=20&&r.size<=40));assert.ok(!(await call('amy','file.find',{size:{gte:8}})).rows.some(r=>r.name==='照片 1.png'));
 assert.equal((await call('amy','file.find',{changed:{gte:'2999-01-01'}})).total,0);assert.ok((await call('amy','file.find',{changed:{gte:'2020-01-01',lte:'2999-01-01'}})).total>3);
 assert.match((await api('amy','file.find',{changed:{after:'2020-01-01'}})).error,/changed is \{gte: …, lte: …\}/);assert.match((await api('amy','file.find',{changed:{gte:'yesterday'}})).error,/dates written year first/);assert.match((await api('amy','file.find',{size:{gte:'big'}})).error,/size is told in bytes/);
 const page=await call('amy','file.find',{limit:2});assert.deepEqual([page.rows.length,page.next],[2,2]);assert.ok(page.total>2);
 // what is shared with bo is found by bo, with the path from where it is shared; nothing else of amy's
 const his=await call('bo','file.find',{q:'lighthouse'});assert.deepEqual(his.rows.map(r=>[r.name,r.at,r.owner,r.path.map(p=>p.name)]),[['notes.txt','shared','amy',['Shared with me','Docs','2026']]]);
 assert.equal((await call('bo','file.find',{q:'odd'})).total,0);assert.equal((await call('cy','file.find',{q:'lighthouse'})).total,0);
 assert.deepEqual((await call('bo','file.find',{at:'shared',owner:'amy',type:['folder']})).rows.map(r=>r.name).sort(),['2026','Docs']);assert.equal((await call('bo','file.find',{at:'mine'})).total,0);
 // the sources are found by those who read the source layer; an administrator finds a person's files by naming them
 assert.deepEqual((await call('dana','file.find',{q:'ports'})).rows.map(r=>[r.name,r.at,r.type]),[['ports 2026.csv','sources','table']]);assert.equal((await call('amy','file.find',{q:'ports'})).total,0);
 assert.match((await api('amy','file.find',{at:'sources'})).error,/opened by those who read the source layer/);
 assert.equal((await call('admin','file.find',{q:'lighthouse'})).total,0);
 const adm=await call('admin','file.find',{q:'lighthouse',owner:'amy'});assert.deepEqual(adm.rows.map(r=>[r.name,r.at,r.of]),[['notes.txt','mine','amy']]);
 assert.equal((await call('bo','file.find',{q:'odd',owner:'amy'})).total,0);
});

test('attached: the files that records name, by class and record, for those who may read the record',async()=>{
 await call('admin','class.define',{reason:'to try',source:'class claim {\n  @layer data\n  @entries members\n  title: text\n  receipt: text\n}\nclass finding {\n  @layer refine\n  name: text\n  paper: text\n}'});
 await call('admin','page.create',{id:'claims',reason:'a page that takes files',data:{title:'Claims',audience:'members',blocks:[{title:'Hand in',class:'claim',show:'upload',fields:['receipt','title']}]}});
 const sentBy=async(who,name,body)=>{const r=await fetch(url+'/files?page=claims&block=0&name='+name,{method:'POST',headers:{authorization:'Bearer '+key[who]},body});return (await r.json()).file;};
 const mine=await sentBy('amy','taxi.pdf','%PDF-1.4 a receipt'),his=await sentBy('bo','lunch.pdf','%PDF-1.4 another receipt');
 const claim=await call('amy','page.enter',{id:'claims',block:0,data:{receipt:mine.id,title:'Taxi to the port'}});await call('bo','page.enter',{id:'claims',block:0,data:{receipt:his.id,title:'Lunch'}});
 // a file sent through a page is the sender's: at the top of their own files, as before theirs alone to read
 const sent=(await call('amy','file.browse')).rows.find(r=>r.id===mine.id);assert.deepEqual([sent.name,sent.owner,sent.from],['taxi.pdf','amy','page']);assert.deepEqual((await call('admin','file.get',{id:mine.id})).readers,['amy']);
 const top=await call('amy','file.browse',{at:'attached'});assert.deepEqual(top.rows.map(r=>[r.id,r.folder,r.items]),[['claim',true,1]]);assert.equal(top.write,false);
 const recs=await call('amy','file.browse',{at:'attached',folder:'claim'});assert.deepEqual(recs.rows.map(r=>[r.id,r.name,r.items]),[['claim/'+claim.object,'Taxi to the port',1]]);
 const held=await call('amy','file.browse',{at:'attached',folder:'claim/'+claim.object});assert.deepEqual(held.rows.map(r=>[r.id,r.name,r.type,r.field,r.record]),[[mine.id,'taxi.pdf','pdf','receipt',claim.object]]);
 assert.deepEqual(held.path.map(p=>p.name),['Attached to records','claim','Taxi to the port']);
 // bo sees his own record's file and not amy's; cy has none
 assert.deepEqual((await call('bo','file.browse',{at:'attached',folder:'claim'})).rows.map(r=>r.name),['Lunch']);assert.match((await api('bo','file.browse',{at:'attached',folder:'claim/'+claim.object})).error,/There is no file/);
 assert.deepEqual((await call('cy','file.browse',{at:'attached'})).rows,[]);assert.equal((await fetchFile('bo',mine.id)).status,404);
 // those who work in the data layer read every claim; the refinery's findings are for those who reach the refinery
 assert.deepEqual((await call('dana','file.browse',{at:'attached',folder:'claim'})).rows.map(r=>r.name),['Lunch','Taxi to the port']);
 await call('admin','finding.create',{id:'f1',data:{name:'What the notes say',paper:notes.id},reason:'a finding that names a file'});
 assert.deepEqual((await call('rita','file.browse',{at:'attached'})).rows.map(r=>r.id),['claim','finding']);assert.deepEqual((await call('rita','file.browse',{at:'attached',folder:'finding/f1'})).rows.map(r=>r.name),['notes.txt']);
 assert.equal((await fetchFile('rita',notes.id)).status,200);                                           // named by a record she may read
 assert.deepEqual((await call('ivo','file.browse',{at:'attached'})).rows.map(r=>r.id),['claim']);assert.match((await api('ivo','file.browse',{at:'attached',folder:'finding'})).error,/There is no file/);
 assert.deepEqual((await call('amy','file.browse',{at:'attached'})).rows.map(r=>r.id),['claim']);
 // nothing is changed from there
 assert.match((await api('rita','file.rename',{id:notes.id,name:'x.txt'})).error,/not yours to change/);
});

test('what was there before answers as before: file.list, file.get, file.inspect, import, the general actions',async()=>{
 const src=(await call('ivo','file.list',{where:{name:'ports 2026.csv'}})).rows[0];assert.deepEqual(Object.keys(src).sort(),['format','id','key','name','rows','size','updated_at','updated_by','version']);
 assert.deepEqual((await call('ivo','file.list',{q:'ports'})).rows.map(r=>r.id),[src.id]);
 const seen=await call('dana','file.inspect',{id:src.id});assert.deepEqual([seen.rows,seen.key,seen.format],[2,'port','csv']);
 await call('dana','class.define',{reason:'ports',source:seen.definition});assert.equal((await call('dana','ports_2026.import',{file:src.id,reason:'the ports'})).created,2);
 assert.match((await api('dana','file.inspect',{id:docs.id})).error,/is a folder: it holds files and has no rows of its own/);
 // a member still reaches the class "file" through nothing but their own files
 assert.match((await api('amy','file.list',{})).error,/not open to members/);assert.match((await api('amy','file.get',{id:plan.id})).error,/not open to members/);
 // a file written by the general actions needs its bytes named; a folder has none
 assert.match((await api('ivo','file.create',{id:'bare',data:{name:'bare.txt'},reason:'no bytes'})).error,/"key" is required for class "file"/);
 assert.match((await api('ivo','file.update',{id:docs.id,data:{key:'0'.repeat(64)},reason:'bytes on a folder'})).error,/A folder holds files and has no content of its own/);
 // the general restore still takes an object back a version (the name the bin does not use)
 const f=(await send('amy','back.txt','to go back',{at:'mine'})).file;await call('amy','file.rename',{id:f.id,name:'forth.txt'});
 await call('admin','file.restore',{id:f.id,version:1,reason:'the general restore'});assert.equal((await call('admin','file.get',{id:f.id})).name,'back.txt');
 // the kinds of file, for whoever draws them
 assert.deepEqual([drive.typeOf('a.CSV'),drive.typeOf('a.docx'),drive.typeOf('a.xlsx'),drive.typeOf('a.pptx'),drive.typeOf('a.mp3'),drive.typeOf('a.mov'),drive.typeOf('a.geojson'),drive.typeOf('a.glb'),drive.typeOf('a.zip'),drive.typeOf('a.py'),drive.typeOf('a'),drive.typeOf('a.b',true)],
  ['table','doc','sheet','slides','audio','video','geo','model','archive','code','other','folder']);
 assert.equal(new Set(Object.values(drive.FILE_TYPES).flat()).size,Object.values(drive.FILE_TYPES).flat().length);
});
