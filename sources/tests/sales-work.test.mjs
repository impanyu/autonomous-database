import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Close, Copper, Lever, Mailgun, Aircall and Wrike, asked per user: a business's own leads, deals, candidates,
// sending domains, phone calls and tasks as plain rows. No account is ever asked here: each operation runs against
// a stand-in for what the platform hands a source's code, answering in the shapes the publishers document, second
// page and refusals included. All keys and ids below are made up, and put together as the test runs.
const {at}=scratch('sales-work-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{throughDoor}=await at('sources/door'),{specProblems}=await at('sources/spec');
const [{close},{closeSpec},{copper},{copperSpec},{lever},{leverSpec},{mailgun},{mailgunSpec},{aircall},{aircallSpec},{wrike},{wrikeSpec}]=await Promise.all(['close','copper','lever','mailgun','aircall','wrike'].flatMap(n=>[at('sources/providers/'+n),at('sources/specs/'+n)]));
const exitsOf=({key,keyName,settings={},json,post})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},
  post:async(url,body,o)=>{calls.push({how:'post',url,body,o});return (post||no('post'))(url,body,o,calls.length);},text:no('text'),download:no('download')}};};
// As the library's index runs an operation: the parameters checked against the tool's own, then its code with the exits, through the door.
const run=async(provider,operation,params,x)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return throughDoor({text:x.http.text,post:x.http.post,download:x.http.download},()=>tool.run(parseToolArgs(provider.id,tool,params),{http:{json:x.http.json},env:x.env,settings:x.settings||{}}));};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const path=url=>new URL(url).pathname;
const basic=text=>'Basic '+Buffer.from(text,'utf8').toString('base64');
const described=(provider,spec,operation,rows)=>{assert.ok(rows.length,operation+' gave rows');
 for(const r of rows)assert.deepEqual(Object.keys(r).sort(),spec.operations[operation].returns.fields.map(f=>f.name).sort(),operation+': the fields returned are those described');};
const plain=rows=>{for(const r of rows)for(const [k,v] of Object.entries(r)){assert.match(k,/^[a-z][a-z0-9_]*$/);assert.ok(v===null||['string','number','boolean'].includes(typeof v),k+' is a plain value');}};
const sameShape=(provider,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(spec.id,provider.id);assert.equal(spec.access.perUser,true);assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools){const o=spec.operations[t.name];assert.deepEqual(Object.keys(t.args).sort(),Object.keys(o.params).sort(),t.name+': the parameters taken are the parameters described');
  assert.deepEqual(Object.keys(t.args).filter(k=>!t.args[k].optional).sort(),Object.keys(o.params).filter(k=>o.params[k].required).sort(),t.name+': the parameters required are those said to be');}
 for(const [name,o] of Object.entries(spec.operations))for(const e of o.examples)parseToolArgs(provider.id,provider.tools.find(t=>t.name===name),e.args);
 parseToolArgs(provider.id,provider.tools.find(t=>t.name===spec.check.operation),spec.check.args);};
const made=(lead,part)=>lead+part.repeat(4);                    // a made-up key, put together here

test('close: the key goes as the name of Basic; lists come 100 at a time by _skip while has_more; an opportunity\'s cents become whole units',async()=>{
 sameShape(close,closeSpec);assert.equal(closeSpec.access.keyEnv,'CLOSE_API_KEY');
 const KEY=made('clo_','ab12'),cl=o=>exitsOf({key:KEY,keyName:'CLOSE_API_KEY',...o});
 const opp=(n,more)=>({annualized_expected_value:30000,annualized_value:60000,attachments:[],confidence:50,contact_id:null,contact_name:null,date_created:'2026-12-01T00:54:51.337000+00:00',date_lost:null,date_updated:'2026-12-02T00:54:51.337000+00:00',date_won:'2026-12-31',expected_value:2500,id:'oppo_'+n,lead_id:'lead_1',lead_name:'Wayne Enterprises',
  note:'Monthly maintenance',organization_id:'orga_1',pipeline_id:'pipe_1',pipeline_name:'Sales',status_display_name:'Active',status_id:'stat_1',status_label:'Active',status_type:'active',user_id:'user_1',user_name:'John Doe',value:5000,value_currency:'USD',value_formatted:'$50 monthly',value_period:'monthly',...more});
 let x=cl({json:async url=>q(url).get('_skip')==='0'?{data:Array.from({length:100},(_,i)=>opp(i+1)),has_more:true,total_results:101}:{data:[opp(101,{status_type:'lost',status_label:'Lost',date_won:null,date_lost:'2026-12-03T10:00:00+00:00',value:null,annualized_value:null,expected_value:null,contact_name:'Bruce Wayne'})],has_more:false,total_results:101}});
 let r=await run(close,'opportunities',{status:'active',since:'2026-11-01',until:'2026-12-31T00:00:00Z',updated_since:'2026-12-01'},x);assert.equal(r.rows.length,101);described(close,closeSpec,'opportunities',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url.split('?')[0]+'#'+q(c.url).get('_skip')),['0','100'].map(n=>'https://api.close.com/api/v1/opportunity/#'+n));
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['_limit=100','_skip=0','date_created__gte=2026-11-01','date_created__lte=2026-12-31T00:00:00Z','date_updated__gte=2026-12-01','status_type=active']);
 assert.ok(x.calls.every(c=>c.how==='json'&&c.o.headers.Authorization===basic(KEY+':')&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'oppo_1',lead_id:'lead_1',lead:'Wayne Enterprises',contact:null,status:'Active',status_kind:'active',pipeline:'Sales',value:50,currency:'USD',value_period:'monthly',annualized_value:600,expected_value:25,confidence:50,owner:'John Doe',owner_id:'user_1',note:'Monthly maintenance',
  won_on:'2026-12-31',lost_at:null,created_at:'2026-12-01T00:54:51.337000+00:00',updated_at:'2026-12-02T00:54:51.337000+00:00'});
 assert.deepEqual([r.rows[100].status_kind,r.rows[100].value,r.rows[100].won_on,r.rows[100].lost_at,r.rows[100].contact],['lost',null,null,'2026-12-03T10:00:00+00:00','Bruce Wayne']);
 // leads: only the fields read are asked for; the first address places it
 x=cl({json:async()=>({data:[{id:'lead_1',display_name:'Wayne Enterprises',name:'Wayne Enterprises',status_id:'stat_9',status_label:'Potential',description:'',url:null,html_url:'https://app.close.com/lead/lead_1/',addresses:[{city:'Gotham',state:'NJ',country:'US',label:'business'}],created_by_name:null,updated_by_name:'John Doe',
  date_created:'2026-02-01T00:54:51.333000+00:00',date_updated:'2026-02-06T20:53:01.977000+00:00'},{id:'lead_2',display_name:'',name:'Bluth Company',addresses:[]}],has_more:false,total_results:2})});
 r=await run(close,'leads',{count:2},x);described(close,closeSpec,'leads',r.rows);plain(r.rows);assert.equal(path(x.calls[0].url),'/api/v1/lead/');assert.ok(q(x.calls[0].url).get('_fields').split(',').includes('status_label')&&!q(x.calls[0].url).get('_fields').includes('contacts'));
 assert.deepEqual(r.rows[0],{id:'lead_1',name:'Wayne Enterprises',status:'Potential',status_id:'stat_9',description:null,website:null,city:'Gotham',state:'NJ',country:'US',created_by:null,updated_by:'John Doe',created_at:'2026-02-01T00:54:51.333000+00:00',updated_at:'2026-02-06T20:53:01.977000+00:00',url:'https://app.close.com/lead/lead_1/'});
 assert.deepEqual([r.rows[1].name,r.rows[1].city,r.rows[1].status],['Bluth Company',null,null]);
 // users
 x=cl({json:async()=>({data:[{date_created:'2012-08-29T00:33:22.720000+00:00',date_updated:'2013-05-08T01:57:15.204000+00:00',email:'stefan@acme.example',first_name:'Stefan',id:'user_1',image:'https://img.example/a',last_name:'Wojcik',organizations:['orga_1']}],has_more:false})});
 r=await run(close,'users',{},x);described(close,closeSpec,'users',r.rows);plain(r.rows);assert.deepEqual(r.rows,[{id:'user_1',name:'Stefan Wojcik',first_name:'Stefan',last_name:'Wojcik',email:'stefan@acme.example',created_at:'2012-08-29T00:33:22.720000+00:00',updated_at:'2013-05-08T01:57:15.204000+00:00'}]);
 // refusals, said in plain words
 await assert.rejects(run(close,'users',{},cl({json:async()=>{throw refusal(401);}})),/did not accept the key/);
 await assert.rejects(run(close,'leads',{},cl({json:async()=>{throw refusal(403);}})),/may not read leads.*scope "read"/);
 await assert.rejects(run(close,'leads',{},cl({json:async()=>{throw refusal(400);}})),/did not take the question/);
 await assert.rejects(run(close,'leads',{},cl({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(close,'leads',{},cl({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(close,'leads',{},cl({json:async()=>({error:'x'})})),/did not answer with a list of leads/);
 await assert.rejects(run(close,'leads',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(close,'opportunities',{status:'open'},cl({})),/Invalid arguments/);
 await assert.rejects(run(close,'leads',{count:35001},cl({})),/Invalid arguments/);
});

test('copper: the email and key go in X-PW headers; people, companies and opportunities are searched by a body, 200 a page until a page is not full; seconds become ISO; pipelines come a row a stage',async()=>{
 sameShape(copper,copperSpec);assert.equal(copperSpec.access.keyEnv,'COPPER_API_KEY');
 const KEY=made('cop','9f8e'),MAIL='ann@acme.example',cp=o=>exitsOf({key:MAIL+':'+KEY,keyName:'COPPER_API_KEY',...o}),B='https://api.copper.com/developer_api/v1/';
 const opp=(id,more)=>({id,name:'25 Office Chairs',assignee_id:137658,close_date:'1/16/2027',company_id:9607580,company_name:'Dunder Mifflin',customer_source_id:331242,details:'Chairs',loss_reason_id:null,pipeline_id:213214,pipeline_is_revenue:false,pipeline_stage_id:987793,pipeline_type:'opportunity',primary_contact_id:7,priority:'None',status:'Open',tags:['office','bulk'],
  interaction_count:2,monetary_unit:'USD',monetary_value:75000,win_probability:40,date_stage_changed:1764633600,date_last_contacted:null,leads_converted_from:[],date_lead_created:null,date_created:1764547200,date_modified:1764590400,custom_fields:[{custom_field_definition_id:126240,value:null}],...more});
 let x=cp({post:async(url,body)=>body.page_number===1?Array.from({length:200},(_,i)=>opp(i+1)):[opp(201,{status:'Won',tags:[],monetary_value:5000.5,monetary_unit:undefined,date_stage_changed:undefined,assignee_id:null})]});
 let r=await run(copper,'opportunities',{status:'Open',since:'2026-11-01',until:'2026-12-01T12:00:00Z',modified_since:'2026-11-15'},x);assert.equal(r.rows.length,201);described(copper,copperSpec,'opportunities',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.how+' '+c.url+'#'+c.body.page_number),['post '+B+'opportunities/search#1','post '+B+'opportunities/search#2']);
 assert.deepEqual(x.calls[0].body,{minimum_created_date:1793491200,maximum_created_date:1796126400,status_ids:[0],minimum_modified_date:1794700800,sort_by:'date_modified',sort_direction:'desc',page_number:1,page_size:200});
 assert.ok(x.calls.every(c=>c.o.headers['X-PW-AccessToken']===KEY&&c.o.headers['X-PW-Application']==='developer_api'&&c.o.headers['X-PW-UserEmail']===MAIL&&c.o.headers['Content-Type']==='application/json'&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'1',name:'25 Office Chairs',status:'Open',priority:'None',pipeline_id:'213214',stage_id:'987793',company_id:'9607580',company:'Dunder Mifflin',primary_contact_id:'7',assignee_id:'137658',monetary_value:75000,monetary_unit:'USD',win_probability:40,close_date:'1/16/2027',customer_source_id:'331242',loss_reason_id:null,tags:'office, bulk',interactions:2,
  created_at:'2025-12-01T00:00:00.000Z',updated_at:'2025-12-01T12:00:00.000Z',stage_changed_at:'2025-12-02T00:00:00.000Z',last_contacted_at:null});
 assert.deepEqual([r.rows[200].status,r.rows[200].tags,r.rows[200].monetary_value,r.rows[200].monetary_unit,r.rows[200].stage_changed_at,r.rows[200].assignee_id],['Won',null,5000.5,null,null,null]);
 // people and companies: one page that is not full ends the reading
 x=cp({post:async()=>[{id:7,name:'Jim Halpert',prefix:null,first_name:'Jim',middle_name:null,last_name:'Halpert',suffix:null,address:{street:'221 Main Street',city:'Vancouver',state:'BC',postal_code:'A1A1A1',country:'CA'},assignee_id:null,company_id:2,company_name:'Acme',contact_type_id:8,details:null,emails:[{email:'jim@acme.example',category:'work'}],
  phone_numbers:[{number:'4158546956',category:'work'}],socials:[],tags:['tag1'],title:'Business Development',websites:[],custom_fields:[],date_created:1764547200,date_modified:1764590400,date_last_contacted:1764590400,interaction_count:2,leads_converted_from:[],date_lead_created:null},{id:8,name:'No Address',address:null,emails:[],phone_numbers:[],tags:[]}]});
 r=await run(copper,'people',{},x);described(copper,copperSpec,'people',r.rows);plain(r.rows);assert.equal(x.calls.length,1);assert.deepEqual(x.calls[0].body,{sort_by:'date_modified',sort_direction:'desc',page_number:1,page_size:200});
 assert.deepEqual(r.rows[0],{id:'7',name:'Jim Halpert',first_name:'Jim',last_name:'Halpert',title:'Business Development',company_id:'2',company:'Acme',email:'jim@acme.example',phone:'4158546956',city:'Vancouver',state:'BC',country:'CA',assignee_id:null,contact_type_id:'8',tags:'tag1',interactions:2,created_at:'2025-12-01T00:00:00.000Z',updated_at:'2025-12-01T12:00:00.000Z',last_contacted_at:'2025-12-01T12:00:00.000Z'});
 assert.deepEqual([r.rows[1].city,r.rows[1].email,r.rows[1].created_at],[null,null,null]);
 x=cp({post:async()=>[{id:13358412,name:'Demo Company',address:{street:'123 Main St',city:'San Francisco',state:'CA',postal_code:'94105',country:null},assignee_id:null,contact_type_id:null,details:'This is a demo company',email_domain:'democompany.example',phone_numbers:[{number:'415-123-4567',category:'work'}],primary_contact_id:27140361,socials:[],tags:[],
  websites:[{url:'http://democompany.example',category:'work'}],custom_fields:[],interaction_count:0,date_created:1764547200,date_modified:1764590400}]});
 r=await run(copper,'companies',{since:'2026-12-01'},x);described(copper,copperSpec,'companies',r.rows);plain(r.rows);assert.equal(x.calls[0].url,B+'companies/search');assert.equal(x.calls[0].body.minimum_created_date,1796083200);
 assert.deepEqual(r.rows[0],{id:'13358412',name:'Demo Company',email_domain:'democompany.example',phone:'415-123-4567',website:'http://democompany.example',city:'San Francisco',state:'CA',country:null,assignee_id:null,primary_contact_id:'27140361',contact_type_id:null,tags:null,details:'This is a demo company',interactions:0,created_at:'2025-12-01T00:00:00.000Z',updated_at:'2025-12-01T12:00:00.000Z'});
 // pipelines are read by GET, a row a stage; users by a search
 x=cp({json:async()=>[{id:213214,name:'Sales',stages:[{id:987790,name:'Qualified',win_probability:5},{id:987791,name:'Follow-up',win_probability:10}],type:'opportunity',is_revenue:false}]});
 r=await run(copper,'pipelines',{},x);described(copper,copperSpec,'pipelines',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.how+' '+c.url),['json '+B+'pipelines']);assert.equal(x.calls[0].o.headers['X-PW-AccessToken'],KEY);assert.equal(x.calls[0].o.noCache,true);
 assert.deepEqual(r.rows[1],{pipeline_id:'213214',pipeline:'Sales',pipeline_type:'opportunity',is_revenue:false,stage_id:'987791',stage:'Follow-up',position:2,win_probability:10});
 x=cp({post:async()=>[{id:137658,name:'John Doe',email:'john@acme.example'}]});r=await run(copper,'users',{},x);described(copper,copperSpec,'users',r.rows);assert.equal(x.calls[0].url,B+'users/search');assert.deepEqual(x.calls[0].body,{page_number:1,page_size:200});assert.deepEqual(r.rows,[{id:'137658',name:'John Doe',email:'john@acme.example'}]);
 // refusals
 await assert.rejects(run(copper,'people',{},cp({post:async()=>{throw refusal(401);}})),/did not accept the email and key/);
 await assert.rejects(run(copper,'people',{},cp({post:async()=>{throw refusal(429);}})),/too fast.*180 requests a minute/);
 await assert.rejects(run(copper,'pipelines',{},cp({json:async()=>{throw refusal(403);}})),/may not read pipelines/);
 await assert.rejects(run(copper,'people',{},cp({post:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(copper,'people',{},cp({post:async()=>({error:'x'})})),/did not answer with a list of people/);
 x=exitsOf({key:'justakey',keyName:'COPPER_API_KEY'});await assert.rejects(run(copper,'people',{},x),/not "<email>:<API key>"/);assert.equal(x.calls.length,0);
 await assert.rejects(run(copper,'people',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(copper,'opportunities',{status:'open'},cp({})),/Invalid arguments/);
});

test('lever: the key goes as the name of Basic; opportunities come 100 at a time by the token of next while hasNext, stage and owner expanded; milliseconds become ISO; archiving is read in either of its two shapes',async()=>{
 sameShape(lever,leverSpec);assert.equal(leverSpec.access.keyEnv,'LEVER_API_KEY');
 const KEY=made('lev','7c6d'),lv=o=>exitsOf({key:KEY,keyName:'LEVER_API_KEY',...o}),U='250d8f03-738a-4bba-a671-8a3d73477145',ST='00922a60-7c15-422b-b086-f62000824fd7',OW='df0adaa6-172c-4cd6-8520-49b203660fe1';
 const opp=(n,more)=>({id:U.slice(0,-3)+String(n).padStart(3,'0'),name:'Shane Smith',headline:'Brickly LLC, Vandelay Industries',contact:'7f23e772-f2cb-4ebb-b33f-54b872999992',emails:['shane@candidate.example'],phones:[{value:'(123) 456-7891'}],confidentiality:'non-confidential',location:'Oakland',links:[],createdAt:1764547200000,updatedAt:1764590400000,lastInteractionAt:1764633600000,
  lastAdvancedAt:1764633600000,snoozedUntil:null,archivedAt:null,archiveReason:null,stage:{id:ST,text:'New applicant'},owner:{id:OW,name:'Chandler Bing',email:'chandler@acme.example'},tags:['Full-time','Support'],sources:['linkedin'],origin:'sourced',sourcedBy:OW,applications:['cdb4ff13-f7aa-49b0-b6ec-eb4617009cfa'],resume:null,followers:[OW],
  urls:{list:'https://hire.lever.co/candidates',show:'https://hire.lever.co/candidates/'+U},isAnonymized:false,...more});
 let x=lv({json:async url=>q(url).get('offset')?{data:[opp(101,{stage:ST,owner:OW,archived:{archivedAt:1764720000000,reason:'63dd55b2-a99f-4e7b-985f-22c7bf80ab42'},archivedAt:undefined,archiveReason:undefined,emails:[],tags:[],sources:[],applications:[]}),opp(102,{archivedAt:1764720000000,archiveReason:'r-1',stage:null,owner:null})],hasNext:false}
  :{data:Array.from({length:100},(_,i)=>opp(i+1)),next:'0.1414895548650.a6070140',hasNext:true}});
 let r=await run(lever,'opportunities',{archived:false,origin:'sourced',stage:ST,posting:'f2f01e16-27f8-4711-a728-7d49499795a0',tag:'Support',since:'2026-11-01',until:'2026-12-01T12:00:00Z',updated_since:'2026-11-15'},x);assert.equal(r.rows.length,102);described(lever,leverSpec,'opportunities',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url.split('?')[0]+'#'+q(c.url).get('offset')),[null,'0.1414895548650.a6070140'].map(n=>'https://api.lever.co/v1/opportunities#'+n));
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['archived=false','created_at_end=1796126400000','created_at_start=1793491200000','expand=owner','expand=stage','limit=100','origin=sourced','posting_id=f2f01e16-27f8-4711-a728-7d49499795a0','stage_id='+ST,'tag=Support','updated_at_start=1794700800000']);
 assert.ok(x.calls.every(c=>c.o.headers.Authorization===basic(KEY+':')&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:U.slice(0,-3)+'001',name:'Shane Smith',headline:'Brickly LLC, Vandelay Industries',location:'Oakland',email:'shane@candidate.example',contact_id:'7f23e772-f2cb-4ebb-b33f-54b872999992',origin:'sourced',sources:'linkedin',tags:'Full-time, Support',stage:'New applicant',stage_id:ST,owner:'Chandler Bing',owner_id:OW,applications:1,
  archived_at:null,archive_reason_id:null,created_at:'2025-12-01T00:00:00.000Z',updated_at:'2025-12-01T12:00:00.000Z',last_interaction_at:'2025-12-02T00:00:00.000Z',last_advanced_at:'2025-12-02T00:00:00.000Z',snoozed_until:null,url:'https://hire.lever.co/candidates/'+U});
 // not expanded: the ids alone; archived as an object, and as two fields beside the rest
 assert.deepEqual([r.rows[100].stage,r.rows[100].stage_id,r.rows[100].owner,r.rows[100].owner_id,r.rows[100].archived_at,r.rows[100].archive_reason_id,r.rows[100].email,r.rows[100].tags,r.rows[100].applications],[null,ST,null,OW,'2025-12-03T00:00:00.000Z','63dd55b2-a99f-4e7b-985f-22c7bf80ab42',null,null,0]);
 assert.deepEqual([r.rows[101].archived_at,r.rows[101].archive_reason_id,r.rows[101].stage_id,r.rows[101].owner_id],['2025-12-03T00:00:00.000Z','r-1',null,null]);
 // postings
 x=lv({json:async()=>({data:[{id:'f2f01e16-27f8-4711-a728-7d49499795a0',text:'Infrastructure Engineer',createdAt:1764547200000,updatedAt:1764590400000,user:OW,owner:{id:OW,name:'Chandler Bing'},hiringManager:OW,confidentiality:'non-confidential',categories:{team:'Platform',department:'Engineering',location:'San Francisco',allLocations:['San Francisco'],commitment:'Full-time',level:'Senior'},
  content:{description:'The Infrastructure Engineer will…'},country:'US',tags:[],state:'published',distributionChannels:['internal','public'],reqCode:'7381912',requisitionCodes:['7381912'],salaryRange:{max:60000,min:40000,currency:'USD',interval:'per-year-salary'},urls:{list:'https://jobs.lever.co/example',show:'https://jobs.lever.co/example/f2f01e16',apply:'https://jobs.lever.co/example/f2f01e16/apply'},workplaceType:'remote'}],hasNext:false})});
 r=await run(lever,'postings',{state:'published',team:'Platform',department:'Engineering',location:'San Francisco'},x);described(lever,leverSpec,'postings',r.rows);plain(r.rows);
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['department=Engineering','expand=hiringManager','expand=owner','limit=100','location=San Francisco','state=published','team=Platform']);
 assert.deepEqual(r.rows[0],{id:'f2f01e16-27f8-4711-a728-7d49499795a0',title:'Infrastructure Engineer',state:'published',team:'Platform',department:'Engineering',location:'San Francisco',commitment:'Full-time',workplace_type:'remote',country:'US',req_code:'7381912',owner:'Chandler Bing',owner_id:OW,hiring_manager:null,hiring_manager_id:OW,tags:null,channels:'internal, public',
  salary_min:40000,salary_max:60000,salary_currency:'USD',salary_interval:'per-year-salary',created_at:'2025-12-01T00:00:00.000Z',updated_at:'2025-12-01T12:00:00.000Z',url:'https://jobs.lever.co/example/f2f01e16'});
 // users
 x=lv({json:async()=>({data:[{id:OW,name:'Chandler Bing',username:'chandler',email:'chandler@acme.example',createdAt:1764547200000,deactivatedAt:null,externalDirectoryId:'2277399',accessRole:'super admin',photo:null,linkedContactIds:null,jobTitle:'IT procurements manager',managerId:'1da88e6b-c49f-4945-a9fc-c1ce2d36c031'}],hasNext:false})});
 r=await run(lever,'users',{include_deactivated:true},x);described(lever,leverSpec,'users',r.rows);plain(r.rows);assert.equal(q(x.calls[0].url).get('includeDeactivated'),'true');
 assert.deepEqual(r.rows,[{id:OW,name:'Chandler Bing',username:'chandler',email:'chandler@acme.example',access_role:'super admin',job_title:'IT procurements manager',manager_id:'1da88e6b-c49f-4945-a9fc-c1ce2d36c031',created_at:'2025-12-01T00:00:00.000Z',deactivated_at:null}]);
 // a count stops the reading; refusals
 x=lv({json:async()=>({data:Array.from({length:100},(_,i)=>opp(i)),next:'t',hasNext:true})});r=await run(lever,'opportunities',{count:100},x);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('archived'),null);
 await assert.rejects(run(lever,'users',{},lv({json:async()=>{throw refusal(401);}})),/did not accept the key/);
 await assert.rejects(run(lever,'opportunities',{},lv({json:async()=>{throw refusal(403);}})),/may not read opportunities/);
 await assert.rejects(run(lever,'opportunities',{},lv({json:async()=>{throw refusal(429);}})),/too fast.*10 requests a second/);
 await assert.rejects(run(lever,'opportunities',{},lv({json:async()=>{throw refusal(503);}})),e=>e instanceof PublicHttpError&&e.status===503);
 await assert.rejects(run(lever,'postings',{},lv({json:async()=>({code:'x'})})),/did not answer with a list of postings/);
 await assert.rejects(run(lever,'users',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(lever,'opportunities',{origin:'walk-in'},lv({})),/Invalid arguments/);
 await assert.rejects(run(lever,'opportunities',{stage:'new applicant'},lv({})),/Invalid arguments/);
});

test('mailgun: the key goes as the password of Basic with the name "api", to the region of the connection; domains come by skip, a domain\'s suppressions by paging.next until a page comes empty, and only at Mailgun\'s own address',async()=>{
 sameShape(mailgun,mailgunSpec);assert.equal(mailgunSpec.access.keyEnv,'MAILGUN_API_KEY');assert.deepEqual(mailgunSpec.access.settings,['region?']);
 const KEY=made('mg','5a4b'),mg=o=>exitsOf({key:KEY,keyName:'MAILGUN_API_KEY',...o});
 const dom=(i,more)=>({created_at:'Thu, 11 Dec 2025 01:49:40 UTC',id:'d'+i,name:'mg'+i+'.acme.example',state:'active',type:'custom',web_prefix:'email',spam_action:'disabled',wildcard:false,require_tls:true,is_disabled:false,smtp_login:'postmaster@mg'+i+'.acme.example',smtp_password:'not-to-be-read',...more});
 let x=mg({json:async url=>({total_count:101,items:q(url).get('skip')==='0'?Array.from({length:100},(_,i)=>dom(i+1)):[dom(101,{state:'unverified',type:'sandbox',created_at:'sometime',spam_action:undefined,wildcard:undefined})]})});
 let r=await run(mailgun,'domains',{state:'active'},x);assert.equal(r.rows.length,101);described(mailgun,mailgunSpec,'domains',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['0','100'].map(n=>'https://api.mailgun.net/v4/domains?limit=100&skip='+n+'&state=active'));
 assert.ok(x.calls.every(c=>c.o.headers.Authorization===basic('api:'+KEY)&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'d1',name:'mg1.acme.example',state:'active',kind:'custom',spam_action:'disabled',wildcard:false,require_tls:true,disabled:false,created_at:'2025-12-11T01:49:40.000Z'});
 assert.ok(!JSON.stringify(r.rows).includes('not-to-be-read'));assert.deepEqual([r.rows[100].state,r.rows[100].kind,r.rows[100].created_at,r.rows[100].spam_action],['unverified','sandbox','sometime',null]);
 // bounces: the next address is followed while it stays at the region's own address, until a page comes empty
 const next=n=>'https://api.eu.mailgun.net/v3/mg.acme.example/bounces?page=next&address=a'+n+'%40x.example&limit=1000';
 x=mg({settings:{region:'EU'},json:async(url,o,n)=>n===1?{items:[{address:'foo@bar.example',code:'550',error:'No such mailbox',created_at:'Thu, 11 Dec 2025 01:49:40 UTC'},{address:'baz@bar.example',code:550,error:'',created_at:'Fri, 12 Dec 2025 00:00:00 UTC'}],paging:{previous:'p',first:'f',next:next(1),last:'l'}}
  :n===2?{items:[{address:'last@bar.example',code:'554',error:'Rejected',created_at:'Fri, 12 Dec 2025 01:00:00 UTC'}],paging:{next:next(2)}}:{items:[],paging:{next:next(3)}}});
 r=await run(mailgun,'bounces',{domain:'MG.acme.example'},x);assert.equal(r.rows.length,3);described(mailgun,mailgunSpec,'bounces',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['https://api.eu.mailgun.net/v3/mg.acme.example/bounces?limit=1000',next(1),next(2)]);
 assert.deepEqual(r.rows[0],{domain:'mg.acme.example',address:'foo@bar.example',code:'550',error:'No such mailbox',created_at:'2025-12-11T01:49:40.000Z'});assert.deepEqual([r.rows[1].code,r.rows[1].error],['550',null]);
 x=mg({json:async()=>({items:[{address:'a@b.example',created_at:'Thu, 11 Dec 2025 01:49:40 UTC'}],paging:{next:'https://elsewhere.example/v3/mg.acme.example/complaints?page=next'}})});
 await assert.rejects(run(mailgun,'complaints',{domain:'mg.acme.example'},x),/outside its own address/);assert.equal(x.calls.length,1);
 // unsubscribes and complaints; a count stops the reading
 x=mg({json:async(url,o,n)=>n===1?{items:[{address:'alice@example.org',tags:['news','offers'],created_at:'Thu, 11 Dec 2025 01:49:40 UTC'},{address:'bob@example.org',tags:[],created_at:'Thu, 11 Dec 2025 02:00:00 UTC'}],paging:{next:'https://api.mailgun.net/v3/mg.acme.example/unsubscribes?page=next&address=bob'}}:{items:[]}});
 r=await run(mailgun,'unsubscribes',{domain:'mg.acme.example',count:2},x);described(mailgun,mailgunSpec,'unsubscribes',r.rows);plain(r.rows);assert.equal(x.calls.length,1);
 assert.deepEqual(r.rows,[{domain:'mg.acme.example',address:'alice@example.org',tags:'news, offers',created_at:'2025-12-11T01:49:40.000Z'},{domain:'mg.acme.example',address:'bob@example.org',tags:null,created_at:'2025-12-11T02:00:00.000Z'}]);
 x=mg({json:async(url,o,n)=>n===1?{items:[{address:'alice@example.org',created_at:'Thu, 11 Dec 2025 01:49:40 UTC'}],paging:{}}:{items:[]}});
 r=await run(mailgun,'complaints',{domain:'mg.acme.example'},x);described(mailgun,mailgunSpec,'complaints',r.rows);plain(r.rows);assert.equal(x.calls.length,1);assert.equal(path(x.calls[0].url),'/v3/mg.acme.example/complaints');
 // the region; refusals
 x=mg({settings:{region:'asia'}});await assert.rejects(run(mailgun,'domains',{},x),/"region" of a Mailgun connection/);assert.equal(x.calls.length,0);
 await assert.rejects(run(mailgun,'domains',{},mg({json:async()=>{throw refusal(401);}})),/did not accept the key.*sending key/);
 await assert.rejects(run(mailgun,'bounces',{domain:'mg.acme.example'},mg({json:async()=>{throw refusal(403);}})),/may not read bounces of mg\.acme\.example/);
 await assert.rejects(run(mailgun,'bounces',{domain:'mg.acme.example'},mg({json:async()=>{throw refusal(404);}})),/no bounces of mg\.acme\.example here.*region/);
 await assert.rejects(run(mailgun,'domains',{},mg({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(mailgun,'domains',{},mg({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(mailgun,'domains',{},mg({json:async()=>({message:'x'})})),/did not answer with a list of domains/);
 await assert.rejects(run(mailgun,'domains',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(mailgun,'bounces',{},mg({})),/Invalid arguments/);
 for(const domain of ['../domains','mg.acme.example/x','nodot'])await assert.rejects(run(mailgun,'bounces',{domain},mg({})),/Invalid arguments/);
});

test('aircall: the api id and token go as Basic; calls come 50 at a time while meta names a next page and never past 10,000; seconds become ISO and the time talked is worked out; users are read from v2',async()=>{
 sameShape(aircall,aircallSpec);assert.equal(aircallSpec.access.keyEnv,'AIRCALL_API_KEY');
 const ID=made('aid','1b2c'),TOKEN=made('atk','3d4e'),ac=o=>exitsOf({key:ID+':'+TOKEN,keyName:'AIRCALL_API_KEY',...o});
 const user={id:456,direct_link:'https://api.aircall.io/v1/users/456',name:'John Doe',email:'john.doe@acme.example',available:true,availability_status:'available',created_at:'2019-12-29T10:03:18.000Z',time_zone:'America/New_York',language:'en-US'};
 const number={id:1234,direct_link:'https://api.aircall.io/v1/numbers/1234',name:'French Office',digits:'+33 1 76 11 11 11',created_at:'2020-01-02T11:41:01.000Z',country:'FR',time_zone:'Europe/Paris',open:true,availability_status:'custom',is_ivr:true,live_recording_activated:true,priority:null,messages:{welcome:'https://example.com/welcome.mp3'}};
 const call=(id,more)=>({id,sid:'CA'+id,direct_link:'https://api.aircall.io/v1/calls/'+id,direction:'outbound',status:'done',missed_call_reason:null,started_at:1764547200,answered_at:1764547206,ended_at:1764547260,duration:60,voicemail:null,recording:'https://recordings.example/'+id+'.mp3',asset:null,raw_digits:'+1 800-123-4567',user,contact:null,archived:false,assigned_to:null,
  transferred_by:null,transferred_to:null,cost:'2.34',number,comments:[{id:735,content:'Call back',posted_at:1764547300}],tags:[{id:678,name:'General Inquiries',created_at:1764547300},{id:679,name:'VIP'}],teams:[],...more});
 const meta=(page,more)=>({count:50,total:51,current_page:page,per_page:50,next_page_link:more?'https://api.aircall.io/v1/calls?page='+(page+1)+'&per_page=50':null,previous_page_link:null});
 let x=ac({json:async url=>q(url).get('page')==='1'?{meta:meta(1,true),calls:Array.from({length:50},(_,i)=>call(i+1))}:{meta:meta(2,false),calls:[call(51,{direction:'inbound',missed_call_reason:'no_available_agent',answered_at:null,user:null,tags:[],comments:[],teams:[{id:1,name:'Support'}],sid:undefined})]}});
 let r=await run(aircall,'calls',{since:'2026-11-01',until:'2026-12-01T12:00:00Z'},x);assert.equal(r.rows.length,51);described(aircall,aircallSpec,'calls',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['1','2'].map(n=>'https://api.aircall.io/v1/calls?order=desc&from=1793491200&to=1796126400&per_page=50&page='+n));
 assert.ok(x.calls.every(c=>c.o.headers.Authorization===basic(ID+':'+TOKEN)&&c.o.noCache===true&&!c.url.includes(TOKEN)));
 assert.deepEqual(r.rows[0],{id:'1',direction:'outbound',status:'done',answered:true,missed_call_reason:null,started_at:'2025-12-01T00:00:00.000Z',answered_at:'2025-12-01T00:00:06.000Z',ended_at:'2025-12-01T00:01:00.000Z',duration_seconds:60,talk_seconds:54,raw_digits:'+1 800-123-4567',number:'French Office',number_digits:'+33 1 76 11 11 11',user:'John Doe',user_email:'john.doe@acme.example',
  assigned_to:null,transferred_to:null,tags:'General Inquiries, VIP',teams:null,comments:1,archived:false});
 assert.ok(!JSON.stringify(r.rows).includes('recordings.example'));
 assert.deepEqual([r.rows[50].direction,r.rows[50].answered,r.rows[50].missed_call_reason,r.rows[50].answered_at,r.rows[50].talk_seconds,r.rows[50].user,r.rows[50].teams,r.rows[50].tags],['inbound',false,'no_available_agent',null,null,null,'Support',null]);
 // never past 10,000: 200 requests, though a next page is still named
 x=ac({json:async url=>({meta:meta(Number(q(url).get('page')),true),calls:Array.from({length:50},(_,i)=>call(i))})});r=await run(aircall,'calls',{count:10000,order:'asc'},x);assert.equal(r.rows.length,10000);assert.equal(x.calls.length,200);assert.equal(q(x.calls[0].url).get('order'),'asc');assert.equal(q(x.calls[0].url).get('from'),null);
 await assert.rejects(run(aircall,'calls',{count:10001},ac({})),/Invalid arguments/);
 // users (v2) and numbers
 x=ac({json:async()=>({meta:meta(1,false),users:[{...user,substatus:'always_opened',wrap_up_time:30,extension:'001'}]})});r=await run(aircall,'users',{},x);described(aircall,aircallSpec,'users',r.rows);plain(r.rows);assert.equal(path(x.calls[0].url),'/v2/users');
 assert.deepEqual(r.rows,[{id:'456',name:'John Doe',email:'john.doe@acme.example',available:true,availability_status:'available',substatus:'always_opened',time_zone:'America/New_York',language:'en-US',extension:'001',wrap_up_seconds:30,created_at:'2019-12-29T10:03:18.000Z'}]);
 x=ac({json:async()=>({meta:meta(1,false),numbers:[number]})});r=await run(aircall,'numbers',{},x);described(aircall,aircallSpec,'numbers',r.rows);plain(r.rows);assert.equal(path(x.calls[0].url),'/v1/numbers');
 assert.deepEqual(r.rows,[{id:'1234',name:'French Office',digits:'+33 1 76 11 11 11',country:'FR',time_zone:'Europe/Paris',availability_status:'custom',recording:true,priority:null,created_at:'2020-01-02T11:41:01.000Z'}]);
 // refusals
 await assert.rejects(run(aircall,'numbers',{},ac({json:async()=>{throw refusal(401);}})),/did not accept the key.*HTTP 401/);
 await assert.rejects(run(aircall,'calls',{},ac({json:async()=>{throw refusal(403);}})),/did not accept the key of this connection for calls/);
 await assert.rejects(run(aircall,'calls',{},ac({json:async()=>{throw refusal(429);}})),/too fast.*120 requests a minute/);
 await assert.rejects(run(aircall,'calls',{},ac({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(aircall,'calls',{},ac({json:async()=>({error:'x'})})),/did not answer with a list of calls/);
 x=exitsOf({key:'justonevalue',keyName:'AIRCALL_API_KEY'});await assert.rejects(run(aircall,'numbers',{},x),/not "<api id>:<api token>"/);assert.equal(x.calls.length,0);
 await assert.rejects(run(aircall,'calls',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(aircall,'calls',{order:'newest'},ac({})),/Invalid arguments/);
});

test('wrike: a permanent token goes as bearer to the account\'s own data centre; tasks and projects come 1,000 at a time by nextPageToken, dates to filter by as JSON; another host is asked only if Wrike names it',async()=>{
 sameShape(wrike,wrikeSpec);assert.equal(wrikeSpec.access.keyEnv,'WRIKE_ACCESS_TOKEN');assert.deepEqual(wrikeSpec.access.settings,['host?']);
 const KEY=made('wrk','0a9b'),wr=o=>exitsOf({key:KEY,keyName:'WRIKE_ACCESS_TOKEN',...o});
 const task=(i,more)=>({id:'IEAAAAAQKQAAAA'+i,accountId:'IEAAAAAQ',title:'Write the brief',status:'Active',importance:'High',createdDate:'2026-11-20T09:00:00Z',updatedDate:'2026-12-01T09:00:00Z',completedDate:undefined,dates:{type:'Planned',duration:960,start:'2026-12-01T09:00:00',due:'2026-12-02T17:00:00'},scope:'WsTask',customStatusId:'IEAAAAAQJMAAAAAA',permalink:'https://www.wrike.com/open.htm?id='+i,priority:'0a1b',...more});
 let x=wr({json:async url=>q(url).get('nextPageToken')?{kind:'tasks',data:[task(1001,{status:'Completed',completedDate:'2026-12-02T10:00:00Z',dates:{type:'Backlog'},importance:'Normal'})]}:{kind:'tasks',nextPageToken:'AFNQXEYAAAAAA',responseSize:1001,data:Array.from({length:1000},(_,i)=>task(i+1))}});
 let r=await run(wrike,'tasks',{updated_since:'2026-12-01',created_since:'2026-11-01T08:00:00Z',count:5000},x);assert.equal(r.rows.length,1001);described(wrike,wrikeSpec,'tasks',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url.split('?')[0]+'#'+q(c.url).get('nextPageToken')),[null,'AFNQXEYAAAAAA'].map(n=>'https://www.wrike.com/api/v4/tasks#'+n));
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['createdDate={"start":"2026-11-01T08:00:00Z"}','pageSize=1000','updatedDate={"start":"2026-12-01T00:00:00Z"}']);
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='bearer '+KEY&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'IEAAAAAQKQAAAA1',title:'Write the brief',status:'Active',custom_status_id:'IEAAAAAQJMAAAAAA',importance:'High',schedule:'Planned',start:'2026-12-01T09:00:00',due:'2026-12-02T17:00:00',duration_minutes:960,scope:'WsTask',created_at:'2026-11-20T09:00:00Z',updated_at:'2026-12-01T09:00:00Z',completed_at:null,url:'https://www.wrike.com/open.htm?id=1'});
 assert.deepEqual([r.rows[1000].status,r.rows[1000].schedule,r.rows[1000].start,r.rows[1000].due,r.rows[1000].duration_minutes,r.rows[1000].completed_at],['Completed','Backlog',null,null,null,'2026-12-02T10:00:00Z']);
 // projects: folders with project=true, at the host of the connection
 x=wr({settings:{host:'https://app-eu.wrike.com/workspace.htm'},json:async()=>({kind:'folders',data:[{id:'IEAAAAAQI4AAAAAA',title:'Website relaunch',color:'None',childIds:['a','b'],scope:'WsFolder',project:{authorId:'KUAAAAAQ',ownerIds:['KUAAAAAQ','KUAAAAAR'],status:'Green',customStatusId:'IEAAAAAQJMAAAABB',startDate:'2026-11-01',endDate:'2027-01-31',createdDate:'2026-10-20T09:00:00Z'}}]})});
 r=await run(wrike,'projects',{},x);described(wrike,wrikeSpec,'projects',r.rows);plain(r.rows);assert.equal(x.calls[0].url,'https://app-eu.wrike.com/api/v4/folders?project=true&pageSize=1000');
 assert.deepEqual(r.rows,[{id:'IEAAAAAQI4AAAAAA',title:'Website relaunch',scope:'WsFolder',status:'Green',custom_status_id:'IEAAAAAQJMAAAABB',owner_ids:'KUAAAAAQ, KUAAAAAR',author_id:'KUAAAAAQ',start_date:'2026-11-01',end_date:'2027-01-31',created_at:'2026-10-20T09:00:00Z',completed_at:null,children:2}]);
 // contacts, not paged
 x=wr({json:async()=>({kind:'contacts',data:[{id:'KUAAAAAQ',firstName:'Ann',lastName:'Lee',type:'Person',profiles:[{accountId:'IEAAAAAQ',email:'ann@acme.example',role:'User',external:false,admin:true,owner:false,active:true}],avatarUrl:'https://img.example/a',timezone:'Europe/Paris',locale:'en',deleted:false,me:true,title:'Producer',companyName:'Acme',phone:'',location:''},
  {id:'KX7XAAAQ',firstName:'Design',lastName:'',type:'Group',profiles:[],deleted:false,memberIds:['KUAAAAAQ']}]})});
 r=await run(wrike,'contacts',{},x);described(wrike,wrikeSpec,'contacts',r.rows);plain(r.rows);assert.equal(x.calls[0].url,'https://www.wrike.com/api/v4/contacts');
 assert.deepEqual(r.rows[0],{id:'KUAAAAAQ',name:'Ann Lee',first_name:'Ann',last_name:'Lee',kind:'Person',email:'ann@acme.example',role:'User',admin:true,owner:false,active:true,external:false,title:'Producer',company:'Acme',time_zone:'Europe/Paris',deleted:false});assert.deepEqual([r.rows[1].name,r.rows[1].kind,r.rows[1].email,r.rows[1].admin],['Design','Group',null,null]);
 // the host: one Wrike does not name is not asked
 for(const host of ['wrike.example','evil.example/www.wrike.com','app-cn.wrike.com']){x=wr({settings:{host}});await assert.rejects(run(wrike,'contacts',{},x),/"host" of a Wrike connection is one of/);assert.equal(x.calls.length,0);}
 // an answer that does not move on ends the reading; refusals
 x=wr({json:async()=>({kind:'tasks',nextPageToken:'same',data:[task(1)]})});r=await run(wrike,'tasks',{},x);assert.equal(x.calls.length,2);
 await assert.rejects(run(wrike,'tasks',{},wr({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(wrike,'tasks',{},wr({json:async()=>{throw refusal(403);}})),/may not read tasks/);
 await assert.rejects(run(wrike,'tasks',{},wr({json:async()=>{throw refusal(400);}})),/did not take the question/);
 await assert.rejects(run(wrike,'projects',{},wr({json:async()=>{throw refusal(429);}})),/too fast.*400 requests a minute/);
 await assert.rejects(run(wrike,'tasks',{},wr({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(wrike,'contacts',{},wr({json:async()=>({error:'x'})})),/did not answer with a list of contacts/);
 await assert.rejects(run(wrike,'tasks',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(wrike,'tasks',{updated_since:'last week'},wr({})),/Invalid arguments/);
});
