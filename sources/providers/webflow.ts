import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Webflow, studied 2026-12-23 from its Data API v2 documentation (developers.webflow.com/data/v2.0.0/reference/):
// rest-introduction, authentication/site-token (a token made by a site's administrator, with scopes, sent as
// "Authorization: Bearer <token>"; it expires after 365 days unused), rate-limits (60 requests a minute on the
// Starter and Basic site plans, 120 on CMS, eCommerce and Business; 429 with Retry-After; X-RateLimit-* headers),
// sites/list (GET https://api.webflow.com/v2/sites), cms/collections/list (GET /v2/sites/{site_id}/collections) and
// cms/collection-items/staged-items/list-items (GET /v2/collections/{collection_id}/items: limit up to 100, offset,
// name, slug, sortBy, sortOrder; {items, pagination:{limit, offset, total}}). There was no site to ask, so it was
// never asked live. A site owner's own Webflow, asked with a site token. An item's own fields differ from one
// collection to the next, so they come as one JSON text. Only GET requests are made.
export const webflow:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='WEBFLOW_API_TOKEN',BASE='https://api.webflow.com/v2/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const ID=/^[A-Za-z0-9]{8,40}$/;
async function ask(c:ToolCtx,path:string,what:string,scope:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Webflow is asked with a site owner\'s own key: ask through a connection (connection.connect({source: "webflow", secret: "<site token>"})).');
 // noCache: the answer is this owner's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Webflow did not accept the token of this connection for '+what+' (HTTP 401): it is wrong, was revoked, has gone unused for a year, or does not reach them. Its user connects again with a current site token (Site settings > Apps & integrations > API access).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): it needs the scope '+scope+'. '+e.message);
  if(e.status===404)throw Error('Webflow has no '+what+' that this token reaches (HTTP 404): check the id (sites and collections list them), and that the token is of that site.');
  if(e.status===429)throw Error('Webflow is asked too fast (HTTP 429): a token is allowed 60 or 120 requests a minute by the site\'s plan; its answer says how long to wait (Retry-After). '+e.message);
  throw e;}
}
const out=(title:string,rows:Obj[])=>({title,source:'Webflow Data API v2 (the connected site)',rows});
return {id:'webflow',name:'Webflow',description:'A site owner\'s own Webflow, read-only: the sites a token reaches, the CMS collections of a site, and the items of a collection — name, slug, whether a draft or archived, when made, changed and published, and its own fields — asked with a site token through a connection.',available:env=>!!env(KEY),tools:[
 tool('sites','The sites the token reaches: name, short name, workspace, time zone, its own domains, when made and last published.',{},
  async(_a,c)=>{const r=await ask(c,'sites','sites','sites:read');if(!Array.isArray(r?.sites))throw Error('Webflow did not answer with a list of sites.');
   return out('Webflow sites',(r.sites as Obj[]).map(v=>({id:String(v.id),name:txt(v.displayName),short_name:txt(v.shortName),workspace_id:txt(v.workspaceId),time_zone:txt(v.timeZone),domains:(Array.isArray(v.customDomains)?v.customDomains:[]).map((d:Obj)=>d?.url).filter(Boolean).join(', ')||null,
    preview_url:txt(v.previewUrl),created_at:txt(v.createdOn),last_published_at:txt(v.lastPublished)})));}),
 tool('collections','The CMS collections of one site: name, the name of one item, slug, when made and last changed.',
  {site:str('The site, by its id (sites lists them).',40,ID)},
  async(a,c)=>{const r=await ask(c,'sites/'+a.site+'/collections','collections of site '+a.site,'cms:read');if(!Array.isArray(r?.collections))throw Error('Webflow did not answer with a list of collections.');
   return out('Webflow collections',(r.collections as Obj[]).map(v=>({id:String(v.id),site_id:String(a.site),name:txt(v.displayName),singular_name:txt(v.singularName),slug:txt(v.slug),created_at:txt(v.createdOn),updated_at:txt(v.lastUpdated)})));}),
 tool('items','The items of one CMS collection, as they stand in the editor (staged, published or not): name, slug, whether a draft or archived, when made, last changed and last published, and the item\'s own fields as one JSON text.',
  {collection:str('The collection, by its id (collections lists them).',40,ID),name:opt(str('Only items with exactly this name.',300)),slug:opt(str('Only the item with exactly this slug.',300)),
   sort:opt(oneOf(['lastUpdated','createdOn','lastPublished','name','slug'],'What to order by: the dates the latest first, name and slug from A (default lastUpdated).')),count:opt(int('How many (default 1,000, up to 100,000). Each 100 are one request.',1,100000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[],by=a.sort||'lastUpdated';
   for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams({limit:String(PAGE),offset:String(rows.length),sortBy:by,sortOrder:by==='name'||by==='slug'?'asc':'desc'});if(a.name)p.set('name',a.name);if(a.slug)p.set('slug',a.slug);
    const r=await ask(c,'collections/'+a.collection+'/items?'+p,'items of collection '+a.collection,'cms:read');if(!Array.isArray(r?.items))throw Error('Webflow did not answer with a list of items.');
    rows.push(...r.items as Obj[]);const total=Number(r.pagination?.total);if(r.items.length<PAGE||(Number.isFinite(total)&&rows.length>=total))break;}
   return out('Webflow items',rows.slice(0,want).map(v=>{const f:Obj=v.fieldData&&typeof v.fieldData==='object'?v.fieldData:{};
    return {id:String(v.id),collection_id:String(a.collection),name:txt(f.name),slug:txt(f.slug),draft:flag(v.isDraft),archived:flag(v.isArchived),locale_id:txt(v.cmsLocaleId),fields:JSON.stringify(f),created_at:txt(v.createdOn),updated_at:txt(v.lastUpdated),last_published_at:txt(v.lastPublished)};}));}),
]};
})();
