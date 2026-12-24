import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Twilio, studied 2026-12-23 from the documentation only (www.twilio.com/docs: usage/requests-to-twilio,
// usage/twilios-response, messaging/api/message-resource, voice/api/call-resource, usage/api/usage-record;
// usage/api itself is an overview that names none of this). Not read: the help article on how many requests are
// answered at a time, what a 403 means (the page of answers does not name it), the order lists come in, and the sign
// of a price (the sample of a message shows it negative). There was no account to ask, so it was never asked live.
// A user's own account, asked at https://api.twilio.com/2010-04-01/Accounts/<Account SID>/… with HTTP Basic auth:
// the Account SID with its auth token, or the SID of an API key with that key's secret — the address names the
// Account SID either way. A list answers {messages|calls|usage_records:[…], next_page_uri}: 1,000 a page at most
// (PageSize, 50 unless asked), the next page is the address next_page_uri gives, taken as it is. Dates come as
// RFC 2822 in GMT and are given here as ISO; counts, durations and prices come as text and are given as numbers.
export const twilio:ProviderDef=(()=>{
const {str,int,bool,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='TWILIO_API_KEY',HOST='https://api.twilio.com',PAGE=1000,SID=/^AC[0-9a-fA-F]{32}$/;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const iso=(v:unknown):string|null=>{const n=v?Date.parse(String(v)):NaN;return Number.isFinite(n)?new Date(n).toISOString():null;};
// what was charged, without its sign, and the currency in capitals: a message's comes as "-0.00750" and "usd"
const cost=(v:unknown):number|null=>{const n=num(v);return n===null?null:Math.abs(n);};
const money=(v:unknown):string|null=>txt(v)?.toUpperCase()||null;
const DAY=/^\d{4}-\d{2}-\d{2}$/,DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
type Account={sid:string;headers:Record<string,string>};
function open(c:ToolCtx):Account{
 const key=c.env(KEY);
 if(!key)throw Error('Twilio is asked with a user\'s own key: ask through a connection (connection.connect({source: "twilio", secret: "<Account SID>:<auth token>"}), or secret: "<API key SID>:<its secret>" with settings: {account: "<Account SID>"}).');
 const cut=key.indexOf(':'),name=key.slice(0,cut),secret=key.slice(cut+1);
 if(cut<1||!secret||/\s/.test(key))throw Error('The key of this connection is not "<SID>:<secret>": its user connects again with the Account SID and its auth token, or an API key\'s SID and its secret, joined by a colon.');
 const sid=String(c.settings?.account||'').trim()||(SID.test(name)?name:'');
 if(!SID.test(sid))throw Error('The connection does not say which account: settings {account: "<Account SID>"} (AC and 32 characters, on the first page of the Twilio Console) — needed when the key is an API key rather than the Account SID with its auth token.');
 return {sid,headers:{Authorization:'Basic '+Buffer.from(key,'utf8').toString('base64')}};
}
// One list, page after page: `at` is the name the answer keeps its objects under.
async function list(c:ToolCtx,path:string,at:string,want:number,filters:[string,unknown][],what:string):Promise<Obj[]>{
 const m=open(c),root='/2010-04-01/Accounts/'+m.sid+'/',p=new URLSearchParams(filters.filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>[k,String(v)] as [string,string]));p.set('PageSize',String(Math.min(PAGE,want)));
 const rows:Obj[]=[];let next=root+path+'?'+p;
 while(rows.length<want){
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(HOST+next,{headers:m.headers,noCache:true}).catch((e:unknown)=>{
   if(e instanceof PublicHttpError&&e.status===401)throw Error('Twilio did not accept the key of this connection (HTTP 401): the SID or its secret is wrong or was revoked, or the key is of another account than '+m.sid+'. Its user connects again with current ones (Twilio Console > Account > API keys & tokens).');
   if(e instanceof PublicHttpError&&e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403). '+e.message);
   if(e instanceof PublicHttpError&&e.status===404)throw Error('Twilio has no '+what+' for the account '+m.sid+' (HTTP 404): check the setting account, the Account SID the key belongs to.');
   if(e instanceof PublicHttpError&&e.status===429)throw Error('Twilio is asked too much at once (HTTP 429): the account has reached how many requests it is answered at a time. '+e.message);
   throw e;}) as Obj;
  const got:Obj[]=Array.isArray(r?.[at])?r[at]:[];rows.push(...got);
  next=String(r?.next_page_uri||'');if(!next||!got.length)break;
  if(!next.startsWith(root))throw Error('Twilio named a next page that is not of this account: it is not followed.');}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Twilio REST API 2010-04-01 (the connected account)',rows});
const span=(a:Obj)=>{if(a.since&&a.until&&a.until.slice(0,10)<a.since.slice(0,10))throw Error('until is on or after since.');};
// how a message went: the part of an address before its colon ("whatsapp:+33…"), else mms when it carries media, else sms
const channel=(m:Obj):string=>{const pre=/^([a-z]+):/i.exec(String(m.from||''))||/^([a-z]+):/i.exec(String(m.to||''));return pre?pre[1].toLowerCase():num(m.num_media)?'mms':'sms';};
const count=opt(int('How many (default 1,000, up to 100,000). Each 1,000 is one request.',1,100000));
const party=(what:string)=>opt(str(what,200,/^\S+$/));
return {id:'twilio',name:'Twilio',description:'A user\'s own Twilio account, read-only: the messages it sent and received (SMS, MMS, WhatsApp) — from, to, status, segments, price, error — its calls with their length and price, and what it used and was charged by category and day or month, asked with the account\'s own credentials through a connection.',available:env=>!!env(KEY),tools:[
 tool('messages','Messages the account sent and received (SMS, MMS, WhatsApp): from whom to whom, which way, how it ended, how many segments, what it cost, the error if it failed, and when it was sent. The text of a message is left out unless asked for.',
  {since:opt(str('Only messages sent on or after this day or moment (GMT), "2026-12-01".',20,DATE)),until:opt(str('Only messages sent on or before this day or moment (GMT).',20,DATE)),to:party('Only messages to this number or address, "+33612345678" or "whatsapp:+33612345678".'),from:party('Only messages from this number or address.'),
   body:opt(bool('true: the text of each message is given too. Left out or false: it is not.')),count},
  async(a,c)=>{span(a);return out('Twilio messages',(await list(c,'Messages.json','messages',a.count||1000,[['To',a.to],['From',a.from],['DateSent>',a.since],['DateSent<',a.until]],'messages')).map(m=>({id:txt(m.sid),from:txt(m.from),to:txt(m.to),direction:txt(m.direction),channel:channel(m),status:txt(m.status),segments:num(m.num_segments),media:num(m.num_media),
   price:cost(m.price),currency:money(m.price_unit),error_code:num(m.error_code),error_message:txt(m.error_message),messaging_service:txt(m.messaging_service_sid),body:a.body===true?txt(m.body):null,sent_at:iso(m.date_sent),created_at:iso(m.date_created),updated_at:iso(m.date_updated)})));}),
 tool('calls','Calls the account made and received: from whom to whom, which way, how it ended, how long it lasted, what it cost, and when it started and ended.',
  {since:opt(str('Only calls that started on or after this day or moment (UTC), "2026-12-01".',20,DATE)),until:opt(str('Only calls that started on or before this day or moment (UTC).',20,DATE)),to:party('Only calls to this number, SIP address or client.'),from:party('Only calls from this number, SIP address or client.'),
   status:opt(oneOf(['queued','ringing','in-progress','completed','busy','failed','no-answer','canceled'],'Only calls in this status.')),count},
  async(a,c)=>{span(a);return out('Twilio calls',(await list(c,'Calls.json','calls',a.count||1000,[['To',a.to],['From',a.from],['Status',a.status],['StartTime>',a.since],['StartTime<',a.until]],'calls')).map(k=>({id:txt(k.sid),from:txt(k.from),to:txt(k.to),direction:txt(k.direction),status:txt(k.status),seconds:num(k.duration),
   price:cost(k.price),currency:money(k.price_unit),answered_by:txt(k.answered_by),forwarded_from:txt(k.forwarded_from),parent_call:txt(k.parent_call_sid),started_at:iso(k.start_time),ended_at:iso(k.end_time),created_at:iso(k.date_created),updated_at:iso(k.date_updated)})));}),
 tool('usage','What the account used and was charged, a row for each category (sms, calls, phonenumbers, totalprice …) and each day, month or year, or for the whole span at once: how many, how much in which unit, and the price.',
  {by:opt(oneOf(['day','month','year','all'],'A row for each day (the default), month or year of the span; all: one row a category for the whole span.')),category:opt(str('Only this category, by Twilio\'s name for it: sms, sms-inbound, sms-outbound, mms, calls, calls-inbound, calls-outbound, phonenumbers, totalprice …',120,/^[a-z0-9-]+$/)),
   since:opt(str('From this day on (GMT), "2026-12-01".',10,DAY)),until:opt(str('Up to and with this day (GMT).',10,DAY)),count},
  async(a,c)=>{span(a);const sub={day:'/Daily',month:'/Monthly',year:'/Yearly',all:''}[String(a.by||'day')];
   return out('Twilio usage',(await list(c,'Usage/Records'+sub+'.json','usage_records',a.count||1000,[['Category',a.category],['StartDate',a.since],['EndDate',a.until]],'usage records')).map(u=>({category:txt(u.category),description:txt(u.description),start_date:txt(u.start_date),end_date:txt(u.end_date),count:num(u.count),count_unit:txt(u.count_unit),usage:num(u.usage),usage_unit:txt(u.usage_unit),
    price:num(u.price),currency:money(u.price_unit),as_of:iso(u.as_of)})));}),
]};
})();
