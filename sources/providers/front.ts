import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Front (shared inboxes), studied 2026-12-23 from its developer documentation: dev.frontapp.com/docs/authentication
// (a Bearer token; token scopes), /docs/create-and-revoke-api-tokens, /docs/rate-limiting (50, 100 or 200 requests a
// minute by plan, counted for the company; 429 with retry-after), /docs/pagination (limit up to 100, _pagination.next
// until it is null — fewer results than the limit is not the end), /docs/query-object-q, and the reference pages
// list-conversations, list-inboxes and list-teammates. There was no account to ask, so it was never asked live.
// A company's own Front, asked at https://api2.frontapp.com with an API token of theirs as a Bearer token. A list
// answers {_results, _pagination:{next}}; next is a whole address, whose host the documentation writes as the
// company's own (yourCompany.api.frontapp.com): only its page_token is taken, and asked for at api2.frontapp.com.
// Times are seconds since 1970 with a fraction, made ISO 8601 here. Only GET requests are made.
export const front:ProviderDef=(()=>{
const {int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='FRONT_API_TOKEN',BASE='https://api2.frontapp.com/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const when=(v:unknown):string|null=>typeof v==='number'&&v>0?new Date(Math.round(v*1000)).toISOString():null;
const person=(p:Obj|null|undefined):string|null=>[p?.first_name,p?.last_name].filter(Boolean).join(' ')||txt(p?.username)||null;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Front is asked with a company\'s own key: ask through a connection (connection.connect({source: "front", secret: "<API token>"})).');
 // noCache: the answer is this company's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Front did not accept the token of this connection (HTTP 401): it is wrong or was revoked. Its user connects again with a current API token (Settings > Developers > API tokens).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): it needs the feature "Access resources" with the Read permission, on the namespaces (global, shared, private) the '+what+' are in. '+e.message);
  if(e.status===429)throw Error('Front is asked too fast (HTTP 429): 50 to 200 requests a minute by plan, counted for the whole company; its answer says how long to wait (retry-after). '+e.message);
  throw e;}
}
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string,sized:boolean):Promise<Obj[]>{
 const rows:Obj[]=[];let token='';
 for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams(q);if(sized)p.set('limit',String(PAGE));if(token)p.set('page_token',token);
  const s=p.toString(),r=await ask(c,path+(s?'?'+s:''),what);if(!Array.isArray(r?._results))throw Error('Front did not answer with a list of '+what+'.');
  rows.push(...r._results as Obj[]);
  const next=txt(r._pagination?.next);if(!next)break;
  let t='';try{t=new URL(next).searchParams.get('page_token')||'';}catch{t='';}
  if(!t||t===token)break;token=t;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Front Core API (the connected company)',rows});
return {id:'front',name:'Front',description:'A company\'s own Front, read-only: its conversations — subject, status, who it is assigned to, who wrote in, tags, when it began and how long it has waited — and its inboxes and teammates, asked with an API token of the company through a connection.',available:env=>!!env(KEY),tools:[
 tool('conversations','Conversations, the most recently updated first: subject, status, who it is assigned to, the main recipient, tags, when created, last updated and waiting since.',
  {status:opt(oneOf(['assigned','unassigned','archived','trashed'],'Only conversations in this status. Left out: whatever Front lists by default.')),count:opt(int('How many (default 500, up to 50,000). Each 100 are one request.',1,50000))},
  async(a,c)=>out('Front conversations',(await pages(c,'conversations',a.status?[['q[statuses]',a.status]]:[],a.count||500,'conversations',true)).map(v=>({id:String(v.id),subject:txt(v.subject),status:txt(v.status),status_category:txt(v.status_category),kind:txt(v.type),
   assignee:person(v.assignee),assignee_email:txt(v.assignee?.email),recipient:txt(v.recipient?.handle),recipient_name:txt(v.recipient?.name),recipient_role:txt(v.recipient?.role),tags:(Array.isArray(v.tags)?v.tags:[]).map((t:Obj)=>t?.name).filter(Boolean).join(', ')||null,
   tickets:(Array.isArray(v.ticket_ids)?v.ticket_ids:[]).join(', ')||null,private:flag(v.is_private),created_at:when(v.created_at),updated_at:when(v.updated_at),waiting_since:when(v.waiting_since)})))),
 tool('inboxes','The inboxes of the company that the token reaches: name, and whether it is one teammate\'s own or open to a whole team.',{},
  async(_a,c)=>out('Front inboxes',(await pages(c,'inboxes',[],100000,'inboxes',false)).map(v=>({id:String(v.id),name:txt(v.name),private:flag(v.is_private),public:flag(v.is_public)})))),
 tool('teammates','The teammates of the company: name, username, email, whether an admin, available or blocked, and what kind of teammate (a person, a rule, an integration …).',{},
  async(_a,c)=>out('Front teammates',(await pages(c,'teammates',[],100000,'teammates',false)).map(v=>({id:String(v.id),name:person(v),username:txt(v.username),email:txt(v.email),first_name:txt(v.first_name),last_name:txt(v.last_name),admin:flag(v.is_admin),available:flag(v.is_available),blocked:flag(v.is_blocked),kind:txt(v.type)})))),
]};
})();
