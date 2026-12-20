import {createHash,createPublicKey,randomBytes,verify} from 'node:crypto';
import type {Db,Row} from './db';
// People come in through their organization's own sign-in (OpenID Connect: a university's, a company's, Google's…),
// when whoever runs the platform has registered it there. Nothing here knows one provider from another:
//   PLATFORM_SIGNIN_ISSUER         the provider's address (what its /.well-known/openid-configuration is under)
//   PLATFORM_SIGNIN_CLIENT_ID      what the platform is known as there (and PLATFORM_SIGNIN_CLIENT_SECRET, if it gave one)
//   PLATFORM_SIGNIN_ADMINS         the addresses (emails) of the administrators, separated by commas
//   PLATFORM_SIGNIN_DOMAINS        optional: only addresses at these domains come in
//   PLATFORM_SIGNIN_NAME           optional: what the button says ("University sign-in")
// Signing in ends in an ordinary key of the person's own user, good for twelve hours: the doors know keys only, so a
// person who signed in is asked the same things as any key — there is no second way through.
type Provider={issuer:string;authorization_endpoint:string;token_endpoint:string;jwks_uri:string};
const env=(k:string)=>String(process.env[k]||'').trim();
const list=(k:string)=>env(k).toLowerCase().split(/[\s,;]+/).filter(Boolean);
export const configured=()=>!!(env('PLATFORM_SIGNIN_ISSUER')&&env('PLATFORM_SIGNIN_CLIENT_ID'));
export const how=():Row=>configured()?{sign_in:{name:env('PLATFORM_SIGNIN_NAME')||new URL(env('PLATFORM_SIGNIN_ISSUER')).hostname}}:{sign_in:null};
const here=()=>{const u=env('PLATFORM_URL').replace(/\/+$/,'');if(!/^https?:\/\//.test(u))throw new Error('Signing in needs the platform\'s own public address: PLATFORM_URL, set where it is started.');return u+'/signin/back';};
async function fetched(url:string,post?:string):Promise<Row>{
 const {fetchFrom}=await import('./sources');
 const got=await fetchFrom({url,studied:true,own:true,retries:0,timeoutMs:30_000,maxBytes:1024*1024,...(post!==undefined?{post,headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'}}:{})})
  .catch(()=>{throw new Error('The sign-in provider did not answer as expected.');});     // what it answered may hold the code: not repeated
 try{return JSON.parse(new TextDecoder().decode(got.bytes)) as Row;}catch{throw new Error('The sign-in provider did not answer as expected.');}
}
let known:{at:number;issuer:string;p:Provider}|null=null;
async function provider():Promise<Provider>{
 const issuer=env('PLATFORM_SIGNIN_ISSUER').replace(/\/+$/,'');
 if(known&&known.issuer===issuer&&Date.now()-known.at<3600_000)return known.p;
 const j=await fetched(issuer+'/.well-known/openid-configuration');
 const same=(a:unknown)=>String(a||'').replace(/\/+$/,'')===issuer;
 if(!same(j.issuer))throw new Error('The sign-in provider names itself otherwise than PLATFORM_SIGNIN_ISSUER says.');
 for(const k of ['authorization_endpoint','token_endpoint','jwks_uri'])if(!/^https?:\/\//.test(String(j[k]||'')))throw new Error('The sign-in provider does not say where its '+k+' is.');
 const p={issuer:String(j.issuer),authorization_endpoint:String(j.authorization_endpoint),token_endpoint:String(j.token_endpoint),jwks_uri:String(j.jwks_uri)};
 known={at:Date.now(),issuer,p};return p;
}
// Where a person is sent to sign in. What is remembered of the visit (kept sealed, ten minutes, used once) is checked
// when the provider sends them back.
export async function begin(db:Db):Promise<string>{
 if(!configured())throw Object.assign(new Error('No sign-in is set up here: people come in with a key.'),{status:404});
 const p=await provider(),back=here();const {seal}=await import('./connections');
 const state=randomBytes(24).toString('base64url'),verifier=randomBytes(48).toString('base64url'),nonce=randomBytes(18).toString('base64url');
 await db.query(`delete from secrets where id like 'enter:%' and at < now() - interval '1 hour'`);
 await db.query('insert into secrets(id,sealed) values ($1,$2)',['enter:'+state,await seal(JSON.stringify({verifier,nonce}))]);
 const u=new URL(p.authorization_endpoint);
 for(const [k,v] of Object.entries({response_type:'code',client_id:env('PLATFORM_SIGNIN_CLIENT_ID'),redirect_uri:back,scope:'openid email profile',state,nonce,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}))u.searchParams.set(k,v);
 return u.toString();
}
// What the provider says of the person, read from the token it signed: checked against its published keys, that it
// is for this platform, still good, and the answer to this very visit.
async function claims(p:Provider,token:string,nonce:string):Promise<Row>{
 const no=()=>new Error('The sign-in provider\'s answer could not be checked.');
 const parts=token.split('.');if(parts.length!==3)throw no();
 let head:Row,body:Row;try{head=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));body=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));}catch{throw no();}
 const algs:Record<string,string>={RS256:'RSA-SHA256',RS384:'RSA-SHA384',RS512:'RSA-SHA512',ES256:'sha256',ES384:'sha384'};const alg=String(head.alg||'');
 if(!algs[alg])throw no();
 const keys=((await fetched(p.jwks_uri)).keys||[]) as Row[];
 const want=alg.startsWith('RS')?'RSA':'EC';const jwk=keys.find(k=>k.kty===want&&(head.kid===undefined||k.kid===head.kid)&&(k.use===undefined||k.use==='sig'));if(!jwk)throw no();
 let ok=false;try{const key=createPublicKey({key:jwk as never,format:'jwk'});
  ok=verify(algs[alg],Buffer.from(parts[0]+'.'+parts[1]),alg.startsWith('ES')?{key,dsaEncoding:'ieee-p1363'}:key,Buffer.from(parts[2],'base64url'));}catch{ok=false;}
 if(!ok)throw no();
 const aud=Array.isArray(body.aud)?body.aud.map(String):[String(body.aud||'')];const now=Date.now()/1000;
 if(String(body.iss||'').replace(/\/+$/,'')!==p.issuer.replace(/\/+$/,'')||!aud.includes(env('PLATFORM_SIGNIN_CLIENT_ID'))||!(Number(body.exp)>now-60)||body.nonce!==nonce)throw no();
 return body;
}
// The provider sent the person back: the code is exchanged, the person is read, and they get a key of their own user
// (made at their first visit: a member, or an administrator when their address is among PLATFORM_SIGNIN_ADMINS).
export async function finish(db:Db,a:{state?:unknown;code?:unknown}):Promise<{key:string;user:string}>{
 if(!configured())throw Object.assign(new Error('No sign-in is set up here: people come in with a key.'),{status:404});
 if(typeof a.state!=='string'||typeof a.code!=='string'||!a.state||!a.code)throw new Error('The sign-in was not completed.');
 const r=(await db.query<{sealed:string;fresh:boolean}>(`delete from secrets where id=$1 returning sealed, at > now() - interval '10 minutes' as fresh`,['enter:'+a.state])).rows[0];
 if(!r||!r.fresh)throw new Error('This sign-in was started too long ago, or was already used: start again.');
 const {unseal}=await import('./connections');const w=JSON.parse(await unseal(r.sealed)) as {verifier:string;nonce:string};
 const p=await provider(),secret=env('PLATFORM_SIGNIN_CLIENT_SECRET');
 const t=await fetched(p.token_endpoint,new URLSearchParams({grant_type:'authorization_code',code:a.code,redirect_uri:here(),code_verifier:w.verifier,client_id:env('PLATFORM_SIGNIN_CLIENT_ID'),...(secret?{client_secret:secret}:{})}).toString());
 if(typeof t.id_token!=='string')throw new Error('The sign-in provider did not say who signed in.');
 const c=await claims(p,t.id_token,w.nonce);
 // the address: one the provider vouches for (email, unless it says it is not verified), else the name it signs people in by
 const email=String((c.email&&c.email_verified!==false?c.email:c.preferred_username)||'').trim().toLowerCase();
 if(!/^[^@\s]{1,100}@[a-z0-9.-]{1,150}$/.test(email))throw new Error('The sign-in provider gave no address (email) for this person.');
 const domains=list('PLATFORM_SIGNIN_DOMAINS');
 if(domains.length&&!domains.includes(email.split('@')[1]))throw Object.assign(new Error('Only people at '+domains.join(', ')+' come in here.'),{status:403});
 return (await import('./access')).signedIn(db,{email,name:String(c.name||email.split('@')[0]).slice(0,120),admin:list('PLATFORM_SIGNIN_ADMINS').includes(email)});
}
// The page a person lands on after signing in: it hands the key to the console in this tab (as if it had been typed
// there) and goes on to it. The key is in the page only — never in an address, where it would be written down.
export const landing=(key:string):string=>'<!doctype html><meta charset="utf-8"><title>Signed in</title><script>sessionStorage.setItem("adp_key",'+JSON.stringify(key).replace(/</g,'\\u003c')+');location.replace("/")</script>';
