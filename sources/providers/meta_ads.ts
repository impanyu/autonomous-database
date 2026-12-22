import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Meta Ads (Facebook and Instagram advertising), studied 2026-12-21 from developers.facebook.com/docs/marketing-api
// (no account: never asked live). A user's own ad accounts, read through the Marketing API at the version v27.0 of
// the Graph API with an access token the user made (a system user's, allowed ads_read), sent as a Bearer token and
// never in an address. GET …/v27.0/me/adaccounts lists the ad accounts the token reaches; GET
// …/v27.0/act_<account>/insights?level=campaign&time_increment=1&time_range={"since":…,"until":…}&fields=… answers
// {data:[{…, date_start, date_stop}], paging:{cursors:{after}, next}}: one object a campaign (ad set, ad) and day,
// every number as text, spend in the account's currency. What people did after an ad is two lists, actions (how
// many) and action_values (what they were worth), each [{action_type, value}]. The next page is after=<cursor>
// while the answer has paging.next. A refusal is HTTP 400 with {error:{message, type, code, error_subcode}}.
export const metaAds:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='META_ADS_ACCESS_TOKEN',VERSION='v27.0',API='https://graph.facebook.com/'+VERSION+'/',PAGE=500;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DAY=/^\d{4}-\d{2}-\d{2}$/,ACCOUNT=/^(act_)?\d{1,20}$/;
const STATUS:Record<string,string>={1:'active',2:'disabled',3:'unsettled',7:'pending_risk_review',8:'pending_settlement',9:'in_grace_period',100:'pending_closure',101:'closed'};
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Meta Ads is asked with a user\'s own key: ask through a connection (connection.connect({source: "meta_ads", secret: "<access token>", settings: {account: "<ad account number>"}})).');
 return {Authorization:'Bearer '+key};};
// Meta answers nearly every refusal with HTTP 400; the code inside says which it is.
const refused=(what:string)=>(e:unknown):never=>{
 if(!(e instanceof PublicHttpError))throw e;const code=Number(/"code"\s*:\s*(\d+)/.exec(e.message)?.[1]);
 if(code===190||code===102||e.status===401)throw Error('Meta did not accept the token of this connection (error 190): it is wrong, has expired or was withdrawn. Its user connects again with a current token.');
 if(code===10||code===3||(code>=200&&code<=299)||e.status===403)throw Error('The token of this connection may not read '+what+' (Meta error '+(code||e.status)+'): it needs the permission ads_read, and its user a role on the ad account. '+e.message);
 if([4,17,613,80000,80004].includes(code)||e.status===429)throw Error('Meta is asked too fast for this ad account (error '+(code||e.status)+'): wait, then ask again — or for fewer days at a time. '+e.message);
 if(code===100&&/ad account|act_|does not exist|missing permissions/i.test(e.message))throw Error('Meta knows no '+what+' that this token may read (error 100): check the ad account\'s number (accounts lists them). '+e.message);
 throw e;};
// One list, page after page, by the cursor — never by the address Meta gives for the next page, which holds the token.
async function list(c:ToolCtx,path:string,params:Record<string,string>,want:number,what:string):Promise<Obj[]>{
 const headers=auth(c),rows:Obj[]=[];let after='';
 while(rows.length<want){
  const p=new URLSearchParams({...params,limit:String(Math.min(PAGE,want-rows.length))});if(after)p.set('after',after);
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(API+path+'?'+p,{headers,noCache:true}).catch(refused(what)) as Obj;
  const got:Obj[]=Array.isArray(r?.data)?r.data:[];rows.push(...got);
  const next=r?.paging?.cursors?.after;if(!r?.paging?.next||!next||next===after)break;after=String(next);}
 return rows.slice(0,want);
}
const accountRow=(x:Obj)=>({id:txt(x.account_id)||String(x.id||'').replace(/^act_/,''),name:txt(x.name),currency:txt(x.currency),status:x.account_status===undefined||x.account_status===null?null:STATUS[String(x.account_status)]||String(x.account_status),timezone:txt(x.timezone_name),business:txt(x.business_name)});
const accounts=(c:ToolCtx,want:number)=>list(c,'me/adaccounts',{fields:'account_id,name,currency,account_status,timezone_name,business_name'},want,'the list of ad accounts');
// Which ad account: the one named, the connection's own, or the only one the token reaches.
async function accountOf(c:ToolCtx,given:unknown):Promise<string>{
 const said=String(given||c.settings?.account||'').trim();
 if(said){if(!ACCOUNT.test(said))throw Error('account is the number of an ad account, "1234567890" or "act_1234567890" (accounts lists them).');return said.replace(/^act_/,'');}
 const all=(await accounts(c,200)).map(accountRow);
 if(all.length===1)return String(all[0].id);
 if(!all.length)throw Error('The token of this connection reaches no ad account.');
 throw Error('The token of this connection reaches '+all.length+' ad accounts: say which with {account: "<number>"}, or connect with settings {"account": "<number>"}. '+all.slice(0,30).map(x=>x.id+' ('+x.name+')').join(', ')+'.');
}
// Purchases are counted under several names that overlap (all channels together, the website's pixel alone): one is
// taken, the widest there is, and they are never added up.
const PURCHASE=['omni_purchase','purchase','offsite_conversion.fb_pixel_purchase'];
const purchase=(listOf:unknown):number|null=>{if(!Array.isArray(listOf))return null;for(const t of PURCHASE){const hit=listOf.find((x:Obj)=>x?.action_type===t);if(hit)return num(hit.value);}return null;};
const LEVEL:Record<string,string[]>={campaign:['campaign_id','campaign_name'],adset:['campaign_id','campaign_name','adset_id','adset_name'],ad:['campaign_id','campaign_name','adset_id','adset_name','ad_id','ad_name']};
return {id:'meta_ads',name:'Meta Ads',description:'A user\'s own Meta (Facebook and Instagram) ad accounts, read-only: the accounts a token reaches, and what each campaign, ad set or ad did each day — spend, impressions, clicks, purchases and their value.',available:env=>!!env(KEY),tools:[
 tool('accounts','The ad accounts the token reaches: name, currency, status, time zone, the business each belongs to.',{count:opt(int('How many (default 200, up to 5,000).',1,5000))},
  async(a,c)=>({title:'Meta ad accounts',source:'Meta Marketing API '+VERSION+' (the connected account)',rows:(await accounts(c,a.count||200)).map(accountRow)})),
 tool('insights','What the advertising of one ad account did each day, a row a campaign (or ad set, or ad) and day: spend, impressions, clicks, people reached, purchases and what they were worth.',
  {account:opt(str('The ad account, by its number (accounts lists them). Default: the connection\'s own, or the only one the token reaches.',30,ACCOUNT)),
   level:opt(oneOf(['campaign','adset','ad'],'What a row is of, beside the day: campaign (default), adset or ad.')),
   from:opt(str('First day, "2026-11-01", by the ad account\'s clock (default: 30 days up to to; with neither, the last 30 days).',10,DAY)),to:opt(str('Last day, included (default: today).',10,DAY)),
   count:opt(int('How many rows (default 1000, up to 50,000).',1,50000))},
  async(a,c)=>{auth(c);const level=String(a.level||'campaign'),id=await accountOf(c,a.account);
   const to=a.to||new Date().toISOString().slice(0,10),from=a.from||new Date(Date.parse(to+'T00:00:00Z')-29*86_400_000).toISOString().slice(0,10);if(from>to)throw Error('from is not after to.');
   const when:Record<string,string>=a.from||a.to?{time_range:JSON.stringify({since:from,until:to})}:{date_preset:'last_30d'};
   const got=await list(c,'act_'+id+'/insights',{level,time_increment:'1',...when,fields:['account_id','account_name','account_currency',...LEVEL[level],'spend','impressions','clicks','inline_link_clicks','reach','actions','action_values'].join(',')},a.count||1000,'the ad account '+id);
   return {title:'Meta Ads '+level+' insights by day',source:'Meta Marketing API '+VERSION+' (the connected account): ad account '+id,rows:got.map(x=>{const date=txt(x.date_start);
    return {id:id+'-'+String(x[level+'_id']??'')+'-'+date,channel:'Meta Ads',account_id:txt(x.account_id)||id,account:txt(x.account_name),campaign_id:txt(x.campaign_id),campaign:txt(x.campaign_name),adset_id:txt(x.adset_id),adset:txt(x.adset_name),ad_id:txt(x.ad_id),ad:txt(x.ad_name),date,
     spend:num(x.spend),impressions:num(x.impressions),clicks:num(x.clicks),link_clicks:num(x.inline_link_clicks),reach:num(x.reach),purchases:purchase(x.actions),purchase_value:purchase(x.action_values),currency:txt(x.account_currency)};})};}),
]};
})();
