import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Opsgenie (alerting and on-call), studied 2026-12-23 from its documentation (docs.opsgenie.com, read as the pages'
// markdown): api-overview (https://api.opsgenie.com, and https://api.eu.opsgenie.com for the EU instance; the banner
// that Atlassian ends support for Opsgenie), authentication ("Authorization: GenieKey <key>"), api-key-management
// and api-access-management (which keys read what; a read-only key), pagination (limit up to 100, offset,
// paging.next), response (data, took, requestId; 401, 402, 403, 429), api-rate-limiting (by plan and kind of
// request, no fixed figures), alert-api (List Alerts: query, sort, order; offset and limit together stay under
// 20,000), alerts-search-query-help, incident-api (List Incidents; Standard and Enterprise plans) and team-api
// (List Teams, not paged). There was no account to ask, so it was never asked live. Atlassian's announcement gives
// 2027-04-05 as the day Opsgenie is shut off: this source ends then. Not written in the pages read: the unit of an
// alert's report.ackTime and closeTime — given as they come. Only GET requests are made.
export const opsgenie:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='OPSGENIE_API_KEY',PAGE=100,MOST=19900;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const list=(v:unknown):string|null=>(Array.isArray(v)?v:[]).filter(t=>typeof t==='string').join(', ')||null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const ms=(d:string):number=>Date.parse(d.length===10?d+'T00:00:00Z':d);
const baseOf=(c:ToolCtx):string=>{const r=String(c.settings?.region||'').trim().toLowerCase();
 if(r&&r!=='us'&&r!=='eu')throw Error('The setting "region" of an Opsgenie connection is "eu" for an account on the EU instance, or is left out.');
 return r==='eu'?'https://api.eu.opsgenie.com/':'https://api.opsgenie.com/';};
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Opsgenie is asked with an account\'s own key: ask through a connection (connection.connect({source: "opsgenie", secret: "<API key>"}); for an account on the EU instance add settings: {region: "eu"}).');
 // noCache: the answer is this account's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(baseOf(c)+path,{headers:{Authorization:'GenieKey '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Opsgenie did not accept the key of this connection (HTTP 401): it is wrong, its integration is disabled, or the account is on the other instance (settings: {region: "eu"}). Its user connects again with a current key (Settings > API key management).');
  if(e.status===402)throw Error('The account\'s Opsgenie plan leaves out '+what+' (HTTP 402).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403): it needs the access right Read — and, for teams, access to configurations; a team\'s own key reads that team\'s alerts only. '+e.message);
  if(e.status===400||e.status===422)throw Error('Opsgenie did not take the question about '+what+' (HTTP '+e.status+'): perhaps the query is not written as it reads them ("status: open AND priority: P1"). '+e.message);
  if(e.status===429)throw Error('Opsgenie is asked too fast (HTTP 429): the limit goes by plan and kind of request, by the minute and by the second. '+e.message);
  throw e;}
}
// limit and offset, until a page is not full; offset and limit together stay under 20,000
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let offset=0;offset<MOST&&rows.length<want;offset+=PAGE){const p=new URLSearchParams(q);p.set('limit',String(PAGE));p.set('offset',String(offset));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.data))throw Error('Opsgenie did not answer with a list of '+what+'.');
  rows.push(...r.data as Obj[]);if(r.data.length<PAGE)break;}
 return rows.slice(0,want);
}
// the parts of a query, joined as Opsgenie reads them
const query=(parts:(string|null|undefined|false)[]):string=>parts.filter(Boolean).map(p=>'('+p+')').join(' AND ');
const out=(title:string,rows:Obj[])=>({title,source:'Opsgenie API (the connected account)',rows});
const COUNT=opt(int('How many (default 500, up to 19,900 — Opsgenie lists no further; narrow with since or the query). Each 100 are one request.',1,MOST));
const QUERY=opt(str('A search in Opsgenie\'s own words, as in its search box: "priority: P1 AND tag: database".',500));
return {id:'opsgenie',name:'Opsgenie',description:'An account\'s own Opsgenie, read-only (Atlassian shuts Opsgenie off on 2027-04-05): its alerts — message, whether open, acknowledged, priority, source, owner, tags, how often it occurred, who acknowledged and closed it — its incidents and its teams, asked with an API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('alerts','Alerts, the newest first: message, whether open or closed, acknowledged, seen, snoozed, priority, source, owner, tags, how often it occurred and when last, the integration it came through, who acknowledged and closed it, and when made and last changed.',
  {status:opt(oneOf(['open','closed'],'Only alerts in this status.')),since:opt(str('Only alerts made at or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only alerts made before this day or moment (UTC).',20,DATE)),query:QUERY,count:COUNT},
  async(a,c)=>{const q:[string,string][]=[['sort','createdAt'],['order','desc']],w=query([a.status&&'status: '+a.status,a.since&&'createdAt >= '+ms(a.since),a.until&&'createdAt < '+ms(a.until),a.query]);if(w)q.push(['query',w]);
   return out('Opsgenie alerts',(await pages(c,'v2/alerts',q,a.count||500,'alerts')).map(v=>{const rep:Obj=v.report&&typeof v.report==='object'?v.report:{};
    return {id:String(v.id),tiny_id:txt(v.tinyId),alias:txt(v.alias),message:txt(v.message),status:txt(v.status),acknowledged:flag(v.acknowledged),seen:flag(v.isSeen),snoozed:flag(v.snoozed),snoozed_until:txt(v.snoozedUntil),priority:txt(v.priority),source:txt(v.source),owner:txt(v.owner),tags:list(v.tags),occurrences:num(v.count),
     integration:txt(v.integration?.name),integration_type:txt(v.integration?.type),responders:Array.isArray(v.responders)?v.responders.length:null,ack_time:num(rep.ackTime),close_time:num(rep.closeTime),acknowledged_by:txt(rep.acknowledgedBy),closed_by:txt(rep.closedBy),created_at:txt(v.createdAt),updated_at:txt(v.updatedAt),last_occurred_at:txt(v.lastOccurredAt)};}));}),
 tool('incidents','Incidents, the newest first (Standard and Enterprise plans): message, status, priority, tags, how many responders and services are involved, and when made and last changed.',
  {status:opt(oneOf(['open','resolved','closed'],'Only incidents in this status.')),since:opt(str('Only incidents made at or after this day or moment (UTC), "2026-11-01".',20,DATE)),query:QUERY,count:COUNT},
  async(a,c)=>{const q:[string,string][]=[['sort','createdAt'],['order','desc']],w=query([a.status&&'status: '+a.status,a.since&&'createdAt >= '+ms(a.since),a.query]);if(w)q.push(['query',w]);
   return out('Opsgenie incidents',(await pages(c,'v1/incidents',q,a.count||500,'incidents')).map(v=>({id:String(v.id),tiny_id:txt(v.tinyId),message:txt(v.message),status:txt(v.status),priority:txt(v.priority),tags:list(v.tags),responders:Array.isArray(v.responders)?v.responders.length:null,services:Array.isArray(v.impactedServices)?v.impactedServices.length:null,created_at:txt(v.createdAt),updated_at:txt(v.updatedAt)})));}),
 tool('teams','The teams of the account: name and description.',{},
  async(_a,c)=>{const r=await ask(c,'v2/teams','teams');if(!Array.isArray(r?.data))throw Error('Opsgenie did not answer with a list of teams.');
   return out('Opsgenie teams',(r.data as Obj[]).map(v=>({id:String(v.id),name:txt(v.name),description:txt(v.description)})));}),
]};
})();
