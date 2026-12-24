import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Mixpanel, studied 2026-12-23 from its reference pages (developer.mixpanel.com/reference now leads to
// docs.mixpanel.com/reference: service-accounts, query-api, list-recent-events — the Query API's "events" —,
// query-top-events, segmentation-query, raw-event-export) and docs.mixpanel.com/docs/data-structure/property-reference/
// default-properties. There was no account to ask, so it was never asked live. A user's own project, asked with a
// service account of theirs sent as HTTP Basic auth (user name: the account's username, password: its secret), with
// project_id on every request, which a service account needs. Hosts by where the project's data lives: mixpanel.com,
// eu.mixpanel.com, in.mixpanel.com for /api/query, and data.mixpanel.com, data-eu.mixpanel.com, data-in.mixpanel.com
// for /api/2.0/export. Counts by day are asked of /api/query/events (event: a JSON array of names) rather than of
// segmentation, which takes one event and which Mixpanel says is in maintenance mode. Every request is a GET; nothing
// is written. What could not be confirmed: the export page lists only the project secret among its ways to sign in,
// yet says project_id is "required if using service account", so a service account is taken to work there; its one
// example event shows only time, $insert_id and mp_processing_time_ms, so distinct_id is not seen in a page that was
// read; time is taken as seconds since 1970 (the example is 1602611311, the page does not say); what the answers to
// a refusal (400, 401, 403) look like is not written on these pages.
export const mixpanel:ProviderDef=(()=>{
const {str,int,oneOf,list,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='MIXPANEL_SERVICE_ACCOUNT';
const HOSTS:Record<string,[string,string]>={us:['mixpanel.com','data.mixpanel.com'],eu:['eu.mixpanel.com','data-eu.mixpanel.com'],in:['in.mixpanel.com','data-in.mixpanel.com']};
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const day=(ms:number)=>new Date(ms).toISOString().slice(0,10);
// The period asked for: both days count. Left out, it ends today (UTC) and is `back` days long.
const period=(a:Obj,back:number):{from:string;to:string}=>{const to=a.until||day(Date.now()),from=a.since||day(Date.parse(to+'T00:00:00Z')-(back-1)*864e5);
 if(from>to)throw Error('since ('+from+') is after until ('+to+').');return {from,to};};
function account(c:ToolCtx):{query:string;data:string;project:string;headers:Record<string,string>}{
 const key=c.env(KEY);
 if(!key)throw Error('Mixpanel is asked with a user\'s own key: ask through a connection (connection.connect({source: "mixpanel", secret: "<service account username>:<its secret>", settings: {project: "<project id>"}})).');
 if(!/^[^:\s]+:\S+$/.test(key))throw Error('The key of this connection is not "<service account username>:<its secret>": its user connects again with both, joined by a colon.');
 const project=String(c.settings?.project||'').trim();
 if(!/^\d{1,15}$/.test(project))throw Error('The connection does not say which project: settings {project: "<project id>"} — the project\'s number, shown in its settings.');
 const region=String(c.settings?.region||'us').trim().toLowerCase(),hosts=HOSTS[region];
 if(!hosts)throw Error('The setting "region" is us, eu or in — where the project\'s data lives; it says "'+region+'".');
 return {query:'https://'+hosts[0]+'/api/query/',data:'https://'+hosts[1]+'/api/2.0/',project,headers:{Authorization:'Basic '+Buffer.from(key,'utf8').toString('base64')}};
}
const refused=(what:string,project:string)=>(e:unknown):never=>{
 if(!(e instanceof PublicHttpError))throw e;
 if(e.status===400)throw Error('Mixpanel did not take the question about '+what+' (HTTP 400): a day is written 2026-12-01, an event by its exact name. '+e.message);
 if(e.status===401)throw Error('Mixpanel did not accept the service account of this connection (HTTP 401): its username or secret is wrong, or it was deleted or has expired. Its user connects again with a current one.');
 if(e.status===403)throw Error('The service account may not read '+what+' of project '+project+' (HTTP 403): it needs a role in that project, and the setting "region" must be where the project\'s data lives (us, eu or in). '+e.message);
 if(e.status===404)throw Error('Mixpanel has no '+what+' for project '+project+' that this service account reaches (HTTP 404): check the settings "project" and "region".');
 if(e.status===429)throw Error('Mixpanel is asked too fast (HTTP 429): counts 60 a minute and 200 an hour, raw events 60 an hour. Ask again later, or for less. '+e.message);
 throw e;};
// noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
async function ask(c:ToolCtx,path:string,q:Record<string,string>,what:string):Promise<Obj>{
 const m=account(c);return await c.http.json(m.query+path+'?'+new URLSearchParams({project_id:m.project,...q}),{headers:m.headers,noCache:true}).catch(refused(what,m.project)) as Obj;
}
const top=async(c:ToolCtx,type:string,limit:number):Promise<Obj[]>=>{const r=await ask(c,'events/top',{type,limit:String(limit)},'today\'s events');return Array.isArray(r?.events)?r.events:[];};
const TYPE=opt(oneOf(['general','unique','average'],'What is counted: general — how many times it happened (default); unique — how many different users did it; average — the average number of times per user.'));
const SINCE=(back:string)=>opt(str('First day of the period, "2026-12-01" (default: '+back+').',10,DAY)),UNTIL=opt(str('Last day of the period, counted too (default: today).',10,DAY));
// What an event carries that Mixpanel's libraries set by themselves, under plainer names; everything else stays in properties.
const KNOWN:Record<string,string>={$insert_id:'insert_id',$city:'city',$region:'region',mp_country_code:'country',$browser:'browser',$os:'os',$device:'device',$current_url:'url',$referring_domain:'referring_domain',mp_lib:'library'};
return {id:'mixpanel',name:'Mixpanel',description:'A user\'s own Mixpanel project, read-only: how often each event happened each day, today\'s most common events, and the raw events of a period, asked with a service account of that user through a connection.',available:env=>!!env(KEY),tools:[
 tool('events_by_day','How often each named event happened each day of a period — one row for each event and day, with the count. Without events, today\'s ten most common ones are taken (one more request).',
  {events:opt(list('The events, by their exact names: ["Signed up", "Purchase"]. Up to 25.',25,255)),since:SINCE('29 days before until'),until:UNTIL,type:TYPE},
  async(a,c)=>{const {from,to}=period(a,30),type=a.type||'general';
   const names:string[]=a.events||(await top(c,type,10)).map(e=>String(e?.event??'')).filter(Boolean);if(!names.length)return {title:'Mixpanel events by day',source:'Mixpanel Query API (the connected project)',rows:[]};
   const r=await ask(c,'events',{event:JSON.stringify(names),type,unit:'day',from_date:from,to_date:to},'event counts');
   const values:Obj=r?.data?.values||{},days:string[]=(Array.isArray(r?.data?.series)?r.data.series.map(String):[...new Set(Object.values(values).flatMap(v=>Object.keys(v||{})))]).sort(),rows:Obj[]=[];
   // a day an event did not happen on is left out of its values: it is a zero
   for(const event of Object.keys(values))for(const d of days)rows.push({event,day:d,count:num(values[event]?.[d])??0});
   return {title:'Mixpanel events by day',source:'Mixpanel Query API (the connected project)',rows};}),
 tool('top_events','Today\'s most common events, the most common first: how often each happened so far today and how that compares with yesterday.',
  {type:TYPE,count:opt(int('How many (default 100, up to 1,000).',1,1000))},
  async(a,c)=>({title:'Mixpanel top events today',source:'Mixpanel Query API (the connected project)',rows:(await top(c,a.type||'general',a.count||100)).map((e,i)=>({rank:i+1,event:txt(e?.event),count:num(e?.amount),change:num(e?.percent_change)}))})),
 tool('events','The raw events of a period, as they were sent: the event\'s name, when it happened, who did it, where and with what, and the rest of what it carries as JSON. At most count events, in no promised order; one request.',
  {since:SINCE('6 days before until'),until:UNTIL,events:opt(list('Only these events, by their exact names. Up to 25.',25,255)),count:opt(int('How many at most (default 1,000, up to 10,000).',1,10000))},
  async(a,c)=>{const {from,to}=period(a,7),m=account(c),want=a.count||1000;
   if(!c.http.text)throw Error('Mixpanel hands raw events over as lines of text, which this way of running the source cannot read.');
   const q=new URLSearchParams({project_id:m.project,from_date:from,to_date:to,limit:String(want),...(a.events?{event:JSON.stringify(a.events)}:{})});
   const body=await c.http.text(m.data+'export?'+q,{headers:{...m.headers,Accept:'text/plain'},noCache:true,timeoutMs:120_000}).catch(refused('raw events',m.project)),rows:Obj[]=[];
   for(const line of String(body||'').split('\n')){if(!line.trim())continue;if(rows.length>=want)break;
    let e:Obj;try{e=JSON.parse(line);}catch{throw Error('Mixpanel did not answer in lines of JSON: '+line.slice(0,120));}
    const p:Obj=e?.properties&&typeof e.properties==='object'?e.properties:{},t=num(p.time),rest:Obj={},row:Obj={event:txt(e?.event),time:t===null?null:new Date(t>1e11?t:t*1000).toISOString(),distinct_id:txt(p.distinct_id??p.$user_id??p.$device_id)};
    for(const name of Object.values(KNOWN))row[name]=null;
    for(const [k,v] of Object.entries(p)){if(k==='time'||k==='distinct_id')continue;if(KNOWN[k])row[KNOWN[k]]=txt(v);else rest[k]=v;}
    rows.push({...row,properties:Object.keys(rest).length?JSON.stringify(rest):null});}
   return {title:'Mixpanel events',source:'Mixpanel Export API (the connected project)',rows};}),
]};
})();
