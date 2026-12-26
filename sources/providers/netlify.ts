import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Netlify (site hosting), studied 2026-12-25 from its documentation (docs.netlify.com/api-and-cli-guides/api-guides/
// get-started-with-api: "All URLs start with https://api.netlify.com/api/v1/"; a personal access token made under
// Applications > Personal access tokens, with an expiry its user picks, sent as Authorization: Bearer; "up to 500
// requests per minute for most requests", told in X-RateLimit-Limit, -Remaining and -Reset; lists of over 100 come
// in pages: page from 1, per_page up to 100, a Link header naming the next) and its published OpenAPI file
// (open-api.netlify.com/swagger.json: GET /sites — name, filter all | owner | guest — and GET /sites/{site_id}/
// deploys — state, branch, production — with the fields of a site and a deploy). There was no account to ask, so it
// was never asked live. A user's own sites. The Link header is not seen here: a list is read page by page until one
// is not full. The page's example request names its maker and an address in User-Agent; the page does not say one
// is required, and none is set here. A site's password, deploy hook and notification address and a deploy's
// skew-protection token are never read. Only GET requests are made.
export const netlify:ProviderDef=(()=>{
const {str,int,oneOf,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='NETLIFY_ACCESS_TOKEN',BASE='https://api.netlify.com/api/v1/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
// a site's id, or its domain: nothing that could leave the path
const SITE=/^[A-Za-z0-9]([A-Za-z0-9-]|\.(?!\.)){0,252}$/;
const STATES=['new','pending_review','accepted','rejected','enqueued','building','uploading','uploaded','preparing','prepared','processing','processed','ready','error','retrying'] as const;
async function ask(c:ToolCtx,path:string,what:string):Promise<unknown>{
 const key=c.env(KEY);
 if(!key)throw Error('Netlify is asked with a user\'s own key: ask through a connection (connection.connect({source: "netlify", secret: "<personal access token>"})).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Netlify did not accept the token of this connection (HTTP 401): it is wrong, has expired, or was made void when its user reset their password. Its user connects again with a current personal access token (Applications > Personal access tokens).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): a team that signs in by SAML refuses a token not allowed for it when it was made. '+e.message);
  if(e.status===404)throw Error('Netlify has no '+what+' (HTTP 404): the site is not one this user may see (sites lists them).');
  if(e.status===429)throw Error('Netlify is asked too fast (HTTP 429): up to 500 requests a minute; its answer says when the count starts again (X-RateLimit-Reset). '+e.message);
  throw e;}
}
// page by page from 1, until a page is not full
async function pages(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let page=1;page<=1000&&rows.length<want;page++){const p=new URLSearchParams(q);p.set('per_page',String(PAGE));p.set('page',String(page));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r))throw Error('Netlify did not answer with a list of '+what+'.');
  rows.push(...r as Obj[]);if(r.length<PAGE)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Netlify API (the connected user)',rows});
return {id:'netlify',name:'Netlify',description:'A user\'s own Netlify, read-only: the sites they may see — name, address, team, plan, state, when last published — and a site\'s deploys — state, branch, commit, what kind, any error, and when — asked with a personal access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('sites','The sites the token\'s user may see: name, its addresses, its own domain, the team it belongs to, plan, state, where its code comes from, and when it was made, changed and last published.',
  {filter:opt(oneOf(['all','owner','guest'],'all: every site; owner: those of the user\'s own teams; guest: those shared with the user.')),name:opt(str('Only sites whose name holds this.',100)),count:opt(int('How many (default 500, up to 10,000). Each 100 are one request.',1,10000))},
  async(a,c)=>{const q:[string,string][]=[];if(a.name)q.push(['name',a.name]);if(a.filter)q.push(['filter',a.filter]);
   return out('Netlify sites',(await pages(c,'sites',q,a.count||500,'sites')).map(v=>({id:String(v.id),name:txt(v.name),state:txt(v.state),plan:txt(v.plan),url:txt(v.ssl_url)||txt(v.url),custom_domain:txt(v.custom_domain),admin_url:txt(v.admin_url),account:txt(v.account_name),account_slug:txt(v.account_slug),git_provider:txt(v.git_provider),managed_dns:flag(v.managed_dns),
    published_deploy_id:txt(v.published_deploy?.id),published_at:txt(v.published_deploy?.published_at),created_at:txt(v.created_at),updated_at:txt(v.updated_at)})));}),
 tool('deploys','The deploys of one site, as Netlify lists them: state, what it is for (production, a preview, a branch), branch, commit, title, any error, framework, its own address, and when it was made, changed and published.',
  {site:str('The site, by its id or its domain (sites lists them): "example.netlify.app".',253,SITE),state:opt(oneOf(STATES,'Only deploys in this state: "ready", "error".')),branch:opt(str('Only deploys of this branch.',200)),production:opt(bool('true: only production deploys.')),count:opt(int('How many (default 200, up to 5,000). Each 100 are one request.',1,5000))},
  async(a,c)=>{const q:[string,string][]=[];if(a.state)q.push(['state',a.state]);if(a.branch)q.push(['branch',a.branch]);if(a.production!==undefined)q.push(['production',String(a.production)]);
   return out('Netlify deploys of '+a.site,(await pages(c,'sites/'+encodeURIComponent(a.site)+'/deploys',q,a.count||200,'deploys of site '+a.site)).map(v=>({site_id:txt(v.site_id),id:String(v.id),state:txt(v.state),context:txt(v.context),branch:txt(v.branch),commit_ref:txt(v.commit_ref),commit_url:txt(v.commit_url),title:txt(v.title),error_message:txt(v.error_message),framework:txt(v.framework),
    draft:flag(v.draft),skipped:flag(v.skipped),locked:flag(v.locked),url:txt(v.deploy_ssl_url)||txt(v.deploy_url),created_at:txt(v.created_at),updated_at:txt(v.updated_at),published_at:txt(v.published_at)})));}),
]};
})();
