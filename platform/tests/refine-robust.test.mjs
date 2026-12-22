import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Every tool of the refinery is given nothing, no rows, one row, rows of junk and arguments of the wrong kind: it
// answers or says in words what it lacks. It never fails as a program does, hangs, or gives a number that is not one.
const {at}=scratch('refine-robust-test');const {openDb}=await at('open'),layers=await at('layers'),o=await at('objects');
const rf=await at('refine'),rm=await at('refine-more'),rb=await at('refine-business'),rl=await at('refine-learn');const tools={...rf.TOOLS,...rm.MORE,...rb.BUSINESS,...rl.LEARN};
// One database for every test here: a process sets the platform's own classes up once, on the first it reads.
const shared=await openDb({memory:true});
test('no tool of the refinery breaks on nothing, on junk, or on the wrong kind of argument',async()=>{
 const db=shared;const c=layers.callerFor('refine','agent:refine');
 const ugly=/Cannot read|is not a function|is not iterable|undefined|NaN|of null|Maximum call|Invalid array|not defined|\[object/;const bad=[];
 const one=[{a:1,b:'x',d:'2026-01-01'}],junk=[{a:null,b:null,d:null},{a:'q',b:5,d:'never'},{}];
 for(const [name,t] of Object.entries(tools)){const keys=String(t.args).match(/[a-z_]+/gi)||[];
  const fill=(rows,v)=>Object.fromEntries(keys.map(k=>[k,k==='rows'||k==='left'||k==='right'?rows:k==='values'||k==='flows'?v:k==='today'?'2026-12-22':['amount','value','actual','plan','x','y','rate','periods'].includes(k)?'a':['date','due','start','end','from','to'].includes(k)?'d':'b']));
  for(const [label,args] of [['nothing',{}],['no rows',fill([],[])],['one row',fill(one,[1])],['junk',fill(junk,[null,'q',{}])],['rows only',{rows:junk}],['wrong kinds',Object.fromEntries(keys.map(k=>[k,7]))]]){
   try{const r=await Promise.race([o.callTool(db,c,name,args),new Promise((_,j)=>setTimeout(()=>j(new Error('HUNG')),10000))]);if(/NaN|Infinity/.test(JSON.stringify(r)))bad.push(name+' ['+label+'] gave a number that is not one');}
   catch(e){const m=String(e&&e.message);if(ugly.test(m)||m==='HUNG'||e instanceof TypeError||e instanceof RangeError)bad.push(name+' ['+label+'] '+m.slice(0,120));}}}
 assert.deepEqual(bad,[]);assert.ok(Object.keys(tools).length>=86);
});

// The same for every operation of the platform, asked as an administrator: nothing, the wrong kinds, odd words, lists
// where a name belongs, a name of nothing. Left out: what reaches outside (models, sources, outlets, the web).
test('no operation of the platform breaks on nothing, the wrong kinds, odd words or a name of nothing',async()=>{
 process.env.PLATFORM_SECRET_KEY||='a-test-master-key-of-enough-length';const {installed}=await at('application');const db=shared;const boss=layers.callerFor('work','user:admin');const app=await installed();
 const ugly=/Cannot read|is not a function|is not iterable|undefined|NaN|of null|Maximum call|Invalid array|not defined|\[object|syntax error|violates|relation |column |duplicate key|invalid input/i;const bad=[];
 for(const name of Object.keys(app.operations).sort()){if(/^(tool\.call|model\.|agent\.run|task\.work|source\.(ask|check|fetch)|feed\.run|outlet\.|message\.send|file\.fetch|web\.|connection\.)/.test(name))continue;
  const keys=String(app.operations[name].args||'').match(/[a-z_]+/gi)||[];
  for(const [label,args] of [['nothing',{}],['wrong kinds',Object.fromEntries(keys.map(k=>[k,7]))],['odd words',Object.fromEntries(keys.map(k=>[k,"x'; drop \u0000 \"y\""]))],['lists',Object.fromEntries(keys.map(k=>[k,[null,{a:[1]}]]))],['a name of nothing',{id:'no_such_thing',reason:'a sweep of the operations'}]]){
   try{await Promise.race([o.callTool(db,boss,name,args),new Promise((_,j)=>setTimeout(()=>j(new Error('HUNG')),15000))]);}
   catch(e){const m=String(e&&e.message);if(ugly.test(m)||m==='HUNG'||e instanceof TypeError||e instanceof RangeError||e instanceof SyntaxError)bad.push(name+' ['+label+'] '+m.slice(0,120));}}}
 assert.deepEqual(bad,[]);
});

// A member who was given nothing asks every operation about a class and a row that are not theirs: nothing of it comes
// back, in an answer or in a refusal, nothing breaks, and the row stands as it was.
test('a member given nothing learns nothing of what is not theirs, from any operation',async()=>{
 process.env.PLATFORM_SECRET_KEY||='a-test-master-key-of-enough-length';const {installed}=await at('application');const db=shared;const boss=layers.callerFor('work','user:admin');const app=await installed();
 await o.callTool(db,boss,'class.define',{reason:'a trial',source:'class secret {\n  @layer data\n  name: text, required, searchable\n  pay: number\n}'});
 await o.callTool(db,boss,'secret.create',{id:'s1',data:{name:'hidden one',pay:9},reason:'a trial'});
 const member={writes:[],sees:[],by:'user:m',user:'m'};const bad=[];
 const ugly=/Cannot read|is not a function|is not iterable|undefined|NaN|of null|Maximum call|not defined|\[object|syntax error|violates|relation |column |duplicate key|invalid input/i;
 for(const name of Object.keys(app.operations).sort()){if(/^(tool\.call|model\.|agent\.run|task\.work|source\.(ask|check|fetch)|feed\.run|outlet\.|message\.send|file\.fetch|web\.|connection\.)/.test(name))continue;
  const keys=String(app.operations[name].args||'').match(/[a-z_]+/gi)||[];
  for(const [label,args] of [['nothing',{}],['the class',{id:'secret',class:'secret',reason:'a member tries'}],['the row',{id:'s1',reason:'a member tries'}],['wrong kinds',Object.fromEntries(keys.map(k=>[k,7]))]]){
   try{const r=await o.callTool(db,member,name,args);if(/hidden one/.test(JSON.stringify(r)||''))bad.push(name+' ['+label+'] told');}
   catch(e){const m=String(e&&e.message);if(/hidden one/.test(m))bad.push(name+' ['+label+'] told in refusing');if(ugly.test(m)||e instanceof TypeError||e instanceof RangeError)bad.push(name+' ['+label+'] '+m.slice(0,120));}}}
 const still=(await o.callTool(db,boss,'secret.list',{})).rows;await db.close();
 assert.deepEqual(bad,[]);assert.equal(still.length,1);assert.equal(still[0].name,'hidden one');assert.equal(still[0].version,1);
});
