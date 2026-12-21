import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// What a first-time user ran into (a review that followed the README as a newcomer), each kept right by a test: the
// platform is never left without an administrator, a mistake is answered with what to do next, an argument that is
// not one is refused rather than passed over, and rows that share a key are one object.
const {at}=scratch('newcomer-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),o=await at('objects'),layers=await at('layers'),imp=await at('import'),lang=await at('language/interpreter');
const db=await openDb({memory:true});const s=await serve(db,{});test.after(async()=>{await s.close();await db.close();});
const http=async(path,key,body,headers={})=>{const r=await fetch('http://127.0.0.1:'+s.port+path,{method:body!==undefined?'POST':'GET',headers:{...(key?{authorization:'Bearer '+key}:{}),'content-type':'application/json',...headers},...(body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});return {status:r.status,...await r.json()};};
const admin=await access.firstAdmin(db);const boss=layers.callerFor('work','user:admin');const call=(t,a)=>o.callTool(db,boss,t,a);

test('the last administrator is not demoted, suspended or deleted; a role and a status are ones the platform knows',async()=>{
 await assert.rejects(call('user.update',{id:'admin',data:{role:'member'},reason:'step down'}),/only administrator/);
 await assert.rejects(call('user.update',{id:'admin',data:{status:'suspended'},reason:'a rest'}),/only administrator/);
 await assert.rejects(call('user.delete',{id:'admin',reason:'goodbye'}),/only administrator/);
 await assert.rejects(call('user.create',{id:'vi',data:{name:'Vi',role:'viewer'},reason:'a new one'}),/role is admin, member, or the layer/);
 await call('user.create',{id:'second',data:{name:'Second',role:'admin'},reason:'a second administrator'});
 await assert.rejects(call('user.update',{id:'admin',data:{role:'data'},reason:'the other has no key yet'}),/only administrator who can come in/);await call('user.issue_key',{id:'second'});
 await assert.rejects(call('user.update',{id:'second',data:{status:'asleep'},reason:'odd'}),/status is active or suspended/);
 await call('user.update',{id:'admin',data:{role:'data'},reason:'now there is another'});               // with another administrator it may
 await assert.rejects(call('user.update',{id:'second',data:{status:'suspended'},reason:'the last one again'}),/only administrator/);
 await call('user.update',{id:'admin',data:{role:'admin'},reason:'back'});
});

test('a mistake is answered with what to do next',async()=>{
 assert.match((await http('/me','adp_not-a-key')).error,/not accepted: it is mistyped, was taken back/);assert.match((await http('/me')).error,/A key is needed/);
 const bad=await http('/call',admin,'{"method": "user.list", ');assert.equal(bad.status,400);assert.match(bad.error,/not valid JSON/);
 assert.match((await http('/call',admin,'[1]')).error,/is a JSON object, for example/);
 const noSource=await http('/run',admin,{script:'return 1'});assert.equal(noSource.status,400);assert.match(noSource.error,/Send the script as \{"source"/);
 const failing=await http('/run',admin,{source:'return user.lst({})'});assert.equal(failing.status,400);assert.equal(failing.ok,false);assert.match(failing.error,/"user" has: .*list/);assert.ok(failing.error.length<700);
 assert.match(lang.unknownTool('nothing.list',['user.list','user.get','job.list']),/no class "nothing" you reach \(classes: user, job\)/);
 const form=await http('/files?name=a.csv',admin,'--x\r\ncontent-disposition: form-data; name="file"\r\n\r\na,b\r\n--x--',{'content-type':'multipart/form-data; boundary=x'});
 assert.equal(form.status,400);assert.match(form.error,/Send the file itself as the body/);
 assert.match((await http('/nowhere',admin)).error,/POST \/files/);
 await call('class.define',{reason:'to try',source:'class thing {\n  @layer data\n  @means "A thing"\n  name: text "Its name"\n  size: number "How big"\n}'});
 await assert.rejects(call('thing.create',{id:'a',data:{name:'A'},reason:'x'}),/at least three letters/);
 await assert.rejects(call('thing.create',{id:'a',data:{name:'A'}}),/Every change names its reason/);
 await assert.rejects(call('thing.delete',{reason:'which one'}),/Name the thing to delete/);
 await assert.rejects(call('feed.run',{id:'nope'}),/No feed "nope"/);
 await assert.rejects(call('source.ask',{id:'nowhere',operation:'x'}),/No source "nowhere" here.*source\.install/);
});

test('an argument a method does not have is refused, not passed over; a grouped list is sorted by its own columns and paged',async()=>{
 for(const [id,name,size] of [['a','red',1],['b','red',2],['c','red',3],['d','blue',5],['e','green',1],['f','green',1]])await call('thing.create',{id,data:{name,size},reason:'some things'});
 await assert.rejects(call('thing.list',{filter:{name:'red'}}),/"thing.list" takes where, q, .*"filter" is not one of them \(did you mean "where"\?\)/);
 await assert.rejects(call('thing.get',{id:'a',version:1}),/"version" is not one of them \(did you mean "at"\?\)/);
 await assert.rejects(call('thing.list',{limit:'ten'}),/limit is a whole number, 1 or more/);await assert.rejects(call('thing.list',{limit:-5}),/limit is a whole number/);
 await assert.rejects(call('thing.list',{offset:-1}),/offset is a whole number, 0 or more/);
 assert.equal((await call('thing.list',{where:{name:'red'},limit:2})).rows.length,2);
 const top=await call('thing.list',{group:['name'],agg:{n:'count',total:'sum:size'},sort:'-n',limit:2});
 assert.deepEqual(top.rows.map(r=>[r.name,r.n]),[['red',3],['green',2]]);assert.equal(top.more,true);
 assert.deepEqual((await call('thing.list',{group:['name'],agg:{n:'count'},sort:'-n',limit:2,offset:2})).rows.map(r=>r.name),['blue']);
 assert.deepEqual((await call('thing.list',{group:['name'],agg:{total:'sum:size'},sort:['-total']})).rows.map(r=>r.name),['red','blue','green']);
 // sorted by a field many share, the pages of a listing still show every object once: the id settles ties
 const paged=[];for(let o=0;o<6;o+=2)paged.push(...(await call('thing.list',{sort:'name',limit:2,offset:o})).rows.map(r=>r.id));
 assert.deepEqual(paged,['d','e','f','a','b','c']);assert.deepEqual((await call('thing.list',{sort:'-size',limit:6})).rows.map(r=>r.id),['d','c','b','a','e','f']);
 assert.deepEqual((await call('thing.list',{group:['name']})).rows.map(r=>r.name),['blue','green','red']);
 await assert.rejects(call('thing.list',{group:['name'],sort:'size'}),/sorted by its own columns \(name, n\)/);
});

test('rows that share a key are one object: the last is taken, the rest are counted, and a second run changes nothing',async()=>{
 const table={columns:['day','what'],rows:[{day:'2026-01-01',what:'New Year'},{day:'2026-07-04',what:'Independence Day'},{day:'2026-01-01',what:'New Year (observed)'}]};
 await call('class.define',{reason:'to try',source:'class holiday {\n  @layer data\n  @means "A holiday"\n  what: text "Its name"\n}'});
 const take=dry=>imp.takeRows(db,boss,{class:'holiday',table,key:'day',reason:'a feed of holidays',origin:'test',numbered:'t',dry});
 const dry=await take(true);assert.deepEqual([dry.created,dry.duplicates],[2,1]);
 const first=await take(false);assert.deepEqual([first.created,first.updated,first.duplicates],[2,0,1]);assert.match(first.duplicates_note,/does not tell the rows apart/);
 assert.equal((await call('holiday.get',{id:'2026-01-01'})).what,'New Year (observed)');
 const again=await take(false);assert.deepEqual([again.created,again.updated,again.same],[0,0,2]);
});

test('a date is written year first and read as UTC; a method on an object that is not there says so; a job is named after its layer',async()=>{
 await call('class.define',{reason:'to try',source:'class visit {\n  @layer data\n  @means "A visit"\n  on: date "When"\n  method note() { return this.on }\n}'});
 await assert.rejects(call('visit.create',{id:'v0',data:{on:'03/04/2026'},reason:'which month'}),/a date written year first/);
 await call('visit.create',{id:'v1',data:{on:'2026-03-04'},reason:'a day'});await call('visit.create',{id:'v2',data:{on:'2026-03-04 09:30'},reason:'a moment without a zone'});
 await call('visit.create',{id:'v3',data:{on:'2026-03-04T09:30:00+02:00'},reason:'a moment with one'});
 assert.deepEqual((await call('visit.list',{sort:'id'})).rows.map(r=>r.on),['2026-03-04T00:00:00.000Z','2026-03-04T09:30:00.000Z','2026-03-04T07:30:00.000Z']);
 await assert.rejects(call('visit.get',{id:'v1',at:'yesterday'}),/or how long ago: -30m, -2h, -7d/);
 await assert.rejects(o.act(db,boss,{class:'visit',action:'note',id:'zzz'}),/^Error: No visit "zzz"\.$/);
 await assert.rejects(call('job.create',{id:'stockwatch',data:{title:'x',script:'return 1',triggers:[]},reason:'no layer in its name'}),/named "<layer>\.<name>".*"stockwatch" is not a layer/);
});

test('a key has a name: it is listed, taken back alone, may end by itself, and may be one that only reads',async()=>{
 await call('user.create',{id:'kay',data:{name:'Kay',role:'data'},reason:'someone of the data layer'});
 const a=await call('user.issue_key',{id:'kay',note:'laptop'}),b=await call('user.issue_key',{id:'kay',note:'dashboard',read_only:true,expires:'30d'});
 assert.match(a.id,/^k_[0-9a-f]{10}$/);assert.equal(b.read_only,true);assert.ok(Date.parse(b.expires_at)>Date.now()+29*86400_000);
 await assert.rejects(call('user.issue_key',{id:'kay',expires:'2020-01-01'}),/a date still to come/);
 const listed=(await call('user.keys',{id:'kay'})).rows;assert.deepEqual(listed.map(k=>[k.note,k.status,k.read_only]).sort(),[['dashboard','in use',true],['laptop','in use',false]]);
 assert.ok(!JSON.stringify(listed).includes('adp_'));
 // the key that only reads: reads, and runs a script that reads; changes nothing
 assert.equal((await http('/me',b.key)).read_only,true);
 assert.equal((await http('/call',b.key,{method:'thing.list',args:{limit:1}})).ok,true);
 assert.equal((await http('/run',b.key,{source:'return len(thing.list({}).rows)'})).ok,true);
 assert.equal((await http('/call',b.key,{method:'feed.state',args:{}})).ok,true);
 for(const body of [{method:'thing.create',args:{id:'z',data:{name:'Z'},reason:'try it'}},{method:'thing.delete',args:{id:'a',reason:'try it'}},{method:'class.define',args:{source:'class q {\n  @layer data\n  n: text\n}',reason:'try it'}},{method:'job.run',args:{id:'data.x'}}])
  assert.match((await http('/call',b.key,body)).error,/This key only reads/);
 assert.match((await http('/run',b.key,{source:'thing.update({id: "a", data: {size: 9}, reason: "try it"})'})).error,/This key only reads/);
 assert.equal((await http('/files?name=a.csv',b.key,'a,b')).status,403);
 assert.equal((await http('/call',a.key,{method:'thing.update',args:{id:'a',data:{size:2},reason:'the other key writes'}})).ok,true);
 // one key taken back: the other goes on
 await assert.rejects(call('user.revoke_key',{id:'kay',key:a.key}),/never by the key itself/);await assert.rejects(call('user.revoke_key',{id:'kay',key:'k_0000000000'}),/has no key/);
 assert.deepEqual(await call('user.revoke_key',{id:'kay',key:a.id}),{revoked:1});
 assert.equal((await http('/me',a.key)).status,401);assert.equal((await http('/me',b.key)).status,200);
 // a key that has ended is not accepted
 await db.query("update platform_keys set expires_at=now()-interval '1 minute' where id=$1",[b.id]);
 assert.equal((await http('/me',b.key)).status,401);assert.equal((await call('user.keys',{id:'kay'})).rows.find(k=>k.key===b.id).status,'ended');
});

test('a script sent to /run is one piece of work: what it changed is taken back together',async()=>{
 const r=await http('/run',admin,{source:'thing.create({id: "u1", data: {name: "one"}, reason: "a batch"})\nthing.create({id: "u2", data: {name: "two"}, reason: "a batch"})\nthing.update({id: "b", data: {size: 99}, reason: "a batch"})\nreturn missing.call({})'});
 assert.equal(r.ok,false);assert.match(r.run,/^run_/);                                               // it failed halfway: three writes are kept
 assert.equal((await call('thing.get',{id:'b'})).size,99);
 const dry=await call('task.undo',{id:r.run,reason:'it failed halfway',dry:true});assert.equal(dry.undone,3);
 await call('task.undo',{id:r.run,reason:'it failed halfway'});
 assert.equal(await call('thing.get',{id:'u1'}),null);assert.equal(await call('thing.get',{id:'u2'}),null);assert.equal((await call('thing.get',{id:'b'})).size,2);
});

test('many objects are changed or removed by a condition; a class with objects changes where its objects allow it',async()=>{
 await call('class.define',{reason:'to try',source:'class part {\n  @layer data\n  @means "A part"\n  name: text\n  colour: text\n  weight: text\n}\nclass bolt extends part {\n  thread: text\n}'});
 await call('part.create',{items:[1,2,3,4,5,6].map(i=>({id:'p'+i,data:{name:'part '+i,colour:i%2?'red':'blue',weight:String(i*10)}})),reason:'six parts'});
 await call('bolt.create',{id:'b1',data:{name:'bolt',colour:'red',weight:'5'},reason:'a bolt'});
 await assert.rejects(call('part.update',{id:'p1',where:{},data:{colour:'x'},reason:'both'}),/not both/);
 await assert.rejects(call('part.update',{where:'all',data:{colour:'x'},reason:'odd'}),/where is a condition/);
 assert.deepEqual(await call('part.update',{where:{colour:'red'},data:{colour:'crimson'},reason:'renamed',dry:true}),{dry:true,matched:3,ids:['p1','p3','p5']});
 assert.deepEqual(await call('part.update',{where:{colour:'red'},data:{colour:'crimson'},reason:'renamed'}),{matched:3,updated:3,failed:[]});
 assert.equal((await call('part.history',{id:'p1'})).rows?.length??(await call('part.history',{id:'p1'})).versions?.length,2);
 // a field in use is not removed; emptied everywhere (the bolt too), it is
 const without='class part {\n  @layer data\n  @means "A part"\n  name: text\n  colour: text\n}';
 await assert.rejects(call('class.define',{reason:'drop weight',source:without}),/is removed once no object holds a value in it; 7 do.*part\.update\(\{where: \{weight: \{empty: false\}\}/);
 await call('part.update',{where:{weight:{empty:false}},data:{weight:null},reason:'weights go'});
 await assert.rejects(call('class.define',{reason:'drop weight',source:without}),/1 do/);
 await call('bolt.update',{where:{},data:{weight:null},reason:'weights go'});
 assert.equal((await call('class.define',{reason:'drop weight',source:without})).problems,undefined);
 // required once every object has a value
 const req=without.replace('colour: text','colour: text, required');await call('part.update',{id:'p2',data:{colour:null},reason:'unknown'});
 await assert.rejects(call('class.define',{reason:'colour required',source:req}),/becomes required once every object has a value in it; 1 have none/);
 await call('part.update',{where:{colour:{empty:true}},data:{colour:'grey'},reason:'filled'});assert.equal((await call('class.define',{reason:'colour required',source:req})).problems,undefined);
 // delete by a condition, taken back as one piece of work
 const r=await http('/run',admin,{source:'return part.delete({where: {colour: "blue"}, reason: "blue ones go"})'});assert.deepEqual(r.result,{matched:2,deleted:2,failed:[]});
 assert.equal((await call('part.list',{count:true})).total,4);
 await call('task.undo',{id:r.run,reason:'they were wanted'});assert.equal((await call('part.list',{count:true})).total,6);
});

test('an object others point to stays until they point elsewhere; a run that made both is still undone whole',async()=>{
 await call('class.define',{reason:'to try',source:'class town {\n  @layer data\n  name: text\n}\nclass house {\n  @layer data\n  name: text\n  town: ref town\n}'});
 const r=await http('/run',admin,{source:'town.create({id: "t1", data: {name: "T"}, reason: "a town"})\nhouse.create({id: "h1", data: {name: "H", town: "t1"}, reason: "a house"})\nhouse.create({id: "h2", data: {name: "H2", town: "t1"}, reason: "a house"})\nreturn 1'});assert.equal(r.ok,true);
 await assert.rejects(call('town.delete',{id:'t1',reason:'gone'}),/pointed to by house "h1" \(town\), house "h2" \(town\): change or delete them first \(house\.list\(\{where: \{town: "t1"\}\}\)/);
 const u=await call('task.undo',{id:r.run,reason:'not wanted'});assert.equal(u.undone,3);assert.deepEqual(u.failed,[]);
 assert.equal(await call('town.get',{id:'t1'}),null);
 await call('town.create',{id:'t2',data:{name:'T2'},reason:'a town'});await call('house.create',{id:'h3',data:{name:'H3',town:'t2'},reason:'a house'});
 await call('class.define',{reason:'to try',source:'class postcard {\n  @layer io_out\n  of: ref town\n}'});await call('postcard.create',{id:'pc',data:{of:'t2'},reason:'made from the town'});
 await call('house.update',{id:'h3',data:{town:null},reason:'moved out'});assert.deepEqual(await call('town.delete',{id:'t2',reason:'empty now'}),{id:'t2',deleted:true});
});

test('a file that is a text is found by what it says; a list does not carry its words',async()=>{
 const enc=s=>new TextEncoder().encode(s);
 const a=await imp.keep(db,boss,{name:'minutes.md',bytes:enc('# Board minutes\nThe harbour dredging contract was approved. Harbour fees stay.')});
 const b=await imp.keep(db,boss,{name:'page.html',bytes:enc('<html><style>.zebra{}</style><body><p>Lighthouse repairs</p><script>var walrus=1</script></body></html>')});
 const c=await imp.keep(db,boss,{name:'photo.bin',bytes:new Uint8Array([0,1,2,3,0,255,254])});
 assert.deepEqual((await call('file.list',{q:'dredging'})).rows.map(r=>r.id),[a.id]);
 assert.deepEqual((await call('file.list',{q:'lighthouse'})).rows.map(r=>r.id),[b.id]);
 assert.equal((await call('file.list',{q:'walrus'})).rows.length,0);assert.equal((await call('file.list',{q:'zebra'})).rows.length,0);
 assert.deepEqual((await call('file.list',{q:'minutes'})).rows.map(r=>r.id),[a.id]);                    // by its name too
 const listed=(await call('file.list',{})).rows;assert.ok(listed.length>=3&&listed.every(r=>r.words===undefined));
 assert.match((await call('file.get',{id:a.id})).words,/^minutes md board the harbour dredging contract was approved fees stay$/);
 assert.equal((await call('file.get',{id:c.id})).words,'photo bin');assert.equal((await call('file.get',{id:c.id})).format,undefined);assert.deepEqual((await call('file.list',{q:'minutes.md'})).rows.map(r=>r.id),[a.id]);
 assert.ok((await call('file.list',{fields:['words'],where:{name:'minutes.md'}})).rows[0].words.includes('harbour'));
});

test('a place is a field: objects are found within a distance of a point, nearest first',async()=>{
 await call('class.define',{reason:'to try',source:'class station {\n  @layer data\n  name: text\n  at: place "Where it is"\n}'});
 await call('station.create',{items:[{id:'paris',data:{name:'Paris',at:{lat:48.8566,lon:2.3522}}},{id:'versailles',data:{name:'Versailles',at:'48.8049, 2.1204'}},{id:'lyon',data:{name:'Lyon',at:{lat:45.764,lon:4.8357}}},
  {id:'suva',data:{name:'Suva',at:{lat:-18.1416,lon:178.4419}}},{id:'apia',data:{name:'Apia',at:{lat:-13.8333,lon:-171.75}}},{id:'nowhere',data:{name:'Nowhere'}}],reason:'some stations'});
 assert.deepEqual((await call('station.get',{id:'versailles'})).at,{lat:48.8049,lon:2.1204});
 await assert.rejects(call('station.create',{id:'bad',data:{name:'x',at:{lat:120,lon:0}},reason:'off the map'}),/is a place: \{lat: 48\.85, lon: 2\.35\}/);
 const near=p=>call('station.list',{where:{at:{within:p}}}).then(r=>r.rows.map(x=>x.id));
 assert.deepEqual(await near({lat:48.80,lon:2.13,km:30}),['versailles','paris']);                       // nearest first
 assert.deepEqual(await near({lat:48.8566,lon:2.3522,km:5}),['paris']);
 assert.deepEqual(await near({lat:48.8566,lon:2.3522,km:500}),['paris','versailles','lyon']);
 assert.deepEqual(await near({lat:-16,lon:-178,km:1000}),['suva','apia']);                               // across the date line
 assert.deepEqual((await call('station.list',{where:{at:{within:{lat:48.85,lon:2.35,km:500}},name:{prefix:'L'}}})).rows.map(x=>x.id),['lyon']);
 assert.deepEqual((await call('station.list',{where:{at:{empty:true}}})).rows.map(x=>x.id),['nowhere']);
 await assert.rejects(near({lat:48,km:5}),/within is a point and a distance/);await assert.rejects(call('station.list',{sort:'at'}),/a list with within is nearest first/);
 await assert.rejects(call('station.list',{where:{at:{gt:1}}}),/tested with empty and within/);
});

test('an agent from outside uses the platform through /mcp, as the user of its key',async()=>{
 const rpc=(key,method,params,id=1)=>http('/mcp',key,{jsonrpc:'2.0',id,method,...(params?{params}:{})});
 const init=await rpc(admin,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'t',version:'0'}});
 assert.equal(init.result.protocolVersion,'2025-06-18');assert.ok(init.result.capabilities.tools);assert.equal(init.result.serverInfo.name,'autonomous-database');
 assert.equal((await rpc(admin,'initialize',{protocolVersion:'1999-01-01'})).result.protocolVersion,'2025-11-25');
 const note=await fetch('http://127.0.0.1:'+s.port+'/mcp',{method:'POST',headers:{authorization:'Bearer '+admin,'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})});assert.equal(note.status,202);
 assert.deepEqual((await rpc(admin,'tools/list')).result.tools.map(t=>t.name),['classes','call','run']);
 const tool=(key,name,args)=>rpc(key,'tools/call',{name,arguments:args}).then(r=>({...r.result,json:(()=>{try{return JSON.parse(r.result.content[0].text)}catch{return null}})()}));
 assert.ok((await tool(admin,'classes',{})).json.classes.some(c=>c.class==='thing'));
 assert.equal((await tool(admin,'call',{method:'thing.get',args:{id:'a'}})).json.id,'a');
 const ran=await tool(admin,'run',{source:'return len(thing.list({}).rows)'});assert.ok(ran.json.result>0);assert.match(ran.json.run,/^run_/);
 const bad=await tool(admin,'call',{method:'thing.create',args:{id:'q',data:{name:'Q'}}});assert.equal(bad.isError,true);assert.match(bad.content[0].text,/Every change names its reason/);
 assert.equal((await tool(admin,'run',{source:'return nothing.at.all()'})).isError,true);
 assert.equal((await rpc(admin,'resources/list')).error.code,-32601);assert.equal((await rpc(admin,'tools/call',{name:'drop'})).error.code,-32602);
 assert.equal((await http('/mcp','adp_wrong',{jsonrpc:'2.0',id:1,method:'tools/list'})).status,401);
 // a member has no scripts; a key that only reads writes nothing here either
 await call('user.create',{id:'mem',data:{name:'Mem',role:'member'},reason:'someone from outside'});const mem=(await call('user.issue_key',{id:'mem'})).key;
 assert.deepEqual((await rpc(mem,'tools/list')).result.tools.map(t=>t.name),['classes','call']);
 const ro=(await call('user.issue_key',{id:'second',read_only:true})).key;
 assert.match((await tool(ro,'call',{method:'thing.delete',args:{id:'a',reason:'try it'}})).content[0].text,/This key only reads/);
});
