import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The sources asked per user (a user's own Stripe account, Shopify shop, WooCommerce shop). No account is ever asked
// here: each operation runs against a stand-in for what the platform hands a source's code (the key of a connection
// under env, its settings, and a door whose answers are shaped like the publishers' documented ones, second page
// included). All keys below are made up.
const {at}=scratch('per-user-test');
const lib=await at('sources/index'),{LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');
const all=lib.sourceLibrary();
const run=(id,operation,params,exits)=>all[id].run(operation,params,exits);
// What the platform hands the code: only the key the source names, the connection's settings, and its door.
const exitsOf=({key,keyName,settings={},json,raw,post})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{
  json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},
  raw:async(url,o)=>{calls.push({how:'raw',url,o});return (raw||no('raw'))(url,o,calls.length);},
  post:async(url,body,o)=>{calls.push({how:'post',url,body,o});return (post||no('post'))(url,body,o,calls.length);},
  text:no('text'),download:no('download')}};};
const refusal=(status,host,detail)=>Object.assign(new Error('The source answered '+status),{status,host,detail});
const q=url=>new URL(url).searchParams;

test('the three are described as asked per user: the key they are handed, an address that may name a setting',()=>{
 const want={stripe:['STRIPE_API_KEY','https://api.stripe.com'],shopify:['SHOPIFY_ACCESS_TOKEN','https://{shop}.myshopify.com'],woocommerce:['WOOCOMMERCE_API_KEY','https://{site}']};
 for(const [id,[key,base]] of Object.entries(want)){const d=all[id].describe;
  assert.equal(d.per_user,true,id);assert.equal(d.key_name,key);assert.equal(d.base,base);assert.equal(d.status,'on');assert.ok(d.licence&&d.terms&&d.note,id+' says its terms');
  assert.ok(Object.values(d.operations).every(o=>o.native===true&&o.returns.fields.length&&o.examples.length));assert.ok(d.operations[d.check.operation]);
  assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id===id)),[]);}
 assert.deepEqual(Object.keys(all.stripe.describe.operations).sort(),['balance_transactions','charges','customers','invoices','products','subscriptions']);
 assert.deepEqual(Object.keys(all.shopify.describe.operations).sort(),['customers','inventory_levels','orders','products']);
 assert.deepEqual(Object.keys(all.woocommerce.describe.operations).sort(),['customers','orders','products']);
 // nothing else became per user, and a setting in an address is for those only
 assert.deepEqual(Object.entries(all).filter(([,s])=>s.describe.per_user!==undefined).map(([id])=>id).sort(),['activecampaign','aircall','airtable','asana','bamboohr','baserow','betterstack','bigcommerce','bigquery','bitbucket','box','brevo','calcom','calendly','chargebee','clickup','clockify','close','coda','confluence','copper','datadog','docusign','dropbox','easypost','fathom','figma','freshdesk','front','github_account','gitlab','gmail','google_ads','google_analytics','google_calendar','google_drive','gorgias','greenhouse','gusto','harvest','helpscout','hubspot','intercom','jira','klaviyo','lever','linear','linkedin_ads','loyverse','mailchimp','mailerlite','mailgun','meta_ads','miro','mixpanel','mollie','monday','mysql','netlify','notion','onedrive','opsgenie','outlook','paddle','pagerduty','pandadoc','paypal','pipedrive','postgres','posthog','postmark','quickbooks','recurly','render','rollbar','salesforce','search_console','sendgrid','sentry','shippo','shipstation','shopify','slack','smartsheet','snowflake','square','squarespace','statuspage','stripe','surveymonkey','tiktok_ads','toggl','trello','twilio','typeform','webflow','woocommerce','wrike','xero','zendesk','zoho_crm','zoho_crm_cn','zoho_crm_eu','zoom']);
 assert.equal(Object.values(all).filter(s=>/[{}]/.test(String(s.describe.base))).length,19);        // ActiveCampaign's host, Confluence's site, Typeform's host, Intercom's host, Freshdesk's domain, Pipedrive's domain, Shopify's shop, WooCommerce's site, Mailchimp's data centre, Zendesk's subdomain, Jira's site, Salesforce's domain, a database's host (two engines), Snowflake's account
 assert.equal(all.stripe.paces['api.stripe.com'],100);assert.equal(all.stripe.paces['*'],undefined);
 assert.equal(all.woocommerce.paces['*'],500);                  // a shop's own server, whatever its host: two requests a second at most
 const s=LIBRARY_SPECS.find(x=>x.id==='stripe');
 assert.deepEqual(specProblems({...s,access:{...s.access,keyEnv:undefined}}),['a per-user source names the key it is handed (keyEnv)']);
 assert.deepEqual(specProblems({...s,access:{auth:'key',keyEnv:'X_KEY'},base:'https://{shop}.example.com'}),['only a per-user source names a setting in its address']);
});

test('a platform brings them in as per-user sources and asks them only through a connection',async()=>{
 const app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
 app.install({sources:all});const db=await openDb({memory:true});
 try{const ina=layers.callerFor('io_in','user:ina'),dana=layers.callerFor('data','user:dana');
  assert.deepEqual(await o.callTool(db,ina,'source.install',{ids:['stripe','shopify','woocommerce']}),{created:3,updated:0,same:0});
  assert.deepEqual(await o.callTool(db,ina,'source.install',{ids:['stripe','shopify','woocommerce']}),{created:0,updated:0,same:3});
  const s=await o.callTool(db,dana,'source.get',{id:'shopify'});assert.equal(s.per_user,true);assert.equal(s.base,'https://{shop}.myshopify.com');assert.equal(s.key_name,'SHOPIFY_ACCESS_TOKEN');
  await assert.rejects(()=>o.callTool(db,dana,'source.ask',{id:'stripe',operation:'customers',params:{count:1}}),/asked with a user's own account: \{connection/);
  await assert.rejects(()=>o.callTool(db,dana,'source.ask',{id:'woocommerce',operation:'orders',params:{status:'shipped'}}),/"status" is one of any, pending/);
 }finally{await db.close();}
});

// ── Stripe: GET /v1/<things>?limit=…&starting_after=<last id>, {object:"list", data, has_more} ──
const charge=(i,more={})=>({id:'ch_fake'+String(i).padStart(4,'0'),object:'charge',amount:1099,amount_captured:1099,amount_refunded:0,balance_transaction:'txn_fake'+i,billing_details:{address:{city:null,country:'US',line1:null,line2:null,postal_code:null,state:null},email:'jenny@example.com',name:'Jenny Rosen',phone:null},
 captured:true,created:1679090539,currency:'usd',customer:'cus_fake1',description:null,disputed:false,failure_code:null,failure_message:null,livemode:false,paid:true,payment_intent:'pi_fake'+i,payment_method:'card_fake',
 payment_method_details:{card:{brand:'visa',country:'US',exp_month:3,exp_year:2030,last4:'4242'},type:'card'},receipt_email:null,receipt_url:'https://pay.stripe.com/receipts/fake',refunded:false,status:'succeeded',...more});
const stripeExits=(pages,key='sk_test_fake')=>exitsOf({key,keyName:'STRIPE_API_KEY',json:async(url,o,n)=>pages(url,o,n)});
const listOf=(data,has_more=false,path='/v1/charges')=>({object:'list',url:path,has_more,data});

test('stripe: the key goes as a Bearer token with the pinned version; pages follow starting_after while has_more; count caps',async()=>{
 const x=stripeExits(url=>{const p=q(url);const n=Number(p.get('limit'));const start=p.get('starting_after')?Number(p.get('starting_after').slice(-4)):0;
  return listOf(Array.from({length:n},(_,i)=>charge(start+i+1)),true);});                        // an account with always more
 const r=await run('stripe','charges',{count:150,from:'2026-11-01',to:'2026-11-30'},x);
 assert.equal(r.rows.length,150);assert.equal(x.calls.length,2);assert.ok(x.calls.every(c=>c.how==='json'));
 const [a,b]=x.calls;assert.equal(new URL(a.url).origin+new URL(a.url).pathname,'https://api.stripe.com/v1/charges');
 assert.deepEqual(a.o.headers,{Authorization:'Bearer sk_test_fake','Stripe-Version':'2026-12-16.endive'});assert.equal(a.o.noCache,true,'a user\'s answer is not remembered for the next');
 assert.ok(!a.url.includes('sk_test_fake'),'the key is never in the address');
 assert.equal(q(a.url).get('limit'),'100');assert.equal(q(a.url).get('starting_after'),null);
 assert.equal(q(a.url).get('created[gte]'),String(Date.UTC(2026,10,1)/1000));assert.equal(q(a.url).get('created[lte]'),String(Date.UTC(2026,10,30,23,59,59)/1000));
 assert.equal(q(b.url).get('limit'),'50');assert.equal(q(b.url).get('starting_after'),'ch_fake0100');assert.equal(q(b.url).get('created[gte]'),q(a.url).get('created[gte]'));
 assert.deepEqual(r.rows[0],{id:'ch_fake0001',created:'2023-03-17T22:02:19.000Z',amount:10.99,amount_captured:10.99,amount_refunded:0,currency:'USD',status:'succeeded',paid:true,captured:true,refunded:false,disputed:false,customer_id:'cus_fake1',
  customer_email:'jenny@example.com',customer_name:'Jenny Rosen',country:'US',description:null,payment_method_type:'card',card_brand:'visa',card_last4:'4242',payment_intent:'pi_fake1',balance_transaction:'txn_fake1',failure_code:null,failure_message:null,receipt_url:'https://pay.stripe.com/receipts/fake',livemode:false});
 assert.equal(r.rows[149].id,'ch_fake0150');
 // the list ends where has_more is false, however many were wanted
 const y=stripeExits((url,o,n)=>n===1?listOf([charge(1),charge(2)],true):listOf([charge(3)],false));
 assert.equal((await run('stripe','charges',{},y)).rows.length,3);assert.equal(y.calls.length,2);assert.equal(q(y.calls[1].url).get('starting_after'),'ch_fake0002');assert.equal(q(y.calls[0].url).get('limit'),'100');
});
test('stripe: amounts are in major units of the currency, whatever its minor unit',async()=>{
 const x=stripeExits(()=>listOf([charge(1,{amount:500,amount_captured:500,currency:'jpy'}),charge(2,{amount:12345,amount_captured:12345,currency:'kwd'}),charge(3,{amount:2050,amount_captured:0,amount_refunded:2050,currency:'eur',status:'failed',paid:false,customer:{id:'cus_expanded',object:'customer'},billing_details:{address:null,email:null,name:null},receipt_email:'r@example.com'})]));
 const r=await run('stripe','charges',{count:3},x);
 assert.deepEqual(r.rows.map(c=>[c.amount,c.currency]),[[500,'JPY'],[12.345,'KWD'],[20.5,'EUR']]);assert.equal(r.rows[2].customer_id,'cus_expanded');assert.equal(r.rows[2].customer_email,'r@example.com');assert.equal(r.rows[2].amount_refunded,20.5);
});
test('stripe: customers, invoices, subscriptions, products and balance transactions come as plain columns',async()=>{
 const customer={id:'cus_fake1',object:'customer',address:{city:'Lincoln',country:'US',line1:'1 Main',line2:null,postal_code:'68501',state:'NE'},balance:-500,created:1680893993,currency:'usd',default_source:null,delinquent:false,description:null,email:'jennyrosen@example.com',invoice_prefix:'0759376C',livemode:false,metadata:{},name:'Jenny Rosen',phone:null,tax_exempt:'none'};
 let x=stripeExits(()=>listOf([customer],false,'/v1/customers'));let r=await run('stripe','customers',{email:'jennyrosen@example.com',from:'2023-04-07T00:00:00Z'},x);
 assert.equal(new URL(x.calls[0].url).pathname,'/v1/customers');assert.equal(q(x.calls[0].url).get('email'),'jennyrosen@example.com');assert.equal(q(x.calls[0].url).get('created[gte]'),'1680825600');
 assert.deepEqual(r.rows,[{id:'cus_fake1',created:'2023-04-07T18:59:53.000Z',email:'jennyrosen@example.com',name:'Jenny Rosen',phone:null,description:null,currency:'USD',balance:-5,delinquent:false,city:'Lincoln',state:'NE',country:'US',postal_code:'68501',tax_exempt:'none',invoice_prefix:'0759376C',livemode:false}]);

 const invoice={id:'in_fake1',object:'invoice',amount_due:2400,amount_paid:2400,amount_overpaid:0,amount_remaining:0,attempt_count:1,billing_reason:'subscription_cycle',collection_method:'charge_automatically',created:1680644467,currency:'usd',customer:'cus_fake1',customer_email:'jennyrosen@example.com',customer_name:'Jenny Rosen',
  due_date:null,hosted_invoice_url:'https://invoice.stripe.com/i/fake',invoice_pdf:'https://pay.stripe.com/invoice/fake/pdf',livemode:false,number:'0759376C-0001',parent:{quote_details:null,subscription_details:{metadata:{},subscription:'sub_fake1'},type:'subscription_details'},period_end:1680644467,period_start:1677966067,
  status:'paid',status_transitions:{finalized_at:1680644500,marked_uncollectible_at:null,paid_at:1680644600,voided_at:null},subtotal:2000,subtotal_excluding_tax:2000,total:2400,total_excluding_tax:2000};
 x=stripeExits(()=>listOf([invoice,{...invoice,id:'in_fake2',parent:null,status:'draft',number:null,status_transitions:{finalized_at:null,paid_at:null}}],false,'/v1/invoices'));r=await run('stripe','invoices',{status:'paid',customer:'cus_fake1',subscription:'sub_fake1'},x);
 assert.equal(new URL(x.calls[0].url).pathname,'/v1/invoices');assert.equal(q(x.calls[0].url).get('status'),'paid');assert.equal(q(x.calls[0].url).get('customer'),'cus_fake1');assert.equal(q(x.calls[0].url).get('subscription'),'sub_fake1');
 assert.deepEqual(r.rows[0],{id:'in_fake1',number:'0759376C-0001',created:'2023-04-04T21:41:07.000Z',status:'paid',currency:'USD',total:24,subtotal:20,tax:4,amount_due:24,amount_paid:24,amount_remaining:0,customer_id:'cus_fake1',customer_email:'jennyrosen@example.com',customer_name:'Jenny Rosen',subscription_id:'sub_fake1',
  billing_reason:'subscription_cycle',collection_method:'charge_automatically',due_date:null,period_start:'2023-03-04T21:41:07.000Z',period_end:'2023-04-04T21:41:07.000Z',finalized_at:'2023-04-04T21:41:40.000Z',paid_at:'2023-04-04T21:43:20.000Z',attempt_count:1,hosted_invoice_url:'https://invoice.stripe.com/i/fake',invoice_pdf:'https://pay.stripe.com/invoice/fake/pdf',livemode:false});
 assert.equal(r.rows[1].subscription_id,null);assert.equal(r.rows[1].paid_at,null);

 const item=(price,quantity,start,end)=>({id:'si_fake',object:'subscription_item',created:1679609768,current_period_end:end,current_period_start:start,price:{id:price,object:'price',active:true,currency:'usd',product:'prod_fake1',recurring:{interval:'month',interval_count:1,usage_type:'licensed'},type:'recurring',unit_amount:1000},quantity});
 const subscription={id:'sub_fake1',object:'subscription',billing_cycle_anchor:1679609767,cancel_at:null,cancel_at_period_end:false,canceled_at:null,collection_method:'charge_automatically',created:1679609767,currency:'usd',customer:'cus_fake1',ended_at:null,
  items:{object:'list',data:[item('price_fake1',3,1679609767,1682288167),item('price_fake2',1,1679700000,1682200000)],has_more:false},latest_invoice:'in_fake1',livemode:false,start_date:1679609767,status:'active',trial_end:null,trial_start:null};
 x=stripeExits(()=>listOf([subscription],false,'/v1/subscriptions'));r=await run('stripe','subscriptions',{},x);
 assert.equal(new URL(x.calls[0].url).pathname,'/v1/subscriptions');assert.equal(q(x.calls[0].url).get('status'),'all','cancelled ones are asked for too');
 assert.deepEqual(r.rows,[{id:'sub_fake1',created:'2023-03-23T22:16:07.000Z',status:'active',customer_id:'cus_fake1',currency:'USD',amount:40,interval:'month',interval_count:1,monthly_amount:40,items:2,price_id:'price_fake1',product_id:'prod_fake1',quantity:3,start_date:'2023-03-23T22:16:07.000Z',
  current_period_start:'2023-03-24T23:20:00.000Z',current_period_end:'2023-04-22T21:46:40.000Z',cancel_at_period_end:false,cancel_at:null,canceled_at:null,ended_at:null,trial_start:null,trial_end:null,collection_method:'charge_automatically',latest_invoice:'in_fake1',livemode:false}]);
 x=stripeExits(()=>listOf([],false));await run('stripe','subscriptions',{status:'canceled',price:'price_fake1'},x);assert.equal(q(x.calls[0].url).get('status'),'canceled');assert.equal(q(x.calls[0].url).get('price'),'price_fake1');

 const product={id:'prod_fake1',object:'product',active:true,created:1678833149,default_price:{id:'price_fake1',object:'price',currency:'usd',recurring:{interval:'month',interval_count:1},type:'recurring',unit_amount:1500},description:null,images:['https://files.stripe.com/fake.png'],livemode:false,metadata:{},name:'Gold Plan',shippable:null,statement_descriptor:null,tax_code:null,unit_label:'seat',updated:1678833149,url:null};
 x=stripeExits(()=>listOf([product,{...product,id:'prod_fake2',default_price:null,images:[]}],false,'/v1/products'));r=await run('stripe','products',{active:true},x);
 assert.equal(new URL(x.calls[0].url).pathname,'/v1/products');assert.equal(q(x.calls[0].url).get('active'),'true');assert.equal(q(x.calls[0].url).get('expand[]'),'data.default_price');
 assert.deepEqual(r.rows[0],{id:'prod_fake1',name:'Gold Plan',active:true,status:'active',description:null,created:'2023-03-14T22:32:29.000Z',updated:'2023-03-14T22:32:29.000Z',default_price_id:'price_fake1',price:15,currency:'USD',price_type:'recurring',price_interval:'month',unit_label:'seat',shippable:null,tax_code:null,url:null,image:'https://files.stripe.com/fake.png',statement_descriptor:null,livemode:false});
 assert.deepEqual([r.rows[1].default_price_id,r.rows[1].price,r.rows[1].currency,r.rows[1].image],[null,null,null,null]);

 const txn={id:'txn_fake1',object:'balance_transaction',amount:-400,available_on:1678043844,balance_type:'payments',created:1678043844,currency:'usd',description:null,exchange_rate:null,fee:0,fee_details:[],net:-400,reporting_category:'transfer',source:'tr_fake1',status:'available',type:'transfer'};
 x=stripeExits(()=>listOf([txn,{...txn,id:'txn_fake2',amount:1099,fee:62,net:1037,type:'charge',reporting_category:'charge',source:'ch_fake1'}],false,'/v1/balance_transactions'));r=await run('stripe','balance_transactions',{type:'charge',currency:'USD',payout:'po_fake1'},x);
 assert.equal(new URL(x.calls[0].url).pathname,'/v1/balance_transactions');assert.deepEqual([q(x.calls[0].url).get('type'),q(x.calls[0].url).get('currency'),q(x.calls[0].url).get('payout')],['charge','usd','po_fake1']);
 assert.deepEqual(r.rows[0],{id:'txn_fake1',created:'2023-03-05T19:17:24.000Z',available_on:'2023-03-05T19:17:24.000Z',type:'transfer',reporting_category:'transfer',status:'available',currency:'USD',amount:-4,fee:0,net:-4,description:null,source:'tr_fake1',exchange_rate:null,balance_type:'payments'});
 assert.deepEqual([r.rows[1].amount,r.rows[1].fee,r.rows[1].net],[10.99,0.62,10.37]);
});
test('stripe: no key, a refused key and a key without permission each say so, and never show the key',async()=>{
 const none=stripeExits(()=>listOf([]),null);
 await assert.rejects(()=>run('stripe','charges',{},none),/asked with a user's own key: ask through a connection \(connection\.connect\(\{source: "stripe"/);assert.equal(none.calls.length,0,'nothing is asked without a key');
 const bad=stripeExits(()=>{throw refusal(401,'api.stripe.com','Invalid API Key provided');});
 await assert.rejects(()=>run('stripe','customers',{},bad),e=>/did not accept the key of this connection \(HTTP 401\)/.test(e.message)&&!e.message.includes('sk_test_fake'));
 const narrow=stripeExits(()=>{throw refusal(403,'api.stripe.com','The provided key does not have the required permissions');},'rk_test_fake');
 await assert.rejects(()=>run('stripe','invoices',{},narrow),e=>/may not read invoices \(HTTP 403\).*Read permission/.test(e.message)&&!e.message.includes('rk_test_fake'));
 await assert.rejects(()=>run('stripe','charges',{count:20000},stripeExits(()=>listOf([]))),/count/);
 await assert.rejects(()=>run('stripe','charges',{from:'last week'},stripeExits(()=>listOf([]))),/from/);
});

// ── Shopify: POST …/admin/api/2026-10/graphql.json, {data:{<things>:{nodes, pageInfo{hasNextPage endCursor}}}} ──
const shopExits=(post,{key='shpat_fake_token',settings={shop:'my-shop'}}={})=>exitsOf({key,keyName:'SHOPIFY_ACCESS_TOKEN',settings,post});
const GQL='https://my-shop.myshopify.com/admin/api/2026-10/graphql.json';
const cost={requestedQueryCost:802,actualQueryCost:402,throttleStatus:{maximumAvailable:2000,currentlyAvailable:1598,restoreRate:100}};
const bag=amount=>({shopMoney:{amount,currencyCode:'CAD'}});
const order=i=>({id:'gid://shopify/Order/'+(1000+i),legacyResourceId:String(1000+i),name:'#'+(1000+i),createdAt:'2026-11-02T10:00:00Z',processedAt:'2026-11-02T10:00:01Z',updatedAt:'2026-11-03T08:00:00Z',cancelledAt:null,closedAt:null,cancelReason:null,displayFinancialStatus:'PARTIALLY_REFUNDED',displayFulfillmentStatus:'FULFILLED',
 currencyCode:'CAD',test:false,sourceName:'web',tags:['vip','wholesale'],note:null,email:'buyer@example.com',subtotalLineItemsQuantity:3,totalPriceSet:bag('2000.0'),subtotalPriceSet:bag('1800.50'),totalTaxSet:bag('99.5'),totalShippingPriceSet:bag('100.0'),totalDiscountsSet:bag('0.0'),totalRefundedSet:bag('20.0'),
 customer:{id:'gid://shopify/Customer/77',displayName:'Jenny Rosen',defaultEmailAddress:{emailAddress:'jenny@example.com'}},shippingAddress:{city:'Ottawa',provinceCode:'ON',countryCodeV2:'CA'}});
const conn=(field,nodes,endCursor)=>({data:{[field]:{nodes,pageInfo:{hasNextPage:!!endCursor,endCursor:endCursor||null}}},extensions:{cost}});

test('shopify: the token goes in X-Shopify-Access-Token to the shop of the settings; pages follow endCursor while hasNextPage; count caps',async()=>{
 const x=shopExits(async(url,body)=>{const start=body.variables.after?Number(body.variables.after.slice(6)):0;
  return conn('orders',Array.from({length:body.variables.first},(_,i)=>order(start+i+1)),'cursor'+(start+body.variables.first));});          // a shop with always more
 const r=await run('shopify','orders',{count:70,from:'2026-11-01',to:'2026-11-30',financial_status:'partially_refunded'},x);
 assert.equal(r.rows.length,70);assert.equal(x.calls.length,2);assert.ok(x.calls.every(c=>c.how==='post'&&c.url===GQL));
 const [a,b]=x.calls;assert.deepEqual(a.o.headers,{'X-Shopify-Access-Token':'shpat_fake_token'});assert.ok(!JSON.stringify(a.body).includes('shpat_fake_token'));
 assert.match(a.body.query,/^query\(\$first:Int!,\$after:String,\$query:String\)\{orders\(first:\$first,after:\$after,query:\$query,sortKey:CREATED_AT,reverse:true\)\{nodes\{id legacyResourceId name /);assert.match(a.body.query,/pageInfo\{hasNextPage endCursor\}/);
 assert.deepEqual(a.body.variables,{query:"created_at:>='2026-11-01T00:00:00Z' created_at:<='2026-11-30T23:59:59Z' financial_status:partially_refunded",first:50,after:null});
 assert.deepEqual(b.body.variables,{query:a.body.variables.query,first:20,after:'cursor50'});
 assert.deepEqual(r.rows[0],{id:'1001',name:'#1001',created_at:'2026-11-02T10:00:00Z',processed_at:'2026-11-02T10:00:01Z',updated_at:'2026-11-03T08:00:00Z',cancelled_at:null,closed_at:null,cancel_reason:null,financial_status:'partially_refunded',fulfillment_status:'fulfilled',currency:'CAD',
  total:2000,subtotal:1800.5,tax:99.5,shipping:100,discounts:0,refunded:20,items:3,customer_id:'77',customer_name:'Jenny Rosen',customer_email:'buyer@example.com',city:'Ottawa',province:'ON',country:'CA',source:'web',tags:'vip, wholesale',test:false,note:null});
 assert.equal(r.rows[69].id,'1070');assert.equal(r.note,undefined);
 // the list ends where hasNextPage is false
 const y=shopExits(async(url,body)=>body.variables.after?conn('orders',[order(3)]):conn('orders',[order(1),order(2)],'next'));
 const all3=await run('shopify','orders',{},y);assert.equal(all3.rows.length,3);assert.equal(y.calls.length,2);assert.equal(y.calls[1].body.variables.after,'next');assert.equal(y.calls[0].body.variables.query,null);
 // a shop given with its whole myshopify address is the same shop
 const z=shopExits(async()=>conn('orders',[]),{settings:{shop:'My-Shop.myshopify.com'}});await run('shopify','orders',{},z);assert.equal(z.calls[0].url,GQL);
});
test('shopify: products, customers and inventory levels come as plain columns',async()=>{
 const product={id:'gid://shopify/Product/501',legacyResourceId:'501',title:'Snowboard',handle:'snowboard',status:'ACTIVE',vendor:'Snowdevil',productType:'snowboard',tags:['winter'],createdAt:'2026-01-05T00:00:00Z',updatedAt:'2026-02-01T00:00:00Z',publishedAt:'2026-01-06T00:00:00Z',totalInventory:42,tracksInventory:true,hasOnlyDefaultVariant:false,isGiftCard:false,
  onlineStoreUrl:'https://my-shop.example.com/products/snowboard',variantsCount:{count:3},category:{name:'Snowboards'},priceRangeV2:{minVariantPrice:{amount:'499.0',currencyCode:'CAD'},maxVariantPrice:{amount:'699.95'}}};
 let x=shopExits(async()=>conn('products',[product]));let r=await run('shopify','products',{status:'active',vendor:"Snow'devil",from:'2026-01-01T12:00:00Z'},x);
 assert.match(x.calls[0].body.query,/\{products\(first:\$first,after:\$after,query:\$query,sortKey:CREATED_AT,reverse:true\)/);
 assert.deepEqual(x.calls[0].body.variables,{query:"created_at:>='2026-01-01T12:00:00Z' status:active vendor:'Snow devil'",first:100,after:null});
 assert.deepEqual(r.rows,[{id:'501',title:'Snowboard',handle:'snowboard',status:'active',vendor:'Snowdevil',product_type:'snowboard',category:'Snowboards',tags:'winter',price_min:499,price_max:699.95,currency:'CAD',variants:3,total_inventory:42,tracks_inventory:true,gift_card:false,
  url:'https://my-shop.example.com/products/snowboard',created_at:'2026-01-05T00:00:00Z',updated_at:'2026-02-01T00:00:00Z',published_at:'2026-01-06T00:00:00Z'}]);

 const customer={id:'gid://shopify/Customer/77',legacyResourceId:'77',displayName:'Jenny Rosen',firstName:'Jenny',lastName:'Rosen',createdAt:'2025-06-01T00:00:00Z',updatedAt:'2026-11-03T00:00:00Z',numberOfOrders:'12',state:'ENABLED',verifiedEmail:true,tags:[],note:null,locale:'en-CA',taxExempt:false,
  amountSpent:{amount:'1234.5',currencyCode:'CAD'},defaultEmailAddress:{emailAddress:'jenny@example.com',marketingState:'SUBSCRIBED'},defaultPhoneNumber:{phoneNumber:'+16135550100'},defaultAddress:{city:'Ottawa',provinceCode:'ON',countryCodeV2:'CA',zip:'K1A 0B1'}};
 x=shopExits(async()=>conn('customers',[customer,{...customer,id:'gid://shopify/Customer/78',legacyResourceId:'78',defaultEmailAddress:null,defaultPhoneNumber:null,defaultAddress:null}]));r=await run('shopify','customers',{from:'2025-01-01',email:'jenny@example.com',count:2},x);
 assert.deepEqual(x.calls[0].body.variables,{query:"customer_date:>='2025-01-01T00:00:00Z' email:'jenny@example.com'",first:2,after:null});
 assert.deepEqual(r.rows[0],{id:'77',name:'Jenny Rosen',first_name:'Jenny',last_name:'Rosen',email:'jenny@example.com',email_marketing:'subscribed',phone:'+16135550100',orders:12,amount_spent:1234.5,currency:'CAD',state:'enabled',verified_email:true,city:'Ottawa',province:'ON',country:'CA',zip:'K1A 0B1',
  tags:null,locale:'en-CA',tax_exempt:false,note:null,created_at:'2025-06-01T00:00:00Z',updated_at:'2026-11-03T00:00:00Z'});
 assert.deepEqual([r.rows[1].email,r.rows[1].phone,r.rows[1].city],[null,null,null]);

 // inventory: the locations, then each location's levels by cursor
 const level=(i,q)=>({id:'gid://shopify/InventoryLevel/'+i+'?inventory_item_id='+i,updatedAt:'2026-12-01T00:00:00Z',quantities:[{name:'available',quantity:q},{name:'on_hand',quantity:q+2},{name:'committed',quantity:2},{name:'incoming',quantity:0}],
  item:{id:'gid://shopify/InventoryItem/'+i,sku:'SB-'+i,tracked:true,variant:{id:'gid://shopify/ProductVariant/'+(900+i),displayName:'Snowboard - Large',product:{id:'gid://shopify/Product/501',title:'Snowboard'}}}});
 x=shopExits(async(url,body)=>{
  if(body.query.includes('locations('))return conn('locations',[{id:'gid://shopify/Location/1',name:'Warehouse'},{id:'gid://shopify/Location/2',name:'Shop'}]);
  const levels=body.variables.id.endsWith('/1')?(body.variables.after?[level(3,7)]:[level(1,5),level(2,0)]):[level(1,1)];
  return {data:{location:{inventoryLevels:{nodes:levels,pageInfo:{hasNextPage:body.variables.id.endsWith('/1')&&!body.variables.after,endCursor:'L2'}}}},extensions:{cost}};});
 r=await run('shopify','inventory_levels',{},x);
 assert.deepEqual(x.calls.map(c=>[c.body.query.match(/\{(\w+)\(/)[1],c.body.variables.id||null,c.body.variables.after]),[['locations',null,null],['location','gid://shopify/Location/1',null],['location','gid://shopify/Location/1','L2'],['location','gid://shopify/Location/2',null]]);
 assert.match(x.calls[1].body.query,/inventoryLevels\(first:\$first,after:\$after\)\{nodes\{id updatedAt quantities\(names:\["available","on_hand","committed","incoming"\]\)\{name quantity\}/);
 assert.equal(r.rows.length,4);
 assert.deepEqual(r.rows[0],{inventory_item_id:'1',sku:'SB-1',product:'Snowboard',variant:'Snowboard - Large',product_id:'501',variant_id:'901',location_id:'1',location:'Warehouse',available:5,on_hand:7,committed:2,incoming:0,tracked:true,updated_at:'2026-12-01T00:00:00Z'});
 assert.deepEqual(r.rows.map(l=>[l.location,l.sku,l.available]),[['Warehouse','SB-1',5],['Warehouse','SB-2',0],['Warehouse','SB-3',7],['Shop','SB-1',1]]);
 assert.equal((await run('shopify','inventory_levels',{count:2},x)).rows.length,2,'count caps');
});
test('shopify: an app of the Dev Dashboard gives its client id and secret, exchanged for a token first',async()=>{
 const x=shopExits(async(url,body)=>url.endsWith('/admin/oauth/access_token')?{access_token:'exchanged_fake_token',scope:'read_products',expires_in:86399}:conn('products',[]),{key:'fake_client_id:fake_client_secret'});
 await run('shopify','products',{},x);
 assert.equal(x.calls[0].url,'https://my-shop.myshopify.com/admin/oauth/access_token');assert.equal(x.calls[0].body,'grant_type=client_credentials&client_id=fake_client_id&client_secret=fake_client_secret');assert.deepEqual(x.calls[0].o.headers,{'Content-Type':'application/x-www-form-urlencoded'});
 assert.equal(x.calls[1].url,GQL);assert.deepEqual(x.calls[1].o.headers,{'X-Shopify-Access-Token':'exchanged_fake_token'});
 const refused=shopExits(async()=>{throw refusal(400,'my-shop.myshopify.com','app_not_installed');},{key:'fake_client_id:fake_client_secret'});
 await assert.rejects(()=>run('shopify','products',{},refused),e=>/gave no token for the app of this connection \(HTTP 400\)/.test(e.message)&&!e.message.includes('fake_client_secret'));
});
test('shopify: a page that costs too much is asked smaller, a throttled one again, a field the app may not read comes back empty with a note',async()=>{
 const sizes=[];let x=shopExits(async(url,body)=>{sizes.push(body.variables.first);
  return body.variables.first>25?{errors:[{message:'Query cost is 1602, which exceeds the single query max cost limit (1000).',extensions:{code:'MAX_COST_EXCEEDED',cost:1602,maxCost:1000}}]}:conn('orders',[order(1)]);});
 assert.equal((await run('shopify','orders',{},x)).rows.length,1);assert.deepEqual(sizes,[50,25]);
 let n=0;x=shopExits(async()=>++n===1?{errors:[{message:'Throttled',extensions:{code:'THROTTLED'}}],extensions:{cost:{requestedQueryCost:802,throttleStatus:{maximumAvailable:2000,currentlyAvailable:750,restoreRate:100}}}}:conn('orders',[order(1)]));
 const began=Date.now();assert.equal((await run('shopify','orders',{},x)).rows.length,1);assert.equal(n,2);assert.ok(Date.now()-began>=900,'it waited for the points to come back');
 x=shopExits(async()=>({data:{orders:{nodes:[{...order(1),email:null,customer:null}],pageInfo:{hasNextPage:false,endCursor:null}}},errors:[{message:'Access denied for customer field.',path:['orders','nodes',0,'customer'],extensions:{code:'ACCESS_DENIED',requiredAccess:'`read_customers` access scope.'}}]}));
 const r=await run('shopify','orders',{},x);assert.equal(r.rows[0].customer_name,null);assert.equal(r.rows[0].total,2000);assert.match(r.note,/may not read them: `read_customers` access scope\./);
 x=shopExits(async()=>({errors:[{message:'Access denied for orders field.',extensions:{code:'ACCESS_DENIED',requiredAccess:'`read_orders` access scope.'}}]}));
 await assert.rejects(()=>run('shopify','orders',{},x),/Shopify refused the question: Access denied for orders field\. \(`read_orders` access scope\.\)/);
});
test('shopify: no key, no shop and a refused token each say so, and never show the token',async()=>{
 const none=shopExits(async()=>conn('orders',[]),{key:null});
 await assert.rejects(()=>run('shopify','orders',{},none),/asked with a user's own key: ask through a connection \(connection\.connect\(\{source: "shopify"/);assert.equal(none.calls.length,0);
 for(const settings of [{},{shop:'evil.example.com/x'},{shop:'a.b'}]){const x=shopExits(async()=>conn('orders',[]),{settings});
  await assert.rejects(()=>run('shopify','orders',{},x),/does not say which shop: settings \{shop/);assert.equal(x.calls.length,0,'nothing is sent anywhere else');}
 const bad=shopExits(async()=>{throw refusal(401,'my-shop.myshopify.com','[API] Invalid API key or access token');});
 await assert.rejects(()=>run('shopify','customers',{},bad),e=>/did not accept the token of this connection \(HTTP 401\)/.test(e.message)&&!e.message.includes('shpat_fake_token'));
 await assert.rejects(()=>run('shopify','orders',{count:10001},shopExits(async()=>conn('orders',[]))),/count/);
});

// ── WooCommerce: GET https://<site>/wp-json/wc/v3/<things>?per_page=100&page=n, a JSON list, X-WP-TotalPages ──
const wooExits=(raw,{key='ck_fake:cs_fake',settings={site:'shop.example.com'}}={})=>exitsOf({key,keyName:'WOOCOMMERCE_API_KEY',settings,raw});
const answer=(list,total,pages)=>({status:200,url:'',headers:{'content-type':'application/json; charset=UTF-8','x-wp-total':String(total),'x-wp-totalpages':String(pages)},bytes:new TextEncoder().encode(JSON.stringify(list))});
const wooOrder=i=>({id:700+i,parent_id:0,number:String(700+i),order_key:'wc_order_fake',created_via:'checkout',version:'9.4.0',status:'processing',currency:'EUR',date_created:'2026-11-02T12:00:00',date_created_gmt:'2026-11-02T11:00:00',date_modified:'2026-11-02T12:05:00',date_modified_gmt:'2026-11-02T11:05:00',
 discount_total:'5.00',discount_tax:'0.00',shipping_total:'10.00',shipping_tax:'0.00',cart_tax:'1.35',total:'29.35',total_tax:'1.35',prices_include_tax:false,customer_id:i%2?25:0,customer_note:'',
 billing:{first_name:'John',last_name:'Doe',company:'',address_1:'969 Market',address_2:'',city:'San Francisco',state:'CA',postcode:'94103',country:'US',email:'john.doe@example.com',phone:'(555) 555-5555'},shipping:{first_name:'John',last_name:'Doe',city:'San Francisco',state:'CA',postcode:'94103',country:'US'},
 payment_method:'bacs',payment_method_title:'Direct Bank Transfer',transaction_id:'',date_paid:'2026-11-02T12:01:00',date_paid_gmt:'2026-11-02T11:01:00',date_completed:null,date_completed_gmt:null,
 line_items:[{id:315,name:'Woo Single #1',product_id:93,variation_id:0,quantity:2,subtotal:'6.00',subtotal_tax:'0.45',total:'6.00',total_tax:'0.45',sku:'',price:3},{id:316,name:'Ship Your Idea',product_id:22,variation_id:23,quantity:1,subtotal:'12.00',subtotal_tax:'0.90',total:'12.00',total_tax:'0.90',sku:'Bar3',price:12}]});

test('woocommerce: consumer key and secret go as Basic auth to the site of the settings; pages run to X-WP-TotalPages; count caps',async()=>{
 const x=wooExits(async url=>{const page=Number(q(url).get('page')),size=Number(q(url).get('per_page'));return answer(Array.from({length:page<3?size:30},(_,i)=>wooOrder((page-1)*size+i+1)),230,3);});   // 230 orders in 3 pages
 const r=await run('woocommerce','orders',{count:150,from:'2026-11-01',to:'2026-11-30T18:00',status:'processing',customer:25},x);
 assert.equal(r.rows.length,150);assert.equal(x.calls.length,2);assert.ok(x.calls.every(c=>c.how==='raw'));
 const [a,b]=x.calls;assert.equal(new URL(a.url).origin+new URL(a.url).pathname,'https://shop.example.com/wp-json/wc/v3/orders');
 assert.deepEqual(a.o.headers,{Authorization:'Basic '+Buffer.from('ck_fake:cs_fake').toString('base64')});assert.equal(a.o.noCache,true);assert.ok(!/ck_fake|cs_fake|consumer_/.test(a.url),'the key is never in the address');
 assert.deepEqual(Object.fromEntries(q(a.url)),{orderby:'date',order:'desc',status:'processing',customer:'25',after:'2026-11-01T00:00:00',before:'2026-11-30T18:00:00',dates_are_gmt:'true',per_page:'100',page:'1'});
 assert.equal(q(b.url).get('page'),'2');assert.equal(q(b.url).get('per_page'),'100');assert.equal(q(b.url).get('after'),'2026-11-01T00:00:00');
 assert.deepEqual(r.rows[0],{id:701,number:'701',status:'processing',currency:'EUR',total:29.35,subtotal:18,tax:1.35,shipping:10,discount:5,items:3,customer_id:25,customer_name:'John Doe',customer_email:'john.doe@example.com',city:'San Francisco',state:'CA',country:'US',postcode:'94103',
  payment_method:'Direct Bank Transfer',created_via:'checkout',created_at:'2026-11-02T11:00:00Z',modified_at:'2026-11-02T11:05:00Z',paid_at:'2026-11-02T11:01:00Z',completed_at:null,customer_note:null});
 assert.equal(r.rows[1].customer_id,null,'a guest has no customer');assert.equal(r.rows[149].id,850);
 // everything: stops at the last page the headers name, without asking for a page that is not there
 const y=wooExits(async url=>{const page=Number(q(url).get('page'));return answer(Array.from({length:page<3?100:30},(_,i)=>wooOrder((page-1)*100+i+1)),230,3);});
 assert.equal((await run('woocommerce','orders',{count:10000,modified_from:'2026-12-01'},y)).rows.length,230);assert.equal(y.calls.length,3);
 assert.equal(q(y.calls[0].url).get('modified_after'),'2026-12-01T00:00:00');assert.equal(q(y.calls[0].url).get('dates_are_gmt'),'true');assert.equal(q(y.calls[0].url).get('status'),null);
 // a server that sends no such headers: the first page that is not full is the last
 const z=wooExits(async url=>({...answer(Number(q(url).get('page'))===1?Array.from({length:100},(_,i)=>wooOrder(i)):[wooOrder(100)],0,0),headers:{}}));
 assert.equal((await run('woocommerce','orders',{count:500},z)).rows.length,101);assert.equal(z.calls.length,2);
 const one=wooExits(async url=>answer([wooOrder(1)].slice(0,Number(q(url).get('per_page'))),230,230));assert.equal((await run('woocommerce','orders',{count:1},one)).rows.length,1);assert.equal(q(one.calls[0].url).get('per_page'),'1');assert.equal(one.calls.length,1);
});
test('woocommerce: products and customers come as plain columns',async()=>{
 const product={id:794,name:'Premium Quality',slug:'premium-quality-19',permalink:'https://shop.example.com/product/premium-quality-19/',date_created:'2026-03-23T17:01:14',date_created_gmt:'2026-03-23T20:01:14',date_modified:'2026-03-23T17:01:14',date_modified_gmt:'2026-03-23T20:01:14',type:'variable',status:'publish',featured:false,catalog_visibility:'visible',
  sku:'',price:'21.99',regular_price:'21.99',sale_price:'',on_sale:false,purchasable:true,total_sales:14,virtual:false,downloadable:false,manage_stock:false,stock_quantity:null,stock_status:'instock',average_rating:'4.50',rating_count:2,categories:[{id:9,name:'Clothing',slug:'clothing'},{id:14,name:'T-shirts',slug:'t-shirts'}],tags:[],
  images:[{id:792,src:'https://shop.example.com/wp-content/uploads/T_2_front.jpg',name:'',alt:''}],variations:[795,796]};
 let x=wooExits(async()=>answer([product],1,1));let r=await run('woocommerce','products',{status:'publish',type:'variable',sku:'WOO-1',category:9,stock_status:'instock',from:'2026-01-01'},x);
 assert.equal(new URL(x.calls[0].url).pathname,'/wp-json/wc/v3/products');
 assert.deepEqual(Object.fromEntries(q(x.calls[0].url)),{orderby:'date',order:'desc',status:'publish',type:'variable',sku:'WOO-1',category:'9',stock_status:'instock',after:'2026-01-01T00:00:00',dates_are_gmt:'true',per_page:'100',page:'1'});
 assert.deepEqual(r.rows,[{id:794,name:'Premium Quality',slug:'premium-quality-19',url:'https://shop.example.com/product/premium-quality-19/',type:'variable',status:'publish',sku:null,price:21.99,regular_price:21.99,sale_price:null,on_sale:false,total_sales:14,stock_status:'instock',stock_quantity:null,manage_stock:false,
  categories:'Clothing, T-shirts',tags:null,average_rating:4.5,rating_count:2,featured:false,virtual:false,downloadable:false,variations:2,image:'https://shop.example.com/wp-content/uploads/T_2_front.jpg',created_at:'2026-03-23T20:01:14Z',modified_at:'2026-03-23T20:01:14Z'}]);

 const customer={id:25,date_created:'2026-03-21T16:09:28',date_created_gmt:'2026-03-21T19:09:28',date_modified:'2026-03-21T16:09:30',date_modified_gmt:'2026-03-21T19:09:30',email:'john.doe@example.com',first_name:'John',last_name:'Doe',role:'customer',username:'john.doe',
  billing:{first_name:'John',last_name:'Doe',company:'Doe Ltd',address_1:'969 Market',address_2:'',city:'San Francisco',state:'CA',postcode:'94103',country:'US',email:'john.doe@example.com',phone:'(555) 555-5555'},shipping:{},is_paying_customer:true,avatar_url:'https://secure.gravatar.com/avatar/fake',meta_data:[]};
 x=wooExits(async()=>answer([customer],1,1));r=await run('woocommerce','customers',{email:'john.doe@example.com',role:'all'},x);
 assert.equal(new URL(x.calls[0].url).pathname,'/wp-json/wc/v3/customers');assert.deepEqual(Object.fromEntries(q(x.calls[0].url)),{orderby:'registered_date',order:'desc',email:'john.doe@example.com',role:'all',per_page:'100',page:'1'});
 assert.deepEqual(r.rows,[{id:25,email:'john.doe@example.com',first_name:'John',last_name:'Doe',name:'John Doe',username:'john.doe',role:'customer',is_paying_customer:true,company:'Doe Ltd',phone:'(555) 555-5555',city:'San Francisco',state:'CA',country:'US',postcode:'94103',created_at:'2026-03-21T19:09:28Z',modified_at:'2026-03-21T19:09:30Z'}]);
});
test('woocommerce: no key, a key that is not key:secret, no site and a refused key each say so, and never show the key',async()=>{
 const none=wooExits(async()=>answer([],0,0),{key:null});
 await assert.rejects(()=>run('woocommerce','orders',{},none),/asked with a user's own key: ask through a connection \(connection\.connect\(\{source: "woocommerce", secret: "<consumer key>:<consumer secret>"/);assert.equal(none.calls.length,0);
 const half=wooExits(async()=>answer([],0,0),{key:'ck_fake_only_the_key'});
 await assert.rejects(()=>run('woocommerce','orders',{},half),e=>/is not "<consumer key>:<consumer secret>"/.test(e.message)&&!e.message.includes('ck_fake_only_the_key'));assert.equal(half.calls.length,0);
 for(const settings of [{},{site:'localhost'},{site:'shop.example.com/path'},{site:'user@shop.example.com'}]){const x=wooExits(async()=>answer([],0,0),{settings});
  await assert.rejects(()=>run('woocommerce','orders',{},x),/does not say which shop: settings \{site/);assert.equal(x.calls.length,0);}
 const bad=wooExits(async()=>{throw refusal(401,'shop.example.com','{"code":"woocommerce_rest_cannot_view","message":"Sorry, you cannot list resources."}');});
 await assert.rejects(()=>run('woocommerce','orders',{},bad),e=>/did not accept the key of this connection \(HTTP 401\)/.test(e.message)&&!/ck_fake|cs_fake/.test(e.message));
 const gone=wooExits(async()=>{throw refusal(404,'shop.example.com','rest_no_route');});
 await assert.rejects(()=>run('woocommerce','products',{},gone),/No WooCommerce REST API at https:\/\/shop\.example\.com\/wp-json\/wc\/v3 \(HTTP 404\)/);
 const html=wooExits(async()=>({status:200,url:'',headers:{},bytes:new TextEncoder().encode('<html>Maintenance</html>')}));
 await assert.rejects(()=>run('woocommerce','products',{},html),/did not answer in JSON/);
 await assert.rejects(()=>run('woocommerce','orders',{status:'shipped'},wooExits(async()=>answer([],0,0))),/status/);
});

// ── Cloud storage: signed in to, not keyed; files listed in pages; a data file read into rows ──
const csv=text=>({status:200,headers:{},bytes:new TextEncoder().encode(text),url:''});
test('dropbox and google drive are connected by signing in, and say where and with which permissions',()=>{
 for(const [id,key,cid,host] of [['dropbox','DROPBOX_ACCESS_TOKEN','DROPBOX_CLIENT_ID','www.dropbox.com'],['google_drive','GOOGLE_DRIVE_ACCESS_TOKEN','GOOGLE_DRIVE_CLIENT_ID','accounts.google.com']]){
  const d=all[id].describe;assert.equal(d.per_user,true);assert.equal(d.key_name,key);assert.equal(d.sign_in.client_id,cid);assert.equal(new URL(d.sign_in.authorize).host,host);
  assert.ok(d.sign_in.token.startsWith('https://')&&d.sign_in.scopes.length&&d.sign_in.client_secret&&d.sign_in.extra);assert.deepEqual(Object.keys(d.operations).sort(),['files','table']);}
 const s=LIBRARY_SPECS.find(x=>x.id==='dropbox');
 assert.deepEqual(specProblems({...s,access:{...s.access,perUser:false,keyEnv:'X'}}),['only a per-user source is signed in to']);
});
test('dropbox: a folder is listed by cursor with the token as Bearer; a file is read through a temporary link, without the token',async()=>{
 const entry=(i,tag='file')=>({'.tag':tag,id:'id:fake'+i,name:'f'+i+'.csv',path_display:'/Reports/f'+i+'.csv',...(tag==='file'?{size:10+i,server_modified:'2026-12-01T00:00:00Z',client_modified:'2026-11-30T00:00:00Z',content_hash:'h'+i,rev:'r'+i,is_downloadable:true}:{})});
 const x=exitsOf({key:'sl.fake-token',keyName:'DROPBOX_ACCESS_TOKEN',
  post:async(url,body)=>url.endsWith('/files/list_folder')?{entries:[entry(1,'folder'),entry(2)],cursor:'c1',has_more:true}:url.endsWith('/files/list_folder/continue')?{entries:[entry(3)],cursor:'c2',has_more:body.cursor==='c1'&&false}
   :url.endsWith('/files/get_temporary_link')?{metadata:{name:'sales.csv',path_display:'/Reports/sales.csv',size:30,server_modified:'2026-12-02T00:00:00Z'},link:'https://uc.dl.dropboxusercontent.com/cd/0/get/fake'}:null,
  raw:async()=>csv('day,amount\n2026-12-01,10\n2026-12-02,12\n')});
 const r=await run('dropbox','files',{folder:'Reports/',recursive:true},x);
 assert.deepEqual(r.rows.map(f=>[f.kind,f.id,f.size]),[['folder','id:fake1',null],['file','id:fake2',12],['file','id:fake3',13]]);
 assert.deepEqual(x.calls.map(c=>c.url.split('/2/')[1]),['files/list_folder','files/list_folder/continue']);
 assert.deepEqual(x.calls[0].body,{path:'/Reports',recursive:true,limit:1000,include_deleted:false});assert.deepEqual(x.calls[1].body,{cursor:'c1'});
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer sl.fake-token'));
 const t=await run('dropbox','table',{path:'/Reports/sales.csv',count:1},x);
 assert.equal(t.rows.length,1);assert.deepEqual(Object.keys(t.rows[0]),['day','amount']);assert.equal(String(t.rows[0].amount),'10');
 const got=x.calls.at(-1);assert.equal(got.how,'raw');assert.equal(got.url,'https://uc.dl.dropboxusercontent.com/cd/0/get/fake');assert.deepEqual(got.o.headers,{});assert.equal(got.o.noCache,true);
 await assert.rejects(()=>run('dropbox','files',{},exitsOf({keyName:'DROPBOX_ACCESS_TOKEN',post:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('dropbox','files',{},exitsOf({key:'k',keyName:'DROPBOX_ACCESS_TOKEN',post:async()=>{throw refusal(401,'api.dropboxapi.com','expired_access_token');}})),/signs in again/);
 const big=exitsOf({key:'k',keyName:'DROPBOX_ACCESS_TOKEN',post:async()=>({metadata:{name:'big.csv',size:26*1024*1024},link:'https://x.dl.dropboxusercontent.com/f'})});
 await assert.rejects(()=>run('dropbox','table',{path:'/big.csv'},big),/larger than 25 MB/);assert.equal(big.calls.length,1);
});
test('google drive: files are listed by page token, the bin left out; a data file is read as it is and a Google Sheet as a workbook; other documents are refused',async()=>{
 const file=(i,mimeType='text/csv')=>({id:'fakefileid'+String(i).padStart(4,'0'),name:'f'+i,mimeType,size:'12',modifiedTime:'2026-12-01T00:00:00Z',createdTime:'2026-11-01T00:00:00Z',parents:['folderid0001'],owners:[{emailAddress:'owner@example.com'}],shared:false,webViewLink:'https://drive.google.com/file/d/x/view'});
 const x=exitsOf({key:'ya29.fake',keyName:'GOOGLE_DRIVE_ACCESS_TOKEN',
  json:async url=>{const u=new URL(url);if(u.pathname.endsWith('/files'))return u.searchParams.get('pageToken')?{files:[file(3)]}:{files:[file(1,'application/vnd.google-apps.folder'),file(2)],nextPageToken:'p2'};
   const id=u.pathname.split('/').pop();return id.endsWith('0009')?file(9,'application/vnd.google-apps.document'):id.endsWith('0008')?{...file(8,'application/vnd.google-apps.spreadsheet'),size:undefined}:file(2);},
  raw:async()=>csv('day,amount\n2026-12-01,10\n')});
 const r=await run('google_drive','files',{folder:'root',name:"it's"},x);
 assert.deepEqual(r.rows.map(f=>[f.kind,f.size,f.owner,f.folder_id]),[['folder',12,'owner@example.com','folderid0001'],['file',12,'owner@example.com','folderid0001'],['file',12,'owner@example.com','folderid0001']]);
 assert.equal(q(x.calls[0].url).get('q'),"trashed = false and 'root' in parents and name contains 'it\\'s'");assert.equal(q(x.calls[1].url).get('pageToken'),'p2');
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer ya29.fake'&&c.o.noCache===true));
 const t=await run('google_drive','table',{id:'fakefileid0002'},x);assert.deepEqual(Object.keys(t.rows[0]),['day','amount']);
 assert.equal(q(x.calls.at(-1).url).get('alt'),'media');assert.equal(x.calls.at(-1).o.headers.Authorization,'Bearer ya29.fake');
 await assert.rejects(()=>run('google_drive','table',{id:'fakefileid0009'},x),/has no rows to read/);
 await run('google_drive','table',{id:'fakefileid0008'},x).catch(()=>{});                 // the stand-in's bytes are not a workbook; where it asked is what is checked
 const ex=x.calls.at(-1);assert.ok(new URL(ex.url).pathname.endsWith('/fakefileid0008/export'));assert.equal(q(ex.url).get('mimeType'),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
 await assert.rejects(()=>run('google_drive','files',{},exitsOf({keyName:'GOOGLE_DRIVE_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('google_drive','table',{id:'fakefileid0002'},exitsOf({key:'k',keyName:'GOOGLE_DRIVE_ACCESS_TOKEN',json:async()=>{throw refusal(404,'www.googleapis.com','notFound');}})),/no file with that id/);
});

test('onedrive: signed in to at Microsoft; a folder is listed page by page only at Graph; a file is read from the address Graph gives, without the token',async()=>{
 const d=all.onedrive.describe;assert.deepEqual([d.per_user,d.key_name,d.sign_in.client_id,new URL(d.sign_in.authorize).host,d.sign_in.scopes],[true,'ONEDRIVE_ACCESS_TOKEN','ONEDRIVE_CLIENT_ID','login.microsoftonline.com',['Files.Read','offline_access']]);
 assert.deepEqual(d.sign_in.write_scopes,['Files.ReadWrite'],'leave to write is kept apart: asked for only where files may be sent there');
 const item=(i,more={})=>({id:'ITEM'+i,name:'f'+i+'.csv',size:12,lastModifiedDateTime:'2026-12-01T00:00:00Z',createdDateTime:'2026-11-01T00:00:00Z',file:{mimeType:'text/csv'},parentReference:{id:'ROOT1'},lastModifiedBy:{user:{displayName:'Ada'}},webUrl:'https://onedrive.live.com/x',...more});
 const x=exitsOf({key:'graph.fake',keyName:'ONEDRIVE_ACCESS_TOKEN',
  json:async url=>{const u=new URL(url);if(u.pathname.endsWith('/children'))return u.searchParams.get('$skiptoken')?{value:[item(3)],'@odata.nextLink':'https://elsewhere.example/steal'}:{value:[item(1,{file:undefined,folder:{childCount:4}}),item(2)],'@odata.nextLink':'https://graph.microsoft.com/v1.0/me/drive/root/children?$skiptoken=p2'};
   return u.pathname.endsWith('ITEM1')?item(1,{file:undefined,folder:{childCount:4}}):u.pathname.endsWith('ITEM9')?item(9):{...item(2),'@microsoft.graph.downloadUrl':'https://public.dm.files.1drv.com/fake'};},
  raw:async()=>csv('day,amount\n2026-12-01,10\n')});
 const r=await run('onedrive','files',{},x);assert.deepEqual(r.rows.map(f=>[f.id,f.kind,f.children,f.mime_type]),[['ITEM1','folder',4,null],['ITEM2','file',null,'text/csv'],['ITEM3','file',null,'text/csv']]);
 assert.equal(x.calls.length,2,'the page that points elsewhere is not followed');assert.ok(x.calls.every(c=>c.url.startsWith('https://graph.microsoft.com/v1.0/me/drive/root/children')&&c.o.headers.Authorization==='Bearer graph.fake'));
 const t=await run('onedrive','table',{id:'ITEM2'},x);assert.deepEqual(Object.keys(t.rows[0]),['day','amount']);const got=x.calls.at(-1);assert.deepEqual([got.how,got.url,got.o.headers],['raw','https://public.dm.files.1drv.com/fake',{}]);
 await assert.rejects(()=>run('onedrive','table',{id:'ITEM1'},x),/is a folder/);await assert.rejects(()=>run('onedrive','table',{id:'ITEM9'},x),/gave no address/);
 await assert.rejects(()=>run('onedrive','files',{},exitsOf({keyName:'ONEDRIVE_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('onedrive','files',{},exitsOf({key:'k',keyName:'ONEDRIVE_ACCESS_TOKEN',json:async()=>{throw refusal(401,'graph.microsoft.com','InvalidAuthenticationToken');}})),/signs in again/);
});

test('box: signed in to at Box asking to read only; a folder is listed by marker, words are found by offset, a file is read through Box\'s own address',async()=>{
 const d=all.box.describe;assert.deepEqual([d.per_user,d.key_name,d.sign_in.client_id,new URL(d.sign_in.authorize).host,new URL(d.sign_in.token).host,d.sign_in.scopes],[true,'BOX_ACCESS_TOKEN','BOX_CLIENT_ID','account.box.com','api.box.com',['root_readonly']]);
 assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='box')),[]);
 const item=(i,more={})=>({type:'file',id:String(100+i),name:'f'+i+'.csv',size:12,modified_at:'2026-12-01T00:00:00-08:00',created_at:'2026-11-01T00:00:00-08:00',parent:{id:'0',name:'All Files'},modified_by:{name:'Ada'},...more});
 const x=exitsOf({key:'box.fake',keyName:'BOX_ACCESS_TOKEN',
  json:async url=>{const u=new URL(url);
   if(u.pathname.endsWith('/items'))return u.searchParams.get('marker')?{entries:[item(3)]}:{entries:[item(1,{type:'folder',name:'Reports'}),item(2)],next_marker:'m2'};
   if(u.pathname.endsWith('/search'))return {entries:Number(u.searchParams.get('offset'))?[item(9)]:Array.from({length:200},(_,i)=>item(i))};
   return item(2);},
  raw:async()=>csv('day,amount\n2026-12-01,10\n')});
 const r=await run('box','files',{},x);assert.deepEqual(r.rows.map(f=>[f.id,f.kind,f.folder_id,f.modified_by,f.link]),[['101','folder','0','Ada','https://app.box.com/folder/101'],['102','file','0','Ada','https://app.box.com/file/102'],['103','file','0','Ada','https://app.box.com/file/103']]);
 assert.deepEqual(x.calls.map(c=>[new URL(c.url).pathname,q(c.url).get('usemarker'),q(c.url).get('marker'),c.o.headers.Authorization]),[['/2.0/folders/0/items','true',null,'Bearer box.fake'],['/2.0/folders/0/items','true','m2','Bearer box.fake']]);
 const before=x.calls.length,f=await run('box','find',{words:'budget 2026',kind:'file',count:201},x);assert.equal(f.rows.length,201);
 assert.deepEqual(x.calls.slice(before).map(c=>[q(c.url).get('query'),q(c.url).get('type'),q(c.url).get('limit'),q(c.url).get('offset')]),[['budget 2026','file','200','0'],['budget 2026','file','200','200']]);
 const t=await run('box','table',{id:'102'},x);assert.deepEqual(Object.keys(t.rows[0]),['day','amount']);const got=x.calls.at(-1);assert.deepEqual([got.how,got.url,got.o.headers.Authorization],['raw','https://api.box.com/2.0/files/102/content','Bearer box.fake']);
 await assert.rejects(()=>run('box','files',{folder:'../x'},x));
 await assert.rejects(()=>run('box','files',{},exitsOf({keyName:'BOX_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('box','files',{},exitsOf({key:'k',keyName:'BOX_ACCESS_TOKEN',json:async()=>{throw refusal(401,'api.box.com','');}})),/signs in again/);
});

test('google calendar: signed in to at Google asking to read only; calendars and events come in pages, events as single times in order from a moment with its offset',async()=>{
 const d=all.google_calendar.describe;assert.deepEqual([d.per_user,d.key_name,d.sign_in.client_id,new URL(d.sign_in.authorize).host,new URL(d.sign_in.token).host],[true,'GOOGLE_CALENDAR_ACCESS_TOKEN','GOOGLE_CALENDAR_CLIENT_ID','accounts.google.com','oauth2.googleapis.com']);
 assert.ok(d.sign_in.scopes.length===2&&d.sign_in.scopes.every(s=>s.endsWith('.readonly')));assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='google_calendar')),[]);
 const ev=(i,more={})=>({id:'e'+i,status:'confirmed',summary:'Review '+i,htmlLink:'https://www.google.com/calendar/event?eid=e'+i,created:'2026-12-01T10:00:00.000Z',updated:'2026-12-02T10:00:00.000Z',start:{dateTime:'2027-01-0'+i+'T09:00:00+01:00',timeZone:'Europe/Paris'},end:{dateTime:'2027-01-0'+i+'T10:00:00+01:00'},
  organizer:{email:'ada@example.org'},attendees:[{email:'ada@example.org',responseStatus:'accepted'},{email:'bo@example.org',responseStatus:'declined',self:true},{email:'room-1@resource.calendar.google.com',resource:true,responseStatus:'accepted'}],eventType:'default',...more});
 const x=exitsOf({key:'g.fake',keyName:'GOOGLE_CALENDAR_ACCESS_TOKEN',
  json:async url=>{const u=new URL(url);
   if(u.pathname.endsWith('/calendarList'))return u.searchParams.get('pageToken')?{items:[{id:'team@group.calendar.google.com',summary:'Team',summaryOverride:'My team',accessRole:'reader',timeZone:'Europe/Paris',hidden:true}]}:{items:[{id:'ada@example.org',summary:'Ada',primary:true,accessRole:'owner',selected:true,backgroundColor:'#0088aa'}],nextPageToken:'p2'};
   return u.searchParams.get('pageToken')?{items:[ev(3,{start:{date:'2027-01-03'},end:{date:'2027-01-04'},transparency:'transparent',recurringEventId:'series1',hangoutLink:'https://meet.google.com/abc',attendees:undefined})]}:{items:[ev(1),ev(2)],nextPageToken:'n2'};}});
 const c=await run('google_calendar','calendars',{},x);
 assert.deepEqual(c.rows.map(r=>[r.id,r.name,r.primary,r.access,r.selected,r.hidden,r.colour]),[['ada@example.org','Ada',true,'owner',true,false,'#0088aa'],['team@group.calendar.google.com','My team',false,'reader',false,true,null]]);
 assert.deepEqual(x.calls.map(k=>[new URL(k.url).pathname,q(k.url).get('maxResults'),q(k.url).get('pageToken'),k.o.headers.Authorization]),[['/calendar/v3/users/me/calendarList','250',null,'Bearer g.fake'],['/calendar/v3/users/me/calendarList','249','p2','Bearer g.fake']]);
 const before=x.calls.length,e=await run('google_calendar','events',{calendar:'team@group.calendar.google.com',from:'2027-01-01',to:'2027-02-01T00:00+01:00',words:'review'},x);
 const asked=x.calls.slice(before);assert.equal(new URL(asked[0].url).pathname,'/calendar/v3/calendars/team%40group.calendar.google.com/events');
 assert.deepEqual(['singleEvents','orderBy','timeMin','timeMax','q','maxResults'].map(k=>q(asked[0].url).get(k)),['true','startTime','2027-01-01T00:00:00Z','2027-02-01T00:00:00+01:00','review','250']);assert.equal(q(asked[1].url).get('pageToken'),'n2');
 assert.deepEqual(e.rows.map(r=>[r.id,r.start,r.end,r.all_day,r.busy,r.accepted,r.declined,r.my_answer,r.series_id,r.meeting]),[['e1','2027-01-01T09:00:00+01:00','2027-01-01T10:00:00+01:00',false,true,2,1,'declined',null,null],['e2','2027-01-02T09:00:00+01:00','2027-01-02T10:00:00+01:00',false,true,2,1,'declined',null,null],
  ['e3','2027-01-03','2027-01-04',true,false,0,0,null,'series1','https://meet.google.com/abc']]);
 assert.deepEqual(e.rows[0].attendees,['ada@example.org','bo@example.org']);assert.equal(e.rows[0].organizer,'ada@example.org');
 // with no calendar named it is the account's main one, and with no from it is from now on
 const n=x.calls.length;await run('google_calendar','events',{count:1},x);assert.equal(new URL(x.calls[n].url).pathname,'/calendar/v3/calendars/primary/events');assert.ok(Math.abs(Date.parse(q(x.calls[n].url).get('timeMin'))-Date.now())<60000);assert.equal(q(x.calls[n].url).get('timeMax'),null);
 await assert.rejects(()=>run('google_calendar','events',{from:'2027-02-01',to:'2027-01-01'},x),/from must be before to/);await assert.rejects(()=>run('google_calendar','events',{from:'next week'},x));
 await assert.rejects(()=>run('google_calendar','calendars',{},exitsOf({keyName:'GOOGLE_CALENDAR_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('google_calendar','events',{},exitsOf({key:'k',keyName:'GOOGLE_CALENDAR_ACCESS_TOKEN',json:async()=>{throw refusal(401,'www.googleapis.com','');}})),/signs in again/);
 await assert.rejects(()=>run('google_calendar','events',{calendar:'nobody'},exitsOf({key:'k',keyName:'GOOGLE_CALENDAR_ACCESS_TOKEN',json:async()=>{throw refusal(404,'www.googleapis.com','');}})),/no calendar with that id/);
});

test('outlook: signed in to at Microsoft with the narrowest permissions to read; pages are followed by the address given, only while it stays at Graph; times are given as UTC',async()=>{
 const d=all.outlook.describe;assert.deepEqual([d.per_user,d.key_name,d.sign_in.client_id,new URL(d.sign_in.authorize).host,d.sign_in.scopes],[true,'OUTLOOK_ACCESS_TOKEN','OUTLOOK_CLIENT_ID','login.microsoftonline.com',['Calendars.ReadBasic','Mail.ReadBasic','offline_access']]);
 assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='outlook')),[]);
 const ev=(i,more={})=>({id:'ev'+i,subject:'Sync '+i,start:{dateTime:'2027-01-0'+i+'T09:00:00.0000000',timeZone:'UTC'},end:{dateTime:'2027-01-0'+i+'T09:30:00.0000000',timeZone:'UTC'},isAllDay:false,isCancelled:false,location:{displayName:'Room 2'},organizer:{emailAddress:{name:'Ada',address:'ada@example.org'}},
  attendees:[{type:'required',emailAddress:{address:'bo@example.org'},status:{response:'accepted'}},{type:'optional',emailAddress:{address:'cy@example.org'},status:{response:'declined'}},{type:'resource',emailAddress:{address:'room2@example.org'},status:{response:'accepted'}}],
  showAs:'busy',type:'occurrence',seriesMasterId:'s1',onlineMeeting:{joinUrl:'https://teams.microsoft.com/l/meetup-join/x'},webLink:'https://outlook.office365.com/calendar/item/ev'+i,categories:['Team'],importance:'normal',...more});
 const msg=i=>({id:'m'+i,subject:'Hello '+i,from:{emailAddress:{name:'Ada',address:'ada@example.org'}},toRecipients:[{emailAddress:{address:'bo@example.org'}}],ccRecipients:[],receivedDateTime:'2027-01-0'+i+'T08:00:00Z',sentDateTime:'2027-01-0'+i+'T07:59:00Z',isRead:i>1,isDraft:false,hasAttachments:true,importance:'high',conversationId:'c1',parentFolderId:'f1',categories:[],webLink:'https://outlook.office365.com/owa/?ItemID=m'+i});
 const x=exitsOf({key:'ms.fake',keyName:'OUTLOOK_ACCESS_TOKEN',
  json:async url=>{const u=new URL(url);
   if(u.pathname.endsWith('/calendars'))return {value:[{id:'AAMk-1=',name:'Calendar',isDefaultCalendar:true,canEdit:true,owner:{name:'Ada',address:'ada@example.org'},hexColor:''}]};
   if(u.pathname.endsWith('/calendarView'))return u.searchParams.get('$skip')?{value:[ev(1)],'@odata.nextLink':'https://elsewhere.example.com/steal'}:{value:[ev(3),ev(2,{isAllDay:true,attendees:undefined,onlineMeeting:null})],'@odata.nextLink':'https://graph.microsoft.com/v1.0/me/calendarView?$skip=2'};
   return u.searchParams.get('$skip')?{value:[msg(1)]}:{value:[msg(3),msg(2)],'@odata.nextLink':'https://graph.microsoft.com/v1.0/me/messages?$skip=2'};}});
 assert.deepEqual((await run('outlook','calendars',{},x)).rows,[{id:'AAMk-1=',name:'Calendar',default:true,can_edit:true,shared_with_me:false,owner:'ada@example.org',colour:null}]);
 let n=x.calls.length;const e=await run('outlook','events',{from:'2027-01-01',to:'2027-01-08'},x);
 assert.deepEqual([new URL(x.calls[n].url).pathname,q(x.calls[n].url).get('startDateTime'),q(x.calls[n].url).get('endDateTime'),q(x.calls[n].url).get('$top'),x.calls[n].o.headers.Authorization],['/v1.0/me/calendarView','2027-01-01T00:00:00Z','2027-01-08T00:00:00Z','250','Bearer ms.fake']);
 // the second page is the address Graph gave; the third, which points elsewhere, is not followed — the token goes nowhere else
 assert.deepEqual(x.calls.slice(n).map(k=>k.url.split('?')[0]),['https://graph.microsoft.com/v1.0/me/calendarView','https://graph.microsoft.com/v1.0/me/calendarView']);
 assert.deepEqual(e.rows.map(r=>[r.id,r.start,r.end,r.all_day,r.accepted,r.declined,r.meeting]),[['ev1','2027-01-01T09:00:00Z','2027-01-01T09:30:00Z',false,1,1,'https://teams.microsoft.com/l/meetup-join/x'],['ev2','2027-01-02T09:00:00Z','2027-01-02T09:30:00Z',true,0,0,null],['ev3','2027-01-03T09:00:00Z','2027-01-03T09:30:00Z',false,1,1,'https://teams.microsoft.com/l/meetup-join/x']]);
 assert.deepEqual([e.rows[0].attendees,e.rows[0].organizer,e.rows[0].place,e.rows[0].series_id,e.rows[0].categories],[['bo@example.org','cy@example.org'],'ada@example.org','Room 2','s1',['Team']]);
 n=x.calls.length;await run('outlook','events',{calendar:'AAMk-1='},x);const u=new URL(x.calls[n].url);assert.equal(u.pathname,'/v1.0/me/calendars/AAMk-1%3D/calendarView');
 assert.ok(Math.abs(Date.parse(u.searchParams.get('endDateTime'))-Date.parse(u.searchParams.get('startDateTime'))-30*86400000)<1000);
 n=x.calls.length;const m=await run('outlook','messages',{since:'2027-01-01',count:3},x);
 assert.deepEqual([q(x.calls[n].url).get('$top'),q(x.calls[n].url).get('$orderby'),q(x.calls[n].url).get('$filter')],['3','receivedDateTime desc','receivedDateTime ge 2027-01-01T00:00:00.000Z']);assert.ok(!/body/i.test(q(x.calls[n].url).get('$select')));
 assert.deepEqual(m.rows.map(r=>[r.id,r.from,r.to,r.read,r.attachments,r.importance]),[['m3','ada@example.org',['bo@example.org'],true,true,'high'],['m2','ada@example.org',['bo@example.org'],true,true,'high'],['m1','ada@example.org',['bo@example.org'],false,true,'high']]);
 await assert.rejects(()=>run('outlook','events',{from:'2027-02-01',to:'2027-01-01'},x),/from must be before to/);await assert.rejects(()=>run('outlook','events',{calendar:'../users/other'},x));
 await assert.rejects(()=>run('outlook','messages',{},exitsOf({keyName:'OUTLOOK_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('outlook','messages',{},exitsOf({key:'k',keyName:'OUTLOOK_ACCESS_TOKEN',json:async()=>{throw refusal(401,'graph.microsoft.com','');}})),/signs in again/);
});

test('gmail: signed in to asking for labels and headers only; ids come in pages, each message is read as metadata, and no search is ever sent',async()=>{
 const d=all.gmail.describe;assert.deepEqual([d.per_user,d.key_name,d.sign_in.client_id,d.sign_in.scopes],[true,'GMAIL_ACCESS_TOKEN','GMAIL_CLIENT_ID',['https://www.googleapis.com/auth/gmail.metadata']]);assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='gmail')),[]);
 const x=exitsOf({key:'gm.fake',keyName:'GMAIL_ACCESS_TOKEN',
  json:async url=>{const u=new URL(url),id=u.pathname.split('/').pop();
   if(u.pathname.endsWith('/labels'))return {labels:[{id:'INBOX',name:'INBOX',type:'system'},{id:'Label_7',name:'Clients',type:'user'}]};
   if(u.pathname.endsWith('/messages'))return u.searchParams.get('pageToken')?{messages:[{id:'m3',threadId:'t2'}]}:{messages:[{id:'m1',threadId:'t1'},{id:'m2',threadId:'t1'}],nextPageToken:'p2',resultSizeEstimate:3};
   return {id,threadId:id==='m3'?'t2':'t1',labelIds:id==='m1'?['INBOX','UNREAD']:['INBOX'],sizeEstimate:2048,...(id==='m2'?{}:{internalDate:'1798790400000'}),
    payload:{headers:[{name:'From',value:'"Ada Lovelace" <Ada@Example.org>'},{name:'To',value:'bo@example.org, Cy <cy@example.org>'},{name:'Subject',value:'Hello '+id},{name:'Date',value:'Fri, 01 Jan 2027 10:00:00 +0100'}]}};}});
 assert.deepEqual((await run('gmail','labels',{},x)).rows,[{id:'INBOX',name:'INBOX',kind:'system'},{id:'Label_7',name:'Clients',kind:'user'}]);
 const n=x.calls.length,m=await run('gmail','messages',{label:'INBOX',count:3},x),asked=x.calls.slice(n);
 assert.deepEqual(asked.slice(0,2).map(k=>[new URL(k.url).pathname,q(k.url).get('labelIds'),q(k.url).get('maxResults'),q(k.url).get('pageToken'),k.o.headers.Authorization]),[['/gmail/v1/users/me/messages','INBOX','3',null,'Bearer gm.fake'],['/gmail/v1/users/me/messages','INBOX','1','p2','Bearer gm.fake']]);
 assert.equal(asked.length,5);assert.ok(asked.every(k=>q(k.url).get('q')===null));assert.deepEqual([q(asked[2].url).get('format'),q(asked[2].url).getAll('metadataHeaders')],['metadata',['From','To','Cc','Subject','Date']]);
 // m1 and m3 carry Gmail's own time (1798790400000 ms = 2027-01-01T08:00:00Z); m2 does not, so its Date header is read: 10:00 at +01:00 = 09:00Z
 assert.deepEqual(m.rows.map(r=>[r.id,r.thread_id,r.subject,r.from,r.from_name,r.to,r.date,r.unread,r.size]),[['m1','t1','Hello m1','ada@example.org','Ada Lovelace',['bo@example.org','cy@example.org'],'2027-01-01T08:00:00.000Z',true,2048],
  ['m2','t1','Hello m2','ada@example.org','Ada Lovelace',['bo@example.org','cy@example.org'],'2027-01-01T09:00:00.000Z',false,2048],['m3','t2','Hello m3','ada@example.org','Ada Lovelace',['bo@example.org','cy@example.org'],'2027-01-01T08:00:00.000Z',false,2048]]);
 await assert.rejects(()=>run('gmail','messages',{count:251},x));await assert.rejects(()=>run('gmail','messages',{label:'in:inbox secret'},x));
 await assert.rejects(()=>run('gmail','labels',{},exitsOf({keyName:'GMAIL_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('gmail','labels',{},exitsOf({key:'k',keyName:'GMAIL_ACCESS_TOKEN',json:async()=>{throw refusal(401,'gmail.googleapis.com','');}})),/signs in again/);
});

test('docusign: the client goes in a header at sign-in; the account and its address are asked first, and the token goes only to an address of Docusign\'s own',async()=>{
 const d=all.docusign.describe;assert.deepEqual([d.per_user,d.key_name,d.sign_in.client_id,d.sign_in.secret_in,new URL(d.sign_in.token).host,d.sign_in.scopes],[true,'DOCUSIGN_ACCESS_TOKEN','DOCUSIGN_CLIENT_ID','header','account.docusign.com',['signature','extended']]);
 assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='docusign')),[]);
 const env=(i,more={})=>({envelopeId:'e'+i,status:'completed',emailSubject:'Lease '+i,sender:{userName:'Ada',email:'ada@example.org'},createdDateTime:'2027-01-01T08:00:00.0000000Z',sentDateTime:'2027-01-01T09:00:00.0000000Z',completedDateTime:'2027-01-02T21:00:00.0000000Z',statusChangedDateTime:'2027-01-02T21:00:00.0000000Z',...more});
 const make=base=>exitsOf({key:'ds.fake',keyName:'DOCUSIGN_ACCESS_TOKEN',json:async url=>{const u=new URL(url);
  if(u.pathname==='/oauth/userinfo')return {sub:'u1',accounts:[{account_id:'other',is_default:false,base_uri:'https://eu.docusign.net'},{account_id:'acc-1',is_default:true,account_name:'Acme',base_uri:base}]};
  return u.searchParams.get('start_position')==='0'?{envelopes:[env(1),env(2,{status:'sent',completedDateTime:undefined})],nextUri:'/accounts/acc-1/envelopes?start_position=2'}:{envelopes:[env(3,{status:'voided',voidedReason:'wrong address',completedDateTime:undefined})]};}});
 const x=make('https://na3.docusign.net'),r=await run('docusign','envelopes',{since:'2027-01-01',status:'sent,completed',words:'lease'},x);
 assert.deepEqual(x.calls.map(k=>new URL(k.url).origin+new URL(k.url).pathname),['https://account.docusign.com/oauth/userinfo','https://na3.docusign.net/restapi/v2.1/accounts/acc-1/envelopes','https://na3.docusign.net/restapi/v2.1/accounts/acc-1/envelopes']);
 assert.deepEqual(['from_date','count','start_position','order_by','order','status','search_text'].map(k=>q(x.calls[1].url).get(k)),['2027-01-01T00:00:00Z','1000','0','status_changed','desc','sent,completed','lease']);assert.equal(q(x.calls[2].url).get('start_position'),'2');
 // e1: sent 1 Jan 09:00, completed 2 Jan 21:00 → 36 hours = 1.5 days
 assert.deepEqual(r.rows.map(e=>[e.id,e.status,e.sender,e.days_to_complete,e.voided_reason]),[['e1','completed','ada@example.org',1.5,null],['e2','sent','ada@example.org',null,null],['e3','voided','ada@example.org',null,'wrong address']]);
 const bad=make('https://docusign.net.example.com');await assert.rejects(()=>run('docusign','envelopes',{},bad),/not its own/);assert.equal(bad.calls.length,1);
 const plain=make('http://na3.docusign.net');await assert.rejects(()=>run('docusign','envelopes',{},plain),/not its own/);
 const n=x.calls.length;await run('docusign','envelopes',{count:1},x);assert.ok(Math.abs(Date.parse(q(x.calls[n+1].url).get('from_date'))-(Date.now()-30*86400000))<60000);
 await assert.rejects(()=>run('docusign','envelopes',{status:'anything'},x));
 await assert.rejects(()=>run('docusign','envelopes',{},exitsOf({keyName:'DOCUSIGN_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('docusign','envelopes',{},exitsOf({key:'k',keyName:'DOCUSIGN_ACCESS_TOKEN',json:async()=>{throw refusal(401,'account.docusign.com','');}})),/signs in again/);
});

test('zoho crm: one source for each data centre, each with its own two addresses; records are asked with the fields named and paged by the token the answer gives',async()=>{
 const hosts=id=>{const d=all[id].describe;return [new URL(d.sign_in.authorize).host,new URL(d.sign_in.token).host,d.sign_in.client_id,d.key_name];};
 assert.deepEqual([hosts('zoho_crm'),hosts('zoho_crm_eu'),hosts('zoho_crm_cn')],[['accounts.zoho.com','accounts.zoho.com','ZOHO_CRM_CLIENT_ID','ZOHO_CRM_ACCESS_TOKEN'],['accounts.zoho.eu','accounts.zoho.eu','ZOHO_CRM_EU_CLIENT_ID','ZOHO_CRM_ACCESS_TOKEN'],['accounts.zoho.com.cn','accounts.zoho.com.cn','ZOHO_CRM_CN_CLIENT_ID','ZOHO_CRM_ACCESS_TOKEN']]);
 for(const id of ['zoho_crm','zoho_crm_eu','zoho_crm_cn'])assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id===id)),[]);
 const rec=i=>({id:'50000'+i,Deal_Name:'Deal '+i,Amount:100*i,Owner:{name:'Ada',id:'u1',email:'ada@example.org'},Account_Name:i===2?null:{name:'Acme',id:'a1'},Tag:[{name:'hot'}],$editable:true});
 const x=exitsOf({key:'zo.fake',keyName:'ZOHO_CRM_ACCESS_TOKEN',json:async url=>{const u=new URL(url);
  if(u.pathname.endsWith('/settings/modules'))return {modules:[{api_name:'Deals',module_name:'Deals',plural_label:'Deals',singular_label:'Deal',generated_type:'default',api_supported:true,visible:true},{api_name:'Events',module_name:'Meetings',plural_label:'Meetings',singular_label:'Meeting',generated_type:'default',api_supported:true,visible:true}]};
  if(u.pathname.endsWith('/settings/fields'))return {fields:[{api_name:'Deal_Name',field_label:'Nom',display_label:'Deal Name',data_type:'text',custom_field:false,read_only:false,length:120},{api_name:'Owner',display_label:'Deal Owner',data_type:'ownerlookup',read_only:false}]};
  return u.searchParams.get('page_token')?{data:[rec(3)],info:{more_records:false}}:{data:[rec(1),rec(2)],info:{more_records:true,next_page_token:'tok2',per_page:200}};}});
 assert.deepEqual((await run('zoho_crm_eu','modules',{},x)).rows.map(m=>[m.module,m.name,m.one,m.readable]),[['Deals','Deals','Deal',true],['Events','Meetings','Meeting',true]]);
 assert.deepEqual([new URL(x.calls[0].url).origin+new URL(x.calls[0].url).pathname,x.calls[0].o.headers.Authorization],['https://www.zohoapis.eu/crm/v8/settings/modules','Zoho-oauthtoken zo.fake']);
 assert.deepEqual((await run('zoho_crm','fields',{module:'Deals'},x)).rows,[{field:'Deal_Name',label:'Deal Name',type:'text',custom:false,read_only:false,length:120},{field:'Owner',label:'Deal Owner',type:'ownerlookup',custom:false,read_only:false,length:null}]);
 const n=x.calls.length,r=await run('zoho_crm','records',{module:'Deals',fields:'Deal_Name, Amount,Owner,Account_Name,Tag',count:3},x);
 assert.deepEqual(x.calls.slice(n).map(k=>[new URL(k.url).origin+new URL(k.url).pathname,q(k.url).get('fields'),q(k.url).get('per_page'),q(k.url).get('sort_by'),q(k.url).get('page_token')]),
  [['https://www.zohoapis.com/crm/v8/Deals','Deal_Name,Amount,Owner,Account_Name,Tag','3','Modified_Time',null],['https://www.zohoapis.com/crm/v8/Deals','Deal_Name,Amount,Owner,Account_Name,Tag','1',null,'tok2']]);
 assert.deepEqual(r.rows[0],{id:'500001',Deal_Name:'Deal 1',Amount:100,Owner:'Ada',Owner_id:'u1',Account_Name:'Acme',Account_Name_id:'a1',Tag:[{name:'hot'}]});assert.deepEqual([r.rows.length,r.rows[1].Account_Name],[3,null]);
 await assert.rejects(()=>run('zoho_crm','records',{module:'Deals/../users',fields:'id'},x));await assert.rejects(()=>run('zoho_crm','records',{module:'Deals',fields:'a b'},x));await assert.rejects(()=>run('zoho_crm','records',{module:'Deals'},x));
 assert.deepEqual((await run('zoho_crm','records',{module:'Leads',fields:'Email'},exitsOf({key:'k',keyName:'ZOHO_CRM_ACCESS_TOKEN',json:async()=>{throw new SyntaxError('Unexpected end of JSON input');}}))).rows,[]);
 await assert.rejects(()=>run('zoho_crm','modules',{},exitsOf({keyName:'ZOHO_CRM_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('zoho_crm','modules',{},exitsOf({key:'k',keyName:'ZOHO_CRM_ACCESS_TOKEN',json:async()=>{throw refusal(401,'www.zohoapis.com','');}})),/signs in again/);
});

test('gusto: the sign-in goes as a JSON object; the token says which company it is for, and employees and payrolls are read page by page under one version of the API',async()=>{
 const d=all.gusto.describe;assert.deepEqual([d.per_user,d.key_name,d.sign_in.client_id,d.sign_in.secret_in,new URL(d.sign_in.token).host,d.sign_in.scopes],[true,'GUSTO_ACCESS_TOKEN','GUSTO_CLIENT_ID','json','api.gusto.com',undefined]);
 assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='gusto')),[]);
 const emp=i=>({uuid:'e'+i,first_name:'Ann'+i,last_name:'Lee',work_email:'ann'+i+'@acme.example',department:'Ops',terminated:i===2,onboarded:true,current_employment_status:'full_time',jobs:[{title:'Temp',primary:false,hire_date:'2020-01-01'},{title:'Planner',primary:true,hire_date:'2024-03-01',rate:'68000.00',payment_unit:'Year'}]});
 const make=kind=>exitsOf({key:'gu.fake',keyName:'GUSTO_ACCESS_TOKEN',json:async url=>{const u=new URL(url);
  if(u.pathname==='/v1/token_info')return {scope:'employees:read payrolls:read',resource:{type:kind,uuid:'c0mpany-uuid-1'},resource_owner:{type:'CompanyAdmin',uuid:'a1'}};
  if(u.pathname.endsWith('/employees'))return u.searchParams.get('page')==='1'?Array.from({length:25},(_,i)=>emp(i)):[emp(99)];
  return [{uuid:'p1',pay_period:{start_date:'2026-12-01',end_date:'2026-12-15'},check_date:'2026-12-20',processed:true,processed_date:'2026-12-18',off_cycle:false,totals:{gross_pay:'12000.50',net_pay:'9100.25',employer_taxes:'918.04',employee_taxes:'2100.00'}},{uuid:'p2',pay_period:{start_date:'2026-12-16',end_date:'2026-12-31'},check_date:'2027-01-05',processed:true}];}});
 const x=make('Company'),e=await run('gusto','employees',{left:false},x);assert.equal(e.rows.length,26);
 assert.deepEqual(x.calls.map(k=>[new URL(k.url).pathname,q(k.url).get('page'),q(k.url).get('per'),q(k.url).get('terminated'),k.o.headers['X-Gusto-API-Version'],k.o.headers.Authorization]),
  [['/v1/token_info',null,null,null,'2026-12-01','Bearer gu.fake'],['/v1/companies/c0mpany-uuid-1/employees','1','25','false','2026-12-01','Bearer gu.fake'],['/v1/companies/c0mpany-uuid-1/employees','2','25','false','2026-12-01','Bearer gu.fake']]);
 assert.deepEqual(e.rows[2],{id:'e2',first_name:'Ann2',last_name:'Lee',work_email:'ann2@acme.example',email:null,department:'Ops',title:'Planner',hired:'2024-03-01',rate:68000,per:'Year',status:'full_time',left:true,onboarded:true});
 const n=x.calls.length,p=await run('gusto','payrolls',{from:'2026-12-01',to:'2026-12-31'},x);assert.deepEqual([q(x.calls[n+1].url).get('start_date'),q(x.calls[n+1].url).get('end_date'),q(x.calls[n+1].url).get('per')],['2026-12-01','2026-12-31','100']);
 assert.deepEqual(p.rows.map(r=>[r.id,r.period_start,r.period_end,r.check_date,r.gross_pay,r.net_pay,r.employer_taxes]),[['p1','2026-12-01','2026-12-15','2026-12-20',12000.5,9100.25,918.04],['p2','2026-12-16','2026-12-31','2027-01-05',null,null,null]]);
 await assert.rejects(()=>run('gusto','payrolls',{from:'2025-01-01',to:'2026-12-31'},x),/at most a year apart/);await assert.rejects(()=>run('gusto','payrolls',{from:'2026-12-31',to:'2026-01-01'},x),/must not be after/);
 await assert.rejects(()=>run('gusto','employees',{},make('Employee')),/not for a company/);
 await assert.rejects(()=>run('gusto','employees',{},exitsOf({keyName:'GUSTO_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('gusto','employees',{},exitsOf({key:'k',keyName:'GUSTO_ACCESS_TOKEN',json:async()=>{throw refusal(401,'api.gusto.com','');}})),/signs in again/);
});

test('zoom: signed in to asking only to list meetings and recordings; pages follow the token given; recordings are asked a month at most',async()=>{
 const d=all.zoom.describe;assert.deepEqual([d.per_user,d.key_name,d.sign_in.client_id,d.sign_in.secret_in,new URL(d.sign_in.token).host,d.sign_in.scopes],[true,'ZOOM_ACCESS_TOKEN','ZOOM_CLIENT_ID','header','zoom.us',['meeting:read:list_meetings','cloud_recording:read:list_user_recordings']]);
 assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='zoom')),[]);
 const x=exitsOf({key:'zm.fake',keyName:'ZOOM_ACCESS_TOKEN',json:async url=>{const u=new URL(url);
  if(u.pathname.endsWith('/meetings'))return u.searchParams.get('next_page_token')?{meetings:[{id:93,uuid:'u3',topic:'Retro',type:3}],next_page_token:''}:{page_size:30,next_page_token:'n2',meetings:[{id:91,uuid:'u1',topic:'Weekly',type:8,start_time:'2027-01-04T15:00:00Z',duration:45,timezone:'Europe/Paris',agenda:'',host_id:'h1',join_url:'https://zoom.us/j/91',created_at:'2026-12-01T10:00:00Z'},{id:92,uuid:'u2',topic:'Demo',type:2,start_time:'2027-01-05T09:00:00Z',duration:30}]};
  return {from:u.searchParams.get('from'),to:u.searchParams.get('to'),meetings:[{id:91,uuid:'u1',topic:'Weekly',start_time:'2026-12-07T15:00:00Z',duration:44,total_size:1048576,recording_count:3,share_url:'https://zoom.us/rec/share/x',host_id:'h1',recording_files:[{file_type:'MP4'},{file_type:'M4A'},{file_type:'MP4'}]}]};}});
 const m=await run('zoom','meetings',{which:'upcoming'},x);
 assert.deepEqual(x.calls.map(k=>[new URL(k.url).origin+new URL(k.url).pathname,q(k.url).get('type'),q(k.url).get('page_size'),q(k.url).get('next_page_token'),k.o.headers.Authorization]),[['https://api.zoom.us/v2/users/me/meetings','upcoming','30',null,'Bearer zm.fake'],['https://api.zoom.us/v2/users/me/meetings','upcoming','30','n2','Bearer zm.fake']]);
 assert.deepEqual(m.rows.map(r=>[r.id,r.topic,r.kind,r.start,r.minutes,r.agenda]),[[91,'Weekly','recurring (fixed time)','2027-01-04T15:00:00Z',45,null],[92,'Demo','scheduled','2027-01-05T09:00:00Z',30,null],[93,'Retro','recurring (no fixed time)',null,null,null]]);
 const n=x.calls.length,r=await run('zoom','recordings',{from:'2026-12-01',to:'2026-12-31'},x);assert.deepEqual([q(x.calls[n].url).get('from'),q(x.calls[n].url).get('to')],['2026-12-01','2026-12-31']);
 assert.deepEqual(r.rows,[{id:91,uuid:'u1',topic:'Weekly',start:'2026-12-07T15:00:00Z',minutes:44,size:1048576,files:3,kinds:['MP4','M4A'],host_id:'h1',link:'https://zoom.us/rec/share/x'}]);
 const k=x.calls.length;await run('zoom','recordings',{to:'2026-12-31'},x);assert.equal(q(x.calls[k].url).get('from'),'2026-12-01');
 await assert.rejects(()=>run('zoom','recordings',{from:'2026-10-01',to:'2026-12-31'},x),/a month of recordings at a time/);await assert.rejects(()=>run('zoom','meetings',{which:'all'},x));
 await assert.rejects(()=>run('zoom','meetings',{},exitsOf({keyName:'ZOOM_ACCESS_TOKEN',json:async()=>({})})),/through a connection/);
 await assert.rejects(()=>run('zoom','meetings',{},exitsOf({key:'k',keyName:'ZOOM_ACCESS_TOKEN',json:async()=>{throw refusal(401,'api.zoom.us','');}})),/signs in again/);
});
