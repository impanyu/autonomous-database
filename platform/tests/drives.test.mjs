// A file sent to its owner's cloud drive and fetched back as a new version (drive.ts, drives.ts): only its owner
// sends it, only to a drive the operator allows and the owner signed in to, never one marked to stay; what the drive
// is asked is what its documentation says. The drives are played here: no request leaves the test.
import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
const {at}=scratch('drives-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),layers=await at('layers'),files=await at('files'),drives=await at('drives'),connections=await at('connections'),o=await at('objects');
process.env.PLATFORM_SECRET_KEY=process.env.PLATFORM_SECRET_KEY||'0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
files.useFileStore(files.memoryStore());const db=await openDb({memory:true});const s=await serve(db,{});test.after(async()=>{await s.close();await db.close();delete process.env.PLATFORM_DRIVES_OUT;});
await access.firstAdmin(db);const boss=layers.callerFor('work','user:admin');for(const id of ['amy','bo'])await access.addUser(db,boss,{id,name:id,role:'member'});
const key={};for(const id of ['amy','bo'])key[id]=await access.issueKey(db,boss,id);key.reads=(await access.newKey(db,boss,'amy',{readOnly:true})).key;const url='http://127.0.0.1:'+s.port;
const up=async(who,name,body,q='at=mine')=>{const r=await fetch(url+'/files?name='+encodeURIComponent(name)+'&'+q,{method:'POST',headers:{authorization:'Bearer '+key[who]},body});const j=await r.json();assert.ok(j.ok,j.error);return j.file;};
const call=async(who,method,args)=>{const r=await fetch(url+'/call',{method:'POST',headers:{authorization:'Bearer '+key[who],'content-type':'application/json'},body:JSON.stringify({method,args})});const j=await r.json();if(!j.ok)throw new Error(j.error);return j.result;};
const text=b=>new TextDecoder().decode(b),bytes=t=>new TextEncoder().encode(t);
// The drives, played: what was asked is kept, and each holds the files it was sent.
const asked=[];const box={},gd={},od={};let n=0;
drives.useDriveNet(async(u,q)=>{asked.push({url:u,method:q.method,headers:q.headers,body:q.body});const ok=(v,h={})=>({status:200,headers:h,bytes:typeof v==='string'?bytes(v):v});const no=(st,m)=>({status:st,headers:{},bytes:bytes(m)});
 {const m=/^https:\/\/public\.dm\.files\.1drv\.com\/(.+)$/.exec(u);if(m){assert.equal(q.headers.Authorization,undefined,'the token does not go to the file\'s own address');return od[m[1]]?ok(od[m[1]].bytes):no(404,'gone');}}
 if(q.headers.Authorization!=='Bearer token-of-amy')return no(401,'bad token');
 if(u==='https://content.dropboxapi.com/2/files/upload'){const a=JSON.parse(q.headers['Dropbox-API-Arg']);let id=a.path.startsWith('id:')?a.path:null;if(id&&!box[id])return no(409,'path/not_found');if(!id){id='id:'+(++n);box[id]={name:a.path.slice(1)};}box[id].bytes=q.body;box[id].rev='00000000'+(++n);return ok(JSON.stringify({id,name:box[id].name,rev:box[id].rev,path_display:'/'+box[id].name}));}
 if(u==='https://content.dropboxapi.com/2/files/download'){const a=JSON.parse(q.headers['Dropbox-API-Arg']),f=box[a.path];if(!f)return no(409,'path/not_found');return ok(f.bytes,{'dropbox-api-result':JSON.stringify({rev:f.rev})});}
 let m=/^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files(?:\/([^?]+))?\?uploadType=multipart&fields=/.exec(u);
 if(m){const id=m[1]||'g'+(++n);if(m[1]&&!gd[id])return no(404,'not found');const raw=Buffer.from(q.body),b=q.headers['Content-Type'].split('boundary=')[1],parts=raw.toString('latin1').split('--'+b);gd[id]={meta:parts[1].split('\r\n\r\n')[1].trim(),type:/Content-Type: (.*)/.exec(parts[2])[1].trim(),bytes:Buffer.from(parts[2].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/,''),'latin1')};return ok(JSON.stringify({id,webViewLink:'https://docs.google.com/document/d/'+id+'/edit',headRevisionId:'r'+(++n)}));}
 m=/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?alt=media$/.exec(u);if(m)return gd[m[1]]?ok(new Uint8Array(gd[m[1]].bytes)):no(404,'not found');
 m=/^https:\/\/graph\.microsoft\.com\/v1\.0\/me\/drive\/(?:root:\/([^:]+):\/content\?@microsoft\.graph\.conflictBehavior=rename|items\/([^/]+)\/content)$/.exec(u);
 if(m&&q.method==='PUT'){const id=m[2]||'OD'+(++n);if(m[2]&&!od[id])return no(404,'itemNotFound');od[id]={name:m[1]?decodeURIComponent(m[1]):od[id].name,bytes:q.body,type:q.headers['Content-Type']};return {status:m[2]?200:201,headers:{},bytes:bytes(JSON.stringify({id,name:od[id].name,webUrl:'https://onedrive.live.com/edit?id='+id,eTag:'e'+(++n)}))};}
 if(m&&q.method==='GET')return od[m[2]]?{status:302,headers:{location:'https://public.dm.files.1drv.com/'+m[2]},bytes:new Uint8Array()}:no(404,'itemNotFound');
 return no(500,'unexpected '+u);});
// amy has signed in to both drives (the tokens are put where a sign-in puts them); bo to none.
for(const [id,base] of [['dropbox','https://api.dropboxapi.com'],['google_drive','https://www.googleapis.com'],['onedrive','https://graph.microsoft.com']])await o.callTool(db,boss,'source.create',{id,data:{base,licence:'the user\'s own files',status:'on',per_user:true,operations:{files:{path:'/files',rows:'files'}}},reason:'a drive'});
const connect=async(source)=>{const amy=access.callerOfUser({id:'amy',role:'member'});try{return await o.callTool(db,amy,'connection.connect',{source,secret:'token-of-amy'});}catch(e){return {error:e.message};}};
const c1=await connect('dropbox'),c2=await connect('google_drive'),c3=await connect('onedrive');
const note=await up('amy','plan.docx','first words'),big=await up('amy','big.bin',new Uint8Array(6*1024*1024).fill(7)),folder=await call('amy','file.folder',{name:'Private'}),inside=await up('amy','secret.txt','hush','folder='+folder.id);

test('the signing in is in place for the test',()=>{assert.equal(c1.error,undefined,String(c1.error));assert.equal(c2.error,undefined,String(c2.error));});
test('nothing is sent to a drive the operator has not allowed; the list says what is allowed and signed in to',async()=>{
 delete process.env.PLATFORM_DRIVES_OUT;const l=await call('amy','drive.list',{});assert.deepEqual(l.rows.map(r=>[r.id,r.allowed,r.signed_in]),[['dropbox',false,true],['onedrive',false,true],['google_drive',false,true]]);assert.match(l.note,/PLATFORM_DRIVES_OUT/);
 await assert.rejects(call('amy','file.send',{id:note.id,to:'dropbox'}),/not allowed here/);assert.equal(asked.length,0,'no request was made');
 process.env.PLATFORM_DRIVES_OUT='dropbox, google_drive, onedrive, nonsense';assert.deepEqual((await call('amy','drive.list',{})).rows.map(r=>r.allowed),[true,true,true]);assert.deepEqual((await call('bo','drive.list',{})).rows.map(r=>r.signed_in),[false,false,false]);
});
test('Dropbox: a file is sent, worked on there, fetched back as a new version, and sent again over what was sent',async()=>{
 const r=await call('amy','file.send',{id:note.id,to:'dropbox'});assert.equal(r.out.drive,'dropbox');assert.match(r.out.id,/^id:/);assert.match(r.out.url,/^https:\/\/www\.dropbox\.com\/home\?preview=plan\.docx$/);
 const q=asked[asked.length-1];assert.deepEqual([q.url,q.method,q.headers['Content-Type'],JSON.parse(q.headers['Dropbox-API-Arg'])],['https://content.dropboxapi.com/2/files/upload','POST','application/octet-stream',{path:'/plan.docx',mode:{'.tag':'add'},autorename:true,mute:true}]);assert.equal(text(q.body),'first words');
 assert.equal((await call('amy','file.fetch',{id:note.id})).unchanged,true,'nothing changed there yet');
 box[r.out.id].bytes=bytes('words changed in Dropbox');const back=await call('amy','file.fetch',{id:note.id});assert.equal(back.fetched,true);
 assert.equal(text(new Uint8Array(await (await fetch(url+'/files/'+note.id,{headers:{authorization:'Bearer '+key.amy}})).arrayBuffer())),'words changed in Dropbox');
 const vs=(await call('amy','file.versions',{id:note.id})).versions;assert.equal(vs.length,2);assert.match(vs[0].why,/fetched back from Dropbox/);
 const again=await call('amy','file.send',{id:note.id});assert.equal(again.out.id,r.out.id,'the same file there');assert.deepEqual(JSON.parse(asked[asked.length-1].headers['Dropbox-API-Arg']),{path:r.out.id,mode:{'.tag':'overwrite'},mute:true});
 delete box[r.out.id];const fresh=await call('amy','file.send',{id:note.id});assert.notEqual(fresh.out.id,r.out.id,'deleted there, it is sent as a new file');
 await assert.rejects(call('amy','file.fetch',{id:big.id}),/was not sent anywhere/);
});
test('Google Drive: the file goes as a multipart body, metadata first, and comes back by its id; a name that is not ASCII goes safely',async()=>{
 const f=await up('amy','报告 2026.docx','word bytes');const r=await call('amy','file.send',{id:f.id,to:'google_drive'});assert.match(r.out.url,/^https:\/\/docs\.google\.com\//);
 const q=asked[asked.length-1];assert.equal(q.method,'POST');assert.match(q.url,/^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?uploadType=multipart&fields=id,webViewLink,headRevisionId$/);assert.match(q.headers['Content-Type'],/^multipart\/related; boundary=/);
 assert.deepEqual([JSON.parse(Buffer.from(gd[r.out.id].meta,'latin1').toString('utf8')),gd[r.out.id].type,gd[r.out.id].bytes.toString()],[{name:'报告 2026.docx'},'application/vnd.openxmlformats-officedocument.wordprocessingml.document','word bytes']);
 gd[r.out.id].bytes=Buffer.from('edited in Google Docs');assert.equal((await call('amy','file.fetch',{id:f.id})).fetched,true);
 await call('amy','file.send',{id:f.id});assert.equal(asked[asked.length-1].method,'PATCH');assert.ok(asked[asked.length-1].url.includes('/files/'+r.out.id+'?'));
 await assert.rejects(call('amy','file.send',{id:big.id,to:'google_drive'}),/larger than the 5 MB/);
 const d=await up('amy','ünï.txt','x');await call('amy','file.send',{id:d.id,to:'dropbox'});assert.match(asked[asked.length-1].headers['Dropbox-API-Arg'],/^[\x20-\x7e]+$/,'the header is ASCII');assert.equal(JSON.parse(asked[asked.length-1].headers['Dropbox-API-Arg']).path,'/ünï.txt');
});
test('OneDrive: a new file goes by its name without writing over one there, comes back through the address Graph sends the reader to — asked without the token — and is replaced by its id',async()=>{
 assert.equal(c3.error,undefined,String(c3.error));const f=await up('amy','plan: v2?.docx','docx bytes');const r=await call('amy','file.send',{id:f.id,to:'onedrive'});assert.match(r.out.url,/^https:\/\/onedrive\.live\.com\//);
 const q=asked[asked.length-1];assert.deepEqual([q.method,q.headers['Content-Type'],text(q.body)],['PUT','application/vnd.openxmlformats-officedocument.wordprocessingml.document','docx bytes']);assert.ok(q.url.endsWith(':/content?@microsoft.graph.conflictBehavior=rename'));assert.doesNotMatch(decodeURIComponent(q.url.split('root:/')[1].split(':/content')[0]),/[:?]/,'characters OneDrive does not take in a name are replaced');
 od[r.out.id].bytes=bytes('edited in Word online');assert.equal((await call('amy','file.fetch',{id:f.id})).fetched,true);assert.equal(asked[asked.length-1].url,'https://public.dm.files.1drv.com/'+r.out.id);
 await call('amy','file.send',{id:f.id});assert.equal(asked[asked.length-1].url,'https://graph.microsoft.com/v1.0/me/drive/items/'+r.out.id+'/content');
});
test('what is marked to stay is not sent, nor what lies in a folder that is; others do not send or fetch a person\'s file; refusals are plain',async()=>{
 const before=asked.length;const plainly=re=>e=>{assert.match(e.message,re);assert.doesNotMatch(e.message,/undefined|NaN|Cannot read|\[object|token-of-amy/);return true;};
 assert.equal((await call('amy','file.stay',{id:folder.id,stays:true})).stays,true);await assert.rejects(call('amy','file.send',{id:inside.id,to:'dropbox'}),plainly(/The folder "Private" is marked to stay/));
 await call('amy','file.stay',{id:folder.id,stays:false});await call('amy','file.stay',{id:inside.id,stays:true});await assert.rejects(call('amy','file.send',{id:inside.id,to:'dropbox'}),plainly(/"secret.txt" is marked to stay/));
 await assert.rejects(call('amy','file.stay',{id:inside.id}),plainly(/stays is true/));await assert.rejects(call('amy','file.send',{id:folder.id,to:'dropbox'}),plainly(/is a folder/));
 await assert.rejects(call('amy','file.send',{id:note.id,to:'box'}),plainly(/to names the drive: dropbox or onedrive or google_drive/));await assert.rejects(call('reads','file.send',{id:note.id,to:'dropbox'}),plainly(/only reads/));
 await call('amy','file.share',{id:note.id,with:['bo']});await assert.rejects(call('bo','file.send',{id:note.id,to:'dropbox'}),e=>!/undefined/.test(e.message));await assert.rejects(call('bo','file.fetch',{id:note.id}),e=>!/undefined/.test(e.message));
 const mine=await up('bo','own.txt','x');await assert.rejects(call('bo','file.send',{id:mine.id,to:'dropbox'}),plainly(/You have not signed in to Dropbox/));
 assert.equal(asked.length,before,'no refused call asked a drive anything');
});

test('a program sends a person\'s file to their drive only when that person named the program on their connection; nobody else can name it',async()=>{
 process.env.PLATFORM_DRIVES_OUT='dropbox';const jobs=await at('jobs');const data=layers.callerFor('data','agent:data');
 const report=await up('amy','nightly.csv','a,b\n1,2');
 assert.equal((await jobs.setJob(db,{id:'data.nightly',layer:'data',script:'return file.send({id: args.id, to: "dropbox"}).out.url',triggers:[],by:'data'})).ok,true);
 const job=await jobs.getJob(db,'data.nightly');const run=()=>jobs.runJob(db,job,{trigger:'manual',args:{id:report.id}});
 // not named: refused, and nothing is asked of the drive
 let n0=asked.length,r=await run();assert.equal(r.ok,false);assert.match(JSON.stringify(r),/may not send files to amy's dropbox/);assert.equal(asked.length,n0);
 // nobody but the person themself names a program: not a layer's agent, not an administrator, not another user
 const conn=c1.id||c1.connection||(await call('amy','connection.mine',{})).rows.find(x=>x.source==='dropbox').id;
 await assert.rejects(o.callTool(db,data,'connection.let_write',{id:conn,programs:['data.nightly']}),/./);
 await assert.rejects(o.callTool(db,layers.callerFor('io_in','agent:io_in'),'connection.update',{id:conn,data:{writers:['data.nightly']},reason:'an agent tries to let a program write'}),/./);
 await assert.rejects(o.callTool(db,boss,'connection.update',{id:conn,data:{writers:['data.nightly']},reason:'an administrator tries to let a program write'}),/./);
 await assert.rejects(call('bo','connection.let_write',{id:conn,programs:['data.nightly']}),/./);
 await assert.rejects(call('amy','connection.let_write',{id:conn,programs:['data.nowhere']}),/No program data.nowhere/);
 r=await run();assert.equal(r.ok,false,'still refused');
 // named by amy: sent, under the program's name, kept in the file's history
 assert.deepEqual((await call('amy','connection.let_write',{id:conn,programs:['data.nightly']})).writers,['data.nightly']);
 n0=asked.length;r=await run();assert.equal(r.ok,true,JSON.stringify(r).slice(0,300));assert.match(String(r.returned),/^https:\/\/www\.dropbox\.com/);assert.equal(asked.length,n0+1);
 const ch=(await db.query(`select by, reason from object_changes where kind='file' and object_id=$1 order by version desc limit 1`,[report.id])).rows[0];assert.match(ch.reason,/by the program data\.nightly, which its owner lets write there/);assert.equal(ch.by,'job:data.nightly','the record names the program');
 // bo's file is not sent through amy's sign-in; a file marked to stay is not sent; taken back, refused again
 const bos=await up('bo','bo.csv','x');assert.equal((await jobs.runJob(db,job,{trigger:'manual',args:{id:bos.id}})).ok,false);
 await call('amy','file.stay',{id:report.id,stays:true});assert.match(JSON.stringify(await run()),/marked to stay/);await call('amy','file.stay',{id:report.id,stays:false});
 await call('amy','connection.let_write',{id:conn,programs:[]});assert.equal((await run()).ok,false);
});
