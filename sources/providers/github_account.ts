import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// GitHub, studied 2026-12-22 from the documentation only (docs.github.com/en/rest: authenticating, API versions,
// pagination, rate limits, repositories, issues, pulls): there was no account to ask, so it was never asked live.
// A user's own GitHub, asked at https://api.github.com with a personal access token of theirs sent as a Bearer token,
// Accept: application/vnd.github+json and X-GitHub-Api-Version: 2022-11-28 (kept until March 2028). A list comes 100
// a page at most (per_page), the next is page=<n+1>; a page of fewer than asked is the last. To the REST API every
// pull request is an issue too: the list of a repository's issues gives both, a pull request told by its
// pull_request key — so one list serves for both, and it alone is narrowed by since (last changed after).
export const githubAccount:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='GITHUB_ACCOUNT_TOKEN',BASE='https://api.github.com/',PAGE=100,REPOS=30;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const names=(l:unknown,of:(x:any)=>unknown):string|null=>{const p=(Array.isArray(l)?l:[]).map(of).filter(Boolean);return p.length?p.join(', '):null;};
const REPO=/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/,DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
async function list(c:ToolCtx,path:string,want:number,q:Record<string,string>,what:string):Promise<Obj[]>{
 const key=c.env(KEY);
 if(!key)throw Error('GitHub is asked with a user\'s own key: ask through a connection (connection.connect({source: "github_account", secret: "<personal access token>"})).');
 const rows:Obj[]=[];
 for(let page=1;rows.length<want;page++){
  const p=new URLSearchParams({...q,per_page:String(PAGE),page:String(page)});let got:unknown;
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  try{got=await c.http.json(BASE+path+'?'+p,{headers:{Authorization:'Bearer '+key,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},noCache:true});}
  catch(e){
   if(!(e instanceof PublicHttpError))throw e;
   if(e.status===401)throw Error('GitHub did not accept the token of this connection (HTTP 401): it is wrong, has ended or was revoked. Its user connects again with a current token.');
   if(e.status===403||e.status===429)throw Error('GitHub refused (HTTP '+e.status+'): the token may not read '+what+' (a fine-grained token is given Issues, Pull requests and Metadata to read, on the repositories wanted), or it is asked too much for now (5,000 requests an hour). '+e.message);
   if(e.status===404)throw Error('GitHub has no '+what+' that this token reaches (HTTP 404): check its name, and that the token was given that repository.');
   if(e.status===410)throw Error('GitHub has switched off '+what+' (HTTP 410): issues are disabled there.');
   throw e;}
  const l:Obj[]=Array.isArray(got)?got as Obj[]:[];rows.push(...l);if(l.length<PAGE)break;}
 return rows.slice(0,want);
}
const repos=(c:ToolCtx,want:number)=>list(c,'user/repos',want,{sort:'pushed',direction:'desc'},'repositories');
return {id:'github_account',name:'GitHub (your account)',description:'A user\'s own GitHub, read-only: the repositories they reach and the issues and pull requests in them — what each is, open or closed, why it was closed or whether it was merged, who opened it, who has it, its labels and milestone, and when — asked with that user\'s personal access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('repositories','The repositories the token reaches, last pushed first: whose each is, whether private, archived or a fork, its language, stars, open issues and when it was last pushed.',
  {count:opt(int('How many (default 100, up to 5,000). Each 100 is one request.',1,5000))},
  async(a,c)=>({title:'GitHub repositories',source:'GitHub REST API (the connected account)',rows:(await repos(c,a.count||100)).map(r=>({id:txt(r.full_name),name:txt(r.name),owner:txt(r.owner?.login),private:r.private===true,archived:r.archived===true,fork:r.fork===true,description:txt(r.description),language:txt(r.language),stars:num(r.stargazers_count),open_issues:num(r.open_issues_count),
   default_branch:txt(r.default_branch),created_at:txt(r.created_at),updated_at:txt(r.updated_at),pushed_at:txt(r.pushed_at),url:txt(r.html_url)}))})),
 tool('issues','Issues and pull requests, open and closed, last changed first within each repository: what each is, its state and why it was closed, who opened it, who has it, its labels and milestone, and when it was opened and closed. Of one repository (repository, or the one the connection names), else of the 30 repositories pushed to last.',
  {repository:opt(str('One repository, "owner/name".',140,REPO)),since:opt(str('Only those changed since this day or moment (UTC), "2026-11-01".',20,DATE)),open:opt(bool('true: only open ones.')),kind:opt(str('"issue" or "pull request": only that kind. Left out: both.',14,/^(issue|pull request)$/)),count:opt(int('How many (default 500, up to 50,000). Each 100 is one request.',1,50000))},
  async(a,c)=>{const want=a.count||500,one=a.repository||txt(c.settings?.repository);
   if(one&&!REPO.test(one))throw Error('The repository of this connection is written "owner/name"; "'+one+'" is not.');
   const of:string[]=one?[one]:(await repos(c,REPOS)).filter(r=>r.archived!==true&&r.has_issues!==false).map(r=>String(r.full_name));
   const q:Record<string,string>={state:a.open?'open':'all',sort:'updated',direction:'desc'};if(a.since)q.since=a.since.length===10?a.since+'T00:00:00Z':a.since;
   const rows:Obj[]=[];
   for(const full of of){if(rows.length>=want)break;
    for(const i of await list(c,'repos/'+full+'/issues',want-rows.length,q,'the repository '+full)){const pr=!!i.pull_request;if(a.kind&&(a.kind==='pull request')!==pr)continue;rows.push({...i,_repo:full,_pr:pr});}}
   return {title:'GitHub issues and pull requests',source:'GitHub REST API (the connected account)',...(one?{}:{note:'Of the '+of.length+' repositories pushed to last that have issues; name one with repository for another.'}),rows:rows.slice(0,want).map(i=>{const merged=txt(i.pull_request?.merged_at),closed=i.state==='closed';
    return {id:i._repo+'#'+i.number,number:num(i.number),name:txt(i.title),kind:i._pr?'Pull request':txt(i.type?.name)||'Issue',repository:i._repo,state:txt(i.state),state_category:closed?'Done':i._pr&&i.draft===true?'To Do':i._pr||(Array.isArray(i.assignees)&&i.assignees.length)?'In Progress':'To Do',
     resolution:!closed?null:i._pr?(merged?'Merged':'Closed without merging'):({completed:'Completed',not_planned:'Not planned',duplicate:'Duplicate'} as Record<string,string>)[String(i.state_reason)]||'Closed',draft:i.draft===true,author:txt(i.user?.login),assignee:names(i.assignees,x=>x?.login),labels:names(i.labels,x=>typeof x==='string'?x:x?.name),milestone:txt(i.milestone?.title),comments:num(i.comments),
     created_at:txt(i.created_at),updated_at:txt(i.updated_at),closed_at:txt(i.closed_at),merged_at:merged,url:txt(i.html_url)};})};}),
]};
})();
