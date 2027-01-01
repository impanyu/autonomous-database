import type {SourceSpec,FieldSpec,ParamSpec} from '../spec';
// A user's own cloud storage, studied 2026-12-19 from the documentation only (no account: the live check has never
// run). Per-user sources connected by signing in there: the platform's operator registers it at the publisher once
// (an "app" at Dropbox, an OAuth client at Google, with <PLATFORM_URL>/connect/back as the redirect address) and
// sets the two names below where the platform is started; each user then signs in to their own account.
const count=(what:string):ParamSpec=>({type:'integer',means:'How many '+what+' (default 1000, up to 50,000).'});
const sheet:ParamSpec={type:'string',means:'For a workbook: the sheet to read (default the first).',example:'2026'};
const rowsOf:FieldSpec[]=[{name:'(the file\'s own columns)',means:'One row per data row of the file, under the names of its header row; a JSON file gives its objects\' keys'}];
const tablePitfalls=['Files over 25 MB are refused: this reads a table into rows, it does not move large files.','Old Excel (.xls) files are not read; a .zip must hold one data file.','The header is the first non-empty row: a sheet with titles above its header reads wrongly.'];
const terms=(who:string,agreement:string)=>({licence:'The user\'s own files, under '+agreement,use:'The files belong to the account holder who connected them; what is read from them is theirs alone to see among the platform\'s users. The platform asks for permission to read, and to write the files its user sends there from the platform (file.send) so that they can be worked on in the drive\'s own editor and fetched back; it writes nothing else there. '+who+' may withdraw the platform\'s access at any time in their account, and connection.disconnect forgets the token here.'});

export const dropboxSpec:SourceSpec={
 id:'dropbox',name:'Dropbox',publisher:'Dropbox, Inc.',firstHand:true,
 homepage:'https://www.dropbox.com',docs:'https://www.dropbox.com/developers/documentation/http/documentation',base:'https://api.dropboxapi.com',
 terms:terms('The user','the Dropbox Terms of Service and the Dropbox Developer Terms'),
 access:{auth:'key',keyEnv:'DROPBOX_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://www.dropbox.com/oauth2/authorize',token:'https://api.dropboxapi.com/oauth2/token',scopes:['files.metadata.read','files.content.read'],writeScopes:['files.content.write'],clientIdEnv:'DROPBOX_CLIENT_ID',clientSecretEnv:'DROPBOX_CLIENT_SECRET',extra:{token_access_type:'offline'}},
  rateLimit:'Dropbox rations per user and app and answers HTTP 429 with Retry-After when asked too fast.',
  notes:'Connected by signing in (connection.begin). The operator first creates an app at dropbox.com/developers/apps with the scopes files.metadata.read, files.content.read and files.content.write and the redirect address <PLATFORM_URL>/connect/back, and sets DROPBOX_CLIENT_ID (the app key) and DROPBOX_CLIENT_SECRET where the platform is started. Access tokens last four hours and are renewed by the platform.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'One Dropbox account (the one that signed in): the files and folders it holds, and the rows of any data file in it.',
 operations:{
  files:{means:'The files and folders of a folder — by default the top folder — or, with recursive, everything beneath it.',
   params:{folder:{type:'string',means:'The folder, as a path from the top. Default: the top folder.',example:'/Reports/2026'},recursive:{type:'boolean',means:'true: everything beneath it too, however deep.'},count:count('entries')},
   returns:{shape:'records',paging:'up to 2,000 a request; the next page is files/list_folder/continue with the cursor while has_more is true',fields:[{name:'id',means:'Dropbox\'s id of the entry ("id:…"): stays the same when it is renamed or moved',type:'id'},{name:'kind',means:'file or folder',type:'string'},{name:'name',means:'Its name, with extension',type:'string'},
    {name:'path',means:'Where it is, from the top, as the user sees it',type:'string'},{name:'size',means:'Size of a file',unit:'bytes',type:'number'},{name:'modified',means:'When Dropbox last received a change to the file',unit:'ISO 8601, UTC',type:'date'},
    {name:'client_modified',means:'When the file was last changed on the user\'s device, as the device said',unit:'ISO 8601, UTC',type:'date'},{name:'content_hash',means:'Dropbox\'s hash of the content: the same content has the same hash',type:'string'},{name:'rev',means:'The file\'s revision',type:'string'},{name:'downloadable',means:'false for files that can only be exported (Paper documents)'}]},
   examples:[{args:{},finds:'What is in the top folder.'},{args:{folder:'/Reports',recursive:true,count:5000},finds:'Every file and folder under /Reports.'}],
   pitfalls:['Order is Dropbox\'s own, not by name or date: sort after reading.','Folders have no size or dates.','Paths are case-insensitive; path shows the casing the user gave.']},
  table:{means:'One data file (CSV, TSV, JSON, Excel .xlsx, or a .zip holding one) read into rows.',
   params:{path:{type:'string',means:'The file: its path from the top, or its id from files.',example:'/Reports/sales.csv',required:true},sheet,count:count('rows')},
   returns:{shape:'table',fields:rowsOf,limits:'Files up to 25 MB; up to 50,000 rows a call.'},
   examples:[{args:{path:'/Reports/sales.csv'},finds:'The first 1,000 rows of that file.'},{args:{path:'/Budget.xlsx',sheet:'2026',count:5000},finds:'The rows of the sheet "2026" of that workbook.'}],
   pitfalls:tablePitfalls},
 },
 check:{operation:'files',args:{count:1},expect:{minRows:1,fields:['id','name']}},
};

export const googleDriveSpec:SourceSpec={
 id:'google_drive',name:'Google Drive',publisher:'Google LLC',firstHand:true,
 homepage:'https://drive.google.com',docs:'https://developers.google.com/drive/api/reference/rest/v3',base:'https://www.googleapis.com',
 terms:terms('The user','the Google Terms of Service and the Google APIs Terms of Service (with its User Data Policy)'),
 access:{auth:'key',keyEnv:'GOOGLE_DRIVE_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scopes:['https://www.googleapis.com/auth/drive.readonly'],writeScopes:['https://www.googleapis.com/auth/drive.file'],clientIdEnv:'GOOGLE_DRIVE_CLIENT_ID',clientSecretEnv:'GOOGLE_DRIVE_CLIENT_SECRET',extra:{access_type:'offline',prompt:'consent'}},
  rateLimit:'12,000 requests a minute per project and per user by default; over it Google answers HTTP 403 or 429.',
  notes:'Connected by signing in (connection.begin). The operator first creates an OAuth client (type "Web application") in a Google Cloud project with the Drive API enabled and the redirect address <PLATFORM_URL>/connect/back, and sets GOOGLE_DRIVE_CLIENT_ID and GOOGLE_DRIVE_CLIENT_SECRET where the platform is started. drive.readonly is a restricted scope: beyond 100 users, or outside testing, Google asks the operator to have the app verified. Access tokens last an hour and are renewed by the platform.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'One Google account (the one that signed in): the files it owns or was given, shared drives included, and the rows of any data file or Google Sheet among them.',
 operations:{
  files:{means:'The files and folders the account can see, most recently changed first; those in the bin are left out.',
   params:{folder:{type:'string',means:'Only what is directly in this folder: its id, from files; "root" is My Drive.',example:'root'},name:{type:'string',means:'Only those whose name contains these words.',example:'budget'},count:count('entries')},
   returns:{shape:'records',paging:'up to 1,000 a request (pageSize); the next page is pageToken=<nextPageToken>',fields:[{name:'id',means:'The file\'s id: what table and folder take',type:'id'},{name:'kind',means:'file or folder',type:'string'},{name:'name',means:'Its name',type:'string'},
    {name:'mime_type',means:'What it is: text/csv, application/vnd.google-apps.spreadsheet (a Google Sheet), application/vnd.google-apps.folder…',type:'string'},{name:'size',means:'Size; empty for folders and for Google\'s own documents',unit:'bytes',type:'number'},
    {name:'modified',means:'When it was last changed by anyone',unit:'ISO 8601, UTC',type:'date'},{name:'created',means:'When it was created',unit:'ISO 8601, UTC',type:'date'},{name:'folder_id',means:'The folder it is in',type:'id'},{name:'owner',means:'Email of its owner (none in a shared drive)',type:'string'},
    {name:'shared',means:'true when it is shared with anyone'},{name:'md5',means:'MD5 of the content, for files that have bytes',type:'string'},{name:'link',means:'Where it opens in a browser',type:'url'}]},
   examples:[{args:{folder:'root'},finds:'What is directly in My Drive.'},{args:{name:'budget',count:50},finds:'The 50 most recently changed files with "budget" in their name.'}],
   pitfalls:['A file is found by id, not by path: walk folders with folder, or search by name.','Without folder the list is everything the account can see, files shared with it included.','Names are not unique, even within one folder.']},
  table:{means:'One data file (CSV, TSV, JSON, Excel .xlsx) or one Google Sheet read into rows.',
   params:{id:{type:'string',means:'The file\'s id, from files.',example:'1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',required:true},sheet,count:count('rows')},
   returns:{shape:'table',fields:rowsOf,limits:'Files up to 25 MB (a Google Sheet up to 10 MB as exported); up to 50,000 rows a call.'},
   examples:[{args:{id:'1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'},finds:'The first 1,000 rows of that sheet\'s first tab.'},{args:{id:'1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',sheet:'Class Data',count:5000},finds:'The rows of the tab "Class Data".'}],
   pitfalls:[...tablePitfalls,'A Google Sheet is read as Google exports it: values as shown, formulas as their results.','Google Docs, Slides and Forms have no rows and are refused.']},
 },
 check:{operation:'files',args:{count:1},expect:{minRows:1,fields:['id','name']}},
};

// OneDrive through Microsoft Graph, studied 2026-12-31 from the documentation only (learn.microsoft.com/graph/api:
// driveitem-list-children, driveitem-get, driveitem-put-content, driveitem-get-content, resources/driveitem; and the
// identity platform's authorization code flow) — no account: the live check has never run.
export const onedriveSpec:SourceSpec={
 id:'onedrive',name:'OneDrive',publisher:'Microsoft Corporation',firstHand:true,
 homepage:'https://onedrive.live.com',docs:'https://learn.microsoft.com/en-us/graph/api/resources/onedrive',base:'https://graph.microsoft.com',
 terms:terms('The user','the Microsoft Services Agreement and the Microsoft APIs Terms of Use'),
 access:{auth:'key',keyEnv:'ONEDRIVE_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',token:'https://login.microsoftonline.com/common/oauth2/v2.0/token',scopes:['Files.Read','offline_access'],writeScopes:['Files.ReadWrite'],clientIdEnv:'ONEDRIVE_CLIENT_ID',clientSecretEnv:'ONEDRIVE_CLIENT_SECRET',extra:{response_mode:'query'}},
  rateLimit:'Microsoft Graph answers HTTP 429 with Retry-After (seconds) when asked too fast.',
  notes:'Connected by signing in (connection.begin). The operator first registers an application in Microsoft Entra (accounts in any organisation and personal Microsoft accounts) with the delegated permissions Files.Read, Files.ReadWrite and offline_access and the redirect address <PLATFORM_URL>/connect/back (type "Web"), creates a client secret, and sets ONEDRIVE_CLIENT_ID and ONEDRIVE_CLIENT_SECRET where the platform is started. Not verified against a live account.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'One Microsoft account (the one that signed in): the files and folders of its OneDrive, and the rows of any data file in it.',
 operations:{
  files:{means:'The files and folders directly in a folder — by default the top folder.',
   params:{folder:{type:'string',means:'The folder: its id, from files. Default: the top folder.',example:'01BYE5RZ6QN3ZWBTUFOFD3GSPGOHDJD36K'},count:count('entries')},
   returns:{shape:'records',paging:'200 a page by default ($top sets it); the next page is the address in @odata.nextLink',fields:[{name:'id',means:'The item\'s id: what table and folder take',type:'id'},{name:'kind',means:'file or folder',type:'string'},{name:'name',means:'Its name, with extension',type:'string'},
    {name:'size',means:'Size',unit:'bytes',type:'number'},{name:'modified',means:'When it was last changed',unit:'ISO 8601, UTC',type:'date'},{name:'created',means:'When it was created',unit:'ISO 8601, UTC',type:'date'},{name:'mime_type',means:'What kind of file it is, as OneDrive says',type:'string'},
    {name:'children',means:'For a folder: how many items are directly in it',type:'number'},{name:'folder_id',means:'The folder it is in',type:'id'},{name:'modified_by',means:'Name of who last changed it',type:'string'},{name:'link',means:'Where it opens in a browser',type:'url'}]},
   examples:[{args:{},finds:'What is in the top folder.'},{args:{folder:'01BYE5RZ6QN3ZWBTUFOFD3GSPGOHDJD36K',count:500},finds:'Up to 500 items of that folder.'}],
   pitfalls:['Only what is directly in the folder is listed: walk folders with folder.','A folder\'s size is the total of what is in it.']},
  table:{means:'One data file (CSV, TSV, JSON, Excel .xlsx, or a .zip holding one) read into rows.',
   params:{id:{type:'string',means:'The file\'s id, from files.',example:'01BYE5RZ6QN3ZWBTUFOFD3GSPGOHDJD36K',required:true},sheet,count:count('rows')},
   returns:{shape:'table',fields:rowsOf,limits:'Files up to 25 MB; up to 50,000 rows a call.'},
   examples:[{args:{id:'01BYE5RZ6QN3ZWBTUFOFD3GSPGOHDJD36K'},finds:'The first 1,000 rows of that file.'}],
   pitfalls:[...tablePitfalls,'A workbook is read as it was last saved: formulas as their stored results.']},
 },
 check:{operation:'files',args:{count:1},expect:{minRows:1,fields:['id','name']}},
};

const boxFields:FieldSpec[]=[{name:'id',means:'The item\'s id: what table and folder take',type:'id'},{name:'kind',means:'file, folder or link (a bookmark to a web address)',type:'string'},{name:'name',means:'Its name, with extension',type:'string'},
 {name:'size',means:'Size; a folder\'s is the total of what is in it',unit:'bytes',type:'number'},{name:'modified',means:'When it was last changed',unit:'ISO 8601, with offset',type:'date'},{name:'created',means:'When it was created',unit:'ISO 8601, with offset',type:'date'},
 {name:'folder_id',means:'The folder it is in (0 is the top folder)',type:'id'},{name:'folder',means:'That folder\'s name',type:'string'},{name:'modified_by',means:'Name of who last changed it',type:'string'},{name:'link',means:'Where it opens in a browser',type:'url'}];
export const boxSpec:SourceSpec={
 id:'box',name:'Box',publisher:'Box, Inc.',firstHand:true,
 homepage:'https://www.box.com',docs:'https://developer.box.com/reference/',base:'https://api.box.com',
 terms:{licence:'The user\'s own files, under the Box Terms of Service and the Box Developer Agreement',use:'The files belong to the account holder who connected them; what is read from them is theirs alone to see among the platform\'s users. The platform asks for permission to read only and writes nothing there. The user may withdraw the platform\'s access at any time in their account, and connection.disconnect forgets the token here.'},
 access:{auth:'key',keyEnv:'BOX_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://account.box.com/api/oauth2/authorize',token:'https://api.box.com/oauth2/token',scopes:['root_readonly'],clientIdEnv:'BOX_CLIENT_ID',clientSecretEnv:'BOX_CLIENT_SECRET'},
  rateLimit:'1,000 requests a minute per user; searches 6 a second and 60 a minute per user. Over it Box answers HTTP 429 with retry-after (seconds).',
  notes:'Connected by signing in (connection.begin). The operator first creates a Custom App with "User Authentication (OAuth 2.0)" in the Box Developer Console with the scope "Read all files and folders stored in Box" and the redirect address <PLATFORM_URL>/connect/back, and sets BOX_CLIENT_ID and BOX_CLIENT_SECRET where the platform is started. Not verified against a live account.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'One Box account (the one that signed in): the files and folders it may see, and the rows of any data file among them.',
 operations:{
  files:{means:'The files and folders directly in a folder — by default the top folder.',
   params:{folder:{type:'string',means:'The folder: its id, from files. Default: the top folder (0).',example:'12345678'},count:count('entries')},
   returns:{shape:'records',paging:'up to 1,000 a request (limit); the next page is marker=<next_marker> with usemarker=true',fields:boxFields},
   examples:[{args:{},finds:'What is in the top folder.'},{args:{folder:'12345678',count:500},finds:'Up to 500 items of that folder.'}],
   pitfalls:['Only what is directly in the folder is listed: walk folders with folder, or use find.']},
  find:{means:'The files and folders whose name, description or content holds some words.',
   params:{words:{type:'string',means:'The words to find.',example:'budget 2026',required:true},kind:{type:'string',means:'Only "file" or only "folder".',example:'file'},count:{type:'integer',means:'How many entries (default 100, up to 2,000).'}},
   returns:{shape:'records',paging:'up to 200 a request (limit); the next page is offset; an offset over 10,000 is refused',fields:boxFields},
   examples:[{args:{words:'budget 2026'},finds:'The 100 best matches for those words.'},{args:{words:'invoice',kind:'file',count:500},finds:'Up to 500 files matching "invoice".'}],
   pitfalls:['Order is by relevance, as Box judges it.','A file just added may take a while to be found.']},
  table:{means:'One data file (CSV, TSV, JSON, Excel .xlsx, or a .zip holding one) read into rows.',
   params:{id:{type:'string',means:'The file\'s id, from files or find.',example:'987654321',required:true},sheet,count:count('rows')},
   returns:{shape:'table',fields:rowsOf,limits:'Files up to 25 MB; up to 50,000 rows a call.'},
   examples:[{args:{id:'987654321'},finds:'The first 1,000 rows of that file.'}],
   pitfalls:tablePitfalls},
 },
 check:{operation:'files',args:{count:1},expect:{minRows:1,fields:['id','name']}},
};
