import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// LinkedIn Ads, studied 2026-12-23 from learn.microsoft.com/en-us/linkedin/marketing (no account: never asked live).
// A user's own ad accounts, read through the versioned Marketing API with an access token of that member, sent as a
// Bearer token with the headers LinkedIn-Version (YYYYMM) and X-Restli-Protocol-Version: 2.0.0. Three questions:
// GET …/rest/adAccounts?q=search&pageSize=… answers {elements:[{id, name, currency, status, type, test}],
// metadata:{nextPageToken}}; GET …/rest/adAccounts/<id>/adCampaigns?q=search&pageSize=… the same of campaigns; and
// GET …/rest/adAnalytics?q=analytics&pivot=CAMPAIGN&timeGranularity=DAILY&dateRange=(start:(year:…,month:…,day:…),
// end:(…))&accounts=List(urn%3Ali%3AsponsoredAccount%3A<id>)&fields=… answers {elements:[{dateRange:{start:{year,
// month,day}}, pivotValues:["urn:li:sponsoredCampaign:<id>"], impressions, clicks, costInLocalCurrency: "19.91"}]}
// — one element a campaign and day, money as text, no next page and 15,000 elements at most. The parentheses, colons
// and commas of the Rest.li forms are sent as they are; only the colons of a URN are encoded.
export const linkedinAds:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='LINKEDIN_ADS_ACCESS_TOKEN',VERSION='202611',API='https://api.linkedin.com/rest/',PAGE=1000,MOST=15000;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DAY=/^\d{4}-\d{2}-\d{2}$/,ACCOUNT=/^\d{1,20}$/;
const headers=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('LinkedIn Ads is asked with a user\'s own key: ask through a connection (connection.connect({source: "linkedin_ads", secret: "<access token>", settings: {account: "<ad account number>"}})).');
 return {Authorization:'Bearer '+key,'LinkedIn-Version':VERSION,'X-Restli-Protocol-Version':'2.0.0'};};
const refused=(what:string)=>(e:unknown):never=>{
 if(!(e instanceof PublicHttpError))throw e;
 if(e.status===401)throw Error('LinkedIn did not accept the token of this connection (HTTP 401): it is wrong, has expired (a token lasts 60 days) or was revoked. Its user connects again with a current token.');
 if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): it needs the permissions r_ads and r_ads_reporting, and its member a role on the ad account. '+e.message);
 if(e.status===429)throw Error('LinkedIn is asked too much for now (HTTP 429): the day\'s calls of the app or the member are used up, or too many numbers were asked for within five minutes. Wait, then ask again — or for fewer days. '+e.message);
 if(e.status===426)throw Error('LinkedIn no longer serves the version '+VERSION+' of its Marketing API (HTTP 426): the platform needs a newer one. '+e.message);
 if(e.status===404)throw Error('LinkedIn knows no '+what+' (HTTP 404): check the ad account\'s number (accounts lists them). '+e.message);
 throw e;};
// One search, page after page, by the token LinkedIn gives for the next.
async function search(c:ToolCtx,path:string,want:number,what:string):Promise<Obj[]>{
 const h=headers(c),rows:Obj[]=[];let token='';
 while(rows.length<want){
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(API+path+'?q=search&pageSize='+Math.min(PAGE,want-rows.length)+(token?'&pageToken='+encodeURIComponent(token):''),{headers:h,noCache:true}).catch(refused(what)) as Obj;
  const got:Obj[]=Array.isArray(r?.elements)?r.elements:[];rows.push(...got);
  const next=r?.metadata?.nextPageToken;if(!next||!got.length||next===token)break;token=String(next);}
 return rows.slice(0,want);
}
const accountRow=(x:Obj)=>({id:String(x.id),name:txt(x.name),currency:txt(x.currency),status:txt(x.status),kind:txt(x.type),test:x.test===true?true:x.test===false?false:null});
const accounts=(c:ToolCtx,want:number)=>search(c,'adAccounts',want,'the list of ad accounts');
async function accountOf(c:ToolCtx,given:unknown):Promise<string>{
 const said=String(given||c.settings?.account||'').trim();
 if(said){if(!ACCOUNT.test(said))throw Error('account is the number of an ad account, "512345678" (accounts lists them).');return said;}
 const all=(await accounts(c,200)).map(accountRow);
 if(all.length===1)return all[0].id;
 if(!all.length)throw Error('The token of this connection reaches no ad account.');
 throw Error('The token of this connection reaches '+all.length+' ad accounts: say which with {account: "<number>"}, or connect with settings {"account": "<number>"}. '+all.slice(0,30).map(x=>x.id+' ('+x.name+')').join(', ')+'.');
}
const campaignRow=(account:string)=>(x:Obj)=>({id:String(x.id),account_id:account,name:txt(x.name),status:txt(x.status),kind:txt(x.type),cost_type:txt(x.costType),group_id:txt(x.campaignGroup)?.replace(/^urn:li:sponsoredCampaignGroup:/,'')??null});
const part=(d:string)=>{const [y,m,day]=d.split('-').map(Number);return '(year:'+y+',month:'+m+',day:'+day+')';};
const two=(n:unknown)=>String(n).padStart(2,'0');
const FIELDS=['dateRange','pivotValues','impressions','clicks','landingPageClicks','costInLocalCurrency','externalWebsiteConversions','conversionValueInLocalCurrency'];
return {id:'linkedin_ads',name:'LinkedIn Ads',description:'A user\'s own LinkedIn ad accounts, read-only: the accounts a token reaches, their campaigns, and what each campaign did each day — spend, impressions, clicks, conversions and their value.',available:env=>!!env(KEY),tools:[
 tool('accounts','The ad accounts the token reaches: name, currency, status, kind.',{count:opt(int('How many (default 200, up to 5,000).',1,5000))},
  async(a,c)=>({title:'LinkedIn ad accounts',source:'LinkedIn Marketing API '+VERSION+' (the connected account)',rows:(await accounts(c,a.count||200)).map(accountRow)})),
 tool('campaigns','The campaigns of one ad account: name, status, kind, how they are paid for.',
  {account:opt(str('The ad account, by its number (accounts lists them). Default: the connection\'s own, or the only one the token reaches.',20,ACCOUNT)),count:opt(int('How many (default 1000, up to 20,000).',1,20000))},
  async(a,c)=>{headers(c);const id=await accountOf(c,a.account);
   return {title:'LinkedIn Ads campaigns',source:'LinkedIn Marketing API '+VERSION+' (the connected account): ad account '+id,rows:(await search(c,'adAccounts/'+id+'/adCampaigns',a.count||1000,'the ad account '+id)).map(campaignRow(id))};}),
 tool('results','What the advertising of one ad account did each day, a row a campaign and day: spend, impressions, clicks, conversions and what they were worth.',
  {account:opt(str('The ad account, by its number (accounts lists them). Default: the connection\'s own, or the only one the token reaches.',20,ACCOUNT)),
   from:opt(str('First day, "2026-11-01", by UTC (default: 30 days up to to).',10,DAY)),to:opt(str('Last day, included (default: today).',10,DAY))},
  async(a,c)=>{const h=headers(c),id=await accountOf(c,a.account);
   const to=a.to||new Date().toISOString().slice(0,10),from=a.from||new Date(Date.parse(to+'T00:00:00Z')-29*86_400_000).toISOString().slice(0,10);if(from>to)throw Error('from is not after to.');
   const what='the ad account '+id;
   const url=API+'adAnalytics?q=analytics&pivot=CAMPAIGN&timeGranularity=DAILY&dateRange=(start:'+part(from)+',end:'+part(to)+')&accounts=List(urn%3Ali%3AsponsoredAccount%3A'+id+')&fields='+FIELDS.join(',');
   const r=await c.http.json(url,{headers:h,noCache:true}).catch(refused(what)) as Obj;const got:Obj[]=Array.isArray(r?.elements)?r.elements:[];
   // The names of the campaigns and the account's currency are not in the numbers: they are read beside them.
   const acct=await c.http.json(API+'adAccounts/'+id,{headers:h,noCache:true}).catch(refused(what)) as Obj;
   const names=new Map((got.length?await search(c,'adAccounts/'+id+'/adCampaigns',20000,what):[]).map(x=>[String(x.id),txt(x.name)]));
   return {title:'LinkedIn Ads campaign results by day',source:'LinkedIn Marketing API '+VERSION+' (the connected account): ad account '+id,
    ...(got.length>=MOST?{note:'LinkedIn gives 15,000 rows at most and no next page: this answer is cut. Ask for fewer days.'}:{}),
    rows:got.map(x=>{const s=x.dateRange?.start||{},date=s.year?s.year+'-'+two(s.month)+'-'+two(s.day):null,campaign=String((Array.isArray(x.pivotValues)?x.pivotValues[0]:'')||'').replace(/^urn:li:sponsoredCampaign:/,'');
     return {id:id+'-'+campaign+'-'+date,channel:'LinkedIn Ads',account_id:id,account:txt(acct?.name),campaign_id:campaign||null,campaign:names.get(campaign)??null,date,spend:num(x.costInLocalCurrency),impressions:num(x.impressions),clicks:num(x.clicks),landing_page_clicks:num(x.landingPageClicks),
      conversions:num(x.externalWebsiteConversions),conversion_value:num(x.conversionValueInLocalCurrency),currency:txt(acct?.currency)};})};}),
]};
})();
