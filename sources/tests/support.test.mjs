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

// Salesforce: signed in to; the same stand-in hands the access token.
const srun=(operation,params,exits)=>all.salesforce.run(operation,params,exits);
const sexits=({key='sf_token_made_up',settings={domain:'acme'},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name==='SALESFORCE_ACCESS_TOKEN'?key:undefined,http:{json:async(url,o)=>{calls.push({url,o});return json(url,o,calls.length);},post:no('post'),raw:no('raw'),text:no('text'),download:no('download')}};};

test('salesforce is described as signed in to per user, and its specification has nothing missing',()=>{
 const d=all.salesforce.describe;assert.equal(d.per_user,true);assert.equal(d.key_name,'SALESFORCE_ACCESS_TOKEN');assert.equal(d.base,'https://{domain}.my.salesforce.com');
 assert.deepEqual([d.sign_in.authorize,d.sign_in.token,d.sign_in.scopes,d.sign_in.client_id,d.sign_in.client_secret],['https://login.salesforce.com/services/oauth2/authorize','https://login.salesforce.com/services/oauth2/token',['api','refresh_token'],'SALESFORCE_CLIENT_ID','SALESFORCE_CLIENT_SECRET']);
 assert.deepEqual(Object.keys(d.operations).sort(),['accounts','cases','contacts','leads','opportunities']);assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='salesforce')),[]);
});

test('salesforce opportunities: one SOQL question, the rest followed by nextRecordsUrl; plain names, probability as a share',async()=>{
 const opp=i=>({attributes:{type:'Opportunity'},Id:'006'+i,Name:'Deal '+i,StageName:'Negotiation',Amount:12000,Probability:75,ExpectedRevenue:9000,CloseDate:'2026-12-20',IsClosed:false,IsWon:false,ForecastCategoryName:'Commit',AccountId:'001A',Account:{Name:'Acme'},OwnerId:'005B',Owner:{Name:'Mia'},CreatedDate:'2026-11-01T00:00:00.000+0000',LastModifiedDate:'2026-12-10T00:00:00.000+0000'});
 const ex=sexits({json:async(url,o,n)=>n===1?{done:false,totalSize:3,nextRecordsUrl:'/services/data/v64.0/query/01gD0000002HU6KIAW-2000',records:[opp(1),opp(2)]}:{done:true,totalSize:3,records:[opp(3)]}});
 const r=await srun('opportunities',{status:'open',close_from:'2026-10-01',close_to:'2026-12-31',changed_from:'2026-12-01',count:1000},ex);
 const u=new URL(ex.calls[0].url);assert.equal(u.origin+u.pathname,'https://acme.my.salesforce.com/services/data/v64.0/query');
 const soql=q(ex.calls[0].url).get('q');assert.ok(soql.startsWith('SELECT Id, Name, StageName, Amount, Probability,'),soql);assert.ok(soql.endsWith(' FROM Opportunity WHERE IsClosed = false AND CloseDate >= 2026-10-01 AND CloseDate <= 2026-12-31 AND LastModifiedDate >= 2026-12-01T00:00:00Z ORDER BY LastModifiedDate DESC LIMIT 1000'),soql);
 assert.equal(ex.calls[1].url,'https://acme.my.salesforce.com/services/data/v64.0/query/01gD0000002HU6KIAW-2000');assert.equal(ex.calls[0].o.headers.Authorization,'Bearer sf_token_made_up');assert.equal(ex.calls[0].o.noCache,true);
 assert.equal(r.rows.length,3);assert.deepEqual({id:r.rows[0].id,stage:r.rows[0].stage,amount:r.rows[0].amount,p:r.rows[0].probability,acc:r.rows[0].account,own:r.rows[0].owner,won:r.rows[0].won,url:r.rows[0].url},{id:'0061',stage:'Negotiation',amount:12000,p:0.75,acc:'Acme',own:'Mia',won:false,url:'https://acme.my.salesforce.com/0061'});
 const lost=sexits({json:async()=>({done:true,records:[]})});await srun('opportunities',{status:'lost'},lost);assert.ok(q(lost.calls[0].url).get('q').includes('WHERE IsClosed = true AND IsWon = false ORDER BY'));
 // an address of the rest that is not the org's own query path is not followed
 const odd=sexits({json:async()=>({done:false,nextRecordsUrl:'https://elsewhere.example/x',records:[opp(1)]})});await srun('opportunities',{},odd);assert.equal(odd.calls.length,1);
});

test('salesforce accounts, contacts, leads and cases ask their object with their filters',async()=>{
 const asked=async(op,args,row)=>{const ex=sexits({json:async()=>({done:true,records:[row]})});const r=await srun(op,args,ex);return {soql:q(ex.calls[0].url).get('q'),row:r.rows[0]};};
 const a=await asked('accounts',{},{Id:'001A',Name:'Acme',Industry:'Retail',AnnualRevenue:5e6,NumberOfEmployees:40,BillingCountry:'FR',Owner:{Name:'Mia'}});assert.ok(a.soql.includes(' FROM Account ORDER BY LastModifiedDate DESC LIMIT 500'));assert.deepEqual({n:a.row.name,i:a.row.industry,r:a.row.annual_revenue,e:a.row.employees,c:a.row.country,o:a.row.owner},{n:'Acme',i:'Retail',r:5e6,e:40,c:'FR',o:'Mia'});
 const c=await asked('contacts',{changed_from:'2026-12-01'},{Id:'003C',Name:'Emma R',Email:'emma@acme.example',Account:{Name:'Acme'}});assert.ok(c.soql.includes(' FROM Contact WHERE LastModifiedDate >= 2026-12-01T00:00:00Z ORDER BY'));assert.deepEqual({n:c.row.name,e:c.row.email,a:c.row.account},{n:'Emma R',e:'emma@acme.example',a:'Acme'});
 const l=await asked('leads',{status:'open'},{Id:'00QL',Name:'Lee',Company:'Beta',Status:'Working',LeadSource:'Web',IsConverted:false});assert.ok(l.soql.includes(' FROM Lead WHERE IsConverted = false ORDER BY'));assert.deepEqual({c:l.row.company,s:l.row.status,src:l.row.source,v:l.row.converted},{c:'Beta',s:'Working',src:'Web',v:false});
 const k=await asked('cases',{status:'closed'},{Id:'500K',CaseNumber:'00001026',Subject:'Broken',Status:'Closed',Origin:'Email',IsClosed:true,ClosedDate:'2026-12-02T00:00:00.000+0000',Contact:{Name:'Emma R'}});assert.ok(k.soql.includes(' FROM Case WHERE IsClosed = true ORDER BY'));assert.deepEqual({n:k.row.number,o:k.row.origin,c:k.row.closed,t:k.row.contact},{n:'00001026',o:'Email',c:true,t:'Emma R'});
});

test('salesforce: what is missing or refused is said in words a user can act on',async()=>{
 const never=async()=>{throw new Error('asked')};
 await assert.rejects(srun('accounts',{},sexits({key:'',json:never})),/user's own sign-in.*connection.begin/);await assert.rejects(srun('accounts',{},sexits({settings:{},json:never})),/does not say which org.*My Domain/);
 const full=sexits({settings:{domain:'https://Acme--uat.sandbox.my.salesforce.com/'},json:async()=>({done:true,records:[]})});await srun('accounts',{},full);assert.ok(full.calls[0].url.startsWith('https://acme--uat.sandbox.my.salesforce.com/services/data/'));
 await assert.rejects(srun('accounts',{},sexits({settings:{domain:'evil.example/x?'},json:never})),/does not say which org/);
 const {PublicHttpError}=await at('sources/http');const refuse=status=>sexits({json:async()=>{throw Object.assign(Object.create(PublicHttpError.prototype),{message:'The source answered '+status,status});}});
 await assert.rejects(srun('accounts',{},refuse(401)),/signs in again/);await assert.rejects(srun('accounts',{},refuse(403)),/API requests for the day|API access/);await assert.rejects(srun('cases',{},refuse(400)),/hidden from them/);
});

// Slack: a bot token; answers say ok, and go on by cursor.
const krun=(operation,params,exits)=>all.slack.run(operation,params,exits);
const kexits=({key='xoxb-made-up',json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings:{},env:name=>name==='SLACK_BOT_TOKEN'?key:undefined,http:{json:async(url,o)=>{calls.push({url,o});return json(url,o,calls.length);},post:no('post'),raw:no('raw'),text:no('text'),download:no('download')}};};

test('slack is described as asked per user, and its specification has nothing missing',()=>{
 const d=all.slack.describe;assert.equal(d.per_user,true);assert.equal(d.key_name,'SLACK_BOT_TOKEN');assert.equal(d.base,'https://slack.com');assert.deepEqual(Object.keys(d.operations).sort(),['channels','messages','users']);assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='slack')),[]);
});

test('slack channels, messages and users: by cursor until it is empty (a short page is not the end), the token in the header only',async()=>{
 const cx=kexits({json:async(url,o,n)=>n===1?{ok:true,channels:[{id:'C01ABCDEF',name:'general',is_private:false,is_archived:false,is_general:true,is_member:true,num_members:12,topic:{value:'All'},purpose:{value:'Company-wide'},creator:'U1',created:1766400000,updated:1766400000123}],response_metadata:{next_cursor:'dGVhbTpD='}}:{ok:true,channels:[{id:'C02ABCDEF',name:'sales',is_member:false}],response_metadata:{next_cursor:''}}});
 const ch=await krun('channels',{kind:'all'},cx);assert.equal(cx.calls.length,2);const u=new URL(cx.calls[0].url);assert.equal(u.origin+u.pathname,'https://slack.com/api/conversations.list');
 assert.equal(q(cx.calls[0].url).get('types'),'public_channel,private_channel');assert.equal(q(cx.calls[0].url).get('exclude_archived'),'true');assert.equal(q(cx.calls[0].url).get('limit'),'200');assert.equal(q(cx.calls[1].url).get('cursor'),'dGVhbTpD=');assert.ok(cx.calls[1].url.includes('cursor=dGVhbTpD%3D'));
 assert.deepEqual(cx.calls[0].o.headers,{Authorization:'Bearer xoxb-made-up'});assert.ok(!cx.calls[0].url.includes('xoxb'));assert.equal(cx.calls[0].o.noCache,true);
 assert.deepEqual(ch.rows[0],{id:'C01ABCDEF',name:'general',private:false,archived:false,general:true,app_is_member:true,members:12,topic:'All',purpose:'Company-wide',creator_id:'U1',created_at:'2025-12-22T10:40:00.000Z',updated_at:'2025-12-22T10:40:00.123Z'});assert.equal(ch.rows[1].app_is_member,false);
 const mx=kexits({json:async()=>({ok:true,has_more:false,messages:[{type:'message',user:'U1',text:'Ship it <@U2>',ts:'1766400000.000200',thread_ts:'1766400000.000200',reply_count:3,reply_users_count:2,latest_reply:'1766403600.000000',reactions:[{name:'tada',count:2,users:['U2','U3']},{name:'eyes',count:1,users:['U4']}],files:[{id:'F1'}],edited:{user:'U1',ts:'1766400060.000000'}},{type:'message',subtype:'channel_join',user:'U5',text:'<@U5> has joined the channel',ts:'1766390000.000100'}]})});
 const ms=await krun('messages',{channel:'C01ABCDEF',from:'2025-12-22',to:'2025-12-22'},mx);assert.equal(q(mx.calls[0].url).get('channel'),'C01ABCDEF');assert.equal(q(mx.calls[0].url).get('oldest'),String(Date.UTC(2025,11,22)/1000));assert.equal(q(mx.calls[0].url).get('latest'),String(Date.UTC(2025,11,22,23,59,59)/1000));
 assert.deepEqual(ms.rows[0],{id:'1766400000.000200',channel_id:'C01ABCDEF',user_id:'U1',bot_id:null,kind:'message',text:'Ship it <@U2>',at:'2025-12-22T10:40:00.000Z',thread_id:'1766400000.000200',replies:3,repliers:2,last_reply_at:'2025-12-22T11:40:00.000Z',reactions:3,reaction_names:'tada, eyes',files:1,edited_at:'2025-12-22T10:41:00.000Z'});assert.equal(ms.rows[1].kind,'channel_join');
 const us=await krun('users',{},kexits({json:async()=>({ok:true,members:[{id:'U1',name:'mia',real_name:'Mia Krystof',tz:'Europe/Paris',is_bot:false,is_admin:true,is_owner:false,is_restricted:false,deleted:false,updated:1766400000,profile:{display_name:'mia',title:'Sales lead',email:'mia@acme.example'}}],response_metadata:{next_cursor:''}})}));
 assert.deepEqual(us.rows[0],{id:'U1',handle:'mia',name:'Mia Krystof',display_name:'mia',title:'Sales lead',email:'mia@acme.example',time_zone:'Europe/Paris',bot:false,admin:true,owner:false,guest:false,removed:false,updated_at:'2025-12-22T10:40:00.000Z'});
});

test('slack: a refusal inside an answer is said in words a user can act on',async()=>{
 await assert.rejects(krun('users',{},kexits({key:'',json:async()=>{throw new Error('asked')}})),/user's own token.*xoxb/);
 const says=error=>kexits({json:async()=>({ok:false,error,...(error==='missing_scope'?{needed:'channels:history',provided:'channels:read'}:{})})});
 await assert.rejects(krun('messages',{channel:'C01ABCDEF'},says('not_in_channel')),/not in that conversation.*invite/);await assert.rejects(krun('messages',{channel:'C01ABCDEF'},says('missing_scope')),/lacks a permission \(channels:history\).*adds the scope/);
 await assert.rejects(krun('channels',{},says('invalid_auth')),/did not accept the token/);await assert.rejects(krun('channels',{},says('token_revoked')),/revoked/);await assert.rejects(krun('messages',{channel:'C01ABCDEF'},says('channel_not_found')),/give its id/);await assert.rejects(krun('channels',{},says('something_new')),/Slack refused conversations.list: something_new/);
 const {PublicHttpError}=await at('sources/http');await assert.rejects(krun('channels',{},kexits({json:async()=>{throw Object.assign(Object.create(PublicHttpError.prototype),{message:'The source answered 429',status:429});}})),/asked too fast/);
});
