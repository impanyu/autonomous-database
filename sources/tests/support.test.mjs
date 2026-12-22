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

// Jira Cloud: the same stand-in, another key and other settings.
const jrun=(operation,params,exits)=>all.jira.run(operation,params,exits);
const jexits=({key='jtok_made_up',settings={site:'acme',email:'ana@acme.example'},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name==='JIRA_API_TOKEN'?key:undefined,http:{json:async(url,o)=>{calls.push({url,o});return json(url,o,calls.length);},post:no('post'),raw:no('raw'),text:no('text'),download:no('download')}};};

test('jira is described as asked per user, and its specification has nothing missing',()=>{
 const d=all.jira.describe;assert.equal(d.per_user,true);assert.equal(d.key_name,'JIRA_API_TOKEN');assert.equal(d.base,'https://{site}.atlassian.net');assert.deepEqual(d.account_settings,['email']);
 assert.deepEqual(Object.keys(d.operations).sort(),['boards','issues','projects','sprints','users']);assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='jira')),[]);
});

test('jira issues: a bounded search in JQL, page after page by token; the fields come out under plain names',async()=>{
 const issue=n=>({key:'EX-'+n,fields:{summary:'S'+n,issuetype:{name:'Bug'},status:{name:'In Review',statusCategory:{name:'In Progress'}},priority:{name:'High'},project:{key:'EX',name:'Example'},assignee:{displayName:'Mia',accountId:'a1'},reporter:{displayName:'Emma',accountId:'a2'},parent:{key:'EX-1'},labels:['ui','p1'],components:[{name:'Web'}],fixVersions:[{name:'2.0'}],created:'2026-12-01T10:00:00.000+0000',updated:'2026-12-20T10:00:00.000+0000',resolutiondate:null,duedate:'2026-12-31',timeoriginalestimate:7200,timespent:5400}});
 const ex=jexits({json:async(url,o,n)=>n===1?{issues:Array.from({length:100},(_,i)=>issue(i+2)),nextPageToken:'T2'}:{issues:[issue(900)],isLast:true}});
 const r=await jrun('issues',{project:'EX',status:'in progress',changed_from:'2026-12-10'},ex);
 assert.equal(ex.calls.length,2);const u=new URL(ex.calls[0].url);assert.equal(u.origin+u.pathname,'https://acme.atlassian.net/rest/api/3/search/jql');
 assert.equal(q(ex.calls[0].url).get('jql'),'project = "EX" AND statusCategory = "In Progress" AND updated >= "2026-12-10" ORDER BY updated DESC');assert.equal(q(ex.calls[0].url).get('maxResults'),'100');assert.ok(q(ex.calls[0].url).get('fields').includes('timespent'));assert.equal(q(ex.calls[1].url).get('nextPageToken'),'T2');
 assert.equal(ex.calls[0].o.headers.Authorization,'Basic '+Buffer.from('ana@acme.example:jtok_made_up').toString('base64'));assert.equal(ex.calls[0].o.noCache,true);
 assert.equal(r.rows.length,101);const one=r.rows[0];
 assert.deepEqual({id:one.id,type:one.type,status:one.status,cat:one.status_category,who:one.assignee,parent:one.parent,labels:one.labels,comp:one.components,fix:one.fix_versions,due:one.due,est:one.estimate_hours,spent:one.spent_hours,res:one.resolved_at,url:one.url},
  {id:'EX-2',type:'Bug',status:'In Review',cat:'In Progress',who:'Mia',parent:'EX-1',labels:'ui, p1',comp:'Web',fix:'2.0',due:'2026-12-31',est:2,spent:1.5,res:null,url:'https://acme.atlassian.net/browse/EX-2'});
 // nothing asked: still a bounded search; jql alone, as written
 const e2=jexits({json:async()=>({issues:[],isLast:true})});await jrun('issues',{},e2);assert.equal(q(e2.calls[0].url).get('jql'),'updated >= -90d ORDER BY updated DESC');
 const e3=jexits({json:async()=>({issues:[],isLast:true})});await jrun('issues',{jql:'issuetype = Bug AND created >= -30d'},e3);assert.equal(q(e3.calls[0].url).get('jql'),'issuetype = Bug AND created >= -30d');
 await assert.rejects(jrun('issues',{jql:'x = 1',project:'EX'},jexits({json:async()=>({})})),/jql alone/);
});

test('jira projects, users, boards and sprints: pages by number, plain names',async()=>{
 const px=jexits({json:async(url,o,n)=>n===1?{isLast:false,values:Array.from({length:100},(_,i)=>({id:String(10000+i),key:'P'+i,name:'Project '+i,projectTypeKey:'software',style:'classic',lead:{displayName:'Mia'},insight:{totalIssueCount:7,lastIssueUpdateTime:'2026-12-01T00:00:00.000+0000'}}))}:{isLast:true,values:[{id:'1',key:'ZZ',name:'Last'}]}});
 const pr=await jrun('projects',{},px);assert.equal(pr.rows.length,101);assert.equal(q(px.calls[1].url).get('startAt'),'100');assert.deepEqual({id:pr.rows[0].id,k:pr.rows[0].kind,l:pr.rows[0].lead,n:pr.rows[0].issues,u:pr.rows[0].url},{id:'P0',k:'software',l:'Mia',n:7,u:'https://acme.atlassian.net/browse/P0'});
 const ux=jexits({json:async()=>[{accountId:'a1',accountType:'atlassian',active:true,displayName:'Mia',emailAddress:'mia@acme.example',timeZone:'Europe/Paris'},{accountId:'b9',accountType:'app',active:true,displayName:'Bot'}]});
 const us=await jrun('users',{},ux);assert.equal(ux.calls.length,1);assert.ok(ux.calls[0].url.startsWith('https://acme.atlassian.net/rest/api/3/users/search?'));assert.deepEqual(us.rows.map(x=>[x.id,x.name,x.kind,x.email]),[['a1','Mia','atlassian','mia@acme.example'],['b9','Bot','app',null]]);
 const bx=jexits({json:async()=>({isLast:true,values:[{id:84,name:'scrum board',type:'scrum',location:{projectKey:'EX',projectName:'Example'}}]})});const bs=await jrun('boards',{project:'EX'},bx);
 assert.equal(q(bx.calls[0].url).get('projectKeyOrId'),'EX');assert.deepEqual(bs.rows[0],{id:84,name:'scrum board',type:'scrum',project:'EX',project_name:'Example'});
 const sx=jexits({json:async()=>({isLast:true,values:[{id:37,state:'closed',name:'sprint 1',startDate:'2015-04-11T15:22:00.000+10:00',endDate:'2015-04-20T01:22:00.000+10:00',completeDate:'2015-04-20T11:04:00.000+10:00',originBoardId:5,goal:'sprint 1 goal'}]})});const sp=await jrun('sprints',{board:84,state:'closed'},sx);
 assert.ok(sx.calls[0].url.startsWith('https://acme.atlassian.net/rest/agile/1.0/board/84/sprint?'));assert.equal(q(sx.calls[0].url).get('state'),'closed');assert.deepEqual({id:sp.rows[0].id,b:sp.rows[0].board_id,s:sp.rows[0].state,c:sp.rows[0].completed_at,g:sp.rows[0].goal},{id:37,b:84,s:'closed',c:'2015-04-20T11:04:00.000+10:00',g:'sprint 1 goal'});
});

test('jira: what is missing or refused is said in words a user can act on',async()=>{
 const never=async()=>{throw new Error('asked')};
 await assert.rejects(jrun('projects',{},jexits({key:'',json:never})),/asked with a user's own token.*connection.connect/);
 await assert.rejects(jrun('projects',{},jexits({settings:{email:'a@b.example'},json:never})),/does not say which Jira site/);await assert.rejects(jrun('projects',{},jexits({settings:{site:'acme'},json:never})),/does not say whose token/);
 const {PublicHttpError}=await at('sources/http');const refuse=status=>jexits({json:async()=>{throw Object.assign(Object.create(PublicHttpError.prototype),{message:'The source answered '+status,status});}});
 await assert.rejects(jrun('projects',{},refuse(401)),/did not accept the token/);await assert.rejects(jrun('users',{},refuse(403)),/browse users and groups/);await assert.rejects(jrun('sprints',{board:1},refuse(404)),/check the site.*board/);await assert.rejects(jrun('issues',{jql:'nonsense ='},refuse(400)),/Check the JQL/);
});
