import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Recurly (subscription billing), studied 2026-12-23 from its API v3 documentation: the page recurly.com/developers/
// api/v2021-02-25/ and the specification it is drawn from (/developers/api/spec/v2021-02-25.yaml) — Getting Started
// (the Accept header that names the version, without which a request is refused with 406), Pagination ({object:
// "list", has_more, next, data}; limit 1 to 200; order, sort, begin_time, end_time), Limits (1,000 GET requests a
// minute for a production site and 400 for a sandbox, over a sliding five minutes; 429; X-RateLimit-* headers), the
// servers (v3.recurly.com, v3.eu.recurly.com), the security scheme (HTTP Basic: the API key as the name, an empty
// password), list_subscriptions, list_invoices and the Subscription, Invoice, AccountMini and PlanMini schemas.
// There was no site to ask, so it was never asked live. A business's own Recurly site, asked with a private API key
// of the site. Amounts come in whole units of their currency. Only GET requests are made.
export const recurly:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='RECURLY_API_KEY',PAGE=200,VERSION='application/vnd.recurly.v2021-02-25+json';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
const who=(a:Obj|undefined):string|null=>[a?.first_name,a?.last_name].filter(Boolean).join(' ')||txt(a?.company);
const baseOf=(c:ToolCtx):string=>{const r=String(c.settings?.region||'').trim().toLowerCase();
 if(r&&r!=='us'&&r!=='eu')throw Error('The setting "region" of a Recurly connection is "eu" for a site kept in Europe, or is left out.');
 return r==='eu'?'https://v3.eu.recurly.com':'https://v3.recurly.com';};
async function ask(c:ToolCtx,url:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Recurly is asked with a business\'s own key: ask through a connection (connection.connect({source: "recurly", secret: "<private API key>"}); for a site kept in Europe add settings: {region: "eu"}).');
 // noCache: the answer is this business's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(url,{headers:{Authorization:'Basic '+Buffer.from(key+':','utf8').toString('base64'),Accept:VERSION},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Recurly did not accept the key of this connection (HTTP 401): it is wrong, was deleted, or the site is kept in the other region (settings: {region: "eu"}). Its user connects again with a current private API key (Integrations > API Credentials).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===429)throw Error('Recurly is asked too fast (HTTP 429): a production site is allowed 1,000 reads a minute and a sandbox 400, over a sliding five minutes. '+e.message);
  throw e;}
}
async function pages(c:ToolCtx,path:string,q:Record<string,string>,want:number,what:string):Promise<Obj[]>{
 const base=baseOf(c),rows:Obj[]=[];let url=base+'/'+path+'?'+new URLSearchParams({...q,limit:String(Math.min(PAGE,want))});
 for(let i=0;i<5000&&rows.length<want;i++){const r=await ask(c,url,what);if(!Array.isArray(r?.data))throw Error('Recurly did not answer with a list of '+what+'.');
  rows.push(...r.data as Obj[]);const next=txt(r.next);if(r.has_more!==true||!next||!r.data.length)break;
  const to=/^https?:\/\//.test(next)?next:base+(next.startsWith('/')?'':'/')+next;
  if(!to.startsWith(base+'/'))throw Error('Recurly gave a next page outside its own address; it was not followed.');
  if(to===url)break;url=to;}
 return rows.slice(0,want);
}
const span=(a:Obj):Record<string,string>=>({sort:a.sort||'created_at',order:a.sort==='updated_at'?'asc':'desc',...(a.since?{begin_time:moment(a.since)}:{}),...(a.until?{end_time:moment(a.until)}:{})});
const WHEN={sort:opt(oneOf(['created_at','updated_at'],'The date since and until go by, and the order: created_at (default), the newest first; updated_at, the earliest changed first — the order Recurly asks for when reading what changed.')),
 since:opt(str('Only those dated on or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only those dated on or before this day or moment (UTC).',20,DATE))};
const out=(title:string,rows:Obj[])=>({title,source:'Recurly API v2021-02-25 (the connected site)',rows});
return {id:'recurly',name:'Recurly',description:'A business\'s own Recurly site, read-only: its subscriptions — who pays, for what plan, how much a period, where each stands, when it started, renews, was cancelled or expires — and its invoices with what was charged, paid and is still owed, asked with a private API key of the site through a connection.',available:env=>!!env(KEY),tools:[
 tool('subscriptions','Subscriptions: who pays, the plan, the unit amount, quantity and total of a period, the state, and when it was activated, renews, was cancelled, expires or ends its trial.',
  {state:opt(oneOf(['active','canceled','expired','future','in_trial','live'],'Only subscriptions in this state (live: active, canceled, future or in trial).')),...WHEN,count:opt(int('How many (default 1,000, up to 200,000). Each 200 are one request.',1,200000))},
  async(a,c)=>out('Recurly subscriptions',(await pages(c,'subscriptions',{...span(a),...(a.state?{state:a.state}:{})},a.count||1000,'subscriptions')).map(v=>({id:String(v.id),uuid:txt(v.uuid),account_id:txt(v.account?.id),account_code:txt(v.account?.code),customer:who(v.account),customer_email:txt(v.account?.email),
   plan_code:txt(v.plan?.code),plan_name:txt(v.plan?.name),state:txt(v.state),currency:txt(v.currency),unit_amount:num(v.unit_amount),quantity:num(v.quantity),subtotal:num(v.subtotal),tax:num(v.tax),total:num(v.total),collection_method:txt(v.collection_method),auto_renew:flag(v.auto_renew),
   remaining_billing_cycles:num(v.remaining_billing_cycles),current_period_started_at:txt(v.current_period_started_at),current_period_ends_at:txt(v.current_period_ends_at),trial_started_at:txt(v.trial_started_at),trial_ends_at:txt(v.trial_ends_at),activated_at:txt(v.activated_at),
   canceled_at:txt(v.canceled_at),expires_at:txt(v.expires_at),paused_at:txt(v.paused_at),created_at:txt(v.created_at),updated_at:txt(v.updated_at)})))),
 tool('invoices','Invoices: number, whether a charge or a credit, the state, who it is for, what it comes to with discount and tax, what was paid and the balance left, and when it was made, is due and was closed.',
  {state:opt(oneOf(['pending','processing','past_due','paid','failed','open','closed','voided'],'Only invoices in this state.')),...WHEN,count:opt(int('How many (default 1,000, up to 200,000). Each 200 are one request.',1,200000))},
  async(a,c)=>out('Recurly invoices',(await pages(c,'invoices',{...span(a),...(a.state?{state:a.state}:{})},a.count||1000,'invoices')).map(v=>({id:String(v.id),number:txt(v.number),kind:txt(v.type),state:txt(v.state),origin:txt(v.origin),account_id:txt(v.account?.id),account_code:txt(v.account?.code),customer:who(v.account),customer_email:txt(v.account?.email),
   subscription_ids:(Array.isArray(v.subscription_ids)?v.subscription_ids:[]).join(', ')||null,currency:txt(v.currency),subtotal:num(v.subtotal),discount:num(v.discount),tax:num(v.tax),total:num(v.total),paid:num(v.paid),balance:num(v.balance),refundable_amount:num(v.refundable_amount),
   collection_method:txt(v.collection_method),po_number:txt(v.po_number),created_at:txt(v.created_at),updated_at:txt(v.updated_at),due_at:txt(v.due_at),closed_at:txt(v.closed_at)})))),
]};
})();
