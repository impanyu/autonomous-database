import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Zendesk Support, studied 2026-12-22 from developer.zendesk.com/api-reference (security and auth, pagination, rate
// limits, tickets, ticket metrics, users, organizations, satisfaction ratings; no account: never asked live). A user's
// own help desk, asked at https://<subdomain>.zendesk.com/api/v2/ with an API token: HTTP Basic auth, the user name
// "<email>/token", the password the token (a connection keeps both as its secret, "<email>:<token>"). Lists are read by cursor: page[size] (100 at most), then page[after] with
// meta.after_cursor while meta.has_more. The list of tickets leaves out archived tickets, and is sorted by sort
// ("-updated_at": last changed first). Times of a ticket's handling are in its metrics, a list of their own.
export const zendesk:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='ZENDESK_API_TOKEN',PAGE=100;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;
const moment=(s:string,end:boolean)=>s.length===10?s+(end?'T23:59:59Z':'T00:00:00Z'):/(Z|[+-]\d{2}:\d{2})$/.test(s)?s:s+(s.length===16?':00Z':'Z');
type Desk={root:string;headers:Record<string,string>;sub:string};
function open(c:ToolCtx):Desk{
 const key=c.env(KEY);
 if(!key)throw Error('Zendesk is asked with a user\'s own token: ask through a connection (connection.connect({source: "zendesk", secret: "<email>:<API token>", settings: {subdomain: "<yours>"}})).');
 const sub=String(c.settings?.subdomain||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\.zendesk\.com.*$/,'');
 if(!/^[a-z0-9][a-z0-9-]{0,62}$/.test(sub))throw Error('The connection does not say which help desk: settings {subdomain: "<yours>"}, the first part of its address (yours.zendesk.com).');
 // The secret of a connection is the address of the Zendesk user and their token, as one: "<email>:<token>".
 const cut=key.indexOf(':'),email=cut>0?key.slice(0,cut).trim().replace(/\/token$/,''):'',token=cut>0?key.slice(cut+1).trim():'';
 if(!/^[^\s@:]+@[^\s@:]+$/.test(email)||!token)throw Error('The secret of this connection is not "<email>:<API token>" — the address of the Zendesk user the token is used with, a colon, the token. Its user connects again.');
 return {root:'https://'+sub+'.zendesk.com/api/v2/',headers:{Authorization:'Basic '+Buffer.from(email+'/token:'+token,'utf8').toString('base64')},sub};
}
// One list by cursor, page after page: `at` is the name the answer keeps its objects under; `more` says of each page
// whether to read on (a list sorted newest first is left once it is older than what was asked).
async function list(c:ToolCtx,d:Desk,path:string,at:string,want:number,filters:Record<string,unknown>,more:(page:Obj[])=>boolean=()=>true):Promise<Obj[]>{
 const fixed=Object.entries(filters).filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>[k,String(v)]);
 const rows:Obj[]=[];let after='';
 for(let pages=0;rows.length<want&&pages<1000;pages++){
  const p=new URLSearchParams(fixed as [string,string][]);p.set('page[size]',String(PAGE));if(after)p.set('page[after]',after);
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(d.root+path+'?'+p,{headers:d.headers,noCache:true}).catch((e:unknown)=>{
   if(e instanceof PublicHttpError&&e.status===401)throw Error('Zendesk did not accept the token of this connection (HTTP 401): the token or the email is wrong, or token access is turned off in the Admin Center. Its user connects again.');
   if(e instanceof PublicHttpError&&e.status===403)throw Error('Zendesk refused this at '+d.sub+'.zendesk.com (HTTP 403): the user of the token may not read '+path+' (satisfaction ratings are for admins; an agent with a narrow role sees less).');
   if(e instanceof PublicHttpError&&e.status===404)throw Error('There is no '+path+' at '+d.sub+'.zendesk.com (HTTP 404): check the subdomain of the connection.');
   throw e;}) as Obj;
  const got:Obj[]=Array.isArray(r?.[at])?r[at]:[];rows.push(...got);
  after=String(r?.meta?.after_cursor||'');
  if(!got.length||r?.meta?.has_more!==true||!after||!more(got))break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Zendesk Support API v2 (the connected help desk)',rows});
const both=(v:unknown,which:'calendar'|'business'):number|null=>num((v as Obj|null|undefined)?.[which]);
const count=opt(int('How many (default 500, up to 100,000). Each 100 is one request.',1,100000));
return {id:'zendesk',name:'Zendesk Support',description:'A user\'s own Zendesk help desk, read-only: tickets, how long each took (first reply, resolution), the people and organizations who ask, and how satisfied they said they were — asked with an API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('tickets','Tickets, last changed first: subject, status, priority, who asked, who has it, its tags and channel.',
  {status:opt(oneOf(['new','open','pending','hold','solved','closed'],'Only tickets in this status.')),changed_from:opt(str('Only tickets changed on or after this day or moment (UTC): what is new since the last time.',30,DATE)),count},
  async(a,c)=>{const d=open(c),want=a.count||500,from=a.changed_from?Date.parse(moment(a.changed_from,false)):null;
   const keep=(x:Obj)=>(!a.status||x.status===a.status)&&(from===null||Date.parse(String(x.updated_at))>=from);
   // The list takes no filter: it is read newest change first, and left once enough are had or a page is all older than asked.
   let had=0;const raw=await list(c,d,'tickets','tickets',a.status||from!==null?100000:want,{sort:'-updated_at'},page=>{had+=page.filter(keep).length;return had<want&&!(from!==null&&page.every(x=>Date.parse(String(x.updated_at))<from));});
   const got=raw.filter(keep);
   return out('Zendesk tickets',got.slice(0,want).map(x=>({id:x.id,subject:txt(x.subject),description:txt(x.description),status:x.status??null,priority:x.priority??null,type:x.type??null,requester_id:x.requester_id??null,submitter_id:x.submitter_id??null,assignee_id:x.assignee_id??null,
    group_id:x.group_id??null,organization_id:x.organization_id??null,brand_id:x.brand_id??null,channel:txt(x.via?.channel),tags:Array.isArray(x.tags)?x.tags.join(', ')||null:null,satisfaction:txt(x.satisfaction_rating?.score),is_public:x.is_public??null,has_incidents:x.has_incidents??null,
    external_id:txt(x.external_id),created_at:txt(x.created_at),updated_at:txt(x.updated_at),due_at:txt(x.due_at),url:'https://'+d.sub+'.zendesk.com/agent/tickets/'+x.id})));}),
 tool('ticket_metrics','How each ticket was handled: minutes to the first reply and to resolution (by the clock and in business hours), how long it waited on the agent and on the requester, replies, reopens, and when it was assigned and solved.',{count},
  async(a,c)=>{const d=open(c);return out('Zendesk ticket metrics',(await list(c,d,'ticket_metrics','ticket_metrics',a.count||500,{})).map(x=>({id:x.id,ticket_id:x.ticket_id??null,
   first_reply_minutes:both(x.reply_time_in_minutes,'calendar'),first_reply_business_minutes:both(x.reply_time_in_minutes,'business'),first_resolution_minutes:both(x.first_resolution_time_in_minutes,'calendar'),first_resolution_business_minutes:both(x.first_resolution_time_in_minutes,'business'),
   full_resolution_minutes:both(x.full_resolution_time_in_minutes,'calendar'),full_resolution_business_minutes:both(x.full_resolution_time_in_minutes,'business'),agent_wait_minutes:both(x.agent_wait_time_in_minutes,'calendar'),requester_wait_minutes:both(x.requester_wait_time_in_minutes,'calendar'),on_hold_minutes:both(x.on_hold_time_in_minutes,'calendar'),
   replies:num(x.replies),reopens:num(x.reopens),assignee_stations:num(x.assignee_stations),group_stations:num(x.group_stations),assigned_at:txt(x.assigned_at),initially_assigned_at:txt(x.initially_assigned_at),solved_at:txt(x.solved_at),status_updated_at:txt(x.status_updated_at),latest_comment_added_at:txt(x.latest_comment_added_at),created_at:txt(x.created_at),updated_at:txt(x.updated_at)})));}),
 tool('users','The people of the help desk: those who ask (end users) and those who answer (agents, admins).',{role:opt(oneOf(['end-user','agent','admin'],'Only people in this role.')),count},
  async(a,c)=>{const d=open(c);return out('Zendesk users',(await list(c,d,'users','users',a.count||500,{role:a.role})).map(x=>({id:x.id,name:txt(x.name),email:txt(x.email),phone:txt(x.phone),role:x.role??null,organization_id:x.organization_id??null,active:x.active??null,suspended:x.suspended??null,verified:x.verified??null,
   time_zone:txt(x.iana_time_zone||x.time_zone),locale:txt(x.locale),tags:Array.isArray(x.tags)?x.tags.join(', ')||null:null,external_id:txt(x.external_id),last_login_at:txt(x.last_login_at),created_at:txt(x.created_at),updated_at:txt(x.updated_at)})));}),
 tool('organizations','The organizations people who ask belong to: name, the domains of their mail, tags.',{count},
  async(a,c)=>{const d=open(c);return out('Zendesk organizations',(await list(c,d,'organizations','organizations',a.count||500,{})).map(x=>({id:x.id,name:txt(x.name),domains:Array.isArray(x.domain_names)?x.domain_names.join(', ')||null:null,details:txt(x.details),notes:txt(x.notes),group_id:x.group_id??null,
   tags:Array.isArray(x.tags)?x.tags.join(', ')||null:null,external_id:txt(x.external_id),created_at:txt(x.created_at),updated_at:txt(x.updated_at)})));}),
 tool('satisfaction_ratings','What people said after their ticket was solved: good or bad, with their comment — every change of a rating over a ticket\'s life.',
  {score:opt(oneOf(['offered','unoffered','received','received_with_comment','received_without_comment','good','good_with_comment','good_without_comment','bad','bad_with_comment','bad_without_comment'],'Only ratings of this kind.')),
   from:opt(str('Made on or after this day or moment (UTC).',30,DATE)),to:opt(str('Made on or before this day or moment (UTC); a day covers the whole day.',30,DATE)),count},
  async(a,c)=>{const d=open(c);return out('Zendesk satisfaction ratings',(await list(c,d,'satisfaction_ratings','satisfaction_ratings',a.count||500,{score:a.score,...(a.from?{start_time:Math.floor(Date.parse(moment(a.from,false))/1000)}:{}),...(a.to?{end_time:Math.floor(Date.parse(moment(a.to,true))/1000)}:{})}))
   .map(x=>({id:x.id,ticket_id:x.ticket_id??null,score:x.score??null,comment:txt(x.comment),reason:txt(x.reason),requester_id:x.requester_id??null,assignee_id:x.assignee_id??null,group_id:x.group_id??null,created_at:txt(x.created_at),updated_at:txt(x.updated_at)})));}),
]};
})();
