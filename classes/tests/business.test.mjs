import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from '../../sources/tests/_emit.mjs';
// The whole way from a connected account to its user's own objects, for the classes of a business's help desk, tracker
// and sales: the real code of each source and the real class with its feeds, on a platform — only the door out is a
// stand-in that answers as the publishers document. Nothing leaves this machine; all names and tokens are made up.
process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
const {at}=scratch('class-business-test',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const real=lib.sourceLibrary(),packs=cls.classLibrary();
const ANSWERS=[
 [/acme\.zendesk\.com\/api\/v2\/tickets\?/,{tickets:[{id:11,subject:'Cannot log in',description:'It says wrong password',status:'solved',priority:'high',type:'incident',requester_id:7,assignee_id:9,organization_id:3,tags:['login'],via:{channel:'email'},satisfaction_rating:{score:'good'},created_at:'2026-12-01T08:00:00Z',updated_at:'2026-12-01T12:00:00Z'},
   {id:12,subject:'Invoice missing',status:'open',priority:'normal',type:'question',requester_id:8,via:{channel:'web'},created_at:'2026-12-02T08:00:00Z',updated_at:'2026-12-02T08:00:00Z'}],meta:{has_more:false}}],
 [/acme\.zendesk\.com\/api\/v2\/ticket_metrics\?/,{ticket_metrics:[{id:1,ticket_id:11,reply_time_in_minutes:{calendar:30,business:30},full_resolution_time_in_minutes:{calendar:240,business:200},replies:2,reopens:0,solved_at:'2026-12-01T12:00:00Z'},{id:2,ticket_id:999,reply_time_in_minutes:{calendar:5,business:5}}],meta:{has_more:false}}],
 [/acme\.atlassian\.net\/rest\/api\/3\/search\/jql\?/,{isLast:true,issues:[{key:'EX-2',fields:{summary:'Fix login',issuetype:{name:'Bug'},status:{name:'In Review',statusCategory:{name:'In Progress'}},priority:{name:'High'},project:{key:'EX'},assignee:{displayName:'Mia'},created:'2026-12-01T10:00:00.000+0000',updated:'2026-12-20T10:00:00.000+0000',duedate:'2026-12-31',timeoriginalestimate:7200,timespent:5400}}]}],
 [/acme\.my\.salesforce\.com\/services\/data\/v64\.0\/query\?q=SELECT.*FROM%20Opportunity/,{done:true,records:[{Id:'006A',Name:'Acme renewal',StageName:'Negotiation',Amount:12000,Probability:75,CloseDate:'2026-12-20',IsClosed:false,IsWon:false,Type:'Existing Business',CreatedDate:'2026-11-01T00:00:00.000+0000',LastModifiedDate:'2026-12-10T00:00:00.000+0000'}]}],
 [/acme\.my\.salesforce\.com\/services\/data\/v64\.0\/query\?q=SELECT.*FROM%20Account/,{done:true,records:[{Id:'001A',Name:'Acme',Type:'Customer',Industry:'Retail',NumberOfEmployees:40,BillingCountry:'FR',CreatedDate:'2026-01-01T00:00:00.000+0000'}]}],
 [/acme\.my\.salesforce\.com\/services\/data\/v64\.0\/query\?q=SELECT.*FROM%20Case/,{done:true,records:[{Id:'500K',CaseNumber:'00001026',Subject:'Broken',Status:'Closed',Priority:'High',Origin:'Email',Type:'Problem',IsClosed:true,ClosedDate:'2026-12-02T00:00:00.000+0000',AccountId:'001A',ContactId:'003C',OwnerId:'005B',CreatedDate:'2026-12-01T00:00:00.000+0000',LastModifiedDate:'2026-12-02T00:00:00.000+0000'}]}]];
const asked=[];const door={json:async url=>{asked.push(url);const hit=ANSWERS.find(([re])=>re.test(url));if(!hit)throw new Error('the stand-in has no answer for '+url);return hit[1];}};
// The four sources as they are, their requests answered here; every other source is left out (nothing else is asked).
const stood=Object.fromEntries(['zendesk','jira','salesforce','hubspot','pipedrive','asana','freshdesk','trello','intercom','linear','clickup','github_account','calendly','monday','bamboohr','harvest','gorgias'].map(id=>[id,{describe:real[id].describe,run:(op,params,exits)=>real[id].run(op,params,{...exits,http:{...exits.http,...door}})}]));
app.install({sources:stood,packs:Object.fromEntries(['support_ticket','work_item','deal','company'].map(id=>[id,packs[id]]))});
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana');const call=(c,t,a)=>o.callTool(db,c,t,a);
const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'};

test('a connected help desk, tracker and sales org fill their user\'s own tickets, work items, deals and companies',async()=>{
 await call(boss,'class.install',{ids:['support_ticket','work_item','deal','company']});
 const z=await call(amy,'connection.connect',{source:'zendesk',secret:'amy@acme.example:tok-made-up-1234',settings:{subdomain:'acme'}});assert.deepEqual(z.feeds.sort(),['support-ticket-zendesk-times.amy','support-ticket-zendesk.amy']);
 const j=await call(amy,'connection.connect',{source:'jira',secret:'amy@acme.example:jtok-made-up-1234',settings:{site:'acme'}});assert.deepEqual(j.feeds,['work-item-jira.amy']);
 const s=await call(amy,'connection.connect',{source:'salesforce',secret:'sf-token-made-up-1234',settings:{domain:'acme'}});assert.deepEqual(s.feeds.sort(),['company-salesforce.amy','deal-salesforce.amy','support-ticket-salesforce.amy']);
 let due=await call(dana,'feed.due',{limit:50});let bad=due.ran.filter(x=>x.error);assert.deepEqual(bad,[]);
 // the times of a ticket are added to tickets already there: a second round in case they were asked before the tickets
 due=await call(dana,'feed.due',{limit:50,force:true}).catch(()=>null);if(!due)for(const id of z.feeds)await call(dana,'feed.run',{id});
 const of=async kind=>Object.fromEntries((await db.query('select id, readers, data from objects where kind=$1 order by id',[kind])).rows.map(r=>[r.id,r]));
 const tk=await of('support_ticket');assert.deepEqual(Object.keys(tk),['amy:salesforce:500K','amy:zendesk:11','amy:zendesk:12']);assert.deepEqual(tk['amy:zendesk:11'].readers,['amy']);
 const t=tk['amy:zendesk:11'].data;assert.deepEqual({s:t.subject,st:t.status,k:t.kind,ch:t.channel,sat:t.satisfaction,since:String(t.since).slice(0,10),fr:t.first_reply_minutes,rm:t.resolution_minutes,rb:t.resolution_business_minutes,re:t.replies,sv:String(t.solved_at).slice(0,10)},
  {s:'Cannot log in',st:'solved',k:'incident',ch:'email',sat:'good',since:'2026-12-01',fr:30,rm:240,rb:200,re:2,sv:'2026-12-01'});
 assert.equal(tk['amy:zendesk:12'].data.first_reply_minutes,undefined);assert.equal(Object.keys(tk).some(k=>k.endsWith(':999')),false);                     // times of a ticket not there make no ticket
 const c=tk['amy:salesforce:500K'].data;assert.deepEqual({s:c.subject,k:c.kind,ch:c.channel,closed:c.closed,who:c.requester_id,org:c.organization_id,sv:String(c.solved_at).slice(0,10)},{s:'Broken',k:'Problem',ch:'Email',closed:true,who:'003C',org:'001A',sv:'2026-12-02'});
 const w=(await of('work_item'))['amy:jira:EX-2'].data;assert.deepEqual({n:w.name,k:w.kind,s:w.status,c:w.status_category,p:w.project,a:w.assignee,due:String(w.due).slice(0,10),e:w.estimate_hours,sp:w.spent_hours},{n:'Fix login',k:'Bug',s:'In Review',c:'In Progress',p:'EX',a:'Mia',due:'2026-12-31',e:2,sp:1.5});
 const d=(await of('deal'))['amy:salesforce:006A'].data;assert.deepEqual({n:d.name,a:d.amount,s:d.stage,p:d.probability,k:d.kind,c:String(d.closes_at).slice(0,10),won:d.won,closed:d.closed},{n:'Acme renewal',a:12000,s:'Negotiation',p:0.75,k:'Existing Business',c:'2026-12-20',won:false,closed:false});
 const co=(await of('company'))['amy:salesforce:001A'].data;assert.deepEqual({n:co.name,k:co.kind,i:co.industry,e:co.employees,c:co.country},{n:'Acme',k:'Customer',i:'Retail',e:40,c:'FR'});
 assert.ok(asked.some(u=>decodeURIComponent(u).includes('jql=created+>=+-730d')||decodeURIComponent(u.replace(/\+/g,' ')).includes('jql=created >= -730d')),'jira was asked for two years');
});

test('the jobs and pages made ready work on those classes as they are',async()=>{
 const refine=layers.callerFor('refine','user:admin'),out=layers.callerFor('io_out','user:admin');
 await call(refine,'job.install',{id:'refine.pipeline',params:{class:'deal',stage:'stage',amount:'amount',probability:'probability'},every:'off'});
 const r=await call(refine,'job.run',{id:'refine.pipeline_deal'});assert.equal(r.error,undefined,JSON.stringify(r).slice(0,400));assert.deepEqual({o:r.returned.open,s:r.returned.stages},{o:12000,s:1});
 await call(refine,'job.install',{id:'refine.service',params:{class:'support_ticket',opened:'since',closed:'solved_at',by:'channel',target_hours:8},every:'off'});
 const v=await call(refine,'job.run',{id:'refine.service_support_ticket'});assert.equal(v.error,undefined,JSON.stringify(v).slice(0,400));assert.deepEqual({d:v.returned.done,o:v.returned.open,m:v.returned.median_hours},{d:2,o:1,m:14});
 const f=(await call(refine,'finding.list',{where:{about:'support_ticket'},limit:20})).rows;assert.match(f.find(x=>x.subject==='all').says,/support_ticket: 2 done, usually in 14 hours .* 50% within 8 hours; 1 still open/);
 const pg=await call(out,'page.install',{id:'stages',params:{class:'deal',value:'amount'},audience:'members'});const shown=await call(amy,'page.show',{id:pg.made[0].id});
 assert.deepEqual(shown.blocks.map(b=>b.show||'table'),['bar','numbers','table','board']);assert.deepEqual(shown.blocks[0].rows,[{stage:'Negotiation',amount:12000}]);assert.equal(shown.blocks[3].rows[0].name,'Acme renewal');
 // another member sees the page, and none of amy's deals
 const bob={writes:[],sees:['io_out'],by:'user:bob',user:'bob'};const his=await call(bob,'page.show',{id:pg.made[0].id});assert.deepEqual(his.blocks[0].rows,[]);assert.equal(his.blocks[3].rows.length,0);
});
