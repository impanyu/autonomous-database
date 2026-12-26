import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Baserow (no-code database), studied 2026-12-25 from its documentation (baserow.io/docs/apis/rest-api: the cloud's
// API is at https://api.baserow.io; a database token is made with the permissions it is to have) and the OpenAPI
// file it publishes (api.baserow.io/api/schema.json: the scheme "Database token", sent as "Authorization: Token
// <token>"; GET /api/database/tables/all-tables/ — "only works in combination with the token authentication" —
// [{id, name, order, database_id}]; GET /api/database/fields/table/{table_id}/; GET /api/database/rows/table/
// {table_id}/ — "paginated by a page/size style", user_field_names, search, view_id; {count, next, previous,
// results}; 400, 401, 404), and its terms and conditions. There was no account to ask, so it was never asked live.
// A workspace's own tables on Baserow's cloud; a Baserow someone hosts themselves is at another address and is not
// asked here. Not written in the pages read: any rate limit, and the largest page — so no size is asked for and the
// pages come as large as Baserow makes them, read by number while the answer names a next one (its address is not
// followed). Only GET requests are made.
export const baserow:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='BASEROW_DATABASE_TOKEN',BASE='https://api.baserow.io/api/database/';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
// a cell as a plain value: text, a number, true or false; an object by its value or name, failing that as its JSON
const one=(v:unknown):string=>v&&typeof v==='object'?txt((v as Obj).value)??txt((v as Obj).name)??JSON.stringify(v):String(v);
const plain=(v:unknown):string|number|boolean|null=>v===null||v===undefined||v===''?null:typeof v==='string'||typeof v==='boolean'?v:typeof v==='number'?(Number.isFinite(v)?v:null):Array.isArray(v)?(v.map(one).join(', ')||null):one(v);
const field=(name:string):string=>{const f=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');return /^[a-z]/.test(f)?f:'c_'+f;};
async function ask(c:ToolCtx,path:string,what:string):Promise<any>{
 const key=c.env(KEY);
 if(!key)throw Error('Baserow is asked with a workspace\'s own key: ask through a connection (connection.connect({source: "baserow", secret: "<database token>"})).');
 // noCache: the answer is this workspace's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Token '+key,Accept:'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Baserow did not accept the token of this connection (HTTP 401): it is wrong or was deleted, or may not read '+what+' — a database token reads only the tables it was allowed. Its user connects again with a current database token.');
  if(e.status===404)throw Error('Baserow has no '+what+' (HTTP 404): the table is not one the token reaches (tables lists them).');
  if(e.status===400)throw Error('Baserow did not take the question about '+what+' (HTTP 400): a view that is not of this table, or a page past the last. '+e.message);
  if(e.status===429)throw Error('Baserow is asked too fast (HTTP 429): it publishes no figure. '+e.message);
  throw e;}
}
const out=(title:string,rows:Obj[])=>({title,source:'Baserow API (the connected workspace)',rows});
const TABLE=int('The table, by its number (tables lists them).',1,2147483647);
return {id:'baserow',name:'Baserow',description:'A workspace\'s own Baserow tables, read-only: the tables a database token reaches, a table\'s fields, and its rows with one field per column, asked with a database token through a connection.',available:env=>!!env(KEY),tools:[
 tool('tables','The tables the token may create, read, change or delete rows in: number, name, place in its database, and the database it is in.',{},
  async(_a,c)=>{const r=await ask(c,'tables/all-tables/','tables');if(!Array.isArray(r))throw Error('Baserow did not answer with a list of tables.');
   return out('Baserow tables',(r as Obj[]).map(v=>({id:String(v.id),name:txt(v.name),position:num(v.order),database_id:txt(v.database_id)})));}),
 tool('fields','The fields (columns) of one table: name, kind, whether it is the one that names a row, whether read-only, and its description.',{table:TABLE},
  async(a,c)=>{const r=await ask(c,'fields/table/'+a.table+'/','fields of table '+a.table);if(!Array.isArray(r))throw Error('Baserow did not answer with a list of fields.');
   return out('Baserow fields of table '+a.table,(r as Obj[]).map(v=>({table_id:String(a.table),id:String(v.id),name:txt(v.name),type:txt(v.type),position:num(v.order),is_primary:flag(v.primary),read_only:flag(v.read_only),description:txt(v.description)})));}),
 tool('rows','The rows of one table: each row\'s number and one field per column of the table — text, numbers and true or false as they are, a choice or a linked row by its value or name, several as comma-separated text.',
  {table:TABLE,search:opt(str('Only rows in which this is found.',200)),view:opt(int('Only the rows of this view, with its filters and order, by its number.',1,2147483647)),count:opt(int('How many (default 500, up to 100,000). Each page is one request.',1,100000))},
  async(a,c)=>{const want=a.count||500,rows:Obj[]=[],what='rows of table '+a.table;
   for(let page=1;page<=10000&&rows.length<want;page++){const p=new URLSearchParams({user_field_names:'true'});if(a.search)p.set('search',a.search);if(a.view)p.set('view_id',String(a.view));p.set('page',String(page));
    const r=await ask(c,'rows/table/'+a.table+'/?'+p,what);if(!Array.isArray(r?.results))throw Error('Baserow did not answer with a list of rows.');
    rows.push(...r.results as Obj[]);if(!r.next||!r.results.length)break;}
   return out('Baserow rows of table '+a.table,rows.slice(0,want).map(v=>{const row:Obj={row_id:String(v.id)};
    for(const [k,x] of Object.entries(v)){if(k==='id'||k==='order'||k==='metadata')continue;let f=field(k);while(f in row)f+='_';row[f]=plain(x);}
    return row;}));}),
]};
})();
