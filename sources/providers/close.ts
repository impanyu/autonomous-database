import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Close (sales CRM), studied 2026-12-23 from its developer documentation (developer.close.com, read as the pages'
// own markdown and openapi.json): api/overview/api-key-authentication (HTTP Basic: the API key as the name, an empty
// password; keys carry a scope, "read" being enough; 403 insufficient_scope), api/overview/pagination (_limit and
// _skip, has_more; a largest _skip that differs by resource — "35,000 for some organizations"), api/overview/
// rate-limits (no figures: by endpoint group, for a key and for the organisation; 429 with retry-after), and the
// reference pages resources/leads/list, resources/opportunities/list and resources/users/list. There was no account
// to ask, so it was never asked live. A business's own Close, asked at https://api.close.com/api/v1. An
// opportunity's value comes in cents and is given in whole units. Not read: the largest page for leads and users
// (the default, 100, is what is asked for), and the fields of a user beyond the page's one example.
// Only GET requests are made.
export const close:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='CLOSE_API_KEY',BASE='https://api.close.com/api/v1/',PAGE=100,MOST=35000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const units=(v:unknown):number|null=>{const n=num(v);return n===null?null:Math.round(n)/100;};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Close is asked with a business\'s own key: ask through a connection (connection.connect({source: "close", secret: "<API key>"})).');
 // noCache: the answer is this business's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Basic '+Buffer.from(key+':','utf8').toString('base64'),Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Close did not accept the key of this connection (HTTP 401): it is wrong or was deleted. Its user connects again with a current API key (Settings > Developer > API Keys).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403): it is inactive, or lacks the scope "read". '+e.message);
  if(e.status===400)throw Error('Close did not take the question about '+what+' (HTTP 400): a filter it does not know, or a place in the list past the furthest it lets a list be read to. '+e.message);
  if(e.status===429)throw Error('Close is asked too fast (HTTP 429): its limits go by group of endpoints, for the key and for the whole organisation; its answer says how long to wait (retry-after). '+e.message);
  throw e;}
}
// _limit and _skip, while has_more is true
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams(q);p.set('_limit',String(PAGE));p.set('_skip',String(rows.length));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.data))throw Error('Close did not answer with a list of '+what+'.');
  rows.push(...r.data as Obj[]);if(r.has_more!==true||!r.data.length)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Close API (the connected organisation)',rows});
const COUNT=opt(int('How many (default 500, up to 35,000 — Close reads a list no further for some organisations). Each 100 are one request.',1,MOST));
return {id:'close',name:'Close',description:'A business\'s own Close CRM, read-only: its leads (the companies it sells to) with their status, its opportunities — value, confidence, pipeline, whether active, won or lost, who owns it — and its users, asked with an API key of the organisation through a connection.',available:env=>!!env(KEY),tools:[
 tool('leads','Leads — the companies or people sold to — the most recently updated first: name, status, description, website, where it is, who made and last changed it, and when.',{count:COUNT},
  async(a,c)=>out('Close leads',(await pages(c,'lead/',[['_fields','id,display_name,name,status_id,status_label,description,url,html_url,addresses,created_by_name,updated_by_name,date_created,date_updated']],a.count||500,'leads')).map(v=>{const at:Obj=Array.isArray(v.addresses)&&v.addresses[0]&&typeof v.addresses[0]==='object'?v.addresses[0]:{};
   return {id:String(v.id),name:txt(v.display_name)||txt(v.name),status:txt(v.status_label),status_id:txt(v.status_id),description:txt(v.description),website:txt(v.url),city:txt(at.city),state:txt(at.state),country:txt(at.country),created_by:txt(v.created_by_name),updated_by:txt(v.updated_by_name),created_at:txt(v.date_created),updated_at:txt(v.date_updated),url:txt(v.html_url)};}))),
 tool('opportunities','Opportunities (deals), the newest first: the lead it is with, its status and whether that is active, won or lost, the pipeline, its value and what the value is for (once, a month, a year), confidence, who owns it, and when it was made, changed, won or lost.',
  {status:opt(oneOf(['active','won','lost'],'Only opportunities whose status is of this kind.')),since:opt(str('Only those made at or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only those made at or before this day or moment (UTC).',20,DATE)),updated_since:opt(str('Only those changed at or after this day or moment (UTC).',20,DATE)),count:COUNT},
  async(a,c)=>{const q:[string,string][]=[];if(a.status)q.push(['status_type',a.status]);if(a.since)q.push(['date_created__gte',a.since]);if(a.until)q.push(['date_created__lte',a.until]);if(a.updated_since)q.push(['date_updated__gte',a.updated_since]);
   return out('Close opportunities',(await pages(c,'opportunity/',q,a.count||500,'opportunities')).map(v=>({id:String(v.id),lead_id:txt(v.lead_id),lead:txt(v.lead_name),contact:txt(v.contact_name),status:txt(v.status_label),status_kind:txt(v.status_type),pipeline:txt(v.pipeline_name),
    value:units(v.value),currency:txt(v.value_currency),value_period:txt(v.value_period),annualized_value:units(v.annualized_value),expected_value:units(v.expected_value),confidence:num(v.confidence),owner:txt(v.user_name),owner_id:txt(v.user_id),note:txt(v.note),
    won_on:txt(v.date_won),lost_at:txt(v.date_lost),created_at:txt(v.date_created),updated_at:txt(v.date_updated)})));}),
 tool('users','The users who are members of the organisation: name, email, when the account was made and last changed.',{},
  async(_a,c)=>out('Close users',(await pages(c,'user/',[],100000,'users')).map(v=>({id:String(v.id),name:[v.first_name,v.last_name].filter(Boolean).join(' ')||null,first_name:txt(v.first_name),last_name:txt(v.last_name),email:txt(v.email),created_at:txt(v.date_created),updated_at:txt(v.date_updated)})))),
]};
})();
