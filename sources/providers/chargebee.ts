import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Chargebee, studied 2026-12-22 from the documentation only (apidocs.chargebee.com: getting started, subscriptions,
// list subscriptions, the subscription object, invoices, list invoices, the customer object): there was no site to
// ask, so it was never asked live. A business's own Chargebee site, asked at https://{site}.chargebee.com/api/v2/
// with HTTP Basic — an API key as the name, no password. Lists answer {list:[{subscription:{…}, customer:{…}}],
// next_offset}: up to 100 a page, the next page is offset=<next_offset>, which is there only while more follow.
// Money is in the smallest unit of its currency (cents) and times are seconds since 1970: both are made plain here.
export const chargebee:ProviderDef=(()=>{
const {str,int,opt,oneOf}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='CHARGEBEE_API_KEY',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
// currencies whose smallest unit is the whole (no cents)
const WHOLE=new Set(['BIF','CLP','DJF','GNF','JPY','KMF','KRW','MGA','PYG','RWF','UGX','VND','VUV','XAF','XOF','XPF']);
const money=(v:unknown,cur:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?(WHOLE.has(String(cur||'').toUpperCase())?v:Math.round(v)/100):null;
const when=(v:unknown):string|null=>typeof v==='number'&&v>0?new Date(v*1000).toISOString():null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;
const secs=(s:string)=>String(Math.floor(Date.parse(s.length===10?s+'T00:00:00Z':s+(s.length===16?':00Z':'Z'))/1000));
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY),site=String(c.settings?.site||'').trim().toLowerCase();
 if(!key)throw Error('Chargebee is asked with a business\'s own key: ask through a connection (connection.connect({source: "chargebee", secret: "<API key>", settings: {site: "<the site\'s name>"}})).');
 if(!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(site))throw Error('A Chargebee connection says the site: the first part of its address — "acme" of acme.chargebee.com.');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://'+site+'.chargebee.com/api/v2/'+path,{headers:{Authorization:'Basic '+Buffer.from(key+':','utf8').toString('base64'),Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Chargebee did not accept the key of this connection (HTTP 401): it is wrong, was deleted, or is of another site. Its user connects again with a current key (Settings > Configure Chargebee > API keys).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===404)throw Error('There is no Chargebee site at this address (HTTP 404): check the site of the connection.');
  if(e.status===429)throw Error('Chargebee is asked too fast (HTTP 429). '+e.message);
  throw e;}
}
async function pages(c:ToolCtx,path:string,p:URLSearchParams,want:number,what:string):Promise<Obj[]>{const rows:Obj[]=[];let offset='';
 for(let i=0;i<3000&&rows.length<want;i++){p.set('limit',String(Math.min(PAGE,want-rows.length)));if(offset)p.set('offset',offset);const r=await ask(c,path+'?'+p,what),got:Obj[]=Array.isArray(r?.list)?r.list:[];rows.push(...got);offset=txt(r?.next_offset)||'';if(!offset||!got.length)break;}
 return rows.slice(0,want);}
const PER_MONTH:Record<string,number>={day:30.4375,week:30.4375/7,month:1,year:1/12};
return {id:'chargebee',name:'Chargebee',description:'A business\'s own Chargebee site, read-only: its subscriptions — who pays, for what plan, how much a period and a month, where each stands, when it started, ends or was cancelled — and its invoices, asked with an API key of the site through a connection.',available:env=>!!env(KEY),tools:[
 tool('subscriptions','Subscriptions, the latest changed first: who pays, the plan, what a period costs and what that comes to in a month, how often it is billed, the status, and when it started, renews, was cancelled or ends its trial.',
  {status:opt(oneOf(['future','in_trial','active','non_renewing','paused','cancelled'],'Only subscriptions in this status.')),since:opt(str('Only subscriptions changed since this day or moment (GMT).',20,DATE)),count:opt(int('How many (default 1,000, up to 200,000). Each 100 are one request.',1,200000))},
  async(a,c)=>{const p=new URLSearchParams();p.set('sort_by[desc]','updated_at');if(a.status)p.set('status[is]',a.status);if(a.since)p.set('updated_at[after]',secs(a.since));
   const l=await pages(c,'subscriptions',p,a.count||1000,'subscriptions');
   return {title:'Chargebee subscriptions',source:'Chargebee API (the connected site)',rows:l.map(e=>{const s:Obj=e.subscription||{},u:Obj=e.customer||{},cur=s.currency_code,items:Obj[]=Array.isArray(s.subscription_items)?s.subscription_items:[],plan=items.find(i=>i?.item_type==='plan')||items[0]||null;
    const cents=items.length?items.reduce((t,i)=>t+(typeof i?.amount==='number'?i.amount:0),0):typeof s.plan_amount==='number'?s.plan_amount:null,amount=money(cents,cur),unit=txt(s.billing_period_unit),n=typeof s.billing_period==='number'&&s.billing_period>0?s.billing_period:1;
    const monthly=typeof s.mrr==='number'?money(s.mrr,cur):amount!==null&&unit&&PER_MONTH[unit]?Math.round(amount*PER_MONTH[unit]/n*100)/100:null,gone=s.status==='cancelled';
    return {id:String(s.id),customer_id:txt(s.customer_id),customer:[u.first_name,u.last_name].filter(Boolean).join(' ')||txt(u.company),customer_email:txt(u.email),company:txt(u.company),country:txt(u.billing_address?.country),status:txt(s.status),amount,monthly_amount:monthly,currency:txt(cur),interval:unit,interval_count:n,product_id:txt(plan?.item_price_id)||txt(s.plan_id),quantity:typeof plan?.quantity==='number'?plan.quantity:typeof s.plan_quantity==='number'?s.plan_quantity:null,
     started_at:when(s.started_at)||when(s.start_date)||when(s.created_at),created_at:when(s.created_at),activated_at:when(s.activated_at),current_term_end:when(s.current_term_end),next_billing_at:when(s.next_billing_at),ended_at:gone?when(s.cancelled_at):null,cancel_at:s.status==='non_renewing'?when(s.cancelled_at)||when(s.current_term_end):null,cancel_reason:txt(s.cancel_reason),trial_end:when(s.trial_end),due_invoices:typeof s.due_invoices_count==='number'?s.due_invoices_count:null,owed:money(s.total_dues,cur),updated_at:when(s.updated_at)};})};}),
 tool('invoices','Invoices, the latest first: who it was sent to, its date and due day, what it comes to, the tax in it, what was paid and what is still owed, and where it stands.',
  {status:opt(oneOf(['paid','posted','payment_due','not_paid','voided','pending'],'Only invoices in this status.')),from:opt(str('Only invoices dated on or after this day or moment (GMT).',20,DATE)),since:opt(str('Only invoices changed since this day or moment (GMT).',20,DATE)),count:opt(int('How many (default 1,000, up to 200,000). Each 100 are one request.',1,200000))},
  async(a,c)=>{const p=new URLSearchParams();p.set('sort_by[desc]','date');if(a.status)p.set('status[is]',a.status);if(a.from)p.set('date[after]',String(Number(secs(a.from))-1));if(a.since)p.set('updated_at[after]',secs(a.since));
   const l=await pages(c,'invoices',p,a.count||1000,'invoices');
   return {title:'Chargebee invoices',source:'Chargebee API (the connected site)',rows:l.map(e=>{const v:Obj=e.invoice||{},cur=v.currency_code;
    return {id:String(v.id),number:String(v.id),customer_id:txt(v.customer_id),subscription_id:txt(v.subscription_id),status:txt(v.status),date:when(v.date),due_date:when(v.due_date),paid_at:when(v.paid_at),total:money(v.total,cur),subtotal:money(v.sub_total,cur),tax:money(v.tax,cur),amount_paid:money(v.amount_paid,cur),amount_due:money(v.amount_due,cur),credits_applied:money(v.credits_applied,cur),currency:txt(cur),recurring:typeof v.recurring==='boolean'?v.recurring:null,updated_at:when(v.updated_at)};})};}),
]};
})();
