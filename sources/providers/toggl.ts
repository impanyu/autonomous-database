import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Toggl Track, studied 2026-12-23 from the documentation only (engineering.toggl.com/docs/track: the overview with
// its quota and rate limits, authentication, and the API v9 reference pages me, time_entries, projects, clients):
// there was no account to ask, so it was never asked live. A user's own Toggl Track, asked at
// https://api.track.toggl.com/api/v9/ with that user's API token as HTTP Basic "<token>:api_token". Only GET is used:
// nothing is created, changed or deleted, no timer is started or stopped. Time entries are those of the token's own
// user (me/time_entries), across their workspaces, with the names of project, client and task asked for (meta=true);
// they come in one answer, without pages. Projects come 200 a page at most (per_page, page); clients in one answer.
// What could not be read: how far back and how many entries me/time_entries gives; whether end_date is itself
// included (rows are therefore also sifted here); whether page starts at 1 (assumed: the first request names no page,
// the second says page=2); whether a list is a bare array or {items:[…]} (both are taken). A failed sign-in is
// answered 403, as is a thing the user may not see; a used-up hourly quota is answered 402.
export const toggl:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='TOGGL_API_TOKEN',BASE='https://api.track.toggl.com/api/v9/',PAGE=200;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const yes=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const moment=(d:string)=>Date.parse(d.length===10?d+'T00:00:00Z':d);
const listOf=(r:unknown):Obj[]=>Array.isArray(r)?r:Array.isArray((r as Obj)?.items)?(r as Obj).items:[];
async function ask(c:ToolCtx,path:string,what:string):Promise<unknown>{
 const key=c.env(KEY);
 if(!key)throw Error('Toggl Track is asked with a user\'s own token: ask through a connection (connection.connect({source: "toggl", secret: "<API token>"})).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Basic '+Buffer.from(key+':api_token','utf8').toString('base64'),'Content-Type':'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Toggl Track did not accept the token of this connection (HTTP 401): it is wrong or was reset. Its user connects again with the API token shown in their Toggl Track profile.');
  if(e.status===403)throw Error('Toggl Track refused to show '+what+' (HTTP 403). It answers so to a token that is wrong or was reset, and to a user who may not see this: check the API token shown in the Toggl Track profile and connect again; if the token is right, its user may not see '+what+'.');
  if(e.status===402)throw Error('Toggl Track answers no more for now (HTTP 402): the hourly quota of this user is used up (30 requests an hour for a user\'s own data and on the Free plan, 240 on Starter, 600 on Premium), or the workspace\'s plan does not include '+what+'. Ask again in an hour. '+e.message);
  if(e.status===404)throw Error('Toggl Track has no '+what+' that this token reaches (HTTP 404): check the workspace id of the connection.');
  if(e.status===429)throw Error('Toggl Track is asked too fast (HTTP 429: about one request a second is safe). Wait a few minutes. '+e.message);
  throw e;}
}
// The workspace the connection names, else the default one of the token's user (one more request).
const workspace=async(c:ToolCtx):Promise<string>=>{const set=txt(c.settings?.workspace);
 if(set){if(!/^\d{1,15}$/.test(set))throw Error('A Toggl Track connection says the workspace by its id, a number (settings {workspace: "1234567"}), or leaves it out for the user\'s default workspace.');return set;}
 const id=txt((await ask(c,'me','its own user') as Obj)?.default_workspace_id);
 if(!id)throw Error('Toggl Track did not say the default workspace of this token\'s user: say one in the connection, settings {workspace: "<workspace id>"}.');return id;};
return {id:'toggl',name:'Toggl Track',description:'A user\'s own Toggl Track, read-only: the time they tracked — on which day, from when to when, how many hours, for which client and project, on what task, with which tags, billable or not — and the projects and clients of their workspace, asked with that user\'s API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('time_entries','Time the token\'s user tracked, latest first: the day, when it started and stopped, how many hours, for which client and project, on what task, with which tags, whether billable, and what was noted. One request.',
  {since:opt(str('Only time that started on or after this day or moment (UTC), "2026-12-01".',20,DATE)),until:opt(str('Only time that started before this day or moment (UTC).',20,DATE)),count:opt(int('How many at most (default: all that Toggl Track gives).',1,100000))},
  async(a,c)=>{if(a.since&&a.until&&moment(a.until)<=moment(a.since))throw Error('until is after since.');
   const p=new URLSearchParams({meta:'true'}),ws=txt(c.settings?.workspace);
   if(ws&&!/^\d{1,15}$/.test(ws))throw Error('A Toggl Track connection says the workspace by its id, a number (settings {workspace: "1234567"}), or leaves it out.');
   // start_date and end_date go together; before stands alone
   if(a.since){p.set('start_date',a.since);p.set('end_date',a.until||new Date(Date.now()+864e5).toISOString().slice(0,10));}else if(a.until)p.set('before',a.until);
   const from=a.since?moment(a.since):-Infinity,to=a.until?moment(a.until):Infinity;
   const l=listOf(await ask(c,'me/time_entries?'+p,'time entries')).filter(e=>{const t=Date.parse(String(e?.start||''));return Number.isFinite(t)&&t>=from&&t<to&&(!ws||String(e.workspace_id??e.wid)===ws);})
    .sort((x,y)=>Date.parse(y.start)-Date.parse(x.start)).slice(0,a.count||Infinity);
   return {title:'Toggl Track time entries',source:'Toggl Track API v9 (the connected account)',note:'Only the time of the token\'s own user'+(ws?', in workspace '+ws:', in all their workspaces')+'.',rows:l.map(e=>{const d=num(e.duration),running=d!==null&&d<0,tags:unknown[]=Array.isArray(e.tags)?e.tags:[];
    return {id:String(e.id),day:String(e.start).slice(0,10),start:txt(e.start),stop:txt(e.stop),hours:d===null||running?null:Math.round(d/0.36)/1e4,running,person:txt(e.user_name),client:txt(e.client_name),project:txt(e.project_name),task:txt(e.task_name),notes:txt(e.description),tags:tags.map(String).filter(Boolean).join(', ')||null,billable:yes(e.billable),
     project_id:txt(e.project_id??e.pid),workspace_id:txt(e.workspace_id??e.wid),updated_at:txt(e.at)};})};}),
 tool('projects','Projects of the workspace, by name: for which client, whether active, billable, private, the hours estimated and tracked, the hourly rate and fixed fee with their currency, and when it starts and ends.',
  {active:opt(bool('true: only active projects; false: only archived ones. Left out: both.')),count:opt(int('How many (default 2,000, up to 20,000). Each 200 are one request.',1,20000))},
  async(a,c)=>{const ws=await workspace(c),want=a.count||2000,rows:Obj[]=[],seen=new Set<string>();
   for(let page=1;page<=200&&rows.length<want;page++){const p=new URLSearchParams({active:a.active===undefined?'both':String(a.active),per_page:String(PAGE)});if(page>1)p.set('page',String(page));
    const got=listOf(await ask(c,'workspaces/'+ws+'/projects?'+p,'the projects of workspace '+ws)),fresh=got.filter(x=>x&&x.id!==undefined&&!seen.has(String(x.id)));
    for(const x of fresh){seen.add(String(x.id));rows.push(x);}
    const total=num(got[0]?.total_count);if(got.length<PAGE||!fresh.length||(total!==null&&rows.length>=total))break;}
   return {title:'Toggl Track projects',source:'Toggl Track API v9 (the connected account)',rows:rows.slice(0,want).sort((x,y)=>String(x.name||'').localeCompare(String(y.name||''))).map(x=>({id:String(x.id),name:txt(x.name),client:txt(x.client_name),client_id:txt(x.client_id??x.cid),active:yes(x.active),status:txt(x.status),billable:yes(x.billable),private:yes(x.is_private),
    estimated_hours:num(x.estimated_hours),actual_hours:num(x.actual_hours),hourly_rate:num(x.rate),fee:num(x.fixed_fee),currency:txt(x.currency)||txt(x.workspace_default_currency),starts:txt(x.start_date)?.slice(0,10)??null,ends:txt(x.end_date)?.slice(0,10)??null,workspace_id:ws,created_at:txt(x.created_at),updated_at:txt(x.at)}))};}),
 tool('clients','Clients of the workspace, by name: whether archived, and what was noted. One request.',
  {archived:opt(bool('true: only archived clients; false: only those not archived. Left out: both.')),count:opt(int('How many at most (default: all).',1,100000))},
  async(a,c)=>{const ws=await workspace(c),p=new URLSearchParams({status:a.archived===undefined?'both':a.archived?'archived':'active'});
   const l=listOf(await ask(c,'workspaces/'+ws+'/clients?'+p,'the clients of workspace '+ws));
   return {title:'Toggl Track clients',source:'Toggl Track API v9 (the connected account)',rows:l.sort((x,y)=>String(x.name||'').localeCompare(String(y.name||''))).slice(0,a.count||Infinity).map(x=>({id:String(x.id),name:txt(x.name),archived:yes(x.archived),notes:txt(x.notes),workspace_id:ws,updated_at:txt(x.at)}))};}),
]};
})();
