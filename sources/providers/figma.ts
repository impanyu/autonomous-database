import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Figma (design files), studied 2026-12-23 from its developer documentation (developers.figma.com/docs/rest-api:
// the introduction — https://api.figma.com — authentication, personal-access-tokens (the header X-Figma-Token; made
// under Settings > Security with an expiry and scopes), scopes, rate-limits (by tier, plan and seat: these lists are
// Tier 2 — from "up to 5 a minute" for a view seat or a Starter plan to 100 a minute; 429 with Retry-After),
// folders-endpoints, comments-endpoints and version-history-endpoints) and its published OpenAPI file. There was no
// account to ask, so it was never asked live. A team's own Figma. Folders (what the app calls projects) and their
// files are read from the v2 folders endpoints: the v1 projects endpoints are marked deprecated. The specification
// lets a personal access token ask them; the page does not say so. Versions are the one paged list: the next is the
// whole address in pagination.next_page, followed only at api.figma.com. The addresses of thumbnails are not read:
// how long they last is not said. Only GET requests are made.
export const figma:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='FIGMA_ACCESS_TOKEN',BASE='https://api.figma.com/';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const ID=/^[A-Za-z0-9_:-]{1,80}$/;
async function ask(c:ToolCtx,url:string,what:string,scope:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Figma is asked with a user\'s own key: ask through a connection (connection.connect({source: "figma", secret: "<personal access token>"})).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(url,{headers:{'X-Figma-Token':key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===403)throw Error('Figma did not let the token of this connection read '+what+' (HTTP 403): the token is wrong or has expired (they last 90 days at most), lacks the scope '+scope+', or its user may not see this. Its user connects again with a current token (Settings > Security > Personal access tokens). '+e.message);
  if(e.status===404)throw Error('Figma has no '+what+' (HTTP 404): the id is not one, or is of another kind.');
  if(e.status===429)throw Error('Figma is asked too fast (HTTP 429): these lists are allowed from 5 to 100 requests a minute, by the plan the file is in and the seat of the token\'s user; its answer says how long to wait (Retry-After). '+e.message);
  throw e;}
}
const out=(title:string,rows:Obj[])=>({title,source:'Figma REST API (the connected user)',rows});
return {id:'figma',name:'Figma',description:'A team\'s own Figma, read-only: the folders (projects) of a team, the files in a folder with when each last changed, the comments on a file — who wrote what, when, and whether resolved — and a file\'s version history, asked with a personal access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('folders','The top-level folders of a team — what Figma\'s app calls projects — that the token\'s user may see: name, how it is shared and when it was made.',{team:str('The team, by its id: the number after /team/ in the address of the team\'s page in Figma.',80,ID)},
  async(a,c)=>{const r=await ask(c,BASE+'v2/teams/'+encodeURIComponent(a.team)+'/folders','folders of team '+a.team,'folders:read');if(!Array.isArray(r?.folders))throw Error('Figma did not answer with a list of folders.');
   return out('Figma folders of '+(txt(r.name)||'team '+a.team),(r.folders as Obj[]).map(v=>({team_id:String(a.team),team:txt(r.name),id:String(v.id),name:txt(v.name),parent_folder_id:txt(v.parent_folder_id),sharing:txt(v.sharing_audience_control),created_at:txt(v.created_at)})));}),
 tool('files','The files directly in one folder: name, key and when it was last changed.',{folder:str('The folder, by its id (folders lists them).',80,ID)},
  async(a,c)=>{const r=await ask(c,BASE+'v2/folders/'+encodeURIComponent(a.folder)+'/files','files of folder '+a.folder,'folders:read');if(!Array.isArray(r?.files))throw Error('Figma did not answer with a list of files.');
   return out('Figma files of '+(txt(r.name)||'folder '+a.folder),(r.files as Obj[]).map(v=>({folder_id:String(a.folder),folder:txt(r.name),key:String(v.key),name:txt(v.name),last_modified:txt(v.last_modified)})));}),
 tool('comments','The comments on one file: who wrote it, the text, when, whether an answer to another, and when it was resolved.',{file:str('The file, by its key (files lists them; it is the second part of the file\'s address: figma.com/<type>/<key>/<name>).',80,ID)},
  async(a,c)=>{const r=await ask(c,BASE+'v1/files/'+encodeURIComponent(a.file)+'/comments','comments of file '+a.file,'file_comments:read');if(!Array.isArray(r?.comments))throw Error('Figma did not answer with a list of comments.');
   return out('Figma comments of file '+a.file,(r.comments as Obj[]).map(v=>({file_key:String(a.file),id:String(v.id),number:txt(v.order_id),parent_id:txt(v.parent_id),author:txt(v.user?.handle),author_id:txt(v.user?.id),message:txt(v.message),reactions:Array.isArray(v.reactions)?v.reactions.length:null,created_at:txt(v.created_at),resolved_at:txt(v.resolved_at)})));}),
 tool('versions','The version history of one file: each saved version with its label and description, who made it and when.',{file:str('The file, by its key (files lists them).',80,ID),count:opt(int('How many (default 200, up to 5,000). Each 50 are one request, and these are allowed few a minute.',1,5000))},
  async(a,c)=>{const want=a.count||200,rows:Obj[]=[],what='versions of file '+a.file;let url=BASE+'v1/files/'+encodeURIComponent(a.file)+'/versions?page_size=50';
   for(let i=0;i<200&&rows.length<want;i++){const r=await ask(c,url,what,'file_versions:read');if(!Array.isArray(r?.versions))throw Error('Figma did not answer with a list of versions.');
    rows.push(...r.versions as Obj[]);const next=txt(r.pagination?.next_page);if(!next||next===url||!r.versions.length)break;
    if(!next.startsWith(BASE))throw Error('Figma gave a next page outside its own address; it was not followed.');
    url=next;}
   return out('Figma versions of file '+a.file,rows.slice(0,want).map(v=>({file_key:String(a.file),id:String(v.id),label:txt(v.label),description:txt(v.description),author:txt(v.user?.handle),author_id:txt(v.user?.id),created_at:txt(v.created_at)})));}),
]};
})();
