import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Freshdesk, studied 2026-12-22 from developers.freshdesk.com/api (authentication, pagination, rate limit, errors, the
// ticket attributes and properties, List All Tickets): there was no account to ask, so it was never asked live. A
// user's own help desk, asked at https://<domain>.freshdesk.com/api/v2/ with an API key of theirs as the user name of
// HTTP Basic auth and any password. GET tickets answers a bare list, 100 a page at most (per_page), the next page is
// page=<n+1> until a page is not full — 300 pages (30,000 tickets) at most. Without updated_since only the tickets
// created in the last 30 days are given, so one is always sent. Status, priority and source are numbers:
// 2 Open, 3 Pending, 4 Resolved, 5 Closed; 1 Low … 4 Urgent; 1 Email, 2 Portal, 3 Phone, 7 Chat, 9 Feedback Widget,
// 10 Outbound Email. include=requester adds who asked (id, name, email); include=stats adds when it was first replied
// to, resolved and closed — each costing two more of the account's credits a page. Only the tickets were readable in
// the documentation: its contacts, companies and agents are not read here.
export const freshdesk:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='FRESHDESK_API_KEY',PAGE=100,PAGES=300;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const STATUS:Record<string,string>={2:'open',3:'pending',4:'resolved',5:'closed'},PRIORITY:Record<string,string>={1:'low',2:'medium',3:'high',4:'urgent'},SOURCE:Record<string,string>={1:'email',2:'portal',3:'phone',7:'chat',9:'feedback widget',10:'outbound email'};
const named=(table:Record<string,string>,v:unknown,what:string):string|null=>v===null||v===undefined?null:table[String(v)]||what+' '+v;
const minutes=(from:unknown,to:unknown):number|null=>{const a=Date.parse(String(from||'')),b=Date.parse(String(to||''));return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?Math.round((b-a)/60000):null;};
function open(c:ToolCtx):{root:string;site:string;headers:Record<string,string>}{
 const key=c.env(KEY);
 if(!key)throw Error('Freshdesk is asked with a user\'s own key: ask through a connection (connection.connect({source: "freshdesk", secret: "<API key>", settings: {domain: "<yours>"}})).');
 const sub=String(c.settings?.domain||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\.freshdesk\.com.*$/,'');
 if(!/^[a-z0-9][a-z0-9-]{0,62}$/.test(sub))throw Error('The connection does not say which help desk: settings {domain: "<yours>"}, the first part of its address (yours.freshdesk.com).');
 return {root:'https://'+sub+'.freshdesk.com/api/v2/',site:'https://'+sub+'.freshdesk.com',headers:{Authorization:'Basic '+Buffer.from(key+':X','utf8').toString('base64')}};
}
return {id:'freshdesk',name:'Freshdesk',description:'A user\'s own Freshdesk help desk, read-only: its tickets — subject, status, priority, channel, who asked, and how long the first reply and the resolution took — asked with that user\'s API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('tickets','Tickets changed since a day, last changed first: subject, status, priority, channel, who asked, who has it, and when it was first replied to and resolved.',
  {since:opt(str('Only tickets changed since this day or moment (UTC), "2026-11-01". Default: two years ago.',20,DATE)),status:opt(oneOf(['open','pending','resolved','closed'],'Only tickets in this status.')),count:opt(int('How many (default 500, up to 30,000 — as far as Freshdesk lists).',1,30000))},
  async(a,c)=>{const d=open(c),want=a.count||500,since=a.since?(a.since.length===10?a.since+'T00:00:00Z':a.since):new Date(Date.now()-730*86_400_000).toISOString().slice(0,19)+'Z';
   const rows:Obj[]=[];let full=false;
   for(let page=1;page<=PAGES&&rows.length<want;page++){
    const p=new URLSearchParams({updated_since:since,order_by:'updated_at',order_type:'desc',include:'requester,stats',per_page:String(PAGE),page:String(page)});
    // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
    const got=await c.http.json(d.root+'tickets?'+p,{headers:d.headers,noCache:true}).catch((e:unknown)=>{
     if(e instanceof PublicHttpError&&e.status===401)throw Error('Freshdesk did not accept the key of this connection (HTTP 401): it is wrong or was reset. Its user connects again with the current key (Profile settings > View API key).');
     if(e instanceof PublicHttpError&&e.status===403)throw Error('The key\'s agent may not read the tickets (HTTP 403), or the help desk\'s plan has no API. '+e.message);
     if(e instanceof PublicHttpError&&e.status===404)throw Error('There is no Freshdesk help desk at this connection\'s address (HTTP 404): check settings {domain}, the first part of yours.freshdesk.com.');
     if(e instanceof PublicHttpError&&e.status===429)throw Error('The help desk\'s allowance of requests is used up for now (HTTP 429): Freshdesk says in Retry-After how many seconds to wait. '+e.message);
     throw e;}) as unknown;
    const list:Obj[]=Array.isArray(got)?got as Obj[]:[];
    rows.push(...list.filter(x=>!a.status||STATUS[String(x.status)]===a.status));
    if(list.length<PAGE)break;if(page===PAGES)full=true;}
   return {title:'Freshdesk tickets',source:'Freshdesk API v2 (the connected help desk)',...(full?{note:'Freshdesk lists 30,000 tickets at most: older changes than these are reached with a later {since}, period by period.'}:{}),rows:rows.slice(0,want).map(x=>{const st:Obj=x.stats||x,code=Number(x.status);
    return {id:String(x.id),subject:txt(x.subject),description:txt(x.description_text),status:named(STATUS,x.status,'status'),priority:named(PRIORITY,x.priority,'priority'),type:txt(x.type),channel:named(SOURCE,x.source,'source'),
     requester_id:txt(x.requester_id),requester_name:txt(x.requester?.name),requester_email:txt(x.requester?.email),assignee_id:txt(x.responder_id),group_id:txt(x.group_id),organization_id:txt(x.company_id),product_id:txt(x.product_id),
     tags:Array.isArray(x.tags)?x.tags.join(', ')||null:null,closed:Number.isFinite(code)?code===4||code===5:null,escalated:x.is_escalated??null,first_reply_late:x.fr_escalated??null,
     created_at:txt(x.created_at),updated_at:txt(x.updated_at),due_at:txt(x.due_by),first_reply_due_at:txt(x.fr_due_by),first_replied_at:txt(st.first_responded_at),solved_at:txt(st.resolved_at),closed_at:txt(st.closed_at),
     first_reply_minutes:minutes(x.created_at,st.first_responded_at),resolution_minutes:minutes(x.created_at,st.resolved_at),url:d.site+'/a/tickets/'+x.id};})};}),
]};
})();
