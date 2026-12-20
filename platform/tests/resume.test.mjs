import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Work goes on when what it asked for comes back (queue.ts): a request an agent sends while working on a piece of
// work belongs to that piece; when it ends, the asker is given its work again with what came of it.
const {at}=scratch('resume-test');
const {openDb}=await at('open'),q=await at('queue'),jobs=await at('jobs'),dbm=await at('db');
const db=await openDb({memory:true});test.after(()=>db.close());
const ask=(task,to,about,what)=>dbm.authored({by:'agent:work',task},()=>jobs.send(db,{topic:'request',to,target:about,body:{what},from:'agent:work'}));

test('the asker is given its work again when what it asked for ends, with what came of it; side by side answers are gathered',async()=>{
 const goal=await jobs.send(db,{topic:'request',to:'work',target:'goal',body:{what:'A database of ports'},from:'user:admin'});
 const mine=await q.claim(db,'work');assert.equal(mine.id,goal.queued.task);
 await ask(mine.id,'io_in','sources','Find sources of ports');await ask(mine.id,'data','classes','Define the classes');
 await q.finish(db,mine.id,'done',{summary:'Asked for sources and classes.'});
 assert.equal(await q.claim(db,'work'),null);                                         // nothing to do until something comes back
 const a=await q.claim(db,'io_in');await q.finish(db,a.id,'done',{summary:'Two sources are on.'});
 const b=await q.claim(db,'data');await q.finish(db,b.id,'returned',{summary:'The classes need the sources first.'});
 const again=await q.claim(db,'work');assert.ok(again);assert.notEqual(again.id,mine.id);assert.equal(again.target,'request:goal');assert.equal(again.requested_by,'user:admin');
 assert.equal(again.payload.what,'A database of ports');assert.equal(again.payload.round,1);
 assert.deepEqual(again.payload.progress.map(p=>p.you_said||[p.asked,p.of,p.ended,p.said].join(' | ')),['Asked for sources and classes.','Find sources of ports | io_in | done | Two sources are on.','Define the classes | data | returned | The classes need the sources first.']);
 // the next round carries what came before; a goal is not given again without end
 await ask(again.id,'data','classes','Define the classes now');await q.finish(db,again.id,'done',{summary:'Asked the data layer again.'});
 const c=await q.claim(db,'data');await q.finish(db,c.id,'done',{summary:'Two classes are defined.'});
 const third=await q.claim(db,'work');assert.equal(third.payload.round,2);assert.equal(third.payload.progress.length,5);assert.equal(third.payload.progress[4].said,'Two classes are defined.');
 await q.finish(db,third.id,'done',{summary:'All of it is done.'});assert.equal(await q.claim(db,'work'),null);          // done, and nothing out: it rests
 let t=third;for(let i=0;i<14;i++){await ask(t.id,'data','more','More');await q.finish(db,t.id,'done',{summary:'Asked for more.'});const d=await q.claim(db,'data');await q.finish(db,d.id,'done',{summary:'More.'});const n=await q.claim(db,'work');if(!n){assert.equal(i,10);return;}t=n;}
 assert.fail('a goal was given again without end');
});
test('a request that is not sent from within a piece of work is nobody\'s to resume',async()=>{
 await jobs.send(db,{topic:'request',to:'refine',target:'alone',body:{what:'Work something out'},from:'user:admin'});
 const t=await q.claim(db,'refine');await q.finish(db,t.id,'done',{summary:'Worked out.'});
 assert.equal(await q.claim(db,'work'),null);assert.equal(await q.claim(db,'refine'),null);
});
