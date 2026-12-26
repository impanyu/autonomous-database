import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Loyverse (point of sale), studied 2026-12-25 from its API reference (developer.loyverse.com/docs, read as the
// OpenAPI file the page itself loads, API-Reference__v1.0.yaml): https://api.loyverse.com/v1.0; a personal access
// token made in the back office (Integrations > Access tokens), sent as Authorization: Bearer — it "gives unlimited
// access to the targeted account"; pagination (limit — default 50, most 250 — and cursor: the answer carries a
// cursor while more remains); "300 requests per 300 sec per account", then 429; all dates in UTC; the error codes
// (400, 401, 402 "The subscription of account has lapsed", 403, 404, 429); and GET /receipts, /items, /customers
// and /stores with the schemas Receipt, Item with its variants, Customer and Store. There was no account to ask, so
// it was never asked live. A shop's own sales. Not written in the file: the currency of amounts (the account's own;
// none is named) and whether stores come in pages (the list has no cursor and is read whole). Only GET requests
// are made.
export const loyverse:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='LOYVERSE_ACCESS_TOKEN',BASE='https://api.loyverse.com/v1.0/',PAGE=250;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/,ID=/^[A-Za-z0-9-]{1,64}$/;
const iso=(d:string):string=>d.length===10?d+'T00:00:00.000Z':d.replace(/Z$/,'.000Z');
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Loyverse is asked with a shop\'s own key: ask through a connection (connection.connect({source: "loyverse", secret: "<personal access token>"})).');
 // noCache: the answer is this shop's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Loyverse did not accept the token of this connection (HTTP 401): it is wrong or was deleted. Its user connects again with a current access token (back office > Integrations > Access tokens).');
  if(e.status===402)throw Error('Loyverse refuses '+what+' (HTTP 402): the account\'s subscription has lapsed.');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===400)throw Error('Loyverse did not take the question about '+what+' (HTTP 400): a span whose end is before its start, or a value it does not know. '+e.message);
  if(e.status===429)throw Error('Loyverse is asked too fast (HTTP 429): 300 requests in 300 seconds for an account. '+e.message);
  throw e;}
}
// limit and cursor, while the answer carries a cursor
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number):Promise<Obj[]>{
 const rows:Obj[]=[];let cursor='';
 for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams(q);p.set('limit',String(PAGE));if(cursor)p.set('cursor',cursor);
  const r=await ask(c,path+'?'+p,path);if(!Array.isArray(r?.[path]))throw Error('Loyverse did not answer with a list of '+path+'.');
  rows.push(...r[path] as Obj[]);const next=txt(r.cursor);if(!next||next===cursor||!r[path].length)break;cursor=next;}
 return rows.slice(0,want);
}
const span=(a:Obj):[string,string][]=>{const q:[string,string][]=[];if(a.since)q.push(['created_at_min',iso(a.since)]);if(a.until)q.push(['created_at_max',iso(a.until)]);if(a.updated_since)q.push(['updated_at_min',iso(a.updated_since)]);return q;};
const out=(title:string,rows:Obj[])=>({title,source:'Loyverse API (the connected account)',rows});
const SINCE=opt(str('Only those made after this day or moment (UTC), "2026-12-01".',20,DATE)),UNTIL=opt(str('Only those made before this day or moment (UTC).',20,DATE)),UPDATED=opt(str('Only those changed after this day or moment (UTC).',20,DATE));
const COUNT=opt(int('How many (default 1,000, up to 100,000). Each 250 are one request, and an account is allowed one a second.',1,100000));
return {id:'loyverse',name:'Loyverse',description:'A shop\'s own Loyverse point of sale, read-only: its receipts — each sale or refund with its total, tax, discount, tip, how it was paid, at which store and by which employee — its items with price and cost, its customers with visits and spend, and its stores, asked with a personal access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('receipts','Receipts, the newest first: number, whether a sale or a refund (and of which receipt), the date of the sale, total, tax, discount, tip and surcharge, how many lines and items, how it was paid, the store, employee, customer and device, and loyalty points.',
  {store:opt(str('Only receipts of this store, by its id (stores lists them).',64,ID)),since:SINCE,until:UNTIL,updated_since:UPDATED,count:COUNT},
  async(a,c)=>{const q=span(a);if(a.store)q.push(['store_id',a.store]);
   return out('Loyverse receipts',(await pages(c,'receipts',q,a.count||1000)).map(v=>{const lines:Obj[]|null=Array.isArray(v.line_items)?v.line_items:null,pay:Obj[]=Array.isArray(v.payments)?v.payments:[];
    return {receipt_number:String(v.receipt_number),receipt_type:txt(v.receipt_type),refund_for:txt(v.refund_for),order:txt(v.order),source:txt(v.source),note:txt(v.note),receipt_date:txt(v.receipt_date),total_money:num(v.total_money),total_tax:num(v.total_tax),total_discount:num(v.total_discount),tip:num(v.tip),surcharge:num(v.surcharge),
     lines:lines?lines.length:null,items:lines?Math.round(lines.reduce((s,l)=>s+(num(l?.quantity)||0),0)*1000)/1000:null,payments:[...new Set(pay.map(p=>txt(p?.name)).filter(Boolean))].join(', ')||null,dining_option:txt(v.dining_option),store_id:txt(v.store_id),employee_id:txt(v.employee_id),customer_id:txt(v.customer_id),pos_device_id:txt(v.pos_device_id),
     points_earned:num(v.points_earned),points_deducted:num(v.points_deducted),points_balance:num(v.points_balance),created_at:txt(v.created_at),updated_at:txt(v.updated_at),cancelled_at:txt(v.cancelled_at)};}));}),
 tool('items','The items sold, the newest first: name, category, whether stock is tracked, sold by weight or made of other items, how many variants, and the first variant\'s SKU, barcode, price and cost.',{since:SINCE,until:UNTIL,updated_since:UPDATED,count:COUNT},
  async(a,c)=>out('Loyverse items',(await pages(c,'items',span(a),a.count||1000)).map(v=>{const vs:Obj[]=Array.isArray(v.variants)?v.variants:[],f:Obj=vs[0]&&typeof vs[0]==='object'?vs[0]:{};
   return {id:String(v.id),name:txt(v.item_name),handle:txt(v.handle),reference_id:txt(v.reference_id),category_id:txt(v.category_id),track_stock:flag(v.track_stock),sold_by_weight:flag(v.sold_by_weight),is_composite:flag(v.is_composite),variants:vs.length,sku:txt(f.sku),barcode:txt(f.barcode),price:num(f.default_price),pricing_type:txt(f.default_pricing_type),cost:num(f.cost),
    created_at:txt(v.created_at),updated_at:txt(v.updated_at)};}))),
 tool('customers','Customers, the newest first: name, contact, place, the shop\'s own code and note, first and last visit, how many visits, how much spent, and the points balance.',{since:SINCE,until:UNTIL,updated_since:UPDATED,count:COUNT},
  async(a,c)=>out('Loyverse customers',(await pages(c,'customers',span(a),a.count||1000)).map(v=>({id:String(v.id),name:txt(v.name),email:txt(v.email),phone_number:txt(v.phone_number),city:txt(v.city),region:txt(v.region),postal_code:txt(v.postal_code),country_code:txt(v.country_code),customer_code:txt(v.customer_code),note:txt(v.note),
   first_visit:txt(v.first_visit),last_visit:txt(v.last_visit),total_visits:num(v.total_visits),total_spent:num(v.total_spent),total_points:num(v.total_points),created_at:txt(v.created_at),updated_at:txt(v.updated_at)})))),
 tool('stores','The stores of the account: name, address, phone and description.',{},
  async(_a,c)=>{const r=await ask(c,'stores','stores');if(!Array.isArray(r?.stores))throw Error('Loyverse did not answer with a list of stores.');
   return out('Loyverse stores',(r.stores as Obj[]).map(v=>({id:String(v.id),name:txt(v.name),address:txt(v.address),city:txt(v.city),state:txt(v.state),postal_code:txt(v.postal_code),country:txt(v.country),phone_number:txt(v.phone_number),description:txt(v.description),created_at:txt(v.created_at),updated_at:txt(v.updated_at)})));}),
]};
})();
