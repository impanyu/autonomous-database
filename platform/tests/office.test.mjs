// The words of an Office file changed in place (office.ts, drive.ts: file.parts, file.edit): only the words change,
// every other part of the file is as it was, the file is one version on, and what cannot be changed so is said.
import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';import {zip,xlsx,docx,pptx} from './_office.mjs';
const {at}=scratch('office-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),layers=await at('layers'),files=await at('files'),office=await at('office'),readers=await at('readers');
files.useFileStore(files.memoryStore());const db=await openDb({memory:true});const s=await serve(db,{});test.after(async()=>{await s.close();await db.close();});
await access.firstAdmin(db);const boss=layers.callerFor('work','user:admin');for(const id of ['amy','bo'])await access.addUser(db,boss,{id,name:id,role:'member'});
const key={};for(const id of ['amy','bo'])key[id]=await access.issueKey(db,boss,id);key.reads=(await access.newKey(db,boss,'amy',{readOnly:true})).key;const url='http://127.0.0.1:'+s.port;
const send=async(who,name,body)=>{const r=await fetch(url+'/files?name='+encodeURIComponent(name)+'&at=mine',{method:'POST',headers:{authorization:'Bearer '+key[who]},body});const j=await r.json();assert.ok(j.ok,j.error);return j.file;};
const call=async(who,method,args)=>{const r=await fetch(url+'/call',{method:'POST',headers:{authorization:'Bearer '+key[who],'content-type':'application/json'},body:JSON.stringify({method,args})});const j=await r.json();if(!j.ok)throw new Error(j.error);return j.result;};
const bytesOf=async(who,id,q='')=>new Uint8Array(await (await fetch(url+'/files/'+encodeURIComponent(id)+q,{headers:{authorization:'Bearer '+key[who]}})).arrayBuffer());
const dec=b=>new TextDecoder().decode(b);const inside=(bytes,name)=>dec(readers.unzip(bytes).find(f=>f.name===name).get());
// A workbook with a title above its header, a date, a formula and a cell left out of a row.
const book2=zip([['[Content_Types].xml','<Types/>'],['docProps/app.xml','<Properties>kept as it is</Properties>'],
 ['xl/workbook.xml','<workbook xmlns:r="x"><sheets><sheet name="Fees" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="all">Fees!$A$1</definedName></definedNames></workbook>'],
 ['xl/_rels/workbook.xml.rels','<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'],
 ['xl/sharedStrings.xml','<sst><si><t>Vessel</t></si><si><t>Fee</t></si><si><t>Since</t></si><si><t>Tug</t></si></sst>'],
 ['xl/styles.xml','<styleSheet><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="2"/></cellXfs></styleSheet>'],
 ['xl/worksheets/sheet1.xml','<worksheet><dimension ref="A1:D4"/><sheetData><row r="1" spans="1:4"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>'
  +'<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" s="2"><v>120</v></c><c r="C2" s="1"><v>45292</v></c><c r="D2"><f>B2*2</f><v>240</v></c></row><row r="4"><c r="A4" t="inlineStr"><is><t>Barge</t></is></c><c r="C4" s="1"><v>45293</v></c></row></sheetData><pageMargins left="1"/></worksheet>']]);
const word=await send('amy','handbook.docx',docx),deck=await send('amy','review.pptx',pptx),book=await send('amy','fees.xlsx',book2),plain=await send('amy','note.txt','words\n');

test('a Word file: its paragraphs have places, one is reworded, and the rest of the file is as it was',async()=>{
 const p=await call('amy','file.parts',{id:word.id});assert.equal(p.kind,'word');
 assert.deepEqual(p.parts.map(x=>[x.at,x.text,x.within||'']),[['p1','Depot handbook',''],['p2','Every depot opens at eight & closes at six.',''],['p3','Keys are signed for at the desk.',''],['p4','Depot','table'],['p5','Staff','table'],['p6','North','table'],['p7','12','table']]);
 const before=await bytesOf('amy',word.id);
 const r=await call('amy','file.edit',{id:word.id,version:p.version,changes:[{at:'p2',text:'Every depot opens at seven <sharp> & closes at six.'},{at:'p7',text:'14'},{at:'p1',text:'Depot handbook'}]});
 assert.deepEqual([r.changed,r.same,r.version>word.version],[2,1,true]);
 const after=await bytesOf('amy',word.id),xml=inside(after,'word/document.xml');
 assert.match(xml,/<w:pStyle w:val="Heading1"\/>/,'the look of a paragraph stays');assert.match(xml,/opens at seven &lt;sharp&gt; &amp; closes/);assert.equal((xml.match(/<w:tbl>/g)||[]).length,1);
 assert.equal(inside(after,'[Content_Types].xml'),inside(before,'[Content_Types].xml'));
 assert.deepEqual((await call('amy','file.look',{id:word.id})).rows.slice(0,3).map(x=>x.text),['Depot handbook','Every depot opens at seven <sharp> & closes at six.','Keys are signed for at the desk.']);
 assert.deepEqual((await call('amy','file.look',{id:word.id,how:{table:1}})).rows,[{depot:'North',staff:'14'}]);
 const vs=(await call('amy','file.versions',{id:word.id})).versions;assert.equal(vs.length,2);assert.match(vs[0].why,/2 places reworded/);
 assert.match(inside(await bytesOf('amy',word.id,'?version='+vs[1].version),'word/document.xml'),/opens at eight/,'the earlier content is still there');
 const found=await call('amy','file.find',{q:'seven'});assert.deepEqual(found.rows.map(x=>x.id),[word.id],'the file is found by its new words');
});
test('a presentation: a paragraph of a slide is reworded; a workbook: cells are changed, added, emptied, and a formula is left alone',async()=>{
 const p=await call('amy','file.parts',{id:deck.id});assert.deepEqual(p.parts.map(x=>[x.at,x.slide,x.text]),[['s1.p1',1,'The year in short'],['s1.p2',1,'Sales up 12% in the north'],['s1.p3',1,'Flat in the south'],['s2.p1',2,'What comes next'],['s2.p2',2,'A depot in the east'],['s2.p3',2,'Longer hours on Saturdays']]);
 assert.equal((await call('amy','file.edit',{id:deck.id,changes:[{at:'s2.p1',text:'What comes\nnext year'},{at:'s1.p3',text:'Down 2% in the south'}]})).changed,2);
 assert.deepEqual((await call('amy','file.look',{id:deck.id})).rows,[{slide:1,title:'The year in short',text:'Sales up 12% in the north\nDown 2% in the south'},{slide:2,title:'What comes next year',text:'A depot in the east\nLonger hours on Saturdays'}]);
 const c=await call('amy','file.parts',{id:book.id});assert.deepEqual([c.kind,c.sheets,c.sheet],['workbook',['Fees'],'Fees']);
 assert.deepEqual(c.parts.map(x=>[x.at,x.text,!!x.formula]),[['A1','Vessel',false],['B1','Fee',false],['C1','Since',false],['A2','Tug',false],['B2','120',false],['C2','2024-01-01',false],['D2','240',true],['A4','Barge',false],['C4','2024-01-02',false]]);
 const before=await bytesOf('amy',book.id);
 const r=await call('amy','file.edit',{id:book.id,changes:[{at:'A2',text:'Tug & tow'},{at:'B2',text:'135.5'},{at:'C2',text:'2024-03-01'},{at:'B4',text:'80'},{at:'A3',text:'Ferry'},{at:'D1',text:'Twice'},{at:'A6',text:'007'},{at:'C4',text:''},{at:'A1',text:'Vessel'}]});
 assert.deepEqual([r.changed,r.same],[8,1]);const after=await bytesOf('amy',book.id),sheet=inside(after,'xl/worksheets/sheet1.xml');
 assert.deepEqual((await call('amy','file.parts',{id:book.id})).parts.map(x=>[x.at,x.text]),[['A1','Vessel'],['B1','Fee'],['C1','Since'],['D1','Twice'],['A2','Tug & tow'],['B2','135.5'],['C2','2024-03-01'],['D2','240'],['A3','Ferry'],['A4','Barge'],['B4','80'],['A6','007']]);
 assert.match(sheet,/<c r="B2" s="2"><v>135\.5<\/v><\/c>/,'a number stays a number, in the look the cell had');assert.match(sheet,/<c r="C2" s="1"><v>45352<\/v><\/c>/,'a day stays a day');
 assert.match(sheet,/<c r="D2"><f>B2\*2<\/f><v>240<\/v><\/c>/,'the formula is as it was');assert.match(sheet,/<c r="A6" t="inlineStr">/,'"007" is words, not the number 7');
 assert.match(sheet,/<row r="1" spans="1:4">/);assert.match(sheet,/<pageMargins left="1"\/>/);assert.ok(sheet.indexOf('r="3"')<sheet.indexOf('r="4"')&&sheet.indexOf('r="4"')<sheet.indexOf('r="6"'),'rows stay in their order');
 assert.match(inside(after,'xl/workbook.xml'),/<\/definedNames><calcPr fullCalcOnLoad="1"\/>/,'the formulas are worked out again when it is opened');
 for(const n of ['docProps/app.xml','xl/styles.xml','xl/sharedStrings.xml','xl/_rels/workbook.xml.rels'])assert.equal(inside(after,n),inside(before,n),n+' is untouched');
 assert.deepEqual(readers.unzip(after).map(f=>f.name),readers.unzip(before).map(f=>f.name),'the same parts in the same order');
 await assert.rejects(call('amy','file.edit',{id:book.id,changes:[{at:'D2',text:'5'}]}),/worked out by a formula/);
});
test('what cannot be done is refused in plain words, and nothing is changed by a refused call',async()=>{
 const v=(await call('amy','file.parts',{id:word.id})).version;const plainly=re=>e=>{assert.match(e.message,re);assert.doesNotMatch(e.message,/undefined|NaN|Cannot read|\[object/);return true;};
 await assert.rejects(call('amy','file.edit',{id:word.id,changes:[{at:'p99',text:'x'}]}),plainly(/no paragraph p99.*has 7 paragraphs/));
 await assert.rejects(call('amy','file.edit',{id:word.id,changes:[{at:'B3',text:'x'}]}),plainly(/named "p1", "p2"/));
 await assert.rejects(call('amy','file.edit',{id:word.id,changes:[]}),plainly(/changes is a list/));await assert.rejects(call('amy','file.edit',{id:word.id}),plainly(/changes is a list/));
 await assert.rejects(call('amy','file.edit',{id:word.id,changes:[{at:'p1'}]}),plainly(/has no words/));await assert.rejects(call('amy','file.edit',{id:word.id,changes:[{text:'x'}]}),plainly(/has no place/));
 await assert.rejects(call('amy','file.edit',{id:word.id,changes:[{at:'p1',text:'a'},{at:'p1',text:'b'}]}),plainly(/changed twice/));
 await assert.rejects(call('amy','file.edit',{id:word.id,version:1,changes:[{at:'p1',text:'x'}]}),plainly(/has changed since its words were read/));
 await assert.rejects(call('amy','file.edit',{id:deck.id,changes:[{at:'s9.p1',text:'x'}]}),plainly(/no slide 9: the presentation has 2/));
 await assert.rejects(call('amy','file.edit',{id:book.id,changes:[{at:'b3',text:'x'}]}),plainly(/named by its column and row/));
 await assert.rejects(call('amy','file.edit',{id:book.id,how:{sheet:'Nope'},changes:[{at:'A1',text:'x'}]}),plainly(/no sheet "Nope"/));
 await assert.rejects(call('amy','file.parts',{id:plain.id}),plainly(/only in a Word file/));await assert.rejects(call('amy','file.edit',{id:plain.id,changes:[{at:'p1',text:'x'}]}),plainly(/only in a Word file/));
 await assert.rejects(call('bo','file.parts',{id:word.id}),e=>!/undefined/.test(e.message));await assert.rejects(call('bo','file.edit',{id:word.id,changes:[{at:'p1',text:'x'}]}),e=>!/undefined/.test(e.message));
 await assert.rejects(call('reads','file.edit',{id:word.id,changes:[{at:'p1',text:'x'}]}),e=>!/undefined/.test(e.message));
 assert.equal((await call('amy','file.parts',{id:word.id})).version,v,'no refused call moved the file on');
 const same=await call('amy','file.edit',{id:word.id,changes:[{at:'p1',text:'Depot handbook'}]});assert.deepEqual([same.changed,same.unchanged,same.version],[0,true,v]);
});
test('a paragraph that holds a text box is not a place; a zip written here is read back whole',()=>{
 const odd=zip([['word/document.xml','<w:document><w:body><w:p><w:r><w:t>Outer</w:t></w:r><w:r><w:txbxContent><w:p><w:r><w:t>Inner box</w:t></w:r></w:p></w:txbxContent></w:r></w:p><w:p/><w:p><w:pPr><w:jc w:val="center"/></w:pPr></w:p><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold </w:t></w:r><w:r><w:t>and plain</w:t></w:r><w:r><w:tab/></w:r></w:p></w:body></w:document>']]);
 assert.deepEqual(office.officeParts(odd).parts.map(p=>[p.at,p.text]),[['p1','Bold and plain']],'neither the paragraph around a text box nor the one in it');
 const out=office.officeEdit(odd,[{at:'p1',text:'New words'}]);const xml=dec(readers.unzip(out.bytes)[0].get());
 assert.match(xml,/<w:r><w:rPr><w:b\/><\/w:rPr><w:t xml:space="preserve">New words<\/w:t><\/w:r><w:r><w:t><\/w:t><\/w:r><w:r><w:tab\/><\/w:r>/);assert.match(xml,/<w:t>Outer<\/w:t>/);assert.match(xml,/<w:t>Inner box<\/w:t>/);
 const big=new Uint8Array(70000).map((_,i)=>i%251),z=office.zipWrite([{name:'a/',bytes:new Uint8Array()},{name:'a/ü.bin',bytes:big},{name:'empty.txt',bytes:new Uint8Array()}]);
 const back=readers.unzip(z);assert.deepEqual(back.map(f=>[f.name,f.size]),[['a/ü.bin',70000],['empty.txt',0]]);assert.deepEqual(back[0].get(),big);
 assert.equal(office.officeKind(new Uint8Array([1,2,3])),null);assert.throws(()=>office.officeParts(new Uint8Array([0xd0,0xcf,0x11,0xe0])),/old Office kind/);
});
