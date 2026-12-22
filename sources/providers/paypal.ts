import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// PayPal, studied 2026-12-21 from developer.paypal.com (no account: never asked live). A user's own business
// account, asked with the client id and secret of a REST app of theirs: the two are exchanged for an access token
// (POST /v1/oauth2/token with HTTP Basic auth and grant_type=client_credentials), and the token goes as a Bearer
// token. The account's movements are GET /v1/reporting/transactions?start_date=…&end_date=…, 31 days at most in one
// question, pages by number (page_size 500 at most, page=1… up to total_pages). Longer spans are asked month by
// month, the latest first. Amounts are text in major units ("465.00"), money out negative. A movement shows up to
// three hours after it happened, and the list goes back three years.
export const paypal:ProviderDef=(()=>{
const {str,int,bool,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='PAYPAL_API_KEY',HOST='https://api-m.paypal.com',DAY=86_400_000,SPAN=30*DAY;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
// PayPal writes an offset as +0000; a moment is given here as ISO 8601 in UTC.
const when=(v:unknown):string|null=>{if(!v)return null;const t=Date.parse(String(v).replace(/([+-]\d{2})(\d{2})$/,'$1:$2'));return Number.isNaN(t)?String(v):new Date(t).toISOString();};
const stamp=(t:number)=>new Date(t).toISOString().replace(/\.\d{3}Z$/,'Z');
const STATUS:Record<string,string>={D:'denied',P:'pending',S:'succeeded',V:'reversed'};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;
const at=(s:string,end:boolean):number=>{const day=s.length===10;const t=Date.parse(day?s+'T00:00:00Z':/(Z|[+-]\d{2}:\d{2})$/.test(s)?s:s+'Z');
 if(Number.isNaN(t))throw Error('"'+s+'" is not a date: give 2026-01-31 or 2026-01-31T12:00:00Z.');return t+(day&&end?DAY-1000:0);};
// A token for the account of the connection, good for some hours: asked for at each run.
async function open(c:ToolCtx):Promise<Record<string,string>>{
 const secret=c.env(KEY);
 if(!secret)throw Error('PayPal is asked with a user\'s own key: ask through a connection (connection.connect({source: "paypal", secret: "<client id>:<client secret>"})).');
 if(!/^[^:\s]+:[^:\s]+$/.test(secret))throw Error('The key of this connection is not "<client id>:<client secret>": its user connects again with both, joined by a colon.');
 const door=(await import('../door')).door();
 if(!door)throw Error('PayPal gives a token only to a question sent as a body: its code runs through a platform\'s door.');
 const r=await door.post(HOST+'/v1/oauth2/token','grant_type=client_credentials',{headers:{Authorization:'Basic '+Buffer.from(secret,'utf8').toString('base64'),'Content-Type':'application/x-www-form-urlencoded'}}).catch((e:unknown)=>{
  throw Error('PayPal gave no token for the app of this connection'+(e instanceof PublicHttpError?' (HTTP '+e.status+')':'')+': the client id and secret must be the live ones of a REST app of the account, not the sandbox ones.');}) as Obj;
 const token=String(r?.access_token||'');if(!token)throw Error('PayPal gave no token for the app of this connection.');
 return {Authorization:'Bearer '+token};
}
const out=(title:string,rows:Obj[])=>({title,source:'PayPal Transaction Search API v1 (the connected account)',rows});
return {id:'paypal',name:'PayPal',description:'A user\'s own PayPal business account, read-only: the movements of the account — payments received and sent, refunds, fees, withdrawals — asked with the client id and secret of that account\'s REST app through a connection.',available:env=>!!env(KEY),tools:[
 tool('transactions','Movements of the account, the latest month first: payments received and sent, refunds, fees, withdrawals, each with its amount, fee, state and the other party.',
  {from:opt(str('From this day or moment (UTC), e.g. "2026-01-01". Default: `days` before `to`.',30,DATE)),to:opt(str('To this day or moment (UTC); a day covers the whole day. Default: now.',30,DATE)),days:opt(int('Without from: how many days back (default 31, up to 1,095).',1,1095)),
   received:opt(bool('true: only payments received (money in, of the payment kinds).')),status:opt(oneOf(['succeeded','pending','denied','reversed'],'Only movements in this state.')),count:opt(int('How many (default 500, up to 50,000).',1,50000))},
  async(a,c)=>{
   const end=a.to?at(a.to,true):Date.now(),start=a.from?at(a.from,false):end-(a.days||31)*DAY;
   if(start>=end)throw Error('from is after to.');
   if(end-start>1096*DAY)throw Error('PayPal lists the last three years only: ask for a shorter span.');
   const headers=await open(c),want=a.count||500,rows:Obj[]=[];
   const code=a.status?Object.entries(STATUS).find(([,w])=>w===a.status)![0]:'';
   // 31 days at most in one question: the span is walked back from its end, 30 days at a time
   for(let hi=end;hi>start&&rows.length<want;hi-=SPAN){const lo=Math.max(start,hi-SPAN+1000);
    for(let page=1;rows.length<want;page++){
     const p=new URLSearchParams({start_date:stamp(lo),end_date:stamp(hi),fields:'transaction_info,payer_info',page_size:'500',page:String(page)});if(code)p.set('transaction_status',code);
     // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
     const r=await c.http.json(HOST+'/v1/reporting/transactions?'+p,{headers,noCache:true}).catch((e:unknown)=>{
      if(e instanceof PublicHttpError&&e.status===401)throw Error('PayPal did not accept the token it gave for this connection (HTTP 401). Its user connects again.');
      if(e instanceof PublicHttpError&&e.status===403)throw Error('The app of this connection may not list transactions (HTTP 403): "Transaction search" must be ticked among the app\'s features at developer.paypal.com. '+e.message);
      throw e;}) as Obj;
     const got:Obj[]=Array.isArray(r?.transaction_details)?r.transaction_details:[];
     for(const x of got){const t:Obj=x.transaction_info||{},u:Obj=x.payer_info||{},n:Obj=u.payer_name||{},amount=num(t.transaction_amount?.value),event=txt(t.transaction_event_code);
      // payments received: money in, of the event codes T00… (payments received and sent)
      if(a.received&&!((amount||0)>0&&String(event||'').startsWith('T00')))continue;
      rows.push({id:txt(t.transaction_id),made_at:when(t.transaction_initiation_date),updated_at:when(t.transaction_updated_date),event_code:event,amount,fee:num(t.fee_amount?.value),currency:txt(t.transaction_amount?.currency_code),status:STATUS[String(t.transaction_status)]||txt(t.transaction_status),
       subject:txt(t.transaction_subject),note:txt(t.transaction_note),invoice_id:txt(t.invoice_id),custom_field:txt(t.custom_field),reference_id:txt(t.paypal_reference_id),payer_id:txt(u.account_id),payer_email:txt(u.email_address),
       payer_name:txt(n.alternate_full_name||n.full_name)||[n.given_name,n.surname].filter(Boolean).join(' ')||null,country:txt(u.country_code),paid_by:txt(t.payment_method_type||t.instrument_type),balance:num(t.ending_balance?.value)});}
     if(!got.length||page>=(Number(r?.total_pages)||1))break;}}
   return out('PayPal transactions',rows.slice(0,want));}),
]};
})();
