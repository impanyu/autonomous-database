import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// BigCommerce, studied 2026-12-22 from the documentation and the published definition of its orders API
// (docs.bigcommerce.com: API accounts, rate limits, status codes, get customers, get products;
// openapi/management/orders.v2.yaml): there was no shop to ask, so it was never asked live. A user's own shop, asked
// at https://api.bigcommerce.com/stores/{store}/ with the access token of a store-level API account in X-Auth-Token.
// Orders are of the older API (v2): a plain list, 50 a page by page number, amounts as text, dates as
// "Wed, 25 Jun 2025 05:22:10 +0000"; customers and products are of v3: {data:[…], meta:{pagination:{total_pages}}}.
// What a list answers when there is nothing (an empty list, or no body at all) is not said: both end the reading.
export const bigcommerce:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='BIGCOMMERCE_ACCESS_TOKEN';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const when=(v:unknown):string|null=>{if(!v)return null;const t=Date.parse(String(v));return Number.isFinite(t)?new Date(t).toISOString():null;};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;
const moment=(s:string,end:boolean)=>(s.length===10?s+(end?'T23:59:59':'T00:00:00'):s.length===16?s+':00':s)+'Z';
async function ask(c:ToolCtx,path:string,what:string):Promise<unknown>{
 const key=c.env(KEY),store=String(c.settings?.store||'').trim().toLowerCase();
 if(!key)throw Error('BigCommerce is asked with a user\'s own token: ask through a connection (connection.connect({source: "bigcommerce", secret: "<access token>", settings: {store: "<store hash>"}})).');
 if(!/^[a-z0-9]{3,24}$/.test(store))throw Error('A BigCommerce connection says the shop: its store hash — the letters and digits after "stores/" in the API path shown with the token.');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://api.bigcommerce.com/stores/'+store+'/'+path,{headers:{'X-Auth-Token':key,Accept:'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError)){if(/JSON|Unexpected end|empty/i.test(String((e as Error)?.message)))return null;throw e;}
  if(e.status===204)return null;
  if(e.status===401)throw Error('BigCommerce did not accept the token of this connection (HTTP 401): it is wrong or its API account was deleted. Its user connects again (Settings > Store-level API accounts).');
  if(e.status===403)throw Error('The token may not read '+what+' (HTTP 403): its API account lacks the read-only scope for them, or the store hash is not of its shop. '+e.message);
  if(e.status===404)throw Error('BigCommerce has no '+what+' at this address (HTTP 404): check the store hash of the connection.');
  if(e.status===429)throw Error('BigCommerce is asked too fast (HTTP 429): the shop\'s quota of 30 seconds, shared by all its apps, is used up. '+e.message);
  throw e;}
}
// v3: {data, meta:{pagination:{total_pages}}}; v2: a plain list, ended by a short page
async function v3(c:ToolCtx,path:string,p:URLSearchParams,size:number,want:number,what:string):Promise<Obj[]>{const rows:Obj[]=[];
 for(let page=1;page<=2000&&rows.length<want;page++){p.set('page',String(page));p.set('limit',String(size));const r=await ask(c,path+'?'+p,what) as Obj|null,got:Obj[]=Array.isArray(r?.data)?r!.data:[];rows.push(...got);const last=Number(r?.meta?.pagination?.total_pages);if(!got.length||got.length<size||(Number.isFinite(last)&&page>=last))break;}
 return rows.slice(0,want);}
const count=opt(int('How many (default 250, up to 50,000).',1,50000));
return {id:'bigcommerce',name:'BigCommerce',description:'A user\'s own BigCommerce shop, read-only: its orders, customers and products, asked with the access token of a store-level API account through a connection.',available:env=>!!env(KEY),tools:[
 tool('orders','Orders of the shop, newest first: totals, status, who bought and from where, how it was paid.',
  {from:opt(str('Created on or after this day or moment (GMT), e.g. "2026-01-01".',20,DATE)),to:opt(str('Created on or before this day or moment (GMT); a day covers the whole day.',20,DATE)),since:opt(str('Only orders changed since this day or moment (GMT).',20,DATE)),status:opt(int('Only orders in this status, by its number (11 is Awaiting Fulfillment, 10 Completed, 5 Cancelled, 4 Refunded).',0,14)),count},
  async(a,c)=>{const want=a.count||250,SIZE=50,rows:Obj[]=[],p=new URLSearchParams({sort:'date_created:desc',limit:String(SIZE)});
   if(a.from)p.set('min_date_created',moment(a.from,false));if(a.to)p.set('max_date_created',moment(a.to,true));if(a.since)p.set('min_date_modified',moment(a.since,false));if(a.status!==undefined)p.set('status_id',String(a.status));
   for(let page=1;page<=2000&&rows.length<want;page++){p.set('page',String(page));const r=await ask(c,'v2/orders?'+p,'orders'),got:Obj[]=Array.isArray(r)?r as Obj[]:[];rows.push(...got);if(got.length<SIZE)break;}
   return {title:'BigCommerce orders',source:'BigCommerce API (the connected shop)',rows:rows.slice(0,want).filter(o=>o.is_deleted!==true).map(o=>{const b:Obj=o.billing_address||{};
    return {id:o.id,number:String(o.id),status:txt(o.status),currency:txt(o.currency_code),total:num(o.total_inc_tax),subtotal:num(o.subtotal_ex_tax),tax:num(o.total_tax),shipping:num(o.shipping_cost_inc_tax),discount:(num(o.discount_amount)||0)+(num(o.coupon_discount)||0),refunded:num(o.refunded_amount),items:num(o.items_total),
     customer_id:o.customer_id||null,customer_name:[b.first_name,b.last_name].filter(Boolean).join(' ')||null,customer_email:txt(b.email),city:txt(b.city),state:txt(b.state),country:txt(b.country_iso2)||txt(b.country),postcode:txt(b.zip),
     payment_method:txt(o.payment_method),payment_status:txt(o.payment_status),created_via:txt(o.order_source),channel:txt(o.external_source),created_at:when(o.date_created),modified_at:when(o.date_modified),shipped_at:when(o.date_shipped),customer_note:txt(o.customer_message)};})};}),
 tool('customers','Registered customers of the shop, newest first: contact, company and the place of their first address.',
  {since:opt(str('Only customers changed since this day or moment (GMT).',20,DATE)),count},
  async(a,c)=>{const p=new URLSearchParams({sort:'date_created:desc',include:'addresses'});if(a.since)p.set('date_modified:min',moment(a.since,false));
   const l=await v3(c,'v3/customers',p,50,a.count||250,'customers');
   return {title:'BigCommerce customers',source:'BigCommerce API (the connected shop)',rows:l.map(u=>{const ad:Obj=Array.isArray(u.addresses)&&u.addresses[0]||{};
    return {id:u.id,email:txt(u.email),first_name:txt(u.first_name),last_name:txt(u.last_name),name:[u.first_name,u.last_name].filter(Boolean).join(' ')||null,company:txt(u.company),phone:txt(u.phone),group:u.customer_group_id||null,accepts_marketing:typeof u.accepts_product_review_abandoned_cart_emails==='boolean'?u.accepts_product_review_abandoned_cart_emails:null,
     city:txt(ad.city),state:txt(ad.state_or_province),country:txt(ad.country_code)||txt(ad.country),postcode:txt(ad.postal_code),created_at:when(u.date_created),modified_at:when(u.date_modified)};})};}),
 tool('products','Products of the shop, the latest changed first: price, stock, how many were sold, how they are rated.',
  {visible:opt(bool('true: only products shown in the shop; false: only hidden ones.')),since:opt(str('Only products changed since this day or moment (GMT).',20,DATE)),count},
  async(a,c)=>{const p=new URLSearchParams({sort:'date_modified',direction:'desc'});if(a.visible!==undefined)p.set('is_visible',String(a.visible));if(a.since)p.set('date_modified:min',moment(a.since,false));
   const l=await v3(c,'v3/catalog/products',p,250,a.count||250,'products');
   return {title:'BigCommerce products',source:'BigCommerce API (the connected shop)',rows:l.map(x=>{const n=num(x.reviews_count),sum=num(x.reviews_rating_sum),sale=num(x.sale_price);
    return {id:x.id,name:txt(x.name),type:txt(x.type),sku:txt(x.sku),status:x.is_visible===true?'visible':x.is_visible===false?'hidden':null,availability:txt(x.availability),price:num(x.calculated_price)??num(x.price),regular_price:num(x.price),sale_price:sale||null,cost_price:num(x.cost_price)||null,on_sale:sale!==null&&sale>0,
     stock_quantity:x.inventory_tracking&&x.inventory_tracking!=='none'?num(x.inventory_level):null,stock_tracking:txt(x.inventory_tracking),total_sales:num(x.total_sold),average_rating:n&&sum!==null?Math.round(sum/n*100)/100:null,rating_count:n,weight:num(x.weight),url:txt(x.custom_url?.url),created_at:when(x.date_created),modified_at:when(x.date_modified)};})};}),
]};
})();
