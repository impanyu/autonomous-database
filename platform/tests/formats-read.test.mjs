import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// How a table file's columns are read (formats.ts): numbers written as money, per cent or the continental way, days in
// the spellings people use, yes and no in a few languages — and what is left a text because it cannot be told.
const {at}=scratch('formats-read-test');const f=await at('formats');
const cols=csv=>Object.fromEntries(f.columnsOf(f.readTable(new TextEncoder().encode(csv),'t.csv')).map(c=>[c.key,[c.type,...c.sample]]));

test('a number is a number however it is written; the column says which way round the marks go',()=>{
 for(const [s,n] of [['$1,234.50',1234.5],['($45.00)',-45],['-$3',-3],['€ 12',12],['12 EUR',12],['10%',10],['1 234,50',1234.5],['1\u00a0234',1234],['1,234,567',1234567],['5,5',5.5],['1.234,50',1234.5],['.5',0.5],['1e3',1000],['12-',-12]])assert.equal(f.numberOf(s),n,s);
 for(const s of ['abc','2026-001','1.2.3','12-13','3/4','(555) 123-4567','$','1,23,4'])assert.equal(f.numberOf(s),null,s);
 assert.equal(f.numberOf('12.000',true),12000);assert.equal(f.numberOf('12.000'),12);assert.equal(f.numberOf('0,99',true),0.99);assert.equal(f.numberOf('1.234',true),1234);
 const c=cols('betrag;usd;pct;code;zip;mixed\n"1.234,50";"$1,234.50";10%;0012;02134;1,5\n"89,90";$89.00;5%;0400;10001;2.5\n"12.000,00";"($45.00)";0%;7;94110;3\n');
 assert.deepEqual(c.betrag,['number',1234.5,89.9,12000]);assert.deepEqual(c.usd,['number',1234.5,89,-45]);assert.deepEqual(c.pct,['number',10,5,0]);
 assert.equal(c.code[0],'text','a code that starts with 0 stays a text');assert.equal(c.zip[0],'text');
 assert.deepEqual(f.hintOf(['1.234,50','89,90']),{num:'eu'});assert.deepEqual(f.hintOf(['1,5','2.5']),{});
 // as before: with no column to go by
 assert.equal(f.valueAs('5,5','number'),5.5);assert.equal(f.valueAs('1,234,567','number'),1234567);assert.equal(f.valueAs('abc','number'),'abc');assert.equal(f.valueAs('12.000','number',{num:'eu'}),12000);
});
test('a day is read in the spellings people use, and kept as 2026-01-05; which of 03/04 is the month is said by the column or not guessed',()=>{
 for(const [s,d] of [['2026-01-05','2026-01-05'],['Jan 5, 2026','2026-01-05'],['January 5 2026','2026-01-05'],['5 Jan 2026','2026-01-05'],['5-Jan-2026','2026-01-05'],['Sept 3rd, 2026','2026-09-03'],['5.1.2026','2026-01-05'],['31/03/2026','2026-03-31'],['3/31/2026','2026-03-31'],['2026/3/9','2026-03-09'],['2026年3月9日','2026-03-09']])assert.equal(f.dateOf(s),d,s);
 for(const s of ['03/04/2026','31/02/2026','Foo 5, 2026','5/13/26','13/13/2026','2026-13-01'])assert.equal(f.dateOf(s),null,s);
 assert.equal(f.dateOf('03/04/2026','dmy'),'2026-04-03');assert.equal(f.dateOf('03/04/2026','mdy'),'2026-03-04');assert.equal(f.dateOf('2026-06-01T08:30:00Z'),'2026-06-01T08:30:00Z');
 const c=cols('eu,us,mixed,unsure,ok\n03/01/2026,1/5/2026,"Jan 5, 2026",03/04/2026,ja\n15/01/2026,1/17/2026,1/17/2026,05/06/2026,nein\n28/02/2026,3/9/2026,2026-02-03,01/02/2026,Ja\n');
 assert.deepEqual(c.eu,['date','2026-01-03','2026-01-15','2026-02-28']);assert.deepEqual(c.us,['date','2026-01-05','2026-01-17','2026-03-09']);assert.deepEqual(c.mixed,['date','2026-01-05','2026-01-17','2026-02-03']);
 assert.deepEqual(c.unsure,['text','03/04/2026','05/06/2026','01/02/2026'],'nothing in the column says which is the month: it stays as written');assert.deepEqual(c.ok,['flag',true,false,true]);
});
test('what stands for nothing is nothing; a line that adds the table up is not a row; a file not in UTF-8 is read in its own encoding',()=>{
 const c=cols('station,reading,temp,note\nA,12.5,N/A,-\nB,-,7.2,ok\nC,n/a,8.1,N/A\nD,14.1,NULL,fine\n');
 assert.deepEqual([c.reading[0],c.temp[0],c.note[0]],['number','number','text']);assert.equal(f.valueAs('N/A','number'),undefined);assert.equal(f.valueAs('—','date'),undefined);assert.equal(f.valueAs('N/A','text'),'N/A');assert.equal(f.valueAs('-5','number'),-5);
 assert.equal(cols('a,b\n-,N/A\nn/a,-\n').a[0],'text','a column of nothing but dashes is not a number');
 const t=f.readTable(new TextEncoder().encode('Report,,\n,,\nRegion,Rep,Revenue\nNorth,Dana,"$1,200.00"\nSouth,Lee,$700.00\nWest,Ann,$300.00\nTotal,,"$2,200.00"\n'),'t.csv');
 assert.deepEqual([t.rows.length,t.rows.at(-1).region],[3,'West']);assert.match(t.left_out,/adds the table up/);
 const kept=f.readTable(new TextEncoder().encode('name,amount\nTotal,5\nSum,6\n'),'t.csv');assert.equal(kept.rows.length,2,'two rows are too few to tell, and a row named Total with every cell filled is a row');
 const enc=(s,e)=>{if(e==='latin1')return Uint8Array.from([...s].map(ch=>ch.charCodeAt(0)));throw 0;};
 const l=f.readTable(enc('Name;Stadt;Umsatz\nJ\u00fcrgen M\u00fcller;K\u00f6ln;1.234,50\nZo\u00eb Bront\u00eb;Z\u00fcrich;89,90\n','latin1'),'l.csv');assert.deepEqual([l.rows[0].name,l.rows[0].stadt,l.rows[1].name],['Jürgen Müller','Köln','Zoë Brontë']);
 // 姓名,城市\n张伟,北京\n李娜,上海 in GBK
 const g=f.readTable(Uint8Array.from([0xD0,0xD5,0xC3,0xFB,0x2C,0xB3,0xC7,0xCA,0xD0,0x0A,0xD5,0xC5,0xCE,0xB0,0x2C,0xB1,0xB1,0xBE,0xA9,0x0A,0xC0,0xEE,0xC4,0xC8,0x2C,0xC9,0xCF,0xBA,0xA3,0x0A]),'g.csv');
 assert.deepEqual([g.columns.length,g.rows.length,Object.values(g.rows[0])],[2,2,['张伟','北京']]);
 const u16=new Uint8Array([0xFF,0xFE,...[...'a,b\n1,2\n'].flatMap(ch=>[ch.charCodeAt(0),0])]);assert.deepEqual(f.readTable(u16,'u.csv').rows,[{a:'1',b:'2'}]);
});
test('a heading keeps its own words beside the key made from it',()=>{
 const t=f.readTable(new TextEncoder().encode('姓名,城市,Order ID,Café\n张伟,北京,7,x\n'),'t.csv'),c=f.columnsOf(t);
 assert.deepEqual(c.map(x=>[x.key,x.name]),[['column_1','姓名'],['column_2','城市'],['order_id','Order ID'],['cafe','Café']]);
 assert.deepEqual(f.columnsOf(f.readTable(new TextEncoder().encode('[{"名称":"a","n":1}]'),'t.json')).map(x=>[x.key,x.name]),[['column_1','名称'],['n','n']]);
});
test('a name not in Latin letters still names one object: two such names are two ids, the same name always the same id',async()=>{
 const {idOf}=await at('import');
 assert.equal(idOf('Jürgen Müller'),'J-rgen_M-ller','a name mostly in Latin letters is named as before');assert.equal(idOf('A-1001'),'A-1001');
 const a=idOf('张伟'),b=idOf('李娜'),c=idOf('张伟2026');assert.match(a,/^n-[0-9a-f]{12}$/);assert.notEqual(a,b);assert.equal(a,idOf(' 张伟 '));assert.match(c,/^2026-[0-9a-f]{12}$/);
 for(const x of [a,b,c,idOf('Москва'),idOf('東京 本社')])assert.match(x,/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/);
});
