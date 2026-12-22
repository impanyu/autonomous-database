import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Airtable and Notion, asked per user: a user's own bases and databases as plain rows. No account is ever asked here:
// each operation runs against a stand-in for what the platform hands a source's code, answering in the shapes the
// publishers document, second page included. All tokens and ids below are made up.
const {at}=scratch('workspace-test');
const lib=await at('sources/index'),{PublicHttpError}=await at('sources/http');
const all=lib.sourceLibrary();const run=(id,operation,params,exits)=>all[id].run(operation,params,exits);
const exitsOf=({key,keyName,settings={},json,post})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},post:async(url,body,o)=>{calls.push({how:'post',url,body,o});return (post||no('post'))(url,body,o,calls.length);},raw:no('raw'),text:no('text'),download:no('download')}};};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;

test('airtable: the token goes as Bearer; bases, tables and records come as plain rows; pages follow offset; an empty cell is filled in as null',async()=>{
 const air=o=>exitsOf({key:'pat-made-up.123456',keyName:'AIRTABLE_ACCESS_TOKEN',...o});
 let x=air({json:async url=>q(url).get('offset')?{bases:[{id:'appSECOND0000001',name:'Second',permissionLevel:'read'}]}:{bases:[{id:'appFIRST00000001',name:'First',permissionLevel:'create'}],offset:'itrNext/1'}});
 let r=await run('airtable','bases',{},x);assert.deepEqual(r.rows,[{id:'appFIRST00000001',name:'First',permission:'create'},{id:'appSECOND0000001',name:'Second',permission:'read'}]);
 assert.equal(new URL(x.calls[0].url).origin+new URL(x.calls[0].url).pathname,'https://api.airtable.com/v0/meta/bases');assert.equal(q(x.calls[1].url).get('offset'),'itrNext/1');
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer pat-made-up.123456'&&c.o.noCache===true&&!c.url.includes('pat-made-up')));
 x=air({json:async()=>({tables:[{id:'tblOne',name:'Clients',description:'Who we sell to',primaryFieldId:'fld1',fields:[{id:'fld1',name:'Name',type:'singleLineText'},{id:'fld2',name:'Spent',type:'currency'}],views:[{id:'viw1',name:'Grid',type:'grid'},{id:'viw2',name:'Open',type:'grid'}]}]})});
 r=await run('airtable','tables',{base:'appFIRST00000001'},x);assert.equal(x.calls[0].url,'https://api.airtable.com/v0/meta/bases/appFIRST00000001/tables');
 assert.deepEqual(r.rows,[{id:'tblOne',name:'Clients',description:'Who we sell to',primary_field:'Name',fields:2,columns:'Name (singleLineText), Spent (currency)',views:'Grid, Open'}]);
 x=air({json:async url=>q(url).get('offset')?{records:[{id:'rec3',createdTime:'2026-12-03T00:00:00.000Z',fields:{Name:'Cy',Tags:['a','b'],Owner:{id:'usr1',email:'o@acme.example',name:'Olu'}}}]}
  :{records:[{id:'rec1',createdTime:'2026-12-01T00:00:00.000Z',fields:{Name:'Ann',Spent:120.5,Active:true,Files:[{id:'att1',url:'https://files.example/a.pdf',filename:'a.pdf'}]}},{id:'rec2',createdTime:'2026-12-02T00:00:00.000Z',fields:{Name:'Bo'}}],offset:'itrA/rec2'}});
 r=await run('airtable','records',{base:'appFIRST00000001',table:'Client list',view:'Open',fields:['Name','Spent'],formula:"{Active} = 1",count:250},x);
 const u=new URL(x.calls[0].url);assert.equal(u.origin+u.pathname,'https://api.airtable.com/v0/appFIRST00000001/Client%20list');assert.deepEqual([u.searchParams.get('pageSize'),u.searchParams.get('view'),u.searchParams.get('filterByFormula'),u.searchParams.getAll('fields[]')],['100','Open','{Active} = 1',['Name','Spent']]);
 assert.equal(q(x.calls[1].url).get('offset'),'itrA/rec2');assert.equal(x.calls.length,2);
 assert.deepEqual(r.rows,[{record_id:'rec1',created_time:'2026-12-01T00:00:00.000Z',Name:'Ann',Spent:120.5,Active:true,Files:'https://files.example/a.pdf',Tags:null,Owner:null},{record_id:'rec2',created_time:'2026-12-02T00:00:00.000Z',Name:'Bo',Spent:null,Active:null,Files:null,Tags:null,Owner:null},
  {record_id:'rec3',created_time:'2026-12-03T00:00:00.000Z',Name:'Cy',Spent:null,Active:null,Files:null,Tags:'a, b',Owner:'Olu'}]);
 await assert.rejects(run('airtable','records',{base:'appFIRST00000001',table:'T'},air({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run('airtable','records',{base:'appFIRST00000001',table:'T'},air({json:async()=>{throw refusal(403);}})),/data\.records:read/);
 await assert.rejects(run('airtable','records',{base:'appFIRST00000001',table:'T'},air({json:async()=>{throw refusal(404);}})),/no the table "T"|has no the table|check the base and the table/);
 await assert.rejects(run('airtable','records',{base:'not-a-base',table:'T'},air({})),/base/i);await assert.rejects(run('airtable','bases',{},exitsOf({keyName:'AIRTABLE_ACCESS_TOKEN'})),/asked with a user's own key/);
});

test('notion: questions go as a body with the token as Bearer; databases and rows come as plain values; pages follow next_cursor; a database\'s own id is led to its data source',async()=>{
 const no=o=>exitsOf({key:'ntn_made_up_123456',keyName:'NOTION_ACCESS_TOKEN',...o});const rt=s=>[{type:'text',plain_text:s}];
 let x=no({post:async(url,body)=>body.start_cursor?{results:[],has_more:false,next_cursor:null}:{results:[{object:'data_source',id:'11111111-2222-3333-4444-555555555555',title:rt('Tasks'),description:rt('What is to do'),parent:{type:'database_id',database_id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'},url:'https://www.notion.so/made-up',
   properties:{Name:{id:'title',type:'title'},Status:{id:'s',type:'status'}},created_time:'2026-11-01T00:00:00.000Z',last_edited_time:'2026-12-01T00:00:00.000Z',in_trash:false}],has_more:true,next_cursor:'cur2'}});
 let r=await run('notion','databases',{query:'Tasks'},x);assert.equal(x.calls.length,2);assert.ok(x.calls.every(c=>c.how==='post'&&c.url==='https://api.notion.com/v1/search'&&c.o.headers.Authorization==='Bearer ntn_made_up_123456'&&c.o.headers['Notion-Version']==='2026-03-11'));
 assert.deepEqual(x.calls[0].body,{query:'Tasks',filter:{property:'object',value:'data_source'},sort:{timestamp:'last_edited_time',direction:'descending'},page_size:100});assert.equal(x.calls[1].body.start_cursor,'cur2');
 assert.deepEqual(r.rows,[{id:'11111111-2222-3333-4444-555555555555',title:'Tasks',description:'What is to do',database_id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',url:'https://www.notion.so/made-up',properties:'Name (title), Status (status)',created_at:'2026-11-01T00:00:00.000Z',updated_at:'2026-12-01T00:00:00.000Z',in_trash:false}]);
 const page=(id,props)=>({object:'page',id,url:'https://www.notion.so/'+id,created_time:'2026-12-01T00:00:00.000Z',last_edited_time:'2026-12-02T00:00:00.000Z',properties:props});
 const P1={Name:{type:'title',title:rt('Ship it')},Status:{type:'status',status:{name:'Doing'}},Points:{type:'number',number:5},Done:{type:'checkbox',checkbox:false},Tags:{type:'multi_select',multi_select:[{name:'a'},{name:'b'}]},When:{type:'date',date:{start:'2026-12-10',end:'2026-12-12'}},
  Who:{type:'people',people:[{id:'u1',name:'Mia'},{id:'u2',person:{email:'sam@acme.example'}}]},Sum:{type:'formula',formula:{type:'number',number:12}},Ref:{type:'unique_id',unique_id:{prefix:'TASK',number:7}},Roll:{type:'rollup',rollup:{type:'array',array:[{type:'number',number:1},{type:'number',number:2}]}},Kind:{type:'select',select:null}};
 x=no({post:async(url,body)=>body.start_cursor?{results:[page('p2',{Name:{type:'title',title:rt('Rest')}})],has_more:false}:{results:[page('p1',P1)],has_more:true,next_cursor:'c2'}});
 r=await run('notion','rows',{database:'11111111-2222-3333-4444-555555555555'},x);assert.equal(x.calls[0].url,'https://api.notion.com/v1/data_sources/11111111-2222-3333-4444-555555555555/query');assert.deepEqual(x.calls[1].body,{page_size:99,start_cursor:'c2'});
 assert.deepEqual(r.rows[0],{page_id:'p1',url:'https://www.notion.so/p1',created_time:'2026-12-01T00:00:00.000Z',last_edited_time:'2026-12-02T00:00:00.000Z',Name:'Ship it',Status:'Doing',Points:5,Done:false,Tags:'a, b',When:'2026-12-10/2026-12-12',Who:'Mia, sam@acme.example',Sum:12,Ref:'TASK-7',Roll:'1, 2',Kind:null});
 assert.deepEqual([r.rows[1].Name,r.rows[1].Status,r.rows[1].Points],['Rest',null,null]);
 // the id in a database's address is the database's, not its data source's: the first data source is read, and said
 x=no({post:async url=>{if(url.includes('aaaaaaaa'))throw refusal(404);return {results:[page('p9',{Name:{type:'title',title:rt('Found')}})],has_more:false};},json:async()=>({object:'database',id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',data_sources:[{id:'11111111-2222-3333-4444-555555555555',name:'Tasks'},{id:'99999999-2222-3333-4444-555555555555',name:'Archive'}]})});
 r=await run('notion','rows',{database:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'},x);assert.deepEqual(x.calls.map(c=>c.how),['post','json','post']);assert.equal(x.calls[1].url,'https://api.notion.com/v1/databases/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');assert.equal(r.rows[0].Name,'Found');assert.match(r.note,/2 data sources; the first \("Tasks"\) was read/);
 await assert.rejects(run('notion','rows',{database:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'},no({post:async()=>{throw refusal(404);},json:async()=>{throw refusal(404);}})),/must be shared with the integration/);
 await assert.rejects(run('notion','databases',{},no({post:async()=>{throw refusal(401);}})),/did not accept the token/);await assert.rejects(run('notion','rows',{database:'nope'},no({})),/database/i);
});

test('pipedrive: the token goes in x-api-token to the account\'s own address; deals carry their stage and pipeline by name; pages follow next_cursor',async()=>{
 const {LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='pipedrive')),[]);
 const d=all.pipedrive.describe;assert.equal(d.per_user,true);assert.equal(d.key_name,'PIPEDRIVE_API_TOKEN');assert.equal(d.base,'https://{domain}.pipedrive.com');
 const pd=o=>exitsOf({key:'pd-token-made-up-123456',keyName:'PIPEDRIVE_API_TOKEN',settings:{domain:'acme'},...o});const page=(data,next=null)=>({success:true,data,additional_data:{next_cursor:next}});
 const deal=(id,more)=>({id,title:'Deal '+id,owner_id:7,person_id:31,org_id:41,pipeline_id:1,stage_id:11,value:1200.5,currency:'EUR',add_time:'2026-11-01T09:00:00Z',update_time:'2026-12-01T09:00:00Z',stage_change_time:null,close_time:null,won_time:null,lost_time:null,expected_close_date:'2026-12-31',is_deleted:false,is_archived:false,status:'open',probability:null,lost_reason:null,origin:'ManuallyCreated',...more});
 let x=pd({json:async url=>{const u=new URL(url);
  if(u.pathname==='/api/v2/deals')return u.searchParams.get('cursor')?page([deal(2,{status:'won',won_time:'2026-12-05T10:00:00Z',close_time:'2026-12-05T10:00:00Z',stage_id:12}),deal(3,{status:'lost',lost_time:'2026-12-06T10:00:00Z',lost_reason:'Price',probability:40,stage_id:99})]):page([deal(1,{})],'cur-2');
  if(u.pathname==='/api/v2/pipelines')return page([{id:1,name:'Sales',order_nr:1,is_deleted:false,is_deal_probability_enabled:true,add_time:'2026-01-01T00:00:00Z',update_time:'2026-01-01T00:00:00Z'}]);
  if(u.pathname==='/api/v2/stages')return page([{id:12,name:'Negotiation',order_nr:2,pipeline_id:1,deal_probability:80,is_deleted:false,is_deal_rot_enabled:true,days_to_rotten:14,add_time:'2026-01-01T00:00:00Z',update_time:null},{id:11,name:'Qualified',order_nr:1,pipeline_id:1,deal_probability:25,is_deleted:false,is_deal_rot_enabled:false,days_to_rotten:null,add_time:'2026-01-01T00:00:00Z',update_time:null}]);
  throw new Error('no answer for '+url);}});
 let r=await run('pipedrive','deals',{since:'2026-11-01',count:800},x);
 const u0=new URL(x.calls[0].url);assert.equal(u0.origin+u0.pathname,'https://acme.pipedrive.com/api/v2/deals');assert.deepEqual([u0.searchParams.get('limit'),u0.searchParams.get('updated_since'),u0.searchParams.get('status')],['500','2026-11-01T00:00:00Z',null]);assert.deepEqual([q(x.calls[1].url).get('cursor'),q(x.calls[1].url).get('limit')],['cur-2','500']);
 assert.ok(x.calls.every(c=>c.o.headers['x-api-token']==='pd-token-made-up-123456'&&c.o.noCache===true&&!c.url.includes('made-up')));assert.equal(x.calls.length,4);
 assert.deepEqual(r.rows.map(d=>[d.id,d.status,d.stage,d.pipeline,d.probability,d.closed,d.won,d.close_date,d.lost_reason]),[['1','open','Qualified','Sales',0.25,false,false,'2026-12-31',null],['2','won','Negotiation','Sales',1,true,true,'2026-12-05T10:00:00Z',null],['3','lost',null,null,0,true,false,'2026-12-06T10:00:00Z','Price']]);
 assert.deepEqual([r.rows[0].amount,r.rows[0].currency,r.rows[0].person_id,r.rows[0].organization_id,r.rows[0].created_at],[1200.5,'EUR','31','41','2026-11-01T09:00:00Z']);
 r=await run('pipedrive','stages',{},x);assert.deepEqual(r.rows.map(s=>[s.name,s.pipeline,s.position,s.probability,s.rots_after_days]),[['Qualified','Sales',1,0.25,null],['Negotiation','Sales',2,0.8,14]]);
 x=pd({json:async()=>page([{id:31,name:'Pia Buyer',first_name:'Pia',last_name:'Buyer',owner_id:7,org_id:41,add_time:'2026-10-01T00:00:00Z',update_time:null,emails:[{value:'old@client.example',primary:false,label:'other'},{value:'pia@client.example',primary:true,label:'work'}],phones:[{value:'+15550144',primary:true,label:'work'}],is_deleted:false,postal_address:{value:'1 Rue A, Lyon',locality:'Lyon',country:'France',admin_area_level_1:'ARA',postal_code:'69001'}}])});
 r=await run('pipedrive','persons',{},x);assert.deepEqual(r.rows[0],{id:'31',name:'Pia Buyer',first_name:'Pia',last_name:'Buyer',email:'pia@client.example',phone:'+15550144',job_title:null,organization_id:'41',city:'Lyon',region:'ARA',country:'France',zip:'69001',owner_id:'7',deleted:false,created_at:'2026-10-01T00:00:00Z',updated_at:null});
 x=pd({json:async()=>page([{id:41,name:'Client SA',owner_id:7,add_time:'2026-09-01T00:00:00Z',update_time:'2026-12-01T00:00:00Z',is_deleted:false,address:{value:'1 Rue A, Lyon',locality:'Lyon',country:'France',admin_area_level_1:'ARA',postal_code:'69001'},website:'https://client.example',linkedin:null,industry:3,annual_revenue:1500000,employee_count:40}])});
 r=await run('pipedrive','organizations',{},x);assert.deepEqual([r.rows[0].name,r.rows[0].city,r.rows[0].country,r.rows[0].employees,r.rows[0].annual_revenue,r.rows[0].website],['Client SA','Lyon','France',40,1500000,'https://client.example']);
 await assert.rejects(run('pipedrive','persons',{},pd({json:async()=>{throw refusal(401);}})),/did not accept the token/);await assert.rejects(run('pipedrive','persons',{},pd({json:async()=>{throw refusal(429);}})),/budget of the day/);
 await assert.rejects(run('pipedrive','persons',{},pd({settings:{}})),/settings \{domain/);await assert.rejects(run('pipedrive','persons',{},exitsOf({keyName:'PIPEDRIVE_API_TOKEN',settings:{domain:'acme'}})),/user's own token/);
});

test('asana: the token goes as Bearer; tasks are read project by project with the fields named, each once, with its section; pages follow next_page.offset',async()=>{
 const {LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='asana')),[]);
 const as=o=>exitsOf({key:'asana-pat-made-up-123456',keyName:'ASANA_ACCESS_TOKEN',...o});
 const task=(gid,more)=>({gid,resource_type:'task',name:'Task '+gid,resource_subtype:'default_task',completed:false,completed_at:null,created_at:'2026-12-01T09:00:00.000Z',modified_at:'2026-12-02T09:00:00.000Z',due_on:'2026-12-20',start_on:null,assignee:{gid:'9',name:'Ana'},created_by:{gid:'8',name:'Ben'},parent:null,tags:[{gid:'t1',name:'urgent'},{gid:'t2',name:'web'}],
  projects:[{gid:'501',name:'Website'}],memberships:[{project:{gid:'501',name:'Website'},section:{gid:'s1',name:'Doing'}}],num_subtasks:2,actual_time_minutes:90,permalink_url:'https://app.asana.com/0/501/'+gid,...more});
 const answer=async url=>{const u=new URL(url),p=u.pathname.replace('/api/1.0/','');
  if(p==='workspaces')return {data:[{gid:'100',name:'Acme',is_organization:true}],next_page:null};
  if(p==='projects')return {data:[{gid:'501',name:'Website',archived:false,completed:false,owner:{gid:'9',name:'Ana'},team:{gid:'70',name:'Marketing'},workspace:{gid:'100',name:'Acme'},due_on:'2026-12-31',current_status_update:{gid:'u1',title:'On track'},resource_subtype:'default_project',created_at:'2026-10-01T00:00:00.000Z',modified_at:'2026-12-01T00:00:00.000Z',permalink_url:'https://app.asana.com/0/501'},{gid:'502',name:'Launch'}],next_page:null};
  if(p==='projects/501/tasks')return u.searchParams.get('offset')?{data:[task('2',{completed:true,completed_at:'2026-12-05T10:00:00.000Z',memberships:[{project:{gid:'502',name:'Launch'},section:{gid:'s9',name:'Later'}},{project:{gid:'501',name:'Website'},section:{gid:'s2',name:'Done'}}],projects:[{gid:'502',name:'Launch'},{gid:'501',name:'Website'}]})],next_page:null}:{data:[task('1',{})],next_page:{offset:'off-2',path:'/projects/501/tasks?offset=off-2',uri:'https://app.asana.com/api/1.0/projects/501/tasks?offset=off-2'}};
  if(p==='projects/502/tasks')return {data:[task('2',{}),task('3',{assignee:null,tags:[],memberships:[{project:{gid:'502',name:'Launch'},section:null}],projects:[{gid:'502',name:'Launch'}],actual_time_minutes:null,resource_subtype:'milestone'})],next_page:null};
  throw new Error('no answer for '+url);};
 let x=as({json:answer});let r=await run('asana','tasks',{since:'2026-12-01'},x);
 assert.deepEqual(x.calls.map(c=>new URL(c.url).pathname.replace('/api/1.0/','')),['workspaces','projects','projects/501/tasks','projects/501/tasks','projects/502/tasks']);
 assert.ok(x.calls.every(c=>c.url.startsWith('https://app.asana.com/api/1.0/')&&c.o.headers.Authorization==='Bearer asana-pat-made-up-123456'&&c.o.noCache===true&&!c.url.includes('made-up')));
 assert.deepEqual([q(x.calls[1].url).get('workspace'),q(x.calls[1].url).get('archived')],['100','false']);const t0=q(x.calls[2].url);assert.deepEqual([t0.get('limit'),t0.get('completed_since')],['100','2026-12-01T00:00:00Z']);assert.match(t0.get('opt_fields'),/memberships\.section\.name/);assert.equal(q(x.calls[3].url).get('offset'),'off-2');
 assert.deepEqual(r.rows.map(t=>[t.id,t.state,t.section,t.project,t.assignee,t.tags,t.kind]),[['1','To Do','Doing','Website','Ana','urgent, web','default_task'],['2','Done','Done','Website','Ana','urgent, web','default_task'],['3','To Do',null,'Launch',null,null,'milestone']]);
 assert.deepEqual([r.rows[0].hours_spent,r.rows[0].subtasks,r.rows[0].due_on,r.rows[0].created_by,r.rows[1].projects,r.rows[1].completed_at,r.rows[2].hours_spent],[1.5,2,'2026-12-20','Ben','Launch, Website','2026-12-05T10:00:00.000Z',null]);
 x=as({json:answer,settings:{workspace:'100'}});r=await run('asana','projects',{},x);assert.equal(x.calls.length,1);assert.deepEqual([r.rows[0].name,r.rows[0].team,r.rows[0].owner,r.rows[0].status,r.rows[0].workspace,r.rows[1].name,r.rows[1].workspace_id],['Website','Marketing','Ana','On track','Acme','Launch','100']);
 x=as({json:answer});r=await run('asana','tasks',{project:'501',open:true},x);assert.equal(q(x.calls[0].url).get('completed_since'),'now');assert.equal(new URL(x.calls[0].url).pathname,'/api/1.0/projects/501/tasks');
 // a list Asana cuts short ends in HTTP 400 on a later page: what was read is kept, and said
 x=as({json:async url=>{if(q(url).get('offset'))throw refusal(400);return {data:[task('1',{})],next_page:{offset:'o2'}};}});r=await run('asana','tasks',{project:'501'},x);assert.equal(r.rows.length,1);assert.match(r.note,/cut the list of 1 project short/);
 await assert.rejects(run('asana','workspaces',{},as({json:async()=>{throw refusal(401);}})),/did not accept the token/);await assert.rejects(run('asana','tasks',{project:'501'},as({json:async()=>{throw refusal(404);}})),/no the project 501|check its id/);
 await assert.rejects(run('asana','workspaces',{},exitsOf({keyName:'ASANA_ACCESS_TOKEN'})),/user's own key/);
});

test('freshdesk: the key goes as the user name of Basic auth to the help desk\'s own address; codes become words; a period is always asked for; pages go on until one is not full',async()=>{
 const {LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='freshdesk')),[]);
 const fd=o=>exitsOf({key:'fd-key-made-up-123456',keyName:'FRESHDESK_API_KEY',settings:{domain:'acme.freshdesk.com'},...o});
 const ticket=(id,more)=>({id,subject:'Ticket '+id,description_text:'It broke',status:2,priority:3,source:1,type:'Incident',requester_id:71,responder_id:5,group_id:3,company_id:9,product_id:null,tags:['billing','vip'],is_escalated:false,fr_escalated:false,spam:false,created_at:'2026-12-01T09:00:00Z',updated_at:'2026-12-02T09:00:00Z',due_by:'2026-12-04T09:00:00Z',fr_due_by:'2026-12-01T13:00:00Z',
  requester:{id:71,name:'Rae Asker',email:'rae@asker.example',mobile:null,phone:null},stats:{first_responded_at:'2026-12-01T09:30:00Z',resolved_at:null,closed_at:null},...more});
 let x=fd({json:async url=>q(url).get('page')==='1'?Array.from({length:100},(_,i)=>ticket(i+1,i===1?{status:4,stats:{first_responded_at:'2026-12-01T09:30:00Z',resolved_at:'2026-12-01T11:00:00Z',closed_at:null}}:i===2?{status:7,priority:null,source:11,tags:[],requester:undefined,stats:undefined}:{})):[ticket(101,{status:5})]});
 let r=await run('freshdesk','tickets',{since:'2026-11-01',count:300},x);assert.equal(x.calls.length,2);assert.equal(r.rows.length,101);
 const u=new URL(x.calls[0].url);assert.equal(u.origin+u.pathname,'https://acme.freshdesk.com/api/v2/tickets');assert.deepEqual(['updated_since','order_by','order_type','include','per_page','page'].map(k=>u.searchParams.get(k)),['2026-11-01T00:00:00Z','updated_at','desc','requester,stats','100','1']);
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Basic '+Buffer.from('fd-key-made-up-123456:X').toString('base64')&&c.o.noCache===true&&!c.url.includes('made-up')));
 const a=r.rows[0];assert.deepEqual({s:a.status,p:a.priority,c:a.channel,k:a.type,rn:a.requester_name,re:a.requester_email,as:a.assignee_id,o:a.organization_id,t:a.tags,cl:a.closed,f:a.first_reply_minutes,rm:a.resolution_minutes,u:a.url,d:a.description},{s:'open',p:'high',c:'email',k:'Incident',rn:'Rae Asker',re:'rae@asker.example',as:'5',o:'9',t:'billing, vip',cl:false,f:30,rm:null,u:'https://acme.freshdesk.com/a/tickets/1',d:'It broke'});
 assert.deepEqual([r.rows[1].status,r.rows[1].closed,r.rows[1].resolution_minutes,r.rows[1].solved_at],['resolved',true,120,'2026-12-01T11:00:00Z']);assert.deepEqual([r.rows[2].status,r.rows[2].priority,r.rows[2].channel,r.rows[2].tags,r.rows[2].requester_name,r.rows[2].first_reply_minutes,r.rows[2].closed],['status 7',null,'source 11',null,null,null,false]);
 x=fd({json:async()=>[ticket(1,{}),ticket(2,{status:5})]});r=await run('freshdesk','tickets',{status:'closed'},x);assert.deepEqual(r.rows.map(t=>t.id),['2']);assert.ok(Date.now()-Date.parse(q(x.calls[0].url).get('updated_since'))>729*86400000);
 await assert.rejects(run('freshdesk','tickets',{},fd({json:async()=>{throw refusal(401);}})),/did not accept the key/);await assert.rejects(run('freshdesk','tickets',{},fd({json:async()=>{throw refusal(429);}})),/Retry-After/);
 await assert.rejects(run('freshdesk','tickets',{},fd({settings:{}})),/settings \{domain/);await assert.rejects(run('freshdesk','tickets',{},exitsOf({keyName:'FRESHDESK_API_KEY',settings:{domain:'acme'}})),/user's own key/);
});

test('trello: key and token go in the Authorization header, never the address; cards carry their list and members by name; a full page is followed by the cards made before it',async()=>{
 const {LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='trello')),[]);
 const KEYS='0123456789abcdef0123456789abcdef:ATTAmadeup0123456789abcdef0123456789';const tr=o=>exitsOf({key:KEYS,keyName:'TRELLO_KEY_AND_TOKEN',...o});
 const hex=n=>(0x69300000+n).toString(16)+'0000000000000000';   // ids begin with the second they were made
 const card=(n,more)=>({id:hex(n),name:'Card '+n,desc:'',closed:false,idList:'l1',idMembers:['m1'],members:[{id:'m1',fullName:'Mia Maker',username:'mia'}],labels:[{id:'x',name:'bug',color:'red'},{id:'y',name:'',color:'green'}],due:'2026-12-20T12:00:00.000Z',dueComplete:false,start:null,dateLastActivity:'2026-12-02T09:00:00.000Z',shortUrl:'https://trello.com/c/'+n,idShort:n,...more});
 const answer=async url=>{const u=new URL(url),p=u.pathname.replace('/1/','');
  if(p==='members/me/boards')return [{id:hex(1),name:'Roadmap',desc:'What is next',closed:false,starred:true,idOrganization:'org1',dateLastActivity:'2026-12-02T09:00:00.000Z',shortUrl:'https://trello.com/b/abc'}];
  if(p.endsWith('/lists'))return [{id:'l1',name:'Doing',closed:false},{id:'l2',name:'Done',closed:false}];
  if(p.endsWith('/cards/open'))return u.searchParams.get('before')?[card(5,{idList:'l2',dueComplete:true,members:[],labels:[]})]:Array.from({length:1000},(_,i)=>card(1000+i,{}));
  throw new Error('no answer for '+url);};
 let x=tr({json:answer});let r=await run('trello','cards',{count:5000},x);
 assert.deepEqual(x.calls.map(c=>new URL(c.url).pathname),['/1/members/me/boards','/1/boards/'+hex(1)+'/lists','/1/boards/'+hex(1)+'/cards/open','/1/boards/'+hex(1)+'/cards/open']);
 assert.ok(x.calls.every(c=>c.url.startsWith('https://api.trello.com/1/')&&c.o.headers.Authorization==='OAuth oauth_consumer_key="0123456789abcdef0123456789abcdef", oauth_token="ATTAmadeup0123456789abcdef0123456789"'&&c.o.noCache===true&&!/0123456789abcdef0123|ATTA|key=|token=/.test(c.url)));
 assert.deepEqual([q(x.calls[2].url).get('limit'),q(x.calls[2].url).get('members'),q(x.calls[2].url).get('before'),q(x.calls[3].url).get('before')],['1000','true',null,hex(1000)]);assert.equal(r.rows.length,1001);
 const a=r.rows[0];assert.deepEqual({n:a.name,l:a.list,b:a.board,m:a.members,t:a.labels,d:a.due_at,s:a.state,u:a.url,c:a.created_at},{n:'Card 1000',l:'Doing',b:'Roadmap',m:'Mia Maker',t:'bug, green',d:'2026-12-20T12:00:00.000Z',s:null,u:'https://trello.com/c/1000',c:new Date((0x69300000+1000)*1000).toISOString()});
 const z=r.rows[1000];assert.deepEqual([z.list,z.state,z.members,z.labels,z.due_done],['Done','Done',null,null,true]);
 r=await run('trello','boards',{},tr({json:answer}));assert.deepEqual([r.rows[0].name,r.rows[0].starred,r.rows[0].workspace_id,r.rows[0].url],['Roadmap',true,'org1','https://trello.com/b/abc']);
 await assert.rejects(run('trello','boards',{},tr({json:async()=>{throw refusal(401);}})),/did not accept the key and token/);await assert.rejects(run('trello','boards',{},tr({key:'only-one-part'})),/<API key>:<token>/);
 await assert.rejects(run('trello','boards',{},exitsOf({keyName:'TRELLO_KEY_AND_TOKEN'})),/user's own key/);
});

test('intercom: the token goes as Bearer with the version, to where the workspace is kept; moments in seconds become dates, seconds become minutes, the first message plain text; pages follow starting_after',async()=>{
 const {LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='intercom')),[]);
 const ic=o=>exitsOf({key:'ic-token-made-up-123456',keyName:'INTERCOM_ACCESS_TOKEN',settings:{host:'api'},...o});
 const conv=(id,more)=>({type:'conversation',id,title:'Billing &amp; refunds',created_at:1764579600,updated_at:1764583200,waiting_since:null,open:true,state:'open',read:false,priority:'none',admin_assignee_id:0,team_assignee_id:55,source:{type:'email',subject:'<p>Refund</p>',body:'<p>Hello,<br>I paid <b>twice</b>.</p><p>Thanks</p>',author:{type:'lead',id:'c1',name:'Lee Lead',email:'lee@lead.example'},url:null},
  contacts:{type:'contact.list',contacts:[{type:'contact',id:'c1',external_id:null}]},tags:{type:'tag.list',tags:[{name:'billing'},{name:'vip'}]},conversation_rating:null,statistics:null,sla_applied:{sla_name:'Fast',sla_status:'missed'},ai_agent_participated:true,...more});
 let x=ic({json:async url=>q(url).get('starting_after')?{conversations:[conv('2',{state:'closed',admin_assignee_id:9,statistics:{time_to_admin_reply:90,time_to_last_close:7200,first_admin_reply_at:1764579690,last_close_at:1764586800,count_reopens:1,count_conversation_parts:4},conversation_rating:{rating:2,remark:'Slow'}})],pages:{type:'pages',page:2,per_page:150,total_pages:2}}
   :{conversations:[conv('1',{})],pages:{type:'pages',page:1,per_page:150,total_pages:2,next:{page:2,starting_after:'cur-2'}}}});
 let r=await run('intercom','conversations',{count:400},x);assert.equal(x.calls.length,2);const u=new URL(x.calls[0].url);assert.equal(u.origin+u.pathname,'https://api.intercom.io/conversations');assert.equal(u.searchParams.get('per_page'),'150');assert.equal(q(x.calls[1].url).get('starting_after'),'cur-2');
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer ic-token-made-up-123456'&&c.o.headers['Intercom-Version']==='2.19'&&c.o.noCache===true&&!c.url.includes('made-up')));
 const a=r.rows[0];assert.deepEqual({s:a.subject,d:a.description,st:a.state,p:a.priority,c:a.channel,cl:a.closed,r:a.requester_id,e:a.requester_email,n:a.requester_name,as:a.assignee_id,t:a.team_id,g:a.tags,ra:a.rating,sla:a.sla,ai:a.with_ai_agent,at:a.created_at,f:a.first_reply_minutes},
  {s:'Billing & refunds',d:'Hello,\nI paid twice.\nThanks',st:'open',p:null,c:'email',cl:false,r:'c1',e:'lee@lead.example',n:'Lee Lead',as:null,t:'55',g:'billing, vip',ra:null,sla:'missed',ai:true,at:'2025-12-01T09:00:00.000Z',f:null});
 const b=r.rows[1];assert.deepEqual([b.closed,b.assignee_id,b.first_reply_minutes,b.resolution_minutes,b.reopens,b.rating,b.rating_remark,b.first_replied_at,b.closed_at],[true,'9',1.5,120,1,2,'Slow','2025-12-01T09:01:30.000Z','2025-12-01T11:00:00.000Z']);
 x=ic({settings:{host:'api.au.intercom.io'},json:async()=>({type:'list',data:[{type:'contact',id:'c1',external_id:'u-1',role:'lead',email:'lee@lead.example',phone:'+15550155',name:'Lee Lead',created_at:1750000000,signed_up_at:null,last_seen_at:1764583000,location:{country:'Australia',region:'NSW',city:'Sydney'},companies:{total_count:2},unsubscribed_from_emails:true,has_hard_bounced:false}],pages:{type:'pages',page:1,per_page:150,total_pages:1}})});
 r=await run('intercom','contacts',{},x);assert.ok(x.calls[0].url.startsWith('https://api.au.intercom.io/contacts?'));assert.deepEqual([r.rows[0].role,r.rows[0].name,r.rows[0].city,r.rows[0].country,r.rows[0].companies,r.rows[0].unsubscribed,r.rows[0].signed_up_at,r.rows[0].since,r.rows[0].last_seen_at],['lead','Lee Lead','Sydney','Australia',2,true,null,'2025-06-15T15:06:40.000Z','2025-12-01T09:56:40.000Z']);
 await assert.rejects(run('intercom','contacts',{},ic({json:async()=>{throw refusal(401);}})),/did not accept the token/);await assert.rejects(run('intercom','contacts',{},ic({settings:{host:'evil.example'}})),/where the workspace is kept/);
 await assert.rejects(run('intercom','contacts',{},exitsOf({keyName:'INTERCOM_ACCESS_TOKEN',settings:{host:'api'}})),/user's own token/);
});

test('typeform: the token goes as Bearer to where the account is kept; each answer stands beside its question\'s words; older answers are asked by time, none twice',async()=>{
 const {LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='typeform')),[]);
 const tf=o=>exitsOf({key:'tfp-made-up-123456',keyName:'TYPEFORM_ACCESS_TOKEN',settings:{host:'api'},...o});
 const FORM={id:'u6nXL7',title:'Sign-up',fields:[{id:'f1',ref:'r-email',title:'Your email?',type:'email'},{id:'f2',ref:'r-plan',title:'Which plan?',type:'multiple_choice'},{id:'f3',title:'About you',type:'group',properties:{fields:[{id:'f4',ref:'r-team',title:'Team size?',type:'number'},{id:'f5',ref:'r-news',title:'Newsletter?',type:'yes_no'}]}},{id:'f6',ref:'r-tools',title:'Tools you use?',type:'multiple_choice'}]};
 const resp=(i,at,more)=>({landing_id:'tok'+i,token:'tok'+i,landed_at:at,submitted_at:at,metadata:{user_agent:'x',platform:'mobile',referer:'https://acme.example/pricing',network_id:'n',browser:'default'},hidden:{utm:'spring',empty:''},calculated:{score:7},
  answers:[{field:{id:'f1',type:'email',ref:'r-email'},type:'email',email:'pat'+i+'@lead.example'},{field:{id:'f2',type:'multiple_choice',ref:'r-plan'},type:'choice',choice:{label:'Pro'}},{field:{id:'f4',type:'number',ref:'r-team'},type:'number',number:12},{field:{id:'f5',type:'yes_no',ref:'r-news'},type:'boolean',boolean:false},{field:{id:'f6',type:'multiple_choice',ref:'r-tools'},type:'choices',choices:{labels:['Slack','Notion']}},{field:{id:'gone',type:'short_text',ref:'r-old'},type:'text',text:'kept'}],...more});
 let x=tf({json:async url=>{const u=new URL(url);
  if(u.pathname==='/forms')return {total_items:1,page_count:1,items:[{id:'u6nXL7',title:'Sign-up',created_at:'2026-10-01T00:00:00+00:00',last_updated_at:'2026-12-01T00:00:00+00:00',settings:{is_public:true},_links:{display:'https://acme.typeform.com/to/u6nXL7'}}]};
  if(u.pathname==='/forms/u6nXL7')return FORM;
  if(u.pathname==='/forms/u6nXL7/responses')return u.searchParams.get('until')?{total_items:101,items:[resp(99,'2026-12-01T09:00:00Z',{}),resp(100,'2026-11-30T09:00:00Z',{answers:null,calculated:{},hidden:{}})]}:{total_items:101,items:Array.from({length:100},(_,i)=>resp(i,'2026-12-02T0'+(i<50?9:8)+':00:00Z',i===99?{submitted_at:'2026-12-01T09:00:00Z'}:{}))};
  throw new Error('no answer for '+url);}});
 let r=await run('typeform','responses',{since:'2026-11-01',count:500},x);
 assert.deepEqual(x.calls.map(c=>new URL(c.url).pathname),['/forms','/forms/u6nXL7','/forms/u6nXL7/responses','/forms/u6nXL7/responses']);assert.ok(x.calls.every(c=>c.url.startsWith('https://api.typeform.com/')&&c.o.headers.Authorization==='Bearer tfp-made-up-123456'&&c.o.noCache===true&&!c.url.includes('made-up')));
 assert.deepEqual([q(x.calls[2].url).get('page_size'),q(x.calls[2].url).get('since'),q(x.calls[2].url).get('until'),q(x.calls[3].url).get('until')],['100','2026-11-01',null,'2026-12-01T09:00:00']);assert.equal(r.rows.length,101);
 const a=r.rows[0];assert.deepEqual({n:a.name,f:a.form,e:a.email,an:a.answers,c:a.answered,s:a.score,h:a.hidden,p:a.platform,ref:a.referrer,at:a.submitted_at},{n:'pat0@lead.example · Sign-up',f:'Sign-up',e:'pat0@lead.example',an:'Your email?: pat0@lead.example\nWhich plan?: Pro\nTeam size?: 12\nNewsletter?: no\nTools you use?: Slack, Notion\nr-old: kept',c:6,s:7,h:'utm: spring',p:'mobile',ref:'https://acme.example/pricing',at:'2026-12-02T09:00:00Z'});
 const z=r.rows[100];assert.deepEqual([z.id,z.name,z.answers,z.answered,z.score,z.hidden],['tok100','Response · Sign-up',null,0,null,null]);
 x=tf({settings:{host:'api.eu'},json:async()=>({total_items:1,page_count:1,items:[{id:'u6nXL7',title:'Sign-up',settings:{is_public:false},_links:{display:'https://acme.typeform.com/to/u6nXL7'}}]})});r=await run('typeform','forms',{search:'sign'},x);assert.ok(x.calls[0].url.startsWith('https://api.eu.typeform.com/forms?'));assert.equal(q(x.calls[0].url).get('search'),'sign');assert.deepEqual([r.rows[0].title,r.rows[0].public,r.rows[0].url],['Sign-up',false,'https://acme.typeform.com/to/u6nXL7']);
 await assert.rejects(run('typeform','forms',{},tf({json:async()=>{throw refusal(403);}})),/did not accept the token/);await assert.rejects(run('typeform','forms',{},tf({settings:{host:'api.typeform.eu'}})),/where the account is kept/);
 await assert.rejects(run('typeform','forms',{},exitsOf({keyName:'TYPEFORM_ACCESS_TOKEN',settings:{host:'api'}})),/user's own token/);
});

test('linear: one question as a body, the key in Authorization as it is; states become three words; pages follow endCursor; errors in an answer of HTTP 200 are told',async()=>{
 const {LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='linear')),[]);
 const li=o=>exitsOf({key:'lin_api_madeup0123456789',keyName:'LINEAR_API_KEY',...o});
 const issue=(n,more)=>({id:'uuid-'+n,identifier:'ENG-'+n,number:n,title:'Issue '+n,priority:0,priorityLabel:'No priority',estimate:null,url:'https://linear.app/acme/issue/ENG-'+n,createdAt:'2026-12-01T09:00:00.000Z',updatedAt:'2026-12-02T09:00:00.000Z',startedAt:null,completedAt:null,canceledAt:null,archivedAt:null,dueDate:null,state:{name:'Todo',type:'unstarted'},team:{key:'ENG',name:'Engineering'},project:null,assignee:null,creator:{name:'ben',displayName:'Ben'},parent:null,cycle:null,labels:{nodes:[]},...more});
 let x=li({post:async(url,body)=>/after: "cur-2"/.test(body.query)?{data:{issues:{nodes:[issue(3,{state:{name:'Won\'t do',type:'canceled'},canceledAt:'2026-12-03T09:00:00.000Z',parent:{identifier:'ENG-1'}})],pageInfo:{hasNextPage:false,endCursor:null}}}}
   :{data:{issues:{nodes:[issue(1,{priority:1,priorityLabel:'Urgent',state:{name:'In Review',type:'started'},startedAt:'2026-12-02T09:00:00.000Z',assignee:{name:'ana',displayName:'Ana',email:'ana@acme.example'},project:{name:'Exports'},cycle:{number:12,name:null},labels:{nodes:[{name:'bug'},{name:'export'}]},estimate:3,dueDate:'2026-12-10'}),issue(2,{})],pageInfo:{hasNextPage:true,endCursor:'cur-2'}}}}});
 let r=await run('linear','issues',{since:'2026-12-01',archived:true,count:300},x);assert.equal(x.calls.length,2);
 assert.ok(x.calls.every(c=>c.how==='post'&&c.url==='https://api.linear.app/graphql'&&c.o.headers.Authorization==='lin_api_madeup0123456789'&&Object.keys(c.body).join()==='query'));
 assert.match(x.calls[0].body.query,/^query \{ issues\(first: 100, orderBy: updatedAt, filter: \{ updatedAt: \{ gte: "2026-12-01T00:00:00Z" \} \}, includeArchived: true\) \{ nodes \{ id identifier /);assert.match(x.calls[1].body.query,/issues\(first: 100, orderBy: updatedAt, after: "cur-2", filter/);assert.match(x.calls[0].body.query,/labels\(first: 10\) \{ nodes \{ name \} \}/);
 assert.deepEqual(r.rows.map(i=>[i.id,i.state,i.state_category,i.priority,i.resolution,i.assignee,i.project,i.cycle,i.labels,i.parent,i.ended_at]),[['ENG-1','In Review','In Progress','Urgent',null,'Ana','Exports','Cycle 12','bug, export',null,null],['ENG-2','Todo','To Do',null,null,null,null,null,null,null,null],['ENG-3','Won\'t do','Done',null,'Canceled',null,null,null,null,'ENG-1','2026-12-03T09:00:00.000Z']]);
 assert.deepEqual([r.rows[0].team,r.rows[0].team_name,r.rows[0].estimate,r.rows[0].due,r.rows[0].creator,r.rows[0].url],['ENG','Engineering',3,'2026-12-10','Ben','https://linear.app/acme/issue/ENG-1']);
 await assert.rejects(run('linear','issues',{},li({post:async()=>({errors:[{message:'Authentication required, not authenticated',extensions:{code:'AUTHENTICATION_ERROR'}}]})})),/did not accept the key/);
 await assert.rejects(run('linear','issues',{},li({post:async()=>({errors:[{message:'Cannot query field "x" on type "Issue".',extensions:{code:'GRAPHQL_VALIDATION_FAILED'}}]})})),/answered with an error: Cannot query field/);
 await assert.rejects(run('linear','issues',{},li({post:async()=>{throw refusal(429);}})),/too much for now/);await assert.rejects(run('linear','issues',{},exitsOf({keyName:'LINEAR_API_KEY'})),/user's own key/);
});

test('clickup: the token goes in Authorization as it is; tasks are read Workspace by Workspace, page by page from 0, closed ones too; days in milliseconds become moments',async()=>{
 const {LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='clickup')),[]);
 const cu=o=>exitsOf({key:'pk_madeup_0123456789ABCDEF',keyName:'CLICKUP_API_TOKEN',...o});
 const task=(id,more)=>({id,custom_id:null,name:'Task '+id,status:{status:'to do',type:'open'},date_created:'1764579600000',date_updated:'1764838800000',date_closed:null,date_done:null,archived:false,creator:{id:1,username:'Ben'},assignees:[],tags:[],parent:null,priority:null,due_date:null,start_date:null,points:null,time_estimate:null,list:{id:'L1',name:'Launch'},folder:{id:'F0',name:'hidden',hidden:true},space:{id:'S1'},url:'https://app.clickup.com/t/'+id,...more});
 const answer=async url=>{const u=new URL(url),p=u.pathname.replace('/api/v2/','');
  if(p==='team')return {teams:[{id:'9001',name:'Acme',members:[{user:{id:1}},{user:{id:2}}]},{id:'9002',name:'Side',members:[]}]};
  if(p==='team/9001/task')return u.searchParams.get('page')==='0'?{tasks:Array.from({length:100},(_,i)=>task('a'+i,i?{}:{status:{status:'shipped',type:'closed'},date_closed:'1764925200000',assignees:[{username:'Ana'},{username:'Chen'}],tags:[{name:'launch'},{name:'q4'}],priority:{id:'1',priority:'urgent'},due_date:'1765357200000',time_estimate:'7200000',time_spent:5400000,points:5,folder:{id:'F1',name:'Marketing',hidden:false},parent:'zz9',custom_id:'MK-1'}))}:{tasks:[task('b1',{status:{status:'in review',type:'custom'}})]};
  if(p==='team/9002/task')return {tasks:[task('c1',{})],last_page:true};
  throw new Error('the stand-in has no answer for '+url);};
 let x=cu({json:answer});let r=await run('clickup','tasks',{since:'2026-12-01',count:300},x);assert.equal(r.rows.length,102);
 assert.deepEqual(x.calls.map(c=>new URL(c.url).pathname.replace('/api/v2/','')+'#'+(q(c.url).get('page')||'')),['team#','team/9001/task#0','team/9001/task#1','team/9002/task#0']);
 assert.ok(x.calls.every(c=>c.url.startsWith('https://api.clickup.com/api/v2/')&&c.o.headers.Authorization==='pk_madeup_0123456789ABCDEF'&&c.o.noCache===true&&!c.url.includes('madeup')));
 assert.deepEqual([...q(x.calls[1].url)].sort().map(e=>e.join('=')),['date_updated_gt=1796083200000','include_closed=true','order_by=updated','page=0','subtasks=true']);
 const t=r.rows[0];assert.deepEqual([t.id,t.custom_id,t.status,t.status_category,t.priority,t.list,t.folder,t.workspace,t.assignee,t.creator,t.tags,t.parent,t.points,t.estimate_hours,t.spent_hours],['a0','MK-1','shipped','Done','urgent','Launch','Marketing','Acme','Ana, Chen','Ben','launch, q4','zz9',5,2,1.5]);
 assert.deepEqual([t.created_at,t.closed_at,t.ended_at,t.due,t.start],['2025-12-01T09:00:00.000Z','2025-12-05T09:00:00.000Z','2025-12-05T09:00:00.000Z','2025-12-10T09:00:00.000Z',null]);
 assert.deepEqual([r.rows[1].folder,r.rows[1].status_category,r.rows[1].priority,r.rows[100].status_category,r.rows[101].workspace],[null,'To Do',null,'In Progress','Side']);
 x=cu({json:answer,settings:{workspace:'9002'}});r=await run('clickup','tasks',{open:true},x);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('include_closed'),null);assert.equal(r.rows.length,1);
 r=await run('clickup','workspaces',{},cu({json:answer}));assert.deepEqual(r.rows,[{id:'9001',name:'Acme',members:2},{id:'9002',name:'Side',members:0}]);
 await assert.rejects(run('clickup','workspaces',{},cu({json:async()=>{throw refusal(401);}})),/did not accept the token/);await assert.rejects(run('clickup','tasks',{workspace:'9001'},cu({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run('clickup','tasks',{},cu({json:answer,settings:{workspace:'acme'}})),/digits alone/);await assert.rejects(run('clickup','workspaces',{},exitsOf({keyName:'CLICKUP_API_TOKEN'})),/user's own key/);
});

test('github: the token goes as Bearer with the version said; issues and pull requests come from one list, repository by repository, page by page; why each was closed is told',async()=>{
 const {LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='github_account')),[]);
 const gh=o=>exitsOf({key:'github_pat_madeup0123456789',keyName:'GITHUB_ACCOUNT_TOKEN',...o});
 const issue=(n,more)=>({number:n,title:'Thing '+n,state:'open',state_reason:null,user:{login:'ben'},assignees:[],labels:[],milestone:null,comments:0,created_at:'2026-12-01T09:00:00Z',updated_at:'2026-12-02T09:00:00Z',closed_at:null,html_url:'https://github.com/acme/site/issues/'+n,...more});
 const answer=async url=>{const u=new URL(url),p=u.pathname.slice(1),page=u.searchParams.get('page');
  if(p==='user/repos')return [{full_name:'acme/site',name:'site',owner:{login:'acme'},private:true,archived:false,fork:false,description:'The site',language:'TypeScript',stargazers_count:4,open_issues_count:2,default_branch:'main',created_at:'2025-01-01T00:00:00Z',updated_at:'2026-12-02T00:00:00Z',pushed_at:'2026-12-02T00:00:00Z',html_url:'https://github.com/acme/site',has_issues:true},
   {full_name:'acme/old',name:'old',owner:{login:'acme'},archived:true,has_issues:true},{full_name:'acme/docs',name:'docs',owner:{login:'acme'},archived:false,has_issues:true}];
  if(p==='repos/acme/site/issues')return page==='1'?Array.from({length:100},(_,i)=>issue(i+1,i===0?{assignees:[{login:'ana'},{login:'chen'}],labels:[{name:'bug'},'ui'],milestone:{title:'v2'},comments:3,type:{name:'Bug'}}:i===1?{state:'closed',state_reason:'not_planned',closed_at:'2026-12-03T09:00:00Z'}:i===2?{pull_request:{merged_at:null},draft:true}:{})):[issue(101,{state:'closed',pull_request:{merged_at:'2026-12-05T10:00:00Z'},closed_at:'2026-12-05T10:00:00Z'}),issue(102,{state:'closed',pull_request:{merged_at:null},closed_at:'2026-12-06T10:00:00Z'})];
  if(p==='repos/acme/docs/issues')return [issue(1,{pull_request:{merged_at:null},draft:false})];
  throw new Error('the stand-in has no answer for '+url);};
 let x=gh({json:answer});let r=await run('github_account','issues',{since:'2026-12-01',count:400},x);assert.equal(r.rows.length,103);assert.match(r.note,/Of the 2 repositories pushed to last/);
 assert.deepEqual(x.calls.map(c=>new URL(c.url).pathname.slice(1)+'#'+q(c.url).get('page')),['user/repos#1','repos/acme/site/issues#1','repos/acme/site/issues#2','repos/acme/docs/issues#1']);
 assert.ok(x.calls.every(c=>c.url.startsWith('https://api.github.com/')&&c.o.headers.Authorization==='Bearer github_pat_madeup0123456789'&&c.o.headers.Accept==='application/vnd.github+json'&&c.o.headers['X-GitHub-Api-Version']==='2022-11-28'&&c.o.noCache===true&&!c.url.includes('madeup')));
 assert.deepEqual([...q(x.calls[1].url)].sort().map(e=>e.join('=')),['direction=desc','page=1','per_page=100','since=2026-12-01T00:00:00Z','sort=updated','state=all']);
 const by=Object.fromEntries(r.rows.map(i=>[i.id,i]));
 assert.deepEqual([by['acme/site#1'].kind,by['acme/site#1'].state_category,by['acme/site#1'].assignee,by['acme/site#1'].labels,by['acme/site#1'].milestone,by['acme/site#1'].comments,by['acme/site#1'].resolution],['Bug','In Progress','ana, chen','bug, ui','v2',3,null]);
 assert.deepEqual([by['acme/site#2'].kind,by['acme/site#2'].state_category,by['acme/site#2'].resolution,by['acme/site#4'].state_category],['Issue','Done','Not planned','To Do']);
 assert.deepEqual([by['acme/site#3'].kind,by['acme/site#3'].state_category,by['acme/site#3'].draft,by['acme/docs#1'].state_category],['Pull request','To Do',true,'In Progress']);
 assert.deepEqual([by['acme/site#101'].resolution,by['acme/site#101'].merged_at,by['acme/site#102'].resolution,by['acme/site#102'].state_category],['Merged','2026-12-05T10:00:00Z','Closed without merging','Done']);
 x=gh({json:answer,settings:{repository:'acme/docs'}});r=await run('github_account','issues',{open:true,kind:'issue'},x);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('state'),'open');assert.equal(r.rows.length,0);assert.equal(r.note,undefined);
 r=await run('github_account','issues',{repository:'acme/site',kind:'pull request'},gh({json:answer}));assert.deepEqual(r.rows.map(i=>i.number),[3,101,102]);
 r=await run('github_account','repositories',{},gh({json:answer}));assert.deepEqual([r.rows.length,r.rows[0].id,r.rows[0].private,r.rows[0].language,r.rows[0].stars,r.rows[0].open_issues,r.rows[1].archived],[3,'acme/site',true,'TypeScript',4,2,true]);
 await assert.rejects(run('github_account','repositories',{},gh({json:async()=>{throw refusal(401);}})),/did not accept the token/);await assert.rejects(run('github_account','issues',{repository:'acme/site'},gh({json:async()=>{throw refusal(403);}})),/Issues, Pull requests and Metadata/);
 await assert.rejects(run('github_account','issues',{repository:'acme/gone'},gh({json:async()=>{throw refusal(404);}})),/no the repository acme\/gone|has no/);await assert.rejects(run('github_account','issues',{},gh({json:answer,settings:{repository:'site'}})),/owner\/name/);await assert.rejects(run('github_account','repositories',{},exitsOf({keyName:'GITHUB_ACCOUNT_TOKEN'})),/user's own key/);
});
