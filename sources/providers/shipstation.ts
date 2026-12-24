import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// ShipStation, studied 2026-12-23 from its documentation (docs.shipstation.com, read as the pages' markdown and the
// V2 OpenAPI file): authentication (V2: the header "API-Key", made under Settings > API Settings; V1 — a key and
// secret as HTTP Basic at ssapi.shipstation.com — "is deprecated and will be removed in the future" and is not used),
// rate-limits (200 requests a minute; 429 with Retry-After), orders/understanding-orders-shipments and legacy-
// migration (a V2 "shipment" is what the app and V1 call an order; a V2 "label" is what V1 calls a shipment),
// list-shipments (page, page_size; {shipments, total, page, pages, links}; page times page_size may not pass 10,000)
// and list-labels (page_size up to 500), with plans/shipstation-standard-premium (these lists are for the Standard
// and Premium plans). There was no account to ask, so it was never asked live. A seller's own ShipStation, asked at
// https://api.shipstation.com/v2. Not read: the largest page_size for shipments in the specification itself (the
// guides use 500), and an example answer of the labels list (the single label's is read by). The address of a
// label's file is not read: it lets whoever holds it print the label. Only GET requests are made.
export const shipstation:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SHIPSTATION_API_KEY',BASE='https://api.shipstation.com/v2/',PAGE=500,MOST=10000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const amount=(m:unknown):number|null=>m&&typeof m==='object'?num((m as Obj).amount):null;
const unit=(m:unknown):string|null=>m&&typeof m==='object'?txt((m as Obj).currency)?.toUpperCase()||null:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('ShipStation is asked with a seller\'s own key: ask through a connection (connection.connect({source: "shipstation", secret: "<API key>"})).');
 // noCache: the answer is this seller's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{'API-Key':key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('ShipStation did not accept the key of this connection (HTTP 401): it is wrong or was replaced — one V2 key is active at a time — or is a V1 key and secret, which this does not use. Its user connects again with the API key under Settings > API Settings.');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403): these lists are for the Standard and Premium plans. '+e.message);
  if(e.status===400)throw Error('ShipStation did not take the question about '+what+' (HTTP 400): a list is read no further than 10,000 rows — narrow it with since and until. '+e.message);
  if(e.status===429)throw Error('ShipStation is asked too fast (HTTP 429): 200 requests a minute; its answer says how long to wait (Retry-After). '+e.message);
  throw e;}
}
// page and page_size, to the last of pages; never past 10,000 rows
async function pages(c:ToolCtx,path:string,name:string,q:[string,string][],want:number):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;page<=MOST/PAGE&&rows.length<want;page++){const p=new URLSearchParams(q);p.set('page_size',String(PAGE));p.set('page',String(page));
  const r=await ask(c,path+'?'+p,name),got:unknown=r?.[name];if(!Array.isArray(got))throw Error('ShipStation did not answer with a list of '+name+'.');
  rows.push(...got as Obj[]);if(got.length<PAGE||!(Number(r.pages)>page))break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'ShipStation API v2 (the connected account)',rows});
const COUNT=opt(int('How many (default 1,000, up to 10,000 — a list is read no further; narrow with since and until). Each 500 are one request.',1,MOST));
const SINCE=opt(str('Only those made at or after this day or moment (UTC), "2026-11-01".',20,DATE)),UNTIL=opt(str('Only those made at or before this day or moment (UTC).',20,DATE));
return {id:'shipstation',name:'ShipStation',description:'A seller\'s own ShipStation, read-only: its orders to ship (ShipStation\'s API calls them shipments) — number, status, store, what the buyer paid, weight and where it goes — and the labels bought with carrier, service, cost and tracking, asked with an API key of the account through a connection.',available:env=>!!env(KEY),tools:[
 tool('shipments','Orders to ship — what ShipStation\'s app calls an order, its API a shipment — the most recently changed: number, status, the store and channel it came from, the service, when made, changed, to ship and shipped, what the buyer paid in all, for shipping and in tax, weight, how many lines, and where it goes.',
  {status:opt(oneOf(['pending','processing','label_purchased','cancelled'],'Only those in this status (pending: not yet shipped; label_purchased: shipped).')),since:SINCE,until:UNTIL,modified_since:opt(str('Only those changed at or after this day or moment (UTC).',20,DATE)),count:COUNT},
  async(a,c)=>{const q:[string,string][]=[['sort_by','modified_at'],['sort_dir','desc']];if(a.status)q.push(['shipment_status',a.status]);if(a.since)q.push(['created_at_start',moment(a.since)]);if(a.until)q.push(['created_at_end',moment(a.until)]);if(a.modified_since)q.push(['modified_at_start',moment(a.modified_since)]);
   return out('ShipStation shipments',(await pages(c,'shipments','shipments',q,a.count||1000)).map(v=>{const to:Obj=v.ship_to&&typeof v.ship_to==='object'?v.ship_to:{},w:Obj=v.total_weight&&typeof v.total_weight==='object'?v.total_weight:{};
    return {id:String(v.shipment_id),number:txt(v.shipment_number),external_id:txt(v.external_shipment_id),status:txt(v.shipment_status),store_id:txt(v.store_id),order_source:txt(v.order_source_code),carrier_id:txt(v.carrier_id),service_code:txt(v.service_code),created_at:txt(v.created_at),modified_at:txt(v.modified_at),ship_by:txt(v.ship_by_date),ship_date:txt(v.ship_date),
     amount_paid:amount(v.amount_paid),shipping_paid:amount(v.shipping_paid),tax_paid:amount(v.tax_paid),currency:unit(v.amount_paid),weight:num(w.value),weight_unit:txt(w.unit)||txt(w.units),items:Array.isArray(v.items)?v.items.length:null,tags:(Array.isArray(v.tags)?v.tags:[]).map((t:Obj)=>t?.name).filter(Boolean).join(', ')||null,
     to_name:txt(to.name),to_city:txt(to.city_locality),to_state:txt(to.state_province),to_postal_code:txt(to.postal_code),to_country:txt(to.country_code),is_return:flag(v.is_return)};}));}),
 tool('labels','Shipping labels bought, the most recently made: the order (shipment) it is for, status, carrier and service, what it cost with insurance, the tracking number and where the parcel stands, whether a return or voided, and when made and shipped.',
  {status:opt(oneOf(['processing','completed','error','voided'],'Only labels in this status.')),since:SINCE,until:UNTIL,count:COUNT},
  async(a,c)=>{const q:[string,string][]=[['sort_by','created_at'],['sort_dir','desc']];if(a.status)q.push(['label_status',a.status]);if(a.since)q.push(['created_at_start',moment(a.since)]);if(a.until)q.push(['created_at_end',moment(a.until)]);
   return out('ShipStation labels',(await pages(c,'labels','labels',q,a.count||1000)).map(v=>({id:String(v.label_id),shipment_id:txt(v.shipment_id),status:txt(v.status),carrier:txt(v.carrier_code),service_code:txt(v.service_code),package_code:txt(v.package_code),cost:amount(v.shipment_cost),insurance_cost:amount(v.insurance_cost),currency:unit(v.shipment_cost),
    tracking_number:txt(v.tracking_number),tracking_status:txt(v.tracking_status),tracking_url:txt(v.tracking_url),is_return:flag(v.is_return_label),international:flag(v.is_international),voided:flag(v.voided),voided_at:txt(v.voided_at),ship_date:txt(v.ship_date),created_at:txt(v.created_at)})));}),
]};
})();
