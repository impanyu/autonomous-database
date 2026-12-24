import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// PagerDuty and Datadog, asked per user: an organisation's own incidents, services, on-call turns, monitors and
// dashboards as plain rows. No account is ever asked here: each operation runs against a stand-in for what the
// platform hands a source's code, answering in the shapes the publishers document, second page and refusals
// included. All keys and ids below are made up, and put together as the test runs.
const {at}=scratch('ops-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const {pagerduty}=await at('sources/providers/pagerduty'),{pagerdutySpec}=await at('sources/specs/pagerduty'),{datadog}=await at('sources/providers/datadog'),{datadogSpec}=await at('sources/specs/datadog');
const exitsOf=({key,keyName,settings={},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);}}};};
// As the library's index runs an operation: the parameters checked against the tool's own, then its code with the exits.
const run=async(provider,operation,params,x)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return tool.run(parseToolArgs(provider.id,tool,params),{http:x.http,env:x.env,settings:x.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const path=url=>new URL(url).pathname;
const described=(provider,spec,operation,rows)=>{assert.ok(rows.length,operation+' gave rows');
 for(const r of rows)assert.deepEqual(Object.keys(r).sort(),spec.operations[operation].returns.fields.map(f=>f.name).sort(),operation+': the fields returned are those described');};
const plain=rows=>{for(const r of rows)for(const [k,v] of Object.entries(r)){assert.match(k,/^[a-z][a-z0-9_]*$/);assert.ok(v===null||['string','number','boolean'].includes(typeof v),k+' is a plain value');}};
const sameShape=(provider,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(spec.id,provider.id);assert.equal(spec.access.perUser,true);assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools){const o=spec.operations[t.name];assert.deepEqual(Object.keys(t.args).sort(),Object.keys(o.params).sort(),t.name+': the parameters taken are the parameters described');
  assert.deepEqual(Object.keys(t.args).filter(k=>!t.args[k].optional).sort(),Object.keys(o.params).filter(k=>o.params[k].required).sort(),t.name+': the parameters required are those said to be');}
 for(const [name,o] of Object.entries(spec.operations))for(const e of o.examples)parseToolArgs(provider.id,provider.tools.find(t=>t.name===name),e.args);
 parseToolArgs(provider.id,provider.tools.find(t=>t.name===spec.check.operation),spec.check.args);};
const made=(lead,part)=>lead+part.repeat(4);                    // a made-up key, put together here

test('pagerduty: the key goes as "Token token="; incidents, services and on-calls come 100 at a time by offset while more is true, and never past 10,000; the time to resolve is worked out',async()=>{
 sameShape(pagerduty,pagerdutySpec);assert.equal(pagerdutySpec.access.keyEnv,'PAGERDUTY_API_KEY');
 const KEY=made('pd','3a2b'),pd=o=>exitsOf({key:KEY,keyName:'PAGERDUTY_API_KEY',...o}),B='https://api.pagerduty.com/';
 const ref=(id,summary,type)=>({id,type:type+'_reference',summary,self:B+type+'s/'+id,html_url:'https://acme.pagerduty.example/'+id});
 const inc=(n,more)=>({id:'PT4KHL'+n,type:'incident',summary:'[#'+n+'] The server is on fire.',incident_number:n,title:'The server is on fire.',status:'resolved',urgency:'high',priority:{id:'P53ZZH5',summary:'P2'},service:ref('PIJ90N7','Checkout','service'),escalation_policy:ref('PT20YPA','Engineering','escalation_policy'),
  teams:[ref('PQ9K7I8','Platform','team'),ref('PQ9K7I9','Payments','team')],assignments:[{at:'2026-12-01T10:01:00Z',assignee:ref('PXPGF42','Earline Greenholt','user')},{at:'2026-12-01T10:02:00Z',assignee:ref('PAM4FGS','Bo Diaz','user')}],alert_counts:{all:3,triggered:0,resolved:3},incident_key:'srv01/HTTP',
  created_at:'2026-12-01T10:00:00Z',updated_at:'2026-12-01T10:45:30Z',last_status_change_at:'2026-12-01T10:45:30Z',resolved_at:'2026-12-01T10:45:30Z',html_url:'https://acme.pagerduty.example/incidents/PT4KHL'+n,...more});
 let x=pd({json:async url=>q(url).get('offset')==='0'?{incidents:Array.from({length:100},(_,i)=>inc(i+1)),limit:100,offset:0,more:true,total:null}:{incidents:[inc(101,{status:'triggered',resolved_at:null,priority:null,teams:[],assignments:[],alert_counts:undefined})],limit:100,offset:100,more:false,total:null}});
 let r=await run(pagerduty,'incidents',{status:'resolved',urgency:'high',service:'PIJ90N7',since:'2026-11-01',until:'2026-12-02T00:00:00Z'},x);assert.equal(r.rows.length,101);described(pagerduty,pagerdutySpec,'incidents',r.rows);plain(r.rows);
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['limit=100','offset=0','service_ids[]=PIJ90N7','since=2026-11-01T00:00:00Z','sort_by=created_at:desc','statuses[]=resolved','time_zone=UTC','until=2026-12-02T00:00:00Z','urgencies[]=high']);
 assert.deepEqual(x.calls.map(c=>path(c.url)+'#'+q(c.url).get('offset')),['/incidents#0','/incidents#100']);
 assert.ok(x.calls.every(c=>c.url.startsWith(B)&&c.o.headers.Authorization==='Token token='+KEY&&c.o.headers.Accept==='application/vnd.pagerduty+json;version=2'&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'PT4KHL1',number:1,title:'The server is on fire.',status:'resolved',urgency:'high',priority:'P2',service:'Checkout',service_id:'PIJ90N7',escalation_policy:'Engineering',teams:'Platform, Payments',assigned_to:'Earline Greenholt, Bo Diaz',alerts:3,incident_key:'srv01/HTTP',
  created_at:'2026-12-01T10:00:00Z',updated_at:'2026-12-01T10:45:30Z',last_status_change_at:'2026-12-01T10:45:30Z',resolved_at:'2026-12-01T10:45:30Z',minutes_to_resolve:45.5,url:'https://acme.pagerduty.example/incidents/PT4KHL1'});
 assert.deepEqual([r.rows[100].status,r.rows[100].resolved_at,r.rows[100].minutes_to_resolve,r.rows[100].priority,r.rows[100].teams,r.rows[100].assigned_to,r.rows[100].alerts],['triggered',null,null,null,null,null,null]);
 // the reading stops at 10,000 even while more is true: 100 requests, the last at offset 9,900
 x=pd({json:async url=>({incidents:Array.from({length:100},(_,i)=>inc(Number(q(url).get('offset'))+i)),more:true})});r=await run(pagerduty,'incidents',{count:10000},x);assert.equal(r.rows.length,10000);assert.equal(x.calls.length,100);assert.equal(q(x.calls[99].url).get('offset'),'9900');
 await assert.rejects(run(pagerduty,'incidents',{count:10001},pd({})),/Invalid arguments/);
 // services
 x=pd({json:async()=>({services:[{id:'PIJ90N7',name:'Checkout',status:'active',escalation_policy:ref('PT20YPA','Engineering','escalation_policy'),teams:[ref('PQ9K7I8','Platform','team')],alert_creation:'create_alerts_and_incidents',auto_resolve_timeout:14400,acknowledgement_timeout:null,integrations:[{id:'PQ12345'},{id:'PQ12346'}],
  created_at:'2025-11-06T11:12:51-05:00',html_url:'https://acme.pagerduty.example/services/PIJ90N7'}],limit:100,offset:0,more:false})});
 r=await run(pagerduty,'services',{search:'check'},x);described(pagerduty,pagerdutySpec,'services',r.rows);plain(r.rows);assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['limit=100','offset=0','query=check','sort_by=name','time_zone=UTC']);
 assert.deepEqual(r.rows,[{id:'PIJ90N7',name:'Checkout',status:'active',escalation_policy:'Engineering',teams:'Platform',alert_creation:'create_alerts_and_incidents',auto_resolve_seconds:14400,acknowledgement_timeout_seconds:null,integrations:2,created_at:'2025-11-06T11:12:51-05:00',url:'https://acme.pagerduty.example/services/PIJ90N7'}]);
 // on-calls: one who is always on call has no schedule, start or end
 x=pd({json:async()=>({oncalls:[{user:ref('PT23IWX','Tim Wright','user'),schedule:ref('PI7DH85','Daily Engineering Rotation','schedule'),escalation_policy:ref('PT20YPA','Engineering','escalation_policy'),escalation_level:2,start:'2026-12-24T00:00:00Z',end:'2026-12-25T00:00:00Z'},
  {user:ref('PAM4FGS','Bo Diaz','user'),schedule:null,escalation_policy:ref('PT20YPA','Engineering','escalation_policy'),escalation_level:1,start:null,end:null}],limit:100,offset:0,more:false})});
 r=await run(pagerduty,'oncalls',{since:'2026-12-24',until:'2026-12-31'},x);described(pagerduty,pagerdutySpec,'oncalls',r.rows);plain(r.rows);assert.deepEqual([path(x.calls[0].url),q(x.calls[0].url).get('since'),q(x.calls[0].url).get('until')],['/oncalls','2026-12-24T00:00:00Z','2026-12-31T00:00:00Z']);
 assert.deepEqual(r.rows[0],{user:'Tim Wright',user_id:'PT23IWX',schedule:'Daily Engineering Rotation',schedule_id:'PI7DH85',escalation_policy:'Engineering',escalation_policy_id:'PT20YPA',escalation_level:2,start:'2026-12-24T00:00:00Z',end:'2026-12-25T00:00:00Z'});
 assert.deepEqual([r.rows[1].schedule,r.rows[1].schedule_id,r.rows[1].start,r.rows[1].end,r.rows[1].escalation_level],[null,null,null,null,1]);
 // refusals
 await assert.rejects(run(pagerduty,'services',{},pd({json:async()=>{throw refusal(401);}})),/did not accept the key/);
 await assert.rejects(run(pagerduty,'services',{},pd({json:async()=>{throw refusal(402);}})),/plan leaves out/);
 await assert.rejects(run(pagerduty,'oncalls',{},pd({json:async()=>{throw refusal(403);}})),/may not read oncalls/);
 await assert.rejects(run(pagerduty,'incidents',{},pd({json:async()=>{throw refusal(400);}})),/longer than six months/);
 await assert.rejects(run(pagerduty,'incidents',{},pd({json:async()=>{throw refusal(429);}})),/too fast.*960 requests a minute/);
 await assert.rejects(run(pagerduty,'incidents',{},pd({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(pagerduty,'incidents',{},pd({json:async()=>({error:{}})})),/did not answer with a list of incidents/);
 await assert.rejects(run(pagerduty,'incidents',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(pagerduty,'incidents',{status:'open'},pd({})),/Invalid arguments/);
 await assert.rejects(run(pagerduty,'incidents',{service:'checkout service'},pd({})),/Invalid arguments/);
});

test('datadog: an access token goes alone as Bearer to the organisation\'s own site; monitors are walked by id until an answer is empty, dashboards by start; another site is asked only if Datadog names it',async()=>{
 sameShape(datadog,datadogSpec);assert.equal(datadogSpec.access.keyEnv,'DATADOG_ACCESS_TOKEN');assert.deepEqual(datadogSpec.access.settings,['site?']);
 const KEY=made('ddx','1f0e'),dd=o=>exitsOf({key:KEY,keyName:'DATADOG_ACCESS_TOKEN',...o});
 const mon=(id,more)=>({id,name:'Checkout errors',type:'query alert',query:'avg(last_5m):sum:shop.errors{env:prod} > 10',message:'Errors are up @slack-ops',tags:['service:checkout','team:payments'],priority:2,overall_state:'Alert',creator:{name:'Ann Lee',email:'ann@acme.example',handle:'ann@acme.example',id:7},multi:false,draft_status:'published',
  created:'2026-01-05T09:00:00.000000+00:00',modified:'2026-12-01T09:00:00.000000+00:00',options:{notify_no_data:false},org_id:1,restricted_roles:null,...more});
 let x=dd({json:async url=>{const from=Number(q(url).get('id_offset'));return from===0?[mon(11),mon(12)]:from===12?[mon(20,{overall_state:'OK',tags:[],priority:null,creator:null,multi:true})]:[];}});
 let r=await run(datadog,'monitors',{name:'checkout',tags:'env:prod',monitor_tags:'service:checkout'},x);assert.equal(r.rows.length,3);described(datadog,datadogSpec,'monitors',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url.split('?')[0]+'#'+q(c.url).get('id_offset')),['0','12','20'].map(n=>'https://api.datadoghq.com/api/v1/monitor#'+n));
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['id_offset=0','monitor_tags=service:checkout','name=checkout','tags=env:prod']);
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer '+KEY&&c.o.headers['DD-API-KEY']===undefined&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'11',name:'Checkout errors',type:'query alert',query:'avg(last_5m):sum:shop.errors{env:prod} > 10',message:'Errors are up @slack-ops',state:'Alert',priority:2,tags:'service:checkout, team:payments',creator:'Ann Lee',creator_email:'ann@acme.example',multi:false,draft_status:'published',
  created_at:'2026-01-05T09:00:00.000000+00:00',modified_at:'2026-12-01T09:00:00.000000+00:00'});
 assert.deepEqual([r.rows[2].id,r.rows[2].state,r.rows[2].tags,r.rows[2].priority,r.rows[2].creator,r.rows[2].multi],['20','OK',null,null,null,true]);
 // an answer that does not move on (the same ids again) ends the reading rather than going round
 x=dd({json:async()=>[mon(11),mon(12)]});r=await run(datadog,'monitors',{},x);assert.equal(x.calls.length,2);
 // dashboards: two pages by start, at the site of the connection
 const dash=(i,more)=>({id:'abc-def-'+i,title:'Shop '+i,description:'Orders and errors',layout_type:'ordered',author_handle:'ann@acme.example',url:'/dashboard/abc-def-'+i+'/shop',is_read_only:false,created_at:'2026-02-01T10:00:00.000000+00:00',modified_at:'2026-12-02T10:00:00.000000+00:00',...more});
 x=dd({settings:{site:'datadoghq.eu'},json:async url=>({dashboards:q(url).get('start')==='0'?Array.from({length:100},(_,i)=>dash(i+1)):[dash(101,{description:null,layout_type:'free'})]})});
 r=await run(datadog,'dashboards',{shared:true},x);assert.equal(r.rows.length,101);described(datadog,datadogSpec,'dashboards',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['0','100'].map(n=>'https://api.datadoghq.eu/api/v1/dashboard?count=100&start='+n+'&filter%5Bshared%5D=true'));
 assert.deepEqual(r.rows[0],{id:'abc-def-1',title:'Shop 1',description:'Orders and errors',layout:'ordered',author:'ann@acme.example',url:'/dashboard/abc-def-1/shop',created_at:'2026-02-01T10:00:00.000000+00:00',modified_at:'2026-12-02T10:00:00.000000+00:00'});
 assert.deepEqual([r.rows[100].description,r.rows[100].layout],[null,'free']);
 // the site: the address people sign in at is taken down to its site; one Datadog does not name is not asked
 x=dd({settings:{site:'https://app.us5.datadoghq.com/monitors'},json:async()=>({dashboards:[]})});await run(datadog,'dashboards',{},x);assert.ok(x.calls[0].url.startsWith('https://api.us5.datadoghq.com/api/v1/dashboard?'));assert.equal(q(x.calls[0].url).get('filter[shared]'),null);
 for(const site of ['datadoghq.example','evil.example/datadoghq.com','us9.datadoghq.com']){x=dd({settings:{site}});await assert.rejects(run(datadog,'dashboards',{},x),/"site" of a Datadog connection is one of/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(datadog,'monitors',{},dd({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(datadog,'monitors',{},dd({json:async()=>{throw refusal(403);}})),/may not read monitors.*monitors_read/);
 await assert.rejects(run(datadog,'dashboards',{},dd({json:async()=>{throw refusal(403);}})),/dashboards_read/);
 await assert.rejects(run(datadog,'monitors',{},dd({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(datadog,'monitors',{},dd({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(datadog,'monitors',{},dd({json:async()=>({errors:['x']})})),/did not answer with a list of monitors/);
 await assert.rejects(run(datadog,'dashboards',{},dd({json:async()=>[]})),/did not answer with a list of dashboards/);
 await assert.rejects(run(datadog,'monitors',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(datadog,'monitors',{count:0},dd({})),/Invalid arguments/);
});
