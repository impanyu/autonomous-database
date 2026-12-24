import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Mollie, studied 2026-12-23 from docs.mollie.com/reference: list-payments, get-payment, list-all-refunds,
// list-customers, list-all-subscriptions, list-settlements, pagination, authentication, handling-errors. Not read: the
// page on rate limiting (only that it is there: so many requests a second for each merchant, HTTP 429 with
// Retry-After), the described fields of a payment's details (they were read off the examples of list-payments: card,
// iDEAL, bank transfer and direct debit; those of PayPal and the other methods were not seen). There was no account
// to ask, so it was never asked live. A merchant's own Mollie profile, asked at https://api.mollie.com/v2 with an API
// key of that profile (live_… or test_…) sent as a Bearer token. A list answers {count, _embedded:{<things>:[…]},
// _links:{next:{href}}}: 250 at most (limit), the next page is from=<the id in _links.next>. No list filters by date
// or status: payments, refunds and customers come newest first and are read down to `since`; subscriptions say no
// order and are read through. Money is {value:"10.00", currency:"EUR"}: text in major units.
// Settlements are left out: their list is open to an organisation's access token or OAuth (settlements.read) only,
// not to a profile's API key.
export const mollie:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='MOLLIE_API_KEY',BASE='https://api.mollie.com/v2/',PAGE=250,DAY=86_400_000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const when=(v:unknown):string|null=>{if(!v)return null;const t=Date.parse(String(v));return Number.isNaN(t)?null:new Date(t).toISOString();};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;
const at=(s:string,end:boolean):number=>{const day=s.length===10;const t=Date.parse(day?s+'T00:00:00Z':/(Z|[+-]\d{2}:\d{2})$/.test(s)?s:s+'Z');
 if(Number.isNaN(t))throw Error('"'+s+'" is not a date: give 2026-01-31 or 2026-01-31T12:00:00Z.');return t+(day&&end?DAY-1000:0);};
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Mollie is asked with a merchant\'s own key: ask through a connection (connection.connect({source: "mollie", secret: "<API key>"})).');
 if(/^access_/.test(key))throw Error('The key of this connection is an organisation\'s access token (access_…): Mollie is read here with the API key of a profile (live_… or test_…, Dashboard > Developers > API keys). Its user connects again with that.');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Mollie did not accept the key of this connection (HTTP 401): it is wrong or was reset. Its user connects again with a current key (Dashboard > Developers > API keys).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===404)throw Error('Mollie has no '+what+' that this key reaches (HTTP 404).');
  if(e.status===429)throw Error('Mollie is asked too fast (HTTP 429). '+e.message);
  throw e;}
}
// keep: false leaves a row out, 'stop' ends the reading (the rows are newest first and the rest are older than asked for).
async function list(c:ToolCtx,path:string,name:string,want:number,what:string,keep?:(x:Obj)=>boolean|'stop'):Promise<Obj[]>{
 const rows:Obj[]=[];let from='',done=false;
 for(let i=0;i<400&&rows.length<want&&!done;i++){
  const p=new URLSearchParams({limit:String(keep?PAGE:Math.min(PAGE,want-rows.length))});if(from)p.set('from',from);
  const r=await ask(c,path+'?'+p,what),got:Obj[]=Array.isArray(r?._embedded?.[name])?r._embedded[name]:[];
  for(const x of got){const k=keep?keep(x):true;if(k==='stop'){done=true;break;}if(k)rows.push(x);}
  // the id to go on from is read out of the next link and asked for at Mollie's own host: an address in an answer is never followed
  let next='';try{next=new URL(String(r?._links?.next?.href||'')).searchParams.get('from')||'';}catch{/* no next */}
  if(!next||next===from||!got.length)break;from=next;}
 return rows.slice(0,want);
}
// Rows made within since…until and passing `also`; sorted: the list is newest first, so reading ends at the first row older than since.
const within=(a:Obj,sorted:boolean,also?:(x:Obj)=>boolean)=>{const lo=a.since?at(a.since,false):null,hi=a.until?at(a.until,true):null;
 return lo===null&&hi===null&&!also?undefined:(x:Obj):boolean|'stop'=>{const t=Date.parse(String(x.createdAt||''));
  if(!Number.isNaN(t)){if(lo!==null&&t<lo)return sorted?'stop':false;if(hi!==null&&t>hi)return false;}return also?also(x):true;};};
const since=opt(str('Only those made on or after this day or moment (UTC), "2026-11-01".',30,DATE)),until=opt(str('Only those made on or before this day or moment (UTC); a day covers the whole day.',30,DATE));
const customer=opt(str('Only those of this customer (cst_…).',80,/^cst_[A-Za-z0-9]+$/));
const count=(by:string)=>opt(int('How many (default 500, up to 50,000). '+by,1,50000));
// "1 month", "3 months", "14 days": the unit and how many of it
const every=(v:unknown):{unit:string|null;n:number|null}=>{const m=/^(\d+)\s+(day|week|month)s?$/.exec(String(v||'').trim());return m?{unit:m[2],n:Number(m[1])}:{unit:null,n:null};};
const out=(title:string,rows:Obj[])=>({title,source:'Mollie API v2 (the connected profile)',rows});
return {id:'mollie',name:'Mollie',description:'A merchant\'s own Mollie profile, read-only: its payments (how much, by which method, whether paid, what was refunded), its refunds, its customers and its subscriptions, asked with an API key of that profile through a connection.',available:env=>!!env(KEY),tools:[
 tool('payments','Payments, newest first: the amount, the status, the method paid with, what it was for, the customer, when it was made and paid, what was refunded and charged back, and for a card its brand, last four digits and country.',
  {since,until,status:opt(oneOf(['open','pending','authorized','paid','canceled','expired','failed'],'Only payments in this status.')),method:opt(str('Only payments by this method: ideal, creditcard, paypal, directdebit, banktransfer, bancontact …',40,/^[a-z0-9]+$/)),customer,count:count('Each 250 payments read is one request; a status, method or customer is looked for among them.')},
  async(a,c)=>out('Mollie payments',(await list(c,'payments','payments',a.count||500,'payments',within(a,true,a.status||a.method||a.customer?x=>(!a.status||x.status===a.status)&&(!a.method||x.method===a.method)&&(!a.customer||x.customerId===a.customer):undefined))).map(x=>{const d:Obj=x.details&&typeof x.details==='object'?x.details:{};
   return {id:String(x.id),status:txt(x.status),amount:num(x.amount?.value),currency:txt(x.amount?.currency),amount_refunded:num(x.amountRefunded?.value),amount_remaining:num(x.amountRemaining?.value),amount_captured:num(x.amountCaptured?.value),amount_charged_back:num(x.amountChargedBack?.value),
    settlement_amount:num(x.settlementAmount?.value),settlement_currency:txt(x.settlementAmount?.currency),description:txt(x.description),method:txt(x.method),sequence_type:txt(x.sequenceType),customer_id:txt(x.customerId),subscription_id:txt(x.subscriptionId),mandate_id:txt(x.mandateId),order_id:txt(x.orderId),settlement_id:txt(x.settlementId),profile_id:txt(x.profileId),
    country:txt(x.countryCode),locale:txt(x.locale),payer_name:txt(d.cardHolder)||txt(d.consumerName),card_brand:txt(d.cardLabel),card_last4:txt(d.cardNumber),card_country:txt(d.cardCountryCode),failure_code:txt(d.failureReason)||txt(d.bankReasonCode),failure_message:txt(d.failureMessage)||txt(d.bankReason),mode:txt(x.mode),
    created_at:when(x.createdAt),paid_at:when(x.paidAt),authorized_at:when(x.authorizedAt),canceled_at:when(x.canceledAt),expired_at:when(x.expiredAt),failed_at:when(x.failedAt)};}))),
 tool('refunds','Refunds, newest first: of which payment, how much, where it stands, what it was for, and when it was made.',
  {since,until,status:opt(oneOf(['queued','pending','processing','refunded','failed','canceled'],'Only refunds in this status.')),payment:opt(str('Only the refunds of this payment (tr_…).',80,/^tr_[A-Za-z0-9]+$/)),count:count('Each 250 refunds read is one request.')},
  async(a,c)=>out('Mollie refunds',(await list(c,'refunds','refunds',a.count||500,'refunds',within(a,true,a.status||a.payment?x=>(!a.status||x.status===a.status)&&(!a.payment||x.paymentId===a.payment):undefined))).map(x=>({id:String(x.id),payment_id:txt(x.paymentId),status:txt(x.status),amount:num(x.amount?.value),currency:txt(x.amount?.currency),
   settlement_amount:num(x.settlementAmount?.value),settlement_currency:txt(x.settlementAmount?.currency),description:txt(x.description),settlement_id:txt(x.settlementId),mode:txt(x.mode),created_at:when(x.createdAt)})))),
 tool('customers','Customers stored on the profile, newest first: name, email, language, when made.',
  {since,until,email:opt(str('Only the customers with this email.',320)),count:count('Each 250 customers read is one request.')},
  async(a,c)=>{const mail=a.email?String(a.email).trim().toLowerCase():'';
   return out('Mollie customers',(await list(c,'customers','customers',a.count||500,'customers',within(a,true,mail?x=>String(x.email||'').toLowerCase()===mail:undefined))).map(x=>({id:String(x.id),name:txt(x.name),email:txt(x.email),locale:txt(x.locale),mode:txt(x.mode),created_at:when(x.createdAt)})));}),
 tool('subscriptions','Subscriptions of every customer of the profile: who, what for, how much each time and what that comes to in a month, how often, the status, when it started, is charged next and was canceled.',
  {status:opt(oneOf(['pending','active','canceled','suspended','completed'],'Only subscriptions in this status.')),customer,since,until,count:count('Each 250 subscriptions read is one request.')},
  async(a,c)=>out('Mollie subscriptions',(await list(c,'subscriptions','subscriptions',a.count||500,'subscriptions',within(a,false,a.status||a.customer?x=>(!a.status||x.status===a.status)&&(!a.customer||x.customerId===a.customer):undefined))).map(x=>{const e=every(x.interval),amount=num(x.amount?.value),per=e.unit?({day:365/12,week:52/12,month:1} as Record<string,number>)[e.unit]:0;
   return {id:String(x.id),status:txt(x.status),customer_id:txt(x.customerId),plan:txt(x.description),amount,monthly_amount:amount!==null&&per&&e.n?Math.round(amount*per/e.n*100)/100:null,currency:txt(x.amount?.currency),interval:e.unit,interval_count:e.n,times:num(x.times),times_remaining:num(x.timesRemaining),method:txt(x.method),mandate_id:txt(x.mandateId),
    started_at:txt(x.startDate),next_billing_at:txt(x.nextPaymentDate),created_at:when(x.createdAt),canceled_at:when(x.canceledAt),ended_at:x.status==='canceled'?when(x.canceledAt):null,mode:txt(x.mode)};}))),
]};
})();
