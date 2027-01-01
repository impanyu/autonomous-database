import type {Db,Row} from './db';import type {Caller} from './layers';
// A user's own account at a source. Some sources hold what belongs to a user — their shop, their drive, their books —
// and are asked with that user's key, not the platform's. A connection says whose account it is; the key is kept
// sealed (AES-256-GCM under PLATFORM_SECRET_KEY, which is only where the platform is started), is handed to nothing
// but the door, and is never given back: not to its owner, not to an administrator, not to a program or an agent.
// What is asked through a connection belongs to its user: the rows are theirs alone to read (sources.ts, feeds.ts).
const NAME=/^[a-z][a-z0-9_]{1,40}$/,SETTING=/^[A-Za-z0-9]([A-Za-z0-9_-]|\.(?!\.)){0,120}$/;
async function master():Promise<Buffer>{
 const k=process.env.PLATFORM_SECRET_KEY||'';if(k.length<24)throw new Error('The platform keeps no keys of users until PLATFORM_SECRET_KEY (24 characters or more) is set where it is started.');
 const {createHash}=await import('node:crypto');return createHash('sha256').update('adp-connections:'+k).digest();
}
export async function seal(text:string):Promise<string>{const {createCipheriv,randomBytes}=await import('node:crypto');const iv=randomBytes(12);const c=createCipheriv('aes-256-gcm',await master(),iv);
 const body=Buffer.concat([c.update(text,'utf8'),c.final()]);return [iv,c.getAuthTag(),body].map(b=>b.toString('base64')).join('.');}
export async function unseal(sealed:string):Promise<string>{const {createDecipheriv}=await import('node:crypto');const [iv,tag,body]=sealed.split('.').map(x=>Buffer.from(x,'base64'));
 const d=createDecipheriv('aes-256-gcm',await master(),iv);d.setAuthTag(tag);
 try{return Buffer.concat([d.update(body),d.final()]).toString('utf8');}catch{throw new Error('A stored key cannot be opened: PLATFORM_SECRET_KEY is not the one it was sealed under.');}}
// Only this file writes connections: the object says whose account, and that a key is kept.
const inside=new WeakSet<Caller>();
export function checkConnection(c:Caller):void{if(!inside.has(c))throw new Error('A connection is made by its user: connection.connect({source, secret}); and ended with connection.disconnect({id}).');}
const personOf=(c:Caller):string=>c.user||(c.by.startsWith('user:')?c.by.slice(5):'');
async function writer(by:string):Promise<Caller>{const c=(await import('./layers')).callerFor('io_in',by);inside.add(c);return c;}
// The place a key is for: the source's address with the account's settings filled in — its origin only.
const originOf=(base:unknown,settings:Row):string=>{try{return new URL(String(base).replace(/\{([a-z][a-z0-9_]*)\}/g,(_,k)=>String(settings[k]??''))).origin;}catch{return '';}};
const shown=(r:Row):Row=>({id:r.id,source:r.source,user:r.user,settings:r.settings||{},...(Array.isArray(r.writers)&&r.writers.length?{writers:r.writers}:{}),...(Array.isArray(r.shared_with)&&r.shared_with.length?{shared_with:r.shared_with.includes('everyone')?'everyone':r.shared_with}:{}),status:r.status,connected_at:r.connected_at,note:r.note});
export async function connect(db:Db,c:Caller,a:{source?:unknown;secret?:unknown;settings?:unknown;user?:unknown;note?:unknown}):Promise<Row>{
 const o=await import('./objects');const me=personOf(c);if(!me)throw new Error('Only a person connects an account: a program or an agent does not hold a user\'s key.');
 const admin=c.writes.includes('work');const user=a.user!==undefined&&a.user!==null&&String(a.user)!==me?String(a.user):me;
 if(user!==me&&!admin)throw new Error('You connect your own account; only an administrator connects one for another user.');
 const w=await writer(c.by);const s=await o.get(db,w,{class:'source',id:String(a.source||'')}).catch(()=>null) as Row|null;
 if(!s)throw new Error('No source "'+String(a.source||'')+'". source.list({}) shows the sources here.');
 if(s.per_user!==true)throw new Error('The source "'+s.id+'" is not asked with a user\'s own account.');
 if(String(s.status||'trial')==='off')throw new Error('The source "'+s.id+'" is not turned on: an administrator turns it on before accounts are connected.');
 if(s.sign_in&&(a.secret===undefined||a.secret===null||a.secret===''))throw new Error('The source "'+s.id+'" is connected by signing in there: connection.begin({source: "'+s.id+'"}) gives the address to visit.');
 const secret=String(a.secret??'');if(secret.length<8||secret.length>8000)throw new Error('secret is the key or token the source gave you for your account.');
 const settings=checkSettings(s,a.settings);
 return establish(db,c.by,s,user,settings,secret,a.note);
}
function checkSettings(s:Row,given:unknown,later:string[]=[]):Row{
 const settings=(given&&typeof given==='object'&&!Array.isArray(given)?given:{}) as Row;
 for(const [k,v] of Object.entries(settings))if(!NAME.test(k)||!SETTING.test(String(v)))throw new Error('settings are plain names of your account, for example {"shop": "my-shop"}: letters, digits, "-", "_" and ".".');
 for(const need of [...String(s.base).matchAll(/\{([a-z][a-z0-9_]*)\}/g)].map(m=>m[1]))if(settings[need]===undefined&&!later.includes(need))throw new Error('The source "'+s.id+'" needs {settings: {"'+need+'": "…"}}: its address is '+s.base+'.');
 for(const need of (Array.isArray(s.account_settings)?s.account_settings as string[]:[]).filter(x=>!x.endsWith('?')&&!later.includes(x)))if(settings[need]===undefined||settings[need]==='')throw new Error('The source "'+s.id+'" needs {settings: {"'+need+'": "…"}}: it is told '+(s.account_settings as string[]).join(', ')+' (a "?" marks what may be left out).');
 return settings;
}
async function establish(db:Db,by:string,s:Row,user:string,settings:Row,secret:string,note?:unknown):Promise<Row>{
 const o=await import('./objects');const w=await writer(by);const a={note};
 const id=s.id+'.'+user;const sealed=await seal(secret);
 const data={source:s.id,user,settings,origin:originOf(s.base,settings),status:'on',connected_at:new Date().toISOString(),...(a.note?{note:String(a.note).slice(0,300)}:{})};
 const cur=await o.get(db,w,{class:'connection',id}).catch(()=>null);
 if(cur)await o.update(db,w,{class:'connection',id,data,reason:'connected again'});else await o.create(db,w,{class:'connection',id,data,reason:'account connected',readers:[user],writers:[user]});
 await db.query('insert into secrets(id,sealed) values ($1,$2) on conflict (id) do update set sealed=excluded.sealed, at=now()',['connection:'+id,sealed]);
 // the classes here that are filled from this source get a feed for this account
 const dataCaller=(await import('./layers')).callerFor('data',by);const feeds=(await (await import('./packs')).feedsOfAccounts(db,dataCaller,{connection:id})).feeds;
 feeds.push(...(await (await import('./feeds')).spreadFor(db,dataCaller,String(s.id),id)).filter(x=>!feeds.includes(x)));
 return {connected:shown({id,...data}),...(feeds.length?{feeds}:{}),note:'The key is kept sealed and is not shown again. Among the platform\'s users, what is asked through this connection is '+user+'\'s alone to read; those who run the platform can read what is kept in it.'};
}
// A connection is its user's: only they, or an administrator, use or end it. (A feed takes what comes through it into
// objects that are the user's alone to read — feed:true — without handing the rows to whoever runs the feed.)
async function mineOrThrow(db:Db,c:Caller,id:string,feed=false):Promise<{w:Caller;row:Row}>{
 const o=await import('./objects');const w=await writer(c.by);const row=await o.get(db,w,{class:'connection',id}).catch(()=>null) as Row|null;const me=personOf(c);
 // (an account its user shares with everyone here is ordinary data of the platform: those who work in a layer ask it directly)
 const open=!!row&&!c.user&&Array.isArray(row.shared_with)&&row.shared_with.includes('everyone');
 if(!row||!(feed&&!c.user||open||row.user===me&&me||c.writes.includes('work')))throw new Error('No connection "'+id+'" of yours.'+(row&&!c.user?' Another user\'s account is asked through a feed (its rows become that user\'s alone to read), not directly — unless its user shares it with everyone here (connection.share).':''));
 return {w,row};
}
export async function disconnect(db:Db,c:Caller,a:{id?:unknown}):Promise<Row>{
 const o=await import('./objects');const {w,row}=await mineOrThrow(db,c,String(a.id||''));
 if(row.user!==personOf(c)&&!c.writes.includes('work'))throw new Error('A connection is ended by its user or an administrator.');
 await db.query('delete from secrets where id=$1',['connection:'+row.id]);
 await o.update(db,w,{class:'connection',id:String(row.id),data:{status:'off'},reason:'account disconnected'});
 return {disconnected:row.id,note:'The key is gone. What was already taken in stays, and stays '+row.user+'\'s alone to read among the platform\'s users.'};
}
// Who else reads what comes through a connection. An account is its user's alone until they say otherwise: a shop, a
// database or an advertising account that is the business's own is shared with named colleagues, or with everyone
// here ({with: "everyone"}) — what is then brought in is ordinary data of the platform, shown by pages to whom the
// pages are for. Only the user of the connection says this, never an administrator, a program or an agent.
// Which programs may write through a connection (send files to its user's drive): said by its user alone, in person.
export async function letWrite(db:Db,c:Caller,a:{id?:unknown;programs?:unknown}):Promise<Row>{
 const o=await import('./objects');const {w,row}=await mineOrThrow(db,c,String(a.id||''));const me=personOf(c);
 if(!me||row.user!==me)throw new Error('Only the user of a connection says which programs may write through it.');
 const v=a.programs;if(!Array.isArray(v)||v.length>50||!v.every(x=>typeof x==='string'&&/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(x)))throw new Error('programs is the list of programs that may write through this connection, by their ids: ["data.nightly_report"] (an empty list: none again).');
 const known=new Set((await db.query<{id:string}>(`select id from jobs where id=any($1::text[])`,[v])).rows.map(r=>r.id));const no=(v as string[]).filter(x=>!known.has(x));
 if(no.length)throw new Error('No program '+no.join(', ')+' here (job.list({}) lists them).');
 const writers=[...new Set(v as string[])];
 await o.update(db,w,{class:'connection',id:String(row.id),data:{writers},reason:'which programs may write through it'});
 return {id:row.id,source:row.source,writers,note:writers.length?'These programs may now send your files to this drive, where the operator allows the drive. Every sending is kept in the file\'s history with the program\'s name.':'No program writes through this connection.'};
}
export async function share(db:Db,c:Caller,a:{id?:unknown;with?:unknown}):Promise<Row>{
 const o=await import('./objects');const {w,row}=await mineOrThrow(db,c,String(a.id||''));const me=personOf(c);
 if(!me||row.user!==me)throw new Error('Only the user of a connection says who else reads what comes through it.');
 const v=a.with;let shared:string[]|'everyone';
 if(v==='everyone')shared='everyone';
 else if(Array.isArray(v)&&v.length<=200&&v.every(x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._@-]{0,79}$/.test(x))){
  const known=new Set((await db.query<{id:string}>(`select id from objects where kind='user' and id=any($1::text[])`,[v])).rows.map(r=>r.id));const no=(v as string[]).filter(x=>!known.has(x));
  if(no.length)throw new Error('No user '+no.join(', ')+' here.');shared=[...new Set(v as string[])].filter(x=>x!==me);}
 else throw new Error('with is who else reads what comes through this connection: a list of user ids (an empty list: you alone again), or "everyone" for everyone here.');
 await o.update(db,w,{class:'connection',id:String(row.id),data:{shared_with:shared==='everyone'?['everyone']:shared},reason:'who reads what comes through it'});
 // what its feeds already brought in (named after the user and the source) is given the same readers
 const like=(me+':'+String(row.source)+':').replace(/[\\%_]/g,m=>'\\'+m)+'%';
 const n=(await db.query(`update objects set readers=$2::jsonb where id like $1 escape '\\' and readers is not null and kind not in ('connection','user') returning id`,[like,shared==='everyone'?null:JSON.stringify([me,...shared])])).rows.length;
 const back=shared!=='everyone'?(await db.query(`update objects set readers=$2::jsonb where id like $1 escape '\\' and readers is null and kind not in ('connection','user') returning id`,[like,JSON.stringify([me,...shared])])).rows.length:0;
 return {connection:row.id,shared_with:shared,relabelled:n+back,note:'What its feeds brought in is now read by these readers, and so is what comes in from now on. What was worked out from it earlier (findings, summaries) keeps its readers until it is worked out again.'};
}
// A person's own connections (a member sees no layer of the platform, but sees these); an administrator sees all.
export async function mine(db:Db,c:Caller):Promise<Row>{
 const me=personOf(c);const all=c.writes.includes('work');
 const rows=(await db.query<{id:string;data:Row}>(`select id, data from objects where kind='connection' order by id limit 1000`)).rows.map(r=>({id:r.id,...r.data} as Row)).filter(r=>all||r.user===me);
 // and the sources an account can be connected at, with the settings each address needs
 const offered=(await db.query<{id:string;data:Row}>(`select id, data from objects where kind='source' and data->>'per_user'='true' and coalesce(data->>'status','trial')<>'off' order by id limit 500`)).rows
  .map(r=>({id:r.id,title:r.data.title||r.id,sign_in:!!r.data.sign_in,needs:[...[...String(r.data.base||'').matchAll(/\{([a-z][a-z0-9_]*)\}/g)].map(m=>m[1]),...(Array.isArray(r.data.account_settings)?r.data.account_settings as string[]:[])],note:r.data.note||''}));
 return {total:rows.length,rows:rows.map(shown),offered};
}
// For the door only: the key of a connection, whose it is, and its settings.
// (one at a time for each connection: a renewal gives a new token to renew with, and two at once would lose it)
const turn=new Map<string,Promise<unknown>>();
export function keyOf(db:Db,c:Caller,sourceId:string,id:string,base:string,feed=false):Promise<{secret:string;user:string;settings:Row;readers:string[]|null}>{
 const next=(turn.get(id)||Promise.resolve()).catch(()=>{}).then(()=>keyNow(db,c,sourceId,id,base,feed));turn.set(id,next);void next.catch(()=>{}).then(()=>{if(turn.get(id)===next)turn.delete(id);});return next;
}
async function keyNow(db:Db,c:Caller,sourceId:string,id:string,base:string,feed:boolean):Promise<{secret:string;user:string;settings:Row;readers:string[]|null}>{
 const {row}=await mineOrThrow(db,c,id,feed);
 // the key goes only where it was given for: a source whose address has changed since is connected again by its user
 if(row.origin&&originOf(base,(row.settings||{}) as Row)!==row.origin)throw new Error('The address of the source "'+sourceId+'" has changed since "'+id+'" was connected: the key was given for '+row.origin+' and is not sent elsewhere. Its user connects again.');
 if(row.source!==sourceId)throw new Error('The connection "'+id+'" is to the source "'+row.source+'", not "'+sourceId+'".');
 if(row.status!=='on')throw new Error('The connection "'+id+'" is ended: its user connects again with connection.connect({source, secret}).');
 const s=(await db.query<{sealed:string}>('select sealed from secrets where id=$1',['connection:'+id])).rows[0];if(!s)throw new Error('The connection "'+id+'" has no key: its user connects again.');
 let secret=await unseal(s.sealed);
 if(secret.startsWith('{"access"')){const t=JSON.parse(secret) as Tokens;
  if(t.expires_at&&t.expires_at-Date.now()<60_000){
   if(!t.refresh)throw new Error('The sign-in of "'+id+'" has run out: its user signs in again (connection.begin({source: "'+sourceId+'"})).');
   const src=(await db.query<{data:Row}>(`select data from objects where kind='source' and id=$1`,[sourceId])).rows[0]?.data||{};
   const si=src.sign_in as SignIn;const sub=(x:string)=>x.replace(/\{([a-z][a-z0-9_]*)\}/g,(_,k)=>String(((row.settings||{}) as Row)[k]??''));
   // one renewal at a time, in every process: a renewal gives a new token to renew with, and two at once would lose it
   secret=await db.tx(async q=>{await q.query('select pg_advisory_xact_lock(hashtext($1))',['connection:'+id]);
    const again=JSON.parse(await unseal((await q.query<{sealed:string}>('select sealed from secrets where id=$1',['connection:'+id])).rows[0]?.sealed||s.sealed)) as Tokens;
    if(again.expires_at&&again.expires_at-Date.now()>=60_000)return again.access;            // another process renewed it meanwhile
    const next=await tokens({...src,sign_in:{...si,token:sub(si.token)}},{grant_type:'refresh_token',refresh_token:again.refresh||t.refresh!});if(!next.refresh)next.refresh=again.refresh||t.refresh;
    await q.query('update secrets set sealed=$2, at=now() where id=$1',['connection:'+id,await seal(JSON.stringify(next))]);return next.access;});}
  else secret=t.access;}
 // who reads what comes through: its user alone — or those the user shares it with, or everyone here (a business's own shop or database)
 const sw=row.shared_with;
 return {secret,user:String(row.user),settings:(row.settings||{}) as Row,readers:Array.isArray(sw)&&sw.includes('everyone')?null:[String(row.user),...(Array.isArray(sw)?sw.map(String).filter(x=>x!==String(row.user)):[])]};
}
// Signing in at the source (OAuth 2, authorization code with PKCE). The source says where (sign_in); the platform is
// known there under a client id its operator registered, kept where the platform is started. begin gives the address
// to visit; the source sends the person back to <PLATFORM_URL>/connect/back with a code, which is exchanged — through
// the door — for the tokens, kept sealed like any key and renewed when they run out.
type Tokens={access:string;refresh?:string;expires_at?:number};
// secret_in "header": the platform's own id and secret go to the token address as HTTP Basic (what some sources ask for)
// rather than in the form; "json": the whole request goes as a JSON object instead of a form. takes: settings of the account the source itself says when it sends the user back
// ({"realm": "realmId"}: the setting, and the name it comes back under) — the user is not asked for those.
type SignIn={authorize:string;token:string;scopes?:string[];write_scopes?:string[];client_id:string;client_secret?:string;extra?:Record<string,string>;secret_in?:string;takes?:Record<string,string>};
const here=()=>{const u=String(process.env.PLATFORM_URL||'').replace(/\/+$/,'');if(!/^https?:\/\//.test(u))throw new Error('Signing in needs the platform\'s own public address: PLATFORM_URL, set where it is started.');return u+'/connect/back';};
function clientOf(si:SignIn):{id:string;secret?:string}{const id=process.env[si.client_id];if(!id)throw new Error('The platform is not registered at this source yet: '+si.client_id+' is not set where the platform is started.');
 return {id,secret:si.client_secret?process.env[si.client_secret]:undefined};}
async function tokens(src:Row,form:Record<string,string>):Promise<Tokens>{
 const si=src.sign_in as SignIn;const cl=clientOf(si);const basic=si.secret_in==='header'&&!!cl.secret;
 const json=si.secret_in==='json',all=basic?form:{...form,client_id:cl.id,...(cl.secret?{client_secret:cl.secret}:{})};
 const body=json?JSON.stringify(all):new URLSearchParams(all).toString();
 const {fetchFrom}=await import('./sources');
 const got=await fetchFrom({url:si.token,studied:true,own:true,post:body,headers:{'content-type':json?'application/json':'application/x-www-form-urlencoded',accept:'application/json',...(basic?{authorization:'Basic '+Buffer.from(encodeURIComponent(cl.id)+':'+encodeURIComponent(cl.secret!)).toString('base64')}:{})},retries:0,timeoutMs:30_000,maxBytes:1024*1024})
  .catch(()=>{throw new Error('The source did not accept the sign-in.');});            // what it answered may hold the code: not repeated
 let j:Row;try{j=JSON.parse(new TextDecoder().decode(got.bytes));}catch{throw new Error('The source did not answer the sign-in as expected.');}
 if(typeof j.access_token!=='string'||!j.access_token)throw new Error('The source gave no token for the sign-in.');
 return {access:j.access_token,...(typeof j.refresh_token==='string'?{refresh:j.refresh_token}:{}),...(Number(j.expires_in)>0?{expires_at:Date.now()+Number(j.expires_in)*1000}:{})};
}
export async function begin(db:Db,c:Caller,a:{source?:unknown;settings?:unknown;user?:unknown}):Promise<Row>{
 const o=await import('./objects');const me=personOf(c);if(!me)throw new Error('Only a person signs in to an account.');
 const user=a.user!==undefined&&a.user!==null&&String(a.user)!==me?String(a.user):me;if(user!==me)throw new Error('You sign in to your own account.');
 const s=await o.get(db,await writer(c.by),{class:'source',id:String(a.source||'')}).catch(()=>null) as Row|null;
 if(!s||s.per_user!==true||!s.sign_in)throw new Error('"'+String(a.source||'')+'" is not a source that is connected by signing in. connection.mine({}) lists those that are.');
 const si=s.sign_in as SignIn;const settings=checkSettings(s,a.settings,Object.keys(si.takes||{}));const cl=clientOf(si);const back=here();
 const {randomBytes,createHash}=await import('node:crypto');const state=randomBytes(24).toString('base64url'),verifier=randomBytes(48).toString('base64url');
 await db.query(`delete from secrets where id like 'signin:%' and at < now() - interval '15 minutes'`);
 await db.query('insert into secrets(id,sealed) values ($1,$2)',['signin:'+state,await seal(JSON.stringify({source:s.id,user,settings,verifier,by:c.by}))]);
 // Leave to read and to write is asked for at once, so that nobody signs in a second time when sending files to the drive
 // is allowed later. Having leave is not using it: nothing is sent unless the operator allows the drive, and then only
 // by the person, or by a program that person named.
 const writes=si.write_scopes||[],scopes=[...(si.scopes||[]),...writes];
 const u=new URL(si.authorize.replace(/\{([a-z][a-z0-9_]*)\}/g,(_,k)=>String(settings[k]??'')));
 for(const [k,v] of Object.entries({...(si.extra||{}),response_type:'code',client_id:cl.id,redirect_uri:back,state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',...(scopes.length?{scope:scopes.join(' ')}:{})}))u.searchParams.set(k,v);
 return {visit:u.toString(),note:'Open this address, sign in there and allow it; you are sent back here and the connection is made. It is good for 10 minutes.'+(writes.length?' You are asked for leave to read your files and to write them. Nothing is written there unless you send a file yourself, or name a program that may (connection.let_write)'+((await import('./drives')).drivesAllowed().includes(String(s.id))?'.':' — and sending files to this drive is not allowed here at present.'):'')};
}
// Where the source sends the person back. The state, given out once by begin and good for ten minutes, says who —
// and only that person, signed in to the platform, completes it: a link started by someone else and passed on connects
// nothing (the one who opens it is not the one who began).
export async function finish(db:Db,c:Caller,a:{state?:unknown;code?:unknown;given?:unknown}):Promise<Row>{
 if(!personOf(c))throw new Error('Only a person signs in to an account.');
 const r=(await db.query<{sealed:string;fresh:boolean}>(`delete from secrets where id=$1 returning sealed, at > now() - interval '10 minutes' as fresh`,['signin:'+String(a.state||'')])).rows[0];
 if(!r||!r.fresh||!a.code)throw new Error('This sign-in is not known or has run out: start again from the platform.');
 const w=JSON.parse(await unseal(r.sealed)) as {source:string;user:string;settings:Row;verifier:string;by:string};
 if(w.by!==c.by)throw new Error('This sign-in was begun by someone else: start again from your own account (My accounts).');
 const src=(await db.query<{id:string;data:Row}>(`select id, data from objects where kind='source' and id=$1`,[w.source])).rows[0];if(!src)throw new Error('The source is gone.');
 const si=src.data.sign_in as SignIn;
 // what the source said of the account as it sent the user back (the company signed in to): kept as settings, and all that is needed is now there
 const given=(a.given&&typeof a.given==='object'&&!Array.isArray(a.given)?a.given:{}) as Row;
 for(const [k,from] of Object.entries(si.takes||{})){const v=given[from];if(v!==undefined&&v!==null&&v!=='')w.settings[k]=String(v);}
 w.settings=checkSettings({id:src.id,...src.data},w.settings);
 const sub=(x:string)=>x.replace(/\{([a-z][a-z0-9_]*)\}/g,(_,k)=>String(w.settings[k]??''));
 const t=await tokens({...src.data,sign_in:{...si,token:sub(si.token)}},{grant_type:'authorization_code',code:String(a.code),redirect_uri:here(),code_verifier:w.verifier});
 return establish(db,w.by,{id:src.id,...src.data},w.user,w.settings,JSON.stringify(t));
}
