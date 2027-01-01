// The refinery's tools for giving rows the shape a use needs (refine-derive.ts), called as they are; every expected
// figure is worked out by hand in the comment beside it.
import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
const {at}=scratch('refine-derive-test');
const {DERIVE:SHAPE}=await at('refine-derive'),t=(tool,a)=>SHAPE[tool].run(a);

test('the tools say what they take, and every argument is told about in the title',()=>{
 assert.equal(Object.keys(SHAPE).length,5);
 for(const [name,k] of Object.entries(SHAPE)){assert.ok(/^(calc|date|text)\.[a-z]+$/.test(name)&&k.title.length>40&&k.args.startsWith('{')&&typeof k.run==='function',name);
  for(const n of k.args.replace(/[{}?\s]/g,'').split(','))assert.ok(k.title.includes('{'+n)||new RegExp('\\b'+n+'\\b','i').test(k.title),name+' does not say what '+n+' is');}
 const src=String(Object.values(SHAPE).map(k=>k.run));assert.ok(!/Date\.now|new Date\(\)|Math\.random|fetch\(|require\(|process\.|eval\(|Function\(/.test(src));
});

test('calc.derive: fields worked out row by row, a later one from an earlier; what cannot be worked out is left empty and counted',()=>{
 const rows=[{sku:'a',price:10,cost:6,units:3},{sku:'b',price:'8',cost:8,units:5},{sku:'c',price:0,cost:1,units:2},{sku:'d',price:5,cost:null,units:4}];
 const r=t('calc.derive',{rows,set:{total:'price * units',margin:'(price - cost) / price',good:'if(margin >= 0.3, 1, 0)',capped:'min(total, 35) + round(7 / 3, 2)'},digits:2});
 // a: total 30; margin (10−6)/10 = 0.4; good 1; capped min(30,35)+2.33 = 32.33
 // b: total 40; margin 0; good 0; capped 35+2.33 = 37.33      c: total 0; margin divides by zero → empty; good empty; capped 2.33
 // d: total 20; no cost → margin and good empty; capped 22.33
 assert.deepEqual(r.rows.map(x=>[x.total,x.margin,x.good,x.capped]),[[30,0.4,1,32.33],[40,0,0,37.33],[0,null,null,2.33],[20,null,null,22.33]]);
 assert.deepEqual(r.blank,{total:0,margin:2,good:2,capped:0});assert.deepEqual(r.added,['total','margin','good','capped']);assert.equal(r.rows[0].sku,'a');
 assert.deepEqual(t('calc.derive',{rows:[{x:9}],set:{y:'sqrt(x) + pow(2, 3) - floor(2.7) - ceil(0.2) + abs(-1) + (x != 9)'}}).rows[0].y,9);   // 3 + 8 − 2 − 1 + 1 + 0
 assert.throws(()=>t('calc.derive',{rows,set:{x:'price * nothing'}}),/neither a field of the rows nor a field set before it/);
 assert.throws(()=>t('calc.derive',{rows,set:{x:'price.constructor'}}),/cannot read/);assert.throws(()=>t('calc.derive',{rows,set:{x:'system(1)'}}),/not known here/);
 assert.throws(()=>t('calc.derive',{rows,set:{x:'price *'}}),/breaks off/);assert.throws(()=>t('calc.derive',{rows,set:{'a b':'1'}}),/not a name/);assert.throws(()=>t('calc.derive',{rows,set:{}}),/1 to 20/);
});

test('date.zone: a moment told where someone else is, summer time taken into account',()=>{
 // 14:30 UTC on 8 March 2026 — the day the United States moves its clocks forward (at 07:00 UTC in New York): −04:00 by then → 10:30
 assert.deepEqual(t('date.zone',{moment:'2026-03-08T14:30:00Z',to:'America/New_York'}),{day:'2026-03-08',time:'10:30:00',weekday:'Sunday',offset:'-04:00',local:'2026-03-08T10:30:00-04:00'});
 // the day before, still winter time: −05:00 → 09:30
 assert.equal(t('date.zone',{moment:'2026-03-07T14:30:00Z',to:'America/New_York'}).local,'2026-03-07T09:30:00-05:00');
 // 23:30 in Shanghai (+08:00) is 15:30 UTC, 21:00 in Kolkata (+05:30), and already the next day in Auckland (+13:00 in January): 04:30
 assert.equal(t('date.zone',{moment:'2026-01-15 23:30+08:00',to:'Asia/Kolkata'}).local,'2026-01-15T21:00:00+05:30');
 assert.deepEqual(t('date.zone',{values:['2026-01-15T23:30:00+0800','2026-01-15T23:30:00','soon',null],to:'Pacific/Auckland'}).moments.map(m=>m&&m.local),['2026-01-16T04:30:00+13:00',null,null,null]);
 assert.deepEqual(t('date.zone',{rows:[{at:'2026-07-01T00:00:00Z'}],field:'at',to:'Europe/Paris'}).rows,[{at:'2026-07-01T00:00:00Z',at_local:'2026-07-01T02:00:00+02:00'}]);
 assert.throws(()=>t('date.zone',{moment:'2026-01-15T23:30:00Z',to:'Mars/Olympus'}),/not a time zone/);assert.throws(()=>t('date.zone',{moment:'2026-01-15',to:'UTC'}),/with its zone/);
});

test('calc.interpolate: the figure on the line between two readings, and nothing beyond them',()=>{
 const rows=[{day:'2026-01-01',level:null},{day:'2026-01-02',level:10},{day:'2026-01-03',level:null},{day:'2026-01-04',level:null},{day:'2026-01-06',level:18},{day:'2026-01-07',level:''}];
 // between 10 on the 2nd and 18 on the 6th: 2 a day → 12 on the 3rd, 14 on the 4th; the 1st and the 7th lie outside
 const r=t('calc.interpolate',{rows,x:'day',y:'level'});assert.deepEqual(r.rows.map(x=>[x.level,x.filled||false]),[[null,false],[10,false],[12,true],[14,true],[18,false],['',false]]);
 assert.deepEqual([r.filled,r.readings,r.left_empty],[2,2,2]);
 // by numbers: (0, 0), (10, 5) and two readings at 20 averaged to 15 → 2.5 at 5, 10 at 15, empty at 25
 const n=t('calc.interpolate',{rows:[{x:0,y:0},{x:10,y:5},{x:20,y:10},{x:20,y:20}],x:'x',y:'y',at:[5,15,20,25,'?']});
 assert.deepEqual(n.at.map(p=>p.y),[2.5,10,15,null,null]);assert.equal(n.readings,3);
 assert.throws(()=>t('calc.interpolate',{rows:[{x:1,y:1}],x:'x',y:'y'}),/At least two rows/);
});

test('text.encode: there and back; a fingerprint that is the same for the same text; what is not in the code it claims is left empty',()=>{
 assert.equal(t('text.encode',{text:'Zoë & co',how:'base64'}).text,'Wm/DqyAmIGNv');assert.equal(t('text.encode',{text:'Wm/DqyAmIGNv',how:'from_base64'}).text,'Zoë & co');
 assert.equal(t('text.encode',{text:'a b&c=d/é',how:'url'}).text,'a%20b%26c%3Dd%2F%C3%A9');assert.deepEqual(t('text.encode',{values:['a+b%26c','%E0%A4%A'],how:'from_url'}).texts,['a b&c',null]);
 assert.equal(t('text.encode',{text:'hi',how:'hex'}).text,'6869');assert.deepEqual(t('text.encode',{values:['6869','686','zz'],how:'from_hex'}).texts,['hi',null,null]);
 // the SHA-256 of "abc", as the standard gives it
 assert.equal(t('text.encode',{text:'abc',how:'sha256'}).text,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
 const r=t('text.encode',{rows:[{email:'ada@example.org'},{email:'ada@example.org'},{email:null}],field:'email',how:'sha256',as:'who'}).rows;assert.equal(r[0].who,r[1].who);assert.equal(r[0].who.length,64);assert.equal(r[2].who,null);
 assert.equal(t('text.encode',{text:'not base64 !!',how:'from_base64'}).text,null);assert.throws(()=>t('text.encode',{text:'x',how:'rot13'}),/how is one of/);
});

test('text.html: the words without the marks',()=>{
 const page='<html><head><title>T</title><style>p{color:red}</style></head><body><!-- note --><h1>Caf&eacute; &amp; bar</h1><p>Open <b>daily</b>,&nbsp;9&ndash;5 &#8212; see <a href="https://example.org/menu">the menu</a> or <a href="javascript:alert(1)">this</a>.</p><ul><li>Tea</li><li>Coffee &#x2615;</li></ul><script>steal()</script></body></html>';
 assert.equal(t('text.html',{text:page}).text,'Caf&eacute; & bar\n\nOpen daily, 9–5 — see the menu or this.\n\n- Tea\n- Coffee ☕');
 assert.equal(t('text.html',{text:page,links:true}).text,'Caf&eacute; & bar\n\nOpen daily, 9–5 — see the menu (https://example.org/menu) or this.\n\n- Tea\n- Coffee ☕');
 assert.deepEqual(t('text.html',{rows:[{body:'<p>a</p><p>b<br>c</p>'},{body:7}],field:'body'}).rows.map(r=>r.body_text),['a\n\nb\nc',null]);
 assert.deepEqual(t('text.html',{values:['1 &lt; 2','plain']}).texts,['1 < 2','plain']);
});
