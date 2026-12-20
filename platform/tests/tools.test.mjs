import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Tools outside (tools.ts): a server of tools is a resource an administrator sets up; its tools are listed and called
// by name. Tried here against a real server of the protocol: the platform's own /mcp door, reached over HTTP.
process.env.PLATFORM_LOCAL_SOURCES='on';
const {at}=scratch('tools-test');
const {openDb}=await at('open'),{serve}=await at('server'),access=await at('access'),o=await at('objects'),layers=await at('layers'),{shell}=await at('shell');
const db=await openDb({memory:true}),farServer=await serve(db,{});
test.after(async()=>{await farServer.close();await db.close();});
process.env.FAR_TOOLS_KEY=await access.firstAdmin(db);
const boss=layers.callerFor('work','user:admin'),refine=layers.callerFor('refine','agent:refine');const call=(t,a,c=boss)=>o.callTool(db,c,t,a);
await o.callTool(db,layers.callerFor('work','user:admin'),'class.define',{reason:'to try',source:'class city {\n  @layer data\n  name: text\n}'});
await o.callTool(db,layers.callerFor('work','user:admin'),'city.create',{id:'tokyo',data:{name:'Tokyo'},reason:'one'});
const where='http://127.0.0.1:'+farServer.port+'/mcp';

test('an administrator sets a tool server up; its tools are listed and called by any layer, and what comes back is data',async()=>{
 assert.match((await call('tool.list',{})).note,/No tool server is set up/);
 await assert.rejects(call('resource.create',{id:'far',data:{kind:'tools',where:'http://example.org/mcp'},reason:'a tool server to try'}),/reached over https/);
 await assert.rejects(call('resource.create',{id:'far',data:{kind:'tools',where,key_name:'FAR_TOOLS_KEY'},reason:'a tool server to try'},refine),/work/);
 await call('resource.create',{id:'far',data:{kind:'tools',where,key_name:'FAR_TOOLS_KEY',limit:{calls_per_day:3}},reason:'another platform\'s tools'});
 const l=await call('tool.list',{},refine);assert.deepEqual(l.rows.map(t=>t.name).sort(),['call','classes','run']);assert.equal(l.rows[0].resource,'far');assert.ok(l.rows[0].means.length>20);assert.equal(typeof l.rows[0].args,'object');
 assert.deepEqual((await call('tool.list',{q:'script'},refine)).rows.map(t=>t.name),['run']);
 const r=await call('tool.call',{resource:'far',name:'call',args:{method:'city.get',args:{id:'tokyo'}}},refine);assert.equal(r.data.name,'Tokyo');assert.equal(r.by,'tool outside');
 const s=await shell(db,refine,'let r = tool.call({resource: "far", name: "call", args: {method: "city.list", args: {}}})\nreturn len(r.data.rows)');assert.equal(s.error,undefined,JSON.stringify(s).slice(0,400));assert.equal(s.returned,1);
 await assert.rejects(call('tool.call',{resource:'far',name:'nothing'},refine),/offers no tool "nothing"\. It offers: /);await assert.rejects(call('tool.call',{resource:'near',name:'call'},refine),/no tool server "near"/);
 await assert.rejects(call('tool.call',{resource:'far',name:'call',args:{method:'unicorn.list',args:{}}},refine),/failed: .*unicorn/);
 // its ceiling holds: every call that reached the server was counted, the one the tool failed too
 await assert.rejects(call('tool.call',{resource:'far',name:'classes'},refine),/ceiling of 3 calls/);
 assert.ok((await call('model.usage',{})).rows.some(u=>u.resource==='far'&&u.purpose==='tool'&&u.calls===3));
});
test('only the tools allowed are offered; a wrong key is said; what is private is never sent out',async()=>{
 await call('resource.update',{id:'far',data:{settings:{allow:['classes']},limit:{calls_per_day:100}},reason:'only reading'});
 await new Promise(r=>setTimeout(r,10));
 process.env.FAR_BAD_KEY='adp_notakey_notakey_notakey';await call('resource.create',{id:'shut',data:{kind:'tools',where,key_name:'FAR_BAD_KEY'},reason:'a wrong key'});
 const l=await call('tool.list',{});assert.ok(l.problems.some(p=>p.resource==='shut'&&/401/.test(p.problem)));
 await call('resource.update',{id:'shut',data:{status:'off'},reason:'not used'});
 await call('class.define',{reason:'to try',source:'class memo {\n  @layer data\n  text: text\n}'});
 await call('memo.create',{id:'m1',data:{text:'for her only'},readers:['mona'],reason:'private'});await call('memo.create',{id:'m2',data:{text:'for all'},reason:'open'});
 const open=await shell(db,boss,'let m = memo.get("m2")\nreturn tool.call({resource: "far", name: "classes", args: {}}).resource');assert.equal(open.returned,'far');
 const shut=await shell(db,boss,'let m = memo.get("m1")\nreturn tool.call({resource: "far", name: "classes", args: {}})');assert.match(JSON.stringify(shut),/only mona may read: nothing is sent to a tool outside/);
});
