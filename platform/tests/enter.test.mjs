import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {createHash,generateKeyPairSync,sign} from 'node:crypto';import {scratch} from './_emit.mjs';
// People coming in through their organization's sign-in (signin.ts): there and back, ending in a key of their own user.
process.env.PLATFORM_LOCAL_SOURCES='on';process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';process.env.PLATFORM_URL='https://platform.example.org';
const {at}=scratch('enter-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access');
const db=await openDb({memory:true});const adminKey=await access.firstAdmin(db);
// A stand-in for an organization's sign-in: it publishes its keys, and gives a signed token for a code.
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});const other=generateKeyPairSync('rsa',{modulusLength:2048});
const codes=new Map();let base='';
const token=(claims,key=privateKey)=>{const h=Buffer.from(JSON.stringify({alg:'RS256',kid:'k1'})).toString('base64url'),b=Buffer.from(JSON.stringify(claims)).toString('base64url');return h+'.'+b+'.'+sign('RSA-SHA256',Buffer.from(h+'.'+b),key).toString('base64url');};
const idp=createServer((req,res)=>{const u=new URL(req.url,'http://x');const send=(code,body)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(body));};
 if(u.pathname==='/.well-known/openid-configuration')return send(200,{issuer:base,authorization_endpoint:base+'/authorize',token_endpoint:base+'/token',jwks_uri:base+'/keys'});
 if(u.pathname==='/keys')return send(200,{keys:[{...publicKey.export({format:'jwk'}),kid:'k1',use:'sig'}]});
 if(u.pathname==='/token'){let b='';req.on('data',d=>b+=d);req.on('end',()=>{const f=new URLSearchParams(b);const c=codes.get(f.get('code'));codes.delete(f.get('code'));
   if(!c||f.get('client_id')!=='console-1'||createHash('sha256').update(f.get('code_verifier')||'').digest('base64url')!==c.challenge||f.get('redirect_uri')!=='https://platform.example.org/signin/back')return send(400,{error:'grant'});
   send(200,{access_token:'x',id_token:c.forged||token({iss:base,aud:'console-1',exp:Math.floor(Date.now()/1000)+300,nonce:c.nonce,...c.who},c.key)});});return;}
 send(404,{});});
await new Promise(r=>idp.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+idp.address().port;
const s=await serve(db,{});const door='http://127.0.0.1:'+s.port;
test.after(async()=>{idp.close();await s.close();await db.close();});
const get=(path,key)=>fetch(door+path,{redirect:'manual',headers:key?{authorization:'Bearer '+key}:{}});
// one visit: to the provider, the person signs in there as `who`, and back
async function visit(who,more={}){const r=await get('/signin');assert.equal(r.status,302);const u=new URL(r.headers.get('location'));
 assert.equal(u.origin+u.pathname,base+'/authorize');assert.deepEqual(['response_type','client_id','redirect_uri','scope','code_challenge_method'].map(k=>u.searchParams.get(k)),['code','console-1','https://platform.example.org/signin/back','openid email profile','S256']);
 const code='c'+Math.random().toString(36).slice(2);codes.set(code,{challenge:u.searchParams.get('code_challenge'),nonce:u.searchParams.get('nonce'),who,...more});
 const back=await get('/signin/back?code='+code+'&state='+u.searchParams.get('state'));const html=await back.text();
 return {status:back.status,html,key:(/"(adp_[A-Za-z0-9_-]{30,})"/.exec(html)||[])[1],state:u.searchParams.get('state'),code};}
const me=async key=>(await get('/me',key)).json();

test('with no sign-in set up, people come in with a key and the console says so',async()=>{
 assert.deepEqual(await (await get('/signin/how')).json(),{ok:true,sign_in:null});
 assert.equal((await get('/signin')).status,404);
});
test('a person signs in at the organization and comes back with a key of their own user: a member, or a named administrator',async()=>{
 process.env.PLATFORM_SIGNIN_ISSUER=base;process.env.PLATFORM_SIGNIN_CLIENT_ID='console-1';process.env.PLATFORM_SIGNIN_ADMINS='Dana@Uni.example, other@uni.example';process.env.PLATFORM_SIGNIN_NAME='Uni sign-in';
 assert.deepEqual(await (await get('/signin/how')).json(),{ok:true,sign_in:{name:'Uni sign-in'}});
 const a=await visit({email:'amy@uni.example',name:'Amy A'});assert.equal(a.status,200);assert.ok(a.key);
 const ma=await me(a.key);assert.deepEqual([ma.who,ma.admin],['user:amy',false]);
 const d=await visit({email:'dana@uni.example',name:'Dana D'});const md=await me(d.key);assert.deepEqual([md.who,md.admin],['user:dana',true]);
 // the same person again is the same user; the key of a visit ends by itself
 const a2=await visit({email:'AMY@uni.example'});assert.equal((await me(a2.key)).who,'user:amy');
 const keys=(await db.query(`select note, expires_at > now() + interval '11 hours' and expires_at < now() + interval '13 hours' as half_day from platform_keys where user_id='amy'`)).rows;
 assert.deepEqual(keys.map(k=>[k.note,k.half_day]),[['signed in',true],['signed in',true]]);
 // the address is kept beside the user, not in it: no layer that reads users learns where a person signs in
 assert.ok(!JSON.stringify((await db.query(`select data from objects where kind='user'`)).rows).includes('uni.example'));
 assert.ok(!JSON.stringify((await db.query(`select changes from object_changes where kind='user'`)).rows).includes('uni.example'));
 // another person whose address begins the same is another user
 const a3=await visit({email:'amy@else.example'});assert.equal((await me(a3.key)).who,'user:amy-2');
 // a state is good once
 codes.set('again',{challenge:'x',nonce:'x',who:{email:'amy@uni.example'}});
 const again=await get('/signin/back?code=again&state='+a.state);assert.equal(again.status,400);assert.match(await again.text(),/already used/);
 assert.equal((await db.query(`select count(*)::int n from secrets where id like 'enter:%'`)).rows[0].n,0);
});
test('a user later named an administrator where the platform is started becomes one at the next visit; a suspended user stays out',async()=>{
 process.env.PLATFORM_SIGNIN_ADMINS='dana@uni.example,amy@uni.example';
 assert.equal((await me((await visit({email:'amy@uni.example'})).key)).admin,true);
 await (await at('objects')).callTool(db,await access.callerOfKey(db,adminKey),'user.update',{id:'amy-2',data:{status:'suspended'},reason:'left'});
 const out=await visit({email:'amy@else.example'});assert.equal(out.status,403);assert.match(out.html,/suspended/);assert.ok(!out.key);
});
test('what the provider says is checked: its signature, whom it is for, that it answers this visit, and the domain',async()=>{
 const who={email:'eve@uni.example'};const refused=async more=>{const r=await visit(who,more);assert.equal(r.status,400);assert.match(r.html,/could not be checked/);assert.ok(!r.key);};
 await refused({key:other.privateKey});                                                            // signed by someone else
 await refused({forged:token({iss:base,aud:'another-app',exp:Math.floor(Date.now()/1000)+300,nonce:'?',...who})});   // for another application
 await refused({forged:token({iss:base,aud:'console-1',exp:Math.floor(Date.now()/1000)+300,nonce:'not-this-visit',...who})});
 await refused({forged:token({iss:base,aud:'console-1',exp:Math.floor(Date.now()/1000)-3600,nonce:'?',...who})});   // run out
 {const h=Buffer.from(JSON.stringify({alg:'none'})).toString('base64url'),b=Buffer.from(JSON.stringify({iss:base,aud:'console-1',...who})).toString('base64url');await refused({forged:h+'.'+b+'.'});}
 const unverified=await visit({email:'eve@uni.example',email_verified:false});assert.equal(unverified.status,400);assert.match(unverified.html,/gave no address/);
 process.env.PLATFORM_SIGNIN_DOMAINS='uni.example';
 const far=await visit({email:'zed@far.example'});assert.equal(far.status,403);assert.match(far.html,/Only people at uni.example/);
 assert.equal((await db.query(`select count(*)::int n from objects where kind='user' and id in ('eve','zed')`)).rows[0].n,0);
 assert.ok((await visit({email:'eve@uni.example'})).key);
});
