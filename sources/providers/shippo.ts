import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Shippo (shipping labels), studied 2026-12-23 from its documentation (docs.goshippo.com): guides/authentication
// (live and test tokens; 401 "Token does not exist"), api-reference/overview (https://api.goshippo.com, the header
// "Authorization: ShippoToken <token>", results=<n> a page), api-concepts/rate-limits (lists: 50 requests a minute
// with a live token, 10 with a test one; 429), api-concepts/api-versioning (the header Shippo-API-Version; left out,
// the account's own version answers), and the reference pages transactions/list-all-shipping-labels and orders/
// list-all-orders with their schemas ({next, previous, results}; page from 1, results up to 100). There was no
// account to ask, so it was never asked live. A seller's own Shippo, asked with an API token of theirs. Amounts come
// as text in whole units and are made numbers. The address of a label's file is not read: it lets whoever holds it
// print the label. Only GET requests are made.
export const shippo:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SHIPPO_API_TOKEN',BASE='https://api.goshippo.com/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Shippo is asked with a seller\'s own key: ask through a connection (connection.connect({source: "shippo", secret: "<API token>"})).');
 // noCache: the answer is this seller's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'ShippoToken '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Shippo did not accept the token of this connection (HTTP 401): it is wrong, was deleted or has expired. Its user connects again with a current API token (Settings > API); a test token reads test data only.');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===429)throw Error('Shippo is asked too fast (HTTP 429): lists are allowed 50 requests a minute with a live token and 10 with a test one. '+e.message);
  throw e;}
}
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;page<=5000&&rows.length<want;page++){const p=new URLSearchParams(q);p.set('results',String(PAGE));p.set('page',String(page));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.results))throw Error('Shippo did not answer with a list of '+what+'.');
  rows.push(...r.results as Obj[]);if(!r.next||!r.results.length)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Shippo API (the connected account)',rows});
return {id:'shippo',name:'Shippo',description:'A seller\'s own Shippo, read-only: the shipping labels bought — carrier, service, what each cost, its tracking number and where the parcel stands — and the orders to ship with what the buyer paid and where it goes, asked with an API token of the account through a connection.',available:env=>!!env(KEY),tools:[
 tool('labels','Shipping labels bought (Shippo calls them transactions), as Shippo orders them: whether the purchase succeeded, the carrier and service, what it cost, the tracking number, where the parcel stands and when it is expected.',
  {status:opt(oneOf(['WAITING','QUEUED','SUCCESS','ERROR','REFUNDED','REFUNDPENDING','REFUNDREJECTED'],'Only labels whose purchase is in this status.')),tracking_status:opt(oneOf(['UNKNOWN','PRE_TRANSIT','TRANSIT','DELIVERED','RETURNED','FAILURE'],'Only labels whose parcel stands here.')),
   since:opt(str('Only labels made at or after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only labels made before this day or moment (UTC).',20,DATE)),count:opt(int('How many (default 500, up to 50,000). Each 100 are one request, and lists are allowed 50 requests a minute.',1,50000))},
  async(a,c)=>{const q:[string,string][]=[];if(a.status)q.push(['object_status',a.status]);if(a.tracking_status)q.push(['tracking_status',a.tracking_status]);if(a.since)q.push(['object_created_gte',a.since]);if(a.until)q.push(['object_created_lt',a.until]);
   return out('Shippo labels',(await pages(c,'transactions',q,a.count||500,'labels')).map(v=>{const rate:Obj|null=v.rate&&typeof v.rate==='object'?v.rate:null;
    return {id:String(v.object_id),status:txt(v.status),state:txt(v.object_state),carrier:txt(rate?.provider),service:txt(rate?.servicelevel_name),amount:num(rate?.amount),currency:txt(rate?.currency),rate_id:rate?txt(rate.object_id):txt(v.rate),parcel_id:txt(v.parcel),
     tracking_number:txt(v.tracking_number),tracking_status:txt(v.tracking_status),tracking_url:txt(v.tracking_url_provider),eta:txt(v.eta),test:flag(v.test),created_at:txt(v.object_created),updated_at:txt(v.object_updated)};}));}),
 tool('orders','Orders to ship, as Shippo orders them: the shop\'s order number, status, where it came from, when it was placed, what the buyer paid in all, in tax and for shipping, its weight, and where it goes.',
  {status:opt(oneOf(['UNKNOWN','AWAITPAY','PAID','REFUNDED','CANCELLED','PARTIALLY_FULFILLED','SHIPPED'],'Only orders in this status.')),since:opt(str('Only orders placed after this day or moment (UTC), "2026-11-01".',20,DATE)),until:opt(str('Only orders placed before this day or moment (UTC).',20,DATE)),
   count:opt(int('How many (default 500, up to 50,000). Each 100 are one request, and lists are allowed 50 requests a minute.',1,50000))},
  async(a,c)=>{const q:[string,string][]=[];if(a.status)q.push(['order_status[]',a.status]);if(a.since)q.push(['start_date',a.since]);if(a.until)q.push(['end_date',a.until]);
   return out('Shippo orders',(await pages(c,'orders',q,a.count||500,'orders')).map(v=>{const to:Obj=v.to_address&&typeof v.to_address==='object'?v.to_address:{};
    return {id:String(v.object_id),order_number:txt(v.order_number),status:txt(v.order_status),shop_app:txt(v.shop_app),placed_at:txt(v.placed_at),currency:txt(v.currency),total_price:num(v.total_price),subtotal_price:num(v.subtotal_price),total_tax:num(v.total_tax),
     shipping_cost:num(v.shipping_cost),shipping_cost_currency:txt(v.shipping_cost_currency),shipping_method:txt(v.shipping_method),weight:num(v.weight),weight_unit:txt(v.weight_unit),to_name:txt(to.name),to_city:txt(to.city),to_state:txt(to.state),to_zip:txt(to.zip),to_country:txt(to.country),
     items:Array.isArray(v.line_items)?v.line_items.length:null,labels:Array.isArray(v.transactions)?v.transactions.length:null};}));}),
]};
})();
