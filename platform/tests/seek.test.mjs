// One search across the classes (seek.ts: class.find): the words are looked for in every class the caller may read,
// the hits gathered by class, and nobody finds what they may not read.
import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
const {at}=scratch('seek-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),access=await at('access');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),member=access.callerOfUser({id:'mona',role:'member'});const call=(t,a,c=boss)=>o.callTool(db,c,t,a);
await call('class.define',{reason:'to try',source:'class shop {\n  @layer data\n  name: text, searchable\n  town: text, searchable\n  seats: number\n}\nclass drink {\n  @layer data\n  name: text, searchable\n  note: text\n}\nclass tally {\n  @layer data\n  n: number\n}\nclass memo {\n  @layer data\n  @entries members\n  text: text, searchable\n}'});
await call('shop.create',{reason:'rows',items:[{id:'s1',data:{name:'Harbour Cafe',town:'Portside',seats:20}},{id:'s2',data:{name:'Mill Bakery',town:'Harbour Row',seats:8}},{id:'s3',data:{name:'Elm Deli',town:'Elmfield',seats:12}}]});
await call('drink.create',{reason:'rows',items:[{id:'d1',data:{name:'Harbour blend',note:'dark'}},{id:'d2',data:{name:'Oat milk',note:'for the harbour cafe'}}]});
await call('tally.create',{reason:'rows',items:[{id:'t1',data:{n:1}}]});

test('the words are found in every class with a field to search by words, the hits gathered by class with their count',async()=>{
 const r=await call('class.find',{q:'harbour'});assert.equal(r.q,'harbour');assert.deepEqual(r.groups.map(g=>[g.class,g.total,g.title,g.rows.map(x=>x.id).sort()]),[['shop',2,'name',['s1','s2']],['drink',1,'name',['d1']]]);
 assert.equal(r.total,3);assert.ok(r.searched>=3,'shop, drink and memo are searched (and the platform\'s own classes that hold a text); tally has nothing to search by words');assert.deepEqual(r.groups[0].searched_in,['name','town']);
 assert.deepEqual((await call('class.find',{q:'harbour',limit:1})).groups.map(g=>[g.class,g.total,g.rows.length]),[['shop',2,1],['drink',1,1]]);
 assert.deepEqual((await call('class.find',{q:'harbour',classes:['drink']})).groups.map(g=>g.class),['drink']);
 assert.deepEqual((await call('class.find',{q:'zebra'})).groups,[]);
 assert.deepEqual((await call('class.find',{q:'harbour',layers:['io_out']})).groups,[]);
});
test('what is asked wrongly is refused in plain words; a member finds only what a member may read',async()=>{
 const plain=e=>{assert.doesNotMatch(e.message,/undefined|NaN|Cannot read|\[object/);return true;};
 await assert.rejects(call('class.find',{}),e=>{assert.match(e.message,/q is the words to look for/);return plain(e);});
 await assert.rejects(call('class.find',{q:'h'}),/two letters at least/);await assert.rejects(call('class.find',{q:'harbour',limit:99}),/1 to 20/);
 await assert.rejects(call('class.find',{q:'harbour',classes:'shop'}),/classes is a list/);await assert.rejects(call('class.find',{q:'harbour',layers:'data'}),/layers is a list/);
 const mine=await call('class.find',{q:'harbour'},member);const own=await call('shop.list',{q:'harbour'},member).then(r=>r.rows.length,()=>0);
 assert.equal((mine.groups.find(g=>g.class==='shop')||{rows:[]}).rows.length,own,'no more of a class than its own list gives that person');
});
