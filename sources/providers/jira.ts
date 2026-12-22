import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Jira Cloud, studied 2026-12-22 from developer.atlassian.com (basic auth for REST APIs, rate limiting) and
// Atlassian's published descriptions of the platform API v3 and the Jira Software API (no account: never asked live).
// A user's own site, asked at https://<site>.atlassian.net with an API token: HTTP Basic auth, "<email>:<token>".
// Issues are searched with JQL at /rest/api/3/search/jql (the older /search is being removed): the query must be
// bounded (some restriction beside the order), pages follow nextPageToken until it is absent (isLast). Projects,
// boards and sprints are pages by number (startAt, maxResults; isLast), users a plain list by startAt.
export const jira:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='JIRA_API_TOKEN';
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const names=(v:unknown):string|null=>Array.isArray(v)?v.map(x=>typeof x==='string'?x:String(x?.name||'')).filter(Boolean).join(', ')||null:null;
const DAY=/^\d{4}-\d{2}-\d{2}$/;
type Site={root:string;headers:Record<string,string>;site:string};
function open(c:ToolCtx):Site{
 const key=c.env(KEY);
 if(!key)throw Error('Jira is asked with a user\'s own token: ask through a connection (connection.connect({source: "jira", secret: "<email>:<API token>", settings: {site: "<yours>"}})).');
 const site=String(c.settings?.site||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\.atlassian\.net.*$/,'');
 if(!/^[a-z0-9][a-z0-9-]{0,62}$/.test(site))throw Error('The connection does not say which Jira site: settings {site: "<yours>"}, the first part of its address (yours.atlassian.net).');
 // The secret of a connection is the address of the Atlassian account and its token, as one: "<email>:<token>".
 const cut=key.indexOf(':'),email=cut>0?key.slice(0,cut).trim():'',token=cut>0?key.slice(cut+1).trim():'';
 if(!/^[^\s@:]+@[^\s@:]+$/.test(email)||!token)throw Error('The secret of this connection is not "<email>:<API token>" — the address of the Atlassian account that made the token, a colon, the token. Its user connects again.');
 return {root:'https://'+site+'.atlassian.net',headers:{Authorization:'Basic '+Buffer.from(email+':'+token,'utf8').toString('base64'),Accept:'application/json'},site};
}
async function ask(c:ToolCtx,s:Site,path:string,p:URLSearchParams):Promise<any>{
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 return c.http.json(s.root+path+'?'+p,{headers:s.headers,noCache:true}).catch((e:unknown)=>{
  if(e instanceof PublicHttpError&&e.status===401)throw Error('Jira did not accept the token of this connection (HTTP 401): the token or the email is wrong, or the token was revoked. Its user connects again.');
  if(e instanceof PublicHttpError&&e.status===403)throw Error('Jira refused this at '+s.site+'.atlassian.net (HTTP 403): the account of the token may not see '+path+' (users need the permission to browse users and groups; boards need Jira Software).');
  if(e instanceof PublicHttpError&&e.status===404)throw Error('There is no '+path+' at '+s.site+'.atlassian.net (HTTP 404): check the site of the connection, and the board when one was named.');
  if(e instanceof PublicHttpError&&e.status===400)throw Error('Jira did not understand the search (HTTP 400): '+e.message+' Check the JQL: names with spaces go in double quotes, and there must be some restriction beside the order.');
  throw e;});
}
// Pages by number: startAt and maxResults, until isLast or a page that is not full.
async function pages(c:ToolCtx,s:Site,path:string,want:number,size:number,filters:Record<string,unknown>,at:string|null='values'):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let n=0;rows.length<want&&n<1000;n++){
  const p=new URLSearchParams();for(const [k,v] of Object.entries(filters))if(v!==undefined&&v!==null&&v!=='')p.set(k,String(v));
  p.set('startAt',String(rows.length));p.set('maxResults',String(Math.min(size,want-rows.length)));
  const r=await ask(c,s,path,p);const got:Obj[]=at===null?(Array.isArray(r)?r:[]):(Array.isArray(r?.[at])?r[at]:[]);rows.push(...got);
  if(!got.length||(at!==null&&r?.isLast===true)||got.length<Math.min(size,want-rows.length+got.length))break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Jira Cloud REST API (the connected site)',rows});
const FIELDS='summary,status,issuetype,priority,assignee,reporter,project,labels,components,fixVersions,created,updated,resolutiondate,duedate,resolution,parent,timeoriginalestimate,timespent';
const quoted=(v:string)=>'"'+v.replace(/["\\]/g,'')+'"';
const count=opt(int('How many (default 500, up to 100,000). Each 100 is one request.',1,100000));
return {id:'jira',name:'Jira',description:'A user\'s own Jira Cloud site, read-only: issues (found by project, status or JQL), projects, people, boards and their sprints — asked with an API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('issues','Issues, last changed first: what it is, its status, who has it, when it was made, resolved and due, time estimated and spent.',
  {project:opt(str('Only issues of this project, by its key (projects lists them).',40,/^[A-Za-z][A-Za-z0-9_]*$/)),status:opt(oneOf(['to do','in progress','done'],'Only issues whose status is of this category.')),changed_from:opt(str('Only issues changed on or after this day.',10,DAY)),
   jql:opt(str('A search in JQL instead of the three above, for anything else (e.g. \'assignee = currentUser() AND sprint in openSprints()\'). It must restrict something.',2000)),count},
  async(a,c)=>{const s=open(c),want=a.count||500;
   if(a.jql&&(a.project||a.status||a.changed_from))throw Error('Give jql alone, or project, status and changed_from: not both.');
   const parts=[a.project?'project = '+quoted(a.project):'',a.status?'statusCategory = '+quoted(({'to do':'To Do','in progress':'In Progress','done':'Done'} as Obj)[a.status]):'',a.changed_from?'updated >= '+quoted(a.changed_from):''].filter(Boolean);
   // Jira answers no search without a restriction: with nothing asked, the last 90 days of changes.
   const jql=a.jql?String(a.jql):(parts.length?parts.join(' AND '):'updated >= -90d')+' ORDER BY updated DESC';
   const rows:Obj[]=[];let token='';
   for(let n=0;rows.length<want&&n<1000;n++){
    const p=new URLSearchParams({jql,fields:FIELDS,maxResults:String(Math.min(100,want-rows.length))});if(token)p.set('nextPageToken',token);
    const r=await ask(c,s,'/rest/api/3/search/jql',p);const got:Obj[]=Array.isArray(r?.issues)?r.issues:[];rows.push(...got);
    token=String(r?.nextPageToken||'');if(!got.length||!token||r?.isLast===true)break;}
   return out('Jira issues',rows.slice(0,want).map(x=>{const f:Obj=x.fields||{};
    return {id:x.key,summary:txt(f.summary),type:txt(f.issuetype?.name),status:txt(f.status?.name),status_category:txt(f.status?.statusCategory?.name),priority:txt(f.priority?.name),resolution:txt(f.resolution?.name),project:txt(f.project?.key),project_name:txt(f.project?.name),
     assignee:txt(f.assignee?.displayName),assignee_id:txt(f.assignee?.accountId),reporter:txt(f.reporter?.displayName),reporter_id:txt(f.reporter?.accountId),parent:txt(f.parent?.key),labels:names(f.labels),components:names(f.components),fix_versions:names(f.fixVersions),
     created_at:txt(f.created),updated_at:txt(f.updated),resolved_at:txt(f.resolutiondate),due:txt(f.duedate),estimate_hours:num(f.timeoriginalestimate)===null?null:Math.round(num(f.timeoriginalestimate)!/36)/100,spent_hours:num(f.timespent)===null?null:Math.round(num(f.timespent)!/36)/100,url:s.root+'/browse/'+x.key};}));}),
 tool('projects','The projects of the site: key, name, kind, how many issues, when one last changed.',{query:opt(str('Only projects whose key or name holds this.',80)),count},
  async(a,c)=>{const s=open(c);return out('Jira projects',(await pages(c,s,'/rest/api/3/project/search',a.count||500,100,{query:a.query,expand:'description,lead,insight',orderBy:'key'})).map(x=>({id:x.key,number:txt(x.id),name:txt(x.name),kind:txt(x.projectTypeKey),style:txt(x.style),category:txt(x.projectCategory?.name),lead:txt(x.lead?.displayName),description:txt(x.description),
   issues:num(x.insight?.totalIssueCount),last_issue_change_at:txt(x.insight?.lastIssueUpdateTime),archived:x.archived??null,url:s.root+'/browse/'+x.key})));}),
 tool('users','The people of the site: name, whether active, and their address where they let it be seen.',{count},
  async(a,c)=>{const s=open(c);return out('Jira users',(await pages(c,s,'/rest/api/3/users/search',a.count||500,100,{},null)).map(x=>({id:x.accountId,name:txt(x.displayName),email:txt(x.emailAddress),kind:txt(x.accountType),active:x.active??null,time_zone:txt(x.timeZone),locale:txt(x.locale)})));}),
 tool('boards','The boards of Jira Software: name, scrum or kanban, the project each is of.',{project:opt(str('Only boards of this project, by its key.',40,/^[A-Za-z][A-Za-z0-9_]*$/)),count},
  async(a,c)=>{const s=open(c);return out('Jira boards',(await pages(c,s,'/rest/agile/1.0/board',a.count||500,50,{projectKeyOrId:a.project})).map(x=>({id:x.id,name:txt(x.name),type:txt(x.type),project:txt(x.location?.projectKey),project_name:txt(x.location?.projectName||x.location?.displayName)})));}),
 tool('sprints','The sprints of one board: name, state, when it began, was to end and was completed, its goal.',{board:int('The board, by its id (boards lists them).',1,2000000000),state:opt(oneOf(['future','active','closed'],'Only sprints in this state.')),count},
  async(a,c)=>{const s=open(c);return out('Jira sprints',(await pages(c,s,'/rest/agile/1.0/board/'+a.board+'/sprint',a.count||500,50,{state:a.state})).map(x=>({id:x.id,board_id:a.board,name:txt(x.name),state:txt(x.state),start_at:txt(x.startDate),end_at:txt(x.endDate),completed_at:txt(x.completeDate),goal:txt(x.goal),origin_board_id:x.originBoardId??null})));}),
]};
})();
