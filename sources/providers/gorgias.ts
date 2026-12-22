import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Gorgias, studied 2026-12-22 from the documentation only (developers.gorgias.com: authentication, list tickets, the
// ticket object, pagination, limitations): there was no account to ask, so it was never asked live. A shop's own
// help desk, asked at https://{domain}.gorgias.com/api/ with HTTP Basic — the email of the account as the name and
// its API key as the password. Tickets answer {data:[…], meta:{next_cursor}}: up to 100 a page, the next page is
// cursor=<next_cursor>. They cannot be asked by date: they come the latest changed first and the reading stops at
// the first one older than what was asked for. Customers are not read: the documentation gives their list two
// shapes that do not agree.
export const gorgias:ProviderDef=(()=>{
const {str,int,opt,oneOf}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='GORGIAS_API_KEY',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;
async function ask(c:ToolCtx,path:string):Promise<Obj>{
 const secret=c.env(KEY),domain=String(c.settings?.domain||'').trim().toLowerCase();
 if(!secret)throw Error('Gorgias is asked with a user\'s own key: ask through a connection (connection.connect({source: "gorgias", secret: "<account email>:<API key>", settings: {domain: "<the shop\'s part of its Gorgias address>"}})).');
 if(!/^[^:\s]+@[^:\s]+:[^:\s]+$/.test(secret))throw Error('The key of this connection is not "<account email>:<API key>": its user connects again with both, joined by a colon.');
 if(!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(domain))throw Error('A Gorgias connection says the help desk: the first part of its address — "acme" of acme.gorgias.com.');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://'+domain+'.gorgias.com/api/'+path,{headers:{Authorization:'Basic '+Buffer.from(secret,'utf8').toString('base64'),Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Gorgias did not accept the email and key of this connection (HTTP 401). Its user connects again with the account\'s email and a current API key.');
  if(e.status===403)throw Error('The account of this connection may not read tickets (HTTP 403). '+e.message);
  if(e.status===404)throw Error('There is no Gorgias help desk at this address (HTTP 404): check the domain of the connection.');
  if(e.status===429)throw Error('Gorgias is asked too fast (HTTP 429: 40 requests in 20 seconds for a key). '+e.message);
  throw e;}
}
return {id:'gorgias',name:'Gorgias',description:'A shop\'s own Gorgias help desk, read-only: its tickets — what each is about, where it stands, how urgent, how it came, who asked and who has it, its tags and when it was closed — asked with the account\'s email and API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('tickets','Tickets of the help desk, the latest changed first: subject and first lines, status (open or closed), priority, channel, who asked, who has it, tags, how many messages, and when it came, changed and was closed. Tickets in the trash are left out.',
  {since:opt(str('Only tickets changed since this day or moment (GMT), e.g. "2026-12-01". Tickets cannot be asked by date: they are read from the latest back to this.',20,DATE)),status:opt(oneOf(['open','closed'],'Only tickets in this status.')),count:opt(int('How many (default 500, up to 100,000). Each 100 are one request.',1,100000))},
  async(a,c)=>{const want=a.count||500,rows:Obj[]=[];let cursor='',past=false;const floor=a.since?Date.parse(a.since.length===10?a.since+'T00:00:00Z':a.since+(a.since.length===16?':00Z':'Z')):null;
   for(let i=0;i<2000&&rows.length<want&&!past;i++){const p=new URLSearchParams({limit:String(PAGE),order_by:'updated_datetime:desc',trashed:'false'});if(cursor)p.set('cursor',cursor);
    const r=await ask(c,'tickets?'+p),got:Obj[]=Array.isArray(r?.data)?r.data:[];
    for(const t of got){if(floor!==null&&t.updated_datetime&&Date.parse(t.updated_datetime)<floor){past=true;break;}if(!a.status||t.status===a.status)rows.push(t);}
    cursor=String(r?.meta?.next_cursor||'');if(!cursor||!got.length)break;}
   return {title:'Gorgias tickets',source:'Gorgias API (the connected help desk)',rows:rows.slice(0,want).map(t=>{const made=Date.parse(t.created_datetime),shut=Date.parse(t.closed_datetime);
    return {id:String(t.id),subject:txt(t.subject),description:txt(t.excerpt),status:txt(t.status),priority:txt(t.priority),channel:txt(t.channel),via:txt(t.via),language:txt(t.language),requester_id:txt(t.customer?.id),requester:txt(t.customer?.name)||[t.customer?.firstname,t.customer?.lastname].filter(Boolean).join(' ')||null,requester_email:txt(t.customer?.email),
     assignee_id:txt(t.assignee_user?.id),assignee:txt(t.assignee_user?.name)||[t.assignee_user?.firstname,t.assignee_user?.lastname].filter(Boolean).join(' ')||null,team:txt(t.assignee_team?.name),tags:Array.isArray(t.tags)?t.tags.map((x:Obj)=>x?.name).filter(Boolean).join(', ')||null:null,
     closed:t.status==='closed',spam:typeof t.spam==='boolean'?t.spam:null,from_agent:typeof t.from_agent==='boolean'?t.from_agent:null,messages:typeof t.messages_count==='number'?t.messages_count:null,
     created_at:txt(t.created_datetime),updated_at:txt(t.updated_datetime),closed_at:t.status==='closed'?txt(t.closed_datetime):null,last_message_at:txt(t.last_message_datetime),last_received_at:txt(t.last_received_message_datetime),snoozed_until:txt(t.snooze_datetime),
     resolution_minutes:t.status==='closed'&&Number.isFinite(made)&&Number.isFinite(shut)&&shut>=made?Math.round((shut-made)/6e4):null};})};}),
]};
})();
