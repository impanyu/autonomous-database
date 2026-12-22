import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Asana, studied 2026-12-22 from the documentation only (developers.asana.com: personal access token, pagination,
// rate limits, input/output options, errors; the reference of workspaces, projects and tasks): there was no account to
// ask, so it was never asked live. A user's own Asana, asked at https://app.asana.com/api/1.0/ with a personal access
// token of theirs sent as a Bearer token. A list answers {data:[…], next_page:{offset}|null}: 100 a page at most
// (limit), the next page is offset=<next_page.offset>. A list gives only an object's gid and name unless the fields
// wanted are named in opt_fields, comma-separated, those of an object within by a dot (assignee.name). Tasks are
// listed one project at a time (GET /projects/<gid>/tasks); a task in several projects is given once.
export const asana:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='ASANA_ACCESS_TOKEN',BASE='https://app.asana.com/api/1.0/',PAGE=100;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const names=(l:unknown):string|null=>{const p=(Array.isArray(l)?l as Obj[]:[]).map(x=>x?.name).filter(Boolean);return p.length?p.join(', '):null;};
const GID=/^[0-9]{1,30}$/,DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
// One list, page after page. A list Asana cuts short (about 1,000 objects) ends in HTTP 400 on its last page: what was read is kept.
async function list(c:ToolCtx,path:string,want:number,q:Record<string,unknown>,what:string):Promise<{rows:Obj[];cut:boolean}>{
 const key=c.env(KEY);
 if(!key)throw Error('Asana is asked with a user\'s own key: ask through a connection (connection.connect({source: "asana", secret: "<personal access token>"})).');
 const rows:Obj[]=[];let offset='',cut=false;
 while(rows.length<want){
  const p=new URLSearchParams({limit:String(Math.min(PAGE,want-rows.length))});
  for(const [k,v] of Object.entries(q))if(v!==undefined&&v!==null&&v!=='')p.set(k,String(v));
  if(offset)p.set('offset',offset);
  let r:Obj;
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  try{r=await c.http.json(BASE+path+'?'+p,{headers:{Authorization:'Bearer '+key},noCache:true}) as Obj;}
  catch(e){
   if(!(e instanceof PublicHttpError))throw e;
   if(e.status===400&&offset&&rows.length){cut=true;break;}
   if(e.status===401)throw Error('Asana did not accept the token of this connection (HTTP 401): it is wrong, was revoked, or the workspace has switched this app off. Its user connects again with a current token.');
   if(e.status===402)throw Error('Asana keeps '+what+' for paid workspaces (HTTP 402).');
   if(e.status===403)throw Error('The token\'s user may not see '+what+' (HTTP 403). '+e.message);
   if(e.status===404)throw Error('Asana has no '+what+' that this token reaches (HTTP 404): check its id.');
   if(e.status===429)throw Error('Asana is asked too fast (HTTP 429): 150 requests a minute on a free workspace, 1,500 on a paid one. '+e.message);
   throw e;}
  const got:Obj[]=Array.isArray(r?.data)?r.data:[];rows.push(...got);
  const next=r?.next_page?.offset;if(!next||!got.length)break;offset=String(next);}
 return {rows:rows.slice(0,want),cut};
}
const out=(title:string,rows:Obj[],note?:string)=>({title,source:'Asana API 1.0 (the connected account)',...(note?{note}:{}),rows});
const workspace=opt(str('The workspace, by its id (workspaces lists them). Default: the connection\'s own, else every workspace of the account.',30,GID));
async function workspacesOf(c:ToolCtx,given:unknown):Promise<Obj[]>{
 const said=String(given||c.settings?.workspace||'').trim();if(said){if(!GID.test(said))throw Error('A workspace is named by its id, all digits: workspaces lists them.');return [{gid:said,name:null}];}
 return (await list(c,'workspaces',1000,{opt_fields:'name,is_organization'},'the list of workspaces')).rows;
}
const P_FIELDS='name,archived,completed,completed_at,color,created_at,modified_at,due_on,start_on,owner.name,team.name,workspace.name,permalink_url,current_status_update.title,resource_subtype';
async function projectsOf(c:ToolCtx,a:Obj,want:number):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(const w of await workspacesOf(c,a.workspace)){if(rows.length>=want)break;
  rows.push(...(await list(c,'projects',want-rows.length,{workspace:w.gid,archived:a.archived===undefined?undefined:a.archived,opt_fields:P_FIELDS},'the projects of the workspace '+w.gid)).rows.map(p=>({...p,workspace:p.workspace||w})));}
 return rows;
}
const T_FIELDS='name,resource_subtype,completed,completed_at,created_at,modified_at,due_on,start_on,assignee.name,created_by.name,parent.name,tags.name,projects.name,memberships.project.name,memberships.section.name,num_subtasks,actual_time_minutes,permalink_url';
return {id:'asana',name:'Asana',description:'A user\'s own Asana, read-only: its workspaces, the projects of each and their tasks — who has each, the section it is in, when it is due and whether it is done — asked with that user\'s personal access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('workspaces','The workspaces and organizations the account belongs to.',{},
  async(_a,c)=>out('Asana workspaces',(await list(c,'workspaces',1000,{opt_fields:'name,is_organization'},'the list of workspaces')).rows.map(w=>({id:String(w.gid),name:txt(w.name),organization:w.is_organization??null})))),
 tool('projects','Projects: name, owner, team, when it starts and is due, whether it is archived or completed.',{workspace,archived:opt(bool('true: only archived projects; false: only those that are not. Default: both.')),count:opt(int('How many (default 1,000, up to 10,000).',1,10000))},
  async(a,c)=>out('Asana projects',(await projectsOf(c,a,a.count||1000)).map(p=>({id:String(p.gid),name:txt(p.name),workspace:txt(p.workspace?.name),workspace_id:txt(p.workspace?.gid),team:txt(p.team?.name),owner:txt(p.owner?.name),archived:p.archived??null,completed:p.completed??null,completed_at:txt(p.completed_at),
   start_on:txt(p.start_on),due_on:txt(p.due_on),status:txt(p.current_status_update?.title),kind:txt(p.resource_subtype),color:txt(p.color),url:txt(p.permalink_url),created_at:txt(p.created_at),updated_at:txt(p.modified_at)})))),
 tool('tasks','Tasks, project by project: what each is, who has it, the section it is in, when it is due and whether it is done. A task in several projects is given once.',
  {project:opt(str('Only the tasks of this project, by its id (projects lists them). Default: every project that is not archived.',30,GID)),workspace,
   open:opt(bool('true: only tasks not yet completed. Default: completed ones too.')),since:opt(str('Leave out tasks completed before this day or moment (UTC), "2026-11-01"; open tasks stay.',20,DATE)),count:opt(int('How many (default 1,000, up to 50,000).',1,50000))},
  async(a,c)=>{const want=a.count||1000,seen=new Map<string,Obj>();let cut=0;
   const projects:Obj[]=a.project?[{gid:a.project}]:await projectsOf(c,{workspace:a.workspace,archived:false},10000);
   const completed_since=a.open?'now':a.since?(a.since.length===10?a.since+'T00:00:00Z':a.since):undefined;
   for(const p of projects){if(seen.size>=want)break;
    const r=await list(c,'projects/'+p.gid+'/tasks',want-seen.size,{completed_since,opt_fields:T_FIELDS},'the project '+p.gid);if(r.cut)cut++;
    for(const t of r.rows){const id=String(t.gid);if(seen.has(id))continue;
     const ms:Obj[]=Array.isArray(t.memberships)?t.memberships:[],m=ms.find(x=>String(x?.project?.gid)===String(p.gid))||ms[0],mins=num(t.actual_time_minutes);
     seen.set(id,{id,name:txt(t.name),kind:txt(t.resource_subtype),completed:t.completed??null,state:t.completed===true?'Done':t.completed===false?'To Do':null,section:txt(m?.section?.name),project:txt(m?.project?.name||p.name),project_id:txt(m?.project?.gid||p.gid),projects:names(t.projects),
      assignee:txt(t.assignee?.name),created_by:txt(t.created_by?.name),parent:txt(t.parent?.name),parent_id:txt(t.parent?.gid),tags:names(t.tags),subtasks:num(t.num_subtasks),hours_spent:mins===null?null:Math.round(mins/60*100)/100,
      start_on:txt(t.start_on),due_on:txt(t.due_on),completed_at:txt(t.completed_at),created_at:txt(t.created_at),updated_at:txt(t.modified_at),url:txt(t.permalink_url)});}}
   return out('Asana tasks',[...seen.values()].slice(0,want),cut?'Asana cut the list of '+cut+' project'+(cut>1?'s':'')+' short (it gives about 1,000 objects of one list): ask those with {open: true} or a later {since} for the rest.':undefined);}),
]};
})();
