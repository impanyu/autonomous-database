import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Mixpanel and PostHog, asked per user: a user's own project as plain rows. No account is ever asked here: each
// operation runs against a stand-in for what the platform hands a source's code, answering in the shapes the
// publishers document. All keys, ids and names below are made up. The two sources are loaded as they are written
// (their provider and their spec), not through the library's list, and run as the library runs one: the arguments
// checked, the door set for what is sent as a body.
const {at}=scratch('product-analytics-test');
const {PublicHttpError}=await at('sources/http'),{specProblems}=await at('sources/spec'),{parseToolArgs}=await at('sources/base'),{throughDoor}=await at('sources/door');
const {mixpanel}=await at('sources/providers/mixpanel'),{mixpanelSpec}=await at('sources/specs/mixpanel'),{posthog}=await at('sources/providers/posthog'),{posthogSpec}=await at('sources/specs/posthog');
const exitsOf=({key,keyName,settings={},json,post,text})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},post:async(url,body,o)=>{calls.push({how:'post',url,body,o});return (post||no('post'))(url,body,o,calls.length);},text:async(url,o)=>{calls.push({how:'text',url,o});return (text||no('text'))(url,o,calls.length);},raw:no('raw'),download:no('download')}};};
const run=(provider,operation,params,exits)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);const args=parseToolArgs(provider.id,tool,params);
 return throughDoor({text:(u,o)=>exits.http.text(u,o),post:(u,b,o)=>exits.http.post(u,b,o),download:(u,f,o)=>exits.http.download(u,f,o)},()=>tool.run(args,{http:{json:exits.http.json,text:exits.http.text},env:exits.env,settings:exits.settings||{}}));};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams,where=url=>{const u=new URL(url);return u.origin+u.pathname;};
// A source is whole when its description has no gap, every operation described has code and the other way round,
// takes the arguments described, and gives exactly the fields described.
const whole=(provider,spec,rowsOf)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(provider.id,spec.id);
 assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools){const o=spec.operations[t.name];assert.deepEqual(Object.keys(t.args).sort(),Object.keys(o.params).sort(),t.name+': arguments');
  assert.deepEqual(Object.keys(rowsOf[t.name][0]).sort(),o.returns.fields.map(f=>f.name).sort(),t.name+': fields');
  for(const e of o.examples)parseToolArgs(provider.id,t,e.args);}
 assert.ok(spec.check.expect.fields.every(f=>spec.operations[spec.check.operation].returns.fields.some(x=>x.name===f)));};

test('mixpanel: the service account goes as Basic auth with the project on every request; counts by day fill the days an event did not happen on; raw events come line by line as plain rows; the region picks the hosts',async()=>{
 const KEY='svc-made-up.abc123.mp-service-account:secretMadeUp0123456789',BASIC='Basic '+Buffer.from(KEY).toString('base64');
 const mp=o=>exitsOf({key:KEY,keyName:'MIXPANEL_SERVICE_ACCOUNT',settings:{project:'3456789'},...o}),seen={};
 const answer=async url=>{const p=new URL(url).pathname;
  if(p==='/api/query/events/top')return {events:[{amount:75,event:'pages',percent_change:-0.20209602478821687},{amount:2,event:'funnel',percent_change:1}],type:q(url).get('type')};
  if(p==='/api/query/events')return {data:{series:['2026-12-02','2026-12-01','2026-12-03'],values:Object.fromEntries(JSON.parse(q(url).get('event')).map((e,i)=>[e,i?{'2026-12-02':1}:{'2026-12-01':6,'2026-12-02':4,'2026-12-03':5}]))},legend_size:2};
  throw new Error('the stand-in has no answer for '+url);};
 let x=mp({json:answer});let r=await run(mixpanel,'events_by_day',{events:['Signed up','Purchase'],since:'2026-12-01',until:'2026-12-03',type:'unique'},x);seen.events_by_day=r.rows;
 assert.equal(x.calls.length,1);assert.equal(where(x.calls[0].url),'https://mixpanel.com/api/query/events');
 assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['event=["Signed up","Purchase"]','from_date=2026-12-01','project_id=3456789','to_date=2026-12-03','type=unique','unit=day']);
 assert.ok(x.calls.every(c=>c.o.headers.Authorization===BASIC&&c.o.noCache===true&&!c.url.includes('secretMadeUp')&&!c.url.includes('svc-made-up')));
 assert.deepEqual(r.rows,[{event:'Signed up',day:'2026-12-01',count:6},{event:'Signed up',day:'2026-12-02',count:4},{event:'Signed up',day:'2026-12-03',count:5},{event:'Purchase',day:'2026-12-01',count:0},{event:'Purchase',day:'2026-12-02',count:1},{event:'Purchase',day:'2026-12-03',count:0}]);
 // no events named: today's ten most common are asked for first; the period left out is thirty days ending today
 x=mp({json:answer,settings:{project:'3456789',region:'EU'}});r=await run(mixpanel,'events_by_day',{},x);assert.deepEqual(x.calls.map(c=>where(c.url)),['https://eu.mixpanel.com/api/query/events/top','https://eu.mixpanel.com/api/query/events']);
 assert.deepEqual([q(x.calls[0].url).get('limit'),q(x.calls[0].url).get('type'),q(x.calls[1].url).get('event'),q(x.calls[1].url).get('type')],['10','general','["pages","funnel"]','general']);
 const today=new Date().toISOString().slice(0,10);assert.equal(q(x.calls[1].url).get('to_date'),today);assert.equal((Date.parse(today)-Date.parse(q(x.calls[1].url).get('from_date')))/864e5,29);assert.equal(r.rows.length,6);
 x=mp({json:answer});r=await run(mixpanel,'top_events',{count:5,type:'average'},x);seen.top_events=r.rows;assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['limit=5','project_id=3456789','type=average']);
 assert.deepEqual(r.rows,[{rank:1,event:'pages',count:75,change:-0.20209602478821687},{rank:2,event:'funnel',count:2,change:1}]);
 const lines=[{event:'Signed up',properties:{time:1602611311,distinct_id:'user-1',$insert_id:'hpuDmadeup',mp_processing_time_ms:1602625711874,$city:'Lyon',$region:'Rhône',mp_country_code:'FR',$browser:'Firefox',$os:'Linux',$current_url:'https://acme.example/join',$referring_domain:'news.example',mp_lib:'web',plan:'pro',seats:3}},
  {event:'Purchase',properties:{time:1602611312000,$user_id:'user-2',$device:'iPhone'}},{event:'Ping',properties:{}}].map(l=>JSON.stringify(l)).join('\n')+'\n';
 x=mp({text:async()=>lines,settings:{project:'3456789',region:'in'}});r=await run(mixpanel,'events',{since:'2026-12-20',until:'2026-12-21',events:['Signed up','Purchase','Ping'],count:3},x);seen.events=r.rows;
 assert.equal(x.calls.length,1);assert.equal(where(x.calls[0].url),'https://data-in.mixpanel.com/api/2.0/export');assert.equal(x.calls[0].o.headers.Authorization,BASIC);assert.equal(x.calls[0].o.noCache,true);
 assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['event=["Signed up","Purchase","Ping"]','from_date=2026-12-20','limit=3','project_id=3456789','to_date=2026-12-21']);
 assert.deepEqual(r.rows,[{event:'Signed up',time:'2020-10-13T17:48:31.000Z',distinct_id:'user-1',insert_id:'hpuDmadeup',city:'Lyon',region:'Rhône',country:'FR',browser:'Firefox',os:'Linux',device:null,url:'https://acme.example/join',referring_domain:'news.example',library:'web',properties:'{"mp_processing_time_ms":1602625711874,"plan":"pro","seats":3}'},
  {event:'Purchase',time:'2020-10-13T17:48:32.000Z',distinct_id:'user-2',insert_id:null,city:null,region:null,country:null,browser:null,os:null,device:'iPhone',url:null,referring_domain:null,library:null,properties:'{"$user_id":"user-2"}'},
  {event:'Ping',time:null,distinct_id:null,insert_id:null,city:null,region:null,country:null,browser:null,os:null,device:null,url:null,referring_domain:null,library:null,properties:null}]);
 x=mp({text:async()=>lines});r=await run(mixpanel,'events',{count:2},x);assert.equal(r.rows.length,2);assert.equal(where(x.calls[0].url),'https://data.mixpanel.com/api/2.0/export');assert.equal(q(x.calls[0].url).get('event'),null);
 assert.equal((Date.parse(q(x.calls[0].url).get('to_date'))-Date.parse(q(x.calls[0].url).get('from_date')))/864e5,6);
 assert.deepEqual((await run(mixpanel,'events',{},mp({text:async()=>''}))).rows,[]);await assert.rejects(run(mixpanel,'events',{},mp({text:async()=>'<html>'})),/lines of JSON/);
 whole(mixpanel,mixpanelSpec,seen);assert.deepEqual(mixpanelSpec.access.settings,['project','region?']);assert.equal(mixpanelSpec.access.keyEnv,'MIXPANEL_SERVICE_ACCOUNT');
 for(const [status,says] of [[400,/did not take the question/],[401,/did not accept the service account/],[403,/needs a role in that project/],[404,/check the settings/],[429,/asked too fast/]]){
  await assert.rejects(run(mixpanel,'top_events',{},mp({json:async()=>{throw refusal(status);}})),says);await assert.rejects(run(mixpanel,'events',{},mp({text:async()=>{throw refusal(status);}})),says);}
 await assert.rejects(run(mixpanel,'top_events',{},mp({json:async()=>{throw refusal(500);}})),/HTTP 500/);
 await assert.rejects(run(mixpanel,'top_events',{},exitsOf({keyName:'MIXPANEL_SERVICE_ACCOUNT',settings:{project:'1'}})),/user's own key/);await assert.rejects(run(mixpanel,'top_events',{},mp({key:'no-colon-here'})),/joined by a colon/);
 await assert.rejects(run(mixpanel,'top_events',{},mp({settings:{}})),/does not say which project/);await assert.rejects(run(mixpanel,'top_events',{},mp({settings:{project:'3456789',region:'mars'}})),/us, eu or in/);
 await assert.rejects(run(mixpanel,'events_by_day',{since:'2026-12-05',until:'2026-12-01'},mp({})),/is after until/);await assert.rejects(async()=>run(mixpanel,'events_by_day',{since:'yesterday'},mp({})));await assert.rejects(async()=>run(mixpanel,'events',{count:10001},mp({})));
 assert.equal(mixpanel.available(n=>n==='MIXPANEL_SERVICE_ACCOUNT'?'a:b':undefined),true);assert.equal(mixpanel.available(()=>undefined),false);
});

test('posthog: the key goes as Bearer to the host of the settings; events and daily counts are one SELECT sent as a body, with what the user said kept apart as values; persons and insights are read page by page as plain rows',async()=>{
 const KEY='phx_made_up_0123456789abcdef',ph=o=>exitsOf({key:KEY,keyName:'POSTHOG_PERSONAL_API_KEY',settings:{project:'12345'},...o}),seen={};
 const sent=x=>x.calls.every(c=>c.o.headers.Authorization==='Bearer '+KEY&&!c.url.includes('made_up')&&(c.how==='post'?!JSON.stringify(c.body).includes('made_up'):c.o.noCache===true));
 const ev=[['0193-uuid-1','$pageview','2026-12-22T10:00:00.123000Z','user-1','p-uuid-1','amy@acme.example','https://acme.example/pricing?x=1','/pricing','acme.example','Chrome','Mac OS X','Desktop','www.google.com','newsletter','web','{"$current_url":"https://acme.example/pricing?x=1","plan":"pro"}'],
  ['0193-uuid-2','user signed up','2026-12-21 09:30:00','anon-2','p-uuid-2',null,null,null,null,null,null,null,null,null,'posthog-node',{plan:'free'}],['0193-uuid-3','ping','2026-12-20T00:00:00+01:00','anon-3',null,'','','','','','','','','','','{}']];
 let x=ph({post:async()=>({columns:['uuid','event'],results:ev,hasMore:null})});let r=await run(posthog,'events',{event:"it's \"odd\"",distinct_id:'user-1',since:'2026-12-20',until:'2026-12-23T12:00:00Z',count:250},x);seen.events=r.rows;
 assert.equal(x.calls.length,1);assert.equal(x.calls[0].how,'post');assert.equal(x.calls[0].url,'https://us.posthog.com/api/projects/12345/query/');assert.ok(sent(x));
 const body=x.calls[0].body;assert.deepEqual(Object.keys(body),['query']);assert.equal(body.query.kind,'HogQLQuery');
 assert.equal(body.query.query,'SELECT uuid, event, timestamp, distinct_id, person_id, person.properties.email, properties.$current_url, properties.$pathname, properties.$host, properties.$browser, properties.$os, properties.$device_type, properties.$referring_domain, properties.utm_source, properties.$lib, properties FROM events WHERE timestamp >= {since} AND timestamp < {until} AND event = {event} AND distinct_id = {distinct_id} ORDER BY timestamp DESC LIMIT 250');
 // what the user said never becomes part of the SELECT: it travels beside it
 assert.deepEqual(body.query.values,{since:'2026-12-20 00:00:00',until:'2026-12-23 12:00:00',event:"it's \"odd\"",distinct_id:'user-1'});assert.ok(!/OFFSET|odd|user-1/i.test(body.query.query));
 assert.deepEqual(r.rows,[{id:'0193-uuid-1',event:'$pageview',timestamp:'2026-12-22T10:00:00.123Z',distinct_id:'user-1',person_id:'p-uuid-1',email:'amy@acme.example',url:'https://acme.example/pricing?x=1',path:'/pricing',host:'acme.example',browser:'Chrome',os:'Mac OS X',device_type:'Desktop',referring_domain:'www.google.com',utm_source:'newsletter',library:'web',properties:'{"$current_url":"https://acme.example/pricing?x=1","plan":"pro"}'},
  {id:'0193-uuid-2',event:'user signed up',timestamp:'2026-12-21T09:30:00.000Z',distinct_id:'anon-2',person_id:'p-uuid-2',email:null,url:null,path:null,host:null,browser:null,os:null,device_type:null,referring_domain:null,utm_source:null,library:'posthog-node',properties:'{"plan":"free"}'},
  {id:'0193-uuid-3',event:'ping',timestamp:'2026-12-19T23:00:00.000Z',distinct_id:'anon-3',person_id:null,email:null,url:null,path:null,host:null,browser:null,os:null,device_type:null,referring_domain:null,utm_source:null,library:null,properties:null}]);
 // nothing said: the last seven days, five hundred at most, on the host of the settings (a pasted address is read as its host)
 x=ph({post:async()=>({results:[]}),settings:{project:'12345',host:'https://EU.posthog.com/project/12345'}});r=await run(posthog,'events',{},x);assert.deepEqual(r.rows,[]);assert.equal(x.calls[0].url,'https://eu.posthog.com/api/projects/12345/query/');
 assert.match(x.calls[0].body.query.query,/WHERE timestamp >= \{since\} ORDER BY timestamp DESC LIMIT 500$/);assert.deepEqual(Object.keys(x.calls[0].body.query.values),['since']);
 assert.ok(Math.abs(Date.now()-7*864e5-Date.parse(x.calls[0].body.query.values.since.replace(' ','T')+'Z'))<60_000);
 x=ph({post:async()=>({results:[['2026-12-02',4],['2026-12-04T00:00:00Z','7']]}),settings:{project:'12345',host:'posthog.acme.example'}});r=await run(posthog,'trend',{event:'user signed up',since:'2026-12-01',until:'2026-12-05'},x);seen.trend=r.rows;
 assert.equal(x.calls[0].url,'https://posthog.acme.example/api/projects/12345/query/');assert.ok(sent(x));
 assert.equal(x.calls[0].body.query.query,'SELECT toDate(timestamp) AS day, count() AS events FROM events WHERE event = {event} AND timestamp >= {since} AND timestamp < {until} GROUP BY day ORDER BY day LIMIT 5000');
 assert.deepEqual(x.calls[0].body.query.values,{event:'user signed up',since:'2026-12-01 00:00:00',until:'2026-12-05 00:00:00'});
 assert.deepEqual(r.rows,[['2026-12-01',0],['2026-12-02',4],['2026-12-03',0],['2026-12-04',7]].map(([day,count])=>({day,event:'user signed up',count})));
 x=ph({post:async()=>({results:[]})});r=await run(posthog,'trend',{event:'$pageview'},x);assert.ok(r.rows.length===31||r.rows.length===30);assert.ok(r.rows.every(d=>d.count===0));assert.equal(r.rows.at(-1).day,new Date().toISOString().slice(0,10));
 const person=(n,more)=>({id:n,uuid:'p-uuid-'+n,name:'person'+n+'@acme.example',distinct_ids:['user-'+n,'anon-'+n],properties:{email:'person'+n+'@acme.example',plan:'pro'},created_at:'2026-11-0'+n+'T08:00:00.000000Z',last_seen_at:'2026-12-2'+n+'T08:00:00Z',...more});
 x=ph({json:async url=>q(url).get('offset')?{count:3,next:null,previous:'p',results:[person(3,{name:'0193-anon',distinct_ids:['anon-3'],properties:{},last_seen_at:null})]}:{count:3,next:'https://elsewhere.example/api/projects/1/persons/?offset=100&limit=100',previous:null,results:[person(1,{}),person(2,{})]}});
 r=await run(posthog,'persons',{search:'acme.example',count:150},x);seen.persons=r.rows;assert.equal(x.calls.length,2);assert.ok(sent(x));
 // the next page is asked for at the same place with offset: the address the answer gives is not followed
 assert.ok(x.calls.every(c=>c.how==='json'&&where(c.url)==='https://us.posthog.com/api/projects/12345/persons/'));assert.deepEqual(x.calls.map(c=>[...q(c.url)].sort().map(e=>e.join('=')).join('&')),['limit=100&search=acme.example','limit=100&offset=100&search=acme.example']);
 assert.deepEqual(r.rows,[{id:'p-uuid-1',name:'person1@acme.example',email:'person1@acme.example',distinct_ids:'user-1, anon-1',created_at:'2026-11-01T08:00:00.000Z',last_seen_at:'2026-12-21T08:00:00.000Z',properties:'{"email":"person1@acme.example","plan":"pro"}'},
  {id:'p-uuid-2',name:'person2@acme.example',email:'person2@acme.example',distinct_ids:'user-2, anon-2',created_at:'2026-11-02T08:00:00.000Z',last_seen_at:'2026-12-22T08:00:00.000Z',properties:'{"email":"person2@acme.example","plan":"pro"}'},
  {id:'p-uuid-3',name:'0193-anon',email:null,distinct_ids:'anon-3',created_at:'2026-11-03T08:00:00.000Z',last_seen_at:null,properties:null}]);
 x=ph({json:async()=>({next:'more',results:[person(1,{}),person(2,{})]})});r=await run(posthog,'persons',{email:'person1@acme.example',distinct_id:'user-1',count:1},x);assert.equal(r.rows.length,1);assert.equal(x.calls.length,1);assert.deepEqual([q(x.calls[0].url).get('email'),q(x.calls[0].url).get('distinct_id')],['person1@acme.example','user-1']);
 const insight=(n,more)=>({id:n,short_id:'sh0rt'+n,name:'Insight '+n,derived_name:null,description:null,query:{kind:'InsightVizNode',source:{kind:'TrendsQuery',series:[]}},tags:[],favorited:false,created_by:{id:7,first_name:'Amy',last_name:'Lee',email:'amy@acme.example'},created_at:'2026-10-01T09:00:00Z',last_modified_at:'2026-12-01T09:00:00Z',last_refresh:null,result:[{huge:true}],...more});
 x=ph({json:async()=>({count:4,next:null,previous:null,results:[insight(1,{description:'Sign-ups a week',tags:['growth','kpi'],favorited:true,last_refresh:'2026-12-22T06:00:00.000000Z'}),insight(2,{name:null,derived_name:'Pageview count',query:{kind:'InsightVizNode',source:{kind:'FunnelsQuery'}},created_by:{first_name:'',last_name:'',email:'bo@acme.example'}}),
  insight(3,{name:'',query:{kind:'DataVisualizationNode',source:{kind:'HogQLQuery',query:'select 1'}},created_by:null}),insight(4,{query:null})]})});
 r=await run(posthog,'insights',{search:'sign'},x);seen.insights=r.rows;assert.equal(x.calls.length,1);assert.ok(sent(x));assert.equal(where(x.calls[0].url),'https://us.posthog.com/api/projects/12345/insights/');
 assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['limit=100','saved=true','search=sign']);
 assert.deepEqual(r.rows[0],{id:'1',short_id:'sh0rt1',name:'Insight 1',description:'Sign-ups a week',kind:'trends',tags:'growth, kpi',favorited:true,created_by:'Amy Lee',created_at:'2026-10-01T09:00:00.000Z',last_modified_at:'2026-12-01T09:00:00.000Z',last_refresh:'2026-12-22T06:00:00.000Z'});
 assert.deepEqual(r.rows.map(i=>[i.id,i.name,i.kind,i.created_by,i.tags,i.last_refresh]),[['1','Insight 1','trends','Amy Lee','growth, kpi','2026-12-22T06:00:00.000Z'],['2','Pageview count','funnels','bo@acme.example',null,null],['3',null,'sql',null,null,null],['4','Insight 4',null,'Amy Lee',null,null]]);
 whole(posthog,posthogSpec,seen);assert.deepEqual(posthogSpec.access.settings,['project','host?']);assert.equal(posthogSpec.access.keyEnv,'POSTHOG_PERSONAL_API_KEY');
 // nothing but the query endpoint is ever sent a body, and nothing here is written
 for(const [status,says] of [[400,/did not take the question/],[401,/did not accept the key/],[403,/needs the scope insight:read/],[404,/check the settings/],[429,/asked too fast/]])await assert.rejects(run(posthog,'insights',{},ph({json:async()=>{throw refusal(status);}})),says);
 await assert.rejects(run(posthog,'persons',{},ph({json:async()=>{throw refusal(403);}})),/person:read/);await assert.rejects(run(posthog,'events',{},ph({post:async()=>{throw refusal(403);}})),/query:read/);await assert.rejects(run(posthog,'trend',{event:'x'},ph({post:async()=>{throw refusal(429);}})),/hourly allowance/);
 await assert.rejects(run(posthog,'events',{},ph({post:async()=>{throw refusal(500);}})),/HTTP 500/);await assert.rejects(run(posthog,'events',{},ph({post:async()=>({query_status:{id:'q1',team_id:1,complete:false}})})),/still working/);await assert.rejects(run(posthog,'events',{},ph({post:async()=>({})})),/did not answer/);
 await assert.rejects(run(posthog,'insights',{},exitsOf({keyName:'POSTHOG_PERSONAL_API_KEY',settings:{project:'1'}})),/user's own key/);await assert.rejects(run(posthog,'insights',{},ph({settings:{}})),/does not say which project/);
 await assert.rejects(run(posthog,'insights',{},ph({settings:{project:'12345',host:'localhost'}})),/setting "host"/);await assert.rejects(run(posthog,'insights',{},ph({settings:{project:'12345',host:'us.i.posthog.com'}})),/events are sent to/);await assert.rejects(run(posthog,'insights',{},ph({settings:{project:'12345',host:'a@b.example'}})),/setting "host"/);
 await assert.rejects(run(posthog,'trend',{event:'x',since:'2026-12-05',until:'2026-12-01'},ph({})),/not before until/);await assert.rejects(async()=>run(posthog,'trend',{},ph({})));await assert.rejects(async()=>run(posthog,'events',{count:10001},ph({})));
 // run outside a platform's door a query cannot be sent, and says so
 await assert.rejects(posthog.tools.find(t=>t.name==='events').run({},{http:{json:async()=>({})},env:()=>KEY,settings:{project:'12345'}}),/platform's door/);
 assert.equal(posthog.available(n=>n==='POSTHOG_PERSONAL_API_KEY'?'k':undefined),true);assert.equal(posthog.available(()=>undefined),false);
});
