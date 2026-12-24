import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Greenhouse and SurveyMonkey, asked per user: a company's hiring and a user's surveys as plain rows. No account is
// ever asked here: each operation runs against a stand-in for what the platform hands a source's code, answering in
// the shapes the publishers document, second page included. All keys, tokens and ids below are made up. The two are
// loaded as they are written, not through the library's index: this file stands on its own.
const {at}=scratch('hiring-surveys-test');
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{throughDoor}=await at('sources/door'),{specProblems}=await at('sources/spec');
const {greenhouse}=await at('sources/providers/greenhouse'),{greenhouseSpec}=await at('sources/specs/greenhouse'),{surveymonkey}=await at('sources/providers/surveymonkey'),{surveymonkeySpec}=await at('sources/specs/surveymonkey');
// What a source's code is handed: json answers a parsed body, raw the bytes with the headers ({rows, link} here), post a body sent.
const exitsOf=({key,keyName,settings={},json,raw,post})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},
  raw:async(url,o)=>{calls.push({how:'raw',url,o});const r=await (raw||no('raw'))(url,o,calls.length);return {status:200,headers:r.link?{Link:r.link}:{},bytes:new TextEncoder().encode(JSON.stringify(r.rows)),url};},
  post:async(url,body,o)=>{calls.push({how:'post',url,body,o});return (post||no('post'))(url,body,o,calls.length);},text:no('text'),download:no('download')}};};
// The library's own way of running an operation (sources/index.ts), for a provider that is not in its index yet.
const run=async(provider,operation,params,x)=>{const tool=provider.tools.find(t=>t.name===operation);assert.ok(tool,provider.id+' has no '+operation);
 return throughDoor({text:x.http.text,post:x.http.post,download:x.http.download},()=>tool.run(parseToolArgs(provider.id,tool,params),{http:{json:x.http.json,raw:x.http.raw},env:x.env,settings:x.settings}));};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams,path=url=>new URL(url).pathname;
// The spec and the code say the same: the same operations, the same arguments, and every field of every row described.
const inStep=(provider,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(provider.id,spec.id);assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools){const o=spec.operations[t.name];assert.deepEqual(Object.keys(t.args).sort(),Object.keys(o.params).sort(),t.name+': arguments');
  assert.deepEqual(Object.keys(t.args).filter(k=>!t.args[k].optional).sort(),Object.keys(o.params).filter(k=>o.params[k].required).sort(),t.name+': required arguments');}
 assert.ok(provider.available(n=>n===spec.access.keyEnv?'x':undefined)&&!provider.available(()=>undefined));};
const described=(spec,operation,r)=>{const names=spec.operations[operation].returns.fields.map(f=>f.name).sort();assert.ok(r.rows.length,operation+': rows to compare');for(const row of r.rows)assert.deepEqual(Object.keys(row).sort(),names,operation+': fields');};

test('greenhouse: client id and secret are exchanged for a token that goes as Bearer; lists follow the Link header as given; names are read by id; emails only when asked for',async()=>{
 inStep(greenhouse,greenhouseSpec);assert.equal(greenhouseSpec.access.perUser,true);
 const KEY='gh-client-made-up:gh-secret-made-up',B='https://harvest.greenhouse.io/v3/',link=cursor=>'<'+B+cursor+'>; rel="next"';
 const gh=o=>exitsOf({key:KEY,keyName:'GREENHOUSE_API_KEY',post:async()=>({token_type:'Bearer',access_token:'jwt-made-up-0123456789',expires_in:3600}),...o});
 const T='2026-12-01T09:00:00.000Z';
 const job=(id,more)=>({id,name:'Job '+id,requisition_id:null,notes:null,confidential:false,created_at:T,updated_at:T,is_template:null,copied_from_id:null,opened_at:T,closed_at:null,status:'open',office_ids:[7,8],department_id:3,external_department_id:null,external_office_ids:[],custom_fields:{},...more});
 const app=(id,more)=>({id,referrer_id:null,source_id:5,agency_note_id:null,recruiter_id:21,coordinator_id:22,needs_decision:false,prospect:false,rejected_at:null,created_at:T,updated_at:T,last_activity_at:T,stage_id:1,job_interview_stage_id:1,candidate_id:100+id,rejection_reason_id:null,job_id:11,job_post_id:null,status:'in_process',stage_name:'Application Review',custom_fields:{},location_address:null,answers:[],prospective_job_ids:[],...more});
 const answer=async url=>{const u=new URL(url),p=u.pathname.slice(4),s=u.searchParams,ids=(s.get('ids')||s.get('job_ids')||'').split(',').filter(Boolean).map(Number);
  if(p==='jobs'&&s.get('cursor'))return {rows:[job(13,{status:'closed',closed_at:'2026-12-10T09:00:00.000Z',department_id:null,office_ids:[],is_template:true})]};
  if(p==='jobs'&&s.get('ids'))return {rows:ids.map(i=>({id:i,name:'Job '+i}))};
  if(p==='jobs')return {rows:[job(11,{requisition_id:'R-1'}),job(12,{office_ids:[8]})],link:link('jobs?cursor=c2')};
  if(p==='departments')return {rows:ids.map(i=>({id:i,name:'Engineering'}))};
  if(p==='offices')return {rows:ids.map(i=>({id:i,name:i===7?'Lyon':'Berlin'}))};
  if(p==='openings')return {rows:[{id:1,job_id:11,open:true},{id:2,job_id:11,open:false},{id:3,job_id:12,open:true}]};
  if(p==='applications')return {rows:[app(1,{}),app(2,{status:'rejected',rejected_at:'2026-12-05T09:00:00.000Z',rejection_reason_id:9,stage_id:null,stage_name:null,recruiter_id:null}),app(3,{candidate_id:101,job_id:null,prospect:true,source_id:null,coordinator_id:null})]};
  if(p==='candidates'&&s.get('ids'))return {rows:ids.map(i=>({id:i,first_name:'Cand',last_name:String(i)}))};
  if(p==='candidates')return {rows:[{id:101,first_name:'Ada',last_name:'Lo',company:'Acme',title:'Engineer',tags:['python','referral'],can_email:true,private:false,created_at:T,updated_at:T,last_activity_at:T,...(s.get('fields').includes('email_addresses')?{email_addresses:[{value:'ada@x.example',type:'personal'},{value:'ada@acme.example',type:'work'}],phone_numbers:[{value:'+33 1 00 00 00 00',type:'mobile'}]}:{})},
   {id:102,first_name:null,last_name:'Mo',company:null,title:null,tags:[],can_email:false,private:true,created_at:T,updated_at:T,last_activity_at:null}]};
  if(p==='sources')return {rows:ids.map(i=>({id:i,name:'LinkedIn',type:{id:1,name:'Job boards'},hidden:false}))};
  if(p==='rejection_reasons')return {rows:ids.map(i=>({id:i,name:'Lacking skills',type:{id:1,key:'WE_REJECTED_THEM',name:'We rejected them'}}))};
  if(p==='users')return {rows:ids.map(i=>({id:i,first_name:'User',last_name:String(i),name:i===21?'Rita Recruiter':null,primary_email:'u'+i+'@acme.example'}))};
  if(p==='offers')return {rows:[{id:51,version:2,application_id:1,job_id:11,candidate_id:101,opening_id:1,status:'Accepted',starts_on:'2027-01-04',sent_on:'2026-12-08',resolved_at:'2026-12-09T10:00:00.000Z',created_at:T,updated_at:T,custom_fields:{}},{id:50,version:1,application_id:1,job_id:11,candidate_id:101,opening_id:null,status:'Deprecated',starts_on:null,sent_on:null,resolved_at:null,created_at:T,updated_at:T,custom_fields:null}]};
  throw new Error('the stand-in has no answer for '+url);};
 // jobs: the token first, then the list page by page, then the names
 let x=gh({raw:answer,settings:{user:'4242'}});let r=await run(greenhouse,'jobs',{status:'open',since:'2026-11-01',until:'2027-01-01T00:00:00Z'},x);described(greenhouseSpec,'jobs',r);
 assert.deepEqual([x.calls[0].how,x.calls[0].url,x.calls[0].body,x.calls[0].o.headers.Authorization,x.calls[0].o.headers['Content-Type']],['post','https://auth.greenhouse.io/token','grant_type=client_credentials&sub=4242','Basic '+Buffer.from(KEY).toString('base64'),'application/x-www-form-urlencoded']);
 assert.deepEqual(x.calls.slice(1).map(c=>c.how+' '+path(c.url).slice(4)),['raw jobs','raw jobs','raw departments','raw offices','raw openings']);
 assert.ok(x.calls.slice(1).every(c=>c.url.startsWith(B)&&c.o.headers.Authorization==='Bearer jwt-made-up-0123456789'&&c.o.noCache===true)&&x.calls.every(c=>!c.url.includes('made-up')));
 assert.deepEqual([...q(x.calls[1].url)].sort().map(e=>e.join('=')),['created_at=gte|2026-11-01T00:00:00Z|lt|2027-01-01T00:00:00Z','per_page=500','status=open']);
 // the next page is the address of the Link header, nothing added to it
 assert.equal(x.calls[2].url,B+'jobs?cursor=c2');
 assert.deepEqual([q(x.calls[3].url).get('ids'),q(x.calls[4].url).get('ids'),q(x.calls[5].url).get('job_ids'),q(x.calls[5].url).get('ids')],['3','7,8','11,12,13',null]);
 assert.deepEqual(r.rows.map(j=>[j.id,j.name,j.requisition_id,j.status,j.department,j.offices,j.openings,j.open_openings,j.template,j.opened_at,j.closed_at]),[['11','Job 11','R-1','open','Engineering','Lyon, Berlin',2,1,false,T,null],['12','Job 12',null,'open','Engineering','Berlin',1,1,false,T,null],['13','Job 13',null,'closed',null,null,0,0,true,T,'2026-12-10T09:00:00.000Z']]);
 // without the setting, no user is named; count is the size of the page when it is smaller
 x=gh({raw:answer});r=await run(greenhouse,'jobs',{count:2},x);assert.equal(x.calls[0].body,'grant_type=client_credentials');assert.equal(q(x.calls[1].url).get('per_page'),'2');assert.equal(r.rows.length,2);assert.equal(x.calls.filter(c=>path(c.url)==='/v3/jobs').length,1);
 // applications: every name beside its id
 x=gh({raw:answer});r=await run(greenhouse,'applications',{status:'rejected',job:'11',since:'2026-12-01'},x);described(greenhouseSpec,'applications',r);
 assert.deepEqual([...q(x.calls[1].url)].sort().map(e=>e.join('=')),['created_at=gte|2026-12-01T00:00:00Z','job_ids=11','per_page=500','status=rejected']);
 assert.deepEqual(x.calls.slice(2).map(c=>path(c.url).slice(4)+'?'+(q(c.url).get('ids'))),['candidates?101,102','jobs?11','sources?5','rejection_reasons?9','users?21,22']);
 assert.equal(q(x.calls[2].url).get('fields'),'id,first_name,last_name');assert.equal(q(x.calls[5].url).get('include_defaults'),'true');
 assert.deepEqual(r.rows.map(a=>[a.id,a.candidate_id,a.candidate,a.job_id,a.job,a.status,a.stage,a.prospect,a.source,a.recruiter,a.coordinator,a.applied_at,a.rejected_at,a.rejection_reason,a.rejected_by]),
  [['1','101','Cand 101','11','Job 11','in_process','Application Review',false,'LinkedIn','Rita Recruiter','User 22',T,null,null,null],['2','102','Cand 102','11','Job 11','rejected',null,false,'LinkedIn',null,'User 22',T,'2026-12-05T09:00:00.000Z','Lacking skills','We rejected them'],['3','101','Cand 101',null,null,'in_process','Application Review',true,null,'Rita Recruiter',null,T,null,null,null]]);
 // candidates: emails and phone numbers are not even asked for unless contact is true
 x=gh({raw:answer});r=await run(greenhouse,'candidates',{},x);described(greenhouseSpec,'candidates',r);assert.ok(!q(x.calls[1].url).get('fields').includes('email_addresses')&&!q(x.calls[1].url).get('fields').includes('phone'));assert.match(r.note,/not asked for/);
 assert.deepEqual(r.rows.map(c=>[c.id,c.name,c.first_name,c.company,c.title,c.tags,c.emails,c.phones,c.can_email,c.private,c.last_activity_at]),[['101','Ada Lo','Ada','Acme','Engineer','python, referral',null,null,true,false,T],['102','Mo',null,null,null,null,null,null,false,true,null]]);
 x=gh({raw:answer});r=await run(greenhouse,'candidates',{contact:true},x);described(greenhouseSpec,'candidates',r);assert.ok(q(x.calls[1].url).get('fields').endsWith(',email_addresses,phone_numbers'));
 assert.deepEqual([r.rows[0].emails,r.rows[0].phones,r.rows[1].emails],['ada@x.example, ada@acme.example','+33 1 00 00 00 00',null]);
 // offers: the state goes with a capital and comes back without
 x=gh({raw:answer});r=await run(greenhouse,'offers',{status:'accepted',current:true,job:'11'},x);described(greenhouseSpec,'offers',r);
 assert.deepEqual([...q(x.calls[1].url)].sort().map(e=>e.join('=')),['current_only=true','job_ids=11','per_page=500','status=Accepted']);
 assert.deepEqual(r.rows.map(o=>[o.id,o.version,o.application_id,o.candidate,o.job,o.opening_id,o.status,o.sent_on,o.starts_on,o.resolved_at]),[['51',2,'1','Cand 101','Job 11','1','accepted','2026-12-08','2027-01-04','2026-12-09T10:00:00.000Z'],['50',1,'1','Cand 101','Job 11',null,'deprecated',null,null,null]]);
 // only questions are asked: one body sent for the token, everything else read
 assert.ok(x.calls.every((c,i)=>i===0?c.how==='post'&&c.url==='https://auth.greenhouse.io/token':c.how==='raw'));
 // refusals in plain words
 await assert.rejects(run(greenhouse,'jobs',{},exitsOf({keyName:'GREENHOUSE_API_KEY'})),/user's own key/);
 await assert.rejects(run(greenhouse,'jobs',{},exitsOf({key:'an-old-harvest-v1-key-made-up',keyName:'GREENHOUSE_API_KEY'})),/<client id>:<client secret>.*2026-08-31/);
 await assert.rejects(run(greenhouse,'jobs',{},gh({settings:{user:'amy'}})),/setting "user"/);
 await assert.rejects(run(greenhouse,'jobs',{},gh({post:async()=>{throw refusal(401);}})),/gave no token.*HTTP 401/);await assert.rejects(run(greenhouse,'jobs',{},gh({post:async()=>({})})),/gave no token/);
 await assert.rejects(run(greenhouse,'jobs',{},gh({raw:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(greenhouse,'jobs',{},gh({raw:async url=>{if(path(url)==='/v3/jobs')return answer(url);throw refusal(403);}})),/may not list departments.*harvest:departments:list.*site admin/);
 await assert.rejects(run(greenhouse,'offers',{},gh({raw:async()=>{throw refusal(429);}})),/too fast.*30 seconds/);await assert.rejects(run(greenhouse,'offers',{},gh({raw:async()=>{throw refusal(422);}})),/did not take the question/);
 await assert.rejects(run(greenhouse,'jobs',{},gh({raw:async()=>({rows:[job(1,{})],link:'<https://elsewhere.example/v3/jobs?cursor=x>; rel="next"'})})),/outside its own address/);
 await assert.rejects(run(greenhouse,'jobs',{},gh({raw:async()=>({rows:{message:'no'}})})),/did not answer with a list/);
 await assert.rejects(run(greenhouse,'applications',{job:'not-a-number'},gh({raw:answer})),/job/i);await assert.rejects(run(greenhouse,'jobs',{status:'archived'},gh({raw:answer})),/status/i);
});

test('surveymonkey: the token goes as Bearer to the host of the region; surveys page by page for as long as links.next is given; a response\'s ids are given the words of the survey\'s questions and choices',async()=>{
 inStep(surveymonkey,surveymonkeySpec);assert.equal(surveymonkeySpec.access.perUser,true);assert.match(surveymonkeySpec.access.rateLimit,/120 requests a minute and 500 a day/);
 const sm=o=>exitsOf({key:'sm-token-made-up-0123456789',keyName:'SURVEYMONKEY_ACCESS_TOKEN',...o}),B='https://api.surveymonkey.com/v3/';
 const details={id:'105',title:'Winter survey',question_count:6,response_count:3,pages:[
  {id:'p1',title:'About you',position:1,questions:[
   {id:'q1',position:1,visible:true,family:'single_choice',subtype:'vertical',required:{text:'Answer this.',type:'all',amount:'0'},headings:[{heading:'<strong>How</strong> did you find us?'}],answers:{choices:[{id:'c1',text:'A friend',position:1,visible:true},{id:'c2',text:'An ad',position:2,visible:true},{id:'c3',text:'Gone',position:3,visible:false}],other:{id:'o1',text:'Other (say which)',num_chars:50,num_lines:1}}},
   {id:'q2',position:2,visible:true,family:'multiple_choice',subtype:'vertical',required:null,headings:[{heading:'What do you use?'}],answers:{choices:[{id:'c4',text:'Phone',position:1},{id:'c5',text:'Laptop',position:2}]}},
   {id:'q3',position:3,visible:true,family:'open_ended',subtype:'essay',required:null,headings:[{heading:'Anything else?'}]}]},
  {id:'p2',title:'',position:2,questions:[
   {id:'q4',position:1,visible:true,family:'matrix',subtype:'rating',required:null,headings:[{heading:'Rate us'}],answers:{rows:[{id:'r1',text:'Speed',position:1},{id:'r2',text:'Price',position:2}],choices:[{id:'c6',text:'Good',position:1,weight:2},{id:'c7',text:'Bad',position:2,weight:1}]}},
   {id:'q5',position:2,visible:true,family:'matrix',subtype:'menu',required:null,headings:[{heading:'Per product'}],answers:{rows:[{id:'r3',text:'Tea',position:1}],cols:[{id:'k1',text:'Size',choices:[{id:'c8',text:'Large',position:1},{id:'c9',text:'Small',position:2}]}]}},
   {id:'q6',position:3,visible:true,family:'demographic',subtype:'international',required:null,headings:[{heading:'Where are you?'}],answers:{rows:[{id:'r4',text:'City',position:1},{id:'r5',text:'Country',position:2}]}}]}]};
 const resp=(id,more)=>({id,survey_id:'105',collector_id:'77',recipient_id:'0',total_time:95,collection_mode:'default',custom_variables:{},edit_url:'https://www.surveymonkey.com/r/?sm=made-up',analyze_url:'https://www.surveymonkey.com/analyze/browse/made-up?respondent_id='+id,ip_address:'192.0.2.7',response_status:'completed',date_created:'2026-12-02T10:00:00+00:00',date_modified:'2026-12-02T10:01:35+00:00',pages:[],...more});
 const answer=async url=>{const u=new URL(url),p=u.pathname.slice(4),page=u.searchParams.get('page');
  if(p==='surveys')return page==='1'?{data:[{id:'105',title:'Winter survey',nickname:'',href:B+'surveys/105',response_count:3,question_count:6,language:'en',date_created:'2026-11-01T08:00:00',date_modified:'2026-12-02T10:01:00',preview:'https://www.surveymonkey.com/r/Preview/?sm=made-up',analyze_url:'https://www.surveymonkey.com/analyze/made-up'}],per_page:100,page:1,total:2,links:{self:url,next:B+'surveys?page=2'}}
   :{data:[{id:'104',title:'Autumn survey',nickname:'old',href:B+'surveys/104'}],per_page:100,page:2,total:2,links:{self:url}};
  if(p==='surveys/105/details')return details;
  if(p==='surveys/105/responses/bulk')return page==='1'?{data:[
    resp('9001',{pages:[{id:'p1',questions:[{id:'q1',answers:[{choice_id:'c2'}]},{id:'q2',answers:[{choice_id:'c4'},{choice_id:'c5'}]},{id:'q3',answers:[{text:'Keep going.'}]}]},{id:'p2',questions:[{id:'q4',answers:[{row_id:'r1',choice_id:'c6'},{row_id:'r2',choice_id:'c7'}]},{id:'q5',answers:[{row_id:'r3',col_id:'k1',choice_id:'c8'}]},{id:'q6',answers:[{row_id:'r4',text:'Lyon'},{row_id:'r5',text:'France'}]}]}]}),
    resp('9002',{response_status:'partial',total_time:12,collection_mode:'preview',pages:[{id:'p1',questions:[{id:'q1',answers:[{other_id:'o1',text:'A podcast'}]},{id:'q-gone',answers:[{text:'Old answer'}]},{id:'q2',answers:[]}]}]})],per_page:100,page:1,total:3,links:{self:url,next:url.replace('page=1','page=2')}}
   :{data:[resp('9003',{date_created:'not a date',total_time:null})],per_page:100,page:2,total:3,links:{self:url}};
  throw new Error('the stand-in has no answer for '+url);};
 // surveys
 let x=sm({json:answer});let r=await run(surveymonkey,'surveys',{search:'survey',since:'2026-11-01',until:'2027-01-01T00:00:00Z'},x);described(surveymonkeySpec,'surveys',r);assert.equal(x.calls.length,2);
 assert.ok(x.calls.every(c=>c.how==='json'&&c.url.startsWith(B+'surveys?')&&c.o.headers.Authorization==='Bearer sm-token-made-up-0123456789'&&c.o.noCache===true&&!c.url.includes('made-up')));
 assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['end_modified_at=2027-01-01T00:00:00','include=response_count,date_created,date_modified,language,question_count,analyze_url,preview','page=1','per_page=100','sort_by=date_modified','sort_order=DESC','start_modified_at=2026-11-01T00:00:00','title=survey']);assert.equal(q(x.calls[1].url).get('page'),'2');
 assert.deepEqual(r.rows,[{id:'105',title:'Winter survey',nickname:null,language:'en',question_count:6,response_count:3,created_at:'2026-11-01T08:00:00Z',updated_at:'2026-12-02T10:01:00Z',preview_url:'https://www.surveymonkey.com/r/Preview/?sm=made-up',analyze_url:'https://www.surveymonkey.com/analyze/made-up'},
  {id:'104',title:'Autumn survey',nickname:'old',language:null,question_count:null,response_count:null,created_at:null,updated_at:null,preview_url:null,analyze_url:null}]);
 // the region names the host
 x=sm({json:answer,settings:{region:'EU'}});await run(surveymonkey,'surveys',{count:1},x);assert.ok(x.calls[0].url.startsWith('https://api.eu.surveymonkey.com/v3/surveys?'));assert.equal(x.calls.length,1);
 x=sm({json:answer,settings:{region:'ca'}});await run(surveymonkey,'surveys',{count:1},x);assert.ok(x.calls[0].url.startsWith('https://api.surveymonkey.ca/v3/surveys?'));
 await assert.rejects(run(surveymonkey,'surveys',{},sm({json:answer,settings:{region:'constructor'}})),/setting "region"/);
 // responses: the survey once for its words, then the responses page by page
 x=sm({json:answer});r=await run(surveymonkey,'responses',{survey:'105',status:'completed',since:'2026-12-01'},x);described(surveymonkeySpec,'responses',r);
 assert.deepEqual(x.calls.map(c=>path(c.url).slice(4)+(q(c.url).get('page')?'#'+q(c.url).get('page'):'')),['surveys/105/details','surveys/105/responses/bulk#1','surveys/105/responses/bulk#2']);
 assert.deepEqual([...q(x.calls[1].url)].sort().map(e=>e.join('=')),['page=1','per_page=100','sort_by=date_modified','sort_order=DESC','start_created_at=2026-12-01T00:00:00','status=completed']);
 assert.equal(r.rows[0].answers,'How did you find us?: An ad\nWhat do you use?: Phone, Laptop\nAnything else?: Keep going.\nRate us: Speed: Good, Price: Bad\nPer product: Tea / Size: Large\nWhere are you?: City: Lyon, Country: France');
 assert.deepEqual(r.rows[0].answers_json.slice(0,2),[{question_id:'q1',question:'How did you find us?',answer:'An ad'},{question_id:'q2',question:'What do you use?',answer:'Phone, Laptop'}]);
 assert.deepEqual(r.rows.map(a=>[a.id,a.name,a.survey,a.survey_id,a.status,a.collector_id,a.collection_mode,a.answered,a.seconds,a.started_at,a.submitted_at]),[['9001','Response · Winter survey','Winter survey','105','completed','77','default',6,95,'2026-12-02T10:00:00Z','2026-12-02T10:01:35Z'],
  ['9002','Response · Winter survey','Winter survey','105','partial','77','preview',2,12,'2026-12-02T10:00:00Z','2026-12-02T10:01:35Z'],['9003','Response · Winter survey','Winter survey','105','completed','77','default',0,null,null,'2026-12-02T10:01:35Z']]);
 assert.equal(r.rows[1].answers,'How did you find us?: A podcast\nQuestion q-gone: Old answer');assert.deepEqual([r.rows[2].answers,r.rows[2].answers_json],[null,[]]);
 // who answered is not passed on
 assert.ok(!JSON.stringify(r.rows).includes('192.0.2.7')&&!JSON.stringify(r.rows).includes('edit_url'));
 // questions
 x=sm({json:answer});r=await run(surveymonkey,'questions',{survey:'105'},x);described(surveymonkeySpec,'questions',r);assert.deepEqual(x.calls.map(c=>c.url),[B+'surveys/105/details']);
 assert.deepEqual(r.rows.map(n=>[n.id,n.page,n.page_title,n.position,n.heading,n.family,n.subtype,n.required,n.choices,n.rows,n.columns,n.other]),[['q1',1,'About you',1,'How did you find us?','single_choice','vertical',true,'A friend, An ad',null,null,'Other (say which)'],['q2',1,'About you',2,'What do you use?','multiple_choice','vertical',false,'Phone, Laptop',null,null,null],['q3',1,'About you',3,'Anything else?','open_ended','essay',false,null,null,null,null],
  ['q4',2,null,1,'Rate us','matrix','rating',false,'Good, Bad','Speed, Price',null,null],['q5',2,null,2,'Per product','matrix','menu',false,'Large, Small','Tea','Size',null],['q6',2,null,3,'Where are you?','demographic','international',false,null,'City, Country',null,null]]);
 // refusals in plain words
 await assert.rejects(run(surveymonkey,'surveys',{},exitsOf({keyName:'SURVEYMONKEY_ACCESS_TOKEN'})),/user's own token/);
 await assert.rejects(run(surveymonkey,'surveys',{},sm({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(surveymonkey,'responses',{survey:'105'},sm({json:async url=>{if(url.endsWith('/details'))return details;throw refusal(403);}})),/may not read the responses to the survey 105.*View Response Details.*paid plan/);
 await assert.rejects(run(surveymonkey,'questions',{survey:'999'},sm({json:async()=>{throw refusal(404);}})),/does not find the survey 999/);
 await assert.rejects(run(surveymonkey,'questions',{survey:'105'},sm({json:async()=>{throw refusal(413);}})),/too large/);
 await assert.rejects(run(surveymonkey,'surveys',{},sm({json:async()=>{throw refusal(429);}})),/120 requests a minute and 500 a day/);
 await assert.rejects(run(surveymonkey,'responses',{},sm({json:answer})),/survey/i);await assert.rejects(run(surveymonkey,'responses',{survey:'105/../x'},sm({json:answer})),/survey/i);
});
