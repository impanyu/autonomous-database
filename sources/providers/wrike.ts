import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Wrike (work management), studied 2026-12-23 from its developer documentation (developers.wrike.com, read as the
// pages' markdown with their OpenAPI definitions): docs/oauth-20-authorization and docs/faq (a permanent access
// token, made in the app console under Apps & Integrations > API, goes as "Authorization: bearer <token>"; the
// address is https://<host>/api/v4 and the host is the account's own data centre — www.wrike.com, app-us2.wrike.com,
// app-eu.wrike.com or app-ap.wrike.com, the one in the browser's address bar), docs/errors-api-reference-v4 (429
// past about 400 requests a minute for a token or an address), and the reference pages of GET /tasks (pageSize up
// to 1,000, nextPageToken), GET /folders (project=true: projects only; pageSize, nextPageToken) and GET /contacts
// (not paged). There was no account to ask, so it was never asked live. The reference pages give schemas and no
// example answer; that an answer carries nextPageToken while more is left is written only in a post of Wrike's help
// centre. Dates to filter by are declared as JSON in the query ({"start": …}); no example of one is shown. Only the
// fields given without asking are read: who a task is assigned to is among those to be asked for, and is not.
// Only GET requests are made.
export const wrike:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='WRIKE_ACCESS_TOKEN',HOSTS=['www.wrike.com','app-us2.wrike.com','app-eu.wrike.com','app-ap.wrike.com'],PAGE=1000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const ids=(v:unknown):string|null=>(Array.isArray(v)?v:[]).filter(t=>typeof t==='string').join(', ')||null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
const hostOf=(c:ToolCtx):string=>{const h=String(c.settings?.host||'www.wrike.com').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'');
 if(!HOSTS.includes(h))throw Error('The setting "host" of a Wrike connection is one of '+HOSTS.join(', ')+' — the one in the address the account is worked at; left out, www.wrike.com.');
 return h;};
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Wrike is asked with an account\'s own key: ask through a connection (connection.connect({source: "wrike", secret: "<permanent access token>"}); for an account at another address add settings: {host: "app-eu.wrike.com"}).');
 const host=hostOf(c);
 // noCache: the answer is this account's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://'+host+'/api/v4/'+path,{headers:{Authorization:'bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Wrike at '+host+' did not accept the token of this connection (HTTP 401): it is wrong or was revoked, or the account is at another address (settings: {host: "app-eu.wrike.com"}). Its user connects again with a permanent access token (Apps & Integrations > API).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===400)throw Error('Wrike did not take the question about '+what+' (HTTP 400). '+e.message);
  if(e.status===429)throw Error('Wrike is asked too fast (HTTP 429): about 400 requests a minute for a token. '+e.message);
  throw e;}
}
// pageSize, and nextPageToken while the answer carries one
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];let token='';
 for(let i=0;i<2000&&rows.length<want;i++){const p=new URLSearchParams(q);p.set('pageSize',String(PAGE));if(token)p.set('nextPageToken',token);
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.data))throw Error('Wrike did not answer with a list of '+what+'.');
  rows.push(...r.data as Obj[]);const next=txt(r.nextPageToken);if(!next||next===token||!r.data.length)break;token=next;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Wrike API v4 (the connected account)',rows});
return {id:'wrike',name:'Wrike',description:'An account\'s own Wrike, read-only: its tasks — title, status, importance, start and due dates, when made, changed and completed — its projects with their status, owners and dates, and its contacts (users and groups), asked with a permanent access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('tasks','Tasks of the account that the token\'s user may see: title, status, importance, how it is scheduled with its start and due, how long it is planned to take, and when made, last changed and completed.',
  {updated_since:opt(str('Only tasks changed at or after this day or moment (UTC), "2026-11-01".',20,DATE)),created_since:opt(str('Only tasks made at or after this day or moment (UTC).',20,DATE)),count:opt(int('How many (default 1,000, up to 100,000). Each 1,000 are one request.',1,100000))},
  async(a,c)=>{const q:[string,string][]=[];if(a.updated_since)q.push(['updatedDate',JSON.stringify({start:moment(a.updated_since)})]);if(a.created_since)q.push(['createdDate',JSON.stringify({start:moment(a.created_since)})]);
   return out('Wrike tasks',(await pages(c,'tasks',q,a.count||1000,'tasks')).map(v=>{const d:Obj=v.dates&&typeof v.dates==='object'?v.dates:{};
    return {id:String(v.id),title:txt(v.title),status:txt(v.status),custom_status_id:txt(v.customStatusId),importance:txt(v.importance),schedule:txt(d.type),start:txt(d.start),due:txt(d.due),duration_minutes:num(d.duration),scope:txt(v.scope),created_at:txt(v.createdDate),updated_at:txt(v.updatedDate),completed_at:txt(v.completedDate),url:txt(v.permalink)};}));}),
 tool('projects','Projects — the folders marked as projects: title, status, owners, start and end dates, when made and completed.',{count:opt(int('How many (default 1,000, up to 100,000). Each 1,000 are one request.',1,100000))},
  async(a,c)=>out('Wrike projects',(await pages(c,'folders',[['project','true']],a.count||1000,'projects')).map(v=>{const p:Obj=v.project&&typeof v.project==='object'?v.project:{};
   return {id:String(v.id),title:txt(v.title),scope:txt(v.scope),status:txt(p.status),custom_status_id:txt(p.customStatusId),owner_ids:ids(p.ownerIds),author_id:txt(p.authorId),start_date:txt(p.startDate),end_date:txt(p.endDate),created_at:txt(p.createdDate),completed_at:txt(p.completedDate),children:Array.isArray(v.childIds)?v.childIds.length:null};}))),
 tool('contacts','Contacts of the account — users, groups and the like: name, kind, email, role, whether an admin, the owner, active, from outside, and job title — the names behind an owner id.',{},
  async(_a,c)=>{const r=await ask(c,'contacts','contacts');if(!Array.isArray(r?.data))throw Error('Wrike did not answer with a list of contacts.');
   return out('Wrike contacts',(r.data as Obj[]).map(v=>{const p:Obj=Array.isArray(v.profiles)&&v.profiles[0]&&typeof v.profiles[0]==='object'?v.profiles[0]:{};
    return {id:String(v.id),name:[v.firstName,v.lastName].filter(Boolean).join(' ')||null,first_name:txt(v.firstName),last_name:txt(v.lastName),kind:txt(v.type),email:txt(p.email)||txt(v.primaryEmail),role:txt(p.role),admin:flag(p.admin),owner:flag(p.owner),active:flag(p.active),external:flag(p.external),title:txt(v.title),company:txt(v.companyName),time_zone:txt(v.timezone),deleted:flag(v.deleted)};}));}),
]};
})();
