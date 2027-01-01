import {randomBytes} from 'node:crypto';import {createServer,type IncomingMessage,type Server} from 'node:http';
import type {Db} from './db';import {authored} from './db';import type {Caller} from './layers';import {callerOfKey} from './access';import {CONSOLE_HTML} from './console';import {shell} from './shell';
// The platform as a service of its own, over HTTP. Three things can be asked, each as the user the key stands for:
//   POST /run   {source, args?}   a text in the platform's language (the shell): define classes, make objects, anything
//   POST /call  {method, args?}   one method of one class: "city.list", "account.deposit"
//   GET  /classes[?name=…]        what classes there are, or one class with its fields and methods
//   POST /files?name=…            a file, sent as the body: kept by the source layer (then file.inspect and <class>.import);
//                                 with &at=mine or &folder=<id> it is the sender's own (drive.ts), with &replace=<id> new content of a file
//   GET  /files/<id>              its bytes, for whoever may read it (?version=<n>: an earlier content; ?download=1: to save, not to show)
//   GET  /me                      who the key stands for and which layers it works in
//   POST /ask   {question}        a question in a person's own words, answered from what they may read (when a model is set up)
//   POST /mcp                    the same as tools for an agent from outside (Model Context Protocol)
// GET / is the console: a page for people (a shell, and forms over the same calls).
// and GET /health, which needs no key. Answers are JSON: {ok, …} or {ok: false, error}.
// With runJobs, the server also starts the jobs that are due (timers and messages), so a single process is a whole
// platform; several processes may do so against one database (a job is run by one of them at a time).
const MAX_BODY=2_000_000;
async function body(req:IncomingMessage,any?:false):Promise<Record<string,unknown>>;
async function body(req:IncomingMessage,any:true):Promise<unknown>;
async function body(req:IncomingMessage,any=false):Promise<unknown>{
 const parts:Buffer[]=[];let n=0;for await(const c of req){n+=(c as Buffer).length;if(n>MAX_BODY)throw Object.assign(new Error('The request is larger than '+MAX_BODY+' bytes.'),{status:413});parts.push(c as Buffer);}
 if(!n)return {};
 let v:unknown;try{v=JSON.parse(Buffer.concat(parts).toString('utf8').replace(/^\uFEFF/,''));}catch(e){throw Object.assign(new Error('The request body is not valid JSON ('+String((e as Error).message).slice(0,120)+'). Send a JSON object, for example {"method": "city.list", "args": {}}.'),{status:400});}
 if(any||(v&&typeof v==='object'&&!Array.isArray(v)))return v;
 throw Object.assign(new Error('The request body is a JSON object, for example {"method": "city.list", "args": {}}.'),{status:400});
}
export function serve(db:Db,o:{port?:number;host?:string;runJobs?:boolean}={}):Promise<{server:Server;port:number;close:()=>Promise<void>}>{
 const server=createServer(async(req,res)=>{
  const send=(status:number,v:unknown,more:Record<string,string>={})=>{const s=JSON.stringify(v);res.writeHead(status,{'content-type':'application/json; charset=utf-8','content-length':Buffer.byteLength(s),'cache-control':'no-store',...more});res.end(s);};
  try{
   const url=new URL(req.url||'/','http://x');
   if(req.method==='GET'&&url.pathname==='/health')return send(200,{ok:true});
   // The console's larger parts (the map and the three-dimensional drawing), built beside the server and asked for only
   // by a page that has such a component. They are the platform's own code: the same for everyone, no key needed.
   if(req.method==='GET'&&url.pathname.startsWith('/lib/')){const name=url.pathname.slice(5);if(!['map.js','map-worker.js','space.js','splat.js'].includes(name))return send(404,{ok:false,error:'Not found.'});
    try{const {readFile}=await import('node:fs/promises'),{dirname,join}=await import('node:path');const bytes=await readFile(join(dirname(process.argv[1]||'.'),'lib',name));
     const tag='"'+(await import('node:crypto')).createHash('sha256').update(bytes).digest('hex').slice(0,20)+'"';
     if(req.headers['if-none-match']===tag){res.writeHead(304,{etag:tag,'cache-control':'no-cache'});return res.end();}
     res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','content-length':String(bytes.length),'cache-control':'no-cache',etag:tag,'x-content-type-options':'nosniff'});return res.end(bytes);}
    catch{return send(404,{ok:false,error:'This part of the console was not built (npm run build).'});}}
   // The console: one page for people, which does everything through the three calls below, as the user whose key it is given.
   // (/connect/back is where a source sends a person back after they signed in there: the console completes it, as them)
   if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/console'||url.pathname==='/connect/back')){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'self'; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob:"+tilesOrigin()+"; img-src 'self' blob: data: https:; media-src 'self' blob: https:; frame-src blob:; object-src 'none'; frame-ancestors 'none'",'x-content-type-options':'nosniff','referrer-policy':'no-referrer'});return res.end(CONSOLE_HTML);}
   // Coming in through the organization's sign-in, where one is set up (signin.ts): there and back, ending in a key.
   if(req.method==='GET'&&url.pathname==='/signin/how')return send(200,{ok:true,...(await import('./signin')).how()});
   if(req.method==='GET'&&url.pathname==='/signin'){res.writeHead(302,{location:await (await import('./signin')).begin(db),'cache-control':'no-store'});return res.end();}
   if(req.method==='GET'&&url.pathname==='/signin/back'){const si=await import('./signin');const page=(status:number,html:string)=>{res.writeHead(status,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'none'",'x-content-type-options':'nosniff','referrer-policy':'no-referrer'});res.end(html);};
    try{return page(200,si.landing((await si.finish(db,{state:url.searchParams.get('state'),code:url.searchParams.get('code')})).key));}
    catch(e){const er=e as Error&{status?:number;severity?:unknown};if(er instanceof TypeError||typeof er.severity==='string')throw e;
     return page(Number(er.status)||400,'<!doctype html><meta charset="utf-8"><title>Not signed in</title><body style="font-family:system-ui;max-width:460px;margin:12vh auto;padding:0 16px"><h2>Not signed in</h2><p>'+String(er.message).replace(/[&<>]/g,ch=>'&#'+ch.charCodeAt(0)+';')+'</p><p><a href="/">Back</a></p>');}}
   // The workers of models on machines of one's own pull their requests from here (pool.ts), showing the pool's token.
   if(req.method==='POST'&&(url.pathname==='/api/llm/pool/claim'||url.pathname==='/api/llm/pool/result')){const pool=await import('./pool');
    if(!pool.authorized(req.headers.authorization))return send(403,{error:'Forbidden.'});
    let gone=false;req.on('close',()=>{gone=true;});const b=await body(req);
    try{return send(200,url.pathname.endsWith('/claim')?await pool.claim(db,b,()=>gone):await pool.result(db,b));}catch(e){const st=Number((e as {status?:number}).status);if(st)return send(st,{error:(e as Error).message});throw e;}}
   const m=/^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization||''));
   const caller:Caller|null=m?await callerOfKey(db,m[1]):null;
   if(!caller)return send(401,{ok:false,error:m?'This key is not accepted: it is mistyped, was taken back, has ended, or its user is suspended or gone.':'A key is needed: Authorization: Bearer <key>.'},{'www-authenticate':'Bearer'});
   const o=await import('./objects');
   if(req.method==='GET'&&url.pathname==='/me')return send(200,{ok:true,who:caller.by,writes:caller.writes,reads:caller.sees,admin:caller.writes.includes('work'),...(caller.readonly?{read_only:true}:{}),conversation:await (await import('./chat')).available(db),...(mapTiles()?{map:{tiles:mapTiles(),credit:String(process.env.PLATFORM_MAP_CREDIT||'').slice(0,200)}}:{})});
   // The conversation: a question in a person's own words, answered from what that person may read (chat.ts).
   // The front page's box: words in, a page out (route.ts) — the page that shows what was asked, or none and one is asked for.
   if(req.method==='POST'&&url.pathname==='/go'){const b=await body(req);return send(200,{ok:true,...await (await import('./route')).route(db,caller,b)});}
   if(req.method==='POST'&&url.pathname==='/ask'){const b=await body(req);return send(200,{ok:true,...await (await import('./chat')).answer(db,caller,b)});}
   if(req.method==='GET'&&url.pathname==='/classes'){const name=url.searchParams.get('name')||undefined;
    if(name!==undefined&&!/^[a-z][a-z0-9_]{0,39}$/.test(name))return send(400,{ok:false,error:'name is the name of a class, for example ?name=city.'});return send(200,{ok:true,...(await o.describe(db,caller,{name}) as object)});}
   // The bytes of a file kept here, for whoever may read files or is shown this one on a page (objects.openFile).
   // Served so that nothing in it runs: its kind by its name, never sniffed, and shut in a sandbox.
   if(req.method==='GET'&&url.pathname.startsWith('/files/')){const id=decodeURIComponent(url.pathname.slice(7));const page=url.searchParams.get('page');
    const version=url.searchParams.get('version'),save=['1','true'].includes(url.searchParams.get('download')||'');
    let f;try{f=await o.openFile(db,caller,{id,...(version?{version}:{}),...(page?{page,block:Number(url.searchParams.get('block')),params:Object.fromEntries([...url.searchParams].filter(([k])=>k.startsWith('p.')).map(([k,v])=>[k.slice(2),/^-?\d+(\.\d+)?$/.test(v)?Number(v):v]))}:{})});}catch(e){return send(404,{ok:false,error:(e as Error).message});}
    res.writeHead(200,{'content-type':f.type,'content-length':String(f.bytes.length),'content-disposition':(save||f.type==='application/octet-stream'?'attachment':'inline')+"; filename*=UTF-8''"+encodeURIComponent(f.name),'cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"sandbox; default-src 'none'",'referrer-policy':'no-referrer'});return res.end(Buffer.from(f.bytes));}
   // A file sent as it is (the body is the file; its name in ?name=): kept by the source layer.
   if(req.method==='POST'&&url.pathname==='/files'){const chunks:Buffer[]=[];let size=0;const {maxFileBytes}=await import('./files');
    if(caller.readonly){req.resume();return send(403,{ok:false,error:'This key only reads: it takes in no file.'});}
    // sent through a page, by the person looking at it: taken where the page takes files, and theirs
    if(url.searchParams.get('page')){for await(const ch of req){size+=(ch as Buffer).length;if(size>maxFileBytes())return send(413,{ok:false,error:'The file is larger than a single file may be.'});chunks.push(ch as Buffer);}
     try{return send(200,{ok:true,file:await o.enterFile(db,caller,{page:url.searchParams.get('page'),block:Number(url.searchParams.get('block')),name:url.searchParams.get('name')||'file',bytes:new Uint8Array(Buffer.concat(chunks)),params:[...url.searchParams].some(([k])=>k.startsWith('p.'))?Object.fromEntries([...url.searchParams].filter(([k])=>k.startsWith('p.')).map(([k,v])=>[k.slice(2),/^-?\d+(\.\d+)?$/.test(v)?Number(v):v])):undefined})});}catch(e){return send(400,{ok:false,error:(e as Error).message});}}
    // sent by a person as their own (into a folder of theirs, or the top of their files), or as new content of a file of theirs
    if(['at','folder','replace','of'].some(k=>url.searchParams.has(k))){const q=(k:string)=>url.searchParams.get(k)||undefined;
     if(q('at')&&q('at')!=='mine'){req.resume();return send(400,{ok:false,error:'A file is sent into your own files: at=mine (with folder=<a folder\'s id> to say where).'});}
     if(/^multipart\//i.test(String(req.headers['content-type']||''))){req.resume();return send(400,{ok:false,error:'Send the file itself as the body, with its name in the address: POST /files?name=report.pdf&at=mine, not as a form.'});}
     for await(const ch of req){size+=(ch as Buffer).length;if(size>maxFileBytes())return send(413,{ok:false,error:'The file is larger than a single file may be.'});chunks.push(ch as Buffer);}
     const runId='run_'+randomBytes(9).toString('base64url');
     return send(200,{ok:true,file:await authored({by:caller.by,task:runId},()=>import('./drive').then(d=>d.upload(db,{...caller,task:runId},{name:q('name'),folder:q('folder'),of:q('of'),replace:q('replace'),bytes:new Uint8Array(Buffer.concat(chunks))}))),run:runId});}
    if(!caller.writes.includes('io_in')&&!caller.writes.includes('work')){req.resume();return send(403,{ok:false,error:'Files are taken in by the source layer (the io_in layer).'});}
    if(/^multipart\//i.test(String(req.headers['content-type']||''))){req.resume();return send(400,{ok:false,error:'Send the file itself as the body, with its name in the address: POST /files?name=sales.csv (curl --data-binary @sales.csv), not as a form.'});}
    for await(const ch of req){size+=(ch as Buffer).length;if(size>maxFileBytes())return send(413,{ok:false,error:'The file is larger than a single file may be.'});chunks.push(ch as Buffer);}
    return send(200,{ok:true,file:await (await import('./import')).keep(db,caller,{name:url.searchParams.get('name')||'file',bytes:new Uint8Array(Buffer.concat(chunks))})});}
   if(req.method==='POST'&&url.pathname==='/call'){const b=await body(req);const method=String(b.method||'');
    if(!/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/.test(method))return send(400,{ok:false,error:'method is "<class>.<method>", for example "city.list".'});
    const args=(b.args&&typeof b.args==='object'&&!Array.isArray(b.args)?b.args:{}) as Record<string,unknown>;
    // A call is a piece of work too: what it changed carries its name (task.undo takes an import or a change of many back).
    const runId='run_'+randomBytes(9).toString('base64url');
    return send(200,{ok:true,result:(await authored({by:caller.by,task:runId},()=>o.callTool(db,{...caller,task:runId},method,args)))??null,run:runId});}
   if(req.method==='POST'&&url.pathname==='/run'){const b=await body(req);
    if(typeof b.source!=='string'||!b.source.trim())return send(400,{ok:false,error:'Send the script as {"source": "return city.list({})", "args": {…}}.'});
    // A run is one piece of work: what it changed carries its name, so task.undo({id: <run>}) takes all of it back.
    const runId='run_'+randomBytes(9).toString('base64url');
    const r=await shell(db,caller,String(b.source||''),{args:(b.args??null) as never,task:runId});
    return send(r.ok?200:400,{ok:r.ok,...(r.ok?{result:r.returned??null}:{error:r.stopped?'Stopped: '+r.stopped.reason:'Line '+(r.error?.line??'?')+': '+(r.error?.message??'failed')}),calls:r.calls,steps:r.steps,ms:r.ms,prints:r.prints,run:runId});}
   // For an agent from outside: the same doors as tools (the Model Context Protocol; one message in, one answer out).
   if(url.pathname==='/mcp'){if(req.method!=='POST'){res.writeHead(405,{allow:'POST'});return res.end();}
    const {mcp}=await import('./mcp');let msg:unknown;
    try{msg=await body(req,true);}catch(e){if((e as {status?:number}).status===413)throw e;return send(400,{jsonrpc:'2.0',id:null,error:{code:-32700,message:String((e as Error).message)}});}
    if(Array.isArray(msg)){if(!msg.length||msg.length>50)return send(400,{jsonrpc:'2.0',id:null,error:{code:-32600,message:'A batch holds 1 to 50 messages.'}});
     const out=[];for(const one of msg){const r=await mcp(db,caller,(one&&typeof one==='object'?one:{}) as never);if(r)out.push(r);}
     if(!out.length){res.writeHead(202);return res.end();}return send(200,out);}
    const r=await mcp(db,caller,msg as never);if(!r){res.writeHead(202);return res.end();}return send(200,r);}
   return send(404,{ok:false,error:'There is POST /call, POST /run, POST /ask, POST /files, POST /mcp, GET /classes, GET /me, GET /health and the console at /.'});
  }catch(e){const er=e as Error&{status?:number;code?:unknown;severity?:unknown};
   // A refusal says why (the platform's own words). A fault inside — a bug, the database — is written down here and
   // not told to the caller.
   const fault=!er.status&&(er instanceof TypeError||er instanceof RangeError||er instanceof ReferenceError||er instanceof SyntaxError||typeof er.severity==='string'||(typeof er.code==='string'&&/^(E[A-Z]+|[0-9A-Z]{5})$/.test(er.code)));
   if(fault){console.error('[platform] fault',req.method,req.url?.split('?')[0],er.stack||er.message);if(!res.headersSent)send(500,{ok:false,error:'Something went wrong inside the platform; it has been written down for its administrators.'});else res.end();}
   else if(!res.headersSent)send(Number(er.status)||400,{ok:false,error:String(er.message||e)});else res.end();}
 });
 // agents, when they are on: every so often each takes what waits in its queue
 let agents:ReturnType<typeof setInterval>|undefined,busy=false;
 if(o.runJobs&&process.env.PLATFORM_AGENTS==='on')agents=setInterval(()=>{if(busy)return;busy=true;void import('./agent').then(m=>m.work(db,{})).catch(e=>console.error('[platform] agents',(e as Error).message)).finally(()=>{busy=false;});},Number(process.env.PLATFORM_AGENT_TICK_MS)||20_000);
 let timer:ReturnType<typeof setInterval>|undefined;
 if(o.runJobs){const tick=async()=>{try{await (await import('./jobs')).dispatch(db);}catch(e){console.error('[platform] jobs',(e as Error).message);}};timer=setInterval(()=>void tick(),Number(process.env.PLATFORM_JOB_TICK_MS)||5000);timer.unref?.();}
 return new Promise((resolve,reject)=>{server.once('error',reject);
  server.listen(o.port??0,o.host??'127.0.0.1',()=>{const a=server.address();resolve({server,port:typeof a==='object'&&a?a.port:0,
   close:()=>new Promise<void>(r=>{if(timer)clearInterval(timer);if(agents)clearInterval(agents);server.close(()=>r());})});});});
}

// The tiles under a map, when an administrator names them (PLATFORM_MAP_TILES: an https address with {z}/{x}/{y});
// with none, a map shows the outlines of the countries and a reader's browser asks nothing of anyone else.
function mapTiles():string{const t=String(process.env.PLATFORM_MAP_TILES||'');return /^https:\/\/[^\s'";]+\{z\}[^\s'";]*$/.test(t)?t:'';}
function tilesOrigin():string{const t=mapTiles();if(!t)return '';try{return ' '+new URL(t.replace(/\{[a-z]\}/g,'0')).origin;}catch{return '';}}
