import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Harvest, studied 2026-12-22 from the documentation only (help.getharvest.com/api-v2: general overview,
// authentication, pagination, time entries, projects): there was no account to ask, so it was never asked live.
// A company's own Harvest, asked at https://api.harvestapp.com/v2/ with a personal access token as a bearer and the
// account's id in Harvest-Account-Id; every request names the program that asks (User-Agent), or it is refused
// (HTTP 400). Lists answer {<what>:[…], links:{next}}: up to 2,000 a page, the next page is the address in
// links.next, followed as given. Time entries come by the day the time was spent, and only those the token's user
// may see: all for an administrator, their own for a member. The contact Harvest requires in User-Agent is the
// connecting user's own choice (a setting): the platform does not put anyone's address there by itself.
export const harvest:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='HARVEST_ACCESS_TOKEN',BASE='https://api.harvestapp.com/v2/',PAGE=2000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const yes=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const DAY=/^\d{4}-\d{2}-\d{2}$/;
async function ask(c:ToolCtx,url:string,what:string):Promise<Obj>{
 const key=c.env(KEY),account=txt(c.settings?.account);
 if(!key)throw Error('Harvest is asked with a user\'s own token: ask through a connection (connection.connect({source: "harvest", secret: "<personal access token>", settings: {account: "<account id>", contact: "<a link or an email>"}})).');
 if(!account||!/^\d{1,12}$/.test(account))throw Error('A Harvest connection says the account: its id, the number shown beside the token where it was made (Harvest ID > Developers).');
 const contact=txt(c.settings?.contact);if(!contact||!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(contact))throw Error('A Harvest connection says a contact: Harvest refuses requests that do not say who to reach about them — the web address of whoever runs this, as a bare name ("data.acme.com"), chosen by the one who connects.');
 if(!url.startsWith(BASE))throw Error('Harvest gave a next page outside its own address; it was not followed.');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(url,{headers:{Authorization:'Bearer '+key,'Harvest-Account-Id':account,Accept:'application/json','User-Agent':'autonomous-data-platform (https://'+contact+')'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Harvest did not accept the token of this connection (HTTP 401): it is wrong, was deleted, or is not of this account. Its user connects again (Harvest ID > Developers > personal access tokens).');
  if(e.status===403)throw Error('The token\'s user may not see '+what+' (HTTP 403). '+e.message);
  if(e.status===404)throw Error('Harvest has no '+what+' for this account (HTTP 404): check the account id of the connection.');
  if(e.status===429)throw Error('Harvest is asked too fast (HTTP 429: 100 requests in 15 seconds). '+e.message);
  throw e;}
}
async function pages(c:ToolCtx,first:string,list:string,want:number,what:string):Promise<Obj[]>{const rows:Obj[]=[];let url=first;
 for(let i=0;i<200&&rows.length<want;i++){const r=await ask(c,url,what),got:Obj[]=Array.isArray(r?.[list])?r[list]:[];rows.push(...got);const next=txt(r?.links?.next);if(!next||!got.length)break;url=next;}
 return rows.slice(0,want);}
return {id:'harvest',name:'Harvest',description:'A company\'s own Harvest, read-only: the time its people tracked — who, for which client and project, on what task, how many hours, billable or not, billed or not — and its projects with their budgets, asked with a personal access token of one of its users through a connection.',available:env=>!!env(KEY),tools:[
 tool('time_entries','Time tracked, by the day it was spent, latest first: who, for which client and project, on what task, how many hours, whether billable and billed, at what rate, and what was noted.',
  {from:opt(str('Only time spent on or after this day, "2026-12-01".',10,DAY)),to:opt(str('Only time spent on or before this day.',10,DAY)),since:opt(str('Only entries changed since then: a day ("2026-12-01") or a moment.',40)),billed:opt(bool('true: only time already invoiced; false: only time not yet invoiced.')),count:opt(int('How many (default 2,000, up to 200,000). Each 2,000 are one request.',1,200000))},
  async(a,c)=>{if(a.from&&a.to&&a.to<a.from)throw Error('to is on or after from.');const want=a.count||2000,p=new URLSearchParams({per_page:String(Math.min(PAGE,want))});
   if(a.from)p.set('from',a.from);if(a.to)p.set('to',a.to);if(a.billed!==undefined)p.set('is_billed',String(a.billed));
   if(a.since){const t=Date.parse(DAY.test(a.since)?a.since+'T00:00:00Z':a.since);if(!Number.isFinite(t))throw Error('since is a day ("2026-12-01") or a moment ("2026-12-01T08:00:00Z").');p.set('updated_since',new Date(t).toISOString());}
   const l=await pages(c,BASE+'time_entries?'+p,'time_entries',want,'time entries');
   return {title:'Harvest time entries',source:'Harvest API (the connected account)',note:'Only the time the token\'s user may see: all of it for an administrator, their own for a member.',rows:l.map(e=>{const h=num(e.hours),r=num(e.billable_rate),k=num(e.cost_rate);
    return {id:String(e.id),day:txt(e.spent_date),person:txt(e.user?.name),client:txt(e.client?.name),project:txt(e.project?.name),task:txt(e.task?.name),hours:h,rounded_hours:num(e.rounded_hours),billable:yes(e.billable),billed:yes(e.is_billed),rate:r,billable_amount:e.billable===true&&h!==null&&r!==null?Math.round(h*r*100)/100:null,cost_rate:k,cost:h!==null&&k!==null?Math.round(h*k*100)/100:null,
     approval:txt(e.approval_status),running:yes(e.is_running),invoice:txt(e.invoice?.number),notes:txt(e.notes),created_at:txt(e.created_at),updated_at:txt(e.updated_at)};})};}),
 tool('projects','Projects, the newest first: for which client, whether active, billable or at a fixed fee, the budget and what it is counted in, the rate, the fee, and when it starts and ends.',
  {active:opt(bool('true: only active projects; false: only archived ones.')),count:opt(int('How many (default 2,000, up to 20,000).',1,20000))},
  async(a,c)=>{const want=a.count||2000,p=new URLSearchParams({per_page:String(Math.min(PAGE,want))});if(a.active!==undefined)p.set('is_active',String(a.active));
   const l=await pages(c,BASE+'projects?'+p,'projects',want,'the projects (an administrator, or a manager of projects, may)');
   return {title:'Harvest projects',source:'Harvest API (the connected account)',rows:l.map(x=>({id:String(x.id),name:txt(x.name),code:txt(x.code),client:txt(x.client?.name),currency:txt(x.currency)||txt(x.client?.currency),active:yes(x.is_active),billable:yes(x.is_billable),fixed_fee:yes(x.is_fixed_fee),bill_by:txt(x.bill_by),hourly_rate:num(x.hourly_rate),budget:num(x.budget),budget_by:txt(x.budget_by),budget_is_monthly:yes(x.budget_is_monthly),cost_budget:num(x.cost_budget),fee:num(x.fee),starts:txt(x.starts_on),ends:txt(x.ends_on),created_at:txt(x.created_at),updated_at:txt(x.updated_at)}))};}),
]};
})();
