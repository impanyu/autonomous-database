import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// TikTok Ads, studied 2026-12-23 in a browser from business-api.tiktok.com/portal/docs, version 2.0 (run a synchronous
// report, report types, supported metrics for Ad Reports, obtain an advertiser access token, return codes) — no
// account: never asked live. A user's own ad account, read through the Reporting API with an advertiser access token
// sent in the header Access-Token. One question: GET …/open_api/v2.0/report/integrated/get/?advertiser_ids=["<id>"]
// &dimensions=["campaign_id","stat_time_day"]&metrics=[…]&start_date=…&end_date=…&page=…&page_size=1000 answers
// {code:0, message, request_id, data:{list:[{dimensions:{campaign_id, stat_time_day}, metrics:{campaign_name, spend:
// "0.00", …}}], page_info:{page, page_size, total_number, total_page}}} — every number as text; a refusal comes as
// a code other than 0 with a message. A day-by-day report spans 30 days at most, so a longer period is asked in parts.
// Not read: which metrics each dimension allows (the page was too long to read whole), so when TikTok refuses the
// purchase figures for parameters (code 40002) the report is asked again without them; and version 2.0's reference
// lists no way to ask which ad accounts a token reaches, so the connection names its ad account.
export const tiktokAds:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='TIKTOK_ADS_ACCESS_TOKEN',API='https://business-api.tiktok.com/open_api/v2.0/report/integrated/get/',PAGE=1000,SPAN=30;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v===''||v==='-')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''||v==='-'?null:String(v);
const DAY=/^\d{4}-\d{2}-\d{2}$/,ACCOUNT=/^\d{5,25}$/;
const BASIC=['campaign_name','spend','impressions','clicks','conversion'],SALES=['complete_payment','total_complete_payment_rate'];
const refusedHttp=(e:unknown):never=>{
 if(!(e instanceof PublicHttpError))throw e;
 if(e.status===401||e.status===403)throw Error('TikTok did not accept the token of this connection (HTTP '+e.status+'): its user connects again with a current advertiser access token.');
 if(e.status===429)throw Error('TikTok is asked too much for now (HTTP 429): wait, then ask again.');
 throw e;};
// TikTok's own refusal: a code and a message in an answer that otherwise arrived.
const refusedCode=(r:Obj,account:string):never=>{const code=Number(r?.code),m=String(r?.message||'').slice(0,300);
 if([40102,40104,40105,40106].includes(code))throw Error('TikTok did not accept the token of this connection (code '+code+'): it is wrong, was revoked, or is a short-term one that ran out after a day. Its user connects again with a long-term advertiser access token.');
 if(code===40001)throw Error('The token of this connection may not read the ad account '+account+' (code 40001): the account must be among those its user allowed the app, with the permission to read reports. '+m);
 if([40100,40132,40133].includes(code))throw Error('TikTok is asked too much for now (code '+code+'): wait, then ask again.');
 throw Error('TikTok could not answer (code '+code+'): '+m);};
return {id:'tiktok_ads',name:'TikTok Ads',description:'A user\'s own TikTok ad account, read-only: what each campaign did each day — spend, impressions, clicks, conversions, website purchases and their value.',available:env=>!!env(KEY),tools:[
 tool('results','What the advertising of the ad account did each day, a row a campaign and day: spend, impressions, clicks, conversions, website purchases and what they were worth.',
  {account:opt(str('The ad account, by its number (the advertiser ID). Default: the connection\'s own.',25,ACCOUNT)),
   from:opt(str('First day, "2026-11-01", by the ad account\'s clock (default: 30 days up to to).',10,DAY)),to:opt(str('Last day, included (default: today).',10,DAY)),count:opt(int('How many rows (default 20,000, up to 100,000).',1,100000))},
  async(a,c)=>{const key=c.env(KEY);
   if(!key)throw Error('TikTok Ads is asked with a user\'s own key: ask through a connection (connection.connect({source: "tiktok_ads", secret: "<advertiser access token>", settings: {account: "<advertiser ID>"}})).');
   const id=String(a.account||c.settings?.account||'').trim();
   if(!ACCOUNT.test(id))throw Error('This connection does not say its ad account: connect again with settings {"account": "<advertiser ID>"} — the number TikTok Ads Manager shows for the ad account.');
   const to=a.to||new Date().toISOString().slice(0,10),from=a.from||new Date(Date.parse(to+'T00:00:00Z')-29*86_400_000).toISOString().slice(0,10);if(from>to)throw Error('from is not after to.');
   const want=a.count||20000,rows:Obj[]=[],headers={'Access-Token':key};let metrics=[...BASIC,...SALES],cut=false;
   const page=async(start:string,end:string,n:number):Promise<Obj>=>{
    const url=(ms:string[])=>API+'?advertiser_ids='+encodeURIComponent(JSON.stringify([id]))+'&dimensions='+encodeURIComponent(JSON.stringify(['campaign_id','stat_time_day']))+'&metrics='+encodeURIComponent(JSON.stringify(ms))+'&start_date='+start+'&end_date='+end+'&page='+n+'&page_size='+PAGE;
    // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
    let r=await c.http.json(url(metrics),{headers,noCache:true}).catch(refusedHttp) as Obj;
    if(Number(r?.code)===40002&&metrics.length>BASIC.length){metrics=[...BASIC];r=await c.http.json(url(metrics),{headers,noCache:true}).catch(refusedHttp) as Obj;}
    if(Number(r?.code)!==0)refusedCode(r,id);return r;};
   // thirty days at a time, each part page after page
   for(let start=from;start<=to&&rows.length<want;){const last=new Date(Date.parse(start+'T00:00:00Z')+(SPAN-1)*86_400_000).toISOString().slice(0,10),end=last<to?last:to;
    for(let n=1;rows.length<want;n++){const r=await page(start,end,n),list:Obj[]=Array.isArray(r?.data?.list)?r.data.list:[];
     for(const x of list){const d=x.dimensions||{},m=x.metrics||{},date=txt(d.stat_time_day)?.slice(0,10)??null,campaign=txt(d.campaign_id);
      rows.push({id:id+'-'+campaign+'-'+date,channel:'TikTok Ads',account_id:id,campaign_id:campaign,campaign:txt(m.campaign_name),date,spend:num(m.spend),impressions:num(m.impressions),clicks:num(m.clicks),conversions:num(m.conversion),
       purchases:num(m.complete_payment),purchase_value:num(m.total_complete_payment_rate),currency:txt(c.settings?.currency)?.toUpperCase()??null});}
     if(r?.data?.extra_info?.search_ads_throttle)cut=true;
     if(!list.length||n>=Number(r?.data?.page_info?.total_page||1))break;}
    start=new Date(Date.parse(end+'T00:00:00Z')+86_400_000).toISOString().slice(0,10);}
   return {title:'TikTok Ads campaign results by day',source:'TikTok API for Business v2.0 (the connected account): ad account '+id,
    ...(cut?{note:'TikTok reports on 20,000 ads at most in one answer: for this account some are left out. Ask for fewer days.'}:{}),rows:rows.slice(0,want)};}),
]};
})();
