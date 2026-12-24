import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Aircall (business phone), studied 2026-12-23 from its API reference (developers.aircall.io/api-references):
// "Basic Auth – Aircall customers" (HTTP Basic: the api_id as the name and the api_token as the password, made in
// the company's settings under API Keys; https://api.aircall.io/v1), "Pagination" (page, per_page up to 50; meta
// with next_page_link; calls stop at 10,000 items — narrow with from), "Rate limiting" (120 requests a minute for a
// company; X-AircallApi-* headers; 429), "List all Calls" (from, to, order; six months of history), "List all
// Users" of User V2 (V1 was announced to end on 2026-09-30) and "List all Numbers". There was no account to ask, so
// it was never asked live. A company's own Aircall. Call times come as UNIX timestamps — the examples have ten
// digits, read as seconds — and are made ISO 8601. The addresses of recordings and voicemails, good for an hour,
// are not read. Only GET requests are made.
export const aircall:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='AIRCALL_API_KEY',BASE='https://api.aircall.io/',PAGE=50,MOST=10000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const when=(v:unknown):string|null=>typeof v==='number'&&v>0?new Date(v*1000).toISOString():null;
const secs=(d:string):string=>String(Math.floor(Date.parse(d.length===10?d+'T00:00:00Z':d)/1000));
const names=(v:unknown):string|null=>(Array.isArray(v)?v:[]).map((t:Obj)=>t?.name).filter(Boolean).join(', ')||null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Aircall is asked with a company\'s own key: ask through a connection (connection.connect({source: "aircall", secret: "<api id>:<api token>"})).');
 if(!/^[^:\s]+:[^:\s]+$/.test(key))throw Error('The key of this connection is not "<api id>:<api token>": the two values shown once when an API key is added in the company\'s Aircall settings, joined by a colon. Its user connects again.');
 // noCache: the answer is this company's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Basic '+Buffer.from(key,'utf8').toString('base64'),Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401||e.status===403)throw Error('Aircall did not accept the key of this connection for '+what+' (HTTP '+e.status+'): the api id or token is wrong, or the key was deleted. Its user connects again with a current key (the company\'s settings > API Keys).');
  if(e.status===429)throw Error('Aircall is asked too fast (HTTP 429): a company is allowed 120 requests a minute; its answer says when the count starts again (X-AircallApi-Reset). '+e.message);
  throw e;}
}
// page and per_page, while meta names a next page
async function pages(c:ToolCtx,path:string,name:string,q:[string,string][],want:number):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;page<=MOST/PAGE&&rows.length<want;page++){const p=new URLSearchParams(q);p.set('per_page',String(PAGE));p.set('page',String(page));
  const r=await ask(c,path+'?'+p,name),got:unknown=r?.[name];if(!Array.isArray(got))throw Error('Aircall did not answer with a list of '+name+'.');
  rows.push(...got as Obj[]);if(!r.meta?.next_page_link||!got.length)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Aircall Public API (the connected company)',rows});
return {id:'aircall',name:'Aircall',description:'A company\'s own Aircall, read-only: its phone calls — inbound or outbound, answered or missed and why, how long, which number and which agent — and its users and numbers, asked with an API key of the company through a connection.',available:env=>!!env(KEY),tools:[
 tool('calls','Phone calls of the last six months: direction, whether answered or missed and why, when it began, was answered and ended, how long it lasted and how long was talked, the outside number, the Aircall number and the agent, tags and teams.',
  {since:opt(str('Only calls begun at or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only calls begun at or before this day or moment (UTC).',20,DATE)),order:opt(oneOf(['desc','asc'],'desc (default here): the newest first; asc: the oldest first.')),count:opt(int('How many (default 500, up to 10,000 — Aircall lists no further; narrow with since and until). Each 50 are one request.',1,MOST))},
  async(a,c)=>{const q:[string,string][]=[['order',a.order||'desc']];if(a.since)q.push(['from',secs(a.since)]);if(a.until)q.push(['to',secs(a.until)]);
   return out('Aircall calls',(await pages(c,'v1/calls','calls',q,a.count||500)).map(v=>{const start=num(v.started_at),ans=num(v.answered_at),end=num(v.ended_at);
    return {id:String(v.id),direction:txt(v.direction),status:txt(v.status),answered:ans!==null&&ans>0,missed_call_reason:txt(v.missed_call_reason),started_at:when(start),answered_at:when(ans),ended_at:when(end),duration_seconds:num(v.duration),talk_seconds:ans&&end&&end>=ans?end-ans:null,
     raw_digits:txt(v.raw_digits),number:txt(v.number?.name),number_digits:txt(v.number?.digits),user:txt(v.user?.name),user_email:txt(v.user?.email),assigned_to:txt(v.assigned_to?.name),transferred_to:txt(v.transferred_to?.name),tags:names(v.tags),teams:names(v.teams),comments:Array.isArray(v.comments)?v.comments.length:null,archived:flag(v.archived)};}));}),
 tool('users','The users (agents) of the company: name, email, whether available, time zone, language, extension, wrap-up time and when the account was made.',{},
  async(_a,c)=>out('Aircall users',(await pages(c,'v2/users','users',[],100000)).map(v=>({id:String(v.id),name:txt(v.name),email:txt(v.email),available:flag(v.available),availability_status:txt(v.availability_status),substatus:txt(v.substatus),time_zone:txt(v.time_zone),language:txt(v.language),extension:txt(v.extension),wrap_up_seconds:num(v.wrap_up_time),created_at:txt(v.created_at)})))),
 tool('numbers','The phone numbers of the company: name, the number, country, time zone, whether open, whether calls are recorded, and when it was added.',{},
  async(_a,c)=>out('Aircall numbers',(await pages(c,'v1/numbers','numbers',[],100000)).map(v=>({id:String(v.id),name:txt(v.name),digits:txt(v.digits),country:txt(v.country),time_zone:txt(v.time_zone),availability_status:txt(v.availability_status),recording:flag(v.live_recording_activated),priority:num(v.priority),created_at:txt(v.created_at)})))),
]};
})();
