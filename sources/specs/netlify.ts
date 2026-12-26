import type {SourceSpec,FieldSpec} from '../spec';
// Netlify, studied 2026-12-25 from its documentation (docs.netlify.com: Get started with the Netlify API), its
// published OpenAPI file (open-api.netlify.com/swagger.json) and its website terms of use. There was no account to
// ask, so the live check has never run. A per-user source: a user connects their own Netlify with a personal access
// token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const u=(name:string,means:string):FieldSpec=>({name,means,type:'url'});
export const netlifySpec:SourceSpec={
 id:'netlify',name:'Netlify',publisher:'Netlify, Inc.',firstHand:true,
 homepage:'https://www.netlify.com',docs:'https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/',base:'https://api.netlify.com/api/v1',
 terms:{licence:'The user\'s own sites and deploys, under Netlify\'s agreements',use:'The sites and deploys are those the token\'s user may see, and are seen here by the user who connected alone. A deploy may carry a commit\'s title, written by a colleague. Netlify\'s website terms of use, as read, do not speak of the API; the subscription agreement and acceptable use policy that govern the service were not read. Read-only: only GET requests are made; nothing is deployed, changed or deleted. A site\'s password, deploy hook and notification address and a deploy\'s skew-protection token are never read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'NETLIFY_ACCESS_TOKEN',perUser:true,paceMs:150,
  rateLimit:'"Up to 500 requests per minute for most requests"; each answer tells X-RateLimit-Limit, -Remaining and -Reset. Over the limit is taken to be HTTP 429. Requests are spaced 0.15 seconds apart.',
  notes:'The secret of a connection is a personal access token (Applications > Personal access tokens), sent as "Authorization: Bearer <token>". Its user picks when it expires; a password reset makes every token made before it void for good; a team that signs in by single sign-on refuses a token unless access to it was granted when the token was made. The documentation\'s example request names its maker and an address in User-Agent; it does not say one is required, and none is set here. Lists come 100 a page; the Link header that names the next is not seen here, so a list is read until a page is not full. Not written in the pages read: the order of the rows, and the statuses of refusals.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The sites the user may see and each site\'s deploys. Build logs, forms and their submissions, functions, environment variables, DNS and bandwidth are not read.',
 operations:{
  sites:{means:'The sites the token\'s user may see: name, its addresses, its own domain, the team it belongs to, plan, state, where its code comes from, and when it was made, changed and last published.',
   params:{filter:{type:'string',means:'all: every site; owner: those of the user\'s own teams; guest: those shared with the user.',values:['all','owner','guest']},name:{type:'string',means:'Only sites whose name holds this.',example:'docs'},count:{type:'integer',means:'How many (default 500, up to 10,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (per_page), page by page from 1 until a page is not full',fields:[id('id','The site\'s id: what deploys is asked by'),s('name','Its name'),s('state','Its state, in Netlify\'s word'),s('plan','Its plan'),u('url','Its address'),s('custom_domain','Its own domain, where it has one'),u('admin_url','Its page in Netlify'),s('account','The team it belongs to'),s('account_slug','That team\'s short name'),s('git_provider','Where its code is kept'),b('managed_dns','Whether Netlify runs its DNS'),
    id('published_deploy_id','The deploy now published'),time('published_at','When that deploy was published'),time('created_at','When the site was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'The sites the user may see, up to 500.'},{args:{filter:'owner'},finds:'Only those of the user\'s own teams.'}]},
  deploys:{means:'The deploys of one site, as Netlify lists them: state, what it is for (production, a preview, a branch), branch, commit, title, any error, framework, its own address, and when it was made, changed and published.',
   params:{site:{type:'string',means:'The site, by its id or its domain (sites lists them).',example:'example.netlify.app',required:true},state:{type:'string',means:'Only deploys in this state.',values:['new','pending_review','accepted','rejected','enqueued','building','uploading','uploaded','preparing','prepared','processing','processed','ready','error','retrying']},branch:{type:'string',means:'Only deploys of this branch.',example:'main'},production:{type:'boolean',means:'true: only production deploys.'},count:{type:'integer',means:'How many (default 200, up to 5,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (per_page), page by page from 1 until a page is not full',fields:[id('site_id','The site'),id('id','The deploy\'s id'),s('state','ready, error, building …'),s('context','What it is for, in Netlify\'s word'),s('branch','The branch built'),s('commit_ref','The commit built'),u('commit_url','That commit\'s page'),s('title','Its title — the commit\'s first line, where it came from one'),s('error_message','What went wrong, where it failed'),s('framework','The framework Netlify found'),
    b('draft','Whether a draft, which does not replace what is published'),b('skipped','Whether the build was skipped'),b('locked','Whether publishing is locked at this deploy'),u('url','The deploy\'s own address'),time('created_at','When it was made'),time('updated_at','When it last changed'),time('published_at','When it was published')]},
   examples:[{args:{site:'example.netlify.app'},finds:'The 200 deploys Netlify lists first for the site.'},{args:{site:'example.netlify.app',state:'error'},finds:'Deploys that failed, with why.'}],
   pitfalls:['The order of the rows is Netlify\'s own and is not documented: sort by created_at.','How long a build took is not among the fields: updated_at less created_at is close, not exact.']},
 },
 check:{operation:'sites',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
