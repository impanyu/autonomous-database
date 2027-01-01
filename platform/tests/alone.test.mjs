import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The platform on its own: a database with nothing in it, the platform's own schema, and no application installed.
// Everything here is done in the platform's language — a class with fields and methods, a class that extends it,
// objects, a job started by a message — which is what makes the platform general: an application is what is
// written on it, not what it is made of.
const {at}=scratch('alone-test');
const {PGlite}=await import('@electric-sql/pglite');const db=new PGlite();db.kind='pglite';db.tx=fn=>db.transaction(t=>fn({query:(q,p)=>t.query(q,p)}));db.close=async()=>{};
const schema=await at('schema'),o=await at('objects'),jobs=await at('jobs'),app=await at('application'),layers=await at('layers');
const data=layers.callerFor('data','tester:1'),manager=layers.callerFor('work','tester:2');

test('the platform starts on an empty database, with no application',async()=>{
 const m=await schema.migratePlatform(db);assert.deepEqual(m.applied,[1,2,3,4,5,6,7,8,9,10,11,12,13,14]);assert.deepEqual((await schema.migratePlatform(db)).applied,[]);
 const a=await app.installed();assert.deepEqual([Object.keys(a.classes),a.jobs.map(j=>j.id)],[[],['data.feeds','data.vectors','work.resources']]);
 // The native methods the platform itself brings: what its language cannot do for itself.
 assert.deepEqual(Object.keys(a.operations).filter(n=>!a.operations[n].tool).sort(),['account.news','account.people','agent.work','change.back_to','class.define','class.embed','class.find','class.install','class.library','class.mark','class.method','comment.add','comment.of','comment.remove','connection.begin','connection.connect','connection.disconnect','connection.finish','connection.let_write','connection.mine','connection.share','drive.list','feed.due','feed.run','feed.state','file.browse','file.edit','file.erase','file.fetch','file.find','file.folder','file.inspect','file.look','file.move','file.parts','file.put_back','file.rename','file.revert','file.send','file.share','file.stay','file.trash','file.tree','file.versions','job.install','job.library','job.run','message.map','message.send','message.traffic','model.answer','model.classify','model.draw','model.embed','model.entities','model.extract','model.read','model.see','model.sentiment','model.served','model.speak','model.summarize','model.transcribe','model.translate','model.usage','model.world','outlet.list','outlet.send','page.enter','page.install','page.library','page.show','resource.check','source.ask','source.check','source.install','source.library','task.answer','task.cleanup','task.undo','task.waiting','tool.call','tool.list','user.issue_key','user.keys','user.revoke_key','user.revoke_keys','web.read']);
 // Only the classes the platform is made of exist.
 const names=(await o.describe(db,manager,{})).classes.map(c=>c.class);
 assert.deepEqual(names.sort(),['agent','change','class','comment','component','connection','feed','file','job','layer','link','message','page','resource','source','task','user']);
});

test('classes, objects, methods and inheritance are written in the platform\'s language alone',async()=>{
 const r=await o.define(db,data,{reason:'a first class',source:`
class account {
  owner: text required
  balance: number
  method deposit(amount) "Add money" {
    if (amount <= 0) { throw "amount must be positive" }
    return self.update({id: args.id, data: {balance: this.balance + amount}, reason: "deposit"})
  }
  method describe() { return this.owner + " has " + str(this.balance) }
  static method total() { return sum(self.list({}).rows.map(a => a.balance)) }
}
class savings extends account {
  rate: number
  method describe() { return super.describe() + " at " + str(this.rate) + "%" }
}`});
 assert.deepEqual(r.defined.map(d=>d.class),['account','savings']);assert.deepEqual(r.problems||[],[]);
 await o.callTool(db,data,'account.create',{id:'a1',data:{owner:'Ada',balance:10},reason:'opened'});
 await o.callTool(db,data,'savings.create',{id:'s1',data:{owner:'Bo',balance:100,rate:2},reason:'opened'});
 await o.callTool(db,data,'account.deposit',{id:'a1',amount:5});
 assert.equal((await o.callTool(db,data,'account.get',{id:'a1'})).balance,15);
 assert.equal(await o.callTool(db,data,'savings.describe',{id:'s1'}),'Bo has 100 at 2%');
 await assert.rejects(o.callTool(db,data,'account.deposit',{id:'a1',amount:-1}),/amount must be positive/);
 // Every write left a change record; the object goes back to what it was.
 const h=await o.history(db,data,{class:'account',id:'a1'});assert.equal(h.versions.length,2);
 // The layer rule holds with no application: the presentation layer does not write the data layer, and the source layer does not read the presentation layer.
 await assert.rejects(o.callTool(db,layers.callerFor('io_out','x:1'),'account.create',{id:'a2',data:{owner:'Cy'},reason:'not mine'}),/belongs to the data layer/);
});

test('a job written in the language is started by a message about an object',async()=>{
 const made=await o.define(db,data,{reason:'a ledger and a job',source:`
class ledger_line {
  account: text
  note: text
}
job data.note_change on account.changed {
  let a = account.get({id: args.message.target})
  new ledger_line({id: args.message.target + "-n", account: args.message.target, note: a.describe()}, "noted")
  return a.balance
}`});
 assert.deepEqual(made.problems||[],[]);
 await o.callTool(db,data,'account.deposit',{id:'a1',amount:1});
 // The message waits in the job's queue; the dispatcher starts the job, which runs on its own.
 let lines=[];
 for(let i=0;i<40&&!lines.length;i++){await jobs.dispatch(db);await new Promise(r=>setTimeout(r,100));lines=(await o.callTool(db,data,'ledger_line.list',{})).rows;}
 if(!lines.length)console.log(JSON.stringify((await db.query('select kind,pool,target,status,result from work_tasks')).rows).slice(0,1200));
 assert.ok(lines.some(l=>l.account==='a1'&&l.note==='Ada has 16'),JSON.stringify(lines));
});

test('with no application the platform has one agent per layer, named after its layer, and each layer\'s work goes to it',async()=>{
 const {installed,agentsOf,queuesOf}=await at('application');const app=await installed();
 assert.deepEqual(agentsOf(app).map(a=>a.id),['io_in','data','refine','io_out','audit','work']);
 assert.deepEqual(queuesOf(app),{io_in:'io_in',data:'data',refine:'refine',io_out:'io_out',audit:'audit',work:'work'});
});
test('messages stay few: a piece of work asks others only so often, a subscription may take only what matters, and the traffic is there to read',async()=>{
 // a piece of work that keeps asking is stopped (every ask is work for someone else)
 const parent=(await db.query(`insert into work_tasks(kind,pool,target,status) values ('message','work','request:busy','running') returning id`)).rows[0].id;
 for(let i=0;i<jobs.MAX_ASKS;i++){const r=await jobs.send(db,{topic:'request',to:'data',target:'ask'+i,body:{what:'thing '+i},from:'agent:work',parent});assert.equal(r.queued.created,true);}
 const over=await jobs.send(db,{topic:'request',to:'data',target:'one_more',body:{what:'again'},from:'agent:work',parent});
 assert.match(over.refused,/has already asked 12 things of others.*end it now/);assert.equal(over.message,undefined);
 // nothing thinks here yet (no model): whoever sends work to an agent is told it will wait
 assert.match(over.waits??(await jobs.send(db,{topic:'request',to:'refine',target:'first',body:{what:'x'},from:'user:1'})).waits,/No model serves "think" yet.*resource\.create/);
 // the people may still be told
 assert.equal((await jobs.send(db,{topic:'request',to:'admin',target:'key',body:{title:'A key is needed',tried:'Asked the source layer to connect, twice.',cannot:'No agent holds the key of that service.',needed:'Enter the key of the service in the console.'},from:'agent:work',parent})).queued.created,true);
 // a subscription that takes only what matters
 assert.match((await jobs.setJob(db,{id:'work.loud',layer:'work',script:'return 1',triggers:[{on:'job.failed',least:0}],by:'work'})).problems.join(' '),/"least" is the lowest priority/);
 assert.equal((await jobs.setJob(db,{id:'work.loud',layer:'work',script:'return 1',triggers:[{on:'thing.happened',least:60,merge:'none'}],by:'work'})).ok,true);
 const waiting=async()=>Number((await db.query(`select count(*)::int n from work_tasks where pool='work.loud' and status='queued'`)).rows[0].n);
 await jobs.emit(db,'thing.happened',{target:'quiet'},50);assert.equal(await waiting(),0);
 await jobs.emit(db,'thing.happened',{target:'loud'},70);assert.equal(await waiting(),1);
 // the traffic: what was sent, what waits where, the limits
 const t=await o.callTool(db,manager,'message.traffic',{});
 assert.ok(t.sent>=jobs.MAX_ASKS+2);assert.ok(t.by_topic.some(x=>x.topic==='request'&&x.sender==='agent:work'&&x.sent>=jobs.MAX_ASKS));
 assert.ok(t.queues.find(q=>q.queue==='data').waiting>=jobs.MAX_ASKS);assert.deepEqual(t.limits.asks_per_piece_of_work,12);assert.deepEqual(t.limits.chain,8);
 await assert.rejects(o.callTool(db,data,'message.traffic',{}),/work/);
});

test('the message of a change nobody listens to is not written; with a listener it is, and a burst merges into one',async()=>{
 const call=(t,a,c=manager)=>o.callTool(db,c,t,a);
 await call('class.define',{source:'class reading {\n  @layer data\n  level: number\n}',reason:'trial'});
 const n=async()=>(await db.query(`select count(*)::int n from messages where topic='reading.changed'`)).rows[0].n;
 await call('reading.import',{rows:Array.from({length:300},(_,i)=>({id:'r'+i,level:i})),key:'id',reason:'a feed'},data);
 assert.equal(await n(),0);assert.equal((await call('reading.history',{id:'r7'},data)).versions.length,1);
 const tr=await call('message.traffic',{});assert.ok(tr.not_written.by_topic.find(x=>x.topic==='reading.changed').n>=300);
 // someone listens: the changes are written, and arrive as one message that lists them
 assert.equal((await jobs.setJob(db,{id:'data.reading_watch',layer:'data',script:'return 1',triggers:[{on:'reading.changed'}],by:'data'})).ok,true);
 await call('reading.import',{rows:Array.from({length:40},(_,i)=>({id:'r'+i,level:i+1})),key:'id',reason:'a feed again'},data);
 assert.equal(await n(),40);
 const q=(await db.query(`select payload from work_tasks where kind='message' and pool='data.reading_watch' and status='queued'`)).rows;assert.equal(q.length,1);assert.equal(q[0].payload.merged,40);
 // an agent that listens is asked once for a burst too, with the objects listed — and again after 200 of them
 await call('agent.update',{id:'audit',data:{listens:['reading.changed']},reason:'the auditor watches readings'});
 await call('reading.import',{rows:Array.from({length:250},(_,i)=>({id:'r'+i,level:i+2})),key:'id',reason:'a third feed'},data);
 const w=(await db.query(`select payload, jsonb_array_length(messages) m from work_tasks where kind='message' and pool='audit' and payload->>'topic'='reading.changed' and status='queued' order by created_at`)).rows;
 assert.deepEqual(w.map(x=>[Object.keys(x.payload.objects).length,x.payload.merged,x.m]),[[200,200,200],[50,50,50]]);assert.equal(w[0].payload.requests,undefined,'what is kept of a burst does not grow with it');
});
test('what is sent by hand is a request; the platform\'s own kinds reach only those who listen; only the manager reaches people',async()=>{
 const call=(t,a,c)=>o.callTool(db,c,t,a);
 assert.ok((await call('message.send',{topic:'request',to:'audit',body:{what:'look at the readings'}},data)).queued.task,'a request crosses layers');
 await assert.rejects(call('message.send',{topic:'reading.changed',to:'io_out',target:'r1',body:{}},data),/is sent by the platform/);
 await assert.rejects(call('message.send',{topic:'job.failed',to:'io_out',body:{}},data),/./);
 await assert.rejects(call('message.send',{topic:'request',to:'admin',body:{title:'a matter for people',tried:'x'.repeat(30),cannot:'y'.repeat(30),needed:'z'.repeat(30)}},data),/Only the manager/);
});
