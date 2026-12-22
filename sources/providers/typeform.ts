import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Typeform, studied 2026-12-22 from the documentation only (www.typeform.com/developers: get started, personal access
// token, scopes, Retrieve forms, Retrieve form, Create form for the kinds of question, Retrieve responses, the
// explanation of a response's JSON, troubleshooting): there was no account to ask, so it was never asked live. A
// user's own forms, asked at https://api.typeform.com (api.eu.typeform.com for accounts kept in Europe) with a
// personal access token of theirs in the Authorization header. GET /forms answers {total_items, page_count,
// items:[…]}, 200 a page at most (page_size), the next is page=<n+1>. GET /forms/<id>/responses answers
// {total_items, items:[…]}, the last submitted first; the documentation names cursors but not what they are made of,
// so the older ones are asked by time instead: until=<when the oldest read was submitted>, those already read left
// out. An answer names its question by id and ref only: the form is read once for the questions' words. Each answer
// keeps its value under the name of its kind (text, email, number, boolean, date, choice.label, choices.labels …).
// Two requests a second for an account at most.
export const typeform:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='TYPEFORM_ACCESS_TOKEN',HOSTS=['api','api.eu'],PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z?)?$/,FORM=/^[A-Za-z0-9_-]{4,40}$/;
const at=(v:unknown):string|null=>{const s=txt(v);return !s||s.startsWith('0001-')?null:s;};
async function ask(c:ToolCtx,path:string,q:Record<string,string>,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Typeform is asked with a user\'s own token: ask through a connection (connection.connect({source: "typeform", secret: "<personal access token>", settings: {host: "api"}})).');
 const host=String(c.settings?.host||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\.typeform\.com.*$/,'');
 if(!HOSTS.includes(host))throw Error('The connection does not say where the account is kept: settings {host: "api"}, or {host: "api.eu"} for an account kept in Europe.');
 const qs=new URLSearchParams(q).toString();
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 return await c.http.json('https://'+host+'.typeform.com/'+path+(qs?'?'+qs:''),{headers:{Authorization:'Bearer '+key},noCache:true}).catch((e:unknown)=>{
  if(e instanceof PublicHttpError&&(e.status===401||e.status===403))throw Error('Typeform did not accept the token of this connection (HTTP '+e.status+'): it is wrong, was deleted, may not read '+what+' (it needs forms:read and responses:read), or the account is kept elsewhere than settings {host} says. Its user connects again.');
  if(e instanceof PublicHttpError&&e.status===404)throw Error('Typeform has no '+what+' that this token reaches (HTTP 404): check its id.');
  if(e instanceof PublicHttpError&&e.status===429)throw Error('Typeform is asked too fast (HTTP 429): two requests a second for an account. '+e.message);
  throw e;}) as Obj;
}
async function formsOf(c:ToolCtx,want:number,search?:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;rows.length<want&&page<=500;page++){
  const r=await ask(c,'forms',{page:String(page),page_size:'200',sort_by:'last_updated_at',order_by:'desc',...(search?{search}:{})},'the list of forms');
  const got:Obj[]=Array.isArray(r?.items)?r.items:[];rows.push(...got);if(got.length<200||page>=Number(r?.page_count||0))break;}
 return rows.slice(0,want);
}
// The questions of a form by id and by ref, those of a group or a matrix within.
function questions(form:Obj):Map<string,string>{
 const m=new Map<string,string>();
 const walk=(fields:unknown)=>{for(const f of Array.isArray(fields)?fields as Obj[]:[]){const t=txt(f?.title);if(t){if(f.id)m.set('id:'+f.id,t);if(f.ref)m.set('ref:'+f.ref,t);}walk(f?.properties?.fields);}};
 walk(form?.fields);return m;
}
// What was answered, as one plain value.
function said(a:Obj):string|null{
 const t=String(a?.type||''),v=a?.[t];
 if(v===null||v===undefined)return null;
 if(t==='choice')return txt(v.label??v.other);
 if(t==='choices')return (Array.isArray(v)?v.map((x:Obj)=>x?.label):[...(Array.isArray(v.labels)?v.labels:[]),...(v.other?[v.other]:[])]).filter(Boolean).join(', ')||null;
 if(t==='file_urls')return Array.isArray(v)?v.join(', ')||null:txt(v);
 if(t==='signature')return txt(v.url);
 if(t==='multi_format')return txt(v.audio_transcript||v.video_transcript||v.audio_url||v.video_url);
 if(t==='payment')return txt(v.amount);
 if(typeof v==='boolean')return v?'yes':'no';
 return typeof v==='object'?JSON.stringify(v):String(v);
}
const out=(title:string,rows:Obj[],note?:string)=>({title,source:'Typeform API (the connected account)',...(note?{note}:{}),rows});
return {id:'typeform',name:'Typeform',description:'A user\'s own Typeform account, read-only: its forms, and what people answered to each — every answer beside its question, with the score, the email given and when it was submitted — asked with that user\'s personal access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('forms','The forms of the account, last changed first.',{search:opt(str('Only forms whose title has these words.',200)),count:opt(int('How many (default 200, up to 10,000).',1,10000))},
  async(a,c)=>out('Typeform forms',(await formsOf(c,a.count||200,a.search)).map(f=>({id:String(f.id),title:txt(f.title),public:f.settings?.is_public??null,created_at:txt(f.created_at),updated_at:txt(f.last_updated_at),url:txt(f._links?.display)})))),
 tool('responses','What people answered, the last submitted first: every answer beside its question, the email given, the score, and when.',
  {form:opt(str('Only the answers to this form, by its id (forms lists them). Default: every form, the last changed first.',40,FORM)),since:opt(str('Only those submitted since this day or moment (UTC), "2026-11-01".',20,DATE)),count:opt(int('How many (default 1,000, up to 50,000).',1,50000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];
   const forms:Obj[]=a.form?[{id:a.form}]:await formsOf(c,10000);
   for(const f of forms){if(rows.length>=want)break;
    const form=await ask(c,'forms/'+f.id,{},'the form '+f.id),qs=questions(form),title=txt(form?.title)||txt(f.title),seen=new Set<string>();let until='';
    while(rows.length<want){
     const r=await ask(c,'forms/'+f.id+'/responses',{page_size:String(PAGE),...(a.since?{since:a.since.replace(/Z$/,'')}:{}),...(until?{until}:{})},'the answers to the form '+f.id);
     const got:Obj[]=Array.isArray(r?.items)?r.items:[],fresh=got.filter(x=>!seen.has(String(x.token||x.response_id||x.landing_id)));
     for(const x of fresh){const id=String(x.token||x.response_id||x.landing_id);seen.add(id);const answers:Obj[]=Array.isArray(x.answers)?x.answers:[],md:Obj=x.metadata||{};
      const lines=answers.map(n=>{const q=qs.get('id:'+n?.field?.id)||qs.get('ref:'+n?.field?.ref)||txt(n?.field?.ref)||txt(n?.field?.type)||'answer',v=said(n);return v===null?null:q+': '+v;}).filter(Boolean) as string[];
      const email=txt(answers.find(n=>n?.type==='email')?.email),hidden=Object.entries((x.hidden||{}) as Obj).filter(([,v])=>v!==null&&v!=='').map(([k,v])=>k+': '+v).join('; ')||null;
      rows.push({id,name:(email||'Response')+' · '+(title||f.id),form:title,form_id:String(f.id),email,answers:lines.join('\n')||null,answered:lines.length,score:num(x.calculated?.score),hidden,platform:txt(md.platform),browser:txt(md.browser),referrer:txt(md.referer),landed_at:at(x.landed_at),submitted_at:at(x.submitted_at)});}
     // a full page: the ones submitted up to the oldest of it are asked next, those already read left out
     const oldest=fresh.map(x=>at(x.submitted_at)).filter(Boolean).sort()[0];
     if(got.length<PAGE||!fresh.length||!oldest)break;until=String(oldest).replace(/(\.\d+)?(Z|[+-]\d\d:\d\d)$/,'');}}
   return out('Typeform responses',rows.slice(0,want));}),
]};
})();
