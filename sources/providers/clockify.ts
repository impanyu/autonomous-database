import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Clockify, studied 2026-12-23 from the documentation only (docs.clockify.me: the introduction with authentication,
// rate limiting, pagination and API URLs, and the API description behind the page — user, users of a workspace, time
// entries for a user, projects, tasks of a project, tags, clients): there was no account to ask, so it was never
// asked live. A user's own Clockify, asked at https://api.clockify.me/api/v1/ with that user's API key in X-Api-Key.
// Only GET is used: nothing is created, changed or deleted, no timer is started or stopped. (The reports API would
// name everything in one answer, but it is asked by POST at another host and does not document rates on an entry:
// it is not used.) A list comes 50 a page (page, page-size; page starts at 1); the last page is known here by being
// short, as the Last-Page header is not seen. Time entries are asked user by user and name project, task and tags by
// id only: the names are read from the lists of projects, tags and each project's tasks.
// What could not be read: the answers to a wrong key or a forbidden thing (no error is documented; 401, 403, 404
// and 429 are assumed); the largest page-size (so the documented default, 50, is used); what hydrated=true adds (so
// it is not asked); who may read another member's entries; whether start and end bound the start of an entry (rows
// are also sifted here); the unit of money (amounts are whole numbers, 10500 in the examples, and a price is said to
// be "in cents" elsewhere: hundredths are assumed); the client of a listed project (clientId and clientName are
// documented on a project when it is made or changed, not in the list: read where present). A project's duration
// and estimate are documented both as milliseconds and as ISO 8601 ("PT1H30M"): both are read.
export const clockify:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='CLOCKIFY_API_KEY',BASE='https://api.clockify.me/api/v1/',PAGE=50;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const yes=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
const ID=/^[0-9a-f]{24}$/i;
// Money is a whole number of hundredths; a duration is milliseconds or ISO 8601 (PT1H30M): both to plain numbers.
const money=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n/100:null;};
const r2=(n:number)=>Math.round(n*100)/100,r4=(n:number)=>Math.round(n*1e4)/1e4;
const hoursOf=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;
 if(typeof v==='number'||/^\d+(\.\d+)?$/.test(String(v))){const n=Number(v);return Number.isFinite(n)?r4(n/36e5):null;}
 const m=/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(v));
 return m&&(m[1]||m[2]||m[3]||m[4])?r4(Number(m[1]||0)*24+Number(m[2]||0)+Number(m[3]||0)/60+Number(m[4]||0)/3600):null;};
async function ask(c:ToolCtx,path:string,what:string):Promise<unknown>{
 const key=c.env(KEY);
 if(!key)throw Error('Clockify is asked with a user\'s own key: ask through a connection (connection.connect({source: "clockify", secret: "<API key>"})).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{'X-Api-Key':key},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Clockify did not accept the key of this connection (HTTP 401): it is wrong or was replaced. Its user connects again with a current API key (Clockify profile settings; a workspace on its own subdomain needs a key made for that workspace).');
  if(e.status===403)throw Error('The key\'s user may not see '+what+' (HTTP 403). '+e.message);
  if(e.status===404)throw Error('Clockify has no '+what+' that this key reaches (HTTP 404): check the workspace id of the connection.');
  if(e.status===429)throw Error('Clockify is asked too fast (HTTP 429: 30 requests an hour on the Free plan, 20 a second on paid ones). Ask a shorter period, or again later. '+e.message);
  throw e;}
}
async function list(c:ToolCtx,path:string,q:Record<string,string>,want:number,what:string):Promise<Obj[]>{const rows:Obj[]=[];
 for(let page=1;page<=2000&&rows.length<want;page++){const r=await ask(c,path+'?'+new URLSearchParams({...q,page:String(page),'page-size':String(PAGE)}),what),got:Obj[]=Array.isArray(r)?r:[];rows.push(...got);if(got.length<PAGE)break;}
 return rows.slice(0,want);}
const me=async(c:ToolCtx):Promise<Obj>=>{const u=await ask(c,'user','its own user') as Obj;if(!u?.id)throw Error('Clockify did not say whose key this is.');return u;};
// The workspace the connection names, else the active one of the key's user.
const workspace=(c:ToolCtx,u?:Obj):string|null=>{const set=txt(c.settings?.workspace);
 if(set){if(!ID.test(set))throw Error('A Clockify connection says the workspace by its id, 24 letters and digits (settings {workspace: "64a687e29ae1f428e7ebe303"}), or leaves it out for the user\'s active workspace.');return set;}
 if(!u)return null;const id=txt(u.activeWorkspace)||txt(u.defaultWorkspace);
 if(!id||!ID.test(id))throw Error('Clockify did not say the active workspace of this key\'s user: say one in the connection, settings {workspace: "<workspace id>"}.');return id;};
const ws=async(c:ToolCtx):Promise<string>=>workspace(c)||workspace(c,await me(c))!;
const byName=(x:Obj,y:Obj)=>String(x.name||'').localeCompare(String(y.name||''));
return {id:'clockify',name:'Clockify',description:'A user\'s own Clockify, read-only: the time they tracked — and, for one who may see it, every member\'s — on which day, from when to when, how many hours, for which client and project, on what task, with which tags, billable or not, at what rate — and the projects and clients of their workspace, asked with that user\'s API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('time_entries','Time tracked, latest first: the day, when it started and ended, how many hours, who, for which client and project, on what task, with which tags, whether billable, at what rate and for how much. The key\'s own user\'s; with everyone, every member\'s of the workspace, a request or more for each.',
  {since:opt(str('Only time that started on or after this day or moment (UTC), "2026-12-01".',20,DATE)),until:opt(str('Only time that started before this day or moment (UTC).',20,DATE)),everyone:opt(bool('true: the time of every member of the workspace, for a user who may see it (an owner or admin). Left out: only the key\'s own user\'s.')),count:opt(int('How many (default 1,000, up to 100,000). Each 50 are one request.',1,100000))},
  async(a,c)=>{if(a.since&&a.until&&Date.parse(moment(a.until))<=Date.parse(moment(a.since)))throw Error('until is after since.');
   const u=await me(c),w=workspace(c,u)!,want=a.count||1000,q:Record<string,string>={};if(a.since)q.start=moment(a.since);if(a.until)q.end=moment(a.until);
   const from=a.since?Date.parse(moment(a.since)):-Infinity,to=a.until?Date.parse(moment(a.until)):Infinity;
   const people:Obj[]=a.everyone?await list(c,'workspaces/'+w+'/users',{},5000,'the members of workspace '+w):[u];
   let l:Obj[]=[];
   for(const p of people){if(!p?.id)continue;const who=txt(p.name)||txt(p.email);
    for(const e of await list(c,'workspaces/'+w+'/user/'+encodeURIComponent(String(p.id))+'/time-entries',q,want,'the time entries of '+(who||'user '+p.id))){const t=Date.parse(String(e?.timeInterval?.start||''));if(Number.isFinite(t)&&t>=from&&t<to)l.push({...e,person:who});}}
   l=l.sort((x,y)=>Date.parse(y.timeInterval.start)-Date.parse(x.timeInterval.start)).slice(0,want);
   // Names, read once each and only where an entry needs them: projects (with their client), tags, each project's tasks.
   const projects=new Map<string,Obj>(),clients=new Map<string,string>(),tags=new Map<string,string>(),tasks=new Map<string,string>();
   if(l.some(e=>e.projectId)){for(const x of await list(c,'workspaces/'+w+'/projects',{},20000,'the projects of workspace '+w))projects.set(String(x.id),x);
    if(l.some(e=>{const x=projects.get(String(e.projectId));return x&&x.clientId&&!x.clientName;}))for(const x of await list(c,'workspaces/'+w+'/clients',{},20000,'the clients of workspace '+w))clients.set(String(x.id),String(x.name||''));}
   if(l.some(e=>Array.isArray(e.tagIds)&&e.tagIds.length))for(const x of await list(c,'workspaces/'+w+'/tags',{},20000,'the tags of workspace '+w))tags.set(String(x.id),String(x.name||''));
   for(const pid of new Set(l.filter(e=>e.taskId&&e.projectId).map(e=>String(e.projectId))))for(const x of await list(c,'workspaces/'+w+'/projects/'+encodeURIComponent(pid)+'/tasks',{},20000,'the tasks of project '+pid))tasks.set(String(x.id),String(x.name||''));
   return {title:'Clockify time entries',source:'Clockify API v1 (the connected account)',note:a.everyone?'The time of every member of workspace '+w+' that the key\'s user may see.':'Only the time of the key\'s own user, in workspace '+w+'.',rows:l.map(e=>{const i=e.timeInterval||{},s=Date.parse(String(i.start)),f=i.end?Date.parse(String(i.end)):NaN,h=Number.isFinite(f)?r4((f-s)/36e5):null,p=e.projectId?projects.get(String(e.projectId)):undefined;
    const rate=money(e.hourlyRate?.amount),cost=money(e.costRate?.amount),names=(Array.isArray(e.tagIds)?e.tagIds:[]).map((t:unknown)=>tags.get(String(t))).filter(Boolean);
    return {id:String(e.id),day:String(i.start).slice(0,10),start:txt(i.start),end:txt(i.end),hours:h,running:!i.end,person:txt(e.person),client:txt(p?.clientName)||txt(p?.clientId&&clients.get(String(p.clientId))),project:txt(p?.name),task:txt(e.taskId&&tasks.get(String(e.taskId))),notes:txt(e.description),tags:names.join(', ')||null,billable:yes(e.billable),
     rate,billable_amount:e.billable===true&&h!==null&&rate!==null?r2(h*rate):null,cost_rate:cost,cost:h!==null&&cost!==null?r2(h*cost):null,currency:txt(e.hourlyRate?.currency)||txt(e.costRate?.currency),kind:txt(e.type),locked:yes(e.isLocked),project_id:txt(e.projectId),user_id:txt(e.userId),workspace_id:txt(e.workspaceId)||w};})};}),
 tool('projects','Projects of the workspace, by name: for which client, whether archived, billable, public, the hours estimated and tracked, the budget, the hourly rate with its currency, and what was noted.',
  {archived:opt(bool('true: only archived projects; false: only those not archived. Left out: both.')),count:opt(int('How many (default 2,000, up to 20,000). Each 50 are one request.',1,20000))},
  async(a,c)=>{const w=await ws(c),want=a.count||2000,q:Record<string,string>={};if(a.archived!==undefined)q.archived=String(a.archived);
   const l=(await list(c,'workspaces/'+w+'/projects',q,want,'the projects of workspace '+w)).filter(x=>a.archived===undefined||x.archived===a.archived),names=new Map<string,string>();
   if(l.some(x=>x.clientId&&!x.clientName))for(const x of await list(c,'workspaces/'+w+'/clients',{},20000,'the clients of workspace '+w))names.set(String(x.id),String(x.name||''));
   return {title:'Clockify projects',source:'Clockify API v1 (the connected account)',rows:l.sort(byName).map(x=>{const te=x.timeEstimate,be=x.budgetEstimate;
    return {id:String(x.id),name:txt(x.name),client:txt(x.clientName)||txt(x.clientId&&names.get(String(x.clientId))),client_id:txt(x.clientId),archived:yes(x.archived),billable:yes(x.billable),public:yes(x.public),estimated_hours:te&&te.active!==false&&hoursOf(te.estimate)!==null?hoursOf(te.estimate):hoursOf(x.estimate?.estimate),actual_hours:hoursOf(x.duration),
     budget:be&&be.active!==false?money(be.estimate):null,hourly_rate:money(x.hourlyRate?.amount),currency:txt(x.hourlyRate?.currency),notes:txt(x.note),workspace_id:txt(x.workspaceId)||w};})};}),
 tool('clients','Clients of the workspace, by name: their email, address and currency, whether archived, and what was noted.',
  {archived:opt(bool('true: only archived clients; false: only those not archived. Left out: what Clockify lists by itself.')),count:opt(int('How many (default 2,000, up to 20,000). Each 50 are one request.',1,20000))},
  async(a,c)=>{const w=await ws(c),want=a.count||2000,q:Record<string,string>={};if(a.archived!==undefined)q.archived=String(a.archived);
   const l=(await list(c,'workspaces/'+w+'/clients',q,want,'the clients of workspace '+w)).filter(x=>a.archived===undefined||x.archived===a.archived);
   return {title:'Clockify clients',source:'Clockify API v1 (the connected account)',rows:l.sort(byName).map(x=>({id:String(x.id),name:txt(x.name),email:txt(x.email),address:txt(x.address),currency:txt(x.currencyCode),archived:yes(x.archived),notes:txt(x.note),workspace_id:txt(x.workspaceId)||w}))};}),
]};
})();
