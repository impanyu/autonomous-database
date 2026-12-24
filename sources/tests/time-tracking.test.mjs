import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Toggl Track and Clockify, asked per user: a user's own tracked time, projects and clients as plain rows. No account
// is ever asked here: each operation runs against a stand-in for what the platform hands a source's code, answering
// in the shapes the publishers document, second page included. All tokens, keys and ids below are made up.
// The two are loaded as they are written (their own files), not through the library's list of sources.
const {at}=scratch('time-tracking-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const {toggl}=await at('sources/providers/toggl'),{togglSpec}=await at('sources/specs/toggl'),{clockify}=await at('sources/providers/clockify'),{clockifySpec}=await at('sources/specs/clockify');
const exitsOf=({key,keyName,settings={},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},raw:no('raw'),text:no('text')}};};
// As the library runs a source: the operation's own check of the arguments, then its code with the stand-in.
const run=async(provider,operation,params,exits)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return tool.run(parseToolArgs(provider.id,tool,params),{http:exits.http,env:exits.env,settings:exits.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const path=url=>new URL(url).origin+new URL(url).pathname;
// What a spec says an operation returns is exactly what its rows hold.
const described=(spec,operation,rows)=>{assert.ok(rows.length,operation+' gave rows to compare');const said=spec.operations[operation].returns.fields.map(f=>f.name).sort();for(const r of rows)assert.deepEqual(Object.keys(r).sort(),said,operation+': the fields of a row are those the spec describes');};
const sameShape=(provider,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(spec.id,provider.id);assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools)assert.deepEqual(Object.keys(t.args).sort(),Object.keys(spec.operations[t.name].params).sort(),t.name+': the arguments are those the spec describes');
 assert.equal(provider.available(n=>n===spec.access.keyEnv?'k':undefined),true);assert.equal(provider.available(()=>undefined),false);};

test('toggl: the token goes as Basic "<token>:api_token"; the user\'s own time in one request with names, hours from seconds, a running timer said so; projects page by page in the default workspace; clients; refusals in plain words',async()=>{
 sameShape(toggl,togglSpec);assert.deepEqual(togglSpec.access.settings,['workspace?']);
 const TOKEN='toggl-token-made-up-0123456789',BASIC='Basic '+Buffer.from(TOKEN+':api_token').toString('base64');
 const tg=o=>exitsOf({key:TOKEN,keyName:'TOGGL_API_TOKEN',...o});
 const entry=(id,more)=>({id,workspace_id:777,project_id:14,task_id:8,billable:true,start:'2026-12-14T09:00:00+00:00',stop:'2026-12-14T11:30:00+00:00',duration:9000,description:'Home page',tags:['design','web'],tag_ids:[1,2],at:'2026-12-14T11:30:05+00:00',user_id:5,user_name:'Lea Martin',client_name:'ABC Corp',project_name:'Website',task_name:'Design',...more});
 const ENTRIES=[entry(1,{}),entry(2,{start:'2026-12-15T08:00:00+00:00',stop:null,duration:-1,tags:null,task_id:null,task_name:undefined,billable:false}),entry(3,{workspace_id:888,start:'2026-12-13T08:00:00+00:00',stop:'2026-12-13T08:45:00+00:00',duration:2700,project_id:null,project_name:undefined,client_name:undefined,description:''}),entry(4,{start:'2026-11-30T23:00:00+00:00',stop:'2026-11-30T23:30:00+00:00',duration:1800})];
 let x=tg({json:async()=>ENTRIES});let r=await run(toggl,'time_entries',{since:'2026-12-01',until:'2027-01-01'},x);
 assert.equal(x.calls.length,1);assert.equal(path(x.calls[0].url),'https://api.track.toggl.com/api/v9/me/time_entries');assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')),['meta=true','start_date=2026-12-01','end_date=2027-01-01']);
 assert.ok(x.calls.every(c=>c.o.headers.Authorization===BASIC&&c.o.noCache===true&&!c.url.includes('made-up')));
 described(togglSpec,'time_entries',r.rows);
 assert.deepEqual(r.rows.map(e=>[e.id,e.day,e.hours,e.running,e.stop,e.person,e.client,e.project,e.task,e.notes,e.tags,e.billable,e.project_id,e.workspace_id]),[
  ['2','2026-12-15',null,true,null,'Lea Martin','ABC Corp','Website',null,'Home page',null,false,'14','777'],
  ['1','2026-12-14',2.5,false,'2026-12-14T11:30:00+00:00','Lea Martin','ABC Corp','Website','Design','Home page','design, web',true,'14','777'],
  ['3','2026-12-13',0.75,false,'2026-12-13T08:45:00+00:00','Lea Martin',null,null,'Design',null,'design, web',true,null,'888']]);
 // a workspace in the connection keeps only its entries; {items:[…]} is taken as well as a bare list; until alone is "before"; count cuts
 x=tg({settings:{workspace:'777'},json:async()=>({items:ENTRIES})});r=await run(toggl,'time_entries',{until:'2026-12-15',count:1},x);assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')),['meta=true','before=2026-12-15']);assert.deepEqual(r.rows.map(e=>e.id),['1']);
 x=tg({json:async()=>ENTRIES});r=await run(toggl,'time_entries',{since:'2026-12-14T00:00:00Z'},x);assert.equal(q(x.calls[0].url).get('start_date'),'2026-12-14T00:00:00Z');assert.match(q(x.calls[0].url).get('end_date'),/^\d{4}-\d{2}-\d{2}$/);assert.deepEqual(r.rows.map(e=>e.id),['2','1']);
 x=tg({json:async()=>ENTRIES});r=await run(toggl,'time_entries',{},x);assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')),['meta=true']);assert.equal(r.rows.length,4);
 // projects: the default workspace is asked for first, then 200 a page until a page is short
 const project=(id,more)=>({id,workspace_id:777,client_id:5,client_name:'ABC Corp',name:'P'+String(id).padStart(3,'0'),active:true,status:'active',billable:true,is_private:false,estimated_hours:120,actual_hours:37,rate:95.5,currency:'EUR',fixed_fee:null,start_date:'2026-10-01',end_date:null,created_at:'2026-09-20T08:00:00+00:00',at:'2026-12-01T08:00:00+00:00',total_count:201,...more});
 x=tg({json:async url=>{const u=new URL(url);if(u.pathname==='/api/v9/me')return {id:5,default_workspace_id:777,fullname:'Lea Martin'};
  if(u.pathname==='/api/v9/workspaces/777/projects')return u.searchParams.get('page')==='2'?[project(201,{client_id:null,client_name:undefined,currency:null,workspace_default_currency:'USD',rate:null,estimated_hours:null,active:false,status:'archived',end_date:'2026-12-31'})]:Array.from({length:200},(_,i)=>project(i+1,{}));
  throw new Error('the stand-in has no answer for '+url);}});
 r=await run(toggl,'projects',{},x);assert.deepEqual(x.calls.map(c=>path(c.url)),['https://api.track.toggl.com/api/v9/me','https://api.track.toggl.com/api/v9/workspaces/777/projects','https://api.track.toggl.com/api/v9/workspaces/777/projects']);
 assert.deepEqual([...q(x.calls[1].url)].map(e=>e.join('=')),['active=both','per_page=200']);assert.equal(q(x.calls[2].url).get('page'),'2');assert.ok(x.calls.every(c=>c.o.headers.Authorization===BASIC));
 assert.equal(r.rows.length,201);described(togglSpec,'projects',r.rows);
 assert.deepEqual(r.rows[0],{id:'1',name:'P001',client:'ABC Corp',client_id:'5',active:true,status:'active',billable:true,private:false,estimated_hours:120,actual_hours:37,hourly_rate:95.5,fee:null,currency:'EUR',starts:'2026-10-01',ends:null,workspace_id:'777',created_at:'2026-09-20T08:00:00+00:00',updated_at:'2026-12-01T08:00:00+00:00'});
 const last=r.rows[200];assert.deepEqual([last.id,last.client,last.client_id,last.active,last.hourly_rate,last.estimated_hours,last.currency,last.ends],['201',null,null,false,null,null,'USD','2026-12-31']);
 // a workspace in the connection: no question about the user; active goes as asked
 x=tg({settings:{workspace:'999'},json:async()=>[project(1,{total_count:1})]});r=await run(toggl,'projects',{active:false,count:5},x);assert.equal(x.calls.length,1);assert.equal(path(x.calls[0].url),'https://api.track.toggl.com/api/v9/workspaces/999/projects');assert.equal(q(x.calls[0].url).get('active'),'false');assert.equal(r.rows[0].workspace_id,'999');
 x=tg({settings:{workspace:'999'},json:async()=>[{id:9,wid:999,name:'Zed Ltd',archived:true,notes:'Old',at:'2026-11-02T10:00:00+00:00'},{id:5,wid:999,name:'ABC Corp',archived:false,at:'2026-12-01T10:00:00+00:00'}]});
 r=await run(toggl,'clients',{},x);assert.equal(x.calls[0].url,'https://api.track.toggl.com/api/v9/workspaces/999/clients?status=both');described(togglSpec,'clients',r.rows);
 assert.deepEqual(r.rows,[{id:'5',name:'ABC Corp',archived:false,notes:null,workspace_id:'999',updated_at:'2026-12-01T10:00:00+00:00'},{id:'9',name:'Zed Ltd',archived:true,notes:'Old',workspace_id:'999',updated_at:'2026-11-02T10:00:00+00:00'}]);
 x=tg({settings:{workspace:'999'},json:async()=>[]});await run(toggl,'clients',{archived:true},x);assert.equal(q(x.calls[0].url).get('status'),'archived');
 // refusals and what is missing, in plain words
 const fails=s=>tg({settings:{workspace:'999'},json:async()=>{throw refusal(s);}});
 await assert.rejects(run(toggl,'time_entries',{},fails(403)),/refused to show time entries \(HTTP 403\).*check the API token/);await assert.rejects(run(toggl,'time_entries',{},fails(401)),/did not accept the token/);
 await assert.rejects(run(toggl,'projects',{},fails(402)),/hourly quota/);await assert.rejects(run(toggl,'clients',{},fails(404)),/check the workspace id/);await assert.rejects(run(toggl,'clients',{},fails(429)),/asked too fast/);
 await assert.rejects(run(toggl,'time_entries',{},fails(500)),/HTTP 500/);
 await assert.rejects(run(toggl,'time_entries',{since:'2026-12-31',until:'2026-12-01'},tg({json:async()=>[]})),/until is after since/);await assert.rejects(run(toggl,'time_entries',{since:'December'},tg({json:async()=>[]})),/Invalid arguments/);
 await assert.rejects(run(toggl,'projects',{},tg({settings:{workspace:'my-team'},json:async()=>[]})),/workspace by its id/);await assert.rejects(run(toggl,'projects',{},tg({json:async()=>({id:5})})),/did not say the default workspace/);
 await assert.rejects(run(toggl,'time_entries',{},exitsOf({keyName:'TOGGL_API_TOKEN'})),/user's own token/);
});

test('clockify: the key goes in X-Api-Key; the user\'s own time 50 a page in their active workspace, names read from projects, tags and tasks, hours from start to end, money from hundredths; every member\'s when asked; projects and clients; refusals in plain words',async()=>{
 sameShape(clockify,clockifySpec);assert.deepEqual(clockifySpec.access.settings,['workspace?']);
 const KEY='clockify-key-made-up-0123456789',WS='64a687e29ae1f428e7ebe303',ME='5a0ab5acb07987125438b60f',BO='5a0ab5acb07987125438b611',P1='25b687e29ae1f428e7ebe123',P2='25b687e29ae1f428e7ebe124',T1='54a377ddd3fcab07cfbb4321',C1='44a687e29ae1f428e7ebe305';
 const ck=o=>exitsOf({key:KEY,keyName:'CLOCKIFY_API_KEY',...o});
 const entry=(id,more)=>({id,userId:ME,workspaceId:WS,projectId:P1,taskId:T1,tagIds:['tag1','tag2'],billable:true,description:'Home page',type:'REGULAR',isLocked:false,hourlyRate:{amount:10500,currency:'USD'},costRate:{amount:4000,currency:'USD'},timeInterval:{start:'2026-12-14T09:00:00Z',end:'2026-12-14T11:30:00Z',duration:'PT2H30M'},...more});
 const mine=[...Array.from({length:49},(_,i)=>entry('e'+String(i+1).padStart(2,'0'),{timeInterval:{start:'2026-12-10T09:00:00Z',end:'2026-12-10T09:30:00Z'},projectId:null,taskId:null,tagIds:null,hourlyRate:null,costRate:null,billable:false,description:''})),entry('first',{})];
 const page2=[entry('running',{timeInterval:{start:'2026-12-15T08:00:00Z',end:null,duration:null},projectId:P2,taskId:null,tagIds:[],hourlyRate:{amount:8000,currency:'USD'},costRate:null}),entry('unbilled',{billable:false,timeInterval:{start:'2026-12-13T08:00:00Z',end:'2026-12-13T08:45:00Z'},tagIds:['gone']})];
 const answer=async url=>{const u=new URL(url),p=u.pathname.replace('/api/v1/',''),page=u.searchParams.get('page');
  if(p==='user')return {id:ME,name:'Lea Martin',email:'lea@acme.example',activeWorkspace:WS,defaultWorkspace:WS};
  if(p==='workspaces/'+WS+'/user/'+ME+'/time-entries')return page==='1'?mine:page==='2'?page2:[];
  if(p==='workspaces/'+WS+'/user/'+BO+'/time-entries')return [entry('bo1',{userId:BO,timeInterval:{start:'2026-12-14T13:00:00Z',end:'2026-12-14T14:00:00Z'},taskId:null,tagIds:[]})];
  if(p==='workspaces/'+WS+'/users')return [{id:ME,name:'Lea Martin',email:'lea@acme.example'},{id:BO,name:'',email:'bo@acme.example'}];
  if(p==='workspaces/'+WS+'/projects')return [{id:P1,name:'Website',clientId:C1,clientName:'ABC Corp',workspaceId:WS,archived:false,billable:true,public:true,note:'Phase 2',duration:'PT37H30M',estimate:{estimate:'PT120H',type:'MANUAL'},timeEstimate:{estimate:'432000000',type:'MANUAL',active:true},budgetEstimate:{estimate:600000,active:true},hourlyRate:{amount:10500,currency:'USD'}},
   {id:P2,name:'Internal',clientId:C1,workspaceId:WS,archived:true,billable:false,public:false,duration:'5400000',estimate:{estimate:'PT0S',type:'AUTO'},hourlyRate:null}];
  if(p==='workspaces/'+WS+'/clients')return [{id:'zz0687e29ae1f428e7ebe999',name:'Zed Ltd',workspaceId:WS,archived:true,note:'Old'},{id:C1,name:'ABC Corp',email:'ap@abc.example',address:'1 Main St',currencyCode:'USD',workspaceId:WS,archived:false}];
  if(p==='workspaces/'+WS+'/tags')return [{id:'tag1',name:'design'},{id:'tag2',name:'web'}];
  if(p==='workspaces/'+WS+'/projects/'+P1+'/tasks')return [{id:T1,name:'Design',projectId:P1}];
  throw new Error('the stand-in has no answer for '+url);};
 let x=ck({json:answer});let r=await run(clockify,'time_entries',{since:'2026-12-12',until:'2027-01-01'},x);
 assert.ok(x.calls.every(c=>c.url.startsWith('https://api.clockify.me/api/v1/')&&c.o.headers['X-Api-Key']===KEY&&c.o.noCache===true&&!c.url.includes('made-up')&&q(c.url).get('page-size')!=='0'));
 assert.deepEqual(x.calls.map(c=>new URL(c.url).pathname.replace('/api/v1/','')+(q(c.url).get('page')?'#'+q(c.url).get('page'):'')),['user','workspaces/'+WS+'/user/'+ME+'/time-entries#1','workspaces/'+WS+'/user/'+ME+'/time-entries#2','workspaces/'+WS+'/projects#1','workspaces/'+WS+'/clients#1','workspaces/'+WS+'/tags#1','workspaces/'+WS+'/projects/'+P1+'/tasks#1']);
 assert.deepEqual([...q(x.calls[1].url)].map(e=>e.join('=')),['start=2026-12-12T00:00:00Z','end=2027-01-01T00:00:00Z','page=1','page-size=50']);
 described(clockifySpec,'time_entries',r.rows);
 // the 49 of the tenth are before since and sifted out here, whatever the service sent
 assert.deepEqual(r.rows.map(e=>[e.id,e.day,e.hours,e.running,e.end,e.person,e.client,e.project,e.task,e.notes,e.tags,e.billable,e.rate,e.billable_amount,e.cost_rate,e.cost,e.currency,e.kind]),[
  ['running','2026-12-15',null,true,null,'Lea Martin','ABC Corp','Internal',null,'Home page',null,true,80,null,null,null,'USD','REGULAR'],
  ['first','2026-12-14',2.5,false,'2026-12-14T11:30:00Z','Lea Martin','ABC Corp','Website','Design','Home page','design, web',true,105,262.5,40,100,'USD','REGULAR'],
  ['unbilled','2026-12-13',0.75,false,'2026-12-13T08:45:00Z','Lea Martin','ABC Corp','Website','Design','Home page',null,false,105,null,40,30,'USD','REGULAR']]);
 // an entry with no project, task or tag asks for no names; a count met by the first page asks for no second
 x=ck({json:answer});r=await run(clockify,'time_entries',{until:'2026-12-11',count:3},x);assert.equal(x.calls.length,2);assert.equal(q(x.calls[1].url).get('start'),null);assert.equal(r.rows.length,3);
 assert.deepEqual([r.rows[0].project,r.rows[0].client,r.rows[0].task,r.rows[0].tags,r.rows[0].rate,r.rows[0].billable_amount,r.rows[0].notes,r.rows[0].hours,r.rows[0].workspace_id],[null,null,null,null,null,null,null,0.5,WS]);
 // every member's: the members are listed, then each is asked; one without a name goes by their email
 x=ck({settings:{workspace:WS},json:answer});r=await run(clockify,'time_entries',{since:'2026-12-14',until:'2026-12-15',everyone:true},x);
 assert.ok(x.calls.some(c=>path(c.url)==='https://api.clockify.me/api/v1/workspaces/'+WS+'/users')&&x.calls.some(c=>c.url.includes('/user/'+BO+'/time-entries')));
 assert.deepEqual(r.rows.map(e=>[e.id,e.person,e.user_id,e.hours]),[['bo1','bo@acme.example',BO,1],['first','Lea Martin',ME,2.5]]);
 // projects: both spellings of a duration, a budget only where one is set, the client's name from the clients where the project gives only its id
 x=ck({json:answer});r=await run(clockify,'projects',{},x);assert.deepEqual(x.calls.map(c=>new URL(c.url).pathname.replace('/api/v1/','')),['user','workspaces/'+WS+'/projects','workspaces/'+WS+'/clients']);assert.equal(q(x.calls[1].url).get('archived'),null);
 described(clockifySpec,'projects',r.rows);
 assert.deepEqual(r.rows,[{id:P2,name:'Internal',client:'ABC Corp',client_id:C1,archived:true,billable:false,public:false,estimated_hours:0,actual_hours:1.5,budget:null,hourly_rate:null,currency:null,notes:null,workspace_id:WS},
  {id:P1,name:'Website',client:'ABC Corp',client_id:C1,archived:false,billable:true,public:true,estimated_hours:120,actual_hours:37.5,budget:6000,hourly_rate:105,currency:'USD',notes:'Phase 2',workspace_id:WS}]);
 x=ck({settings:{workspace:WS},json:answer});r=await run(clockify,'projects',{archived:false},x);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('archived'),'false');assert.deepEqual(r.rows.map(p=>p.id),[P1]);
 x=ck({settings:{workspace:WS},json:answer});r=await run(clockify,'clients',{},x);assert.equal(x.calls[0].url,'https://api.clockify.me/api/v1/workspaces/'+WS+'/clients?page=1&page-size=50');described(clockifySpec,'clients',r.rows);
 assert.deepEqual(r.rows,[{id:C1,name:'ABC Corp',email:'ap@abc.example',address:'1 Main St',currency:'USD',archived:false,notes:null,workspace_id:WS},{id:'zz0687e29ae1f428e7ebe999',name:'Zed Ltd',email:null,address:null,currency:null,archived:true,notes:'Old',workspace_id:WS}]);
 r=await run(clockify,'clients',{archived:true},ck({settings:{workspace:WS},json:answer}));assert.deepEqual(r.rows.map(c=>c.name),['Zed Ltd']);
 // refusals and what is missing, in plain words
 const fails=s=>ck({settings:{workspace:WS},json:async()=>{throw refusal(s);}});
 await assert.rejects(run(clockify,'time_entries',{},fails(401)),/did not accept the key/);await assert.rejects(run(clockify,'projects',{},fails(403)),/may not see the projects of workspace/);
 await assert.rejects(run(clockify,'clients',{},fails(404)),/check the workspace id/);await assert.rejects(run(clockify,'clients',{},fails(429)),/asked too fast/);await assert.rejects(run(clockify,'clients',{},fails(500)),/HTTP 500/);
 await assert.rejects(run(clockify,'time_entries',{everyone:true},ck({json:async url=>new URL(url).pathname.endsWith('/user')?answer(url):new URL(url).pathname.endsWith('/users')?[{id:BO,name:'Bo'}]:Promise.reject(refusal(403))})),/may not see the time entries of Bo/);
 await assert.rejects(run(clockify,'time_entries',{since:'2026-12-31',until:'2026-12-01'},ck({json:answer})),/until is after since/);await assert.rejects(run(clockify,'projects',{},ck({settings:{workspace:'my-team'},json:answer})),/workspace by its id/);
 await assert.rejects(run(clockify,'projects',{},ck({json:async()=>({id:ME})})),/did not say the active workspace/);await assert.rejects(run(clockify,'time_entries',{},ck({json:async()=>({})})),/did not say whose key/);
 await assert.rejects(run(clockify,'time_entries',{},exitsOf({keyName:'CLOCKIFY_API_KEY'})),/user's own key/);
});
