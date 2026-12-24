import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Lever (recruiting), studied 2026-12-23 from its Data API documentation (hire.lever.co/developer/documentation):
// introduction (https://api.lever.co/v1, JSON over HTTPS), basic-auth (an API key as the name of HTTP Basic with a
// blank password; keys are made under Settings > Integrations and API > API Credentials and are "used by customers
// to build internal workflows"), pagination and lists (limit 1 to 100; {data, next, hasNext}; next goes back as
// offset), rate-limits (10 requests a second for a key, bursts to 20; 429), customizing-the-response (expand),
// confidential-data, and the sections list-all-opportunities, list-all-postings and list-all-users (the Candidates
// endpoints are deprecated since 2020 and not used). There was no account to ask, so it was never asked live.
// A company's own Lever. Times come as milliseconds since 1970 and are made ISO 8601. The documentation shows no
// answer with stage or owner expanded: the shapes are those of its Stage and User objects. It describes an
// opportunity's archiving both as {archived: {archivedAt, reason}} and, in its example, as archivedAt and
// archiveReason beside the rest: either is read. Only GET requests are made.
export const lever:ProviderDef=(()=>{
const {str,int,bool,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='LEVER_API_KEY',BASE='https://api.lever.co/v1/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const when=(v:unknown):string|null=>typeof v==='number'&&v>0?new Date(v).toISOString():null;
const ms=(d:string):string=>String(Date.parse(d.length===10?d+'T00:00:00Z':d));
const list=(v:unknown):string|null=>(Array.isArray(v)?v:[]).filter(t=>typeof t==='string').join(', ')||null;
// what expand turns into an object, or leaves an id
const named=(v:unknown,k:string):string|null=>v&&typeof v==='object'?txt((v as Obj)[k]):null;
const idOf=(v:unknown):string|null=>v&&typeof v==='object'?txt((v as Obj).id):txt(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/,UID=/^[0-9a-f-]{8,64}$/i;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Lever is asked with a company\'s own key: ask through a connection (connection.connect({source: "lever", secret: "<API key>"})).');
 // noCache: the answer is this company's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Basic '+Buffer.from(key+':','utf8').toString('base64'),Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Lever did not accept the key of this connection (HTTP 401): it is wrong or was deleted. Its user connects again with a current API key (Settings > Integrations and API > API Credentials).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403): a key reads only the endpoints, and the confidential data, it was given when made. '+e.message);
  if(e.status===429)throw Error('Lever is asked too fast (HTTP 429): a key is allowed 10 requests a second. '+e.message);
  throw e;}
}
// limit, and the token of next as offset, while hasNext is true
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];let offset='';
 for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams(q);p.set('limit',String(PAGE));if(offset)p.set('offset',offset);
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.data))throw Error('Lever did not answer with a list of '+what+'.');
  rows.push(...r.data as Obj[]);const next=txt(r.next);if(r.hasNext!==true||!next||next===offset||!r.data.length)break;offset=next;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Lever Data API (the connected company)',rows});
const COUNT=opt(int('How many (default 500, up to 50,000). Each 100 are one request.',1,50000));
return {id:'lever',name:'Lever',description:'A company\'s own Lever, read-only: its opportunities — each candidate\'s run at a job: stage, origin, sources, owner, whether archived and when — its job postings and its users, asked with an API key of the company through a connection.',available:env=>!!env(KEY),tools:[
 tool('opportunities','Opportunities — a candidate\'s run at a job: name, headline, where they are, the stage reached, how they came in (origin, sources), tags, the owner, whether archived and why, and when made, last advanced and last in touch.',
  {archived:opt(bool('true: only archived ones; false: only active ones. Left out: both.')),origin:opt(oneOf(['agency','applied','internal','referred','sourced','university'],'Only those that came in this way.')),stage:opt(str('Only those at this stage, by its id.',64,UID)),posting:opt(str('Only those applied to this posting, by its id (postings lists them).',64,UID)),tag:opt(str('Only those with this tag (case matters).',200)),
   since:opt(str('Only those made at or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only those made at or before this day or moment (UTC).',20,DATE)),updated_since:opt(str('Only those with any change at or after this day or moment (UTC).',20,DATE)),count:COUNT},
  async(a,c)=>{const q:[string,string][]=[['expand','stage'],['expand','owner']];if(a.archived!==undefined)q.push(['archived',String(a.archived)]);if(a.origin)q.push(['origin',a.origin]);if(a.stage)q.push(['stage_id',a.stage]);if(a.posting)q.push(['posting_id',a.posting]);if(a.tag)q.push(['tag',a.tag]);
   if(a.since)q.push(['created_at_start',ms(a.since)]);if(a.until)q.push(['created_at_end',ms(a.until)]);if(a.updated_since)q.push(['updated_at_start',ms(a.updated_since)]);
   return out('Lever opportunities',(await pages(c,'opportunities',q,a.count||500,'opportunities')).map(v=>{const arch:Obj|null=v.archived&&typeof v.archived==='object'?v.archived:null;
    return {id:String(v.id),name:txt(v.name),headline:txt(v.headline),location:txt(v.location),email:Array.isArray(v.emails)?txt(v.emails[0]):null,contact_id:idOf(v.contact),origin:txt(v.origin),sources:list(v.sources),tags:list(v.tags),stage:named(v.stage,'text'),stage_id:idOf(v.stage),owner:named(v.owner,'name'),owner_id:idOf(v.owner),
     applications:Array.isArray(v.applications)?v.applications.length:null,archived_at:when(arch?arch.archivedAt:v.archivedAt),archive_reason_id:txt(arch?arch.reason:v.archiveReason),created_at:when(v.createdAt),updated_at:when(v.updatedAt),last_interaction_at:when(v.lastInteractionAt),last_advanced_at:when(v.lastAdvancedAt),snoozed_until:when(v.snoozedUntil),url:txt(v.urls?.show)};}));}),
 tool('postings','Job postings: title, state, team, department, location, commitment, where it may be worked, requisition code, owner and hiring manager, salary range, and when made and last changed.',
  {state:opt(oneOf(['published','internal','closed','draft','pending','rejected'],'Only postings in this state.')),team:opt(str('Only those of this team (case matters).',200)),department:opt(str('Only those of this department (case matters).',200)),location:opt(str('Only those at this location (case matters).',200)),count:COUNT},
  async(a,c)=>{const q:[string,string][]=[['expand','owner'],['expand','hiringManager']];if(a.state)q.push(['state',a.state]);if(a.team)q.push(['team',a.team]);if(a.department)q.push(['department',a.department]);if(a.location)q.push(['location',a.location]);
   return out('Lever postings',(await pages(c,'postings',q,a.count||500,'postings')).map(v=>{const cat:Obj=v.categories&&typeof v.categories==='object'?v.categories:{},pay:Obj=v.salaryRange&&typeof v.salaryRange==='object'?v.salaryRange:{};
    return {id:String(v.id),title:txt(v.text),state:txt(v.state),team:txt(cat.team),department:txt(cat.department),location:txt(cat.location),commitment:txt(cat.commitment),workplace_type:txt(v.workplaceType),country:txt(v.country),req_code:txt(v.reqCode),owner:named(v.owner,'name'),owner_id:idOf(v.owner),hiring_manager:named(v.hiringManager,'name'),hiring_manager_id:idOf(v.hiringManager),
     tags:list(v.tags),channels:list(v.distributionChannels),salary_min:num(pay.min),salary_max:num(pay.max),salary_currency:txt(pay.currency),salary_interval:txt(pay.interval),created_at:when(v.createdAt),updated_at:when(v.updatedAt),url:txt(v.urls?.show)};}));}),
 tool('users','The users of the company\'s Lever: name, email, access role, job title, manager, when the account was made and, where it was, deactivated.',{include_deactivated:opt(bool('true: deactivated users too. Left out: active users only.'))},
  async(a,c)=>out('Lever users',(await pages(c,'users',a.include_deactivated===true?[['includeDeactivated','true']]:[],100000,'users')).map(v=>({id:String(v.id),name:txt(v.name),username:txt(v.username),email:txt(v.email),access_role:txt(v.accessRole),job_title:txt(v.jobTitle),manager_id:txt(v.managerId),created_at:when(v.createdAt),deactivated_at:when(v.deactivatedAt)})))),
]};
})();
