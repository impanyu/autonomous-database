import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Front, Help Scout and Statuspage, asked per user: a company's own conversations, inboxes, status pages and
// incidents as plain rows. No account is ever asked here: each operation runs against a stand-in for what the
// platform hands a source's code, answering in the shapes the publishers document, second page and refusals
// included. All keys and ids below are made up, and put together as the test runs.
const {at}=scratch('support-more-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{throughDoor}=await at('sources/door'),{specProblems}=await at('sources/spec');
const {front}=await at('sources/providers/front'),{frontSpec}=await at('sources/specs/front'),{helpscout}=await at('sources/providers/helpscout'),{helpscoutSpec}=await at('sources/specs/helpscout'),{statuspage}=await at('sources/providers/statuspage'),{statuspageSpec}=await at('sources/specs/statuspage');
const exitsOf=({key,keyName,settings={},json,post})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},
  post:async(url,body,o)=>{calls.push({how:'post',url,body,o});return (post||no('post'))(url,body,o,calls.length);},text:no('text'),download:no('download')}};};
// As the library's index runs an operation: the parameters checked against the tool's own, then its code with the exits, through the door.
const run=async(provider,operation,params,x)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return throughDoor({text:x.http.text,post:x.http.post,download:x.http.download},()=>tool.run(parseToolArgs(provider.id,tool,params),{http:{json:x.http.json},env:x.env,settings:x.settings||{}}));};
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

test('front: the token goes as Bearer; conversations come page by page by the page_token of next, asked for at api2 and not at the address next gives; times in seconds become ISO',async()=>{
 sameShape(front,frontSpec);assert.equal(frontSpec.access.keyEnv,'FRONT_API_TOKEN');
 const KEY=made('fr_','ab12'),fr=o=>exitsOf({key:KEY,keyName:'FRONT_API_TOKEN',...o});
 const conv=(id,more)=>({_links:{self:'https://acme.api.frontapp.com/conversations/'+id},id,subject:'Where is my order?',status:'assigned',status_category:'open',ticket_ids:['TICKET-1','TICKET-2'],assignee:{id:'tea_1',email:'bo@acme.example',username:'bo',first_name:'Bo',last_name:'Diaz',is_admin:false},
  recipient:{name:'Ann Lee',handle:'ann@shop.example',role:'from'},tags:[{id:'tag_1',name:'urgent'},{id:'tag_2',name:'vip'}],links:[],custom_fields:{},created_at:1764547200.123,updated_at:1764633600,waiting_since:1764590400,is_private:false,scheduled_reminders:[],metadata:{},type:'conversation',...more});
 let x=fr({json:async url=>q(url).get('page_token')?{_pagination:{next:null},_links:{self:'s'},_results:[conv('cnv_101',{status:'archived',assignee:null,recipient:null,tags:[],ticket_ids:[],waiting_since:null,status_category:null,subject:''})]}
  :{_pagination:{next:'https://acme.api.frontapp.com/conversations?limit=100&page_token=tok2'},_links:{self:'s'},_results:Array.from({length:100},(_,i)=>conv('cnv_'+(i+1)))}});
 let r=await run(front,'conversations',{status:'unassigned'},x);assert.equal(r.rows.length,101);described(front,frontSpec,'conversations',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>new URL(c.url).host+path(c.url)+'#'+q(c.url).get('page_token')),['api2.frontapp.com/conversations#null','api2.frontapp.com/conversations#tok2']);
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['limit=100','q[statuses]=unassigned']);
 assert.ok(x.calls.every(c=>c.how==='json'&&c.o.headers.Authorization==='Bearer '+KEY&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'cnv_1',subject:'Where is my order?',status:'assigned',status_category:'open',kind:'conversation',assignee:'Bo Diaz',assignee_email:'bo@acme.example',recipient:'ann@shop.example',recipient_name:'Ann Lee',recipient_role:'from',tags:'urgent, vip',tickets:'TICKET-1, TICKET-2',private:false,
  created_at:'2025-12-01T00:00:00.123Z',updated_at:'2025-12-02T00:00:00.000Z',waiting_since:'2025-12-01T12:00:00.000Z'});
 assert.deepEqual([r.rows[100].status,r.rows[100].assignee,r.rows[100].recipient,r.rows[100].tags,r.rows[100].tickets,r.rows[100].waiting_since,r.rows[100].subject],['archived',null,null,null,null,null,null]);
 // a count stops the reading: 100 wanted, one request
 x=fr({json:async()=>({_pagination:{next:'https://acme.api.frontapp.com/conversations?page_token=t'},_results:Array.from({length:100},(_,i)=>conv('cnv_'+i))})});
 r=await run(front,'conversations',{count:100},x);assert.equal(r.rows.length,100);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('q[statuses]'),null);
 // inboxes and teammates
 x=fr({json:async()=>({_pagination:{next:null},_results:[{id:'inb_1',name:'Support',is_private:false,is_public:true,address:'support@acme.example',type:'smtp'}]})});
 r=await run(front,'inboxes',{},x);described(front,frontSpec,'inboxes',r.rows);plain(r.rows);assert.deepEqual(r.rows,[{id:'inb_1',name:'Support',private:false,public:true}]);assert.equal(x.calls[0].url,'https://api2.frontapp.com/inboxes');
 x=fr({json:async()=>({_pagination:{next:null},_results:[{id:'tea_1',email:'bo@acme.example',username:'bo',first_name:'Bo',last_name:'Diaz',is_admin:true,is_available:true,is_blocked:false,type:'user',custom_fields:{}},{id:'tea_2',username:'rule_bot',first_name:'',last_name:'',type:'rule'}]})});
 r=await run(front,'teammates',{},x);described(front,frontSpec,'teammates',r.rows);plain(r.rows);
 assert.deepEqual(r.rows[0],{id:'tea_1',name:'Bo Diaz',username:'bo',email:'bo@acme.example',first_name:'Bo',last_name:'Diaz',admin:true,available:true,blocked:false,kind:'user'});assert.deepEqual([r.rows[1].name,r.rows[1].kind,r.rows[1].admin],['rule_bot','rule',null]);
 // refusals, said in plain words
 await assert.rejects(run(front,'inboxes',{},fr({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(front,'conversations',{},fr({json:async()=>{throw refusal(403);}})),/may not read conversations.*Access resources/);
 await assert.rejects(run(front,'conversations',{},fr({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(front,'conversations',{},fr({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(front,'conversations',{},fr({json:async()=>({nothing:1})})),/did not answer with a list/);
 await assert.rejects(run(front,'conversations',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(front,'conversations',{status:'open'},fr({})),/Invalid arguments/);
});

test('helpscout: the app id and secret are exchanged for a token by one POST, the token goes as Bearer; conversations follow the next link while it stays at Help Scout; inboxes page to totalPages',async()=>{
 sameShape(helpscout,helpscoutSpec);assert.equal(helpscoutSpec.access.keyEnv,'HELPSCOUT_API_KEY');
 const ID=made('app','ab12'),SECRET=made('sec','cd34'),TOKEN=made('tkn','ef56'),hs=o=>exitsOf({key:ID+':'+SECRET,keyName:'HELPSCOUT_API_KEY',post:async()=>({token_type:'bearer',access_token:TOKEN,expires_in:172800}),...o});
 const conv=(id,more)=>({id,number:id+500,threads:3,type:'email',folderId:11,status:'closed',state:'published',subject:'Refund please',preview:'Hello, I would like',mailboxId:85,assignee:{id:256,first:'Mr',last:'Robot',email:'none@nowhere.example'},createdBy:{id:12,type:'customer'},createdAt:'2026-12-01T09:00:00Z',
  closedBy:256,closedByUser:{id:256,type:'user',first:'Mr',last:'Robot',email:'none@nowhere.example'},closedAt:'2026-12-02T09:00:00Z',userUpdatedAt:'2026-12-02T09:00:00Z',customerWaitingSince:{time:'2026-12-01T18:00:00Z',friendly:'20 hours ago'},source:{type:'email',via:'customer'},
  tags:[{id:9150,color:'#929499',tag:'vip'},{id:9151,color:'#929499',tag:'refund'}],cc:[],bcc:[],primaryCustomer:{id:238604,type:'customer',first:'Ann',last:'Lee',email:'ann@shop.example'},customFields:[],_links:{self:{href:'https://api.helpscout.net/v3/conversations/'+id},web:{href:'https://secure.helpscout.net/conversation/'+id+'/'+(id+500)}},...more});
 const page=(list,next)=>({_embedded:{conversations:list},_links:{self:{href:'s'},...(next?{next:{href:next}}:{})}});
 let x=hs({json:async url=>q(url).get('cursor')?page([conv(3,{status:'active',assignee:null,closedAt:null,closedByUser:null,tags:[],customerWaitingSince:{},primaryCustomer:{id:1,email:'x@y.example'}})]):page([conv(1),conv(2)],'https://api.helpscout.net/v3/conversations?status=open&cursor=abc')});
 let r=await run(helpscout,'conversations',{status:'open',inbox:'85',tag:'vip',assigned_to:'256',since:'2026-11-01',modified_since:'2026-12-01T10:00:00Z',sort:'modifiedAt'},x);assert.equal(r.rows.length,3);described(helpscout,helpscoutSpec,'conversations',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.how+' '+path(c.url)),['post /v2/oauth2/token','json /v3/conversations','json /v3/conversations']);
 assert.equal(x.calls[0].url,'https://api.helpscout.net/v2/oauth2/token');assert.equal(x.calls[0].body,'grant_type=client_credentials&client_id='+ID+'&client_secret='+SECRET);assert.equal(x.calls[0].o.headers['Content-Type'],'application/x-www-form-urlencoded');
 assert.deepEqual([...q(x.calls[1].url)].map(e=>e.join('=')).sort(),['assignedId=256','createdSince=2026-11-01T00:00:00Z','inboxId=85','modifiedSince=2026-12-01T10:00:00Z','sortField=modifiedAt','status=open','tag=vip']);
 assert.equal(x.calls[2].url,'https://api.helpscout.net/v3/conversations?status=open&cursor=abc');
 assert.ok(x.calls.slice(1).every(c=>c.o.headers.Authorization==='Bearer '+TOKEN&&c.o.noCache===true));assert.ok(x.calls.every(c=>!c.url.includes(SECRET)&&!c.url.includes(TOKEN)));
 assert.deepEqual(r.rows[0],{id:'1',number:501,subject:'Refund please',status:'closed',state:'published',kind:'email',inbox_id:'85',assignee:'Mr Robot',assignee_email:'none@nowhere.example',customer:'Ann Lee',customer_email:'ann@shop.example',tags:'vip, refund',threads:3,source:'email',via:'customer',preview:'Hello, I would like',
  created_at:'2026-12-01T09:00:00Z',closed_at:'2026-12-02T09:00:00Z',closed_by:'Mr Robot',updated_at:'2026-12-02T09:00:00Z',waiting_since:'2026-12-01T18:00:00Z',url:'https://secure.helpscout.net/conversation/1/501'});
 assert.deepEqual([r.rows[2].status,r.rows[2].assignee,r.rows[2].closed_at,r.rows[2].closed_by,r.rows[2].tags,r.rows[2].waiting_since,r.rows[2].customer,r.rows[2].customer_email],['active',null,null,null,null,null,null,'x@y.example']);
 // left to itself every status is asked for; a next page somewhere else is not followed
 x=hs({json:async()=>page([conv(1)])});await run(helpscout,'conversations',{},x);assert.deepEqual([...q(x.calls[1].url)].map(e=>e.join('=')),['status=all']);
 x=hs({json:async()=>page([conv(1)],'https://elsewhere.example/v3/conversations?cursor=abc')});await assert.rejects(run(helpscout,'conversations',{},x),/outside its own address/);assert.equal(x.calls.filter(c=>c.how==='json').length,1);
 // inboxes: two pages
 const box=id=>({id,name:'Support '+id,slug:'slug'+id,email:'help'+id+'@acme.example',createdAt:'2025-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',_links:{}});
 x=hs({json:async url=>({_embedded:{mailboxes:q(url).get('page')==='1'?[box(1),box(2)]:[box(3)]},page:{size:50,totalElements:3,totalPages:2,number:Number(q(url).get('page'))}})});
 r=await run(helpscout,'inboxes',{},x);described(helpscout,helpscoutSpec,'inboxes',r.rows);plain(r.rows);assert.deepEqual(x.calls.slice(1).map(c=>path(c.url)+'?page='+q(c.url).get('page')),['/v2/mailboxes?page=1','/v2/mailboxes?page=2']);
 assert.deepEqual(r.rows[2],{id:'3',name:'Support 3',email:'help3@acme.example',slug:'slug3',created_at:'2025-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z'});
 // refusals
 await assert.rejects(run(helpscout,'inboxes',{},hs({post:async()=>{throw refusal(401);}})),/gave no token for the app id and secret.*HTTP 401/);
 await assert.rejects(run(helpscout,'inboxes',{},hs({post:async()=>({})})),/gave no token/);
 await assert.rejects(run(helpscout,'inboxes',{},hs({json:async()=>{throw refusal(401);}})),/did not accept the token it gave/);
 await assert.rejects(run(helpscout,'conversations',{},hs({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(helpscout,'conversations',{},hs({json:async()=>{throw refusal(400);}})),/did not take the question/);
 await assert.rejects(run(helpscout,'conversations',{},hs({json:async()=>{throw refusal(503);}})),e=>e instanceof PublicHttpError&&e.status===503);
 x=exitsOf({key:'justonevalue',keyName:'HELPSCOUT_API_KEY'});await assert.rejects(run(helpscout,'inboxes',{},x),/not "<app id>:<app secret>"/);assert.equal(x.calls.length,0);
 await assert.rejects(run(helpscout,'inboxes',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(helpscout,'conversations',{inbox:'support'},hs({})),/Invalid arguments/);
});

test('statuspage: the key goes after the word OAuth; incidents and components of one page come 100 at a time, the page asked first without a number, and what a page repeats is kept once',async()=>{
 sameShape(statuspage,statuspageSpec);assert.equal(statuspageSpec.access.keyEnv,'STATUSPAGE_API_KEY');
 const KEY=made('sp','0a1b'),sp=o=>exitsOf({key:KEY,keyName:'STATUSPAGE_API_KEY',...o}),P='5hv9vvbxclgp';
 let x=sp({json:async()=>[{id:P,created_at:'2025-01-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z',name:'Acme Status',page_description:'How Acme is doing',headline:'All about uptime',branding:'basic',subdomain:'acme',domain:'status.acme.example',url:'https://acme.example',time_zone:'UTC',hidden_from_search:false}]});
 let r=await run(statuspage,'pages',{},x);described(statuspage,statuspageSpec,'pages',r.rows);plain(r.rows);
 assert.deepEqual(r.rows,[{id:P,name:'Acme Status',description:'How Acme is doing',headline:'All about uptime',subdomain:'acme',domain:'status.acme.example',url:'https://acme.example',time_zone:'UTC',created_at:'2025-01-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z'}]);
 assert.equal(x.calls[0].url,'https://api.statuspage.io/v1/pages');assert.ok(x.calls.every(c=>c.o.headers.Authorization==='OAuth '+KEY&&c.o.noCache===true&&!c.url.includes(KEY)));
 const inc=(id,more)=>({id,page_id:P,name:'Database down',status:'resolved',impact:'major',impact_override:null,shortlink:'https://stspg.io/'+id,created_at:'2026-12-01T10:00:00Z',updated_at:'2026-12-01T11:30:00Z',monitoring_at:'2026-12-01T11:00:00Z',resolved_at:'2026-12-01T11:30:00Z',scheduled_for:null,scheduled_until:null,
  components:[{id:'c1',name:'API'},{id:'c2',name:'Database'}],incident_updates:[{id:'u1',status:'resolved',body:'Fixed'},{id:'u2',status:'investigating',body:'Looking'}],metadata:{},...more});
 // pages that count from 1: the first answer comes again as page 1 and is not counted twice; page 2 brings the rest
 const all=[...Array.from({length:100},(_,i)=>inc('inc'+(i+1))),inc('inc101',{status:'investigating',resolved_at:null,monitoring_at:null,components:[],incident_updates:undefined})];
 x=sp({json:async url=>{const p=Number(q(url).get('page')||1);return all.slice((p-1)*100,p*100);}});
 r=await run(statuspage,'incidents',{page:P,search:'database'},x);assert.equal(r.rows.length,101);described(statuspage,statuspageSpec,'incidents',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>path(c.url)+'#'+q(c.url).get('page')+'#'+q(c.url).get('limit')+'#'+q(c.url).get('q')),[null,'1','2'].map(n=>'/v1/pages/'+P+'/incidents#'+n+'#100#database'));
 assert.deepEqual(r.rows[0],{id:'inc1',page_id:P,name:'Database down',status:'resolved',impact:'major',impact_override:null,components:'API, Database',updates:2,created_at:'2026-12-01T10:00:00Z',updated_at:'2026-12-01T11:30:00Z',monitoring_at:'2026-12-01T11:00:00Z',resolved_at:'2026-12-01T11:30:00Z',minutes_to_resolve:90,
  scheduled_for:null,scheduled_until:null,url:'https://stspg.io/inc1'});
 assert.deepEqual([r.rows[100].id,r.rows[100].status,r.rows[100].resolved_at,r.rows[100].minutes_to_resolve,r.rows[100].components,r.rows[100].updates],['inc101','investigating',null,null,null,null]);
 // pages that count from 0: page 1 is already the second
 x=sp({json:async url=>{const p=Number(q(url).get('page')||0);return all.slice(p*100,(p+1)*100);}});r=await run(statuspage,'incidents',{page:P},x);assert.equal(r.rows.length,101);assert.equal(x.calls.length,2);assert.equal(q(x.calls[0].url).get('q'),null);
 // components, by per_page
 x=sp({json:async()=>[{id:'c1',page_id:P,group_id:'g1',created_at:'2025-01-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z',group:false,name:'API',description:'The public API',position:1,status:'operational',showcase:true,only_show_if_degraded:false,automation_email:'x@y.example',start_date:'2025-01-01'}]});
 r=await run(statuspage,'components',{page:P},x);described(statuspage,statuspageSpec,'components',r.rows);plain(r.rows);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('per_page'),'100');
 assert.deepEqual(r.rows,[{id:'c1',page_id:P,name:'API',description:'The public API',status:'operational',group_id:'g1',is_group:false,position:1,showcase:true,only_show_if_degraded:false,start_date:'2025-01-01',created_at:'2025-01-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z'}]);
 // refusals
 await assert.rejects(run(statuspage,'pages',{},sp({json:async()=>{throw refusal(401);}})),/did not accept the key/);
 await assert.rejects(run(statuspage,'incidents',{page:P},sp({json:async()=>{throw refusal(404);}})),/has no incidents of page/);
 await assert.rejects(run(statuspage,'incidents',{page:P},sp({json:async()=>{throw refusal(420);}})),/too fast \(HTTP 420\)/);
 await assert.rejects(run(statuspage,'components',{page:P},sp({json:async()=>{throw refusal(429);}})),/too fast \(HTTP 429\)/);
 await assert.rejects(run(statuspage,'pages',{},sp({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(statuspage,'pages',{},sp({json:async()=>({error:'x'})})),/did not answer with a list/);
 await assert.rejects(run(statuspage,'pages',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(statuspage,'incidents',{},sp({})),/Invalid arguments/);
 await assert.rejects(run(statuspage,'incidents',{page:'../x'},sp({})),/Invalid arguments/);
});
