import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The words a field is shown under (called "…"): written in the class, kept with it, sent with each block of a page,
// and given to a column of a file whose heading is not in Latin letters.
const {at}=scratch('labels-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),files=await at('files'),imp=await at('import');
files.useFileStore(files.memoryStore());
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin');const call=(t,a)=>o.callTool(db,boss,t,a);

test('a field says what it is called, beside what it means; the class keeps it and says it back',async()=>{
 await call('class.define',{reason:'staff',source:'class staff {\n  @layer data\n  name: text, required, called "姓名" "Who it is"\n  city: text, indexed, called "城市"\n  pay: number "Per month"\n}'});
 const d=await call('class.describe',{name:'staff'}).catch(()=>o.describe(db,boss,{name:'staff'}));const f=Object.fromEntries(d.fields.map(x=>[x.key,x]));
 assert.deepEqual([f.name.label,f.name.means,f.name.required,f.city.label,f.city.indexed,f.pay.label,f.pay.means],['姓名','Who it is',true,'城市',true,undefined,'Per month']);
 // the same text again is no change
 const again=await call('class.define',{reason:'again',source:'class staff {\n  @layer data\n  name: text, required, called "姓名" "Who it is"\n  city: text, indexed, called "城市"\n  pay: number "Per month"\n}'});assert.equal(JSON.stringify(again).includes('"created":true'),false);
 await assert.rejects(()=>call('class.define',{reason:'x',source:'class bad_one {\n  @layer data\n  name: text, called ""\n}'}),/called "…" is the words shown/);
});
test('a page block says the words its fields are shown under',async()=>{
 await call('staff.create',{items:[{id:'a',data:{name:'张伟',city:'北京',pay:9000}}],reason:'one'});
 await call('page.create',{id:'staff_list',data:{title:'Staff',audience:'members',blocks:[{title:'Staff',class:'staff',fields:['name','city','pay'],limit:10}]},reason:'list'});
 const p=await call('page.show',{id:'staff_list'});assert.deepEqual(p.blocks[0].labels,{name:'姓名',city:'城市'});
});
test('a file with headings in Chinese: the class suggested calls its fields by them, and takes the rows',async()=>{
 const kept=await imp.keep(db,boss,{name:'人员.csv',bytes:new TextEncoder().encode('姓名,城市,金额\n张伟,北京,"1,200.00"\n李娜,上海,89.50\n合计,,"1,289.50"\n')});
 const ins=await call('file.inspect',{id:kept.id,class:'person_row'});assert.match(ins.definition,/column_1: text, called "姓名"\n  column_2: text, called "城市"\n  column_3: number, called "金额"/);assert.match(ins.left_out,/合计/);
 await call('class.define',{source:ins.definition,reason:'from the file'});const r=await call('person_row.import',{file:kept.id,reason:'rows'});assert.deepEqual([r.created,r.failed.length],[2,0]);
 const found=await call('class.find',{q:'张伟'});assert.deepEqual([found.groups[0].class,found.groups[0].labels.column_2],['person_row','城市'],'what is found says what its fields are called');
 const rows=(await call('person_row.list',{sort:'column_3'})).rows;assert.deepEqual(rows.map(x=>[x.column_1,x.column_3]),[['李娜',89.5],['张伟',1200]]);assert.notEqual(rows[0].id,rows[1].id);
});
