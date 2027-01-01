import type {Db,Row} from './db';import type {Caller} from './layers';import {readTable,columnsOf,type Table} from './formats';import {read as readAs,KINDS,READS} from './readers';
// Sources: where data comes from outside. A source is an object of the source layer (class "source"): where it is, under
// what licence its data may be used, and its operations — each a described way of asking it for a table (a path,
// its parameters, where the rows are in the answer). A source knows how to be asked and nothing else: what its
// data becomes is the data layer's business (feeds, below in feeds.ts).
//
// Every request to the outside world leaves through one door, fetchFrom, which is where the rules are kept, for
// whoever asks — a person, a job, an agent:
//   - https only, to public addresses only (never this machine or a private network);
//   - the site's robots.txt is read and obeyed, under the platform's own honest name;
//   - one request at a time per source, no faster than the source's pace;
//   - an answer has a largest size; an answer already had is not asked for again while it is fresh;
//   - a key the source needs is named by the source and read from where the process was started — never stored.
export type Param={name:string;in?:'path'|'query'|'body';type?:string;required?:boolean;default?:string|number;values?:string[];example?:string;means?:string};
// An operation is asked over the web as it is described (path, rows) or, in a source a library brought, answered by
// the library's code (native).
// What is answered is read as what it is (./readers.ts): format says it when the source does not; table, sheet, entry,
// rows and read name the part that is meant. pages says how the next page is asked: by a number ({param: "page"}, or
// {param: "offset", by: 100}), by a mark the answer gives ({next: "meta.cursor", param: "cursor"}), or by the address the
// answer gives ({next: "links.next"}, or {next: "header:Link"}). post: the parameters are sent as JSON, with these beside.
export type Pages={param?:string;from?:number;by?:number;next?:string;max?:number;size?:string};
export type Operation={path?:string;native?:boolean;means?:string;params?:Param[];rows?:string;format?:string;read?:string;table?:number|string;sheet?:string|number;entry?:string;separator?:string;pages?:Pages;post?:Row;render?:boolean;otherwise?:string[];returns?:unknown;examples?:unknown;pitfalls?:unknown};
export type Source={id:string;title?:string;base:string;licence?:string;terms?:string;status?:string;per_user?:boolean;key_name?:string;key_in?:string;pace_ms?:number;fresh_s?:number;operations?:Record<string,Operation>;check?:{operation:string;args?:Row;expect?:{minRows?:number;fields?:string[]}}};
export class FetchError extends Error{
 constructor(public status:number,public host:string,public detail=''){super('The source answered '+status+(status===429?' (too many requests)':status===401||status===403?' (not allowed: a key may be needed)':'')+(detail?': '+detail:'')+'.');this.name='FetchError';}
}
export const AGENT='autonomous-data-platform/0.1 (data platform; obeys robots.txt)';
const MAX=()=>(Number(process.env.PLATFORM_FETCH_MAX_MB)||20)*1024*1024;
const local=()=>process.env.PLATFORM_LOCAL_SOURCES==='on';       // for trying things out against this machine
const NAME=/^[a-z][a-z0-9_]{0,40}$/;

// What may be said of a source. A source a library brought keeps the library's address and operations (its code
// answers them): only its status, pace and note are changed here.
const canon=(v:unknown):string=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,(x as Row)[k]])):x);
// The name of a key is the name of something set where the platform is started. What the platform itself runs on
// (its database, its own secret, the machine's settings) is never a source's or a model's key, whoever asks.
export function keyNameProblem(name:unknown):string|null{const n=String(name);
 if(!/^[A-Z][A-Z0-9_]{2,63}$/.test(n))return 'is the name of an environment variable, in capitals';
 if(/^(PLATFORM_|PG|POSTGRES|DATABASE_|DB_|NODE_|NPM_|AWS_|GOOGLE_APPLICATION|SSH_|GIT_|HOME$|PATH$|USER$|SHELL$|PWD$|HOSTNAME$|TERM$|LANG$|TMPDIR$)/.test(n))return 'names something the platform itself runs on, which is never sent to a source or a model';
 return null;}
export async function checkSource(id:string,next:Row,cur:Row|null=null,c:Caller|null=null):Promise<void>{
 const {installed}=await import('./application');const lib=(await installed()).sources[id];
 const per=next.per_user===true;if(!per&&/[{}]/.test(String(next.base||'')))throw new Error('Only a source asked per user (per_user) names a setting of the account in its address.');
 let u:URL;try{u=new URL(String(next.base||'').replace(/\{[a-z][a-z0-9_]*\}/g,'x'));}catch{throw new Error('base is the address its operations start from, for example https://api.example.org/v1.');}
 if(u.protocol!=='https:'&&!(local()&&u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))throw new Error('A source is reached over https.');
 if(u.username||u.password||u.search||u.hash)throw new Error('base is an address only: no name, password, key or query in it (name the key with key_name).');
 const status=String(next.status||'trial');if(!['trial','on','off'].includes(status))throw new Error('status is trial, on or off.');
 if(status==='on'&&!String(next.licence||'').trim())throw new Error('A source is turned on only with its licence said (licence): under what terms its data may be used.');
 if(next.account_settings!==undefined&&next.account_settings!==null&&(!per||!Array.isArray(next.account_settings)||next.account_settings.length>12||next.account_settings.some(x=>typeof x!=='string'||!/^[a-z][a-z0-9_]{1,40}\??$/.test(x))))throw new Error('account_settings is what else a user says of their account, for a source asked per user: ["database", "user", "port?"] (a "?" marks what may be left out).');
 if(next.key_name!==undefined&&next.key_name!==null&&keyNameProblem(next.key_name))throw new Error('key_name '+keyNameProblem(next.key_name)+'.');
 if(next.key_in!==undefined&&next.key_in!==null&&!/^(header:[A-Za-z][A-Za-z0-9-]{1,40}( Bearer)?|query:[A-Za-z_][A-Za-z0-9_]{0,40})$/.test(String(next.key_in)))throw new Error('key_in says where the key goes: "header:Authorization Bearer", "header:X-Api-Key" or "query:api_key".');
 if(next.sign_in!==undefined&&next.sign_in!==null){const si=next.sign_in as Row;const web=(v:unknown)=>{try{const w=new URL(String(v).replace(/\{[a-z][a-z0-9_]*\}/g,'x'));return w.protocol==='https:'||(local()&&['127.0.0.1','localhost'].includes(w.hostname));}catch{return false;}};
  if(!per)throw new Error('Only a source asked per user is signed in to.');
  if(typeof si!=='object'||Array.isArray(si)||!web(si.authorize)||!web(si.token))throw new Error('sign_in says where a user signs in: {"authorize": "https://…", "token": "https://…", "scopes": ["…"], "client_id": "NAME_OF_THE_KEY"}.');
  for(const k of ['client_id','client_secret'])if((k==='client_id'||si[k]!==undefined)&&keyNameProblem(si[k]))throw new Error('sign_in.'+k+' is the name of a key kept where the platform is started — never the value; it '+keyNameProblem(si[k])+'.');
  for(const k of ['scopes','write_scopes'])if(si[k]!==undefined&&(!Array.isArray(si[k])||(si[k] as unknown[]).some(x=>typeof x!=='string'||/\s/.test(x))))throw new Error('sign_in.'+k+' is a list of words.');
  if(si.secret_in!==undefined&&si.secret_in!=='header'&&si.secret_in!=='form'&&si.secret_in!=='json')throw new Error('sign_in.secret_in is "form" (the usual) or "header" (the platform\'s id and secret sent as HTTP Basic), or "json" (the request sent as a JSON object).');
  if(si.takes!==undefined&&(!si.takes||typeof si.takes!=='object'||Array.isArray(si.takes)||Object.entries(si.takes as Row).some(([k,v])=>!/^[a-z][a-z0-9_]{0,40}$/.test(k)||typeof v!=='string'||!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(v))))throw new Error('sign_in.takes says which settings of the account the source itself gives when it sends the user back: {"realm": "realmId"}.');}
 if(lib){for(const k of ['base','operations','licence','key_name','check','per_user','sign_in','account_settings'])if(canon(next[k]??null)!==canon((lib.describe as Row)[k]??null))throw new Error('"'+id+'" is one of the library\'s sources: its '+k+' is the library\'s (source.install({ids: ["'+id+'"]}) brings it up to date). Its status, pace and note are yours to change.');return;}
 // A source that is sent a key — the platform's or a user's — is described by an administrator: who decides where a
 // key goes decides who gets it. (Others describe sources that need none, and ask the work layer for the rest.)
 const keyed=(r:Row|null)=>!!r&&(!!r.key_name||r.per_user===true||!!r.sign_in);
 if((keyed(next)||keyed(cur))&&c&&!c.writes.includes('work')&&['base','key_name','key_in','sign_in','per_user'].some(k=>canon(next[k]??null)!==canon(cur?.[k]??null)))
  {// Who decides where a key goes decides who gets it. The source layer may describe such a source — turned off; it is an
   // administrator, a person, who turns it on, having read where the key would go.
   if(String(next.status||'trial')!=='off')throw new Error('A source that is sent a key — the platform\'s or a user\'s — is turned on by an administrator, who reads where the key would go. Describe it with status: "off" and say so in your answer (the address, where the key goes): an administrator turns it on in the console (Sources), or with source.update({id, data: {status: "on"}, reason}).');}
 if(keyed(next)&&c&&!c.writes.includes('work')&&cur&&String(cur.status||'trial')==='off'&&String(next.status||'trial')!=='off')
  throw new Error('A source that is sent a key is turned on by an administrator, who reads where the key would go.');
 const ops=next.operations;if(ops===undefined||ops===null)return;
 // An operation that posts sends something out, and what is posted may change things where it arrives: it is described
 // by an administrator, as a source that is sent a key is.
 const posts=(r:Row|null)=>canon(Object.fromEntries(Object.entries((r?.operations||{}) as Record<string,Operation>).filter(([,op])=>op&&op.post!==undefined)));
 if(c&&!c.writes.includes('work')&&posts(next)!==posts(cur)&&posts(next)!=='{}')throw new Error('An operation that posts is described by an administrator (the work layer): what is posted goes out, and may change things where it arrives. Send the work layer a request (emit request({to: "work", …})), or describe it as an address that is only read.');
 if(typeof ops!=='object'||Array.isArray(ops))throw new Error('operations is an object: {"<name>": {"path": "/things", "params": [{"name": "year"}], "rows": "data.items"}}.');
 for(const [name,raw] of Object.entries(ops as Record<string,Operation>)){
  if(!NAME.test(name))throw new Error('Operation "'+name+'": a name is a lowercase word.');
  if(raw&&raw.native)throw new Error('Operation "'+name+'": only a source a library brought is answered by code. Say how it is asked: {"path": "/things", "rows": "data.items"}.');
  if(!raw||typeof raw.path!=='string'||!raw.path.startsWith('/')||/[?#\s]|\.\.|\/\//.test(raw.path))throw new Error('Operation "'+name+'": path starts with / and holds no query (give those as params), for example "/v1/countries/{code}".');
  if(raw.format!==undefined&&!(KINDS as readonly string[]).includes(String(raw.format)))throw new Error('Operation "'+name+'": format says what is answered when the source does not say it itself: '+KINDS.join(', ')+'.');
  if(raw.read!==undefined&&!(READS as readonly string[]).includes(String(raw.read)))throw new Error('Operation "'+name+'": read is what is read out of a page or a document: '+READS.join(', ')+'.');
  for(const k of ['table','sheet'] as const)if(raw[k]!==undefined&&!((typeof raw[k]==='number'&&Number.isInteger(raw[k])&&(raw[k] as number)>=1)||(typeof raw[k]==='string'&&(raw[k] as string).trim()!==''&&(raw[k] as string).length<=80)))throw new Error('Operation "'+name+'": '+k+' is a number from 1, or words of its name.');
  if(raw.separator!==undefined&&!(raw.separator==='tab'||(typeof raw.separator==='string'&&raw.separator.length===1&&!/[\w\s"]/.test(raw.separator))))throw new Error('Operation "'+name+'": separator is the one character between the fields of a line ("~", "|"), or "tab".');
  if(raw.entry!==undefined&&(typeof raw.entry!=='string'||!raw.entry.trim()||raw.entry.length>200))throw new Error('Operation "'+name+'": entry is the name of the file meant inside a zip.');
  if(raw.pages!==undefined){const pg=raw.pages as Row;const word=/^[A-Za-z_][A-Za-z0-9_.\-\[\]]{0,40}$/;
   if(!pg||typeof pg!=='object'||Array.isArray(pg)||Object.keys(pg).some(k=>!['param','from','by','next','max','size'].includes(k))||(pg.size!==undefined&&!word.test(String(pg.size)))||(pg.param===undefined&&pg.next===undefined)
    ||(pg.param!==undefined&&!word.test(String(pg.param)))||(pg.next!==undefined&&!/^(header:Link|[A-Za-z0-9_@]+(\.[A-Za-z0-9_@]+){0,5})$/.test(String(pg.next)))
    ||['from','by','max'].some(k=>pg[k]!==undefined&&!(typeof pg[k]==='number'&&Number.isInteger(pg[k])&&(pg[k] as number)>=0&&(pg[k] as number)<=1_000_000))||pg.by===0||pg.max===0||(pg.next!==undefined&&(pg.from!==undefined||pg.by!==undefined)))
    throw new Error('Operation "'+name+'": pages says how the next page is asked — by a number {"param": "page"} or {"param": "offset", "by": 100} (from: where it starts), by a mark in the answer {"next": "meta.cursor", "param": "cursor"}, or by the address the answer gives {"next": "links.next"} or {"next": "header:Link"}; max: the most pages.');}
  if(raw.render!==undefined&&typeof raw.render!=='boolean')throw new Error('Operation "'+name+'": render is true when the page shows nothing until its scripts have run (it is then opened in the browser an administrator set up).');
  if(raw.render&&raw.post!==undefined)throw new Error('Operation "'+name+'": a page that is rendered is asked for, not posted to.');
  if(raw.otherwise!==undefined&&(!Array.isArray(raw.otherwise)||!raw.otherwise.length||raw.otherwise.length>4||raw.otherwise.some(x=>typeof x!=='string'||x===name||!(x in (ops as Row)))))throw new Error('Operation "'+name+'": otherwise names up to 4 other operations of this source that give the same rows another way, tried in order when this one fails.');
  if(raw.post!==undefined&&(!raw.post||typeof raw.post!=='object'||Array.isArray(raw.post)||JSON.stringify(raw.post).length>8000))throw new Error('Operation "'+name+'": post is what is sent beside the parameters, as JSON: {} or {"query": "…"}.');
  if(!raw.post&&(raw.params||[]).some(p=>p&&p.in==='body'))throw new Error('Operation "'+name+'": a parameter goes in the body only of an operation that posts ("post": {}).');
  if(raw.rows!==undefined&&!/^[A-Za-z0-9_:\-]+(\.[A-Za-z0-9_:\-]+){0,5}$/.test(String(raw.rows)))throw new Error('Operation "'+name+'": rows is where the list of rows is in the answer, for example "data.items".');
  const inPath=[...raw.path.matchAll(/\{([a-z][a-z0-9_]*)\}/g)].map(m=>m[1]);const ps=raw.params||[];
  if(!Array.isArray(ps)||ps.some(p=>!p||!/^[A-Za-z_][A-Za-z0-9_.\-]{0,40}$/.test(String(p.name))))throw new Error('Operation "'+name+'": params is a list of {name, in?: "path"|"query", required?, default?, means?}.');
  for(const p of inPath)if(!ps.some(x=>x.name===p))throw new Error('Operation "'+name+'": the path names {'+p+'}, which is not among its params.');
 }
}
// ── the one door ──
const privateIp=(ip:string):boolean=>{
 if(ip.includes(':')){const v=ip.toLowerCase();return v==='::1'||v==='::'||v.startsWith('fc')||v.startsWith('fd')||v.startsWith('fe8')||v.startsWith('fe9')||v.startsWith('fea')||v.startsWith('feb')||v.startsWith('::ffff:')&&privateIp(v.slice(7));}
 const p=ip.split('.').map(Number);return p[0]===10||p[0]===127||p[0]===0||(p[0]===172&&p[1]>=16&&p[1]<=31)||(p[0]===192&&p[1]===168)||(p[0]===169&&p[1]===254)||(p[0]===100&&p[1]>=64&&p[1]<=127)||p[0]>=224;
};
export async function publicHost(u:URL):Promise<void>{
 if(local()&&['127.0.0.1','localhost'].includes(u.hostname))return;
 if(u.protocol!=='https:')throw new Error('Only https addresses are fetched.');
 const {lookup}=await import('node:dns/promises');let found:{address:string}[];
 try{found=await lookup(u.hostname,{all:true});}catch{throw new Error('The address '+u.hostname+' is not found.');}
 if(!found.length||found.some(a=>privateIp(a.address)))throw new Error('The address '+u.hostname+' is on this machine or a private network: only public addresses are fetched.');
}
// The request itself. The name is looked up once, by the connection, and every address it gives must be public: so the
// address that was checked is the address connected to (a name that answers "public" to a check and "private" to the
// connection gets nowhere). Answers are unpacked here (gzip, br, deflate) and given as a web Response.
export async function send(u:URL,init:{headers:Record<string,string>;method?:string;body?:string;signal:AbortSignal}):Promise<Response>{
 const loop=local()&&['127.0.0.1','localhost'].includes(u.hostname);
 const [{request},dns,zlib,{Readable}]=await Promise.all([u.protocol==='http:'?import('node:http'):import('node:https'),import('node:dns'),import('node:zlib'),import('node:stream')]);
 const lookup=(host:string,opts:unknown,cb:(e:Error|null,a?:unknown,f?:number)=>void)=>{const o=(typeof opts==='object'&&opts?opts:{}) as {all?:boolean;family?:number};
  dns.lookup(host,{all:true,...(o.family?{family:o.family}:{})},(e,found)=>{if(e)return cb(e);
   if(!found.length||(!loop&&found.some(a=>privateIp(a.address))))return cb(new Error('The address '+host+' is on this machine or a private network: only public addresses are fetched.'));
   if(o.all)cb(null,found);else cb(null,found[0].address,found[0].family);});};
 return new Promise<Response>((resolve,reject)=>{
  const req=request(u,{method:init.method||'GET',headers:{'accept-encoding':'gzip, br, deflate',...init.headers,...(init.body!==undefined?{'content-length':String(Buffer.byteLength(init.body))}:{})},signal:init.signal,lookup:lookup as never},res=>{
   const status=res.statusCode||0;const headers=new Headers();for(const [k,v] of Object.entries(res.headers)){if(k==='content-encoding'||k==='content-length'||k==='transfer-encoding')continue;for(const x of Array.isArray(v)?v:[v])if(x!==undefined)headers.append(k,String(x));}
   if(res.headers['content-length']&&!res.headers['content-encoding'])headers.set('content-length',String(res.headers['content-length']));
   const enc=String(res.headers['content-encoding']||'').toLowerCase();
   const unpack=enc==='gzip'||enc==='x-gzip'?zlib.createGunzip():enc==='br'?zlib.createBrotliDecompress():enc==='deflate'?zlib.createInflate():null;
   const bare=status===204||status===205||status===304||status<200||init.method==='HEAD';
   if(bare){res.resume();return resolve(new Response(null,{status:status<200?502:status,headers}));}
   const body=unpack?res.pipe(unpack):res;if(unpack)res.on('error',e=>unpack.destroy(e));
   resolve(new Response(Readable.toWeb(body) as never,{status,headers}));});
  req.on('error',e=>reject(Object.assign(new TypeError('fetch failed'),{cause:e})));
  if(init.body!==undefined)req.write(init.body);req.end();});
}
type Robots={at:number;rules:{allow:boolean;path:string}[]};
const robots=new Map<string,Robots>();
function parseRobots(text:string):Robots['rules']{
 const groups:{agents:string[];rules:{allow:boolean;path:string}[]}[]=[];let cur:{agents:string[];rules:{allow:boolean;path:string}[]}|null=null,lastWasAgent=false;
 for(const raw of text.split(/\r?\n/)){const line=raw.replace(/#.*/,'').trim();const i=line.indexOf(':');if(i<1)continue;const k=line.slice(0,i).trim().toLowerCase(),v=line.slice(i+1).trim();
  if(k==='user-agent'){if(!cur||!lastWasAgent){cur={agents:[],rules:[]};groups.push(cur);}cur.agents.push(v.toLowerCase());lastWasAgent=true;continue;}
  lastWasAgent=false;if(cur&&(k==='allow'||k==='disallow')&&v)cur.rules.push({allow:k==='allow',path:v});}
 const mine=groups.filter(g=>g.agents.some(a=>a!=='*'&&'autonomous-data-platform'.includes(a)));
 return (mine.length?mine:groups.filter(g=>g.agents.includes('*'))).flatMap(g=>g.rules);
}
const robotsMatch=(rule:string,path:string):boolean=>{const end=rule.endsWith('$');const re=new RegExp('^'+(end?rule.slice(0,-1):rule).split('*').map(s=>s.replace(/[.+?^${}()|[\]\\]/g,'\\$&')).join('.*')+(end?'$':''));return re.test(path);};
export function robotsAllow(rules:Robots['rules'],path:string):boolean{
 let best:{allow:boolean;path:string}|null=null;for(const r of rules)if(robotsMatch(r.path,path)&&(!best||r.path.length>best.path.length||(r.path.length===best.path.length&&r.allow)))best=r;
 return best?best.allow:true;
}
async function allowedByRobots(u:URL):Promise<boolean>{
 const origin=u.origin;let r=robots.get(origin);
 if(!r||Date.now()-r.at>3600_000){
  let rules:Robots['rules']=[];
  try{let at=new URL(origin+'/robots.txt'),res:Response|null=null;            // each place it is sent on to is checked like any address
   for(let hop=0;hop<4;hop++){await publicHost(at);res=await send(at,{headers:{'user-agent':AGENT},signal:AbortSignal.timeout(15_000)});
    const to=res.status>=300&&res.status<400?res.headers.get('location'):null;if(!to)break;await res.body?.cancel().catch(()=>{});at=new URL(to,at);res=null;}
   if(!res)throw new Error('robots.txt is sent on too many times');
   if(res.status>=500)rules=[{allow:false,path:'/'}];            // the site cannot say: nothing is assumed
   else if(res.ok)rules=parseRobots((await res.text()).slice(0,500_000));}
  catch{rules=[];}
  r={at:Date.now(),rules};robots.set(origin,r);}
 return robotsAllow(r.rules,u.pathname+u.search);
}
const lastAsked=new Map<string,number>(),queue=new Map<string,Promise<unknown>>();
const had=new Map<string,{at:number;got:Fetched}>();let hadBytes=0;
async function paced<T>(key:string,ms:number,fn:()=>Promise<T>):Promise<T>{
 const prev=queue.get(key)||Promise.resolve();
 const run=prev.catch(()=>{}).then(async()=>{const wait=(lastAsked.get(key)||0)+ms-Date.now();if(wait>0)await new Promise(r=>setTimeout(r,wait));try{return await fn();}finally{lastAsked.set(key,Date.now());}});
 queue.set(key,run);return run;
}
// One request, by the rules above. key: a header or query parameter read from the environment, never logged.
// studied: a source a library brought, whose publisher's terms for programs were read when it was written — the
// rules for crawling pages (robots.txt) are not what governs its documented interface.
export type Fetched={bytes:Uint8Array;type:string;status:number;headers:Record<string,string>;url:string;fetched_at:string;cached:boolean};
export async function fetchFrom(o:{url:string;paceKey?:string;paceMs?:number;freshS?:number;key?:{name:string;where:string;value?:string};own?:boolean;headers?:Record<string,string>;studied?:boolean;timeoutMs?:number;retries?:number;maxBytes?:number;post?:string;toFile?:string;described?:boolean;render?:import('./browser').BrowserResource}):Promise<Fetched>{
 let u=new URL(o.url);const shown=u.toString()+(o.headers?.Range?' '+o.headers.Range:''),max=o.maxBytes||MAX();
 // post: a question sent as a body (some publishers answer queries only so); toFile: a large file written straight to disk.
 // Both are for a library's code, and a body also for an operation an administrator described as one that posts; neither is remembered.
 if(o.render&&(o.post!==undefined||o.toFile||o.key))throw new Error('A page opened in the browser is asked for plainly: no body, no key, no file.');
 if((o.toFile||(o.post!==undefined&&!o.described))&&!o.studied)throw new Error('Only a source a library brought sends a body or takes a file to disk.');
 const plain=o.post===undefined&&!o.toFile;
 const own=o.own===true||o.key?.value!==undefined;                              // a user's own key: the answer is theirs and is not remembered for anyone else
 const fresh=plain&&!own?had.get(shown):undefined;if(fresh&&Date.now()-fresh.at<(o.freshS??300)*1000)return {...fresh.got,cached:true};
 const once=async():Promise<Fetched>=>{
  const headers:Record<string,string>={'user-agent':AGENT,accept:'application/json, text/csv;q=0.9, */*;q=0.5'};
  for(const [k,v] of Object.entries(o.headers||{}))headers[k.toLowerCase()]=String(v);
  if(o.key){if(o.key.value===undefined&&keyNameProblem(o.key.name))throw new Error('The key '+o.key.name+' '+keyNameProblem(o.key.name)+'.');const value=o.key.value??process.env[o.key.name];if(!value)throw new Error('The key '+o.key.name+' is not set where the platform was started.');
   const [where,name]=o.key.where.split(':');if(where==='query')u.searchParams.set(name,value);else{const [h,bearer]=name.split(' ');headers[h.toLowerCase()]=(bearer?'Bearer ':'')+value;}}
  let res:Response|null=null;
  for(let hop=0;hop<5;hop++){
   await publicHost(u);if(!o.studied&&!await allowedByRobots(u))throw new Error('The site\'s robots.txt does not allow fetching '+u.pathname+'.');
   if(o.render){     // opened in the browser: the same rules, held for every request the page makes
    const page=await (await import('./browser')).rendered({browser:o.render,url:u,agent:AGENT,maxBytes:max,timeoutMs:o.timeoutMs,allow:async(x,doc)=>{await publicHost(x);if(doc&&!o.studied&&!await allowedByRobots(x))throw new Error('The site\'s robots.txt does not allow fetching '+x.pathname+'.');}});
    if(page.status>=400)throw new FetchError(page.status,u.hostname,'');
    const bytes=new TextEncoder().encode(page.html);const got:Fetched={bytes,type:'text/html; charset=utf-8',status:page.status,headers:{},url:page.url,fetched_at:new Date().toISOString(),cached:false};
    if(bytes.byteLength<=16*1024*1024){had.set(shown,{at:Date.now(),got});hadBytes+=bytes.byteLength;}return got;}
   if(o.post!==undefined&&!headers['content-type'])headers['content-type']='application/json';
   res=await send(u,{headers,signal:AbortSignal.timeout(o.timeoutMs||60_000),...(o.post!==undefined?{method:'POST',body:o.post}:{})});
   if(res.status>=300&&res.status<400&&res.headers.get('location')){const next=new URL(res.headers.get('location')!,u);if(next.origin!==u.origin){for(const h of Object.keys(headers))if(!['user-agent','accept','accept-language','range'].includes(h))delete headers[h];}u=next;res=null;continue;}
   break;}
  if(!res)throw new Error('Too many redirections.');
  if(!res.ok){const detail=(await res.text().catch(()=>'')).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,300);const e=new FetchError(res.status,u.hostname,o.studied?detail:'');(e as FetchError&{after?:number}).after=Math.min(10_000,(Number(res.headers.get('retry-after'))||0)*1000);throw e;}
  const declared=Number(res.headers.get('content-length')||0);if(declared>max)throw new Error('The answer is larger than '+Math.round(max/1048576)+' MB.');
  const parts:Uint8Array[]=[];let n=0;
  if(o.toFile&&res.body){const {createWriteStream}=await import('node:fs');const {Readable}=await import('node:stream');const {pipeline}=await import('node:stream/promises');
   const body=Readable.fromWeb(res.body as never);body.on('data',(c:Buffer)=>{n+=c.length;if(n>max)body.destroy(new Error('The file is larger than '+Math.round(max/1048576)+' MB.'));});
   await pipeline(body,createWriteStream(o.toFile));}
  const reader=o.toFile?undefined:res.body?.getReader();
  if(reader)for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();throw new Error('The answer is larger than '+Math.round(max/1048576)+' MB.');}parts.push(value);}
  const bytes=new Uint8Array(n);let at=0;for(const p of parts){bytes.set(p,at);at+=p.byteLength;}
  const got:Fetched={bytes,type:res.headers.get('content-type')||'',status:res.status,headers:Object.fromEntries(res.headers.entries()),url:u.toString().replace(/([?&](?:api_?key|key|token)=)[^&]+/gi,'$1…'),fetched_at:new Date().toISOString(),cached:false};
  if(plain&&!own&&n<=16*1024*1024){had.set(shown,{at:Date.now(),got});hadBytes+=n;
   for(const [k,v] of had){if(hadBytes<=64*1024*1024)break;had.delete(k);hadBytes-=v.got.bytes.byteLength;}}       // a ceiling on what is remembered
  return got;
 };
 // A source that is busy or failing is asked again a little later, a few times; any other answer is final.
 let last:unknown;
 for(let attempt=0;attempt<=(o.retries||0);attempt++){
  if(attempt)await new Promise(r=>setTimeout(r,Math.max(1000*3**(attempt-1),(last as {after?:number})?.after||0)));
  try{u=new URL(o.url);return await paced(o.paceKey||'host:'+u.hostname,Math.max(0,o.paceMs??1000),once);}
  catch(e){last=e;const code=causeOf(e);
   // a certificate that cannot be checked is not a busy source: asking again changes nothing
   if(/CERT|SELF_SIGNED|ALTNAME/.test(code))throw new Error('The certificate of '+u.hostname+' could not be checked ('+code+'): the source is not asked over a connection that cannot be trusted.');
   if(e instanceof FetchError?!(e.status===429||e.status>=500):!/fetch failed|timeout|aborted|ECONN|socket/i.test(String((e as Error).message)))throw e;
   // one that gave nothing for the whole wait is asked once more and no further: a third full wait tells nothing new
   if(attempt>=1&&!(e instanceof FetchError)&&/timeout|aborted|ABORT/i.test(String((e as Error).message)+code))break;}
 }
 const code=causeOf(last);if(code&&last instanceof Error&&!(last instanceof FetchError)&&/fetch failed/i.test(last.message))throw new Error('No connection to '+u.hostname+' ('+code+').');
 throw last;
}
function causeOf(e:unknown):string{let c=(e as {cause?:unknown})?.cause as {code?:string;cause?:unknown}|undefined;for(let i=0;c&&i<3;i++){if(c.code)return String(c.code);c=c.cause as typeof c;}return '';}
// A database outside, asked by a source's own code. The same rules as any address: a public one only (the address
// that was checked is the address connected to), and encrypted — its certificate checked, unless the account's owner
// said it comes from an authority of its own ({tls: "encrypted"}: still encrypted, not checked). The session is
// read-only and a question has thirty seconds; what is asked is written by the source's code, never by the caller.
const openSql=async(at:import('./application').SqlAt):Promise<import('./application').SqlDoor>=>{
 if(at.engine!=='postgres'&&at.engine!=='mysql')throw new Error('PostgreSQL and MySQL are spoken here.');const my=at.engine==='mysql';
 if(at.tls!==undefined&&at.tls!=='verified'&&at.tls!=='encrypted')throw new Error('tls is "verified" (the default: the server\'s certificate is checked) or "encrypted" (encrypted, the certificate not checked — for a server whose certificate comes from an authority of its own).');
 const port=at.port||(my?3306:5432);if(!Number.isInteger(port)||port<1||port>65535)throw new Error('port is the number the database listens at; the engine\'s usual one when left out.');
 const here=local()&&['127.0.0.1','localhost'].includes(at.host);let address=at.host;const net=await import('node:net');
 if(!here){const {lookup}=await import('node:dns/promises');let found:{address:string}[];try{found=net.isIP(at.host)?[{address:at.host}]:await lookup(at.host,{all:true});}catch{throw new Error('The address '+at.host+' is not found.');}
  if(!found.length||found.some(a=>privateIp(a.address)))throw new Error('The address '+at.host+' is on this machine or a private network: only a database at a public address is connected to.');address=found[0].address;}
 const told=(e:unknown):Error=>{const x=e as {code?:string;message?:string};const m=String(x.message||e);
  if(x.code==='28P01'||x.code==='28000'||x.code==='ER_ACCESS_DENIED_ERROR')return new Error('The database did not accept the name and password of this connection.');
  if(x.code==='3D000'||x.code==='ER_BAD_DB_ERROR'||x.code==='ER_DBACCESS_DENIED_ERROR')return new Error('The server has no database "'+at.database+'".');
  if(/SELF_SIGNED|UNABLE_TO_VERIFY|CERT_|certificate|self.signed/i.test(String(x.code)+' '+m))return new Error('The certificate of '+at.host+' could not be checked ('+(x.code||'certificate')+'). When it comes from an authority of the provider\'s own, connect with settings {"tls": "encrypted"}: the connection is still encrypted.');
  if(/does not support (SSL|secure connection)/i.test(m))return new Error('The database at '+at.host+' does not offer an encrypted connection: it is not connected to.');
  if(x.code==='57014'||x.code==='ER_QUERY_TIMEOUT'||/timeout|max_execution_time|max_statement_time/i.test(m))return new Error('The database did not answer in time.');
  if(/ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENOTFOUND|ECONNRESET/.test(String(x.code)+' '+m))return new Error('No connection to the database at '+at.host+':'+port+' ('+(x.code||'no answer')+'). It must accept connections from outside.');
  return new Error('The database refused: '+m.replace(/\s+/g,' ').slice(0,200));};
 const tls=here?undefined:{...(net.isIP(at.host)?{}:{servername:at.host}),rejectUnauthorized:at.tls!=='encrypted'};
 if(my){const mysql=await import('mysql2/promise');let conn:import('mysql2/promise').Connection|undefined;
  try{conn=await mysql.createConnection({host:address,port,database:at.database,user:at.user,password:at.password,...(tls?{ssl:tls}:{}),connectTimeout:15_000,multipleStatements:false,supportBigNumbers:true,bigNumberStrings:true,timezone:'Z'});
   conn.on('error',()=>{});await conn.query('set session transaction read only');
   // the most a question may take, as each of the two (MySQL, MariaDB) says it; one of them refuses the other's word
   await conn.query('set session max_execution_time = 30000').catch(()=>conn!.query('set session max_statement_time = 30').catch(()=>{}));}
  catch(e){await conn?.end().catch(()=>{});throw told(e);}
  const c=conn;return {ask:async(text,values=[])=>{try{const [rows]=await c.execute({sql:text,timeout:35_000},values as never[]);return (Array.isArray(rows)?rows:[]) as Record<string,unknown>[];}catch(e){throw told(e);}},close:async()=>{await c.end().catch(()=>{});}};}
 const {default:pg}=await import('pg');
 const client=new pg.Client({host:address,port,database:at.database,user:at.user,password:at.password,ssl:tls||false,connectionTimeoutMillis:15_000,statement_timeout:30_000,query_timeout:35_000,application_name:'autonomous-data-platform'});
 client.on('error',()=>{});
 try{await client.connect();await client.query('set default_transaction_read_only = on');}catch(e){await client.end().catch(()=>{});throw told(e);}
 return {ask:async(text,values=[])=>{try{return (await client.query(text,values as unknown[])).rows as Record<string,unknown>[];}catch(e){throw told(e);}},close:async()=>{await client.end().catch(()=>{});}};
};
// What a library's code is handed to reach the outside: this door, and the keys its source names.
export function exitsFor(lib:import('./application').NativeSource,keys:string[],own:Record<string,string>={},settings:Record<string,string>={}):import('./application').SourceExits{
 const mine=Object.keys(own).length>0;                             // a user's own key is in play: nothing is remembered
 const get=(url:string,o:import('./application').SourceHttpOptions={})=>fetchFrom({url,studied:true,own:mine,headers:o.headers,timeoutMs:o.timeoutMs,freshS:o.noCache?0:(o.cacheMs??600_000)/1000,retries:o.retries??2,
  paceMs:lib.paces?.[new URL(url).hostname]??lib.paces?.['*']??100,maxBytes:(Number(process.env.PLATFORM_SOURCE_MAX_MB)||256)*1024*1024});
 const text=async(url:string,o?:import('./application').SourceHttpOptions)=>new TextDecoder().decode((await get(url,o)).bytes);
 return {settings,sql:openSql,env:name=>own[name]!==undefined?own[name]:keys.includes(name)?process.env[name]||undefined:undefined,
  http:{text,raw:async(url,o)=>{const g=await get(url,o);return {status:g.status,headers:g.headers,bytes:g.bytes,url:g.url};},
   post:async(url,body,o={})=>{const g=await fetchFrom({url,studied:true,own:mine,post:typeof body==='string'?body:JSON.stringify(body),headers:{accept:'application/json','accept-language':'en',...(o.headers||{})},timeoutMs:o.timeoutMs,retries:o.retries??1,paceMs:lib.paces?.[new URL(url).hostname]??lib.paces?.['*']??100,maxBytes:(o.maxMB||8)*1024*1024});
    const t=new TextDecoder().decode(g.bytes);try{return JSON.parse(t);}catch{throw new Error('Invalid JSON from '+new URL(url).hostname+'.');}},
   download:async(url,path,o={})=>{await fetchFrom({url,studied:true,own:mine,toFile:path,headers:o.headers,timeoutMs:o.timeoutMs||20*60_000,retries:0,paceMs:lib.paces?.[new URL(url).hostname]??lib.paces?.['*']??100,maxBytes:(o.maxMB||1500)*1024*1024});},
   // An answer that does not parse is asked for once more, past what is remembered: a publisher's bad moment is not kept for the hours a good answer would be.
   json:async(url,o)=>{const h={accept:'application/json',...(o?.headers||{})};let t=await text(url,{...o,headers:h});if(!t.trim())return null;try{return JSON.parse(t);}catch{t=await text(url,{...o,headers:h,noCache:true});try{return JSON.parse(t);}catch{throw new Error('Invalid JSON from '+new URL(url).hostname+'.');}}}}};
}
// The rows in an answer: read as what it is, the part the operation names.
const tableOf=(bytes:Uint8Array,op:Operation,type:string,url:string):Promise<Table>=>
 readAs(bytes,decodeURIComponent(new URL(url).pathname.split('/').pop()||''),{format:op.format,read:op.read,table:op.table,sheet:op.sheet,entry:op.entry,rows:op.rows,separator:op.separator,url},type);
// Where the next page is, as the answer says it: a mark or an address in the JSON, or the Link header.
function nextOf(got:Fetched,pg:Pages):string{
 if(pg.next==='header:Link'){for(const part of String(got.headers.link||'').split(/,(?=\s*<)/)){const m=part.match(/<([^>]*)>\s*;[^,]*\brel\s*=\s*"?([^";,]*)/);if(m&&/\bnext\b/i.test(m[2]))return m[1];}return '';}
 let v:unknown;try{v=JSON.parse(new TextDecoder().decode(got.bytes));}catch{return '';}
 for(const k of String(pg.next).split('.')){if(!v||typeof v!=='object')return '';v=(v as Row)[k];}
 return typeof v==='string'||typeof v==='number'?String(v):'';
}
// What a library's code gave, as a table: its rows, or the one thing it describes as a single row.
function tableFrom(result:unknown):{table:Table;about:Row}{
 const empty:Table={format:'json',columns:[],rows:[]};
 const of=(rows:unknown[])=>rows.length?readTable(new TextEncoder().encode(JSON.stringify(rows.map(r=>r&&typeof r==='object'&&!Array.isArray(r)?r:{value:r}))),'rows.json'):empty;
 if(Array.isArray(result))return {table:of(result),about:{}};
 if(!result||typeof result!=='object')return {table:of(result===undefined||result===null?[]:[result]),about:{}};
 const r=result as Row;const lists=Object.entries(r).filter(([,v])=>Array.isArray(v)&&(v as unknown[]).every(x=>x&&typeof x==='object'&&!Array.isArray(x)));
 const key=Array.isArray(r.rows)?'rows':lists.length===1?lists[0][0]:'';
 if(!key)return {table:of([r]),about:{}};
 const about:Row={};for(const [k,v] of Object.entries(r))if(k!==key&&(typeof v==='string'||typeof v==='number'||typeof v==='boolean'))about[k]=typeof v==='string'?v.slice(0,600):v;
 return {table:of(r[key] as unknown[]),about};
}
// The parameters given, held to what the operation describes: none it does not name, the required ones there,
// numbers as numbers, a value from a closed list among its values.
function given(s:Source,name:string,params:Row):{op:Operation;values:Row}{
 const op=s.operations?.[name];if(!op)throw new Error('The source "'+s.id+'" has no operation "'+name+'". Its operations: '+(Object.keys(s.operations||{}).sort().join(', ')||'(none yet)')+'.');
 const ps=op.params||[];const extra=Object.keys(params).filter(k=>!ps.some(p=>p.name===k));
 if(extra.length)throw new Error('Operation "'+name+'" has no parameter '+extra.map(e=>'"'+e+'"').join(', ')+'. Its parameters: '+(ps.map(p=>p.name).join(', ')||'(none)')+'.');
 const values:Row={};
 for(const p of ps){let v=params[p.name]??p.default;
  // An empty text a library's code was given on purpose is a value ("" for all); anywhere else it is nothing.
  if(v===undefined||v===null||(v===''&&!(op.native&&params[p.name]===''))){if(p.required||String(op.path||'').includes('{'+p.name+'}'))throw new Error('Operation "'+name+'" needs "'+p.name+'"'+(p.means?' ('+p.means+')':'')+'.');continue;}
  if(p.type==='integer'||p.type==='number'){const n=typeof v==='number'?v:typeof v==='string'&&v.trim()!==''?Number(v):NaN;if(!Number.isFinite(n)||(p.type==='integer'&&!Number.isInteger(n)))throw new Error('"'+p.name+'" is a '+(p.type==='integer'?'whole ':'')+'number.');v=n;}
  else if(p.type==='list'){if(!Array.isArray(v))v=[v];}
  else if(p.type==='boolean'){if(typeof v!=='boolean')v=v==='true'||v===1||v==='1';}
  else if(typeof v==='object'&&!op.native)throw new Error('"'+p.name+'" is a text or a number.');
  if(p.values?.length&&typeof v==='string'&&p.values.every(x=>/^[\w.:+-]{1,40}$/.test(x))&&!p.values.includes(v))throw new Error('"'+p.name+'" is one of '+p.values.join(', ')+'.');
  values[p.name]=v;}
 return {op,values};
}
export function addressOf(s:Source,name:string,params:Row):string{
 const {op,values}=given(s,name,params);let path=String(op.path||'');const u=new URL(s.base.replace(/\/+$/,''));
 for(const [k,v] of Object.entries(values)){if(path.includes('{'+k+'}'))path=path.split('{'+k+'}').join(encodeURIComponent(String(v)));else if(op.post&&(op.params||[]).some(p=>p.name===k&&p.in==='body'))continue;else u.searchParams.set(k,Array.isArray(v)?v.join(','):String(v));}
 u.pathname=u.pathname.replace(/\/+$/,'')+path;return u.toString();
}
// Ask a source: one of its operations, with parameters. What comes back is rows with where they came from and under
// what licence — nothing is stored by asking.
export async function ask(db:Db,c:Caller,a:{id?:unknown;operation?:unknown;params?:unknown;limit?:unknown;connection?:unknown},inner:{feed?:boolean;way?:boolean}={}):Promise<Row&{table:Table;total:number;licence:string;url:string;fetched_at:string}>{
 const {get}=await import('./objects');const s=await get(db,c,{class:'source',id:String(a.id||'')}) as unknown as Source|null;if(!s)throw new Error('No source "'+String(a.id||'')+'" here. source.list({}) lists those installed; source.library({q: "…"}) finds more, and source.install({ids: ["…"]}) brings one in.');
 if(String(s.status||'trial')==='off')throw new Error('The source "'+s.id+'" is turned off.');
 const name=String(a.operation||'');const params=(a.params&&typeof a.params==='object'&&!Array.isArray(a.params)?a.params:{}) as Row;
 const limit=Math.min(500,Math.max(1,Math.floor(Number(a.limit)||50)));let table:Table,url:string,fetched_at:string,cached=false,about:Row={};
 const {op,values}=given(s,name,params);
 // Other ways to the same rows: when this operation fails, those it names are tried in order; the answer says which gave it.
 if(op.otherwise?.length&&!inner.way){const tried:Row[]=[];
  for(const w of [name,...op.otherwise]){const known=((s.operations||{})[w]?.params||[]).map(p=>p.name);
   try{const r=await ask(db,c,{...a,operation:w,params:w===name?params:Object.fromEntries(Object.entries(params).filter(([k])=>known.includes(k)))},{...inner,way:true});
    if(tried.length){(r as Row).way=w;(r as Row).tried=tried;}return r;}
   catch(e){tried.push({operation:w,problem:String((e as Error).message).slice(0,300)});}}
  throw new Error('No way to "'+name+'" of "'+s.id+'" worked: '+tried.map(t=>t.operation+' — '+t.problem).join('; '));}
 let browser:import('./browser').BrowserResource|undefined;
 if(op.render){const {list}=await import('./objects');const all=((await list(db,{writes:['work'],sees:['io_in','data','refine','io_out','audit','work'],by:'platform'} as Caller,{class:'resource',where:{kind:'browser'},limit:20} as never)) as {rows:Row[]}).rows;
  browser=all.find(b=>String(b.status||'on')==='on') as unknown as import('./browser').BrowserResource|undefined;
  if(!browser)throw new Error('"'+name+'" of "'+s.id+'" is a page that needs a browser to show, and none is set up. An administrator adds a resource of kind browser.');
  if(s.per_user||s.key_name)throw new Error('"'+name+'" of "'+s.id+'": a page opened in the browser is asked for plainly — not for a source that takes a key or is asked per user.');}
 // A source asked per user is asked with the key of a connection; what it answers is that user's alone to read, and
 // whatever the caller writes after having read it is too.
 let mine:{secret:string;user:string;settings:Row;readers:string[]|null}|null=null;
 if(s.per_user){if(!a.connection)throw new Error('The source "'+s.id+'" is asked with a user\'s own account: {connection: "<id>"} (connection.connect({source: "'+s.id+'", secret}) makes one; connection.mine({}) lists them).');
  mine=await (await import('./connections')).keyOf(db,c,s.id,String(a.connection),String(s.base),inner.feed===true);
  if(c.seen&&mine.readers)c.seen.readers=c.seen.readers===null?[...mine.readers]:c.seen.readers.filter(x=>mine!.readers!.includes(x));
  s.base=String(s.base).replace(/\{([a-z][a-z0-9_]*)\}/g,(_,k)=>String(mine!.settings[k]??''));}
 else if(a.connection)throw new Error('The source "'+s.id+'" is not asked per user: leave connection out.');
 const keyName=s.key_name||'USER_KEY';
 if(op.native){
  const lib=(await (await import('./application')).installed()).sources[s.id];if(!lib)throw new Error('The source "'+s.id+'" is answered by a library\'s code, and that library is not installed here.');
  const exits=exitsFor(lib,s.key_name?[s.key_name]:[],mine?{[keyName]:mine.secret}:{},mine?Object.fromEntries(Object.entries(mine.settings).map(([k,v])=>[k,String(v)])):{});
  // A library's operation that is read in turns (pages: {param: "skip", size: "count", by: 2000}): where the asker
  // names neither, the turns are taken here — by a feed all of them, to a ceiling; from a script as many as the rows wanted.
  const pg=op.pages,turns=!!(pg?.param&&pg.size&&pg.by&&values[pg.param]===undefined&&values[pg.size]===undefined);
  if(!turns){const got=tableFrom(await lib.run(name,values,exits));table=got.table;about=got.about;}
  else{const want=inner.feed?200_000:limit,most=Math.min(500,pg!.max||(inner.feed?100:10));table={format:'json',columns:[],rows:[]};let first='';
   for(let t=0;t<most&&table.rows.length<want;t++){const got=tableFrom(await lib.run(name,{...values,[pg!.param!]:(pg!.from||0)+t*pg!.by!,[pg!.size!]:pg!.by},exits));const head=JSON.stringify(got.table.rows[0]??null);
    if(!t){table=got.table;about=got.about;}else{if(!got.table.rows.length||head===first)break;for(const k of got.table.columns)if(!table.columns.includes(k))table.columns.push(k);table.rows.push(...got.table.rows);}
    first=head;if(got.table.rows.length<pg!.by!)break;}}
  url=s.base;fetched_at=new Date().toISOString();
 }else{
  url=addressOf(s,name,params);const origin=new URL(url).origin;
  const body=op.post?JSON.stringify({...op.post,...Object.fromEntries(Object.entries(values).filter(([k])=>(op.params||[]).some(p=>p.name===k&&p.in==='body')))}):undefined;
  const fetchPage=(at:string)=>fetchFrom({url:at,paceKey:'source:'+s.id,paceMs:s.pace_ms,freshS:mine?0:s.fresh_s,...(body!==undefined?{post:body,described:true}:{}),...(browser?{render:browser}:{}),...(mine?{key:{name:keyName,where:s.key_in||'header:Authorization Bearer',value:mine.secret}}:s.key_name?{key:{name:s.key_name,where:s.key_in||'header:Authorization Bearer'}}:{})});
  // Page after page, as the operation says the next one is asked, until there is enough, a page comes back empty or
  // the same, or the most pages are had. (Asked from a script: as many as the rows wanted; by a feed: all, to a ceiling.)
  const pg=op.pages,want=inner.feed?200_000:limit,most=pg?Math.min(500,pg.max||(inner.feed?100:10)):1;
  const by=pg?.by??1,from=pg?.from??(pg?.by===undefined?1:0);let at=url;
  if(pg?.param&&!pg.next&&params[pg.param]===undefined){const u=new URL(url);u.searchParams.set(pg.param,String(from));at=u.toString();}
  const start=pg?.param&&!pg.next?Number(new URL(at).searchParams.get(pg.param))||from:0;
  table={format:'json',columns:[],rows:[]};fetched_at='';let first='';
  for(let page=0;page<most;page++){
   // past the last page some sources answer 404 (nothing there) instead of an empty page: that ends the pages
   let got;try{got=await fetchPage(at);}catch(e){if(page&&/\b404\b/.test(String((e as Error).message)))break;throw e;}
   const t=await tableOf(got.bytes,op,got.type,at);
   if(!page){table=t;fetched_at=got.fetched_at;cached=got.cached;}
   else{const head=JSON.stringify(t.rows[0]??null);if(!t.rows.length||head===first)break;for(const k of t.columns)if(!table.columns.includes(k))table.columns.push(k);table.rows.push(...t.rows);}
   first=JSON.stringify(t.rows[0]??null);
   if(!pg||!t.rows.length)break;
   if(!pg.next&&pg.by!==undefined&&pg.by>1&&t.rows.length<pg.by)break;      // asked by an offset: a page shorter than the step is the last
   if(table.rows.length>=want||page+1>=most){about={...about,more:true};break;}
   if(pg.next){const mark=nextOf(got,pg);if(!mark)break;
    if(pg.param){const u=new URL(at);u.searchParams.set(pg.param,mark);at=u.toString();}
    else{let u:URL;try{u=new URL(mark,at);}catch{break;}if(u.origin!==origin)throw new Error('The next page is at another address ('+u.hostname+') than the source\'s own: it is not followed.');at=u.toString();}}
   else{const u=new URL(at);u.searchParams.set(pg.param!,String(start+(page+1)*by));at=u.toString();}}
  for(const r of table.rows)for(const k of table.columns)if(!(k in r))r[k]=null;}
 const out:Row={source:s.id,operation:name,licence:String(s.licence||''),...(mine?{connection:String(a.connection),owner:mine.user,...(mine.readers?{readers:mine.readers}:{})}:{}),url,fetched_at,cached,...(Object.keys(about).length?{about}:{}),columns:columnsOf(table).map(col=>({key:col.key,type:col.type,filled:col.filled})),total:table.rows.length,rows:table.rows.slice(0,limit)};
 return Object.defineProperty(out,'table',{value:table,enumerable:false}) as never;
}
// Is the source still as it was described: its own check when it has one (a small real call and what it must give),
// otherwise each operation that needs no parameter is asked once.
export async function check(db:Db,c:Caller,a:{id?:unknown;connection?:unknown}):Promise<{source:string;ok:boolean;operations:Row[]}>{
 const {get}=await import('./objects');const s=await get(db,c,{class:'source',id:String(a.id||'')}) as unknown as Source|null;if(!s)throw new Error('No source "'+String(a.id||'')+'" here. source.list({}) lists those installed; source.library({q: "…"}) finds more, and source.install({ids: ["…"]}) brings one in.');const out:Row[]=[];
 // one asked per user is checked through an account: {connection}
 if(s.per_user&&!a.connection)return {source:s.id,ok:true,operations:[{operation:s.check?.operation||'*',asked:false,why:'it is asked with a user\'s own account: check it through one, {id, connection}'}]};
 const via=a.connection?{connection:a.connection}:{};
 if(s.check?.operation){const k=s.check;
  try{const r=await ask(db,c,{id:s.id,operation:k.operation,params:k.args||{},limit:1,...via});const cols=(r.columns as Row[]).map(x=>String(x.key).toLowerCase());
   const missing=(k.expect?.fields||[]).filter(f=>!cols.some(col=>col===f.toLowerCase()||col===f.replace(/[^A-Za-z0-9]+/g,'_').toLowerCase()));
   const problem=r.total<(k.expect?.minRows||1)?'gave '+r.total+' rows, fewer than '+(k.expect?.minRows||1):missing.length?'no longer gives '+missing.join(', '):'';
   out.push({operation:k.operation,asked:true,ok:!problem,rows:r.total,...(problem?{problem}:{})});}
  catch(e){out.push({operation:k.operation,asked:true,ok:false,problem:String((e as Error).message)});}
  return {source:s.id,ok:out.every(x=>x.ok!==false),operations:out};}
 for(const [name,op] of Object.entries(s.operations||{}).sort((x,y)=>x[0].localeCompare(y[0]))){
  if((op.params||[]).some(p=>(p.required||String(op.path||'').includes('{'+p.name+'}'))&&p.default===undefined)){out.push({operation:name,asked:false,why:'it needs parameters'});continue;}
  try{const r=await ask(db,c,{id:s.id,operation:name,limit:1,...via});out.push({operation:name,asked:true,ok:true,rows:r.total,columns:(r.columns as Row[]).map(x=>x.key)});}
  catch(e){out.push({operation:name,asked:true,ok:false,problem:String((e as Error).message)});}}
 return {source:s.id,ok:out.every(x=>x.ok!==false),operations:out};
}
// The sources a library brought: what it offers, and which are here. Nothing of a library is here until it is
// installed (source.install), so a platform holds only the sources it uses.
// What a source is also called, and what people look for when it is the one they want.
export const KNOWN_AS:Record<string,string>={"fathom": "fathom fathom analytics usefathom web analytics website traffic pageviews visitors referrers privacy analytics 网站分析 网站流量 访问量 访客 浏览量 来源", "postmark": "postmark transactional email email delivery outbound messages bounces spam complaints opens clicks sending stats 事务邮件 邮件发送 邮件送达 退信 打开率 点击率", "mailerlite": "mailerlite email marketing newsletter subscribers campaigns groups open rate click rate unsubscribes 邮件营销 订阅者 邮件列表 营销活动 打开率 退订", "rollbar": "rollbar error tracking errors exceptions crashes items occurrences deploys bugs 错误跟踪 错误监控 异常 崩溃 部署 缺陷", "betterstack": "better stack betterstack better uptime uptime monitoring monitors incidents downtime outages on-call 可用性监控 运行时间 宕机 故障 事件 监控", "netlify": "netlify hosting sites deploys builds jamstack static site previews 网站托管 站点 部署 构建 静态网站", "render": "render render.com hosting cloud services web services deploys builds cron jobs background workers 云托管 应用托管 服务 部署 构建", "calcom": "cal.com calcom cal scheduling bookings appointments meetings event types calendar booking 日程安排 预约 会议 预订 日历", "loyverse": "loyverse point of sale pos receipts sales items customers stores retail cafe restaurant refunds 收银 销售点 小票 收据 门店 商品 顾客 零售 餐饮", "pandadoc": "pandadoc documents e-signature esignature proposals quotes contracts templates signing 电子签名 电子签约 合同 报价单 提案 文档 模板", "coda": "coda coda.io superhuman docs docs tables rows columns no-code database workspace documents 文档 表格 协作文档 无代码 数据库 行 列", "baserow": "baserow no-code database open source tables rows fields spreadsheet database airtable alternative 无代码数据库 在线表格 数据表 行 字段", "close": "close close.com close crm sales crm leads opportunities deals pipeline inside sales won lost 销售 销售线索 线索 商机 交易 销售管道 客户关系管理", "copper": "copper copper crm prosperworks google workspace crm contacts people companies opportunities deals pipeline stages 客户关系管理 联系人 公司 商机 交易 销售管道 销售阶段", "lever": "lever recruiting hiring applicant tracking ats candidates opportunities job postings requisitions pipeline stages 招聘 候选人 职位 岗位 招聘流程 招聘漏斗 人才", "mailgun": "mailgun email sending transactional email domains deliverability bounces unsubscribes spam complaints suppression list 邮件 邮件发送 事务邮件 发信域名 退信 退订 垃圾邮件投诉 送达率", "aircall": "aircall phone calls call center cloud phone telephony call log inbound outbound missed calls agents numbers talk time 电话 呼叫中心 云电话 通话记录 来电 去电 未接来电 坐席 通话时长", "wrike": "wrike project management work management tasks projects due dates contacts team workload 项目管理 任务 项目 工作管理 截止日期 团队协作", "opsgenie": "opsgenie alerts on-call oncall incidents incident response alerting teams atlassian SRE devops 告警 值班 事故 事件响应 运维 报警", "squarespace": "squarespace online store website shop ecommerce orders products inventory stock commerce 网店 建站 电商 订单 商品 库存 独立站", "shipstation": "shipstation shipping orders labels shipments carriers tracking postage fulfilment fulfillment ecommerce logistics 发货 物流 订单 运单 面单 快递 物流跟踪 运费", "easypost": "easypost shipping shipments labels postage trackers tracking carriers parcels delivery logistics 物流 快递 运单 面单 包裹 物流跟踪 发货 运费 邮资", "miro": "miro whiteboard boards sticky notes brainstorming diagrams collaboration workshop retrospective cards 白板 在线白板 便签 头脑风暴 协作 看板", "figma": "figma design files prototypes design projects comments feedback version history designers ui ux 设计 设计稿 设计文件 原型 评论 设计评审 版本历史 界面设计", "front": "front frontapp shared inbox team email customer conversations support inboxes teammates assignments 共享收件箱 团队邮箱 客户对话 客服 工单 会话", "helpscout": "help scout helpscout help desk customer support conversations tickets mailboxes inbox 客服 帮助台 工单 客户支持 客户对话 邮箱", "statuspage": "statuspage status page incidents outages downtime uptime components scheduled maintenance atlassian 状态页 服务状态 故障 事故 宕机 可用性 计划维护", "activecampaign": "activecampaign active campaign email marketing automation crm contacts deals pipeline campaigns opens clicks 邮件营销 营销自动化 联系人 交易 销售管道 商机 打开率 点击率", "recurly": "recurly subscriptions recurring billing SaaS MRR churn plans invoices renewals trials dunning 订阅 订阅计费 续费 经常性收入 流失 账单 发票", "shippo": "shippo shipping labels parcels tracking carriers postage orders fulfilment fulfillment logistics delivery 物流 快递 运单 面单 包裹 物流跟踪 发货 运费 订单", "pagerduty": "pagerduty pager duty incidents on-call oncall alerts escalation services incident response MTTR reliability SRE 值班 告警 事故 事件响应 故障 升级策略 运维 可靠性", "datadog": "datadog monitors alerts dashboards monitoring observability infrastructure APM SRE devops 监控 告警 仪表盘 可观测性 运维 基础设施", "bitbucket": "bitbucket git repository repositories pull requests code review atlassian engineering metrics cycle time 代码仓库 代码托管 拉取请求 合并请求 代码评审 研发效能", "confluence": "confluence wiki pages spaces documentation knowledge base atlassian intranet docs 知识库 文档 维基 空间 页面 团队文档 内部文档", "smartsheet": "smartsheet sheets spreadsheet rows cells columns project tracking work management 表格 工作表 电子表格 项目跟踪 项目管理 协作表格", "webflow": "webflow website cms collections items content site blog posts no-code 网站 建站 内容管理 内容集合 博客 文章 无代码", "surveymonkey": "surveymonkey surveys questionnaire responses answers nps feedback poll research 问卷 调查 回复 答卷 满意度 反馈 调研", "greenhouse": "greenhouse recruiting hiring applicant tracking ats jobs candidates applications offers pipeline time to hire 招聘 候选人 职位 申请 录用 招聘漏斗 人才", "mollie": "mollie payments europe ideal refunds settlements customers subscriptions checkout psp 支付 欧洲支付 退款 结算 订阅 收款", "paddle": "paddle billing merchant of record subscriptions transactions saas revenue mrr customers products prices taxes 订阅 交易 收入 软件订阅 客户 账单 税", "clockify": "clockify time tracking timesheet team hours billable hours hourly rate projects clients 工时 计时 时间追踪 团队工时 工时表 计费工时", "toggl": "toggl track time tracking timesheet tracked hours timer billable hours projects clients 工时 计时 时间追踪 工时表 计费工时 项目工时", "twilio": "twilio sms text messages whatsapp mms phone calls voice call log messaging costs usage telecom billing delivery status 短信 彩信 电话 语音通话 通话记录 通话时长 短信费用 用量 话费账单", "sendgrid": "sendgrid twilio sendgrid email transactional email deliverability delivered opens clicks bounces spam reports unsubscribes suppression single sends email marketing 邮件 邮件发送 事务邮件 邮件营销 送达率 打开率 点击率 退信 退订 群发邮件", "posthog": "posthog product analytics events pageviews persons users saved insights trends session open source analytics 产品分析 事件 页面浏览 用户画像 洞察 趋势 埋点 开源分析", "mixpanel": "mixpanel product analytics event tracking events by day top events raw event export user behavior app usage 产品分析 事件分析 埋点 用户行为 事件统计 热门事件", "sentry": "sentry error tracking errors exceptions crashes bugs releases application monitoring stability users affected 错误监控 异常跟踪 报错 崩溃 缺陷 版本发布 应用监控 稳定性", "gitlab": "gitlab git repository projects issues merge requests pull requests code review pipelines ci cd devops engineering metrics cycle time 代码仓库 代码托管 议题 合并请求 代码评审 流水线 持续集成 研发效能 交付周期", "worldbank": "gdp population inflation unemployment poverty life expectancy development indicators country statistics economy trade exports imports 国内生产总值 人口 各国经济 世界银行", "imf_datamapper": "imf gdp growth inflation debt forecast world economic outlook 国际货币基金", "owid": "our world in data long run charts health energy co2 poverty", "faostat": "agriculture food production crops livestock farming 农业 粮食", "comtrade": "trade imports exports customs tariff goods by country un comtrade 进出口 贸易 海关", "sec": "edgar company filings 10-k 10-q annual report financial statements public companies us securities 上市公司 财报 年报", "nasdaq_symbols": "stocks tickers listed companies stock symbols 股票 代码", "treasury_yields": "interest rates bond yields yield curve treasury 利率 国债 收益率", "fiscaldata": "us treasury debt deficit exchange rates gold reserves government finance", "coingecko": "crypto cryptocurrency bitcoin ethereum coin prices market cap 加密货币 比特币", "defillama": "defi crypto tvl stablecoins protocols", "openmeteo": "weather forecast temperature rain wind historical weather hourly 天气 气温 降雨 预报", "meteostat": "weather history station temperature climate 历史天气 气象站", "nws_alerts": "weather warnings storm alerts us", "usgs_earthquakes": "earthquake seismic quakes 地震", "earthquakes": "earthquake seismic significant quakes history 地震", "epa_air": "air quality pollution pm2.5 ozone 空气质量 污染", "openmeteo_env": "air quality pollen uv pm2.5 forecast 空气质量", "clinicaltrials": "clinical trials studies drug trials medical research 临床试验", "openfda": "fda drugs adverse events recalls devices food drug labels 药品 不良反应 召回", "pubmed": "medical papers biomedical literature research articles abstracts 医学文献", "arxiv": "papers preprints research physics ai machine learning 论文 预印本", "openalex": "papers scholarly works citations authors institutions research 论文 学术 引用", "crossref": "papers doi citations journals metadata", "who": "health statistics disease mortality life expectancy global health 卫生 健康 疾病", "census": "us census population demographics income housing acs 美国人口普查", "bls": "jobs employment unemployment wages cpi inflation labor statistics 就业 失业 工资 物价", "companies_house": "uk companies company register directors filings 英国公司 工商", "gleif": "lei legal entity identifier company identity ownership", "fr_entreprises": "french companies sirene register", "brreg": "norway companies register", "ares_cz": "czech companies register", "openstreetmap": "geocoding address lookup places map search reverse geocode nominatim 地理编码 地址 地点", "geonames": "place names cities postal codes postcode zip gazetteer geocoding 地名 邮编 城市", "countries": "country list iso codes capitals regions 国家 列表", "nager_date": "public holidays bank holidays by country 节假日 假期", "wikipedia": "encyclopedia articles summaries page text 维基百科", "wikidata": "knowledge graph entities facts sparql identifiers", "wiki_top_views": "wikipedia pageviews trending popular articles", "hackernews": "tech news stories comments startup", "federal_register": "us regulations rules laws notices executive orders 法规", "github": "repositories code stars issues releases developers open source 代码仓库", "stackexchange": "stack overflow questions answers programming", "huggingface": "models datasets machine learning ai hub 模型 数据集", "openrouter": "llm models prices ai providers 大模型 价格", "youtube": "videos channels views social media 视频", "bluesky": "social media posts twitter alternative microblog 社交", "kworb": "music charts spotify youtube streams", "musicbrainz": "music artists albums recordings", "deezer": "music tracks artists charts", "imdb": "movies films tv series ratings cast 电影 电视剧", "tvmaze": "tv shows episodes schedule movies series", "openlibrary": "books authors isbn editions 图书", "gutendex": "books public domain ebooks gutenberg", "openfoodfacts": "food products nutrition ingredients barcode calories 食品 营养 配料", "fooddata": "nutrition nutrients food composition usda calories 营养成分", "shopify": "shop store ecommerce orders products customers online store 店铺 电商 订单", "woocommerce": "wordpress shop ecommerce orders products 电商 订单", "stripe": "payments charges subscriptions invoices customers billing payouts 支付 收款 订阅", "paypal": "payments transactions payouts 支付 收款", "square": "point of sale pos payments orders retail 收银 门店", "quickbooks": "accounting bookkeeping invoices bills expenses profit and loss ledger 会计 记账 发票", "xero": "accounting bookkeeping invoices bank reconciliation ledger 会计 记账 发票", "salesforce": "crm sales pipeline deals opportunities leads accounts contacts cases forecast sfdc 客户管理 销售 商机 线索 销售漏斗", "slack": "team chat messages channels conversations workspace internal communication 团队聊天 消息 频道 沟通", "jira": "issues tickets bugs tasks stories epics sprints backlog project management agile scrum kanban atlassian 项目管理 任务 缺陷 迭代 需求", "zendesk": "help desk customer support tickets service desk csat satisfaction response time sla agents 客服 工单 客户支持 满意度", "freshdesk": "helpdesk help desk support tickets customer service 客服 工单 售后", "trello": "boards cards kanban lists tasks to-do project 看板 卡片 任务 待办", "intercom": "customer support chat conversations messenger helpdesk contacts leads 客服 在线客服 对话 聊天", "typeform": "forms surveys questionnaire responses answers feedback nps quiz lead form 表单 问卷 调查 反馈", "linear": "issues bugs tickets engineering sprint cycles backlog roadmap issue tracker 缺陷 需求 迭代 研发 工单", "clickup": "tasks to-dos projects lists sprints team work project management 任务 待办 项目管理 协作", "github_account": "repositories repos issues pull requests PRs code review bugs engineering open source 代码仓库 合并请求 缺陷 研发 开源", "calendly": "meetings appointments bookings scheduling calendar demos calls consultations no-shows 预约 会议 日程 约见 演示", "monday": "boards items tasks projects work management workflows team work 看板 任务 项目管理 工作流 协作", "chargebee": "subscriptions recurring billing SaaS MRR ARR churn plans invoices renewals trials 订阅 订阅计费 续费 经常性收入 流失 账单 SaaS", "brevo": "sendinblue email marketing newsletters campaigns mailing open rate click rate 邮件营销 群发 邮件 打开率 点击率 通讯", "gorgias": "helpdesk help desk tickets customer support service ecommerce support chat inbox 客服 工单 售后 客户服务 电商客服", "bigcommerce": "shop store ecommerce online store orders customers products catalog inventory sales 网店 电商 店铺 订单 商品 客户 库存 独立站", "harvest": "time tracking timesheets hours billable hours tracked time utilization agency consulting projects budgets 工时 计时 工时表 计费工时 可计费 项目工时 人天", "bamboohr": "employees staff HR human resources headcount people directory time off leave vacation hires turnover 员工 人事 人力资源 花名册 请假 休假 入职 离职", "asana": "tasks projects project management to-do team work kanban 任务 项目管理 待办 看板", "pipedrive": "crm deals sales pipeline stages leads persons organizations 销售管理 商机 销售漏斗 客户管理", "hubspot": "crm contacts deals leads sales pipeline marketing 客户管理 销售线索", "mailchimp": "email marketing newsletter campaigns subscribers audience 邮件营销", "klaviyo": "email sms marketing ecommerce campaigns flows", "google_ads": "advertising ads campaigns ppc search ads spend clicks conversions 广告 投放", "meta_ads": "facebook ads instagram ads advertising campaigns spend 广告 投放", "snowflake": "snowflake data warehouse own database tables rows sql analytics 数据仓库 数仓 自有数据库", "bigquery": "bigquery google cloud data warehouse own database tables rows sql analytics 谷歌 数据仓库 数仓 自有数据库", "tiktok_ads": "tiktok ads douyin short video advertising campaigns spend 抖音 广告 投放", "linkedin_ads": "linkedin ads b2b advertising sponsored content campaigns spend leads 领英 领英广告 广告 投放", "google_analytics": "web analytics traffic visitors sessions pageviews conversions ga4 网站流量 访问量", "search_console": "seo search queries clicks impressions google search ranking 搜索排名", "google_drive": "files documents spreadsheets google sheets docs folders 文件 表格 云盘", "dropbox": "files folders cloud storage documents 文件 网盘", "airtable": "spreadsheet database bases tables records 表格", "notion": "notes docs wiki databases pages workspace 笔记 文档", "postgres": "database sql postgresql tables your own database 数据库", "mysql": "database sql mariadb tables your own database 数据库", "ckan": "open data portal government datasets csv", "socrata": "open data portal city government datasets", "opendatasoft": "open data portal datasets", "arcgis_hub": "gis open data maps layers government", "zillow": "house prices home prices real estate home values rent housing prices property 房价 房地产 租金", "fhfa_hpi": "house price index real estate housing 房价", "ukhpi": "uk house prices real estate property 房价", "hmda": "mortgages home loans lending", "pink_sheet": "commodity prices oil gold metals wheat copper monthly 大宗商品 价格 原油 黄金", "eia_bulk": "energy oil gas electricity production prices us 能源 石油 电力", "ember": "electricity generation power mix renewables by country 发电 电力", "opensky_aircraft": "aircraft planes registry aviation", "ourairports": "airports runways aviation 机场", "dot_aviation": "flights airlines on-time delays passengers 航班", "tsa_volumes": "air travel passengers airports daily", "imf_portwatch": "shipping ports vessels maritime trade chokepoints container 航运 港口", "gbfs": "bike share scooters stations mobility", "ntd_ridership": "public transit ridership buses trains subway", "numbeo": "cost of living prices rent salaries by city 生活成本", "big_mac": "purchasing power big mac index currency valuation", "h1b_employers": "visas salaries employers jobs foreign workers", "police_uk": "crime police incidents uk 犯罪", "fars": "traffic accidents road deaths crashes", "nhtsa": "vehicle recalls complaints safety cars 汽车 召回", "cpsc": "product recalls consumer safety 产品召回", "usaspending": "government contracts grants federal spending awards 政府采购 合同", "openfec": "campaign finance donations elections candidates", "propublica_nonprofits": "nonprofits charities 990 tax filings", "nvd": "vulnerabilities cve security", "cisa_kev": "exploited vulnerabilities security cve", "tranco": "top websites domains ranking popularity", "steam": "games players reviews pc gaming 游戏", "appstore": "apps ios top charts app reviews 应用商店", "packages": "software packages npm pypi downloads dependencies", "unhcr": "refugees asylum displacement", "undp_hdr": "human development index hdi", "ti_cpi": "corruption index", "freedom_house": "freedom democracy scores", "sipri": "military spending arms", "gbif": "species biodiversity occurrences animals plants", "inaturalist": "wildlife observations species nature", "exoplanets": "planets astronomy stars", "launches": "rocket launches space missions", "cbr": "ruble exchange rates russia central bank", "bank_of_canada": "canadian dollar exchange rates interest rates", "bcb": "brazil exchange rates interest rates selic", "boj": "japan interest rates money stock yen", "sdmx": "statistics ecb eurostat oecd bis exchange rates euro official statistics 欧盟统计 汇率", "pxweb": "nordic statistics offices tables", "statcan": "canada statistics", "ons": "uk statistics", "insee": "france statistics", "ibge": "brazil statistics", "singstat": "singapore statistics", "mospi": "india statistics gdp cpi", "usda_food_prices": "food prices grocery retail prices 食品价格", "fao_food_price_index": "food price index global cereals oils 粮价"};
export async function library(db:Db,c:Caller,a:{q?:unknown;limit?:unknown}={}):Promise<Row>{
 const lib=(await (await import('./application')).installed()).sources;const here=new Set((await db.query<{id:string}>(`select id from objects where kind='source'`)).rows.map(r=>r.id));
 const {foundBy}=await import('./joblib');const limit=Math.min(2000,Math.max(1,Math.floor(Number(a.limit)||200)));const asked=String(a.q||'').trim()!=='';
 // Found by its name, who publishes it, what it covers, what each of its operations gives, and what it is also called;
 // what is found by its name comes before what is found only by what it says.
 const all=Object.entries(lib).map(([id,n])=>{const ops=(n.describe.operations||{}) as Record<string,Row>;const row={id,title:n.describe.title,publisher:n.describe.publisher,licence:n.describe.licence,coverage:n.describe.coverage,key:n.describe.key_name||'',operations:Object.keys(ops).sort(),installed:here.has(id)};
   const name=id.replace(/_/g,' ')+' '+row.title+' '+(KNOWN_AS[id]||''),rest=row.publisher+' '+row.coverage+' '+Object.entries(ops).map(([k,v])=>k.replace(/_/g,' ')+' '+String((v&&(v.means||v.title))||'')).join(' ');
   const squeezed=name.toLowerCase(),inName=String(a.q||'').toLowerCase().split(/[^a-z0-9\u00c0-\uffff]+/).filter(Boolean).every(w=>foundBy(w,name)||(w.length>=5&&squeezed.includes(w)));
   return {row,rank:!asked?0:inName?0:foundBy(a.q,name+' '+rest)?1:2};})
  .filter(x=>x.rank<2).sort((x,y)=>x.rank-y.rank||(x.row.id.startsWith('portal:')?1:0)-(y.row.id.startsWith('portal:')?1:0)||x.row.id.localeCompare(y.row.id)).map(x=>x.row);
 return {total:all.length,rows:all.slice(0,limit),...(all.length>limit?{more:true}:{})};
}
export async function install(db:Db,c:Caller,a:{ids?:unknown;all?:unknown;status?:unknown;reason?:unknown}):Promise<Row>{
 const o=await import('./objects');const lib=(await (await import('./application')).installed()).sources;
 const ids=a.all===true?Object.keys(lib):(Array.isArray(a.ids)?a.ids:a.ids?[a.ids]:[]).map(String);if(!ids.length)throw new Error('Name the sources: {ids: ["…"]} — source.library({}) lists what the library offers — or {all: true}.');
 const unknown=ids.filter(i=>!lib[i]);if(unknown.length)throw new Error('The library has no source '+unknown.map(u=>'"'+u+'"').join(', ')+'. source.library({q: "…"}) finds what it has.');
 const reason=String(a.reason||'installed from the library');let created=0,updated=0,same=0;
 for(const id of ids){const d=lib[id].describe;const cur=await o.get(db,c,{class:'source',id}).catch(()=>null) as Row|null;
  if(!cur){await o.create(db,c,{class:'source',id,data:{...d,status:String(a.status||d.status||'on')},reason});created++;continue;}
  const diff:Row={};for(const [k,v] of Object.entries(d))if(k!=='status'&&canon(cur[k]??null)!==canon(v??null))diff[k]=v;
  if(a.status&&cur.status!==a.status)diff.status=String(a.status);
  if(Object.keys(diff).length){await o.update(db,c,{class:'source',id,data:{...Object.fromEntries(['base','operations','licence','key_name','check'].map(k=>[k,d[k]??null])),...diff},reason});updated++;}else same++;}
 return {created,updated,same};
}
