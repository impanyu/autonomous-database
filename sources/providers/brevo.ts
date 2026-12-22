import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Brevo (once Sendinblue), studied 2026-12-22 from the documentation only (developers.brevo.com: getting started,
// API key authentication, get email campaigns, API limits, limit headers): there was no account to ask, so it was
// never asked live. A user's own Brevo account, asked at https://api.brevo.com/v3/ with its API key in the header
// api-key. Email campaigns answer {campaigns:[…], count}: 50 a page by offset, the body of each mailing left out,
// with the numbers of the last six months alone (statistics=globalStats). Where the numbers of the whole are empty,
// those of each list it went to are added up. An account may ask 100 times an hour on most plans: contacts, which
// would take many requests, are not read.
export const brevo:ProviderDef=(()=>{
const {str,int,opt,oneOf}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='BREVO_API_KEY',PAGE=50;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const DAY=/^\d{4}-\d{2}-\d{2}$/,STATS=['sent','delivered','uniqueViews','viewed','uniqueClicks','clickers','softBounces','hardBounces','unsubscriptions','complaints'] as const;
async function ask(c:ToolCtx,path:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Brevo is asked with a user\'s own key: ask through a connection (connection.connect({source: "brevo", secret: "<API key>"})).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://api.brevo.com/v3/'+path,{headers:{'api-key':key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Brevo did not accept the key of this connection (HTTP 401): it is wrong or was deleted. Its user connects again with a current API key.');
  if(e.status===403)throw Error('The key of this connection may not read campaigns (HTTP 403). '+e.message);
  if(e.status===429)throw Error('Brevo is asked too fast (HTTP 429): most plans allow 100 requests an hour. '+e.message);
  throw e;}
}
return {id:'brevo',name:'Brevo',description:'A user\'s own Brevo account (once Sendinblue), read-only: its email campaigns — name, subject, when each went out, how many were sent and delivered, how many people opened, clicked, unsubscribed, bounced or complained — asked with the account\'s API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('campaigns','Email campaigns, the newest first: name, subject, status, when it went out, and — for those of the last six months — how many were sent and delivered, how many people opened and clicked, and the bounces, unsubscriptions and complaints.',
  {status:opt(oneOf(['sent','draft','queued','suspended','archive','inProcess'],'Only campaigns in this status (default sent).')),from:opt(str('Only campaigns sent on or after this day (needs to as well; two years at most; sent campaigns only).',10,DAY)),to:opt(str('Only campaigns sent on or before this day.',10,DAY)),count:opt(int('How many (default 200, up to 5,000). Each 50 are one request, and most accounts may ask 100 times an hour.',1,5000))},
  async(a,c)=>{if((a.from&&!a.to)||(a.to&&!a.from))throw Error('from and to are said together.');if(a.from&&a.to<a.from)throw Error('to is on or after from.');const status=a.status||'sent';if(a.from&&status!=='sent')throw Error('from and to are for sent campaigns only.');
   const want=a.count||200,rows:Obj[]=[];
   for(let off=0;rows.length<want&&off<want+PAGE;off+=PAGE){const p=new URLSearchParams({type:'classic',status,statistics:'globalStats',excludeHtmlContent:'true',limit:String(PAGE),offset:String(off),sort:'desc'});if(a.from){p.set('startDate',a.from+'T00:00:00.000Z');p.set('endDate',new Date(Math.min(Date.parse(a.to+'T23:59:59.999Z'),Date.now())).toISOString());}
    const r=await ask(c,'emailCampaigns?'+p),got:Obj[]=Array.isArray(r?.campaigns)?r.campaigns:[];rows.push(...got);if(got.length<PAGE)break;}
   return {title:'Brevo email campaigns',source:'Brevo API (the connected account)',note:'Numbers are of the last six months alone: an older campaign has none.',rows:rows.slice(0,want).map(m=>{const g:Obj=m.statistics?.globalStats||{},lists:Obj[]=Array.isArray(m.statistics?.campaignStats)?m.statistics.campaignStats:[];
    const whole=STATS.some(k=>num(g[k])),st=Object.fromEntries(STATS.map(k=>[k,whole?num(g[k]):lists.length?lists.reduce((t,l)=>t+(num(l?.[k])||0),0):null])) as Record<typeof STATS[number],number|null>;
    const d=st.delivered,rate=(n:number|null)=>n!==null&&d?Math.round(n/d*1e4)/1e4:null,bounces=st.softBounces===null&&st.hardBounces===null?null:(st.softBounces||0)+(st.hardBounces||0);
    return {id:String(m.id),name:txt(m.name),subject:txt(m.subject)||txt(m.subjectA),status:txt(m.status),tag:txt(m.tag),sender:txt(m.sender?.email),audience:Array.isArray(m.recipients?.lists)&&m.recipients.lists.length?'lists '+m.recipients.lists.join(', '):null,ab_test:m.abTesting===true,sent_at:txt(m.sentDate),scheduled_at:txt(m.scheduledAt),created_at:txt(m.createdAt),modified_at:txt(m.modifiedAt),
     recipients:st.sent,delivered:d,unique_opens:st.uniqueViews,opens:st.viewed,unique_clicks:st.clickers,clicks:st.uniqueClicks,bounces,unsubscribes:st.unsubscriptions,complaints:st.complaints,open_rate:rate(st.uniqueViews),click_rate:rate(st.clickers)};})};}),
]};
})();
