import {randomBytes} from 'node:crypto';
import type {Db,Row} from './db';import type {Caller} from './layers';import type {Operation} from './application';import {fileStore,maxFileBytes} from './files';import {kindOf as servedAs} from './components';
// Files as each person has them: a root of their own, folders under it, and the ways in beside it. Nothing new is
// kept for this: a file is an object of class "file" (import.ts), and where it sits is said by fields of it —
//   owner    whose it is (left out for what the source layer took: those are the "sources")
//   parent   the folder it is in (a file object with folder: true); left out at the root
//   trashed  when it was put in the bin;   shared  who else reads it (a shared folder shares what is in it)
// A file is its id: renaming and moving change where it is found, not what it is. Every change goes through the
// write every object goes through (objects.ts put), so each leaves a change record with who and why — and the record
// of a file's key is the list of its versions: bytes are kept under their hash and never changed, so an old version
// is still there to be read or brought back.
// Five ways in:  mine · shared (by others, with me) · attached (files that records I may read name in a field —
// worked out when asked, nothing kept) · sources (what the source layer took; for those who read the source layer) · bin.
// A member acts on their own files and reads what is shared with them; an administrator may open anyone's.
export const MAX_DEPTH=12,PAGE_MOST=200,TREE_MOST=2000,MANY=5000;
export const ENTRANCES=['mine','shared','attached','sources','bin'] as const;
const LABEL:Record<string,string>={mine:'My files',shared:'Shared with me',attached:'Attached to records',sources:'Sources',bin:'Bin'};
// What kind of thing a file is, by the ending of its name — one table, for narrowing a search and for the picture
// beside a name. A folder is "folder"; an ending not listed here is "other".
export const FILE_TYPES:Record<string,string[]>={
 table:['csv','tsv','jsonl','ndjson','parquet'],text:['txt','md','markdown','rtf','log','rst','tex','srt','vtt'],
 image:['png','jpg','jpeg','gif','webp','avif','bmp','svg','heic','tif','tiff','ico'],pdf:['pdf'],doc:['doc','docx','odt','pages'],sheet:['xls','xlsx','ods','numbers'],slides:['ppt','pptx','odp','key'],
 audio:['mp3','wav','m4a','ogg','oga','flac','aac'],video:['mp4','m4v','webm','mov','ogv','avi','mkv'],geo:['geojson','kml','kmz','gpx','shp','gpkg','topojson'],model:['glb','gltf','obj','stl','ply','spz','fbx','usdz'],
 archive:['zip','tar','gz','tgz','7z','rar','bz2'],code:['js','ts','py','json','html','htm','css','xml','yaml','yml','sql','sh','java','c','cpp','go','rs','rb','php','toml','ini']};
const TYPE_OF=new Map(Object.entries(FILE_TYPES).flatMap(([t,ends])=>ends.map(e=>[e,t] as [string,string])));
const TYPE_NAMES=[...Object.keys(FILE_TYPES),'other','folder'];
export const typeOf=(name:string,folder=false):string=>folder?'folder':TYPE_OF.get((/\.([A-Za-z0-9]+)$/.exec(name)?.[1]||'').toLowerCase())||'other';

// ───────────── what is asked, read strictly ─────────────
const word=(v:unknown,what:string):string=>{if(v===undefined||v===null||v==='')return '';if(typeof v==='number'&&Number.isFinite(v))return String(v);
 if(typeof v!=='string'||v.length>200)throw new Error(what+' is one word: an id as file.browse gives it.');return v;};
const whole=(v:unknown,what:string,d:number,least:number,most:number):number=>{if(v===undefined||v===null)return d;
 if(typeof v!=='number'||!Number.isInteger(v)||v<least)throw new Error(what+' is a whole number, '+least+' or more.');return Math.min(most,v);};
const among=<T extends string>(v:unknown,all:readonly T[],d:T|'',what:string):T|''=>{if(v===undefined||v===null||v==='')return d;
 if(typeof v!=='string'||!all.includes(v as T))throw new Error(what+' is one of '+all.join(', ')+'.');return v as T;};
const SORTS:Record<string,string>={name:"lower(data->>'name')",changed:'updated_at',size:"(case when jsonb_typeof(data->'size')='number' then (data->>'size')::float8 end)"};
const orderOf=(v:unknown):string=>{const s=among(v,['name','-name','changed','-changed','size','-size'],'name','sort') as string;const down=s.startsWith('-');
 return `${FOLDER} desc, ${SORTS[down?s.slice(1):s]} ${down?'desc nulls last':'asc nulls last'}, id`;};
// The name of a file or a folder, as a person gives it: any letters, no "/" (it is one name, not a path).
function nameOf(v:unknown):string{
 if(typeof v!=='string')throw new Error('name is what the file or folder is called: a text.');
 const n=v.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/[\\/]/g,'_').trim().slice(0,120).trim();
 if(!n||n==='.'||n==='..')throw new Error('Give it a name: up to 120 characters.');return n;
}

// ───────────── who asks ─────────────
const personOf=(c:Caller):string=>c.user||(c.by.startsWith('user:')?c.by.slice(5):'');
const admin=(c:Caller):boolean=>c.writes.includes('work');
// Those who read the source layer (its own people, the data layer, the audit, the administrators): they see the sources.
const wayIn=(c:Caller):boolean=>c.writes.length>0&&c.sees.includes('io_in');
// The platform's hand: a change to a file is the source layer's own write, made for whoever was found to have the right.
const hand=(c:Caller):Caller=>({writes:['io_in'],sees:['io_in','data'],by:c.by,...(c.task?{task:c.task}:{})});
const mayChange=(c:Caller):void=>{if(c.readonly)throw new Error('This key only reads: it changes nothing. Use a key of the same user that is not read-only.');};
const no=(id:string):Error=>new Error('There is no file "'+id.slice(0,120)+'" for you.');
// Whose files are meant: the caller's own, or — for an administrator — those of the person named.
function whose(c:Caller,of:unknown):string{
 const me=personOf(c),o=word(of,'of');
 if(o&&o!==me){if(!admin(c))throw new Error('Only an administrator opens another person\'s files: leave out "of" to open your own.');return o;}
 if(!me)throw new Error('Files of one\'s own belong to a person who signed in. What the source layer took is under at: "sources".');return me;
}

// ───────────── reading ─────────────
type F={id:string;data:Row;version:number;updated_at:unknown;readers?:unknown};
const OWNER="coalesce(data->>'owner','')",PARENT="coalesce(data->>'parent','')",LIVE="data->>'trashed' is null",FOLDER="(coalesce(data->>'folder','false')='true')";
const COLS="id, data - 'words' as data, version, updated_at, readers";
const one=async(db:Db,id:string):Promise<F|null>=>id?(await db.query<F>(`select ${COLS} from objects where kind='file' and id=$1`,[id])).rows[0]||null:null;
const iso=(v:unknown):string=>v instanceof Date?v.toISOString():String(v??'');
const ownerOf=(f:F):string=>String(f.data.owner||''),isFolder=(f:F):boolean=>f.data.folder===true;
// A file as it is told: the same shape wherever it is listed.
export function told(f:F,items?:number):Row{
 const d=f.data,folder=isFolder(f),name=String(d.name||f.id);
 return {id:f.id,name,folder,type:typeOf(name,folder),...(folder?{items:items??0}:{kind:servedAs(name),size:Number(d.size)||0}),changed:iso(f.updated_at),owner:ownerOf(f)||null,parent:d.parent?String(d.parent):null,
  shared:Array.isArray(d.shared)?d.shared.map(String):[],...(d.from?{from:String(d.from)}:{}),...(d.trashed?{trashed:String(d.trashed)}:{}),...(d.note?{note:String(d.note)}:{}),...(d.out&&typeof d.out==='object'?{out:d.out}:{}),...(d.stays===true?{stays:true}:{}),version:f.version};
}
const crumb=(f:F):Row=>({id:f.id,name:String(f.data.name||f.id)});
// The folders above a file, nearest first (never more than the depth a folder may have; a ring ends where it closes).
async function above(db:Db,f:F):Promise<F[]>{
 const up:F[]=[],met=new Set([f.id]);let p=String(f.data.parent||'');
 while(p&&!met.has(p)&&up.length<MAX_DEPTH+2){const x=await one(db,p);if(!x)break;up.push(x);met.add(p);p=String(x.data.parent||'');}
 return up;
}
const sharedWith=(f:F,who:string):boolean=>!!who&&Array.isArray(f.data.shared)&&((f.data.shared as unknown[]).includes(who)||(f.data.shared as unknown[]).includes('members'));
// In a line of a file and the folders above it: the one furthest up that is shared with this person (−1: none).
const topShared=(line:F[],who:string):number=>{let top=-1;line.forEach((x,i)=>{if(sharedWith(x,who))top=i;});return top;};
// Everything shared with a person: what names them (or everyone signed in), and all that is inside such a folder.
const reach=(who:string):string=>`with recursive sh(id) as (select id from objects where kind='file' and (data->'shared' ? ${who} or data->'shared' ? 'members') and ${OWNER}<>${who} and ${LIVE}
  union select o.id from objects o join sh on o.data->>'parent'=sh.id where o.kind='file' and o.data->>'trashed' is null)`;
// What a caller may do with a file: change it (its owner, an administrator), or read it — shared with them, taken in
// by the source layer they read, or named by a record they may read. null: it is not there for them.
type Right={write:boolean;at:'mine'|'shared'|'sources'|'attached';line:F[];top:number};
async function rightTo(db:Db,c:Caller,f:F):Promise<Right|null>{
 const me=personOf(c),owner=ownerOf(f);
 if(owner&&(owner===me||admin(c)))return {write:true,at:'mine',line:[f,...await above(db,f)],top:-1};
 if(!owner&&wayIn(c))return {write:false,at:'sources',line:[f],top:-1};
 if(owner&&me&&!f.data.trashed){const line=[f,...await above(db,f)],top=topShared(line,me);if(top>=0)return {write:false,at:'shared',line,top};}
 if(!f.data.trashed&&(await attachedRows(db,c,{file:f.id,limit:1})).length)return {write:false,at:'attached',line:[f],top:-1};
 return null;
}
async function open(db:Db,c:Caller,id:unknown,forWrite=false):Promise<{f:F;right:Right}>{
 const name=word(id,'id');if(!name)throw new Error('Name the file or folder: {id: "…"} (file.browse({}) lists them).');
 const f=await one(db,name),right=f?await rightTo(db,c,f):null;if(!f||!right)throw no(name);
 if(forWrite){mayChange(c);if(!right.write)throw new Error(right.at==='sources'?'"'+String(f.data.name||f.id)+'" was taken in by the source layer and belongs to no one: it is changed there (file.update, file.delete), not here.':'"'+String(f.data.name||f.id)+'" is not yours to change: you may read it.');}
 return {f,right};
}
// May this caller read this file's bytes (GET /files/<id>)? — beside those who read the class "file" itself.
export async function reads(db:Db,c:Caller,id:string):Promise<boolean>{const f=await one(db,id);return !!f&&!!await rightTo(db,c,f);}
// How many things each of these folders holds (the bin counts what was put there with the folder).
async function itemsIn(db:Db,ids:string[],bin=false):Promise<Map<string,number>>{
 if(!ids.length)return new Map();
 return new Map((await db.query<{p:string;n:number}>(`select data->>'parent' p, count(*)::int n from objects where kind='file' and data->>'parent' = any($1::text[])${bin?'':' and '+LIVE} group by 1`,[ids])).rows.map(r=>[r.p,r.n]));
}
const paged=(rows:Row[],total:number,limit:number,offset:number):Row=>({rows,total,limit,offset,...(offset+rows.length<total?{next:offset+rows.length}:{})});

// What one folder holds — or one of the ways in, at its top: the path that leads here, the folders, then the files.
export async function browse(db:Db,c:Caller,a:{at?:unknown;folder?:unknown;of?:unknown;sort?:unknown;limit?:unknown;offset?:unknown}):Promise<Row>{
 const at=among(a.at,ENTRANCES,'mine','at') as typeof ENTRANCES[number],limit=whole(a.limit,'limit',100,1,PAGE_MOST),offset=whole(a.offset,'offset',0,0,1e9),order=orderOf(a.sort);
 if(at==='attached')return browseAttached(db,c,word(a.folder,'folder'),limit,offset);
 const me=personOf(c),folder=word(a.folder,'folder'),params:unknown[]=[],p=(v:unknown)=>{params.push(v);return '$'+params.length;};
 let conds:string[],pre='',path:Row[]=[],who='',write=false;
 if(at==='sources'){
  if(!wayIn(c))throw new Error('What the source layer took is opened by those who read the source layer: its own people, the data layer, the audit and the administrators.');
  if(folder)throw no(folder);conds=[`${OWNER}=''`,LIVE];
 }else if(at==='shared'){
  who=whose(c,a.of);
  if(folder){const f=await one(db,folder),line=f?[f,...await above(db,f)]:[],top=f&&isFolder(f)&&!f.data.trashed&&ownerOf(f)!==who?topShared(line,who):-1;if(top<0)throw no(folder);
   path=line.slice(0,top+1).reverse().map(crumb);conds=[`${PARENT}=${p(folder)}`,LIVE];}
  else{const w=p(who);pre=reach(w);conds=[`(data->'shared' ? ${w} or data->'shared' ? 'members')`,`${OWNER}<>${w}`,LIVE,`${PARENT} not in (select id from sh)`];}
 }else{
  const f=folder?await one(db,folder):null;if(folder&&(!f||!isFolder(f)||!ownerOf(f)))throw no(folder);
  who=f&&admin(c)&&!word(a.of,'of')?ownerOf(f):whose(c,a.of);if(f&&(ownerOf(f)!==who||(at==='bin')!==!!f.data.trashed))throw no(folder);
  write=!c.readonly;conds=[`${OWNER}=${p(who)}`];
  const up=f?[f,...await above(db,f)]:[];
  if(at==='mine'){conds.push(`${PARENT}=${p(folder)}`,LIVE);path=up.reverse().map(crumb);}
  else{conds.push("data->>'trashed' is not null",folder?`${PARENT}=${p(folder)}`:`not exists (select 1 from objects up where up.kind='file' and up.id=objects.data->>'parent' and up.data->>'trashed' is not null)`);
   const cut=up.findIndex(x=>!x.data.trashed);path=(cut<0?up:up.slice(0,cut)).reverse().map(crumb);}
 }
 const where=`kind='file' and ${conds.join(' and ')}`;
 const total=Number((await db.query<{n:number}>(`${pre} select count(*)::int n from objects where ${where}`,params)).rows[0]?.n||0);
 const rows=(await db.query<F>(`${pre} select ${COLS} from objects where ${where} order by ${order} limit ${limit} offset ${offset}`,params)).rows;
 const items=await itemsIn(db,rows.filter(isFolder).map(r=>r.id),at==='bin');
 return {at,...(who&&who!==me?{of:who}:{}),folder:folder||null,path:[{id:null,name:LABEL[at]},...path],...paged(rows.map(r=>told(r,items.get(r.id))),total,limit,offset),write};
}
// The folders alone, for a tree beside the list: each with the folder it is in (null at the top).
export async function tree(db:Db,c:Caller,a:{at?:unknown;of?:unknown}):Promise<Row>{
 const at=among(a.at,['mine','shared'] as const,'mine','at'),me=personOf(c),who=whose(c,a.of);
 const rows=at==='mine'?(await db.query<F>(`select ${COLS} from objects where kind='file' and ${OWNER}=$1 and ${FOLDER} and ${LIVE} order by lower(data->>'name'), id limit ${TREE_MOST+1}`,[who])).rows
  :(await db.query<F>(`${reach('$1')} select ${COLS} from objects where kind='file' and ${FOLDER} and id in (select id from sh) order by lower(data->>'name'), id limit ${TREE_MOST+1}`,[who])).rows;
 const cut=rows.length>TREE_MOST,kept=rows.slice(0,TREE_MOST),here=new Set(kept.map(r=>r.id));
 return {at,...(who!==me?{of:who}:{}),root:{id:null,name:LABEL[at]},rows:kept.map(r=>({id:r.id,name:String(r.data.name||r.id),parent:r.data.parent&&here.has(String(r.data.parent))?String(r.data.parent):null,shared:Array.isArray(r.data.shared)?r.data.shared.map(String):[]})),total:kept.length,
  ...(cut?{cut:true,note:'More than '+TREE_MOST+' folders: the first '+TREE_MOST+' by name are given; file.browse opens any folder.'}:{})};
}

// ───────────── attached: the files that records name ─────────────
// A record names a file by its id, in a text field (what a page's upload, drawing pad or voice note enter, and what
// the components files, folder, image, document… draw). Which records a caller may read: one who works in a layer,
// those of the classes that layer reaches; a member, the records that name them among their readers.
async function recordClasses(db:Db,c:Caller):Promise<{name:string;title:string}[]>{
 const {allKinds}=await import('./objects');const member=!c.writes.length;
 return (await allKinds(db)).filter(k=>k.origin==='agent'&&!k.table&&!k.layerField&&(member?k.layer==='data'||k.layer==='io_out':c.sees.includes(k.layer))).map(k=>({name:k.name,title:k.title||k.name}));
}
type Held={kind:string;record:string;field:string;file:string};
async function attachedRows(db:Db,c:Caller,o:{kind?:string;record?:string;file?:string;limit?:number}):Promise<Held[]>{
 const member=!c.writes.length,me=personOf(c);if(member&&!me)return [];
 const kinds=(await recordClasses(db,c)).map(k=>k.name).filter(k=>!o.kind||k===o.kind);if(!kinds.length)return [];
 const params:unknown[]=[kinds],p=(v:unknown)=>{params.push(v);return '$'+params.length;};
 return (await db.query<Held>(`select o.kind, o.id as record, e.key as field, f.id as file from objects o cross join lateral jsonb_each(o.data) e
   join objects f on f.kind='file' and jsonb_typeof(e.value)='string' and f.id = e.value#>>'{}'
   where o.kind = any($1::text[])${member?` and o.readers ? ${p(me)}`:''}${o.record?` and o.id = ${p(o.record)}`:''}${o.file?` and f.id = ${p(o.file)}`:''}
   order by o.kind, o.id, e.key limit ${Math.min(MANY,o.limit||MANY)}`,params)).rows;
}
async function browseAttached(db:Db,c:Caller,folder:string,limit:number,offset:number):Promise<Row>{
 const classes=await recordClasses(db,c),top={id:null,name:LABEL.attached},[kind,...rest]=folder.split('/'),record=rest.join('/');
 const cls=classes.find(k=>k.name===kind);if(folder&&!cls)throw no(folder);
 const held=await attachedRows(db,c,{...(cls?{kind:cls.name}:{}),...(record?{record}:{})});
 const page=(rows:Row[],path:Row[]):Row=>({at:'attached',folder:folder||null,path:[top,...path],...paged(rows.slice(offset,offset+limit),rows.length,limit,offset),write:false});
 const group=(key:'kind'|'record',what:'record'|'file'):Map<string,Set<string>>=>{const m=new Map<string,Set<string>>();for(const h of held){if(!m.has(h[key]))m.set(h[key],new Set());m.get(h[key])!.add(h[what]);}return m;};
 if(!cls)return page([...group('kind','record')].map(([k,recs])=>({id:k,name:classes.find(x=>x.name===k)?.title||k,folder:true,type:'folder',items:recs.size,class:k})).sort((x,y)=>String(x.name).localeCompare(String(y.name))),[]);
 const crumbs:Row[]=[{id:cls.name,name:cls.title}];
 if(!record){const recs=[...group('record','file')],ids=recs.map(([r])=>r);
  const names=new Map((await db.query<{id:string;name:string|null}>(`select id, coalesce(nullif(data->>'name',''),nullif(data->>'title','')) as name from objects where kind=$1 and id = any($2::text[])`,[cls.name,ids])).rows.map(r=>[r.id,r.name]));
  return page(recs.map(([r,files])=>({id:cls.name+'/'+r,name:names.get(r)||r,folder:true,type:'folder',items:files.size,class:cls.name,record:r})).sort((x,y)=>String(x.name).localeCompare(String(y.name))),crumbs);}
 if(!held.length)throw no(folder);
 const label=(await db.query<{name:string|null}>(`select coalesce(nullif(data->>'name',''),nullif(data->>'title','')) as name from objects where kind=$1 and id=$2`,[cls.name,record])).rows[0]?.name||record;
 const files=new Map((await db.query<F>(`select ${COLS} from objects where kind='file' and id = any($1::text[])`,[[...new Set(held.map(h=>h.file))]])).rows.map(f=>[f.id,f]));
 const rows=held.filter(h=>files.has(h.file)).map(h=>({...told(files.get(h.file)!),class:cls.name,record,field:h.field}) as Row).sort((x,y)=>String(x.name).toLowerCase().localeCompare(String(y.name).toLowerCase())||String(x.id).localeCompare(String(y.id)));
 return page(rows,[...crumbs,{id:folder,name:label}]);
}

// ───────────── finding ─────────────
const like=(q:string):string=>'%'+q.replace(/[\\%_]/g,ch=>'\\'+ch)+'%';
function between(v:unknown,what:string,read:(x:unknown)=>unknown):{gte?:unknown;lte?:unknown}{
 if(v===undefined||v===null)return {};
 if(typeof v!=='object'||Array.isArray(v)||Object.keys(v as Row).some(k=>k!=='gte'&&k!=='lte'))throw new Error(what+' is {gte: …, lte: …} — either or both.');
 const o=v as Row;return {...(o.gte!==undefined&&o.gte!==null?{gte:read(o.gte)}:{}),...(o.lte!==undefined&&o.lte!==null?{lte:read(o.lte)}:{})};
}
const moment=(v:unknown):string=>{const t=typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?Date.parse(v.length===10?v+'T00:00:00Z':v):Number.NaN;
 if(!Number.isFinite(t))throw new Error('changed is told in dates written year first: {gte: "2026-01-31"} or {lte: "2026-01-31T12:00:00Z"}.');return new Date(t).toISOString();};
const bytesOf=(v:unknown):number=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0)throw new Error('size is told in bytes: {gte: 1000000}.');return v;};
// Files and folders found among what the caller may see — their own, what is shared with them, and the sources for
// those who read the source layer — by the words of the name or of what a file says, narrowed by kind, owner, time, size.
// Each says where it sits (the source layer and the folders down to it), so that it can be gone to.
export async function find(db:Db,c:Caller,a:{q?:unknown;type?:unknown;owner?:unknown;at?:unknown;changed?:unknown;size?:unknown;sort?:unknown;limit?:unknown;offset?:unknown}):Promise<Row>{
 const me=personOf(c),at=among(a.at,['mine','shared','sources'] as const,'','at'),owner=word(a.owner,'owner'),limit=whole(a.limit,'limit',50,1,PAGE_MOST),offset=whole(a.offset,'offset',0,0,1e9),order=orderOf(a.sort);
 if(a.q!==undefined&&a.q!==null&&typeof a.q!=='string')throw new Error('q is the words to look for: a text.');const q=String(a.q||'').trim().slice(0,200);
 const types=a.type===undefined||a.type===null?[]:(Array.isArray(a.type)?a.type:[a.type]);
 for(const t of types)if(typeof t!=='string'||!TYPE_NAMES.includes(t))throw new Error('type names kinds of file: '+TYPE_NAMES.join(', ')+'.');
 const changed=between(a.changed,'changed',moment),size=between(a.size,'size',bytesOf);
 if(at==='sources'&&!wayIn(c))throw new Error('What the source layer took is opened by those who read the source layer: its own people, the data layer, the audit and the administrators.');
 if((at==='mine'||at==='shared')&&!me)whose(c,undefined);
 const params:unknown[]=[me],p=(v:unknown)=>{params.push(v);return '$'+params.length;};
 const seen:string[]=[];
 if(me&&(!at||at==='mine'))seen.push(`${OWNER}=$1`);
 if(me&&(!at||at==='shared'))seen.push('id in (select id from sh)');
 if(wayIn(c)&&(!at||at==='sources'))seen.push(`${OWNER}=''`);
 if(admin(c)&&owner&&!at)seen.push(`${OWNER}=${p(owner)}`);
 if(!seen.length)return {q,...paged([],0,limit,offset)};
 const conds=[`(${seen.join(' or ')})`,LIVE];
 if(owner)conds.push(`${OWNER}=${p(owner)}`);
 if(q){const words=(await import('./find')).wordsOf(q),n=p(like(q));
  conds.push(words?`(data->>'name' ilike ${n} or exists (select 1 from object_search s where s.kind='file' and s.id=objects.id and s.tsv @@ to_tsquery('simple', ${p(words)})
    /* a file's id is random letters: a word that only happens to begin a piece of it is not a hit */
    and ts_delete(s.tsv, tsvector_to_array(to_tsvector('simple', adp_cut(objects.id)))) @@ to_tsquery('simple', ${p(words)})))`:`data->>'name' ilike ${n}`);}
 if(types.length){const ext=`lower(substring(data->>'name' from '\\.([A-Za-z0-9]+)$'))`,any:string[]=[];
  const ends=(types as string[]).flatMap(t=>FILE_TYPES[t]||[]);if(ends.length)any.push(`(not ${FOLDER} and ${ext} = any(${p(ends)}::text[]))`);
  if(types.includes('folder'))any.push(FOLDER);
  if(types.includes('other'))any.push(`(not ${FOLDER} and (${ext} is null or not ${ext} = any(${p([...TYPE_OF.keys()])}::text[])))`);
  conds.push('('+any.join(' or ')+')');}
 if(changed.gte)conds.push(`updated_at >= ${p(changed.gte)}::timestamptz`);if(changed.lte)conds.push(`updated_at <= ${p(changed.lte)}::timestamptz`);
 if(size.gte!==undefined)conds.push(`${SORTS.size} >= ${p(size.gte)}::float8`);if(size.lte!==undefined)conds.push(`${SORTS.size} <= ${p(size.lte)}::float8`);
 const where=`kind='file' and ${conds.join(' and ')}`,pre=reach('$1');
 const total=Number((await db.query<{n:number}>(`${pre} select count(*)::int n from objects where ${where}`,params)).rows[0]?.n||0);
 const rows=(await db.query<F>(`${pre} select ${COLS} from objects where ${where} order by ${order} limit ${limit} offset ${offset}`,params)).rows;
 const items=await itemsIn(db,rows.filter(isFolder).map(r=>r.id));const low=q.toLowerCase();
 const hits:Row[]=[];
 for(const f of rows){const up=ownerOf(f)?await above(db,f):[],top=ownerOf(f)&&ownerOf(f)!==me?topShared([f,...up],me):-1;
  const place=!ownerOf(f)?'sources':top>=0?'shared':'mine',path=(place==='shared'?up.slice(0,top):up).reverse().map(crumb);
  hits.push({...told(f,items.get(f.id)),at:place,...(place==='mine'&&ownerOf(f)!==me?{of:ownerOf(f)}:{}),path:[{id:null,name:LABEL[place]},...path],...(q?{match:String(f.data.name||'').toLowerCase().includes(low)?'name':'content'}:{})});}
 return {q,...paged(hits,total,limit,offset)};
}

// ───────────── changing ─────────────
// A name not yet taken where the file is going: one that is taken gets " (2)", " (3)" … before its ending, so nothing
// is refused or written over for its name — uploads, new folders, renaming, moving and putting back all alike.
async function freeName(db:Db,owner:string,parent:string,name:string,folder:boolean,except=''):Promise<string>{
 const taken=new Set((await db.query<{n:string}>(`select lower(data->>'name') n from objects where kind='file' and ${OWNER}=$1 and ${PARENT}=$2 and ${LIVE} and id<>$3`,[owner,parent,except])).rows.map(r=>r.n));
 if(!taken.has(name.toLowerCase()))return name;
 const m=folder?null:/^(.+?)(\.[A-Za-z0-9]{1,10})$/.exec(name),stem=(m?m[1]:name).replace(/ \(\d+\)$/,'').slice(0,108),end=m?m[2]:'';
 for(let n=2;;n++){const t=stem+' ('+n+')'+end;if(!taken.has(t.toLowerCase()))return t;}
}
const newId=async(name:string,folder:boolean):Promise<string>=>{const {idOf}=await import('./import');
 const base=idOf(name.replace(/\.[A-Za-z0-9]+$/,'')).replace(/-{2,}/g,'-').replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g,'').slice(0,60).replace(/[^A-Za-z0-9]+$/,'')||(folder?'folder':'file');
 return base+'-'+randomBytes(5).toString('hex');};
const depthOf=(line:F[]):number=>line.length;          // a folder at the root is 1 deep
// Where something new, or something moved, goes: a folder the caller may change, or the root of a person's files.
async function into(db:Db,c:Caller,parent:unknown,of:unknown):Promise<{owner:string;parent:string;depth:number;line:F[]}>{
 const id=word(parent,'folder');if(!id)return {owner:whose(c,of),parent:'',depth:0,line:[]};
 const {f,right}=await open(db,c,id,true);
 if(!isFolder(f))throw new Error('"'+String(f.data.name||id)+'" is a file, not a folder: name the folder it goes into.');
 if(f.data.trashed)throw new Error('"'+String(f.data.name||id)+'" is in the bin: put it back first (file.put_back).');
 return {owner:ownerOf(f),parent:f.id,depth:depthOf(right.line),line:right.line};
}
const says=(c:Caller,owner:string,what:string):string=>what+(personOf(c)===owner?' by its owner':' by an administrator, for '+owner);
async function change(db:Db,c:Caller,id:string,data:Row,reason:string):Promise<void>{const {update}=await import('./objects');await update(db,hand(c),{class:'file',id,data,reason});}
const again=async(db:Db,id:string):Promise<Row>=>{const f=await one(db,id);if(!f)throw no(id);return told(f,isFolder(f)?(await itemsIn(db,[id],!!f.data.trashed)).get(id):undefined);};

// A new folder, in a folder or at the root.
export async function folder(db:Db,c:Caller,a:{name?:unknown;parent?:unknown;of?:unknown}):Promise<Row>{
 mayChange(c);const want=nameOf(a.name),to=await into(db,c,a.parent,a.of);
 if(to.depth+1>MAX_DEPTH)throw new Error('Folders go '+MAX_DEPTH+' deep at most: make this one higher up.');
 const name=await freeName(db,to.owner,to.parent,want,true),id=await newId(name,true);const {create}=await import('./objects');
 await create(db,hand(c),{class:'file',id,data:{name,folder:true,owner:to.owner,from:'made',...(to.parent?{parent:to.parent}:{})},reason:says(c,to.owner,'folder made'),readers:[to.owner],writers:[to.owner]});
 return again(db,id);
}
// A file sent by a person, into a folder or the root of their files — or, with replace, as the new content of a file
// that is there: the same file, one version on.
export async function upload(db:Db,c:Caller,a:{name?:unknown;bytes:Uint8Array;folder?:unknown;of?:unknown;replace?:unknown}):Promise<Row>{
 mayChange(c);if(!personOf(c))throw new Error('A file of one\'s own is sent by a person who signed in.');
 if(!a.bytes.byteLength)throw new Error('The file is empty.');if(a.bytes.byteLength>maxFileBytes())throw new Error('The file is larger than the '+Math.round(maxFileBytes()/1048576)+' MB a single file may be.');
 const {saidBy}=await import('./import'),clear=(said:Row):Row=>({format:said.format??null,rows:said.rows??null,words:said.words??null});
 const replace=word(a.replace,'replace');
 if(replace){const {f}=await open(db,c,replace,true);
  if(isFolder(f))throw new Error('"'+String(f.data.name||f.id)+'" is a folder: only a file takes new content.');if(f.data.trashed)throw new Error('"'+String(f.data.name||f.id)+'" is in the bin: put it back first (file.put_back).');
  const stored=await (await fileStore()).put(a.bytes);if(stored.key===f.data.key)return {...told(f),unchanged:true};
  await change(db,c,f.id,{key:stored.key,size:stored.size,...clear(await saidBy(a.bytes,String(f.data.name||f.id)))},says(c,ownerOf(f),'new content sent'));return again(db,f.id);}
 const want=nameOf(a.name===undefined||a.name===null||a.name===''?'file':a.name),to=await into(db,c,a.folder,a.of);
 const stored=await (await fileStore()).put(a.bytes),name=await freeName(db,to.owner,to.parent,want,false),id=await newId(name,false);const {create}=await import('./objects');
 await create(db,hand(c),{class:'file',id,data:{name,key:stored.key,size:stored.size,...await saidBy(a.bytes,name),owner:to.owner,from:'upload',...(to.parent?{parent:to.parent}:{})},reason:says(c,to.owner,'file sent'),readers:[to.owner],writers:[to.owner]});
 return again(db,id);
}
export async function rename(db:Db,c:Caller,a:{id?:unknown;name?:unknown}):Promise<Row>{
 const {f}=await open(db,c,a.id,true),want=nameOf(a.name);if(want===f.data.name)return {...await again(db,f.id),unchanged:true};
 const name=await freeName(db,ownerOf(f),String(f.data.parent||''),want,isFolder(f),f.id);
 await change(db,c,f.id,{name},says(c,ownerOf(f),'renamed'));return again(db,f.id);
}
// Everything under a folder, itself first (folders within folders, to the depth they may have).
async function under(db:Db,id:string,foldersOnly=false):Promise<{id:string;n:number;trashed:string|null;key:string|null}[]>{
 const rows=(await db.query<{id:string;n:number;trashed:string|null;key:string|null}>(`with recursive d(id,n) as (select id, 0 from objects where kind='file' and id=$1
   union all select o.id, d.n+1 from objects o join d on o.data->>'parent'=d.id where o.kind='file' and d.n < ${MAX_DEPTH+4}${foldersOnly?' and '+FOLDER.replace(/data/g,'o.data'):''})
  select d.id, d.n, o.data->>'trashed' as trashed, o.data->>'key' as key from d join objects o on o.kind='file' and o.id=d.id order by d.n, d.id limit ${MANY+1}`,[id])).rows;
 if(rows.length>MANY)throw new Error('This folder holds more than '+MANY+' things: do it folder by folder.');
 const met=new Set<string>();return rows.filter(r=>!met.has(r.id)&&met.add(r.id));
}
// Into another folder of the same person, or to the root ({to} left out or null).
export async function move(db:Db,c:Caller,a:{id?:unknown;to?:unknown}):Promise<Row>{
 const {f}=await open(db,c,a.id,true),label='"'+String(f.data.name||f.id)+'"';
 if(f.data.trashed)throw new Error(label+' is in the bin: put it back first (file.put_back).');
 const dest=word(a.to,'to');let line:F[]=[];
 if(dest){const to=await one(db,dest);if(!to||ownerOf(to)!==ownerOf(f))throw no(dest);
  if(!isFolder(to))throw new Error('"'+String(to.data.name||dest)+'" is a file, not a folder: name the folder it goes into.');
  if(to.data.trashed)throw new Error('"'+String(to.data.name||dest)+'" is in the bin: nothing is moved into it.');
  line=[to,...await above(db,to)];if(line.some(x=>x.id===f.id))throw new Error(dest===f.id?'A folder is not moved into itself.':label+' is not moved into a folder that is inside it.');
  if(isFolder(f)){const deep=Math.max(...(await under(db,f.id,true)).map(r=>r.n));if(depthOf(line)+1+deep>MAX_DEPTH)throw new Error('Folders go '+MAX_DEPTH+' deep at most: this would be deeper.');}}
 if(String(f.data.parent||'')===dest)return {...await again(db,f.id),unchanged:true};
 const name=await freeName(db,ownerOf(f),dest,String(f.data.name||f.id),isFolder(f),f.id);
 await change(db,c,f.id,{parent:dest||null,...(name!==f.data.name?{name}:{})},says(c,ownerOf(f),'moved'));return again(db,f.id);
}
// Into the bin: a folder goes with all that is in it, and comes back with it.
export async function trash(db:Db,c:Caller,a:{id?:unknown}):Promise<Row>{
 const {f}=await open(db,c,a.id,true);if(f.data.trashed)return {...await again(db,f.id),unchanged:true};
 const at=new Date().toISOString(),all=(await under(db,f.id)).filter(r=>!r.trashed);
 for(const r of all)await change(db,c,r.id,{trashed:at},says(c,ownerOf(f),r.id===f.id?'put in the bin':'put in the bin with the folder it is in'));
 return {...await again(db,f.id),binned:all.length};
}
// Out of the bin, to where it was — or to the root when that folder is gone or in the bin itself.
export async function putBack(db:Db,c:Caller,a:{id?:unknown}):Promise<Row>{
 const {f}=await open(db,c,a.id,true);if(!f.data.trashed)return {...await again(db,f.id),unchanged:true};
 const was=f.data.parent?await one(db,String(f.data.parent)):null,parent=was&&isFolder(was)&&!was.data.trashed&&ownerOf(was)===ownerOf(f)?was.id:'';
 const name=await freeName(db,ownerOf(f),parent,String(f.data.name||f.id),isFolder(f),f.id),all=(await under(db,f.id)).filter(r=>r.trashed===f.data.trashed);
 for(const r of all)await change(db,c,r.id,{trashed:null,...(r.id===f.id?{parent:parent||null,...(name!==f.data.name?{name}:{})}:{})},says(c,ownerOf(f),'put back from the bin'));
 return {...await again(db,f.id),put_back:all.length};
}
// Deleted for good — only from the bin. The bytes go too, unless another file still names them (the same content
// kept twice is stored once) or the history of another file does.
export async function erase(db:Db,c:Caller,a:{id?:unknown;all?:unknown;of?:unknown}):Promise<Row>{
 mayChange(c);const {remove}=await import('./objects');let tops:F[];
 if(a.all===true){if(word(a.id,'id'))throw new Error('Delete one thing for good ({id}) or everything in the bin ({all: true}), not both.');const who=whose(c,a.of);
  tops=(await db.query<F>(`select ${COLS} from objects where kind='file' and ${OWNER}=$1 and data->>'trashed' is not null and not exists (select 1 from objects up where up.kind='file' and up.id=objects.data->>'parent' and up.data->>'trashed' is not null) limit ${MANY}`,[who])).rows;}
 else{const {f}=await open(db,c,a.id,true);if(!f.data.trashed)throw new Error('Only what is in the bin is deleted for good: file.trash({id: "'+f.id+'"}) first.');tops=[f];}
 const gone:string[]=[],keys=new Set<string>();
 for(const top of tops){const all=(await under(db,top.id)).reverse();           // what is deepest first
  for(const r of all){if(gone.includes(r.id))continue;
   for(const k of (await db.query<{k:string|null}>(`select changes->'key'->>'from' as k from object_changes where kind='file' and object_id=$1`,[r.id])).rows)if(k.k)keys.add(k.k);
   if(r.key)keys.add(r.key);await remove(db,hand(c),{class:'file',id:r.id,reason:says(c,ownerOf(top),'deleted for good from the bin')});gone.push(r.id);}}
 let freed=0;const store=await fileStore();
 for(const key of keys){if(!/^[0-9a-f]{64}$/.test(key))continue;
  const held=(await db.query(`select 1 from objects where kind='file' and data->>'key'=$1 union all select 1 from object_changes where kind='file' and not (object_id = any($2::text[])) and changes->'key'->>'from'=$1 limit 1`,[key,gone])).rows.length;
  if(!held&&await store.remove(key))freed++;}
 return {erased:gone.length,ids:gone.slice(0,200),contents_removed:freed};
}
// Who else reads it: {with: ["amy", "bo"]}, {with: "members"} (everyone signed in), {with: []} (no one). Said by its
// owner or an administrator; a shared folder shares what is in it.
export async function share(db:Db,c:Caller,a:{id?:unknown;with?:unknown}):Promise<Row>{
 const {f}=await open(db,c,a.id,true);const w=a.with==='members'?['members']:a.with===null?[]:a.with;
 if(!Array.isArray(w)||w.length>200||w.some(x=>typeof x!=='string'||!x||x.length>120))throw new Error('with says who else reads it: a list of user ids (["amy"]), "members" for everyone signed in, or [] for no one.');
 const list=[...new Set(w as string[])].filter(u=>u!==ownerOf(f));
 if(list.includes('members')&&list.length>1)throw new Error('with is "members" (everyone signed in) or a list of user ids, not both.');
 const users=list.filter(u=>u!=='members');
 if(users.length){const there=new Set((await db.query<{id:string}>(`select id from objects where kind='user' and id = any($1::text[])`,[users])).rows.map(r=>r.id)),lost=users.find(u=>!there.has(u));if(lost)throw new Error('No user "'+lost.slice(0,60)+'".');}
 await change(db,c,f.id,{shared:list.length?list:null},says(c,ownerOf(f),list.length?'shared':'no longer shared'));return again(db,f.id);
}

// ───────────── versions ─────────────
// The versions of a file are the changes of its key, read from its change records: each record holds what a field
// was before, so going back from how the file is now gives the content it had after every one of them.
type Version={version:number;at:string;by:string;why:string;size:number;key:string;current:boolean};
async function versionsOf(db:Db,f:F):Promise<Version[]>{
 const rows=(await db.query<{version:number;action:string;changes:Record<string,{from?:unknown}>;by:string;reason:string;at:unknown}>(`select version, action, changes - 'words' as changes, by, reason, at from object_changes where kind='file' and object_id=$1 order by version desc limit 2000`,[f.id])).rows;
 let key=f.data.key as unknown,size=f.data.size as unknown;const out:Version[]=[];
 for(const r of rows){const ch=r.changes||{};
  if('key' in ch&&r.action!=='delete'&&typeof key==='string'&&key)out.push({version:r.version,at:iso(r.at),by:r.by,why:r.reason,size:Number(size)||0,key,current:!out.length});
  if('key' in ch)key=ch.key.from??null;if('size' in ch)size=ch.size.from??null;}
 return out;
}
// Whether the caller may read a file (a refusal in the file's own words when not).
export async function mayOpen(db:Db,c:Caller,id:unknown):Promise<void>{await open(db,c,id);}
export async function versions(db:Db,c:Caller,a:{id?:unknown}):Promise<Row>{
 const {f}=await open(db,c,a.id);if(isFolder(f))throw new Error('"'+String(f.data.name||f.id)+'" is a folder: a file has versions.');
 return {id:f.id,name:String(f.data.name||f.id),versions:(await versionsOf(db,f)).map(v=>({version:v.version,at:v.at,by:v.by,why:v.why,size:v.size,current:v.current}))};
}
// What a file holds, read for looking at it (readers.ts): the sheets of a workbook and the rows of one, the words of a
// Word file or a PDF line by line, the words of each slide, the entries of a zip (and one of them, read), the rows of
// any table. Only its beginning is given when it is long, and that is said.
export const LOOK_ROWS=2000;
export async function look(db:Db,c:Caller,a:{id?:unknown;version?:unknown;how?:unknown}):Promise<Row>{
 const {f}=await open(db,c,a.id);const name=String(f.data.name||f.id);if(isFolder(f))throw new Error('"'+name+'" is a folder: file.browse({folder: "'+f.id+'"}) says what it holds.');
 let key=String(f.data.key||'');if(a.version!==undefined&&a.version!==null){const n=versionOf(a.version),v=(await versionsOf(db,f)).find(x=>x.version===n);if(!v)throw new Error('"'+name+'" has no version '+n+' of its content (file.versions({id}) lists them).');key=v.key;}
 const bytes=await (await fileStore()).get(key);if(!bytes)throw new Error('The content of "'+name+'" is not in the file store.');
 if(a.how!==undefined&&a.how!==null&&(typeof a.how!=='object'||Array.isArray(a.how)))throw new Error('how names a part: {sheet: "2024"} of a workbook, {entry: "data.csv"} of a zip, {table: 1} of a Word file.');
 const how=(a.how||{}) as {sheet?:string|number;entry?:string;table?:number|string};const R=await import('./readers');
 const cut=(rows:Row[]):{rows:Row[];total:number;cut?:true}=>({rows:rows.slice(0,LOOK_ROWS),total:rows.length,...(rows.length>LOOK_ROWS?{cut:true as const}:{})});
 const base={id:f.id,name};const kind=R.kindOf(bytes,name);
 if(kind==='old')throw new Error('Files of the old Office kind (.xls, .doc, .ppt) are not read here: save it as .xlsx, .docx or .pptx.');
 if(kind==='zip'){const files=R.unzip(bytes);const part=(n:string):string|null=>{const x=files.find(y=>y.name===n||y.name==='/'+n);return x?new TextDecoder().decode(x.get()):null;};
  const book=part('xl/workbook.xml');
  if(book){const sheets=[...book.matchAll(/<(?:\w+:)?sheet\b([^>]*)>/g)].map(m=>R.unescapeXml(m[1].match(/\bname="([^"]*)"/)?.[1]||''));const t=await R.read(bytes,name,{sheet:how.sheet});
   const at=how.sheet===undefined||how.sheet===''?sheets[0]:typeof how.sheet==='number'||/^\d+$/.test(String(how.sheet))?sheets[Number(how.sheet)-1]:sheets.find(x=>x===how.sheet)||sheets.find(x=>x.toLowerCase().includes(String(how.sheet).toLowerCase()));
   return {...base,kind:'workbook',parts:sheets,part:at??null,columns:t.columns,...cut(t.rows as Row[])};}
  if(part('word/document.xml')!==null){if(how.table!==undefined){const t=await R.read(bytes,name,{table:how.table});return {...base,kind:'word',part:how.table,columns:t.columns,...cut(t.rows as Row[])};}
   const t=await R.read(bytes,name,{});const body=part('word/document.xml')||'';return {...base,kind:'word',tables:(body.match(/<w:tbl>/g)||[]).length,columns:['text'],...cut((t.rows as Row[]).map(r=>({text:String(r.text??'')})))};}
  if(part('ppt/presentation.xml')!==null){const slides=files.filter(x=>/^\/?ppt\/slides\/slide\d+\.xml$/.test(x.name)).map(x=>({n:Number(x.name.match(/slide(\d+)\.xml$/)![1]),x})).sort((p,q)=>p.n-q.n);
   const rows=slides.map(({n,x})=>{const xml=new TextDecoder().decode(x.get());const paras=[...xml.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)].map(m=>[...m[0].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)].map(t=>R.unescapeXml(t[1])).join('')).filter(t=>t.trim()!=='');return {slide:n,title:paras[0]||'',text:paras.slice(1).join('\n')};});
   return {...base,kind:'slides',columns:['slide','title','text'],...cut(rows)};}
  const usable=files.filter(x=>!/(^|\/)(__MACOSX\/|\.)/.test(x.name)&&!x.name.endsWith('/'));
  if(how.entry){const want=String(how.entry),e=usable.find(x=>x.name===want)||usable.find(x=>x.name.toLowerCase()===want.toLowerCase());if(!e)throw new Error('The zip file holds no "'+want+'".');
   if(e.size>maxFileBytes())throw new Error('"'+want+'" is larger than a single file may be.');const t=await R.read(e.get(),e.name,{});return {...base,kind:'zip',part:e.name,format:t.format,columns:t.columns,...cut(t.rows as Row[])};}
  return {...base,kind:'zip',columns:['name','size'],...cut(usable.map(x=>({name:x.name,size:x.size})))};}
 const t=await R.read(bytes,name,{});
 return {...base,kind:kind==='pdf'?'pdf':t.format==='text'?'text':'table',format:t.format,columns:t.columns,...cut(t.rows as Row[])};}
// A file sent to the person's own cloud drive to be worked on there, and fetched back as a new version (drives.ts).
// Only its owner sends it, only to a drive the operator allows and the owner has signed in to, and never a file that
// is marked to stay — itself or a folder it lies in.
async function driveToken(db:Db,c:Caller,drive:string,title:string):Promise<string>{
 const me=personOf(c);const conn=(await db.query<{id:string}>(`select id from objects where kind='connection' and data->>'source'=$1 and data->>'user'=$2 and coalesce(data->>'status','on')='on' order by updated_at desc limit 1`,[drive,me])).rows[0];
 if(!conn)throw new Error('You have not signed in to '+title+': connection.begin({source: "'+drive+'"}) gives the address where you do.');
 const src=(await db.query<{data:Row}>(`select data from objects where kind='source' and id=$1`,[drive])).rows[0]?.data;if(!src)throw new Error('The source "'+drive+'" is not installed here: source.install({ids: ["'+drive+'"]}).');
 const {keyOf}=await import('./connections');return (await keyOf(db,c,drive,conn.id,String(src.base||''))).secret;}
export async function drivesOf(db:Db,c:Caller):Promise<Row>{
 const {DRIVES,drivesAllowed}=await import('./drives');const me=personOf(c),allowed=drivesAllowed();
 const mine=new Set((await db.query<{s:string}>(`select data->>'source' as s from objects where kind='connection' and data->>'user'=$1 and coalesce(data->>'status','on')='on'`,[me])).rows.map(r=>r.s));
 return {rows:Object.values(DRIVES).map(d=>({id:d.source,title:d.title,allowed:allowed.includes(d.source),signed_in:mine.has(d.source),most:d.most})),note:allowed.length?undefined:'No drive is allowed yet: the operator names them in PLATFORM_DRIVES_OUT where the platform is started.'};}
export async function send(db:Db,c0:Caller,a:{id?:unknown;to?:unknown}):Promise<Row>{
 // A program sends a file too, for the person it belongs to — through that person's own sign-in, and only when they
 // have said this program may (connection.let_write). It then acts as that person for this one sending, under its own name.
 let c=c0;const program=!personOf(c0)?/^job:(.+)$/.exec(c0.by)?.[1]:undefined;
 if(program){const name=word(a.id,'id'),f0=name?await one(db,name):null,owner=f0?ownerOf(f0):'';if(!f0||!owner)throw no(name||'');
  const to0=String(a.to||(f0.data.out as Row|undefined)?.drive||'');
  const let_=(await db.query(`select 1 from objects where kind='connection' and data->>'source'=$1 and data->>'user'=$2 and coalesce(data->>'status','on')='on' and data->'writers' ? $3 limit 1`,[to0,owner,program])).rows.length;
  if(!let_)throw new Error('The program "'+program+'" may not send files to '+owner+'\'s '+(to0||'drive')+': that person says which programs may, with connection.let_write({id: "<their connection>", programs: ["'+program+'"]}).');
  c={...c0,user:owner};}
 mayChange(c);const me=personOf(c);if(!me)throw new Error('A file is sent out by the person it belongs to, signed in — or by a program that person lets write to their drive (connection.let_write).');
 const {f,right}=await open(db,c,a.id,true);const name=String(f.data.name||f.id);if(isFolder(f))throw new Error('"'+name+'" is a folder: a file is sent, one at a time.');
 if(ownerOf(f)!==me)throw new Error('A file is sent to the drive of the person it belongs to: "'+name+'" is '+ownerOf(f)+'\'s.');
 if(f.data.trashed)throw new Error('"'+name+'" is in the bin: put it back first (file.put_back).');
 const kept=right.line.find(x=>x.data.stays===true);if(kept)throw new Error((kept.id===f.id?'"'+name+'" is':'The folder "'+String(kept.data.name||kept.id)+'" is')+' marked to stay in the platform: it is not sent out (file.stay({id, stays: false}) lifts that).');
 const {DRIVES,drivesAllowed,driveNet,typeOf}=await import('./drives');const was=(f.data.out||null) as Row|null;
 const to=String(a.to||was?.drive||'');const d=DRIVES[to];if(!d)throw new Error('to names the drive: '+Object.keys(DRIVES).join(' or ')+' (drive.list({}) says which are allowed and signed in to).');
 if(!drivesAllowed().includes(to))throw new Error('Sending files to '+d.title+' is not allowed here: the operator allows a drive by naming it in PLATFORM_DRIVES_OUT.');
 const bytes=await (await fileStore()).get(String(f.data.key||''));if(!bytes)throw new Error('The content of "'+name+'" is not in the file store.');
 if(bytes.byteLength>d.most)throw new Error('"'+name+'" is larger than the '+Math.round(d.most/1048576)+' MB that is sent to '+d.title+' in one piece.');
 const token=await driveToken(db,c,to,d.title);const again=was&&was.drive===to&&typeof was.id==='string'?was.id:undefined;
 let sent;try{sent=await d.put(driveNet(),token,name,bytes,typeOf(name),again);}catch(e){if(again&&/no longer has that file/.test(String((e as Error).message)))sent=await d.put(driveNet(),token,name,bytes,typeOf(name));else throw e;}
 const out={drive:to,id:sent.id,rev:sent.rev,url:sent.url,at:new Date().toISOString(),version:f.version+1};
 await change(db,c,f.id,{out:program?{...out,by:program}:out},program?'sent to '+d.title+' by the program '+program+', which its owner lets write there':'sent to '+d.title+' by its owner');return {...await again_(db,f.id),out};
}
export async function fetchBack(db:Db,c:Caller,a:{id?:unknown}):Promise<Row>{
 mayChange(c);const me=personOf(c);const {f}=await open(db,c,a.id,true);const name=String(f.data.name||f.id);const out=(f.data.out||null) as Row|null;
 if(!out||typeof out.id!=='string'||typeof out.drive!=='string')throw new Error('"'+name+'" was not sent anywhere: file.send({id, to}) sends it first.');
 if(ownerOf(f)!==me)throw new Error('A file is fetched back from the drive of the person it belongs to: "'+name+'" is '+ownerOf(f)+'\'s.');
 if(f.data.trashed)throw new Error('"'+name+'" is in the bin: put it back first (file.put_back).');
 const {DRIVES,driveNet}=await import('./drives');const d=DRIVES[out.drive];if(!d)throw new Error('The drive "'+out.drive+'" is not one the platform sends to any more.');
 const got=await d.get(driveNet(),await driveToken(db,c,out.drive,d.title),out.id);
 if(!got.bytes.byteLength)throw new Error(d.title+' gave an empty file back: nothing is changed here.');if(got.bytes.byteLength>maxFileBytes())throw new Error('What '+d.title+' holds is larger than a single file may be here.');
 const stored=await (await fileStore()).put(got.bytes);
 if(stored.key===f.data.key){await change(db,c,f.id,{out:{...out,fetched:new Date().toISOString()}},'looked for changes at '+d.title+': none');return {...await again_(db,f.id),unchanged:true};}
 const {saidBy}=await import('./import');const said=await saidBy(got.bytes,name);
 await change(db,c,f.id,{key:stored.key,size:stored.size,format:said.format??null,rows:said.rows??null,words:said.words??null,out:{...out,rev:got.rev||out.rev,fetched:new Date().toISOString(),version:f.version+1}},'fetched back from '+d.title+' by its owner');
 return {...await again_(db,f.id),fetched:true};
}
export async function stay(db:Db,c:Caller,a:{id?:unknown;stays?:unknown}):Promise<Row>{
 mayChange(c);const {f}=await open(db,c,a.id,true);if(a.stays!==true&&a.stays!==false)throw new Error('stays is true (it is not sent out, nor anything in it) or false (it may be).');
 if((f.data.stays===true)===a.stays)return {...await again_(db,f.id),stays:a.stays,unchanged:true};
 await change(db,c,f.id,{stays:a.stays?true:null},says(c,ownerOf(f),a.stays?'marked to stay in the platform':'no longer marked to stay'));return {...await again_(db,f.id),stays:a.stays};
}
const again_=async(db:Db,id:string):Promise<Row>=>{const f=await one(db,id);if(!f)throw no(id);return told(f);};
// The words of an Office file by their places, and those words changed in place (office.ts): a new version of the
// same file, everything else of it as it was.
const howOf=(h:unknown):{sheet?:string|number}=>{if(h===undefined||h===null)return {};if(typeof h!=='object'||Array.isArray(h))throw new Error('how names the sheet of a workbook: {sheet: "2024"}.');
 const s=(h as Row).sheet;if(s!==undefined&&typeof s!=='string'&&typeof s!=='number')throw new Error('sheet is the name of a sheet, or its number.');return s===undefined?{}:{sheet:s as string|number};};
export async function parts(db:Db,c:Caller,a:{id?:unknown;how?:unknown}):Promise<Row>{
 const {f}=await open(db,c,a.id);const name=String(f.data.name||f.id);if(isFolder(f))throw new Error('"'+name+'" is a folder: a file has words.');
 const bytes=await (await fileStore()).get(String(f.data.key||''));if(!bytes)throw new Error('The content of "'+name+'" is not in the file store.');
 const {officeParts}=await import('./office');return {id:f.id,name,version:f.version,...officeParts(bytes,howOf(a.how))};
}
export async function edit(db:Db,c:Caller,a:{id?:unknown;changes?:unknown;how?:unknown;version?:unknown}):Promise<Row>{
 mayChange(c);const {f}=await open(db,c,a.id,true);const name=String(f.data.name||f.id);if(isFolder(f))throw new Error('"'+name+'" is a folder: a file has words.');
 if(f.data.trashed)throw new Error('"'+name+'" is in the bin: put it back first (file.put_back).');
 // (the places are those of the version they were read from: when the file has moved on since, they are read again)
 if(a.version!==undefined&&a.version!==null&&versionOf(a.version)!==f.version)throw new Error('"'+name+'" has changed since its words were read (it is at version '+f.version+'): read them again (file.parts({id})) and make the changes on that.');
 const bytes=await (await fileStore()).get(String(f.data.key||''));if(!bytes)throw new Error('The content of "'+name+'" is not in the file store.');
 const {officeEdit}=await import('./office');const r=officeEdit(bytes,a.changes,howOf(a.how));
 if(!r.changed)return {...await again(db,f.id),changed:0,same:r.same,unchanged:true};
 if(r.bytes.byteLength>maxFileBytes())throw new Error('With these changes the file is larger than a single file may be.');
 const {saidBy}=await import('./import');const stored=await (await fileStore()).put(r.bytes),said=await saidBy(r.bytes,name);
 await change(db,c,f.id,{key:stored.key,size:stored.size,format:said.format??null,rows:said.rows??null,words:said.words??null},says(c,ownerOf(f),r.changed===1?'one place reworded':r.changed+' places reworded'));
 return {...await again(db,f.id),changed:r.changed,same:r.same};
}
const versionOf=(v:unknown):number=>{const n=typeof v==='string'&&/^\d{1,9}$/.test(v)?Number(v):v;if(typeof n!=='number'||!Number.isInteger(n)||n<1)throw new Error('version is a whole number, 1 or more (file.versions({id}) lists them).');return n;};
// The key of a file's bytes as they were at a version.
export async function keyAt(db:Db,id:string,version:unknown):Promise<string>{
 const f=await one(db,id),n=versionOf(version),v=f?(await versionsOf(db,f)).find(x=>x.version===n):null;
 if(!v)throw new Error('Version '+n+' of this file is not kept: file.versions({id}) lists the versions.');return v.key;
}
// The content of an earlier version brought back: the file goes one version on, and holds what it held then.
export async function revert(db:Db,c:Caller,a:{id?:unknown;version?:unknown}):Promise<Row>{
 const {f}=await open(db,c,a.id,true);if(isFolder(f))throw new Error('"'+String(f.data.name||f.id)+'" is a folder: a file has versions.');
 const n=versionOf(a.version),v=(await versionsOf(db,f)).find(x=>x.version===n);if(!v)throw new Error('Version '+n+' of this file is not kept: file.versions({id}) lists the versions.');
 if(v.key===f.data.key)return {...told(f),unchanged:true};
 const bytes=await (await fileStore()).get(v.key);if(!bytes)throw new Error('The content of version '+n+' is no longer in the file store.');
 const said=await (await import('./import')).saidBy(bytes,String(f.data.name||f.id)) as Row;
 await change(db,c,f.id,{key:v.key,size:bytes.byteLength,format:said.format??null,rows:said.rows??null,words:said.words??null},says(c,ownerOf(f),'content of version '+n+' brought back'));return again(db,f.id);
}
// What every write of a file is held to (objects.ts put): a folder has no bytes, anything else names them.
export function checkFile(next:Row):void{
 if(next.folder===true){if(next.key!==undefined)throw new Error('A folder holds files and has no content of its own: leave out key.');}
 else if(typeof next.key!=='string'||!next.key)throw new Error('"key" is required for class "file" (the key of its bytes in the file store): only a folder has none.');
 if(Array.isArray(next.shared)&&next.shared.some(x=>typeof x!=='string'))throw new Error('"shared" of class "file" is a list of user ids, or ["members"].');
}

// ───────────── as operations ─────────────
// Each is a person's own business — their files — so each is reached by whoever they are, and decides for itself
// what that person may see and change.
const NOBODY:Caller={writes:[],sees:[],by:'?'};
const op=(title:string,args:string,run:(db:Db,a:Row,c:Caller)=>Promise<unknown>,more:Partial<Operation>={}):Operation=>({layer:'io_in',open:true,personal:true,title,args,run:(db,a,by)=>run(db,a as Row,by||NOBODY),...more});
export const DRIVE_OPERATIONS:Record<string,Operation>={
 'file.browse':op('What one folder of your files holds ({at: "mine" | "shared" | "attached" | "sources" | "bin", folder: <a folder\'s id>}; with nothing, the top of your own): the path that leads there, then folders first and files by name, each with its size, kind, when it changed, whose it is and with whom it is shared. sort: name, changed or size ("-changed": newest first); limit (200 at most) and offset page through. "shared" is what others share with you; "attached" the files that records you may read name, by class and record; "sources" what the source layer took, for those who read the source layer; an administrator opens another person\'s with {of: <user>}','{at?, folder?, of?, sort?, limit?, offset?}',(db,a,c)=>browse(db,c,a),{reads:true}),
 'file.tree':op('The folders alone ({at: "mine" | "shared"}), each with the folder it is in, for a tree beside the list: 2,000 at most','{at?, of?}',(db,a,c)=>tree(db,c,a),{reads:true}),
 'file.find':op('Find files and folders among those you may see — your own, what is shared with you, and the sources for those who read the source layer ({q: words of the name or of what a file says}); narrowed by {type: ["image", "pdf", …]} (table, text, image, pdf, doc, sheet, slides, audio, video, geo, model, archive, code, other, folder), {owner}, {at}, {changed: {gte, lte}} and {size: {gte, lte}} in bytes. Each says where it sits (at, path), so it can be gone to','{q?, type?, owner?, at?, changed?, size?, sort?, limit?, offset?}',(db,a,c)=>find(db,c,a),{reads:true}),
 'file.folder':op('Make a folder ({name}; {parent: <a folder\'s id>} puts it in that folder, else it is at the top of your files). A name already taken there gets " (2)"','{name, parent?, of?}',(db,a,c)=>folder(db,c,a)),
 'file.rename':op('Give a file or folder of yours another name ({id, name}). A name already taken in its folder gets " (2)"','{id, name}',(db,a,c)=>rename(db,c,a),{id:'required'}),
 'file.move':op('Move a file or folder of yours into another of your folders ({id, to: <a folder\'s id>}), or to the top ({id} alone). A folder is not moved into itself or into what is inside it','{id, to?}',(db,a,c)=>move(db,c,a),{id:'required'}),
 'file.trash':op('Put a file or folder of yours in the bin ({id}): a folder goes with all that is in it. file.put_back brings it back; file.erase deletes it for good','{id}',(db,a,c)=>trash(db,c,a),{id:'required'}),
 'file.put_back':op('Bring a file or folder back from the bin ({id}) to where it was, with what went into the bin with it','{id}',(db,a,c)=>putBack(db,c,a),{id:'required'}),
 'file.erase':op('Delete for good what is in the bin ({id}, or {all: true} for the whole bin): it cannot be brought back. The content is removed too, unless another file holds the same','{id?, all?, of?}',(db,a,c)=>erase(db,c,a),{id:'optional'}),
 'file.share':op('Say who else reads a file or folder of yours ({id, with: ["amy", "bo"]}; {with: "members"}: everyone signed in; {with: []}: no one). A shared folder shares what is in it','{id, with}',(db,a,c)=>share(db,c,a),{id:'required'}),
 'file.versions':op('The versions of a file\'s content ({id}): when each was sent, by whom, its size. New content is sent with POST /files?replace=<id>; GET /files/<id>?version=<n> reads an earlier one','{id}',(db,a,c)=>versions(db,c,a),{id:'required',reads:true}),
 'file.look':op('What a file holds, read for looking at it ({id}): the sheets of a workbook and the rows of one ({how: {sheet: "2024"}}), the words of a Word file or a PDF line by line, the words of each slide of a presentation, the entries of a zip and one of them read ({how: {entry: "data.csv"}}), the rows of a table file. {version} reads an earlier content. The first 2,000 rows are given, and it is said when there are more','{id, how?, version?}',(db,a,c)=>look(db,c,a),{id:'required',reads:true}),
 'file.parts':op('The words of an Office file by their places ({id}): the paragraphs of a Word file ("p1", "p2", …), the paragraphs of each slide of a presentation ("s1.p1"), the cells of one sheet of a workbook ("B3"; {how: {sheet}} names the sheet). What file.edit changes','{id, how?}',(db,a,c)=>parts(db,c,a),{id:'required',reads:true}),
 'file.edit':op('Change the words of an Office file in place ({id, changes: [{at: "p3", text: "the new words"}]}; the places are those file.parts gives). Only the words change — the fonts, the pictures, the layout and the formulas stay — and the file is one version on. A cell worked out by a formula is not changed. {version} is the version the places were read from: the change is refused when the file has moved on','{id, changes, how?, version?}',(db,a,c)=>edit(db,c,a),{id:'required'}),
 'drive.list':op('The cloud drives a file can be sent to: {rows: [{id, title, allowed, signed_in, most}]} — allowed is what the operator said (PLATFORM_DRIVES_OUT), signed_in whether you have connected your own account there','{}',(db,_a,c)=>drivesOf(db,c),{reads:true}),
 'file.send':op('Send a file of your own to your cloud drive ({id, to: "dropbox" | "google_drive" | "onedrive"}) to work on it there in that drive\'s own editor; the answer has out.url, where it is opened. Sent again, it replaces what was sent before. Not a file marked to stay, nor one in a folder that is','{id, to?}',(db,a,c)=>send(db,c,a),{id:'required'}),
 'file.fetch':op('Fetch a file back from the drive it was sent to ({id}): what is there now becomes a new version here; unchanged: true when it is the same','{id}',(db,a,c)=>fetchBack(db,c,a),{id:'required'}),
 'file.stay':op('Mark a file or a folder to stay in the platform ({id, stays: true}): it is not sent to any drive, nor is anything in the folder; {stays: false} lifts it','{id, stays}',(db,a,c)=>stay(db,c,a),{id:'required'}),
 'file.revert':op('Bring back the content a file had at an earlier version ({id, version}): the file goes one version on and holds what it held then','{id, version}',(db,a,c)=>revert(db,c,a),{id:'required'}),
};
