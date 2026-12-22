import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Notion, studied 2026-12-21 from developers.notion.com (no workspace: never asked live). A user's own workspace,
// asked with the token of an internal integration (a "connection") of theirs, sent as a Bearer token with the
// Notion-Version header. Since version 2025-09-03 a database is a container and its rows live in its data sources
// (most databases have one): POST /v1/search with filter {property:"object", value:"data_source"} lists the data
// sources the integration was given, and POST /v1/data_sources/<id>/query lists the pages (rows) of one, answered
// {results:[…], has_more, next_cursor}; the next page is start_cursor=<next_cursor>. The version is pinned to
// 2026-03-11: from 2026-12-01 a row comes with its title only unless every other property is asked for by name.
// A page's properties are typed objects ({type:"select", select:{name}}); they are flattened here to plain values.
export const notion:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='NOTION_ACCESS_TOKEN',VERSION='2026-03-11',BASE='https://api.notion.com/v1/';
type Obj=Record<string,any>;
const headersOf=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Notion is asked with a user\'s own key: ask through a connection (connection.connect({source: "notion", secret: "<integration token>"})).');
 return {Authorization:'Bearer '+key,'Notion-Version':VERSION};};
const refused=(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Notion did not accept the token of this connection (HTTP 401): it is wrong or was revoked. Its user connects again with a current token.');
 if(e instanceof PublicHttpError&&e.status===403)throw Error('The integration of this connection may not read this (HTTP 403): it needs the capability to read content. '+e.message);
 throw e;};
// Notion answers lists only to a question sent as a body.
async function post(c:ToolCtx,path:string,body:Obj):Promise<Obj>{
 const headers=headersOf(c);const door=(await import('../door')).door();
 if(!door)throw Error('Notion answers only questions sent as a body: its code runs through a platform\'s door.');
 return await door.post(BASE+path,body,{headers}) as Obj;
}
const text=(list:unknown):string|null=>Array.isArray(list)?list.map(t=>String((t as Obj)?.plain_text??'')).join('')||null:null;
const join=(list:unknown[]):string|null=>{const parts=list.filter(x=>x!==null&&x!==undefined&&x!=='').map(String);return parts.length?parts.join(', '):null;};
const who=(u:Obj|null|undefined):string|null=>u?.name||u?.person?.email||u?.id||null;
const span=(d:Obj|null|undefined):string|null=>d?.start?(d.end?d.start+'/'+d.end:String(d.start)):null;
// One property of a page as one plain value.
function value(p:Obj|null|undefined):unknown{
 const t=String(p?.type||''),v=p?.[t];
 switch(t){
  case 'title':case 'rich_text':return text(v);
  case 'number':case 'checkbox':case 'url':case 'email':case 'phone_number':case 'created_time':case 'last_edited_time':return v??null;
  case 'select':case 'status':return v?.name??null;
  case 'multi_select':return join((v||[]).map((o:Obj)=>o?.name));
  case 'date':return span(v);
  case 'people':return join((v||[]).map(who));
  case 'created_by':case 'last_edited_by':return who(v);
  // a file kept by Notion has an address that expires within the hour: its name is what stays
  case 'files':return join((v||[]).map((f:Obj)=>f?.external?.url||f?.name));
  case 'relation':return join((v||[]).map((r:Obj)=>r?.id));
  case 'formula':return v?.type==='date'?span(v.date):v&&v.type!=='unsupported'?v[v.type]??null:null;
  case 'rollup':return v?.type==='array'?join((v.array||[]).map(value)):v?.type==='date'?span(v.date):v&&v.type!=='unsupported'?v[v.type]??null:null;
  case 'unique_id':return v&&v.number!==null&&v.number!==undefined?(v.prefix?v.prefix+'-':'')+v.number:null;
  case 'verification':return v?.state??null;
  case 'place':return v?(v.name||v.address||(v.lat!==undefined&&v.lon!==undefined?v.lat+', '+v.lon:null)):null;
  case 'button':return null;
  default:return v===null||v===undefined?null:typeof v==='object'?JSON.stringify(v):v;}
}
const ID=/^[0-9a-fA-F]{8}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{12}$/;
const out=(title:string,rows:Obj[],note?:string)=>({title,source:'Notion API '+VERSION+' (the connected workspace)',...(note?{note}:{}),rows});
return {id:'notion',name:'Notion',description:'A user\'s own Notion workspace, read-only: the databases an integration was given and the rows of one, each property as a plain value, asked with that integration\'s token through a connection.',available:env=>!!env(KEY),tools:[
 tool('databases','The databases (their data sources) the integration was given, the last changed first.',{query:opt(str('Only those whose title has these words.',200)),count:opt(int('How many (default 100, up to 10,000).',1,10000))},
  async(a,c)=>{const want=a.count||100,rows:Obj[]=[];let cursor='';
   while(rows.length<want){
    const r=await post(c,'search',{...(a.query?{query:a.query}:{}),filter:{property:'object',value:'data_source'},sort:{timestamp:'last_edited_time',direction:'descending'},page_size:Math.min(100,want-rows.length),...(cursor?{start_cursor:cursor}:{})}).catch(refused);
    const got:Obj[]=r?.results||[];rows.push(...got);
    if(!r?.has_more||!r.next_cursor||!got.length)break;cursor=String(r.next_cursor);}
   return out('Notion databases',rows.slice(0,want).map(d=>({id:d.id,title:text(d.title),description:text(d.description),database_id:d.parent?.database_id||null,url:d.url??null,
    properties:Object.entries((d.properties||{}) as Obj).map(([n,p])=>n+' ('+String((p as Obj)?.type)+')').join(', ')||null,created_at:d.created_time??null,updated_at:d.last_edited_time??null,in_trash:d.in_trash??null})));}),
 tool('rows','The rows (pages) of one database, one column per property, each as a plain value.',{database:str('The database: the id of its data source as databases lists it, or the id of the database itself (the 32 letters and digits in its address).',40,ID),count:opt(int('How many (default 100, up to 10,000).',1,10000))},
  async(a,c)=>{const want=a.count||100,rows:Obj[]=[];let cursor='',source=String(a.database),note='';
   while(rows.length<want){
    const body={page_size:Math.min(100,want-rows.length),...(cursor?{start_cursor:cursor}:{})};
    let r:Obj;
    try{r=await post(c,'data_sources/'+source+'/query',body);}
    catch(e){
     // The id of a database rather than of its data source (it is the one in a database's address): its data sources
     // are asked for, and the first is read.
     if(!(e instanceof PublicHttpError&&(e.status===404||e.status===400))||rows.length||source!==String(a.database))refused(e);
     const d=await c.http.json(BASE+'databases/'+source,{headers:headersOf(c),noCache:true}).catch((e2:unknown)=>{
      if(e2 instanceof PublicHttpError&&(e2.status===404||e2.status===400))throw Error('Notion has no database "'+a.database+'" that this integration reaches (HTTP '+e2.status+'): the database must be shared with the integration (its ••• menu > Connections).');
      return refused(e2);}) as Obj;
     const sources:Obj[]=d?.data_sources||[];if(!sources.length)throw Error('The Notion database "'+a.database+'" has no data source to read.');
     source=String(sources[0].id);if(sources.length>1)note='This database has '+sources.length+' data sources; the first ("'+String(sources[0].name||'')+'") was read. databases lists each with its own id.';
     continue;}
    const got:Obj[]=r?.results||[];rows.push(...got);
    if(!r?.has_more||!r.next_cursor||!got.length)break;cursor=String(r.next_cursor);}
   const taken=rows.slice(0,want).filter(p=>p?.object!=='data_source'),names=[...new Set(taken.flatMap(p=>Object.keys(p.properties||{})))];
   return out('Notion rows',taken.map(p=>({page_id:p.id,url:p.url??null,created_time:p.created_time??null,last_edited_time:p.last_edited_time??null,...Object.fromEntries(names.map(n=>[n,value(p.properties?.[n])]))})),note||undefined);}),
]};
})();
