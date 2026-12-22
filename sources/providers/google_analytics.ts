import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
import {door} from '../door';
import {createHash} from 'node:crypto';
// Google Analytics (GA4), studied 2026-12-21 from developers.google.com/analytics (no account: never asked live). A
// user's own properties, read with the token of a sign-in (OAuth 2, scope analytics.readonly) sent as a Bearer token.
// Two APIs: the Admin API lists what the account reaches (GET analyticsadmin.googleapis.com/v1beta/accountSummaries,
// in pages by pageToken, 200 at most), and the Data API answers a report — a read sent as a POST with a JSON body to
// analyticsdata.googleapis.com/v1beta/properties/<id>:runReport: {dateRanges, dimensions:[{name}], metrics:[{name}],
// limit, offset}, answered {dimensionHeaders:[{name}], metricHeaders:[{name,type}], rows:[{dimensionValues:[{value}],
// metricValues:[{value}]}], rowCount, metadata:{currencyCode,timeZone}}; every value is text, a date is YYYYMMDD.
// The next page is offset=<rows had> until rowCount are had. What was "conversions" is keyEvents since 2024.
export const googleAnalytics:ProviderDef=(()=>{
const {str,int,bool,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='GOOGLE_ANALYTICS_ACCESS_TOKEN',DATA='https://analyticsdata.googleapis.com/v1beta/properties/',ADMIN='https://analyticsadmin.googleapis.com/v1beta/accountSummaries',PAGE=10000;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Google Analytics is asked with a user\'s own account: ask through a connection (connection.begin({source: "google_analytics"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(what:string)=>(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Google did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===403)throw Error('This account may not read '+what+' (HTTP 403): it has no access to it, or the Google Analytics Data and Admin APIs are not enabled in the platform\'s Google Cloud project. '+e.message);
 if(e instanceof PublicHttpError&&e.status===429)throw Error('Google Analytics has no more to give this property for now (HTTP 429): its hourly or daily quota of tokens is used up. '+e.message);
 throw e;};
// Every property the account reaches, account after account.
async function reached(c:ToolCtx,want:number):Promise<Obj[]>{
 const headers=auth(c),rows:Obj[]=[];let page='';
 for(;;){const p=new URLSearchParams({pageSize:'200'});if(page)p.set('pageToken',page);
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(ADMIN+'?'+p,{headers,noCache:true}).catch(refused('the list of its properties')) as Obj;
  for(const a of r?.accountSummaries||[])for(const x of a.propertySummaries||[])rows.push({id:String(x.property||'').replace(/^properties\//,''),name:x.displayName??null,kind:x.propertyType??null,account_id:String(a.account||'').replace(/^accounts\//,'')||null,account:a.displayName??null,parent:x.parent??null});
  if(!r?.nextPageToken||rows.length>=want||!(r.accountSummaries||[]).length)break;page=String(r.nextPageToken);}
 return rows.slice(0,want);
}
// Which property: the one named, the connection's own, or the only one the account reaches.
async function propertyOf(c:ToolCtx,given:unknown):Promise<string>{
 const said=String(given||c.settings?.property||'').trim().replace(/^properties\//,'');
 if(said){if(!/^\d{1,20}$/.test(said))throw Error('property is the number of a Google Analytics property, e.g. "123456789" (properties lists them).');return said;}
 const all=await reached(c,1000);
 if(all.length===1)return String(all[0].id);
 if(!all.length)throw Error('This Google account reaches no Google Analytics property.');
 throw Error('This Google account reaches '+all.length+' properties: say which with {property: "<id>"}, or connect with settings {"property": "<id>"}. '+all.slice(0,20).map(p=>p.id+' ('+p.name+')').join(', ')+(all.length>20?' …':'')+'.');
}
// by → the dimensions asked beside the date, and the columns they fill.
const BY:Record<string,[string,string][]>={day:[],channel:[['sessionDefaultChannelGroup','channel']],source_medium:[['sessionSource','source'],['sessionMedium','medium']],landing_page:[['landingPagePlusQueryString','landing_page']],country:[['country','country']]};
const METRICS:[string,string][]=[['sessions','sessions'],['totalUsers','users'],['newUsers','new_users'],['engagedSessions','engaged_sessions'],['screenPageViews','views'],['keyEvents','key_events'],['totalRevenue','revenue']];
// A row's name: what it is of, as it reads; a long one (a landing page) by its hash, since a name is cut at 120 characters.
const named=(parts:string[])=>{const s=parts.join('|');return s.length<=100?s:parts[0]+'|'+parts[1]+'|'+parts[2]+'|'+createHash('sha1').update(s).digest('hex').slice(0,20);};
const iso=(d:string)=>/^\d{8}$/.test(d)?d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6):d;
const count=opt(int('How many rows (default 1000, up to 100,000).',1,100000));
return {id:'google_analytics',name:'Google Analytics',description:'A user\'s own Google Analytics (GA4) properties, read-only: the properties the account reaches, and sessions, users, key events and revenue by day and by channel, source and medium, landing page or country.',available:env=>!!env(KEY),tools:[
 tool('properties','The Google Analytics properties the account reaches, with the account each is under.',{count:opt(int('How many (default 1000, up to 10,000).',1,10000))},
  async(a,c)=>({title:'Google Analytics properties',source:'Google Analytics Admin API v1beta (the connected account)',rows:await reached(c,a.count||1000)})),
 tool('report','Visits to a property: sessions, users, new users, engaged sessions, views, key events (conversions) and revenue — a row a day and channel (or source and medium, landing page, country).',
  {property:opt(str('The property, by its number (properties lists them). Default: the connection\'s own, or the only one the account reaches.',40,/^(properties\/)?\d{1,20}$/)),
   by:opt(oneOf(Object.keys(BY),'What a row is of, beside the day: day (nothing else), channel (default), source_medium, landing_page or country.')),
   daily:opt(bool('false: one row for the whole period instead of one a day.')),
   from:opt(str('First day, "2026-11-01" (default: 28 days ago, by the property\'s clock).',10,DAY)),to:opt(str('Last day, included (default: yesterday).',10,DAY)),count},
  async(a,c)=>{const headers=auth(c);const d=door();if(!d)throw Error('Google Analytics is asked through the platform.');
   const id=await propertyOf(c,a.property),by=String(a.by||'channel'),daily=a.daily!==false,want=a.count||1000;
   if(a.from&&a.to&&a.from>a.to)throw Error('from is not after to.');
   const dims=[...(daily?[['date','date']]:[]),...BY[by]] as [string,string][];
   const body=(offset:number):Obj=>({dateRanges:[{startDate:a.from||'28daysAgo',endDate:a.to||'yesterday'}],dimensions:dims.map(([name])=>({name})),metrics:METRICS.map(([name])=>({name})),
    orderBys:daily?[{dimension:{dimensionName:'date'},desc:true},{metric:{metricName:'sessions'},desc:true}]:[{metric:{metricName:'sessions'},desc:true}],limit:String(Math.min(PAGE,want-offset)),offset:String(offset)});
   const rows:Obj[]=[];let currency:string|null=null;
   for(;;){const r=await d.post(DATA+id+':runReport',body(rows.length),{headers:{...headers,'content-type':'application/json'}}).catch(refused('the property '+id)) as Obj;
    currency=r?.metadata?.currencyCode??currency;
    const dh:string[]=(r?.dimensionHeaders||[]).map((h:Obj)=>String(h.name)),mh:string[]=(r?.metricHeaders||[]).map((h:Obj)=>String(h.name)),got:Obj[]=r?.rows||[];
    for(const x of got){const dv:Obj={},mv:Obj={};dh.forEach((n,i)=>{dv[n]=x.dimensionValues?.[i]?.value??null;});mh.forEach((n,i)=>{mv[n]=x.metricValues?.[i]?.value??null;});
     const row:Obj={id:'',property:id,date:dv.date?iso(String(dv.date)):null,channel:null,source:null,medium:null,landing_page:null,country:null};
     for(const [name,col] of BY[by])row[col]=dv[name]??null;
     for(const [name,col] of METRICS)row[col]=num(mv[name]);
     row.currency=currency;row.id=named([id,by,row.date||'all',...BY[by].map(([,col])=>String(row[col]??''))]);rows.push(row);}
    if(!got.length||rows.length>=want||rows.length>=(Number(r?.rowCount)||0))break;}
   return {title:'Google Analytics '+by.replace('_',' and ')+' report',source:'Google Analytics Data API v1beta (the connected account): property '+id,rows:rows.slice(0,want)};}),
]};
})();
