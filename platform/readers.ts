// What a file or an answer holds, read out by program — one reader for a file someone sends and for what a source
// answers. It says what the bytes are (from their first bytes, their name, what the sender called them) and reads
// them as rows:
//   csv, json, jsonl   a table, as it stands (./formats.ts)
//   xml                the element that repeats is the row (the items of a feed, the urls of a site map)
//   xlsx               a sheet of a workbook
//   html               a table of a page; or its links; or its words
//   pdf, docx, text    the words, line by line (a table of a Word file too)
//   zip, gz            what is inside, read in turn
// No model is asked, and nothing is run: bytes in, rows out.
import {readTable,closing,type Table} from './formats';
import {inflateRawSync,gunzipSync} from 'node:zlib';
type Row=Record<string,unknown>;
export const KINDS=['csv','json','jsonl','xml','xlsx','html','pdf','docx','text','zip'] as const;
export const READS=['table','text','links'] as const;
// How to read: what it is (found out when left out), what to read out of it, and which part.
export type How={format?:string;read?:string;table?:number|string;sheet?:string|number;entry?:string;rows?:string;separator?:string;url?:string};
const dec=(b:Uint8Array):string=>{let t:string;try{t=new TextDecoder('utf-8',{fatal:true}).decode(b);}catch{t=new TextDecoder('latin1').decode(b);}return t.charCodeAt(0)===0xFEFF?t.slice(1):t;};
const enc=(s:string):Uint8Array=>new TextEncoder().encode(s);
// (a row that lacks what another has holds nothing there, so every row has every column)
const ofObjects=(rows:Row[],format:string):Table=>{if(!rows.length)return {format:format as Table['format'],columns:[],rows:[]};const t=readTable(enc(JSON.stringify(rows)),'rows.json');for(const r of t.rows)for(const k of t.columns)if(r[k]===undefined)r[k]=null;return {...t,format:format as Table['format']};};
const MAX_INSIDE=256*1024*1024;

// ── zip: the list at its end names each file; a file is kept as it is or deflated ──
export function unzip(bytes:Uint8Array):{name:string;size:number;get:()=>Uint8Array}[]{
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-66_000);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break;}
 if(end<0)throw new Error('The zip file cannot be read: it has no list of what it holds (it may be cut short).');
 const count=v.getUint16(end+10,true);let at=v.getUint32(end+16,true);const out:{name:string;size:number;get:()=>Uint8Array}[]=[];
 if(count===0xffff||at===0xffffffff)throw new Error('The zip file is of the very large kind (zip64), which is not read: give the file inside on its own.');
 for(let n=0;n<count&&at+46<=bytes.length&&v.getUint32(at,true)===0x02014b50;n++){
  const flags=v.getUint16(at+8,true),method=v.getUint16(at+10,true),packed=v.getUint32(at+20,true),size=v.getUint32(at+24,true),nl=v.getUint16(at+28,true),xl=v.getUint16(at+30,true),cl=v.getUint16(at+32,true),local=v.getUint32(at+42,true);
  const name=new TextDecoder(flags&0x800?'utf-8':'latin1').decode(bytes.subarray(at+46,at+46+nl));at+=46+nl+xl+cl;
  if(name.endsWith('/'))continue;
  out.push({name,size,get:()=>{
   if(flags&1)throw new Error('"'+name+'" in the zip file is locked with a password.');
   if(size>MAX_INSIDE)throw new Error('"'+name+'" in the zip file is larger than '+Math.round(MAX_INSIDE/1048576)+' MB.');
   const start=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true),raw=bytes.subarray(start,start+packed);
   if(method===0)return raw;if(method===8)return new Uint8Array(inflateRawSync(raw,{maxOutputLength:MAX_INSIDE}));
   throw new Error('"'+name+'" in the zip file is packed in a way that is not read (method '+method+').');}});}
 return out;
}

// ── xml: a light tree ──
type El={tag:string;attrs:Record<string,string>;kids:El[];text:string};
const ENT:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
export const unescapeXml=(s:string):string=>s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,e:string)=>{const k=e.toLowerCase();if(k[0]==='#'){const n=k[1]==='x'?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<0x110000&&!(n>=0xd800&&n<0xe000)?String.fromCodePoint(n):'';}return ENT[k]??m;});
export function parseXml(src:string):El{
 const root:El={tag:'',attrs:{},kids:[],text:''};const stack=[root];
 const re=/<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/([^\s>]+)\s*>|<([^\s>\/!?][^\s>\/]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g;
 for(let m:RegExpExecArray|null;(m=re.exec(src));){const top=stack[stack.length-1];
  if(m[1]!==undefined)top.text+=m[1];
  else if(m[2]!==undefined){for(let i=stack.length-1;i>0;i--)if(stack[i].tag===m[2]){stack.length=i;break;}}
  else if(m[3]!==undefined){const el:El={tag:m[3],attrs:{},kids:[],text:''};
   for(const a of (m[4]||'').matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))if(!/^xmlns(:|$)/.test(a[1]))el.attrs[a[1]]=unescapeXml(a[2]??a[3]??'');
   top.kids.push(el);if(!m[5]){if(stack.length>200)throw new Error('The XML is nested more than 200 deep.');stack.push(el);}}
  else if(m[6]!==undefined)top.text+=unescapeXml(m[6]);}
 return root;
}
const local=(tag:string):string=>tag.replace(/^.*:/,'');
// An element as a row: what it says of itself (attributes), and its parts by name — a part that holds parts is laid
// out under its name, parts of one name make a list, a part that only says something of itself gives those.
function rowOf(el:El,depth=0):Row{
 const r:Row={...el.attrs};const seen:Record<string,number>={};for(const k of el.kids)seen[k.tag]=(seen[k.tag]||0)+1;
 for(const k of el.kids){const text=k.text.trim();
  const v:unknown=k.kids.length&&depth<3?rowOf(k,depth+1):Object.keys(k.attrs).length?(text?{...k.attrs,value:text}:{...k.attrs}):text;
  if(seen[k.tag]>1){((r[k.tag]??=[]) as unknown[]).push(v&&typeof v==='object'?JSON.stringify(v):v);}else r[k.tag]=v;}
 if(!el.kids.length&&el.text.trim())r.value=el.text.trim();
 return r;
}
function xmlRows(src:string,rows?:string):Row[]{
 const root=parseXml(src);let found:El[]=[];
 const walk=(el:El,depth:number,visit:(el:El,depth:number)=>void)=>{visit(el,depth);for(const k of el.kids)walk(k,depth+1,visit);};
 if(rows){const name=rows.split('.').pop()!;walk(root,0,el=>{if(el.tag===name||local(el.tag)===name)found.push(el);});
  if(!found.length)throw new Error('The XML has no <'+name+'> element.');}
 else{let best=1,bestDepth=0;
  walk(root,0,(el,depth)=>{const by:Record<string,El[]>={};for(const k of el.kids)(by[k.tag]??=[]).push(k);
   for(const list of Object.values(by))if(list.length>best||(list.length===best&&best>1&&depth<bestDepth)){best=list.length;bestDepth=depth;found=list;}});
  if(!found.length)found=root.kids.length?[root.kids[root.kids.length-1]]:[];}
 return found.map(el=>rowOf(el));
}

// ── a grid of cells as a table: what stands above the table (a title, a note) is passed over ──
function fromGrid(grid:unknown[][],format:string):Table{
 const filled=(r:unknown[])=>r.filter(x=>x!==null&&x!==undefined&&String(x).trim()!=='').length;
 const width=Math.max(0,...grid.map(r=>r.length));const hi=grid.findIndex(r=>filled(r)>=Math.max(Math.min(2,width),width/2));if(hi<0)return {format:format as Table['format'],columns:[],rows:[]};
 const first=grid[hi],header=first.every(c=>typeof c!=='number'&&!(c instanceof Date))&&filled(first)>0&&grid.slice(hi+1).some(r=>filled(r)>0);   // a header has rows under it
 const names=Array.from({length:width},(_,i)=>header?String(first[i]??'').trim():'');
 const body=(header?grid.slice(hi+1):grid.slice(hi)).filter(r=>filled(r)>0);
 const left=closing(body);
 const t=ofObjects(body.map(r=>Object.fromEntries(names.map((n,i)=>[n||'column_'+(i+1),r[i]??null]))),format);
 return left?{...t,left_out:left}:t;
}

// ── xlsx: a zip of XML — the sheets, the texts they share, and which cells are dates ──
// One sheet of a workbook, opened: its name, where it lies in the file, and how a cell's value is read.
function openSheet(files:ReturnType<typeof unzip>,sheet?:string|number){
 const part=(name:string):string|null=>{const f=files.find(x=>x.name===name||x.name==='/'+name);return f?dec(f.get()):null;};
 const book=part('xl/workbook.xml');if(!book)throw new Error('The workbook cannot be read: it has no list of sheets.');
 const sheets=[...book.matchAll(/<(?:\w+:)?sheet\b([^>]*)>/g)].map(m=>({name:unescapeXml(m[1].match(/\bname="([^"]*)"/)?.[1]||''),rid:m[1].match(/\br:id="([^"]*)"/)?.[1]||''}));
 const rels=Object.fromEntries([...(part('xl/_rels/workbook.xml.rels')||'').matchAll(/<Relationship\b([^>]*)>/g)].map(m=>[m[1].match(/\bId="([^"]*)"/)?.[1]||'',m[1].match(/\bTarget="([^"]*)"/)?.[1]||'']));
 const pick=sheet===undefined||sheet===''?sheets[0]:typeof sheet==='number'||/^\d+$/.test(String(sheet))?sheets[Number(sheet)-1]:sheets.find(s=>s.name===sheet)||sheets.find(s=>s.name.toLowerCase().includes(String(sheet).toLowerCase()));
 if(!pick)throw new Error('The workbook has no sheet '+JSON.stringify(sheet)+'. Its sheets: '+sheets.map(s=>s.name).join(', ')+'.');
 const target=rels[pick.rid]||'';const xml=part(target.startsWith('/')?target.slice(1):'xl/'+target);if(!xml)throw new Error('The sheet "'+pick.name+'" cannot be read.');
 const shared=[...(part('xl/sharedStrings.xml')||'').matchAll(/<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m=>unescapeXml([...m[1].replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g,'').matchAll(/<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(t=>t[1]).join('')));
 const styles=part('xl/styles.xml')||'';const custom=Object.fromEntries([...styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].map(m=>[m[1],unescapeXml(m[2])]));
 const isDate=(id:number):boolean=>(id>=14&&id<=22)||(id>=27&&id<=36)||(id>=45&&id<=47)||(id>=50&&id<=58)||(custom[id]!==undefined&&/[ymdhs]/i.test(custom[id].replace(/"[^"]*"|\[[^\]]*\]|\\./g,'')));
 const dateStyle=[...(styles.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0]||'').matchAll(/<xf\b([^>]*)>/g)].map(m=>isDate(Number(m[1].match(/\bnumFmtId="(\d+)"/)?.[1]||0)));
 const from1904=/<workbookPr\b[^>]*date1904="(1|true)"/.test(book);
 const day=(n:number):string=>{const d=new Date(Math.round((n-(from1904?-1462:0)-25569)*86400_000));if(Number.isNaN(d.getTime()))return String(n);const iso=d.toISOString();return n%1===0?iso.slice(0,10):iso.slice(0,19)+'Z';};
 const valueOf=(attrs:string,inner:string):{val:unknown;date:boolean}=>{const t=attrs.match(/\bt="(\w+)"/)?.[1]||'n',s=Number(attrs.match(/\bs="(\d+)"/)?.[1]||0);
  const raw=inner.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];let val:unknown=null,date=false;
  if(t==='inlineStr')val=unescapeXml([...inner.matchAll(/<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(x=>x[1]).join(''));
  else if(raw===undefined)val=null;else if(t==='s')val=shared[Number(raw)]??'';else if(t==='b')val=raw==='1';else if(t==='str')val=unescapeXml(raw);else if(t==='e')val=null;
  else{const n=Number(raw);date=Number.isFinite(n)&&!!dateStyle[s];val=Number.isFinite(n)?(date?day(n):n):unescapeXml(raw);}
  return {val:typeof val==='string'?val.trim():val,date};};
 return {name:pick.name,sheets:sheets.map(x=>x.name),path:target.startsWith('/')?target.slice(1):'xl/'+target,xml,valueOf,from1904};
}
const ROW_RE=/<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>/g,CELL_RE=/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
const colNo=(letters:string):number=>[...letters].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;
export const colName=(n:number):string=>{let s='';for(let i=n+1;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
function xlsxTable(files:ReturnType<typeof unzip>,sheet?:string|number):Table{
 const o=openSheet(files,sheet);const grid:unknown[][]=[];let rowNo=0;
 for(const rm of o.xml.matchAll(ROW_RE)){rowNo=Number(rm[1].match(/\br="(\d+)"/)?.[1])||rowNo+1;const cells:unknown[]=[];let col=-1;
  for(const cm of rm[2].matchAll(CELL_RE)){const at=cm[1].match(/\br="([A-Z]+)\d+"/)?.[1];col=at?colNo(at):col+1;if(col<16_384)cells[col]=o.valueOf(cm[1],cm[2]||'').val;}
  for(let i=0;i<cells.length;i++)if(cells[i]===undefined)cells[i]=null;
  grid.push(cells);if(grid.length>1_048_576)break;}
 return fromGrid(grid,'xlsx');
}
// The cells of one sheet, each by its place ("B3"): what it holds, whether that is worked out by a formula, whether it is a date.
export function xlsxCells(files:ReturnType<typeof unzip>,sheet?:string|number,most=20_000):{sheets:string[];sheet:string;path:string;from1904:boolean;cut:boolean;cells:{at:string;value:unknown;formula:boolean;date:boolean}[]}{
 const o=openSheet(files,sheet);const cells:{at:string;value:unknown;formula:boolean;date:boolean}[]=[];let rowNo=0,cut=false;
 out:for(const rm of o.xml.matchAll(ROW_RE)){rowNo=Number(rm[1].match(/\br="(\d+)"/)?.[1])||rowNo+1;let col=-1;
  for(const cm of rm[2].matchAll(CELL_RE)){const at=cm[1].match(/\br="([A-Z]+)\d+"/)?.[1];col=at?colNo(at):col+1;const inner=cm[2]||'',v=o.valueOf(cm[1],inner),formula=/<(?:\w+:)?f\b/.test(inner);
   if(v.val===null&&!formula)continue;if(cells.length>=most){cut=true;break out;}cells.push({at:colName(col)+rowNo,value:v.val,formula,date:v.date});}}
 return {sheets:o.sheets,sheet:o.name,path:o.path,from1904:o.from1904,cut,cells};
}

// ── docx: paragraphs in their order; a table is rows of cells ──
const wText=(xml:string):string=>unescapeXml(xml.replace(/<w:tab\b[^>]*\/>/g,'\t').replace(/<w:(br|cr)\b[^>]*\/>/g,'\n').replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<[^>]+>/g,(_,t)=>t??'')).trim();
function docx(files:ReturnType<typeof unzip>,how:How):Table{
 const f=files.find(x=>x.name==='word/document.xml');if(!f)throw new Error('The Word file cannot be read: it has no document in it.');
 const body=dec(f.get());const tables=[...body.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)].map(m=>m[0]);
 const grid=(tbl:string):unknown[][]=>[...tbl.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].map(r=>[...r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map(c=>wText(c[0]).replace(/\s*\n\s*/g,' ')));
 if(how.read==='table'||how.table!==undefined){
  if(!tables.length)throw new Error('The Word file has no table: leave "table" out to read its words.');
  const i=how.table===undefined?0:typeof how.table==='number'||/^\d+$/.test(String(how.table))?Number(how.table)-1:tables.findIndex(t=>wText(t).toLowerCase().includes(String(how.table).toLowerCase()));
  if(!tables[i])throw new Error('The Word file has '+tables.length+' table'+(tables.length===1?'':'s')+': "table" is a number from 1, or words found in the one meant.');
  return fromGrid(grid(tables[i]),'docx');}
 if(how.read==='links')throw new Error('Links are read out of a page (html).');
 // the words: a table's rows are lines, cells apart by a tab
 const rows:Row[]=[];let n=0;
 for(const m of body.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>|<w:p\/>/g)){
  if(m[0].startsWith('<w:tbl>')){for(const r of grid(m[0])){const t=r.join('\t').trim();if(t)rows.push({line:++n,text:t});}continue;}
  const t=wText(m[0]);if(!t)continue;const style=m[0].match(/<w:pStyle\b[^>]*w:val="([^"]*)"/)?.[1]||'';const h=style.match(/^(?:Heading|Titre|berschrift|Ttulo)?\s*(\d)$/i)||style.match(/heading\s*(\d)/i);
  rows.push({line:++n,text:t,...(h?{heading:Number(h[1])}:/^title$/i.test(style)?{heading:0}:{})});}
 return {format:'docx' as Table['format'],columns:rows.some(r=>r.heading!==undefined)?['line','text','heading']:['line','text'],rows};
}

// ── pdf: the words where they stand on each page, put back into lines; a wide gap in a line is a tab ──
async function pdf(bytes:Uint8Array):Promise<Table>{
 const where='pdfjs-dist/legacy/build/pdf.mjs';let lib:{getDocument:(o:unknown)=>{promise:Promise<{numPages:number;getPage:(n:number)=>Promise<{getTextContent:()=>Promise<{items:{str?:string;transform?:number[];width?:number;height?:number}[]}>;cleanup:()=>void}>;destroy:()=>Promise<void>}>}};
 try{lib=await import(where) as never;}catch{throw new Error('PDF files are read with the pdfjs-dist package, which is not installed where the platform runs (npm install pdfjs-dist).');}
 let doc;try{doc=await lib.getDocument({data:new Uint8Array(bytes),useSystemFonts:false,disableFontFace:true,isEvalSupported:false,verbosity:0}).promise;}
 catch(e){throw new Error('The PDF cannot be read'+(/password/i.test(String((e as Error).message))?': it is locked with a password':'')+'.');}
 const rows:Row[]=[];const pages=Math.min(doc.numPages,2000);
 try{for(let p=1;p<=pages;p++){const page=await doc.getPage(p);const items=(await page.getTextContent()).items.filter(i=>typeof i.str==='string'&&i.str.trim()!==''&&i.transform);
   const marks=items.map(i=>({s:i.str as string,x:i.transform![4],y:i.transform![5],w:i.width||0,h:Math.abs(i.height||i.transform![3]||10)||10}));
   marks.sort((a,b)=>b.y-a.y||a.x-b.x);const lines:(typeof marks)[]=[];
   for(const m of marks){const last=lines[lines.length-1];if(last&&Math.abs(last[0].y-m.y)<=Math.max(last[0].h,m.h)*0.45)last.push(m);else lines.push([m]);}
   let n=0;for(const line of lines){line.sort((a,b)=>a.x-b.x);let text='',edge=0,cw=5;
    for(const m of line){const w=m.s.length?m.w/m.s.length:cw;if(w>0)cw=w;const gap=m.x-edge;
     if(text)text+=gap>Math.max(cw*2.5,m.h*0.9)?'\t':gap>cw*0.25&&!text.endsWith(' ')&&!m.s.startsWith(' ')?' ':'';
     text+=m.s;edge=m.x+m.w;}
    text=text.replace(/[ \u00a0]+/g,' ').replace(/ ?\t ?/g,'\t').trim();if(text)rows.push({page:p,line:++n,text});}
   page.cleanup();if(rows.length>500_000)break;}}
 finally{await doc.destroy().catch(()=>undefined);}
 if(!rows.length)throw new Error('The PDF holds no words that can be read: its pages are pictures (a scan).');
 return {format:'pdf' as Table['format'],columns:['page','line','text'],rows};
}

// ── html: a table of the page, its links, or its words ──
async function html(src:string,how:How):Promise<Table>{
 const h=await import('./html');const read=how.read||(how.table!==undefined?'table':'');
 if(read==='links'){const seen=new Set<string>(),rows:Row[]=[];
  for(const a of h.findAll(h.parseHtml(src),n=>n.tag==='a'&&!!n.attrs.href)){const raw=h.decodeHtml(a.attrs.href).trim();if(!raw||/^(#|javascript:|mailto:|tel:|data:)/i.test(raw))continue;
   let href=raw;try{if(how.url)href=new URL(raw,how.url).href;}catch{continue;}
   const text=h.nodeText(a).replace(/\s+/g,' ').trim();const k=href+'\n'+text;if(seen.has(k))continue;seen.add(k);rows.push({text,href});}
  return {format:'html' as Table['format'],columns:['text','href'],rows};}
 const tables=read==='text'?[]:h.extractTables(src,{baseUrl:how.url});
 if(read==='table'||(read===''&&tables.length)){
  if(!tables.length)throw new Error('The page has no table. read: "text" gives its words, read: "links" its links.');
  const size=(t:{rows:unknown[];headers:string[]})=>t.rows.length*t.headers.length;
  const t=how.table===undefined?[...tables].sort((a,b)=>size(b)-size(a))[0]:typeof how.table==='number'||/^\d+$/.test(String(how.table))?tables[Number(how.table)-1]
   :tables.find(x=>(x.caption+' '+x.section+' '+x.headers.join(' ')).toLowerCase().includes(String(how.table).toLowerCase()));
  if(!t)throw new Error('The page has '+tables.length+' table'+(tables.length===1?'':'s')+' ('+tables.slice(0,12).map((x,i)=>(i+1)+': '+(x.caption||x.section||x.headers.slice(0,3).join(', ')).slice(0,40)).join('; ')+'): "table" is a number from 1, or words of its caption or header.');
  return ofObjects(t.rows as Row[],'html');}
 // the words: what is not shown is left out; a block is a line
 const body=src.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi,' ');
 const rows:Row[]=[];let n=0;
 for(const part of body.split(/<\/?(?:p|div|li|tr|h[1-6]|br|section|article|header|footer|table|ul|ol|dl|dt|dd|blockquote|pre|title|figcaption)\b[^>]*>/i)){
  const text=h.decodeHtml(part.replace(/<\/t[dh]>\s*<t[dh]\b[^>]*>/gi,'\t').replace(/<[^>]+>/g,' ')).replace(/[ \u00a0\r\n]+/g,' ').replace(/ ?\t ?/g,'\t').replace(/ ([.,;:!?)])/g,'$1').trim();if(text)rows.push({line:++n,text});}
 return {format:'html' as Table['format'],columns:['line','text'],rows};
}

// What the bytes are: said by the caller, else by how they begin, else by their name or what the sender called them.
export function kindOf(bytes:Uint8Array,name='',type='',format?:string):string{
 if(format)return format==='tsv'?'csv':format;
 const b=bytes;if(b[0]===0x25&&b[1]===0x50&&b[2]===0x44&&b[3]===0x46)return 'pdf';
 if(b[0]===0x50&&b[1]===0x4b&&(b[2]===3||b[2]===5))return 'zip';if(b[0]===0x1f&&b[1]===0x8b)return 'gz';
 if(b[0]===0xd0&&b[1]===0xcf&&b[2]===0x11&&b[3]===0xe0)return 'old';
 const ext=(name.split(/[?#]/)[0].match(/\.([A-Za-z0-9]{1,8})$/)?.[1]||'').toLowerCase();
 if(['csv','tsv','tab'].includes(ext))return 'csv';if(ext==='json'||ext==='geojson')return 'json';if(ext==='jsonl'||ext==='ndjson')return 'jsonl';
 if(['xml','rss','atom','kml','gpx','rdf'].includes(ext))return 'xml';if(['html','htm','xhtml'].includes(ext))return 'html';
 if(['txt','md','markdown','log','rst','text'].includes(ext))return 'text';
 if(/json/.test(type))return /(ld|nd|l)\+?json|jsonl|ndjson/.test(type)&&/ndjson|jsonl|x-json-stream/.test(type)?'jsonl':'json';
 if(/csv|tab-separated/.test(type))return 'csv';if(/html/.test(type))return 'html';if(/xml/.test(type))return 'xml';
 const lead=dec(b.subarray(0,2000)).trimStart();
 if(lead[0]==='<')return /^<(!doctype html|html|head|body|table|div)\b/i.test(lead)||/<html\b/i.test(lead)?'html':'xml';
 if(lead[0]==='['||lead[0]==='{')return 'json';
 if(/text\/plain/.test(type)&&!/[,;\t|]/.test(lead.split('\n')[0]||''))return 'text';
 return 'csv';
}
// Read it. (A table that is asked for and is not there is said; nothing is guessed in its place.)
export async function read(bytes:Uint8Array,name='',how:How={},type='',depth=0):Promise<Table>{
 if(how.format!==undefined&&!(KINDS as readonly string[]).includes(String(how.format))&&how.format!=='tsv')throw new Error('format is one of '+KINDS.join(', ')+'.');
 if(how.read!==undefined&&!(READS as readonly string[]).includes(String(how.read)))throw new Error('read is one of '+READS.join(', ')+'.');
 const kind=kindOf(bytes,name,type,how.format&&how.format!=='zip'?how.format:undefined);
 if(kind==='old')throw new Error('Files of the old Office kind (.xls, .doc) are not read: save it as .xlsx, .docx or .csv.');
 if(kind==='gz'){if(depth>3)throw new Error('Packed too many times over.');return read(new Uint8Array(gunzipSync(bytes,{maxOutputLength:MAX_INSIDE})),name.replace(/\.gz$/i,''),how,'',depth+1);}
 if(kind==='zip'||kind==='xlsx'||kind==='docx'){
  if(!(bytes[0]===0x50&&bytes[1]===0x4b))throw new Error('It is said to be '+(kind==='zip'?'a zip file':'an Office file')+' and is not one.');
  const files=unzip(bytes);
  if(files.some(f=>f.name==='xl/workbook.xml')){if(how.read&&how.read!=='table')throw new Error('A workbook is read as a table: one of its sheets.');return xlsxTable(files,how.sheet);}
  if(files.some(f=>f.name==='word/document.xml'))return docx(files,how);
  if(depth>3)throw new Error('Packed too many times over.');
  const wanted=how.entry?String(how.entry).toLowerCase():'';const usable=files.filter(f=>!/(^|\/)(__MACOSX\/|\.)/.test(f.name));
  const pick=wanted?usable.find(f=>f.name.toLowerCase()===wanted)||usable.find(f=>f.name.toLowerCase().endsWith('/'+wanted))||usable.find(f=>f.name.toLowerCase().includes(wanted.replace(/\*$/,'')))
   :usable.length===1?usable[0]:[...usable].filter(f=>/\.(csv|tsv|json|jsonl|ndjson|xlsx|xml)$/i.test(f.name)).sort((a,b)=>b.size-a.size)[0];
  if(!pick)throw new Error((wanted?'The zip file holds no "'+how.entry+'"':'The zip file holds no one file that is plainly its data')+'. It holds: '+usable.slice(0,30).map(f=>f.name).join(', ')+(usable.length>30?', …':'')+'. Name one with "entry".');
  return read(pick.get(),pick.name,{...how,format:undefined,entry:undefined},'',depth+1);}
 if(kind==='pdf'){if(how.read&&how.read!=='text')throw new Error('A PDF is read as its words, line by line (a wide gap in a line is a tab): leave "read" out.');return pdf(bytes);}
 const src=dec(bytes);
 if(kind==='html')return html(src,how);
 if(how.read==='links')throw new Error('Links are read out of a page (html).');
 if((kind==='text'&&!how.separator)||how.read==='text'){const rows=src.split(/\r?\n/).map(l=>l.trimEnd()).filter(l=>l.trim()!=='').map((text,i)=>({line:i+1,text}));return {format:'text' as Table['format'],columns:['line','text'],rows};}
 if(kind==='xml')return ofObjects(xmlRows(src,how.rows),'xml');
 if(how.rows&&kind==='json'){let v:unknown;try{v=JSON.parse(src);}catch{throw new Error('The answer is not JSON.');}
  for(const k of how.rows.split('.')){if(!v||typeof v!=='object')throw new Error('There is no "'+how.rows+'" in it.');v=(v as Row)[k];}
  if(!Array.isArray(v))throw new Error('"'+how.rows+'" in it is not a list.');return readTable(enc(JSON.stringify(v)),'rows.json');}
 if(how.separator!==undefined&&(typeof how.separator!=='string'||!(how.separator==='tab'||(how.separator.length===1&&!/[\w\s"]/.test(how.separator)))))throw new Error('separator is the one character between the fields of a line (",", ";", "|", "~"), or "tab".');
 if(how.separator&&(kind==='csv'||kind==='text'))return readTable(bytes,'rows.csv',how.separator==='tab'?'\t':how.separator);
 return readTable(bytes,kind==='csv'?(/\.(tsv|tab)$/i.test(name)?name:'rows.csv'):kind==='jsonl'?'rows.jsonl':'rows.json');
}
// The words of a file, for finding it by what it says: of every kind that has words.
export async function wordsIn(bytes:Uint8Array,name=''):Promise<string>{
 const kind=kindOf(bytes,name);if(!['pdf','zip','html','text','xml'].includes(kind))return '';
 try{if(kind==='zip'&&!unzip(bytes).some(f=>f.name==='word/document.xml'))return '';
  const t=await read(bytes,name,kind==='html'||kind==='xml'?{format:'html',read:'text'}:{});return t.rows.map(r=>String(r.text??'')).join('\n');}catch{return '';}
}
