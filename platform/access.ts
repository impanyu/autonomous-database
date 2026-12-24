import {createHash,randomBytes} from 'node:crypto';
import type {Db,Row} from './db';import {callerFor,LAYERS,type Caller,type Layer} from './layers';
// Who is calling. A user (an object of class "user") proves who it is with a key; from its role comes what it may
// do — the same thing the platform asks of an agent or a job: the layers it writes and the layers it reads.
//   admin: every layer (as the manager).   a layer's name: that layer.   member: from outside — it calls the methods
//   open to it and gets the objects it may read (each object says who may read and write it).
// Only a key's hash is stored, and it is shown once, when it is made.
// A key that only reads: its caller reads what its user reads and changes nothing.
export const KEY_READS='a key that only reads';
const hashOf=(key:string)=>createHash('sha256').update(key).digest('hex');
const SYSTEM:Caller={...callerFor('work','platform'),by:'platform'};
export function callerOfUser(u:{id:string;role:string}):Caller{
 if(u.role==='admin')return callerFor('work','user:'+u.id);
 if(LAYERS.includes(u.role as Layer)&&u.role!=='work')return callerFor(u.role as Layer,'user:'+u.id);
 return {writes:[],sees:['io_out'],by:'user:'+u.id,user:u.id};
}
// What a user may say of itself: a role and a status the platform knows — and the platform is never left without an
// administrator who can come in (the last one is not demoted, suspended or deleted).
const ROLE_SAYS='role is admin, member, or the layer the user works in (io_in, data, refine, io_out, audit).';
const roleOk=(r:unknown)=>r==='admin'||r==='member'||(LAYERS.includes(r as Layer)&&r!=='work');
// The administrators who can come in — active, with a key in use — leaving out one user, or one key.
const LIVE=`k.revoked_at is null and (k.expires_at is null or k.expires_at > now()) and not k.read_only`;
async function adminsLeft(db:Db,withoutUser:string,withoutKey=''):Promise<number>{
 return (await db.query<{n:number}>(`select count(distinct o.id)::int n from objects o join platform_keys k on k.user_id=o.id and ${LIVE}
   where o.kind='user' and o.data->>'role'='admin' and coalesce(o.data->>'status','active')<>'suspended' and o.id<>$1 and coalesce(k.id,'')<>$2`,[withoutUser,withoutKey])).rows[0].n;
}
const LAST='would leave no administrator with a key: give another administrator a key first (or make a new key for this one, then take the old one back).';
export async function checkUser(db:Db,id:string,next:Row|null,cur:Row|null):Promise<void>{
 if(next&&!cur&&id==='everyone')throw new Error('"everyone" is not a user: it is the word for all of them.');
 if(next){if(!roleOk(next.role))throw new Error(ROLE_SAYS);
  if(next.status!==undefined&&next.status!==null&&next.status!=='active'&&next.status!=='suspended')throw new Error('status is active or suspended.');}
 const was=!!cur&&cur.role==='admin'&&cur.status!=='suspended',is=!!next&&next.role==='admin'&&next.status!=='suspended';
 if(was&&!is&&!await adminsLeft(db,id))throw new Error('"'+id+'" is the only administrator who can come in: make another user an administrator and give them a key first, or nobody could administer the platform.');
}
export async function addUser(db:Db,by:Caller,u:{id:string;name:string;role:string}):Promise<Row>{
 if(!roleOk(u.role))throw new Error(ROLE_SAYS);
 const {create}=await import('./objects');return await create(db,by,{class:'user',id:u.id,data:{name:u.name,role:u.role,status:'active'},reason:'user added'}) as Row;
}
// A new key for a user: returned once, never stored. It has a name of its own (k_…, not secret) by which it is listed
// and taken back; it may end by itself (expires: "30d", "12h", or a date) and may be one that only reads.
export type KeyOptions={note?:string;expires?:unknown;readOnly?:boolean};
function endOf(v:unknown):string|null{
 if(v===undefined||v===null||v==='')return null;const m=/^(\d{1,4})\s*(h|d)$/.exec(String(v).trim());
 const d=m?new Date(Date.now()+Number(m[1])*(m[2]==='h'?3600_000:86400_000)):/^\d{4}-\d{2}-\d{2}/.test(String(v))?new Date(String(v).length===10?String(v)+'T00:00:00Z':String(v)):new Date(NaN);
 if(Number.isNaN(d.getTime())||d.getTime()<=Date.now())throw new Error('expires is how long the key lasts ("12h", "30d") or a date still to come (2027-01-31).');
 return d.toISOString();
}
export async function newKey(db:Db,by:Caller,userId:string,o:KeyOptions={}):Promise<{key:string;id:string;expires_at:string|null;read_only:boolean}>{
 if(!by.writes.includes('work')||by.readonly)throw new Error('Only the manager (an admin) gives out keys.');
 const {get}=await import('./objects');const u=await get(db,by,{class:'user',id:userId}).catch(()=>null);if(!u)throw new Error('No user "'+userId+'".');
 if(o.readOnly!==undefined&&typeof o.readOnly!=='boolean')throw new Error('read_only is true or false.');
 const key='adp_'+randomBytes(32).toString('base64url'),hash=hashOf(key),id='k_'+hash.slice(0,10),expires_at=endOf(o.expires),read_only=o.readOnly===true;
 await db.query('insert into platform_keys(hash,user_id,note,id,expires_at,read_only) values ($1,$2,$3,$4,$5,$6)',[hash,userId,String(o.note||'').slice(0,200),id,expires_at,read_only]);
 return {key,id,expires_at,read_only};
}
export async function issueKey(db:Db,by:Caller,userId:string,note=''):Promise<string>{return (await newKey(db,by,userId,{note})).key;}
// The keys of a user, by name: never the keys themselves.
export async function keysOf(db:Db,by:Caller,userId:string):Promise<{rows:Row[]}>{
 if(!by.writes.includes('work'))throw new Error('Only the manager (an admin) lists keys.');
 return {rows:(await db.query<Row>(`select id as key, note, read_only, made_at, last_used_at, expires_at, revoked_at,
   case when revoked_at is not null then 'taken back' when expires_at is not null and expires_at<=now() then 'ended' else 'in use' end as status
   from platform_keys where user_id=$1 order by made_at desc`,[userId])).rows};
}
export async function revokeKey(db:Db,by:Caller,userId:string,keyId:string):Promise<{revoked:number}>{
 if(!by.writes.includes('work')||by.readonly)throw new Error('Only the manager (an admin) takes keys back.');
 if(!/^k_[0-9a-f]{10}$/.test(keyId))throw new Error('Name the key by its name, k_… (user.keys({id}) lists them) — never by the key itself.');
 if(!await adminsLeft(db,'',keyId))throw new Error('Taking this key back '+LAST);
 const n=(await db.query('update platform_keys set revoked_at=now() where user_id=$1 and id=$2 and revoked_at is null returning 1',[userId,keyId])).rows.length;
 if(!n&&!(await db.query('select 1 from platform_keys where user_id=$1 and id=$2',[userId,keyId])).rows.length)throw new Error('User "'+userId+'" has no key "'+keyId+'".');
 return {revoked:n};
}
// For whoever runs the machine, when the administrators' keys are lost: a new key for an administrator (the first
// active one; one is made when there is none). Reached only from the command line, never over the network.
export async function rescueKey(db:Db):Promise<{user:string;key:string}>{
 const a=(await db.query<{id:string}>(`select id from objects where kind='user' and data->>'role'='admin' and coalesce(data->>'status','active')<>'suspended' order by id limit 1`)).rows[0];
 const id=a?.id||'admin-'+Date.now().toString(36);if(!a)await addUser(db,SYSTEM,{id,name:'An administrator made from the command line',role:'admin'});
 return {user:id,key:await issueKey(db,SYSTEM,id,'made from the command line')};
}
export async function revokeKeys(db:Db,by:Caller,userId:string):Promise<number>{
 if(!by.writes.includes('work')||by.readonly)throw new Error('Only the manager (an admin) takes keys back.');
 if(!await adminsLeft(db,userId))throw new Error('Taking these keys back '+LAST);
 return (await db.query('update platform_keys set revoked_at=now() where user_id=$1 and revoked_at is null returning 1',[userId])).rows.length;
}
// A person who came in through the organization's sign-in (signin.ts): their user — found by its address, made at the
// first visit — and a key of it for this visit, which ends by itself. The address is kept beside the user as a key is,
// not in it: every layer reads users, and none of them needs to know where a person signs in. Whoever starts the
// platform says which addresses are administrators; like the command line, that is above the platform's own users.
export async function signedIn(db:Db,p:{email:string;name:string;admin:boolean}):Promise<{key:string;user:string}>{
 const o=await import('./objects');
 let u=(await db.query<{id:string;data:Row}>(`select o.id, o.data from platform_signins s join objects o on o.kind='user' and o.id=s.user_id where s.address=$1`,[p.email])).rows[0];
 if(u&&u.data.status==='suspended')throw Object.assign(new Error('This user is suspended.'),{status:403});
 if(!u){const base=(p.email.split('@')[0].replace(/[^a-z0-9._-]/g,'-').replace(/^[^a-z0-9]+/,'')||'user').slice(0,60);let id=base;
  for(let n=2;(await db.query(`select 1 from objects where kind='user' and id=$1`,[id])).rows.length;n++)id=base+'-'+n;
  await o.create(db,SYSTEM,{class:'user',id,data:{name:p.name,role:p.admin?'admin':'member',status:'active'},reason:'first signed in'});
  await db.query(`insert into platform_signins(address,user_id) values ($1,$2) on conflict (address) do update set user_id=excluded.user_id, at=now()`,[p.email,id]);u={id,data:{}};}
 else if(p.admin&&u.data.role!=='admin')await o.update(db,SYSTEM,{class:'user',id:u.id,data:{role:'admin'},reason:'named an administrator where the platform is started'});
 return {user:u.id,key:(await newKey(db,SYSTEM,u.id,{note:'signed in',expires:'12h'})).key};
}
// The caller a key stands for; null when the key is unknown, taken back, or its user is gone or suspended.
export async function callerOfKey(db:Db,key:string):Promise<Caller|null>{
 if(typeof key!=='string'||!key.startsWith('adp_')||key.length>200)return null;
 const k=(await db.query<{user_id:string;read_only:boolean}>(`with k as (select hash, user_id, read_only from platform_keys where hash=$1 and revoked_at is null and (expires_at is null or expires_at > now())), u as (update platform_keys p set last_used_at=now() from k where p.hash=k.hash and (p.last_used_at is null or p.last_used_at < now() - interval '5 minutes')) select user_id, read_only from k`,[hashOf(key)])).rows[0];if(!k)return null;
 const u=(await db.query<{id:string;data:{role?:string;status?:string}}>(`select id, data from objects where kind='user' and id=$1`,[k.user_id])).rows[0];
 if(!u||u.data.status==='suspended')return null;const c=callerOfUser({id:u.id,role:String(u.data.role||'member')});return k.read_only?{...c,readonly:KEY_READS}:c;
}
// A platform with no user yet gets its first administrator, and that administrator's key (shown this once).
export async function firstAdmin(db:Db):Promise<string|null>{
 if((await db.query(`select 1 from objects where kind='user' limit 1`)).rows.length)return null;
 await addUser(db,SYSTEM,{id:'admin',name:'The first administrator',role:'admin'});return issueKey(db,SYSTEM,'admin','made at first start');
}
