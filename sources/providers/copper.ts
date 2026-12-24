import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Copper (CRM), studied 2026-12-23 from its developer documentation (developer.copper.com): introduction/
// authentication (an API key made under System settings > API Keys), introduction/requests (the address
// https://api.copper.com/developer_api/v1; the headers X-PW-AccessToken, X-PW-Application: developer_api,
// X-PW-UserEmail and Content-Type: application/json on every call; 180 requests a minute over a rolling window; 429),
// introduction/pagination and responses (page_number from 1, page_size up to 200 in the body of a search; a page
// shorter than page_size is the last; a search gives the first 100,000 records and no more), best_practices (times
// are seconds since 1970), and the pages people/list-people-search, companies/list-companies-search, opportunities/
// list-opportunities-search, opportunities/list-pipelines and account-and-users/list-users. There was no account to
// ask, so it was never asked live. Copper lists people, companies, opportunities and users only by a search sent as
// a body (POST …/search): those four POSTs ask and change nothing. Not read: the unit of an opportunity's
// monetary_value (the examples read as whole units; it is given as it comes), and which of day and month comes first
// in close_date (given as it comes).
export const copper:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='COPPER_API_KEY',BASE='https://api.copper.com/developer_api/v1/',PAGE=200,MOST=100000;
type Obj=Record<string,any>;type Head=Record<string,string>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const when=(v:unknown):string|null=>typeof v==='number'&&v>0?new Date(v*1000).toISOString():null;
const secs=(d:string):number=>Math.floor(Date.parse(d.length===10?d+'T00:00:00Z':d)/1000);
const first=(v:unknown,k:string):string|null=>Array.isArray(v)&&v[0]&&typeof v[0]==='object'?txt((v[0] as Obj)[k]):null;
const tags=(v:unknown):string|null=>(Array.isArray(v)?v:[]).filter(t=>typeof t==='string').join(', ')||null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const STATUS:Record<string,number>={Open:0,Won:1,Lost:2,Abandoned:3};
function head(c:ToolCtx):Head{
 const secret=c.env(KEY);
 if(!secret)throw Error('Copper is asked with a business\'s own key: ask through a connection (connection.connect({source: "copper", secret: "<email of the key\'s user>:<API key>"})).');
 const m=/^([^:\s]+@[^:\s]+):([^:\s]+)$/.exec(secret);
 if(!m)throw Error('The key of this connection is not "<email>:<API key>": the email of the user the key belongs to and the key made under System settings > API Keys, joined by a colon. Its user connects again.');
 return {'X-PW-AccessToken':m[2],'X-PW-Application':'developer_api','X-PW-UserEmail':m[1],'Content-Type':'application/json',Accept:'application/json'};
}
const refused=(e:unknown,what:string):unknown=>{
 if(!(e instanceof PublicHttpError))return e;
 if(e.status===401)return Error('Copper did not accept the email and key of this connection (HTTP 401): the key is wrong or was revoked, or the email is not that of the key\'s user. Its user connects again (System settings > API Keys).');
 if(e.status===403)return Error('The user of this connection may not read '+what+' (HTTP 403): the API follows the permissions of the key\'s user. '+e.message);
 if(e.status===429)return Error('Copper is asked too fast (HTTP 429): 180 requests a minute, counted over a rolling window. '+e.message);
 return e;};
// a search sent as a body: page_number from 1, until a page is not full
async function search(c:ToolCtx,path:string,filter:Obj,want:number,what:string):Promise<Obj[]>{
 const h=head(c),door=(await import('../door')).door();
 if(!door)throw Error('Copper lists '+what+' only by a search sent as a body: its code runs through a platform\'s door.');
 const rows:Obj[]=[];
 for(let page=1;page<=MOST/PAGE&&rows.length<want;page++){
  const r:unknown=await door.post(BASE+path+'/search',{...filter,page_number:page,page_size:PAGE},{headers:h}).catch((e:unknown)=>{throw refused(e,what);});
  if(!Array.isArray(r))throw Error('Copper did not answer with a list of '+what+'.');
  rows.push(...r as Obj[]);if(r.length<PAGE)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Copper Developer API (the connected account)',rows});
const COUNT=opt(int('How many (default 1,000, up to 100,000 — a search gives no more). Each 200 are one request.',1,MOST));
const made=(a:Obj):Obj=>({...(a.since?{minimum_created_date:secs(a.since)}:{}),...(a.until?{maximum_created_date:secs(a.until)}:{})});
const SINCE=opt(str('Only those made at or after this day or moment (UTC), "2026-11-01".',20,DATE)),UNTIL=opt(str('Only those made at or before this day or moment (UTC).',20,DATE));
return {id:'copper',name:'Copper',description:'A business\'s own Copper CRM, read-only: its people and companies, its opportunities — value, status, pipeline and stage, chance of winning, close date — and the pipelines with their stages, asked with an API key of the account through a connection.',available:env=>!!env(KEY),tools:[
 tool('people','People (contacts), the most recently changed first: name, title, company, first email and phone, where they are, who they are assigned to, tags, how often and when last in touch.',{since:SINCE,until:UNTIL,count:COUNT},
  async(a,c)=>out('Copper people',(await search(c,'people',{...made(a),sort_by:'date_modified',sort_direction:'desc'},a.count||1000,'people')).map(v=>({id:String(v.id),name:txt(v.name),first_name:txt(v.first_name),last_name:txt(v.last_name),title:txt(v.title),company_id:txt(v.company_id),company:txt(v.company_name),
   email:first(v.emails,'email'),phone:first(v.phone_numbers,'number'),city:txt(v.address?.city),state:txt(v.address?.state),country:txt(v.address?.country),assignee_id:txt(v.assignee_id),contact_type_id:txt(v.contact_type_id),tags:tags(v.tags),interactions:num(v.interaction_count),
   created_at:when(v.date_created),updated_at:when(v.date_modified),last_contacted_at:when(v.date_last_contacted)})))),
 tool('companies','Companies, the most recently changed first: name, email domain, first phone, where it is, who it is assigned to, its main contact, tags, and how often in touch.',{since:SINCE,until:UNTIL,count:COUNT},
  async(a,c)=>out('Copper companies',(await search(c,'companies',{...made(a),sort_by:'date_modified',sort_direction:'desc'},a.count||1000,'companies')).map(v=>({id:String(v.id),name:txt(v.name),email_domain:txt(v.email_domain),phone:first(v.phone_numbers,'number'),website:first(v.websites,'url'),
   city:txt(v.address?.city),state:txt(v.address?.state),country:txt(v.address?.country),assignee_id:txt(v.assignee_id),primary_contact_id:txt(v.primary_contact_id),contact_type_id:txt(v.contact_type_id),tags:tags(v.tags),details:txt(v.details),interactions:num(v.interaction_count),
   created_at:when(v.date_created),updated_at:when(v.date_modified)})))),
 tool('opportunities','Opportunities (deals), the most recently changed first: name, status, priority, pipeline and stage, company, value, chance of winning, close date, who it is assigned to, and when made, changed and last moved to another stage.',
  {status:opt(oneOf(Object.keys(STATUS),'Only opportunities in this status.')),since:SINCE,until:UNTIL,modified_since:opt(str('Only those changed at or after this day or moment (UTC).',20,DATE)),count:COUNT},
  async(a,c)=>out('Copper opportunities',(await search(c,'opportunities',{...made(a),...(a.status?{status_ids:[STATUS[a.status]]}:{}),...(a.modified_since?{minimum_modified_date:secs(a.modified_since)}:{}),sort_by:'date_modified',sort_direction:'desc'},a.count||1000,'opportunities')).map(v=>({id:String(v.id),name:txt(v.name),status:txt(v.status),priority:txt(v.priority),
   pipeline_id:txt(v.pipeline_id),stage_id:txt(v.pipeline_stage_id),company_id:txt(v.company_id),company:txt(v.company_name),primary_contact_id:txt(v.primary_contact_id),assignee_id:txt(v.assignee_id),monetary_value:num(v.monetary_value),monetary_unit:txt(v.monetary_unit),win_probability:num(v.win_probability),
   close_date:txt(v.close_date),customer_source_id:txt(v.customer_source_id),loss_reason_id:txt(v.loss_reason_id),tags:tags(v.tags),interactions:num(v.interaction_count),created_at:when(v.date_created),updated_at:when(v.date_modified),stage_changed_at:when(v.date_stage_changed),last_contacted_at:when(v.date_last_contacted)})))),
 tool('pipelines','The pipelines and their stages, a row a stage in the pipeline\'s order: the names behind the pipeline and stage ids of an opportunity, and each stage\'s chance of winning.',{},
  async(_a,c)=>{let r:unknown;try{r=await c.http.json(BASE+'pipelines',{headers:head(c),noCache:true});}catch(e){throw refused(e,'pipelines');}
   if(!Array.isArray(r))throw Error('Copper did not answer with a list of pipelines.');
   return out('Copper pipeline stages',(r as Obj[]).flatMap(p=>(Array.isArray(p.stages)?p.stages as Obj[]:[]).map((st,i)=>({pipeline_id:String(p.id),pipeline:txt(p.name),pipeline_type:txt(p.type),is_revenue:typeof p.is_revenue==='boolean'?p.is_revenue:null,stage_id:String(st.id),stage:txt(st.name),position:i+1,win_probability:num(st.win_probability)}))));}),
 tool('users','The users of the account: name and email — the names behind an assignee id.',{},
  async(_a,c)=>out('Copper users',(await search(c,'users',{},MOST,'users')).map(v=>({id:String(v.id),name:txt(v.name),email:txt(v.email)})))),
]};
})();
