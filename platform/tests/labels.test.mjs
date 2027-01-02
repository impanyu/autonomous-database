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
 const ins=await call('file.inspect',{id:kept.id,class:'person_row'});assert.match(ins.definition,/name: text, called "姓名"\n  city: text, called "城市"\n  amount: number, called "金额"/);assert.match(ins.left_out,/合计/);
 await call('class.define',{source:ins.definition,reason:'from the file'});const r=await call('person_row.import',{file:kept.id,reason:'rows'});assert.deepEqual([r.created,r.failed.length],[2,0]);
 const found=await call('class.find',{q:'张伟'});assert.deepEqual([found.groups[0].class,found.groups[0].labels.city],['person_row','城市'],'what is found says what its fields are called');
 const rows=(await call('person_row.list',{sort:'amount'})).rows;assert.deepEqual(rows.map(x=>[x.name,x.amount]),[['李娜',89.5],['张伟',1200]]);assert.notEqual(rows[0].id,rows[1].id);
});
test('the pages the library lays out for such a class are titled by what its fields are called',async()=>{
 // a class of every kind of field, none of whose keys is a word
 await call('class.define',{reason:'wide',source:'class wide_row {\n  @layer data\n  column_1: text, required, searchable, called "名称"\n  column_2: text, indexed, called "类别"\n  column_3: number, called "金额"\n  column_4: number, called "数量"\n  column_5: date, indexed, called "日期"\n  column_6: flag, called "已完成"\n  column_7: place, called "位置"\n  column_8: list, called "标签"\n  column_9: text, called "说明"\n}'});
 await call('wide_row.create',{reason:'rows',items:Array.from({length:8},(_,i)=>({id:'w'+i,data:{column_1:'第'+i+'项',column_2:['甲','乙','丙'][i%3],column_3:100+i*13,column_4:3+i,column_5:'2026-0'+(1+i%4)+'-1'+i,column_6:i%2===0,column_7:{lat:30+i,lon:110+i},column_8:['a','b'],column_9:'这是一段比较长的说明文字，用来让需要长文字的页面也适用。'.repeat(3)}}))});
 let n=0;const bad=[];
 for(const cls of ['person_row','wide_row']){
 const lib=await call('page.library',{class:cls});const fit=lib.rows.filter(r=>r.fits!==false&&r.ready!==false).map(r=>r.id);assert.ok(fit.length>3,'patterns fit: '+fit.length);
 for(const id of fit){let r;try{r=await call('page.install',{id,params:{class:cls},name:'pr'+(n++),reason:'to read its titles'});}catch{continue}
  for(const pg of r.pages||r.made||[]){const got=await call('page.get',{id:pg.id||pg}),d=got.data||got;// ({column_1} in a title is where the object's own value goes, not a word shown)
  const shown=t=>/column[ _]\d/i.test(String(t||'').replace(/\{[a-z0-9_]+\}/g,''));const WORDS=['title','text','note','empty','label','hint','caption','placeholder','button','means'];const walk=b=>{for(const x of b||[]){for(const k of WORDS)if(shown(x[k]))bad.push(id+' '+k+': '+String(x[k]).slice(0,80));if(x.with&&typeof x.with==='object')for(const k of WORDS)if(typeof x.with[k]==='string'&&/\s/.test(x.with[k])&&shown(x.with[k]))bad.push(id+' with.'+k+': '+x.with[k].slice(0,80));walk(x.blocks)}};if(shown(d.title))bad.push(id+': '+d.title);walk(d.blocks);}}
 }
 assert.ok(n>30,'installed '+n);assert.deepEqual(bad,[]);
});
test('a file headed by what the fields are called goes back into the class, wherever its columns stand — as the data page exports it',async()=>{
 // the export: a UTF-8 mark, id first, the headings as the fields are called
 const kept=await imp.keep(db,boss,{name:'export.csv',bytes:new TextEncoder().encode('\uFEFFid,金额,姓名,城市\n'+(await call('person_row.list',{sort:'amount'})).rows.map(r=>[r.id,r.amount+1000,r.name,r.city+'市'].join(',')).join('\n')+'\n')});
 const dry=await call('person_row.import',{file:kept.id,reason:'back in',dry:true});assert.deepEqual([dry.updated,dry.created,dry.failed.length],[2,0,0]);assert.deepEqual(dry.fields_taken.slice().sort(),['amount','city','name']);
 await call('person_row.import',{file:kept.id,reason:'back in'});const rows=(await call('person_row.list',{sort:'amount'})).rows;
 assert.deepEqual(rows.map(x=>[x.name,x.city,x.amount]),[['李娜','上海市',1089.5],['张伟','北京市',2200]]);
});
test('a block people write into says those words too: a form is headed by what the class calls its fields',async()=>{
 await call('class.define',{reason:'visits',source:'class visit_note {\n  @layer data\n  @entries members\n  store: text, required, called "门店"\n  tidy: number, called "整洁度"\n  seen: flag\n}'});
 const made=await call('page.install',{id:'entry',params:{class:'visit_note'},reason:'a form'});const id=(made.made||[])[0].id;
 const p=await call('page.show',{id});const form=p.blocks.find(b=>Array.isArray(b.inputs));assert.ok(form,'a block with inputs');
 assert.deepEqual(form.labels,{store:'门店',tidy:'整洁度'});
});
