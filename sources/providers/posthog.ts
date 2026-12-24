import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// PostHog, studied 2026-12-23 from posthog.com/docs/api (hosts, rate limits, paging), /docs/api/personal-api-keys,
// /docs/api/queries (the query endpoint: limits, no OFFSET, what it is for), /docs/data-warehouse/sql and /docs/data/
// events (the events table and the properties PostHog's libraries set), and from the API description PostHog
// publishes (the OpenAPI file at us.posthog.com/api/schema/: events, persons, insights, query, HogQLQuery and its
// answer). The reference pages /docs/api/events, /persons, /insights and /query themselves would not open as text.
// There was no account to ask, so it was never asked live. A user's own project, asked at https://<host>/api/projects/
// <project>/ with a personal API key of theirs sent as a Bearer token; the host is us.posthog.com, eu.posthog.com or
// the user's own (not the us.i./eu.i. hosts, which only take events in). People and saved insights are lists read
// with GET: {results:[…], next}, 100 a page here (limit, offset), on while next is given. Events and the daily counts
// of one event are asked of the query endpoint, which PostHog names as the way to list or count events ad hoc: a POST
// whose body is one SQL SELECT (HogQLQuery) — it only reads; the list of events at /events/ is kept "only for
// backwards compatibility" and is not used. A SELECT with its own LIMIT answers up to 50,000 rows and may not use
// OFFSET with a personal key, so events are one request, cut off at count. Nothing is written: no request here
// creates, changes or deletes anything. Scopes the key needs: query:read, person:read, insight:read. Not confirmed:
// in what form a moment comes back in a query's answer (one without a zone is taken as UTC), in which time zone a
// moment written in a query is read, and what a refusal's answer looks like.
export const posthog:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='POSTHOG_PERSONAL_API_KEY',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const json=(v:unknown):string|null=>{if(v===null||v===undefined||v==='')return null;if(typeof v==='string')return v==='{}'?null:v;return Object.keys(v as Obj).length?JSON.stringify(v):null;};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
// A moment as it is written in a query, as PostHog's own examples write it: '2026-12-01 00:00:00'.
const sql=(d:string)=>d.length===10?d+' 00:00:00':d.slice(0,19).replace('T',' ');
// A moment of an answer, as ISO: one that comes without a zone is taken as UTC.
const iso=(v:unknown):string|null=>{const t=txt(v);if(!t)return null;const ms=Date.parse(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t)?t.replace(' ','T')+'Z':t);return Number.isFinite(ms)?new Date(ms).toISOString():t;};
function account(c:ToolCtx):{root:string;host:string;project:string;headers:Record<string,string>}{
 const key=c.env(KEY);
 if(!key)throw Error('PostHog is asked with a user\'s own key: ask through a connection (connection.connect({source: "posthog", secret: "<personal API key>", settings: {project: "<project id>"}})).');
 const project=String(c.settings?.project||'').trim();
 if(!/^\d{1,15}$/.test(project))throw Error('The connection does not say which project: settings {project: "<project id>"} — the project\'s number, shown in its settings.');
 const host=String(c.settings?.host||'us.posthog.com').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/[/?#].*$/,'');
 if(!/^[a-z0-9]([a-z0-9-]|\.(?!\.))*\.[a-z]{2,}$/.test(host))throw Error('The setting "host" is where this PostHog is: us.posthog.com (the default), eu.posthog.com, or the domain of one\'s own; it says "'+host+'".');
 if(/\.i\.posthog\.com$/.test(host))throw Error('The setting "host" names the address events are sent to ('+host+'); data is read at us.posthog.com or eu.posthog.com.');
 return {root:'https://'+host+'/api/projects/'+project+'/',host,project,headers:{Authorization:'Bearer '+key}};
}
const refused=(what:string,scope:string,m:{host:string;project:string})=>(e:unknown):never=>{
 if(!(e instanceof PublicHttpError))throw e;
 if(e.status===400)throw Error('PostHog did not take the question about '+what+' (HTTP 400). '+e.message);
 if(e.status===401)throw Error('PostHog at '+m.host+' did not accept the key of this connection (HTTP 401): it is wrong or was deleted, or it belongs to the other region (the setting "host": us.posthog.com or eu.posthog.com). Its user connects again with a current personal API key.');
 if(e.status===403)throw Error('The key of this connection may not read '+what+' of project '+m.project+' (HTTP 403): it needs the scope '+scope+' and access to that project. '+e.message);
 if(e.status===404)throw Error('PostHog at '+m.host+' has no '+what+' for project '+m.project+' that this key reaches (HTTP 404): check the settings "project" and "host".');
 if(e.status===429)throw Error('PostHog is asked too fast, or the key\'s hourly allowance for queries is used up (HTTP 429). Ask again later, or for a shorter period. '+e.message);
 throw e;};
// A list, page by page. noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
async function list(c:ToolCtx,path:string,want:number,q:Record<string,string>,what:string,scope:string):Promise<Obj[]>{
 const m=account(c),rows:Obj[]=[];
 for(let offset=0;rows.length<want;offset+=PAGE){const p=new URLSearchParams({...q,limit:String(PAGE)});if(offset)p.set('offset',String(offset));
  const r=await c.http.json(m.root+path+'?'+p,{headers:m.headers,noCache:true}).catch(refused(what,scope,m)) as Obj;
  const got:Obj[]=Array.isArray(r?.results)?r.results:[];rows.push(...got);if(!r?.next||!got.length)break;}
 return rows.slice(0,want);
}
// One SELECT, sent as a body: PostHog answers a query only so. It reads and changes nothing.
async function query(c:ToolCtx,select:string,values:Obj,what:string):Promise<unknown[][]>{
 const m=account(c),door=(await import('../door')).door();
 if(!door)throw Error('PostHog answers a query only when it is sent as a body: its code runs through a platform\'s door.');
 const r=await door.post(m.root+'query/',{query:{kind:'HogQLQuery',query:select,values}},{headers:m.headers}).catch(refused(what,'query:read',m)) as Obj;
 if(!Array.isArray(r?.results)){if(r?.query_status&&r.query_status.complete===false)throw Error('PostHog is still working on the question about '+what+': ask again for a shorter period.');throw Error('PostHog did not answer the question about '+what+' with rows.');}
 return r.results.map((row:unknown)=>Array.isArray(row)?row:Object.values((row||{}) as Obj));
}
const SINCE=(dflt:string)=>opt(str('From this day or moment on, "2026-12-01" or "2026-12-01T09:00:00Z" (default: '+dflt+').',20,DATE)),UNTIL=opt(str('Before this day or moment (default: now).',20,DATE));
const ago=(days:number)=>new Date(Date.now()-days*864e5).toISOString().slice(0,19)+'Z';
const who=(u:Obj|null|undefined):string|null=>u?[u.first_name,u.last_name].filter(Boolean).join(' ')||txt(u.email):null;
// What a saved insight is, in a word: the query inside a chart's wrapper tells it (TrendsQuery → trends).
const kind=(q:Obj|null|undefined):string|null=>{const k=txt(q?.kind==='InsightVizNode'?q?.source?.kind:q?.kind);return k===null?null:k==='DataVisualizationNode'||k==='HogQLQuery'?'sql':k.replace(/Query$/,'').toLowerCase();};
return {id:'posthog',name:'PostHog',description:'A user\'s own PostHog project, read-only: its recent events, the people it knows, its saved insights, and how often one event happened each day, asked with that user\'s personal API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('events','Recent events, latest first: what happened, when, who did it (the id and, when known, the email), on which page, with which browser and system, where the visit came from, and all the event carries as JSON. One request, cut off at count.',
  {event:opt(str('Only this event, by its exact name: "$pageview", "user signed up".',400)),distinct_id:opt(str('Only what this one did, by their distinct id.',400)),since:SINCE('7 days ago'),until:UNTIL,count:opt(int('How many at most (default 500, up to 10,000).',1,10000))},
  async(a,c)=>{const values:Obj={since:sql(a.since||ago(7))},where=['timestamp >= {since}'];
   if(a.until){values.until=sql(a.until);where.push('timestamp < {until}');}if(a.event){values.event=a.event;where.push('event = {event}');}if(a.distinct_id){values.distinct_id=a.distinct_id;where.push('distinct_id = {distinct_id}');}
   const rows=await query(c,'SELECT uuid, event, timestamp, distinct_id, person_id, person.properties.email, properties.$current_url, properties.$pathname, properties.$host, properties.$browser, properties.$os, properties.$device_type, properties.$referring_domain, properties.utm_source, properties.$lib, properties FROM events WHERE '+where.join(' AND ')+' ORDER BY timestamp DESC LIMIT '+(a.count||500),values,'events');
   return {title:'PostHog events',source:'PostHog query API (the connected project)',rows:rows.map(r=>({id:txt(r[0]),event:txt(r[1]),timestamp:iso(r[2]),distinct_id:txt(r[3]),person_id:txt(r[4]),email:txt(r[5]),url:txt(r[6]),path:txt(r[7]),host:txt(r[8]),browser:txt(r[9]),os:txt(r[10]),device_type:txt(r[11]),referring_domain:txt(r[12]),utm_source:txt(r[13]),library:txt(r[14]),properties:json(r[15])}))};}),
 tool('trend','How often one event happened each day of a period — one row a day, days without it as 0. One request.',
  {event:str('The event, by its exact name: "$pageview", "user signed up".',400),since:SINCE('30 days ago'),until:UNTIL},
  async(a,c)=>{const from=a.since||ago(30).slice(0,10),to=a.until||new Date().toISOString().slice(0,19)+'Z',values:Obj={event:a.event,since:sql(from),until:sql(to)};
   if(sql(from)>=sql(to))throw Error('since ('+from+') is not before until ('+to+').');
   const got=new Map((await query(c,'SELECT toDate(timestamp) AS day, count() AS events FROM events WHERE event = {event} AND timestamp >= {since} AND timestamp < {until} GROUP BY day ORDER BY day LIMIT 5000',values,'the event "'+a.event+'" by day')).map(r=>[String(r[0]).slice(0,10),num(r[1])??0])),rows:Obj[]=[];
   // every day of the period is told, up to 5,000: one the event did not happen on is a zero
   const end=Date.parse(sql(to).replace(' ','T')+'Z')-1;for(let t=Date.parse(from.slice(0,10)+'T00:00:00Z'),i=0;t<=end&&i<5000;t+=864e5,i++){const d=new Date(t).toISOString().slice(0,10);rows.push({day:d,event:a.event,count:got.get(d)??0});got.delete(d);}
   for(const [d,n] of got)rows.push({day:d,event:a.event,count:n});
   return {title:'PostHog: '+a.event+' by day',source:'PostHog query API (the connected project)',rows:rows.sort((x,y)=>x.day<y.day?-1:x.day>y.day?1:0)};}),
 tool('persons','The people the project knows: their name and email as PostHog shows them, the ids they are known by, when each was first and last seen, and all that is set on them as JSON.',
  {search:opt(str('Only people whose email, name, person id or distinct id holds this.',200)),email:opt(str('Only the person with exactly this email.',254)),distinct_id:opt(str('Only the person known by this distinct id.',400)),count:opt(int('How many (default 500, up to 20,000). Each 100 is one request.',1,20000))},
  async(a,c)=>{const q:Record<string,string>={};if(a.search)q.search=a.search;if(a.email)q.email=a.email;if(a.distinct_id)q.distinct_id=a.distinct_id;
   return {title:'PostHog persons',source:'PostHog API (the connected project)',rows:(await list(c,'persons/',a.count||500,q,'persons','person:read')).map(p=>{const ids:unknown[]=Array.isArray(p.distinct_ids)?p.distinct_ids:[],props:Obj=p.properties&&typeof p.properties==='object'?p.properties:{};
    return {id:txt(p.uuid)||txt(p.id),name:txt(p.name),email:txt(props.email),distinct_ids:ids.map(String).join(', ')||null,created_at:iso(p.created_at),last_seen_at:iso(p.last_seen_at),properties:json(props)};})};}),
 tool('insights','The project\'s saved insights: what each is called and says of itself, what kind it is (trends, funnels, retention, sql …), who made it, and when it was last changed and last computed.',
  {search:opt(str('Only insights whose name, description or tags hold this.',200)),count:opt(int('How many (default 500, up to 5,000). Each 100 is one request.',1,5000))},
  async(a,c)=>({title:'PostHog insights',source:'PostHog API (the connected project)',rows:(await list(c,'insights/',a.count||500,{saved:'true',...(a.search?{search:a.search}:{})},'insights','insight:read')).map(i=>({id:txt(i.id),short_id:txt(i.short_id),name:txt(i.name)||txt(i.derived_name),description:txt(i.description),kind:kind(i.query),
   tags:Array.isArray(i.tags)?i.tags.map(String).join(', ')||null:null,favorited:i.favorited===true,created_by:who(i.created_by),created_at:iso(i.created_at),last_modified_at:iso(i.last_modified_at),last_refresh:iso(i.last_refresh)}))})),
]};
})();
