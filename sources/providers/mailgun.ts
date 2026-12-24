import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Mailgun, studied 2026-12-23 from its documentation (documentation.mailgun.com, read as the pages' markdown and the
// Send API's OpenAPI file): api-reference/api-overview (the regions: api.mailgun.net and api.eu.mailgun.net —
// domains and suppressions live in the region the domain was made in; limits: 300 requests a second for most
// endpoints, told in X-RateLimit-* headers; 429), api-reference/mg-auth (HTTP Basic with the name "api" and the key
// as password; the account's private key reads lists, a domain's sending key only sends), and in the OpenAPI file
// GET /v4/domains ({total_count, items}; limit up to 1,000, skip), and GET /v3/{domain}/bounces, /unsubscribes and
// /complaints ({items, paging:{next …}}; limit up to 1,000). There was no account to ask, so it was never asked
// live. An account's own Mailgun. The events list is deprecated for a Logs API that is asked by POST and stats for a
// Metrics API likewise: neither is read here. Not written in the pages read: how a suppression list ends — it is
// followed by paging.next until a page comes empty, as the events page says of its own. A domain's SMTP password,
// which the domains list can carry, is never read. Only GET requests are made.
export const mailgun:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='MAILGUN_API_KEY',PAGE=1000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
// "Thu, 11 Dec 2025 01:49:40 UTC" → ISO 8601; what does not read as a date is given as it came
const when=(v:unknown):string|null=>{const t=txt(v);if(!t)return null;const d=Date.parse(t);return Number.isFinite(d)?new Date(d).toISOString():t;};
const DOMAIN=/^[a-z0-9]([a-z0-9-]|\.(?!\.))*\.[a-z]{2,}$/i;
const baseOf=(c:ToolCtx):string=>{const r=String(c.settings?.region||'').trim().toLowerCase();
 if(r&&r!=='us'&&r!=='eu')throw Error('The setting "region" of a Mailgun connection is "eu" for domains made in the EU region, or is left out.');
 return r==='eu'?'https://api.eu.mailgun.net/':'https://api.mailgun.net/';};
async function ask(c:ToolCtx,url:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Mailgun is asked with an account\'s own key: ask through a connection (connection.connect({source: "mailgun", secret: "<private API key>"}); for domains in the EU region add settings: {region: "eu"}).');
 // noCache: the answer is this account's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(url,{headers:{Authorization:'Basic '+Buffer.from('api:'+key,'utf8').toString('base64'),Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Mailgun did not accept the key of this connection (HTTP 401): it is wrong or was deleted, or is a domain\'s sending key, which only sends. Its user connects again with the account\'s private API key (Account Settings > API Keys).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403): its role leaves them out. '+e.message);
  if(e.status===404)throw Error('Mailgun has no '+what+' here (HTTP 404): the domain is not of this account, or was made in the other region (settings: {region: "eu"}).');
  if(e.status===429)throw Error('Mailgun is asked too fast (HTTP 429): its answer says when the limit resets (X-RateLimit-Reset). '+e.message);
  throw e;}
}
// one of a domain's suppression lists: paging.next, at Mailgun's own address, until a page comes empty
async function suppressed(c:ToolCtx,domain:string,list:string,want:number):Promise<Obj[]>{
 const base=baseOf(c),rows:Obj[]=[];let url=base+'v3/'+encodeURIComponent(domain.toLowerCase())+'/'+list+'?limit='+PAGE;
 for(let i=0;i<5000&&rows.length<want;i++){const r=await ask(c,url,list+' of '+domain);if(!Array.isArray(r?.items))throw Error('Mailgun did not answer with a list of '+list+'.');
  if(!r.items.length)break;rows.push(...r.items as Obj[]);const next=txt(r.paging?.next);if(!next||next===url)break;
  if(!next.startsWith(base))throw Error('Mailgun gave a next page outside its own address; it was not followed.');
  url=next;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Mailgun API (the connected account)',rows});
const DOM=str('The sending domain, as Mailgun lists it (domains lists them): "mg.example.com".',253,DOMAIN),COUNT=opt(int('How many (default 5,000, up to 500,000). Each 1,000 are one request.',1,500000));
return {id:'mailgun',name:'Mailgun',description:'An account\'s own Mailgun, read-only: its sending domains and whether each is verified, and for a domain the addresses Mailgun no longer sends to — bounces with the reason, unsubscribes and spam complaints — asked with the account\'s private API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('domains','The sending domains of the account: name, whether active, unverified or disabled, whether a sandbox, what is done with spam, and when it was added.',
  {state:opt(oneOf(['active','unverified','disabled'],'Only domains in this state.'))},
  async(a,c)=>{const base=baseOf(c),rows:Obj[]=[];
   for(let i=0;i<1000;i++){const p=new URLSearchParams({limit:'100',skip:String(rows.length)});if(a.state)p.set('state',a.state);
    const r=await ask(c,base+'v4/domains?'+p,'domains');if(!Array.isArray(r?.items))throw Error('Mailgun did not answer with a list of domains.');
    rows.push(...r.items as Obj[]);const total=Number(r.total_count);if(r.items.length<100||(Number.isFinite(total)&&rows.length>=total))break;}
   return out('Mailgun domains',rows.map(v=>({id:txt(v.id),name:txt(v.name),state:txt(v.state),kind:txt(v.type),spam_action:txt(v.spam_action),wildcard:flag(v.wildcard),require_tls:flag(v.require_tls),disabled:flag(v.is_disabled),created_at:when(v.created_at)})));}),
 tool('bounces','The addresses of a domain that bounced and are no longer sent to: the address, the mail server\'s code and words, and when.',{domain:DOM,count:COUNT},
  async(a,c)=>out('Mailgun bounces of '+a.domain,(await suppressed(c,a.domain,'bounces',a.count||5000)).map(v=>({domain:String(a.domain).toLowerCase(),address:txt(v.address),code:txt(v.code),error:txt(v.error),created_at:when(v.created_at)})))),
 tool('unsubscribes','The addresses of a domain that unsubscribed and are no longer sent to: the address, the tags unsubscribed from, and when.',{domain:DOM,count:COUNT},
  async(a,c)=>out('Mailgun unsubscribes of '+a.domain,(await suppressed(c,a.domain,'unsubscribes',a.count||5000)).map(v=>({domain:String(a.domain).toLowerCase(),address:txt(v.address),tags:(Array.isArray(v.tags)?v.tags:[]).join(', ')||null,created_at:when(v.created_at)})))),
 tool('complaints','The addresses of a domain that marked a message as spam and are no longer sent to: the address and when.',{domain:DOM,count:COUNT},
  async(a,c)=>out('Mailgun complaints of '+a.domain,(await suppressed(c,a.domain,'complaints',a.count||5000)).map(v=>({domain:String(a.domain).toLowerCase(),address:txt(v.address),created_at:when(v.created_at)})))),
]};
})();
