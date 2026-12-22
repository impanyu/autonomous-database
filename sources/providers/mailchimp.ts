import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Mailchimp, studied 2026-12-21 from mailchimp.com/developer/marketing (no account: never asked live). A user's own
// account, asked through the Marketing API 3.0 at https://<dc>.api.mailchimp.com/3.0/, where <dc> is the account's
// data centre (us19 …): it is the part of the API key after its dash, and the first part of the address of the
// account's pages. The key goes as HTTP Basic auth, as the password of any user name. Lists are pages by number:
// count (1,000 at most, 10 unless asked) and offset, and the answer says how many there are in all (total_items).
// Every object carries a block of _links, left out here (exclude_fields). At most ten requests of one user are
// answered at a time; the eleventh is HTTP 429.
export const mailchimp:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='MAILCHIMP_API_KEY',PAGE=500;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;
const moment=(s:string,end:boolean)=>s.length===10?s+(end?'T23:59:59Z':'T00:00:00Z'):/(Z|[+-]\d{2}:\d{2})$/.test(s)?s:s+(s.length===16?':00Z':'Z');
type Account={root:string;headers:Record<string,string>;dc:string};
function open(c:ToolCtx):Account{
 const key=c.env(KEY);
 if(!key)throw Error('Mailchimp is asked with a user\'s own key: ask through a connection (connection.connect({source: "mailchimp", secret: "<API key>", settings: {dc: "<us19>"}})).');
 const dc=String(c.settings?.dc||'').trim().toLowerCase();
 if(!/^[a-z]{2,4}\d{1,3}$/.test(dc))throw Error('The connection does not say which data centre: settings {dc: "<us19>"}, the part of the API key after its dash.');
 const tail=/-([a-z]{2,4}\d{1,3})$/i.exec(key);
 if(tail&&tail[1].toLowerCase()!==dc)throw Error('The key of this connection is of another data centre than its setting dc ("'+dc+'"): its user connects again with the part after the key\'s dash as dc.');
 return {root:'https://'+dc+'.api.mailchimp.com/3.0/',headers:{Authorization:'Basic '+Buffer.from('anystring:'+key,'utf8').toString('base64')},dc};
}
// One list, page after page: `at` is the name the answer keeps its objects under.
async function list(c:ToolCtx,m:Account,path:string,at:string,want:number,filters:Record<string,unknown>):Promise<Obj[]>{
 const fixed=Object.entries(filters).filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>[k,String(v)]);
 const rows:Obj[]=[];
 while(rows.length<want){
  const size=Math.min(PAGE,want-rows.length);
  const p=new URLSearchParams(fixed as [string,string][]);p.set('count',String(size));p.set('offset',String(rows.length));p.set('exclude_fields',at+'._links,_links');
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(m.root+path+'?'+p,{headers:m.headers,noCache:true}).catch((e:unknown)=>{
   if(e instanceof PublicHttpError&&e.status===401)throw Error('Mailchimp did not accept the key of this connection (HTTP 401): it is wrong or was disabled. Its user connects again with a current key.');
   if(e instanceof PublicHttpError&&e.status===403)throw Error('Mailchimp refused the key of this connection at the data centre '+m.dc+' (HTTP 403): the account is deactivated, or dc is not the data centre of the key. '+e.message);
   if(e instanceof PublicHttpError&&e.status===404)throw Error('Mailchimp has no '+path+' in this account (HTTP 404): check the audience id (audiences lists them).');
   throw e;}) as Obj;
  const got:Obj[]=Array.isArray(r?.[at])?r[at]:[];rows.push(...got);
  if(got.length<size||(typeof r?.total_items==='number'&&rows.length>=r.total_items))break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Mailchimp Marketing API 3.0 (the connected account)',rows});
// A list's rates come as per cent (0–100), a campaign's and a member's as a share (0–1): all are given as a share here.
const share=(v:unknown):number|null=>{const n=num(v);return n===null?null:Math.round(n*100)/10000;};
const member=(x:Obj)=>{const f:Obj=x.merge_fields||{},e:Obj=x.stats?.ecommerce_data||{};
 return {id:x.id,audience_id:x.list_id??null,email:txt(x.email_address),name:txt(x.full_name)||[f.FNAME,f.LNAME].filter(Boolean).join(' ')||null,first_name:txt(f.FNAME),last_name:txt(f.LNAME),phone:txt(f.PHONE),status:x.status??null,rating:x.member_rating??null,vip:x.vip??null,
  language:txt(x.language),country:txt(x.location?.country_code),timezone:txt(x.location?.timezone),open_rate:num(x.stats?.avg_open_rate),click_rate:num(x.stats?.avg_click_rate),orders:num(e.number_of_orders),spent:num(e.total_revenue),currency:txt(e.currency_code),
  tags:Array.isArray(x.tags)?x.tags.map((t:Obj)=>String(t?.name||'')).filter(Boolean).join(', ')||null:null,source:txt(x.source),signed_up_at:txt(x.timestamp_signup),opted_in_at:txt(x.timestamp_opt),changed_at:txt(x.last_changed)};};
const count=opt(int('How many (default 500, up to 50,000).',1,50000));
return {id:'mailchimp',name:'Mailchimp',description:'A user\'s own Mailchimp account, read-only: audiences, the members of an audience, and campaigns with what was sent, opened and clicked, asked with that account\'s API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('audiences','The audiences (lists) of the account, newest first: how many members, how they respond.',{count},
  async(a,c)=>{const m=open(c);return out('Mailchimp audiences',(await list(c,m,'lists','lists',a.count||500,{sort_field:'date_created',sort_dir:'DESC'})).map(x=>{const s:Obj=x.stats||{};
   return {id:x.id,name:x.name??null,members:num(s.member_count),unsubscribed:num(s.unsubscribe_count),cleaned:num(s.cleaned_count),campaigns:num(s.campaign_count),last_campaign_at:txt(s.campaign_last_sent),last_signup_at:txt(s.last_sub_date),open_rate:share(s.open_rate),click_rate:share(s.click_rate),
    from_name:txt(x.campaign_defaults?.from_name),from_email:txt(x.campaign_defaults?.from_email),company:txt(x.contact?.company),country:txt(x.contact?.country),double_optin:x.double_optin??null,rating:x.list_rating??null,created_at:txt(x.date_created),web_id:x.web_id??null};}));}),
 tool('members','The members (contacts) of one audience, or of every audience one after another: address, name, status, how they respond, what they bought.',
  {audience:opt(str('Only the members of this audience, by its id (audiences lists them). Default: every audience.',40,/^[A-Za-z0-9]+$/)),status:opt(oneOf(['subscribed','unsubscribed','cleaned','pending','transactional','archived'],'Only members in this status.')),
   changed_from:opt(str('Only members changed on or after this day or moment (UTC).',30,DATE)),count},
  async(a,c)=>{const m=open(c),want=a.count||500;
   const ids:string[]=a.audience?[a.audience]:(await list(c,m,'lists','lists',1000,{})).map(l=>String(l.id));
   const rows:Obj[]=[];
   for(const id of ids){if(rows.length>=want)break;
    rows.push(...await list(c,m,'lists/'+id+'/members','members',want-rows.length,{status:a.status,...(a.changed_from?{since_last_changed:moment(a.changed_from,false)}:{})}));}
   return out('Mailchimp members',rows.slice(0,want).map(member));}),
 tool('campaigns','Email campaigns, newest first: name, subject, when it was sent, to how many, and how many opened and clicked.',
  {status:opt(oneOf(['save','paused','schedule','sending','sent'],'Only campaigns in this status (sent: the ones that went out).')),audience:opt(str('Only campaigns sent to this audience, by its id.',40,/^[A-Za-z0-9]+$/)),
   from:opt(str('Created on or after this day or moment (UTC), e.g. "2026-01-01".',30,DATE)),to:opt(str('Created on or before this day or moment (UTC); a day covers the whole day.',30,DATE)),count},
  async(a,c)=>{const m=open(c);
   return out('Mailchimp campaigns',(await list(c,m,'campaigns','campaigns',a.count||500,{sort_field:'create_time',sort_dir:'DESC',status:a.status,list_id:a.audience,...(a.from?{since_create_time:moment(a.from,false)}:{}),...(a.to?{before_create_time:moment(a.to,true)}:{})})).map(x=>{const s:Obj=x.settings||{},r:Obj=x.report_summary||{};
    return {id:x.id,name:txt(s.title),subject:txt(s.subject_line),preview_text:txt(s.preview_text),from_name:txt(s.from_name),reply_to:txt(s.reply_to),type:x.type??null,status:x.status??null,audience_id:txt(x.recipients?.list_id),audience:txt(x.recipients?.list_name),
     created_at:txt(x.create_time),sent_at:txt(x.send_time),recipients:num(x.emails_sent),opens:num(r.opens),unique_opens:num(r.unique_opens),open_rate:num(r.open_rate),clicks:num(r.clicks),unique_clicks:num(r.subscriber_clicks),click_rate:num(r.click_rate),
     orders:num(r.ecommerce?.total_orders),revenue:num(r.ecommerce?.total_revenue),url:txt(x.long_archive_url||x.archive_url),web_id:x.web_id??null};}));}),
]};
})();
