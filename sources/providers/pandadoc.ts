import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// PandaDoc (documents and e-signature), studied 2026-12-25 from its developer pages (developers.pandadoc.com/
// reference): api-key-authentication-process ("Authorization: API-Key {{api_key}}"; a sandbox and a production key,
// both made in the Dev Center, on every plan), list-documents (GET https://api.pandadoc.com/public/v1/documents:
// status by number — 0 draft to 14 scheduled — q, created_from and created_to, modified_from, completed_from, count
// — default 50, most 100 — and page from 1; {results}), limits (per user, over a sliding minute: "List, Status,
// Delete" 2,000; with a sandbox key 10 a minute for any endpoint; 429), its published OpenAPI file (github.com/
// PandaDoc/pandadoc-openapi-specification: GET /public/v1/templates with q, count, page) and its API terms of use.
// There was no account to ask, so it was never asked live. A workspace's own documents. Not written in the pages
// read: how a list ends — no total and no next page come — so it is read until a page is not full; and the time
// zone of the date filters (sent as UTC). A document's content, recipients and fields are not read. Only GET
// requests are made.
export const pandadoc:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='PANDADOC_API_KEY',BASE='https://api.pandadoc.com/public/v1/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const iso=(d:string):string=>d.length===10?d+'T00:00:00Z':d;
// the numbers the list is filtered by, in the order the reference gives them
const STATUS=['draft','sent','completed','uploaded','error','viewed','waiting_approval','approved','rejected','waiting_pay','paid','voided','declined','external_review','scheduled'] as const;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('PandaDoc is asked with a workspace\'s own key: ask through a connection (connection.connect({source: "pandadoc", secret: "<API key>"})).');
 // noCache: the answer is this workspace's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'API-Key '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('PandaDoc did not accept the key of this connection (HTTP 401): it is wrong or was replaced. Its user connects again with a current API key (Dev Center > Configuration).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403): its user lacks the permission. '+e.message);
  if(e.status===400)throw Error('PandaDoc did not take the question about '+what+' (HTTP 400): a filter it does not know. '+e.message);
  if(e.status===429)throw Error('PandaDoc is asked too fast (HTTP 429): lists are allowed 2,000 requests a minute for a user — ten a minute with a sandbox key. '+e.message);
  throw e;}
}
// count and page from 1, until a page is not full
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;page<=1000&&rows.length<want;page++){const p=new URLSearchParams(q);p.set('count',String(PAGE));p.set('page',String(page));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.results))throw Error('PandaDoc did not answer with a list of '+what+'.');
  rows.push(...r.results as Obj[]);if(r.results.length<PAGE)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'PandaDoc API (the connected workspace)',rows});
const COUNT=opt(int('How many (default 500, up to 20,000). Each 100 are one request.',1,20000)),Q=opt(str('Only those whose name holds this (a document\'s reference number too).',200));
return {id:'pandadoc',name:'PandaDoc',description:'A workspace\'s own PandaDoc, read-only: its documents — proposals, quotes, contracts — with where each stands (draft, sent, viewed, completed, paid, declined …) and when it was made, sent, completed and expires, and its templates, asked with an API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('documents','Documents, as PandaDoc lists them (by when the status last changed): name, status, version, and when it was made, changed, sent, completed and expires.',
  {status:opt(oneOf(STATUS,'Only documents in this status.')),search:Q,since:opt(str('Only documents made at or after this day or moment (UTC), "2026-12-01".',20,DATE)),until:opt(str('Only documents made before this day or moment (UTC).',20,DATE)),modified_since:opt(str('Only documents changed at or after this day or moment (UTC).',20,DATE)),completed_since:opt(str('Only documents completed at or after this day or moment (UTC).',20,DATE)),count:COUNT},
  async(a,c)=>{const q:[string,string][]=[];if(a.status)q.push(['status',String(STATUS.indexOf(a.status))]);if(a.search)q.push(['q',a.search]);if(a.since)q.push(['created_from',iso(a.since)]);if(a.until)q.push(['created_to',iso(a.until)]);if(a.modified_since)q.push(['modified_from',iso(a.modified_since)]);if(a.completed_since)q.push(['completed_from',iso(a.completed_since)]);
   return out('PandaDoc documents',(await pages(c,'documents',q,a.count||500,'documents')).map(v=>({id:String(v.id),name:txt(v.name),status:txt(v.status)?.replace(/^document\./,'')??null,version:txt(v.version),date_created:txt(v.date_created),date_modified:txt(v.date_modified),date_sent:txt(v.date_sent),date_completed:txt(v.date_completed),expiration_date:txt(v.expiration_date)})));}),
 tool('templates','The templates documents are made from: name, version, and when it was made and last changed.',{search:Q,count:COUNT},
  async(a,c)=>out('PandaDoc templates',(await pages(c,'templates',a.search?[['q',a.search]]:[],a.count||500,'templates')).map(v=>({id:String(v.id),name:txt(v.name),version:txt(v.version),date_created:txt(v.date_created),date_modified:txt(v.date_modified),content_date_modified:txt(v.content_date_modified)})))),
]};
})();
