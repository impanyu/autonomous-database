import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
import {door} from '../door';
// Google Ads, studied 2026-12-21 from developers.google.com/google-ads/api (no account: never asked live). A user's
// own advertising accounts, read with the token of a sign-in (OAuth 2, scope adwords) sent as a Bearer token, at the
// version v26 of the API. GET …/v26/customers:listAccessibleCustomers answers {resourceNames:["customers/123"]}: the
// accounts the user reaches directly. Everything else is a question in Google's query language, sent as a POST with
// a JSON body {query, pageToken} to …/v26/customers/<id>/googleAds:search and answered {results:[{customer:{…},
// campaign:{…}, segments:{date}, metrics:{…}}], nextPageToken} in pages of 10,000, names in lowerCamelCase, 64-bit
// numbers as text. The questions are written here from fixed patterns; nobody passes one in. An account reached
// through a manager account is asked with the manager's number in the header login-customer-id. Money is in
// millionths of the account's currency (costMicros). Since 9 September 2026 no developer token is sent: what a
// platform may read is decided by the access level of the Google Cloud project its sign-in belongs to.
export const googleAds:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='GOOGLE_ADS_ACCESS_TOKEN',VERSION='v26',API='https://googleads.googleapis.com/'+VERSION+'/';
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const money=(micros:unknown):number|null=>{const n=num(micros);return n===null?null:Math.round(n)/1_000_000;};
const DAY=/^\d{4}-\d{2}-\d{2}$/,CUSTOMER=/^\d{3}-?\d{3}-?\d{4}$|^\d{1,12}$/;
const dayAgo=(n:number)=>new Date(Date.now()-n*86_400_000).toISOString().slice(0,10);
const digits=(v:unknown,what:string):string=>{const s=String(v??'').trim();if(!CUSTOMER.test(s))throw Error(what+' is the number of a Google Ads account, "123-456-7890" or "1234567890".');return s.replace(/-/g,'');};
const headersOf=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Google Ads is asked with a user\'s own account: ask through a connection (connection.begin({source: "google_ads"}) gives the address where its user signs in).');
 const manager=String(c.settings?.login_customer||'').trim();
 return {Authorization:'Bearer '+key,...(manager?{'login-customer-id':digits(manager,'The connection\'s setting login_customer')}:{})};};
const refused=(customer:string)=>(e:unknown):never=>{
 if(!(e instanceof PublicHttpError))throw e;const m=e.message;
 if(/CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION|DEVELOPER_TOKEN_NOT_APPROVED/.test(m))throw Error('Google has not approved this platform to read real Google Ads accounts yet: its Google Cloud project has Test access only. The platform\'s operator applies for Explorer or Basic access on the Google Ads API page of the Google Cloud console. '+m);
 if(/REQUESTED_METRICS_FOR_MANAGER/.test(m))throw Error('The Google Ads account '+customer+' is a manager account, which has no numbers of its own: ask for one of the accounts under it ({customer: "…"}; customers lists what is reached), with the manager\'s number as the connection\'s setting login_customer.');
 if(/USER_PERMISSION_DENIED/.test(m))throw Error('This Google account may not read the Google Ads account '+customer+' directly (HTTP '+e.status+'): if it is reached through a manager account, connect with settings {"login_customer": "<the manager\'s number>"}. '+m);
 if(/CUSTOMER_NOT_ENABLED/.test(m))throw Error('The Google Ads account '+customer+' is not active (cancelled, or not set up yet). '+m);
 if(e.status===401)throw Error('Google did not accept this connection (HTTP 401): access was withdrawn or ran out, or this Google account uses no Google Ads. Its user signs in again.');
 if(e.status===403)throw Error('This Google account may not read the Google Ads account '+customer+' (HTTP 403). '+m);
 if(e.status===429)throw Error('Google Ads is asked too much for today (HTTP 429): the platform\'s Google Cloud project has used up its daily operations. '+m);
 throw e;};
async function reached(c:ToolCtx):Promise<string[]>{
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 const r=await c.http.json(API+'customers:listAccessibleCustomers',{headers:{Authorization:headersOf(c).Authorization},noCache:true}).catch(refused('')) as Obj;
 return (r?.resourceNames||[]).map((n:unknown)=>String(n).replace(/^customers\//,'')).filter((n:string)=>/^\d+$/.test(n));
}
// One question, page after page. The text of the question is written here, never taken from a caller.
async function search(c:ToolCtx,customer:string,query:string,want:number):Promise<Obj[]>{
 const headers=headersOf(c);const d=door();if(!d)throw Error('Google Ads is asked through the platform.');
 const rows:Obj[]=[];let page='';
 for(;;){const r=await d.post(API+'customers/'+customer+'/googleAds:search',{query,...(page?{pageToken:page}:{})},{headers:{...headers,'content-type':'application/json'},maxMB:32}).catch(refused(customer)) as Obj;
  const got:Obj[]=r?.results||[];rows.push(...got);
  if(!r?.nextPageToken||!got.length||rows.length>=want)break;page=String(r.nextPageToken);}
 return rows.slice(0,want);
}
// Which account: the one named, the connection's own, or the only one the user reaches.
async function customerOf(c:ToolCtx,given:unknown):Promise<string>{
 const said=given||c.settings?.customer;if(said)return digits(said,'customer');
 const all=await reached(c);
 if(all.length===1)return all[0];
 if(!all.length)throw Error('This Google account reaches no Google Ads account.');
 throw Error('This Google account reaches '+all.length+' Google Ads accounts: say which with {customer: "<number>"}, or connect with settings {"customer": "<number>"} (customers lists them). '+all.slice(0,30).join(', ')+'.');
}
const period=(a:Obj):[string,string]=>{const to=a.to||dayAgo(0),from=a.from||new Date(Date.parse(to+'T00:00:00Z')-29*86_400_000).toISOString().slice(0,10);if(from>to)throw Error('from is not after to.');return [from,to];};
const METRICS='metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value';
const ACCOUNT='customer.id, customer.descriptive_name, customer.currency_code';
const numbers=(x:Obj)=>{const m:Obj=x.metrics||{};return {impressions:num(m.impressions),clicks:num(m.clicks),cost:money(m.costMicros),conversions:num(m.conversions),conversion_value:num(m.conversionsValue),currency:txt(x.customer?.currencyCode)};};
const customer=opt(str('The Google Ads account, by its number (customers lists them). Default: the connection\'s own, or the only one the user reaches.',14,CUSTOMER));
const from=opt(str('First day, "2026-11-01", by the account\'s clock (default: 30 days up to to).',10,DAY)),to=opt(str('Last day, included (default: today).',10,DAY));
const count=opt(int('How many rows, the latest days first (default 1000, up to 100,000).',1,100000));
const out=(title:string,customerId:string,rows:Obj[])=>({title,source:'Google Ads API '+VERSION+' (the connected account): customer '+customerId,rows});
return {id:'google_ads',name:'Google Ads',description:'A user\'s own Google Ads accounts, read-only: the accounts reached, and what each campaign or ad group did each day — impressions, clicks, cost, conversions and their value.',available:env=>!!env(KEY),tools:[
 tool('customers','The Google Ads accounts the user reaches directly, each with its name, currency and whether it is a manager account.',{count:opt(int('How many (default 50, up to 200). Each is one request.',1,200))},
  async(a,c)=>{const ids=(await reached(c)).slice(0,a.count||50),rows:Obj[]=[];
   for(const id of ids){
    const r=await search(c,id,'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone, customer.manager, customer.test_account, customer.status FROM customer LIMIT 1',1).then(g=>({x:(g[0]?.customer||{}) as Obj,note:null as string|null}),(e:unknown)=>({x:{} as Obj,note:String((e as Error).message).slice(0,300)}));
    rows.push({id,name:txt(r.x.descriptiveName),currency:txt(r.x.currencyCode),timezone:txt(r.x.timeZone),manager:r.x.manager??null,test:r.x.testAccount??null,status:txt(r.x.status),note:r.note});}
   return {title:'Google Ads accounts',source:'Google Ads API '+VERSION+' (the connected account)',rows};}),
 tool('campaigns','What each campaign of an account did each day: impressions, clicks, cost, conversions and their value. One row a campaign and day.',{customer,from,to,count},
  async(a,c)=>{const [f,t]=period(a),id=await customerOf(c,a.customer);
   const got=await search(c,id,'SELECT '+ACCOUNT+', campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, segments.date, '+METRICS+' FROM campaign WHERE segments.date BETWEEN \''+f+'\' AND \''+t+'\' ORDER BY segments.date DESC',a.count||1000);
   return out('Google Ads campaigns by day',id,got.map(x=>{const k:Obj=x.campaign||{},date=txt(x.segments?.date);
    return {id:id+'-'+k.id+'-'+date,channel:'Google Ads',account_id:txt(x.customer?.id)||id,account:txt(x.customer?.descriptiveName),campaign_id:txt(k.id),campaign:txt(k.name),status:txt(k.status),type:txt(k.advertisingChannelType),date,...numbers(x)};}));}),
 tool('ad_groups','What each ad group of an account did each day: impressions, clicks, cost, conversions and their value. One row an ad group and day.',{customer,from,to,count},
  async(a,c)=>{const [f,t]=period(a),id=await customerOf(c,a.customer);
   const got=await search(c,id,'SELECT '+ACCOUNT+', campaign.id, campaign.name, ad_group.id, ad_group.name, ad_group.status, segments.date, '+METRICS+' FROM ad_group WHERE segments.date BETWEEN \''+f+'\' AND \''+t+'\' ORDER BY segments.date DESC',a.count||1000);
   return out('Google Ads ad groups by day',id,got.map(x=>{const k:Obj=x.campaign||{},g:Obj=x.adGroup||{},date=txt(x.segments?.date);
    return {id:id+'-'+g.id+'-'+date,channel:'Google Ads',account_id:txt(x.customer?.id)||id,account:txt(x.customer?.descriptiveName),campaign_id:txt(k.id),campaign:txt(k.name),ad_group_id:txt(g.id),ad_group:txt(g.name),status:txt(g.status),date,...numbers(x)};}));}),
]};
})();
