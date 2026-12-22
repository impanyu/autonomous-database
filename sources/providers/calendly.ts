import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Calendly, studied 2026-12-22 from the API description Calendly publishes (the OpenAPI file behind
// developer.calendly.com/api-docs: users/me, scheduled_events, scheduled_events/{uuid}/invitees, event_types, the
// Count and PageToken parameters, the Cancellation schema, the security schemes); its pages on rate limits and on
// personal access tokens could not be read. There was no account to ask, so it was never asked live. A user's own
// Calendly, asked at https://api.calendly.com with a personal access token of theirs sent as a Bearer token. A list
// answers {collection:[…], pagination:{next_page_token}}: 100 a page at most (count), the next page is
// page_token=<next_page_token>. Things are named by their address (uri); the last part of an event's is its uuid.
// Only the token's own meetings are read (user=<its uri>): those of a whole organisation need an owner's or admin's token.
export const calendly:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='CALENDLY_ACCESS_TOKEN',BASE='https://api.calendly.com/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
const last=(uri:unknown):string=>String(uri||'').split('/').filter(Boolean).pop()||'';
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Calendly is asked with a user\'s own key: ask through a connection (connection.connect({source: "calendly", secret: "<personal access token>"})).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Calendly did not accept the token of this connection (HTTP 401): it is wrong or was revoked. Its user connects again with a current token (Integrations & apps > API & webhooks > Personal access tokens).');
  if(e.status===403)throw Error('The token\'s user may not see '+what+' (HTTP 403). '+e.message);
  if(e.status===404)throw Error('Calendly has no '+what+' that this token reaches (HTTP 404).');
  if(e.status===429)throw Error('Calendly is asked too fast (HTTP 429). '+e.message);
  throw e;}
}
async function list(c:ToolCtx,path:string,want:number,q:Record<string,string>,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];let token='';
 while(rows.length<want){const p=new URLSearchParams({...q,count:String(Math.min(PAGE,want-rows.length))});if(token)p.set('page_token',token);
  const r=await ask(c,path+'?'+p,what);const got:Obj[]=Array.isArray(r?.collection)?r.collection:[];rows.push(...got);
  token=String(r?.pagination?.next_page_token||'');if(!token||!got.length)break;}
 return rows.slice(0,want);
}
const me=async(c:ToolCtx):Promise<Obj>=>{const r=(await ask(c,'users/me','its own user'))?.resource;if(!r?.uri)throw Error('Calendly did not say whose token this is.');return r;};
// The kinds of meeting, by address: an event names its kind only by that.
const kinds=async(c:ToolCtx,user:string):Promise<Map<string,Obj>>=>new Map((await list(c,'event_types',500,{user},'kinds of meeting')).map(t=>[String(t.uri),t]));
async function events(c:ToolCtx,a:Obj,want:number):Promise<{rows:Obj[];kind:Map<string,Obj>}>{
 const u=await me(c),q:Record<string,string>={user:String(u.uri),sort:'start_time:desc'};
 if(a.since)q.min_start_time=moment(a.since);if(a.until)q.max_start_time=moment(a.until);if(a.canceled===true)q.status='canceled';else if(a.canceled===false)q.status='active';
 return {rows:await list(c,'scheduled_events',want,q,'meetings'),kind:await kinds(c,String(u.uri))};
}
const eventRow=(e:Obj,kind:Map<string,Obj>):Obj=>{const k=kind.get(String(e.event_type)),hosts:Obj[]=Array.isArray(e.event_memberships)?e.event_memberships:[],loc=e.location||{};
 const mins=e.start_time&&e.end_time?Math.round((Date.parse(e.end_time)-Date.parse(e.start_time))/6e4):null;
 return {id:last(e.uri),name:txt(e.name),kind:txt(k?.name)||txt(e.name),status:txt(e.status),starts:txt(e.start_time),ends:txt(e.end_time),minutes:Number.isFinite(mins as number)?mins:null,host:hosts.map(h=>h?.user_name).filter(Boolean).join(', ')||null,host_email:txt(hosts[0]?.user_email),
  place:txt(loc.type),where:txt(loc.join_url||loc.location),invitees:num(e.invitees_counter?.active),seats:num(e.invitees_counter?.limit),canceled_by:txt(e.cancellation?.canceled_by),canceled_why:txt(e.cancellation?.reason),notes:txt(e.meeting_notes_plain),created_at:txt(e.created_at),updated_at:txt(e.updated_at)};};
const ARGS={since:opt(str('Only meetings that start on or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only meetings that start before this day or moment (UTC).',20,DATE)),canceled:opt(bool('true: only canceled ones; false: only those not canceled. Left out: both.'))};
return {id:'calendly',name:'Calendly',description:'A user\'s own Calendly, read-only: the meetings booked with them — what kind, when, with whom, where, whether canceled and why — and who booked each, with their answers to the booking questions, asked with that user\'s personal access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('meetings','Meetings booked with the token\'s user, latest first: what kind each is, when it starts and ends, who hosts it, where it is held, how many were invited, and whether it was canceled and why.',
  {...ARGS,count:opt(int('How many (default 500, up to 20,000). Each 100 is one request.',1,20000))},
  async(a,c)=>{const {rows,kind}=await events(c,a,a.count||500);return {title:'Calendly meetings',source:'Calendly API v2 (the connected account)',rows:rows.map(e=>eventRow(e,kind))};}),
 tool('bookings','Who booked each meeting, latest meeting first — one row for each person invited: their name and email, the meeting and when it is, whether they canceled or did not show, what they answered to the booking questions, where they came from, and what they paid. Each meeting is one more request.',
  {...ARGS,count:opt(int('How many meetings are read (default 200, up to 2,000). Each is one request.',1,2000))},
  async(a,c)=>{const {rows:evs,kind}=await events(c,a,a.count||200),rows:Obj[]=[];
   for(const e of evs){const m=eventRow(e,kind);
    for(const i of await list(c,'scheduled_events/'+encodeURIComponent(m.id)+'/invitees',PAGE,{},'the people invited to meeting '+m.id)){const qa:Obj[]=Array.isArray(i.questions_and_answers)?i.questions_and_answers:[],t=i.tracking||{},canceled=i.status==='canceled'||m.status==='canceled';
     rows.push({id:last(i.uri),name:txt(i.name)||[i.first_name,i.last_name].filter(Boolean).join(' ')||txt(i.email),email:txt(i.email),meeting:m.id,kind:m.kind,starts:m.starts,ends:m.ends,minutes:m.minutes,host:m.host,place:m.place,where:m.where,
      status:canceled?'canceled':i.no_show?'no show':m.starts&&Date.parse(m.starts)<Date.now()?'held':'booked',canceled_by:txt(i.cancellation?.canceled_by||m.canceled_by),canceled_why:txt(i.cancellation?.reason||m.canceled_why),rescheduled:i.rescheduled===true,
      answers:qa.map(x=>String(x?.question||'').trim()+': '+String(x?.answer??'').trim()).filter(x=>x!==': ').join('\n')||null,timezone:txt(i.timezone),source:txt(t.utm_source),medium:txt(t.utm_medium),campaign:txt(t.utm_campaign),paid:i.payment?.successful===false?null:num(i.payment?.amount),currency:txt(i.payment?.currency),booked_at:txt(i.created_at),updated_at:txt(i.updated_at)});}}
   return {title:'Calendly bookings',source:'Calendly API v2 (the connected account)',rows};}),
]};
})();
