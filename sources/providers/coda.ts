import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Coda — which its publisher now calls Superhuman Docs — studied 2026-12-25 from its API reference (coda.io/
// developers/apis/v1, which now answers at docs.superhuman.com/developers/apis/v1) and the OpenAPI file it
// publishes (coda.io/apis/v1/openapi.json): "This API uses a base path of https://docs.superhuman.com/apis/v1"; an
// API token made under My account, sent as Authorization: Bearer; list endpoints give items and, while more remain,
// nextPageToken — passed alone as pageToken, "Any other parameters provided alongside a pageToken will be ignored";
// "The maximum page size may change at any time"; limits per user: reading 100 requests in 6 seconds, listing docs 4
// in 6 seconds, then 429; and GET /docs, /docs/{docId}/tables, …/columns and …/rows (useColumnNames, valueFormat
// simple: text, numbers and true or false, a list as comma-separated text). There was no account to ask, so it was
// never asked live. A user's own docs and the tables in them. What the API reads is the doc's latest snapshot, which
// "might be slightly stale". Not read: the developer terms. Only GET requests are made.
export const coda:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='CODA_API_TOKEN',BASE='https://docs.superhuman.com/apis/v1/';
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
// a cell as a plain value: text, a number, true or false; anything else as its JSON
const plain=(v:unknown):string|number|boolean|null=>v===null||v===undefined||v===''?null:typeof v==='string'||typeof v==='boolean'?v:typeof v==='number'?(Number.isFinite(v)?v:null):JSON.stringify(v);
// a column's name as a field's: lower case, what is not a letter or digit as _
const field=(name:string):string=>{const f=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');return /^[a-z]/.test(f)?f:'c_'+f;};
const DOC=/^[A-Za-z0-9_-]{1,80}$/,TABLE=/^[^/?#\\\u0000-\u001f]{1,200}$/;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Coda is asked with a user\'s own key: ask through a connection (connection.connect({source: "coda", secret: "<API token>"})).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Coda did not accept the token of this connection (HTTP 401): it is wrong or was revoked. Its user connects again with a current API token (made under My account).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): its user may not open this doc. '+e.message);
  if(e.status===404)throw Error('Coda has no '+what+' (HTTP 404): the doc or table is not one the token\'s user may see (docs and tables list them).');
  if(e.status===400)throw Error('Coda did not take the question about '+what+' (HTTP 400). '+e.message);
  if(e.status===429)throw Error('Coda is asked too fast (HTTP 429): 100 reads in six seconds for a user, four when listing docs. '+e.message);
  throw e;}
}
// items, then the next page by its token alone, while the answer carries one
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];let token='';
 for(let i=0;i<5000&&rows.length<want;i++){const p=token?new URLSearchParams({pageToken:token}):new URLSearchParams(q);
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.items))throw Error('Coda did not answer with a list of '+what+'.');
  rows.push(...r.items as Obj[]);const next=txt(r.nextPageToken);if(!next||next===token||!r.items.length)break;token=next;}
 return rows.slice(0,want);
}
const at=(doc:string,table?:string):string=>'docs/'+encodeURIComponent(doc)+(table===undefined?'':'/tables/'+encodeURIComponent(table));
const out=(title:string,rows:Obj[])=>({title,source:'Coda (Superhuman Docs) API (the connected user)',rows});
const DOCARG=str('The doc, by its id (docs lists them; it follows "_d" in the doc\'s address): "AbCDeFGH".',80,DOC),TABLEARG=str('The table or view, by its id (tables lists them: "grid-…") or its name.',200,TABLE);
return {id:'coda',name:'Coda (Superhuman Docs)',description:'A user\'s own Coda docs — now called Superhuman Docs — read-only: the docs they have opened, the tables and views of a doc, a table\'s columns, and its rows with one field per column, asked with an API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('docs','The docs the token\'s user may open and has opened at least once, the latest touched first: name, owner, workspace, folder, and when it was made and last changed.',
  {search:opt(str('Only docs that match this.',200)),owned:opt(bool('true: only docs the user owns.')),count:opt(int('How many (default 200, up to 5,000). Each 100 are one request, and listing docs is allowed four in six seconds.',1,5000))},
  async(a,c)=>{const q:[string,string][]=[['limit','100']];if(a.search)q.push(['query',a.search]);if(a.owned===true)q.push(['isOwner','true']);
   return out('Coda docs',(await pages(c,'docs',q,a.count||200,'docs')).map(v=>({id:String(v.id),name:txt(v.name),owner:txt(v.owner),owner_name:txt(v.ownerName),workspace_id:txt(v.workspaceId),folder_id:txt(v.folderId),created_at:txt(v.createdAt),updated_at:txt(v.updatedAt),url:txt(v.browserLink)})));}),
 tool('tables','The tables and views of one doc: name, whether a table or a view, and the page it is on.',{doc:DOCARG},
  async(a,c)=>out('Coda tables of doc '+a.doc,(await pages(c,at(a.doc)+'/tables',[['limit','100']],100000,'tables of doc '+a.doc)).map(v=>({doc_id:String(a.doc),id:String(v.id),name:txt(v.name),kind:txt(v.tableType),page:txt(v.parent?.name),page_id:txt(v.parent?.id),url:txt(v.browserLink)})))),
 tool('columns','The columns of one table: name, kind of value, whether it is the column that names a row, and its formula where it is calculated.',{doc:DOCARG,table:TABLEARG},
  async(a,c)=>out('Coda columns of '+a.table,(await pages(c,at(a.doc,a.table)+'/columns',[['limit','100']],100000,'columns of table '+a.table)).map(v=>({doc_id:String(a.doc),table:String(a.table),id:String(v.id),name:txt(v.name),kind:txt(v.format?.type),is_list:flag(v.format?.isArray),display:flag(v.display),calculated:flag(v.calculated),formula:txt(v.formula)})))),
 tool('rows','The rows of one table: each row\'s id, name, place, when made and changed, and one field per column of the table — text, numbers and true or false as they are, a list as comma-separated text.',
  {doc:DOCARG,table:TABLEARG,visible_only:opt(bool('true: only the rows and columns the table shows.')),count:opt(int('How many (default 500, up to 100,000). Each 200 asked for are one request; Coda may give fewer a page.',1,100000))},
  async(a,c)=>{const q:[string,string][]=[['useColumnNames','true'],['valueFormat','simple'],['limit','200']];if(a.visible_only===true)q.push(['visibleOnly','true']);
   return out('Coda rows of '+a.table,(await pages(c,at(a.doc,a.table)+'/rows',q,a.count||500,'rows of table '+a.table)).map(v=>{const row:Obj={row_id:String(v.id),row_name:txt(v.name),row_index:typeof v.index==='number'?v.index:null,row_created_at:txt(v.createdAt),row_updated_at:txt(v.updatedAt),row_url:txt(v.browserLink)};
    for(const [k,x] of Object.entries(v.values&&typeof v.values==='object'?v.values as Obj:{})){let f=field(k);while(f in row)f+='_';row[f]=plain(x);}
    return row;}));}),
]};
})();
