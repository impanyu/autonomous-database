import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Gusto, studied 2027-01-01 from the documentation only (see specs/payroll.ts) — never asked live.
// GET api.gusto.com/v1/token_info says which company the token is for; then /v1/companies/{id}/employees and
// …/payrolls, pages by page and per, each request naming the version of the API its fields were read from.
type Obj=Record<string,any>;
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const DAY=/^\d{4}-\d{2}-\d{2}$/,num=(v:unknown):number|null=>{const n=typeof v==='number'?v:typeof v==='string'&&v.trim()!==''?Number(v):NaN;return Number.isFinite(n)?n:null;};

export const gusto:ProviderDef=(()=>{
const KEY='GUSTO_ACCESS_TOKEN',API='https://api.gusto.com/v1/',VERSION='2026-12-01';
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Gusto is asked with a company\'s own account: ask through a connection (connection.begin({source: "gusto"}) gives the address where its administrator signs in).');
 return {Authorization:'Bearer '+key,'X-Gusto-API-Version':VERSION};};
const ask=(c:ToolCtx,path:string):Promise<any>=>c.http.json(API+path,{headers:auth(c),noCache:true}).catch((e:unknown)=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Gusto did not accept this connection (HTTP 401): access was withdrawn or ran out. Its administrator signs in again.');
 if(e instanceof PublicHttpError&&e.status===403)throw Error('Gusto did not allow this (HTTP 403): the application was not given the permission to read it.');
 throw e;});
const company=async(c:ToolCtx):Promise<string>=>{const t=await ask(c,'token_info') as Obj;
 if(t?.resource?.type!=='Company'||typeof t.resource.uuid!=='string'||!/^[A-Za-z0-9-]{8,64}$/.test(t.resource.uuid))throw Error('This sign-in is not for a company: Gusto is connected by a company\'s administrator.');return t.resource.uuid;};
const pages=async(c:ToolCtx,path:string,p:Record<string,string>,per:number,want:number):Promise<Obj[]>=>{const rows:Obj[]=[];
 for(let page=1;rows.length<want&&page<=1000;page++){const r=await ask(c,path+'?'+new URLSearchParams({...p,page:String(page),per:String(per)}));const got:Obj[]=Array.isArray(r)?r:[];rows.push(...got);if(got.length<per)break;}
 return rows.slice(0,want);};
return {id:'gusto',name:'Gusto',description:'A company\'s own Gusto: its employees with their job, and its payrolls with their dates and totals.',tools:[
 tool('employees','The people the company employs: name, work email, department, job, when hired, and whether they still work there.',
  {left:opt(bool('true: only those who have left; false: only those who have not. Default: both.')),count:opt(int('How many employees (default 1000, up to 20,000).',1,20000))},
  async(a,c)=>{const id=await company(c),rows=await pages(c,'companies/'+id+'/employees',a.left===undefined?{}:{terminated:String(a.left)},25,a.count||1000);
   return {title:'Gusto employees',source:'Gusto API '+VERSION+' (the connected company)',rows:rows.map(e=>{const jobs:Obj[]=Array.isArray(e.jobs)?e.jobs:[],job=jobs.find(j=>j?.primary===true)||jobs[0]||{};
    return {id:e.uuid??null,first_name:e.first_name??null,last_name:e.last_name??null,work_email:e.work_email??null,email:e.email??null,department:e.department??null,title:job.title??e.title??null,hired:job.hire_date??null,
     rate:num(job.rate),per:job.payment_unit??null,status:e.current_employment_status??null,left:e.terminated===true,onboarded:e.onboarded===true};})};}),
 tool('payrolls','The company\'s processed regular payrolls between two days: the period paid for, the day of the cheques, and what it came to.',
  {from:opt(str('From this day (2026-07-01). Default: six months back.',10,DAY)),to:opt(str('To this day, no more than a year after from. Default: today.',10,DAY)),count:opt(int('How many payrolls (default 100, up to 2,000).',1,2000))},
  async(a,c)=>{if(a.from&&a.to&&!(a.from<=a.to))throw Error('from must not be after to.');if(a.from&&a.to&&Date.parse(a.to)-Date.parse(a.from)>366*86400000)throw Error('from and to may be at most a year apart: ask year by year.');
   const id=await company(c),p:Record<string,string>={};if(a.from)p.start_date=a.from;if(a.to)p.end_date=a.to;const rows=await pages(c,'companies/'+id+'/payrolls',p,100,a.count||100);
   return {title:'Gusto payrolls',source:'Gusto API '+VERSION+' (the connected company)'+(a.from?', from '+a.from:'')+(a.to?' to '+a.to:''),rows:rows.map(x=>({id:x.uuid??x.payroll_uuid??null,period_start:x.pay_period?.start_date??null,period_end:x.pay_period?.end_date??null,check_date:x.check_date??null,
    processed:x.processed===true,processed_date:x.processed_date??null,off_cycle:x.off_cycle===true,gross_pay:num(x.totals?.gross_pay),net_pay:num(x.totals?.net_pay),employer_taxes:num(x.totals?.employer_taxes),employee_taxes:num(x.totals?.employee_taxes)}))};}),
]};
})();
