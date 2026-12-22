import type {Row} from './db';
// A browser as a resource: for pages that show nothing until their scripts have run. It is one more way through the
// one door (sources.ts, fetchFrom) and keeps every rule of it: the platform's own honest name, https and public
// addresses only, robots.txt obeyed — and these are held for every request the page itself makes, not only the
// first (a page cannot send the browser to this machine or a private network). It signs in nowhere, answers no
// challenge meant to tell people from programs, and takes no download: a site that does not want programs is left.
//
// The browser is a Chromium an administrator runs with its remote debugging switched on, for this machine only:
//   chromium --headless=new --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --user-data-dir=/var/lib/adb-browser
// and names as a resource: {kind: "browser", where: "http://127.0.0.1:9222"}. The platform speaks to it in the
// DevTools protocol; nothing else is installed.
export type BrowserResource={id:string;where:string;status?:string;settings?:{settle_ms?:number;timeout_ms?:number}};
export function checkBrowser(next:Row):void{
 let u:URL;try{u=new URL(String(next.where||''));}catch{throw new Error('A browser\'s where is the address its remote debugging listens at, for example http://127.0.0.1:9222.');}
 const here=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
 if(u.protocol!=='https:'&&!(u.protocol==='http:'&&here))throw new Error('A browser is reached over https (http only on this machine).');
 if(u.username||u.password||u.search)throw new Error('where must not carry a name, a password or a key.');
 const s=next.settings as Row|undefined;for(const k of ['settle_ms','timeout_ms'])if(s&&s[k]!==undefined&&!(typeof s[k]==='number'&&(s[k] as number)>=0&&(s[k] as number)<=120_000))throw new Error('settings.'+k+' is a number of milliseconds, 120,000 at most.');
}
const HEAVY=new Set(['Image','Media','Font']);       // what a reader of text does not need is not fetched
export async function rendered(o:{browser:BrowserResource;url:URL;agent:string;allow:(u:URL,document:boolean)=>Promise<void>;timeoutMs?:number;maxBytes:number}):Promise<{html:string;status:number;url:string}>{
 const base=o.browser.where.replace(/\/+$/,''),settle=o.browser.settings?.settle_ms??1500,limit=Math.min(o.timeoutMs||45_000,o.browser.settings?.timeout_ms||45_000);
 let target:Row;try{const r=await fetch(base+'/json/new?about:blank',{method:'PUT',signal:AbortSignal.timeout(10_000)});if(!r.ok)throw new Error('it answered '+r.status);target=await r.json() as Row;}
 catch(e){throw new Error('The browser "'+o.browser.id+'" cannot be reached ('+(e as Error).message+').');}
 const at=new URL(String(target.webSocketDebuggerUrl||''));const b=new URL(base);at.host=b.host;at.protocol=b.protocol==='https:'?'wss:':'ws:';
 const ws=new WebSocket(at.toString());let n=0;const waiting=new Map<number,{ok:(v:Row)=>void;no:(e:Error)=>void}>();
 const cmd=(method:string,params:Row={}):Promise<Row>=>new Promise((ok,no)=>{const id=++n;waiting.set(id,{ok,no});try{ws.send(JSON.stringify({id,method,params}));}catch(e){waiting.delete(id);no(e as Error);}});
 let status=0,refused='',loaded:()=>void=()=>{},asked=0,mainFrame='';const whenLoaded=new Promise<void>(r=>{loaded=r;});
 ws.addEventListener('message',ev=>{let m:Row;try{m=JSON.parse(String((ev as MessageEvent).data)) as Row;}catch{return;}
  if(typeof m.id==='number'){const w=waiting.get(m.id);if(!w)return;waiting.delete(m.id);if(m.error)w.no(new Error(String((m.error as Row).message||'the browser refused')));else w.ok((m.result||{}) as Row);return;}
  const p=(m.params||{}) as Row;
  if(m.method==='Fetch.requestPaused'){const id=String(p.requestId),req=(p.request||{}) as Row,kind=String(p.resourceType||''),doc=kind==='Document';
   const stop=(why:string)=>{cmd('Fetch.failRequest',{requestId:id,errorReason:why}).catch(()=>{});};
   (async()=>{let u:URL;try{u=new URL(String(req.url));}catch{return stop('Aborted');}
    if(['data:','blob:','about:'].includes(u.protocol))return void cmd('Fetch.continueRequest',{requestId:id}).catch(()=>{});
    if(HEAVY.has(kind)||++asked>400||String(req.method||'GET')!=='GET'&&doc)return stop('BlockedByClient');
    try{await o.allow(u,doc);}catch(e){if(doc&&(!mainFrame||p.frameId===mainFrame))refused=(e as Error).message;return stop('AccessDenied');}
    cmd('Fetch.continueRequest',{requestId:id}).catch(()=>{});})();}
  else if(m.method==='Network.responseReceived'&&p.type==='Document'&&(!mainFrame||p.frameId===mainFrame)){mainFrame=String(p.frameId||'');status=Number((p.response as Row)?.status)||0;}
  else if(m.method==='Page.javascriptDialogOpening')cmd('Page.handleJavaScriptDialog',{accept:false}).catch(()=>{});
  else if(m.method==='Page.loadEventFired')loaded();});
 const close=async()=>{try{ws.close();}catch{/* gone */}await fetch(base+'/json/close/'+encodeURIComponent(String(target.id)),{signal:AbortSignal.timeout(5000)}).catch(()=>{});};
 try{
  await new Promise<void>((ok,no)=>{ws.addEventListener('open',()=>ok());ws.addEventListener('error',()=>no(new Error('The browser "'+o.browser.id+'" closed the connection.')));setTimeout(()=>no(new Error('The browser "'+o.browser.id+'" did not answer in time.')),10_000);});
  await cmd('Network.enable');await cmd('Network.setUserAgentOverride',{userAgent:o.agent+' HeadlessChrome'});await cmd('Network.setCacheDisabled',{cacheDisabled:true});
  await cmd('Page.enable');await cmd('Page.setDownloadBehavior',{behavior:'deny'}).catch(()=>{});await cmd('Fetch.enable',{patterns:[{urlPattern:'*'}]});
  const nav=await cmd('Page.navigate',{url:o.url.toString()});mainFrame=String(nav.frameId||'');
  const out=await Promise.race([whenLoaded.then(()=>'loaded'),new Promise<string>(r=>setTimeout(()=>r('late'),limit))]);
  if(refused)throw new Error(refused);if(nav.errorText&&!status)throw new Error('The page could not be opened ('+String(nav.errorText).replace(/^net::/,'')+').');
  if(out==='loaded')await new Promise(r=>setTimeout(r,settle));
  const got=await cmd('Runtime.evaluate',{expression:'JSON.stringify([document.documentElement.outerHTML.slice(0,'+o.maxBytes+'),location.href])',returnByValue:true});
  const [html,href]=JSON.parse(String((got.result as Row)?.value||'["",""]')) as [string,string];
  if(!html)throw new Error('The page showed nothing'+(out==='late'?' in time':'')+'.');
  return {html,status:status||200,url:href||o.url.toString()};
 }finally{await close();}
}
