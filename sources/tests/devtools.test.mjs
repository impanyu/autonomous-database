import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// GitLab and Sentry, asked per user: a user's own projects, issues, merge requests, pipelines and releases as plain
// rows. No account is ever asked here: each operation runs against a stand-in for what the platform hands a source's
// code, answering in the shapes the publishers document, second page included. All tokens and ids below are made up.
// The two are loaded as they are written (their own files), not through the library's index.
const {at}=scratch('devtools-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const {gitlab}=await at('sources/providers/gitlab'),{gitlabSpec}=await at('sources/specs/gitlab'),{sentry}=await at('sources/providers/sentry'),{sentrySpec}=await at('sources/specs/sentry');
const exitsOf=({key,keyName,settings={},json,raw})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},...(raw?{raw:async(url,o)=>{calls.push({how:'raw',url,o});return raw(url,o,calls.length);}}:{})}};};
// As the library's index runs an operation: the parameters checked against the tool's own, then its code with the exits.
const run=async(provider,operation,params,exits)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return tool.run(parseToolArgs(provider.id,tool,params),{http:exits.http,env:exits.env,settings:exits.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const path=url=>new URL(url).pathname;
// Every field a tool returns is described, and every field described is returned; the parameters too are the same.
const described=(provider,spec,operation,rows)=>{assert.ok(rows.length,operation+' gave rows');
 for(const r of rows)assert.deepEqual(Object.keys(r).sort(),spec.operations[operation].returns.fields.map(f=>f.name).sort(),operation+': the fields returned are those described');
 assert.deepEqual(Object.keys(provider.tools.find(t=>t.name===operation).args).sort(),Object.keys(spec.operations[operation].params).sort(),operation+': the parameters are those described');};
const plain=rows=>{for(const r of rows)for(const [k,v] of Object.entries(r)){assert.match(k,/^[a-z][a-z0-9_]*$/);assert.ok(v===null||['string','number','boolean'].includes(typeof v),k+' is a plain value');}};

test('gitlab: the token goes in PRIVATE-TOKEN; projects, issues, merge requests and pipelines come as plain rows, page by page; with no project the member projects are read one after the other',async()=>{
 assert.deepEqual(specProblems(gitlabSpec),[]);assert.deepEqual(gitlab.tools.map(t=>t.name).sort(),Object.keys(gitlabSpec.operations).sort());assert.equal(gitlabSpec.access.keyEnv,'GITLAB_ACCESS_TOKEN');
 const gl=o=>exitsOf({key:'glpat-made-up-0123456789',keyName:'GITLAB_ACCESS_TOKEN',...o}),B='https://gitlab.com/api/v4/';
 const proj=(id,more)=>({id,name:'Shop '+id,path:'shop-'+id,path_with_namespace:'acme/shop-'+id,description:'',visibility:'private',default_branch:'main',archived:false,star_count:3,forks_count:1,open_issues_count:2,issues_enabled:true,merge_requests_enabled:true,topics:['web','php'],namespace:{id:9,name:'Acme',path:'acme',kind:'group',full_path:'acme'},web_url:'https://gitlab.com/acme/shop-'+id,created_at:'2025-01-02T03:04:05.000Z',last_activity_at:'2026-12-20T10:00:00.000Z',...more});
 const user=(id,name)=>({id,name,username:name.toLowerCase(),state:'active',avatar_url:null,web_url:'https://gitlab.com/'+name.toLowerCase()});
 const issue=(id,more)=>({id,iid:id-1000,project_id:11,title:'Checkout fails',description:'…',state:'closed',issue_type:'issue',labels:['bug','urgent'],author:user(1,'Ana'),assignees:[user(2,'Bo'),user(3,'Cy')],assignee:user(2,'Bo'),milestone:{id:5,iid:1,project_id:11,title:'v2',state:'active',due_date:null},created_at:'2026-12-01T00:00:00.000Z',updated_at:'2026-12-04T12:00:00.000Z',closed_at:'2026-12-04T12:00:00.000Z',due_date:'2026-12-10',
  user_notes_count:4,upvotes:2,downvotes:0,confidential:false,time_stats:{time_estimate:0,total_time_spent:5400,human_time_estimate:null,human_total_time_spent:'1h 30m'},references:{short:'#'+(id-1000),relative:'#'+(id-1000),full:'acme/shop-11#'+(id-1000)},web_url:'https://gitlab.com/acme/shop-11/-/issues/'+(id-1000),...more});
 const mr=(id,more)=>({id,iid:id-2000,project_id:11,title:'Fix checkout',state:'merged',draft:false,work_in_progress:false,author:{...user(1,'Ana'),bot:false},assignees:[user(1,'Ana')],reviewers:[user(2,'Bo'),user(3,'Cy')],merge_user:user(2,'Bo'),merged_by:user(2,'Bo'),source_branch:'fix/checkout',target_branch:'main',labels:['bug'],milestone:null,
  created_at:'2026-12-01T00:00:00.000Z',updated_at:'2026-12-02T06:00:00.000Z',merged_at:'2026-12-02T06:00:00.000Z',closed_at:null,user_notes_count:7,upvotes:1,references:{short:'!'+(id-2000),relative:'!'+(id-2000),full:'acme/shop-11!'+(id-2000)},web_url:'https://gitlab.com/acme/shop-11/-/merge_requests/'+(id-2000),...more});
 // projects: two pages (the first full), membership only, the most recently active first
 let x=gl({json:async url=>q(url).get('page')==='1'?Array.from({length:100},(_,i)=>proj(i+1)):[proj(101,{archived:true,description:'Old shop',topics:[],open_issues_count:undefined,namespace:{full_path:'acme/old'}})]});
 let r=await run(gitlab,'projects',{search:'shop'},x);assert.equal(r.rows.length,101);described(gitlab,gitlabSpec,'projects',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>path(c.url)+'#'+q(c.url).get('page')),['/api/v4/projects#1','/api/v4/projects#2']);
 assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['membership=true','order_by=last_activity_at','page=1','per_page=100','search=shop','sort=desc']);
 assert.ok(x.calls.every(c=>c.how==='json'&&c.url.startsWith(B)&&c.o.headers['PRIVATE-TOKEN']==='glpat-made-up-0123456789'&&c.o.noCache===true&&!c.url.includes('made-up')));
 assert.deepEqual(r.rows[0],{id:'1',name:'Shop 1',path:'acme/shop-1',group:'acme',description:null,visibility:'private',default_branch:'main',archived:false,stars:3,forks:1,open_issues:2,topics:'web, php',url:'https://gitlab.com/acme/shop-1',created_at:'2025-01-02T03:04:05.000Z',last_activity_at:'2026-12-20T10:00:00.000Z'});
 assert.deepEqual([r.rows[100].id,r.rows[100].archived,r.rows[100].description,r.rows[100].topics,r.rows[100].open_issues,r.rows[100].group],['101',true,'Old shop',null,null,'acme/old']);
 // issues of one project, named by its path: the / goes as %2F; days from days to moments; the time to close in days
 x=gl({json:async url=>q(url).get('page')==='1'?[issue(1012),issue(1011,{state:'opened',closed_at:null,assignees:[],milestone:null,due_date:null,labels:[],time_stats:{time_estimate:0,total_time_spent:0}})]:[]});
 r=await run(gitlab,'issues',{project:'acme/shop-11',state:'all',since:'2026-12-01',until:'2027-01-01T00:00:00Z',updated_since:'2026-12-02',labels:'bug,urgent',search:'checkout'},x);described(gitlab,gitlabSpec,'issues',r.rows);plain(r.rows);
 assert.equal(x.calls.length,1);assert.ok(x.calls[0].url.startsWith(B+'projects/acme%2Fshop-11/issues?'));
 assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['created_after=2026-12-01T00:00:00Z','created_before=2027-01-01T00:00:00Z','labels=bug,urgent','order_by=created_at','page=1','per_page=100','scope=all','search=checkout','sort=desc','state=all','updated_after=2026-12-02T00:00:00Z']);
 assert.deepEqual(r.rows[0],{id:'1012',number:12,project_id:'11',reference:'acme/shop-11#12',title:'Checkout fails',state:'closed',kind:'issue',labels:'bug, urgent',author:'Ana',assignees:'Bo, Cy',milestone:'v2',created_at:'2026-12-01T00:00:00.000Z',updated_at:'2026-12-04T12:00:00.000Z',closed_at:'2026-12-04T12:00:00.000Z',due_date:'2026-12-10',days_to_close:3.5,comments:4,upvotes:2,confidential:false,hours_spent:1.5,url:'https://gitlab.com/acme/shop-11/-/issues/12'});
 assert.deepEqual([r.rows[1].state,r.rows[1].closed_at,r.rows[1].days_to_close,r.rows[1].assignees,r.rows[1].milestone,r.rows[1].labels,r.rows[1].due_date,r.rows[1].hours_spent],['opened',null,null,null,null,null,null,0]);
 // the user's own, across every project: one list, no walk
 x=gl({json:async()=>[issue(1013)]});r=await run(gitlab,'issues',{scope:'assigned_to_me',state:'opened'},x);assert.equal(x.calls.length,1);assert.equal(path(x.calls[0].url),'/api/v4/issues');assert.deepEqual([q(x.calls[0].url).get('scope'),q(x.calls[0].url).get('state')],['assigned_to_me','opened']);
 // no project, scope all: the member projects that are live, one after the other; one with issues off, and (state opened) one with none open, are passed over
 x=gl({settings:{host:'https://git.acme.example/'},json:async url=>{const p=path(url);
  if(p==='/api/v4/projects')return [proj(11),proj(12,{issues_enabled:false}),proj(13,{open_issues_count:0}),proj(14)];
  if(p==='/api/v4/projects/11/issues')return [issue(1001,{created_at:'2026-12-01T00:00:00.000Z',state:'opened',closed_at:null})];
  if(p==='/api/v4/projects/14/issues')return [issue(1002,{project_id:14,created_at:'2026-12-05T00:00:00.000Z',state:'opened',closed_at:null})];
  throw new Error('the stand-in has no answer for '+url);}});
 r=await run(gitlab,'issues',{state:'opened'},x);assert.deepEqual(x.calls.map(c=>path(c.url)),['/api/v4/projects','/api/v4/projects/11/issues','/api/v4/projects/14/issues']);assert.deepEqual(r.rows.map(i=>i.id),['1002','1001']);
 assert.ok(x.calls.every(c=>c.url.startsWith('https://git.acme.example/api/v4/')));assert.deepEqual([q(x.calls[0].url).get('membership'),q(x.calls[0].url).get('archived')],['true','false']);
 // merge requests
 x=gl({json:async url=>path(url)==='/api/v4/projects'?[proj(11),proj(12,{merge_requests_enabled:false})]:[mr(2034),mr(2033,{state:'opened',draft:true,merged_at:null,merge_user:null,reviewers:[]})]});
 r=await run(gitlab,'merge_requests',{target_branch:'main',state:'all'},x);described(gitlab,gitlabSpec,'merge_requests',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>path(c.url)),['/api/v4/projects','/api/v4/projects/11/merge_requests']);assert.equal(q(x.calls[1].url).get('target_branch'),'main');
 assert.deepEqual(r.rows[0],{id:'2034',number:34,project_id:'11',reference:'acme/shop-11!34',title:'Fix checkout',state:'merged',draft:false,author:'Ana',assignees:'Ana',reviewers:'Bo, Cy',source_branch:'fix/checkout',target_branch:'main',labels:'bug',milestone:null,created_at:'2026-12-01T00:00:00.000Z',updated_at:'2026-12-02T06:00:00.000Z',merged_at:'2026-12-02T06:00:00.000Z',closed_at:null,merged_by:'Bo',days_to_merge:1.25,comments:7,upvotes:1,url:'https://gitlab.com/acme/shop-11/-/merge_requests/34'});
 assert.deepEqual([r.rows[1].state,r.rows[1].draft,r.rows[1].merged_at,r.rows[1].merged_by,r.rows[1].days_to_merge,r.rows[1].reviewers],['opened',true,null,null,null,null]);
 // pipelines: the list, then each one for its times
 const pl=id=>({id,iid:id-500,project_id:11,status:'success',source:'push',ref:'main',sha:'a91957a858320c0e17f3a0eca7cfacbff50ea29a',name:'Build',web_url:'https://gitlab.com/acme/shop-11/-/pipelines/'+id,created_at:'2026-12-20T10:00:00.000Z',updated_at:'2026-12-20T10:06:00.000Z'});
 x=gl({json:async url=>/\/pipelines$/.test(path(url))?[pl(502),pl(501)]:{...pl(Number(path(url).split('/').pop())),before_sha:'0'.repeat(40),tag:false,yaml_errors:null,user:user(1,'Ana'),started_at:'2026-12-20T10:01:00.000Z',finished_at:'2026-12-20T10:06:00.000Z',committed_at:null,duration:300,queued_duration:60,coverage:'81.5',detailed_status:{text:'passed'}}});
 r=await run(gitlab,'pipelines',{project:'11',ref:'main',status:'success',since:'2026-12-01',count:2},x);described(gitlab,gitlabSpec,'pipelines',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>path(c.url)),['/api/v4/projects/11/pipelines','/api/v4/projects/11/pipelines/502','/api/v4/projects/11/pipelines/501']);
 assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['created_after=2026-12-01T00:00:00Z','order_by=id','page=1','per_page=2','ref=main','sort=desc','status=success']);
 assert.deepEqual(r.rows[0],{id:'502',number:2,project_id:'11',status:'success',source:'push',ref:'main',tag:false,sha:'a91957a858320c0e17f3a0eca7cfacbff50ea29a',name:'Build',user:'Ana',created_at:'2026-12-20T10:00:00.000Z',updated_at:'2026-12-20T10:06:00.000Z',started_at:'2026-12-20T10:01:00.000Z',finished_at:'2026-12-20T10:06:00.000Z',duration_seconds:300,queued_seconds:60,coverage:81.5,url:'https://gitlab.com/acme/shop-11/-/pipelines/502'});
 x=gl({json:async()=>[pl(502)]});r=await run(gitlab,'pipelines',{project:'acme/shop-11',details:false},x);assert.equal(x.calls.length,1);described(gitlab,gitlabSpec,'pipelines',r.rows);assert.deepEqual([r.rows[0].started_at,r.rows[0].duration_seconds,r.rows[0].user,r.rows[0].tag],[null,null,null,null]);
 // refusals, in plain words
 await assert.rejects(run(gitlab,'projects',{},gl({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(gitlab,'issues',{project:'11'},gl({json:async()=>{throw refusal(403);}})),/read_api/);
 await assert.rejects(run(gitlab,'pipelines',{project:'acme/none'},gl({json:async()=>{throw refusal(404);}})),/has no pipelines of project acme\/none/);
 await assert.rejects(run(gitlab,'projects',{},gl({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(gitlab,'projects',{},gl({json:async()=>{throw refusal(500);}})),/HTTP 500/);
 await assert.rejects(run(gitlab,'projects',{},exitsOf({keyName:'GITLAB_ACCESS_TOKEN'})),/asked with a user's own key/);
 await assert.rejects(run(gitlab,'projects',{},gl({settings:{host:'not a host'}})),/setting "host"/);
 await assert.rejects(run(gitlab,'pipelines',{},gl({})),/Invalid arguments/);await assert.rejects(run(gitlab,'issues',{project:'../admin'},gl({})),/Invalid arguments/);
});

test('sentry: the token goes as Bearer; projects, issues and releases of the organisation come as plain rows; pages follow the cursor of the Link header while it says there are results',async()=>{
 assert.deepEqual(specProblems(sentrySpec),[]);assert.deepEqual(sentry.tools.map(t=>t.name).sort(),Object.keys(sentrySpec.operations).sort());assert.equal(sentrySpec.access.keyEnv,'SENTRY_AUTH_TOKEN');assert.deepEqual(sentrySpec.access.settings,['organization']);
 const se=o=>exitsOf({key:'sntryu_made_up_0123456789',keyName:'SENTRY_AUTH_TOKEN',settings:{organization:'acme'},...o}),B='https://sentry.io/api/0/organizations/acme/';
 const answer=(data,next,more)=>({status:200,url:'',bytes:new TextEncoder().encode(JSON.stringify(data)),headers:{'content-type':'application/json',link:'<'+B+'x/?&cursor=0:0:1>; rel="previous"; results="false"; cursor="0:0:1", <'+B+'x/?&cursor='+(next||'0:100:0')+'>; rel="next"; results="'+(next?'true':'false')+'"; cursor="'+(next||'0:100:0')+'"',...more}});
 const project={slug:'backend',name:'Backend',dateCreated:'2018-11-06T21:19:58.536Z',firstEvent:'2018-11-07T08:00:00Z',access:[],hasAccess:true,id:'3',isBookmarked:false,isMember:true,platform:'python',platforms:[],team:{id:'2',name:'Core',slug:'core'},teams:[{id:'2',name:'Core',slug:'core'},{id:'4',name:'Ops',slug:'ops'}],environments:['production','staging'],features:['releases'],latestRelease:null};
 // projects: two pages
 let x=se({raw:async url=>q(url).get('cursor')?answer([{...project,id:'5',slug:'web',name:'Web',platform:'',firstEvent:null,teams:[],team:undefined,environments:[]}],''):answer([project],'0:100:0')});
 let r=await run(sentry,'projects',{query:'e'},x);described(sentry,sentrySpec,'projects',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>path(c.url)+'#'+(q(c.url).get('cursor')||'')),['/api/0/organizations/acme/projects/#','/api/0/organizations/acme/projects/#0:100:0']);assert.deepEqual([q(x.calls[0].url).get('per_page'),q(x.calls[0].url).get('query')],['100','e']);
 assert.ok(x.calls.every(c=>c.how==='raw'&&c.url.startsWith(B)&&c.o.headers.Authorization==='Bearer sntryu_made_up_0123456789'&&c.o.noCache===true&&!c.url.includes('made_up')));
 assert.deepEqual(r.rows,[{id:'3',slug:'backend',name:'Backend',platform:'python',teams:'Core, Ops',environments:'production, staging',created_at:'2018-11-06T21:19:58.536Z',first_event:'2018-11-07T08:00:00Z',has_access:true,is_member:true},
  {id:'5',slug:'web',name:'Web',platform:null,teams:null,environments:null,created_at:'2018-11-06T21:19:58.536Z',first_event:null,has_access:true,is_member:true}]);
 // issues: unresolved unless said; projects one by one; a period; the header named Link in capitals is read as well
 const issue=(id,more)=>({id:String(id),shortId:'BACKEND-'+id,title:'ZeroDivisionError: division by zero',culprit:'billing.views in charge',level:'error',status:'unresolved',substatus:'ongoing',priority:'high',issueCategory:'error',issueType:'error',isUnhandled:true,platform:'python',project:{id:'3',name:'Backend',slug:'backend',platform:'python'},count:'150',userCount:12,
  firstSeen:'2026-12-01T10:00:00Z',lastSeen:'2026-12-22T09:30:00Z',assignedTo:{type:'user',id:'7',name:'Ana Diaz',email:'ana@acme.example'},numComments:2,permalink:'https://acme.sentry.io/issues/'+id+'/',metadata:{title:'x'},stats:{'24h':[[1766400000,3]]},lifetime:{count:'900',userCount:40},...more});
 x=se({raw:async url=>q(url).get('cursor')?answer([issue(42,{assignedTo:null,count:'7',level:'fatal'})],''):{...answer(Array.from({length:100},(_,i)=>issue(100+i)),'1766400000000:0:0'),headers:{Link:'<'+B+'issues/?cursor=1766400000000:0:0>; rel="next"; results="true"'}}});
 r=await run(sentry,'issues',{query:'level:fatal',projects:['backend','7'],environment:'production',period:'14d',sort:'freq'},x);assert.equal(r.rows.length,101);described(sentry,sentrySpec,'issues',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>path(c.url)+'#'+(q(c.url).get('cursor')||'')),['/api/0/organizations/acme/issues/#','/api/0/organizations/acme/issues/#1766400000000:0:0']);
 let u=q(x.calls[0].url);assert.deepEqual([u.get('query'),u.getAll('project'),u.get('environment'),u.get('statsPeriod'),u.get('sort'),u.get('limit'),u.get('start')],['is:unresolved level:fatal',['backend','7'],'production','14d','freq','100',null]);
 assert.deepEqual(r.rows[0],{id:'100',short_id:'BACKEND-100',title:'ZeroDivisionError: division by zero',culprit:'billing.views in charge',level:'error',status:'unresolved',substatus:'ongoing',priority:'high',category:'error',kind:'error',unhandled:true,platform:'python',project:'backend',project_name:'Backend',times_seen:150,users_affected:12,
  first_seen:'2026-12-01T10:00:00Z',last_seen:'2026-12-22T09:30:00Z',assigned_to:'Ana Diaz',assigned_kind:'user',comments:2,url:'https://acme.sentry.io/issues/100/'});
 assert.deepEqual([r.rows[100].id,r.rows[100].times_seen,r.rows[100].assigned_to,r.rows[100].assigned_kind,r.rows[100].level],['42',7,null,null,'fatal']);
 // every status: the query goes empty; a span by both its ends
 x=se({raw:async()=>answer([issue(1,{status:'resolved'})],'')});r=await run(sentry,'issues',{status:'all',since:'2026-12-01',until:'2026-12-15T12:00:00Z',count:5},x);u=q(x.calls[0].url);
 assert.deepEqual([u.get('query'),u.get('start'),u.get('end'),u.get('limit'),u.get('statsPeriod')],['','2026-12-01T00:00:00Z','2026-12-15T12:00:00Z','5',null]);assert.equal(x.calls.length,1);
 x=se({raw:async()=>answer([issue(1)],'')});await run(sentry,'issues',{status:'archived',since:'2026-12-01'},x);u=q(x.calls[0].url);assert.equal(u.get('query'),'is:archived');assert.match(u.get('end'),/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
 await assert.rejects(run(sentry,'issues',{period:'14d',since:'2026-12-01'},se({})),/not both/);await assert.rejects(run(sentry,'issues',{until:'2026-12-01'},se({})),/until needs since/);
 // where the platform hands over no headers, the first page is all
 x=se({json:async()=>[issue(1)]});r=await run(sentry,'issues',{},x);assert.equal(r.rows.length,1);assert.equal(x.calls[0].how,'json');assert.equal(x.calls[0].o.headers.Authorization,'Bearer sntryu_made_up_0123456789');
 // releases
 const release=(id,more)=>({id,version:'backend@2.4.'+id,shortVersion:'2.4.'+id,status:'open',versionInfo:{package:'backend',version:{raw:'2.4.'+id,major:2,minor:4,patch:id,pre:null,buildCode:null,components:3},description:'2.4.'+id,buildHash:null},ref:null,url:null,dateReleased:null,dateCreated:'2026-12-10T08:00:00Z',data:{},newGroups:3,owner:null,commitCount:14,lastCommit:null,deployCount:2,lastDeploy:null,authors:[],
  projects:[{id:3,slug:'backend',name:'Backend',newGroups:3,platform:'python',platforms:['python'],hasHealthData:false},{id:5,slug:'web',name:'Web',newGroups:0}],firstEvent:null,lastEvent:null,currentProjectMeta:{},userAgent:null,...more});
 x=se({raw:async url=>q(url).get('cursor')?answer([release(1,{dateReleased:'2026-12-10T09:00:00Z',firstEvent:'2026-12-10T09:05:00Z',lastEvent:'2026-12-20T00:00:00Z',ref:'6ba09a7c',url:'https://ci.acme.example/1',projects:[]})],''):answer([release(2)],'0:100:0')});
 r=await run(sentry,'releases',{query:'2.4',status:'open',projects:['backend'],since:'2026-12-01',until:'2027-01-01'},x);described(sentry,sentrySpec,'releases',r.rows);plain(r.rows);
 u=q(x.calls[0].url);assert.equal(path(x.calls[0].url),'/api/0/organizations/acme/releases/');assert.deepEqual([u.get('query'),u.get('status'),u.getAll('project'),u.get('start'),u.get('end'),u.get('sort'),u.get('per_page')],['2.4','open',['backend'],'2026-12-01T00:00:00Z','2027-01-01T00:00:00Z','date','100']);assert.equal(q(x.calls[1].url).get('cursor'),'0:100:0');
 assert.deepEqual(r.rows,[{id:'2',version:'backend@2.4.2',short_version:'2.4.2',package:'backend',status:'open',created_at:'2026-12-10T08:00:00Z',released_at:null,new_issues:3,commits:14,deploys:2,projects:'backend, web',first_event:null,last_event:null,ref:null,url:null},
  {id:'1',version:'backend@2.4.1',short_version:'2.4.1',package:'backend',status:'open',created_at:'2026-12-10T08:00:00Z',released_at:'2026-12-10T09:00:00Z',new_issues:3,commits:14,deploys:2,projects:null,first_event:'2026-12-10T09:05:00Z',last_event:'2026-12-20T00:00:00Z',ref:'6ba09a7c',url:'https://ci.acme.example/1'}]);
 // refusals, in plain words
 await assert.rejects(run(sentry,'projects',{},se({raw:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(sentry,'issues',{},se({raw:async()=>{throw refusal(403);}})),/event:read/);
 await assert.rejects(run(sentry,'releases',{},se({raw:async()=>{throw refusal(404);}})),/no releases of an organisation "acme"/);
 await assert.rejects(run(sentry,'projects',{},se({raw:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(sentry,'projects',{},se({raw:async()=>({status:401,url:'',headers:{},bytes:new Uint8Array()})})),/did not accept the token/);
 await assert.rejects(run(sentry,'projects',{},se({raw:async()=>{throw refusal(500);}})),/HTTP 500/);
 await assert.rejects(run(sentry,'projects',{},exitsOf({keyName:'SENTRY_AUTH_TOKEN',settings:{organization:'acme'}})),/asked with a user's own key/);
 await assert.rejects(run(sentry,'projects',{},se({settings:{}})),/which organisation/);await assert.rejects(run(sentry,'projects',{},se({settings:{organization:'a/../b'}})),/which organisation/);
});
