import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
import {door} from '../door';
import {tableFromBytes} from '../dump';
// A user's own cloud storage: Dropbox and Google Drive, studied 2026-12-19 from the documentation only
// (dropbox.com/developers/documentation/http/documentation; developers.google.com/drive/api/reference/rest/v3 —
// no account: never asked live). The user signs in there (OAuth 2) and the platform is handed a token that reads.
// Both offer the same two operations: `files` lists what is in the account, `table` reads one data file (CSV, TSV,
// JSON, Excel .xlsx, a Google Sheet) into rows, which a feed takes into a class like any other rows.
type Obj=Record<string,any>;
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const MAX_MB=25;
const count=(what:string,max:number)=>opt(int('How many '+what+' (default 1000, up to '+max.toLocaleString('en')+').',1,max));
const sheet=opt(str('For a workbook: the sheet to read (default the first).',120));
const bytesOf=async(c:ToolCtx,url:string,headers:Record<string,string>,size:unknown,name:string):Promise<Uint8Array>=>{
 if(Number(size)>MAX_MB*1024*1024)throw Error('"'+name+'" is larger than '+MAX_MB+' MB; a file that large is not read into rows.');
 if(!c.http.raw)throw Error('Files are read through the platform.');
 return (await c.http.raw(url,{headers,noCache:true,timeoutMs:120_000})).bytes;};

// ── Dropbox: every call is a POST with a JSON body to api.dropboxapi.com/2/…; a folder is listed in pages by cursor ──
export const dropbox:ProviderDef=(()=>{
const KEY='DROPBOX_ACCESS_TOKEN',API='https://api.dropboxapi.com/2/';
const rpc=async(c:ToolCtx,path:string,body:Obj):Promise<Obj>=>{
 const key=c.env(KEY);if(!key)throw Error('Dropbox is asked with a user\'s own account: ask through a connection (connection.begin({source: "dropbox"}) gives the address where its user signs in).');
 const d=door();if(!d)throw Error('Dropbox is asked through the platform.');
 return d.post(API+path,body,{headers:{Authorization:'Bearer '+key,'content-type':'application/json'}}).catch((e:unknown)=>{
  if(e instanceof PublicHttpError&&e.status===401)throw Error('Dropbox did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
  if(e instanceof PublicHttpError&&e.status===409)throw Error('Dropbox found nothing to read there (HTTP 409): the path is wrong, or it is not a '+(path.includes('list_folder')?'folder':'file')+'. '+e.message);
  throw e;});};
// "" is the root; every other path starts with "/" and does not end with one. An id ("id:…") names a file whatever its path.
const at=(p:unknown):string=>{const s=String(p??'').trim();if(!s||s==='/')return '';if(/^(id|rev):/.test(s))return s;return ('/'+s.replace(/^\/+/,'')).replace(/\/+$/,'');};
return {id:'dropbox',name:'Dropbox',description:'A user\'s own Dropbox: the files in it, and a data file read into rows.',tools:[
 tool('files','The files and folders of a folder (default the whole account\'s top folder).',
  {folder:opt(str('The folder, as a path from the top: "/Reports/2026". Default: the top folder.',1000)),recursive:opt(bool('true: everything beneath it too, however deep.')),count:count('entries',50000)},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];
   let r=await rpc(c,'files/list_folder',{path:at(a.folder),recursive:a.recursive===true,limit:Math.min(2000,want),include_deleted:false});
   for(;;){rows.push(...(r.entries||[]));if(!r.has_more||rows.length>=want||!r.cursor)break;r=await rpc(c,'files/list_folder/continue',{cursor:r.cursor});}
   return {title:'Dropbox files',source:'Dropbox API v2 (the connected account)',rows:rows.slice(0,want).map(x=>({id:x.id??null,kind:x['.tag']??null,name:x.name??null,path:x.path_display??null,size:typeof x.size==='number'?x.size:null,
    modified:x.server_modified??null,client_modified:x.client_modified??null,content_hash:x.content_hash??null,rev:x.rev??null,downloadable:x.is_downloadable??null}))};}),
 tool('table','One data file (CSV, TSV, JSON, Excel .xlsx, or a .zip holding one) read into rows: its columns are the file\'s own.',
  {path:str('The file, as a path from the top ("/Reports/sales.csv") or its id ("id:…") from files.',1000),sheet,count:count('rows',50000)},
  async(a,c)=>{const p=at(a.path);if(!p)throw Error('path names a file, e.g. "/Reports/sales.csv".');
   const r=await rpc(c,'files/get_temporary_link',{path:p});const m=r.metadata||{};
   if(typeof r.link!=='string'||!r.link.startsWith('https://'))throw Error('Dropbox gave no address to read the file from.');
   const rows=await tableFromBytes(await bytesOf(c,r.link,{},m.size,String(m.name||p)),{name:String(m.name||p),sheet:a.sheet});
   return {title:String(m.name||p),source:'Dropbox API v2 (the connected account): '+(m.path_display||p)+(m.server_modified?', as of '+m.server_modified:''),rows:rows.slice(0,a.count||1000)};}),
]};
})();

// ── Google Drive: GET www.googleapis.com/drive/v3/files, in pages by nextPageToken; a file is found by id, not by path ──
export const googleDrive:ProviderDef=(()=>{
const KEY='GOOGLE_DRIVE_ACCESS_TOKEN',API='https://www.googleapis.com/drive/v3/files';
const FOLDER='application/vnd.google-apps.folder',SHEET='application/vnd.google-apps.spreadsheet',XLSX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ID=/^[A-Za-z0-9_-]{10,200}$/;
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Google Drive is asked with a user\'s own account: ask through a connection (connection.begin({source: "google_drive"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(what:string)=>(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Google did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===404)throw Error('Google Drive has no '+what+' with that id that this account may read (HTTP 404).');
 throw e;};
const quoted=(s:string)=>"'"+s.replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'";
return {id:'google_drive',name:'Google Drive',description:'A user\'s own Google Drive: the files in it, and a data file or a Google Sheet read into rows.',tools:[
 tool('files','The files and folders the account can see, most recently changed first; those in the bin are left out.',
  {folder:opt(str('Only what is directly in this folder (its id, from files; "root" is My Drive).',200,/^(root|[A-Za-z0-9_-]{10,200})$/)),name:opt(str('Only those whose name contains these words.',200)),count:count('entries',50000)},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];const q=['trashed = false',...(a.folder?[quoted(a.folder)+' in parents']:[]),...(a.name?['name contains '+quoted(a.name)]:[])].join(' and ');let page='';
   for(;;){const p=new URLSearchParams({q,pageSize:String(Math.min(1000,want-rows.length)),orderBy:'modifiedTime desc',supportsAllDrives:'true',includeItemsFromAllDrives:'true',
     fields:'nextPageToken,files(id,name,mimeType,size,modifiedTime,createdTime,parents,webViewLink,md5Checksum,owners(emailAddress),shared)'});if(page)p.set('pageToken',page);
    const r=await c.http.json(API+'?'+p,{headers:auth(c),noCache:true}).catch(refused('folder')) as Obj;rows.push(...(r?.files||[]));
    if(!r?.nextPageToken||rows.length>=want||!(r.files||[]).length)break;page=String(r.nextPageToken);}
   return {title:'Google Drive files',source:'Google Drive API v3 (the connected account)',rows:rows.slice(0,want).map(x=>({id:x.id??null,kind:x.mimeType===FOLDER?'folder':'file',name:x.name??null,mime_type:x.mimeType??null,
    size:x.size!==undefined&&x.size!==null?Number(x.size):null,modified:x.modifiedTime??null,created:x.createdTime??null,folder_id:x.parents?.[0]??null,owner:x.owners?.[0]?.emailAddress??null,shared:x.shared??null,md5:x.md5Checksum??null,link:x.webViewLink??null}))};}),
 tool('table','One data file (CSV, TSV, JSON, Excel .xlsx) or one Google Sheet read into rows: its columns are the file\'s own.',
  {id:str('The file\'s id, from files.',200,ID),sheet,count:count('rows',50000)},
  async(a,c)=>{const one=API+'/'+encodeURIComponent(a.id);
   const m=await c.http.json(one+'?'+new URLSearchParams({fields:'id,name,mimeType,size,modifiedTime',supportsAllDrives:'true'}),{headers:auth(c),noCache:true}).catch(refused('file')) as Obj;
   const mime=String(m?.mimeType||''),isSheet=mime===SHEET;
   if(mime===FOLDER)throw Error('"'+m.name+'" is a folder: files({folder: "'+a.id+'"}) lists it.');
   if(!isSheet&&mime.startsWith('application/vnd.google-apps.'))throw Error('"'+m.name+'" is a Google '+mime.split('.').pop()+', which has no rows to read; a Google Sheet or a data file does.');
   // a Google Sheet has no bytes of its own: it is exported as a workbook (Google exports up to 10 MB)
   const url=isSheet?one+'/export?'+new URLSearchParams({mimeType:XLSX}):one+'?'+new URLSearchParams({alt:'media',supportsAllDrives:'true'});
   const name=String(m.name||a.id)+(isSheet?'.xlsx':'');
   const bytes=await bytesOf(c,url,auth(c),m.size,name).catch(refused('file'));
   return {title:String(m.name||a.id),source:'Google Drive API v3 (the connected account): file '+a.id+(m.modifiedTime?', as of '+m.modifiedTime:''),rows:(await tableFromBytes(bytes,{name,sheet:a.sheet})).slice(0,a.count||1000)};}),
]};
})();

// ── OneDrive: Microsoft Graph, GET graph.microsoft.com/v1.0/me/drive/…; a folder is listed in pages by @odata.nextLink;
//    a file's bytes are read from the short-lived address Graph gives for it, which needs no token ──
export const onedrive:ProviderDef=(()=>{
const KEY='ONEDRIVE_ACCESS_TOKEN',API='https://graph.microsoft.com/v1.0/me/drive/';
const ID=/^[A-Za-z0-9!_-]{5,200}$/;
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('OneDrive is asked with a user\'s own account: ask through a connection (connection.begin({source: "onedrive"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(what:string)=>(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Microsoft did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===404)throw Error('OneDrive has no '+what+' with that id that this account may read (HTTP 404).');
 throw e;};
return {id:'onedrive',name:'OneDrive',description:'A user\'s own OneDrive: the files in it, and a data file read into rows.',tools:[
 tool('files','The files and folders directly in a folder (default the top folder).',
  {folder:opt(str('The folder: its id, from files. Default: the top folder.',200,ID)),count:count('entries',50000)},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];let url=API+(a.folder?'items/'+encodeURIComponent(a.folder):'root')+'/children?$top='+Math.min(200,want);
   for(;;){const r=await c.http.json(url,{headers:auth(c),noCache:true}).catch(refused('folder')) as Obj;rows.push(...(r?.value||[]));const next=r?.['@odata.nextLink'];
    // the next page is asked only where the first was: the token goes nowhere else
    if(typeof next!=='string'||!next.startsWith('https://graph.microsoft.com/')||rows.length>=want||!(r.value||[]).length)break;url=next;}
   return {title:'OneDrive files',source:'Microsoft Graph v1.0 (the connected account)',rows:rows.slice(0,want).map(x=>({id:x.id??null,kind:x.folder?'folder':'file',name:x.name??null,size:typeof x.size==='number'?x.size:null,
    modified:x.lastModifiedDateTime??null,created:x.createdDateTime??null,mime_type:x.file?.mimeType??null,children:typeof x.folder?.childCount==='number'?x.folder.childCount:null,folder_id:x.parentReference?.id??null,modified_by:x.lastModifiedBy?.user?.displayName??null,link:x.webUrl??null}))};}),
 tool('table','One data file (CSV, TSV, JSON, Excel .xlsx, or a .zip holding one) read into rows: its columns are the file\'s own.',
  {id:str('The file\'s id, from files.',200,ID),sheet,count:count('rows',50000)},
  async(a,c)=>{const m=await c.http.json(API+'items/'+encodeURIComponent(a.id),{headers:auth(c),noCache:true}).catch(refused('file')) as Obj;const name=String(m?.name||a.id);
   if(m?.folder)throw Error('"'+name+'" is a folder: files({folder: "'+a.id+'"}) lists it.');
   const link=m?.['@microsoft.graph.downloadUrl'];if(typeof link!=='string'||!link.startsWith('https://'))throw Error('OneDrive gave no address to read "'+name+'" from.');
   const rows=await tableFromBytes(await bytesOf(c,link,{},m.size,name),{name,sheet:a.sheet});
   return {title:name,source:'Microsoft Graph v1.0 (the connected account): item '+a.id+(m.lastModifiedDateTime?', as of '+m.lastModifiedDateTime:''),rows:rows.slice(0,a.count||1000)};}),
]};
})();

// ── Box: GET api.box.com/2.0/…, studied 2026-12-31 from developer.box.com/reference (no account: never asked live).
//    A folder is listed in pages by marker; a search in pages by offset; a file's bytes come by a redirection to
//    dl.boxcloud.com, which the platform's door follows without the token (another origin). Read on the pages: the two
//    addresses, limit ≤1000 (folder) and ≤200 (search), usemarker/next_marker, the top folder's id 0, the scopes, the
//    429 with retry-after. Not read on the pages: that size, modified_at, created_at, parent and modified_by are
//    given when named in `fields`; whether the redirection's address needs the token ──
export const box:ProviderDef=(()=>{
const KEY='BOX_ACCESS_TOKEN',API='https://api.box.com/2.0/',FIELDS='type,id,name,size,modified_at,created_at,parent,modified_by';
const ID=/^[0-9]{1,30}$/;
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Box is asked with a user\'s own account: ask through a connection (connection.begin({source: "box"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(what:string)=>(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Box did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===404)throw Error('Box has no '+what+' with that id that this account may read (HTTP 404).');
 throw e;};
const told=(x:Obj):Obj=>({id:x.id??null,kind:x.type==='folder'?'folder':x.type==='web_link'?'link':'file',name:x.name??null,size:typeof x.size==='number'?x.size:null,modified:x.modified_at??null,created:x.created_at??null,
 folder_id:x.parent?.id??null,folder:x.parent?.name??null,modified_by:x.modified_by?.name??null,link:x.id&&x.type!=='web_link'?'https://app.box.com/'+(x.type==='folder'?'folder':'file')+'/'+x.id:null});
return {id:'box',name:'Box',description:'A user\'s own Box: the files in it, found by words, and a data file read into rows.',tools:[
 tool('files','The files and folders directly in a folder (default the top folder).',
  {folder:opt(str('The folder: its id, from files. Default: the top folder (0).',30,ID)),count:count('entries',50000)},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];let marker='';
   for(;;){const r=await c.http.json(API+'folders/'+(a.folder||'0')+'/items?usemarker=true&limit='+Math.min(1000,want)+'&fields='+FIELDS+(marker?'&marker='+encodeURIComponent(marker):''),{headers:auth(c),noCache:true}).catch(refused('folder')) as Obj;
    rows.push(...(r?.entries||[]));marker=typeof r?.next_marker==='string'?r.next_marker:'';if(!marker||rows.length>=want||!(r.entries||[]).length)break;}
   return {title:'Box files',source:'Box API 2.0 (the connected account)',rows:rows.slice(0,want).map(told)};}),
 tool('find','The files and folders whose name, description or content holds some words.',
  {words:str('The words to find.',200),kind:opt(str('Only "file" or only "folder".',6,/^(file|folder)$/)),count:count('entries',2000)},
  async(a,c)=>{const want=a.count||100,rows:Obj[]=[];
   for(let offset=0;rows.length<want&&offset<=10000;offset+=200){const r=await c.http.json(API+'search?query='+encodeURIComponent(a.words)+(a.kind?'&type='+a.kind:'')+'&limit=200&offset='+offset+'&fields='+FIELDS,{headers:auth(c),noCache:true}).catch(refused('search')) as Obj;
    const got=r?.entries||[];rows.push(...got);if(got.length<200)break;}
   return {title:'Box: '+a.words,source:'Box API 2.0 search (the connected account)',rows:rows.slice(0,want).map(told)};}),
 tool('table','One data file (CSV, TSV, JSON, Excel .xlsx, or a .zip holding one) read into rows: its columns are the file\'s own.',
  {id:str('The file\'s id, from files or find.',30,ID),sheet,count:count('rows',50000)},
  async(a,c)=>{const m=await c.http.json(API+'files/'+a.id+'?fields=type,id,name,size,modified_at',{headers:auth(c),noCache:true}).catch(refused('file')) as Obj;const name=String(m?.name||a.id);
   const rows=await tableFromBytes(await bytesOf(c,API+'files/'+a.id+'/content',auth(c),m?.size,name),{name,sheet:a.sheet});
   return {title:name,source:'Box API 2.0 (the connected account): file '+a.id+(m?.modified_at?', as of '+m.modified_at:''),rows:rows.slice(0,a.count||1000)};}),
]};
})();
