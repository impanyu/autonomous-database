import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// PagerDuty, studied 2026-12-23 from its developer documentation (docs.pagerduty.com/developer/): authentication
// (the header "Authorization: Token token=<key>"; account keys, which may be read-only, and user keys), versioning
// (Accept: application/vnd.pagerduty+json;version=2), pagination (limit up to 100, offset, more; offset and limit
// together may not pass 10,000), rest-api-rate-limits (960 requests a minute for a key; 429 with ratelimit-*
// headers), errors, and the reference pages list-incidents, list-services and list-on-calls. There was no account to
// ask, so it was never asked live. An organisation's own PagerDuty, asked at https://api.pagerduty.com with a REST
// API key of theirs. Not read: whether accounts kept in the EU are asked at another address — only api.pagerduty.com
// is in the pages read. Only GET requests are made.
export const pagerduty:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='PAGERDUTY_API_KEY',BASE='https://api.pagerduty.com/',PAGE=100,MOST=10000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const minutes=(from:unknown,to:unknown):number|null=>{const d=(Date.parse(String(to||''))-Date.parse(String(from||'')))/6e4;return Number.isFinite(d)&&d>=0?Math.round(d*10)/10:null;};
const names=(l:unknown):string|null=>(Array.isArray(l)?l:[]).map((x:Obj)=>x?.summary).filter(Boolean).join(', ')||null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/,ID=/^[A-Z0-9]{5,20}$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('PagerDuty is asked with an organisation\'s own key: ask through a connection (connection.connect({source: "pagerduty", secret: "<REST API key>"})).');
 // noCache: the answer is this organisation's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Token token='+key,Accept:'application/vnd.pagerduty+json;version=2'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('PagerDuty did not accept the key of this connection (HTTP 401): it is wrong or was removed. Its user connects again with a current REST API key (Integrations > API Access Keys; a read-only key is enough).');
  if(e.status===402)throw Error('The PagerDuty account of this connection does not have what '+what+' need (HTTP 402): an ability its plan leaves out. '+e.message);
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===400)throw Error('PagerDuty did not take the question about '+what+' (HTTP 400): a span longer than six months, or more than 10,000 rows asked for. '+e.message);
  if(e.status===429)throw Error('PagerDuty is asked too fast (HTTP 429): a key is allowed 960 requests a minute; its answer says when the count starts again (ratelimit-reset). '+e.message);
  throw e;}
}
async function pages(c:ToolCtx,path:string,name:string,q:[string,string][],want:number):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let offset=0;rows.length<want&&offset<MOST;offset+=PAGE){const p=new URLSearchParams(q);p.set('limit',String(Math.min(PAGE,MOST-offset)));p.set('offset',String(offset));
  const r=await ask(c,path+'?'+p,name),got:unknown=r?.[name];if(!Array.isArray(got))throw Error('PagerDuty did not answer with a list of '+name+'.');
  rows.push(...got as Obj[]);if(r.more!==true||!got.length)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'PagerDuty REST API v2 (the connected account)',rows});
return {id:'pagerduty',name:'PagerDuty',description:'An organisation\'s own PagerDuty, read-only: its incidents — what, on which service, how urgent, who it is assigned to, when it was triggered and resolved, how long that took — its services, and who is on call when, asked with a REST API key of the account through a connection.',available:env=>!!env(KEY),tools:[
 tool('incidents','Incidents, the newest first: number, title, status, urgency, priority, the service and its escalation policy, teams, who it is assigned to, when created and resolved, and how many minutes that took. Left to itself PagerDuty lists the last month.',
  {status:opt(oneOf(['triggered','acknowledged','resolved'],'Only incidents in this status.')),urgency:opt(oneOf(['high','low'],'Only incidents of this urgency.')),service:opt(str('Only incidents of this service, by its id (services lists them).',20,ID)),
   since:opt(str('Only incidents created from this day or moment on (UTC), "2026-11-01". With until, six months at most.',20,DATE)),until:opt(str('Only incidents created before this day or moment (UTC).',20,DATE)),count:opt(int('How many (default 500, up to 10,000 — the most PagerDuty pages through). Each 100 are one request.',1,10000))},
  async(a,c)=>{const q:[string,string][]=[['sort_by','created_at:desc'],['time_zone','UTC']];if(a.status)q.push(['statuses[]',a.status]);if(a.urgency)q.push(['urgencies[]',a.urgency]);if(a.service)q.push(['service_ids[]',a.service]);if(a.since)q.push(['since',moment(a.since)]);if(a.until)q.push(['until',moment(a.until)]);
   return out('PagerDuty incidents',(await pages(c,'incidents','incidents',q,a.count||500)).map(v=>({id:String(v.id),number:num(v.incident_number),title:txt(v.title),status:txt(v.status),urgency:txt(v.urgency),priority:txt(v.priority?.summary),service:txt(v.service?.summary),service_id:txt(v.service?.id),
    escalation_policy:txt(v.escalation_policy?.summary),teams:names(v.teams),assigned_to:(Array.isArray(v.assignments)?v.assignments:[]).map((x:Obj)=>x?.assignee?.summary).filter(Boolean).join(', ')||null,alerts:num(v.alert_counts?.all),incident_key:txt(v.incident_key),
    created_at:txt(v.created_at),updated_at:txt(v.updated_at),last_status_change_at:txt(v.last_status_change_at),resolved_at:txt(v.resolved_at),minutes_to_resolve:v.resolved_at?minutes(v.created_at,v.resolved_at):null,url:txt(v.html_url)})));}),
 tool('services','Services — what incidents are raised on: name, status, escalation policy, teams, after how long an incident resolves or is raised again by itself, and when the service was made.',
  {search:opt(str('Only services whose name matches this text.',200)),count:opt(int('How many (default 1,000, up to 10,000). Each 100 are one request.',1,10000))},
  async(a,c)=>out('PagerDuty services',(await pages(c,'services','services',[['sort_by','name'],['time_zone','UTC'],...(a.search?[['query',a.search] as [string,string]]:[])],a.count||1000)).map(v=>({id:String(v.id),name:txt(v.name),status:txt(v.status),escalation_policy:txt(v.escalation_policy?.summary),teams:names(v.teams),
   alert_creation:txt(v.alert_creation),auto_resolve_seconds:num(v.auto_resolve_timeout),acknowledgement_timeout_seconds:num(v.acknowledgement_timeout),integrations:Array.isArray(v.integrations)?v.integrations.length:null,created_at:txt(v.created_at),url:txt(v.html_url)})))),
 tool('oncalls','Who is on call: one row for each person, escalation policy and level, with the schedule it comes from and when the turn starts and ends. Left to itself PagerDuty answers for this moment.',
  {since:opt(str('Turns that overlap a span starting at this day or moment (UTC), "2026-12-24".',20,DATE)),until:opt(str('The end of that span (UTC); not before since.',20,DATE)),count:opt(int('How many (default 1,000, up to 10,000). Each 100 are one request.',1,10000))},
  async(a,c)=>{const q:[string,string][]=[['time_zone','UTC']];if(a.since)q.push(['since',moment(a.since)]);if(a.until)q.push(['until',moment(a.until)]);
   return out('PagerDuty on-calls',(await pages(c,'oncalls','oncalls',q,a.count||1000)).map(v=>({user:txt(v.user?.summary),user_id:txt(v.user?.id),schedule:txt(v.schedule?.summary),schedule_id:txt(v.schedule?.id),escalation_policy:txt(v.escalation_policy?.summary),escalation_policy_id:txt(v.escalation_policy?.id),
    escalation_level:num(v.escalation_level),start:txt(v.start),end:txt(v.end)})));}),
]};
})();
