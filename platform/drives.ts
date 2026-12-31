// A person's cloud drives, as places a file is sent to and fetched back from. The platform looks at and changes the
// words of an Office file itself (office.ts); for everything more — layout, charts, slides as they look — a file is
// sent to the person's own drive, worked on there in that drive's own editor, and fetched back as a new version.
//
// Studied from the publishers' documentation, 2026-12-31; no account was used, so no call here has been made live:
//  Dropbox — docs.dropboxapi.com, files/upload and files/download: POST content.dropboxapi.com/2/files/upload with
//   the arguments as JSON in the header Dropbox-API-Arg and the bytes as application/octet-stream, up to 150 MiB,
//   scope files.content.write; POST …/2/files/download with {path} (a path or "id:…") in the same header, the
//   metadata coming back in the header Dropbox-API-Result, scope files.content.read. Not read on the page: the
//   exact JSON of mode (written here as {".tag": "overwrite"}, as the API is known to take it).
//  Google Drive — developers.google.com/drive/api/guides/manage-uploads and manage-downloads: POST
//   www.googleapis.com/upload/drive/v3/files?uploadType=multipart, a multipart/related body whose first part is the
//   metadata as JSON and second the bytes, for files of 5 MB or less; PATCH …/upload/drive/v3/files/{id} to give an
//   existing file new content; GET www.googleapis.com/drive/v3/files/{id}?alt=media for the bytes. The scope
//   drive.file is per-file and non-sensitive. Not read on the page: the names of the fields asked back (id,
//   webViewLink, headRevisionId), nor in so many words that drive.file reads back a file the app made.
//  OneDrive — learn.microsoft.com/graph/api, driveitem-put-content and driveitem-get-content: PUT
//   graph.microsoft.com/v1.0/me/drive/root:/{name}:/content for a new file and …/me/drive/items/{id}/content to
//   replace one, up to 250 MB, answering the item (id, name, webUrl, eTag) with 200 or 201, permission
//   Files.ReadWrite; GET …/items/{id}/content answers 302 to a short-lived address that needs no token. Not read
//   on the page: @microsoft.graph.conflictBehavior=rename as a query parameter of the PUT (used here so that a file
//   of the same name already there is never written over).
// A drive is sent to only when the operator allows it (PLATFORM_DRIVES_OUT) and the person has signed in to it.
export type Net=(url:string,o:{method:string;headers:Record<string,string>;body?:Uint8Array|string})=>Promise<{status:number;headers:Record<string,string>;bytes:Uint8Array}>;
export type Sent={id:string;rev:string;url:string};
export type DriveApi={source:string;title:string;most:number;put(net:Net,token:string,name:string,bytes:Uint8Array,type:string,remote?:string):Promise<Sent>;get(net:Net,token:string,remote:string):Promise<{bytes:Uint8Array;rev:string}>};
const dec=(b:Uint8Array):string=>new TextDecoder().decode(b);
const json=(b:Uint8Array):Record<string,unknown>=>{try{const v=JSON.parse(dec(b));return v&&typeof v==='object'?v as Record<string,unknown>:{};}catch{return {};}};
// (a header carries ASCII only: every other character is written as \uXXXX, as Dropbox asks)
const headerJson=(v:unknown):string=>JSON.stringify(v).replace(/[\u007f-\uffff]/g,ch=>'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'));
const refused=(title:string,status:number,b:Uint8Array,what:string):Error=>{
 if(status===401)return new Error(title+' did not accept this sign-in (HTTP 401): it ran out or was withdrawn. Sign in to '+title+' again.');
 if(status===403)return new Error(title+' refused (HTTP 403): the sign-in does not allow '+what+'. Sign in to '+title+' again, so that it is asked for that too.');
 if(status===404||status===409)return new Error(title+' no longer has that file (HTTP '+status+'): it was moved or deleted there. Send it again.');
 if(status===429)return new Error(title+' is asked too fast (HTTP 429): try again in a while.');
 return new Error(title+' answered HTTP '+status+(b.length?': '+dec(b).replace(/\s+/g,' ').slice(0,200):'')+'.');};
export const DRIVES:Record<string,DriveApi>={
 dropbox:{source:'dropbox',title:'Dropbox',most:150*1024*1024,
  async put(net,token,name,bytes,_type,remote){
   const arg=remote?{path:remote,mode:{'.tag':'overwrite'},mute:true}:{path:'/'+name,mode:{'.tag':'add'},autorename:true,mute:true};
   const r=await net('https://content.dropboxapi.com/2/files/upload',{method:'POST',headers:{Authorization:'Bearer '+token,'Dropbox-API-Arg':headerJson(arg),'Content-Type':'application/octet-stream'},body:bytes});
   if(r.status!==200)throw refused('Dropbox',r.status,r.bytes,'sending files');const m=json(r.bytes);if(typeof m.id!=='string')throw new Error('Dropbox took the file and did not say which it is.');
   return {id:m.id,rev:String(m.rev||''),url:'https://www.dropbox.com/home'+encodeURI(String(m.path_display||'/'+name)).replace(/\/[^/]*$/,'')+'?preview='+encodeURIComponent(String(m.name||name))};},
  async get(net,token,remote){
   const r=await net('https://content.dropboxapi.com/2/files/download',{method:'POST',headers:{Authorization:'Bearer '+token,'Dropbox-API-Arg':headerJson({path:remote})}});
   if(r.status!==200)throw refused('Dropbox',r.status,r.bytes,'reading files');let rev='';try{rev=String(JSON.parse(r.headers['dropbox-api-result']||'{}').rev||'');}catch{/* no metadata: the bytes are still the file */}
   return {bytes:r.bytes,rev};}},
 onedrive:{source:'onedrive',title:'OneDrive',most:250*1024*1024,
  async put(net,token,name,bytes,type,remote){
   const url='https://graph.microsoft.com/v1.0/me/drive/'+(remote?'items/'+encodeURIComponent(remote)+'/content':'root:/'+encodeURIComponent(name.replace(/["*:<>?\/\\|]/g,'_'))+':/content?@microsoft.graph.conflictBehavior=rename');
   const r=await net(url,{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':type},body:bytes});
   if(r.status!==200&&r.status!==201)throw refused('OneDrive',r.status,r.bytes,'sending files');const m=json(r.bytes);if(typeof m.id!=='string')throw new Error('OneDrive took the file and did not say which it is.');
   return {id:m.id,rev:String(m.eTag||''),url:typeof m.webUrl==='string'&&/^https:\/\//.test(m.webUrl)?m.webUrl:'https://onedrive.live.com/'};},
  async get(net,token,remote){
   let r=await net('https://graph.microsoft.com/v1.0/me/drive/items/'+encodeURIComponent(remote)+'/content',{method:'GET',headers:{Authorization:'Bearer '+token}});
   // Graph sends the reader on to a short-lived address of the file itself: it is asked without the token
   if(r.status===302){const to=r.headers.location||'';if(!/^https:\/\//.test(to))throw new Error('OneDrive sent the file\'s reader somewhere that is not a secure address.');r=await net(to,{method:'GET',headers:{}});}
   if(r.status!==200)throw refused('OneDrive',r.status,r.bytes,'reading files');return {bytes:r.bytes,rev:''};}},
 google_drive:{source:'google_drive',title:'Google Drive',most:5*1024*1024,
  async put(net,token,name,bytes,type,remote){
   const boundary='adp'+Math.random().toString(36).slice(2)+Date.now().toString(36),meta=remote?{}:{name};
   const head=new TextEncoder().encode('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: '+type+'\r\n\r\n'),tail=new TextEncoder().encode('\r\n--'+boundary+'--');
   const body=new Uint8Array(head.length+bytes.length+tail.length);body.set(head,0);body.set(bytes,head.length);body.set(tail,head.length+bytes.length);
   const q='?uploadType=multipart&fields=id,webViewLink,headRevisionId';
   const r=await net('https://www.googleapis.com/upload/drive/v3/files'+(remote?'/'+encodeURIComponent(remote):'')+q,{method:remote?'PATCH':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'multipart/related; boundary='+boundary},body});
   if(r.status!==200)throw refused('Google Drive',r.status,r.bytes,'sending files');const m=json(r.bytes);if(typeof m.id!=='string')throw new Error('Google Drive took the file and did not say which it is.');
   return {id:m.id,rev:String(m.headRevisionId||''),url:typeof m.webViewLink==='string'&&/^https:\/\//.test(m.webViewLink)?m.webViewLink:'https://drive.google.com/file/d/'+encodeURIComponent(m.id)+'/view'};},
  async get(net,token,remote){
   const r=await net('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(remote)+'?alt=media',{method:'GET',headers:{Authorization:'Bearer '+token}});
   if(r.status!==200)throw refused('Google Drive',r.status,r.bytes,'reading the file back');return {bytes:r.bytes,rev:''};}},
};
// The platform's own request: under its own name. A redirect is not followed: it is handed back, and the drive's code
// decides whether to ask there — without the token.
let net:Net=async(url,o)=>{const {AGENT}=await import('./sources');
 const r=await fetch(url,{method:o.method,headers:{...o.headers,'User-Agent':AGENT},body:o.body as never,redirect:'manual',signal:AbortSignal.timeout(180_000)});
 const headers:Record<string,string>={};r.headers.forEach((v,k)=>{headers[k.toLowerCase()]=v;});return {status:r.status,headers,bytes:new Uint8Array(await r.arrayBuffer())};};
export const driveNet=():Net=>net;export const useDriveNet=(n:Net):void=>{net=n;};
// Which drives the operator lets files be sent to: PLATFORM_DRIVES_OUT, a list of their names; none unless said.
export const drivesAllowed=():string[]=>String(process.env.PLATFORM_DRIVES_OUT||'').split(/[\s,]+/).map(s=>s.trim().toLowerCase()).filter(s=>DRIVES[s]);
export const typeOf=(name:string):string=>({docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',pdf:'application/pdf',csv:'text/csv',txt:'text/plain',md:'text/markdown',json:'application/json',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'} as Record<string,string>)[(name.match(/\.([A-Za-z0-9]{1,8})$/)?.[1]||'').toLowerCase()]||'application/octet-stream';
