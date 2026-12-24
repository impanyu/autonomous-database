import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Confluence Cloud, studied 2026-12-23 from its REST API v2 documentation: developer.atlassian.com/cloud/confluence/
// rest/v2/intro/ (basic auth for direct use; cursor pagination: limit and cursor, the next page as a relative address
// in the Link header and under _links.next of the answer, absent on the last page), /cloud/confluence/
// basic-auth-for-rest-apis/ (the Atlassian account's email as the name, an API token as the password) and the
// specification the reference is drawn from (dac-static.atlassian.com/cloud/confluence/openapi-v2.v3.json: the
// address https://{your-domain}/wiki/api/v2, GET /spaces and GET /pages with their parameters — limit up to 250 —
// and what a space and a page hold). There was no site to ask, so it was never asked live. A user's own Confluence
// site, asked at https://<site>.atlassian.net/wiki/api/v2. Not read: the rate limits. The text of a page is not
// read (no body-format is asked for): only what a page is, where it sits and when it changed. Only GET requests are made.
export const confluence:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='CONFLUENCE_API_TOKEN',PAGE=250;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const ID=/^\d{1,20}$/;
function where(c:ToolCtx):{root:string;headers:Record<string,string>;site:string}{
 const key=c.env(KEY);
 if(!key)throw Error('Confluence is asked with a user\'s own token: ask through a connection (connection.connect({source: "confluence", secret: "<email>:<API token>", settings: {site: "<yours>"}})).');
 const site=String(c.settings?.site||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\.atlassian\.net.*$/,'');
 if(!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(site))throw Error('A Confluence connection says which site: settings {site: "acme"} — the first part of acme.atlassian.net.');
 const i=key.indexOf(':'),email=i>0?key.slice(0,i):'',token=i>0?key.slice(i+1):'';
 if(!/^[^\s@:]+@[^\s@:]+$/.test(email)||!token)throw Error('The secret of this connection is not "<email>:<API token>" — the address of the Atlassian account that made the token, a colon, the token. Its user connects again.');
 return {root:'https://'+site+'.atlassian.net',headers:{Authorization:'Basic '+Buffer.from(email+':'+token,'utf8').toString('base64'),Accept:'application/json'},site};
}
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<{rows:Obj[];web:string}>{
 const {root,headers,site}=where(c),rows:Obj[]=[];let cursor='',web=root+'/wiki';
 for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams(q);p.set('limit',String(Math.min(PAGE,want)));if(cursor)p.set('cursor',cursor);
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(root+'/wiki/api/v2/'+path+'?'+p,{headers,noCache:true}).catch((e:unknown):never=>{
   if(!(e instanceof PublicHttpError))throw e;
   if(e.status===401)throw Error('Confluence at '+site+'.atlassian.net did not accept the token of this connection (HTTP 401): the email or the API token is wrong, or the token was revoked. Its user connects again.');
   if(e.status===403)throw Error('The user of this connection may not read '+what+' at '+site+'.atlassian.net (HTTP 403): they need the permission to use Confluence there. '+e.message);
   if(e.status===404)throw Error('There is no Confluence at '+site+'.atlassian.net, or no '+what+' this user reaches there (HTTP 404): check the site of the connection.');
   if(e.status===429)throw Error('Confluence is asked too fast (HTTP 429): wait as long as its Retry-After says. '+e.message);
   throw e;}) as Obj;
  if(!Array.isArray(r?.results))throw Error('Confluence did not answer with a list of '+what+'.');
  rows.push(...r.results as Obj[]);
  const base=txt(r._links?.base);if(base&&base.startsWith(root+'/'))web=base.replace(/\/+$/,'');
  let next='';try{next=new URL(String(r._links?.next||''),root).searchParams.get('cursor')||'';}catch{next='';}
  if(!next||next===cursor||!r.results.length)break;cursor=next;}
 return {rows:rows.slice(0,want),web};
}
const link=(web:string,v:Obj):string|null=>{const w=txt(v._links?.webui);return w&&w.startsWith('/')?web+w:null;};
const out=(title:string,rows:Obj[])=>({title,source:'Confluence Cloud REST API v2 (the connected site)',rows});
return {id:'confluence',name:'Confluence',description:'A user\'s own Confluence Cloud site, read-only: its spaces, and its pages — title, the space and the page each sits under, status, who made and owns it, its version and when that was written — without their text, asked with an API token of the user through a connection.',available:env=>!!env(KEY),tools:[
 tool('spaces','The spaces the user may see, by id from the lowest: key, name, type, status, who made and owns it, its home page, when made.',
  {type:opt(oneOf(['global','collaboration','knowledge_base','personal'],'Only spaces of this type.')),status:opt(oneOf(['current','archived'],'Only spaces in this status.')),keys:opt(str('Only spaces with these keys, comma-separated: "ENG,HR".',400,/^[A-Za-z0-9_~.,-]+$/)),count:opt(int('How many (default 1,000, up to 50,000). Each 250 are one request.',1,50000))},
  async(a,c)=>{const q:[string,string][]=[];if(a.type)q.push(['type',a.type]);if(a.status)q.push(['status',a.status]);if(a.keys)q.push(['keys',a.keys]);
   const {rows,web}=await pages(c,'spaces',q,a.count||1000,'spaces');
   return out('Confluence spaces',rows.map(v=>({id:String(v.id),key:txt(v.key),name:txt(v.name),type:txt(v.type),status:txt(v.status),author_id:txt(v.authorId),owner_id:txt(v.spaceOwnerId),homepage_id:txt(v.homepageId),created_at:txt(v.createdAt),url:link(web,v)})));}),
 tool('pages','Pages the user may see: title, status, the space it is in and the page it sits under, who made and owns it, its version number and when and by whom that version was written. Their text is not read.',
  {space:opt(str('Only pages of this space, by its id (spaces lists them).',20,ID)),title:opt(str('Only pages with exactly this title.',300)),status:opt(oneOf(['current','archived','trashed','deleted'],'Only pages in this status. Left out: current and archived.')),
   sort:opt(oneOf(['-modified-date','modified-date','-created-date','created-date','title','id'],'The order (default -modified-date: the latest changed first).')),count:opt(int('How many (default 1,000, up to 100,000). Each 250 are one request.',1,100000))},
  async(a,c)=>{const q:[string,string][]=[['sort',a.sort||'-modified-date']];if(a.space)q.push(['space-id',a.space]);if(a.title)q.push(['title',a.title]);if(a.status)q.push(['status',a.status]);
   const {rows,web}=await pages(c,'pages',q,a.count||1000,'pages');
   return out('Confluence pages',rows.map(v=>({id:String(v.id),title:txt(v.title),status:txt(v.status),subtype:txt(v.subtype),space_id:txt(v.spaceId),parent_id:txt(v.parentId),parent_type:txt(v.parentType),position:num(v.position),author_id:txt(v.authorId),owner_id:txt(v.ownerId),
    version:num(v.version?.number),version_at:txt(v.version?.createdAt),version_author_id:txt(v.version?.authorId),version_message:txt(v.version?.message),created_at:txt(v.createdAt),url:link(web,v)})));}),
]};
})();
