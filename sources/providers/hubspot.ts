import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// HubSpot, studied 2026-12-21 from developers.hubspot.com (no account: never asked live). A user's own CRM, asked with
// that user's access token (a service key, the token of a legacy private app, or of an app with static auth) sent as a
// Bearer token. Every list is GET https://api.hubapi.com/crm/objects/2026-09/<type>?limit=100&properties=a,b,c,
// answered {results:[{id, properties:{…}, createdAt, updatedAt, archived}], paging:{next:{after}}}; the next page is
// after=<paging.next.after>, and the last page has no paging. An object carries only the properties asked for, each
// as text (a number as "1500.00", a flag as "true"), empty ones as null. The lists have no date filter and no order
// of their own choosing: they come in HubSpot's order of record ids, the oldest first.
export const hubspot:ProviderDef=(()=>{
const {int,bool,opt,str}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='HUBSPOT_ACCESS_TOKEN',VERSION='2026-09',BASE='https://api.hubapi.com/crm/objects/'+VERSION+'/';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const flag=(v:unknown):boolean|null=>v===true||v==='true'?true:v===false||v==='false'?false:null;
const count=opt(int('How many, oldest first (default 100, up to 50,000).',1,50000));
const archived=opt(bool('true: the ones in the recycling bin instead of the live ones.'));
// More properties by their internal names, the account's own among them: HubSpot leaves out a name it does not know.
const properties=opt(str('More properties to read, by their internal names as the account\'s property settings show them, comma-separated ("hubspot_owner_id,my_custom_field"): each comes back under its own name, as text. A name the account does not have is left out.',600,/^[a-z0-9_]+(\s*,\s*[a-z0-9_]+)*$/));
const more=(a:Obj):string[]=>a.properties?String(a.properties).split(',').map(x=>x.trim()).filter(Boolean).slice(0,40):[];
// What was asked for by name, never in place of a field the operation itself gives.
const extra=(a:Obj,x:Obj,row:Obj):Obj=>{const p:Obj=x.properties||{};for(const k of more(a))if(!(k in row))row[k]=txt(p[k]);return row;};
// path: the part of the address (deals are the object type 0-3 there); scope: what the token must be allowed.
async function list(c:ToolCtx,path:string,scope:string,properties:string[],a:Obj,associations?:string):Promise<Obj[]>{
 const key=c.env(KEY);
 if(!key)throw Error('HubSpot is asked with a user\'s own key: ask through a connection (connection.connect({source: "hubspot", secret: "<access token>"})).');
 const want=a.count||100,rows:Obj[]=[];let after='';
 while(rows.length<want){
  const p=new URLSearchParams({limit:String(Math.min(100,want-rows.length)),properties:[...properties,...more(a)].join(',')});
  if(associations)p.set('associations',associations);if(a.archived)p.set('archived','true');if(after)p.set('after',after);
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(BASE+path+'?'+p,{headers:{Authorization:'Bearer '+key},noCache:true}).catch((e:unknown)=>{
   if(e instanceof PublicHttpError&&e.status===401)throw Error('HubSpot did not accept the token of this connection (HTTP 401): it is wrong, expired or was rotated. Its user connects again with a current token.');
   if(e instanceof PublicHttpError&&e.status===403)throw Error('The token of this connection may not read these (HTTP 403): it needs the scope '+scope+'. '+e.message);
   throw e;}) as {results?:Obj[];paging?:{next?:{after?:string}}};
  const got=r?.results||[];rows.push(...got);
  const next=r?.paging?.next?.after;if(!next||!got.length)break;after=String(next);}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'HubSpot CRM API '+VERSION+' (the connected account)',rows});
const stamps=(x:Obj)=>({created_at:x.createdAt??null,updated_at:x.updatedAt??null,archived:x.archived??null});
const CONTACT=['email','firstname','lastname','phone','mobilephone','company','jobtitle','lifecyclestage','hs_lead_status','city','state','country','zip','website','associatedcompanyid','hubspot_owner_id'];
const COMPANY=['name','domain','website','industry','type','phone','city','state','country','zip','numberofemployees','annualrevenue','lifecyclestage','description','hubspot_owner_id'];
const TICKET=['subject','hs_pipeline','hs_pipeline_stage','hs_ticket_priority'];
const DEAL=['dealname','amount','deal_currency_code','dealstage','pipeline','closedate','dealtype','hs_is_closed','hs_is_closed_won','hs_deal_stage_probability','hubspot_owner_id'];
return {id:'hubspot',name:'HubSpot',description:'A user\'s own HubSpot CRM, read-only: contacts, companies, deals and tickets, asked with that account\'s access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('contacts','Contacts of the CRM, oldest first: who they are, how to reach them, where they stand.',{archived,count,properties},
  async(a,c)=>out('HubSpot contacts',(await list(c,'contacts','crm.objects.contacts.read',CONTACT,a)).map(x=>{const p:Obj=x.properties||{};
   return extra(a,x,{id:String(x.id),email:txt(p.email),first_name:txt(p.firstname),last_name:txt(p.lastname),name:[p.firstname,p.lastname].filter(Boolean).join(' ')||null,phone:txt(p.phone),mobile:txt(p.mobilephone),company:txt(p.company),job_title:txt(p.jobtitle),
    lifecycle_stage:txt(p.lifecyclestage),lead_status:txt(p.hs_lead_status),city:txt(p.city),state:txt(p.state),country:txt(p.country),zip:txt(p.zip),website:txt(p.website),company_id:txt(p.associatedcompanyid),owner_id:txt(p.hubspot_owner_id),...stamps(x)});}))),
 tool('companies','Companies of the CRM, oldest first: name, domain, trade, size, place.',{archived,count,properties},
  async(a,c)=>out('HubSpot companies',(await list(c,'companies','crm.objects.companies.read',COMPANY,a)).map(x=>{const p:Obj=x.properties||{};
   return extra(a,x,{id:String(x.id),name:txt(p.name),domain:txt(p.domain),website:txt(p.website),industry:txt(p.industry),kind:txt(p.type),phone:txt(p.phone),city:txt(p.city),state:txt(p.state),country:txt(p.country),zip:txt(p.zip),
    employees:num(p.numberofemployees),annual_revenue:num(p.annualrevenue),lifecycle_stage:txt(p.lifecyclestage),description:txt(p.description),owner_id:txt(p.hubspot_owner_id),...stamps(x)});}))),
 tool('deals','Deals of the CRM, oldest first: what each is worth, its stage and pipeline, when it closes, whether it was won.',{archived,count,properties},
  async(a,c)=>out('HubSpot deals',(await list(c,'0-3','crm.objects.deals.read',DEAL,a,'companies')).map(x=>{const p:Obj=x.properties||{};
   return extra(a,x,{id:String(x.id),name:txt(p.dealname),amount:num(p.amount),currency:txt(p.deal_currency_code),stage:txt(p.dealstage),pipeline:txt(p.pipeline),close_date:txt(p.closedate),kind:txt(p.dealtype),closed:flag(p.hs_is_closed),won:flag(p.hs_is_closed_won),
    probability:num(p.hs_deal_stage_probability),company_id:txt(x.associations?.companies?.results?.[0]?.id),owner_id:txt(p.hubspot_owner_id),...stamps(x)});}))),
 // Tickets, studied 2026-12-22: the documentation names only subject, hs_pipeline, hs_pipeline_stage and
 // hs_ticket_priority among a ticket's properties (the knowledge base lists the others by label alone), so only those
 // are read by themselves; the rest (the description, the owner, when it closed) are asked for by name in properties.
 tool('tickets','Tickets of the help desk, oldest first: what each is about, its pipeline and status, its priority.',{archived,count,properties},
  async(a,c)=>out('HubSpot tickets',(await list(c,'tickets','crm.objects.tickets.read',TICKET,a)).map(x=>{const p:Obj=x.properties||{};
   return extra(a,x,{id:String(x.id),subject:txt(p.subject),pipeline:txt(p.hs_pipeline),stage:txt(p.hs_pipeline_stage),priority:txt(p.hs_ticket_priority),...stamps(x)});}))),
]};
})();
