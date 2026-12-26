import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Better Stack (uptime monitoring and incidents), studied 2026-12-25 from its documentation (betterstack.com/docs/
// uptime/api): getting-started-with-uptime-api (Authorization: Bearer; a team's token made under API tokens >
// Team-based tokens for "Incidents", or a global token, which then needs team_id), list-all-existing-monitors (GET
// /api/v6/monitors: status, page from 1, per_page up to 250; data[].attributes; pagination {first, last, prev,
// next, total_count}) and list-all-incidents (GET /api/v8/incidents: from, to — a date read as its UTC day; to
// needs from — resolved, monitor_id, per_page up to 50), and its published OpenAPI file (betterstack.com/openapi/
// latest/incidents.json), whose first server is https://uptime.betterstack.com with incidents.betterstack.com as
// "Alias host serving the same API". There was no account to ask, so it was never asked live. A team's own
// monitors. No rate limit is published in the pages read. The next page is asked by its number while the answer
// names a next one; the address it gives is not followed. An incident's response body and screenshot, and a
// monitor's request headers, body and passwords, are never read. Only GET requests are made.
export const betterstack:ProviderDef=(()=>{
const {str,int,oneOf,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='BETTERSTACK_API_TOKEN',BASE='https://uptime.betterstack.com/api/';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const list=(v:unknown):string|null=>(Array.isArray(v)?v:[]).filter(t=>typeof t==='string'||typeof t==='number').join(', ')||null;
const DAY=/^\d{4}-\d{2}-\d{2}$/,ID=/^[0-9]{1,20}$/;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Better Stack is asked with a team\'s own key: ask through a connection (connection.connect({source: "betterstack", secret: "<team API token>"})).');
 // noCache: the answer is this team's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Better Stack did not accept the token of this connection (HTTP 401): it is wrong or was removed. Its user connects again with a team\'s token made for Incidents (API tokens > Team-based tokens).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): a team\'s token made for Incidents is the one to give. '+e.message);
  if(e.status===400||e.status===422)throw Error('Better Stack did not take the question about '+what+' (HTTP '+e.status+'): until needs since, and days are written "2026-12-01". '+e.message);
  if(e.status===429)throw Error('Better Stack is asked too fast (HTTP 429): it publishes no figure. '+e.message);
  throw e;}
}
// page by page from 1, while pagination names a next page
async function pages(c:ToolCtx,path:string,q:[string,string][],size:number,want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;page<=2000&&rows.length<want;page++){const p=new URLSearchParams(q);p.set('per_page',String(size));p.set('page',String(page));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.data))throw Error('Better Stack did not answer with a list of '+what+'.');
  rows.push(...r.data as Obj[]);if(!r.pagination?.next||!r.data.length)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Better Stack Uptime API (the connected team)',rows});
return {id:'betterstack',name:'Better Stack',description:'A team\'s own Better Stack uptime monitoring, read-only: its monitors — what each watches, whether it is up, down or paused, how often it checks and from where — and its incidents — what failed, why, when it began, who acknowledged and resolved it — asked with a team\'s API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('monitors','Monitors: name, the address watched, kind, whether up, down, paused, pending, validating or in maintenance, how often it checks, from which regions, when last checked, and which ways it alerts.',
  {status:opt(oneOf(['up','down','paused','pending','maintenance','validating'],'Only monitors in this status.')),count:opt(int('How many (default 1,000, up to 20,000). Each 250 are one request.',1,20000))},
  async(a,c)=>out('Better Stack monitors',(await pages(c,'v6/monitors',a.status?[['status',a.status]]:[],250,a.count||1000,'monitors')).map(m=>{const v:Obj=m.attributes&&typeof m.attributes==='object'?m.attributes:{};
   return {id:String(m.id),name:txt(v.pronounceable_name),url:txt(v.url),type:txt(v.monitor_type),status:txt(v.status),paused:flag(v.paused),check_frequency:num(v.check_frequency),regions:list(v.regions),http_method:txt(v.http_method),expected_status_codes:list(v.expected_status_codes),email:flag(v.email),sms:flag(v.sms),call:flag(v.call),push:flag(v.push),
    ssl_expiration:num(v.ssl_expiration),domain_expiration:num(v.domain_expiration),team:txt(v.team_name),last_checked_at:txt(v.last_checked_at),paused_at:txt(v.paused_at),created_at:txt(v.created_at),updated_at:txt(v.updated_at)};}))),
 tool('incidents','Incidents, the latest begun first: name, the address that failed, the cause, whether started, acknowledged or resolved, the monitor or heartbeat that raised it, when it began, was acknowledged and resolved and by whom.',
  {since:opt(str('Only incidents from this day on (UTC): "2026-12-01".',10,DAY)),until:opt(str('Only incidents up to this day (UTC); needs since.',10,DAY)),resolved:opt(bool('true: only resolved incidents; false: only those still open.')),monitor:opt(str('Only incidents of this monitor, by its id (monitors lists them).',20,ID)),count:opt(int('How many (default 200, up to 10,000). Each 50 are one request.',1,10000))},
  async(a,c)=>{if(a.until&&!a.since)throw Error('Better Stack takes "until" only with "since": name the day the span begins too.');
   const q:[string,string][]=[];if(a.since)q.push(['from',a.since]);if(a.until)q.push(['to',a.until]);if(a.resolved!==undefined)q.push(['resolved',String(a.resolved)]);if(a.monitor)q.push(['monitor_id',a.monitor]);
   return out('Better Stack incidents',(await pages(c,'v8/incidents',q,50,a.count||200,'incidents')).map(m=>{const v:Obj=m.attributes&&typeof m.attributes==='object'?m.attributes:{},rel:Obj=m.relationships&&typeof m.relationships==='object'?m.relationships:{};
    return {id:String(m.id),name:txt(v.name),url:txt(v.url),cause:txt(v.cause),status:txt(v.status),monitor_id:txt(rel.monitor?.data?.id),heartbeat_id:txt(rel.heartbeat?.data?.id),http_method:txt(v.http_method),regions:list(v.regions),team:txt(v.team_name),started_at:txt(v.started_at),acknowledged_at:txt(v.acknowledged_at),acknowledged_by:txt(v.acknowledged_by?.name),resolved_at:txt(v.resolved_at),resolved_by:txt(v.resolved_by?.name)};}));}),
]};
})();
