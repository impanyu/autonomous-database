import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Render (application hosting), studied 2026-12-25 from its API reference (api-docs.render.com/reference, read as
// the pages' own markdown): authentication (an API key made under Account Settings, limited to one workspace and to
// the permissions it was given, sent as Authorization: Bearer), pagination (limit — default 20, most 100 — and
// cursor: each item of a list comes paired with its cursor, and the next page is asked with the cursor of the last),
// rate-limiting (GET requests share 400 a minute — logs apart; Ratelimit-Limit, -Remaining and -Reset; 429),
// list-services (GET https://api.render.com/v1/services: type, suspended, …) and list-deploys (GET /services/
// {serviceId}/deploys: status, createdAfter, createdBefore, …). There was no account to ask, so it was never asked
// live. A workspace's own services. Not written in the pages read: how a list ends (it is read until a page is
// not full) and the order of the rows. A service's environment variables, registry credentials and details by kind
// are not read. Only GET requests are made.
export const render:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='RENDER_API_KEY',BASE='https://api.render.com/v1/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/,SERVICE=/^[A-Za-z0-9-]{1,60}$/;
const iso=(d:string):string=>d.length===10?d+'T00:00:00Z':d;
const STATUS=['created','queued','build_in_progress','update_in_progress','live','deactivated','build_failed','update_failed','canceled','pre_deploy_in_progress','pre_deploy_failed'] as const;
async function ask(c:ToolCtx,path:string,what:string):Promise<unknown>{
 const key=c.env(KEY);
 if(!key)throw Error('Render is asked with a workspace\'s own key: ask through a connection (connection.connect({source: "render", secret: "<API key>"})).');
 // noCache: the answer is this workspace's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Render did not accept the key of this connection (HTTP 401): it is wrong or was revoked. Its user connects again with a current API key (Account Settings > API Keys).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403): it was not given Read access to them. '+e.message);
  if(e.status===404)throw Error('Render has no '+what+' (HTTP 404): the service is not one of the key\'s workspace (services lists them).');
  if(e.status===400)throw Error('Render did not take the question about '+what+' (HTTP 400): a filter it does not know. '+e.message);
  if(e.status===429)throw Error('Render is asked too fast (HTTP 429): 400 GET requests a minute; its answer says when the count starts again (Ratelimit-Reset). '+e.message);
  throw e;}
}
// limit and cursor: the cursor paired with the last item received, until a page is not full
async function pages(c:ToolCtx,path:string,q:[string,string][],inner:string,want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];let cursor='';
 for(let i=0;i<2000&&rows.length<want;i++){const p=new URLSearchParams(q);p.set('limit',String(PAGE));if(cursor)p.set('cursor',cursor);
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r))throw Error('Render did not answer with a list of '+what+'.');
  rows.push(...(r as Obj[]).map(x=>x?.[inner]).filter(x=>x&&typeof x==='object') as Obj[]);
  const next=txt((r as Obj[])[r.length-1]?.cursor);if(r.length<PAGE||!next||next===cursor)break;cursor=next;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Render API (the connected workspace)',rows});
return {id:'render',name:'Render',description:'A workspace\'s own Render, read-only: its services — web services, static sites, workers, cron jobs — with where each one\'s code comes from and whether it is suspended, and a service\'s deploys — status, what set it off, the commit, when it began and ended — asked with an API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('services','The services the key may see: name, kind, whether suspended, the repository and branch it is built from, when it deploys by itself, and when it was made and last changed.',
  {type:opt(oneOf(['static_site','web_service','private_service','background_worker','cron_job'],'Only services of this kind.')),suspended:opt(oneOf(['suspended','not_suspended'],'Only services that are, or are not, suspended.')),count:opt(int('How many (default 500, up to 10,000). Each 100 are one request.',1,10000))},
  async(a,c)=>{const q:[string,string][]=[];if(a.type)q.push(['type',a.type]);if(a.suspended)q.push(['suspended',a.suspended]);
   return out('Render services',(await pages(c,'services',q,'service',a.count||500,'services')).map(v=>({id:String(v.id),name:txt(v.name),type:txt(v.type),slug:txt(v.slug),suspended:txt(v.suspended),auto_deploy:txt(v.autoDeployTrigger)||txt(v.autoDeploy),repo:txt(v.repo),branch:txt(v.branch),root_dir:txt(v.rootDir),image_path:txt(v.imagePath),owner_id:txt(v.ownerId),environment_id:txt(v.environmentId),
    notify_on_fail:txt(v.notifyOnFail),url:txt(v.dashboardUrl),created_at:txt(v.createdAt),updated_at:txt(v.updatedAt)})));}),
 tool('deploys','The deploys of one service: status, what set it off (a new commit, a person, a rollback …), the commit and its message, and when it was made, began and ended.',
  {service:str('The service, by its id (services lists them): "srv-…".',60,SERVICE),status:opt(oneOf(STATUS,'Only deploys in this status: "live", "build_failed".')),since:opt(str('Only deploys made after this day or moment (UTC), "2026-12-01".',20,DATE)),until:opt(str('Only deploys made before this day or moment (UTC).',20,DATE)),count:opt(int('How many (default 200, up to 5,000). Each 100 are one request.',1,5000))},
  async(a,c)=>{const q:[string,string][]=[];if(a.status)q.push(['status',a.status]);if(a.since)q.push(['createdAfter',iso(a.since)]);if(a.until)q.push(['createdBefore',iso(a.until)]);
   return out('Render deploys of '+a.service,(await pages(c,'services/'+encodeURIComponent(a.service)+'/deploys',q,'deploy',a.count||200,'deploys of service '+a.service)).map(v=>({service_id:String(a.service),id:String(v.id),status:txt(v.status),trigger:txt(v.trigger),commit_id:txt(v.commit?.id),commit_message:txt(v.commit?.message),commit_at:txt(v.commit?.createdAt),
    started_at:txt(v.startedAt),finished_at:txt(v.finishedAt),created_at:txt(v.createdAt),updated_at:txt(v.updatedAt)})));}),
]};
})();
