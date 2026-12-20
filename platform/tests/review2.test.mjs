import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// What a second outside review found, each kept right by a test: a script cannot take the server down, a safety net
// that is asked for is never silently off, a key does not outlive its user, the work of one layer is not read by a
// layer that does not reach it, and what is sent wrong is refused in words, not with a fault.
const {at}=scratch('review2-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),o=await at('objects'),layers=await at('layers'),imp=await at('import'),{shell}=await at('shell'),formats=await at('formats');
const db=await openDb({memory:true});const s=await serve(db,{});test.after(async()=>{await s.close();await db.close();});
// (a connection kept open from before a long test may have been closed by the server: asked once more)
const http=async(path,key,body)=>{const ask=()=>fetch('http://127.0.0.1:'+s.port+path,{method:body!==undefined?'POST':'GET',headers:{...(key?{authorization:'Bearer '+key}:{}),'content-type':'application/json',connection:'close'},...(body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
 const r=await ask().catch(()=>ask());
 const t=await r.text();let j;try{j=JSON.parse(t);}catch{j={};}return Array.isArray(j)?{status:r.status,list:j}:{status:r.status,...j};};
const admin=await access.firstAdmin(db);const boss=layers.callerFor('work','user:admin');const call=(t,a)=>o.callTool(db,boss,t,a);
const api=(key,method,args)=>http('/call',key,{method,args});
const person=async(id,role,opts={})=>{await call('user.create',{id,data:{name:id,role},reason:'someone to try with'});return (await call('user.issue_key',{id,...opts})).key;};
await call('class.define',{reason:'to try',source:'class sale {\n  @layer data\n  @means "A sale"\n  note: text, searchable\n  amount: number\n  sold_on: date\n  approved: flag, by audit\n  method tag(t) { self.update({id: this.id, data: {note: t}, reason: "tagged"}) }\n  static method mk(i) { return self.create({id: i, data: {note: "made"}, reason: "made by a method"}) }\n}\nclass measure {\n  @layer refine\n  @means "Something worked out"\n  value: number\n}\nclass leaflet {\n  @layer io_out\n  @means "A page"\n  title: text\n}'});
await call('sale.create',{items:[1,2,3,4,5].map(i=>({id:'s'+i,data:{note:'sale '+i,amount:i*10}})),reason:'five sales'});

test('a script cannot take the server down: what it makes is weighed, and the rest are answered meanwhile',async()=>{
 const big=await shell(db,boss,'let a = []\nfor (let i = 0; i < 3000; i++) { push(a, join(range(1000000), str(i))) }\nreturn len(a)');
 assert.equal(big.ok,false);assert.match(big.error.message,/more than one run may hold|budget of/);
 const slow=shell(db,boss,'let a = range(200000)\nlet t = 0\nfor (let i = 0; i < 4000; i++) { t = t + len(sort(a)) }\nreturn t');
 const t0=Date.now();assert.equal((await http('/health')).ok,true);assert.ok(Date.now()-t0<3000);
 assert.equal((await slow).ok,false);
 const round=await http('/run',admin,{source:'let o = {}\no.self = o\nreturn o'});assert.equal(round.status,400);assert.match(round.error,/holds itself/);
});

test('a safety net asked for is never silently off: dry, read_only and an argument that is not one',async()=>{
 assert.deepEqual(await call('sale.delete',{id:'s1',dry:true,reason:'only looking'}),{dry:true,matched:1,ids:['s1']});assert.ok(await call('sale.get',{id:'s1'}));
 assert.deepEqual(await call('sale.update',{id:'s1',data:{note:'x'},dry:true,reason:'only looking'}),{dry:true,matched:1,ids:['s1']});assert.equal((await call('sale.get',{id:'s1'})).note,'sale 1');
 for(const [tool,args] of [['sale.update',{where:{},data:{note:'n'},dry:'yes',reason:'a dry one'}],['sale.delete',{id:'s1',dry:'true',reason:'a dry one'}],['change.back_to',{at:'-1m',reason:'a dry one',dry:'yes'}],
   ['task.undo',{id:'run_x',reason:'a dry one',dry:1}],['sale.restore',{id:'s1',version:1,reason:'a dry one',dry:'true'}],['user.issue_key',{id:'admin',read_only:'true'}],['user.issue_key',{id:'admin',read_only:1}]])
  await assert.rejects(call(tool,args),/is true or false .*nothing was done/,tool);
 assert.equal((await call('sale.list',{count:true})).total,5);
 await assert.rejects(call('user.issue_key',{id:'admin',readonly:true}),/"readonly" is not one of them/);
 await assert.rejects(call('sale.restore',{id:'s1',version:1,at:'-1m',reason:'which'}),/not both/);await assert.rejects(call('sale.restore',{id:'s1',version:1.5,reason:'half'}),/whole number/);
 await assert.rejects(call('sale.create',{id:'x',data:{note:'x'},items:[{id:'y',data:{}}],reason:'both'}),/not both/);
 await assert.rejects(call('task.undo',{id:'run_never',reason:'no such run'}),/Nothing that was changed carries the name/);
});

test('a key does not outlive its user, and the platform keeps an administrator who can come in',async()=>{
 const old=await person('temp','member');assert.equal((await http('/me',old)).status,200);
 await call('user.delete',{id:'temp',reason:'gone'});assert.equal((await http('/me',old)).status,401);
 await call('user.create',{id:'temp',data:{name:'Temp again',role:'admin'},reason:'the id is used again'});
 const again=await http('/me',old);assert.equal(again.status,401);assert.match(again.error,/gone/);
 assert.equal((await call('user.keys',{id:'temp'})).rows.every(k=>k.status==='taken back'),true);
 // the only administrator with a key keeps it; a second administrator without a key does not count
 await assert.rejects(call('user.revoke_keys',{id:'admin'}),/would leave no administrator with a key/);
 const only=(await call('user.keys',{id:'admin'})).rows.find(k=>k.status==='in use').key;
 await assert.rejects(call('user.revoke_key',{id:'admin',key:only}),/would leave no administrator with a key/);
 await assert.rejects(call('user.update',{id:'admin',data:{role:'member'},reason:'step down'}),/only administrator who can come in/);
 await call('user.issue_key',{id:'temp'});assert.deepEqual(await call('user.revoke_key',{id:'admin',key:only}),{revoked:1});
 assert.equal((await http('/me',admin)).status,401);
});

test('what a call or a run changed — through methods too, and when it is very much — is taken back by its name',async()=>{
 const key=(await call('user.issue_key',{id:'temp'})).key;
 const r=await http('/run',key,{source:'let x = sale.get({id: "s3"})\nx.tag("via a method")\nsale.mk("mk1")\nsale.update({id: "s5", data: {amount: 1}, reason: "direct"})\nreturn 1'});assert.equal(r.ok,true);
 const u=await call('task.undo',{id:r.run,reason:'all of it'});assert.equal(u.undone,3);
 assert.equal((await call('sale.get',{id:'s3'})).note,'sale 3');assert.equal(await call('sale.get',{id:'mk1'}),null);assert.equal((await call('sale.get',{id:'s5'})).amount,50);
 await call('class.define',{reason:'to try',source:'class row {\n  @layer data\n  n: number\n}'});
 const file=await imp.keep(db,boss,{name:'rows.csv',bytes:new TextEncoder().encode('id,n\n'+Array.from({length:5200},(_,i)=>'r'+i+','+i).join('\n'))});
 const done=await api(key,'row.import',{file:file.id,key:'id',reason:'many rows'});assert.equal(done.result.created,5200);assert.match(done.run,/^run_/);
 const first=await call('task.undo',{id:done.run,reason:'not wanted'});assert.equal(first.undone,5000);assert.equal(first.more,true);
 const rest=await call('task.undo',{id:done.run,reason:'not wanted'});assert.equal(rest.undone,200);assert.equal(rest.more,undefined);
 assert.equal((await call('row.list',{count:true,limit:1})).total,0);
});

test('the work of a layer is read by those who reach it: io_in, refine and io_out do not read each other through the work layer',async()=>{
 const refine=await person('rita','refine'),out=await person('otto','io_out');
 await call('measure.create',{id:'m1',data:{value:42},reason:'worked out'});
 assert.equal((await api(refine,'job.create',{id:'refine.secretjob',data:{title:'a refine job',script:'return measure.list({}).rows',triggers:[]},reason:'to try'})).ok,true);
 const ran=await api(refine,'job.run',{id:'refine.secretjob'});assert.equal(ran.ok,true);
 await api(refine,'request.emit',{to:'data',about:'m1',body:{secret:'REFINE-MSG-SECRET'}}).catch(()=>null);
 await shell(db,layers.callerFor('refine','user:rita'),'emit request({to: "data", about: "m1", body: {secret: "REFINE-MSG-SECRET"}})');
 const mine=await api(refine,'task.list',{where:{pool:'refine.secretjob'}});assert.ok(mine.result.rows.length>=1);
 const theirs=await api(out,'task.list',{limit:500});assert.equal(theirs.ok,true);assert.ok(!JSON.stringify(theirs.result).includes('secretjob'));assert.ok(!JSON.stringify(theirs.result).includes('"value":42'));
 assert.equal((await api(out,'task.get',{id:mine.result.rows[0].id})).result,null);
 assert.ok(!JSON.stringify((await api(out,'message.list',{where:{about:'m1'},limit:500})).result).includes('REFINE-MSG-SECRET'));
 assert.ok(JSON.stringify(await call('message.list',{where:{about:'m1'},limit:500})).includes('REFINE-MSG-SECRET'));assert.ok(JSON.stringify((await api(refine,'message.list',{where:{about:'m1'},limit:500})).result).includes('REFINE-MSG-SECRET'));
 assert.match((await api(out,'job.create',{id:'io_out.listen',data:{title:'listens',script:'return 1',triggers:[{on:'measure.changed'}]},reason:'to try'})).error,/does not listen to "measure.changed".*io_out does not reach/);
 assert.equal((await api(out,'job.create',{id:'io_out.follow',data:{title:'follows the data',script:'return 1',triggers:[{on:'sale.changed'}]},reason:'to try'})).ok,true);
 assert.match((await api(out,'job.create',{id:'data.sneak',data:{layer:'io_out',title:'x',script:'return 1',triggers:[]},reason:'to try'})).error,/named after its layer/);
 // a member changes what names them a writer; a layer's own yes/no field is set on many at once
 const mem=await person('mona','member');await call('leaflet.create',{id:'p1',data:{title:'Hers'},writers:['mona'],reason:'a page of hers'});await call('leaflet.create',{id:'p2',data:{title:'Not hers'},reason:'another'});
 assert.equal((await api(mem,'leaflet.update',{id:'p1',data:{title:'Changed by her'},reason:'my page'})).ok,true);
 assert.match((await api(mem,'leaflet.update',{id:'p2',data:{title:'x'},reason:'not mine'})).error,/only the objects that name you among their writers|not yours/);
 assert.match((await api(mem,'leaflet.create',{id:'p9',data:{title:'x'},reason:'new'})).error,/written by the io_out layer/);
 assert.match((await api(mem,'leaflet.restore',{id:'nope',version:1,reason:'x y z'})).error,/No leaflet "nope"/);
 const audit=await person('ada','audit');const marked=await api(audit,'sale.update',{where:{},data:{approved:true},reason:'all looked at'});assert.equal(marked.result.updated,marked.result.matched);assert.ok(marked.result.matched>=5);
 const sent=await api(refine,'message.send',{topic:'request',to:'data',target:'m1',body:{}}).catch(()=>null);void sent;
});
function admin2(){return admin2.key;}

test('what is sent wrong is refused in words, never with a fault',async()=>{
 admin2.key=admin2.key||(await call('user.issue_key',{id:'temp'})).key;const k=admin2.key;
 const cases=[['sale.list',{where:{note:'a\u0000b'}}],['sale.create',{id:'n1',data:{note:'n\u0000ul'},reason:'a nul'}],['sale.get',{id:'a\u0000'}],['sale.create',{id:'n2',data:{note:'lone \ud800 half'},reason:'half a pair'}],
  ['sale.list',{where:{amount:{gt:'abc'}}}],['sale.list',{where:{amount:{gt:{a:1}}}}],['sale.list',{where:{amount:{in:[[1],{a:2},null]}}}],['sale.restore',{id:'s1',version:1e30,reason:'far away'}],
  ['sale.list',{group:['note'],agg:{note:'count'}}],['sale.list',{where:Array.from({length:300}).reduce(w=>({or:[w]}),{note:'x'})}],['sale.create',{id:'d1',data:{sold_on:'2026-02-30'},reason:'no such day'}]];
 assert.equal((await api(k,'sale.list',{offset:1e30,limit:1e30})).result.rows.length,0);
 for(const [method,args] of cases){const r=await api(k,method,args);assert.equal(r.status,400,method+' '+JSON.stringify(args).slice(0,60)+' → '+r.status+' '+r.error);assert.equal(r.ok,false);}
 assert.match((await api(k,'sale.create',{id:'d1',data:{sold_on:'2026-02-30'},reason:'no such day'})).error,/no such day as 2026-02-30/);
 assert.equal((await http('/classes?name=%00',k)).status,400);
 assert.equal((await api(k,'sale.list',{group:['note'],agg:{t:'sum:amount'},limit:1})).ok,true);                                  // a name of one letter is a name
 const edge=await api(k,'sale.list',{where:{id:'s2'},count:true,limit:1});assert.equal(edge.result.total,1);assert.equal(edge.result.more,undefined);
 assert.match((await api(k,'sale.list',{limit:2})).result.more,/offset: 2/);
 // found by words in the past too
 const then=new Date().toISOString();await new Promise(r=>setTimeout(r,20));await call('sale.update',{id:'s2',data:{note:'changed since'},reason:'later'});
 assert.deepEqual((await call('sale.list',{at:then,q:'sale 2'})).rows.map(r=>r.id),['s2']);
 // a file: five and a half with a comma; a quote that never closes
 assert.equal(formats.valueAs('5,5','number'),5.5);assert.equal(formats.valueAs('1,234,567','number'),1234567);assert.equal(formats.valueAs('12.5','number'),12.5);assert.equal(formats.valueAs('abc','number'),'abc');
 assert.throws(()=>formats.parseDelimited('a,b\n1,"never closed\n2,ok\n',','),/opened and never closed/);
 // unique is added over values that are unique
 await call('class.define',{reason:'to try',source:'class town {\n  @layer data\n  name: text\n}'});await call('town.create',{items:[{id:'a',data:{name:'Lyon'}},{id:'b',data:{name:'Lyon'}}],reason:'two of a name'});
 await assert.rejects(call('class.define',{reason:'unique names',source:'class town {\n  @layer data\n  name: text, unique\n}'}),/becomes unique once no two objects share a value; 2 hold "Lyon"/);
});

test('/mcp answers in its own protocol when a message cannot be read, and takes several at once',async()=>{
 const k=admin2.key;
 const bad=await http('/mcp',k,'{"jsonrpc": ');assert.equal(bad.status,400);assert.equal(bad.error.code,-32700);
 const batch=await http('/mcp',k,[{jsonrpc:'2.0',id:1,method:'ping'},{jsonrpc:'2.0',method:'notifications/initialized'},{jsonrpc:'2.0',id:2,method:'tools/list'}]);
 assert.deepEqual(batch.list.map(m=>m.id),[1,2]);assert.equal(batch.list[1].result.tools.length,3);
 assert.equal((await http('/mcp',k,{jsonrpc:'2.0',id:null,method:'ping'})).error.code,-32600);
 const none=await fetch('http://127.0.0.1:'+s.port+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});assert.equal(none.status,401);assert.equal(none.headers.get('www-authenticate'),'Bearer');
});
