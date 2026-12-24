import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Bitbucket Cloud, studied 2026-12-23 from its REST API documentation: developer.atlassian.com/cloud/bitbucket/rest/
// intro/ (the address https://api.bitbucket.org/2.0; API tokens — HTTP Basic with the Atlassian account's email as
// the name and the token as the password; app passwords, deprecated; access tokens sent as Bearer; pagination:
// {values, next, pagelen, page, size}, pagelen 10 to 100, the next link followed as given and never built; filtering
// and sorting with q and sort) and the specification at /cloud/bitbucket/swagger.json (GET /repositories/
// {workspace}, GET /repositories/{workspace}/{repo_slug}/pullrequests, and the repository, pullrequest, account,
// project and branch definitions). There was no workspace to ask, so it was never asked live. A user's own Bitbucket
// workspace. Not read: the rate limits (the introduction gives none), and whether a list of pull requests takes 100
// a page (50 are asked for). Only GET requests are made.
export const bitbucket:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='BITBUCKET_API_TOKEN',BASE='https://api.bitbucket.org/2.0/';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const days=(from:unknown,to:unknown):number|null=>{const d=(Date.parse(String(to||''))-Date.parse(String(from||'')))/864e5;return Number.isFinite(d)&&d>=0?Math.round(d*100)/100:null;};
const SLUG=/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}$/;
const workspaceOf=(c:ToolCtx):string=>{const w=String(c.settings?.workspace||'').trim();
 if(!SLUG.test(w))throw Error('A Bitbucket connection says which workspace: settings {workspace: "acme"} — its id, the first part of the address of its repositories (bitbucket.org/acme/…).');
 return w;};
async function ask(c:ToolCtx,url:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Bitbucket is asked with a user\'s own key: ask through a connection (connection.connect({source: "bitbucket", secret: "<email>:<API token>", settings: {workspace: "<yours>"}}); a workspace or repository access token goes alone, without the email).');
 const i=key.indexOf(':'),basic=i>0;
 if(basic&&!/^[^\s@:]+@[^\s@:]+$/.test(key.slice(0,i)))throw Error('The secret of this connection is not "<email>:<API token>" — the address of the Atlassian account that made the token, a colon, the token — nor an access token alone. Its user connects again.');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(url,{headers:{Authorization:basic?'Basic '+Buffer.from(key,'utf8').toString('base64'):'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Bitbucket did not accept the token of this connection (HTTP 401): it is wrong, has expired (an API token lives a year at most) or was revoked. Its user connects again.');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): it needs the scopes that read repositories and pull requests, and a user who may see them. '+e.message);
  if(e.status===404)throw Error('Bitbucket has no '+what+' that this token reaches (HTTP 404): check the workspace of the connection and the repository.');
  if(e.status===429)throw Error('Bitbucket is asked too fast (HTTP 429). '+e.message);
  throw e;}
}
async function pages(c:ToolCtx,path:string,q:[string,string][],size:number,want:number,what:string):Promise<Obj[]>{
 const p=new URLSearchParams(q);p.set('pagelen',String(Math.max(10,Math.min(size,want))));
 const rows:Obj[]=[];let url=BASE+path+'?'+p;
 for(let i=0;i<5000&&rows.length<want;i++){const r=await ask(c,url,what);if(!Array.isArray(r?.values))throw Error('Bitbucket did not answer with a list of '+what+'.');
  rows.push(...r.values as Obj[]);const next=txt(r.next);if(!next||!r.values.length||next===url)break;
  if(!next.startsWith(BASE))throw Error('Bitbucket gave a next page outside its own address; it was not followed.');url=next;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Bitbucket Cloud REST API 2.0 (the connected workspace)',rows});
const STATES=['OPEN','MERGED','DECLINED','SUPERSEDED'];
return {id:'bitbucket',name:'Bitbucket',description:'A user\'s own Bitbucket Cloud workspace, read-only: its repositories — name, project, language, size, main branch, when made and last changed — and the pull requests of one repository with who wrote each, from and to which branch, where it stands and how long it took to close, asked with an API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('repositories','The repositories of the workspace, the most recently changed first: name, project, whether private, language, size, main branch, when made and last changed.',
  {role:opt(oneOf(['admin','contributor','member','owner'],'Only repositories on which the token\'s user has this role.')),count:opt(int('How many (default 500, up to 20,000). Each 100 are one request.',1,20000))},
  async(a,c)=>{const w=workspaceOf(c);
   return out('Bitbucket repositories',(await pages(c,'repositories/'+encodeURIComponent(w),[['sort','-updated_on'],...(a.role?[['role',a.role] as [string,string]]:[])],100,a.count||500,'repositories of workspace '+w)).map(v=>({id:txt(v.uuid)||String(v.full_name),name:txt(v.name),full_name:txt(v.full_name),description:txt(v.description),
    private:flag(v.is_private),language:txt(v.language),size_bytes:num(v.size),project:txt(v.project?.name),project_key:txt(v.project?.key),main_branch:txt(v.mainbranch?.name),has_issues:flag(v.has_issues),fork_policy:txt(v.fork_policy),created_at:txt(v.created_on),updated_at:txt(v.updated_on),url:txt(v.links?.html?.href)})));}),
 tool('pull_requests','The pull requests of one repository: title, state, whether a draft, who wrote it, source and destination branch, how many comments and open tasks, when created, last updated and closed (merged, declined or superseded), and how many days that took.',
  {repository:str('The repository, by its slug — the last part of its address: "website".',100,SLUG),state:opt(oneOf([...STATES,'ALL'],'Only pull requests in this state (default OPEN, as Bitbucket lists them; ALL: every state).')),count:opt(int('How many (default 500, up to 20,000). Each 50 are one request.',1,20000))},
  async(a,c)=>{const w=workspaceOf(c),full=w+'/'+a.repository,states=a.state==='ALL'?STATES:a.state?[a.state]:[];
   return out('Bitbucket pull requests',(await pages(c,'repositories/'+encodeURIComponent(w)+'/'+encodeURIComponent(a.repository)+'/pullrequests',states.map(s=>['state',s] as [string,string]),50,a.count||500,'pull requests of '+full)).map(v=>({id:full+'#'+v.id,number:num(v.id),repository:full,title:txt(v.title),state:txt(v.state),draft:flag(v.draft),
    author:txt(v.author?.display_name),source_branch:txt(v.source?.branch?.name),target_branch:txt(v.destination?.branch?.name),comments:num(v.comment_count),open_tasks:num(v.task_count),closed_by:txt(v.closed_by?.display_name),reason:txt(v.reason),
    created_at:txt(v.created_on),updated_at:txt(v.updated_on),closed_at:txt(v.closed_on),days_to_close:v.closed_on?days(v.created_on,v.closed_on):null,url:txt(v.links?.html?.href)})));}),
]};
})();
