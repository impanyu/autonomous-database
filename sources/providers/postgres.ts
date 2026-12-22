import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
// A database of the user's own — PostgreSQL (also what Supabase, Neon, RDS, Cloud SQL and Azure give) or MySQL
// (also MariaDB, PlanetScale, and what most shops and WordPress sites run on): read only. The user connects it with a
// password (best: of a database user that may only read) and the settings host, database, user (port, schema and tls
// when they are not the usual). Nobody writes SQL: the tables are listed, their columns shown, and rows read by
// naming a table, columns, one condition and an order — the question is put together here, every name checked
// against the database's own catalogue and every value passed apart from the text. The session is read-only and the
// connection encrypted (the platform's door sees to both). The two engines differ only in how a name is quoted, how
// a value's place is marked, and where the catalogue keeps its counts.
type Engine='postgres'|'mysql';
const DIALECT={
 postgres:{name:'PostgreSQL',key:'OWN_POSTGRES_PASSWORD',q:(n:string)=>'"'+n.replace(/"/g,'""')+'"',mark:(i:number)=>'$'+i,text:(c:string)=>c+'::text',
  tables:`select t.table_schema as table_schema, t.table_name as table_name, t.table_type as table_type, c.reltuples::bigint as about_rows from information_schema.tables t left join pg_catalog.pg_namespace n on n.nspname = t.table_schema left join pg_catalog.pg_class c on c.relnamespace = n.oid and c.relname = t.table_name where t.table_schema not in ('pg_catalog','information_schema') order by t.table_schema, t.table_name limit 2000`},
 mysql:{name:'MySQL',key:'OWN_MYSQL_PASSWORD',q:(n:string)=>'`'+n.replace(/`/g,'``')+'`',mark:(_i:number)=>'?',text:(c:string)=>'cast('+c+' as char)',
  tables:`select table_schema as table_schema, table_name as table_name, table_type as table_type, table_rows as about_rows from information_schema.tables where table_schema not in ('mysql','information_schema','performance_schema','sys') order by table_schema, table_name limit 2000`},
} as const;
const make=(engine:Engine):ProviderDef=>{
const D=DIALECT[engine];
const {str,int,list,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY=D.key;
type Obj=Record<string,unknown>;
const q=D.q;
async function open(c:ToolCtx){
 const password=c.env(KEY),s=c.settings||{};
 if(!password)throw Error('A database is asked with a user\'s own account: ask through a connection (connection.connect({source: "'+engine+'", secret: "<password>", settings: {host, database, user}})).');
 for(const k of ['host','database','user'])if(!s[k])throw Error('This connection does not say its '+k+': connect again with settings {"host": "db.example.com", "database": "shop", "user": "reader"} (and "port", "schema", "tls" when they are not the usual).');
 if(!c.sql)throw Error('This platform has no door to a database.');
 return c.sql({engine,host:s.host,port:s.port?Number(s.port):undefined,database:s.database,user:s.user,password,tls:s.tls});
}
// A value as rows carry it: a date as text, a number that was sent as text as a number when it is one exactly, bytes left out.
const plain=(v:unknown):unknown=>{
 if(v===null||v===undefined)return null;if(v instanceof Date)return isNaN(v.getTime())?null:v.toISOString();
 if(typeof v==='bigint')return Number.isSafeInteger(Number(v))?Number(v):String(v);
 if(typeof v==='string'&&/^-?\d+(\.\d+)?$/.test(v)&&v.replace(/[-.]/g,'').length<=15)return Number(v);
 if(typeof v==='object'){if(v instanceof Uint8Array)return null;try{return JSON.stringify(v);}catch{return null;}}return v;};
// "schema.table", or a table of the connection's schema (public when not said).
const named=(c:ToolCtx,table:string):[string,string]=>{const i=table.indexOf('.');return i>0?[table.slice(0,i),table.slice(i+1)]:[home(c),table];};
// The schema a bare table name is in: the connection's (PostgreSQL: public when not said; MySQL: the database itself).
const home=(c:ToolCtx):string=>String(c.settings?.schema||(engine==='mysql'?c.settings?.database:'public'));
async function columnsOf(door:{ask(t:string,v?:unknown[]):Promise<Obj[]>},schema:string,table:string):Promise<Obj[]>{
 const cols=await door.ask('select column_name as column_name, data_type as data_type, is_nullable as is_nullable, ordinal_position as ordinal_position from information_schema.columns where table_schema = '+D.mark(1)+' and table_name = '+D.mark(2)+' order by ordinal_position',[schema,table]);
 if(!cols.length)throw Error('The database has no table "'+schema+'.'+table+'" that this user may read: tables lists them.');return cols;
}
const out=(title:string,rows:Obj[])=>({title,source:D.name+' (the connected database)',rows});
return {id:engine,name:D.name+' database',description:'A '+D.name+' database of the user\'s own, read-only: its tables, the columns of a table, and the rows of a table as plain rows — asked with that user\'s password through a connection. Nobody writes SQL.',available:env=>!!env(KEY),tools:[
 tool('tables','The tables and views this user may read, with about how many rows each holds.',{},
  async(_a,c)=>{const door=await open(c);try{
   const rows=await door.ask(D.tables);
   return out('Tables',rows.map(r=>({schema:r.table_schema,table:r.table_name,name:r.table_schema===home(c)?r.table_name:r.table_schema+'.'+r.table_name,kind:r.table_type==='VIEW'?'view':'table',about_rows:r.about_rows!==null&&r.about_rows!==undefined&&r.table_type!=='VIEW'&&Number(r.about_rows)>=0?Number(r.about_rows):null})));}finally{await door.close();}}),
 tool('columns','The columns of one table: name, type, whether it may be empty.',{table:str('The table, as tables names it ("orders", or "sales.orders").',130)},
  async(a,c)=>{const door=await open(c);try{const [schema,table]=named(c,a.table);
   return out('Columns of '+a.table,(await columnsOf(door,schema,table)).map(r=>({column:r.column_name,type:r.data_type,may_be_empty:r.is_nullable==='YES',position:Number(r.ordinal_position)})));}finally{await door.close();}}),
 tool('rows','The rows of one table as plain rows: the columns named (all when none), under one condition at most, in an order.',
  {table:str('The table, as tables names it ("orders", or "sales.orders").',130),columns:opt(list('Only these columns.',60)),
   where_column:opt(str('A column the rows are chosen by: with where_value, the rows where it is exactly that.',64)),where_value:opt(str('The value where_column must have.',400)),
   since_column:opt(str('A column of dates or rising numbers: with since, only the rows at or after it — for reading what is new.',64)),since:opt(str('The date or number since_column starts from, e.g. 2026-01-01.',60)),
   order_by:opt(str('The column the rows come ordered by; "-column" for the largest or newest first.',65)),count:opt(int('How many rows (default 1,000, up to 200,000).',1,200000))},
  async(a,c)=>{const door=await open(c);try{const [schema,table]=named(c,a.table);
   const cols=(await columnsOf(door,schema,table)).map(r=>String(r.column_name)),has=(n:string,what:string)=>{if(!cols.includes(n))throw Error('"'+a.table+'" has no column "'+n+'" ('+what+'). It has: '+cols.join(', ')+'.');return n;};
   const want=(a.columns?.length?a.columns as string[]:cols).map(n=>has(n,'columns'));const conds:string[]=[],values:unknown[]=[];
   if((a.where_column===undefined)!==(a.where_value===undefined))throw Error('where_column and where_value go together.');
   if((a.since_column===undefined)!==(a.since===undefined))throw Error('since_column and since go together.');
   if(a.where_column!==undefined){values.push(a.where_value);conds.push(D.text(q(has(a.where_column,'where_column')))+' = '+D.mark(values.length));}
   if(a.since_column!==undefined){values.push(a.since);conds.push(q(has(a.since_column,'since_column'))+' >= '+D.mark(values.length));}
   const desc=String(a.order_by||'').startsWith('-'),by=a.order_by?has(String(a.order_by).replace(/^-/,''),'order_by'):a.since_column||'';
   const most=a.count||1000,rows:Obj[]=[];
   // read a part at a time, in a fixed order where one is given, until there are enough
   for(let off=0;rows.length<most;off+=5000){const n=Math.min(5000,most-rows.length);
    const got=await door.ask('select '+want.map(q).join(', ')+' from '+q(schema)+'.'+q(table)+(conds.length?' where '+conds.join(' and '):'')+(by?' order by '+q(by)+(desc?' desc':''):'')+' limit '+n+' offset '+off,values);
    for(const r of got)rows.push(Object.fromEntries(want.map(k=>[k,plain(r[k])])));if(got.length<n)break;}
   return out('Rows of '+a.table,rows);}finally{await door.close();}}),
]};
};
export const postgres=make('postgres'),mysql=make('mysql');
