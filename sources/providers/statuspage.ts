import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Statuspage (Atlassian), studied 2026-12-23 from its API documentation, the one page at developer.statuspage.io:
// the address https://api.statuspage.io/v1, the key in the header "Authorization: OAuth <api key>" (the page says
// OAuth is only a prefix kept from before), the limit of one request a second measured over a rolling minute (420 or
// 429 when over), and the sections Get a list of pages, Get a list of incidents (q, limit — 100 at most — and page)
// and Get a list of components (page, per_page — 100 at most). There was no account to ask, so it was never asked live.
// Not read: whether "page" counts from 0 or from 1 (the page says only "Page offset to fetch"), so the first request
// names no page, the next asks page 1 and keeps what it has not seen, then 2, 3 …; and the lists of values a status
// or an impact may take (the page folds them away). Only GET requests are made.
export const statuspage:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='STATUSPAGE_API_KEY',BASE='https://api.statuspage.io/v1/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const minutes=(from:unknown,to:unknown):number|null=>{const d=(Date.parse(String(to||''))-Date.parse(String(from||'')))/6e4;return Number.isFinite(d)&&d>=0?Math.round(d*10)/10:null;};
const ID=/^[a-z0-9]{6,40}$/;
async function ask(c:ToolCtx,path:string,what:string):Promise<unknown>{
 const key=c.env(KEY);
 if(!key)throw Error('Statuspage is asked with an organisation\'s own key: ask through a connection (connection.connect({source: "statuspage", secret: "<API key>"})).');
 // noCache: the answer is this organisation's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'OAuth '+key,Accept:'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Statuspage did not accept the key of this connection (HTTP 401): it is wrong or was deleted. Its user connects again with a current API key (the avatar > API info).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===404)throw Error('Statuspage has no '+what+' that this key reaches (HTTP 404): check the page id (pages lists them).');
  if(e.status===420||e.status===429)throw Error('Statuspage is asked too fast (HTTP '+e.status+'): a key is allowed one request a second, measured over a minute. '+e.message);
  throw e;}
}
// The first page with no page named; then page 1, kept only where it is new (it is the first again when pages count from 1); then on.
async function pages(c:ToolCtx,path:string,q:Record<string,string>,size:string,want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[],seen=new Set<string>();
 for(let page=0;page<2000&&rows.length<want;page++){const p=new URLSearchParams({...q,[size]:String(PAGE)});if(page)p.set('page',String(page));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r))throw Error('Statuspage did not answer with a list of '+what+'.');
  const fresh=(r as Obj[]).filter(x=>!seen.has(String(x?.id)));for(const x of fresh)seen.add(String(x?.id));rows.push(...fresh);
  if(r.length<PAGE||(!fresh.length&&page!==1))break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Statuspage API v1 (the connected organisation)',rows});
const page=str('The status page, by its id (pages lists them).',40,ID);
return {id:'statuspage',name:'Statuspage',description:'An organisation\'s own Atlassian Statuspage, read-only: its status pages, the incidents and maintenances posted on one — what, how grave, which components, when it began and was resolved, how long it took — and the components of a page with where each stands, asked with an API key of the organisation through a connection.',available:env=>!!env(KEY),tools:[
 tool('pages','The status pages the key reaches: name, its address, time zone, when made and last changed.',{},
  async(_a,c)=>{const r=await ask(c,'pages','pages');if(!Array.isArray(r))throw Error('Statuspage did not answer with a list of pages.');
   return out('Statuspage pages',(r as Obj[]).map(v=>({id:String(v.id),name:txt(v.name),description:txt(v.page_description),headline:txt(v.headline),subdomain:txt(v.subdomain),domain:txt(v.domain),url:txt(v.url),time_zone:txt(v.time_zone),created_at:txt(v.created_at),updated_at:txt(v.updated_at)})));}),
 tool('incidents','The incidents and scheduled maintenances of one status page, as Statuspage orders them: name, status, impact, the components named, how many updates were posted, when it began, was being monitored and was resolved, and how many minutes it took.',
  {page,search:opt(str('Only those whose name, status, postmortem or updates hold this text.',200)),count:opt(int('How many (default 500, up to 20,000). Each 100 are one request, a second apart.',1,20000))},
  async(a,c)=>out('Statuspage incidents',(await pages(c,'pages/'+a.page+'/incidents',a.search?{q:a.search}:{},'limit',a.count||500,'incidents of page '+a.page)).map(v=>({id:String(v.id),page_id:txt(v.page_id),name:txt(v.name),status:txt(v.status),impact:txt(v.impact),impact_override:txt(v.impact_override),
   components:(Array.isArray(v.components)?v.components:[]).map((x:Obj)=>x?.name).filter(Boolean).join(', ')||null,updates:Array.isArray(v.incident_updates)?v.incident_updates.length:null,created_at:txt(v.created_at),updated_at:txt(v.updated_at),monitoring_at:txt(v.monitoring_at),resolved_at:txt(v.resolved_at),
   minutes_to_resolve:v.resolved_at?minutes(v.created_at,v.resolved_at):null,scheduled_for:txt(v.scheduled_for),scheduled_until:txt(v.scheduled_until),url:txt(v.shortlink)})))),
 tool('components','The components of one status page — the parts of a service whose state it shows: name, status, the group it is in, whether it is itself a group, when made and last changed.',
  {page,count:opt(int('How many (default 1,000, up to 20,000). Each 100 are one request, a second apart.',1,20000))},
  async(a,c)=>out('Statuspage components',(await pages(c,'pages/'+a.page+'/components',{},'per_page',a.count||1000,'components of page '+a.page)).map(v=>({id:String(v.id),page_id:txt(v.page_id),name:txt(v.name),description:txt(v.description),status:txt(v.status),group_id:txt(v.group_id),is_group:flag(v.group),position:num(v.position),
   showcase:flag(v.showcase),only_show_if_degraded:flag(v.only_show_if_degraded),start_date:txt(v.start_date),created_at:txt(v.created_at),updated_at:txt(v.updated_at)})))),
]};
})();
