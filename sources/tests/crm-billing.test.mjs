import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// ActiveCampaign, Recurly and Shippo, asked per user: a business's own contacts, deals, campaigns, subscriptions,
// invoices, shipping labels and orders as plain rows. No account is ever asked here: each operation runs against a
// stand-in for what the platform hands a source's code, answering in the shapes the publishers document, second page
// and refusals included. All keys and ids below are made up, and put together as the test runs.
const {at}=scratch('crm-billing-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const {activecampaign}=await at('sources/providers/activecampaign'),{activecampaignSpec}=await at('sources/specs/activecampaign'),{recurly}=await at('sources/providers/recurly'),{recurlySpec}=await at('sources/specs/recurly'),{shippo}=await at('sources/providers/shippo'),{shippoSpec}=await at('sources/specs/shippo');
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

test('activecampaign: the key goes in Api-Token to the account\'s own host; contacts are walked by id, deals and campaigns by offset to meta.total; codes become words',async()=>{
 sameShape(activecampaign,activecampaignSpec);assert.equal(activecampaignSpec.access.keyEnv,'ACTIVECAMPAIGN_API_KEY');assert.deepEqual(activecampaignSpec.access.settings,['host']);
 const KEY=made('ac','9f8e'),ac=o=>exitsOf({key:KEY,keyName:'ACTIVECAMPAIGN_API_KEY',settings:{host:'acme.api-us1.com'},...o}),B='https://acme.api-us1.com/api/3/';
 const contact=(id,more)=>({id:String(id),email:'p'+id+'@shop.example',firstName:'Ann',lastName:'Lee',phone:'+1 555 0100',orgname:'Acme',cdate:'2026-11-01T10:00:00-05:00',udate:'2026-12-01T10:00:00-06:00',bounced_hard:'0',bounced_soft:'2',sentcnt:'14',deleted:'0',links:{},...more});
 let x=ac({json:async url=>q(url).get('id_greater')?{contacts:[contact(101,{firstName:'',lastName:'',phone:'',orgname:'',deleted:'1'})],meta:{total:'101'}}:{contacts:Array.from({length:100},(_,i)=>contact(i+1)),meta:{total:'101',page_input:{}}}});
 let r=await run(activecampaign,'contacts',{search:'shop',list:'3',tag:'12',status:'active',created_since:'2026-11-01',updated_since:'2026-12-01T00:00:00Z'},x);assert.equal(r.rows.length,101);described(activecampaign,activecampaignSpec,'contacts',r.rows);plain(r.rows);
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['filters[created_after]=2026-11-01','filters[updated_after]=2026-12-01T00:00:00Z','limit=100','listid=3','orders[id]=ASC','search=shop','status=1','tagid=12']);
 assert.deepEqual(x.calls.map(c=>path(c.url)+'#'+q(c.url).get('id_greater')),['/api/3/contacts#null','/api/3/contacts#100']);
 assert.ok(x.calls.every(c=>c.url.startsWith(B)&&c.o.headers['Api-Token']===KEY&&c.o.noCache===true&&!c.url.includes(KEY)&&c.o.headers.Authorization===undefined));
 assert.deepEqual(r.rows[0],{id:'1',email:'p1@shop.example',first_name:'Ann',last_name:'Lee',phone:'+1 555 0100',organization:'Acme',hard_bounces:0,soft_bounces:2,campaigns_sent:14,deleted:false,created_at:'2026-11-01T10:00:00-05:00',updated_at:'2026-12-01T10:00:00-06:00'});
 assert.deepEqual([r.rows[100].first_name,r.rows[100].phone,r.rows[100].organization,r.rows[100].deleted],[null,null,null,true]);
 // deals: two pages by offset; status 1 is won; an id of 0 is no one
 const deal=(id,more)=>({id:String(id),title:'Renewal '+id,value:'1872151',currency:'usd',status:1,group:'1',stage:'4',owner:'3',contact:'51',account:'0',organization:null,percent:null,winProbability:64,nextdate:null,cdate:'2026-11-03T09:00:00-05:00',mdate:'2026-12-03T09:00:00-06:00',links:{},...more});
 x=ac({json:async url=>({deals:q(url).get('offset')==='0'?Array.from({length:100},(_,i)=>deal(i+1)):[deal(101,{status:0,value:'',winProbability:null,currency:''})],meta:{total:101,currencies:{}}})});
 r=await run(activecampaign,'deals',{status:'won',pipeline:'1',stage:'4',owner:'3',created_since:'2026-11-01',updated_since:'2026-12-01'},x);assert.equal(r.rows.length,101);described(activecampaign,activecampaignSpec,'deals',r.rows);plain(r.rows);
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['filters[created_after]=2026-11-01','filters[group]=1','filters[owner]=3','filters[stage]=4','filters[status]=1','filters[updated_after]=2026-12-01','limit=100','offset=0','orders[cdate]=DESC']);
 assert.deepEqual(x.calls.map(c=>q(c.url).get('offset')),['0','100']);
 assert.deepEqual(r.rows[0],{id:'1',title:'Renewal 1',value:1872151,currency:'USD',status:'won',pipeline_id:'1',stage_id:'4',owner_id:'3',contact_id:'51',account_id:null,percent:null,win_probability:64,next_date:null,created_at:'2026-11-03T09:00:00-05:00',updated_at:'2026-12-03T09:00:00-06:00'});
 assert.deepEqual([r.rows[100].status,r.rows[100].value,r.rows[100].currency,r.rows[100].win_probability],['open',null,null,null]);
 // the total ends the reading even on a full page
 x=ac({json:async()=>({deals:Array.from({length:100},(_,i)=>deal(i+1)),meta:{total:100}})});r=await run(activecampaign,'deals',{},x);assert.equal(x.calls.length,1);assert.equal(r.rows.length,100);
 // campaigns: counts come as text and are made numbers; status 5 is complete
 x=ac({json:async()=>({campaigns:[{id:'7',name:'December news',type:'single',status:'5',cdate:'2026-12-01T08:00:00-06:00',mdate:'2026-12-02T08:00:00-06:00',sdate:'2026-12-02T09:00:00-06:00',ldate:'2026-12-02T09:30:00-06:00',send_amt:'1200',opens:'800',uniqueopens:'500',linkclicks:'90',uniquelinkclicks:'70',unsubscribes:'4',hardbounces:'3',softbounces:'6',forwards:'1',replies:'2',links:{}},
  {id:'8',name:'Draft',type:'single',status:'0',cdate:'2026-12-10T08:00:00-06:00',mdate:null,sdate:null,ldate:null,send_amt:'0'}],meta:{total:'2'}})});
 r=await run(activecampaign,'campaigns',{},x);described(activecampaign,activecampaignSpec,'campaigns',r.rows);plain(r.rows);assert.equal(q(x.calls[0].url).get('orders[sdate]'),'DESC');
 assert.deepEqual(r.rows[0],{id:'7',name:'December news',type:'single',status:'complete',sent:1200,opens:800,unique_opens:500,clicks:90,unique_clicks:70,unsubscribes:4,hard_bounces:3,soft_bounces:6,forwards:1,replies:2,created_at:'2026-12-01T08:00:00-06:00',updated_at:'2026-12-02T08:00:00-06:00',sent_at:'2026-12-02T09:00:00-06:00',last_sent_at:'2026-12-02T09:30:00-06:00'});
 assert.deepEqual([r.rows[1].status,r.rows[1].sent,r.rows[1].opens,r.rows[1].sent_at],['draft',0,null,null]);
 // the host: a whole address is taken down to its host; without one, or with something that is no host, nothing is asked
 x=ac({settings:{host:'https://Acme.activehosted.com/api/3'},json:async()=>({campaigns:[],meta:{total:'0'}})});await run(activecampaign,'campaigns',{},x);assert.ok(x.calls[0].url.startsWith('https://acme.activehosted.com/api/3/campaigns?'));
 for(const host of [undefined,'acme','key@evil.example','acme..example','a b.com','127.0.0.1']){x=ac({settings:{host}});await assert.rejects(run(activecampaign,'campaigns',{},x),/says the host of the account's API/);assert.equal(x.calls.length,0);}
 // refusals
 await assert.rejects(run(activecampaign,'contacts',{},ac({json:async()=>{throw refusal(403);}})),/did not accept the key of this connection for contacts \(HTTP 403\)/);
 await assert.rejects(run(activecampaign,'deals',{},ac({json:async()=>{throw refusal(401);}})),/did not accept the key/);
 await assert.rejects(run(activecampaign,'deals',{},ac({json:async()=>{throw refusal(404);}})),/check the host/);
 await assert.rejects(run(activecampaign,'deals',{},ac({json:async()=>{throw refusal(429);}})),/too fast.*5 requests a second/);
 await assert.rejects(run(activecampaign,'deals',{},ac({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(activecampaign,'deals',{},ac({json:async()=>({message:'x'})})),/did not answer with a list of deals/);
 await assert.rejects(run(activecampaign,'deals',{},exitsOf({settings:{host:'acme.api-us1.com'}})),/own key: ask through a connection/);
 await assert.rejects(run(activecampaign,'deals',{status:'pending'},ac({})),/Invalid arguments/);
 await assert.rejects(run(activecampaign,'contacts',{list:'main'},ac({})),/Invalid arguments/);
});

test('recurly: the key goes as the name of HTTP Basic with the version in Accept, to the US or the EU host; subscriptions and invoices follow next while has_more; amounts stay whole units',async()=>{
 sameShape(recurly,recurlySpec);assert.equal(recurlySpec.access.keyEnv,'RECURLY_API_KEY');assert.deepEqual(recurlySpec.access.settings,['region?']);
 const KEY=made('rk','7c6d'),re=o=>exitsOf({key:KEY,keyName:'RECURLY_API_KEY',...o}),AUTH='Basic '+Buffer.from(KEY+':').toString('base64');
 const account={id:'acct1',object:'account',code:'cust-9',email:'ann@shop.example',first_name:'Ann',last_name:'Lee',company:'Shop Ltd'};
 const sub=(id,more)=>({id,object:'subscription',uuid:'uuid'+id,account,plan:{id:'plan1',object:'plan',code:'gold',name:'Gold'},state:'active',currency:'USD',unit_amount:49.5,quantity:2,subtotal:99,tax:8.17,total:107.17,collection_method:'automatic',auto_renew:true,remaining_billing_cycles:11,
  current_period_started_at:'2026-12-01T00:00:00Z',current_period_ends_at:'2027-01-01T00:00:00Z',trial_started_at:null,trial_ends_at:null,activated_at:'2026-06-01T00:00:00Z',canceled_at:null,expires_at:null,paused_at:null,created_at:'2026-06-01T00:00:00Z',updated_at:'2026-12-01T00:00:05Z',add_ons:[],...more});
 let x=re({json:async url=>q(url).get('cursor')?{object:'list',has_more:false,next:null,data:[sub('s3',{state:'canceled',canceled_at:'2026-12-10T00:00:00Z',expires_at:'2027-01-01T00:00:00Z',account:{id:'acct2',code:'c2',company:'Beta GmbH'},tax:null})]}
  :{object:'list',has_more:true,next:'/subscriptions?cursor=abc123&limit=200&order=desc&sort=created_at',data:[sub('s1'),sub('s2')]}});
 let r=await run(recurly,'subscriptions',{state:'live',since:'2026-06-01',until:'2026-12-31T23:59:59Z'},x);assert.equal(r.rows.length,3);described(recurly,recurlySpec,'subscriptions',r.rows);plain(r.rows);
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['begin_time=2026-06-01T00:00:00Z','end_time=2026-12-31T23:59:59Z','limit=200','order=desc','sort=created_at','state=live']);
 assert.equal(x.calls[1].url,'https://v3.recurly.com/subscriptions?cursor=abc123&limit=200&order=desc&sort=created_at');
 assert.ok(x.calls.every(c=>c.url.startsWith('https://v3.recurly.com/')&&c.o.headers.Authorization===AUTH&&c.o.headers.Accept==='application/vnd.recurly.v2021-02-25+json'&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'s1',uuid:'uuids1',account_id:'acct1',account_code:'cust-9',customer:'Ann Lee',customer_email:'ann@shop.example',plan_code:'gold',plan_name:'Gold',state:'active',currency:'USD',unit_amount:49.5,quantity:2,subtotal:99,tax:8.17,total:107.17,collection_method:'automatic',auto_renew:true,remaining_billing_cycles:11,
  current_period_started_at:'2026-12-01T00:00:00Z',current_period_ends_at:'2027-01-01T00:00:00Z',trial_started_at:null,trial_ends_at:null,activated_at:'2026-06-01T00:00:00Z',canceled_at:null,expires_at:null,paused_at:null,created_at:'2026-06-01T00:00:00Z',updated_at:'2026-12-01T00:00:05Z'});
 assert.deepEqual([r.rows[2].state,r.rows[2].customer,r.rows[2].customer_email,r.rows[2].canceled_at,r.rows[2].tax],['canceled','Beta GmbH',null,'2026-12-10T00:00:00Z',null]);
 // what changed is read the earliest first, as Recurly asks; a site in Europe is asked at its own host; a small count asks for no more
 x=re({settings:{region:'eu'},json:async()=>({object:'list',has_more:true,next:'/subscriptions?cursor=zzz',data:[sub('s1'),sub('s2')]})});r=await run(recurly,'subscriptions',{sort:'updated_at',count:2},x);assert.equal(x.calls.length,1);assert.equal(r.rows.length,2);
 assert.ok(x.calls[0].url.startsWith('https://v3.eu.recurly.com/subscriptions?'));assert.deepEqual([q(x.calls[0].url).get('sort'),q(x.calls[0].url).get('order'),q(x.calls[0].url).get('limit')],['updated_at','asc','2']);
 // invoices
 const inv=(id,more)=>({id,object:'invoice',number:'1042',type:'charge',state:'past_due',origin:'renewal',account,subscription_ids:['s1','s2'],currency:'EUR',subtotal:100,discount:10,tax:17.1,total:107.1,paid:50,balance:57.1,refundable_amount:50,collection_method:'manual',po_number:'PO-7',created_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-02T00:00:00Z',due_at:'2026-12-15T00:00:00Z',closed_at:null,line_items:[],transactions:[],...more});
 x=re({json:async()=>({object:'list',has_more:false,next:null,data:[inv('i1'),inv('i2',{type:'credit',state:'closed',subscription_ids:[],po_number:null})]})});
 r=await run(recurly,'invoices',{state:'past_due'},x);described(recurly,recurlySpec,'invoices',r.rows);plain(r.rows);assert.equal(path(x.calls[0].url),'/invoices');assert.equal(q(x.calls[0].url).get('state'),'past_due');
 assert.deepEqual(r.rows[0],{id:'i1',number:'1042',kind:'charge',state:'past_due',origin:'renewal',account_id:'acct1',account_code:'cust-9',customer:'Ann Lee',customer_email:'ann@shop.example',subscription_ids:'s1, s2',currency:'EUR',subtotal:100,discount:10,tax:17.1,total:107.1,paid:50,balance:57.1,refundable_amount:50,collection_method:'manual',po_number:'PO-7',
  created_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-02T00:00:00Z',due_at:'2026-12-15T00:00:00Z',closed_at:null});
 assert.deepEqual([r.rows[1].kind,r.rows[1].subscription_ids,r.rows[1].po_number],['credit',null,null]);
 // a next page somewhere else is not followed
 x=re({json:async()=>({object:'list',has_more:true,next:'https://elsewhere.example/invoices?cursor=1',data:[inv('i1')]})});await assert.rejects(run(recurly,'invoices',{},x),/outside its own address/);assert.equal(x.calls.length,1);
 // refusals
 await assert.rejects(run(recurly,'invoices',{},re({json:async()=>{throw refusal(401);}})),/did not accept the key/);
 await assert.rejects(run(recurly,'invoices',{},re({json:async()=>{throw refusal(403);}})),/may not read invoices/);
 await assert.rejects(run(recurly,'invoices',{},re({json:async()=>{throw refusal(429);}})),/too fast.*1,000 reads a minute/);
 await assert.rejects(run(recurly,'invoices',{},re({json:async()=>{throw refusal(406);}})),e=>e instanceof PublicHttpError&&e.status===406);
 await assert.rejects(run(recurly,'invoices',{},re({json:async()=>({error:{type:'x'}})})),/did not answer with a list of invoices/);
 await assert.rejects(run(recurly,'invoices',{},exitsOf({})),/own key: ask through a connection/);
 x=re({settings:{region:'asia'}});await assert.rejects(run(recurly,'invoices',{},x),/"region" of a Recurly connection/);assert.equal(x.calls.length,0);
 await assert.rejects(run(recurly,'subscriptions',{state:'paid'},re({})),/Invalid arguments/);
 await assert.rejects(run(recurly,'subscriptions',{since:'last week'},re({})),/Invalid arguments/);
});

test('shippo: the token goes after the word ShippoToken; labels and orders come 100 a page while next is given; amounts sent as text become numbers, and a label\'s file is not read',async()=>{
 sameShape(shippo,shippoSpec);assert.equal(shippoSpec.access.keyEnv,'SHIPPO_API_TOKEN');
 const KEY=made('shp','5e4f'),sh=o=>exitsOf({key:KEY,keyName:'SHIPPO_API_TOKEN',...o}),B='https://api.goshippo.com/';
 const label=(id,more)=>({object_id:id,object_state:'VALID',status:'SUCCESS',object_created:'2026-12-01T10:00:00.123Z',object_updated:'2026-12-01T10:00:05.000Z',object_owner:'ops@acme.example',test:false,rate:{object_id:'rate1',amount:'8.25',currency:'USD',provider:'USPS',servicelevel_name:'Priority Mail',servicelevel_token:'usps_priority'},
  parcel:'parcel1',tracking_number:'9205590164917312751089',tracking_status:'TRANSIT',eta:'2026-12-04T00:00:00Z',tracking_url_provider:'https://tools.usps.example/go?n=9205590164917312751089',label_url:'https://labels.example/secret-label.pdf',commercial_invoice_url:null,messages:[],metadata:'',...more});
 let x=sh({json:async url=>q(url).get('page')==='1'?{next:B+'transactions?page=2&results=100',previous:null,results:Array.from({length:100},(_,i)=>label('lab'+(i+1)))}:{next:null,previous:B+'transactions?page=1',results:[label('lab101',{status:'ERROR',rate:'rate9',tracking_number:'',tracking_status:'UNKNOWN',eta:null,test:true})]}});
 let r=await run(shippo,'labels',{status:'SUCCESS',tracking_status:'TRANSIT',since:'2026-12-01',until:'2026-12-31T00:00:00Z'},x);assert.equal(r.rows.length,101);described(shippo,shippoSpec,'labels',r.rows);plain(r.rows);
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['object_created_gte=2026-12-01','object_created_lt=2026-12-31T00:00:00Z','object_status=SUCCESS','page=1','results=100','tracking_status=TRANSIT']);
 assert.deepEqual(x.calls.map(c=>path(c.url)+'#'+q(c.url).get('page')),['/transactions#1','/transactions#2']);
 assert.ok(x.calls.every(c=>c.url.startsWith(B)&&c.o.headers.Authorization==='ShippoToken '+KEY&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'lab1',status:'SUCCESS',state:'VALID',carrier:'USPS',service:'Priority Mail',amount:8.25,currency:'USD',rate_id:'rate1',parcel_id:'parcel1',tracking_number:'9205590164917312751089',tracking_status:'TRANSIT',tracking_url:'https://tools.usps.example/go?n=9205590164917312751089',eta:'2026-12-04T00:00:00Z',test:false,
  created_at:'2026-12-01T10:00:00.123Z',updated_at:'2026-12-01T10:00:05.000Z'});
 assert.ok(!JSON.stringify(r.rows).includes('secret-label'));
 assert.deepEqual([r.rows[100].status,r.rows[100].carrier,r.rows[100].amount,r.rows[100].rate_id,r.rows[100].tracking_number,r.rows[100].test],['ERROR',null,null,'rate9',null,true]);
 // orders
 const order=(id,more)=>({object_id:id,object_owner:'ops@acme.example',order_number:'#1068',order_status:'PAID',placed_at:'2026-12-01T09:00:00Z',shop_app:'Shopify',currency:'USD',total_price:'24.93',subtotal_price:'12.10',total_tax:'0.00',shipping_cost:'12.83',shipping_cost_currency:'USD',shipping_method:'USPS First Class Package',weight:'0.40',weight_unit:'lb',
  to_address:{object_id:'adr1',name:'Mr Hippo',street1:'965 Mission St',city:'San Francisco',state:'CA',zip:'94103',country:'US',email:'hippo@shop.example'},from_address:null,line_items:[{object_id:'li1',title:'Hippo Magazines',quantity:1}],transactions:[],notes:'',...more});
 x=sh({json:async()=>({next:null,previous:null,results:[order('ord1'),order('ord2',{order_status:'SHIPPED',to_address:null,line_items:undefined,transactions:[{object_id:'lab1'}],weight:'',total_price:null})]})});
 r=await run(shippo,'orders',{status:'PAID',since:'2026-12-01',until:'2026-12-31'},x);described(shippo,shippoSpec,'orders',r.rows);plain(r.rows);
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['end_date=2026-12-31','order_status[]=PAID','page=1','results=100','start_date=2026-12-01']);assert.equal(x.calls.length,1);
 assert.deepEqual(r.rows[0],{id:'ord1',order_number:'#1068',status:'PAID',shop_app:'Shopify',placed_at:'2026-12-01T09:00:00Z',currency:'USD',total_price:24.93,subtotal_price:12.1,total_tax:0,shipping_cost:12.83,shipping_cost_currency:'USD',shipping_method:'USPS First Class Package',weight:0.4,weight_unit:'lb',
  to_name:'Mr Hippo',to_city:'San Francisco',to_state:'CA',to_zip:'94103',to_country:'US',items:1,labels:0});
 assert.deepEqual([r.rows[1].status,r.rows[1].to_name,r.rows[1].items,r.rows[1].labels,r.rows[1].weight,r.rows[1].total_price],['SHIPPED',null,null,1,null,null]);
 // refusals
 await assert.rejects(run(shippo,'labels',{},sh({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(shippo,'orders',{},sh({json:async()=>{throw refusal(403);}})),/may not read orders/);
 await assert.rejects(run(shippo,'labels',{},sh({json:async()=>{throw refusal(429);}})),/too fast.*50 requests a minute/);
 await assert.rejects(run(shippo,'labels',{},sh({json:async()=>{throw refusal(502);}})),e=>e instanceof PublicHttpError&&e.status===502);
 await assert.rejects(run(shippo,'labels',{},sh({json:async()=>({detail:'x'})})),/did not answer with a list of labels/);
 await assert.rejects(run(shippo,'labels',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(shippo,'labels',{status:'success'},sh({})),/Invalid arguments/);
 await assert.rejects(run(shippo,'orders',{count:0},sh({})),/Invalid arguments/);
});
