// The Files page of the console (console-files.ts): what it works out for itself, without a browser — where one is as
// the address says it, the ways each kind of file is looked at, what a table file holds and what its columns are, and
// the words for a size and a time. Its script is run as it is served, with stand-ins for the page around it.
import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {scratch} from './_emit.mjs';
const {at}=scratch('files-draw-test');const {CONSOLE_HTML}=await at('console');
const script=/<script>([\s\S]*)<\/script>/.exec(CONSOLE_HTML)[1];
const from=script.indexOf('// ── Files: a person\'s files'),to=script.lastIndexOf('\nstart();');assert.ok(from>0&&to>from);
const node=()=>({addEventListener(){},appendChild(){},classList:{add(){},remove(){},toggle(){},contains(){return false}}});
const ctx={show:v=>v===null||v===undefined?'':String(v),lab:k=>{k=String(k).replace(/_/g,' ');return k.charAt(0).toUpperCase()+k.slice(1)},WORDS:{},L:s=>s,two:n=>(n<10?'0':'')+n,sv:node,el:node,$:node,window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null},body:node()},location:{hash:''},localStorage:{getItem(){return null},setItem(){}},Date,JSON,Math,Number,String,Object,Array,Promise,URL,isFinite,setTimeout,decodeURIComponent,encodeURIComponent};
vm.createContext(ctx);vm.runInContext(script.slice(from,to)+'\nthis.T={fxHash:fxHash,fxFrom:fxFrom,viewsOf:viewsOf,editable:editable,turnPoint:turnPoint,markPieces:markPieces,peaksOf:peaksOf,clock:clock,isPicture:isPicture,pictureType:pictureType,turnedSize:turnedSize,cutBox:cutBox,cutPixels:cutPixels,isGrid:isGrid,gridFits:gridFits,gridSquare:gridSquare,csvRows:csvRows,csvText:csvText,sepOf:sepOf,asRecords:asRecords,profile:profile,recordsOf:recordsOf,sizeWord:sizeWord,whenWord:whenWord,countWord:countWord,extOf:extOf,dxHash:dxHash,dxFrom:dxFrom,whereOf:whereOf,condWord:condWord,colsOf:colsOf,titleOf:titleOf,cellWord:cellWord,csvOf:csvOf,fdHash:fdHash,fdFrom:fdFrom,fdArgs:fdArgs,isOffice:isOffice,colLetters:colLetters,cellPlace:cellPlace,matchCol:matchCol,mappedRows:mappedRows,sumWord:sumWord,groupBy:groupBy,dayOf:dataDayOf,monthGrid:monthGrid,boardField:boardField};',ctx);
const T=ctx.T,plain=v=>JSON.parse(JSON.stringify(v));

test('the address says where one is among the files, and is read back the same',()=>{
 for(const s of [{at:'mine',folder:null,file:null,of:null,big:false},{at:'mine',folder:'Data-1a2b',file:'orders 2026-9f',of:null,big:true},{at:'attached',folder:'city/c 1',file:null,of:null,big:false},{at:'bin',folder:null,file:'x-1',of:'mona',big:false}])
  assert.deepEqual(plain(T.fxFrom(T.fxHash(s))),s);
 assert.equal(T.fxHash({at:'mine'}),'#/files/mine');assert.equal(T.fxHash({at:'attached',folder:'city/c 1'}),'#/files/attached/city%2Fc%201');
 assert.equal(T.fxHash({at:'mine',big:true}),'#/files/mine','large is said only of a file');
 assert.equal(T.fxFrom('#/page/sales'),null);assert.equal(T.fxFrom(''),null);assert.equal(T.fxFrom('#/files').at,'mine');assert.equal(T.fxFrom('#/files/elsewhere').at,'mine');
});
test('each kind of file has its ways of being looked at, the first shown first; only text is edited here',()=>{
 const ids=(name,type)=>plain(T.viewsOf({name,type})).map(v=>v[0]);
 assert.deepEqual(ids('a.csv','table'),['table','columns','text']);assert.deepEqual(ids('a.TSV','table'),['table','columns','text']);assert.deepEqual(ids('a.jsonl','table'),['table','columns','text']);
 assert.deepEqual(ids('a.json','code'),['tree','table','text']);assert.deepEqual(ids('a.geojson','geo'),['map','table','tree','text']);
 assert.deepEqual(ids('a.md','text'),['read','text']);assert.deepEqual(ids('a.log','text'),['text']);assert.deepEqual(ids('a.py','code'),['text']);
 assert.deepEqual(ids('a.png','image'),['image']);assert.deepEqual(ids('a.pdf','pdf'),['pdf','words']);assert.deepEqual(ids('a.xlsx','sheet'),['sheet','sheetcols']);assert.deepEqual(ids('a.docx','doc'),['words']);assert.deepEqual(ids('a.pptx','slides'),['slides']);assert.deepEqual(ids('a.zip','archive'),['entries']);assert.deepEqual(ids('a.mp3','audio'),['play']);assert.deepEqual(ids('a.mp4','video'),['play']);for(const n of ['a.glb','a.stl','a.obj','a.ply'])assert.deepEqual(ids(n,'model'),['model'],n);
 for(const [n,t] of [['a.doc','doc'],['a.xls','sheet'],['a.key','slides'],['a.7z','archive'],['a.fbx','model'],['a.bin','other'],['a.parquet','table']])assert.deepEqual(ids(n,t),[],n);
 assert.equal(T.editable({name:'a.md',type:'text',size:10}),true);assert.equal(T.editable({name:'a.csv',type:'table',size:10}),true);assert.equal(T.editable({name:'a.json',type:'code',size:10}),true);
 assert.equal(T.editable({name:'a.png',type:'image',size:10}),false);assert.equal(T.editable({name:'a.docx',type:'doc',size:10}),false);assert.equal(T.editable({name:'a.md',type:'text',size:3e6}),false);
});
test('a table file is read as it is written: quoted commas, doubled quotes, line breaks inside a cell, either line ending',()=>{
 const text='\uFEFFname,note,n\r\n"Ada, the first","said ""hi""",1\nBo,"two\nlines",2\r\n\r\nCy,,3';
 assert.deepEqual(plain(T.csvRows(text,',')),[['name','note','n'],['Ada, the first','said "hi"','1'],['Bo','two\nlines','2'],['Cy','','3']]);
 assert.deepEqual(plain(T.csvRows(T.csvText(T.csvRows(text,','),','),',')),plain(T.csvRows(text,',')),'written back, it reads the same');
 assert.equal(T.sepOf('a.tsv','a,b\tc'),'\t');assert.equal(T.sepOf('a.csv','a;b;c\n1;2;3'),';');assert.equal(T.sepOf('a.csv','a,b\n'),',');
 assert.deepEqual(plain(T.asRecords([['a','','a'],['1','2','3'],['4']])),{cols:['a','column 2','a 2'],rows:[{a:'1','column 2':'2','a 2':'3'},{a:'4','column 2':'','a 2':''}]});
 const rec=T.recordsOf({name:'p.json'},JSON.stringify([{a:1},{b:'x'}]));assert.deepEqual(plain(rec.cols),['a','b']);assert.equal(rec.rows.length,2);
 const geo=T.recordsOf({name:'p.geojson'},JSON.stringify({type:'FeatureCollection',features:[{type:'Feature',properties:{name:'N'},geometry:{type:'Point',coordinates:[1,2]}}]}));assert.deepEqual(plain(geo.rows),[{name:'N',geometry:'Point'}]);
 assert.throws(()=>T.recordsOf({name:'p.json'},'{"a":1}'),/not a list of records/);
 assert.equal(T.recordsOf({name:'l.jsonl'},'{"a":1}\n\n{"a":2}\n').rows.length,2);
});
test('the columns of a table are told by what they hold',()=>{
 const rows=[{n:'1,200',d:'2026-01-05',f:'yes',t:'north',e:''},{n:'-3.5',d:'2026-03-01',f:'no',t:'south',e:''},{n:'7',d:'2025-12-31',f:'yes',t:'north',e:null},{n:'',d:'2026-02-02',f:'no',t:'east',e:undefined}];
 const p=Object.fromEntries(plain(T.profile(rows,['n','d','f','t','e'])).map(c=>[c.name,c]));
 assert.deepEqual([p.n.kind,p.n.blank,p.n.distinct,p.n.min,p.n.max],['number',1,3,-3.5,1200]);
 assert.deepEqual([p.d.kind,p.d.min,p.d.max],['date','2025-12-31','2026-03-01']);
 assert.deepEqual([p.f.kind,p.f.top],['yes/no',[['yes',2],['no',2]]]);assert.deepEqual([p.t.kind,p.t.distinct,p.t.top[0]],['text',3,['north',2]]);
 assert.deepEqual([p.e.kind,p.e.blank,p.e.distinct,p.e.total],['text',4,0,4]);
});
test('a size and a time are said shortly',()=>{
 assert.deepEqual([0,93,999,1000,5590,13200,21900,1.5e6,2.34e9].map(T.sizeWord),['0 B','93 B','999 B','1 KB','5.59 KB','13.2 KB','21.9 KB','1.5 MB','2.34 GB']);assert.equal(T.sizeWord(undefined),'');
 const now=new Date(2026,11,30,15,0).getTime(),iso=(y,m,d,h,mi)=>new Date(y,m,d,h,mi).toISOString();
 assert.equal(T.whenWord(iso(2026,11,30,9,5),now),'Today 09:05');assert.equal(T.whenWord(iso(2026,11,29,23,59),now),'Yesterday 23:59');assert.equal(T.whenWord(iso(2026,10,2,8,0),now),'2026-11-02');assert.equal(T.whenWord('not a time',now),'');
 assert.equal(T.countWord(1),'1 item');assert.equal(T.countWord(0),'0 items');assert.equal(T.extOf('Orders 2026.CSV'),'csv');assert.equal(T.extOf('README'),'');
});
test('the Data page: the address says the class, the object, the words, the order and the conditions; the conditions are said as a list takes them',()=>{
 const s={cls:'orders_demo',id:'o 1',q:'tea pot',sort:'-units',conds:[{field:'units',how:'gte',value:'7'},{field:'region',how:'is',value:'North & East'},{field:'product',how:'has',value:'tea'}]};
 assert.deepEqual(plain(T.dxFrom(T.dxHash(s))),s);assert.equal(T.dxHash({cls:null}),'#/data');assert.deepEqual(plain(T.dxFrom('#/data')),{cls:null,id:null,q:'',sort:'',conds:[]});
 assert.equal(T.dxHash({cls:'a',id:'x',big:true}),'#/data/a?id=x&big=1');assert.equal(T.dxFrom('#/data/a?id=x&big=1').big,true);assert.equal(T.dxHash({cls:'a',big:true}),'#/data/a','large is of one object');
 assert.equal(T.dxFrom('#/files/mine'),null);assert.equal(T.dxFrom('#/page/x'),null);assert.equal(T.fxFrom('#/data/x'),null);
 const fields=[{key:'units',type:'number'},{key:'region',type:'text'},{key:'product',type:'text'},{key:'paid',type:'flag'},{key:'day',type:'date'}];
 assert.deepEqual(plain(T.whereOf(s.conds,fields)),{units:{gte:7},region:'North & East',product:{contains:'tea'}});
 assert.deepEqual(plain(T.whereOf([{field:'units',how:'gte',value:'2'},{field:'units',how:'lte',value:'5'},{field:'paid',how:'is',value:'yes'},{field:'day',how:'gte',value:'2026-01-01'}],fields)),{units:{gte:2,lte:5},paid:true,day:{gte:'2026-01-01'}});
 assert.equal(T.whereOf([],fields),undefined);assert.equal(T.whereOf([{field:'units',how:'is',value:'many'}],fields),undefined,'a number that is not one narrows nothing');
 assert.equal(T.condWord({field:'order_no',how:'gte',value:'7'}),'Order no at least 7');
 const fs=[{key:'id',type:'text'},{key:'blob',type:'json'},{key:'name',type:'text'},{key:'a',type:'number'},{key:'b',type:'text'},{key:'c',type:'text'},{key:'d',type:'text'},{key:'e',type:'text'},{key:'f',type:'text'}];
 assert.deepEqual(plain(T.colsOf(fs)),['name','a','b','c','d','e']);assert.deepEqual(plain(T.colsOf([{key:'id',type:'text'}])),['id']);
 assert.equal(T.titleOf({id:'x1',name:'Ada',a:1},fs),'Ada');assert.equal(T.titleOf({id:'x1',name:''},fs),'x1');assert.equal(T.titleOf({id:'x2',customer:'Bo'},[{key:'n',type:'number'},{key:'customer',type:'text'}]),'Bo');
 assert.deepEqual([null,true,['a','b'],{lat:1,lon:2},{a:1},7].map(T.cellWord),['','yes','a, b','1, 2','{"a":1}','7']);
 assert.equal(T.csvOf([{id:'1',n:'a,b',j:{k:1}}],['id','n','j']),'id,n,j\n1,"a,b","{""k"":1}"\n');
});
test('the Find page: the address says what is looked for and how it is narrowed, and the search is asked for as file.find takes it',()=>{
 const f={kind:'files',q:'depot plan',types:['pdf','image'],at:'shared',since:'2026-01-01',size:1000000,layers:['data']};
 assert.deepEqual(plain(T.fdFrom(T.fdHash(f))),f);assert.deepEqual(plain(T.fdArgs(f)),{limit:50,q:'depot plan',type:['pdf','image'],at:'shared',changed:{gte:'2026-01-01'},size:{gte:1000000}});
 const d={kind:'data',q:'harbour',types:[],at:'',since:'',size:0,layers:['data','work']};assert.deepEqual(plain(T.fdFrom(T.fdHash(d))),d);
 assert.equal(T.fdHash({kind:'data',q:'a',layers:['data']}),'#/find/data?q=a');assert.equal(T.fdHash({kind:'files'}),'#/find/files');
 assert.deepEqual(plain(T.fdFrom('#/find')),{kind:'files',q:'',types:[],at:'',since:'',size:0,layers:['data']});
 assert.deepEqual(plain(T.fdFrom('#/find/files?type=pdf,nonsense&at=elsewhere&since=soon')).types,['pdf']);assert.equal(T.fdFrom('#/find/files?at=elsewhere').at,'');
 assert.equal(T.fdFrom('#/files/mine'),null);assert.equal(T.fxFrom('#/find/files'),null);assert.equal(T.dxFrom('#/find/data'),null);
 assert.deepEqual(plain(T.fdArgs({kind:'files',q:'',types:[],at:'',since:'',size:0})),{limit:50});
});
test('an Office file is one whose words are changed in place; a cell is named by its column letters and row',()=>{
 for(const n of ['a.docx','B.XLSX','c.pptx'])assert.equal(T.isOffice({name:n}),true,n);for(const n of ['a.doc','a.csv','a.pdf','docx'])assert.equal(T.isOffice({name:n}),false,n);
 assert.deepEqual([0,25,26,27,701,702].map(T.colLetters),['A','Z','AA','AB','ZZ','AAA']);assert.deepEqual(plain(T.cellPlace('AB12')),{col:27,row:12});assert.equal(T.cellPlace('b3'),null);
});
test('rows taken into a class: a column named like a field is matched to it, the rows are sent by field, and what happened is said in a line',()=>{
 const cols=['Order No','customer_name','Amount (USD)','id'];assert.deepEqual(['order_no','customer','amount_usd','id','region'].map(k=>T.matchCol(k,cols)),['Order No','','Amount (USD)','id','']);
 assert.deepEqual(plain(T.mappedRows([{a:'1',b:'x',c:'z'}],{name:'b',note:'',size:'a'},'c')),[{id:'z',name:'x',size:'1'}]);assert.deepEqual(plain(T.mappedRows([{a:'1'}],{n:'a'},'')),[{n:'1'}]);
 assert.equal(T.sumWord({rows:5,created:2,updated:1,same:2,failed:[]}),'5 rows · 2 new · 1 changed · 2 the same');assert.match(T.sumWord({rows:1,failed:[{row:1}]}),/1 cannot be taken/);
});
test('a board groups the rows by what one field says, the largest group first and the empty one last; a calendar lays a month out in weeks from Monday',()=>{
 const g=T.groupBy([{s:'open'},{s:'done'},{s:null},{s:'done'},{}],'s');assert.deepEqual(plain(g.map(x=>[x[0],x[1].length])),[['done',2],['open',1],['',2]]);
 assert.deepEqual(plain(T.monthGrid(2026,2)),[[0,0,0,0,0,0,1],[2,3,4,5,6,7,8],[9,10,11,12,13,14,15],[16,17,18,19,20,21,22],[23,24,25,26,27,28,0]]);assert.equal(T.monthGrid(2024,2).flat().filter(Boolean).length,29);assert.deepEqual(plain(T.monthGrid(2026,6)[0]),[1,2,3,4,5,6,7]);
 assert.deepEqual(['2026-11-29','2026-11-29T10:00:00Z','soon',null].map(T.dayOf),['2026-11-29','2026-11-29','','']);
 assert.equal(T.boardField([{key:'name',type:'text',searchable:true},{key:'region',type:'text',indexed:true},{key:'status',type:'text'}]),'status');assert.equal(T.boardField([{key:'name',type:'text',searchable:true},{key:'region',type:'text',indexed:true}]),'region');assert.equal(T.boardField([{key:'n',type:'number'}]),'');
});

test('a table file is changed cell by cell when it fits the grid: ragged rows are squared, a large one is left to the text editor',()=>{
 for(const n of ['a.csv','B.TSV'])assert.equal(T.isGrid({name:n}),true,n);for(const n of ['a.xlsx','a.json','csv'])assert.equal(T.isGrid({name:n}),false,n);
 assert.deepEqual(plain(T.gridSquare([['a','b','c'],['1'],['2','3']])),[['a','b','c'],['1','',''],['2','3','']]);
 assert.equal(T.gridFits([['a'],['1']]),true);assert.equal(T.gridFits(Array.from({length:501},()=>['x'])),false);assert.equal(T.gridFits([Array.from({length:41},()=>'x')]),false);
 const back=T.csvText(T.gridSquare(T.csvRows('name,note\n"Ada, first","said ""hi"""\nBo\n',',')),',');assert.deepEqual(plain(T.csvRows(back,',')),[['name','note'],['Ada, first','said "hi"'],['Bo','']]);
});

test('a picture is turned and cut by numbers: the size after quarter turns, the part dragged out as fractions, and that part in whole pixels inside the picture',()=>{
 for(const n of ['a.png','B.JPG','c.jpeg','d.webp'])assert.equal(T.isPicture({name:n}),true,n);for(const n of ['a.gif','a.svg','a.pdf'])assert.equal(T.isPicture({name:n}),false,n);
 assert.deepEqual([T.pictureType('a.png'),T.pictureType('a.JPG'),T.pictureType('a.webp')],['image/png','image/jpeg','image/webp']);
 assert.deepEqual([plain(T.turnedSize(400,300,0)),plain(T.turnedSize(400,300,1)),plain(T.turnedSize(400,300,2)),plain(T.turnedSize(400,300,3))],[{w:400,h:300},{w:300,h:400},{w:400,h:300},{w:300,h:400}]);
 assert.deepEqual(plain(T.cutBox({x:0.75,y:0.5},{x:0.25,y:0.25})),{x:0.25,y:0.25,w:0.5,h:0.25},'dragged backwards, it is the same part');
 assert.deepEqual(plain(T.cutBox({x:-0.5,y:0.5},{x:2,y:1.5})),{x:0,y:0.5,w:1,h:0.5},'kept inside the picture');assert.equal(T.cutBox({x:0.5,y:0.5},{x:0.505,y:0.9}),null,'a click is not a part');
 assert.deepEqual(plain(T.cutPixels({x:0.25,y:0.25,w:0.5,h:0.25},400,300)),{x:100,y:75,w:200,h:75});assert.deepEqual(plain(T.cutPixels(null,400,300)),{x:0,y:0,w:400,h:300});
 const p=T.cutPixels({x:0.999,y:0.999,w:0.5,h:0.5},10,10);assert.ok(p.w>=1&&p.h>=1&&p.x+p.w<=10&&p.y+p.h<=10);
});

test('words found in a view are cut out of the text as they stand, whatever their case; a sound is drawn from the loudest moment of each stretch',()=>{
 assert.deepEqual(plain(T.markPieces('The Depot and the depot.','depot')),[['The ',false],['Depot',true],[' and the ',false],['depot',true],['.',false]]);
 assert.deepEqual(plain(T.markPieces('aaa','aa')),[['aa',true],['a',false]],'matches do not overlap');assert.deepEqual(plain(T.markPieces('nothing here','xyz')),[['nothing here',false]]);assert.deepEqual(plain(T.markPieces('abc','')),[['abc',false]]);
 assert.equal(T.markPieces('北区仓库 12 号仓库','仓库').filter(x=>x[1]).length,2);
 // eight samples in four stretches: the loudest of each is 0.5, 1, 0.25, 0 — against the loudest of all (1)
 assert.deepEqual(plain(T.peaksOf([0.5,-0.1,0.2,-1,0.25,0,0,0],4)),[0.5,1,0.25,0]);assert.deepEqual(plain(T.peaksOf([0.2,-0.4],2)),[0.5,1],'scaled so the loudest is 1');assert.deepEqual(plain(T.peaksOf([0,0,0,0],2)),[0,0]);
 assert.equal(T.peaksOf(new Float32Array(1000).fill(0.3),200).length,200);
 assert.deepEqual([T.clock(0),T.clock(9.9),T.clock(75),T.clock(3600),T.clock(NaN)],['0:00','0:09','1:15','60:00','0:00']);
});

test('what is drawn on a picture turns and mirrors with it: four quarter turns, a turn there and back, and two mirrorings bring a point home',()=>{
 const p={x:0.25,y:0.1},near=(a,b)=>Math.abs(a.x-b.x)<1e-12&&Math.abs(a.y-b.y)<1e-12;
 assert.deepEqual(plain(T.turnPoint({x:0,y:0},'right')),{x:1,y:0},'the top left corner goes to the top right');assert.deepEqual(plain(T.turnPoint({x:0,y:0},'left')),{x:0,y:1},'and, turned left, to the bottom left');assert.deepEqual(plain(T.turnPoint(p,'mirror')),{x:0.75,y:0.1});
 let q=p;for(let i=0;i<4;i++)q=T.turnPoint(q,'right');assert.ok(near(q,p));assert.ok(near(T.turnPoint(T.turnPoint(p,'right'),'left'),p));assert.ok(near(T.turnPoint(T.turnPoint(p,'mirror'),'mirror'),p));
});
