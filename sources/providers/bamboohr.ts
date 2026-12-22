import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// BambooHR, studied 2026-12-22 from the documentation only (documentation.bamboohr.com: getting started, API details,
// list of field names, list employees, list time off requests, past changes): there was no account to ask, so it was
// never asked live. A company's own BambooHR, asked at https://{domain}.bamboohr.com/api/v1/ with an API key of one
// of its users as the name of HTTP Basic and "x" as the password, Accept: application/json. Employees answer
// {data:[…], meta:{page:{nextCursor}}}: 250 a page (page[limit], 2,500 at most), the next page is
// page[after]=<nextCursor>; beyond a few fields of its own a row has only the fields asked for by name (fields), and
// one the key's user may not read comes back empty, named in _restrictedFields. Pay, birth dates and identity
// numbers are never asked for. Time off answers a plain list, for a span of days both ends of which are said.
export const bamboohr:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='BAMBOOHR_API_KEY',PAGE=250;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''||v==='0000-00-00'?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const DAY=/^\d{4}-\d{2}-\d{2}$/,DOMAIN=/^[a-z0-9][a-z0-9-]{0,62}$/i;
const FIELDS=['displayName','workEmail','jobTitle','department','division','location','supervisor','hireDate','terminationDate','employmentHistoryStatus','city','state','country'];
async function ask(c:ToolCtx,path:string,what:string):Promise<unknown>{
 const key=c.env(KEY),domain=txt(c.settings?.domain);
 if(!key)throw Error('BambooHR is asked with a user\'s own key: ask through a connection (connection.connect({source: "bamboohr", secret: "<API key>", settings: {domain: "<the company\'s part of its address>"}})).');
 if(!domain||!DOMAIN.test(domain))throw Error('A BambooHR connection says the company\'s domain: the first part of its address — "acme" of acme.bamboohr.com.');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://'+domain+'.bamboohr.com/api/v1/'+path,{headers:{Authorization:'Basic '+Buffer.from(key+':x').toString('base64'),Accept:'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('BambooHR did not accept the key of this connection (HTTP 401): it is wrong or was deleted. Its user connects again with a current key (the user menu > API Keys).');
  if(e.status===403)throw Error('The key\'s user may not see '+what+' (HTTP 403), or the key was refused too often and is shut out for a while. '+e.message);
  if(e.status===404)throw Error('BambooHR has no '+what+' at this address (HTTP 404): check the domain of the connection.');
  if(e.status===429||e.status===503)throw Error('BambooHR is asked too fast, or is out for a while (HTTP '+e.status+'). '+e.message);
  throw e;}
}
return {id:'bamboohr',name:'BambooHR',description:'A company\'s own BambooHR, read-only: its employees — name, job, department, location, manager, when they were hired and when they left — and the time off they asked for, asked with the API key of one of its users through a connection. Pay, birth dates and identity numbers are never read.',available:env=>!!env(KEY),tools:[
 tool('employees','Employees, by last name: each one\'s name, work email, job, department, division, location, manager, whether still with the company, and the days they were hired and left. Those who left are among them unless active says otherwise.',
  {active:opt(bool('true: only those with the company now; false: only those who left. Left out: both.')),count:opt(int('How many (default 2,000, up to 100,000). Each 250 is one request.',1,100000))},
  async(a,c)=>{const want=a.count||2000,rows:Obj[]=[],hidden=new Set<string>();let after='';
   while(rows.length<want){const p=new URLSearchParams({fields:FIELDS.join(','),sort:'lastName,firstName'});p.set('page[limit]',String(Math.min(PAGE,want-rows.length)));if(after)p.set('page[after]',after);if(a.active!==undefined)p.set('filter[status]',a.active?'active':'inactive');
    const r=await ask(c,'employees?'+p,'the employees') as Obj;const got:Obj[]=Array.isArray(r?.data)?r.data:[];rows.push(...got);for(const e of got)for(const f of (Array.isArray(e?._restrictedFields)?e._restrictedFields:[]))hidden.add(String(f));
    after=String(r?.meta?.page?.nextCursor||'');if(!after||!got.length)break;}
   return {title:'BambooHR employees',source:'BambooHR API (the connected company)',...(hidden.size?{note:'The key\'s user may not read '+[...hidden].sort().join(', ')+': those come back empty.'}:{}),rows:rows.slice(0,want).map(e=>{const st=txt(e.status);
    return {id:String(e.employeeId??e.id),name:txt(e.displayName)||[e.preferredName||e.firstName,e.lastName].filter(Boolean).join(' ')||null,first_name:txt(e.firstName),last_name:txt(e.lastName),preferred_name:txt(e.preferredName),email:txt(e.workEmail),job_title:txt(e.jobTitle)||txt(e.jobTitleName),department:txt(e.department),division:txt(e.division),location:txt(e.location),manager:txt(e.supervisor),
     status:st,active:st?st.toLowerCase()==='active':null,employment:txt(e.employmentHistoryStatus),city:txt(e.city),state:txt(e.state),country:txt(e.country),hired:txt(e.hireDate),left:txt(e.terminationDate)};})};}),
 tool('time_off','Time off asked for that falls within a span of days (left out: from a year ago to half a year from now): who, what kind (vacation, sick …), from when to when, how many days or hours, and whether it was approved.',
  {from:opt(str('The first day of the span, "2026-12-01". Left out: a year ago.',10,DAY)),to:opt(str('The last day of the span. Left out: half a year from now.',10,DAY)),status:opt(str('Only requests in this state: approved, denied, requested, canceled or superceded; several with commas.',60,/^(approved|denied|requested|canceled|superceded)(,(approved|denied|requested|canceled|superceded))*$/))},
  async(a,c)=>{const iso=(ms:number)=>new Date(ms).toISOString().slice(0,10),from=a.from||iso(Date.now()-365*864e5),to=a.to||iso(Date.now()+183*864e5);if(to<from)throw Error('to is on or after from.');const p=new URLSearchParams({start:from,end:to});if(a.status)p.set('status',a.status);
   const r=await ask(c,'time_off/requests?'+p,'time off');const l:Obj[]=Array.isArray(r)?r as Obj[]:[];
   return {title:'BambooHR time off',source:'BambooHR API (the connected company)',note:'Only requests the key\'s user may see: for others BambooHR answers with nothing, not with a refusal.',rows:l.map(x=>({id:String(x.id),employee_id:txt(x.employeeId),name:txt(x.name),kind:txt(x.type?.name),status:txt(x.status?.status),starts:txt(x.start),ends:txt(x.end),amount:num(x.amount?.amount),unit:txt(x.amount?.unit),asked_on:txt(x.created),decided_on:txt(x.status?.lastChanged),note:txt(x.notes?.employee)}))};}),
]};
})();
