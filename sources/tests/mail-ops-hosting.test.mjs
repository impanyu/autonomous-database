import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Fathom, Postmark, MailerLite, Rollbar, Better Stack and Netlify, asked per user: a business's own site traffic,
// sent mail, mailing list, errors, uptime and site deploys as plain rows. No account is ever asked here: each
// operation runs against a stand-in for what the platform hands a source's code, answering in the shapes the
// publishers document, second page and refusals included. All keys and ids below are made up, and put together as
// the test runs.
const {at}=scratch('mail-ops-hosting-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const [{fathom},{fathomSpec},{postmark},{postmarkSpec},{mailerlite},{mailerliteSpec},{rollbar},{rollbarSpec},{betterstack},{betterstackSpec},{netlify},{netlifySpec}]=await Promise.all(['fathom','postmark','mailerlite','rollbar','betterstack','netlify'].flatMap(n=>[at('sources/providers/'+n),at('sources/specs/'+n)]));
const exitsOf=({key,keyName,settings={},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},text:no('text'),download:no('download')}};};
// As the library's index runs an operation: the parameters checked against the tool's own, then its code with the exits.
const run=async(provider,operation,params,x)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return tool.run(parseToolArgs(provider.id,tool,params),{http:{json:x.http.json},env:x.env,settings:x.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const path=url=>new URL(url).pathname;const pairs=url=>[...q(url)].map(e=>e.join('='));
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

test('fathom: the token goes as Bearer; sites come 100 at a time after the last id while has_more; pageviews are one total or one row per value, the numbers Fathom writes as text made numbers; the pages viewed now',async()=>{
 sameShape(fathom,fathomSpec);assert.equal(fathomSpec.access.keyEnv,'FATHOM_API_TOKEN');assert.equal(fathomSpec.access.settings,undefined);assert.equal(fathomSpec.access.paceMs,6000);
 const KEY=made('fa','7c1d')+made('','e09b'),fa=o=>exitsOf({key:KEY,keyName:'FATHOM_API_TOKEN',...o}),B='https://api.usefathom.com/v1/';
 const site=i=>({id:'SITE'+String(i).padStart(3,'0'),object:'site',name:'Acme '+i,sharing:'none',created_at:'2026-11-01 09:00:00'});
 let x=fa({json:async url=>q(url).get('starting_after')?{object:'list',url:'/v1/sites',has_more:false,data:[{...site(101),sharing:'public',timezone:'Europe/Berlin',share_password:'kept-out'}]}:{object:'list',url:'/v1/sites',has_more:true,data:Array.from({length:100},(_,i)=>site(i+1))}});
 let r=await run(fathom,'sites',{},x);assert.equal(r.rows.length,101);described(fathom,fathomSpec,'sites',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'sites?limit=100',B+'sites?limit=100&starting_after=SITE100']);everyCall(x,KEY,'Authorization','Bearer '+KEY);onlyGets(x);
 assert.deepEqual(r.rows[0],{id:'SITE001',name:'Acme 1',sharing:'none',time_zone:null,created_at:'2026-11-01 09:00:00'});assert.deepEqual(r.rows[100],{id:'SITE101',name:'Acme 101',sharing:'public',time_zone:'Europe/Berlin',created_at:'2026-11-01 09:00:00'});assert.ok(!JSON.stringify(r.rows).includes('kept-out'));
 // has_more that never ends does not loop on the same id
 x=fa({json:async()=>({has_more:true,data:[site(1)]})});r=await run(fathom,'sites',{},x);assert.equal(x.calls.length,2);
 // one total: no grouping, no limit; a day is the whole day
 x=fa({json:async()=>[{pageviews:'1204',visits:'801',uniques:'801',avg_duration:'47.5',bounce_rate:'0.61'}]});
 r=await run(fathom,'pageviews',{site:'CDBUGS',since:'2026-12-01',until:'2026-12-07'},x);described(fathom,fathomSpec,'pageviews',r.rows);plain(r.rows);
 assert.equal(x.calls[0].url.split('?')[0],B+'aggregations');assert.deepEqual(pairs(x.calls[0].url),['entity=pageview','entity_id=CDBUGS','aggregates=pageviews,visits,uniques,avg_duration,bounce_rate','date_from=2026-12-01 00:00:00','date_to=2026-12-07 23:59:59']);
 assert.deepEqual(r.rows,[{site_id:'CDBUGS',grouped_by:null,value:null,pageviews:1204,visits:801,uniques:801,avg_duration:47.5,bounce_rate:0.61}]);
 // grouped: the most viewed first, as many as asked for
 x=fa({json:async()=>[{pathname:'/pricing',pageviews:'310',visits:'250',uniques:'250',avg_duration:'61',bounce_rate:'0.4'},{pathname:'/',pageviews:'12',visits:'',uniques:null,avg_duration:'n/a'}]});
 r=await run(fathom,'pageviews',{site:'CDBUGS',by:'pathname',since:'2026-12-01 08:30:00',count:50},x);described(fathom,fathomSpec,'pageviews',r.rows);plain(r.rows);
 assert.deepEqual(pairs(x.calls[0].url).slice(3),['field_grouping=pathname','sort_by=pageviews:desc','limit=50','date_from=2026-12-01 08:30:00']);
 assert.deepEqual(r.rows[0],{site_id:'CDBUGS',grouped_by:'pathname',value:'/pricing',pageviews:310,visits:250,uniques:250,avg_duration:61,bounce_rate:0.4});assert.deepEqual(r.rows[1],{site_id:'CDBUGS',grouped_by:'pathname',value:'/',pageviews:12,visits:null,uniques:null,avg_duration:null,bounce_rate:null});
 x=fa({json:async()=>[]});await run(fathom,'pageviews',{site:'CDBUGS',by:'country_code'},x);assert.equal(q(x.calls[0].url).get('limit'),'500');assert.equal(q(x.calls[0].url).get('date_from'),null);
 // now
 x=fa({json:async()=>({total:7,content:[{hostname:'https://acme.example',pathname:'/pricing',total:'4'},{hostname:'https://acme.example',pathname:'/',total:3}],referrers:[{referrer_hostname:'https://news.example',referrer_pathname:'',total:'2'}]})});
 r=await run(fathom,'current_visitors',{site:'CDBUGS'},x);described(fathom,fathomSpec,'current_visitors',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'current_visitors?site_id=CDBUGS&detailed=true']);
 assert.deepEqual(r.rows,[{site_id:'CDBUGS',hostname:'https://acme.example',pathname:'/pricing',visitors:4,site_total:7},{site_id:'CDBUGS',hostname:'https://acme.example',pathname:'/',visitors:3,site_total:7}]);
 // what is not a site id, a grouping or a date asks nothing
 for(const bad of [{site:'../sites'},{site:'A B'},{},{site:'CDBUGS',by:'day'},{site:'CDBUGS',since:'12/01/2026'},{site:'CDBUGS',by:'pathname',count:1001}]){x=fa({});await assert.rejects(run(fathom,'pageviews',bad,x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(fathom,'sites',{},fa({json:async()=>{throw refusal(401);}})),/did not accept the token of this connection \(HTTP 401\)/);
 await assert.rejects(run(fathom,'sites',{},fa({json:async()=>{throw refusal(403);}})),/may not read sites/);
 await assert.rejects(run(fathom,'pageviews',{site:'NOPE'},fa({json:async()=>{throw refusal(404);}})),/has no pageviews of site NOPE/);
 await assert.rejects(run(fathom,'pageviews',{site:'CDBUGS'},fa({json:async()=>{throw refusal(400);}})),/did not take the question about pageviews of site CDBUGS/);
 await assert.rejects(run(fathom,'sites',{},fa({json:async()=>{throw refusal(429);}})),/too fast.*600 requests an hour.*Retry-After/);
 await assert.rejects(run(fathom,'sites',{},fa({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(fathom,'sites',{},fa({json:async()=>({error:'x'})})),/did not answer with a list of sites/);
 await assert.rejects(run(fathom,'pageviews',{site:'CDBUGS'},fa({json:async()=>({error:'x'})})),/did not answer with a list of pageviews/);
 await assert.rejects(run(fathom,'current_visitors',{site:'CDBUGS'},fa({json:async()=>null})),/did not answer with a list of current visitors/);
 await assert.rejects(run(fathom,'sites',{},exitsOf({})),/own key: ask through a connection/);
});

test('postmark: the token goes in X-Postmark-Server-Token; messages and bounces come 500 at a time by offset to TotalCount and never past 10,000; the figures are one row, the days a series',async()=>{
 sameShape(postmark,postmarkSpec);assert.equal(postmarkSpec.access.keyEnv,'POSTMARK_SERVER_TOKEN');assert.equal(postmarkSpec.access.settings,undefined);
 const KEY=[made('3f','9a'),made('','c2'),made('','7e'),made('','b0'),made('5d','41')].join('-'),pm=o=>exitsOf({key:KEY,keyName:'POSTMARK_SERVER_TOKEN',...o}),B='https://api.postmarkapp.com/';
 const msg=(i,more)=>({Tag:'Invitation',MessageID:'0ac29aee-e1cd-480d-b08d-4f48548f'+String(i).padStart(4,'0'),MessageStream:'outbound',To:[{Email:'ann@example.org',Name:null},{Email:'bo@example.org',Name:'Bo'}],Cc:[],Bcc:[],Recipients:['ann@example.org','bo@example.org'],ReceivedAt:'2026-12-01T16:33:54.9070259-05:00',From:'"Acme" <hello@acme.example>',Subject:'Welcome',Attachments:[],Status:'Sent',TrackOpens:true,TrackLinks:'HtmlAndText',Metadata:{color:'blue'},Sandboxed:false,...more});
 let x=pm({json:async url=>q(url).get('offset')==='0'?{TotalCount:501,Messages:Array.from({length:500},(_,i)=>msg(i+1))}:{TotalCount:501,Messages:[msg(501,{To:[],Recipients:undefined,Tag:'',Attachments:['a.pdf'],TrackLinks:'None',TrackOpens:false})]}});
 let r=await run(postmark,'messages',{recipient:'ann@example.org',status:'sent',since:'2026-12-01',until:'2026-12-07T23:00:00',tag:'Invitation',stream:'outbound',count:10000},x);assert.equal(r.rows.length,501);described(postmark,postmarkSpec,'messages',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url.split('?')[0]+'#'+q(c.url).get('offset')),['0','500'].map(n=>B+'messages/outbound#'+n));
 assert.deepEqual(pairs(x.calls[0].url),['fromdate=2026-12-01','todate=2026-12-07T23:00:00','tag=Invitation','messagestream=outbound','recipient=ann@example.org','status=sent','count=500','offset=0']);everyCall(x,KEY,'X-Postmark-Server-Token',KEY);onlyGets(x);assert.ok(x.calls.every(c=>c.o.headers.Authorization===undefined));
 assert.deepEqual(r.rows[0],{message_id:'0ac29aee-e1cd-480d-b08d-4f48548f0001',stream:'outbound',tag:'Invitation',from_address:'"Acme" <hello@acme.example>',to_address:'ann@example.org, bo@example.org',recipients:2,subject:'Welcome',status:'Sent',received_at:'2026-12-01T16:33:54.9070259-05:00',track_opens:true,track_links:'HtmlAndText',attachments:0,sandboxed:false});
 assert.deepEqual([r.rows[500].to_address,r.rows[500].recipients,r.rows[500].tag,r.rows[500].attachments,r.rows[500].track_opens],[null,null,null,1,false]);
 // a count stops the reading; a full list is never read past 10,000
 x=pm({json:async()=>({TotalCount:90000,Messages:Array.from({length:500},(_,i)=>msg(i))})});r=await run(postmark,'messages',{},x);assert.equal(x.calls.length,1);assert.equal(r.rows.length,500);assert.deepEqual(pairs(x.calls[0].url),['count=500','offset=0']);
 x=pm({json:async()=>({TotalCount:90000,Messages:Array.from({length:500},(_,i)=>msg(i))})});r=await run(postmark,'messages',{count:10000},x);assert.equal(x.calls.length,20);assert.equal(q(x.calls[19].url).get('offset'),'9500');assert.equal(r.rows.length,10000);
 await assert.rejects(run(postmark,'messages',{count:10001},pm({})),/Invalid arguments/);await assert.rejects(run(postmark,'messages',{status:'processed'},pm({})),/Invalid arguments/);
 // bounces; the dump and content are left behind
 x=pm({json:async()=>({TotalCount:2,Bounces:[{ID:692560173,Type:'HardBounce',TypeCode:1,Name:'Hard bounce',Tag:'Invitation',MessageID:'2c1b63fe-43f2-4db5-91b0-8bdfa44a9316',ServerID:23,MessageStream:'outbound',Description:'The server was unable to deliver your message (ex: unknown user, mailbox not found).',Details:'action: failed',Email:'gone@example.org',From:'hello@acme.example',BouncedAt:'2026-12-02T08:58:33-05:00',DumpAvailable:true,Inactive:true,CanActivate:true,Subject:'SC API5 Test',Content:'Return-Path: <>'},
  {ID:676862817,Type:'SpamComplaint',TypeCode:512,Name:'Spam complaint',Tag:'',MessageID:'623b2e90-82d0-4050-ae9e-2c3a734ba091',MessageStream:'broadcast',Description:'The subscriber explicitly marked this message as spam.',Details:'',Email:'cy@example.org',From:'hello@acme.example',BouncedAt:'2026-12-03T10:00:00-05:00',Inactive:false,CanActivate:false,Subject:''}]})});
 r=await run(postmark,'bounces',{type:'HardBounce',inactive:false,since:'2026-12-01'},x);described(postmark,postmarkSpec,'bounces',r.rows);plain(r.rows);assert.equal(x.calls.length,1);assert.equal(x.calls[0].url.split('?')[0],B+'bounces');
 assert.deepEqual(pairs(x.calls[0].url),['fromdate=2026-12-01','type=HardBounce','inactive=false','count=500','offset=0']);
 assert.deepEqual(r.rows[0],{id:'692560173',type:'HardBounce',type_code:1,name:'Hard bounce',tag:'Invitation',message_id:'2c1b63fe-43f2-4db5-91b0-8bdfa44a9316',stream:'outbound',description:'The server was unable to deliver your message (ex: unknown user, mailbox not found).',details:'action: failed',email:'gone@example.org',from_address:'hello@acme.example',subject:'SC API5 Test',bounced_at:'2026-12-02T08:58:33-05:00',inactive:true,can_activate:true});
 assert.deepEqual([r.rows[1].tag,r.rows[1].details,r.rows[1].subject,r.rows[1].inactive],[null,null,null,false]);assert.ok(!JSON.stringify(r.rows).includes('Return-Path'));
 // the figures; the days
 x=pm({json:async()=>({Sent:615,Bounced:64,SMTPApiErrors:25,BounceRate:10.406,SpamComplaints:10,SpamComplaintsRate:1.626,Opens:166,UniqueOpens:26,Tracked:111,WithLinkTracking:90,WithOpenTracking:51,TotalTrackedLinksSent:60,UniqueLinksClicked:30,TotalClicks:72,WithClientRecorded:14,WithPlatformRecorded:10})});
 r=await run(postmark,'stats',{since:'2026-12-01',until:'2026-12-31',tag:'Invitation'},x);described(postmark,postmarkSpec,'stats',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'stats/outbound?fromdate=2026-12-01&todate=2026-12-31&tag=Invitation']);
 assert.deepEqual(r.rows,[{sent:615,bounced:64,smtp_api_errors:25,bounce_rate:10.406,spam_complaints:10,spam_complaints_rate:1.626,opens:166,unique_opens:26,tracked:111,with_link_tracking:90,with_open_tracking:51,tracked_links_sent:60,unique_links_clicked:30,total_clicks:72}]);
 x=pm({json:async()=>({Sent:0})});r=await run(postmark,'stats',{},x);assert.deepEqual(x.calls.map(c=>c.url),[B+'stats/outbound']);assert.equal(r.rows[0].sent,0);assert.equal(r.rows[0].bounced,null);
 x=pm({json:async()=>({Days:[{Date:'2026-12-01',Sent:140},{Date:'2026-12-02',Sent:160}],Sent:300})});r=await run(postmark,'sent_by_day',{stream:'broadcast'},x);described(postmark,postmarkSpec,'sent_by_day',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'stats/outbound/sends?messagestream=broadcast']);assert.deepEqual(r.rows,[{date:'2026-12-01',sent:140},{date:'2026-12-02',sent:160}]);
 for(const bad of [{since:'yesterday'},{stream:'a b'},{since:'2026-12-01Z'}]){x=pm({});await assert.rejects(run(postmark,'stats',bad,x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(postmark,'messages',{},pm({json:async()=>{throw refusal(401);}})),/did not accept the token of this connection \(HTTP 401\).*account token/);
 await assert.rejects(run(postmark,'bounces',{type:'Nope'},pm({json:async()=>{throw refusal(422);}})),/did not take the question about bounces \(HTTP 422\)/);
 await assert.rejects(run(postmark,'stats',{},pm({json:async()=>{throw refusal(429);}})),/too fast.*no figure/);
 await assert.rejects(run(postmark,'stats',{},pm({json:async()=>{throw refusal(503);}})),e=>e instanceof PublicHttpError&&e.status===503);
 await assert.rejects(run(postmark,'messages',{},pm({json:async()=>({Message:'x'})})),/did not answer with a list of messages/);
 await assert.rejects(run(postmark,'stats',{},pm({json:async()=>({Message:'x'})})),/did not answer with a list of stats/);
 await assert.rejects(run(postmark,'sent_by_day',{},pm({json:async()=>({Sent:1})})),/did not answer with a list of sent counts/);
 await assert.rejects(run(postmark,'messages',{},exitsOf({})),/own key: ask through a connection/);
});

test('mailerlite: the token goes as Bearer; subscribers come 1,000 at a time by the cursor of the answer, campaigns and groups page by page to the last; a rate is a number however it is written; no IP address',async()=>{
 sameShape(mailerlite,mailerliteSpec);assert.equal(mailerliteSpec.access.keyEnv,'MAILERLITE_API_TOKEN');assert.equal(mailerliteSpec.access.settings,undefined);
 const KEY=made('ml','Qx7p')+'.'+made('','Zk2m')+'.'+made('','Hd9s'),ml=o=>exitsOf({key:KEY,keyName:'MAILERLITE_API_TOKEN',...o}),B='https://connect.mailerlite.com/api/';
 const sub=(i,more)=>({id:'318973973637'+String(i).padStart(5,'0'),email:'p'+i+'@example.org',status:'active',source:'api',sent:12,opens_count:6,clicks_count:2,open_rate:50,click_rate:16.67,ip_address:'203.0.113.9',subscribed_at:'2026-11-01 10:00:00',unsubscribed_at:null,created_at:'2026-11-01 10:00:00',updated_at:'2026-12-01 10:00:00',fields:{name:'Ann',last_name:'Lee',company:null,country:'Germany',city:'Berlin',phone:'1',state:null,z_i_p:null},opted_in_at:null,optin_ip:'203.0.113.9',...more});
 let x=ml({json:async url=>q(url).get('cursor')?{data:[sub(1001,{status:'unsubscribed',fields:null,open_rate:{float:0.25,string:'25%'},unsubscribed_at:'2026-12-02 08:00:00'})],links:{},meta:{path:B+'subscribers',per_page:1000,next_cursor:null,prev_cursor:'p'}}:{data:Array.from({length:1000},(_,i)=>sub(i+1)),links:{},meta:{per_page:1000,next_cursor:'cur_2',prev_cursor:null}}});
 let r=await run(mailerlite,'subscribers',{status:'active',count:5000},x);assert.equal(r.rows.length,1001);described(mailerlite,mailerliteSpec,'subscribers',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>pairs(c.url).join('&')),['limit=1000&filter[status]=active','limit=1000&filter[status]=active&cursor=cur_2']);assert.ok(x.calls.every(c=>c.url.split('?')[0]===B+'subscribers'));everyCall(x,KEY,'Authorization','Bearer '+KEY);onlyGets(x);
 assert.deepEqual(r.rows[0],{id:'31897397363700001',email:'p1@example.org',status:'active',source:'api',name:'Ann',last_name:'Lee',company:null,country:'Germany',city:'Berlin',sent:12,opens_count:6,clicks_count:2,open_rate:50,click_rate:16.67,subscribed_at:'2026-11-01 10:00:00',unsubscribed_at:null,created_at:'2026-11-01 10:00:00',updated_at:'2026-12-01 10:00:00'});
 assert.deepEqual([r.rows[1000].name,r.rows[1000].open_rate,r.rows[1000].unsubscribed_at],[null,0.25,'2026-12-02 08:00:00']);assert.ok(!JSON.stringify(r.rows).includes('203.0.113'));
 // the default count is one request
 x=ml({json:async()=>({data:Array.from({length:1000},(_,i)=>sub(i)),meta:{next_cursor:'n'}})});r=await run(mailerlite,'subscribers',{},x);assert.equal(x.calls.length,1);assert.equal(r.rows.length,1000);assert.equal(q(x.calls[0].url).get('filter[status]'),null);
 // campaigns, to the last page
 const camp=(i,more)=>({id:String(100+i),account_id:'1',name:'December news '+i,type:'regular',status:'sent',settings:{},filter:[],created_at:'2026-12-01 08:00:00',updated_at:'2026-12-02 08:00:00',scheduled_for:'2026-12-01 09:00:00',started_at:'2026-12-01 09:00:00',finished_at:'2026-12-01 09:10:00',
  emails:[{id:'5',subject:'What is new',from:'hello@acme.example',from_name:'Acme',content:'<p>kept out</p>'}],stats:{sent:1000,opens_count:420,unique_opens_count:380,open_rate:{float:0.38,string:'38%'},clicks_count:90,unique_clicks_count:70,click_rate:{float:0.07,string:'7%'},unsubscribes_count:4,unsubscribe_rate:{float:0.004,string:'0.4%'},spam_count:1,hard_bounces_count:3,soft_bounces_count:2,forwards_count:0},...more});
 x=ml({json:async url=>q(url).get('page')==='1'?{data:Array.from({length:100},(_,i)=>camp(i+1)),meta:{current_page:1,last_page:2,per_page:100,total:101}}:{data:[camp(101,{status:'draft',emails:[],stats:undefined,scheduled_for:null,started_at:null,finished_at:null})],meta:{current_page:2,last_page:2}}});
 r=await run(mailerlite,'campaigns',{status:'sent',count:10000},x);assert.equal(r.rows.length,101);described(mailerlite,mailerliteSpec,'campaigns',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url.split('?')[0]+'#'+pairs(c.url).join('&')),['1','2'].map(n=>B+'campaigns#filter[status]=sent&limit=100&page='+n));
 assert.deepEqual(r.rows[0],{id:'101',name:'December news 1',type:'regular',status:'sent',subject:'What is new',from_address:'hello@acme.example',from_name:'Acme',sent:1000,opens_count:420,unique_opens_count:380,open_rate:0.38,clicks_count:90,unique_clicks_count:70,click_rate:0.07,unsubscribes_count:4,spam_count:1,hard_bounces_count:3,soft_bounces_count:2,
  created_at:'2026-12-01 08:00:00',updated_at:'2026-12-02 08:00:00',scheduled_for:'2026-12-01 09:00:00',started_at:'2026-12-01 09:00:00',finished_at:'2026-12-01 09:10:00'});
 assert.deepEqual([r.rows[100].status,r.rows[100].subject,r.rows[100].sent,r.rows[100].open_rate,r.rows[100].finished_at],['draft',null,null,null,null]);assert.ok(!JSON.stringify(r.rows).includes('kept out'));
 x=ml({json:async()=>({data:Array.from({length:100},(_,i)=>camp(i)),meta:{last_page:9}})});r=await run(mailerlite,'campaigns',{},x);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('filter[status]'),null);
 // groups
 x=ml({json:async()=>({data:[{id:'7',name:'Customers',active_count:210,sent_count:4000,opens_count:1500,open_rate:{float:0.375,string:'37.5%'},clicks_count:300,click_rate:{float:0.075,string:'7.5%'},unsubscribed_count:9,unconfirmed_count:1,bounced_count:2,junk_count:0,created_at:'2026-01-05 12:00:00'}],meta:{current_page:1,last_page:1}})});
 r=await run(mailerlite,'groups',{},x);described(mailerlite,mailerliteSpec,'groups',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'groups?limit=1000&page=1']);
 assert.deepEqual(r.rows,[{id:'7',name:'Customers',active_count:210,sent_count:4000,opens_count:1500,open_rate:0.375,clicks_count:300,click_rate:0.075,unsubscribed_count:9,unconfirmed_count:1,bounced_count:2,junk_count:0,created_at:'2026-01-05 12:00:00'}]);
 await assert.rejects(run(mailerlite,'subscribers',{status:'deleted'},ml({})),/Invalid arguments/);await assert.rejects(run(mailerlite,'campaigns',{count:10001},ml({})),/Invalid arguments/);
 // refusals
 await assert.rejects(run(mailerlite,'groups',{},ml({json:async()=>{throw refusal(401);}})),/did not accept the token of this connection \(HTTP 401\).*removed from the account/);
 await assert.rejects(run(mailerlite,'groups',{},ml({json:async()=>{throw refusal(403);}})),/may not read groups/);
 await assert.rejects(run(mailerlite,'campaigns',{},ml({json:async()=>{throw refusal(422);}})),/did not take the question about campaigns \(HTTP 422\)/);
 await assert.rejects(run(mailerlite,'subscribers',{},ml({json:async()=>{throw refusal(429);}})),/too fast.*120 requests a minute.*Retry-After/);
 await assert.rejects(run(mailerlite,'subscribers',{},ml({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(mailerlite,'subscribers',{},ml({json:async()=>({message:'x'})})),/did not answer with a list of subscribers/);
 await assert.rejects(run(mailerlite,'groups',{},ml({json:async()=>({message:'x'})})),/did not answer with a list of groups/);
 await assert.rejects(run(mailerlite,'groups',{},exitsOf({})),/own key: ask through a connection/);
});

test('rollbar: the token goes in X-Rollbar-Access-Token; items come 100 a page and deploys 20 until a page is not full; seconds since 1970 become ISO times; an answer that says err is not a list',async()=>{
 sameShape(rollbar,rollbarSpec);assert.equal(rollbarSpec.access.keyEnv,'ROLLBAR_ACCESS_TOKEN');assert.equal(rollbarSpec.access.settings,undefined);
 const KEY=made('','4b7e')+made('','a09c'),rb=o=>exitsOf({key:KEY,keyName:'ROLLBAR_ACCESS_TOKEN',...o}),B='https://api.rollbar.com/api/1/';
 const item=(i,more)=>({id:272505123+i,counter:i,project_id:90,environment:'production',platform:'browser',framework:'browser-js',hash:'c595b2ae0af9b397bb6bdafd57104ac4d5f6b382',title:'TypeError: x is undefined',level:'error',status:'active',total_occurrences:42,unique_occurrences:null,first_occurrence_id:1,first_occurrence_timestamp:1796083200,last_occurrence_id:2,last_occurrence_timestamp:1796169600,
  last_activated_timestamp:1796083200,last_resolved_timestamp:null,last_muted_timestamp:null,last_modified_by:8247,assigned_user_id:null,resolved_in_version:null,integrations_data:{},level_lock:0,...more});
 let x=rb({json:async url=>q(url).get('page')==='1'?{err:0,result:{page:1,total_count:101,items:Array.from({length:100},(_,i)=>item(i+1))}}:{err:0,result:{page:2,total_count:101,items:[item(101,{status:'resolved',last_resolved_timestamp:1796256000,assigned_user_id:8247,resolved_in_version:'1.4.2',unique_occurrences:9,framework:''})]}}});
 let r=await run(rollbar,'items',{status:'active',level:'error',environment:'production',query:'TypeError'},x);assert.equal(r.rows.length,101);described(rollbar,rollbarSpec,'items',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['1','2'].map(n=>B+'items?status=active&level=error&environment=production&query=TypeError&page='+n));everyCall(x,KEY,'X-Rollbar-Access-Token',KEY);onlyGets(x);assert.ok(x.calls.every(c=>c.o.headers.Authorization===undefined));
 assert.deepEqual(r.rows[0],{id:'272505124',counter:1,title:'TypeError: x is undefined',level:'error',status:'active',environment:'production',framework:'browser-js',platform:'browser',project_id:'90',total_occurrences:42,unique_occurrences:null,first_occurrence_at:'2026-12-01T00:00:00.000Z',last_occurrence_at:'2026-12-02T00:00:00.000Z',last_activated_at:'2026-12-01T00:00:00.000Z',last_resolved_at:null,assigned_user_id:null,resolved_in_version:null});
 assert.deepEqual([r.rows[100].status,r.rows[100].last_resolved_at,r.rows[100].assigned_user_id,r.rows[100].resolved_in_version,r.rows[100].unique_occurrences,r.rows[100].framework],['resolved','2026-12-03T00:00:00.000Z','8247','1.4.2',9,null]);
 x=rb({json:async()=>({err:0,result:{page:1,items:Array.from({length:100},(_,i)=>item(i))}})});r=await run(rollbar,'items',{count:200},x);assert.equal(x.calls.length,2);assert.equal(r.rows.length,200);assert.deepEqual(pairs(x.calls[0].url),['page=1']);
 // deploys
 const dep=(i,more)=>({id:3000+i,project_id:90,user_id:null,environment:'production',revision:'aabbcc1',local_username:'ann',comment:'Ship it',status:'succeeded',start_time:1796083200,finish_time:1796083260,...more});
 x=rb({json:async url=>q(url).get('page')==='1'?{err:0,result:{page:1,deploys:Array.from({length:20},(_,i)=>dep(20-i))}}:{err:0,result:{page:2,deploys:[dep(0,{status:'started',finish_time:null,comment:'',user_id:8247})]}}});
 r=await run(rollbar,'deploys',{},x);assert.equal(r.rows.length,21);described(rollbar,rollbarSpec,'deploys',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'deploys?page=1',B+'deploys?page=2']);
 assert.deepEqual(r.rows[0],{id:'3020',project_id:'90',environment:'production',revision:'aabbcc1',local_username:'ann',comment:'Ship it',status:'succeeded',user_id:null,started_at:'2026-12-01T00:00:00.000Z',finished_at:'2026-12-01T00:01:00.000Z'});assert.deepEqual([r.rows[20].status,r.rows[20].finished_at,r.rows[20].comment,r.rows[20].user_id],['started',null,null,'8247']);
 x=rb({json:async()=>({err:0,result:{deploys:Array.from({length:20},(_,i)=>dep(i))}})});r=await run(rollbar,'deploys',{count:1},x);assert.equal(x.calls.length,1);assert.equal(r.rows.length,1);
 await assert.rejects(run(rollbar,'items',{status:'open'},rb({})),/Invalid arguments/);await assert.rejects(run(rollbar,'deploys',{count:2001},rb({})),/Invalid arguments/);
 // refusals
 await assert.rejects(run(rollbar,'items',{},rb({json:async()=>{throw refusal(401);}})),/did not accept the token of this connection \(HTTP 401\)/);
 await assert.rejects(run(rollbar,'items',{},rb({json:async()=>{throw refusal(403);}})),/may not read items.*scope "read"/);
 await assert.rejects(run(rollbar,'items',{query:'(('},rb({json:async()=>{throw refusal(422);}})),/did not take the question about items \(HTTP 422\)/);
 await assert.rejects(run(rollbar,'deploys',{},rb({json:async()=>{throw refusal(429);}})),/too fast.*set on the token/);
 await assert.rejects(run(rollbar,'deploys',{},rb({json:async()=>{throw refusal(502);}})),e=>e instanceof PublicHttpError&&e.status===502);
 await assert.rejects(run(rollbar,'items',{},rb({json:async()=>({err:1,message:'invalid access token'})})),/did not answer with a list of items/);
 await assert.rejects(run(rollbar,'deploys',{},rb({json:async()=>({err:0,result:{page:1}})})),/did not answer with a list of deploys/);
 await assert.rejects(run(rollbar,'items',{},exitsOf({})),/own key: ask through a connection/);
});

test('betterstack: the token goes as Bearer; monitors come 250 a page from v6 and incidents 50 from v8 while pagination names a next page, asked by number; until needs since; headers, bodies and passwords are left behind',async()=>{
 sameShape(betterstack,betterstackSpec);assert.equal(betterstackSpec.access.keyEnv,'BETTERSTACK_API_TOKEN');assert.equal(betterstackSpec.access.settings,undefined);
 const KEY=made('bs','W3nT')+made('','u8Kq')+made('','F5vZ'),bs=o=>exitsOf({key:KEY,keyName:'BETTERSTACK_API_TOKEN',...o}),B='https://uptime.betterstack.com/api/';
 const mon=(i,more)=>({id:String(2000+i),type:'monitor',attributes:{url:'https://acme.example/health',pronounceable_name:'Acme health '+i,auth_username:'ann',auth_password:'kept-out',monitor_type:'status',monitor_group_id:null,last_checked_at:'2026-12-01T10:00:00.000Z',status:'up',policy_id:null,team_name:'Acme',call:false,sms:true,email:true,push:true,team_wait:null,http_method:'get',request_timeout:15,recovery_period:0,
  request_headers:[{id:'1',name:'X-Secret',value:'kept-out'}],request_body:'kept-out',paused_at:null,created_at:'2026-01-10T12:00:00.000Z',updated_at:'2026-11-10T12:00:00.000Z',ssl_expiration:7,domain_expiration:14,regions:['us','eu','as','au'],expected_status_codes:[200,204],port:null,confirmation_period:120,check_frequency:180,paused:false,...more}});
 let x=bs({json:async url=>q(url).get('page')==='1'?{data:Array.from({length:250},(_,i)=>mon(i+1)),pagination:{first:B+'v6/monitors?page=1',last:B+'v6/monitors?page=2',prev:null,next:'https://elsewhere.example/api/v6/monitors?page=2'}}:{data:[mon(251,{status:'paused',paused:true,paused_at:'2026-12-01T09:00:00.000Z',regions:[],expected_status_codes:null,ssl_expiration:null})],pagination:{prev:'p',next:null}}});
 let r=await run(betterstack,'monitors',{status:'up'},x);assert.equal(r.rows.length,251);described(betterstack,betterstackSpec,'monitors',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['1','2'].map(n=>B+'v6/monitors?status=up&per_page=250&page='+n));everyCall(x,KEY,'Authorization','Bearer '+KEY);onlyGets(x);
 assert.deepEqual(r.rows[0],{id:'2001',name:'Acme health 1',url:'https://acme.example/health',type:'status',status:'up',paused:false,check_frequency:180,regions:'us, eu, as, au',http_method:'get',expected_status_codes:'200, 204',email:true,sms:true,call:false,push:true,ssl_expiration:7,domain_expiration:14,team:'Acme',last_checked_at:'2026-12-01T10:00:00.000Z',paused_at:null,created_at:'2026-01-10T12:00:00.000Z',updated_at:'2026-11-10T12:00:00.000Z'});
 assert.deepEqual([r.rows[250].status,r.rows[250].paused,r.rows[250].paused_at,r.rows[250].regions,r.rows[250].expected_status_codes,r.rows[250].ssl_expiration],['paused',true,'2026-12-01T09:00:00.000Z',null,null,null]);assert.ok(!JSON.stringify(r.rows).includes('kept-out'));
 x=bs({json:async()=>({data:Array.from({length:250},(_,i)=>mon(i)),pagination:{next:'n'}})});r=await run(betterstack,'monitors',{count:250},x);assert.equal(x.calls.length,1);assert.deepEqual(pairs(x.calls[0].url),['per_page=250','page=1']);
 // incidents
 const inc=(i,more)=>({id:String(9000+i),type:'incident',attributes:{name:'acme.example',url:'https://acme.example/health',http_method:'get',cause:'Status 503',incident_group_id:null,started_at:'2026-12-01T10:00:00.000Z',acknowledged_at:'2026-12-01T10:02:00.000Z',acknowledged_by:{id:5,name:'Ann Lee'},resolved_at:'2026-12-01T10:20:00.000Z',resolved_by:{id:null,name:'Automatically'},status:'Resolved',team_name:'Acme',response_content:'<html>kept-out</html>',response_url:'https://files.example/kept-out',
  screenshot_url:'https://files.example/kept-out.png',regions:['us','eu'],metadata:{}},relationships:{monitor:{data:{id:'2001',type:'monitor'}}},...more});
 x=bs({json:async url=>q(url).get('page')==='1'?{data:Array.from({length:50},(_,i)=>inc(50-i)),pagination:{next:B+'v8/incidents?page=2'}}:{data:[{id:'9000',type:'incident',attributes:{name:'nightly backup',cause:'Missed heartbeat',started_at:'2026-11-30T02:00:00.000Z',acknowledged_at:null,acknowledged_by:null,resolved_at:null,resolved_by:null,status:'Started',team_name:'Acme',regions:null},relationships:{heartbeat:{data:{id:'77',type:'heartbeat'}}}}],pagination:{next:null}}});
 r=await run(betterstack,'incidents',{since:'2026-12-01',until:'2026-12-31',resolved:false,monitor:'2001'},x);assert.equal(r.rows.length,51);described(betterstack,betterstackSpec,'incidents',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['1','2'].map(n=>B+'v8/incidents?from=2026-12-01&to=2026-12-31&resolved=false&monitor_id=2001&per_page=50&page='+n));
 assert.deepEqual(r.rows[0],{id:'9050',name:'acme.example',url:'https://acme.example/health',cause:'Status 503',status:'Resolved',monitor_id:'2001',heartbeat_id:null,http_method:'get',regions:'us, eu',team:'Acme',started_at:'2026-12-01T10:00:00.000Z',acknowledged_at:'2026-12-01T10:02:00.000Z',acknowledged_by:'Ann Lee',resolved_at:'2026-12-01T10:20:00.000Z',resolved_by:'Automatically'});
 assert.deepEqual(r.rows[50],{id:'9000',name:'nightly backup',url:null,cause:'Missed heartbeat',status:'Started',monitor_id:null,heartbeat_id:'77',http_method:null,regions:null,team:'Acme',started_at:'2026-11-30T02:00:00.000Z',acknowledged_at:null,acknowledged_by:null,resolved_at:null,resolved_by:null});assert.ok(!JSON.stringify(r.rows).includes('kept-out'));
 // until without since asks nothing; nor does what is not a day or an id
 x=bs({});await assert.rejects(run(betterstack,'incidents',{until:'2026-12-31'},x),/"until" only with "since"/);assert.equal(x.calls.length,0);
 for(const bad of [{since:'2026-12-01T00:00:00Z'},{monitor:'2001/x'},{count:10001}]){x=bs({});await assert.rejects(run(betterstack,'incidents',bad,x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 await assert.rejects(run(betterstack,'monitors',{status:'broken'},bs({})),/Invalid arguments/);
 // refusals
 await assert.rejects(run(betterstack,'monitors',{},bs({json:async()=>{throw refusal(401);}})),/did not accept the token of this connection \(HTTP 401\)/);
 await assert.rejects(run(betterstack,'monitors',{},bs({json:async()=>{throw refusal(403);}})),/may not read monitors/);
 await assert.rejects(run(betterstack,'incidents',{},bs({json:async()=>{throw refusal(400);}})),/did not take the question about incidents \(HTTP 400\)/);
 await assert.rejects(run(betterstack,'incidents',{},bs({json:async()=>{throw refusal(422);}})),/did not take the question about incidents \(HTTP 422\)/);
 await assert.rejects(run(betterstack,'incidents',{},bs({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(betterstack,'incidents',{},bs({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(betterstack,'monitors',{},bs({json:async()=>({errors:'x'})})),/did not answer with a list of monitors/);
 await assert.rejects(run(betterstack,'monitors',{},exitsOf({})),/own key: ask through a connection/);
});

test('netlify: the token goes as Bearer and no User-Agent is set; sites and a site\'s deploys come 100 a page until a page is not full; a site is asked by id or domain and by nothing that could leave the path; passwords and hooks are left behind',async()=>{
 sameShape(netlify,netlifySpec);assert.equal(netlifySpec.access.keyEnv,'NETLIFY_ACCESS_TOKEN');assert.equal(netlifySpec.access.settings,undefined);
 const KEY=made('nf','p_Y4a')+made('','Ld0Xe'),nf=o=>exitsOf({key:KEY,keyName:'NETLIFY_ACCESS_TOKEN',...o}),B='https://api.netlify.com/api/v1/',SITE='3970e0fe-8564-4903-9a55-c5f8de49fb8b';
 const site=(i,more)=>({id:'3970e0fe-8564-4903-9a55-c5f8de49'+String(i).padStart(4,'0'),state:'current',plan:'nf_team_dev',name:'acme-'+i,custom_domain:'www.acme.example',domain_aliases:[],password:'kept-out',notification_email:'kept-out@example.org',url:'http://acme-'+i+'.netlify.app',ssl_url:'https://acme-'+i+'.netlify.app',admin_url:'https://app.netlify.com/sites/acme-'+i,screenshot_url:'s',created_at:'2026-01-10T12:00:00.000Z',updated_at:'2026-12-01T12:00:00.000Z',user_id:'u',
  ssl:true,force_ssl:true,managed_dns:true,deploy_url:'d',published_deploy:{id:'dep-1',published_at:'2026-12-01T12:00:00.000Z',state:'ready'},account_name:'Acme',account_slug:'acme',git_provider:'github',deploy_hook:'https://api.netlify.com/hooks/kept-out',capabilities:{},build_settings:{repo_url:'r'},...more});
 let x=nf({json:async url=>q(url).get('page')==='1'?Array.from({length:100},(_,i)=>site(i+1)):[site(101,{ssl_url:'',custom_domain:null,published_deploy:null,managed_dns:false,git_provider:undefined})]});
 let r=await run(netlify,'sites',{filter:'owner',name:'acme'},x);assert.equal(r.rows.length,101);described(netlify,netlifySpec,'sites',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['1','2'].map(n=>B+'sites?name=acme&filter=owner&per_page=100&page='+n));everyCall(x,KEY,'Authorization','Bearer '+KEY);onlyGets(x);
 assert.deepEqual(r.rows[0],{id:'3970e0fe-8564-4903-9a55-c5f8de490001',name:'acme-1',state:'current',plan:'nf_team_dev',url:'https://acme-1.netlify.app',custom_domain:'www.acme.example',admin_url:'https://app.netlify.com/sites/acme-1',account:'Acme',account_slug:'acme',git_provider:'github',managed_dns:true,published_deploy_id:'dep-1',published_at:'2026-12-01T12:00:00.000Z',created_at:'2026-01-10T12:00:00.000Z',updated_at:'2026-12-01T12:00:00.000Z'});
 assert.deepEqual([r.rows[100].url,r.rows[100].custom_domain,r.rows[100].published_deploy_id,r.rows[100].published_at,r.rows[100].managed_dns,r.rows[100].git_provider],['http://acme-101.netlify.app',null,null,null,false,null]);assert.ok(!JSON.stringify(r.rows).includes('kept-out'));
 x=nf({json:async()=>Array.from({length:100},(_,i)=>site(i))});r=await run(netlify,'sites',{count:100},x);assert.equal(x.calls.length,1);assert.deepEqual(pairs(x.calls[0].url),['per_page=100','page=1']);
 // deploys
 const dep=(i,more)=>({id:'dep-'+i,site_id:SITE,user_id:'u',build_id:'b',state:'ready',name:'acme-1',url:'http://acme-1.netlify.app',ssl_url:'https://acme-1.netlify.app',admin_url:'a',deploy_url:'http://dep-'+i+'--acme-1.netlify.app',deploy_ssl_url:'https://dep-'+i+'--acme-1.netlify.app',screenshot_url:'s',review_id:null,draft:false,required:[],required_functions:[],error_message:null,branch:'main',commit_ref:'aabbcc1',commit_url:'https://github.example/acme/site/commit/aabbcc1',
  skipped:null,created_at:'2026-12-01T11:58:00.000Z',updated_at:'2026-12-01T12:00:00.000Z',published_at:'2026-12-01T12:00:00.000Z',title:'Fix the footer',context:'production',locked:false,review_url:null,framework:'astro',function_schedules:[],skew_protection_token:'kept-out',...more});
 x=nf({json:async url=>q(url).get('page')==='1'?Array.from({length:100},(_,i)=>dep(i+1)):[dep(101,{state:'error',error_message:'Build script returned non-zero exit code: 2',published_at:null,deploy_ssl_url:null,context:'deploy-preview',draft:true,skipped:true})]});
 r=await run(netlify,'deploys',{site:SITE,state:'ready',branch:'main',production:true},x);assert.equal(r.rows.length,101);described(netlify,netlifySpec,'deploys',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['1','2'].map(n=>B+'sites/'+SITE+'/deploys?state=ready&branch=main&production=true&per_page=100&page='+n));
 assert.deepEqual(r.rows[0],{site_id:SITE,id:'dep-1',state:'ready',context:'production',branch:'main',commit_ref:'aabbcc1',commit_url:'https://github.example/acme/site/commit/aabbcc1',title:'Fix the footer',error_message:null,framework:'astro',draft:false,skipped:null,locked:false,url:'https://dep-1--acme-1.netlify.app',created_at:'2026-12-01T11:58:00.000Z',updated_at:'2026-12-01T12:00:00.000Z',published_at:'2026-12-01T12:00:00.000Z'});
 assert.deepEqual([r.rows[100].state,r.rows[100].error_message,r.rows[100].published_at,r.rows[100].url,r.rows[100].draft,r.rows[100].skipped],['error','Build script returned non-zero exit code: 2',null,'http://dep-101--acme-1.netlify.app',true,true]);assert.ok(!JSON.stringify(r.rows).includes('kept-out'));
 x=nf({json:async()=>[]});r=await run(netlify,'deploys',{site:'example.netlify.app'},x);assert.deepEqual(x.calls.map(c=>c.url),[B+'sites/example.netlify.app/deploys?per_page=100&page=1']);assert.deepEqual(r.rows,[]);
 // what is not a site asks nothing
 for(const site of ['../accounts','a/b','a b','x?y=1','a..b','.hidden']){x=nf({});await assert.rejects(run(netlify,'deploys',{site},x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 await assert.rejects(run(netlify,'deploys',{},nf({})),/Invalid arguments/);await assert.rejects(run(netlify,'deploys',{site:SITE,state:'done'},nf({})),/Invalid arguments/);await assert.rejects(run(netlify,'sites',{filter:'mine'},nf({})),/Invalid arguments/);
 // refusals
 await assert.rejects(run(netlify,'sites',{},nf({json:async()=>{throw refusal(401);}})),/did not accept the token of this connection \(HTTP 401\).*reset their password/);
 await assert.rejects(run(netlify,'sites',{},nf({json:async()=>{throw refusal(403);}})),/may not read sites.*SAML/);
 await assert.rejects(run(netlify,'deploys',{site:SITE},nf({json:async()=>{throw refusal(404);}})),/has no deploys of site/);
 await assert.rejects(run(netlify,'sites',{},nf({json:async()=>{throw refusal(429);}})),/too fast.*500 requests a minute/);
 await assert.rejects(run(netlify,'sites',{},nf({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(netlify,'sites',{},nf({json:async()=>({code:401,message:'x'})})),/did not answer with a list of sites/);
 await assert.rejects(run(netlify,'sites',{},exitsOf({})),/own key: ask through a connection/);
});
