import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Klaviyo, studied 2026-12-21 from developers.klaviyo.com/en/reference (no account: never asked live). A user's own
// account, asked with a private API key of theirs in the header "Authorization: Klaviyo-API-Key <key>", with the
// revision of the API pinned in the revision header. Answers are JSON:API: {data:[{type, id, attributes,
// relationships}], included:[…], links:{next}}; the next page is the address links.next gives, followed only while
// it stays at a.klaviyo.com. What a campaign's mail did (recipients, opens, clicks) is not on the campaign: it is
// asked for in one question sent as a body (POST /api/campaign-values-reports) over the last twelve months, which
// must name a conversion metric — the account's "Placed Order" metric where it has one, else its first — and is
// rationed hard (2 a minute, 225 a day).
export const klaviyo:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='KLAVIYO_API_KEY',REVISION='2026-10-15',HOST='https://a.klaviyo.com',JSONAPI='application/vnd.api+json';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const headersOf=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Klaviyo is asked with a user\'s own key: ask through a connection (connection.connect({source: "klaviyo", secret: "<private API key>"})).');
 return {Authorization:'Klaviyo-API-Key '+key,revision:REVISION,accept:JSONAPI};};
const refused=(scope:string)=>(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Klaviyo did not accept the key of this connection (HTTP 401): it is wrong or was deleted. Its user connects again with a current private key.');
 if(e instanceof PublicHttpError&&e.status===403)throw Error('The key of this connection may not read these (HTTP 403): it needs the scope '+scope+'. '+e.message);
 throw e;};
// One list, page after page. The key is sent on only to Klaviyo's own address.
async function pages(c:ToolCtx,path:string,p:URLSearchParams,want:number,scope:string):Promise<{data:Obj[];included:Obj[]}>{
 const headers=headersOf(c),data:Obj[]=[],included:Obj[]=[];let url=HOST+path+'?'+p;
 while(data.length<want){
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(url,{headers,noCache:true}).catch(refused(scope)) as Obj;
  const got:Obj[]=Array.isArray(r?.data)?r.data:[];data.push(...got);if(Array.isArray(r?.included))included.push(...r.included);
  const next=String(r?.links?.next||'');if(!next||!got.length||!next.startsWith(HOST+'/'))break;url=next;}
 return {data:data.slice(0,want),included};
}
const quoted=(v:string)=>'\''+v.replace(/\\/g,'\\\\').replace(/'/g,'\\\'')+'\'';
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;
const moment=(s:string)=>s.length===10?s+'T00:00:00Z':/(Z|[+-]\d{2}:\d{2})$/.test(s)?s:s+(s.length===16?':00Z':'Z');
const STATS=['recipients','delivered','opens','opens_unique','open_rate','clicks','clicks_unique','click_rate','unsubscribes','bounced'];
// What each campaign's mail did over the last twelve months, by campaign id — or why it could not be had.
async function values(c:ToolCtx):Promise<{by:Map<string,Obj>;why:string}>{
 const by=new Map<string,Obj>();
 try{
  const headers=headersOf(c),door=(await import('../door')).door();
  if(!door)return {by,why:'the numbers are asked in a body, which only a platform\'s door sends'};
  const metrics=(await c.http.json(HOST+'/api/metrics?'+new URLSearchParams({'fields[metric]':'name'}),{headers,noCache:true}) as Obj)?.data as Obj[]|undefined;
  const metric=(metrics||[]).find(m=>m?.attributes?.name==='Placed Order')||(metrics||[])[0];
  if(!metric)return {by,why:'the account has no metric to name as the conversion'};
  const r=await door.post(HOST+'/api/campaign-values-reports',{data:{type:'campaign-values-report',attributes:{statistics:STATS,timeframe:{key:'last_12_months'},conversion_metric_id:String(metric.id)}}},{headers:{...headers,'content-type':JSONAPI}}) as Obj;
  for(const x of (r?.data?.attributes?.results||[]) as Obj[]){const id=String(x?.groupings?.campaign_id||''),s:Obj=x?.statistics||{};if(!id)continue;
   // a campaign with several messages or channels is several results: their counts are added
   const sum:Obj=by.get(id)||{};for(const k of STATS)if(!k.endsWith('_rate')&&num(s[k])!==null)sum[k]=(sum[k]||0)+num(s[k])!;
   sum.n=(sum.n||0)+1;if(sum.n===1){sum.open_rate=num(s.open_rate);sum.click_rate=num(s.click_rate);}
   else{sum.open_rate=sum.delivered?sum.opens_unique/sum.delivered:null;sum.click_rate=sum.delivered?sum.clicks_unique/sum.delivered:null;}
   by.set(id,sum);}
  return {by,why:''};
 }catch(e){
  const status=e instanceof PublicHttpError?e.status:0;
  return {by,why:status===429?'Klaviyo rations these reports (2 a minute, 225 a day) and refused this one: ask again later':status===403?'the key needs the scopes campaigns:read and metrics:read for them':'Klaviyo did not give the report'+(status?' (HTTP '+status+')':'')};}
}
const out=(title:string,rows:Obj[],note?:string)=>({title,source:'Klaviyo API '+REVISION+' (the connected account)',...(note?{note}:{}),rows});
const count=opt(int('How many, newest first (default 100, up to 50,000).',1,50000));
return {id:'klaviyo',name:'Klaviyo',description:'A user\'s own Klaviyo account, read-only: profiles (the people it knows) and campaigns with what was sent, opened and clicked, asked with that account\'s private API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('profiles','Profiles — the people the account knows — newest first: address, name, place.',
  {email:opt(str('Only the profile with this email.',320)),from:opt(str('Created after this day or moment (UTC), e.g. "2026-01-01".',30,DATE)),count},
  async(a,c)=>{const p=new URLSearchParams({'page[size]':'100',sort:'-created'});
   const filters=[a.email&&'equals(email,'+quoted(a.email)+')',a.from&&'greater-than(created,'+moment(a.from)+')'].filter(Boolean) as string[];
   if(filters.length)p.set('filter',filters.length>1?'and('+filters.join(',')+')':filters[0]);
   return out('Klaviyo profiles',(await pages(c,'/api/profiles',p,a.count||100,'profiles:read')).data.map(x=>{const t:Obj=x.attributes||{},l:Obj=t.location||{};
    return {id:x.id,email:txt(t.email),phone:txt(t.phone_number),first_name:txt(t.first_name),last_name:txt(t.last_name),name:[t.first_name,t.last_name].filter(Boolean).join(' ')||null,organization:txt(t.organization),title:txt(t.title),locale:txt(t.locale),
     city:txt(l.city),region:txt(l.region),country:txt(l.country),zip:txt(l.zip),timezone:txt(l.timezone),external_id:txt(t.external_id),created_at:txt(t.created),updated_at:txt(t.updated),last_event_at:txt(t.last_event_date)};}));}),
 tool('campaigns','Campaigns, newest first: name, status, when it was sent, and — for those of the last twelve months — to how many, and how many opened and clicked.',
  {archived:opt(bool('true: only archived campaigns; false: only those that are not.')),stats:opt(bool('false: leave the numbers (recipients, opens, clicks) out and spare the rationed report. Default true.')),count},
  async(a,c)=>{const p=new URLSearchParams({'page[size]':'100',sort:'-created_at',include:'campaign-messages'});
   if(a.archived!==undefined)p.set('filter','equals(archived,'+String(a.archived)+')');
   const {data,included}=await pages(c,'/api/campaigns',p,a.count||100,'campaigns:read');
   const messages=new Map(included.filter(i=>i?.type==='campaign-message').map(i=>[String(i.id),i]));
   const v=a.stats===false||!data.length?{by:new Map<string,Obj>(),why:''}:await values(c);
   return out('Klaviyo campaigns',data.map(x=>{const t:Obj=x.attributes||{},d:Obj=t.definition||{},ids:Obj[]=x.relationships?.['campaign-messages']?.data||[];
    const m:Obj=messages.get(String(ids[0]?.id))?.attributes?.definition||{},s:Obj=v.by.get(String(x.id))||{};
    return {id:x.id,name:txt(d.name),status:txt(m.status),archived:d.archived??null,description:txt(d.description),messages:ids.length,sent_at:txt(m.send_options?.send_time),created_at:txt(t.created_at),updated_at:txt(t.updated_at),
     recipients:s.recipients??null,delivered:s.delivered??null,opens:s.opens??null,unique_opens:s.opens_unique??null,open_rate:s.open_rate??null,clicks:s.clicks??null,unique_clicks:s.clicks_unique??null,click_rate:s.click_rate??null,unsubscribes:s.unsubscribes??null,bounced:s.bounced??null};}),
    v.why?'The numbers of the campaigns are empty: '+v.why+'.':undefined);}),
]};
})();
