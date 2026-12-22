import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Intercom, studied 2026-12-22 from the documentation only (developers.intercom.com: authentication, pagination, rate
// limiting, HTTP responses, API versions; the reference of List conversations, the conversation model, List contacts,
// the contact model — version 2.19): there was no account to ask, so it was never asked live. A user's own workspace,
// asked at https://api.intercom.io (api.eu.intercom.io and api.au.intercom.io for workspaces kept in Europe and
// Australia) with an access token of theirs as a Bearer token and the header Intercom-Version. GET /conversations
// answers {conversations:[…], pages:{next:{starting_after}}} and GET /contacts {data:[…], pages:{…}}: 150 a page at
// most (per_page), the next page is starting_after=<pages.next.starting_after> until pages has no next. Moments are
// Unix seconds; the times of a conversation's statistics are seconds. Its companies are listed another way (a POST
// whose body the documentation does not show) and are not read here.
export const intercom:ProviderDef=(()=>{
const {int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='INTERCOM_ACCESS_TOKEN',VERSION='2.19',PAGE=150,HOSTS=['api','api.eu','api.au'];
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
// A moment: Unix seconds as Intercom gives them, or a written one as it is.
const when=(v:unknown):string|null=>{if(v===null||v===undefined||v===''||v===0)return null;if(typeof v==='number'||/^\d+$/.test(String(v))){const n=Number(v);return n>0?new Date(n<1e11?n*1000:n).toISOString():null;}return String(v);};
const plain=(html:unknown):string|null=>{const s=String(html??'').replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,'\'').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();return s?s.slice(0,20000):null;};
const mins=(seconds:unknown):number|null=>{const n=num(seconds);return n===null?null:Math.round(n/60*10)/10;};
async function list(c:ToolCtx,path:string,at:string,want:number,what:string):Promise<Obj[]>{
 const key=c.env(KEY);
 if(!key)throw Error('Intercom is asked with a user\'s own token: ask through a connection (connection.connect({source: "intercom", secret: "<access token>", settings: {host: "api"}})).');
 const host=String(c.settings?.host||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\.intercom\.io.*$/,'');
 if(!HOSTS.includes(host))throw Error('The connection does not say where the workspace is kept: settings {host: "api"} (the United States), {host: "api.eu"} (Europe) or {host: "api.au"} (Australia).');
 const rows:Obj[]=[];let after='';
 while(rows.length<want){
  const p=new URLSearchParams({per_page:String(Math.min(PAGE,want-rows.length))});if(after)p.set('starting_after',after);
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json('https://'+host+'.intercom.io/'+path+'?'+p,{headers:{Authorization:'Bearer '+key,Accept:'application/json','Intercom-Version':VERSION},noCache:true}).catch((e:unknown)=>{
   if(e instanceof PublicHttpError&&e.status===401)throw Error('Intercom did not accept the token of this connection (HTTP 401): it is wrong, was regenerated, may not read '+what+', or the workspace is kept elsewhere than settings {host} says. Its user connects again.');
   if(e instanceof PublicHttpError&&e.status===403)throw Error('Intercom did not allow reading '+what+' (HTTP 403): the workspace\'s plan or the token\'s permissions do not cover it. '+e.message);
   if(e instanceof PublicHttpError&&e.status===429)throw Error('Intercom is asked too fast (HTTP 429): wait ten seconds. '+e.message);
   throw e;}) as Obj;
  const got:Obj[]=Array.isArray(r?.[at])?r[at]:[];rows.push(...got);
  const next=r?.pages?.next?.starting_after;if(!next||!got.length)break;after=String(next);}
 return rows.slice(0,want);
}
const count=opt(int('How many (default 500, up to 50,000). Each 150 is one request.',1,50000));
const out=(title:string,rows:Obj[])=>({title,source:'Intercom API '+VERSION+' (the connected workspace)',rows});
return {id:'intercom',name:'Intercom',description:'A user\'s own Intercom workspace, read-only: its conversations — what was asked, by whom, its state, rating and how long the first reply and the closing took — and its contacts, asked with that user\'s access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('conversations','Conversations: what was asked and how, who asked, who has it, its state and priority, the rating given, and how long the first reply and the closing took.',{count},
  async(a,c)=>out('Intercom conversations',(await list(c,'conversations','conversations',a.count||500,'the conversations')).map(x=>{const s:Obj=x.source||{},st:Obj=x.statistics||{},who:Obj=x.contacts?.contacts?.[0]||{},tags:Obj[]=x.tags?.tags||[],au:Obj=s.author||{};
   const body=plain(s.body);
   // a chat has no title: it is named by the beginning of what was first written
   return {id:String(x.id),subject:plain(x.title)||plain(s.subject)||(body?body.split('\n')[0].slice(0,120):null),description:body,state:txt(x.state),priority:txt(x.priority)==='none'?null:txt(x.priority),channel:txt(s.type),read:x.read??null,closed:x.state?x.state==='closed':null,
    requester_id:txt(who.id),requester_external_id:txt(who.external_id),requester_email:txt(who.email||(au.type!=='admin'&&au.type!=='bot'?au.email:null)),requester_name:au.type!=='admin'&&au.type!=='bot'?txt(au.name):null,assignee_id:x.admin_assignee_id?String(x.admin_assignee_id):null,team_id:x.team_assignee_id?String(x.team_assignee_id):null,
    tags:tags.map(t=>t?.name).filter(Boolean).join(', ')||null,rating:num(x.conversation_rating?.rating),rating_remark:txt(x.conversation_rating?.remark),with_ai_agent:x.ai_agent_participated??null,sla:txt(x.sla_applied?.sla_status),
    created_at:when(x.created_at),updated_at:when(x.updated_at),waiting_since:when(x.waiting_since),first_replied_at:when(st.first_admin_reply_at),first_closed_at:when(st.first_close_at),closed_at:when(st.last_close_at),
    first_reply_minutes:mins(st.time_to_admin_reply),resolution_minutes:mins(st.time_to_last_close),reopens:num(st.count_reopens),parts:num(st.count_conversation_parts),page_url:txt(s.url)};}))),
 tool('contacts','Contacts — the users and leads of the workspace: who they are, how to reach them, where they are, when they were last seen.',{count},
  async(a,c)=>out('Intercom contacts',(await list(c,'contacts','data',a.count||500,'the contacts')).map(x=>{const l:Obj=x.location||{};
   return {id:String(x.id),external_id:txt(x.external_id),role:txt(x.role),name:txt(x.name),email:txt(x.email),phone:txt(x.phone),city:txt(l.city),region:txt(l.region),country:txt(l.country),owner_id:txt(x.owner_id),unsubscribed:x.unsubscribed_from_emails??null,bounced:x.has_hard_bounced??null,
    language:txt(x.language_override),browser:txt(x.browser),os:txt(x.os),companies:num(x.companies?.total_count),signed_up_at:when(x.signed_up_at),since:when(x.signed_up_at)||when(x.created_at),last_seen_at:when(x.last_seen_at),last_contacted_at:when(x.last_contacted_at),last_replied_at:when(x.last_replied_at),created_at:when(x.created_at),updated_at:when(x.updated_at)};}))),
]};
})();
