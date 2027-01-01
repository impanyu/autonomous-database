const kinds=[];
import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {createHash} from 'node:crypto';import {scratch} from './_emit.mjs';
// Connecting an account by signing in at the source (connections.ts: begin, finish): the code is exchanged through the
// door, the tokens are kept sealed, and a token that has run out is renewed.
process.env.PLATFORM_LOCAL_SOURCES='on';process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';process.env.PLATFORM_URL='https://platform.example.org';process.env.DRIVE_CLIENT_ID='client-123';process.env.DRIVE_CLIENT_SECRET='client-secret-xyz';
const {at}=scratch('signin-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),conn=await at('connections');
const db=await openDb({memory:true});
const ina=layers.callerFor('io_in','user:ina'),boss=layers.callerFor('work','user:admin');const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'};
const call=(c,tool,args)=>o.callTool(db,c,tool,args);
// A stand-in for a drive that people sign in to.
const codes=new Map();let live='',refresh='',n=0,life=3600;const asked=[];
const server=createServer((req,res)=>{const u=new URL(req.url,'http://x');const send=(code,body)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(body));};
 if(u.pathname==='/token'){let b='';req.on('data',d=>b+=d);req.on('end',()=>{const f=/json/.test(req.headers['content-type']||'')?new URLSearchParams(Object.entries(JSON.parse(b)).map(([k,v])=>[k,String(v)])):new URLSearchParams(b);kinds.push(req.headers['content-type']);asked.push(Object.fromEntries(f));
   // (the books' token address wants the id and secret as HTTP Basic and none in the form; the drive's wants them in the form)
   if(u.searchParams.get('how')==='basic'){if(req.headers.authorization!=='Basic '+Buffer.from('client-123:client-secret-xyz').toString('base64')||f.has('client_id')||f.has('client_secret'))return send(401,{error:'client'});}
   else if(f.get('client_id')!=='client-123'||f.get('client_secret')!=='client-secret-xyz')return send(401,{error:'client'});
   if(f.get('grant_type')==='authorization_code'){const challenge=codes.get(f.get('code'));codes.delete(f.get('code'));
    if(!challenge||createHash('sha256').update(f.get('code_verifier')||'').digest('base64url')!==challenge||f.get('redirect_uri')!=='https://platform.example.org/connect/back')return send(400,{error:'grant'});}
   else if(f.get('grant_type')!=='refresh_token'||f.get('refresh_token')!==refresh)return send(400,{error:'grant'});
   live='access-'+(++n);refresh='refresh-'+n;send(200,{access_token:live,refresh_token:refresh,expires_in:life,token_type:'bearer'});});return;}
 {const m=u.pathname.match(/^\/company\/(\d+)\/invoices$/);if(m)return req.headers.authorization==='Bearer '+live?send(200,{invoices:[{id:'i1',company:m[1],total:120}]}):send(401,{error:'token'});}
 if(u.pathname==='/files')return req.headers.authorization==='Bearer '+live?send(200,{files:[{id:'f1',name:'plan.txt',size:12},{id:'f2',name:'sales.csv',size:340}]}):send(401,{error:'token'});
 send(404,{});});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
test.after(async()=>{server.close();await db.close();});
const signIn={authorize:base+'/authorize',token:base+'/token',scopes:['files.read'],client_id:'DRIVE_CLIENT_ID',client_secret:'DRIVE_CLIENT_SECRET'};

test('a source says where its users sign in — with the names of the platform\'s keys there, never their values',async()=>{
 const make=(id,data)=>call(boss,'source.create',{id,data:{base,licence:'the user\'s own files',status:'on',operations:{files:{path:'/files',rows:'files'}},...data},reason:'a drive'});
 await assert.rejects(()=>make('bad1',{sign_in:signIn}),/Only a source asked per user is signed in to/);
 await assert.rejects(()=>make('bad2',{per_user:true,sign_in:{...signIn,client_id:'client-123'}}),/the name of a key .* never the value/);
 await assert.rejects(()=>make('bad3',{per_user:true,sign_in:{...signIn,token:'ftp://x'}}),/sign_in says where a user signs in/);
 await make('drive',{per_user:true,sign_in:signIn});
 assert.deepEqual((await call(amy,'connection.mine',{})).offered.map(x=>[x.id,x.sign_in]),[['drive',true]]);
 await assert.rejects(()=>call(amy,'connection.connect',{source:'drive'}),/connected by signing in there/);
});
let state='';
test('begin gives the address to visit; the source sends the person back with a code, and the connection is made',async()=>{
 const r=await call(amy,'connection.begin',{source:'drive'});const u=new URL(r.visit);state=u.searchParams.get('state');
 assert.equal(u.origin+u.pathname,base+'/authorize');
 assert.deepEqual(['response_type','client_id','redirect_uri','scope','code_challenge_method'].map(k=>u.searchParams.get(k)),['code','client-123','https://platform.example.org/connect/back','files.read','S256']);
 assert.ok(!r.visit.includes('client-secret'));
 codes.set('code-1',u.searchParams.get('code_challenge'));                                  // the person signed in and allowed it
 await assert.rejects(()=>conn.finish(db,amy,{state:'not-a-state',code:'code-1'}),/not known or has run out/);
 const done=await conn.finish(db,amy,{state,code:'code-1'});assert.equal(done.connected.id,'drive.amy');
 await assert.rejects(()=>conn.finish(db,amy,{state,code:'code-1'}),/not known or has run out/);   // a state is good once
 // a sign-in begun by one person is not completed by another (a link passed on connects nothing)
 {const other={writes:[],sees:['io_out'],by:'user:bob',user:'bob'};const r2=await call(amy,'connection.begin',{source:'drive'});const s2=new URL(r2.visit).searchParams.get('state');
  await assert.rejects(()=>conn.finish(db,other,{state:s2,code:'code-1'}),/begun by someone else/);}
 const stored=JSON.stringify([(await db.query('select * from objects')).rows,(await db.query('select * from secrets')).rows]);
 assert.ok(!stored.includes('access-1')&&!stored.includes('refresh-1')&&!stored.includes('client-secret'));
 assert.equal((await db.query(`select count(*)::int n from secrets where id like 'signin:%'`)).rows[0].n,0);
});
test('the source is asked with the token; one that has run out is renewed first',async()=>{
 const a=await call(boss,'source.ask',{id:'drive',operation:'files',connection:'drive.amy'});assert.deepEqual([a.total,a.readers,live],[2,['amy'],'access-1']);
 // let the token run out: the stand-in now gives short ones, and the stored one is made old
 await db.query(`update secrets set sealed=$1 where id='connection:drive.amy'`,[await (async()=>{life=30;process.env.DRIVE_CLIENT_ID='client-123';
   const r=await call(amy,'connection.begin',{source:'drive'});const u=new URL(r.visit);codes.set('code-2',u.searchParams.get('code_challenge'));
   await conn.finish(db,amy,{state:u.searchParams.get('state'),code:'code-2'});return (await db.query(`select sealed from secrets where id='connection:drive.amy'`)).rows[0].sealed;})()]);
 assert.equal(live,'access-2');                                                             // good for 30 seconds: as good as run out
 const b=await call(boss,'source.ask',{id:'drive',operation:'files',connection:'drive.amy'});assert.equal(b.total,2);
 assert.deepEqual([live,asked.at(-1).grant_type,asked.at(-1).refresh_token],['access-3','refresh_token','refresh-2']);
 refresh='taken-back';                                                                      // the user took the permission back at the source
 await assert.rejects(()=>call(boss,'source.ask',{id:'drive',operation:'files',connection:'drive.amy'}),/did not accept the sign-in/);
});
test('without the platform\'s registration at the source, or its own address, nobody is sent anywhere',async()=>{
 delete process.env.DRIVE_CLIENT_ID;await assert.rejects(()=>call(amy,'connection.begin',{source:'drive'}),/not registered at this source yet: DRIVE_CLIENT_ID/);
 process.env.DRIVE_CLIENT_ID='client-123';delete process.env.PLATFORM_URL;await assert.rejects(()=>call(amy,'connection.begin',{source:'drive'}),/PLATFORM_URL/);
 await assert.rejects(()=>call({...ina,by:'agent:io_in'},'connection.begin',{source:'drive'}),/Only a person signs in/);
});

test('a source that names the account as it sends the user back: the setting is taken from there, and its token address is given the id and secret as HTTP Basic',async()=>{
 process.env.PLATFORM_URL='https://platform.example.org';process.env.DRIVE_CLIENT_ID='client-123';
 const books={authorize:base+'/authorize',token:base+'/token?how=basic',client_id:'DRIVE_CLIENT_ID',client_secret:'DRIVE_CLIENT_SECRET',secret_in:'header',takes:{realm:'realmId'}};
 const make=(id,si)=>call(boss,'source.create',{id,data:{base:base+'/company/{realm}',licence:'the user\'s own books',status:'on',per_user:true,operations:{invoices:{path:'/invoices',rows:'invoices'}},sign_in:si},reason:'books'});
 await assert.rejects(()=>make('books0',{...books,secret_in:'query'}),/secret_in is "form" \(the usual\) or "header"/);await assert.rejects(()=>make('books0',{...books,takes:{realm:'realm id'}}),/sign_in.takes says which settings/);
 await make('books',books);
 // the user is not asked for the company: begin goes without it
 const start=async()=>{const r=await call(amy,'connection.begin',{source:'books'});const u=new URL(r.visit);codes.set('code-b'+codes.size+n,u.searchParams.get('code_challenge'));return {state:u.searchParams.get('state'),code:[...codes.keys()].pop()};};
 // sent back without it: nothing is connected, and the person is told what is missing
 {const s=await start();await assert.rejects(()=>call(amy,'connection.finish',{state:s.state,code:s.code}),/needs \{settings: \{"realm"/);}
 // what comes back is a setting like any other: only a plain name is kept
 {const s=await start();await assert.rejects(()=>call(amy,'connection.finish',{state:s.state,code:s.code,given:{realmId:'12/../3'}}),/settings are plain names/);}
 const s=await start();const done=await call(amy,'connection.finish',{state:s.state,code:s.code,given:{realmId:'4620816365',other:'ignored'}});
 assert.equal(done.connected.id,'books.amy');assert.deepEqual(done.connected.settings,{realm:'4620816365'});
 assert.deepEqual((await call(boss,'source.ask',{id:'books',operation:'invoices',connection:'books.amy'})).rows,[{id:'i1',company:'4620816365',total:120}]);
});

test('a source that wants the sign-in as a JSON object is sent one, with the platform\'s id and secret in it',async()=>{
 process.env.PLATFORM_URL='https://platform.example.org';process.env.DRIVE_CLIENT_ID='client-123';process.env.DRIVE_CLIENT_SECRET=process.env.DRIVE_CLIENT_SECRET||'shh';
 await call(boss,'source.create',{id:'pay',data:{base,licence:'the user\'s own payroll',status:'on',per_user:true,operations:{files:{path:'/files',rows:'files'}},sign_in:{authorize:base+'/authorize',token:base+'/token',client_id:'DRIVE_CLIENT_ID',client_secret:'DRIVE_CLIENT_SECRET',secret_in:'json'}},reason:'payroll'});
 const r=await call(amy,'connection.begin',{source:'pay'}),u=new URL(r.visit);codes.set('code-json',u.searchParams.get('code_challenge'));
 const done=await call(amy,'connection.finish',{state:u.searchParams.get('state'),code:'code-json'});assert.equal(done.connected.id,'pay.amy');
 assert.match(kinds.at(-1),/^application\/json/);assert.deepEqual([asked.at(-1).grant_type,asked.at(-1).code,asked.at(-1).client_id,asked.at(-1).client_secret!==undefined],['authorization_code','code-json','client-123',true]);
});

test('leave to read and to write a drive is asked for at once, and the person is told nothing is written unless they say so',async()=>{
 const was=process.env.PLATFORM_DRIVES_OUT;delete process.env.PLATFORM_DRIVES_OUT;
 try{await call(boss,'source.create',{id:'dropbox',data:{base,licence:'the user\'s own files',status:'on',per_user:true,operations:{files:{path:'/files',rows:'files'}},sign_in:{...signIn,write_scopes:['files.write']}},reason:'a drive that can be written to'});}
 catch(e){if(!/library/.test(e.message))throw e;await call(boss,'source.install',{ids:['dropbox']});}
 const scope=async()=>{const r=await call(amy,'connection.begin',{source:'dropbox'});return [new URL(r.visit).searchParams.get('scope'),r.note];};
 let [s,note]=await scope();assert.match(s,/read/);assert.match(s,/write/i,'asked for at once: '+s);assert.match(note,/Nothing is written there unless you send a file yourself/);assert.match(note,/not allowed here at present/);
 process.env.PLATFORM_DRIVES_OUT='dropbox';[s,note]=await scope();assert.match(s,/write/i);assert.ok(!/not allowed here/.test(note));
 if(was===undefined)delete process.env.PLATFORM_DRIVES_OUT;else process.env.PLATFORM_DRIVES_OUT=was;
 await assert.rejects(()=>call(boss,'source.create',{id:'bad9',data:{base,licence:'x',status:'on',per_user:true,operations:{files:{path:'/files',rows:'files'}},sign_in:{...signIn,write_scopes:'files.write'}},reason:'a drive'}),/sign_in.write_scopes is a list of words/);
});
