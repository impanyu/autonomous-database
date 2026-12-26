import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Rollbar (error tracking), studied 2026-12-25 from its API reference (docs.rollbar.com/reference): getting-started-1
// (https://api.rollbar.com/api/1; the header X-Rollbar-Access-Token; a project's token with the scope "read" does
// every GET of the project; limits are set by token and no figure is published; 403, 404, 422, 429), list-all-items
// (GET /items: status active | resolved | muted | archived, level, environment, query, page from 1; 100 a page;
// {err, result:{page, total_count, items}}) and list-all-deploys (GET /deploys: page; 20 a page, the newest first;
// {err, result:{page, deploys}}), and its terms of service (section 1: tokens are not shared to pass the limits).
// There was no account to ask, so it was never asked live. One Rollbar project's own errors. Timestamps are "GMT
// unix timestamps": the unit is not said, the examples have ten digits and are read as seconds. Not written in the
// pages read: how a list ends (it is read until a page is not full) and the meaning of an item's counter, hash and
// level_lock. Only GET requests are made.
export const rollbar:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='ROLLBAR_ACCESS_TOKEN',BASE='https://api.rollbar.com/api/1/';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const when=(v:unknown):string|null=>typeof v==='number'&&v>0?new Date(v*1000).toISOString():null;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Rollbar is asked with a project\'s own key: ask through a connection (connection.connect({source: "rollbar", secret: "<project access token with the scope read>"})).');
 let r:Obj;
 // noCache: the answer is this project's alone and is not to be remembered for the next one who asks the same address
 try{r=await c.http.json(BASE+path,{headers:{'X-Rollbar-Access-Token':key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Rollbar did not accept the token of this connection (HTTP 401): it is wrong or was disabled. Its user connects again with a current project access token (made in the project\'s settings).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): it lacks the scope "read" — a token that only posts items reads nothing. '+e.message);
  if(e.status===422)throw Error('Rollbar did not take the question about '+what+' (HTTP 422): a filter it does not know. '+e.message);
  if(e.status===429)throw Error('Rollbar is asked too fast (HTTP 429): the limit is the one set on the token itself in the project\'s settings. '+e.message);
  throw e;}
 if(!r||typeof r!=='object'||r.err!==0||!r.result||typeof r.result!=='object')throw Error('Rollbar did not answer with a list of '+what+'.');
 return r.result as Obj;
}
// page by page from 1, until a page is not full
async function pages(c:ToolCtx,path:string,q:[string,string][],list:string,size:number,want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;page<=1000&&rows.length<want;page++){const p=new URLSearchParams(q);p.set('page',String(page));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r[list]))throw Error('Rollbar did not answer with a list of '+what+'.');
  rows.push(...r[list] as Obj[]);if(r[list].length<size)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Rollbar API (the connected project)',rows});
return {id:'rollbar',name:'Rollbar',description:'One Rollbar project\'s own errors, read-only: its items — each a kind of error with its title, level, status, environment, how often it occurred and when first and last — and its deploys, asked with a project access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('items','Items — each a group of like errors — as Rollbar lists them: title, level, status, environment, framework, how many times it occurred and for how many people, when first and last, when last reopened and resolved, and who it is assigned to.',
  {status:opt(oneOf(['active','resolved','muted','archived'],'Only items in this status.')),level:opt(oneOf(['debug','info','warning','error','critical'],'Only items of this level.')),environment:opt(str('Only items of this environment: "production".',100)),query:opt(str('A search, written as in the search box of Rollbar\'s Items page.',300)),count:opt(int('How many (default 500, up to 10,000). Each 100 are one request.',1,10000))},
  async(a,c)=>{const q:[string,string][]=[];for(const k of ['status','level','environment','query'])if(a[k])q.push([k,a[k]]);
   return out('Rollbar items',(await pages(c,'items',q,'items',100,a.count||500,'items')).map(v=>({id:String(v.id),counter:num(v.counter),title:txt(v.title),level:txt(v.level),status:txt(v.status),environment:txt(v.environment),framework:txt(v.framework),platform:txt(v.platform),project_id:txt(v.project_id),total_occurrences:num(v.total_occurrences),unique_occurrences:num(v.unique_occurrences),
    first_occurrence_at:when(v.first_occurrence_timestamp),last_occurrence_at:when(v.last_occurrence_timestamp),last_activated_at:when(v.last_activated_timestamp),last_resolved_at:when(v.last_resolved_timestamp),assigned_user_id:txt(v.assigned_user_id),resolved_in_version:txt(v.resolved_in_version)})));}),
 tool('deploys','Deploys reported to the project, the newest first: environment, revision, who deployed, the comment, whether it started, succeeded, failed or timed out, and when it began and ended.',{count:opt(int('How many (default 100, up to 2,000). Each 20 are one request.',1,2000))},
  async(a,c)=>out('Rollbar deploys',(await pages(c,'deploys',[],'deploys',20,a.count||100,'deploys')).map(v=>({id:String(v.id),project_id:txt(v.project_id),environment:txt(v.environment),revision:txt(v.revision),local_username:txt(v.local_username),comment:txt(v.comment),status:txt(v.status),user_id:txt(v.user_id),started_at:when(v.start_time),finished_at:when(v.finish_time)})))),
]};
})();
