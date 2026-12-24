import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Paddle (Paddle Billing), studied 2026-12-23 from developer.paddle.com: api-reference/about/authentication,
// /pagination, /rate-limiting, /versioning, /errors, errors/shared/invalid_token, build/tools/sandbox, and the list
// pages of transactions, subscriptions, customers and products. Not read: the permissions page, the status of a
// request with no key at all (authentication_missing), the fields of a transaction's items and line items, the values
// of a payment's status, which currencies Paddle counts without cents. There was no account to ask, so it was never
// asked live. A seller's own Paddle account, asked at https://api.paddle.com (a sandbox account at
// https://sandbox-api.paddle.com) with an API key of theirs sent as a Bearer token. A list answers
// {data:[…], meta:{pagination:{per_page, next, has_more, estimated_total}}}, newest first (id[DESC]): the next page is
// after=<the cursor in next>, while has_more is true (next is there on the last page too). 200 a page at most,
// transactions 30. Money is text in the lowest denomination of its currency ("15000"): made plain here.
export const paddle:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='PADDLE_API_KEY',LIVE='https://api.paddle.com/',SANDBOX='https://sandbox-api.paddle.com/',VERSION='1',DAY=86_400_000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const int0=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
// Amounts in major units: most currencies have two decimals, these have none or three.
const ZERO=new Set(['BIF','CLP','DJF','GNF','JPY','KMF','KRW','MGA','PYG','RWF','VND','VUV','XAF','XOF','XPF']),THREE=new Set(['BHD','JOD','KWD','OMR','TND']);
const money=(v:unknown,cur:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);if(!Number.isFinite(n))return null;const c=String(cur||'').toUpperCase();return ZERO.has(c)?n:THREE.has(c)?n/1000:n/100;};
const cur=(v:unknown):string|null=>v?String(v).toUpperCase():null;
const when=(v:unknown):string|null=>{if(!v)return null;const t=Date.parse(String(v));return Number.isNaN(t)?null:new Date(t).toISOString();};
// A day ("2026-01-31") or a moment ("2026-01-31T12:00:00Z"), in UTC; a day given as the end covers that whole day.
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;
const at=(s:string,end:boolean):number=>{const day=s.length===10;const t=Date.parse(day?s+'T00:00:00Z':/(Z|[+-]\d{2}:\d{2})$/.test(s)?s:s+'Z');
 if(Number.isNaN(t))throw Error('"'+s+'" is not a date: give 2026-01-31 or 2026-01-31T12:00:00Z.');return t+(day&&end?DAY-1000:0);};
const stamp=(t:number)=>new Date(t).toISOString().replace(/\.\d{3}Z$/,'Z');
async function ask(c:ToolCtx,path:string,what:string,permission:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Paddle is asked with a seller\'s own key: ask through a connection (connection.connect({source: "paddle", secret: "<API key>"}), with settings {sandbox: "true"} for a sandbox account).');
 // A sandbox account has its own host and its own keys (pdl_sdbx_…); older keys do not say which they are, so the setting does.
 const sandbox=/^(true|1|yes)$/i.test(String(c.settings?.sandbox??'').trim())||/^pdl_sdbx_/.test(key);
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json((sandbox?SANDBOX:LIVE)+path,{headers:{Authorization:'Bearer '+key,'Paddle-Version':VERSION},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Paddle did not accept the key of this connection (HTTP 401): it is missing, wrong or was revoked. Its user connects again with a current key (Paddle > Developer tools > Authentication).');
  if(e.status===403)throw Error('Paddle refused the key of this connection for '+what+' (HTTP 403): the key is wrong or was revoked, or is of the other environment (a sandbox key goes with the setting sandbox: "true", a live key without it), or lacks the permission '+permission+'. '+e.message);
  if(e.status===404)throw Error('Paddle has no '+what+' that this key reaches (HTTP 404).');
  if(e.status===429)throw Error('Paddle is asked too fast (HTTP 429): one address may ask 240 times a minute, and is then shut out for a minute. '+e.message);
  throw e;}
}
// keep: false leaves a row out, 'stop' ends the reading (the rows are newest first and the rest are older than asked for).
async function list(c:ToolCtx,path:string,q:Record<string,unknown>,per:number,want:number,what:string,permission:string,keep?:(x:Obj)=>boolean|'stop'):Promise<Obj[]>{
 const fixed=Object.entries(q).filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>[k,String(v)] as [string,string]);
 const rows:Obj[]=[];let after='',done=false;
 for(let i=0;i<4000&&rows.length<want&&!done;i++){
  const p=new URLSearchParams(fixed);p.set('per_page',String(keep?per:Math.min(per,want-rows.length)));if(after)p.set('after',after);
  const r=await ask(c,path+'?'+p,what,permission),got:Obj[]=Array.isArray(r?.data)?r.data:[];
  for(const x of got){const k=keep?keep(x):true;if(k==='stop'){done=true;break;}if(k)rows.push(x);}
  // the cursor is read out of next and asked for at Paddle's own host: an address in an answer is never followed
  let cursor='';try{cursor=new URL(String(r?.meta?.pagination?.next||'')).searchParams.get('after')||'';}catch{/* no next */}
  after=cursor||String(got[got.length-1]?.id||'');
  if(r?.meta?.pagination?.has_more!==true||!got.length||!after)break;}
 return rows.slice(0,want);
}
// Rows made within since…until, of a list that comes newest first and has no date filter of its own.
const within=(a:Obj)=>{const lo=a.since?at(a.since,false):null,hi=a.until?at(a.until,true):null;
 return lo===null&&hi===null?undefined:(x:Obj):boolean|'stop'=>{const t=Date.parse(String(x.created_at||''));if(Number.isNaN(t))return true;if(lo!==null&&t<lo)return 'stop';return hi===null||t<=hi;};};
// Who the customers of some rows are, by id: 50 ids a request. A key that may not read customers leaves them unnamed.
async function customersOf(c:ToolCtx,ids:string[]):Promise<Map<string,Obj>>{const m=new Map<string,Obj>(),all=[...new Set(ids.filter(Boolean))];
 try{for(let i=0;i<all.length;i+=50)for(const u of await list(c,'customers',{id:all.slice(i,i+50).join(','),status:'active,archived'},200,50,'customers','customer.read'))m.set(String(u.id),u);}
 catch(e){if(!/\(HTTP 403\)/.test(String((e as Error)?.message)))throw e;}
 return m;}
// What a subscription comes to in a month: its period's amount brought to a month (a year is twelve, a week 12/52).
const monthly=(amount:number|null,interval:unknown,n:unknown):number|null=>{const k=Number(n)||1,per=({day:365/12,week:52/12,month:1,year:1/12} as Record<string,number>)[String(interval)];return amount===null||!per?null:Math.round(amount*per/k*100)/100;};
const since=opt(str('Only those made on or after this day or moment (UTC), "2026-11-01".',30,DATE)),until=opt(str('Only those made on or before this day or moment (UTC); a day covers the whole day.',30,DATE));
const customer=opt(str('Only those of this customer (ctm_…).',80,/^ctm_[a-z0-9]+$/));
const out=(title:string,rows:Obj[])=>({title,source:'Paddle API (the connected account)',rows});
return {id:'paddle',name:'Paddle',description:'A seller\'s own Paddle Billing account, read-only: its transactions (what was billed, the tax in it, Paddle\'s fee and what the seller earns), its subscriptions (who, which plan, how much a period and a month, where each stands), its customers and its products with their prices, asked with an API key of that account through a connection.',available:env=>!!env(KEY),tools:[
 tool('transactions','Transactions, newest first: who was billed, for which subscription, the subtotal, discount, tax and total, Paddle\'s fee and what the seller earns, the status, where it came from and the invoice number.',
  {since,until,status:opt(oneOf(['draft','ready','billed','paid','completed','canceled','past_due'],'Only transactions in this status.')),customer,subscription:opt(str('Only those of this subscription (sub_…).',80,/^sub_[a-z0-9]+$/)),
   origin:opt(oneOf(['api','subscription_charge','subscription_payment_method_change','subscription_recurring','subscription_update','subscription_import','web'],'Only those that came about this way.')),count:opt(int('How many (default 300, up to 30,000). Each 30 is one request.',1,30000))},
  async(a,c)=>out('Paddle transactions',(await list(c,'transactions',{include:'customer',status:a.status,customer_id:a.customer,subscription_id:a.subscription,origin:a.origin,'created_at[GTE]':a.since?stamp(at(a.since,false)):'','created_at[LTE]':a.until?stamp(at(a.until,true)):''},30,a.count||300,'transactions','transaction.read')).map(x=>{
   const t:Obj=x.details?.totals||{},p:Obj=x.details?.payout_totals||{},k=t.currency_code||x.currency_code,u:Obj=x.customer||{},pay:Obj=(Array.isArray(x.payments)?x.payments[0]:null)||{};
   return {id:String(x.id),status:txt(x.status),origin:txt(x.origin),collection_mode:txt(x.collection_mode),customer_id:txt(x.customer_id),customer:txt(u.name),customer_email:txt(u.email),subscription_id:txt(x.subscription_id),invoice_number:txt(x.invoice_number),
    amount:money(t.grand_total??t.total,k),subtotal:money(t.subtotal,k),discount:money(t.discount,k),tax:money(t.tax,k),total:money(t.total,k),credit:money(t.credit,k),fee:money(t.fee,k),earnings:money(t.earnings,k),currency:cur(k),
    payout_earnings:money(p.earnings,p.currency_code),payout_currency:cur(p.currency_code),paid_by:txt(pay.method_details?.type),card_last4:txt(pay.method_details?.card?.last4),created_at:when(x.created_at),billed_at:when(x.billed_at),updated_at:when(x.updated_at)};}))),
 tool('subscriptions','Subscriptions, newest first, in every status unless one is asked for: who subscribes, the plan (price) and product, what a period costs and what that comes to in a month, how often it is billed, and when it started, is billed next, was paused or canceled.',
  {status:opt(oneOf(['active','canceled','past_due','paused','trialing'],'Only subscriptions in this status.')),customer,price:opt(str('Only those holding this price (pri_…).',80,/^pri_[a-z0-9]+$/)),since,until,count:opt(int('How many (default 1,000, up to 100,000). Each 200 is one request.',1,100000))},
  async(a,c)=>{const l=await list(c,'subscriptions',{status:a.status,customer_id:a.customer,price_id:a.price},200,a.count||1000,'subscriptions','subscription.read',within(a)),who=await customersOf(c,l.map(x=>String(x.customer_id||'')));
   return out('Paddle subscriptions',l.map(x=>{const items:Obj[]=Array.isArray(x.items)?x.items:[],first:Obj=items[0]||{},k=x.currency_code,u:Obj=who.get(String(x.customer_id))||{},ch:Obj=x.scheduled_change||{},gone=x.status==='canceled';
    // what one period costs: each item's unit price times its quantity, before discounts and tax
    const worth=items.length&&items.every(i=>money(i?.price?.unit_price?.amount,k)!==null)?items.reduce((s,i)=>s+Number(i.price.unit_price.amount)*(int0(i.quantity)??1),0):null,amount=money(worth,k);
    return {id:String(x.id),status:txt(x.status),customer_id:txt(x.customer_id),customer:txt(u.name),customer_email:txt(u.email),plan:txt(first.price?.name)||txt(first.price?.description),product:txt(first.product?.name),price_id:txt(first.price?.id),product_id:txt(first.product?.id)||txt(first.price?.product_id),quantity:int0(first.quantity),items:items.length,
     amount,monthly_amount:monthly(amount,x.billing_cycle?.interval,x.billing_cycle?.frequency),currency:cur(k),interval:txt(x.billing_cycle?.interval),interval_count:int0(x.billing_cycle?.frequency),collection_mode:txt(x.collection_mode),
     created_at:when(x.created_at),started_at:when(x.started_at),first_billed_at:when(x.first_billed_at),next_billing_at:when(x.next_billed_at),current_period_start:when(x.current_billing_period?.starts_at),current_period_end:when(x.current_billing_period?.ends_at),trial_end:when(first.trial_dates?.ends_at),
     paused_at:when(x.paused_at),canceled_at:when(x.canceled_at),ended_at:gone?when(x.canceled_at):null,cancel_at:ch.action==='cancel'?when(ch.effective_at):null,pause_at:ch.action==='pause'?when(ch.effective_at):null,updated_at:when(x.updated_at)};}));}),
 tool('customers','Customers of the account, newest first: name, email, language, whether they agreed to marketing, and whether archived.',
  {status:opt(oneOf(['active','archived'],'Only active or only archived customers. Left out: both.')),email:opt(str('Only the customer with exactly this email.',320)),search:opt(str('Only customers whose id, name or email holds this.',100)),since,until,count:opt(int('How many (default 1,000, up to 100,000). Each 200 is one request.',1,100000))},
  async(a,c)=>out('Paddle customers',(await list(c,'customers',{status:a.status||'active,archived',email:a.email,search:a.search},200,a.count||1000,'customers','customer.read',within(a))).map(x=>({id:String(x.id),name:txt(x.name),email:txt(x.email),status:txt(x.status),locale:txt(x.locale),marketing_consent:typeof x.marketing_consent==='boolean'?x.marketing_consent:null,created_at:when(x.created_at),updated_at:when(x.updated_at)})))),
 tool('products','Products of the account\'s catalogue, newest first, each with its prices: the first price on sale set out in columns, all of them in one line.',
  {status:opt(oneOf(['active','archived'],'Only products on sale (active) or only archived ones. Left out: both.')),count:opt(int('How many (default 500, up to 20,000). Each 200 is one request.',1,20000))},
  async(a,c)=>out('Paddle products',(await list(c,'products',{include:'prices',status:a.status||'active,archived'},200,a.count||500,'products','product.read')).map(x=>{const prices:Obj[]=Array.isArray(x.prices)?x.prices:[],p:Obj=prices.find(q=>q?.status==='active')||prices[0]||{};
   const line=(q:Obj)=>{const k=q?.unit_price?.currency_code,v=money(q?.unit_price?.amount,k),b=q?.billing_cycle;return (txt(q?.name)||txt(q?.description)||String(q?.id))+': '+(v===null?'?':v)+' '+(cur(k)||'')+(b?.interval?' / '+(Number(b.frequency)>1?b.frequency+' ':'')+b.interval+(Number(b.frequency)>1?'s':''):'')+(q?.status==='archived'?' (archived)':'');};
   return {id:String(x.id),name:txt(x.name),description:txt(x.description),status:txt(x.status),type:txt(x.type),tax_category:txt(x.tax_category),image:txt(x.image_url),prices:prices.length,price_id:txt(p.id),price_name:txt(p.name)||txt(p.description),price:money(p.unit_price?.amount,p.unit_price?.currency_code),currency:cur(p.unit_price?.currency_code),
    price_interval:txt(p.billing_cycle?.interval),price_interval_count:int0(p.billing_cycle?.frequency),price_list:prices.map(line).join('; ')||null,created_at:when(x.created_at),updated_at:when(x.updated_at)};}))),
]};
})();
