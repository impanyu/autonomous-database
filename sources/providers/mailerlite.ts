import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// MailerLite (email marketing), studied 2026-12-25 from its developer pages (developers.mailerlite.com/docs): the
// introduction (https://connect.mailerlite.com/api; Authorization: Bearer; Accept: application/json; 120 requests a
// minute, X-RateLimit-Limit and -Remaining, 429 with Retry-After; a token is made under Integrations > MailerLite
// API and stops working when its user is removed), subscribers.html (GET /subscribers: filter[status], limit up to
// 1,000, cursor from meta.next_cursor), campaigns.html (GET /campaigns: filter[status] sent | draft | ready,
// filter[type], limit up to 100, page; meta.last_page) and groups.html (GET /groups: limit, page, sort). There was
// no account to ask, so it was never asked live. An account's own lists. Not written in the pages read: whether a
// rate's "float" is a share of one or of a hundred (given as it comes), the time zone of the dates (given as they
// come), and the largest limit for groups (the default, 1,000 — "the most groups an account can have" — is what
// comes). A subscriber's IP address is never read. Only GET requests are made.
export const mailerlite:ProviderDef=(()=>{
const {int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='MAILERLITE_API_TOKEN',BASE='https://connect.mailerlite.com/api/';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
// a rate comes as a number (a subscriber's) or as {float, string} (a campaign's, a group's)
const rate=(v:unknown):number|null=>v&&typeof v==='object'?num((v as Obj).float):num(v);
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('MailerLite is asked with an account\'s own key: ask through a connection (connection.connect({source: "mailerlite", secret: "<API token>"})).');
 // noCache: the answer is this account's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('MailerLite did not accept the token of this connection (HTTP 401): it is wrong or was deleted, or the user who made it was removed from the account. Its user connects again with a current token (Integrations > MailerLite API).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===422)throw Error('MailerLite did not take the question about '+what+' (HTTP 422): a filter it does not know. '+e.message);
  if(e.status===429)throw Error('MailerLite is asked too fast (HTTP 429): 120 requests a minute; its answer says how long to wait (Retry-After). '+e.message);
  throw e;}
}
// page by page from 1, until meta.last_page or a page that is not full
async function paged(c:ToolCtx,path:string,q:[string,string][],size:number,want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;page<=5000&&rows.length<want;page++){const p=new URLSearchParams(q);p.set('limit',String(size));p.set('page',String(page));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.data))throw Error('MailerLite did not answer with a list of '+what+'.');
  rows.push(...r.data as Obj[]);const last=Number(r.meta?.last_page);if(r.data.length<size||(Number.isFinite(last)&&page>=last))break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'MailerLite API (the connected account)',rows});
return {id:'mailerlite',name:'MailerLite',description:'An account\'s own MailerLite, read-only: its subscribers with their status and how much they open and click, its campaigns with what each one did — sent, opens, clicks, unsubscribes, bounces — and its groups, asked with an API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('subscribers','Subscribers: email, status, where they came from, name and place, how many mails they were sent, opened and clicked, and when they subscribed and unsubscribed.',
  {status:opt(oneOf(['active','unsubscribed','unconfirmed','bounced','junk'],'Only subscribers in this status.')),count:opt(int('How many (default 1,000, up to 200,000). Each 1,000 are one request.',1,200000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];let cursor='';
   for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams({limit:'1000'});if(a.status)p.set('filter[status]',a.status);if(cursor)p.set('cursor',cursor);
    const r=await ask(c,'subscribers?'+p,'subscribers');if(!Array.isArray(r?.data))throw Error('MailerLite did not answer with a list of subscribers.');
    rows.push(...r.data as Obj[]);const next=txt(r.meta?.next_cursor);if(!next||next===cursor||!r.data.length)break;cursor=next;}
   return out('MailerLite subscribers',rows.slice(0,want).map(v=>{const f:Obj=v.fields&&typeof v.fields==='object'?v.fields:{};
    return {id:String(v.id),email:txt(v.email),status:txt(v.status),source:txt(v.source),name:txt(f.name),last_name:txt(f.last_name),company:txt(f.company),country:txt(f.country),city:txt(f.city),sent:num(v.sent),opens_count:num(v.opens_count),clicks_count:num(v.clicks_count),open_rate:rate(v.open_rate),click_rate:rate(v.click_rate),
     subscribed_at:txt(v.subscribed_at),unsubscribed_at:txt(v.unsubscribed_at),created_at:txt(v.created_at),updated_at:txt(v.updated_at)};}));}),
 tool('campaigns','Campaigns: name, kind, status, subject and sender of its first email, how many were sent, opened, clicked, unsubscribed, marked spam and bounced, and when it was made, scheduled and finished.',
  {status:opt(oneOf(['sent','draft','ready'],'Only campaigns in this status. Left out: every status.')),count:opt(int('How many (default 100, up to 10,000). Each 100 are one request.',1,10000))},
  async(a,c)=>out('MailerLite campaigns',(await paged(c,'campaigns',a.status?[['filter[status]',a.status]]:[],100,a.count||100,'campaigns')).map(v=>{const s:Obj=v.stats&&typeof v.stats==='object'?v.stats:{},e:Obj=Array.isArray(v.emails)&&v.emails[0]&&typeof v.emails[0]==='object'?v.emails[0]:{};
   return {id:String(v.id),name:txt(v.name),type:txt(v.type),status:txt(v.status),subject:txt(e.subject),from_address:txt(e.from),from_name:txt(e.from_name),sent:num(s.sent),opens_count:num(s.opens_count),unique_opens_count:num(s.unique_opens_count),open_rate:rate(s.open_rate),clicks_count:num(s.clicks_count),unique_clicks_count:num(s.unique_clicks_count),click_rate:rate(s.click_rate),
    unsubscribes_count:num(s.unsubscribes_count),spam_count:num(s.spam_count),hard_bounces_count:num(s.hard_bounces_count),soft_bounces_count:num(s.soft_bounces_count),created_at:txt(v.created_at),updated_at:txt(v.updated_at),scheduled_for:txt(v.scheduled_for),started_at:txt(v.started_at),finished_at:txt(v.finished_at)};}))),
 tool('groups','The groups subscribers are sorted into, by name: how many active, unsubscribed, unconfirmed, bounced and junk each holds, how many mails it was sent, and its open and click rates.',{},
  async(_a,c)=>out('MailerLite groups',(await paged(c,'groups',[],1000,100000,'groups')).map(v=>({id:String(v.id),name:txt(v.name),active_count:num(v.active_count),sent_count:num(v.sent_count),opens_count:num(v.opens_count),open_rate:rate(v.open_rate),clicks_count:num(v.clicks_count),click_rate:rate(v.click_rate),
   unsubscribed_count:num(v.unsubscribed_count),unconfirmed_count:num(v.unconfirmed_count),bounced_count:num(v.bounced_count),junk_count:num(v.junk_count),created_at:txt(v.created_at)})))),
]};
})();
