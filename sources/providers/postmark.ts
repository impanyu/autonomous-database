import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Postmark (transactional email), studied 2026-12-25 from its developer pages (postmarkapp.com/developer/api):
// overview (https://api.postmarkapp.com; the header X-Postmark-Server-Token for a server's own data, found under the
// server's API Tokens tab; 401, 422 with ErrorCode and Message, 429 "reduce the rate" with no figure, 500, 503),
// bounce-api (GET /bounces: count up to 500 and offset, both required, count + offset no more than 10,000; type,
// inactive, emailFilter, tag, messageID, fromdate, todate, messagestream; {TotalCount, Bounces}), messages-api (GET
// /messages/outbound: the same paging; recipient, fromemail, tag, status queued | sent | processed, subject,
// fromdate, todate, messagestream; {TotalCount, Messages}) and stats-api (GET /stats/outbound and /stats/outbound/
// sends: tag, fromdate, todate, messagestream). There was no account to ask, so it was never asked live. One
// Postmark server's own mail. Dates to filter by are read by Postmark in Eastern Time. Not written in the pages
// read: whether a recipient, tag or subject is matched whole or in part, and every status a message can show. A
// bounce's content and dump are never read, nor a message's body. Only GET requests are made.
export const postmark:ProviderDef=(()=>{
const {str,int,oneOf,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='POSTMARK_SERVER_TOKEN',BASE='https://api.postmarkapp.com/',PAGE=500,MOST=10000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?$/,WORD=/^[A-Za-z0-9_.-]{1,100}$/;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Postmark is asked with a server\'s own key: ask through a connection (connection.connect({source: "postmark", secret: "<server API token>"})).');
 // noCache: the answer is this server's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{'X-Postmark-Server-Token':key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Postmark did not accept the token of this connection (HTTP 401): it is wrong or was deleted, or is an account token, which does not read a server\'s mail. Its user connects again with the server\'s API token (the server > API Tokens).');
  if(e.status===422)throw Error('Postmark did not take the question about '+what+' (HTTP 422): a filter it does not know, a date not written "2026-12-01" or "2026-12-01T12:00:00", or a place past the 10,000 rows it lists. '+e.message);
  if(e.status===429)throw Error('Postmark is asked too fast (HTTP 429): it publishes no figure and asks that the rate be reduced. '+e.message);
  throw e;}
}
// count and offset, until a page is not full or TotalCount is reached; count + offset never past 10,000
async function pages(c:ToolCtx,path:string,q:[string,string][],list:string,want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let offset=0;offset<MOST&&rows.length<want;offset+=PAGE){const p=new URLSearchParams(q);p.set('count',String(PAGE));p.set('offset',String(offset));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.[list]))throw Error('Postmark did not answer with a list of '+what+'.');
  rows.push(...r[list] as Obj[]);const total=Number(r.TotalCount);if(r[list].length<PAGE||(Number.isFinite(total)&&rows.length>=total))break;}
 return rows.slice(0,want);
}
const span=(a:Obj,q:[string,string][])=>{if(a.since)q.push(['fromdate',a.since]);if(a.until)q.push(['todate',a.until]);if(a.tag)q.push(['tag',a.tag]);if(a.stream)q.push(['messagestream',a.stream]);return q;};
const out=(title:string,rows:Obj[])=>({title,source:'Postmark API (the connected server)',rows});
const SINCE=opt(str('From this day or moment, in Eastern Time as Postmark reads it: "2026-12-01" or "2026-12-01T12:00:00".',19,DATE)),UNTIL=opt(str('To this day or moment (Eastern Time), itself included.',19,DATE));
const TAG=opt(str('Only mail sent with this tag.',200)),STREAM=opt(str('Only this message stream, by its id: "outbound", "broadcast".',100,WORD));
const COUNT=opt(int('How many (default 500, up to 10,000 — Postmark lists no further; narrow with since and until). Each 500 are one request.',1,MOST));
return {id:'postmark',name:'Postmark',description:'One Postmark server\'s own mail, read-only: the messages it sent — to whom, subject, status — the addresses that bounced with the reason, and its sending figures — sent, bounced, spam complaints, opens, clicks — in all and day by day, asked with the server\'s API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('messages','Messages the server sent, as Postmark lists them: from, to, subject, tag, stream, status, when it was received for sending, and whether opens and links are tracked.',
  {recipient:opt(str('Only messages to this address.',320)),status:opt(oneOf(['queued','sent'],'Only messages in this status.')),since:SINCE,until:UNTIL,tag:TAG,stream:STREAM,count:COUNT},
  async(a,c)=>{const q=span(a,[]);if(a.recipient)q.push(['recipient',a.recipient]);if(a.status)q.push(['status',a.status]);
   return out('Postmark messages',(await pages(c,'messages/outbound',q,'Messages',a.count||500,'messages')).map(v=>{const to=(Array.isArray(v.To)?v.To:[]).map((t:Obj)=>txt(t?.Email)).filter(Boolean);
    return {message_id:txt(v.MessageID),stream:txt(v.MessageStream),tag:txt(v.Tag),from_address:txt(v.From),to_address:to.join(', ')||null,recipients:Array.isArray(v.Recipients)?v.Recipients.length:null,subject:txt(v.Subject),status:txt(v.Status),received_at:txt(v.ReceivedAt),track_opens:flag(v.TrackOpens),track_links:txt(v.TrackLinks),attachments:Array.isArray(v.Attachments)?v.Attachments.length:null,sandboxed:flag(v.Sandboxed)};}));}),
 tool('bounces','Addresses that bounced, as Postmark lists them: the address, the kind of bounce, what the mail server said, the message and its subject, when, and whether the address is now inactive.',
  {type:opt(str('Only bounces of this kind, in Postmark\'s own word: "HardBounce".',60,/^[A-Za-z]{1,60}$/)),inactive:opt(bool('true: only addresses made inactive by the bounce; false: only those still sent to.')),since:SINCE,until:UNTIL,tag:TAG,stream:STREAM,count:COUNT},
  async(a,c)=>{const q=span(a,[]);if(a.type)q.push(['type',a.type]);if(a.inactive!==undefined)q.push(['inactive',String(a.inactive)]);
   return out('Postmark bounces',(await pages(c,'bounces',q,'Bounces',a.count||500,'bounces')).map(v=>({id:String(v.ID),type:txt(v.Type),type_code:num(v.TypeCode),name:txt(v.Name),tag:txt(v.Tag),message_id:txt(v.MessageID),stream:txt(v.MessageStream),description:txt(v.Description),details:txt(v.Details),email:txt(v.Email),from_address:txt(v.From),subject:txt(v.Subject),bounced_at:txt(v.BouncedAt),inactive:flag(v.Inactive),can_activate:flag(v.CanActivate)})));}),
 tool('stats','The server\'s sending figures over a span, as one row: sent, bounced, spam complaints, the two rates, opens, clicks and how much was tracked.',{since:SINCE,until:UNTIL,tag:TAG,stream:STREAM},
  async(a,c)=>{const p=new URLSearchParams(span(a,[])),r=await ask(c,'stats/outbound'+(String(p)?'?'+p:''),'stats');if(!r||typeof r!=='object'||Array.isArray(r)||r.Sent===undefined)throw Error('Postmark did not answer with a list of stats.');
   return out('Postmark sending figures',[{sent:num(r.Sent),bounced:num(r.Bounced),smtp_api_errors:num(r.SMTPApiErrors),bounce_rate:num(r.BounceRate),spam_complaints:num(r.SpamComplaints),spam_complaints_rate:num(r.SpamComplaintsRate),opens:num(r.Opens),unique_opens:num(r.UniqueOpens),tracked:num(r.Tracked),with_link_tracking:num(r.WithLinkTracking),with_open_tracking:num(r.WithOpenTracking),
    tracked_links_sent:num(r.TotalTrackedLinksSent),unique_links_clicked:num(r.UniqueLinksClicked),total_clicks:num(r.TotalClicks)}]);}),
 tool('sent_by_day','How many messages the server sent on each day of a span.',{since:SINCE,until:UNTIL,tag:TAG,stream:STREAM},
  async(a,c)=>{const p=new URLSearchParams(span(a,[])),r=await ask(c,'stats/outbound/sends'+(String(p)?'?'+p:''),'sent counts');if(!Array.isArray(r?.Days))throw Error('Postmark did not answer with a list of sent counts.');
   return out('Postmark messages sent by day',(r.Days as Obj[]).map(v=>({date:txt(v.Date),sent:num(v.Sent)})));}),
]};
})();
