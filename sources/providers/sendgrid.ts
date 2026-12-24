import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// SendGrid (Twilio SendGrid), studied 2026-12-23 from the documentation only (www.twilio.com/docs/sendgrid/api-reference:
// stats/retrieve-global-email-statistics, categories/retrieve-email-statistics-for-categories,
// bounces-api/retrieve-all-bounces, suppressions-global-suppressions/retrieve-all-global-suppressions,
// single-sends/get-all-single-sends, marketing-campaign-stats/get-all-single-sends-stats,
// how-to-use-the-sendgrid-v3-api/authentication and …/rate-limits). Not read: the page on what each API key
// permission (scope) lets a key do, so which a restricted key needs and what a key without it is answered are not known;
// how many single sends a page may hold (50 are asked for, the most the page of their numbers allows) and in which
// order they come. There was no account to ask, so it was never asked live. A user's own account, asked at
// https://api.sendgrid.com/v3/ (https://api.eu.sendgrid.com/v3/ for an account kept in the EU region) with an API key
// of theirs sent as a Bearer token. Statistics answer [{date, stats:[{metrics:{…}}]}] in one go; the suppression
// lists answer a plain list, 500 at most a page (limit) by offset; single sends answer {result:[…], _metadata:{next}}
// and their numbers {results:[…], _metadata:{next}}, the next page being the page_token of that address.
export const sendgrid:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SENDGRID_API_KEY',PAGE=500,SENDS=50,IDS=25;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const DAY=/^\d{4}-\d{2}-\d{2}$/,DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
// a moment as SendGrid counts it: seconds since 1970; a day said as "until" covers the whole day
const unix=(d:string,end:boolean):string=>String(Math.floor(Date.parse(d.length===10?d+(end?'T23:59:59Z':'T00:00:00Z'):d)/1000));
const iso=(v:unknown):string|null=>{const n=typeof v==='number'?v*1000:typeof v==='string'&&v?Date.parse(v):NaN;return Number.isFinite(n)?new Date(n).toISOString():null;};
const rate=(n:number|null,of:number|null):number|null=>n!==null&&of?Math.round(n/of*1e4)/1e4:null;
async function ask(c:ToolCtx,path:string,what:string):Promise<any>{
 const key=c.env(KEY);
 if(!key)throw Error('SendGrid is asked with a user\'s own key: ask through a connection (connection.connect({source: "sendgrid", secret: "<API key>"})).');
 const region=String(c.settings?.region||'').trim().toLowerCase();
 if(region&&region!=='eu'&&region!=='global')throw Error('The setting region of this connection is "eu" for an account kept in the EU region, or left out.');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://api.'+(region==='eu'?'eu.':'')+'sendgrid.com/v3/'+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('SendGrid did not accept the key of this connection (HTTP 401): it is wrong or was deleted, or the account is kept in the EU region and the connection does not say so (settings {region: "eu"}). Its user connects again with a current API key (Settings > API Keys).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403): a restricted key needs read access to it. '+e.message);
  if(e.status===404)throw Error('SendGrid has no '+what+' that this key reaches (HTTP 404).');
  if(e.status===429)throw Error('SendGrid is asked too fast (HTTP 429): each kind of request has its own limit, and no more are answered until its period is over. '+e.message);
  throw e;}
}
// A suppression list, page after page by offset: a short page is the last.
async function suppressed(c:ToolCtx,path:string,a:Obj,what:string):Promise<Obj[]>{
 if(a.since&&a.until&&Number(unix(a.until,true))<Number(unix(a.since,false)))throw Error('until is on or after since.');
 const want=a.count||500,rows:Obj[]=[];
 while(rows.length<want){const size=Math.min(PAGE,want-rows.length),p=new URLSearchParams({limit:String(size),offset:String(rows.length)});
  if(a.since)p.set('start_time',unix(a.since,false));if(a.until)p.set('end_time',unix(a.until,true));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r))throw Error('SendGrid did not answer with a list of '+what+'.');
  rows.push(...r);if(r.length<size)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[],note?:string)=>({title,source:'SendGrid Web API v3 (the connected account)',...(note?{note}:{}),rows});
const WHEN={since:opt(str('Only those added on or after this day or moment (UTC), "2026-12-01".',20,DATE)),until:opt(str('Only those added on or before this day or moment (UTC); a day covers the whole day.',20,DATE)),count:opt(int('How many (default 500, up to 50,000). Each 500 is one request.',1,50000))};
return {id:'sendgrid',name:'SendGrid',description:'A user\'s own SendGrid account (Twilio SendGrid), read-only: how its email fared day by day — requests, delivered, opens, clicks, bounces, spam reports, unsubscribes, blocks — for all mail or one category; the addresses that bounced and those that unsubscribed; and its single sends (marketing campaigns) with their numbers, asked with the account\'s API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('stats','How the account\'s email fared, a row for each day (or week, or month): how many were asked to be sent, processed and delivered, opens and clicks with the people behind them, bounces, blocks, spam reports and unsubscribes — of all mail, or of the mail of one category.',
  {since:opt(str('From this day on (UTC), "2026-12-01". Default: thirty days ago.',10,DAY)),until:opt(str('Up to and with this day (UTC). Default: today.',10,DAY)),by:opt(oneOf(['day','week','month'],'A row for each day (the default), week or month.')),category:opt(str('Only the mail of this category, by its name. The last thirteen months alone.',255))},
  async(a,c)=>{const since=a.since||new Date(Date.now()-30*864e5).toISOString().slice(0,10);if(a.until&&a.until<since)throw Error('until is on or after since.');
   const p=new URLSearchParams({start_date:since,aggregated_by:a.by||'day'});if(a.until)p.set('end_date',a.until);if(a.category)p.set('categories',a.category);
   const r=await ask(c,(a.category?'categories/stats':'stats')+'?'+p,a.category?'the statistics of the category "'+a.category+'"':'the statistics of the account');if(!Array.isArray(r))throw Error('SendGrid did not answer with a list of days.');
   return out('SendGrid email statistics',r.flatMap((d:Obj)=>(Array.isArray(d?.stats)?d.stats:[]).map((s:Obj)=>{const m:Obj=s?.metrics||{},delivered=num(m.delivered);
    return {date:txt(d.date),category:a.category?txt(s.name)||a.category:null,requests:num(m.requests),processed:num(m.processed),delivered,opens:num(m.opens),unique_opens:num(m.unique_opens),clicks:num(m.clicks),unique_clicks:num(m.unique_clicks),bounces:num(m.bounces),blocks:num(m.blocks),deferred:num(m.deferred),invalid_emails:num(m.invalid_emails),
     complaints:num(m.spam_reports),unsubscribes:num(m.unsubscribes),bounce_drops:num(m.bounce_drops),spam_report_drops:num(m.spam_report_drops),unsubscribe_drops:num(m.unsubscribe_drops),open_rate:rate(num(m.unique_opens),delivered),click_rate:rate(num(m.unique_clicks),delivered)};})));}),
 tool('bounces','The addresses mail to which bounced and that SendGrid no longer sends to: the address, when it was put on the list, and the mail server\'s reason.',WHEN,
  async(a,c)=>out('SendGrid bounces',(await suppressed(c,'suppression/bounces',a,'bounces')).map(b=>({email:txt(b.email),created_at:iso(b.created),reason:txt(b.reason),status:txt(b.status)})))),
 tool('unsubscribes','The addresses that unsubscribed from all of the account\'s mail (the global suppression list): the address and when it was put on the list.',WHEN,
  async(a,c)=>out('SendGrid unsubscribes',(await suppressed(c,'suppression/unsubscribes',a,'unsubscribes')).map(u=>({email:txt(u.email),created_at:iso(u.created)})))),
 tool('single_sends','The single sends (marketing campaigns) of the account: name, status, when each went out or is to go out, its categories, and how many were asked to be sent and delivered, opens and clicks with the people behind them, bounces, unsubscribes and spam reports. For accounts with Marketing Campaigns.',
  {count:opt(int('How many (default 200, up to 5,000). Each 50 are one request, and their numbers one more for each 25.',1,5000))},
  async(a,c)=>{const want=a.count||200,sends:Obj[]=[],token=(next:unknown):string=>{try{return new URL(String(next||'')).searchParams.get('page_token')||'';}catch{return '';}};
   for(let t='';sends.length<want;){const p=new URLSearchParams({page_size:String(SENDS)});if(t)p.set('page_token',t);
    const r=await ask(c,'marketing/singlesends?'+p,'single sends'),got:Obj[]=Array.isArray(r?.result)?r.result:[];sends.push(...got);t=token(r?._metadata?.next);if(!t||!got.length)break;}
   const list=sends.slice(0,want),STATS=['requests','delivered','opens','unique_opens','clicks','unique_clicks','bounces','unsubscribes','spam_reports'] as const,sums=new Map<string,Record<string,number>>();
   // the numbers of a send, of all its variants together: asked 25 sends at a time
   for(let i=0;i<list.length;i+=IDS){const ids=list.slice(i,i+IDS).map(s=>String(s.id));
    for(let t='',turn=0;turn<20;turn++){const p=new URLSearchParams({singlesend_ids:ids.join(','),page_size:String(SENDS)});if(t)p.set('page_token',t);
     const r=await ask(c,'marketing/stats/singlesends?'+p,'the numbers of single sends'),got:Obj[]=Array.isArray(r?.results)?r.results:[];
     for(const x of got){const s=sums.get(String(x.id))||{};for(const k of STATS){const n=num(x?.stats?.[k]);if(n!==null)s[k]=(s[k]||0)+n;}sums.set(String(x.id),s);}
     t=token(r?._metadata?.next);if(!t||!got.length)break;}}
   return out('SendGrid single sends',list.map(s=>{const st=sums.get(String(s.id)),n=(k:typeof STATS[number])=>st&&k in st?st[k]:null,at=iso(s.send_at);
    return {id:String(s.id),name:txt(s.name),status:txt(s.status),categories:Array.isArray(s.categories)&&s.categories.length?s.categories.join(', '):null,ab_test:s.is_abtest===true,sent_at:s.status==='triggered'?at:null,scheduled_at:s.status==='scheduled'?at:null,created_at:iso(s.created_at),modified_at:iso(s.updated_at),
     recipients:n('requests'),delivered:n('delivered'),opens:n('opens'),unique_opens:n('unique_opens'),clicks:n('clicks'),unique_clicks:n('unique_clicks'),bounces:n('bounces'),unsubscribes:n('unsubscribes'),complaints:n('spam_reports'),open_rate:rate(n('unique_opens'),n('delivered')),click_rate:rate(n('unique_clicks'),n('delivered'))};}),
    'A send that has not gone out has no numbers: empty is not zero.');}),
]};
})();
