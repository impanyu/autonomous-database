import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {door} from '../door';
import {PublicHttpError} from '../http';
// BigQuery, studied 2026-12-23 from cloud.google.com/bigquery/docs (the REST reference of jobs.query,
// jobs.getQueryResults, tables.list, tables.get, tabledata.list, datasets.list; the Table resource; DataFormatOptions;
// QueryParameter and the page on parameterized queries; the error table; lexical structure; paging) — no account:
// never asked live. A warehouse of the user's own, read-only, with the same three questions as a database of their
// own (tables, columns, rows). Nobody writes SQL. A table read whole is read with tabledata.list, which runs no
// query; only a condition, an order or a view makes a query (jobs.query, GoogleSQL), put together here: every name
// checked against the table's own schema and written between backticks, every value sent apart as a named parameter,
// and a ceiling on the bytes it may bill (maximumBytesBilled) so that a mistake costs nothing large. Rows come as
// {f:[{v}]}; the pages read do not say how each type is written in v, so values are read by the schema's type and
// either form of a moment (microseconds asked for with formatOptions.useInt64Timestamp, or seconds) is understood.
export const bigquery:ProviderDef=(()=>{
const {str,int,list,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='BIGQUERY_ACCESS_TOKEN',API='https://bigquery.googleapis.com/bigquery/v2/projects/',PAGE=10000;
type Obj=Record<string,any>;
const PROJECT=/^[a-z][a-z0-9.:-]{4,61}$/i,PART=/^[A-Za-z0-9_-]{1,1024}$/;
function at(c:ToolCtx){
 const token=c.env(KEY),s=c.settings||{};
 if(!token)throw Error('BigQuery is asked with a user\'s own account: ask through a connection (connection.begin({source: "bigquery", settings: {project: "my-project", dataset: "sales"}}) signs in with Google).');
 const project=String(s.project||'').trim();
 if(!PROJECT.test(project))throw Error('This connection does not say its project: connect again with settings {"project": "my-project"} (and "dataset" for the one whose tables are named without it, "location" when the data is not in the US, "max_gb" for how much one question may read).');
 return {headers:{Authorization:'Bearer '+token},project,s};
}
const refused=(what:string)=>(e:unknown):never=>{
 if(!(e instanceof PublicHttpError))throw e;const m=e.message;
 if(e.status===401)throw Error('Google did not accept the sign-in of this connection (HTTP 401): its user signs in again.');
 if(e.status===403&&/billingNotEnabled|Billing has not been enabled/i.test(m))throw Error('The project has no billing, so it cannot run a question with a condition or an order (HTTP 403): read the table whole, or enable billing at Google.');
 if(e.status===403&&/rateLimitExceeded|quotaExceeded|Quota exceeded/i.test(m))throw Error('BigQuery is asked too much for now, or the project\'s quota is used up (HTTP 403): wait, then ask again. '+m);
 if(e.status===403&&/responseTooLarge/i.test(m))throw Error('The answer is too large for BigQuery to give at once (HTTP 403): ask for fewer rows or columns.');
 if(e.status===403)throw Error('The account of this connection may not read '+what+' (HTTP 403): it needs to read the data (BigQuery Data Viewer) and, for a condition or an order, to run jobs in the project (BigQuery Job User). '+m);
 if(e.status===404)throw Error('BigQuery knows no '+what+' (HTTP 404): tables lists what there is.');
 if(e.status===400&&/bytes ?billed|bytesBilledLimitExceeded/i.test(m))throw Error('This question would read more than the connection allows one question to bill (setting "max_gb", 10 when not said): name fewer columns, or raise it. '+m);
 throw e;};
const get=(c:ToolCtx,url:string,headers:Obj,what:string)=>c.http.json(url,{headers,noCache:true}).catch(refused(what)) as Promise<Obj>;
const enc=encodeURIComponent;
// "dataset.table", or a table of the connection's dataset.
const named=(c:ToolCtx,table:string):[string,string]=>{const i=table.indexOf('.');const [d,t]=i>0?[table.slice(0,i),table.slice(i+1)]:[String(c.settings?.dataset||''),table];
 if(!d)throw Error('Say the dataset with the table ("sales.orders"), or connect with settings {"dataset": "sales"}.');
 if(!PART.test(d)||!PART.test(t))throw Error('A table is named "dataset.table" in letters, digits, _ and -.');return [d,t];};
const KIND:Obj={TABLE:'table',VIEW:'view',MATERIALIZED_VIEW:'view',EXTERNAL:'external',SNAPSHOT:'snapshot'};
// A value as rows carry it, by the type the schema gives the column.
const plain=(v:unknown,f:Obj,inner=false):unknown=>{
 if(v===null||v===undefined)return null;
 if(f.mode==='REPEATED'&&!inner){const all=(Array.isArray(v)?v:[]).map(x=>plain(x?.v,f,true));return JSON.stringify(all);}
 const type=String(f.type||'').toUpperCase();
 if(type==='RECORD'||type==='STRUCT'){const o=Object.fromEntries((f.fields||[]).map((g:Obj,i:number)=>{const x=plain((v as Obj)?.f?.[i]?.v,g);return [g.name,g.mode==='REPEATED'&&typeof x==='string'?JSON.parse(x):x];}));return inner?o:JSON.stringify(o);}
 const s=String(v);
 if(type==='INTEGER'||type==='INT64'||type==='FLOAT'||type==='FLOAT64'||type==='NUMERIC'||type==='BIGNUMERIC'){const n=Number(s);return Number.isFinite(n)&&(type.startsWith('FLOAT')||s.replace(/[-.]/g,'').length<=15)?n:s;}
 if(type==='BOOLEAN'||type==='BOOL')return s==='true'?true:s==='false'?false:null;
 if(type==='TIMESTAMP'){const ms=/^-?\d+$/.test(s)?Number(s)/1000:/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)?Number(s)*1000:NaN;const d=new Date(ms);return isNaN(d.getTime())?s:d.toISOString();}
 if(type==='BYTES')return null;
 return s;};
const CAST:Obj={INTEGER:'INT64',INT64:'INT64',FLOAT:'FLOAT64',FLOAT64:'FLOAT64',NUMERIC:'NUMERIC',BIGNUMERIC:'BIGNUMERIC',DATE:'DATE',DATETIME:'DATETIME',TIMESTAMP:'TIMESTAMP',TIME:'TIME',STRING:'STRING'};
const tick=(n:string)=>{if(!n||/[`\\\u0000-\u001f]/.test(n))throw Error('A name cannot hold a backtick or a backslash.');return '`'+n+'`';};
async function tableOf(c:ToolCtx,dataset:string,table:string):Promise<Obj>{const {headers,project}=at(c);
 const t=await get(c,API+enc(project)+'/datasets/'+enc(dataset)+'/tables/'+enc(table),headers,'table "'+dataset+'.'+table+'"');
 if(!Array.isArray(t?.schema?.fields)||!t.schema.fields.length)throw Error('"'+dataset+'.'+table+'" has no columns to read.');return t;}
const out=(title:string,project:string,rows:Obj[])=>({title,source:'BigQuery (the connected account): project '+project,rows});
const table=str('The table, as tables names it ("orders", or "sales.orders").',2050);
return {id:'bigquery',name:'BigQuery',description:'A BigQuery project of the user\'s own, read-only: its tables, the columns of a table, and the rows of a table as plain rows — asked with that user\'s Google account through a connection. Nobody writes SQL.',available:env=>!!env(KEY),tools:[
 tool('tables','The tables and views of the connection\'s dataset — or, when it names none, of every dataset of the project.',{},
  async(_a,c)=>{const {headers,project,s}=at(c);const base=API+enc(project)+'/datasets';let sets:string[]=[];
   if(s.dataset)sets=[String(s.dataset)];
   else for(let page='';sets.length<200;){const r=await get(c,base+'?maxResults=1000'+(page?'&pageToken='+enc(page):''),headers,'the project '+project);
    sets.push(...(r?.datasets||[]).map((d:Obj)=>String(d.datasetReference?.datasetId||'')).filter(Boolean));page=String(r?.nextPageToken||'');if(!page)break;}
   const rows:Obj[]=[];
   for(const d of sets.slice(0,200)){for(let page='';rows.length<2000;){const r=await get(c,base+'/'+enc(d)+'/tables?maxResults=1000'+(page?'&pageToken='+enc(page):''),headers,'dataset "'+d+'"');
    for(const t of r?.tables||[]){const id=String(t.tableReference?.tableId||'');if(id)rows.push({schema:d,table:id,name:s.dataset?id:d+'.'+id,kind:KIND[String(t.type)]||String(t.type||'table').toLowerCase(),about_rows:null});}
    page=String(r?.nextPageToken||'');if(!page)break;}if(rows.length>=2000)break;}
   return out('Tables',project,rows.slice(0,2000));}),
 tool('columns','The columns of one table: name, type, whether it may be empty.',{table},
  async(a,c)=>{const [d,t]=named(c,a.table),{project}=at(c);
   return out('Columns of '+a.table,project,(await tableOf(c,d,t)).schema.fields.map((f:Obj,i:number)=>({column:f.name,type:(f.mode==='REPEATED'?'REPEATED ':'')+f.type,may_be_empty:f.mode!=='REQUIRED',position:i+1})));}),
 tool('rows','The rows of one table as plain rows: the columns named (all when none), under one condition at most, in an order. Read whole, a table costs its owner nothing; a condition or an order runs a query that Google bills by what it reads.',
  {table,columns:opt(list('Only these columns.',60,300)),
   where_column:opt(str('A column the rows are chosen by: with where_value, the rows where it is exactly that.',300)),where_value:opt(str('The value where_column must have.',400)),
   since_column:opt(str('A column of dates or rising numbers: with since, only the rows at or after it — for reading what is new.',300)),since:opt(str('The date or number since_column starts from, e.g. 2026-01-01.',60)),
   order_by:opt(str('The column the rows come ordered by; "-column" for the largest or newest first.',301)),count:opt(int('How many rows (default 1,000, up to 200,000).',1,200000))},
  async(a,c)=>{const [d,t]=named(c,a.table),{headers,project,s}=at(c);const meta=await tableOf(c,d,t),fields:Obj[]=meta.schema.fields,cols=fields.map(f=>String(f.name));
   const has=(n:string,what:string)=>{if(!cols.includes(n))throw Error('"'+a.table+'" has no column "'+n+'" ('+what+'). It has: '+cols.join(', ')+'.');return n;};
   const want=(a.columns?.length?a.columns as string[]:cols).map(n=>has(n,'columns')),of=(n:string)=>fields.find(f=>f.name===n)!;
   if((a.where_column===undefined)!==(a.where_value===undefined))throw Error('where_column and where_value go together.');
   if((a.since_column===undefined)!==(a.since===undefined))throw Error('since_column and since go together.');
   const most=a.count||1000,rows:Obj[]=[],what='table "'+d+'.'+t+'"';
   const take=(got:Obj[],order:Obj[])=>{for(const r of got||[]){if(rows.length>=most)break;rows.push(Object.fromEntries(order.map((f,i)=>[f.name,plain(r?.f?.[i]?.v,f)])));}};
   const asks=a.where_column!==undefined||a.since_column!==undefined||a.order_by!==undefined||String(meta.type||'TABLE')!=='TABLE';
   if(!asks){
    // the table as it is, a page at a time: no query runs. The answer's columns come in the schema's own order.
    const order=fields.filter(f=>want.includes(f.name)),url=API+enc(project)+'/datasets/'+enc(d)+'/tables/'+enc(t)+'/data?formatOptions.useInt64Timestamp=true&selectedFields='+enc(want.join(','));
    for(let page='';rows.length<most;){const r=await get(c,url+'&maxResults='+Math.min(PAGE,most-rows.length)+(page?'&pageToken='+enc(page):''),headers,what);
     take(r?.rows,order);page=String(r?.pageToken||'');if(!page||!(r?.rows||[]).length)break;}
    return out('Rows of '+a.table,project,rows.map(r=>Object.fromEntries(want.map(k=>[k,r[k]]))));}
   const door_=door();if(!door_)throw Error('BigQuery is asked through the platform.');
   const conds:string[]=[],params:Obj[]=[],param=(name:string,value:string)=>{params.push({name,parameterType:{type:'STRING'},parameterValue:{value}});return '@'+name;};
   if(a.where_column!==undefined)conds.push('cast('+tick(has(a.where_column,'where_column'))+' as STRING) = '+param('w',String(a.where_value)));
   if(a.since_column!==undefined){const f=of(has(a.since_column,'since_column')),as=CAST[String(f.type).toUpperCase()];
    if(!as||f.mode==='REPEATED')throw Error('since_column is a column of dates, moments, numbers or text; "'+f.name+'" is '+f.type+'.');conds.push(tick(f.name)+' >= cast('+param('s',String(a.since))+' as '+as+')');}
   const desc=String(a.order_by||'').startsWith('-'),by=a.order_by?has(String(a.order_by).replace(/^-/,''),'order_by'):a.since_column||'';
   const gb=Number(s.max_gb)>0?Math.min(Number(s.max_gb),10000):10;
   const query='select '+want.map(tick).join(', ')+' from '+tick(project+'.'+d+'.'+t)+(conds.length?' where '+conds.join(' and '):'')+(by?' order by '+tick(by)+(desc?' desc':''):'')+' limit '+most;
   let r=await door_.post(API+enc(project)+'/queries',{query,useLegacySql:false,maxResults:Math.min(PAGE,most),timeoutMs:30000,maximumBytesBilled:String(Math.round(gb*1e9)),formatOptions:{useInt64Timestamp:true},
    ...(params.length?{parameterMode:'NAMED',queryParameters:params}:{}),...(s.location?{location:String(s.location)}:{})},{headers:{...headers,'content-type':'application/json'},maxMB:64}).catch(refused(what)) as Obj;
   // the same job is asked again while it runs, and for each further page: the query itself runs once
   const job=r?.jobReference||{},again=(page:string)=>get(c,API+enc(String(job.projectId||project))+'/queries/'+enc(String(job.jobId))+'?formatOptions.useInt64Timestamp=true&timeoutMs=30000&maxResults='+Math.min(PAGE,Math.max(1,most-rows.length))+(job.location?'&location='+enc(String(job.location)):'')+(page?'&pageToken='+enc(page):''),headers,what);
   for(let i=0;r?.jobComplete===false&&job.jobId&&i<6;i++)r=await again('');
   if(r?.jobComplete===false)throw Error('BigQuery had not finished after three minutes: ask for fewer rows or columns.');
   const order=(Array.isArray(r?.schema?.fields)?r.schema.fields:want.map(of)) as Obj[];take(r?.rows,order);
   for(let page=String(r?.pageToken||'');page&&rows.length<most&&job.jobId;){const more=await again(page);take(more?.rows,order);page=String(more?.pageToken||'');if(!(more?.rows||[]).length)break;}
   return out('Rows of '+a.table,project,rows);}),
]};
})();
