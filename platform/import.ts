import {createHash} from 'node:crypto';
import type {Db,Row} from './db';import type {Caller} from './layers';import {fileStore} from './files';import {readTable,columnsOf,keyColumn,valueAs,keysOf,hintOf,type Column,type Table} from './formats';
// Files into objects, by program. The source layer (io_in) keeps the file: its bytes in the file store, and an object of
// class "file" that names them. The data layer decides what the file becomes: a class is defined (file.inspect
// writes the definition for a person or an agent to read and change), and the class takes the rows in
// (<class>.import). Nothing goes from the source layer straight to anywhere else: the import is the data layer's own
// write, and every object it makes says in its change record which file it came from.
// An id made of a key's value. A value too long to be an id whole (a long address) keeps its beginning and ends in a
// mark of all of it, so that two that begin alike stay two.
// A name as an id: what an id may hold is kept, the rest becomes a dash (an accented letter too, as it always was).
// Where the name is in another script — Chinese, Arabic, Cyrillic — the dashes would say nothing: the id is what could be kept and a mark made from the whole name, so that two
// such names are two objects and the same name is always the same one.
export const idOf=(v:unknown):string=>{const t=String(v??'').trim(),x=t.replace(/\s+/g,'_').replace(/[^A-Za-z0-9._:-]/g,'-'),mark=()=>createHash('sha256').update(t).digest('hex').slice(0,12);
 if(/[^\u0000-\u024f]/.test(t)){const head=x.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g,'').replace(/-{2,}/g,'-').slice(0,60);return (head?head+'-':'n-')+mark();}
 return x.length<=120?x:x.slice(0,107)+'-'+mark();};
// Keep a file someone sent: its bytes go to the file store, an object of class "file" names them.
// The different words of a file that is a text, for finding it by what it says. A file that is not a text (an image,
// an archive, a document format that is not plain text) has none.
const TEXTS=/\.(txt|md|markdown|csv|tsv|json|jsonl|ndjson|html?|xml|ya?ml|log|rst|tex|srt|vtt|ini|toml|sql)$/i;
export function wordsOf(bytes:Uint8Array,name:string):string{
 const head=bytes.subarray(0,5*1024*1024);if(!TEXTS.test(name)&&head.subarray(0,4096).some(b=>b===0))return '';
 let text:string;try{text=new TextDecoder('utf-8',{fatal:!TEXTS.test(name)}).decode(head);}catch{return '';}
 if(/\.(html?|xml)$/i.test(name))text=text.replace(/<(script|style)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ');
 return distinct(text);
}
function distinct(text:string):string{
 const seen=new Set<string>();let size=0;
 for(const m of text.matchAll(/[\p{L}\p{N}]{2,40}/gu)){const w=m[0].toLowerCase();if(seen.has(w))continue;seen.add(w);size+=w.length+1;if(seen.size>=20000||size>200_000)break;}
 return [...seen].join(' ');
}
// A file's name as it is kept by the source layer: no folders in it, plain letters.
// A file keeps the name its person gave it, in whatever script: 订单.csv, Übersicht.xlsx. Only what could be taken
// for a path or a command is replaced.
export const fileName=(n:unknown):string=>String(n||'').normalize('NFC').replace(/[\\/]/g,'_').replace(/[^\p{L}\p{N}\p{M}_.\- ()（）·、，]/gu,'_').slice(0,120)||'file';
// What a file's bytes say of themselves: the table they hold if any (format, rows) and the words they are found by —
// those of the name and, for a text, a PDF or a Word file, those of the content.
export async function saidBy(bytes:Uint8Array,name:string):Promise<{format?:string;rows?:number;words?:string}>{
 // (a PDF and a Word file say something too: their words are read out of them)
 const readers=await import('./readers'),kind=readers.kindOf(bytes,name);
 const said=wordsOf(bytes,name)||(kind==='pdf'||kind==='zip'?distinct(await readers.wordsIn(bytes,name)):'');
 // It holds a table when it is named as one (csv, tsv, json, jsonl) or is a text of rows with more than one column.
 let format='',rows:number|undefined;try{if(/\.(csv|tsv|json|jsonl|ndjson)$/i.test(name)||said){const t=readTable(bytes,name);if(/\.(csv|tsv|json|jsonl|ndjson)$/i.test(name)||(t.columns.length>1&&t.rows.length>0&&!/\.(html?|xml|md|markdown)$/i.test(name))){format=t.format;rows=t.rows.length;}}
  else if(kind==='zip'){const t=await readers.read(bytes,name);if(['csv','json','jsonl','xlsx','xml'].includes(t.format)&&t.columns.length>0){format=t.format;rows=t.rows.length;}}}catch{format='';}
 // found by what it says, and by the words of its name
 const words=[...new Set([...name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean),...said.split(' ').filter(Boolean)])].join(' ');
 return {...(format?{format,rows}:{}),...(words?{words}:{})};
}
// owner: a person who sent it through a page — the file is theirs to read, and is kept under a name of their own, so
// that the same file sent by two people is two files.
export async function keep(db:Db,c:Caller,a:{name:string;bytes:Uint8Array;note?:string;owner?:string}):Promise<Row>{
 const {create,get}=await import('./objects');
 const name=fileName(a.name);
 if(!a.bytes.byteLength)throw new Error('The file is empty.');
 if(!c.writes.includes('io_in')&&!c.writes.includes('work'))throw new Error('Files are taken in by the source layer (the io_in layer).');
 const stored=await (await fileStore()).put(a.bytes);const id=(idOf(name.replace(/\.[A-Za-z0-9]+$/,'')).replace(/^[^A-Za-z0-9]+/,'')||'file')+'-'+stored.key.slice(0,8)+(a.owner?'-'+(await import('node:crypto')).createHash('sha256').update(a.owner).digest('hex').slice(0,6):'');
 const had=await get(db,c,{class:'file',id}).catch(()=>null) as Row|null;if(had)return {...had,already:true};
 // (what a person sent through a page is theirs: it sits at the root of their own files)
 await create(db,c,{class:'file',id,data:{name,key:stored.key,size:stored.size,...await saidBy(a.bytes,name),...(a.note?{note:String(a.note).slice(0,500)}:{}),...(a.owner?{owner:a.owner,from:'page'}:{})},reason:'file received',...(a.owner?{readers:[a.owner],writers:[a.owner]}:{})});
 return await get(db,c,{class:'file',id}) as Row;
}
// {how} says which part of a file is meant when it holds more than one, in the words a source's operation uses:
// {sheet} of a workbook, {table} of a page or a Word file, {entry} of a zip, {rows} of an XML or JSON file, {read: "text"|"links"}.
async function tableOf(db:Db,c:Caller,fileId:unknown,how:unknown=undefined){
 const {get,list}=await import('./objects');if(!fileId)throw new Error('Name the file: {file: "<its id>"} or {file: "<its name>"} (file.list shows them).');
 // A file is named by its id — that one, as it was sent — or by its name: then the newest sent under that name, so a job
 // that names "orders.csv" takes in what was sent last, each time the file is sent again.
 let f=await get(db,c,{class:'file',id:String(fileId)}) as Row|null;
 if(!f)f=((await list(db,c,{class:'file',where:{name:String(fileId)},sort:'-updated_at',limit:1}) as {rows:Row[]}).rows[0])||null;
 if(!f)throw new Error('No file with the id or the name "'+String(fileId)+'". file.list({}) shows the files.');
 if(f.folder===true)throw new Error('"'+f.id+'" is a folder: it holds files and has no rows of its own.');
 const bytes=await (await fileStore()).get(String(f.key));
 if(!bytes)throw new Error('The bytes of the file "'+f.id+'" are not in the file store.');
 if(how!==undefined&&how!==null&&(typeof how!=='object'||Array.isArray(how)))throw new Error('how is an object: {sheet: "2024"}, {table: 2}, {entry: "data.csv"}, {read: "text"}.');
 const h=(how||{}) as Row;const extra=Object.keys(h).filter(k=>!['format','read','table','sheet','entry','rows','separator'].includes(k));if(extra.length)throw new Error('how has format, read, table, sheet, entry, rows and separator; "'+extra[0]+'" is not one of them.');
 const table=await (await import('./readers')).read(bytes,String(f.name),h as never);return {file:f,table,columns:columnsOf(table)};
}
// a column whose heading is not in Latin letters keeps it as the words the field is shown under: the key alone (column_1) would say nothing
// A column of words that says the same few things over and over — a kind, a status, a customer — is what rows are
// narrowed and grouped by: it is indexed, so the pages that count by a field (a board, shares, stages) fit at once.
const KINDS=(c:Column,key:string|null):boolean=>c.type==='text'&&c.key!==key&&c.name!==key&&c.filled>=8&&c.distinct>=2&&c.distinct<=40&&c.distinct*3<=c.filled&&c.sample.every(v=>String(v??'').length<=40);
// A column of words that is not a few kinds — a name, a number of an order, a note — is what a row is looked up by:
// it is searchable, so a list of the rows has a box to type into.
const fieldLine=(c:Column,_key:string|null,own?:string)=>'  '+c.key+': '+(own?'ref '+own:c.type)+(own?'':KINDS(c,_key)?', indexed':c.type==='text'&&c.filled>=8?', searchable':'')+(c.name&&c.name!==c.key&&/[^\x00-\x7f]/.test(c.name)?', called "'+c.name.replace(/["\\\n\r]/g,' ').trim().slice(0,60)+'"':'');
// What a file holds: its columns with their types, the column that names each row, and a class definition written
// from them — a starting point, to be read and changed before it is defined.
export async function inspect(db:Db,c:Caller,a:{id?:unknown;class?:unknown;how?:unknown}):Promise<unknown>{
 const {file,table,columns}=await tableOf(db,c,a.id,a.how);const key=keyColumn(table,columns);
 const cls=String(a.class||'').trim()||idOf(String(file.name).replace(/\.[A-Za-z0-9]+$/,'')).toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').replace(/^(\d)/,'c_$1')||'thing';
 const fields=columns.filter(col=>col.key!=='id');
 // a column of words every one of which names another row of the same file (a manager, a parent, the part it belongs
 // to) points to the class's own objects: what sits under what can then be drawn
 const names=key?new Set(table.rows.map(r=>String(r[key]??'').trim().toLowerCase()).filter(Boolean)):new Set<string>();
 const above=(col:Column):boolean=>{if(!key||col.type!=='text'||col.key===key||col.filled<3||table.rows.length<4)return false;let n=0;for(const r of table.rows){const v=String(r[col.key]??'').trim().toLowerCase();if(!v)continue;if(!names.has(v)||v===String(r[key]??'').trim().toLowerCase())return false;n++;}return n>=3;};
 // a file named in words that are not Latin letters (订单.csv) gives the class those words to be shown under
 const shown=String(file.name).replace(/\.[A-Za-z0-9]+$/,'').replace(/["\\]/g,'').replace(/\s*[(（]\d+[)）]\s*$/,'').trim(),titled=shown&&!/[A-Za-z]/.test(shown)&&/\p{L}/u.test(shown)?'  @title "'+shown.slice(0,60)+'"\n':'';
 const definition='class '+cls+' {\n  @layer data\n'+titled+'  @means "Rows of the file '+String(file.name).replace(/"/g,'')+'"\n'+fields.map(col=>fieldLine(col,key,above(col)?cls:undefined)).join('\n')+'\n}';
 return {file:file.id,format:table.format,...(table.separator?{separator:table.separator==='\t'?'tab':table.separator}:{}),rows:table.rows.length,columns,...(table.left_out?{left_out:table.left_out}:{}),
  key:key,key_note:key?'"'+key+'" is filled and different in every row: it names the objects.':'No column is filled and different in every row: the objects are numbered, or name the column with {key}.',
  definition,next:'Read the definition, change what is not right, then: class.define({source: <the definition>, reason}) and '+cls+'.import({file: "'+file.id+'", reason'+(a.how?', how: '+JSON.stringify(a.how):'')+(key?'':', key: "<a column>"')+'}).',sample:table.rows.slice(0,3)};
}
// Take the rows of a file into a class: a row whose object is not there is made, one that is there is changed where
// it differs, one that is the same is left. Only columns the class has as fields are taken (or as {map} says);
// values are read as the field's type. Running it again with the same file changes nothing.
// A value as it is compared: the database keeps the parts of an object in its own order, so the order is not a difference.
const canon=(v:unknown):string=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,(x as Record<string,unknown>)[k]])):x);
// Rows into a class — the one way in for a table, whether it came as a file or from a source: a row whose object is not
// there is made, one that is there is changed where it differs, one that is the same is left. Only columns the class has
// as fields are taken (or as {map} says, field ← column); values are read as the field's type. The same rows again
// change nothing. origin goes into every change record, so each object says where it came from.
export async function takeRows(db:Db,c:Caller,a:{class?:string;table:Table;key?:unknown;map?:unknown;reason?:unknown;dry?:unknown;origin:string;numbered:string;create?:unknown;match?:unknown;refs?:unknown;readers?:string[];prefix?:string;gone?:unknown}):Promise<Row>{
 const o=await import('./objects');const table=a.table,columns=columnsOf(table);
 const k=await o.describe(db,c,{name:String(a.class)}) as {class:string;fields:{key:string;type:string;label?:string;ref?:string}[]};
 const reason=String(a.reason||'').trim();if(reason.length<3)throw new Error('Say why (reason): every change names its reason.');
 const map={...(a.map&&typeof a.map==='object'&&!Array.isArray(a.map)?a.map:{})} as Record<string,string>;           // field ← column
 // A column may be named as the source wrote it (iso2Code, region.value): it is read as the table names it.
 const named=(col:string):string=>table.columns.includes(col)?col:keysOf([col])[0];
 for(const f of Object.keys(map))map[f]=named(String(map[f]));
 // A column headed by what a field is called (called "…") is that field's, wherever it stands in the file: a heading
 // not in Latin letters is keyed by its place (column_2), and the place may have moved since the class was made.
 const called:Record<string,string>={},claimed=new Set(Object.values(map));{const heads=table.names||{};
  for(const f of k.fields)if(f.key!=='id'&&f.label&&!map[f.key]){const col=table.columns.find(x=>!claimed.has(x)&&String(heads[x]??'').trim()===f.label);if(col){called[f.key]=col;claimed.add(col);}}}
 // (a column so claimed is not also taken by the field that happens to bear its key)
 const fields=k.fields.filter(f=>f.key!=='id');const from=(f:string)=>map[f]||called[f]||(Object.values(called).includes(f)?'':f);
 for(const [f,col] of Object.entries(map)){if(!fields.some(x=>x.key===f))throw new Error('map names "'+f+'", which is not a field of '+k.class+'.');if(!table.columns.includes(String(col)))throw new Error('map takes "'+f+'" from "'+col+'", which is not a column of what came in ('+table.columns.join(', ')+').');}
 const taken=fields.filter(f=>table.columns.includes(from(f.key)));
 if(!taken.length)throw new Error('No column of what came in is a field of '+k.class+'. Its fields: '+fields.map(f=>f.key).join(', ')+'; the columns: '+table.columns.join(', ')+'. Name them with {map: {<field>: "<column>"}}.');
 const key=a.key?named(String(a.key)):keyColumn(table,columns);if(key&&!table.columns.includes(key))throw new Error('key "'+key+'" is not a column of what came in.');
 const left=table.columns.filter(col=>col!==key&&!taken.some(f=>from(f.key)===col));
 if(table.rows.length>50_000)throw new Error('More than 50,000 rows at once: split it.');
 let created=0,updated=0,same=0;const failed:Row[]=[];const dry=a.dry===true;const why=reason+' ('+a.origin+')';
 // Several sources fill one class: a row is matched to the object it is about by the key (the object's id) or, when
 // another source names things otherwise, by a field (match: the key column holds that field's value). A source that
 // only adds to what is there makes no objects (create: false). A ref the source gives by a code (a country as "GB")
 // is found through the field of the class it points to (refs: {country: {by: "iso2"}}); one not found is left empty.
 const norm=(v:unknown)=>String(v??'').trim().toLowerCase();
 const lookup=async(kind:string,by:string):Promise<Map<string,string>>=>{await o.describe(db,c,{name:kind});     // only a class the caller reads
  const rows=by==='id'?(await db.query<{id:string;v:string}>('select id, id as v from objects where kind=$1',[kind])).rows:(await db.query<{id:string;v:string}>('select id, data->>$2 as v from objects where kind=$1 and data ? $2',[kind,by])).rows;
  return new Map(rows.filter(r=>r.v!==null&&r.v!=='').map(r=>[norm(r.v),r.id]));};
 const match=a.match?String(a.match):'';if(match&&!fields.some(f=>f.key===match))throw new Error('match names "'+match+'", which is not a field of '+k.class+'.');
 if(match&&!key)throw new Error('match needs the key column: the column that holds the value of "'+match+'".');
 const matched=match?await lookup(k.class,match):null;
 const refSpec=(a.refs&&typeof a.refs==='object'&&!Array.isArray(a.refs)?a.refs:{}) as Record<string,{by?:string}>;const refMaps=new Map<string,Map<string,string>>();
 for(const [f,spec] of Object.entries(refSpec)){const fd=fields.find(x=>x.key===f);if(!fd||fd.type!=='ref'||!fd.ref)throw new Error('refs names "'+f+'", which is not a ref field of '+k.class+'.');
  refMaps.set(f,await lookup(fd.ref,String(spec?.by||'id')));}
 let unmatched=0,absent=0,unresolved=0;
 const pre=a.prefix||'';        // what belongs to a user is named after them and the source: two users' order 1001, or one user's in two shops, are different objects
 const idFor=(row:Row,i:number):string=>matched&&key?matched.get(norm(row[key]))||'':key?(idOf(row[key])?pre+idOf(row[key]):''):pre+a.numbered+':'+(i+1);
 // A field that points to the class's own objects (who reports to whom, what is part of what) is given in a file by
 // what names the row above — its key: it is found among the rows that came in, and kept as that row's id.
 if(key)for(const f of taken)if(f.type==='ref'&&f.ref===k.class&&!refMaps.has(f.key)){const m=new Map<string,string>();table.rows.forEach((r,i)=>{const id=idFor(r,i);if(id){m.set(norm(r[key]),id);m.set(norm(id),id);}});refMaps.set(f.key,m);}
 // What is there already is read once for all the rows, not once a row: most rows of a source asked again are the same.
 const have=new Map<string,Row>();{const ids=[...new Set(table.rows.map((r,i)=>idFor(r,i)).filter(Boolean))];
  for(let n=0;n<ids.length;n+=5000)for(const r of (await db.query<{id:string;data:Row}>('select id, data from objects where kind=$1 and id=any($2)',[k.class,ids.slice(n,n+5000)])).rows)have.set(r.id,r.data||{});}
 // Several rows with one key are one object: the last of them is taken (taking each in turn would write the object
 // again on every run), and how many were passed over is said — the key is then not what tells the rows apart.
 // how each column writes its numbers and days, judged once from all its rows
 const hints=new Map<string,ReturnType<typeof hintOf>>(),hintFor=(col:string)=>{let h=hints.get(col);if(!h){h=hintOf(table.rows.map(r=>r[col]));hints.set(col,h);}return h;};
 const lastOf=new Map<string,number>();table.rows.forEach((r,i)=>{const id=idFor(r,i);if(id)lastOf.set(id,i);});let duplicates=0;
 for(const [i,row] of table.rows.entries()){
  try{      // what belongs to a user is named after them and the source: two users' order 1001, or one user's in two shops, are different objects
   const id=idFor(row,i);
   if(!id){if(matched){unmatched++;continue;}throw new Error('the key column "'+key+'" is empty');}
   if(lastOf.get(id)!==i){duplicates++;continue;}
   const data:Row={};for(const f of taken){
    const refs=refMaps.get(f.key);if(refs){const raw=row[from(f.key)];if(raw===undefined||raw===null||raw==='')continue;const to=refs.get(norm(raw));if(to)data[f.key]=to;else unresolved++;continue;}
    let v=valueAs(row[from(f.key)],f.type==='number'?'number':f.type==='flag'?'flag':f.type==='date'?'date':'text',hintFor(from(f.key)));
    if(f.type==='text'&&(typeof v==='number'||typeof v==='boolean'))v=String(v);      // an order number 5001 kept as a text is "5001"
    if(v!==undefined){if(f.type==='number'&&!Number.isFinite(v as number))throw new Error('"'+String(row[from(f.key)])+'" is not a number ('+f.key+')');data[f.key]=v;}}
   const cur=have.get(id)||null;
   if(!cur){if(a.create===false){absent++;continue;}if(!dry){await o.create(db,c,{class:k.class,id,data,reason:why,...(a.readers?{readers:a.readers}:{})});have.set(id,data);}created++;}
   else{const diff:Row={};for(const f of taken){const v=data[f.key];if(v===undefined)continue;const was=cur[f.key];
     const equal=f.type==='date'?was!==undefined&&was!==null&&Date.parse(String(was))===Date.parse(String(v)):canon(was)===canon(v);if(!equal)diff[f.key]=v;}
    if(Object.keys(diff).length){if(!dry){await o.update(db,c,{class:k.class,id,data:diff,reason:why,...(a.readers?{readers:a.readers}:{})});have.set(id,{...cur,...diff});}updated++;}else same++;}
  }catch(e){if(failed.length<50)failed.push({row:i+1,error:String((e as Error).message)});else if(failed.length===50)failed.push({row:i+1,error:'… and more'});}
 }
 // What left the file leaves the class ({gone: "remove"}): only when every row was taken, only objects the layer keeps
 // (what a person entered by hand is theirs and stays), and never more than half of them at once — a file cut short
 // must not empty the class.
 const went:Row={};
 if(a.gone!==undefined&&a.gone!==null&&a.gone!==''){
  if(a.gone!=='remove')throw new Error('gone is "remove" (objects whose key is no longer in the file are deleted), or left out (they stay).');
  if(!key||matched||pre)throw new Error('gone: "remove" needs a key column that names each object itself (no match).');
  if(failed.length)went.gone_note='Nothing was removed: '+failed.length+' rows were not taken, so what is missing cannot be told from what failed.';
  else{const here=new Set(table.rows.map((r,i)=>idFor(r,i)).filter(Boolean));
   const kept=(await db.query<{id:string}>(`select id from objects where kind=$1 and (writers is null or writers='[]'::jsonb)`,[k.class])).rows.map(r=>r.id),gone=kept.filter(id=>!here.has(id));
   if(gone.length&&gone.length*2>kept.length)went.gone_note='Nothing was removed: '+gone.length+' of '+kept.length+' objects are not in the file — more than half, which looks like a file cut short. Delete them by hand if that is meant.';
   else{if(!dry)for(const id of gone)await o.remove(db,c,{class:k.class,id,reason:'no longer '+a.origin.replace(/^from /,'in ')});went.removed=gone.length;}}}
 return {class:k.class,rows:table.rows.length,created,updated,same,failed,...went,...(matched?{unmatched}:{}),...(a.create===false?{absent}:{}),...(refMaps.size?{unresolved}:{}),...(duplicates?{duplicates,duplicates_note:duplicates+' rows have the same '+(key?'"'+key+'"':'key')+' as a later row and were passed over: that column does not tell the rows apart. Name a column that does (key), or leave them as one object each key.'}:{}),...(dry?{dry:true}:{}),fields_taken:taken.map(f=>f.key),...(left.length?{columns_left:left,columns_note:'These columns are not fields of '+k.class+': add the fields to the class, or name them with {map}.'}:{}),key:key||'(numbered by row)'};
}

// Take the rows of a file into a class.
export async function importRows(db:Db,c:Caller,a:{class?:string;file?:unknown;rows?:unknown;key?:unknown;map?:unknown;reason?:unknown;dry?:unknown;how?:unknown;gone?:unknown}):Promise<unknown>{
 // Rows the caller holds (worked out by a script, given by a tool) are taken the same way as a file's.
 if(a.rows!==undefined&&a.rows!==null){
  if(a.file!==undefined&&a.file!==null)throw new Error('import takes a file or rows, not both.');
  if(!Array.isArray(a.rows)||a.rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw new Error('rows is a list of objects: [{id: "…", <field>: …}, …].');
  const rows=a.rows as Record<string,unknown>[];const columns=[...new Set(rows.flatMap(r=>Object.keys(r)))];
  if(!rows.length)return {created:0,updated:0,same:0,rows:0};
  return takeRows(db,c,{class:a.class,table:{format:'json',columns,rows:rows.map(r=>Object.fromEntries(columns.map(k=>[k,r[k]??null])))},key:a.key??(columns.includes('id')?'id':undefined),map:a.map,reason:a.reason,dry:a.dry,gone:a.gone,origin:'rows given by '+c.by,numbered:'rows'});
 }
 const {file,table}=await tableOf(db,c,a.file,a.how);
 return {file:file.id,...await takeRows(db,c,{class:a.class,table,key:a.key,map:a.map,reason:a.reason,dry:a.dry,gone:a.gone,origin:'from the file '+file.id,numbered:String(file.id)})};
}
