import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Square, studied 2026-12-21 from developer.squareup.com/reference/square (no account: never asked live). A seller's
// own account, asked with an access token of theirs sent as a Bearer token, the API version pinned in the
// Square-Version header. Lists answer {<things>:[…], cursor}; the next page is cursor=<cursor>, and an answer with
// no cursor is the last. Payments (GET /v2/payments) are of one location at a time — the main one unless another is
// named — so the seller's locations are listed first and each is asked. Orders are searched with a body
// (POST /v2/orders/search), ten locations at most in one question; the field the dates are filtered on must be the
// one the search is sorted by. Money is {amount, currency} with the amount in the currency's smallest unit.
export const square:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SQUARE_ACCESS_TOKEN',VERSION='2026-12-16',BASE='https://connect.squareup.com/v2/';
type Obj=Record<string,any>;
// Amounts in major units: most currencies have two decimals, these have none or three.
const ZERO=new Set(['BIF','CLP','DJF','GNF','JPY','KMF','KRW','MGA','PYG','RWF','VND','VUV','XAF','XOF','XPF']),THREE=new Set(['BHD','JOD','KWD','OMR','TND']);
const money=(m:Obj|null|undefined):number|null=>{
 if(typeof m?.amount!=='number')return null;const c=String(m.currency||'').toUpperCase();
 return ZERO.has(c)?m.amount:THREE.has(c)?m.amount/1000:m.amount/100;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const low=(v:unknown):string|null=>v?String(v).toLowerCase():null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;
const moment=(s:string,end:boolean)=>s.length===10?s+(end?'T23:59:59Z':'T00:00:00Z'):/(Z|[+-]\d{2}:\d{2})$/.test(s)?s:s+(s.length===16?':00Z':'Z');
const from=opt(str('Created on or after this day or moment (UTC), e.g. "2026-01-01".',30,DATE)),to=opt(str('Created on or before this day or moment (UTC); a day covers the whole day.',30,DATE));
const count=opt(int('How many, newest first (default 100, up to 10,000).',1,10000));
const location=opt(str('Only this location, by its id. Default: every location of the seller.',60,/^[A-Za-z0-9_-]+$/));
const headersOf=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Square is asked with a user\'s own key: ask through a connection (connection.connect({source: "square", secret: "<access token>"})).');
 return {Authorization:'Bearer '+key,'Square-Version':VERSION};};
const refused=(what:string,permission:string)=>(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Square did not accept the token of this connection (HTTP 401): it is wrong, expired or was revoked. Its user connects again with a current token.');
 if(e instanceof PublicHttpError&&e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): it needs the permission '+permission+'. '+e.message);
 throw e;};
// One list read with GET, page after page: `at` is the name the answer keeps its objects under.
async function list(c:ToolCtx,path:string,at:string,permission:string,want:number,params:Record<string,unknown>,size?:number):Promise<Obj[]>{
 const headers=headersOf(c),fixed=Object.entries(params).filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>[k,String(v)]);
 const rows:Obj[]=[];let cursor='';
 while(rows.length<want){
  const p=new URLSearchParams(fixed as [string,string][]);if(size)p.set('limit',String(Math.min(size,want-rows.length)));if(cursor)p.set('cursor',cursor);
  const q=p.toString();
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(BASE+path+(q?'?'+q:''),{headers,noCache:true}).catch(refused(at,permission)) as Obj;
  const got:Obj[]=Array.isArray(r?.[at])?r[at]:[];rows.push(...got);
  if(!r?.cursor||!got.length)break;cursor=String(r.cursor);}
 return rows.slice(0,want);
}
// The seller's locations (all of them, closed ones too), or the one asked for.
const locationsOf=async(c:ToolCtx,a:Obj):Promise<string[]>=>a.location?[String(a.location)]:(await list(c,'locations','locations','MERCHANT_PROFILE_READ',1000,{})).map(l=>String(l.id));
const newest=(rows:Obj[],want:number)=>rows.sort((x,y)=>String(y.created_at||'').localeCompare(String(x.created_at||''))).slice(0,want);
const out=(title:string,rows:Obj[])=>({title,source:'Square API '+VERSION+' (the connected account)',rows});
return {id:'square',name:'Square',description:'A seller\'s own Square account, read-only: payments, orders, customers and the items of the catalogue, asked with that account\'s access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('payments','Payments taken, newest first: how much, the tip, what was given back, how it was paid, whether it went through.',{from,to,location,count},
  async(a,c)=>{const want=a.count||100,rows:Obj[]=[];
   for(const id of await locationsOf(c,a))rows.push(...await list(c,'payments','payments','PAYMENTS_READ',want,{location_id:id,sort_order:'DESC',...(a.from?{begin_time:moment(a.from,false)}:{}),...(a.to?{end_time:moment(a.to,true)}:{})},100));
   return out('Square payments',newest(rows,want).map(x=>({id:x.id,created_at:txt(x.created_at),updated_at:txt(x.updated_at),amount:money(x.amount_money),tip:money(x.tip_money),total:money(x.total_money),refunded:money(x.refunded_money),currency:txt(x.total_money?.currency||x.amount_money?.currency),
    status:low(x.status),paid_by:low(x.source_type),card_brand:low(x.card_details?.card?.card_brand),card_last4:txt(x.card_details?.card?.last_4),customer_id:txt(x.customer_id),customer_email:txt(x.buyer_email_address),country:txt(x.billing_address?.country),
    order_id:txt(x.order_id),location_id:txt(x.location_id),note:txt(x.note),receipt_number:txt(x.receipt_number),receipt_url:txt(x.receipt_url)})));}),
 tool('orders','Orders, newest first: totals, state, what was ordered, who it is for.',
  {from,to,state:opt(oneOf(['open','completed','canceled','draft'],'Only orders in this state.')),location,count},
  async(a,c)=>{const want=a.count||100,headers=headersOf(c),rows:Obj[]=[];
   const door=(await import('../door')).door();
   if(!door)throw Error('Square answers a search of orders only to a question sent as a body: its code runs through a platform\'s door.');
   const ids=await locationsOf(c,a);
   const range={...(a.from?{start_at:moment(a.from,false)}:{}),...(a.to?{end_at:moment(a.to,true)}:{})};
   const query={filter:{...(a.from||a.to?{date_time_filter:{created_at:range}}:{}),...(a.state?{state_filter:{states:[String(a.state).toUpperCase()]}}:{})},sort:{sort_field:'CREATED_AT',sort_order:'DESC'}};
   for(let i=0;i<ids.length;i+=10){let cursor='';const got:Obj[]=[];
    while(got.length<want){
     const r=await door.post(BASE+'orders/search',{location_ids:ids.slice(i,i+10),query,limit:Math.min(500,want-got.length),...(cursor?{cursor}:{})},{headers}).catch(refused('orders','ORDERS_READ')) as Obj;
     const page:Obj[]=Array.isArray(r?.orders)?r.orders:[];got.push(...page);
     if(!r?.cursor||!page.length)break;cursor=String(r.cursor);}
    rows.push(...got);}
   return out('Square orders',newest(rows,want).map(o=>{const items:Obj[]=Array.isArray(o.line_items)?o.line_items:[],f:Obj=(Array.isArray(o.fulfillments)?o.fulfillments[0]:null)||{};
    const who:Obj=f.shipment_details?.recipient||f.delivery_details?.recipient||f.pickup_details?.recipient||{};
    return {id:o.id,reference_id:txt(o.reference_id),ticket_name:txt(o.ticket_name),state:low(o.state),source:txt(o.source?.name),currency:txt(o.total_money?.currency),total:money(o.total_money),tax:money(o.total_tax_money),discount:money(o.total_discount_money),tip:money(o.total_tip_money),service_charge:money(o.total_service_charge_money),
     items:items.length?items.reduce((s,i)=>s+(Number(i?.quantity)||0),0):null,fulfillment_type:low(f.type),fulfillment_state:low(f.state),customer_id:txt(o.customer_id),customer_name:txt(who.display_name),customer_email:txt(who.email_address),city:txt(who.address?.locality),country:txt(who.address?.country),
     location_id:txt(o.location_id),created_at:txt(o.created_at),updated_at:txt(o.updated_at),closed_at:txt(o.closed_at)};}));}),
 tool('customers','Customers in the seller\'s directory, newest first: name, how to reach them, where they are.',{count},
  async(a,c)=>out('Square customers',(await list(c,'customers','customers','CUSTOMERS_READ',a.count||100,{sort_field:'CREATED_AT',sort_order:'DESC'},100)).map(u=>({id:u.id,name:[u.given_name,u.family_name].filter(Boolean).join(' ')||txt(u.company_name),first_name:txt(u.given_name),last_name:txt(u.family_name),company:txt(u.company_name),
   email:txt(u.email_address),phone:txt(u.phone_number),city:txt(u.address?.locality),state:txt(u.address?.administrative_district_level_1),country:txt(u.address?.country),postal_code:txt(u.address?.postal_code),reference_id:txt(u.reference_id),note:txt(u.note),
   source:low(u.creation_source),email_unsubscribed:u.preferences?.email_unsubscribed??null,created_at:txt(u.created_at),updated_at:txt(u.updated_at)})))),
 tool('catalog_items','The items of the seller\'s catalogue: name, kind, the price of its variations.',{count:opt(int('How many (default 100, up to 10,000).',1,10000))},
  async(a,c)=>out('Square catalogue items',(await list(c,'catalog/list','objects','ITEMS_READ',a.count||100,{types:'ITEM'})).map(o=>{const d:Obj=o.item_data||{},vs:Obj[]=Array.isArray(d.variations)?d.variations:[];
   const priced=vs.map(v=>v?.item_variation_data?.price_money).filter(m=>typeof m?.amount==='number'),prices=priced.map(m=>money(m)!);
   return {id:o.id,name:txt(d.name),description:txt(d.description_plaintext||d.description),kind:low(d.product_type),status:d.is_archived?'archived':'active',category_id:txt(d.reporting_category?.id||d.categories?.[0]?.id||d.category_id),variations:vs.length,sku:txt(vs[0]?.item_variation_data?.sku),
    price:prices.length?Math.min(...prices):null,price_max:prices.length?Math.max(...prices):null,currency:txt(priced[0]?.currency),taxable:d.is_taxable??null,url:txt(d.ecom_uri),created_at:txt(o.created_at),updated_at:txt(o.updated_at)};}))),
]};
})();
