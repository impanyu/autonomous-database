import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {deflateRawSync,gzipSync,crc32} from 'node:zlib';import {scratch} from './_emit.mjs';
// One reader for what a file holds and what a source answers (readers.ts): a page's table, links and words, XML, a
// workbook, a zip, a PDF, a Word file — and a source that is only described can ask page after page, and post.
process.env.PLATFORM_LOCAL_SOURCES='on';
const {at}=scratch('readers-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),r=await at('readers'),imp=await at('import');
const db=await openDb({memory:true});const boss=layers.callerFor('work','user:admin');const call=(tool,args)=>o.callTool(db,boss,tool,args);
const enc=s=>new TextEncoder().encode(s);

// ── the files, made here ──
function zip(files){const parts=[],dir=[];let at=0;
 for(const [name,body,packed=true] of files){const raw=Buffer.from(typeof body==='string'?enc(body):body),data=packed?deflateRawSync(raw):raw,n=Buffer.from(name);
  const head=Buffer.alloc(30);head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);head.writeUInt16LE(0x800,6);head.writeUInt16LE(packed?8:0,8);head.writeUInt32LE(crc32(raw),14);head.writeUInt32LE(data.length,18);head.writeUInt32LE(raw.length,22);head.writeUInt16LE(n.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(packed?8:0,10);c.writeUInt32LE(crc32(raw),16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(raw.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(at,42);
  parts.push(head,n,data);dir.push(c,n);at+=30+n.length+data.length;}
 const d=Buffer.concat(dir),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(d.length,12);end.writeUInt32LE(at,16);
 return new Uint8Array(Buffer.concat([...parts,d,end]));}
const xlsx=zip([
 ['[Content_Types].xml','<Types/>'],
 ['xl/workbook.xml','<workbook xmlns:r="x"><sheets><sheet name="Notes" sheetId="1" r:id="rId1"/><sheet name="Ports 2024" sheetId="2" r:id="rId2"/></sheets></workbook>'],
 ['xl/_rels/workbook.xml.rels','<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'],
 ['xl/sharedStrings.xml','<sst><si><t>Port</t></si><si><t>Country</t></si><si><t>TEU</t></si><si><t>Opened</t></si><si><r><t>Rotter</t></r><r><t>dam</t></r></si><si><t>NL</t></si><si><t>Singapore</t></si><si><t>SG</t></si><si><t>Container ports &amp; their traffic</t></si></sst>'],
 ['xl/styles.xml','<styleSheet><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>'],
 ['xl/worksheets/sheet1.xml','<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Only a note</t></is></c></row></sheetData></worksheet>'],
 ['xl/worksheets/sheet2.xml','<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>8</v></c></row><row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" t="s"><v>1</v></c><c r="C3" t="s"><v>2</v></c><c r="D3" t="s"><v>3</v></c></row>'
  +'<row r="4"><c r="A4" t="s"><v>4</v></c><c r="B4" t="s"><v>5</v></c><c r="C4"><v>13400000</v></c><c r="D4" s="1"><v>45292</v></c></row><row r="5"><c r="A5" t="s"><v>6</v></c><c r="B5" t="s"><v>7</v></c><c r="C5"><v>39000000.5</v></c><c r="D5" s="1"><v>25569</v></c></row></sheetData></worksheet>']]);
const docx=zip([['word/document.xml','<w:document><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Harbour </w:t></w:r><w:r><w:t>fees</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Fees are set each year &amp; published.</w:t></w:r></w:p>'
 +'<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Vessel</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Fee</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Tug</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>120</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Barge</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>80</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>']]);
// A PDF of two pages, written by hand: one font, lines of words at places on the page.
function pdf(pages){const objs=[];const add=s=>{objs.push(s);return objs.length;};
 const font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');const kids=[];const pagesId=objs.length+1+pages.length*2;
 for(const lines of pages){const body='BT /F1 11 Tf '+lines.map(([x,y,t])=>'1 0 0 1 '+x+' '+y+' Tm ('+t.replace(/[()\\]/g,'\\$&')+') Tj').join(' ')+' ET';
  const c=add('<< /Length '+body.length+' >>\nstream\n'+body+'\nendstream');kids.push(add('<< /Type /Page /Parent '+pagesId+' 0 R /MediaBox [0 0 612 792] /Contents '+c+' 0 R /Resources << /Font << /F1 '+font+' 0 R >> >> >>'));}
 add('<< /Type /Pages /Kids ['+kids.map(k=>k+' 0 R').join(' ')+'] /Count '+kids.length+' >>');const root=add('<< /Type /Catalog /Pages '+pagesId+' 0 R >>');
 let out='%PDF-1.4\n';const offs=[];objs.forEach((s,i)=>{offs.push(out.length);out+=(i+1)+' 0 obj\n'+s+'\nendobj\n';});
 const x=out.length;out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+offs.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objs.length+1)+' /Root '+root+' 0 R >>\nstartxref\n'+x+'\n%%EOF\n';
 return enc(out);}
const report=pdf([[[72,720,'Annual report of the harbour board'],[72,690,'Vessel'],[300,690,'Calls'],[72,672,'Tug'],[300,672,'412'],[72,654,'Barge'],[300,654,'97']],[[72,720,'Dredging was completed in March.']]]);
const page='<!doctype html><html><head><title>Ports</title><style>p{color:red}</style><script>var hidden="not shown";</script></head><body><h1>Ports of the region</h1><p>Traffic by port, <a href="/files/ports.xlsx">as a workbook</a> or <a href="report.pdf">the report</a>.</p>'
 +'<table><tr><td>a</td><td>b</td></tr></table><table><caption>Container traffic</caption><thead><tr><th>Port</th><th>Country</th><th>TEU</th></tr></thead><tbody><tr><td><a href="/port/rotterdam">Rotterdam</a></td><td>NL</td><td>13,400,000</td></tr><tr><td><a href="/port/singapore">Singapore</a></td><td>SG</td><td>39,000,000</td></tr><tr><td><a href="/port/antwerp">Antwerp</a></td><td>BE</td><td>12,500,000</td></tr></tbody></table></body></html>';
const feed='<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>Harbour news</title><item><title>Dredging &amp; depth</title><link>https://example.org/1</link><dc:creator>Ina</dc:creator><category>works</category><category>depth</category></item>'
 +'<item><title><![CDATA[New <crane>]]></title><link>https://example.org/2</link><dc:creator>Otto</dc:creator><enclosure url="https://example.org/c.jpg" length="10"/></item></channel></rss>';

test('the reader says what the bytes are and reads them as rows',async()=>{
 const sheet=await r.read(xlsx,'ports.xlsx',{sheet:'ports'});assert.equal(sheet.format,'xlsx');assert.deepEqual(sheet.columns,['port','country','teu','opened']);
 assert.deepEqual(sheet.rows,[{port:'Rotterdam',country:'NL',teu:13400000,opened:'2024-01-01'},{port:'Singapore',country:'SG',teu:39000000.5,opened:'1970-01-01'}]);
 assert.deepEqual((await r.read(xlsx,'')).rows,[{column_1:'Only a note'}]);assert.deepEqual((await r.read(xlsx,'x',{sheet:2})).rows.length,2);
 await assert.rejects(r.read(xlsx,'x',{sheet:'tariffs'}),/no sheet "tariffs"\. Its sheets: Notes, Ports 2024/);
 const words=await r.read(docx,'fees.docx');assert.deepEqual(words.rows,[{line:1,text:'Harbour fees',heading:1},{line:2,text:'Fees are set each year & published.'},{line:3,text:'Vessel\tFee'},{line:4,text:'Tug\t120'},{line:5,text:'Barge\t80'}]);
 assert.deepEqual((await r.read(docx,'fees.docx',{table:1})).rows,[{vessel:'Tug',fee:'120'},{vessel:'Barge',fee:'80'}]);
 const lines=await r.read(report,'report.pdf');assert.equal(lines.format,'pdf');
 assert.deepEqual(lines.rows,[{page:1,line:1,text:'Annual report of the harbour board'},{page:1,line:2,text:'Vessel\tCalls'},{page:1,line:3,text:'Tug\t412'},{page:1,line:4,text:'Barge\t97'},{page:2,line:1,text:'Dredging was completed in March.'}]);
 const table=await r.read(enc(page),'ports.html',{url:'https://ports.example/list'});assert.equal(table.rows.length,3);assert.equal(table.rows[0].port,'Rotterdam');assert.equal(table.rows[1].teu,39000000);
 assert.ok(Object.values(table.rows[0]).includes('https://ports.example/port/rotterdam'));
 assert.deepEqual((await r.read(enc(page),'',{table:'container'})).rows.length,3);await assert.rejects(r.read(enc(page),'',{table:9}),/has 2 tables \(1: .*2: Container traffic\)/);
 const links=await r.read(enc(page),'',{read:'links',url:'https://ports.example/list/'});assert.deepEqual(links.rows.slice(0,2),[{text:'as a workbook',href:'https://ports.example/files/ports.xlsx'},{text:'the report',href:'https://ports.example/list/report.pdf'}]);
 const text=await r.read(enc(page),'',{read:'text'});assert.deepEqual(text.rows.slice(0,2).map(x=>x.text),['Ports','Ports of the region']);assert.ok(!JSON.stringify(text.rows).includes('not shown'));
 const items=await r.read(enc(feed),'news.rss');assert.equal(items.format,'xml');assert.equal(items.rows.length,2);
 assert.deepEqual(items.rows[0],{title:'Dredging & depth',link:'https://example.org/1',dc_creator:'Ina',category:['works','depth'],enclosure_url:null,enclosure_length:null});
 assert.equal(items.rows[1].title,'New <crane>');assert.equal(items.rows[1].enclosure_url,'https://example.org/c.jpg');
 assert.deepEqual((await r.read(enc('<urlset><url><loc>https://a.example/1</loc><lastmod>2026-01-02</lastmod></url><url><loc>https://a.example/2</loc></url></urlset>'),'sitemap.xml')).rows.map(x=>x.loc),['https://a.example/1','https://a.example/2']);
 // packed: a zip names its one data file, or is told which; gzip is undone
 const packed=zip([['readme.txt','About these files'],['data/ports.csv','port,teu\nRotterdam,13400000\n'],['data/small.csv','a,b\n1,2\n'],['__MACOSX/._x','']]);
 assert.deepEqual((await r.read(packed,'ports.zip')).rows,[{port:'Rotterdam',teu:'13400000'}]);assert.deepEqual((await r.read(packed,'ports.zip',{entry:'small.csv'})).rows,[{a:'1',b:'2'}]);
 await assert.rejects(r.read(packed,'ports.zip',{entry:'none.csv'}),/holds no "none.csv"\. It holds: readme.txt, data\/ports.csv/);
 assert.deepEqual((await r.read(new Uint8Array(gzipSync('port,teu\nAntwerp,12500000\n')),'ports.csv.gz')).rows,[{port:'Antwerp',teu:'12500000'}]);
 assert.deepEqual((await r.read(enc('{"data":{"items":[{"a":1}]}}'),'x.json',{rows:'data.items'})).rows,[{a:1}]);
 await assert.rejects(r.read(new Uint8Array([0xd0,0xcf,0x11,0xe0,1,2]),'old.xls'),/old Office kind/);await assert.rejects(r.read(report,'x.pdf',{read:'table'}),/read as its words/);
 await assert.rejects(r.read(enc('a,b'),'x',{format:'parquet'}),/format is one of/);
 assert.deepEqual((await r.read(enc('Ingredient~Form~No\nBUDESONIDE~CAPSULE~001\nALBUMIN~INJECTABLE~007\n'),'products.txt',{separator:'~'})).rows,[{ingredient:'BUDESONIDE',form:'CAPSULE',no:'001'},{ingredient:'ALBUMIN',form:'INJECTABLE',no:'007'}]);
 await assert.rejects(r.read(enc('a,b'),'x.csv',{separator:'ab'}),/separator is the one character/);
});

test('a file that is sent: a workbook is a table, a PDF and a Word file are found by what they say, a part is named with how',async()=>{
 const book=await imp.keep(db,boss,{name:'ports.xlsx',bytes:xlsx}),rep=await imp.keep(db,boss,{name:'annual.pdf',bytes:report}),fees=await imp.keep(db,boss,{name:'fees.docx',bytes:docx});
 assert.equal((await call('file.get',{id:rep.id})).format,undefined);
 assert.deepEqual((await call('file.list',{q:'dredging'})).rows.map(x=>x.id),[rep.id]);assert.deepEqual((await call('file.list',{q:'barge'})).rows.map(x=>x.id).sort(),[rep.id,fees.id].sort());
 const seen=await call('file.inspect',{id:book.id,how:{sheet:'Ports 2024'},class:'port'});assert.equal(seen.format,'xlsx');assert.equal(seen.rows,2);assert.equal(seen.key,'port');assert.match(seen.next,/how: \{"sheet":"Ports 2024"\}/);
 await call('class.define',{source:seen.definition,reason:'from the workbook'});
 assert.equal((await call('port.import',{file:book.id,how:{sheet:'Ports 2024'},reason:'the ports'})).created,2);assert.equal((await call('port.get',{id:'Rotterdam'})).teu,13400000);
 assert.equal((await call('file.inspect',{id:fees.id,how:{table:1}})).rows,2);assert.equal((await call('file.inspect',{id:rep.id})).rows,5);
 await assert.rejects(call('file.inspect',{id:book.id,how:{page:2}}),/"page" is not one of them/);
});

// ── a stand-in for the outside world ──
const asked=[];const server=createServer((req,res)=>{const u=new URL(req.url,'http://x');const send=(type,body,more={})=>{res.writeHead(200,{'content-type':type,...more});res.end(body);};
 let posted='';req.on('data',d=>posted+=d);req.on('end',()=>{asked.push({path:u.pathname+u.search,method:req.method,posted});
  if(u.pathname==='/robots.txt')return send('text/plain','User-agent: *\nAllow: /\n');
  if(u.pathname==='/list')return send('text/html; charset=utf-8',page);if(u.pathname==='/news')return send('application/rss+xml',feed);
  if(u.pathname==='/files/ports.xlsx')return send('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xlsx);if(u.pathname==='/files/report')return send('application/pdf',report);
  if(u.pathname==='/files/all.zip')return send('application/zip',zip([['ports.csv','port,teu\nRotterdam,13400000\n']]));
  const all=Array.from({length:23},(_,i)=>({id:'v'+(i+1),n:i+1}));
  if(u.pathname==='/numbered'){const p=Number(u.searchParams.get('page')||1);return send('application/json',JSON.stringify({items:all.slice((p-1)*10,p*10)}));}
  if(u.pathname==='/strict'){const f=Number(u.searchParams.get('skip')||0);if(f>=20){res.writeHead(404,{'content-type':'application/json'});return res.end('{"error":"No matches found"}');}return send('application/json',JSON.stringify(all.slice(0,20).slice(f,f+10)));}
  if(u.pathname==='/offset'){const f=Number(u.searchParams.get('skip')||0);return send('application/json',JSON.stringify(all.slice(f,f+10)));}
  if(u.pathname==='/marked'){const f=Number(u.searchParams.get('after')||0);return send('application/json',JSON.stringify({items:all.slice(f,f+10),meta:{cursor:f+10<all.length?String(f+10):null}}));}
  if(u.pathname==='/linked'){const f=Number(u.searchParams.get('from')||0);return send('application/json',JSON.stringify({items:all.slice(f,f+10),links:{next:f+10<all.length?'/linked?from='+(f+10):null}}));}
  if(u.pathname==='/headed'){const f=Number(u.searchParams.get('from')||0);return send('application/json',JSON.stringify(all.slice(f,f+10)),f+10<all.length?{link:'</headed?from=0>; rel="prev", </headed?from='+(f+10)+'>; rel="next"'}:{});}
  if(u.pathname==='/away')return send('application/json',JSON.stringify({items:all.slice(0,10),links:{next:'https://elsewhere.example/more'}}));
  if(u.pathname==='/same')return send('application/json',JSON.stringify({items:all.slice(0,10)}));
  if(u.pathname==='/search'&&req.method==='POST'){const b=JSON.parse(posted||'{}');return send('application/json',JSON.stringify({hits:all.filter(x=>x.n<=Number(b.most||0)).map(x=>({...x,kind:b.kind}))}));}
  res.writeHead(404);res.end('no');});});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;
test.after(async()=>{server.close();await db.close();});

test('a source that is only described reads pages, feeds, workbooks, zips and PDFs, asks page after page, and posts',async()=>{
 await call('source.create',{id:'harbour',data:{title:'Harbour board',base,licence:'CC0',status:'on',pace_ms:0,fresh_s:0,operations:{
  ports:{path:'/list',table:'container',means:'Container traffic by port'},links:{path:'/list',read:'links'},words:{path:'/list',read:'text'},news:{path:'/news'},
  book:{path:'/files/ports.xlsx',sheet:2},report:{path:'/files/report'},packed:{path:'/files/all.zip'},
  numbered:{path:'/numbered',rows:'items',pages:{param:'page'}},offset:{path:'/offset',pages:{param:'skip',by:10}},strict:{path:'/strict',pages:{param:'skip',by:10}},marked:{path:'/marked',rows:'items',pages:{next:'meta.cursor',param:'after'}},
  linked:{path:'/linked',rows:'items',pages:{next:'links.next'}},headed:{path:'/headed',pages:{next:'header:Link'}},away:{path:'/away',rows:'items',pages:{next:'links.next'}},same:{path:'/same',rows:'items',pages:{param:'page'}},
  two:{path:'/numbered',rows:'items',pages:{param:'page',max:2}},
  search:{path:'/search',post:{kind:'vessel'},rows:'hits',params:[{name:'most',in:'body',type:'integer',required:true}]}}},reason:'to try'});
 const ask=(operation,more={})=>call('source.ask',{id:'harbour',operation,limit:500,...more});
 assert.deepEqual((await ask('ports')).rows.map(x=>x.port),['Rotterdam','Singapore','Antwerp']);
 assert.equal((await ask('links')).rows[0].href,base+'/files/ports.xlsx');assert.equal((await ask('words')).rows[1].text,'Ports of the region');
 assert.deepEqual((await ask('news')).rows.map(x=>x.dc_creator),['Ina','Otto']);assert.deepEqual((await ask('book')).rows.map(x=>x.opened),['2024-01-01','1970-01-01']);
 assert.equal((await ask('report')).rows[2].text,'Tug\t412');assert.deepEqual((await ask('packed')).rows,[{port:'Rotterdam',teu:'13400000'}]);
 // asked by an offset, a page shorter than the step is the last (nothing more is asked); a source that answers 404 past its last page ends there
 {asked.length=0;await ask('offset');assert.deepEqual(asked.filter(x=>x.path.startsWith('/offset')).length,3);const got=await ask('strict');assert.equal(got.total,20);}
 for(const op of ['numbered','offset','marked','linked','headed']){const got=await ask(op);assert.equal(got.total,23,op);assert.deepEqual(got.rows.map(x=>x.n),Array.from({length:23},(_,i)=>i+1),op);assert.equal(got.about,undefined,op);}
 asked.length=0;const some=await ask('numbered',{limit:10});assert.equal(some.total,10);assert.deepEqual(some.about,{more:true});assert.equal(asked.filter(a=>a.path.startsWith('/numbered')).length,1);       // no more pages than the rows wanted
 const two=await ask('two');assert.equal(two.total,20);assert.deepEqual(two.about,{more:true});
 assert.equal((await ask('same')).total,10);                                                                       // a source that gives the same page again is not asked without end
 await assert.rejects(ask('away'),/next page is at another address \(elsewhere\.example\)/);
 const hits=await ask('search',{params:{most:3}});assert.deepEqual(hits.rows,[{id:'v1',n:1,kind:'vessel'},{id:'v2',n:2,kind:'vessel'},{id:'v3',n:3,kind:'vessel'}]);
 assert.deepEqual(JSON.parse(asked.find(a=>a.method==='POST').posted),{kind:'vessel',most:3});assert.equal(asked.find(a=>a.method==='POST').path,'/search');
 // a feed takes every page
 await call('class.define',{source:'class vessel {\n  @layer data\n  n: number\n}',reason:'to try'});
 await call('feed.create',{id:'vessels',data:{source:'harbour',operation:'marked',class:'vessel',key:'id'},reason:'to try'});
 assert.equal((await call('feed.run',{id:'vessels',reason:'first run'})).created,23);
 // what is said wrong is said back
 // the library's watch over a source: it passes while the source answers as expected, and stops when it does not
 const ports=await ask('ports');
 await call('job.install',{id:'io_in.source_watch',params:{source:'harbour',operation:'ports',least:2,columns:[Object.keys(ports.rows[0])[0]]}});const w=await call('job.run',{id:'io_in.source_watch_harbour'});assert.equal(w.error,undefined,JSON.stringify(w).slice(0,500));assert.equal(w.returned.rows,ports.rows.length);
 await call('job.install',{id:'io_in.source_watch',name:'watch_strict',params:{source:'harbour',operation:'ports',least:9999,columns:['nothing_like_it']}});assert.match(JSON.stringify(await call('job.run',{id:'io_in.watch_strict'})),/fewer than 9999/);
 const bad=(op,re)=>assert.rejects(call('source.create',{id:'bad',data:{base,operations:{x:{path:'/x',...op}}},reason:'to try'}),re);
 await bad({format:'parquet'},/format says what is answered/);await bad({read:'pictures'},/read is what is read out/);await bad({pages:{}},/pages says how the next page is asked/);
 await bad({pages:{param:'page',next:'a.b',by:2}},/pages says/);await bad({pages:{next:'https://x.example/'}},/pages says/);await bad({table:0},/table is a number from 1/);
 await bad({params:[{name:'q',in:'body'}]},/only of an operation that posts/);await bad({post:'yes'},/post is what is sent/);
 // an operation that posts is described by an administrator
 await assert.rejects(o.callTool(db,layers.callerFor('io_in','user:ina'),'source.create',{id:'poster',data:{base,operations:{x:{path:'/x',post:{}}}},reason:'to try'}),/posts is described by an administrator/);
 assert.ok(await o.callTool(db,layers.callerFor('io_in','user:ina'),'source.create',{id:'reader',data:{base,operations:{x:{path:'/list',read:'links',pages:{param:'page'}}}},reason:'to try'}));
});
test('a sheet headed in Chinese with a title above and a total below: the headings are kept, the total is not a row, a dash is nothing',async()=>{
 const f=await at('formats');const s=t=>'<c t="inlineStr"><is><t>'+t+'</t></is></c>',n=(v,st)=>'<c'+(st?' s="1"':'')+'><v>'+v+'</v></c>',row=cs=>'<row>'+cs.join('')+'</row>';
 const wb=zip([['[Content_Types].xml','<Types/>'],['xl/workbook.xml','<workbook xmlns:r="x"><sheets><sheet name="销售" sheetId="1" r:id="rId1"/></sheets></workbook>'],
  ['xl/_rels/workbook.xml.rels','<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'],['xl/styles.xml','<styleSheet><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>'],
  ['xl/worksheets/sheet1.xml','<worksheet><sheetData>'+row([s('2026年一季度销售报表')])+row([s('门店'),s('日期'),s('销售额'),s('备注')])+row([s('北京店'),n(46027,1),n(1200.5),s('N/A')])+row([s('上海店'),n(46028,1),n(900),s('促销')])+row([s('广州店'),n(46029,1),s('-'),s('—')])+row([s('合计'),'<c/>',n(2100.5),'<c/>'])+'</sheetData></worksheet>']]);
 const t=await r.read(wb,'销售.xlsx'),c=f.columnsOf(t);
 assert.deepEqual(c.map(x=>[x.key,x.name,x.type]),[['column_1','门店','text'],['column_2','日期','date'],['column_3','销售额','number'],['column_4','备注','text']]);
 assert.equal(t.rows.length,3);assert.match(t.left_out,/合计/);assert.deepEqual(c[2].sample,[1200.5,900,undefined]);
});
