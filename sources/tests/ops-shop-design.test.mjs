import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Opsgenie, Squarespace, ShipStation, EasyPost, Miro and Figma, asked per user: a business's own alerts, shop
// orders, parcels, boards and design files as plain rows. No account is ever asked here: each operation runs
// against a stand-in for what the platform hands a source's code, answering in the shapes the publishers document,
// second page and refusals included. All keys and ids below are made up, and put together as the test runs.
const {at}=scratch('ops-shop-design-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const [{opsgenie},{opsgenieSpec},{squarespace},{squarespaceSpec},{shipstation},{shipstationSpec},{easypost},{easypostSpec},{miro},{miroSpec},{figma},{figmaSpec}]=await Promise.all(['opsgenie','squarespace','shipstation','easypost','miro','figma'].flatMap(n=>[at('sources/providers/'+n),at('sources/specs/'+n)]));
const exitsOf=({key,keyName,settings={},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},text:no('text'),download:no('download')}};};
// As the library's index runs an operation: the parameters checked against the tool's own, then its code with the exits.
const run=async(provider,operation,params,x)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return tool.run(parseToolArgs(provider.id,tool,params),{http:{json:x.http.json},env:x.env,settings:x.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const path=url=>new URL(url).pathname;
const basic=text=>'Basic '+Buffer.from(text,'utf8').toString('base64');
const described=(provider,spec,operation,rows)=>{assert.ok(rows.length,operation+' gave rows');
 for(const r of rows)assert.deepEqual(Object.keys(r).sort(),spec.operations[operation].returns.fields.map(f=>f.name).sort(),operation+': the fields returned are those described');};
const plain=rows=>{for(const r of rows)for(const [k,v] of Object.entries(r)){assert.match(k,/^[a-z][a-z0-9_]*$/);assert.ok(v===null||['string','number','boolean'].includes(typeof v),k+' is a plain value');}};
const sameShape=(provider,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(spec.id,provider.id);assert.equal(spec.access.perUser,true);assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools){const o=spec.operations[t.name];assert.deepEqual(Object.keys(t.args).sort(),Object.keys(o.params).sort(),t.name+': the parameters taken are the parameters described');
  assert.deepEqual(Object.keys(t.args).filter(k=>!t.args[k].optional).sort(),Object.keys(o.params).filter(k=>o.params[k].required).sort(),t.name+': the parameters required are those said to be');}
 for(const [name,o] of Object.entries(spec.operations))for(const e of o.examples)parseToolArgs(provider.id,provider.tools.find(t=>t.name===name),e.args);
 parseToolArgs(provider.id,provider.tools.find(t=>t.name===spec.check.operation),spec.check.args);};
const made=(lead,part)=>lead+part.repeat(4);                    // a made-up key, put together here
const everyCall=(x,key,header,value)=>assert.ok(x.calls.length&&x.calls.every(c=>c.o.headers[header]===value&&c.o.noCache===true&&!c.url.includes(key)));

test('opsgenie: the key goes as GenieKey, to the EU instance where the connection says so; alerts come 100 at a time by offset until a page is not full, the filters as one query; a plan without incidents says so',async()=>{
 sameShape(opsgenie,opsgenieSpec);assert.equal(opsgenieSpec.access.keyEnv,'OPSGENIE_API_KEY');assert.deepEqual(opsgenieSpec.access.settings,['region?']);
 const KEY=made('og','4e5f')+'-'+made('','a1b2'),og=o=>exitsOf({key:KEY,keyName:'OPSGENIE_API_KEY',...o});
 const alert=(i,more)=>({id:'70413a06-38d6-4c85-92b8-5ebc900d'+String(i).padStart(4,'0'),tinyId:String(1790+i),alias:'event_573',message:'Our servers are in danger',status:'closed',acknowledged:false,isSeen:true,tags:['Critical','database'],snoozed:true,snoozedUntil:'2026-12-05T15:12:26.957Z',count:79,lastOccurredAt:'2026-12-03T22:57:01.878Z',createdAt:'2026-12-01T13:35:44.243Z',updatedAt:'2026-12-04T13:40:28.69Z',
  source:'Isengard',owner:'morpheus@acme.example',priority:'P4',responders:[{id:'4513b7ea',type:'team'},{id:'bb4d9938',type:'user'}],integration:{id:'4513b7ea-3b91',name:'Nebuchadnezzar',type:'API'},report:{ackTime:15702,closeTime:60503,acknowledgedBy:'agent_smith@acme.example',closedBy:'neo@acme.example'},...more});
 let x=og({json:async url=>q(url).get('offset')==='0'?{data:Array.from({length:100},(_,i)=>alert(i+1)),paging:{next:'https://api.opsgenie.com/v2/alerts?offset=100',first:'f',last:'l'},took:0.6,requestId:'r-1'}:{data:[alert(101,{status:'open',tags:[],report:undefined,integration:undefined,responders:undefined,snoozed:false,snoozedUntil:undefined,owner:''})],took:0.1,requestId:'r-2'}});
 let r=await run(opsgenie,'alerts',{status:'closed',since:'2026-12-01',until:'2026-12-05T00:00:00Z',query:'priority: P4 AND tag: database'},x);assert.equal(r.rows.length,101);described(opsgenie,opsgenieSpec,'alerts',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url.split('?')[0]+'#'+q(c.url).get('offset')),['0','100'].map(n=>'https://api.opsgenie.com/v2/alerts#'+n));
 assert.deepEqual([...q(x.calls[0].url)].map(e=>e.join('=')).sort(),['limit=100','offset=0','order=desc','query=(status: closed) AND (createdAt >= 1796083200000) AND (createdAt < 1796428800000) AND (priority: P4 AND tag: database)','sort=createdAt']);
 everyCall(x,KEY,'Authorization','GenieKey '+KEY);
 assert.deepEqual(r.rows[0],{id:'70413a06-38d6-4c85-92b8-5ebc900d0001',tiny_id:'1791',alias:'event_573',message:'Our servers are in danger',status:'closed',acknowledged:false,seen:true,snoozed:true,snoozed_until:'2026-12-05T15:12:26.957Z',priority:'P4',source:'Isengard',owner:'morpheus@acme.example',tags:'Critical, database',occurrences:79,integration:'Nebuchadnezzar',integration_type:'API',responders:2,
  ack_time:15702,close_time:60503,acknowledged_by:'agent_smith@acme.example',closed_by:'neo@acme.example',created_at:'2026-12-01T13:35:44.243Z',updated_at:'2026-12-04T13:40:28.69Z',last_occurred_at:'2026-12-03T22:57:01.878Z'});
 assert.deepEqual([r.rows[100].status,r.rows[100].tags,r.rows[100].ack_time,r.rows[100].closed_by,r.rows[100].integration,r.rows[100].responders,r.rows[100].owner],['open',null,null,null,null,null,null]);
 // no filter, no query; a count stops the reading; never past 19,900
 x=og({json:async()=>({data:Array.from({length:100},(_,i)=>alert(i))})});r=await run(opsgenie,'alerts',{count:100},x);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('query'),null);
 x=og({json:async()=>({data:Array.from({length:100},(_,i)=>alert(i))})});r=await run(opsgenie,'alerts',{count:19900},x);assert.equal(x.calls.length,199);assert.equal(q(x.calls[198].url).get('offset'),'19800');
 await assert.rejects(run(opsgenie,'alerts',{count:19901},og({})),/Invalid arguments/);
 // incidents, at the EU instance; teams, not paged
 x=og({settings:{region:'EU'},json:async()=>({data:[{id:'70413a06-38d6-4c85-92b8-5ebc900d42e2',tinyId:'1791',message:'Our servers are in danger',status:'open',tags:['Critical'],createdAt:'2026-12-01T13:35:44.243Z',updatedAt:'2026-12-01T13:40:28.69Z',priority:'P1',ownerTeam:'',responders:[{type:'team',id:'4513b7ea'}],impactedServices:['df635094','e2b0b2a4'],extraProperties:{}}],took:0.1})});
 r=await run(opsgenie,'incidents',{status:'open',since:'2026-12-01'},x);described(opsgenie,opsgenieSpec,'incidents',r.rows);plain(r.rows);assert.equal(x.calls[0].url.split('?')[0],'https://api.eu.opsgenie.com/v1/incidents');assert.equal(q(x.calls[0].url).get('query'),'(status: open) AND (createdAt >= 1796083200000)');
 assert.deepEqual(r.rows,[{id:'70413a06-38d6-4c85-92b8-5ebc900d42e2',tiny_id:'1791',message:'Our servers are in danger',status:'open',priority:'P1',tags:'Critical',responders:1,services:2,created_at:'2026-12-01T13:35:44.243Z',updated_at:'2026-12-01T13:40:28.69Z'}]);
 x=og({json:async()=>({data:[{id:'90098alp9-f0e3-41d3-a060-0ea895027630',name:'ops_team',description:'',links:{web:'w',api:'a'}},{id:'a30alp45-65bf-422f-9d41-67b10a67282a',name:'TeamName2',description:'Description'}],took:1.08,requestId:'r'})});
 r=await run(opsgenie,'teams',{},x);described(opsgenie,opsgenieSpec,'teams',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),['https://api.opsgenie.com/v2/teams']);assert.deepEqual(r.rows[1],{id:'a30alp45-65bf-422f-9d41-67b10a67282a',name:'TeamName2',description:'Description'});assert.equal(r.rows[0].description,null);
 // the region; refusals
 x=og({settings:{region:'apac'}});await assert.rejects(run(opsgenie,'teams',{},x),/"region" of an Opsgenie connection/);assert.equal(x.calls.length,0);
 await assert.rejects(run(opsgenie,'teams',{},og({json:async()=>{throw refusal(401);}})),/did not accept the key.*region: "eu"/);
 await assert.rejects(run(opsgenie,'incidents',{},og({json:async()=>{throw refusal(402);}})),/plan leaves out incidents/);
 await assert.rejects(run(opsgenie,'teams',{},og({json:async()=>{throw refusal(403);}})),/may not read teams/);
 await assert.rejects(run(opsgenie,'alerts',{query:'(('},og({json:async()=>{throw refusal(422);}})),/did not take the question about alerts \(HTTP 422\)/);
 await assert.rejects(run(opsgenie,'alerts',{},og({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(opsgenie,'alerts',{},og({json:async()=>{throw refusal(503);}})),e=>e instanceof PublicHttpError&&e.status===503);
 await assert.rejects(run(opsgenie,'alerts',{},og({json:async()=>({message:'x'})})),/did not answer with a list of alerts/);
 await assert.rejects(run(opsgenie,'alerts',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(opsgenie,'alerts',{status:'acked'},og({})),/Invalid arguments/);
});

test('squarespace: the key goes as Bearer; orders come by cursor — sent alone — while hasNextPage; a span names both its ends; amounts are numbers whether they come as numbers or text; a product\'s stock is that of its variants',async()=>{
 sameShape(squarespace,squarespaceSpec);assert.equal(squarespaceSpec.access.keyEnv,'SQUARESPACE_API_KEY');
 const KEY=made('sqsp','c3d4'),sq=o=>exitsOf({key:KEY,keyName:'SQUARESPACE_API_KEY',...o}),B='https://api.squarespace.com/';
 const m=(value,currency='USD')=>({currency,value});
 const order=(i,more)=>({id:'585d498fdee9f31a60284a'+i,orderNumber:String(1000+i),createdOn:'2026-12-01T10:00:00.000Z',modifiedOn:'2026-12-02T10:00:00.000Z',channel:'web',testmode:false,customerEmail:'buyer@example.org',customerId:'cust-1',billingAddress:{firstName:'Ann'},shippingAddress:{firstName:'Ann',lastName:'Lee',address1:'1 High St',city:'New York',state:'NY',countryCode:'US',postalCode:'10014'},
  fulfillmentStatus:'FULFILLED',paymentState:'PAID',lineItems:[{id:'l1',sku:'SQ1',productName:'Mug',quantity:2,unitPricePaid:m('10.00')},{id:'l2',sku:'SQ2',productName:'Tee',quantity:'1',unitPricePaid:m('30.00')}],subtotal:m('50.00'),shippingTotal:m('5.00'),discountTotal:m('0.00'),taxTotal:m('4.40'),refundedTotal:m('0.00'),grandTotal:m('59.40'),fulfilledOn:'2026-12-02T09:00:00.000Z',...more});
 const CUR='b342f5367c664588932ae675977ed8b4==';
 let x=sq({json:async url=>q(url).get('cursor')?{result:[order(51,{fulfillmentStatus:'PENDING',fulfilledOn:null,shippingAddress:null,lineItems:undefined,grandTotal:{currency:'EUR',value:12.5},subtotal:undefined})],pagination:{hasNextPage:false,nextPageCursor:null,nextPageUrl:null}}
  :{result:Array.from({length:50},(_,i)=>order(i+1)),pagination:{hasNextPage:true,nextPageCursor:CUR,nextPageUrl:B+'1.0/commerce/orders?cursor='+CUR}}});
 let r=await run(squarespace,'orders',{since:'2026-12-01',until:'2026-12-03T00:00:00Z',status:'FULFILLED'},x);assert.equal(r.rows.length,51);described(squarespace,squarespaceSpec,'orders',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'1.0/commerce/orders?modifiedAfter=2026-12-01T00%3A00%3A00.000Z&modifiedBefore=2026-12-03T00%3A00%3A00.000Z&fulfillmentStatus=FULFILLED',B+'1.0/commerce/orders?cursor='+encodeURIComponent(CUR)]);
 everyCall(x,KEY,'Authorization','Bearer '+KEY);assert.ok(x.calls.every(c=>!Object.keys(c.o.headers).some(h=>h.toLowerCase()==='user-agent')),'the platform names itself; the source sets no other identity');
 assert.deepEqual(r.rows[0],{id:'585d498fdee9f31a60284a1',order_number:'1001',created_at:'2026-12-01T10:00:00.000Z',modified_at:'2026-12-02T10:00:00.000Z',fulfilled_at:'2026-12-02T09:00:00.000Z',channel:'web',test:false,customer_email:'buyer@example.org',customer_id:'cust-1',fulfillment_status:'FULFILLED',payment_state:'PAID',currency:'USD',subtotal:50,shipping_total:5,discount_total:0,tax_total:4.4,
  refunded_total:0,grand_total:59.4,lines:2,items:3,ship_city:'New York',ship_state:'NY',ship_postal_code:'10014',ship_country:'US'});
 assert.deepEqual([r.rows[50].fulfillment_status,r.rows[50].currency,r.rows[50].grand_total,r.rows[50].subtotal,r.rows[50].lines,r.rows[50].items,r.rows[50].ship_city],['PENDING','EUR',12.5,null,null,null,null]);
 // no filter: no query at all; since alone is closed with now
 x=sq({json:async()=>({result:[order(1)],pagination:{hasNextPage:false}})});await run(squarespace,'orders',{},x);assert.equal(x.calls[0].url,B+'1.0/commerce/orders');
 x=sq({json:async()=>({result:[order(1)],pagination:{hasNextPage:false}})});await run(squarespace,'orders',{since:'2026-12-01'},x);assert.equal(q(x.calls[0].url).get('modifiedAfter'),'2026-12-01T00:00:00.000Z');assert.ok(Math.abs(Date.parse(q(x.calls[0].url).get('modifiedBefore'))-Date.now())<60000);
 // products (v2) and inventory
 x=sq({json:async()=>({products:[{id:'5ed539bad2de3f1ae4f3d029',type:'PHYSICAL',storePageId:'p1',name:'Artisanal Steak Dry Rub',description:'<p>Good</p>',url:'https://acme.example/store/rub',urlSlug:'rub',tags:['artisanal','steak'],isVisible:true,variantAttributes:['Flavor'],
   variants:[{id:'v1',sku:'SQ0557856',pricing:{basePrice:m('12.95'),salePrice:m('0.00'),onSale:false},stock:{quantity:10,unlimited:false},attributes:{Flavor:'Habanero'}},{id:'v2',sku:'SQ2',pricing:{basePrice:m('13.95'),salePrice:m('0.00'),onSale:false},stock:{quantity:5,unlimited:false}},{id:'v3',sku:'SQ3',pricing:{basePrice:m('1.00')},stock:{quantity:0,unlimited:true}}],images:[],createdOn:'2026-06-01T17:23:06.380Z',modifiedOn:'2026-12-01T17:23:06.380Z'},
  {id:'p2',type:'DIGITAL',name:'E-book',isVisible:false,tags:[],variants:[]}],pagination:{hasNextPage:false,nextPageCursor:null}})});
 r=await run(squarespace,'products',{},x);described(squarespace,squarespaceSpec,'products',r.rows);plain(r.rows);assert.equal(x.calls[0].url,B+'v2/commerce/products');
 assert.deepEqual(r.rows[0],{id:'5ed539bad2de3f1ae4f3d029',type:'PHYSICAL',name:'Artisanal Steak Dry Rub',url:'https://acme.example/store/rub',url_slug:'rub',visible:true,tags:'artisanal, steak',variants:3,sku:'SQ0557856',price:12.95,sale_price:0,on_sale:false,currency:'USD',stock:15,unlimited_stock:true,created_at:'2026-06-01T17:23:06.380Z',modified_at:'2026-12-01T17:23:06.380Z'});
 assert.deepEqual([r.rows[1].variants,r.rows[1].sku,r.rows[1].price,r.rows[1].stock,r.rows[1].unlimited_stock,r.rows[1].tags],[0,null,null,null,null,null]);
 x=sq({json:async(url,o,n)=>n===1?{inventory:[{variantId:'v1',sku:'SQ0557856',descriptor:'Artisanal Steak Dry Rub [Habanero]',isUnlimited:false,quantity:10},{variantId:'v3',sku:'SQ3',descriptor:'Rub [Plain]',isUnlimited:true,quantity:0}],pagination:{hasNextPage:true,nextPageCursor:'c2'}}:{inventory:[],pagination:{hasNextPage:true,nextPageCursor:'c3'}}});
 r=await run(squarespace,'inventory',{},x);described(squarespace,squarespaceSpec,'inventory',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'1.0/commerce/inventory',B+'1.0/commerce/inventory?cursor=c2']);
 assert.deepEqual(r.rows,[{variant_id:'v1',sku:'SQ0557856',descriptor:'Artisanal Steak Dry Rub [Habanero]',quantity:10,unlimited:false},{variant_id:'v3',sku:'SQ3',descriptor:'Rub [Plain]',quantity:0,unlimited:true}]);
 // refusals
 await assert.rejects(run(squarespace,'orders',{},sq({json:async()=>{throw refusal(401);}})),/did not accept the key/);
 await assert.rejects(run(squarespace,'inventory',{},sq({json:async()=>{throw refusal(403);}})),/may not read inventory.*permission Inventory/);
 await assert.rejects(run(squarespace,'orders',{},sq({json:async()=>{throw refusal(400);}})),/did not take the question about orders/);
 await assert.rejects(run(squarespace,'products',{},sq({json:async()=>{throw refusal(429);}})),/too fast.*300 requests a minute/);
 await assert.rejects(run(squarespace,'products',{},sq({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(squarespace,'products',{},sq({json:async()=>({message:'x'})})),/did not answer with a list of products/);
 await assert.rejects(run(squarespace,'orders',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(squarespace,'orders',{status:'SHIPPED'},sq({})),/Invalid arguments/);
});

test('shipstation: the key goes in the header API-Key to V2; shipments (the app\'s orders) and labels come 500 a page to the last of pages and never past 10,000; a label\'s file is not read',async()=>{
 sameShape(shipstation,shipstationSpec);assert.equal(shipstationSpec.access.keyEnv,'SHIPSTATION_API_KEY');
 const KEY=made('ss','6b7c')+made('','d8e9'),ss=o=>exitsOf({key:KEY,keyName:'SHIPSTATION_API_KEY',...o}),B='https://api.shipstation.com/v2/';
 const ship=(i,more)=>({shipment_id:'se-'+(28529731+i),carrier_id:'se-28529731',service_code:'usps_first_class_mail',shipment_number:'ORD-'+i,external_shipment_id:'ext-'+i,store_id:'se-123',order_source_code:'shopify',ship_date:'2026-12-03T00:00:00Z',ship_by_date:'2026-12-04T00:00:00Z',created_at:'2026-12-01T05:14:46.905Z',modified_at:'2026-12-02T05:14:46.905Z',shipment_status:'pending',
  ship_to:{name:'John Doe',phone:'+1 204-253-9411',address_line1:'525 S Winchester Blvd',city_locality:'San Jose',state_province:'CA',postal_code:'95128',country_code:'US',address_residential_indicator:'yes'},ship_from:{name:'Acme'},confirmation:'none',is_return:false,amount_paid:{currency:'usd',amount:59.4},shipping_paid:{currency:'usd',amount:5},tax_paid:{currency:'usd',amount:4.4},
  items:[{name:'Mug',quantity:2},{name:'Tee',quantity:1}],tags:[{name:'Fragile'},{name:'Gift'}],total_weight:{value:17,unit:'pound'},packages:[{package_code:'package'}],...more});
 let x=ss({json:async url=>q(url).get('page')==='1'?{shipments:Array.from({length:500},(_,i)=>ship(i+1)),total:501,page:1,pages:2,links:{first:{href:'f'},last:{href:'l'},prev:{},next:{href:'n'}}}
  :{shipments:[ship(501,{shipment_status:'label_purchased',amount_paid:undefined,shipping_paid:null,tax_paid:undefined,items:undefined,tags:[],total_weight:{value:1.5,units:'ounce'},ship_to:undefined,carrier_id:null})],total:501,page:2,pages:2,links:{}}});
 let r=await run(shipstation,'shipments',{status:'pending',since:'2026-12-01',until:'2026-12-03T00:00:00Z',modified_since:'2026-12-02'},x);assert.equal(r.rows.length,501);described(shipstation,shipstationSpec,'shipments',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['1','2'].map(n=>B+'shipments?sort_by=modified_at&sort_dir=desc&shipment_status=pending&created_at_start=2026-12-01T00%3A00%3A00Z&created_at_end=2026-12-03T00%3A00%3A00Z&modified_at_start=2026-12-02T00%3A00%3A00Z&page_size=500&page='+n));
 everyCall(x,KEY,'API-Key',KEY);assert.ok(x.calls.every(c=>c.o.headers.Authorization===undefined));
 assert.deepEqual(r.rows[0],{id:'se-28529732',number:'ORD-1',external_id:'ext-1',status:'pending',store_id:'se-123',order_source:'shopify',carrier_id:'se-28529731',service_code:'usps_first_class_mail',created_at:'2026-12-01T05:14:46.905Z',modified_at:'2026-12-02T05:14:46.905Z',ship_by:'2026-12-04T00:00:00Z',ship_date:'2026-12-03T00:00:00Z',amount_paid:59.4,shipping_paid:5,tax_paid:4.4,currency:'USD',
  weight:17,weight_unit:'pound',items:2,tags:'Fragile, Gift',to_name:'John Doe',to_city:'San Jose',to_state:'CA',to_postal_code:'95128',to_country:'US',is_return:false});
 assert.deepEqual([r.rows[500].status,r.rows[500].amount_paid,r.rows[500].currency,r.rows[500].items,r.rows[500].tags,r.rows[500].weight,r.rows[500].weight_unit,r.rows[500].to_city,r.rows[500].carrier_id],['label_purchased',null,null,null,null,1.5,'ounce',null,null]);
 // never past 10,000: twenty pages of 500, though more are said to be
 x=ss({json:async url=>({shipments:Array.from({length:500},(_,i)=>ship(i)),total:99999,page:Number(q(url).get('page')),pages:200})});r=await run(shipstation,'shipments',{count:10000},x);assert.equal(r.rows.length,10000);assert.equal(x.calls.length,20);
 await assert.rejects(run(shipstation,'shipments',{count:10001},ss({})),/Invalid arguments/);
 // a full page that is the last of pages ends the reading
 x=ss({json:async()=>({shipments:Array.from({length:500},(_,i)=>ship(i)),total:500,page:1,pages:1})});r=await run(shipstation,'shipments',{},x);assert.equal(x.calls.length,1);assert.equal(r.rows.length,500);
 // labels
 x=ss({json:async()=>({labels:[{label_id:'se-28529731',status:'completed',shipment_id:'se-28529732',ship_date:'2026-12-03T00:00:00Z',created_at:'2026-12-02T05:14:46.905Z',shipment_cost:{currency:'usd',amount:7.3},insurance_cost:{currency:'usd',amount:0},tracking_number:'782758401696',is_return_label:false,rma_number:null,is_international:false,batch_id:'',carrier_id:'se-28529731',
  service_code:'usps_first_class_mail',package_code:'package',voided:false,voided_at:null,label_format:'pdf',display_scheme:'label',label_layout:'4x6',trackable:true,carrier_code:'dhl_express',tracking_status:'in_transit',label_download:{href:'https://api.shipstation.com/v2/downloads/10/label.pdf',pdf:'https://api.shipstation.com/v2/downloads/10/label.pdf'},tracking_url:'https://track.example/782758401696',packages:[]}],total:1,page:1,pages:1,links:{}})});
 r=await run(shipstation,'labels',{status:'completed',since:'2026-12-01',count:1},x);described(shipstation,shipstationSpec,'labels',r.rows);plain(r.rows);assert.equal(x.calls[0].url,B+'labels?sort_by=created_at&sort_dir=desc&label_status=completed&created_at_start=2026-12-01T00%3A00%3A00Z&page_size=500&page=1');
 assert.deepEqual(r.rows,[{id:'se-28529731',shipment_id:'se-28529732',status:'completed',carrier:'dhl_express',service_code:'usps_first_class_mail',package_code:'package',cost:7.3,insurance_cost:0,currency:'USD',tracking_number:'782758401696',tracking_status:'in_transit',tracking_url:'https://track.example/782758401696',is_return:false,international:false,voided:false,voided_at:null,ship_date:'2026-12-03T00:00:00Z',created_at:'2026-12-02T05:14:46.905Z'}]);
 assert.ok(!JSON.stringify(r.rows).includes('downloads'),'the address of the label\'s file is not among the rows');
 // refusals
 await assert.rejects(run(shipstation,'labels',{},ss({json:async()=>{throw refusal(401);}})),/did not accept the key.*V1 key and secret/);
 await assert.rejects(run(shipstation,'labels',{},ss({json:async()=>{throw refusal(403);}})),/may not read labels.*Standard and Premium/);
 await assert.rejects(run(shipstation,'shipments',{},ss({json:async()=>{throw refusal(400);}})),/no further than 10,000 rows/);
 await assert.rejects(run(shipstation,'shipments',{},ss({json:async()=>{throw refusal(429);}})),/too fast.*200 requests a minute/);
 await assert.rejects(run(shipstation,'shipments',{},ss({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(shipstation,'shipments',{},ss({json:async()=>({errors:[]})})),/did not answer with a list of shipments/);
 await assert.rejects(run(shipstation,'shipments',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(shipstation,'shipments',{status:'shipped'},ss({})),/Invalid arguments/);
});

test('easypost: the key goes as the name of Basic; shipments and trackers come 100 at a time by before_id — the last id received — while has_more; rates and fees that come as text become numbers; a label\'s file is not read',async()=>{
 sameShape(easypost,easypostSpec);assert.equal(easypostSpec.access.keyEnv,'EASYPOST_API_KEY');
 const KEY=made('EZ','x1y2')+made('','z3w4'),ep=o=>exitsOf({key:KEY,keyName:'EASYPOST_API_KEY',...o}),B='https://api.easypost.com/v2/';
 const shp=(i,more)=>({id:'shp_'+String(i).padStart(6,'0'),object:'Shipment',mode:'production',created_at:'2026-12-01T20:39:27Z',updated_at:'2026-12-01T20:39:28Z',is_return:false,reference:'order-'+i,status:'unknown',tracking_code:'9400100105440282601218',refund_status:null,insurance:'100.00',usps_zone:4,batch_id:null,
  selected_rate:{id:'rate_1',service:'Priority',carrier:'USPS',rate:'6.95',currency:'USD',delivery_days:2,retail_rate:'9.75',list_rate:'8.25'},rates:[{id:'rate_1'},{id:'rate_2'}],from_address:{name:'EasyPost',city:'San Francisco',state:'CA',zip:'94104',country:'US'},to_address:{name:'Dr. Steve Brule',street1:'179 N Harbor Dr',city:'Redondo Beach',state:'CA',zip:'90277',country:'US'},
  parcel:{id:'prcl_1',weight:15.4,length:20.2},fees:[{object:'Fee',type:'LabelFee',amount:'0.03000',charged:true,refunded:false},{object:'Fee',type:'PostageFee',amount:'6.95000',charged:true,refunded:false}],postage_label:{id:'pl_1',label_url:'https://labels.example/files/postage_label/20261201/x.png'},tracker:{id:'trk_1',status:'in_transit',public_url:'https://track.easypost.com/djE6dHJrXzE'},...more});
 let x=ep({json:async url=>q(url).get('before_id')?{shipments:[shp(100,{selected_rate:null,fees:undefined,tracker:null,insurance:null,to_address:null,parcel:null,refund_status:'refunded',is_return:true})],has_more:false}:{shipments:Array.from({length:100},(_,i)=>shp(200-i)),has_more:true}});
 let r=await run(easypost,'shipments',{since:'2026-11-01',until:'2026-12-01T12:00:00Z'},x);assert.equal(r.rows.length,101);described(easypost,easypostSpec,'shipments',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'shipments?start_datetime=2026-11-01T00%3A00%3A00Z&end_datetime=2026-12-01T12%3A00%3A00Z&page_size=100',B+'shipments?start_datetime=2026-11-01T00%3A00%3A00Z&end_datetime=2026-12-01T12%3A00%3A00Z&page_size=100&before_id=shp_000101']);
 everyCall(x,KEY,'Authorization',basic(KEY+':'));
 assert.deepEqual(r.rows[0],{id:'shp_000200',mode:'production',status:'in_transit',tracking_code:'9400100105440282601218',reference:'order-200',carrier:'USPS',service:'Priority',rate:6.95,currency:'USD',delivery_days:2,fees:6.98,insurance:100,is_return:false,refund_status:null,weight_oz:15.4,usps_zone:4,from_city:'San Francisco',from_state:'CA',from_country:'US',
  to_name:'Dr. Steve Brule',to_city:'Redondo Beach',to_state:'CA',to_zip:'90277',to_country:'US',tracking_url:'https://track.easypost.com/djE6dHJrXzE',created_at:'2026-12-01T20:39:27Z',updated_at:'2026-12-01T20:39:28Z'});
 assert.ok(!JSON.stringify(r.rows).includes('labels.example'),'the address of the label\'s file is not among the rows');
 assert.deepEqual([r.rows[100].status,r.rows[100].rate,r.rows[100].carrier,r.rows[100].fees,r.rows[100].insurance,r.rows[100].to_city,r.rows[100].weight_oz,r.rows[100].refund_status,r.rows[100].is_return,r.rows[100].tracking_url],['unknown',null,null,null,null,null,null,'refunded',true,null]);
 // purchased is sent only when asked for the unbought too; no dates: none sent
 x=ep({json:async()=>({shipments:[shp(1)],has_more:false})});await run(easypost,'shipments',{purchased:false},x);assert.equal(x.calls[0].url,B+'shipments?purchased=false&page_size=100');
 x=ep({json:async()=>({shipments:[shp(1)],has_more:false})});await run(easypost,'shipments',{purchased:true},x);assert.equal(x.calls[0].url,B+'shipments?page_size=100');
 // has_more with a last id that does not move ends the reading; a count stops it
 x=ep({json:async()=>({shipments:[shp(7)],has_more:true})});r=await run(easypost,'shipments',{},x);assert.equal(x.calls.length,2);
 x=ep({json:async()=>({shipments:Array.from({length:100},(_,i)=>shp(200-i)),has_more:true})});r=await run(easypost,'shipments',{count:100},x);assert.equal(x.calls.length,1);
 // trackers
 x=ep({json:async()=>({trackers:[{id:'trk_f0e1',object:'Tracker',mode:'test',tracking_code:'EZ1000000001',status:'pre_transit',status_detail:'status_update',created_at:'2026-12-01T20:39:27Z',updated_at:'2026-12-01T20:39:27Z',signed_by:null,weight:null,est_delivery_date:'2026-12-04T20:39:27Z',shipment_id:null,carrier:'USPS',
  tracking_details:[{object:'TrackingDetail',message:'Pre-Shipment Info Sent to USPS',status:'pre_transit',datetime:'2026-11-01T20:39:27Z'}],carrier_detail:{object:'CarrierDetail',service:'First-Class Package Service',container_type:null,origin_location:'HOUSTON TX, 77001',destination_location:'CHARLESTON SC, 29401'},public_url:'https://track.easypost.com/djE6dHJrX2YwZTE',fees:[]},
  {id:'trk_f0e2',tracking_code:'EZ2',status:'delivered',signed_by:'John Tester',weight:17.6,carrier_detail:null}],has_more:false})});
 r=await run(easypost,'trackers',{carrier:'USPS'},x);described(easypost,easypostSpec,'trackers',r.rows);plain(r.rows);assert.equal(x.calls[0].url,B+'trackers?carrier=USPS&page_size=100');
 assert.deepEqual(r.rows[0],{id:'trk_f0e1',mode:'test',tracking_code:'EZ1000000001',status:'pre_transit',status_detail:'status_update',carrier:'USPS',service:'First-Class Package Service',signed_by:null,weight_oz:null,est_delivery_date:'2026-12-04T20:39:27Z',shipment_id:null,origin:'HOUSTON TX, 77001',destination:'CHARLESTON SC, 29401',scans:1,url:'https://track.easypost.com/djE6dHJrX2YwZTE',created_at:'2026-12-01T20:39:27Z',updated_at:'2026-12-01T20:39:27Z'});
 assert.deepEqual([r.rows[1].status,r.rows[1].signed_by,r.rows[1].weight_oz,r.rows[1].service,r.rows[1].scans],['delivered','John Tester',17.6,null,null]);
 // refusals
 await assert.rejects(run(easypost,'trackers',{},ep({json:async()=>{throw refusal(401);}})),/did not accept the key.*test key reads test data/);
 await assert.rejects(run(easypost,'trackers',{},ep({json:async()=>{throw refusal(403);}})),/may not read trackers/);
 await assert.rejects(run(easypost,'shipments',{},ep({json:async()=>{throw refusal(422);}})),/did not take the question about shipments/);
 await assert.rejects(run(easypost,'shipments',{},ep({json:async()=>{throw refusal(429);}})),/too fast.*five requests a second/);
 await assert.rejects(run(easypost,'shipments',{},ep({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(easypost,'shipments',{},ep({json:async()=>({error:{}})})),/did not answer with a list of shipments/);
 await assert.rejects(run(easypost,'shipments',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(easypost,'shipments',{since:'yesterday'},ep({})),/Invalid arguments/);
 await assert.rejects(run(easypost,'trackers',{carrier:'USPS&page_size=1'},ep({})),/Invalid arguments/);
});

test('miro: the token goes as Bearer; boards and members come 50 at a time by offset until total is reached, a board\'s items by the cursor of the answer; a board\'s id is placed in the path encoded and nothing else is taken for one',async()=>{
 sameShape(miro,miroSpec);assert.equal(miroSpec.access.keyEnv,'MIRO_ACCESS_TOKEN');
 const KEY=made('eyJtaXJv','Q1w2')+'_'+made('','e3R4'),mi=o=>exitsOf({key:KEY,keyName:'MIRO_ACCESS_TOKEN',...o}),B='https://api.miro.com/v2/',BOARD='uXjVOD6LSME=';
 const who=(id,name)=>({id,name,type:'user'});
 const board=(i,more)=>({id:'uXjVOD6L'+String(i).padStart(3,'0')+'=',type:'board',name:'Roadmap '+i,description:'Q1 plan',createdAt:'2026-11-01T17:26:50Z',modifiedAt:'2026-12-01T17:26:50Z',lastOpenedAt:'2026-12-02T08:00:00Z',createdBy:who('3458764517517852417','Ann Lee'),modifiedBy:who('3458764517517852418','Bo Chen'),owner:who('3458764517517852417','Ann Lee'),
  policy:{permissionsPolicy:{copyAccess:'anyone'},sharingPolicy:{access:'private',inviteToAccountAndBoardLinkAccess:'no_access',organizationAccess:'private',teamAccess:'edit'}},team:{id:'3088887345710753000',name:'Product',type:'team'},project:{id:'3088887345710753111'},picture:{id:'1',imageURL:'https://img.example/p'},viewLink:'https://miro.com/app/board/uXjVOD6L'+i+'=',links:{self:'s'},...more});
 let x=mi({json:async url=>q(url).get('offset')==='0'?{data:Array.from({length:50},(_,i)=>board(i+1)),total:51,size:50,offset:0,limit:50,links:{next:'n'},type:'list'}:{data:[board(51,{description:'',team:undefined,project:undefined,policy:undefined,lastOpenedAt:undefined,modifiedBy:undefined})],total:51,size:1,offset:50,limit:50,type:'list'}});
 let r=await run(miro,'boards',{team:'3088887345710753000',sort:'last_modified'},x);assert.equal(r.rows.length,51);described(miro,miroSpec,'boards',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['0','50'].map(n=>B+'boards?team_id=3088887345710753000&sort=last_modified&limit=50&offset='+n));everyCall(x,KEY,'Authorization','Bearer '+KEY);
 assert.deepEqual(r.rows[0],{id:'uXjVOD6L001=',name:'Roadmap 1',description:'Q1 plan',team_id:'3088887345710753000',team:'Product',project_id:'3088887345710753111',owner:'Ann Lee',owner_id:'3458764517517852417',created_by:'Ann Lee',modified_by:'Bo Chen',created_at:'2026-11-01T17:26:50Z',modified_at:'2026-12-01T17:26:50Z',last_opened_at:'2026-12-02T08:00:00Z',
  sharing_access:'private',team_access:'edit',url:'https://miro.com/app/board/uXjVOD6L1='});
 assert.deepEqual([r.rows[50].description,r.rows[50].team,r.rows[50].project_id,r.rows[50].sharing_access,r.rows[50].last_opened_at,r.rows[50].modified_by],[null,null,null,null,null,null]);
 // a full page that reaches total ends the reading; a search goes as query
 x=mi({json:async()=>({data:Array.from({length:50},(_,i)=>board(i)),total:50,size:50,offset:0,limit:50})});r=await run(miro,'boards',{search:'road map'},x);assert.equal(x.calls.length,1);assert.equal(x.calls[0].url,B+'boards?query=road+map&limit=50&offset=0');
 // members of a board: the id encoded in the path
 x=mi({json:async()=>({data:[{id:'3458764517517852417',name:'Ann Lee',role:'owner',type:'board_member',links:{self:'s'}},{id:'3458764517517852418',name:'Bo Chen',role:'commenter',type:'board_member'}],total:2,size:2,offset:0,limit:50,type:'list'})});
 r=await run(miro,'members',{board:BOARD},x);described(miro,miroSpec,'members',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'boards/uXjVOD6LSME%3D/members?limit=50&offset=0']);
 assert.deepEqual(r.rows,[{board_id:BOARD,id:'3458764517517852417',name:'Ann Lee',role:'owner'},{board_id:BOARD,id:'3458764517517852418',name:'Bo Chen',role:'commenter'}]);
 // items: by the cursor of the answer, while it carries one
 const item=(id,type,data,more)=>({id,type,data,position:{x:100.5,y:-20,origin:'center',relativeTo:'canvas_center'},geometry:{width:320,height:160,rotation:0},createdAt:'2026-12-01T17:26:50Z',createdBy:{id:'3458764517517852417',type:'user'},modifiedAt:'2026-12-02T17:26:50Z',modifiedBy:{id:'3458764517517852418',type:'user'},parent:{id:'3458764599999',links:{self:'s'}},links:{self:'s'},...more});
 x=mi({json:async url=>q(url).get('cursor')?{data:[item('3458764517517852433','card',{title:'Ship it',description:'By Friday'},{parent:undefined,geometry:{width:320}})],total:2,size:1,limit:50}:{data:[item('3458764517517852432','sticky_note',{content:'<p>Talk to <strong>sales</strong></p>',shape:'square'})],total:2,size:1,cursor:'MzQ1ODc2NDUxNzUxNzg1MjQzMn4=',limit:50,links:{next:'n'}}});
 r=await run(miro,'items',{board:BOARD},x);described(miro,miroSpec,'items',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'boards/uXjVOD6LSME%3D/items?limit=50',B+'boards/uXjVOD6LSME%3D/items?limit=50&cursor=MzQ1ODc2NDUxNzUxNzg1MjQzMn4%3D']);
 assert.deepEqual(r.rows[0],{board_id:BOARD,id:'3458764517517852432',type:'sticky_note',content:'<p>Talk to <strong>sales</strong></p>',title:null,description:null,shape:'square',x:100.5,y:-20,width:320,height:160,parent_id:'3458764599999',created_by:'3458764517517852417',modified_by:'3458764517517852418',created_at:'2026-12-01T17:26:50Z',modified_at:'2026-12-02T17:26:50Z'});
 assert.deepEqual([r.rows[1].type,r.rows[1].title,r.rows[1].description,r.rows[1].content,r.rows[1].parent_id,r.rows[1].height],['card','Ship it','By Friday',null,null,null]);
 x=mi({json:async()=>({data:[item('1','frame',{title:'Sprint'})],cursor:'same'})});r=await run(miro,'items',{board:BOARD,type:'frame'},x);assert.equal(x.calls.length,2);assert.equal(q(x.calls[0].url).get('type'),'frame');
 // what is not a board's id asks nothing
 for(const b of ['../boards','uXjV/OD6','a b','uXj?x=1','==']){x=mi({});await assert.rejects(run(miro,'items',{board:b},x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 await assert.rejects(run(miro,'members',{},mi({})),/Invalid arguments/);await assert.rejects(run(miro,'items',{board:BOARD,type:'connector'},mi({})),/Invalid arguments/);await assert.rejects(run(miro,'boards',{team:'my team'},mi({})),/Invalid arguments/);
 // refusals
 await assert.rejects(run(miro,'boards',{},mi({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(miro,'boards',{},mi({json:async()=>{throw refusal(403);}})),/may not read boards.*boards:read/);
 await assert.rejects(run(miro,'members',{board:BOARD},mi({json:async()=>{throw refusal(404);}})),/has no members of board uXjVOD6LSME=/);
 await assert.rejects(run(miro,'boards',{},mi({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(miro,'boards',{},mi({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(miro,'boards',{},mi({json:async()=>({message:'x'})})),/did not answer with a list of boards/);
 await assert.rejects(run(miro,'boards',{},exitsOf({})),/own key: ask through a connection/);
});

test('figma: the token goes in X-Figma-Token; a team\'s folders and a folder\'s files are read from v2, a file\'s comments whole, its versions 50 at a time by the address of the next page — followed only at Figma\'s own; thumbnails are not read',async()=>{
 sameShape(figma,figmaSpec);assert.equal(figmaSpec.access.keyEnv,'FIGMA_ACCESS_TOKEN');
 const KEY=made('fig','u5v6')+'-'+made('','w7x8'),fg=o=>exitsOf({key:KEY,keyName:'FIGMA_ACCESS_TOKEN',...o}),B='https://api.figma.com/',TEAM='1535685101263221741',FILE='AbCdEfGhIjKlMnOpQrStUv';
 let x=fg({json:async()=>({name:'Acme Design',folders:[{id:'55391681',name:'Website',parent_folder_id:null,sharing_audience_control:'plan_view',created_at:'2026-01-10T12:00:00Z'},{id:'55391682',name:'Mobile app'}]})});
 let r=await run(figma,'folders',{team:TEAM},x);described(figma,figmaSpec,'folders',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'v2/teams/'+TEAM+'/folders']);everyCall(x,KEY,'X-Figma-Token',KEY);assert.ok(x.calls.every(c=>c.o.headers.Authorization===undefined));
 assert.deepEqual(r.rows,[{team_id:TEAM,team:'Acme Design',id:'55391681',name:'Website',parent_folder_id:null,sharing:'plan_view',created_at:'2026-01-10T12:00:00Z'},{team_id:TEAM,team:'Acme Design',id:'55391682',name:'Mobile app',parent_folder_id:null,sharing:null,created_at:null}]);
 // files of a folder; the thumbnail's address is left behind
 x=fg({json:async()=>({name:'Website',files:[{key:FILE,name:'Landing page',thumbnail_url:'https://thumbs.example/t.png',last_modified:'2026-12-01T09:30:00Z'}]})});
 r=await run(figma,'files',{folder:'55391681'},x);described(figma,figmaSpec,'files',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'v2/folders/55391681/files']);
 assert.deepEqual(r.rows,[{folder_id:'55391681',folder:'Website',key:FILE,name:'Landing page',last_modified:'2026-12-01T09:30:00Z'}]);assert.ok(!JSON.stringify(r.rows).includes('thumbs.example'));
 // comments, whole
 x=fg({json:async()=>({comments:[{id:'1001',file_key:FILE,parent_id:'',user:{id:'u1',handle:'Ann Lee',img_url:'https://img.example/a'},created_at:'2026-12-01T10:00:00Z',resolved_at:null,message:'Tighten the header',order_id:'7',reactions:[{emoji:':+1:',user:{id:'u2'},created_at:'2026-12-01T10:05:00Z'}],client_meta:{node_id:'1:2',node_offset:{x:1,y:2}}},
  {id:'1002',file_key:FILE,parent_id:'1001',user:{id:'u2',handle:'Bo Chen'},created_at:'2026-12-01T11:00:00Z',resolved_at:'2026-12-02T11:00:00Z',message:'Done',order_id:null,reactions:[]}]})});
 r=await run(figma,'comments',{file:FILE},x);described(figma,figmaSpec,'comments',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'v1/files/'+FILE+'/comments']);
 assert.deepEqual(r.rows,[{file_key:FILE,id:'1001',number:'7',parent_id:null,author:'Ann Lee',author_id:'u1',message:'Tighten the header',reactions:1,created_at:'2026-12-01T10:00:00Z',resolved_at:null},{file_key:FILE,id:'1002',number:null,parent_id:'1001',author:'Bo Chen',author_id:'u2',message:'Done',reactions:0,created_at:'2026-12-01T11:00:00Z',resolved_at:'2026-12-02T11:00:00Z'}]);
 // versions: the next page is the address Figma gives
 const ver=(i,more)=>({id:String(4000+i),created_at:'2026-12-01T10:00:00Z',label:'Milestone '+i,description:'Reviewed',user:{id:'u1',handle:'Ann Lee',img_url:'i'},thumbnail_url:'https://thumbs.example/v.png',...more}),NEXT=B+'v1/files/'+FILE+'/versions?page_size=50&before=4001';
 x=fg({json:async url=>url===NEXT?{versions:[ver(0,{label:null,description:'',user:undefined})],pagination:{prev_page:'p'}}:{versions:Array.from({length:50},(_,i)=>ver(50-i)),pagination:{next_page:NEXT}}});
 r=await run(figma,'versions',{file:FILE},x);assert.equal(r.rows.length,51);described(figma,figmaSpec,'versions',r.rows);plain(r.rows);assert.deepEqual(x.calls.map(c=>c.url),[B+'v1/files/'+FILE+'/versions?page_size=50',NEXT]);everyCall(x,KEY,'X-Figma-Token',KEY);
 assert.deepEqual(r.rows[0],{file_key:FILE,id:'4050',label:'Milestone 50',description:'Reviewed',author:'Ann Lee',author_id:'u1',created_at:'2026-12-01T10:00:00Z'});assert.deepEqual([r.rows[50].label,r.rows[50].description,r.rows[50].author],[null,null,null]);
 x=fg({json:async()=>({versions:[ver(1)],pagination:{next_page:'https://elsewhere.example/v1/files/'+FILE+'/versions?before=1'}})});await assert.rejects(run(figma,'versions',{file:FILE},x),/outside its own address/);assert.equal(x.calls.length,1);
 x=fg({json:async()=>({versions:Array.from({length:50},(_,i)=>ver(i)),pagination:{next_page:NEXT}})});r=await run(figma,'versions',{file:FILE,count:50},x);assert.equal(x.calls.length,1);
 // what is not an id asks nothing
 for(const file of ['../me','a/b','a b','x?y=1']){x=fg({});await assert.rejects(run(figma,'comments',{file},x),/Invalid arguments/);assert.equal(x.calls.length,0);}
 await assert.rejects(run(figma,'folders',{},fg({})),/Invalid arguments/);await assert.rejects(run(figma,'versions',{file:FILE,count:5001},fg({})),/Invalid arguments/);
 // refusals
 await assert.rejects(run(figma,'folders',{team:TEAM},fg({json:async()=>{throw refusal(403);}})),/did not let the token of this connection read folders of team.*folders:read/);
 await assert.rejects(run(figma,'comments',{file:FILE},fg({json:async()=>{throw refusal(403);}})),/file_comments:read/);
 await assert.rejects(run(figma,'versions',{file:FILE},fg({json:async()=>{throw refusal(403);}})),/file_versions:read/);
 await assert.rejects(run(figma,'files',{folder:'1'},fg({json:async()=>{throw refusal(404);}})),/has no files of folder 1/);
 await assert.rejects(run(figma,'files',{folder:'1'},fg({json:async()=>{throw refusal(429);}})),/too fast.*Retry-After/);
 await assert.rejects(run(figma,'files',{folder:'1'},fg({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(figma,'files',{folder:'1'},fg({json:async()=>({err:'x'})})),/did not answer with a list of files/);
 await assert.rejects(run(figma,'folders',{team:TEAM},exitsOf({})),/own key: ask through a connection/);
});
