import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Pipedrive, studied 2026-12-22 from the documentation only (developers.pipedrive.com/docs/api/v1: Deals, Persons,
// Organizations, Stages, Pipelines — their v2 lists; pipedrive.readme.io: authentication, requests, pagination, rate
// limiting, the v2 migration guide, HTTP status codes; the item types of the publisher's own client, generated from
// the v2 specification): there was no account to ask, so it was never asked live. A user's own sales account, asked at
// https://<company domain>.pipedrive.com/api/v2/ with that user's API token in the header x-api-token. Every list is
// answered {success, data:[…], additional_data:{next_cursor}}: 500 a page at most (limit), the next page is
// cursor=<next_cursor> until it is null. In v2 person_id, org_id, owner_id, stage_id and pipeline_id are plain ids,
// and times are RFC 3339. A deal names its stage and pipeline by id only: both lists are read once and the names put in.
export const pipedrive:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='PIPEDRIVE_API_TOKEN',PAGE=500;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
type Account={root:string;headers:Record<string,string>};
function open(c:ToolCtx):Account{
 const key=c.env(KEY);
 if(!key)throw Error('Pipedrive is asked with a user\'s own token: ask through a connection (connection.connect({source: "pipedrive", secret: "<API token>", settings: {domain: "<yours>"}})).');
 const sub=String(c.settings?.domain||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\.pipedrive\.com.*$/,'');
 if(!/^[a-z0-9][a-z0-9-]{0,62}$/.test(sub))throw Error('The connection does not say which Pipedrive account: settings {domain: "<yours>"}, the first part of its address (yours.pipedrive.com).');
 return {root:'https://'+sub+'.pipedrive.com/api/v2/',headers:{'x-api-token':key}};
}
// One list by cursor, page after page.
async function list(c:ToolCtx,path:string,want:number,filters:Record<string,unknown>):Promise<Obj[]>{
 const acc=open(c),rows:Obj[]=[];let cursor='';
 while(rows.length<want){
  const p=new URLSearchParams({limit:String(Math.min(PAGE,want-rows.length))});
  for(const [k,v] of Object.entries(filters))if(v!==undefined&&v!==null&&v!=='')p.set(k,String(v));
  if(cursor)p.set('cursor',cursor);
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(acc.root+path+'?'+p,{headers:acc.headers,noCache:true}).catch((e:unknown)=>{
   if(e instanceof PublicHttpError&&e.status===401)throw Error('Pipedrive did not accept the token of this connection (HTTP 401): it is wrong or was replaced by a new one. Its user connects again with the current token (Personal preferences > API).');
   if(e instanceof PublicHttpError&&e.status===403)throw Error('Pipedrive did not allow this (HTTP 403): the token\'s user may not see '+path+', or the account was asked too much. '+e.message);
   if(e instanceof PublicHttpError&&e.status===404)throw Error('There is no Pipedrive account at this connection\'s address (HTTP 404): check settings {domain}, the first part of yours.pipedrive.com.');
   if(e instanceof PublicHttpError&&e.status===429)throw Error('Pipedrive is asked too fast, or the account\'s budget of the day is spent (HTTP 429): it is renewed at midnight. '+e.message);
   throw e;}) as Obj;
  const got:Obj[]=Array.isArray(r?.data)?r.data:[];rows.push(...got);
  const next=r?.additional_data?.next_cursor;if(!next||!got.length)break;cursor=String(next);}
 return rows.slice(0,want);
}
const moment=(s:string)=>s.length===10?s+'T00:00:00Z':s;
const first=(l:unknown):string|null=>{const a=Array.isArray(l)?l as Obj[]:[];return txt((a.find(x=>x?.primary)||a[0])?.value);};
const stamps=(x:Obj)=>({created_at:txt(x.add_time),updated_at:txt(x.update_time)});
const count=opt(int('How many (default 500, up to 50,000). Each 500 is one request.',1,50000));
const since=opt(str('Only those changed since this day or moment (UTC), "2026-11-01" or "2026-11-01T08:00:00Z".',20,DATE));
const out=(title:string,rows:Obj[])=>({title,source:'Pipedrive API v2 (the connected account)',rows});
async function stagesOf(c:ToolCtx):Promise<Obj[]>{
 const pipes=new Map((await list(c,'pipelines',10000,{})).map(p=>[String(p.id),p]));
 return (await list(c,'stages',10000,{})).map(s=>({id:String(s.id),name:txt(s.name),pipeline_id:txt(s.pipeline_id),pipeline:txt(pipes.get(String(s.pipeline_id))?.name),position:num(s.order_nr),
  probability:num(s.deal_probability)===null?null:Math.round(Number(s.deal_probability))/100,rots_after_days:s.is_deal_rot_enabled?num(s.days_to_rotten):null,deleted:s.is_deleted??null,...stamps(s)}));
}
return {id:'pipedrive',name:'Pipedrive',description:'A user\'s own Pipedrive sales account, read-only: its deals with their stage and pipeline by name, the people and organizations, and the stages of each pipeline, asked with that user\'s API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('deals','Deals, oldest first: what each is worth, its stage and pipeline by name, whether it is open, won or lost, and when.',
  {status:opt(oneOf(['open','won','lost','deleted'],'Only deals in this state (default: every one not deleted).')),since,count},
  async(a,c)=>{const deals=await list(c,'deals',a.count||500,{status:a.status,updated_since:a.since?moment(a.since):undefined});
   const stages=deals.length?new Map((await stagesOf(c)).map(s=>[s.id,s])):new Map<string,Obj>();
   return out('Pipedrive deals',deals.map(x=>{const s=stages.get(String(x.stage_id)),st=txt(x.status),own=num(x.probability);
    return {id:String(x.id),name:txt(x.title),amount:num(x.value),currency:txt(x.currency),status:st,stage:s?.name??null,stage_id:txt(x.stage_id),pipeline:s?.pipeline??null,pipeline_id:txt(x.pipeline_id),
     probability:st==='won'?1:st==='lost'?0:own!==null?own/100:s?.probability??null,closed:st===null?null:st==='won'||st==='lost',won:st===null?null:st==='won',
     close_date:txt(x.won_time||x.lost_time||x.close_time||x.expected_close_date),expected_close_date:txt(x.expected_close_date),won_at:txt(x.won_time),lost_at:txt(x.lost_time),lost_reason:txt(x.lost_reason),
     person_id:txt(x.person_id),organization_id:txt(x.org_id),owner_id:txt(x.owner_id),origin:txt(x.origin),archived:x.is_archived??null,deleted:x.is_deleted??null,stage_changed_at:txt(x.stage_change_time),...stamps(x)};}));}),
 tool('persons','People — the contacts of the account — oldest first: name, how to reach them, the organization they belong to.',{since,count},
  async(a,c)=>out('Pipedrive persons',(await list(c,'persons',a.count||500,{updated_since:a.since?moment(a.since):undefined})).map(x=>{const ad:Obj=x.postal_address||{};
   return {id:String(x.id),name:txt(x.name),first_name:txt(x.first_name),last_name:txt(x.last_name),email:first(x.emails),phone:first(x.phones),job_title:txt(x.job_title),organization_id:txt(x.org_id),
    city:txt(ad.locality),region:txt(ad.admin_area_level_1),country:txt(ad.country),zip:txt(ad.postal_code),owner_id:txt(x.owner_id),deleted:x.is_deleted??null,...stamps(x)};}))),
 tool('organizations','Organizations — the companies of the account — oldest first: name, address, size.',{since,count},
  async(a,c)=>out('Pipedrive organizations',(await list(c,'organizations',a.count||500,{updated_since:a.since?moment(a.since):undefined})).map(x=>{const ad:Obj=x.address||{};
   return {id:String(x.id),name:txt(x.name),website:txt(x.website),linkedin:txt(x.linkedin),address:txt(ad.value),city:txt(ad.locality),region:txt(ad.admin_area_level_1),country:txt(ad.country),zip:txt(ad.postal_code),
    employees:num(x.employee_count),annual_revenue:num(x.annual_revenue),owner_id:txt(x.owner_id),deleted:x.is_deleted??null,...stamps(x)};}))),
 tool('stages','The stages of every pipeline, in order: the steps a deal moves along and the chance of winning each carries.',{},
  async(_a,c)=>out('Pipedrive stages',(await stagesOf(c)).sort((x,y)=>String(x.pipeline_id).localeCompare(String(y.pipeline_id),'en',{numeric:true})||(x.position??0)-(y.position??0)))),
]};
})();
