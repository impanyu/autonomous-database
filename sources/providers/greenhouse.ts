import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Greenhouse (recruiting), studied 2026-12-23 from the documentation only: docs.greenhouse.io/harvest.html (the old
// Harvest v1/v2, which says of itself that it "is deprecated and will be removed on August 31, 2026") and the Harvest
// v3 pages at harvestdocs.greenhouse.io (docs: authentication, pagination, api-rate-limiting, list-endpoints,
// standardizations; reference: generate-token, get_v3-jobs, -applications, -candidates, -offers, -openings,
// -departments, -offices, -sources, -rejection-reasons, -users). There was no account to ask, so it was never asked
// live. On this date v1 is gone by its own notice, so v3 is what is asked: https://harvest.greenhouse.io/v3/. The old
// way — an API key as the name of HTTP Basic with an empty password — is v1's and is not used: v3 takes OAuth client
// credentials. The client id and secret of the company's own "Harvest V3 (OAuth)" credentials go as HTTP Basic to
// POST https://auth.greenhouse.io/token with grant_type=client_credentials (and sub=<user id> to act as one user;
// left out, as the service user made with the credentials); the access_token it answers goes as a Bearer token. The
// guide sends grant_type as a form, the reference names it as a query parameter with a JSON body: the guide is
// followed. A list answers a plain array, 100 a page, 500 at most (per_page); the next page is the address in the
// Link header marked rel="next", followed as given — cursor may not be joined by any other parameter (HTTP 422).
// Filters by time are written created_at=gte|<moment>; two bounds in one (gte|…|lt|…) follow the pipe-delimited
// form the reference names, of which the guide shows one bound only. v3 rows name other things by id alone
// (department_id, candidate_id, source_id …): their names are read from those lists, 50 ids a request. Not read: the
// number of requests allowed in a 30-second window (the page gives none), the statuses of errors (the reference lists
// only 200), and one example names api.greenhouse.io where every other page says harvest.greenhouse.io.
export const greenhouse:ProviderDef=(()=>{
const {str,int,bool,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='GREENHOUSE_API_KEY',BASE='https://harvest.greenhouse.io/v3/',TOKEN='https://auth.greenhouse.io/token',PAGE=500,IDS=50;
type Obj=Record<string,any>;type Head=Record<string,string>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const yes=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/,ID=/^\d{1,18}$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
const person=(p:Obj|undefined):string|null=>txt(p?.name)||[p?.first_name,p?.last_name].filter(Boolean).join(' ')||null;
// A token for the company of the connection, good for about an hour: asked for at each run.
async function open(c:ToolCtx):Promise<Head>{
 const secret=c.env(KEY);
 if(!secret)throw Error('Greenhouse is asked with a user\'s own key: ask through a connection (connection.connect({source: "greenhouse", secret: "<client id>:<client secret>"})).');
 if(!/^[^:\s]+:[^:\s]+$/.test(secret))throw Error('The key of this connection is not "<client id>:<client secret>": Greenhouse removed Harvest v1 and its single API key on 2026-08-31. Its user makes "Harvest V3 (OAuth)" credentials (API Credentials > Create new API credentials) and connects again with both, joined by a colon.');
 const user=txt(c.settings?.user);if(user&&!ID.test(user))throw Error('The setting "user" of a Greenhouse connection is the number of a Greenhouse user (the one in the address of their page), or is left out.');
 const door=(await import('../door')).door();
 if(!door)throw Error('Greenhouse gives a token only to a question sent as a body: its code runs through a platform\'s door.');
 const r=await door.post(TOKEN,'grant_type=client_credentials'+(user?'&sub='+user:''),{headers:{Authorization:'Basic '+Buffer.from(secret,'utf8').toString('base64'),'Content-Type':'application/x-www-form-urlencoded'}}).catch((e:unknown)=>{
  if(e instanceof PublicHttpError&&e.status===429)throw Error('Greenhouse is asked for tokens too fast (HTTP 429): they are counted by the minute. '+e.message);
  throw Error('Greenhouse gave no token for the credentials of this connection'+(e instanceof PublicHttpError?' (HTTP '+e.status+')':'')+': the client id and secret must be those of "Harvest V3 (OAuth)" credentials of the company, not deleted'+(user?', and user '+user+' one of its users':'')+'.');}) as Obj;
 const token=String(r?.access_token||'');if(!token)throw Error('Greenhouse gave no token for the credentials of this connection.');
 return {Authorization:'Bearer '+token,Accept:'application/json'};
}
// One page: the rows, and the address of the next as the Link header gives it.
async function ask(c:ToolCtx,h:Head,url:string,what:string):Promise<{rows:Obj[];next:string}>{
 if(!url.startsWith(BASE))throw Error('Greenhouse gave a next page outside its own address; it was not followed.');
 if(!c.http.raw)throw Error('Greenhouse names its next page in a header of its answer: its code runs where headers are read.');
 const scope=what.split(' ').pop();
 // noCache: the answer is this company's alone and is not to be remembered for the next one who asks the same address
 const r=await c.http.raw(url,{headers:h,noCache:true}).catch((e:unknown):never=>{
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Greenhouse did not accept the token it gave for this connection (HTTP 401): the credentials were deleted or rotated meanwhile. Its user connects again.');
  if(e.status===403)throw Error('The credentials of this connection may not list '+what+' (HTTP 403): they need the scope harvest:'+scope+':list, and lists are given to a site admin only — the service user of the credentials, or the user named in the setting "user". '+e.message);
  if(e.status===404)throw Error('Greenhouse has no '+what+' at this address (HTTP 404).');
  if(e.status===422)throw Error('Greenhouse did not take the question about '+what+' (HTTP 422): a filter it does not know, or an id that is not one. '+e.message);
  if(e.status===429)throw Error('Greenhouse is asked too fast (HTTP 429): requests are counted in windows of 30 seconds, and its answer says how long to wait (Retry-After). '+e.message);
  throw e;});
 let data:unknown;try{data=JSON.parse(new TextDecoder().decode(r.bytes));}catch{throw Error('Greenhouse did not answer in JSON about '+what+'.');}
 if(!Array.isArray(data))throw Error('Greenhouse did not answer with a list of '+what+'.');
 const link=Object.entries(r.headers).find(([k])=>k.toLowerCase()==='link')?.[1],next=/<([^>]+)>\s*;\s*rel="?next"?/.exec(Array.isArray(link)?link.join(','):String(link||''))?.[1]||'';
 return {rows:data as Obj[],next};
}
async function list(c:ToolCtx,h:Head,path:string,q:Record<string,string>,want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];let url=BASE+path+'?'+new URLSearchParams({...q,per_page:String(Math.min(PAGE,want))});
 for(let i=0;i<2000&&rows.length<want;i++){const r=await ask(c,h,url,what);rows.push(...r.rows);if(!r.next||!r.rows.length)break;url=r.next;}
 return rows.slice(0,want);
}
// Things named by id in the rows, read by those ids, 50 a request: id → the thing.
async function byId(c:ToolCtx,h:Head,path:string,ids:unknown[],more:Record<string,string>={},key='ids'):Promise<Obj[]>{
 const u=[...new Set(ids.flat().filter(v=>v!==null&&v!==undefined&&v!=='').map(String))],out:Obj[]=[];
 for(let i=0;i<u.length;i+=IDS)out.push(...await list(c,h,path,{...more,[key]:u.slice(i,i+IDS).join(',')},100_000,path));
 return out;
}
const names=async(c:ToolCtx,h:Head,path:string,ids:unknown[],more:Record<string,string>={}):Promise<Map<string,Obj>>=>new Map((await byId(c,h,path,ids,more)).map(x=>[String(x.id),x]));
const span=(a:Obj):Record<string,string>=>a.since||a.until?{created_at:[a.since?'gte|'+moment(a.since):'',a.until?'lt|'+moment(a.until):''].filter(Boolean).join('|')}:{};
const WHEN=(what:string)=>({since:opt(str('Only '+what+' on or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only '+what+' before this day or moment (UTC).',20,DATE))});
const count=opt(int('How many (default 500, up to 50,000), the newest first. Each 500 are one request.',1,50000)),job=opt(str('Only those of this job, by its id (jobs lists them).',18,ID));
const out=(title:string,rows:Obj[],note?:string)=>({title,source:'Greenhouse Harvest API v3 (the connected company)',...(note?{note}:{}),rows});
const SEEN='Only what the user behind the credentials may see: the service user made with them, or the user named in the setting "user".';
return {id:'greenhouse',name:'Greenhouse',description:'A company\'s own Greenhouse, read-only: the jobs it hires for, who applied to each and how far they got, the candidates, and the offers made — asked with the client id and secret of that company\'s Harvest v3 credentials through a connection.',available:env=>!!env(KEY),tools:[
 tool('jobs','Jobs the company hires for, the newest first: name, whether open, draft or closed, department, offices, when opened and closed, and how many openings it has and how many are still open.',
  {status:opt(oneOf(['open','draft','closed'],'Only jobs in this state.')),...WHEN('jobs made'),count},
  async(a,c)=>{const h=await open(c),q=span(a);if(a.status)q.status=a.status;
   const l=await list(c,h,'jobs',q,a.count||500,'jobs');
   const dep=await names(c,h,'departments',l.map(j=>j.department_id),{fields:'id,name'}),off=await names(c,h,'offices',l.map(j=>j.office_ids),{fields:'id,name'});
   const seats=new Map<string,{all:number;open:number}>();
   for(const o of await byId(c,h,'openings',l.map(j=>j.id),{fields:'id,job_id,open'},'job_ids')){const k=String(o.job_id),s=seats.get(k)||{all:0,open:0};s.all++;if(o.open===true)s.open++;seats.set(k,s);}
   return out('Greenhouse jobs',l.map(j=>{const id=String(j.id),offices:unknown[]=Array.isArray(j.office_ids)?j.office_ids:[];
    return {id,name:txt(j.name),requisition_id:txt(j.requisition_id),status:txt(j.status),department:txt(dep.get(String(j.department_id))?.name),offices:offices.map(o=>off.get(String(o))?.name).filter(Boolean).join(', ')||null,openings:seats.get(id)?.all??0,open_openings:seats.get(id)?.open??0,
     template:yes(j.is_template)??false,confidential:yes(j.confidential),opened_at:txt(j.opened_at),closed_at:txt(j.closed_at),created_at:txt(j.created_at),updated_at:txt(j.updated_at)};}),SEEN);}),
 tool('applications','Applications, the newest first — one row for each time a candidate was put on a job: who, for which job, whether in process, hired or rejected, the stage reached, where they came from, the recruiter and coordinator, when they applied, when and why they were rejected, and the last activity.',
  {status:opt(oneOf(['in_process','hired','rejected','converted'],'Only applications in this state (converted: a prospect made into a candidate).')),job,...WHEN('applications made'),count},
  async(a,c)=>{const h=await open(c),q=span(a);if(a.status)q.status=a.status;if(a.job)q.job_ids=a.job;
   const l=await list(c,h,'applications',q,a.count||500,'applications');
   const who=await names(c,h,'candidates',l.map(x=>x.candidate_id),{fields:'id,first_name,last_name'}),jobs=await names(c,h,'jobs',l.map(x=>x.job_id),{fields:'id,name'}),src=await names(c,h,'sources',l.map(x=>x.source_id)),
    why=await names(c,h,'rejection_reasons',l.map(x=>x.rejection_reason_id),{include_defaults:'true'}),staff=await names(c,h,'users',l.flatMap(x=>[x.recruiter_id,x.coordinator_id]));
   return out('Greenhouse applications',l.map(x=>{const r=why.get(String(x.rejection_reason_id));
    return {id:String(x.id),candidate_id:txt(x.candidate_id),candidate:person(who.get(String(x.candidate_id))),job_id:txt(x.job_id),job:txt(jobs.get(String(x.job_id))?.name),status:txt(x.status),stage:txt(x.stage_name),prospect:yes(x.prospect),source:txt(src.get(String(x.source_id))?.name),
     recruiter:person(staff.get(String(x.recruiter_id))),coordinator:person(staff.get(String(x.coordinator_id))),applied_at:txt(x.created_at),rejected_at:txt(x.rejected_at),rejection_reason:txt(r?.name),rejected_by:txt(r?.type?.name),last_activity_at:txt(x.last_activity_at),updated_at:txt(x.updated_at)};}),SEEN);}),
 tool('candidates','Candidates and prospects, the newest first: name, the company and title on their profile, tags, when they were added and last active. Their emails and phone numbers are read only when contact is true.',
  {contact:opt(bool('true: the emails and phone numbers too. Left out: they are not asked for at all.')),...WHEN('candidates added'),count},
  async(a,c)=>{const h=await open(c),with_=a.contact===true;
   const l=await list(c,h,'candidates',{...span(a),fields:'id,first_name,last_name,company,title,tags,can_email,private,created_at,updated_at,last_activity_at'+(with_?',email_addresses,phone_numbers':'')},a.count||500,'candidates');
   const values=(v:unknown):string|null=>with_?(Array.isArray(v)?v:[]).map((x:Obj)=>x?.value).filter(Boolean).join(', ')||null:null;
   return out('Greenhouse candidates',l.map(x=>({id:String(x.id),name:person(x),first_name:txt(x.first_name),last_name:txt(x.last_name),company:txt(x.company),title:txt(x.title),tags:(Array.isArray(x.tags)?x.tags:[]).join(', ')||null,emails:values(x.email_addresses),phones:values(x.phone_numbers),
    can_email:yes(x.can_email),private:yes(x.private),created_at:txt(x.created_at),updated_at:txt(x.updated_at),last_activity_at:txt(x.last_activity_at)})),SEEN+(with_?'':' Emails and phone numbers were not asked for (contact: true asks).'));}),
 tool('offers','Offers made, the newest first: to whom, for which job and application, whether accepted or rejected, the day it was sent, the day work starts, and when it was settled. An offer changed after it was made shows once for each version unless current is true.',
  {status:opt(oneOf(['created','accepted','rejected','deprecated'],'Only offers in this state (created: made and not settled; deprecated: replaced by a later version).')),job,current:opt(bool('true: only the latest version of each application\'s offer.')),...WHEN('offers made'),count},
  async(a,c)=>{const h=await open(c),q=span(a);if(a.status)q.status=a.status[0].toUpperCase()+a.status.slice(1);if(a.job)q.job_ids=a.job;if(a.current===true)q.current_only='true';
   const l=await list(c,h,'offers',q,a.count||500,'offers');
   const who=await names(c,h,'candidates',l.map(x=>x.candidate_id),{fields:'id,first_name,last_name'}),jobs=await names(c,h,'jobs',l.map(x=>x.job_id),{fields:'id,name'});
   return out('Greenhouse offers',l.map(x=>({id:String(x.id),version:typeof x.version==='number'?x.version:null,application_id:txt(x.application_id),candidate_id:txt(x.candidate_id),candidate:person(who.get(String(x.candidate_id))),job_id:txt(x.job_id),job:txt(jobs.get(String(x.job_id))?.name),opening_id:txt(x.opening_id),
    status:txt(x.status)?.toLowerCase()??null,sent_on:txt(x.sent_on),starts_on:txt(x.starts_on),resolved_at:txt(x.resolved_at),created_at:txt(x.created_at),updated_at:txt(x.updated_at)})),SEEN);}),
]};
})();
