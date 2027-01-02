import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Files into objects, by program and with no model (formats.ts, import.ts): the source layer keeps the file; the data
// layer defines the class and takes the rows in.
const {at}=scratch('import-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),layers=await at('layers'),fmt=await at('formats'),o=await at('objects');
const db=await openDb({memory:true});const s=await serve(db,{});test.after(async()=>{await s.close();await db.close();});
const admin=await access.firstAdmin(db);const boss=layers.callerFor('work','user:admin');
await access.addUser(db,boss,{id:'dana',name:'Dana',role:'data'});await access.addUser(db,boss,{id:'ivo',name:'Ivo',role:'io_in'});await access.addUser(db,boss,{id:'mo',name:'Mo',role:'member'});
const dana=await access.issueKey(db,boss,'dana'),ivo=await access.issueKey(db,boss,'ivo'),mo=await access.issueKey(db,boss,'mo');
const url='http://127.0.0.1:'+s.port;
const upload=async(key,name,text)=>{const r=await fetch(url+'/files?name='+encodeURIComponent(name),{method:'POST',headers:{authorization:'Bearer '+key},body:text});return {status:r.status,...await r.json()};};
const call=async(key,method,args)=>{const r=await fetch(url+'/call',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify({method,args})});return r.json();};
const bytes=t=>new TextEncoder().encode(t);

test('a table is read by program: separator, quotes, header, the type of each column, the column that names the rows',()=>{
 const t=fmt.readTable(bytes('\uFEFFPart No;Name;Qty;Unit Price;Arrived;In Stock;ZIP\nB-1;"Bolt; hex";40;0.25;2026-11-03;yes;02139\nN-7;"Nut ""fine""";3;1,250.50;2026-11-04;no;68508\n'));
 assert.equal(t.format,'csv');assert.equal(t.separator,';');assert.deepEqual(t.columns,['part_no','name','qty','unit_price','arrived','in_stock','zip']);
 assert.deepEqual(t.rows[0],{part_no:'B-1',name:'Bolt; hex',qty:'40',unit_price:'0.25',arrived:'2026-11-03',in_stock:'yes',zip:'02139'});assert.equal(t.rows[1].name,'Nut "fine"');
 const cols=fmt.columnsOf(t);assert.deepEqual(cols.map(c=>c.type),['text','text','number','number','date','flag','text']);     // a code that starts with 0 stays a text
 assert.deepEqual(cols[3].sample,[0.25,1250.5]);assert.equal(fmt.keyColumn(t,cols),'part_no');
 // no header: the columns are numbered; the same name twice: made different
 assert.deepEqual(fmt.readTable(bytes('1,Bolt\n2,Nut\n')).columns,['column_1','column_2']);assert.deepEqual(fmt.keysOf(['Name','name','','9 lives']),['name','name_2','column_3','c_9_lives']);
 // JSON, JSON inside one object, JSON lines
 assert.deepEqual(fmt.readTable(bytes('[{"Id":1,"Name":"A"},{"Id":2,"Extra":true}]')).columns,['id','name','extra']);
 assert.equal(fmt.readTable(bytes('{"total":2,"items":[{"a":1},{"a":2}]}')).rows.length,2);
 assert.equal(fmt.readTable(bytes('{"a":1}\n{"a":2}\n{"a":3}\n'),'x.jsonl').format,'jsonl');
 assert.throws(()=>fmt.readTable(bytes('[1,2,3]')),/not a list of rows/);
});

const CSV='part_no,name,qty,unit_price,arrived,supplier\nB-1,Bolt,40,0.25,2026-11-03,Acme\nN-7,Nut,3,0.10,2026-11-04,Acme\nW-2,Washer,120,0.05,2026-11-04,Bolt & Co\n';
let fileId;
test('the source layer keeps a file once; who is not of the source layer cannot send one',async()=>{
 const up=await upload(ivo,'parts 2026.csv',CSV);assert.equal(up.ok,true,JSON.stringify(up));fileId=up.file.id;
 assert.match(fileId,/^parts_2026-[0-9a-f]{8}$/);assert.equal(up.file.format,'csv');assert.equal(up.file.rows,3);assert.equal(up.file.size,CSV.length);assert.match(up.file.key,/^[0-9a-f]{64}$/);
 assert.equal((await upload(ivo,'parts 2026.csv',CSV)).file.already,true);                                              // the same bytes: the same file
 assert.equal((await upload(dana,'x.csv','a,b\n1,2\n')).ok,false);assert.equal((await upload(mo,'x.csv','a,b\n1,2\n')).ok,false);
 assert.equal((await upload(ivo,'../../etc/passwd','a,b\n1,2\n')).file.name,'.._.._etc_passwd');assert.match((await call(ivo,'file.list',{})).result.rows.map(r=>r.id).join(' '),/etc_passwd-[0-9a-f]{8}/);
 assert.equal((await fetch(url+'/files?name=x.csv',{method:'POST',body:'a,b\n'})).status,401);
});
test('inspect writes the class from the columns; the data layer defines it and takes the rows in; again changes nothing',async()=>{
 const seen=(await call(dana,'file.inspect',{id:fileId,class:'part'})).result;
 assert.equal(seen.rows,3);assert.equal(seen.key,'part_no');assert.deepEqual(seen.columns.map(c=>[c.key,c.type]),[['part_no','text'],['name','text'],['qty','number'],['unit_price','number'],['arrived','date'],['supplier','text']]);
 assert.equal(seen.definition,'class part {\n  @layer data\n  @means "Rows of the file parts 2026.csv"\n  part_no: text\n  name: text\n  qty: number\n  unit_price: number\n  arrived: date\n  supplier: text\n}');
 // the source layer cannot make the class or take the rows in: that is the data layer's
 assert.equal((await call(ivo,'part.import',{file:fileId,reason:'bring them in'})).ok,false);
 const def=await call(dana,'class.define',{source:seen.definition.replace('  supplier: text\n',''),reason:'parts from the file'});assert.equal(def.ok,true,JSON.stringify(def));
 const dry=(await call(dana,'part.import',{file:fileId,reason:'look first',dry:true})).result;assert.equal(dry.created,3);assert.equal((await call(dana,'part.list',{})).result.rows.length,0);
 const r=(await call(dana,'part.import',{file:fileId,reason:'first load'})).result;
 assert.deepEqual([r.rows,r.created,r.updated,r.same,r.failed],[3,3,0,0,[]]);assert.deepEqual(r.columns_left,['supplier']);assert.equal(r.key,'part_no');
 const bolt=(await call(dana,'part.get',{id:'B-1'})).result;assert.deepEqual([bolt.name,bolt.qty,bolt.unit_price,bolt.arrived],['Bolt',40,0.25,'2026-11-03T00:00:00.000Z']);
 // where it came from is in the change record
 assert.match((await call(dana,'part.history',{id:'B-1'})).result.versions[0].reason,new RegExp('first load \\(from the file '+fileId+'\\)'));
 const again=(await call(dana,'part.import',{file:fileId,reason:'the same again'})).result;assert.deepEqual([again.created,again.updated,again.same],[0,0,3]);
 assert.equal(bolt.version,(await call(dana,'part.get',{id:'B-1'})).result.version);
});
test('a newer file changes only what differs; a bad row is reported and the rest goes in; columns can be named',async()=>{
 const up=await upload(ivo,'parts-december.csv','code,title,qty\nB-1,Bolt,35\nN-7,Nut,3\nX-9,Rivet,many\nR-4,Rivet,500\n');
 const miss=await call(dana,'part.import',{file:up.file.id,reason:'december count'});assert.equal(miss.ok,true);
 assert.deepEqual([miss.result.created,miss.result.updated,miss.result.same,miss.result.failed.length],[1,1,1,1]);          // qty is a field; code names the rows
 assert.deepEqual(miss.result.failed[0],{row:3,error:'"many" is not a number (qty)'});
 const named=(await call(dana,'part.import',{file:up.file.id,reason:'with the names',map:{name:'title'},key:'code'})).result;
 assert.deepEqual([named.created,named.updated,named.same],[0,1,2]);assert.equal((await call(dana,'part.get',{id:'R-4'})).result.name,'Rivet');
 assert.equal((await call(dana,'part.get',{id:'B-1'})).result.qty,35);
 assert.match((await call(dana,'part.import',{file:up.file.id,reason:'a wrong name',map:{name:'label'}})).error,/"label", which is not a column of what came in/);
 assert.match((await call(dana,'part.import',{file:'nothing-00000000',reason:'no such file'})).error,/./);
 // an import is undone like any other work: the objects keep their versions
 assert.equal((await call(dana,'part.history',{id:'B-1'})).result.versions.length,2);
});

test('keys too long to be an id whole stay apart: two long addresses that begin alike make two objects, the same again makes none',async()=>{
 const data=layers.callerFor('data','user:dana');const tool=(t,a)=>o.callTool(db,data,t,a);const imp=await at('import');
 const base='https://www.gov.uk/product-safety-alerts-reports-recalls/product-recall-a-very-long-name-of-a-product-with-many-words-in-its-title-sold-via-a-marketplace-';
 assert.ok(base.length>120);assert.notEqual(imp.idOf(base+'one-2611-0001'),imp.idOf(base+'two-2611-0002'));assert.ok(imp.idOf(base+'one').length<=120);assert.equal(imp.idOf('short-key'),'short-key');
 await tool('class.define',{reason:'long keys',source:'class longnote {\n  @layer data\n  url: text\n  n: number\n}'});
 const rows=[{url:base+'one-2611-0001',n:1},{url:base+'two-2611-0002',n:2}];
 const r=await tool('longnote.import',{rows,key:'url',reason:'two notices'});assert.equal(r.created,2,JSON.stringify(r).slice(0,300));
 const again=await tool('longnote.import',{rows,key:'url',reason:'the same again'});assert.deepEqual([again.created,(await tool('longnote.list',{})).rows.length],[0,2]);
});

test('a file named by its name is the newest sent under it: a job that names "stock.csv" follows the file as it is sent again',async()=>{
 const a=await upload(ivo,'stock.csv','sku,name,on_hand\nS1,Hammer,4\nS2,Saw,9\n');assert.equal(a.ok,true,JSON.stringify(a));
 await call(dana,'class.define',{reason:'stock',source:'class stock {\n  @layer data\n  name: text\n  on_hand: number\n}'});
 const one=(await call(dana,'stock.import',{file:'stock.csv',key:'sku',reason:'first'})).result;assert.equal(one.created,2);
 await new Promise(r=>setTimeout(r,15));
 const b=await upload(ivo,'stock.csv','sku,name,on_hand\nS1,Hammer,1\nS2,Saw,9\nS3,Level,6\n');assert.notEqual(b.file.id,a.file.id);
 const two=(await call(dana,'stock.import',{file:'stock.csv',key:'sku',reason:'again'})).result;assert.deepEqual([two.created,two.updated,two.same],[1,1,1]);
 assert.equal((await call(dana,'stock.get',{id:'S1'})).result.on_hand,1);
 // the id still names the file as it was sent then
 assert.equal((await call(dana,'stock.import',{file:a.file.id,key:'sku',reason:'the old one',dry:true})).result.updated,1);
 assert.match((await call(dana,'stock.import',{file:'nothing.csv',reason:'none'})).error,/No file with the id or the name "nothing.csv"/);
});

test('a table whose long quoted cells run past where the separator is judged is still read (an official listing was not)',()=>{
 const long='"'+'They said ""stop""; and then, more. '.repeat(900)+'"';const csv='"No","Title",Text\n'+Array.from({length:6},(_,i)=>'W-'+i+',"Warning, '+i+'",'+long).join('\n')+'\n';
 assert.ok(csv.length>20000*6);assert.equal(fmt.separatorOf(csv),',');const t=fmt.readTable(new TextEncoder().encode(csv),'w.csv');assert.equal(t.rows.length,6);assert.deepEqual(t.columns,['no','title','text']);assert.equal(t.rows[5].title,'Warning, 5');
 assert.throws(()=>fmt.parseDelimited('a,b\n1,"never closed\n2,3\n',','),/opened and never closed/);
});

test('a file keeps the name its person gave it, in any script; what could be a path is replaced',async()=>{
 const f=await upload(ivo,'订单（十二月）.csv','订单号,金额\nD1,12\n');assert.equal(f.status,200);assert.equal(f.file.name,'订单（十二月）.csv');
 assert.equal((await upload(ivo,'Übersicht 2026.csv','a\n1\n')).file.name,'Übersicht 2026.csv');
 assert.equal((await upload(ivo,'../etc/pass wd;rm.csv','a\n1\n')).file.name,'.._etc_pass wd_rm.csv');
});

test('a column of quantities in one same unit is a number; mixed units stay the text they are',async()=>{
 const t=fmt.readTable(bytes('编号,数量,重量,箱数,码\nA1,15公斤,500g,3 箱,12kg\nA2,12kg,2kg,10箱,007\nA3,"1,200 公斤",1.5kg,,8kg\n'));
 const cols=fmt.columnsOf(t);assert.deepEqual(cols.map(c=>c.type),['text','number','text','number','text']);
 assert.deepEqual([fmt.valueAs('15公斤','number'),fmt.valueAs('12kg','number'),fmt.valueAs('1,200 公斤','number'),fmt.valueAs('3 箱','number')],[15,12,1200,3]);
 assert.equal(fmt.quantityOf('DD0012'),null);assert.equal(fmt.quantityOf('3 apples'),null);
});
test('a column of words that repeats a few things — a kind, a status — is proposed indexed, so pages that count by it fit at once',async()=>{
 const kinds=['绿茶','红茶','黑茶'],lines=['单号,品类,客户全称,数量'];for(let i=1;i<=12;i++)lines.push('D'+i+','+kinds[i%3]+',客户第'+i+'家有限公司,'+i);
 const up=await upload(ivo,'kinds.csv',lines.join('\n')+'\n');assert.equal(up.ok,true,JSON.stringify(up));
 const seen=(await call(dana,'file.inspect',{id:up.file.id,class:'kind_row'})).result;
 assert.match(seen.definition,/category: text, indexed, called "品类"/,seen.definition);
 assert.match(seen.definition,/order_no: text, searchable, called "单号"/,'the key is not a kind — it is looked up by: '+seen.definition);assert.match(seen.definition,/column_3: text, searchable, called "客户全称"/,'nor is a column different in every row');
 assert.match(seen.definition,/quantity: number, called "数量"/,'a heading that is a common word is keyed by the English word for it; one that is not, by its place: '+seen.definition);
 const def=await call(dana,'class.define',{source:seen.definition,reason:'rows with kinds'});assert.equal(def.ok,true,JSON.stringify(def));
 const few=await upload(ivo,'few.csv','a,b\nx,1\nx,2\ny,3\n');assert.doesNotMatch((await call(dana,'file.inspect',{id:few.file.id,class:'few_row'})).result.definition,/indexed|searchable/,'three rows say nothing about kinds');
});

test('ten digits or more, each as long as the next, are a code — a telephone is not a number to add up',async()=>{
 const lines=['姓名,电话,年龄'];for(let i=0;i<9;i++)lines.push('人'+i+',1380000'+(1000+i)+','+(20+i));
 const up=await upload(ivo,'phones.csv',lines.join('\n')+'\n');const seen=(await call(dana,'file.inspect',{id:up.file.id,class:'phone_row'})).result;
 assert.match(seen.definition,/phone: text, searchable, called "电话"/,seen.definition);assert.match(seen.definition,/age: number, called "年龄"/);
});
test('a column that names another row of the same file points to the class\'s own objects: who is under whom comes in as it is',async()=>{
 const up=await upload(ivo,'org.csv','姓名,上级,部门\n赵总,,总部\n钱经理,赵总,销售部\n孙经理,赵总,技术部\n李一,钱经理,销售部\n周二,钱经理,销售部\n吴三,孙经理,技术部\n');
 const seen=(await call(dana,'file.inspect',{id:up.file.id,class:'org_person'})).result;
 assert.match(seen.definition,/reports_to: ref org_person, called "上级"/,seen.definition);assert.match(seen.definition,/department: text/);
 assert.equal((await call(dana,'class.define',{source:seen.definition,reason:'people'})).ok,true);
 const r=(await call(dana,'org_person.import',{file:up.file.id,reason:'people'})).result;assert.equal(r.created,6,JSON.stringify(r));
 const rows=(await call(dana,'org_person.list',{limit:20})).result.rows,by=Object.fromEntries(rows.map(x=>[x.name,x]));
 assert.equal(by['李一'].reports_to,by['钱经理'].id,'the one above is kept as its id');assert.equal(by['钱经理'].reports_to,by['赵总'].id);assert.ok(!by['赵总'].reports_to,'the top has none above');
});
test('the two ends of a tie and a country are found by the names a Chinese heading gives them',async()=>{
 const up=await upload(ivo,'pay.csv','付款方,收款方,金额\n甲公司,乙公司,100\n乙公司,丙公司,50\n丙公司,甲公司,70\n甲公司,丙公司,20\n');
 const seen=(await call(dana,'file.inspect',{id:up.file.id,class:'payment_tie'})).result;
 assert.match(seen.definition,/payer: text/);assert.match(seen.definition,/payee: text/);assert.doesNotMatch(seen.definition,/ref payment_tie/,'a payer is not a row of the file');
});
test('a file named in Chinese gives its class those words to be shown under, and pages are titled with them',async()=>{
 const up=await upload(ivo,'报修单.csv','编号,状态,金额\nA1,待办,10\nA2,完成,20\nA3,待办,30\n');
 const seen=(await call(dana,'file.inspect',{id:up.file.id,class:'repair_slip'})).result;assert.match(seen.definition,/@title "报修单"/,seen.definition);
 assert.equal((await call(dana,'class.define',{source:seen.definition,reason:'slips'})).ok,true);assert.equal((await call(dana,'repair_slip.import',{file:up.file.id,reason:'slips'})).result.created,3);
 const lib=(await call(admin,'page.library',{class:'repair_slip'})).result.rows.filter(r=>r.fits!==false&&r.ready!==false).map(r=>r.id);assert.ok(lib.includes('overview'));
 for(const id of lib){const r=await call(admin,'page.install',{id,params:{class:'repair_slip'},renew:true,reason:'every page that fits'});assert.equal(r.ok,true,id+': '+JSON.stringify(r).slice(0,300));}
 const en=await upload(ivo,'orders.csv','no,status\n1,open\n2,done\n');assert.doesNotMatch((await call(dana,'file.inspect',{id:en.file.id,class:'order_x'})).result.definition,/@title/);
});
test('a heading that means a stage over words is how far over numbers',async()=>{
 const a=await upload(ivo,'进度表.csv','项目,进度\n甲,40\n乙,75\n丙,100\n'),b=await upload(ivo,'状态表.csv','项目,进度\n甲,进行中\n乙,已完成\n丙,进行中\n');
 assert.match((await call(dana,'file.inspect',{id:a.file.id,class:'prog_a'})).result.definition,/progress: number, called "进度"/);
 assert.match((await call(dana,'file.inspect',{id:b.file.id,class:'prog_b'})).result.definition,/stage: text.*called "进度"/);
});
