import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// A user's own Gmail, studied 2027-01-01 from the documentation only (see specs/mail.ts) — never asked live.
// GET gmail.googleapis.com/gmail/v1/users/me/labels, …/messages (ids only, pages by pageToken) and …/messages/{id}
// with format=metadata and the headers wanted; the token as Bearer. No q: the scope asked for does not take it.
type Obj=Record<string,any>;
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
// "Ada L <ada@example.org>, bo@example.org" → the addresses, and the first name
const addresses=(v:unknown):string[]=>typeof v==='string'?(v.match(/[^\s<>,;"']+@[^\s<>,;"']+/g)||[]).map(s=>s.toLowerCase()):[];
const nameOf=(v:unknown):string|null=>{if(typeof v!=='string')return null;const m=/^\s*"?([^"<]*?)"?\s*<[^>]+>/.exec(v);return m&&m[1].trim()?m[1].trim():null;};

export const gmail:ProviderDef=(()=>{
const KEY='GMAIL_ACCESS_TOKEN',API='https://gmail.googleapis.com/gmail/v1/users/me/';
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Gmail is asked with a user\'s own account: ask through a connection (connection.begin({source: "gmail"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Google did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===400)throw Error('Gmail did not take the request (HTTP 400): the label is named by its id, from labels.');
 throw e;};
return {id:'gmail',name:'Gmail',description:'A user\'s own Gmail: its labels, and for its messages who wrote, to whom, when and the subject — not the text.',tools:[
 tool('labels','The labels of the mailbox: Gmail\'s own (INBOX, SENT, UNREAD…) and those the user made.',{},
  async(_a,c)=>{const r=await c.http.json(API+'labels',{headers:auth(c),noCache:true}).catch(refused) as Obj;
   return {title:'Gmail labels',source:'Gmail API v1 (the connected account)',rows:(r?.labels||[]).map((x:Obj)=>({id:x.id??null,name:x.name??null,kind:x.type??null}))};}),
 tool('messages','The messages of the mailbox, or of one label, the newest first: who wrote, to whom, when, the subject and its labels — not the text.',
  {label:opt(str('Only messages with this label, by its id from labels (INBOX, SENT, or a label of the user\'s).',200,/^[A-Za-z0-9_-]{1,200}$/)),count:opt(int('How many messages (default 50, up to 250: each is one request).',1,250))},
  async(a,c)=>{const want=a.count||50,ids:string[]=[];let page='';
   for(;;){const p=new URLSearchParams({maxResults:String(Math.min(500,want-ids.length))});if(a.label)p.set('labelIds',a.label);if(page)p.set('pageToken',page);
    const r=await c.http.json(API+'messages?'+p,{headers:auth(c),noCache:true}).catch(refused) as Obj;const got:Obj[]=r?.messages||[];ids.push(...got.map(m=>String(m.id)));
    if(!r?.nextPageToken||ids.length>=want||!got.length)break;page=String(r.nextPageToken);}
   const q=new URLSearchParams({format:'metadata'});for(const h of ['From','To','Cc','Subject','Date'])q.append('metadataHeaders',h);
   const rows:Obj[]=[],list=ids.slice(0,want);
   // a few at a time: a message read costs 20 of the 6,000 units a user has each minute
   for(let i=0;i<list.length;i+=5)rows.push(...await Promise.all(list.slice(i,i+5).map(async id=>{const m=await c.http.json(API+'messages/'+encodeURIComponent(id)+'?'+q,{headers:auth(c),noCache:true}).catch(refused) as Obj;
    const h:Record<string,string>={};for(const x of m?.payload?.headers||[])if(x?.name&&h[String(x.name).toLowerCase()]===undefined)h[String(x.name).toLowerCase()]=String(x.value??'');
    const at=m?.internalDate!==undefined&&Number.isFinite(Number(m.internalDate))?Number(m.internalDate):Date.parse(h.date||''),labels:string[]=Array.isArray(m?.labelIds)?m.labelIds:[];
    return {id:m?.id??id,thread_id:m?.threadId??null,subject:h.subject??null,from:addresses(h.from)[0]??null,from_name:nameOf(h.from),to:addresses(h.to),cc:addresses(h.cc),date:Number.isFinite(at)?new Date(at).toISOString():null,
     labels,unread:labels.includes('UNREAD'),size:typeof m?.sizeEstimate==='number'?m.sizeEstimate:null};})));
   return {title:'Gmail messages',source:'Gmail API v1 (the connected account)'+(a.label?': label '+a.label:''),rows};}),
]};
})();
