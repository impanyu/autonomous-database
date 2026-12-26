import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Render, Cal.com, Loyverse, PandaDoc, Coda (Superhuman Docs) and Baserow, asked per user: a business's own
// services and deploys, bookings, till receipts, documents out for signature and the tables it keeps by hand, as
// plain rows. No account is ever asked here: each operation runs against a stand-in for what the platform hands a
// source's code, answering in the shapes the publishers document, second page and refusals included. All keys and
// ids below are made up, and put together as the test runs.
const {at}=scratch('hosting-shop-docs-tables-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const [{render},{renderSpec},{calcom},{calcomSpec},{loyverse},{loyverseSpec},{pandadoc},{pandadocSpec},{coda},{codaSpec},{baserow},{baserowSpec}]=await Promise.all(['render','calcom','loyverse','pandadoc','coda','baserow'].flatMap(n=>[at('sources/providers/'+n),at('sources/specs/'+n)]));
const exitsOf=({key,keyName,settings={},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},text:no('text'),download:no('download')}};};
// As the library's index runs an operation: the parameters checked against the tool's own, then its code with the exits.
const run=async(provider,operation,params,x)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return tool.run(parseToolArgs(provider.id,tool,params),{http:{json:x.http.json},env:x.env,settings:x.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const path=url=>new URL(url).pathname;const pairs=url=>[...q(url)].map(e=>e.join('='));const head=url=>url.split('?')[0];
const described=(provider,spec,operation,rows)=>{assert.ok(rows.length,operation+' gave rows');
 for(const r of rows)assert.deepEqual(Object.keys(r).sort(),spec.operations[operation].returns.fields.map(f=>f.name).sort(),operation+': the fields returned are those described');};
const plain=rows=>{for(const r of rows)for(const [k,v] of Object.entries(r)){assert.match(k,/^[a-z][a-z0-9_]*$/);assert.ok(v===null||['string','number','boolean'].includes(typeof v),k+' is a plain value');}};
const sameShape=(provider,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(spec.id,provider.id);assert.equal(spec.access.perUser,true);assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools){const o=spec.operations[t.name];assert.deepEqual(Object.keys(t.args).sort(),Object.keys(o.params).sort(),t.name+': the parameters taken are the parameters described');
  assert.deepEqual(Object.keys(t.args).filter(k=>!t.args[k].optional).sort(),Object.keys(o.params).filter(k=>o.params[k].required).sort(),t.name+': the parameters required are those said to be');}
 for(const [name,o] of Object.entries(spec.operations))for(const e of o.examples)parseToolArgs(provider.id,provider.tools.find(t=>t.name===name),e.args);
 parseToolArgs(provider.id,provider.tools.find(t=>t.name===spec.check.operation),spec.check.args);};
const made=(lead,part)=>lead+part.repeat(4);                    // a made-up key, put together here
const everyCall=(x,key,header,value)=>assert.ok(x.calls.length&&x.calls.every(c=>c.o.headers[header]===value&&c.o.noCache===true&&c.o.headers.Accept==='application/json'&&!c.url.includes(key)));
const onlyGets=x=>assert.ok(x.calls.every(c=>c.o.method===undefined&&c.o.body===undefined&&c.o.headers['User-Agent']===undefined));

test('render: the key goes as Bearer; services and a service\'s deploys come 100 at a time, each paired with a cursor, the next after the last one\'s; a day is its first moment; details by kind and credentials are left behind',async()=>{
 sameShape(render,renderSpec);assert.equal(renderSpec.access.keyEnv,'RENDER_API_KEY');assert.equal(renderSpec.access.settings,undefined);
 const KEY=made('rn','d_K8fW')+made('','q2Zs'),rn=o=>exitsOf({key:KEY,keyName:'RENDER_API_KEY',...o}),B='https://api.render.com/v1/',SRV='srv-'+made('d0','ab1c');
 const svc=(i,more)=>({cursor:'cur-s-'+i,service:{id:'srv-'+String(i).padStart(4,'0'),autoDeploy:'yes',autoDeployTrigger:'commit',branch:'main',createdAt:'2026-01-10T12:00:00Z',dashboardUrl:'https://dashboard.render.com/web/srv-'+i,environmentId:'evm-1',imagePath:'',name:'api-'+i,notifyOnFail:'default',ownerId:'tea-1',registryCredential:{id:'rgc-1',name:'kept-out'},repo:'https://github.example/acme/api',rootDir:'',slug:'api-'+i,suspended:'not_suspended',suspenders:[],type:'web_service',updatedAt:'2026-12-01T12:00:00Z',
  serviceDetails:{env:'node',envSpecificDetails:{buildCommand:'kept-out'},url:'https://api.acme.example'},...more}});
 let x=rn({json:async url=>q(url).get('cursor')?[svc(101,{type:'cron_job',suspended:'suspended',autoDeployTrigger:undefined,autoDeploy:'no',repo:undefined,branch:undefined,imagePath:'docker.io/acme/job:1',environmentId:undefined})]:Array.from({length:100},(_,i)=>svc(i+1))});
 let r=await run(render,'services',{type:'web_service',suspended:'not_suspended'},x);assert.equal(r.rows.length,101);described(render,renderSpec,'services',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'services?type=web_service&suspended=not_suspended&limit=100',B+'services?type=web_service&suspended=not_suspended&limit=100&cursor=cur-s-100']);everyCall(x,KEY,'Authorization','Bearer '+KEY);onlyGets(x);
 assert.deepEqual(r.rows[0],{id:'srv-0001',name:'api-1',type:'web_service',slug:'api-1',suspended:'not_suspended',auto_deploy:'commit',repo:'https://github.example/acme/api',branch:'main',root_dir:null,image_path:null,owner_id:'tea-1',environment_id:'evm-1',notify_on_fail:'default',url:'https://dashboard.render.com/web/srv-1',created_at:'2026-01-10T12:00:00Z',updated_at:'2026-12-01T12:00:00Z'});
 assert.deepEqual([r.rows[100].type,r.rows[100].suspended,r.rows[100].auto_deploy,r.rows[100].repo,r.rows[100].image_path,r.rows[100].environment_id],['cron_job','suspended','no',null,'docker.io/acme/job:1',null]);assert.ok(!JSON.stringify(r.rows).includes('kept-out'));
 // a cursor that does not move ends the reading; a count stops it
 x=rn({json:async()=>Array.from({length:100},(_,i)=>svc(i))});r=await run(render,'services',{count:10000},x);assert.equal(x.calls.length,2);
 x=rn({json:async()=>Array.from({length:100},(_,i)=>svc(i))});r=await run(render,'services',{count:100},x);assert.equal(x.calls.length,1);assert.deepEqual(pairs(x.calls[0].url),['limit=100']);
 // deploys
 const dep=(i,more)=>({cursor:'cur-d-'+i,deploy:{id:'dep-'+i,commit:{id:'aabbcc1',message:'Fix the footer',createdAt:'2026-12-01T11:50:00Z'},image:undefined,status:'live',trigger:'new_commit',startedAt:'2026-12-01T11:58:00Z',finishedAt:'2026-12-01T12:00:00Z',createdAt:'2026-12-01T11:57:00Z',updatedAt:'2026-12-01T12:00:00Z',...more}});
 x=rn({json:async url=>q(url).get('cursor')?[dep(101,{status:'build_failed',trigger:'manual',commit:undefined,finishedAt:null})]:Array.from({length:100},(_,i)=>dep(i+1))});
 r=await run(render,'deploys',{service:SRV,status:'live',since:'2026-12-01',until:'2026-12-31T12:00:00Z'},x);assert.equal(r.rows.length,101);described(render,renderSpec,'deploys',r.rows);plain(r.rows);
 assert.ok(x.calls.every(c=>head(c.url)===B+'services/'+SRV+'/deploys'));assert.deepEqual(pairs(x.calls[0].url),['status=live','createdAfter=2026-12-01T00:00:00Z','createdBefore=2026-12-31T12:00:00Z','limit=100']);assert.equal(q(x.calls[1].url).get('cursor'),'cur-d-100');
 assert.deepEqual(r.rows[0],{service_id:SRV,id:'dep-1',status:'live',trigger:'new_commit',commit_id:'aabbcc1',commit_message:'Fix the footer',commit_at:'2026-12-01T11:50:00Z',started_at:'2026-12-01T11:58:00Z',finished_at:'2026-12-01T12:00:00Z',created_at:'2026-12-01T11:57:00Z',updated_at:'2026-12-01T12:00:00Z'});
 assert.deepEqual([r.rows[100].status,r.rows[100].trigger,r.rows[100].commit_id,r.rows[100].commit_message,r.rows[100].finished_at],['build_failed','manual',null,null,null]);
 // what is not a service id, a status or a day asks nothing
 for(const bad of [{service:'../owners'},{service:'srv 1'},{},{service:SRV,status:'failed'},{service:SRV,since:'last week'},{service:SRV,count:5001}]){x=rn({});await assert.rejects(run(render,'deploys',bad,x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(render,'services',{},rn({json:async()=>{throw refusal(401);}})),/did not accept the key of this connection \(HTTP 401\)/);
 await assert.rejects(run(render,'services',{},rn({json:async()=>{throw refusal(403);}})),/may not read services/);
 await assert.rejects(run(render,'deploys',{service:SRV},rn({json:async()=>{throw refusal(404);}})),/has no deploys of service/);
 await assert.rejects(run(render,'services',{},rn({json:async()=>{throw refusal(400);}})),/did not take the question about services \(HTTP 400\)/);
 await assert.rejects(run(render,'services',{},rn({json:async()=>{throw refusal(429);}})),/too fast.*400 GET requests a minute/);
 await assert.rejects(run(render,'services',{},rn({json:async()=>{throw refusal(503);}})),e=>e instanceof PublicHttpError&&e.status===503);
 await assert.rejects(run(render,'services',{},rn({json:async()=>({message:'x'})})),/did not answer with a list of services/);
 await assert.rejects(run(render,'services',{},exitsOf({})),/own key: ask through a connection/);
});

test('calcom: the key goes as Bearer with the version each endpoint asks for; bookings come 100 at a time by skip while hasNextPage, the latest first; hosts and attendees are named in one field each; event types are read whole',async()=>{
 sameShape(calcom,calcomSpec);assert.equal(calcomSpec.access.keyEnv,'CALCOM_API_KEY');assert.equal(calcomSpec.access.settings,undefined);
 const KEY=made('cal_','t9Rb')+made('','Xw3e')+made('','Jm6u'),cc=o=>exitsOf({key:KEY,keyName:'CALCOM_API_KEY',...o}),B='https://api.cal.com/v2/';
 const bk=(i,more)=>({id:1000+i,uid:'booking_uid_'+i,title:'Consultation',description:'Notes kept out of the row',hosts:[{id:1,name:'Ann Lee',email:'ann@acme.example',username:'ann',timeZone:'Europe/Berlin'}],status:'accepted',cancellationReason:null,reschedulingReason:null,rescheduledFromUid:null,start:'2026-12-08T13:00:00Z',end:'2026-12-08T14:00:00Z',duration:60,eventTypeId:50,eventType:{id:50,slug:'consultation'},
  meetingUrl:'https://meet.example/x',location:'https://meet.example/x',absentHost:false,createdAt:'2026-12-01T10:00:00Z',updatedAt:'2026-12-01T10:00:00Z',metadata:{},rating:4,icsUid:'ics',attendees:[{name:'Bo Chen',email:'bo@example.org',timeZone:'America/New_York',language:'en',absent:false},{name:'Cy Diaz',email:'cy@example.org',timeZone:'UTC',absent:false}],guests:['dee@example.org'],bookingFieldsResponses:{notes:'kept-out'},...more});
 let x=cc({json:async url=>q(url).get('skip')==='0'?{status:'success',data:Array.from({length:100},(_,i)=>bk(i+1)),pagination:{totalItems:101,remainingItems:1,returnedItems:100,itemsPerPage:100,currentPage:1,totalPages:2,hasNextPage:true,hasPreviousPage:false}}:
  {status:'success',data:[bk(101,{status:'cancelled',cancellationReason:'Sick',rescheduledFromUid:'booking_uid_9',recurringBookingUid:'rec_1',eventType:undefined,hosts:[],attendees:[],guests:undefined,rating:undefined,absentHost:undefined,location:''})],pagination:{hasNextPage:false}}});
 let r=await run(calcom,'bookings',{status:'past',since:'2026-12-01',until:'2026-12-31T00:00:00Z'},x);assert.equal(r.rows.length,101);described(calcom,calcomSpec,'bookings',r.rows);plain(r.rows);
 assert.ok(x.calls.every(c=>head(c.url)===B+'bookings'));assert.deepEqual(pairs(x.calls[0].url),['status=past','afterStart=2026-12-01T00:00:00.000Z','beforeEnd=2026-12-31T00:00:00Z','sortStart=desc','take=100','skip=0']);assert.equal(q(x.calls[1].url).get('skip'),'100');
 everyCall(x,KEY,'Authorization','Bearer '+KEY);everyCall(x,KEY,'cal-api-version','2024-08-13');onlyGets(x);
 assert.deepEqual(r.rows[0],{id:'1001',uid:'booking_uid_1',title:'Consultation',status:'accepted',start:'2026-12-08T13:00:00Z',end:'2026-12-08T14:00:00Z',duration_minutes:60,event_type_id:'50',event_type:'consultation',location:'https://meet.example/x',hosts:'Ann Lee',attendees:2,attendee_names:'Bo Chen, Cy Diaz',attendee_emails:'bo@example.org, cy@example.org',guests:1,cancellation_reason:null,rescheduling_reason:null,rescheduled_from_uid:null,recurring_uid:null,
  rating:4,absent_host:false,created_at:'2026-12-01T10:00:00Z',updated_at:'2026-12-01T10:00:00Z'});
 assert.deepEqual([r.rows[100].status,r.rows[100].cancellation_reason,r.rows[100].rescheduled_from_uid,r.rows[100].recurring_uid,r.rows[100].event_type_id,r.rows[100].event_type,r.rows[100].hosts,r.rows[100].attendees,r.rows[100].attendee_emails,r.rows[100].guests,r.rows[100].rating,r.rows[100].location],['cancelled','Sick','booking_uid_9','rec_1','50',null,null,0,null,null,null,null]);
 assert.ok(!JSON.stringify(r.rows).includes('kept'));
 x=cc({json:async()=>({status:'success',data:Array.from({length:100},(_,i)=>bk(i)),pagination:{hasNextPage:true}})});r=await run(calcom,'bookings',{count:100},x);assert.equal(x.calls.length,1);assert.deepEqual(pairs(x.calls[0].url),['sortStart=desc','take=100','skip=0']);
 // event types, with their own version
 x=cc({json:async()=>({status:'success',data:[{id:50,lengthInMinutes:60,title:'Consultation',slug:'consultation',description:'An hour to talk',locations:[],bookingFields:[],price:5000,currency:'usd',hidden:false,minimumBookingNotice:120,beforeEventBuffer:0,afterEventBuffer:15,scheduleId:7,ownerId:1,users:[{id:1,name:'Ann Lee'}],bookingUrl:'https://cal.com/ann/consultation'},{id:51,lengthInMinutes:15,title:'Quick call',slug:'quick',description:'',hidden:true}]})});
 r=await run(calcom,'event_types',{},x);described(calcom,calcomSpec,'event_types',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'event-types']);everyCall(x,KEY,'cal-api-version','2024-06-14');
 assert.deepEqual(r.rows[0],{id:'50',title:'Consultation',slug:'consultation',description:'An hour to talk',length_minutes:60,price:5000,currency:'usd',hidden:false,minimum_booking_notice:120,before_buffer:0,after_buffer:15,schedule_id:'7',owner_id:'1',booking_url:'https://cal.com/ann/consultation'});
 assert.deepEqual(r.rows[1],{id:'51',title:'Quick call',slug:'quick',description:null,length_minutes:15,price:null,currency:null,hidden:true,minimum_booking_notice:null,before_buffer:null,after_buffer:null,schedule_id:null,owner_id:null,booking_url:null});
 for(const bad of [{status:'accepted'},{since:'tomorrow'},{count:20001}]){x=cc({});await assert.rejects(run(calcom,'bookings',bad,x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(calcom,'bookings',{},cc({json:async()=>{throw refusal(401);}})),/did not accept the key of this connection \(HTTP 401\).*expiry/);
 await assert.rejects(run(calcom,'event_types',{},cc({json:async()=>{throw refusal(403);}})),/may not read event types/);
 await assert.rejects(run(calcom,'bookings',{},cc({json:async()=>{throw refusal(400);}})),/did not take the question about bookings \(HTTP 400\)/);
 await assert.rejects(run(calcom,'bookings',{},cc({json:async()=>{throw refusal(429);}})),/too fast.*120 requests a minute/);
 await assert.rejects(run(calcom,'bookings',{},cc({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(calcom,'bookings',{},cc({json:async()=>({status:'error'})})),/did not answer with a list of bookings/);
 await assert.rejects(run(calcom,'event_types',{},cc({json:async()=>({status:'success',data:{eventTypeGroups:[]}})})),/did not answer with a list of event types/);
 await assert.rejects(run(calcom,'bookings',{},exitsOf({})),/own key: ask through a connection/);
});

test('loyverse: the token goes as Bearer; receipts, items and customers come 250 at a time by the cursor of the answer, stores whole; a receipt\'s lines and payments are counted and named, an item shows its first variant; a lapsed subscription says so',async()=>{
 sameShape(loyverse,loyverseSpec);assert.equal(loyverseSpec.access.keyEnv,'LOYVERSE_ACCESS_TOKEN');assert.equal(loyverseSpec.access.settings,undefined);assert.equal(loyverseSpec.access.paceMs,1000);
 const KEY=made('','5e0a')+made('','c7d1')+made('','93bf')+made('','2468'),lv=o=>exitsOf({key:KEY,keyName:'LOYVERSE_ACCESS_TOKEN',...o}),B='https://api.loyverse.com/v1.0/',STORE='42dc2cec-6f40-11ea-bde9-1269e7c5a22d';
 const rc=(i,more)=>({receipt_number:'2-'+(1000+i),note:null,receipt_type:'SALE',refund_for:null,order:null,created_at:'2026-12-01T10:05:00.000Z',receipt_date:'2026-12-01T10:00:00.000Z',updated_at:'2026-12-01T10:05:00.000Z',cancelled_at:null,source:'point of sale',total_money:27.5,total_tax:2.5,points_earned:2.75,points_deducted:0,points_balance:40.25,customer_id:'cus-1',total_discount:1,employee_id:'emp-1',store_id:STORE,pos_device_id:'pos-1',dining_option:'Dine in',
  total_discounts:[{id:'d',type:'FIXED_AMOUNT',name:'Loyal',money_amount:1}],total_taxes:[{id:'t',type:'ADDED',name:'VAT',rate:10,money_amount:2.5}],tip:1,surcharge:0,line_items:[{id:'l1',item_id:'i1',variant_id:'v1',item_name:'Flat white',variant_name:null,sku:'10001',quantity:2,price:4.5,gross_total_money:9,total_money:9,cost:1.2,cost_total:2.4,line_note:null},{id:'l2',item_id:'i2',variant_id:'v2',item_name:'Beans',sku:'10002',quantity:0.75,price:24,total_money:18}],
  payments:[{payment_type_id:'p1',name:'Card',type:'NONINTEGRATEDCARD',money_amount:20,paid_at:'2026-12-01T10:00:00.000Z',payment_details:null},{payment_type_id:'p2',name:'Cash',type:'CASH',money_amount:7.5},{payment_type_id:'p1',name:'Card',type:'NONINTEGRATEDCARD',money_amount:0}],...more});
 let x=lv({json:async url=>q(url).get('cursor')?{receipts:[rc(251,{receipt_type:'REFUND',refund_for:'2-1001',line_items:undefined,payments:[],customer_id:null,cancelled_at:'2026-12-02T09:00:00.000Z',dining_option:''})]}:{receipts:Array.from({length:250},(_,i)=>rc(i+1)),cursor:'cur-r-2'}});
 let r=await run(loyverse,'receipts',{store:STORE,since:'2026-12-01',until:'2026-12-08T00:00:00Z',updated_since:'2026-12-01T08:00:00Z'},x);assert.equal(r.rows.length,251);described(loyverse,loyverseSpec,'receipts',r.rows);plain(r.rows);
 assert.ok(x.calls.every(c=>head(c.url)===B+'receipts'));assert.deepEqual(pairs(x.calls[0].url),['created_at_min=2026-12-01T00:00:00.000Z','created_at_max=2026-12-08T00:00:00.000Z','updated_at_min=2026-12-01T08:00:00.000Z','store_id='+STORE,'limit=250']);assert.equal(q(x.calls[1].url).get('cursor'),'cur-r-2');
 everyCall(x,KEY,'Authorization','Bearer '+KEY);onlyGets(x);
 assert.deepEqual(r.rows[0],{receipt_number:'2-1001',receipt_type:'SALE',refund_for:null,order:null,source:'point of sale',note:null,receipt_date:'2026-12-01T10:00:00.000Z',total_money:27.5,total_tax:2.5,total_discount:1,tip:1,surcharge:0,lines:2,items:2.75,payments:'Card, Cash',dining_option:'Dine in',store_id:STORE,employee_id:'emp-1',customer_id:'cus-1',pos_device_id:'pos-1',points_earned:2.75,points_deducted:0,points_balance:40.25,
  created_at:'2026-12-01T10:05:00.000Z',updated_at:'2026-12-01T10:05:00.000Z',cancelled_at:null});
 assert.deepEqual([r.rows[250].receipt_type,r.rows[250].refund_for,r.rows[250].lines,r.rows[250].items,r.rows[250].payments,r.rows[250].customer_id,r.rows[250].cancelled_at,r.rows[250].dining_option],['REFUND','2-1001',null,null,null,null,'2026-12-02T09:00:00.000Z',null]);
 // a cursor that does not move ends the reading; a count stops it
 x=lv({json:async()=>({receipts:Array.from({length:250},(_,i)=>rc(i)),cursor:'same'})});r=await run(loyverse,'receipts',{count:100000},x);assert.equal(x.calls.length,2);
 x=lv({json:async()=>({receipts:Array.from({length:250},(_,i)=>rc(i)),cursor:'n'})});r=await run(loyverse,'receipts',{count:250},x);assert.equal(x.calls.length,1);assert.deepEqual(pairs(x.calls[0].url),['limit=250']);
 // items: the first variant
 x=lv({json:async()=>({items:[{id:'i1',handle:'flat-white',item_name:'Flat white',description:'<p>kept out</p>',reference_id:'FW',category_id:'c1',track_stock:false,sold_by_weight:false,is_composite:true,use_production:false,components:[],primary_supplier_id:null,tax_ids:['t'],modifiers_ids:[],form:'SQUARE',color:'GREY',image_url:'https://img.example/kept-out.png',option1_name:'Size',created_at:'2026-01-10T12:00:00.000Z',updated_at:'2026-11-10T12:00:00.000Z',deleted_at:null,
  variants:[{variant_id:'v1',item_id:'i1',sku:'10001',reference_variant_id:null,option1_value:'Small',barcode:'4006381333931',cost:1.2,purchase_cost:1,default_pricing_type:'FIXED',default_price:4.5,stores:[{store_id:STORE,pricing_type:'FIXED',price:4.8,available_for_sale:true}]},{variant_id:'v1b',sku:'10003',default_price:5.5}]},
  {id:'i2',item_name:'Open price',variants:[{variant_id:'v9',sku:'',default_pricing_type:'VARIABLE',default_price:null,cost:0}]},{id:'i3',item_name:'Bare'}]})});
 r=await run(loyverse,'items',{updated_since:'2026-12-01'},x);described(loyverse,loyverseSpec,'items',r.rows);plain(r.rows);assert.deepEqual(pairs(x.calls[0].url),['updated_at_min=2026-12-01T00:00:00.000Z','limit=250']);assert.equal(head(x.calls[0].url),B+'items');
 assert.deepEqual(r.rows[0],{id:'i1',name:'Flat white',handle:'flat-white',reference_id:'FW',category_id:'c1',track_stock:false,sold_by_weight:false,is_composite:true,variants:2,sku:'10001',barcode:'4006381333931',price:4.5,pricing_type:'FIXED',cost:1.2,created_at:'2026-01-10T12:00:00.000Z',updated_at:'2026-11-10T12:00:00.000Z'});
 assert.deepEqual([r.rows[1].price,r.rows[1].pricing_type,r.rows[1].sku,r.rows[1].cost,r.rows[2].variants,r.rows[2].price],[null,'VARIABLE',null,0,0,null]);assert.ok(!JSON.stringify(r.rows).includes('kept'));
 // customers
 x=lv({json:async()=>({customers:[{id:'cus-1',name:'Bo Chen',email:'bo@example.org',phone_number:'+15550100',address:'1 Main St',city:'Springfield',region:'IL',postal_code:'62701',country_code:'US',customer_code:'C-9',note:'Likes oat milk',first_visit:'2026-01-05T09:00:00.000Z',last_visit:'2026-12-01T10:00:00.000Z',total_visits:31,total_spent:412.5,total_points:40.25,created_at:'2026-01-05T09:00:00.000Z',updated_at:'2026-12-01T10:05:00.000Z',deleted_at:null,permanent_deletion_at:null}]})});
 r=await run(loyverse,'customers',{},x);described(loyverse,loyverseSpec,'customers',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'customers?limit=250']);
 assert.deepEqual(r.rows,[{id:'cus-1',name:'Bo Chen',email:'bo@example.org',phone_number:'+15550100',city:'Springfield',region:'IL',postal_code:'62701',country_code:'US',customer_code:'C-9',note:'Likes oat milk',first_visit:'2026-01-05T09:00:00.000Z',last_visit:'2026-12-01T10:00:00.000Z',total_visits:31,total_spent:412.5,total_points:40.25,created_at:'2026-01-05T09:00:00.000Z',updated_at:'2026-12-01T10:05:00.000Z'}]);
 // stores, whole
 x=lv({json:async()=>({stores:[{id:STORE,name:'Main Street',address:'1 Main St',city:'Springfield',state:'IL',postal_code:'62701',country:'US',phone_number:'+15550101',description:'',created_at:'2026-01-01T00:00:00.000Z',updated_at:'2026-01-01T00:00:00.000Z',deleted_at:null}]})});
 r=await run(loyverse,'stores',{},x);described(loyverse,loyverseSpec,'stores',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'stores']);
 assert.deepEqual(r.rows,[{id:STORE,name:'Main Street',address:'1 Main St',city:'Springfield',state:'IL',postal_code:'62701',country:'US',phone_number:'+15550101',description:null,created_at:'2026-01-01T00:00:00.000Z',updated_at:'2026-01-01T00:00:00.000Z'}]);
 for(const bad of [{store:'a/b'},{since:'12/01/2026'},{count:100001},{until:'2026-12-01T00:00:00+01:00'}]){x=lv({});await assert.rejects(run(loyverse,'receipts',bad,x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(loyverse,'stores',{},lv({json:async()=>{throw refusal(401);}})),/did not accept the token of this connection \(HTTP 401\)/);
 await assert.rejects(run(loyverse,'receipts',{},lv({json:async()=>{throw refusal(402);}})),/refuses receipts \(HTTP 402\): the account's subscription has lapsed/);
 await assert.rejects(run(loyverse,'customers',{},lv({json:async()=>{throw refusal(403);}})),/may not read customers/);
 await assert.rejects(run(loyverse,'items',{},lv({json:async()=>{throw refusal(400);}})),/did not take the question about items \(HTTP 400\)/);
 await assert.rejects(run(loyverse,'items',{},lv({json:async()=>{throw refusal(429);}})),/too fast.*300 requests in 300 seconds/);
 await assert.rejects(run(loyverse,'items',{},lv({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(loyverse,'receipts',{},lv({json:async()=>({errors:[{code:'X'}]})})),/did not answer with a list of receipts/);
 await assert.rejects(run(loyverse,'stores',{},lv({json:async()=>({errors:[]})})),/did not answer with a list of stores/);
 await assert.rejects(run(loyverse,'stores',{},exitsOf({})),/own key: ask through a connection/);
});

test('pandadoc: the key goes as API-Key; documents and templates come 100 a page from 1 until a page is not full; a status is asked by its number and told in a word; a day is its first moment',async()=>{
 sameShape(pandadoc,pandadocSpec);assert.equal(pandadocSpec.access.keyEnv,'PANDADOC_API_KEY');assert.equal(pandadocSpec.access.settings,undefined);
 const KEY=made('','8d3f')+made('','a61c')+made('','0b95')+made('','e274')+made('','17ac'),pd=o=>exitsOf({key:KEY,keyName:'PANDADOC_API_KEY',...o}),B='https://api.pandadoc.com/public/v1/';
 const doc=(i,more)=>({id:'msFYActMfJHqNTKH8YSvF'+String(i).padStart(3,'0'),name:'Proposal for Acme '+i,status:'document.completed',date_created:'2026-12-01T08:42:13.836022Z',date_modified:'2026-12-03T09:21:15.990434Z',date_sent:'2026-12-01T09:00:00.000000Z',date_completed:'2026-12-03T09:21:15.990434Z',expiration_date:null,version:'2',...more});
 let x=pd({json:async url=>q(url).get('page')==='1'?{results:Array.from({length:100},(_,i)=>doc(i+1))}:{results:[doc(101,{status:'document.waiting_approval',date_sent:null,date_completed:null,expiration_date:'2027-01-31T00:00:00.000000Z',version:null})]}});
 let r=await run(pandadoc,'documents',{status:'completed',search:'Acme',since:'2026-12-01',until:'2027-01-01',modified_since:'2026-12-02T10:00:00Z',completed_since:'2026-12-03'},x);assert.equal(r.rows.length,101);described(pandadoc,pandadocSpec,'documents',r.rows);plain(r.rows);
 assert.ok(x.calls.every(c=>head(c.url)===B+'documents'));assert.deepEqual(pairs(x.calls[0].url),['status=2','q=Acme','created_from=2026-12-01T00:00:00Z','created_to=2027-01-01T00:00:00Z','modified_from=2026-12-02T10:00:00Z','completed_from=2026-12-03T00:00:00Z','count=100','page=1']);assert.equal(q(x.calls[1].url).get('page'),'2');
 everyCall(x,KEY,'Authorization','API-Key '+KEY);onlyGets(x);
 assert.deepEqual(r.rows[0],{id:'msFYActMfJHqNTKH8YSvF001',name:'Proposal for Acme 1',status:'completed',version:'2',date_created:'2026-12-01T08:42:13.836022Z',date_modified:'2026-12-03T09:21:15.990434Z',date_sent:'2026-12-01T09:00:00.000000Z',date_completed:'2026-12-03T09:21:15.990434Z',expiration_date:null});
 assert.deepEqual([r.rows[100].status,r.rows[100].date_sent,r.rows[100].date_completed,r.rows[100].expiration_date,r.rows[100].version],['waiting_approval',null,null,'2027-01-31T00:00:00.000000Z',null]);
 // every status has its number, the first being 0
 for(const [word,n] of [['draft','0'],['sent','1'],['viewed','5'],['paid','10'],['declined','12'],['scheduled','14']]){x=pd({json:async()=>({results:[]})});await run(pandadoc,'documents',{status:word},x);assert.equal(q(x.calls[0].url).get('status'),n);}
 x=pd({json:async()=>({results:Array.from({length:100},(_,i)=>doc(i))})});r=await run(pandadoc,'documents',{count:100},x);assert.equal(x.calls.length,1);assert.deepEqual(pairs(x.calls[0].url),['count=100','page=1']);
 // templates
 x=pd({json:async()=>({results:[{id:'Sp4EqKUqEUDcZPEysFKrVW',name:'Sales proposal',date_created:'2026-01-10T12:00:00.000000Z',date_modified:'2026-11-10T12:00:00.000000Z',version:'7',content_date_modified:'2026-11-09T12:00:00.000000Z'},{id:'t2',name:'NDA'}]})});
 r=await run(pandadoc,'templates',{search:'proposal'},x);described(pandadoc,pandadocSpec,'templates',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'templates?q=proposal&count=100&page=1']);
 assert.deepEqual(r.rows,[{id:'Sp4EqKUqEUDcZPEysFKrVW',name:'Sales proposal',version:'7',date_created:'2026-01-10T12:00:00.000000Z',date_modified:'2026-11-10T12:00:00.000000Z',content_date_modified:'2026-11-09T12:00:00.000000Z'},{id:'t2',name:'NDA',version:null,date_created:null,date_modified:null,content_date_modified:null}]);
 for(const bad of [{status:'signed'},{status:'2'},{since:'last month'},{count:20001}]){x=pd({});await assert.rejects(run(pandadoc,'documents',bad,x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(pandadoc,'documents',{},pd({json:async()=>{throw refusal(401);}})),/did not accept the key of this connection \(HTTP 401\)/);
 await assert.rejects(run(pandadoc,'templates',{},pd({json:async()=>{throw refusal(403);}})),/may not read templates/);
 await assert.rejects(run(pandadoc,'documents',{},pd({json:async()=>{throw refusal(400);}})),/did not take the question about documents \(HTTP 400\)/);
 await assert.rejects(run(pandadoc,'documents',{},pd({json:async()=>{throw refusal(429);}})),/too fast.*2,000 requests a minute.*sandbox/);
 await assert.rejects(run(pandadoc,'documents',{},pd({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(pandadoc,'documents',{},pd({json:async()=>({detail:'x'})})),/did not answer with a list of documents/);
 await assert.rejects(run(pandadoc,'templates',{},exitsOf({})),/own key: ask through a connection/);
});

test('coda: the token goes as Bearer to docs.superhuman.com; a list is read on by its page token, sent alone; a table is asked by id or by name; a row is its own fields and one per column, as plain values',async()=>{
 sameShape(coda,codaSpec);assert.equal(codaSpec.access.keyEnv,'CODA_API_TOKEN');assert.equal(codaSpec.access.settings,undefined);assert.equal(codaSpec.base,'https://docs.superhuman.com/apis/v1');assert.ok(codaSpec.access.paceMs>=1500);
 const KEY=[made('7a','c1'),made('','e4'),made('','0b'),made('','9d'),made('f2','58')].join('-'),cd=o=>exitsOf({key:KEY,keyName:'CODA_API_TOKEN',...o}),B='https://docs.superhuman.com/apis/v1/',DOC='AbCDeFGH',TABLE='grid-pqRst-U';
 const doc=(i,more)=>({id:'doc'+String(i).padStart(5,'0'),type:'doc',href:B+'docs/doc'+i,browserLink:'https://coda.io/d/_ddoc'+i,icon:{name:'n',type:'t',browserLink:'kept-out'},name:'Launch plan '+i,owner:'ann@acme.example',ownerName:'Ann Lee',docSize:{totalRowCount:31337,tableAndViewCount:42,pageCount:10,overApiSizeLimit:false},createdAt:'2026-06-20T22:19:51.725Z',updatedAt:'2026-12-01T22:19:51.725Z',workspaceId:'ws-1Ab234',folderId:'fl-1Ab234',workspace:{id:'ws-1Ab234'},folder:{id:'fl-1Ab234'},...more});
 let x=cd({json:async url=>q(url).get('pageToken')?{items:[doc(101,{ownerName:'',folderId:undefined})],href:B+'docs'}:{items:Array.from({length:100},(_,i)=>doc(i+1)),href:B+'docs?limit=100',nextPageToken:'tok_2',nextPageLink:'https://elsewhere.example/apis/v1/docs?pageToken=tok_2'}});
 let r=await run(coda,'docs',{search:'launch',owned:true},x);assert.equal(r.rows.length,101);described(coda,codaSpec,'docs',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'docs?limit=100&query=launch&isOwner=true',B+'docs?pageToken=tok_2']);everyCall(x,KEY,'Authorization','Bearer '+KEY);onlyGets(x);
 assert.deepEqual(r.rows[0],{id:'doc00001',name:'Launch plan 1',owner:'ann@acme.example',owner_name:'Ann Lee',workspace_id:'ws-1Ab234',folder_id:'fl-1Ab234',created_at:'2026-06-20T22:19:51.725Z',updated_at:'2026-12-01T22:19:51.725Z',url:'https://coda.io/d/_ddoc1'});assert.deepEqual([r.rows[100].owner_name,r.rows[100].folder_id],[null,null]);assert.ok(!JSON.stringify(r.rows).includes('kept-out'));
 // a token that does not move ends the reading; owned false is not sent; a count stops it
 x=cd({json:async()=>({items:[doc(1)],nextPageToken:'same'})});r=await run(coda,'docs',{owned:false},x);assert.equal(x.calls.length,2);assert.deepEqual(pairs(x.calls[0].url),['limit=100']);
 x=cd({json:async()=>({items:Array.from({length:100},(_,i)=>doc(i)),nextPageToken:'n'})});r=await run(coda,'docs',{count:100},x);assert.equal(x.calls.length,1);
 // tables and views
 x=cd({json:async()=>({items:[{id:TABLE,type:'table',tableType:'table',href:'h',browserLink:'https://coda.io/d/_dAbCDeFGH/#Teams_tpqRst-U',name:'Tasks',parent:{id:'canvas-IjkLmnO',type:'page',href:'h',browserLink:'b',name:'Launch Status'}},{id:'table-xyz',type:'table',tableType:'view',name:'My tasks'}]})});
 r=await run(coda,'tables',{doc:DOC},x);described(coda,codaSpec,'tables',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'docs/'+DOC+'/tables?limit=100']);
 assert.deepEqual(r.rows,[{doc_id:DOC,id:TABLE,name:'Tasks',kind:'table',page:'Launch Status',page_id:'canvas-IjkLmnO',url:'https://coda.io/d/_dAbCDeFGH/#Teams_tpqRst-U'},{doc_id:DOC,id:'table-xyz',name:'My tasks',kind:'view',page:null,page_id:null,url:null}]);
 // columns; a table asked by its name
 x=cd({json:async()=>({items:[{id:'c-tuVwxYz',type:'column',href:'h',name:'Task',display:true,format:{type:'text',isArray:false}},{id:'c-2',type:'column',name:'Total',calculated:true,formula:'thisRow.Price * thisRow.Qty',format:{type:'currency',isArray:false}},{id:'c-3',name:'Owners',format:{type:'person',isArray:true}}]})});
 r=await run(coda,'columns',{doc:DOC,table:'Team tasks & owners'},x);described(coda,codaSpec,'columns',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'docs/'+DOC+'/tables/Team%20tasks%20%26%20owners/columns?limit=100']);
 assert.deepEqual(r.rows[0],{doc_id:DOC,table:'Team tasks & owners',id:'c-tuVwxYz',name:'Task',kind:'text',is_list:false,display:true,calculated:null,formula:null});assert.deepEqual(r.rows[1],{doc_id:DOC,table:'Team tasks & owners',id:'c-2',name:'Total',kind:'currency',is_list:false,display:null,calculated:true,formula:'thisRow.Price * thisRow.Qty'});assert.equal(r.rows[2].is_list,true);
 // rows: by column name, simple values; the next page by its token alone
 const row=(i,values)=>({id:'i-row'+i,type:'row',href:'h',name:'Task '+i,index:i,browserLink:'https://coda.io/d/_dAbCDeFGH#_rui-row'+i,createdAt:'2026-12-01T10:00:00.000Z',updatedAt:'2026-12-02T10:00:00.000Z',values});
 x=cd({json:async url=>q(url).get('pageToken')?{items:[row(2,{'Task':'','Done?':false,'Price ($)':'$12.34','Qty':0,'Owners':'','Row ID':'x','Details':{'@type':'WebPage',url:'https://acme.example'},'2nd pass':'yes','price':7}),{id:'i-bare'}]}:{items:[row(1,{'Task':'Write the brief','Done?':true,'Price ($)':'$1,200.00','Qty':3,'Owners':'Ann Lee,Bo Chen','Row ID':'r1','Éclair':'é'})],nextPageToken:'tok_r2',nextSyncToken:'s'}});
 r=await run(coda,'rows',{doc:DOC,table:TABLE,visible_only:true},x);assert.equal(r.rows.length,3);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'docs/'+DOC+'/tables/'+TABLE+'/rows?useColumnNames=true&valueFormat=simple&limit=200&visibleOnly=true',B+'docs/'+DOC+'/tables/'+TABLE+'/rows?pageToken=tok_r2']);everyCall(x,KEY,'Authorization','Bearer '+KEY);
 assert.deepEqual(r.rows[0],{row_id:'i-row1',row_name:'Task 1',row_index:1,row_created_at:'2026-12-01T10:00:00.000Z',row_updated_at:'2026-12-02T10:00:00.000Z',row_url:'https://coda.io/d/_dAbCDeFGH#_rui-row1',task:'Write the brief',done:true,price:'$1,200.00',qty:3,owners:'Ann Lee,Bo Chen',row_id_:'r1',eclair:'é'});
 assert.deepEqual(r.rows[1],{row_id:'i-row2',row_name:'Task 2',row_index:2,row_created_at:'2026-12-01T10:00:00.000Z',row_updated_at:'2026-12-02T10:00:00.000Z',row_url:'https://coda.io/d/_dAbCDeFGH#_rui-row2',task:null,done:false,price:'$12.34',qty:0,owners:null,row_id_:'x',details:'{"@type":"WebPage","url":"https://acme.example"}',c_2nd_pass:'yes',price_:7});
 assert.deepEqual(r.rows[2],{row_id:'i-bare',row_name:null,row_index:null,row_created_at:null,row_updated_at:null,row_url:null});
 assert.deepEqual(codaSpec.operations.rows.returns.fields.map(f=>f.name).slice(0,6),Object.keys(r.rows[2]));
 x=cd({json:async()=>({items:[row(1,{}),row(2,{}),row(3,{})],nextPageToken:'n'})});r=await run(coda,'rows',{doc:DOC,table:TABLE,count:2},x);assert.equal(x.calls.length,1);assert.equal(r.rows.length,2);assert.equal(q(x.calls[0].url).get('visibleOnly'),null);
 // what is not a doc id or a table asks nothing
 for(const bad of [{doc:'../docs',table:TABLE},{doc:'a b',table:TABLE},{doc:DOC,table:'a/b'},{doc:DOC,table:'x?y=1'},{doc:DOC,table:'a#b'},{doc:DOC},{table:TABLE},{doc:DOC,table:TABLE,count:100001}]){x=cd({});await assert.rejects(run(coda,'rows',bad,x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(coda,'docs',{},cd({json:async()=>{throw refusal(401);}})),/did not accept the token of this connection \(HTTP 401\)/);
 await assert.rejects(run(coda,'tables',{doc:DOC},cd({json:async()=>{throw refusal(403);}})),/may not read tables of doc AbCDeFGH/);
 await assert.rejects(run(coda,'rows',{doc:DOC,table:'Nope'},cd({json:async()=>{throw refusal(404);}})),/has no rows of table Nope/);
 await assert.rejects(run(coda,'columns',{doc:DOC,table:TABLE},cd({json:async()=>{throw refusal(400);}})),/did not take the question about columns of table/);
 await assert.rejects(run(coda,'docs',{},cd({json:async()=>{throw refusal(429);}})),/too fast.*100 reads in six seconds.*four when listing docs/);
 await assert.rejects(run(coda,'docs',{},cd({json:async()=>{throw refusal(502);}})),e=>e instanceof PublicHttpError&&e.status===502);
 await assert.rejects(run(coda,'docs',{},cd({json:async()=>({statusCode:400,message:'x'})})),/did not answer with a list of docs/);
 await assert.rejects(run(coda,'docs',{},exitsOf({})),/own key: ask through a connection/);
});

test('baserow: the token goes as Token; the tables a token reaches and a table\'s fields are read whole, its rows page by page — no size asked for — while the answer names a next page, by the names people gave the columns; a choice or a link is told by its name',async()=>{
 sameShape(baserow,baserowSpec);assert.equal(baserowSpec.access.keyEnv,'BASEROW_DATABASE_TOKEN');assert.equal(baserowSpec.access.settings,undefined);assert.equal(baserowSpec.base,'https://api.baserow.io');
 const KEY=made('br','Hn4x')+made('','Vc8y')+made('','Lq1z')+made('','Tp6w'),br=o=>exitsOf({key:KEY,keyName:'BASEROW_DATABASE_TOKEN',...o}),B='https://api.baserow.io/api/database/';
 let x=br({json:async()=>[{id:123,name:'Customers',order:1,database_id:9},{id:124,name:'Orders',order:2,database_id:9}]});
 let r=await run(baserow,'tables',{},x);described(baserow,baserowSpec,'tables',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'tables/all-tables/']);everyCall(x,KEY,'Authorization','Token '+KEY);onlyGets(x);
 assert.deepEqual(r.rows,[{id:'123',name:'Customers',position:1,database_id:'9'},{id:'124',name:'Orders',position:2,database_id:'9'}]);
 // fields
 x=br({json:async()=>[{id:1001,table_id:123,name:'Name',order:0,type:'text',primary:true,read_only:false,immutable_type:false,immutable_properties:false,description:'Who',text_default:''},{id:1002,table_id:123,name:'Total',order:1,type:'formula',primary:false,read_only:true,description:null,formula:'kept'}]});
 r=await run(baserow,'fields',{table:123},x);described(baserow,baserowSpec,'fields',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'fields/table/123/']);
 assert.deepEqual(r.rows,[{table_id:'123',id:'1001',name:'Name',type:'text',position:0,is_primary:true,read_only:false,description:'Who'},{table_id:'123',id:'1002',name:'Total',type:'formula',position:1,is_primary:false,read_only:true,description:null}]);
 // rows
 const row=(i,more)=>({id:i,order:i+'.00000000000000000000','Name':'Acme '+i,'Active?':true,'Seats':12,'MRR (€)':'1250.00','Plan':{id:5,value:'Pro',color:'blue'},'Tags':[{id:1,value:'EU',color:'red'},{id:2,value:'B2B',color:'green'}],'Orders':[{id:77,value:'SO-77'}],'Owner':[{id:3,name:'Ann Lee'}],'Notes':'','Row id':'legacy-'+i,...more});
 x=br({json:async url=>q(url).get('page')==='1'?{count:3,next:'https://elsewhere.example/api/database/rows/table/123/?page=2',previous:null,results:[row(1),row(2,{'Plan':null,'Tags':[],'Seats':'7','Extra':{a:1},'seats':1,'9 lives':false})]}:{count:3,next:null,previous:'p',results:[{id:3,order:'3.0'}]}});
 r=await run(baserow,'rows',{table:'123',search:'Acme',view:456},x);assert.equal(r.rows.length,3);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['1','2'].map(n=>B+'rows/table/123/?user_field_names=true&search=Acme&view_id=456&page='+n));assert.ok(x.calls.every(c=>q(c.url).get('size')===null));everyCall(x,KEY,'Authorization','Token '+KEY);
 assert.deepEqual(r.rows[0],{row_id:'1',name:'Acme 1',active:true,seats:12,mrr:'1250.00',plan:'Pro',tags:'EU, B2B',orders:'SO-77',owner:'Ann Lee',notes:null,row_id_:'legacy-1'});
 assert.deepEqual(r.rows[1],{row_id:'2',name:'Acme 2',active:true,seats:'7',mrr:'1250.00',plan:null,tags:null,orders:'SO-77',owner:'Ann Lee',notes:null,row_id_:'legacy-2',extra:'{"a":1}',seats_:1,c_9_lives:false});assert.deepEqual(r.rows[2],{row_id:'3'});
 // a count stops the reading; with no next page one request is all
 x=br({json:async()=>({count:900,next:'n',results:[row(1),row(2),row(3)]})});r=await run(baserow,'rows',{table:123,count:5},x);assert.equal(x.calls.length,2);assert.equal(r.rows.length,5);assert.deepEqual(pairs(x.calls[0].url),['user_field_names=true','page=1']);
 x=br({json:async()=>({count:1,next:null,results:[row(1)]})});r=await run(baserow,'rows',{table:123},x);assert.equal(x.calls.length,1);
 // what is not a table's number asks nothing
 for(const bad of [{table:'../tables'},{table:'12a'},{table:0},{},{table:123,view:'grid'},{table:123,count:100001}]){x=br({});await assert.rejects(run(baserow,'rows',bad,x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(baserow,'tables',{},br({json:async()=>{throw refusal(401);}})),/did not accept the token of this connection \(HTTP 401\).*only the tables it was allowed/);
 await assert.rejects(run(baserow,'fields',{table:999},br({json:async()=>{throw refusal(404);}})),/has no fields of table 999/);
 await assert.rejects(run(baserow,'rows',{table:123,view:1},br({json:async()=>{throw refusal(400);}})),/did not take the question about rows of table 123 \(HTTP 400\)/);
 await assert.rejects(run(baserow,'rows',{table:123},br({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(baserow,'rows',{table:123},br({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(baserow,'tables',{},br({json:async()=>({error:'x'})})),/did not answer with a list of tables/);
 await assert.rejects(run(baserow,'fields',{table:123},br({json:async()=>({error:'x'})})),/did not answer with a list of fields/);
 await assert.rejects(run(baserow,'rows',{table:123},br({json:async()=>[]})),/did not answer with a list of rows/);
 await assert.rejects(run(baserow,'tables',{},exitsOf({})),/own key: ask through a connection/);
});
