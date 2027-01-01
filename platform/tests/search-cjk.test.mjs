import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Words written without spaces between them (Chinese, Japanese, Thai) are found by any part of them: each character
// is a word of its own in the index (schema step 14) and is asked for in its order (find.ts wordsOf).
const {at}=scratch('search-cjk-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),find=await at('find');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin');const call=(t,a)=>o.callTool(db,boss,t,a);
await call('class.define',{reason:'notes',source:'class memo {\n  @layer data\n  title: text, searchable\n  body: text, searchable\n}'});
await call('memo.create',{reason:'three',items:[
 {id:'n1',data:{title:'北京门店季度总结',body:'本季度北京门店销售额同比增长百分之十二，客流稳定。'}},
 {id:'n2',data:{title:'上海仓库盘点',body:'盘点发现三件货物缺失，已通知供应商。iPhone手机两台。'}},
 {id:'n3',data:{title:'Quarterly review',body:'Sales in Beijing grew; supplier notified about missing goods. Ref 2606-0133.'}},
 {id:'n4',data:{title:'東京出張メモ',body:'来週の会議はオンラインで行います。'}}]});
const ids=async q=>(await call('memo.list',{q,fields:['title']})).rows.map(r=>r.id).sort();

test('what is asked, as the index is asked',()=>{
 assert.equal(find.wordsOf('supplier miss'),'supplier:* & miss:*');assert.equal(find.wordsOf('销售额'),'(销 <-> 售 <-> 额)');assert.equal(find.wordsOf('京'),'京');
 assert.equal(find.wordsOf('iphone手机 上海'),'(iphone <-> 手 <-> 机) & (上 <-> 海)');assert.equal(find.wordsOf('手机ip'),'(手 <-> 机 <-> ip:*)');assert.equal(find.wordsOf('  '),null);
});
test('a Chinese or Japanese text is found by any part of it, in order; other scripts as before',async()=>{
 for(const [q,want] of [['北京',['n1']],['销售额',['n1']],['供应商',['n2']],['门店季度',['n1']],['盘点发现',['n2']],['同比增长',['n1']],['客流 销售额',['n1']],['手机',['n2']],['iphone手机',['n2']],['会議',['n4']],['オンライン',['n4']],
   ['supplier',['n3']],['suppl',['n3']],['2606-0133',['n3']],['quarterly rev',['n3']],['额售销',[]],['北京 上海',[]],['深圳',[]]])assert.deepEqual(await ids(q),want,q);
 // a change is indexed the same way
 await call('memo.update',{id:'n3',data:{body:'改为中文：已通知供应商补货。'},reason:'in Chinese now'});assert.deepEqual(await ids('供应商'),['n2','n3']);assert.deepEqual(await ids('supplier'),[]);
});
test('what was there before the step is indexed again by it',async()=>{
 const S=await at('schema');await db.query('delete from platform_schema where version=14');await db.query(`update object_search set tsv=to_tsvector('simple','x') where kind='memo'`);assert.deepEqual(await ids('北京'),[]);
 const r=await S.migratePlatform(db);assert.deepEqual(r.applied,[14]);assert.deepEqual(await ids('销售额'),['n1']);
});
test('one search across the classes reads a class that marks nothing searchable too, through its texts',async()=>{
 await call('class.define',{reason:'shops',source:'class shop {\n  @layer data\n  name: text\n  city: text\n  size: number\n}\nclass tally {\n  @layer data\n  n: number\n}'});
 await call('shop.create',{reason:'two',items:[{id:'s1',data:{name:'朝阳大悦城店',city:'北京',size:300}},{id:'s2',data:{name:'Harbour Cafe',city:'Leeds',size:80}}]});
 const f=async q=>(await call('class.find',{q})).groups.map(g=>[g.class,g.rows.map(r=>r.id).join(','),g.searched_in.join(',')]);
 assert.deepEqual(await f('大悦城'),[['shop','s1','name,city']]);assert.deepEqual(await f('harbour'),[['shop','s2','name,city']]);
 assert.deepEqual((await f('北京')).sort(),[['memo','n1','title,body'],['shop','s1','name,city']]);
 const r=await call('class.find',{q:'深圳'});assert.equal(r.groups.length,0);
});
