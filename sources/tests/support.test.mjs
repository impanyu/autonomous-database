import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// A help desk, asked per user: Zendesk Support. No account is ever asked here: each operation runs against a stand-in
// for what the platform hands a source's code (the token of a connection under env, its settings, and a door whose
// answers are shaped like the publisher's documented ones, second page included). All keys and ids below are made up.
const {at}=scratch('support-test');
const lib=await at('sources/index'),{LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');
const all=lib.sourceLibrary();
const run=(operation,params,exits)=>all.zendesk.run(operation,params,exits);
const exitsOf=({key='tok_made_up',settings={subdomain:'acme',email:'ana@acme.example'},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name==='ZENDESK_API_TOKEN'?key:undefined,http:{json:async(url,o)=>{calls.push({url,o});return json(url,o,calls.length);},post:no('post'),raw:no('raw'),text:no('text'),download:no('download')}};};
const q=url=>new URL(url).searchParams;

test('zendesk is described as asked per user, and its specification has nothing missing',()=>{
 const d=all.zendesk.describe;assert.equal(d.per_user,true);assert.equal(d.key_name,'ZENDESK_API_TOKEN');assert.equal(d.base,'https://{subdomain}.zendesk.com');assert.deepEqual(d.account_settings,['email']);
 assert.deepEqual(Object.keys(d.operations).sort(),['organizations','satisfaction_ratings','ticket_metrics','tickets','users']);
 assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='zendesk')),[]);
});

test('tickets: read by cursor newest change first, with the token as documented; left once older than asked',async()=>{
 const t=(id,updated,status='open')=>({id,subject:'S'+id,description:'D',status,priority:'high',type:'question',requester_id:7,assignee_id:9,organization_id:3,group_id:2,tags:['vip','eu'],via:{channel:'email'},satisfaction_rating:{score:'good'},created_at:'2026-12-01T00:00:00Z',updated_at:updated});
 const page1=Array.from({length:100},(_,i)=>t(1000-i,'2026-12-20T00:00:00Z',i%2?'open':'solved')),page2=[t(5,'2026-12-19T00:00:00Z'),t(4,'2026-11-01T00:00:00Z')];
 const ex=exitsOf({json:async(url,o,n)=>n===1?{tickets:page1,meta:{has_more:true,after_cursor:'CUR1'},links:{next:'x'}}:{tickets:page2,meta:{has_more:false,after_cursor:null}}});
 const r=await run('tickets',{changed_from:'2026-12-10',status:'open',count:500},ex);
 assert.equal(ex.calls.length,2);const u=new URL(ex.calls[0].url);assert.equal(u.origin+u.pathname,'https://acme.zendesk.com/api/v2/tickets');assert.equal(q(ex.calls[0].url).get('page[size]'),'100');assert.equal(q(ex.calls[0].url).get('sort'),'-updated_at');assert.equal(q(ex.calls[1].url).get('page[after]'),'CUR1');
 assert.equal(ex.calls[0].o.headers.Authorization,'Basic '+Buffer.from('ana@acme.example/token:tok_made_up').toString('base64'));assert.equal(ex.calls[0].o.noCache,true);
 assert.equal(r.rows.length,51);assert.ok(r.rows.every(x=>x.status==='open'));const one=r.rows.at(-1);assert.deepEqual({id:one.id,channel:one.channel,tags:one.tags,sat:one.satisfaction,url:one.url},{id:5,channel:'email',tags:'vip, eu',sat:'good',url:'https://acme.zendesk.com/agent/tickets/5'});
 // enough are had: it does not read on
 const ex2=exitsOf({json:async()=>({tickets:page1,meta:{has_more:true,after_cursor:'CUR1'}})});assert.equal((await run('tickets',{count:20},ex2)).rows.length,20);assert.equal(ex2.calls.length,1);
});

test('ticket metrics, users, organizations, ratings: the documented fields come out under plain names',async()=>{
 const m=await run('ticket_metrics',{count:10},exitsOf({json:async()=>({ticket_metrics:[{id:1,ticket_id:55,reply_time_in_minutes:{calendar:42,business:12},first_resolution_time_in_minutes:{calendar:300,business:120},full_resolution_time_in_minutes:{calendar:900,business:300},agent_wait_time_in_minutes:{calendar:5,business:1},requester_wait_time_in_minutes:{calendar:60,business:30},on_hold_time_in_minutes:{calendar:0,business:0},replies:3,reopens:1,solved_at:'2026-12-02T00:00:00Z'}],meta:{has_more:false}})}));
 assert.deepEqual({t:m.rows[0].ticket_id,a:m.rows[0].first_reply_minutes,b:m.rows[0].first_reply_business_minutes,c:m.rows[0].full_resolution_minutes,r:m.rows[0].reopens,s:m.rows[0].solved_at},{t:55,a:42,b:12,c:900,r:1,s:'2026-12-02T00:00:00Z'});
 const ux=exitsOf({json:async()=>({users:[{id:7,name:'Ana',email:'ana@acme.example',role:'agent',organization_id:3,active:true,iana_time_zone:'Europe/Paris',tags:[]}],meta:{has_more:false}})});const us=await run('users',{role:'agent'},ux);
 assert.equal(q(ux.calls[0].url).get('role'),'agent');assert.deepEqual({n:us.rows[0].name,r:us.rows[0].role,z:us.rows[0].time_zone,t:us.rows[0].tags},{n:'Ana',r:'agent',z:'Europe/Paris',t:null});
 const og=await run('organizations',{},exitsOf({json:async()=>({organizations:[{id:3,name:'Acme',domain_names:['acme.example','acme.test'],tags:['key']}],meta:{has_more:false}})}));assert.deepEqual({n:og.rows[0].name,d:og.rows[0].domains},{n:'Acme',d:'acme.example, acme.test'});
 const rx=exitsOf({json:async()=>({satisfaction_ratings:[{id:9,ticket_id:55,score:'bad',comment:'slow',reason:'The issue took too long to resolve',requester_id:7}],meta:{has_more:false}})});const sr=await run('satisfaction_ratings',{score:'bad_with_comment',from:'2026-12-01',to:'2026-12-02'},rx);
 assert.equal(q(rx.calls[0].url).get('score'),'bad_with_comment');assert.equal(q(rx.calls[0].url).get('start_time'),String(Date.UTC(2026,11,1)/1000));assert.equal(q(rx.calls[0].url).get('end_time'),String(Date.UTC(2026,11,2,23,59,59)/1000));assert.deepEqual({s:sr.rows[0].score,c:sr.rows[0].comment},{s:'bad',c:'slow'});
});

test('what is missing or refused is said in words a user can act on',async()=>{
 const never=async()=>{throw new Error('asked')};
 await assert.rejects(run('users',{},exitsOf({key:'',json:never})),/asked with a user's own token.*connection.connect/);
 await assert.rejects(run('users',{},exitsOf({settings:{email:'a@b.example'},json:never})),/does not say which help desk.*subdomain/);
 await assert.rejects(run('users',{},exitsOf({settings:{subdomain:'acme'},json:never})),/does not say whose token.*email/);
 // a full address given as the subdomain is understood
 const ex=exitsOf({settings:{subdomain:'https://Acme.zendesk.com/agent',email:'a@b.example'},json:async()=>({users:[],meta:{has_more:false}})});await run('users',{},ex);assert.ok(ex.calls[0].url.startsWith('https://acme.zendesk.com/api/v2/users?'));
 const {PublicHttpError}=await at('sources/http');const refuse=status=>exitsOf({json:async()=>{throw Object.assign(Object.create(PublicHttpError.prototype),{message:'The source answered '+status,status});}});
 await assert.rejects(run('users',{},refuse(401)),/did not accept the token.*connects again/);await assert.rejects(run('satisfaction_ratings',{},refuse(403)),/may not read satisfaction_ratings.*admins/);await assert.rejects(run('users',{},refuse(404)),/check the subdomain/);
});
