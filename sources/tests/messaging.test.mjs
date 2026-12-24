import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Made-up identifiers, put together here so that no line of this file looks like a real one.
const AC_A='AC'+'0123456789abcdef'.repeat(2),AC_B='AC'+'9'.repeat(32),SK_A='SK'+'0'.repeat(31)+'1';
// SendGrid and Twilio, asked per user: an account's email numbers and suppression lists, its messages, calls and
// usage as plain rows. No account is ever asked here: each operation runs against a stand-in for what the platform
// hands a source's code, answering in the shapes the publishers document, second page included. All keys, SIDs,
// numbers and addresses below are made up. The two sources are loaded by their own files, not through the library's index.
const {at}=scratch('messaging-test');
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const {sendgrid}=await at('sources/providers/sendgrid'),{sendgridSpec}=await at('sources/specs/sendgrid'),{twilio}=await at('sources/providers/twilio'),{twilioSpec}=await at('sources/specs/twilio');
const exitsOf=({key,keyName,settings={},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},raw:no('raw'),text:no('text')}};};
// as the library runs a source: the arguments checked against the tool's own, then its code with what it is handed
const run=async(p,operation,params,exits)=>{const tool=p.tools.find(t=>t.name===operation);if(!tool)throw new Error('The source "'+p.id+'" has no code for "'+operation+'".');
 return tool.run(parseToolArgs(p.id,tool,params),{http:exits.http,env:exits.env,settings:exits.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const where=url=>new URL(url).origin+new URL(url).pathname;
// every field a row carries is described, and every field described is carried; the code and the description name the same operations and arguments
const described=(spec,operation,rows)=>{const fields=spec.operations[operation].returns.fields.map(f=>f.name).sort();assert.ok(rows.length,operation+' gave no row to compare');for(const r of rows)assert.deepEqual(Object.keys(r).sort(),fields,operation);};
const inStep=(p,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(p.id,spec.id);assert.deepEqual(p.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of p.tools)assert.deepEqual(Object.keys(t.args).sort(),Object.keys(spec.operations[t.name].params).sort(),t.name);
 assert.ok(spec.operations[spec.check.operation]);assert.equal(p.available(n=>n===spec.access.keyEnv?'x':undefined),true);assert.equal(p.available(()=>undefined),false);};

test('sendgrid: the key goes as Bearer; statistics come a row a day, of all mail or one category; bounces and unsubscribes page by offset with moments as seconds; single sends carry their numbers',async()=>{
 inStep(sendgrid,sendgridSpec);
 const KEYV='SG.made-up-key.0123456789',sg=o=>exitsOf({key:KEYV,keyName:'SENDGRID_API_KEY',...o}),B='https://api.sendgrid.com/v3/';
 const metrics=more=>({blocks:1,bounce_drops:2,bounces:3,clicks:40,deferred:5,delivered:200,invalid_emails:1,opens:150,processed:205,requests:210,spam_report_drops:1,spam_reports:2,unique_clicks:30,unique_opens:100,unsubscribe_drops:4,unsubscribes:6,...more});
 let x=sg({json:async()=>[{date:'2026-12-01',stats:[{metrics:metrics({})}]},{date:'2026-12-02',stats:[{metrics:metrics({delivered:0,requests:0,unique_opens:0,unique_clicks:0})}]}]});
 let r=await run(sendgrid,'stats',{since:'2026-12-01',until:'2026-12-02'},x);described(sendgridSpec,'stats',r.rows);
 assert.equal(x.calls.length,1);assert.equal(where(x.calls[0].url),B+'stats');assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['aggregated_by=day','end_date=2026-12-02','start_date=2026-12-01']);
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer '+KEYV&&c.o.noCache===true&&!c.url.includes('made-up')));
 assert.deepEqual(r.rows[0],{date:'2026-12-01',category:null,requests:210,processed:205,delivered:200,opens:150,unique_opens:100,clicks:40,unique_clicks:30,bounces:3,blocks:1,deferred:5,invalid_emails:1,complaints:2,unsubscribes:6,bounce_drops:2,spam_report_drops:1,unsubscribe_drops:4,open_rate:0.5,click_rate:0.15});
 assert.deepEqual([r.rows[1].delivered,r.rows[1].open_rate,r.rows[1].click_rate],[0,null,null]);
 // one category, by month, with no span said: the last thirty days; an account in the EU region is asked there
 x=sg({settings:{region:'eu'},json:async()=>[{date:'2026-12-01',stats:[{type:'category',name:'newsletter',metrics:metrics({})}]}]});
 r=await run(sendgrid,'stats',{category:'newsletter',by:'month'},x);described(sendgridSpec,'stats',r.rows);assert.equal(where(x.calls[0].url),'https://api.eu.sendgrid.com/v3/categories/stats');
 assert.deepEqual([q(x.calls[0].url).get('categories'),q(x.calls[0].url).get('aggregated_by'),q(x.calls[0].url).has('end_date'),/^\d{4}-\d{2}-\d{2}$/.test(q(x.calls[0].url).get('start_date'))],['newsletter','month',false,true]);assert.equal(r.rows[0].category,'newsletter');
 assert.ok(Date.now()-Date.parse(q(x.calls[0].url).get('start_date'))<32*864e5);
 // bounces: 500 a page by offset, a short page ends it; the span goes as seconds, a day said as until covers it whole
 const bounce=i=>({created:1796083200+i,email:'b'+i+'@x.example',reason:'550 5.1.1 The email account that you tried to reach does not exist',status:'5.1.1'});
 x=sg({json:async url=>Array.from({length:q(url).get('offset')==='0'?500:3},(_,i)=>bounce(Number(q(url).get('offset'))+i))});
 r=await run(sendgrid,'bounces',{since:'2026-12-01',until:'2026-12-02',count:600},x);described(sendgridSpec,'bounces',r.rows);
 assert.equal(x.calls.length,2);assert.equal(where(x.calls[0].url),B+'suppression/bounces');assert.equal(x.calls[0].o.headers.Accept,'application/json');
 assert.deepEqual(x.calls.map(c=>[q(c.url).get('limit'),q(c.url).get('offset'),q(c.url).get('start_time'),q(c.url).get('end_time')]),[['500','0','1796083200','1796255999'],['100','500','1796083200','1796255999']]);
 assert.equal(r.rows.length,503);assert.deepEqual(r.rows[0],{email:'b0@x.example',created_at:'2026-12-01T00:00:00.000Z',reason:'550 5.1.1 The email account that you tried to reach does not exist',status:'5.1.1'});
 x=sg({json:async()=>[{created:1796083200,email:'gone@x.example'}]});r=await run(sendgrid,'unsubscribes',{since:'2026-12-01T08:00:00Z'},x);described(sendgridSpec,'unsubscribes',r.rows);
 assert.equal(where(x.calls[0].url),B+'suppression/unsubscribes');assert.equal(q(x.calls[0].url).get('start_time'),String(Date.parse('2026-12-01T08:00:00Z')/1000));assert.equal(q(x.calls[0].url).has('end_time'),false);
 assert.deepEqual(r.rows,[{email:'gone@x.example',created_at:'2026-12-01T00:00:00.000Z'}]);
 // single sends: page by the token of _metadata.next, then their numbers, the variants of a test added up
 const send=(id,more)=>({id,name:'Send '+id,abtest:null,status:'triggered',categories:['news','december'],send_at:'2026-12-05T09:00:00Z',is_abtest:false,updated_at:'2026-12-04T10:00:00Z',created_at:'2026-12-03T10:00:00Z',...more});
 const stat=(id,more)=>({id,ab_variation:'all',ab_phase:'all',aggregation:'total',stats:{bounce_drops:0,bounces:4,clicks:60,unique_clicks:50,delivered:1000,invalid_emails:0,opens:700,unique_opens:400,requests:1010,spam_report_drops:0,spam_reports:1,unsubscribes:7,...more}});
 x=sg({json:async url=>{const p=new URL(url).pathname;
  if(p==='/v3/marketing/singlesends')return q(url).get('page_token')?{result:[send('s3',{status:'draft',send_at:undefined,categories:[]})],_metadata:{self:url,count:3}}:{result:[send('s1',{}),send('s2',{status:'scheduled',send_at:'2999-01-01T09:00:00Z',is_abtest:true})],_metadata:{self:url,next:B+'marketing/singlesends?page_token=tok2&page_size=50',count:3}};
  if(p==='/v3/marketing/stats/singlesends')return {results:[stat('s1',{}),stat('s1',{delivered:500,unique_opens:200,unique_clicks:25,requests:500,bounces:0,clicks:0,opens:0,spam_reports:0,unsubscribes:0})],_metadata:{self:url,count:2}};
  throw new Error('the stand-in has no answer for '+url);}});
 r=await run(sendgrid,'single_sends',{},x);described(sendgridSpec,'single_sends',r.rows);
 assert.deepEqual(x.calls.map(c=>new URL(c.url).pathname.slice(4)+(q(c.url).get('page_token')?'#'+q(c.url).get('page_token'):'')),['marketing/singlesends','marketing/singlesends#tok2','marketing/stats/singlesends']);
 assert.deepEqual([q(x.calls[0].url).get('page_size'),q(x.calls[2].url).get('singlesend_ids'),q(x.calls[2].url).get('page_size')],['50','s1,s2,s3','50']);
 assert.deepEqual(r.rows[0],{id:'s1',name:'Send s1',status:'triggered',categories:'news, december',ab_test:false,sent_at:'2026-12-05T09:00:00.000Z',scheduled_at:null,created_at:'2026-12-03T10:00:00.000Z',modified_at:'2026-12-04T10:00:00.000Z',recipients:1510,delivered:1500,opens:700,unique_opens:600,clicks:60,unique_clicks:75,bounces:4,unsubscribes:7,complaints:1,open_rate:0.4,click_rate:0.05});
 assert.deepEqual(r.rows.slice(1).map(s=>[s.id,s.status,s.ab_test,s.sent_at,s.scheduled_at,s.categories,s.recipients,s.delivered,s.open_rate]),[['s2','scheduled',true,null,'2999-01-01T09:00:00.000Z','news, december',null,null,null],['s3','draft',false,null,null,null,null,null,null]]);
 // refusals in plain words; what is asked wrongly is not asked at all
 await assert.rejects(run(sendgrid,'stats',{},sg({json:async()=>{throw refusal(401);}})),/did not accept the key/);await assert.rejects(run(sendgrid,'bounces',{},sg({json:async()=>{throw refusal(403);}})),/may not read bounces/);
 await assert.rejects(run(sendgrid,'single_sends',{},sg({json:async()=>{throw refusal(404);}})),/has no single sends/);await assert.rejects(run(sendgrid,'unsubscribes',{},sg({json:async()=>{throw refusal(429);}})),/asked too fast/);
 await assert.rejects(run(sendgrid,'stats',{},sg({json:async()=>{throw new Error('the line broke');}})),/the line broke/);
 await assert.rejects(run(sendgrid,'stats',{},exitsOf({keyName:'SENDGRID_API_KEY'})),/asked with a user's own key/);
 x=sg({settings:{region:'mars'}});await assert.rejects(run(sendgrid,'stats',{},x),/region/);x=sg({});await assert.rejects(run(sendgrid,'stats',{since:'2026-12-02',until:'2026-12-01'},x),/until is on or after since/);
 await assert.rejects(run(sendgrid,'bounces',{since:'2026-12-02',until:'2026-12-01'},x),/until is on or after since/);await assert.rejects(run(sendgrid,'stats',{since:'December'},x),/Invalid arguments/);assert.equal(x.calls.length,0);
 await assert.rejects(run(sendgrid,'bounces',{},sg({json:async()=>({errors:[{message:'no'}]})})),/did not answer with a list/);
});

test('twilio: the SID and its secret go as Basic auth, the account named in the address; messages, calls and usage follow next_page_uri; dates come as ISO, prices as numbers, and a message\'s text only when asked for',async()=>{
 inStep(twilio,twilioSpec);
 const AC=AC_A,SECRET='made-up-auth-token',H='https://api.twilio.com',R='/2010-04-01/Accounts/'+AC+'/',basic=s=>'Basic '+Buffer.from(s,'utf8').toString('base64');
 const tw=o=>exitsOf({key:AC+':'+SECRET,keyName:'TWILIO_API_KEY',...o});
 const msg=(sid,more)=>({sid,account_sid:AC,api_version:'2010-04-01',body:'Your parcel is at the door',from:'+14155550100',to:'+33612345678',direction:'outbound-api',status:'delivered',num_segments:'2',num_media:'0',price:'-0.01500',price_unit:'usd',error_code:null,error_message:null,messaging_service_sid:'MG0123456789abcdef0123456789abcdef',
  date_created:'Tue, 01 Dec 2026 17:18:26 +0000',date_sent:'Tue, 01 Dec 2026 17:18:27 +0000',date_updated:'Tue, 01 Dec 2026 17:18:30 +0000',uri:R+'Messages/'+sid+'.json',subresource_uris:{},...more});
 let x=tw({json:async url=>q(url).get('PageToken')?{messages:[msg('SM3',{from:'whatsapp:+33612345678',to:'whatsapp:+14155550100',direction:'inbound',status:'received',price:null,price_unit:null,messaging_service_sid:null,body:'Merci'})],next_page_uri:null}
  :{messages:[msg('SM1',{}),msg('MM2',{num_media:'1',status:'failed',error_code:30003,error_message:'Unreachable destination handset',price:null,date_sent:null})],page:0,page_size:1000,next_page_uri:R+'Messages.json?PageSize=1000&Page=1&PageToken=PAMM2'}});
 let r=await run(twilio,'messages',{since:'2026-12-01',until:'2026-12-31T23:59:59Z',to:'+33612345678'},x);described(twilioSpec,'messages',r.rows);
 assert.equal(x.calls.length,2);assert.equal(where(x.calls[0].url),H+R+'Messages.json');assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['DateSent<=2026-12-31T23:59:59Z','DateSent>=2026-12-01','PageSize=1000','To=+33612345678']);
 assert.equal(x.calls[1].url,H+R+'Messages.json?PageSize=1000&Page=1&PageToken=PAMM2');
 assert.ok(x.calls.every(c=>c.o.headers.Authorization===basic(AC+':'+SECRET)&&c.o.noCache===true&&!c.url.includes(SECRET)));
 assert.deepEqual(r.rows[0],{id:'SM1',from:'+14155550100',to:'+33612345678',direction:'outbound-api',channel:'sms',status:'delivered',segments:2,media:0,price:0.015,currency:'USD',error_code:null,error_message:null,messaging_service:'MG0123456789abcdef0123456789abcdef',body:null,sent_at:'2026-12-01T17:18:27.000Z',created_at:'2026-12-01T17:18:26.000Z',updated_at:'2026-12-01T17:18:30.000Z'});
 assert.deepEqual(r.rows.slice(1).map(m=>[m.id,m.channel,m.status,m.price,m.currency,m.error_code,m.error_message,m.sent_at,m.body]),[['MM2','mms','failed',null,'USD',30003,'Unreachable destination handset',null,null],['SM3','whatsapp','received',null,null,null,null,'2026-12-01T17:18:27.000Z',null]]);
 // the text only when asked for; a small count asks for no more than it
 x=tw({json:async()=>({messages:[msg('SM1',{}),msg('SM4',{body:''})],next_page_uri:R+'Messages.json?PageSize=2&Page=1&PageToken=PASM4'})});r=await run(twilio,'messages',{body:true,count:2},x);described(twilioSpec,'messages',r.rows);
 assert.deepEqual(r.rows.map(m=>m.body),['Your parcel is at the door',null]);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('PageSize'),'2');
 // an API key: its SID and secret as they are, the account from the setting
 const SK=SK_A+':made-up-key-secret';
 const call=(sid,more)=>({sid,account_sid:AC,from:'+14155550100',to:'+33612345678',direction:'outbound-api',status:'completed',duration:'61',price:'-0.02600',price_unit:'USD',answered_by:null,forwarded_from:'',parent_call_sid:null,caller_name:'',queue_time:'120',
  start_time:'Wed, 02 Dec 2026 09:00:00 +0000',end_time:'Wed, 02 Dec 2026 09:01:01 +0000',date_created:'Wed, 02 Dec 2026 08:59:58 +0000',date_updated:'Wed, 02 Dec 2026 09:01:02 +0000',...more});
 x=exitsOf({key:SK,keyName:'TWILIO_API_KEY',settings:{account:AC},json:async()=>({calls:[call('CA1',{}),call('CA2',{status:'no-answer',duration:'',price:null,end_time:null,parent_call_sid:'CA1',direction:'outbound-dial',answered_by:'machine',forwarded_from:'+33100000000'})],next_page_uri:null})});
 r=await run(twilio,'calls',{since:'2026-12-01',status:'completed',from:'+14155550100'},x);described(twilioSpec,'calls',r.rows);
 assert.equal(where(x.calls[0].url),H+R+'Calls.json');assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['From=+14155550100','PageSize=1000','StartTime>=2026-12-01','Status=completed']);assert.equal(x.calls[0].o.headers.Authorization,basic(SK));assert.ok(!x.calls[0].url.includes('made-up'));
 assert.deepEqual(r.rows[0],{id:'CA1',from:'+14155550100',to:'+33612345678',direction:'outbound-api',status:'completed',seconds:61,price:0.026,currency:'USD',answered_by:null,forwarded_from:null,parent_call:null,started_at:'2026-12-02T09:00:00.000Z',ended_at:'2026-12-02T09:01:01.000Z',created_at:'2026-12-02T08:59:58.000Z',updated_at:'2026-12-02T09:01:02.000Z'});
 assert.deepEqual([r.rows[1].status,r.rows[1].seconds,r.rows[1].price,r.rows[1].ended_at,r.rows[1].parent_call,r.rows[1].answered_by,r.rows[1].forwarded_from],['no-answer',null,null,null,'CA1','machine','+33100000000']);
 // usage: by day unless said, by month, or the whole span at once
 const use=more=>({account_sid:AC,api_version:'2010-04-01',as_of:'2026-12-23T10:00:00+00:00',category:'sms-outbound',count:'120',count_unit:'messages',description:'Outbound SMS',start_date:'2026-12-01',end_date:'2026-12-01',price:0.9,price_unit:'usd',usage:'120',usage_unit:'messages',uri:'x',subresource_uris:{},...more});
 x=tw({json:async()=>({usage_records:[use({}),use({category:'totalprice',description:'Total Price',count:null,count_unit:'',usage:'12.5',usage_unit:'usd',price:12.5})],next_page_uri:null})});
 r=await run(twilio,'usage',{category:'sms-outbound',since:'2026-12-01',until:'2026-12-31'},x);described(twilioSpec,'usage',r.rows);
 assert.equal(where(x.calls[0].url),H+R+'Usage/Records/Daily.json');assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['Category=sms-outbound','EndDate=2026-12-31','PageSize=1000','StartDate=2026-12-01']);
 assert.deepEqual(r.rows,[{category:'sms-outbound',description:'Outbound SMS',start_date:'2026-12-01',end_date:'2026-12-01',count:120,count_unit:'messages',usage:120,usage_unit:'messages',price:0.9,currency:'USD',as_of:'2026-12-23T10:00:00.000Z'},
  {category:'totalprice',description:'Total Price',start_date:'2026-12-01',end_date:'2026-12-01',count:null,count_unit:null,usage:12.5,usage_unit:'usd',price:12.5,currency:'USD',as_of:'2026-12-23T10:00:00.000Z'}]);
 for(const [by,path] of [['month','Usage/Records/Monthly.json'],['year','Usage/Records/Yearly.json'],['all','Usage/Records.json']]){x=tw({json:async()=>({usage_records:[],next_page_uri:null})});assert.deepEqual((await run(twilio,'usage',{by},x)).rows,[]);assert.equal(where(x.calls[0].url),H+R+path);}
 // refusals in plain words; a next page of another account is not followed; what is asked wrongly is not asked at all
 await assert.rejects(run(twilio,'messages',{},tw({json:async()=>{throw refusal(401);}})),/did not accept the key/);await assert.rejects(run(twilio,'calls',{},tw({json:async()=>{throw refusal(403);}})),/may not read calls/);
 await assert.rejects(run(twilio,'usage',{},tw({json:async()=>{throw refusal(404);}})),/check the setting account/);await assert.rejects(run(twilio,'messages',{},tw({json:async()=>{throw refusal(429);}})),/asked too much at once/);
 await assert.rejects(run(twilio,'messages',{},tw({json:async()=>{throw new Error('the line broke');}})),/the line broke/);
 x=tw({json:async()=>({messages:[msg('SM1',{})],next_page_uri:'/2010-04-01/Accounts/'+AC_B+'/Messages.json?PageToken=x'})});await assert.rejects(run(twilio,'messages',{},x),/not of this account/);assert.equal(x.calls.length,1);
 await assert.rejects(run(twilio,'messages',{},exitsOf({keyName:'TWILIO_API_KEY'})),/asked with a user's own key/);
 x=exitsOf({key:'no-colon-here',keyName:'TWILIO_API_KEY'});await assert.rejects(run(twilio,'messages',{},x),/<SID>:<secret>/);assert.equal(x.calls.length,0);
 x=exitsOf({key:SK,keyName:'TWILIO_API_KEY'});await assert.rejects(run(twilio,'calls',{},x),/does not say which account/);x=exitsOf({key:SK,keyName:'TWILIO_API_KEY',settings:{account:'../Accounts'}});await assert.rejects(run(twilio,'calls',{},x),/does not say which account/);assert.equal(x.calls.length,0);
 x=tw({});await assert.rejects(run(twilio,'messages',{since:'2026-12-02',until:'2026-12-01'},x),/until is on or after since/);await assert.rejects(run(twilio,'calls',{status:'asleep'},x),/Invalid arguments/);await assert.rejects(run(twilio,'usage',{category:'SMS outbound'},x),/Invalid arguments/);assert.equal(x.calls.length,0);
});
