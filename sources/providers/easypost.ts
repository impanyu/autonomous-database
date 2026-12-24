import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// EasyPost (shipping), studied 2026-12-23 from its documentation (docs.easypost.com, read as the pages' markdown and
// rendered text): docs/authentication (HTTP Basic: the API key as the name, no password; test and production keys,
// made on the dashboard's API Keys page), docs/pagination (the newest first; page_size up to 100; before_id — the
// id of the last one received — while has_more is true; start_datetime and end_datetime, which left out mean the
// last month), guides/rate-limiting-guide (five requests a second on lists; 429), docs/shipments and docs/trackers
// with their list examples and the tables of rates, parcels, fees and tracking statuses. There was no account to
// ask, so it was never asked live. A shipper's own EasyPost, asked at https://api.easypost.com/v2. Rates and fees
// come as text and are made numbers; a parcel's weight is in ounces. The address of a label's file is not read: it
// lets whoever holds it print the label. Not written in the pages read: whether a span longer than a month is
// taken when both ends are given. Only GET requests are made.
export const easypost:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='EASYPOST_API_KEY',BASE='https://api.easypost.com/v2/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v===''||typeof v==='boolean'||typeof v==='object')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('EasyPost is asked with a shipper\'s own key: ask through a connection (connection.connect({source: "easypost", secret: "<API key>"})).');
 // noCache: the answer is this shipper's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Basic '+Buffer.from(key+':','utf8').toString('base64'),Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('EasyPost did not accept the key of this connection (HTTP 401): it is wrong or was deleted. Its user connects again with a current API key (the dashboard\'s API Keys page); a test key reads test data only.');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===422)throw Error('EasyPost did not take the question about '+what+' (HTTP 422): perhaps the span from since to until is more than it gives at once. '+e.message);
  if(e.status===429)throw Error('EasyPost is asked too fast (HTTP 429): lists are allowed five requests a second. '+e.message);
  throw e;}
}
// page_size, and before_id — the last id received — while has_more is true
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number):Promise<Obj[]>{
 const rows:Obj[]=[];let before='';
 for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams(q);p.set('page_size',String(PAGE));if(before)p.set('before_id',before);
  const r=await ask(c,path+'?'+p,path),got:unknown=r?.[path];if(!Array.isArray(got))throw Error('EasyPost did not answer with a list of '+path+'.');
  rows.push(...got as Obj[]);const last=txt((got as Obj[])[got.length-1]?.id);if(r.has_more!==true||!last||last===before)break;before=last;}
 return rows.slice(0,want);
}
const span=(a:Obj):[string,string][]=>{const q:[string,string][]=[];if(a.since)q.push(['start_datetime',moment(a.since)]);if(a.until)q.push(['end_datetime',moment(a.until)]);return q;};
const out=(title:string,rows:Obj[])=>({title,source:'EasyPost API (the connected account)',rows});
const SINCE=opt(str('Only those made after this day or moment (UTC), "2026-11-01". Left out: a month before until, or the last month.',20,DATE)),UNTIL=opt(str('Only those made before this day or moment (UTC). Left out: a month after since, or now.',20,DATE));
const COUNT=opt(int('How many (default 500, up to 50,000). Each 100 are one request.',1,50000));
return {id:'easypost',name:'EasyPost',description:'A shipper\'s own EasyPost, read-only: the shipments bought — carrier, service, what the postage cost, the tracking code, where it goes and where the parcel stands — and its trackers with status and expected delivery, asked with an API key of the account through a connection.',available:env=>!!env(KEY),tools:[
 tool('shipments','Shipments, the newest first — those whose postage was bought, unless said otherwise: carrier and service, what the postage and the fees cost, the tracking code and where the parcel stands, whether a return or refunded, weight, and where it goes from and to.',
  {since:SINCE,until:UNTIL,purchased:opt(bool('false: shipments not bought too (rated only). Left out: bought ones only.')),count:COUNT},
  async(a,c)=>{const q=span(a);if(a.purchased===false)q.push(['purchased','false']);
   return out('EasyPost shipments',(await pages(c,'shipments',q,a.count||500)).map(v=>{const rate:Obj=v.selected_rate&&typeof v.selected_rate==='object'?v.selected_rate:{},to:Obj=v.to_address&&typeof v.to_address==='object'?v.to_address:{},from:Obj=v.from_address&&typeof v.from_address==='object'?v.from_address:{},fees:Obj[]=Array.isArray(v.fees)?v.fees:[];
    return {id:String(v.id),mode:txt(v.mode),status:txt(v.tracker?.status)||txt(v.status),tracking_code:txt(v.tracking_code),reference:txt(v.reference),carrier:txt(rate.carrier),service:txt(rate.service),rate:num(rate.rate),currency:txt(rate.currency),delivery_days:num(rate.delivery_days),fees:Array.isArray(v.fees)?Math.round(fees.reduce((n,f)=>n+(num(f?.amount)||0),0)*100000)/100000:null,
     insurance:num(v.insurance),is_return:flag(v.is_return),refund_status:txt(v.refund_status),weight_oz:num(v.parcel?.weight),usps_zone:num(v.usps_zone),from_city:txt(from.city),from_state:txt(from.state),from_country:txt(from.country),to_name:txt(to.name),to_city:txt(to.city),to_state:txt(to.state),to_zip:txt(to.zip),to_country:txt(to.country),
     tracking_url:txt(v.tracker?.public_url),created_at:txt(v.created_at),updated_at:txt(v.updated_at)};}));}),
 tool('trackers','Trackers, the newest first: the tracking code, carrier and service, where the parcel stands and in what detail, who signed, when delivery is expected, from where to where, and how many scans it has.',
  {since:SINCE,until:UNTIL,carrier:opt(str('Only trackers of this carrier, as EasyPost names it: "USPS".',60,/^[A-Za-z0-9 _.-]+$/)),count:COUNT},
  async(a,c)=>{const q=span(a);if(a.carrier)q.push(['carrier',a.carrier]);
   return out('EasyPost trackers',(await pages(c,'trackers',q,a.count||500)).map(v=>{const d:Obj=v.carrier_detail&&typeof v.carrier_detail==='object'?v.carrier_detail:{};
    return {id:String(v.id),mode:txt(v.mode),tracking_code:txt(v.tracking_code),status:txt(v.status),status_detail:txt(v.status_detail),carrier:txt(v.carrier),service:txt(d.service),signed_by:txt(v.signed_by),weight_oz:num(v.weight),est_delivery_date:txt(v.est_delivery_date),shipment_id:txt(v.shipment_id),origin:txt(d.origin_location),destination:txt(d.destination_location),
     scans:Array.isArray(v.tracking_details)?v.tracking_details.length:null,url:txt(v.public_url),created_at:txt(v.created_at),updated_at:txt(v.updated_at)};}));}),
]};
})();
