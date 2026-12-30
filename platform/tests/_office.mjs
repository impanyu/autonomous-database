// Small Office files and a zip, made here for the tests that read them: a workbook of two sheets, a Word file with a
// table, a presentation of two slides, and a zip holding a table and a note.
import {deflateRawSync} from 'node:zlib';import {crc32} from 'node:zlib';
const enc=s=>new TextEncoder().encode(s);
export function zip(files){const parts=[],dir=[];let at=0;
 for(const [name,body,packed=true] of files){const raw=Buffer.from(typeof body==='string'?enc(body):body),data=packed?deflateRawSync(raw):raw,n=Buffer.from(name);
  const head=Buffer.alloc(30);head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);head.writeUInt16LE(0x800,6);head.writeUInt16LE(packed?8:0,8);head.writeUInt32LE(crc32(raw),14);head.writeUInt32LE(data.length,18);head.writeUInt32LE(raw.length,22);head.writeUInt16LE(n.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(packed?8:0,10);c.writeUInt32LE(crc32(raw),16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(raw.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(at,42);
  parts.push(head,n,data);dir.push(c,n);at+=30+n.length+data.length;}
 const d=Buffer.concat(dir),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(d.length,12);end.writeUInt32LE(at,16);
 return new Uint8Array(Buffer.concat([...parts,d,end]));}
const cell=(r,v)=>typeof v==='number'?'<c r="'+r+'"><v>'+v+'</v></c>':'<c r="'+r+'" t="inlineStr"><is><t>'+String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</t></is></c>';
const sheet=rows=>'<worksheet><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>cell(String.fromCharCode(65+j)+(i+1),v)).join('')+'</row>').join('')+'</sheetData></worksheet>';
export const xlsx=zip([['[Content_Types].xml','<Types/>'],
 ['xl/workbook.xml','<workbook xmlns:r="x"><sheets><sheet name="Budget" sheetId="1" r:id="rId1"/><sheet name="Staff" sheetId="2" r:id="rId2"/></sheets></workbook>'],
 ['xl/_rels/workbook.xml.rels','<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'],
 ['xl/styles.xml','<styleSheet><cellXfs count="1"><xf numFmtId="0"/></cellXfs></styleSheet>'],
 ['xl/worksheets/sheet1.xml',sheet([['Item','Quarter','Planned','Spent'],['Rent','Q1',12000,12000],['Travel','Q1',3000,2150.5],['Rent','Q2',12000,12000],['Travel','Q2',3000,3890],['Training','Q2',1500,0]])],
 ['xl/worksheets/sheet2.xml',sheet([['Name','Team'],['Ada','Ops'],['Bo','Sales']])]]);
const para=(t,style)=>'<w:p>'+(style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':'')+'<w:r><w:t xml:space="preserve">'+t+'</w:t></w:r></w:p>';
export const docx=zip([['[Content_Types].xml','<Types/>'],['word/document.xml','<w:document><w:body>'+para('Depot handbook','Heading1')+para('Every depot opens at eight &amp; closes at six.')+para('Keys are signed for at the desk.')
 +'<w:tbl><w:tr><w:tc>'+para('Depot')+'</w:tc><w:tc>'+para('Staff')+'</w:tc></w:tr><w:tr><w:tc>'+para('North')+'</w:tc><w:tc>'+para('12')+'</w:tc></w:tr></w:tbl></w:body></w:document>']]);
const slide=(title,lines)=>'<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>'+title+'</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:txBody>'+lines.map(l=>'<a:p><a:r><a:t>'+l+'</a:t></a:r></a:p>').join('')+'</p:txBody></p:sp></p:spTree></p:cSld></p:sld>';
export const pptx=zip([['[Content_Types].xml','<Types/>'],['ppt/presentation.xml','<p:presentation/>'],['ppt/slides/slide2.xml',slide('What comes next',['A depot in the east','Longer hours on Saturdays'])],['ppt/slides/slide1.xml',slide('The year in short',['Sales up 12% in the north','Flat in the south'])]]);
export const pack=zip([['data/orders.csv','order,amount\nA1,10\nA2,25.5\n'],['readme.txt','Orders of the week.\nSent on Friday.\n'],['__MACOSX/._x','junk']]);
