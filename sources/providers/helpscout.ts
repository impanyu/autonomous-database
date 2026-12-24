import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Help Scout, studied 2026-12-23 from its Inbox API documentation (developer.helpscout.com/mailbox-api/): overview/
// authentication (OAuth 2; the Client Credentials flow: POST https://api.helpscout.net/v2/oauth2/token with
// grant_type, client_id and client_secret answers a bearer token good for two days), overview/rate-limiting (by
// plan, counted for the whole account; 429; the figures are in a help article that was not read), overview/
// pagination (v2: page, 50 a page), endpoints/conversations/list (v2 — deprecated, removed on 2027-03-01),
// endpoints/conversations/list-v3 (what is asked here: typed filters, _links.next until it is absent, no total) and
// endpoints/inboxes/list (GET /v2/mailboxes). There was no account to ask, so it was never asked live.
// A company's own Help Scout: the id and secret of an app of theirs (Your Profile > My Apps) get a token at each run;
// the token goes as Bearer. Not read: how many conversations a v3 page holds (v2's held 25), and a v3 list of
// inboxes (the page read lists them at /v2/mailboxes). Only GET requests are made, and the one POST that gets the token.
export const helpscout:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='HELPSCOUT_API_KEY',ROOT='https://api.helpscout.net/',TOKEN=ROOT+'v2/oauth2/token';
type Obj=Record<string,any>;type Head=Record<string,string>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/,ID=/^\d{1,18}$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
const person=(p:Obj|null|undefined):string|null=>[p?.first,p?.last].filter(Boolean).join(' ')||null;
async function open(c:ToolCtx):Promise<Head>{
 const secret=c.env(KEY);
 if(!secret)throw Error('Help Scout is asked with a company\'s own key: ask through a connection (connection.connect({source: "helpscout", secret: "<app id>:<app secret>"})).');
 const m=/^([^:\s]+):([^:\s]+)$/.exec(secret);
 if(!m)throw Error('The key of this connection is not "<app id>:<app secret>": the two values of an app made in Help Scout (Your Profile > My Apps), joined by a colon. Its user connects again.');
 const door=(await import('../door')).door();
 if(!door)throw Error('Help Scout gives a token only to a question sent as a body: its code runs through a platform\'s door.');
 const r=await door.post(TOKEN,new URLSearchParams({grant_type:'client_credentials',client_id:m[1],client_secret:m[2]}).toString(),{headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'}}).catch((e:unknown)=>{
  if(e instanceof PublicHttpError&&e.status===429)throw Error('Help Scout is asked too fast (HTTP 429). '+e.message);
  throw Error('Help Scout gave no token for the app id and secret of this connection'+(e instanceof PublicHttpError?' (HTTP '+e.status+')':'')+': they must be those of an app under Your Profile > My Apps, not deleted.');}) as Obj;
 const token=String(r?.access_token||'');if(!token)throw Error('Help Scout gave no token for the app id and secret of this connection.');
 return {Authorization:'Bearer '+token,Accept:'application/json'};
}
async function ask(c:ToolCtx,h:Head,url:string,what:string):Promise<Obj>{
 if(!url.startsWith(ROOT))throw Error('Help Scout gave a next page outside its own address; it was not followed.');
 // noCache: the answer is this company's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(url,{headers:h,noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Help Scout did not accept the token it gave for this connection (HTTP 401): the app was deleted meanwhile. Its user connects again.');
  if(e.status===403)throw Error('The app of this connection may not read '+what+' (HTTP 403): the user who made it must be able to see them. '+e.message);
  if(e.status===400)throw Error('Help Scout did not take the question about '+what+' (HTTP 400): it refuses a filter it does not know, or an id that is not one. '+e.message);
  if(e.status===429)throw Error('Help Scout is asked too fast (HTTP 429): requests are counted by the minute for the whole account, by plan; its answer says how long to wait (X-RateLimit-Retry-After). '+e.message);
  throw e;}
}
const out=(title:string,rows:Obj[])=>({title,source:'Help Scout Inbox API (the connected company)',rows});
return {id:'helpscout',name:'Help Scout',description:'A company\'s own Help Scout, read-only: its conversations — subject, status, inbox, who it is assigned to, the customer, tags, when it began, was closed, and since when the customer waits — and its inboxes, asked with the id and secret of an app of the company through a connection.',available:env=>!!env(KEY),tools:[
 tool('conversations','Conversations, the newest first: number, subject, status, inbox, who it is assigned to, the customer, tags, how it came in, when created and closed, and since when the customer waits.',
  {status:opt(oneOf(['active','pending','closed','spam','open','all'],'Only conversations in this status (default all here; open: active and pending).')),inbox:opt(str('Only those of this inbox, by its id (inboxes lists them).',18,ID)),tag:opt(str('Only those with this tag; several, comma-separated, for any of them.',200)),assigned_to:opt(str('Only those assigned to this user, by id.',18,ID)),
   since:opt(str('Only those created after this day or moment (UTC), "2026-11-01".',20,DATE)),modified_since:opt(str('Only those changed after this day or moment (UTC).',20,DATE)),sort:opt(oneOf(['createdAt','modifiedAt','waitingSince','number'],'What to order by, the latest first (default createdAt).')),
   count:opt(int('How many (default 500, up to 50,000). Each request brings one page of Help Scout\'s own size.',1,50000))},
  async(a,c)=>{const h=await open(c),p=new URLSearchParams({status:a.status||'all'});if(a.inbox)p.set('inboxId',a.inbox);if(a.tag)p.set('tag',a.tag);if(a.assigned_to)p.set('assignedId',a.assigned_to);
   if(a.since)p.set('createdSince',moment(a.since));if(a.modified_since)p.set('modifiedSince',moment(a.modified_since));if(a.sort)p.set('sortField',a.sort);
   const want=a.count||500,rows:Obj[]=[];let url=ROOT+'v3/conversations?'+p;
   for(let i=0;i<5000&&rows.length<want;i++){const r=await ask(c,h,url,'conversations'),got:unknown=r?._embedded?.conversations;if(!Array.isArray(got))throw Error('Help Scout did not answer with a list of conversations.');
    rows.push(...got as Obj[]);const next=txt(r?._links?.next?.href);if(!next||!got.length||next===url)break;url=next;}
   return out('Help Scout conversations',rows.slice(0,want).map(v=>({id:String(v.id),number:num(v.number),subject:txt(v.subject),status:txt(v.status),state:txt(v.state),kind:txt(v.type),inbox_id:txt(v.mailboxId),assignee:person(v.assignee),assignee_email:txt(v.assignee?.email),
    customer:person(v.primaryCustomer),customer_email:txt(v.primaryCustomer?.email),tags:(Array.isArray(v.tags)?v.tags:[]).map((t:Obj)=>t?.tag).filter(Boolean).join(', ')||null,threads:num(v.threads),source:txt(v.source?.type),via:txt(v.source?.via),preview:txt(v.preview),
    created_at:txt(v.createdAt),closed_at:txt(v.closedAt),closed_by:person(v.closedByUser),updated_at:txt(v.userUpdatedAt),waiting_since:txt(v.customerWaitingSince?.time),url:txt(v._links?.web?.href)})));}),
 tool('inboxes','The inboxes (mailboxes) of the company: name, the address it receives at, when made and last changed.',{},
  async(_a,c)=>{const h=await open(c),rows:Obj[]=[];
   for(let page=1;page<=200;page++){const r=await ask(c,h,ROOT+'v2/mailboxes?page='+page,'inboxes'),got:unknown=r?._embedded?.mailboxes;if(!Array.isArray(got))throw Error('Help Scout did not answer with a list of inboxes.');
    rows.push(...got as Obj[]);if(!got.length||!(Number(r?.page?.totalPages)>page))break;}
   return out('Help Scout inboxes',rows.map(v=>({id:String(v.id),name:txt(v.name),email:txt(v.email),slug:txt(v.slug),created_at:txt(v.createdAt),updated_at:txt(v.updatedAt)})));}),
]};
})();
