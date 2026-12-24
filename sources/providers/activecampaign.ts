import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// ActiveCampaign, studied 2026-12-23 from its API v3 documentation (developers.activecampaign.com/reference/):
// overview, authentication (the header Api-Token), url (the address is each account's own, shown on the Developer
// tab of its settings; api-us1.com is not promised for every account), pagination (limit up to 100, offset,
// meta.total; orders[…], filters[…]; contacts are better walked by orders[id]=ASC and id_greater), rate-limits (5
// requests a second for an account; 429 with Retry-After), and the reference pages list-all-contacts, list-all-deals
// and list-all-campaigns. There was no account to ask, so it was never asked live.
// A business's own ActiveCampaign, asked at https://<host>/api/3 with an API key of one of its users. Not read: the
// unit of a deal's value (the pages read give it as a string of digits and do not say cents or whole units), so it is
// given as it comes. Only GET requests are made.
export const activecampaign:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='ACTIVECAMPAIGN_API_KEY',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const ref=(v:unknown):string|null=>v===null||v===undefined||v===''||String(v)==='0'?null:String(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/,ID=/^\d{1,12}$/;
const hostOf=(c:ToolCtx):string=>{const h=String(c.settings?.host||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'');
 if(!/^[a-z0-9]([a-z0-9-]|\.(?!\.))*\.[a-z]{2,}$/.test(h))throw Error('An ActiveCampaign connection says the host of the account\'s API: settings {host: "youraccount.api-us1.com"} — the API URL shown under Settings > Developer.');
 return h;};
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('ActiveCampaign is asked with a business\'s own key: ask through a connection (connection.connect({source: "activecampaign", secret: "<API key>", settings: {host: "youraccount.api-us1.com"}})).');
 const host=hostOf(c);
 // noCache: the answer is this business's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://'+host+'/api/3/'+path,{headers:{'Api-Token':key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401||e.status===403)throw Error('ActiveCampaign at '+host+' did not accept the key of this connection for '+what+' (HTTP '+e.status+'): it is wrong, was reset, or is of another account. Its user connects again with the key and the API URL shown under Settings > Developer.');
  if(e.status===404)throw Error('There are no '+what+' at '+host+' (HTTP 404): check the host of the connection against the API URL shown under Settings > Developer.');
  if(e.status===429)throw Error('ActiveCampaign is asked too fast (HTTP 429): an account is allowed 5 requests a second; its answer says how long to wait (Retry-After). '+e.message);
  throw e;}
}
// limit and offset, until a page is not full or the total is reached
async function pages(c:ToolCtx,path:string,name:string,q:[string,string][],want:number):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams(q);p.set('limit',String(PAGE));p.set('offset',String(rows.length));
  const r=await ask(c,path+'?'+p,name),got:unknown=r?.[name];if(!Array.isArray(got))throw Error('ActiveCampaign did not answer with a list of '+name+'.');
  rows.push(...got as Obj[]);const total=num(r?.meta?.total);if(got.length<PAGE||(total!==null&&rows.length>=total))break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'ActiveCampaign API v3 (the connected account)',rows});
const LIST_STATUS:Record<string,string>={unconfirmed:'0',active:'1',unsubscribed:'2',bounced:'3'},DEAL:Record<string,string>={open:'0',won:'1',lost:'2'},DEAL_NAME:Record<string,string>={'0':'open','1':'won','2':'lost'};
const CAMPAIGN:Record<string,string>={'0':'draft','1':'scheduled','2':'sending','3':'paused','4':'stopped','5':'complete','6':'disabled','7':'pending review'};
const since=(what:string)=>opt(str('Only '+what+' after this day or moment, "2026-11-01".',20,DATE));
return {id:'activecampaign',name:'ActiveCampaign',description:'A business\'s own ActiveCampaign, read-only: its contacts, the deals in its pipelines — title, value, stage, whether open, won or lost — and its email campaigns with how many were sent, opened and clicked, asked with an API key of the account through a connection.',available:env=>!!env(KEY),tools:[
 tool('contacts','Contacts, by id from the lowest: email, name, phone, the account they belong to, how often mail to them bounced, when added and last changed.',
  {search:opt(str('Only contacts whose email, name, phone or account holds this text (a whole email address is matched exactly).',200)),list:opt(str('Only contacts on this list, by its id.',12,ID)),tag:opt(str('Only contacts with this tag, by its id.',12,ID)),
   status:opt(oneOf(['unconfirmed','active','unsubscribed','bounced'],'Only contacts whose standing on a list is this; with list, on that list.')),created_since:since('contacts added'),updated_since:since('contacts changed'),count:opt(int('How many (default 1,000, up to 200,000). Each 100 are one request.',1,200000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];let last='';
   for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams({'orders[id]':'ASC',limit:String(PAGE)});if(last)p.set('id_greater',last);
    if(a.search)p.set('search',a.search);if(a.list)p.set('listid',a.list);if(a.tag)p.set('tagid',a.tag);if(a.status)p.set('status',LIST_STATUS[a.status]);if(a.created_since)p.set('filters[created_after]',a.created_since);if(a.updated_since)p.set('filters[updated_after]',a.updated_since);
    const r=await ask(c,'contacts?'+p,'contacts'),got:unknown=r?.contacts;if(!Array.isArray(got))throw Error('ActiveCampaign did not answer with a list of contacts.');
    rows.push(...got as Obj[]);const id=txt((got as Obj[])[got.length-1]?.id);if(got.length<PAGE||!id||id===last)break;last=id;}
   return out('ActiveCampaign contacts',rows.slice(0,want).map(v=>({id:String(v.id),email:txt(v.email),first_name:txt(v.firstName),last_name:txt(v.lastName),phone:txt(v.phone),organization:txt(v.orgname),hard_bounces:num(v.bounced_hard),soft_bounces:num(v.bounced_soft),
    campaigns_sent:num(v.sentcnt),deleted:v.deleted===undefined?null:String(v.deleted)==='1',created_at:txt(v.cdate),updated_at:txt(v.udate)})));}),
 tool('deals','Deals, the newest first: title, value and currency, whether open, won or lost, the pipeline and stage it is in, its owner, contact and account, when made and last changed.',
  {status:opt(oneOf(['open','won','lost'],'Only deals in this status.')),pipeline:opt(str('Only deals of this pipeline, by its id.',12,ID)),stage:opt(str('Only deals in this stage, by its id.',12,ID)),owner:opt(str('Only deals owned by this user, by id.',12,ID)),
   created_since:since('deals made on or'),updated_since:since('deals changed on or'),count:opt(int('How many (default 1,000, up to 100,000). Each 100 are one request.',1,100000))},
  async(a,c)=>{const q:[string,string][]=[['orders[cdate]','DESC']];if(a.status)q.push(['filters[status]',DEAL[a.status]]);if(a.pipeline)q.push(['filters[group]',a.pipeline]);if(a.stage)q.push(['filters[stage]',a.stage]);if(a.owner)q.push(['filters[owner]',a.owner]);
   if(a.created_since)q.push(['filters[created_after]',a.created_since]);if(a.updated_since)q.push(['filters[updated_after]',a.updated_since]);
   return out('ActiveCampaign deals',(await pages(c,'deals','deals',q,a.count||1000)).map(v=>({id:String(v.id),title:txt(v.title),value:num(v.value),currency:txt(v.currency)?.toUpperCase()??null,status:v.status===undefined||v.status===null?null:DEAL_NAME[String(v.status)]||String(v.status),
    pipeline_id:ref(v.group),stage_id:ref(v.stage),owner_id:ref(v.owner),contact_id:ref(v.contact),account_id:ref(v.account),percent:num(v.percent),win_probability:num(v.winProbability),next_date:txt(v.nextdate),created_at:txt(v.cdate),updated_at:txt(v.mdate)})));}),
 tool('campaigns','Email campaigns the key\'s user may read, the latest sent first: name, type, status, when made and sent, and how many were sent, opened, clicked, bounced and unsubscribed.',
  {count:opt(int('How many (default 500, up to 50,000). Each 100 are one request.',1,50000))},
  async(a,c)=>out('ActiveCampaign campaigns',(await pages(c,'campaigns','campaigns',[['orders[sdate]','DESC']],a.count||500)).map(v=>({id:String(v.id),name:txt(v.name),type:txt(v.type),status:v.status===undefined||v.status===null?null:CAMPAIGN[String(v.status)]||String(v.status),
   sent:num(v.send_amt),opens:num(v.opens),unique_opens:num(v.uniqueopens),clicks:num(v.linkclicks),unique_clicks:num(v.uniquelinkclicks),unsubscribes:num(v.unsubscribes),hard_bounces:num(v.hardbounces),soft_bounces:num(v.softbounces),forwards:num(v.forwards),replies:num(v.replies),
   created_at:txt(v.cdate),updated_at:txt(v.mdate),sent_at:txt(v.sdate),last_sent_at:txt(v.ldate)})))),
]};
})();
