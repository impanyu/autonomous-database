import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// GitLab, studied 2026-12-23 from its REST API documentation: docs.gitlab.com/api/rest/ (the /api/v4 address, page and
// per_page, a project named by its id or its path with / written %2F), /api/rest/authentication/ (the PRIVATE-TOKEN
// header, the read_api scope), /api/rest/troubleshooting/ (what 401, 403, 404 and 429 mean), /api/projects/,
// /api/issues/, /api/merge_requests/ and /api/pipelines/ (the first 100,000 characters of the projects, issues and
// merge requests pages: their ends were not read). The page of GitLab.com's own rate limits (/user/gitlab_com/
// rate_limits/) was not read, so no figure is given. There was no account to ask, so it was never asked live.
// A user's own GitLab — GitLab.com, or a self-managed one named by the setting "host" — asked at
// https://<host>/api/v4 with a personal access token of theirs sent in the PRIVATE-TOKEN header. A list is an array,
// 100 a page at most (per_page), the next is page+1; a page that is not full is the last. Only GET requests are made.
export const gitlab:ProviderDef=(()=>{
const {str,int,bool,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='GITLAB_ACCESS_TOKEN',PAGE=100,WALK=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const names=(list:unknown):string|null=>Array.isArray(list)?list.map(x=>String((x as Obj)?.name||(x as Obj)?.username||'')).filter(Boolean).join(', ')||null:null;
const words=(list:unknown):string|null=>Array.isArray(list)?list.map(x=>typeof x==='string'?x:String((x as Obj)?.name||'')).filter(Boolean).join(', ')||null:null;
const days=(from:unknown,to:unknown):number|null=>{const d=(Date.parse(String(to||''))-Date.parse(String(from||'')))/864e5;return Number.isFinite(d)&&d>=0?Math.round(d*100)/100:null;};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
const PROJECT=/^(\d+|[A-Za-z0-9_][A-Za-z0-9_.-]*(\/[A-Za-z0-9_][A-Za-z0-9_.-]*)+)$/;
const hostOf=(c:ToolCtx):string=>{const h=String(c.settings?.host||'gitlab.com').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/+$/,'');
 if(!/^[a-z0-9]([a-z0-9-]|\.(?!\.))*\.[a-z]{2,}(:\d{2,5})?$/.test(h))throw Error('The setting "host" of this connection is not the domain of a GitLab: settings {host: "gitlab.example.com"}, or none for GitLab.com. A GitLab kept under a path of its host is not reached.');
 return h;};
async function ask(c:ToolCtx,path:string,what:string):Promise<unknown>{
 const key=c.env(KEY);
 if(!key)throw Error('GitLab is asked with a user\'s own key: ask through a connection (connection.connect({source: "gitlab", secret: "<personal access token>"}); for a self-managed GitLab add settings: {host: "gitlab.example.com"}).');
 const host=hostOf(c);
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://'+host+'/api/v4/'+path,{headers:{'PRIVATE-TOKEN':key},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('GitLab at '+host+' did not accept the token of this connection (HTTP 401): it is wrong, expired or revoked. Its user connects again with a current personal access token (scope read_api).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' at '+host+' (HTTP 403): it needs the scope read_api, and a user who may see them. '+e.message);
  if(e.status===404)throw Error('GitLab at '+host+' has no '+what+' that this token reaches (HTTP 404): check the project (its number, or its path "group/project"), and that the token\'s user is a member of it.');
  if(e.status===429)throw Error('GitLab at '+host+' is asked too fast (HTTP 429): wait as long as its Retry-After says, then ask again. '+e.message);
  throw e;}
}
async function list(c:ToolCtx,path:string,want:number,q:Record<string,unknown>,what:string):Promise<Obj[]>{
 const rows:Obj[]=[],size=Math.min(PAGE,Math.max(1,want)),fixed=Object.entries(q).filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>[k,String(v)] as [string,string]);
 for(let page=1;rows.length<want;page++){const p=new URLSearchParams(fixed);p.set('per_page',String(size));p.set('page',String(page));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r))throw Error('GitLab did not answer with a list of '+what+'.');
  rows.push(...r as Obj[]);if(r.length<size)break;}
 return rows.slice(0,want);
}
const at=(project:string|number)=>'projects/'+encodeURIComponent(String(project));
const members=(c:ToolCtx,want:number,more:Record<string,unknown>={})=>list(c,'projects',want,{membership:true,order_by:'last_activity_at',sort:'desc',...more},'projects');
// The issues or merge requests of one project; or those the token's user wrote or was given, of every project, in one
// list; or (scope all, no project) of each project the user is a member of, one after the other: GitLab.com refuses
// to list everything at once (scope=all answers 400 there, its documentation says).
async function things(c:ToolCtx,kind:'issues'|'merge_requests',a:Obj,q:Record<string,unknown>):Promise<Obj[]>{
 const want=a.count||500,what=kind==='issues'?'issues':'merge requests',scope=a.scope||'all';
 const filters={...q,scope,state:a.state||'all',order_by:'created_at',sort:'desc',...(a.since?{created_after:moment(a.since)}:{}),...(a.until?{created_before:moment(a.until)}:{}),...(a.updated_since?{updated_after:moment(a.updated_since)}:{}),labels:a.labels,search:a.search};
 if(a.project)return list(c,at(a.project)+'/'+kind,want,filters,what+' of project '+a.project);
 if(scope!=='all')return list(c,kind,want,filters,what);
 const rows:Obj[]=[];
 for(const p of await members(c,WALK,{archived:false})){
  if(kind==='issues'&&(p.issues_enabled===false||(a.state==='opened'&&p.open_issues_count===0)))continue;
  if(kind==='merge_requests'&&p.merge_requests_enabled===false)continue;
  rows.push(...await list(c,at(p.id)+'/'+kind,want,filters,what+' of project '+(p.path_with_namespace||p.id)));}
 return rows.sort((x,y)=>String(y.created_at||'').localeCompare(String(x.created_at||''))).slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'GitLab REST API v4 (the connected account)',rows});
const project=opt(str('Only this project: its number (278964) or its path ("group/project"). Left out: every project the token\'s user is a member of.',300,PROJECT));
const COMMON={project,scope:opt(oneOf(['all','created_by_me','assigned_to_me'],'all (default): whoever wrote them. created_by_me, assigned_to_me: only the token\'s user\'s own, in one list across every project.')),
 since:opt(str('Only those created on or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only those created before this day or moment (UTC).',20,DATE)),updated_since:opt(str('Only those changed on or after this day or moment (UTC).',20,DATE)),
 labels:opt(str('Only those with every one of these labels, comma-separated: "bug,urgent".',400)),search:opt(str('Only those whose title or description holds these words.',200))};
return {id:'gitlab',name:'GitLab',description:'A user\'s own GitLab (GitLab.com or a self-managed one), read-only: the projects they are a member of, their issues and merge requests — who, what state, when opened, closed or merged, how long it took — and a project\'s pipelines, asked with that user\'s personal access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('projects','The projects the token\'s user is a member of, the most recently active first: name and path, group, visibility, default branch, stars, forks, open issues, when created and last active.',
  {search:opt(str('Only projects whose name, path or description holds these words.',200)),archived:opt(bool('true: only archived ones; false: only those not archived. Left out: both.')),count:opt(int('How many (default 200, up to 5,000). Each 100 is one request.',1,5000))},
  async(a,c)=>out('GitLab projects',(await members(c,a.count||200,{search:a.search,archived:a.archived})).map(p=>({id:String(p.id),name:txt(p.name),path:txt(p.path_with_namespace),group:txt(p.namespace?.full_path),description:txt(p.description),visibility:txt(p.visibility),default_branch:txt(p.default_branch),archived:flag(p.archived),
   stars:num(p.star_count),forks:num(p.forks_count),open_issues:num(p.open_issues_count),topics:words(p.topics),url:txt(p.web_url),created_at:txt(p.created_at),last_activity_at:txt(p.last_activity_at)})))),
 tool('issues','Issues, the newest first — of one project, or of every project the token\'s user is a member of: title, state, labels, who wrote it and who it is assigned to, milestone, when created, closed and due, and how many days it took to close.',
  {...COMMON,state:opt(oneOf(['opened','closed','all'],'Only issues in this state (default all).')),count:opt(int('How many (default 500, up to 20,000). Each 100 is one request; with no project and scope all, at least one request for each project.',1,20000))},
  async(a,c)=>out('GitLab issues',(await things(c,'issues',a,{})).map(i=>({id:String(i.id),number:num(i.iid),project_id:txt(i.project_id),reference:txt(i.references?.full),title:txt(i.title),state:txt(i.state),kind:txt(i.issue_type),labels:words(i.labels),author:txt(i.author?.name||i.author?.username),
   assignees:names(i.assignees),milestone:txt(i.milestone?.title),created_at:txt(i.created_at),updated_at:txt(i.updated_at),closed_at:txt(i.closed_at),due_date:txt(i.due_date),days_to_close:i.closed_at?days(i.created_at,i.closed_at):null,
   comments:num(i.user_notes_count),upvotes:num(i.upvotes),confidential:flag(i.confidential),hours_spent:num(i.time_stats?.total_time_spent)===null?null:Math.round(Number(i.time_stats.total_time_spent)/36)/100,url:txt(i.web_url)})))),
 tool('merge_requests','Merge requests, the newest first — of one project, or of every project the token\'s user is a member of: title, state, whether a draft, who wrote it, who reviews it, source and target branch, when created, merged and closed, who merged it, and how many days it took to merge.',
  {...COMMON,state:opt(oneOf(['opened','closed','locked','merged','all'],'Only merge requests in this state (default all).')),target_branch:opt(str('Only those meant for this branch: "main".',250)),
   count:opt(int('How many (default 500, up to 20,000). Each 100 is one request; with no project and scope all, at least one request for each project.',1,20000))},
  async(a,c)=>out('GitLab merge requests',(await things(c,'merge_requests',a,{target_branch:a.target_branch})).map(m=>({id:String(m.id),number:num(m.iid),project_id:txt(m.project_id),reference:txt(m.references?.full),title:txt(m.title),state:txt(m.state),draft:flag(m.draft),author:txt(m.author?.name||m.author?.username),
   assignees:names(m.assignees),reviewers:names(m.reviewers),source_branch:txt(m.source_branch),target_branch:txt(m.target_branch),labels:words(m.labels),milestone:txt(m.milestone?.title),created_at:txt(m.created_at),updated_at:txt(m.updated_at),merged_at:txt(m.merged_at),closed_at:txt(m.closed_at),
   merged_by:txt(m.merge_user?.name||m.merge_user?.username),days_to_merge:m.merged_at?days(m.created_at,m.merged_at):null,comments:num(m.user_notes_count),upvotes:num(m.upvotes),url:txt(m.web_url)})))),
 tool('pipelines','The pipelines (CI runs) of one project, the newest first: status, branch or tag, what started it, who, when created, started and finished, and how many seconds it ran and waited. The times and the seconds are one more request for each pipeline: details false leaves them out.',
  {project:str('The project: its number (278964) or its path ("group/project").',300,PROJECT),status:opt(oneOf(['created','waiting_for_resource','preparing','waiting_for_callback','pending','running','success','failed','canceling','canceled','skipped','manual','scheduled'],'Only pipelines in this status.')),
   ref:opt(str('Only pipelines of this branch or tag: "main".',250)),source:opt(str('Only pipelines started this way, by GitLab\'s own word for it: "push".',60,/^[a-z_]+$/)),
   since:opt(str('Only those created on or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only those created before this day or moment (UTC).',20,DATE)),
   details:opt(bool('false: only what the list says (no started_at, finished_at, seconds, user), one request for each 100. Default true: one more request for each pipeline.')),count:opt(int('How many (default 50, up to 2,000).',1,2000))},
  async(a,c)=>{const what='pipelines of project '+a.project,rows:Obj[]=[];
   for(const l of await list(c,at(a.project)+'/pipelines',a.count||50,{status:a.status,ref:a.ref,source:a.source,order_by:'id',sort:'desc',...(a.since?{created_after:moment(a.since)}:{}),...(a.until?{created_before:moment(a.until)}:{})},what)){
    const d=a.details===false?{}:(await ask(c,at(a.project)+'/pipelines/'+encodeURIComponent(String(l.id)),'pipeline '+l.id+' of project '+a.project)||{}) as Obj,p={...l,...d};
    rows.push({id:String(p.id),number:num(p.iid),project_id:txt(p.project_id),status:txt(p.status),source:txt(p.source),ref:txt(p.ref),tag:flag(p.tag),sha:txt(p.sha),name:txt(p.name),user:txt(p.user?.name||p.user?.username),
     created_at:txt(p.created_at),updated_at:txt(p.updated_at),started_at:txt(p.started_at),finished_at:txt(p.finished_at),duration_seconds:num(p.duration),queued_seconds:num(p.queued_duration),coverage:num(p.coverage),url:txt(p.web_url)});}
   return out('GitLab pipelines',rows);}),
]};
})();
