// The words of an Office file, changed in place — and nothing else of it. A Word file is its paragraphs, a presentation
// the paragraphs of each slide, a workbook the cells of a sheet; each has a place ("p4", "s2.p1", "B3"), and a change
// names a place and the words to stand there. The fonts, the pictures, the layout, the formulas and every other part
// of the file stay as they were: the file is opened as the zip it is, the one part rewritten, and packed again.
// What cannot be changed this way is said — a cell worked out by a formula, a paragraph that holds a text box.
import {deflateRawSync} from 'node:zlib';
import {unzip,unescapeXml,xlsxCells} from './readers';

export type Part={at:string;text:string;slide?:number;formula?:true;within?:'table'};
export type Parts={kind:'word'|'slides'|'workbook';parts:Part[];total:number;cut?:true;sheets?:string[];sheet?:string};
export type Change={at:string;text:string};
export const MOST_PARTS=20_000,MOST_CHANGES=2_000,MOST_TEXT=32_000;

const dec=(b:Uint8Array):string=>new TextDecoder().decode(b),enc=(s:string):Uint8Array=>new TextEncoder().encode(s);
// (the characters XML does not allow are dropped: a file with one of them does not open)
const esc=(s:string):string=>s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

// ── a zip, written: every entry deflated, in the order it had ──
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
const crc32=(b:Uint8Array):number=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;};
export function zipWrite(files:{name:string;bytes:Uint8Array}[]):Uint8Array{
 const parts:Buffer[]=[],dir:Buffer[]=[];let at=0;
 for(const f of files){const raw=Buffer.from(f.bytes),folder=f.name.endsWith('/'),data=folder||!raw.length?raw:deflateRawSync(raw),how=folder||!raw.length?0:8,n=Buffer.from(f.name,'utf8'),sum=crc32(raw);
  const head=Buffer.alloc(30);head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);head.writeUInt16LE(0x800,6);head.writeUInt16LE(how,8);head.writeUInt16LE(0,10);head.writeUInt16LE(0x21,12);
  head.writeUInt32LE(sum,14);head.writeUInt32LE(data.length,18);head.writeUInt32LE(raw.length,22);head.writeUInt16LE(n.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(how,10);c.writeUInt16LE(0,12);c.writeUInt16LE(0x21,14);
  c.writeUInt32LE(sum,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(raw.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(at,42);
  parts.push(head,n,data);dir.push(c,n);at+=30+n.length+data.length;}
 const d=Buffer.concat(dir),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(d.length,12);end.writeUInt32LE(at,16);
 return new Uint8Array(Buffer.concat([...parts,d,end]));
}

// ── what kind of Office file it is ──
type Entry=ReturnType<typeof unzip>[number];
const has=(files:Entry[],name:string):Entry|undefined=>files.find(x=>x.name===name||x.name==='/'+name);
export function officeKind(bytes:Uint8Array):'word'|'slides'|'workbook'|null{
 if(!(bytes[0]===0x50&&bytes[1]===0x4b))return null;let files:Entry[];try{files=unzip(bytes);}catch{return null;}
 return has(files,'word/document.xml')?'word':has(files,'ppt/presentation.xml')?'slides':has(files,'xl/workbook.xml')?'workbook':null;
}
const opened=(bytes:Uint8Array):{files:Entry[];kind:'word'|'slides'|'workbook'}=>{
 if(bytes[0]===0xd0&&bytes[1]===0xcf)throw new Error('Files of the old Office kind (.doc, .xls, .ppt) are not changed here: save it as .docx, .xlsx or .pptx.');
 const kind=officeKind(bytes);if(!kind)throw new Error('Its words are changed in place only in a Word file (.docx), a presentation (.pptx) or a workbook (.xlsx).');return {files:unzip(bytes),kind};};

// ── paragraphs: of a Word file (w:) and of a slide (a:) ──
// A paragraph is taken whole only when no other paragraph lies inside it (a text box does that); its words are its
// runs of text joined. One that holds no text is not a place: there is no run to carry the words.
const paraRe=(ns:string):RegExp=>new RegExp('<'+ns+':p(?:\\s[^>\\/]*)?>([\\s\\S]*?)<\\/'+ns+':p>','g');
const textRe=(ns:string):RegExp=>new RegExp('<'+ns+':t(?:\\s[^>\\/]*)?>([\\s\\S]*?)<\\/'+ns+':t>','g');
type Para={from:number;to:number;xml:string;text:string};
function paragraphs(xml:string,ns:string):Para[]{const out:Para[]=[];
 for(const m of xml.matchAll(paraRe(ns))){const inner=m[1];if(new RegExp('<'+ns+':p[\\s>]').test(inner))continue;
  const runs=[...inner.matchAll(textRe(ns))];if(!runs.length)continue;out.push({from:m.index!,to:m.index!+m[0].length,xml:m[0],text:unescapeXml(runs.map(r=>r[1]).join(''))});}
 return out;}
// The new words stand in the first run of text, so they keep its look; the other runs are emptied.
const reworded=(p:Para,ns:string,text:string):string=>{let first=true;return p.xml.replace(textRe(ns),()=>{if(!first)return '<'+ns+':t></'+ns+':t>';first=false;return '<'+ns+':t xml:space="preserve">'+esc(text)+'</'+ns+':t>';});};
const oneLine=(s:string):string=>s.replace(/\s*[\r\n]+\s*/g,' ');
// Whether the paragraph lies in a table: the last table opened before it is not yet closed.
const inTable=(xml:string,at:number):boolean=>{const a=xml.lastIndexOf('<w:tbl>',at),b=xml.lastIndexOf('</w:tbl>',at);return a>b;};
const slidesOf=(files:Entry[]):{n:number;f:Entry}[]=>files.map(f=>({f,m:f.name.match(/^\/?ppt\/slides\/slide(\d+)\.xml$/)})).filter(x=>x.m).map(x=>({n:Number(x.m![1]),f:x.f})).sort((a,b)=>a.n-b.n);

// ── the places and what stands at each ──
export function officeParts(bytes:Uint8Array,how:{sheet?:string|number}={}):Parts{
 const {files,kind}=opened(bytes);const done=(parts:Part[],more:Partial<Parts>={}):Parts=>({kind,parts:parts.slice(0,MOST_PARTS),total:parts.length,...(parts.length>MOST_PARTS?{cut:true as const}:{}),...more});
 if(kind==='word'){const xml=dec(has(files,'word/document.xml')!.get());return done(paragraphs(xml,'w').map((p,i)=>({at:'p'+(i+1),text:p.text,...(inTable(xml,p.from)?{within:'table' as const}:{})})));}
 if(kind==='slides')return done(slidesOf(files).flatMap(({n,f})=>paragraphs(dec(f.get()),'a').map((p,i)=>({at:'s'+n+'.p'+(i+1),slide:n,text:p.text}))));
 const c=xlsxCells(files,how.sheet,MOST_PARTS);
 return {kind,sheets:c.sheets,sheet:c.sheet,parts:c.cells.map(x=>({at:x.at,text:x.value===null||x.value===undefined?'':String(x.value),...(x.formula?{formula:true as const}:{})})),total:c.cells.length,...(c.cut?{cut:true as const}:{})};
}

// ── a cell of a sheet, rewritten ──
const cellAt=(at:string):{col:number;row:number}=>{const m=at.match(/^([A-Z]{1,3})([1-9]\d{0,6})$/);if(!m)throw new Error('A cell is named by its column and row, as "B3"; "'+at+'" is not one.');
 const col=[...m[1]].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1,row=Number(m[2]);if(col>=16_384||row>1_048_576)throw new Error('"'+at+'" lies outside a sheet.');return {col,row};};
const colOf=(ref:string):number=>[...(ref.match(/^[A-Z]+/)?.[0]||'A')].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;
const NUMBER=/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
function setCell(xml:string,at:string,text:string,isDate:(style:number)=>boolean,from1904:boolean):string{
 const {col,row}=cellAt(at);const px=xml.match(/<(\w+:)?sheetData\b/)?.[1]||'';
 const body=(style:string):string=>{const t=text.trim();if(t==='')return '<'+px+'c r="'+at+'"'+style+'/>';
  const s=Number(style.match(/\d+/)?.[0]||0);
  if(isDate(s)&&/^\d{4}-\d{2}-\d{2}$/.test(t)){const ms=Date.parse(t+'T00:00:00Z');if(Number.isFinite(ms))return '<'+px+'c r="'+at+'"'+style+'><'+px+'v>'+(ms/86400_000+25569+(from1904?-1462:0))+'</'+px+'v></'+px+'c>';}
  if(NUMBER.test(t)&&!isDate(s)&&!/^-?0\d/.test(t)&&t.length<16)return '<'+px+'c r="'+at+'"'+style+'><'+px+'v>'+t+'</'+px+'v></'+px+'c>';
  return '<'+px+'c r="'+at+'"'+style+' t="inlineStr"><'+px+'is><'+px+'t xml:space="preserve">'+esc(text)+'</'+px+'t></'+px+'is></'+px+'c>';};
 const rowRe=/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;let before=-1,rowNo=0;
 for(const rm of xml.matchAll(rowRe)){rowNo=Number(rm[1].match(/\br="(\d+)"/)?.[1])||rowNo+1;
  if(rowNo<row)continue;if(rowNo>row){before=rm.index!;break;}
  const inner=rm[2]||'';let put=-1,n=-1,out:string|null=null;
  for(const cm of inner.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)){const ref=cm[1].match(/\br="([A-Z]+)\d+"/)?.[1];n=ref?colOf(ref):n+1;
   if(n===col){if(/<(?:\w+:)?f\b/.test(cm[2]||''))throw new Error('The cell '+at+' is worked out by a formula: a formula is not changed here.');
    const style=cm[1].match(/\bs="\d+"/)?.[0];out=inner.slice(0,cm.index!)+body(style?' '+style:'')+inner.slice(cm.index!+cm[0].length);break;}
   if(n>col){put=cm.index!;break;}}
  if(out===null)out=put<0?inner+body(''):inner.slice(0,put)+body('')+inner.slice(put);
  const open='<'+px+'row'+rm[1].replace(/\/$/,'')+'>';return xml.slice(0,rm.index!)+open+out+'</'+px+'row>'+xml.slice(rm.index!+rm[0].length);}
 const fresh='<'+px+'row r="'+row+'">'+body('')+'</'+px+'row>';
 if(before>=0)return xml.slice(0,before)+fresh+xml.slice(before);
 const end=xml.search(/<\/(?:\w+:)?sheetData>/);if(end>=0)return xml.slice(0,end)+fresh+xml.slice(end);
 const empty=xml.match(/<(\w+:)?sheetData\b[^>]*\/>/);if(empty)return xml.slice(0,empty.index!)+'<'+px+'sheetData>'+fresh+'</'+px+'sheetData>'+xml.slice(empty.index!+empty[0].length);
 throw new Error('The sheet has no place for cells: it cannot be changed here.');
}
// A workbook that is changed works its formulas out again when it is next opened: what they showed is no longer so.
function recalc(book:string):string{
 const cp=book.match(/<(\w+:)?calcPr\b([^>]*?)(\/?)>/);
 if(cp){if(/\bfullCalcOnLoad=/.test(cp[2]))return book;return book.slice(0,cp.index!)+'<'+(cp[1]||'')+'calcPr'+cp[2]+' fullCalcOnLoad="1"'+cp[3]+'>'+book.slice(cp.index!+cp[0].length);}
 for(const after of ['definedNames','externalReferences','functionGroups','sheets']){const m=book.match(new RegExp('<\\/(\\w+:)?'+after+'>'));if(m)return book.slice(0,m.index!+m[0].length)+'<'+(m[1]||'')+'calcPr fullCalcOnLoad="1"/>'+book.slice(m.index!+m[0].length);}
 return book;}

// ── the changes, made ──
export function officeEdit(bytes:Uint8Array,changes:unknown,how:{sheet?:string|number}={}):{bytes:Uint8Array;kind:string;changed:number;same:number}{
 const {files,kind}=opened(bytes);
 if(!Array.isArray(changes)||!changes.length)throw new Error('changes is a list of what is to stand where: [{at: "p3", text: "the new words"}] (file.parts({id}) gives the places).');
 if(changes.length>MOST_CHANGES)throw new Error('At most '+MOST_CHANGES+' changes at once.');
 const list:Change[]=changes.map((c,i)=>{const r=c as {at?:unknown;text?:unknown};
  if(!c||typeof c!=='object'||Array.isArray(c)||typeof r.at!=='string'||!r.at)throw new Error('Change '+(i+1)+' has no place: each is {at: "<a place>", text: "<the words>"}.');
  if(typeof r.text!=='string'&&typeof r.text!=='number')throw new Error('Change '+(i+1)+' (at '+r.at+') has no words: text is what is to stand there ("" empties it).');
  const text=String(r.text);if(text.length>MOST_TEXT)throw new Error('The words at '+r.at+' are longer than '+MOST_TEXT.toLocaleString('en')+' characters.');return {at:r.at,text};});
 const seen=new Set<string>();for(const c of list){if(seen.has(c.at))throw new Error('The place '+c.at+' is changed twice in one call.');seen.add(c.at);}
 const put=new Map<string,Uint8Array>();let changed=0,same=0;
 const inParas=(entry:Entry,ns:string,wanted:Map<number,Change>,label:(n:number)=>string):void=>{let xml=dec(entry.get());const ps=paragraphs(xml,ns);let did=false;
  for(const n of [...wanted.keys()].sort((a,b)=>b-a)){const p=ps[n-1];if(!p)throw new Error('There is no '+label(n)+': it has '+ps.length+' paragraph'+(ps.length===1?'':'s')+' of text (file.parts({id}) lists them).');
   const text=oneLine(wanted.get(n)!.text);if(text===p.text){same++;continue;}xml=xml.slice(0,p.from)+reworded(p,ns,text)+xml.slice(p.to);changed++;did=true;}
  if(did)put.set(entry.name,enc(xml));};
 if(kind==='word'){const wanted=new Map<number,Change>();
  for(const c of list){const m=c.at.match(/^p([1-9]\d{0,6})$/);if(!m)throw new Error('A paragraph of a Word file is named "p1", "p2", …; "'+c.at+'" is not one.');wanted.set(Number(m[1]),c);}
  inParas(has(files,'word/document.xml')!,'w',wanted,n=>'paragraph p'+n+' in the file');}
 else if(kind==='slides'){const by=new Map<number,Map<number,Change>>(),slides=slidesOf(files);
  for(const c of list){const m=c.at.match(/^s([1-9]\d{0,4})\.p([1-9]\d{0,5})$/);if(!m)throw new Error('A paragraph of a slide is named "s1.p1" (slide 1, its first paragraph); "'+c.at+'" is not one.');
   const s=Number(m[1]);if(!by.has(s))by.set(s,new Map());by.get(s)!.set(Number(m[2]),c);}
  for(const [s,wanted] of by){const sl=slides.find(x=>x.n===s);if(!sl)throw new Error('There is no slide '+s+': the presentation has '+slides.length+'.');inParas(sl.f,'a',wanted,n=>'paragraph s'+s+'.p'+n+' on slide '+s);}}
 else{const c=xlsxCells(files,how.sheet,0),entry=has(files,c.path);if(!entry)throw new Error('The sheet "'+c.sheet+'" cannot be read.');
  const styles=dec((has(files,'xl/styles.xml')||{get:()=>new Uint8Array()}).get());
  const custom=Object.fromEntries([...styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].map(m=>[m[1],unescapeXml(m[2])]));
  const dateId=(id:number):boolean=>(id>=14&&id<=22)||(id>=27&&id<=36)||(id>=45&&id<=47)||(id>=50&&id<=58)||(custom[id]!==undefined&&/[ymdhs]/i.test(custom[id].replace(/"[^"]*"|\[[^\]]*\]|\\./g,'')));
  const xf=[...(styles.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0]||'').matchAll(/<xf\b([^>]*)>/g)].map(m=>dateId(Number(m[1].match(/\bnumFmtId="(\d+)"/)?.[1]||0)));
  const now=new Map(xlsxCells(files,how.sheet,Infinity).cells.map(x=>[x.at,x.value===null||x.value===undefined?'':String(x.value)]));
  let xml=dec(entry.get());
  for(const ch of list){cellAt(ch.at);if((now.get(ch.at)??'')===ch.text.trim()){same++;continue;}xml=setCell(xml,ch.at,ch.text,s=>!!xf[s],c.from1904);changed++;}
  if(changed){put.set(entry.name,enc(xml));const book=has(files,'xl/workbook.xml')!;put.set(book.name,enc(recalc(dec(book.get()))));}}
 if(!changed)return {bytes,kind,changed:0,same};
 return {bytes:zipWrite(files.map(f=>({name:f.name,bytes:put.get(f.name)||f.get()}))),kind,changed,same};
}
