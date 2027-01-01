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
