import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The refinery's tools (refine.ts): working-out by program on rows the caller holds. They reach no layer, so any caller may use them.
const {at}=scratch('refine-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});test.after(()=>db.close());
const data=layers.callerFor('data','agent:data'),t=(tool,a,c=data)=>o.callTool(db,c,tool,a);
const sales=[{region:'north',month:'2024-01',amount:10},{region:'north',month:'2024-02',amount:20},{region:'south',month:'2024-01',amount:5},{region:'south',month:'2024-02',amount:'1,000'},{region:'south',month:'2024-03',amount:null}];

test('numbers: stats, outliers, trend, correlate',async()=>{
 const s=await t('calc.stats',{values:[1,2,3,4,'x',null]});assert.equal(s.n,4);assert.equal(s.missing,2);assert.equal(s.mean,2.5);assert.equal(s.median,2.5);assert.equal(s.min,1);assert.equal(s.max,4);
 const g=await t('calc.stats',{rows:sales,field:'amount',by:'region'});assert.deepEqual(g.groups.map(x=>[x.region,x.n,x.sum]),[['north',2,30],['south',2,1005]]);
 const out=await t('calc.outliers',{rows:[...[10,11,12,13,12,11,10,12].map(v=>({v})),{v:90,id:'odd'}],field:'v'});assert.equal(out.outliers.length,1);assert.equal(out.outliers[0].id,'odd');
 const tr=await t('calc.trend',{rows:[{x:1,y:3},{x:2,y:5},{x:3,y:7}],x:'x',y:'y'});assert.equal(tr.slope,2);assert.equal(tr.intercept,1);assert.equal(tr.r2,1);
 const td=await t('calc.trend',{rows:[{d:'2024-01-01',y:0},{d:'2024-01-11',y:10}],x:'d',y:'y'});assert.equal(td.slope,1);assert.equal(td.per,'day');assert.equal(td.per_year,365.25);
 assert.equal((await t('calc.correlate',{rows:[{x:1,y:9},{x:2,y:7},{x:3,y:5}],x:'x',y:'y'})).r,-1);
});
test('tables: group, join, pivot, unpivot',async()=>{
 const g=await t('calc.group',{rows:sales,by:['region'],agg:{n:'count',total:'sum:amount',mid:'median:amount',months:'list:month',top:'max:amount'}});
 assert.deepEqual(g.rows,[{region:'north',n:2,total:30,mid:15,months:['2024-01','2024-02'],top:20},{region:'south',n:3,total:1005,mid:502.5,months:['2024-01','2024-02','2024-03'],top:1000}]);
 const j=await t('calc.join',{left:[{iso:'FR',pop:68},{iso:'XX',pop:1}],right:[{code:'fr ',name:'France',pop:67},{code:'DE',name:'Germany'}],on:{left:'iso',right:'code'},keep:'all'});
 assert.deepEqual(j.rows,[{iso:'FR',pop:68,name:'France',right_pop:67},{iso:'XX',pop:1},{code:'DE',name:'Germany'}]);assert.equal(j.matched,1);assert.equal(j.unmatched,1);assert.equal(j.right_only,1);
 const p=await t('calc.pivot',{rows:sales,row:'region',column:'month',value:'amount'});assert.deepEqual(p.columns,['2024-01','2024-02','2024-03']);assert.deepEqual(p.rows[0],{region:'north','2024-01':10,'2024-02':20,'2024-03':null});
 const u=await t('calc.unpivot',{rows:[{country:'FR','2020':1,'2021':2,'2022':''}],keep:'country',name:'year',value:'v'});assert.deepEqual(u.rows,[{country:'FR',year:'2020',v:1},{country:'FR',year:'2021',v:2}]);
});
test('words and amounts: normalize, similar, duplicates, parse, convert',async()=>{
 assert.deepEqual((await t('text.normalize',{values:['São Tomé & Príncipe','  ACME,  Inc. ',null]})).values,['sao tome and principe','acme inc',null]);
 assert.deepEqual((await t('text.normalize',{values:['São Tomé'],as:'key'})).values,['sao_tome']);
 const m=await t('text.similar',{left:['Port of Los Angeles','Rotterdam','Nowhere'],right:['Los Angeles, Port of','Roterdam','Shanghai']});
 assert.deepEqual(m.pairs.map(x=>[x.left,x.right]),[['Port of Los Angeles','Los Angeles, Port of'],['Rotterdam','Roterdam']]);assert.equal(m.unmatched,1);assert.equal(m.pairs[0].score,1);
 const d=await t('calc.duplicates',{rows:[{id:1,name:'Pfizer Inc.'},{id:2,name:'PFIZER INC'},{id:3,name:'Novartis'},{id:4,name:'Pfizer, Inc'}],by:'name'});assert.deepEqual(d.groups[0].rows.map(r=>r.id),[1,2,4]);assert.equal(d.rows_in_groups,3);
 const near=await t('calc.duplicates',{rows:[{name:'Novartis'},{name:'Novartiss'},{name:'Roche'}],by:['name'],least:0.85});assert.equal(near.groups.length,1);assert.equal(near.groups[0].rows.length,2);
 assert.deepEqual((await t('text.parse',{values:['1,234.5','1.234,56','(12)','3.2 million','n/a'],as:'number'})).values,[1234.5,1234.56,-12,3200000,null]);
 assert.deepEqual((await t('text.parse',{values:['45%','-3.5 %'],as:'percent'})).values,[45,-3.5]);
 assert.deepEqual((await t('text.parse',{values:['€1.2bn','USD 5 million','$3'],as:'money'})).values,[{amount:1200000000,currency:'EUR'},{amount:5000000,currency:'USD'},{amount:3,currency:'USD'}]);
 const dates=await t('text.parse',{values:['12 March 2024','Mar 5, 2024','March 2024','2024','2024-02-30','3/4/2024','1st Jan 99'],as:'date'});assert.deepEqual(dates.values,['2024-03-12','2024-03-05','2024-03-01','2024-01-01',null,null,'1999-01-01']);assert.equal(dates.unread,2);
 assert.equal((await t('calc.convert',{value:10,from:'mi',to:'km'})).value,16.09344);assert.deepEqual((await t('calc.convert',{values:[32,212],from:'F',to:'C'})).values,[0,100]);
 await assert.rejects(t('calc.convert',{value:1,from:'kg',to:'km'}),/converts within one kind/);await assert.rejects(t('calc.convert',{value:1,from:'furlong',to:'km'}),/not a unit known here/);
});
test('places and periods',async()=>{
 const tokyo={lat:35.6762,lon:139.6503},osaka={lat:34.6937,lon:135.5023};
 const d=(await t('geo.distance',{from:tokyo,to:osaka})).km;assert.ok(d>390&&d<400,String(d));
 const near=await t('geo.distance',{rows:[{id:'a',lat:35.0,lon:135.76},{id:'b',lat:null,lon:1}],lat:'lat',lon:'lon',to:osaka});assert.ok(near.rows[0].km<50);assert.equal(near.rows[1].km,null);
 const n=await t('geo.nearest',{left:[{id:'kyoto',la:35.0116,lo:135.7681},{id:'sapporo',la:43.06,lo:141.35}],right:[{city:'tokyo',lat:35.6762,lon:139.6503},{city:'osaka',lat:34.6937,lon:135.5023}],lat:{left:'la',right:'lat'},lon:{left:'lo',right:'lon'},within:300});
 assert.deepEqual(n.pairs.map(p=>[p.left.id,p.right.city]),[['kyoto','osaka']]);assert.equal(n.unmatched,1);
 await assert.rejects(t('geo.distance',{from:{lat:95,lon:0},to:osaka}),/from is a place/);
 const p=await t('calc.periods',{rows:[{d:'2024-01-10',v:5},{d:'2024-02-01',v:5},{d:'2024-05-01',v:30},{d:'2025-01-01',v:60},{d:'?',v:1}],date:'d',value:'v',every:'quarter'});
 assert.deepEqual(p.rows,[{period:'2024-Q1',value:10,change:null,change_share:null},{period:'2024-Q2',value:30,change:20,change_share:2},{period:'2025-Q1',value:60,change:30,change_share:1}]);assert.equal(p.unread,1);
 const y=await t('calc.periods',{rows:[{c:'x',year:2020,v:1},{c:'x',year:2021,v:3},{c:'y',year:2020,v:7}],date:'year',value:'v',by:'c'});assert.deepEqual(y.rows.map(r=>[r.c,r.period,r.change]),[['x','2020',null],['x','2021',2],['y','2020',null]]);
});
test('any caller may use them, in a script too; what is given wrong is refused in words',async()=>{
 const member={writes:[],sees:['io_out'],by:'user:mona',user:'mona'};assert.equal((await t('calc.stats',{values:[1,2,3]},member)).mean,2);
 const {shell}=await at('shell');
 {const r=await shell(db,data,'let g = calc.group({rows: [{a: "x", n: 1}, {a: "x", n: 2}], by: ["a"], agg: {t: "sum:n"}})\nreturn g.rows[0].t');assert.equal(r.error,undefined);assert.equal(r.returned,3);}
 assert.deepEqual((await t('text.parse',{rows:[{d:'May 2020'}],field:'d',as:'date'})).values,['2020-05-01']);
 await assert.rejects(t('calc.stats',{rows:'no'}),/Give values|list of rows/);await assert.rejects(t('calc.group',{rows:[{a:1}],by:['a'],agg:{x:'mode:a'}}),/An aggregate is one of/);
 await assert.rejects(t('text.parse',{values:['1'],as:'colour'}),/as is "number"/);await assert.rejects(t('calc.join',{left:[],right:[]}),/on is the field that agrees/);
});
