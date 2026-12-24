import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// SurveyMonkey, studied 2026-12-23 from the documentation only: api.surveymonkey.com/v3/docs (overview, hosts,
// authentication, pagination, request limits, errors, scopes, surveys, the kinds of question, collectors — the part
// on responses was past what could be read of that page) and the same documentation as its publisher keeps it at
// github.com/SurveyMonkey/public_api_docs (includes/_overview.md, _surveys.md, _questions.md, _responses.md), where
// the responses were read. There was no account to ask, so it was never asked live. A user's own surveys, asked at
// https://api.surveymonkey.com/v3 (api.eu.surveymonkey.com for accounts kept in Europe, api.surveymonkey.ca in
// Canada) with an access token of theirs as a Bearer token. A list answers {data:[…], page, per_page, total,
// links:{next}}: the next page is page=<n+1> for as long as links.next is there. GET /surveys gives little unless
// include names more. GET /surveys/<id>/responses/bulk gives whole responses, 100 a page at most, but an answer
// there is ids only (choice_id, row_id, col_id, other_id, text): the survey is read once (GET /surveys/<id>/details)
// for the words of its questions and choices. The documentation names simple=true as adding the words, without
// saying under which names: it is not relied on. Not confirmed: the shape of a question inside details (the page
// says "same as" the question written, whose example is of what is sent), and whether "other" is one thing or a
// list — both are taken. 120 requests a minute and 500 a day for a draft or private app.
export const surveymonkey:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SURVEYMONKEY_ACCESS_TOKEN',HOSTS:Record<string,string>={us:'api.surveymonkey.com',eu:'api.eu.surveymonkey.com',ca:'api.surveymonkey.ca'},PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z?)?$/,ID=/^\d{1,20}$/;
// The moments it gives are "2026-12-01T09:00:00+00:00", a survey's without the offset (read as GMT, which the pages
// do not say); those it takes are "2026-12-01T09:00:00", no offset.
const iso=(v:unknown):string|null=>{const s=String(v||''),t=Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(s)?s:s+'Z');return Number.isFinite(t)?new Date(t).toISOString().replace('.000Z','Z'):null;};
const moment=(d:string)=>d.length===10?d+'T00:00:00':d.replace(/Z$/,'');
const plain=(v:unknown):string|null=>txt(String(v??'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim());
const arr=(v:unknown):Obj[]=>Array.isArray(v)?v:v&&typeof v==='object'?[v as Obj]:[];
async function ask(c:ToolCtx,path:string,q:Record<string,string>,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('SurveyMonkey is asked with a user\'s own token: ask through a connection (connection.connect({source: "surveymonkey", secret: "<access token>"})).');
 const region=String(c.settings?.region||'us').trim().toLowerCase(),host=Object.prototype.hasOwnProperty.call(HOSTS,region)?HOSTS[region]:'';
 if(!host)throw Error('The setting "region" of a SurveyMonkey connection says where the account is kept: "us" (the default), "eu" or "ca".');
 const qs=new URLSearchParams(q).toString();
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://'+host+'/v3/'+path+(qs?'?'+qs:''),{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('SurveyMonkey did not accept the token of this connection (HTTP 401): it is wrong, has expired or was revoked. Its user connects again with a current one (developer.surveymonkey.com/apps > the app > Settings).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): its app needs the scopes View Surveys, View Responses and View Response Details — the last on a paid plan only — or the account is kept in another region than the setting "region" says (us, eu, ca). '+e.message);
  if(e.status===404)throw Error('SurveyMonkey does not find '+what+' with this token (HTTP 404): check the id (surveys lists them).');
  if(e.status===413)throw Error('SurveyMonkey will not give '+what+' in one answer (HTTP 413): it is too large — a survey of more than 1,000 questions is.');
  if(e.status===429)throw Error('SurveyMonkey is asked too often (HTTP 429): 120 requests a minute and 500 a day for a draft or private app, the day starting at 00:00 GMT. '+e.message);
  throw e;}
}
async function list(c:ToolCtx,path:string,q:Record<string,string>,want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;rows.length<want&&page<=1000;page++){const r=await ask(c,path,{...q,page:String(page),per_page:String(PAGE)},what),got:Obj[]=Array.isArray(r?.data)?r.data:[];rows.push(...got);if(!r?.links?.next||!got.length)break;}
 return rows.slice(0,want);
}
// The questions of a survey, page by page, each with the words of what may be chosen in it by id.
function questionsOf(d:Obj):{q:Obj;p:Obj;label:Map<string,string|null>}[]{
 const out:{q:Obj;p:Obj;label:Map<string,string|null>}[]=[];
 for(const p of arr(d?.pages))for(const q of arr(p?.questions)){const a:Obj=q?.answers||{},cols=arr(a.cols);
  out.push({q,p,label:new Map([...arr(a.choices),...arr(a.rows),...cols,...cols.flatMap(x=>arr(x?.choices)),...arr(a.other)].filter(x=>x?.id!==undefined&&x?.id!==null).map(x=>[String(x.id),plain(x.text)]))});}
 return out;
}
const texts=(v:unknown):string|null=>arr(v).filter(x=>x?.visible!==false).map(x=>plain(x?.text)).filter(Boolean).join(', ')||null;
// What was answered to one question, as one plain value: the choice by its words, what was typed as it is, a row of
// a grid before its answer.
function said(answers:Obj[],label:Map<string,string|null>):string|null{
 const of=(id:unknown):string|null=>id===undefined||id===null?null:label.get(String(id))??null;
 return answers.map(a=>{const where=[of(a?.row_id),of(a?.col_id)].filter(Boolean).join(' / '),v=a?.other_id!==undefined&&a?.other_id!==null?txt(a.text):of(a?.choice_id)??txt(a?.text)??txt(a?.download_url)??txt(a?.choice_id);
  return v===null?null:where?where+': '+v:v;}).filter(Boolean).join(', ')||null;
}
const survey=str('The survey, by its id (surveys lists them).',20,ID);
const out=(title:string,rows:Obj[],note?:string)=>({title,source:'SurveyMonkey API v3 (the connected account)',...(note?{note}:{}),rows});
return {id:'surveymonkey',name:'SurveyMonkey',description:'A user\'s own SurveyMonkey account, read-only: its surveys, the questions of each, and what people answered — every answer beside its question, with when it was started and submitted and whether it was completed — asked with that user\'s access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('surveys','The surveys of the account, last changed first: title, when made and last changed, how many questions and how many responses, the language, and where it is previewed and its results read.',
  {search:opt(str('Only surveys whose title has these words.',200)),since:opt(str('Only surveys changed on or after this day or moment, "2026-11-01".',20,DATE)),until:opt(str('Only surveys changed before this day or moment.',20,DATE)),count:opt(int('How many (default 200, up to 10,000). Each 100 are one request.',1,10000))},
  async(a,c)=>out('SurveyMonkey surveys',(await list(c,'surveys',{include:'response_count,date_created,date_modified,language,question_count,analyze_url,preview',sort_by:'date_modified',sort_order:'DESC',...(a.search?{title:a.search}:{}),...(a.since?{start_modified_at:moment(a.since)}:{}),...(a.until?{end_modified_at:moment(a.until)}:{})},a.count||200,'the list of surveys'))
   .map(s=>({id:String(s.id),title:txt(s.title),nickname:txt(s.nickname),language:txt(s.language),question_count:num(s.question_count),response_count:num(s.response_count),created_at:iso(s.date_created),updated_at:iso(s.date_modified),preview_url:txt(s.preview),analyze_url:txt(s.analyze_url)})))),
 tool('responses','What people answered to one survey, the last changed first — one row for each response: when it was started and submitted, whether completed, through which collector it came, how long it took, and every answer beside its question.',
  {survey,status:opt(oneOf(['completed','partial','overquota','disqualified'],'Only responses in this state. Left out: all.')),since:opt(str('Only responses started on or after this day or moment, "2026-11-01".',20,DATE)),until:opt(str('Only responses started before this day or moment.',20,DATE)),count:opt(int('How many (default 1,000, up to 20,000). Each 100 are one request, of 500 a day.',1,20000))},
  async(a,c)=>{const d=await ask(c,'surveys/'+a.survey+'/details',{},'the survey '+a.survey),title=txt(d?.title),qs=new Map(questionsOf(d).map(x=>[String(x.q.id),x]));
   const l=await list(c,'surveys/'+a.survey+'/responses/bulk',{sort_by:'date_modified',sort_order:'DESC',...(a.status?{status:a.status}:{}),...(a.since?{start_created_at:moment(a.since)}:{}),...(a.until?{end_created_at:moment(a.until)}:{})},a.count||1000,'the responses to the survey '+a.survey);
   return out('SurveyMonkey responses',l.map(r=>{const answers:Obj[]=[];
    for(const p of arr(r.pages))for(const q of arr(p?.questions)){const k=qs.get(String(q?.id)),v=said(arr(q?.answers),k?.label||new Map());if(v!==null)answers.push({question_id:String(q.id),question:plain(k?.q?.headings?.[0]?.heading)||'Question '+q.id,answer:v});}
    return {id:String(r.id),name:'Response · '+(title||a.survey),survey:title,survey_id:String(a.survey),status:txt(r.response_status),collector_id:txt(r.collector_id),collection_mode:txt(r.collection_mode),answers:answers.map(x=>x.question+': '+x.answer).join('\n')||null,answers_json:answers,answered:answers.length,
     seconds:num(r.total_time),started_at:iso(r.date_created),submitted_at:iso(r.date_modified),analyze_url:txt(r.analyze_url)};}),'Who answered is not read: no address of the network, no email.');}),
 tool('questions','The questions of one survey, in the order they are asked: the words of each, its kind, whether it must be answered, and what may be chosen.',
  {survey},
  async(a,c)=>{const d=await ask(c,'surveys/'+a.survey+'/details',{},'the survey '+a.survey),title=txt(d?.title);
   return out('SurveyMonkey questions',questionsOf(d).map(({q,p})=>{const w:Obj=q.answers||{};
    return {id:String(q.id),survey:title,survey_id:String(a.survey),page:num(p.position),page_title:plain(p.title),position:num(q.position),heading:plain(q.headings?.[0]?.heading),family:txt(q.family),subtype:txt(q.subtype),required:q.required!==undefined&&q.required!==null&&q.required!==false,
     choices:texts(w.choices)||texts(arr(w.cols).flatMap(x=>arr(x?.choices))),rows:texts(w.rows),columns:texts(w.cols),other:texts(w.other)};}));}),
]};
})();
