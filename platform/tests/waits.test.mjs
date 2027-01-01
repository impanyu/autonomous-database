import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Messages between programs and agents (jobs.ts, queue.ts): a message to a program starts one run of it; a run that
// waits for replies is put by and goes on when they are in; each reply finds the one run that waits for it, by the id
// of the request; a wait ends in time; a request is called off with what it asked in turn; an agent that asked a
// program is given its work again when the run ends.
const {at}=scratch('waits-test');
const {openDb}=await at('open');const db=await openDb({memory:true});test.after(()=>db.close());
const m=await at('jobs'),queue=await at('queue');
await m.syncBuiltins(db);await db.query(`update jobs set status='paused'`);
const save=async(id,script,triggers=[])=>{const r=await m.setJob(db,{id,title:id,script,triggers,by:id.split('.')[0]});assert.equal(r.ok,true,(r.problems||[]).join(' '));return m.getJob(db,id);};
const task=async id=>(await db.query(`select id::text, kind, pool, status, result, payload, parent_id::text, target from work_tasks where id=$1::uuid`,[id])).rows[0];
// The dispatcher's rounds, until nothing is running and nothing can start.
const pump=async()=>{for(let i=0;i<400;i++){const d=await m.dispatch(db);const busy=Number((await db.query(`select count(*)::int n from work_tasks where status='running' and position('.' in pool)>0`)).rows[0].n);
  const due=Number((await db.query(`select count(*)::int n from work_tasks where status='queued' and position('.' in pool)>0 and (kind='call' or payload ? 'journal')`)).rows[0].n);
  if(!d.started.length&&!busy&&!due)return;await new Promise(r=>setTimeout(r,10));}throw new Error('the runs did not come to rest');};
const start=async(id,args={})=>{const r=await m.runJob(db,await m.getJob(db,id),{trigger:'manual',args:{trigger:'manual',message:null,...args},by:'user:admin'});assert.ok(r,'started');return r;};

test('a program calls another and waits: it is put by, holding nothing, and goes on with what the other returned; called twice at once, each run gets its own reply',async()=>{
 await save('refine.double','return {twice: args.n * 2, by: args.message.from}');
 await save('refine.outer','let id = send({to: "refine.double", body: {n: args.n}})\nlet got = wait(id, {within: "1h"})\nreturn {n: args.n, twice: got.twice, asked: id}');
 const a=await start('refine.outer',{n:3}),b=await start('refine.outer',{n:10});
 assert.ok(a.waiting&&b.waiting);assert.notEqual(a.runId,b.runId);
 for(const r of [a,b]){const t=await task(r.runId);assert.equal(t.status,'waiting');assert.deepEqual(t.payload.waits.ids,r.waiting.ids);}
 assert.equal((await m.getJob(db,'refine.outer')).runningUntil,null,'a run that waits does not hold its program');
 const [ca,cb]=[await task(a.waiting.ids[0]),await task(b.waiting.ids[0])];assert.deepEqual([ca.kind,ca.pool,ca.parent_id,cb.parent_id],['call','refine.double',a.runId,b.runId]);
 await pump();
 const [ta,tb]=[await task(a.runId),await task(b.runId)];assert.deepEqual([ta.status,tb.status],['done','done']);
 assert.deepEqual(ta.result.returned,{n:3,twice:6,asked:a.waiting.ids[0]});assert.deepEqual(tb.result.returned,{n:10,twice:20,asked:b.waiting.ids[0]});
 assert.equal(ta.payload.journal,undefined,'what it kept to go on with is dropped when it ends');
 assert.deepEqual((await task(a.waiting.ids[0])).result.returned,{twice:6,by:'job:refine.outer'});
});

test('a program asks an agent and waits for what it says; one that failed, or was too slow, fails at the wait',async()=>{
 await save('refine.asker','let id = send({to: "data", about: "stock", body: {what: "count the stock"}})\ntry { return {said: wait(id, {within: "2h"}).summary} } catch (e) { return {failed: e.message} }');
 const a=await start('refine.asker');const req=await task(a.waiting.ids[0]);assert.deepEqual([req.pool,req.status,req.parent_id],['data','queued',a.runId]);
 const got=await queue.claim(db,'data');assert.equal(got.id,req.id);await queue.finish(db,got.id,'done',{summary:'412 on the shelves'});
 await pump();assert.deepEqual((await task(a.runId)).result.returned,{said:'412 on the shelves'});
 const b=await start('refine.asker');const g2=await queue.claim(db,'data');await queue.finish(db,g2.id,'failed',{summary:'the shelves are locked'});
 await pump();assert.match((await task(b.runId)).result.returned.failed,/failed: the shelves are locked/);
 // too slow: its time runs out, and the next round of the dispatcher goes on with it
 const c=await start('refine.asker');await db.query(`update work_tasks set payload=jsonb_set(payload,'{waits,until}','1') where id=$1::uuid`,[c.runId]);
 const kept=(await task(c.runId)).payload.journal;const u=kept.find(e=>e[0]==='u');u[1]=1;await db.query(`update work_tasks set payload=jsonb_set(payload,'{journal}',$2::jsonb) where id=$1::uuid`,[c.runId,JSON.stringify(kept)]);
 await pump();assert.match((await task(c.runId)).result.returned.failed,/no reply within 2h/);
 await queue.finish(db,(await queue.claim(db,'data')).id,'done',{summary:'late'});
});

test('the first of several to end; the rest is called off, with what it asked in turn; a program that fails fails the wait of the one that called it',async()=>{
 await save('refine.slow','let id = send({to: "io_in", about: "feed", body: {what: "fetch it"}})\nreturn wait(id)');
 await save('refine.breaks','stop("nothing to do", {why: args.why})');
 await save('refine.race','let ids = [send({to: "refine.slow", body: {}}), send({to: "refine.breaks", body: {why: "empty"}})]\nlet first = wait(ids, {any: true})\nlet off = cancel(ids[0])\nlet hard = null\ntry { wait(ids[1]) } catch (e) { hard = e.message }\nreturn {first: first, off: off, hard: hard}');
 const r=await start('refine.race');await pump();const t=await task(r.runId);assert.equal(t.status,'done',JSON.stringify(t.result).slice(0,400));
 const out=t.result.returned;assert.equal(out.first.ok,false);assert.match(out.first.error,/it stopped: nothing to do/);assert.match(out.hard,/failed: it stopped: nothing to do/);
 // the slow one was waiting for an agent: both it and what it asked are off
 assert.deepEqual(out.off,{cancelled:2,running:0});
 const slow=(await db.query(`select id::text, status from work_tasks where pool='refine.slow' order by created_at desc limit 1`)).rows[0];assert.equal(slow.status,'cancelled');
 assert.equal((await db.query(`select status from work_tasks where parent_id=$1::uuid`,[slow.id])).rows[0].status,'cancelled');
 assert.equal(await queue.claim(db,'io_in'),null,'the agent is not given what was called off');
});

test('who may start a program with a message; an agent that asked a program is given its work again when the run ends',async()=>{
 await save('data.tidy','return {tidied: args.shelf}');await save('data.open','return "open to " + args.message.topic',[{on:'shelf.check'}]);
 await assert.rejects(()=>m.send(db,{topic:'call',to:'data.tidy',body:{},from:'agent:io_out',writes:['io_out']}),/belongs to the data layer and does not listen to "call"/);
 await assert.rejects(()=>m.send(db,{topic:'call',to:'data.nothing',body:{},writes:['data']}),/No program/);
 const ok=await m.send(db,{topic:'shelf.check',to:'data.open',body:{},from:'agent:io_out',writes:['io_out']});assert.equal(ok.queued.program,'data.open');
 await pump();assert.equal((await task(ok.queued.task)).result.returned,'open to shelf.check');
 // an agent at work asks a program: the request belongs to its work
 const w=await queue.enqueue(db,{kind:'message',pool:'data',target:'request:shelves',payload:{what:'put the shelves in order'},requestedBy:'user:admin'});
 const mine=await queue.claim(db,'data');assert.equal(mine.id,w.id);
 const asked=await m.send(db,{topic:'call',to:'data.tidy',body:{shelf:'A3'},from:'agent:data',writes:['data'],parent:mine.id});
 await queue.finish(db,mine.id,'done',{summary:'asked the tidying program'});
 await pump();assert.deepEqual((await task(asked.queued.task)).result.returned,{tidied:'A3'});
 const again=await queue.claim(db,'data');assert.ok(again,'its work comes back');assert.equal(again.target,'request:shelves');
 const came=again.payload.progress.at(-1);assert.deepEqual([came.of,came.ended,came.said],['data.tidy','done','{"tidied":"A3"}']);
 await queue.finish(db,again.id,'done',{summary:'the shelves are in order'});
});

test('a run by hand that pauses says so, and is not told as failed',async()=>{
 const o=await at('objects'),layers=await at('layers');
 const r=await o.callTool(db,layers.callerFor('work','user:admin'),'job.run',{id:'refine.outer',args:{n:2}});
 assert.equal(r.paused,true);assert.equal('ok' in r,false);assert.match(r.note,/paused to wait for 1 reply and goes on by itself/);
 await pump();assert.deepEqual((await task(r.runId)).result.returned.twice,4);
});
