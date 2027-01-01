import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {createServer as tcp} from 'node:net';import {scratch} from './_emit.mjs';
// Outlets (outlets.ts): where word is sent out — a chat channel, a webhook, mail — to a fixed place, with a ceiling a day.
process.env.PLATFORM_LOCAL_SOURCES='on';
const {at}=scratch('outlets-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});
const boss=layers.callerFor('work','user:admin'),out=layers.callerFor('io_out','agent:io_out'),refine=layers.callerFor('refine','agent:refine');
const call=(c,tool,args)=>o.callTool(db,c,tool,args);
// a stand-in for a chat's webhook, and for a mail server
const posted=[];let answer=200;
const hook=createServer((req,res)=>{let b='';req.on('data',d=>b+=d);req.on('end',()=>{posted.push({path:req.url,agent:req.headers['user-agent'],body:JSON.parse(b||'{}')});res.writeHead(answer);res.end('ok');});});
await new Promise(r=>hook.listen(0,'127.0.0.1',r));const hookAt='http://127.0.0.1:'+hook.address().port;
const letters=[];let refuse='';
const smtp=tcp(sock=>{sock.setEncoding('utf8');let buf='',data=false,cur={said:[],body:''};sock.write('220 stand-in ready\r\n');
 sock.on('data',d=>{buf+=d;for(;;){
  if(data){const end=buf.indexOf('\r\n.\r\n');if(end<0)return;cur.body=buf.slice(0,end);buf=buf.slice(end+5);data=false;letters.push(cur);cur={said:[],body:''};sock.write('250 kept\r\n');continue;}
  const nl=buf.indexOf('\r\n');if(nl<0)return;const line=buf.slice(0,nl);buf=buf.slice(nl+2);cur.said.push(line);
  if(/^EHLO/.test(line))sock.write('250-stand-in\r\n250 AUTH PLAIN\r\n');else if(/^AUTH PLAIN/.test(line))sock.write(refuse==='auth'?'535 no\r\n':'235 welcome\r\n');
  else if(/^(MAIL|RCPT)/.test(line))sock.write('250 ok\r\n');else if(line==='DATA'){data=true;sock.write('354 go on\r\n');}else if(line==='QUIT'){sock.write('221 bye\r\n');sock.end();}else sock.write('500 what\r\n');}});sock.on('error',()=>{});});
await new Promise(r=>smtp.listen(0,'127.0.0.1',r));const smtpAt='smtp://127.0.0.1:'+smtp.address().port;
test.after(async()=>{hook.close();smtp.close();await db.close();});
process.env.TEST_SLACK_HOOK=hookAt+'/services/T0/B0/secret';process.env.TEST_PLAIN_HOOK=hookAt+'/in';process.env.TEST_MAIL_PASSWORD='pw-123';

test('an outlet is a fixed place an administrator sets up; what may not be said of one is refused',async()=>{
 const bad=(data,re)=>assert.rejects(()=>call(boss,'resource.create',{id:'bad',data:{kind:'outlet',status:'on',...data},reason:'an outlet'}),re);
 await bad({provider:'pigeon',key_name:'TEST_SLACK_HOOK'},/provider is how it sends: slack, discord, webhook, email/);
 await bad({provider:'slack'},/key_name names the address to post to.*itself a secret/);
 await bad({provider:'slack',key_name:'DATABASE_URL'},/key_name/);
 await bad({provider:'email',key_name:'TEST_MAIL_PASSWORD',where:'https://mail.example.org',settings:{from:'shop@example.org',to:['owner@example.org']}},/where is the mail server: smtps:/);
 await bad({provider:'email',key_name:'TEST_MAIL_PASSWORD',where:smtpAt,settings:{from:'shop',to:['owner@example.org']}},/settings\.from is the address/);
 await bad({provider:'email',key_name:'TEST_MAIL_PASSWORD',where:smtpAt,settings:{from:'shop@example.org',to:['owner@example.org\r\nBcc: x@example.org']}},/settings\.to is who receives/);
 await bad({provider:'slack',key_name:'TEST_SLACK_HOOK',limit:{per_day:-1}},/limit\.per_day/);
 await call(boss,'resource.create',{id:'sales_channel',data:{kind:'outlet',provider:'slack',status:'on',key_name:'TEST_SLACK_HOOK',limit:{per_day:3},note:'the sales channel'},reason:'where sales news goes'});
 await call(boss,'resource.create',{id:'ops_hook',data:{kind:'outlet',provider:'webhook',status:'on',key_name:'TEST_PLAIN_HOOK'},reason:'for the ops system'});
 await call(boss,'resource.create',{id:'owners',data:{kind:'outlet',provider:'email',status:'on',where:smtpAt,key_name:'TEST_MAIL_PASSWORD',settings:{from:'shop@example.org',name:'The shop',to:['owner@example.org','books@example.org']}},reason:'the owners'});
 const l=await call(out,'outlet.list',{});assert.deepEqual(l.rows.map(r=>[r.id,r.by,r.per_day]),[['ops_hook','webhook',50],['owners','email',50],['sales_channel','slack',3]]);
 assert.equal(JSON.stringify(l).includes('127.0.0.1'),false);assert.equal(l.rows[1].receivers,2);      // what each is for, never where it goes
});

test('word is sent out by the presentation layer only, in the form each place takes, and no more than its ceiling a day',async()=>{
 await assert.rejects(()=>call(refine,'outlet.send',{to:'sales_channel',subject:'x',text:'y'}),/io_out|presentation layer|not open|layer/);
 await assert.rejects(()=>call(out,'outlet.send',{to:'nobody',subject:'x',text:'y'}),/No outlet "nobody"/);
 await assert.rejects(()=>call(out,'outlet.send',{to:'sales_channel',subject:'',text:'y'}),/subject is what it is about/);
 await assert.rejects(()=>call(out,'outlet.send',{to:'sales_channel',subject:'x'}),/nothing to send/);
 await assert.rejects(()=>call(out,'outlet.send',{to:'sales_channel',subject:'x',text:'y',link:'http://example.org'}),/link is an https address/);
 const s=await call(out,'outlet.send',{to:'sales_channel',subject:'Low stock',text:'Two items are low.',rows:[{item:'tea',left:3},{item:'rice',left:1}],link:'https://db.example.org/#/page/stock'});
 assert.deepEqual(s,{sent:true,outlet:'sales_channel',by:'slack',left_today:2});
 assert.equal(posted[0].path,'/services/T0/B0/secret');assert.match(posted[0].agent,/^autonomous-data-platform/);
 assert.equal(posted[0].body.text,'*Low stock*\nTwo items are low.\n```\nitem  left\n----  ----\ntea   3\nrice  1\n```\nhttps://db.example.org/#/page/stock');
 // a plain webhook is given the parts as they are
 await call(out,'outlet.send',{to:'ops_hook',subject:'Low stock',rows:[{item:'tea',left:3}]});assert.equal(posted[1].path,'/in');assert.deepEqual(posted[1].body.rows,[{item:'tea',left:3}]);assert.equal(posted[1].body.subject,'Low stock');assert.equal(posted[1].body.by,'agent:io_out');
 // a place that refuses is said so, without its address; nothing is counted
 answer=500;await assert.rejects(()=>call(out,'outlet.send',{to:'sales_channel',subject:'x',text:'y'}),e=>/could not send: it answered 500/.test(e.message)&&!e.message.includes('secret'));answer=200;
 await call(out,'outlet.send',{to:'sales_channel',subject:'two',text:'y'});await call(out,'outlet.send',{to:'sales_channel',subject:'three',text:'y'});
 await assert.rejects(()=>call(out,'outlet.send',{to:'sales_channel',subject:'four',text:'y'}),/has sent its 3 for today/);
 // turned off, nothing goes
 await call(boss,'resource.update',{id:'ops_hook',data:{status:'off'},reason:'not now'});await assert.rejects(()=>call(out,'outlet.send',{to:'ops_hook',subject:'x',text:'y'}),/turned off/);
});

test('a letter goes by mail to the receivers written in the outlet',async()=>{
 const s=await call(out,'outlet.send',{to:'owners',subject:'Résumé of the day — 3 orders',text:'Three orders came in.\n.A line that begins with a dot.',rows:[{order:'o1',total:20}]});
 assert.equal(s.receivers,2);assert.equal(letters.length,1);const l=letters[0];
 assert.ok(l.said.some(x=>x==='AUTH PLAIN '+Buffer.from('\0shop@example.org\0pw-123').toString('base64')));assert.ok(l.said.includes('MAIL FROM:<shop@example.org>'));
 assert.deepEqual(l.said.filter(x=>x.startsWith('RCPT')),['RCPT TO:<owner@example.org>','RCPT TO:<books@example.org>']);
 const [head,body]=l.body.split('\r\n\r\n');assert.match(head,/^From: =\?UTF-8\?B\?.*\?= <shop@example\.org>\r\nTo: owner@example\.org, books@example\.org\r\nSubject: =\?UTF-8\?B\?/);
 assert.equal(Buffer.from(/Subject: =\?UTF-8\?B\?(.*?)\?=/.exec(head)[1],'base64').toString(),'Résumé of the day — 3 orders');assert.match(head,/Auto-Submitted: auto-generated/);
 assert.equal(Buffer.from(body.replace(/\r\n/g,''),'base64').toString(),'Three orders came in.\r\n.A line that begins with a dot.\r\n\r\norder  total\r\n-----  -----\r\no1     20');
 refuse='auth';await assert.rejects(()=>call(out,'outlet.send',{to:'owners',subject:'x',text:'y'}),/could not send: the mail server refused the sign-in \(535: the name or password is not accepted\)/);refuse='';
});

test('ready-made jobs send a class\'s rows — and what the refinery found, once the data layer keeps it',async()=>{
 await call(boss,'resource.update',{id:'sales_channel',data:{limit:{per_day:20}},reason:'more room'});
 await call(boss,'class.define',{reason:'to try',source:'class stock_item {\n  @layer data\n  name: text\n  left: number\n}\nclass finding {\n  @layer refine\n  kind: text, indexed\n  about: text, indexed\n  subject: text\n  says: text\n  detail: json\n}'});
 await call(boss,'stock_item.create',{reason:'stock',items:[['a','tea',3],['b','rice',1],['c','salt',40]].map(([id,name,left])=>({id,data:{name,left}}))});
 await call(out,'job.install',{id:'io_out.send_rows',params:{class:'stock_item',fields:['name','left'],outlet:'sales_channel',title:'Low stock',sort:'left',where:{left:{lt:10}}},every:'off'});
 posted.length=0;const r=await call(out,'job.run',{id:'io_out.send_rows_stock_item'});assert.equal(r.error,undefined,JSON.stringify(r).slice(0,500));assert.equal(r.returned.rows,2);
 assert.match(posted[0].body.text,/^\*Low stock\*\n2 shown\.\n```\nname  left\n----  ----\nrice  1\ntea   3\n```$/);
 // run again the same day, it does not tell people twice; a name given to outlet.send does the same for any message
 const twice=await call(out,'job.run',{id:'io_out.send_rows_stock_item'});assert.equal(twice.returned.sent,false);assert.match(twice.returned.why,/already sent under "io_out\.send_rows_stock_item \d{4}-\d\d-\d\d"/);assert.equal(posted.length,1);
 // only what is recent, and only on a day of the week
 await call(boss,'class.define',{reason:'news',source:'class news_item {\n  @layer io_out\n  title: text\n  published: date\n}'});const day=n=>new Date(Date.now()-n*86400_000).toISOString().slice(0,10);
 await call(boss,'news_item.create',{reason:'news',items:[['n1','new one',1],['n2','older',5],['n3','long ago',30]].map(([id,title,ago])=>({id,data:{title,published:day(ago)}}))});
 const wd=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],now=new Date().getUTCDay();
 await call(out,'job.install',{id:'io_out.send_rows',name:'weekly_other_day',params:{class:'news_item',fields:['title','published'],outlet:'ops_hook2',date:'published',days:7,on:wd[(now+1)%7]},every:'off'});
 assert.match((await call(out,'job.run',{id:'io_out.weekly_other_day'})).returned.why,new RegExp('today is '+wd[now]+', not '+wd[(now+1)%7]));
 await call(boss,'resource.create',{id:'ops_hook2',data:{kind:'outlet',status:'on',provider:'webhook',key_name:'TEST_PLAIN_HOOK',limit:{per_day:5}},reason:'another way out'});
 await call(out,'job.install',{id:'io_out.send_rows',name:'weekly_today',params:{class:'news_item',fields:['title','published'],outlet:'ops_hook2',date:'published',days:7,sort:'-published',on:wd[now].toLowerCase()},every:'off'});
 posted.length=0;const wk=await call(out,'job.run',{id:'io_out.weekly_today'});assert.equal(wk.error,undefined,JSON.stringify(wk).slice(0,500));assert.equal(wk.returned.rows,2);assert.deepEqual(posted[0].body.rows.map(x=>x.title),['new one','older']);assert.match(posted[0].body.text,/^2 shown, from \d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d\.$/);
 const o1=await call(out,'outlet.send',{to:'ops_hook2',subject:'Quake',text:'M6 near Lima',once:'quake us7000'});const o2=await call(out,'outlet.send',{to:'ops_hook2',subject:'Quake',text:'M6 near Lima',once:'quake us7000'});assert.deepEqual([o1.sent,o2.sent,posted.length],[true,false,2]);
 posted.length=1;
 // what the refinery found reaches the presentation layer through the data layer: kept there as insights, then sent like any rows
 const data=layers.callerFor('data','agent:data');
 await call(boss,'finding.create',{reason:'found',items:[{id:'w1',data:{kind:'win back',about:'customer',subject:'c1',says:'Ana has not bought for 90 days (usually every 30)'}},{id:'t1',data:{kind:'trend',about:'sale',subject:'all',says:'sales rise'}}]});
 await assert.rejects(()=>call(out,'finding.list',{}),/not reached|no class|layer/);
 const ins=await call(data,'job.install',{id:'data.insights',params:{},every:'off'});const got=await call(data,'job.run',{id:ins.job||ins.id||'data.insights'});assert.equal(got.returned?.insights,2,JSON.stringify(got).slice(0,900));
 const wb=await call(out,'job.install',{id:'io_out.send_rows',name:'win_back_news',params:{class:'insight',fields:['says'],outlet:'sales_channel',title:'Customers to win back',where:{kind:'win back'}},every:'off'});
 const f=await call(out,'job.run',{id:wb.job});assert.equal(f.error,undefined,JSON.stringify(f).slice(0,500));assert.equal(f.returned.rows,1);
 assert.equal(posted[1].body.text,'*Customers to win back*\n1 shown.\n- Ana has not bought for 90 days (usually every 30)');
});

// What waits for a person is said where the people are: the outlet named "administrators", when there is one.
test('a request to the administrators is also sent through the outlet named administrators; a failing outlet never stops the request',async()=>{
 const jobs=await at('jobs');const body=n=>({title:'The nightly import needs a new key ('+n+')',tried:'Asked the source three times; each answer was 401.',cannot:'No agent may hold or renew a key of a person.',needed:'Renew the key of the shop account where the platform is started.'});
 const before=posted.length;await jobs.send(db,{topic:'request',to:'admin',target:'import.one',body:body(1),from:'agent:work'});assert.equal(posted.length,before,'no such outlet: nothing is sent');
 await call(boss,'resource.create',{id:'administrators',data:{kind:'outlet',provider:'slack',status:'on',key_name:'TEST_SLACK_HOOK'},reason:'where the people who run this are told'});
 await jobs.send(db,{topic:'request',to:'admin',target:'import.two',body:body(2),from:'agent:work'});assert.equal(posted.length,before+1);
 const t=posted[posted.length-1].body.text;assert.match(t,/^\*The nightly import needs a new key \(2\)\*\nA request waits for an administrator \(about import\.two\)\.\nTried: Asked the source/);assert.match(t,/Needed: Renew the key[^\n]*\nAnswer it in the console, under Activity\.$/);
 answer=500;const r=await jobs.send(db,{topic:'request',to:'admin',target:'import.three',body:body(3),from:'agent:work'});answer=200;assert.ok(r.queued&&r.queued.created,'the request waits though the outlet failed');
 assert.equal((await call(boss,'task.waiting',{})).total,3);
});
