import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {door} from '../door';
import {PublicHttpError} from '../http';
// Snowflake, studied 2026-12-23 from docs.snowflake.com (the SQL API: submitting requests, authenticating, handling
// responses, the reference; programmatic access tokens; the information schema's TABLES and COLUMNS; identifiers;
// account identifiers) — no account: never asked live. A warehouse of the user's own, read-only, with the same three
// questions as a database of their own (tables, columns, rows). Nobody writes SQL: each statement is put together
// here, every name checked against the warehouse's own catalogue and written in double quotes (a quote inside one
// doubled), every value sent apart as a binding. POST https://<account>.snowflakecomputing.com/api/v2/statements
// {statement, timeout, database, schema?, warehouse?, role?, bindings:{"1":{type:"TEXT",value}}, parameters} answers
// {resultSetMetaData:{numRows, rowType:[{name,type,scale}], partitionInfo:[{rowCount}]}, data:[[text|null,…]],
// statementHandle}; HTTP 202 (no resultSetMetaData yet) means still running: GET …/statements/<handle> until it is
// there; further partitions are GET …/statements/<handle>?partition=<n>. The token goes as "Authorization: Bearer".
// Not stated on the pages read: what HTTP 401 says, the rate limits, how long a result is kept. The documentation
// gives two accounts of how dates and times come back (numbers since 1970, or text), so the session's formats are
// set to text here and a number is still understood.
export const snowflake:ProviderDef=(()=>{
const {str,int,list,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SNOWFLAKE_ACCESS_TOKEN';
type Obj=Record<string,any>;type Answer={types:Obj[];data:unknown[][]};
const ACCOUNT=/^[a-z0-9][a-z0-9_.-]{1,62}$/i,NAME=/^[^\u0000]{1,255}$/;
const q=(n:string)=>{if(!NAME.test(n))throw Error('A name is 1 to 255 characters.');return '"'+n.replace(/"/g,'""')+'"';};
const PARAMETERS={timezone:'UTC',date_output_format:'YYYY-MM-DD',time_output_format:'HH24:MI:SS',timestamp_output_format:'YYYY-MM-DD HH24:MI:SS.FF3 TZHTZM',timestamp_ltz_output_format:'YYYY-MM-DD HH24:MI:SS.FF3 TZHTZM',
 timestamp_tz_output_format:'YYYY-MM-DD HH24:MI:SS.FF3 TZHTZM',timestamp_ntz_output_format:'YYYY-MM-DD HH24:MI:SS.FF3'};
function at(c:ToolCtx){
 const token=c.env(KEY),s=c.settings||{};
 if(!token)throw Error('Snowflake is asked with a user\'s own key: ask through a connection (connection.connect({source: "snowflake", secret: "<programmatic access token>", settings: {account: "myorg-myaccount", database: "SALES", warehouse: "COMPUTE_WH"}})).');
 const account=String(s.account||'').trim().replace(/\.snowflakecomputing\.com$/i,'');
 if(!account||!ACCOUNT.test(account))throw Error('This connection does not say its account: connect again with settings {"account": "myorg-myaccount", "database": "SALES"} (and "warehouse", "schema", "role" when the user\'s own defaults are not the ones meant).');
 if(!s.database)throw Error('This connection does not say its database: connect again with settings {"account": "'+account+'", "database": "SALES"}.');
 const d=door();if(!d)throw Error('Snowflake is asked through the platform.');
 // an account's name may hold underscores; in an address Snowflake takes each as a hyphen
 return {d,base:'https://'+account.replace(/_/g,'-').toLowerCase()+'.snowflakecomputing.com/api/v2/statements',headers:{Authorization:'Bearer '+token,Accept:'application/json','content-type':'application/json'},s};
}
const refused=(e:unknown):never=>{
 if(!(e instanceof PublicHttpError))throw e;
 if(e.status===401)throw Error('Snowflake did not accept the token of this connection (HTTP 401): it is wrong, has expired (a programmatic access token lasts 15 days unless made to last longer) or was revoked, or the network policy of its user does not let this platform in. Its user connects again with a current token.');
 if(e.status===408)throw Error('The warehouse took longer than a minute and Snowflake stopped the question (HTTP 408): ask for fewer rows or name a condition.');
 if(e.status===422)throw Error('Snowflake could not answer (HTTP 422): the role of this connection may not read it, or no warehouse is set to run on (settings "warehouse", "role"). '+e.message);
 if(e.status===429)throw Error('Snowflake is asked too much for now (HTTP 429): wait, then ask again.');
 if(e.status===404)throw Error('Snowflake knows no such account or statement (HTTP 404): check the account in the connection\'s settings ("myorg-myaccount").');
 throw e;};
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function ask(c:ToolCtx,statement:string,values:string[]=[]):Promise<Answer>{
 const {d,base,headers,s}=at(c);
 const body:Obj={statement,timeout:60,database:String(s.database),parameters:PARAMETERS,...(s.schema?{schema:String(s.schema)}:{}),...(s.warehouse?{warehouse:String(s.warehouse)}:{}),...(s.role?{role:String(s.role)}:{}),
  ...(values.length?{bindings:Object.fromEntries(values.map((v,i)=>[String(i+1),{type:'TEXT',value:String(v)}]))}:{})};
 let r=await d.post(base,body,{headers,maxMB:64}).catch(refused) as Obj;
 // still running: asked again by its handle until the answer is there (a minute at most, as the statement itself has)
 for(let i=0;!r?.resultSetMetaData&&r?.statementHandle&&i<40;i++){await wait(1500);r=await c.http.json(base+'/'+encodeURIComponent(r.statementHandle),{headers,noCache:true}).catch(refused) as Obj;}
 if(!r?.resultSetMetaData)throw Error('Snowflake gave no answer within a minute'+(r?.message?': '+r.message:'')+'.');
 const data:unknown[][]=Array.isArray(r.data)?r.data:[],parts=Array.isArray(r.resultSetMetaData.partitionInfo)?r.resultSetMetaData.partitionInfo.length:1;
 for(let p=1;p<parts;p++){const more=await c.http.json(base+'/'+encodeURIComponent(r.statementHandle)+'?partition='+p,{headers,noCache:true}).catch(refused) as Obj;if(Array.isArray(more?.data))data.push(...more.data);}
 return {types:Array.isArray(r.resultSetMetaData.rowType)?r.resultSetMetaData.rowType:[],data};
}
// A value as rows carry it, by the type Snowflake says the column has: numbers as numbers when they are one exactly,
// days and moments as ISO text (whether they came as text or as a count since 1970), bytes left out.
const iso=(v:string)=>{const m=/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?)(?: ?(Z|[+-]\d{2}):?(\d{2})?)?$/.exec(v);return m?m[1]+'T'+m[2]+(m[3]?(m[3]==='Z'?'Z':m[3]+':'+(m[4]||'00')):''):v;};
const plain=(v:unknown,t:Obj):unknown=>{
 if(v===null||v===undefined)return null;const s=String(v),type=String(t?.type||'').toLowerCase();
 if(type==='fixed'||type==='real'||type==='decfloat'){const n=Number(s);return /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)&&(type==='real'||s.replace(/[-.]/g,'').length<=15)&&Number.isFinite(n)?n:s;}
 if(type==='boolean')return s==='true'?true:s==='false'?false:null;
 if(type==='binary')return null;
 if(type==='date')return /^-?\d+$/.test(s)?new Date(Number(s)*86_400_000).toISOString().slice(0,10):s;
 if(type.startsWith('timestamp')){const m=/^(-?\d+\.\d+)(?: (\d+))?$/.exec(s);if(m){const d=new Date(Number(m[1])*1000);return isNaN(d.getTime())?s:type==='timestamp_ntz'?d.toISOString().replace('Z',''):d.toISOString();}return iso(s);}
 return s;};
const home=(c:ToolCtx)=>String(c.settings?.schema||'PUBLIC');
// "SCHEMA.TABLE", or a table of the connection's schema (PUBLIC when not said).
const named=(c:ToolCtx,table:string):[string,string]=>{const i=table.indexOf('.');return i>0?[table.slice(0,i),table.slice(i+1)]:[home(c),table];};
const COLUMNS='select column_name, data_type, is_nullable, ordinal_position, table_schema, table_name from information_schema.columns where table_schema = ? and table_name = ? order by ordinal_position';
// The columns of a table by its name as the catalogue has it; a name written without capitals is looked for in capitals too, as Snowflake itself reads an unquoted name.
async function columnsOf(c:ToolCtx,schema:string,table:string):Promise<{schema:string;table:string;cols:unknown[][]}>{
 let got=(await ask(c,COLUMNS,[schema,table])).data;
 if(!got.length&&(schema!==schema.toUpperCase()||table!==table.toUpperCase())){schema=schema.toUpperCase();table=table.toUpperCase();got=(await ask(c,COLUMNS,[schema,table])).data;}
 if(!got.length)throw Error('The database has no table "'+schema+'.'+table+'" that this role may read: tables lists them.');
 return {schema,table,cols:got};
}
const out=(title:string,rows:Obj[])=>({title,source:'Snowflake (the connected account)',rows});
const table=str('The table, as tables names it ("ORDERS", or "SALES.ORDERS").',520);
return {id:'snowflake',name:'Snowflake',description:'A Snowflake database of the user\'s own, read-only: its tables, the columns of a table, and the rows of a table as plain rows — asked with that user\'s token through a connection. Nobody writes SQL.',available:env=>!!env(KEY),tools:[
 tool('tables','The tables and views this role may read in the connection\'s database, with how many rows each holds.',{},
  async(_a,c)=>{const r=await ask(c,"select table_schema, table_name, table_type, row_count from information_schema.tables where table_schema <> 'INFORMATION_SCHEMA' order by table_schema, table_name limit 2000");
   return out('Tables',r.data.map(x=>{const view=/VIEW/.test(String(x[2]));return {schema:x[0],table:x[1],name:x[0]===home(c)?x[1]:x[0]+'.'+x[1],kind:view?'view':'table',about_rows:!view&&x[3]!==null&&x[3]!==undefined&&Number(x[3])>=0?Number(x[3]):null};}));}),
 tool('columns','The columns of one table: name, type, whether it may be empty.',{table},
  async(a,c)=>{const [schema,name]=named(c,a.table);
   return out('Columns of '+a.table,(await columnsOf(c,schema,name)).cols.map(x=>({column:x[0],type:x[1],may_be_empty:x[2]==='YES',position:Number(x[3])})));}),
 tool('rows','The rows of one table as plain rows: the columns named (all when none), under one condition at most, in an order.',
  {table,columns:opt(list('Only these columns.',60)),
   where_column:opt(str('A column the rows are chosen by: with where_value, the rows where it is exactly that.',255)),where_value:opt(str('The value where_column must have.',400)),
   since_column:opt(str('A column of dates or rising numbers: with since, only the rows at or after it — for reading what is new.',255)),since:opt(str('The date or number since_column starts from, e.g. 2026-01-01.',60)),
   order_by:opt(str('The column the rows come ordered by; "-column" for the largest or newest first.',256)),count:opt(int('How many rows (default 1,000, up to 200,000).',1,200000))},
  async(a,c)=>{const [s0,t0]=named(c,a.table),{schema,table:name,cols:found}=await columnsOf(c,s0,t0);const cols=found.map(x=>String(x[0]));
   // a column is named as the catalogue has it, or without regard to capitals when only one is meant
   const has=(n:string,what:string)=>{if(cols.includes(n))return n;const like=cols.filter(k=>k.toLowerCase()===n.toLowerCase());if(like.length===1)return like[0];throw Error('"'+a.table+'" has no column "'+n+'" ('+what+'). It has: '+cols.join(', ')+'.');};
   const want=(a.columns?.length?a.columns as string[]:cols).map(n=>has(n,'columns'));const conds:string[]=[],values:string[]=[];
   if((a.where_column===undefined)!==(a.where_value===undefined))throw Error('where_column and where_value go together.');
   if((a.since_column===undefined)!==(a.since===undefined))throw Error('since_column and since go together.');
   if(a.where_column!==undefined){values.push(String(a.where_value));conds.push('cast('+q(has(a.where_column,'where_column'))+' as varchar) = ?');}
   if(a.since_column!==undefined){values.push(String(a.since));conds.push(q(has(a.since_column,'since_column'))+' >= ?');}
   const desc=String(a.order_by||'').startsWith('-'),by=a.order_by?has(String(a.order_by).replace(/^-/,''),'order_by'):a.since_column?has(a.since_column,'since_column'):'';
   const most=a.count||1000,rows:Obj[]=[];
   // read a part at a time, in a fixed order where one is given, until there are enough
   for(let off=0;rows.length<most;off+=10000){const n=Math.min(10000,most-rows.length);
    const r=await ask(c,'select '+want.map(q).join(', ')+' from '+q(schema)+'.'+q(name)+(conds.length?' where '+conds.join(' and '):'')+(by?' order by '+q(by)+(desc?' desc':''):'')+' limit '+n+' offset '+off,values);
    for(const x of r.data)rows.push(Object.fromEntries(want.map((k,i)=>[k,plain(x[i],r.types[i])])));if(r.data.length<n)break;}
   return out('Rows of '+a.table,rows);}),
]};
})();
