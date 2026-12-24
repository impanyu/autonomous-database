import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Datadog, studied 2026-12-23 from its documentation (docs.datadoghq.com): api/latest/authentication (the sites and
// their addresses: api.datadoghq.com, api.us3…, api.us5…, api.datadoghq.eu, api.ap1…, api.ap2…, api.uk1…,
// api.ddog-gov.com, api.us2.ddog-gov.com), account_management/personal-access-tokens (a personal or service access
// token goes alone as "Authorization: Bearer <token>", scoped, with no API key beside it), api/latest/rate-limits
// (limits differ by endpoint and are told in X-RateLimit-* headers; 429), api/latest/monitors/get-all-monitors
// (name, tags, monitor_tags, id_offset — start at zero, then the last id, until the answer is empty) and api/latest/
// dashboards/get-all-dashboards (count, start; custom dashboards only). There was no organisation to ask, so it was
// never asked live. An organisation's own Datadog, asked at its site's address with an access token. The older pair
// of an API key and an application key is not used here: the token alone is, as the pages read show it.
// Only GET requests are made.
export const datadog:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='DATADOG_ACCESS_TOKEN',SITES=['datadoghq.com','us3.datadoghq.com','us5.datadoghq.com','datadoghq.eu','ap1.datadoghq.com','ap2.datadoghq.com','uk1.datadoghq.com','ddog-gov.com','us2.ddog-gov.com'];
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const siteOf=(c:ToolCtx):string=>{const s=String(c.settings?.site||'datadoghq.com').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/^(app|api)\./,'').replace(/\/.*$/,'');
 if(!SITES.includes(s))throw Error('The setting "site" of a Datadog connection is one of '+SITES.join(', ')+' — the one in the address the organisation signs in at; left out, datadoghq.com.');
 return s;};
async function ask(c:ToolCtx,path:string,what:string,scope:string):Promise<unknown>{
 const key=c.env(KEY);
 if(!key)throw Error('Datadog is asked with an organisation\'s own key: ask through a connection (connection.connect({source: "datadog", secret: "<personal or service access token>"}); for a site other than datadoghq.com add settings: {site: "datadoghq.eu"}).');
 const site=siteOf(c);
 // noCache: the answer is this organisation's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://api.'+site+'/api/v1/'+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Datadog at '+site+' did not accept the token of this connection (HTTP 401): it is wrong, has expired, or is of another site (settings: {site: "datadoghq.eu"}). Its user connects again with a current access token (Personal Settings > Access Tokens).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' at '+site+' (HTTP 403): it needs the scope '+scope+', and the token must be of this site. '+e.message);
  if(e.status===429)throw Error('Datadog is asked too fast (HTTP 429): each endpoint has its own limit, and its answer says how long the window is (X-RateLimit-Period). '+e.message);
  throw e;}
}
const out=(title:string,rows:Obj[])=>({title,source:'Datadog API v1 (the connected organisation)',rows});
return {id:'datadog',name:'Datadog',description:'An organisation\'s own Datadog, read-only: its monitors — name, type, the query watched, the state it is in, tags, priority, who made it — and its custom dashboards, asked with a personal or service access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('monitors','Monitors, by id from the lowest: name, type, the query it watches, its state (OK, Alert, Warn, No Data …), tags, priority, who made it, when made and last edited.',
  {name:opt(str('Only monitors whose name holds this text.',200)),tags:opt(str('Only monitors scoped to these tags, comma-separated: "host:host0".',400)),monitor_tags:opt(str('Only monitors carrying these service or custom tags, comma-separated: "service:my-app".',400)),
   count:opt(int('How many (default 1,000, up to 50,000). Each request brings as many as Datadog gives at once.',1,50000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];let last=0;
   for(let i=0;i<2000&&rows.length<want;i++){const p=new URLSearchParams({id_offset:String(last)});if(a.name)p.set('name',a.name);if(a.tags)p.set('tags',a.tags);if(a.monitor_tags)p.set('monitor_tags',a.monitor_tags);
    const r=await ask(c,'monitor?'+p,'monitors','monitors_read');if(!Array.isArray(r))throw Error('Datadog did not answer with a list of monitors.');
    if(!r.length)break;rows.push(...r as Obj[]);const id=Number((r as Obj[])[r.length-1]?.id);if(!Number.isFinite(id)||id<=last)break;last=id;}
   return out('Datadog monitors',rows.slice(0,want).map(v=>({id:String(v.id),name:txt(v.name),type:txt(v.type),query:txt(v.query),message:txt(v.message),state:txt(v.overall_state),priority:num(v.priority),tags:(Array.isArray(v.tags)?v.tags:[]).join(', ')||null,
    creator:txt(v.creator?.name),creator_email:txt(v.creator?.email),multi:flag(v.multi),draft_status:txt(v.draft_status),created_at:txt(v.created),modified_at:txt(v.modified)})));}),
 tool('dashboards','Custom dashboards (those made or cloned in the organisation, not Datadog\'s ready-made ones): title, description, layout, author, when made and last changed.',
  {shared:opt(bool('true: only dashboards that are shared.')),count:opt(int('How many (default 1,000, up to 50,000). Each 100 are one request.',1,50000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];
   for(let i=0;i<2000&&rows.length<want;i++){const p=new URLSearchParams({count:'100',start:String(rows.length)});if(a.shared===true)p.set('filter[shared]','true');
    const r=await ask(c,'dashboard?'+p,'dashboards','dashboards_read') as Obj,got:unknown=r?.dashboards;if(!Array.isArray(got))throw Error('Datadog did not answer with a list of dashboards.');
    rows.push(...got as Obj[]);if(got.length<100)break;}
   return out('Datadog dashboards',rows.slice(0,want).map(v=>({id:String(v.id),title:txt(v.title),description:txt(v.description),layout:txt(v.layout_type),author:txt(v.author_handle),url:txt(v.url),created_at:txt(v.created_at),modified_at:txt(v.modified_at)})));}),
]};
})();
