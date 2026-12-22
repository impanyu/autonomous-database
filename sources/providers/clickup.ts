import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// ClickUp, studied 2026-12-22 from the documentation only (developer.clickup.com: authentication, Get Authorized
// Workspaces, Get Filtered Team Tasks, Get Tasks, rate limits, common errors): there was no account to ask, so it was
// never asked live. A user's own ClickUp, asked at https://api.clickup.com/api/v2/ with a personal token of theirs
// (pk_…) in the header Authorization as it is — without "Bearer". What v2 calls a team is a Workspace. The tasks of a
// Workspace come 100 a page (page, from 0), last changed first; the page does not say how the last page is told, so
// reading stops at a page of fewer than 100, an empty one, or one that says last_page. Days are Unix milliseconds,
// as text. Left unread on the pages: every type a status may have (open, custom and closed are shown; done is taken
// as ended too), and the unit of time_estimate (taken as milliseconds, like time_spent).
export const clickup:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='CLICKUP_API_TOKEN',BASE='https://api.clickup.com/api/v2/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const when=(v:unknown):string|null=>{const n=num(v);return n===null||n<=0?null:new Date(n).toISOString();};
const hours=(v:unknown):number|null=>{const n=num(v);return n===null?null:Math.round(n/36e3)/100;};
const who=(u:Obj|null|undefined):string|null=>typeof u==='string'?u:txt(u?.username||u?.email);
const names=(l:unknown,of:(x:Obj)=>string|null):string|null=>{const p=(Array.isArray(l)?l as Obj[]:[]).map(of).filter(Boolean);return p.length?p.join(', '):null;};
const ID=/^[0-9]{1,30}$/,DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const CATEGORY:Record<string,string>={open:'To Do',custom:'In Progress',closed:'Done',done:'Done'};
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('ClickUp is asked with a user\'s own key: ask through a connection (connection.connect({source: "clickup", secret: "<personal API token, pk_…>"})).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:key},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('ClickUp did not accept the token of this connection (HTTP 401): it is wrong or was regenerated. Its user connects again with a current token (Settings > Apps > API Token).');
  if(e.status===403)throw Error('The token\'s user may not see '+what+' (HTTP 403). '+e.message);
  if(e.status===404)throw Error('ClickUp has no '+what+' that this token reaches (HTTP 404): check its id.');
  if(e.status===429)throw Error('ClickUp is asked too fast (HTTP 429): 100 requests a minute for a token on most plans. '+e.message);
  throw e;}
}
const teams=async(c:ToolCtx):Promise<Obj[]>=>{const r=await ask(c,'team','Workspaces');return Array.isArray(r?.teams)?r.teams:[];};
return {id:'clickup',name:'ClickUp',description:'A user\'s own ClickUp, read-only: its Workspaces and their tasks — what each is, its status, priority, list, folder, who has it, its tags, and when it was made, due and closed — asked with that user\'s personal token through a connection.',available:env=>!!env(KEY),tools:[
 tool('workspaces','The Workspaces the token reaches, with how many members each has.',{},
  async(_a,c)=>({title:'ClickUp Workspaces',source:'ClickUp API v2 (the connected account)',rows:(await teams(c)).map(t=>({id:String(t.id),name:txt(t.name),members:Array.isArray(t.members)?t.members.length:null}))})),
 tool('tasks','Tasks, last changed first, closed ones and subtasks too: what each is, its status and priority, the list and folder it is in, who has it, its tags, and when it was made, due and closed. Of one Workspace (workspace, or the one the connection names), else of every Workspace the token reaches.',
  {workspace:opt(str('The id of one Workspace (workspaces lists them).',30,ID)),since:opt(str('Only tasks changed since this day or moment (UTC), "2026-11-01".',20,DATE)),open:opt(bool('true: only tasks not closed.')),count:opt(int('How many (default 500, up to 50,000). Each 100 is one request.',1,50000))},
  async(a,c)=>{const want=a.count||500,one=a.workspace||txt(c.settings?.workspace),rows:Obj[]=[];
   if(one&&!ID.test(one))throw Error('The workspace of this connection is its id, digits alone; "'+one+'" is not one (the operation workspaces lists them).');
   const ws:Obj[]=one?[{id:one,name:null}]:await teams(c);
   const since=a.since?Date.parse(a.since.length===10?a.since+'T00:00:00Z':a.since):null;
   for(const w of ws){
    for(let page=0;rows.length<want;page++){
     const p=new URLSearchParams({page:String(page),order_by:'updated',subtasks:'true'});if(!a.open)p.set('include_closed','true');if(since!==null)p.set('date_updated_gt',String(since));
     const r=await ask(c,'team/'+w.id+'/task?'+p,'Workspace '+w.id);const got:Obj[]=Array.isArray(r?.tasks)?r.tasks:[];
     for(const t of got)rows.push({...t,_workspace:txt(w.name)});
     if(got.length<PAGE||r?.last_page===true)break;}
    if(rows.length>=want)break;}
   return {title:'ClickUp tasks',source:'ClickUp API v2 (the connected account)',rows:rows.slice(0,want).map(t=>{const type=txt(t.status?.type),folder=t.folder||t.project;
    return {id:String(t.id),custom_id:txt(t.custom_id),name:txt(t.name),status:txt(t.status?.status),status_type:type,status_category:type?CATEGORY[type]||'In Progress':null,priority:txt(t.priority?.priority),
     list:txt(t.list?.name),folder:folder&&folder.hidden!==true?txt(folder.name):null,workspace:t._workspace,assignee:names(t.assignees,who),creator:who(t.creator),tags:names(t.tags,x=>typeof x==='string'?x:txt(x?.name)),parent:txt(t.parent),
     points:num(t.points),estimate_hours:hours(t.time_estimate),spent_hours:hours(t.time_spent),start:when(t.start_date),due:when(t.due_date),created_at:when(t.date_created),updated_at:when(t.date_updated),closed_at:when(t.date_closed),done_at:when(t.date_done),
     ended_at:when(t.date_closed||t.date_done),archived:t.archived===true,url:txt(t.url)};})};}),
]};
})();
