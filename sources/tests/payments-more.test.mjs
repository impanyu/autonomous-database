import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Paddle and Mollie, asked per user: a seller's own transactions, subscriptions, customers, products, payments and
// refunds as plain rows. No account is ever asked here: each operation runs against a stand-in for what the platform
// hands a source's code, answering in the shapes the publishers document, second page included. All keys and ids
// below are made up. The two are loaded by themselves: they need not be in the library's lists for this to run.
const {at}=scratch('payments-more-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const {paddle}=await at('sources/providers/paddle'),{paddleSpec}=await at('sources/specs/paddle'),{mollie}=await at('sources/providers/mollie'),{mollieSpec}=await at('sources/specs/mollie');
const exitsOf=({key,keyName,settings={},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},post:no('post'),raw:no('raw'),text:no('text'),download:no('download')}};};
// As the library runs a source: the operation's own check of the parameters, then its code with what the platform hands it.
const run=async(provider,operation,params,exits)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return tool.run(parseToolArgs(provider.id,tool,params),{http:{json:exits.http.json,text:exits.http.text,raw:exits.http.raw},env:exits.env,settings:exits.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const where=url=>new URL(url).origin+new URL(url).pathname;
// Every field an operation returns is described, and every field described is returned; the code and the description name the same operations and parameters.
const described=(provider,spec,operation,rows)=>{assert.ok(rows.length,operation+' returned rows');const fields=spec.operations[operation].returns.fields.map(f=>f.name);assert.equal(new Set(fields).size,fields.length,operation+': a field is described twice');
 for(const r of rows)assert.deepEqual(Object.keys(r).sort(),[...fields].sort(),operation+': the fields returned are the fields described');};
const sameShape=(provider,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(spec.id,provider.id);assert.equal(spec.access.perUser,true);assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools)assert.deepEqual(Object.keys(t.args).sort(),Object.keys(spec.operations[t.name].params).sort(),t.name+': the parameters taken are the parameters described');
 for(const [name,o] of Object.entries(spec.operations))for(const e of o.examples)parseToolArgs(provider.id,provider.tools.find(t=>t.name===name),e.args);
 parseToolArgs(provider.id,provider.tools.find(t=>t.name===spec.check.operation),spec.check.args);};

test('paddle: the key goes as Bearer to the live or the sandbox host; transactions, subscriptions, customers and products come as plain rows with money in whole units; pages follow the cursor in next while has_more',async()=>{
 sameShape(paddle,paddleSpec);
 const KEY='pdl_live_apikey_madeup0123456789_abcdefghijkl_xyz',L='https://api.paddle.com/';const pa=o=>exitsOf({key:KEY,keyName:'PADDLE_API_KEY',...o});
 const page=(data,next,more)=>({data,meta:{request_id:'r',pagination:{per_page:30,next:next||L+'x?after=end',has_more:!!more,estimated_total:data.length}}});
 const txn=(id,more)=>({id,status:'completed',customer_id:'ctm_01a',subscription_id:'sub_01a',currency_code:'USD',origin:'subscription_recurring',collection_mode:'automatic',invoice_number:'325-10566',billed_at:'2026-11-02T10:00:01.123456Z',created_at:'2026-11-02T10:00:00.5Z',updated_at:'2026-11-02T10:01:00Z',
  customer:{id:'ctm_01a',name:'Ann Lee',email:'ann@acme.example',status:'active'},details:{totals:{subtotal:'15000',discount:'1500',tax:'1350',total:'14850',credit:'850',credit_to_balance:'0',balance:'0',grand_total:'14000',fee:'745',earnings:'12755',currency_code:'USD'},payout_totals:{subtotal:'13800',tax:'1242',total:'13662',fee:'685',earnings:'11735',currency_code:'EUR',exchange_rate:'0.92'}},
  payments:[{payment_attempt_id:'p2',amount:'14000',status:'captured',method_details:{type:'card',card:{type:'visa',last4:'3184',expiry_month:1,expiry_year:2028}},created_at:'2026-11-02T10:00:01Z'},{payment_attempt_id:'p1',status:'error',method_details:{type:'paypal'}}],...more});
 // transactions: two pages; the second is asked for with the cursor of next, not with the address next gives
 let x=pa({json:async url=>q(url).get('after')?page([txn('txn_03',{status:'draft',subscription_id:null,invoice_number:null,billed_at:null,customer:undefined,currency_code:'JPY',details:{totals:{subtotal:'5000',discount:'0',tax:'500',total:'5500',credit:'0',grand_total:'5500',fee:null,earnings:null,currency_code:'JPY'}},payments:[]})],null,false)
  :page([txn('txn_01',{}),txn('txn_02',{details:{totals:{subtotal:'1000',tax:'0',total:'1000',currency_code:'KWD'}}})],'https://elsewhere.example/transactions?after=txn_cursor&per_page=30',true)});
 let r=await run(paddle,'transactions',{since:'2026-11-01',until:'2026-11-30',status:'completed',customer:'ctm_01a',subscription:'sub_01a',origin:'subscription_recurring'},x);
 assert.equal(x.calls.length,2);assert.ok(x.calls.every(c=>where(c.url)===L+'transactions'&&c.o.headers.Authorization==='Bearer '+KEY&&c.o.headers['Paddle-Version']==='1'&&c.o.noCache===true&&!c.url.includes('apikey')));
 assert.deepEqual([...q(x.calls[0].url)].sort().map(e=>e.join('=')),['created_at[GTE]=2026-11-01T00:00:00Z','created_at[LTE]=2026-11-30T23:59:59Z','customer_id=ctm_01a','include=customer','origin=subscription_recurring','per_page=30','status=completed','subscription_id=sub_01a']);
 assert.equal(q(x.calls[1].url).get('after'),'txn_cursor');
 described(paddle,paddleSpec,'transactions',r.rows);
 assert.deepEqual(r.rows[0],{id:'txn_01',status:'completed',origin:'subscription_recurring',collection_mode:'automatic',customer_id:'ctm_01a',customer:'Ann Lee',customer_email:'ann@acme.example',subscription_id:'sub_01a',invoice_number:'325-10566',amount:140,subtotal:150,discount:15,tax:13.5,total:148.5,credit:8.5,fee:7.45,earnings:127.55,currency:'USD',
  payout_earnings:117.35,payout_currency:'EUR',paid_by:'card',card_last4:'3184',created_at:'2026-11-02T10:00:00.500Z',billed_at:'2026-11-02T10:00:01.123Z',updated_at:'2026-11-02T10:01:00.000Z'});
 // a currency of three decimals and one of none; what is absent is null
 assert.deepEqual([r.rows[1].amount,r.rows[1].total,r.rows[1].currency,r.rows[1].fee,r.rows[1].payout_earnings],[1,1,'KWD',null,null]);
 assert.deepEqual([r.rows[2].amount,r.rows[2].tax,r.rows[2].currency,r.rows[2].fee,r.rows[2].earnings,r.rows[2].customer,r.rows[2].subscription_id,r.rows[2].billed_at,r.rows[2].paid_by,r.rows[2].card_last4],[5500,500,'JPY',null,null,null,null,null,null,null]);
 // count: no more is asked for than is wanted, 30 at a time at most
 x=pa({json:async()=>page([txn('txn_01',{}),txn('txn_02',{})],null,true)});r=await run(paddle,'transactions',{count:'2'},x);assert.equal(r.rows.length,2);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('per_page'),'2');
 // with no cursor in next, the id of the last row is the cursor; the last page has a next too and is not gone past
 x=pa({json:async(url,o,n)=>n===1?{data:[txn('txn_01',{})],meta:{pagination:{has_more:true}}}:page([txn('txn_02',{})],L+'transactions?after=txn_02',false)});r=await run(paddle,'transactions',{},x);assert.equal(x.calls.length,2);assert.equal(q(x.calls[1].url).get('after'),'txn_01');assert.equal(r.rows.length,2);

 // subscriptions: newest first with no date filter — read down to since; the customers are named by a second question
 const sub=(id,created,more)=>({id,status:'active',customer_id:'ctm_01a',address_id:'add_1',currency_code:'USD',created_at:created,updated_at:created,started_at:created,first_billed_at:created,next_billed_at:'2027-01-05T00:00:00Z',paused_at:null,canceled_at:null,collection_mode:'automatic',billing_cycle:{interval:'year',frequency:1},current_billing_period:{starts_at:'2026-01-05T00:00:00Z',ends_at:'2027-01-05T00:00:00Z'},scheduled_change:null,
  items:[{status:'active',quantity:3,recurring:true,next_billed_at:'2027-01-05T00:00:00Z',trial_dates:null,price:{id:'pri_01a',name:'Yearly (per seat)',description:'Annual',product_id:'pro_01a',unit_price:{amount:'30000',currency_code:'USD'},billing_cycle:{interval:'year',frequency:1}},product:{id:'pro_01a',name:'AeroEdit Pro'}},{status:'active',quantity:1,recurring:true,price:{id:'pri_01b',name:null,description:'Support add-on',product_id:'pro_01b',unit_price:{amount:'30000',currency_code:'USD'}},product:{id:'pro_01b',name:'Support'}}],...more});
 x=pa({json:async url=>{const u=new URL(url);
  if(u.pathname==='/customers')return page([{id:'ctm_01a',name:'Ann Lee',email:'ann@acme.example',status:'active'},{id:'ctm_01b',name:null,email:'bo@acme.example',status:'archived'}],null,false);
  return u.searchParams.get('after')?page([sub('sub_03','2026-10-20T00:00:00Z',{}),sub('sub_04','2026-09-01T00:00:00Z',{}),sub('sub_05','2026-08-01T00:00:00Z',{})],null,true)
   :page([sub('sub_01','2026-12-10T00:00:00Z',{}),sub('sub_02','2026-11-15T00:00:00Z',{status:'canceled',customer_id:'ctm_01b',next_billed_at:null,canceled_at:'2026-12-01T09:00:00Z',billing_cycle:{interval:'month',frequency:3},current_billing_period:null,items:[{status:'trialing',quantity:2,recurring:true,trial_dates:{starts_at:'2026-11-15T00:00:00Z',ends_at:'2026-11-29T00:00:00Z'},price:{id:'pri_02',name:null,description:'Quarterly',product_id:'pro_02',unit_price:{amount:'4500',currency_code:'EUR'}}}],currency_code:'EUR'})],L+'subscriptions?after=sub_02&per_page=200',true);}});
 r=await run(paddle,'subscriptions',{since:'2026-10-01',until:'2026-11-30',price:'pri_01a'},x);
 assert.deepEqual(x.calls.map(c=>new URL(c.url).pathname+(q(c.url).get('after')?'#'+q(c.url).get('after'):'')),['/subscriptions','/subscriptions#sub_02','/customers']);
 assert.deepEqual([q(x.calls[0].url).get('per_page'),q(x.calls[0].url).get('price_id'),q(x.calls[0].url).get('status')],['200','pri_01a',null]);assert.deepEqual([q(x.calls[2].url).get('id'),q(x.calls[2].url).get('status')],['ctm_01b,ctm_01a','active,archived']);
 described(paddle,paddleSpec,'subscriptions',r.rows);assert.deepEqual(r.rows.map(s=>s.id),['sub_02','sub_03']);
 assert.deepEqual(r.rows[0],{id:'sub_02',status:'canceled',customer_id:'ctm_01b',customer:null,customer_email:'bo@acme.example',plan:'Quarterly',product:null,price_id:'pri_02',product_id:'pro_02',quantity:2,items:1,amount:90,monthly_amount:30,currency:'EUR',interval:'month',interval_count:3,collection_mode:'automatic',
  created_at:'2026-11-15T00:00:00.000Z',started_at:'2026-11-15T00:00:00.000Z',first_billed_at:'2026-11-15T00:00:00.000Z',next_billing_at:null,current_period_start:null,current_period_end:null,trial_end:'2026-11-29T00:00:00.000Z',paused_at:null,canceled_at:'2026-12-01T09:00:00.000Z',ended_at:'2026-12-01T09:00:00.000Z',cancel_at:null,pause_at:null,updated_at:'2026-11-15T00:00:00.000Z'});
 assert.deepEqual([r.rows[1].customer,r.rows[1].plan,r.rows[1].product,r.rows[1].quantity,r.rows[1].items,r.rows[1].amount,r.rows[1].monthly_amount,r.rows[1].interval,r.rows[1].next_billing_at,r.rows[1].current_period_end,r.rows[1].ended_at],['Ann Lee','Yearly (per seat)','AeroEdit Pro',3,2,1200,100,'year','2027-01-05T00:00:00.000Z','2027-01-05T00:00:00.000Z',null]);
 // a change that is set to come; a key that may not read customers leaves them unnamed rather than failing
 x=pa({json:async url=>{if(new URL(url).pathname==='/customers')throw refusal(403);return page([sub('sub_01','2026-12-10T00:00:00Z',{scheduled_change:{action:'cancel',effective_at:'2027-01-05T00:00:00Z',resume_at:null}}),sub('sub_02','2026-12-09T00:00:00Z',{status:'paused',paused_at:'2026-12-20T00:00:00Z',scheduled_change:{action:'pause',effective_at:'2027-02-01T00:00:00Z'}})],null,false);}});
 r=await run(paddle,'subscriptions',{status:'active'},x);assert.equal(q(x.calls[0].url).get('status'),'active');assert.deepEqual(r.rows.map(s=>[s.customer,s.customer_email,s.cancel_at,s.pause_at,s.paused_at]),[[null,null,'2027-01-05T00:00:00.000Z',null,null],[null,null,null,'2027-02-01T00:00:00.000Z','2026-12-20T00:00:00.000Z']]);

 // customers: both active and archived unless one is asked for; a sandbox account is asked at its own host
 x=pa({settings:{sandbox:'true'},json:async()=>page([{id:'ctm_02',name:'Bo Ek',email:'bo@acme.example',marketing_consent:true,status:'active',custom_data:null,locale:'sv',created_at:'2026-12-02T08:00:00Z',updated_at:'2026-12-03T08:00:00Z',import_meta:null},{id:'ctm_01',name:null,email:'cy@acme.example',marketing_consent:false,status:'archived',locale:'en',created_at:'2026-11-01T08:00:00Z',updated_at:'2026-11-01T08:00:00Z'}],null,false)});
 r=await run(paddle,'customers',{search:'acme'},x);assert.equal(where(x.calls[0].url),'https://sandbox-api.paddle.com/customers');assert.deepEqual([q(x.calls[0].url).get('status'),q(x.calls[0].url).get('search'),q(x.calls[0].url).get('per_page')],['active,archived','acme','200']);
 described(paddle,paddleSpec,'customers',r.rows);assert.deepEqual(r.rows,[{id:'ctm_02',name:'Bo Ek',email:'bo@acme.example',status:'active',locale:'sv',marketing_consent:true,created_at:'2026-12-02T08:00:00.000Z',updated_at:'2026-12-03T08:00:00.000Z'},{id:'ctm_01',name:null,email:'cy@acme.example',status:'archived',locale:'en',marketing_consent:false,created_at:'2026-11-01T08:00:00.000Z',updated_at:'2026-11-01T08:00:00.000Z'}]);
 x=exitsOf({key:'pdl_sdbx_apikey_madeup0123456789_abcdefghijkl_xyz',keyName:'PADDLE_API_KEY',json:async()=>page([],null,false)});r=await run(paddle,'customers',{status:'archived',email:'cy@acme.example'},x);assert.equal(where(x.calls[0].url),'https://sandbox-api.paddle.com/customers');assert.deepEqual([q(x.calls[0].url).get('status'),q(x.calls[0].url).get('email')],['archived','cy@acme.example']);assert.deepEqual(r.rows,[]);

 // products, each with its prices
 x=pa({json:async()=>page([{id:'pro_01a',name:'AeroEdit Pro',description:'For teams',type:'standard',tax_category:'saas',image_url:'https://img.example/a.png',custom_data:null,status:'active',created_at:'2026-01-01T00:00:00Z',updated_at:'2026-06-01T00:00:00Z',
   prices:[{id:'pri_old',product_id:'pro_01a',description:'Old monthly',name:null,billing_cycle:{interval:'month',frequency:1},unit_price:{amount:'900',currency_code:'USD'},status:'archived'},{id:'pri_m',product_id:'pro_01a',description:'Monthly',name:'Monthly (per seat)',billing_cycle:{interval:'month',frequency:1},unit_price:{amount:'1250',currency_code:'USD'},status:'active'},{id:'pri_q',name:'Quarterly',billing_cycle:{interval:'month',frequency:3},unit_price:{amount:'3000',currency_code:'USD'},status:'active'},{id:'pri_once',name:'Setup',billing_cycle:null,unit_price:{amount:'20000',currency_code:'JPY'},status:'active'}]},
  {id:'pro_02',name:'Bare',description:null,type:'custom',tax_category:'standard',image_url:null,status:'archived',created_at:'2025-01-01T00:00:00Z',updated_at:'2025-01-01T00:00:00Z'}],null,false)});
 r=await run(paddle,'products',{},x);assert.deepEqual([where(x.calls[0].url),q(x.calls[0].url).get('include'),q(x.calls[0].url).get('status'),q(x.calls[0].url).get('per_page')],[L+'products','prices','active,archived','200']);
 described(paddle,paddleSpec,'products',r.rows);
 assert.deepEqual(r.rows[0],{id:'pro_01a',name:'AeroEdit Pro',description:'For teams',status:'active',type:'standard',tax_category:'saas',image:'https://img.example/a.png',prices:4,price_id:'pri_m',price_name:'Monthly (per seat)',price:12.5,currency:'USD',price_interval:'month',price_interval_count:1,
  price_list:'Old monthly: 9 USD / month (archived); Monthly (per seat): 12.5 USD / month; Quarterly: 30 USD / 3 months; Setup: 20000 JPY',created_at:'2026-01-01T00:00:00.000Z',updated_at:'2026-06-01T00:00:00.000Z'});
 assert.deepEqual([r.rows[1].prices,r.rows[1].price_id,r.rows[1].price,r.rows[1].currency,r.rows[1].price_list,r.rows[1].description,r.rows[1].image],[0,null,null,null,null,null,null]);

 // what is refused is said in plain words; nothing is asked without a key; only questions are asked (never a body)
 await assert.rejects(run(paddle,'customers',{},pa({json:async()=>{throw refusal(401);}})),/did not accept the key/);
 await assert.rejects(run(paddle,'transactions',{},pa({json:async()=>{throw refusal(403);}})),/sandbox.*transaction\.read/);
 await assert.rejects(run(paddle,'products',{},pa({json:async()=>{throw refusal(404);}})),/has no products/);
 await assert.rejects(run(paddle,'subscriptions',{},pa({json:async()=>{throw refusal(429);}})),/too fast.*240/);
 await assert.rejects(run(paddle,'subscriptions',{},pa({json:async()=>{throw refusal(500);}})),/HTTP 500/);
 x=exitsOf({keyName:'PADDLE_API_KEY'});await assert.rejects(run(paddle,'customers',{},x),/asked with a seller's own key/);assert.equal(x.calls.length,0);
 await assert.rejects(run(paddle,'transactions',{status:'refunded'},pa({})));await assert.rejects(run(paddle,'transactions',{customer:'cus_stripe'},pa({})));await assert.rejects(run(paddle,'customers',{since:'last week'},pa({})));
});

test('mollie: the key goes as Bearer; payments, refunds, customers and subscriptions come as plain rows with money as numbers; pages follow the id in _links.next; newest first is read down to since',async()=>{
 sameShape(mollie,mollieSpec);assert.ok(!('settlements' in mollieSpec.operations));
 const KEY='test_madeUpKey0123456789abcdefghij',B='https://api.mollie.com/v2/';const mo=o=>exitsOf({key:KEY,keyName:'MOLLIE_API_KEY',...o});
 const page=(name,items,next)=>({count:items.length,_embedded:{[name]:items},_links:{self:{href:B+name,type:'application/hal+json'},previous:null,next:next?{href:next,type:'application/hal+json'}:null,documentation:{href:'https://docs.mollie.com/',type:'text/html'}}});
 const eur=v=>({value:v,currency:'EUR'});
 const pay=(id,created,more)=>({resource:'payment',id,mode:'test',status:'paid',amount:eur('75.00'),amountRefunded:eur('10.50'),amountRemaining:eur('64.50'),description:'Order #12345',method:'creditcard',countryCode:'NL',locale:'nl_NL',customerId:'cst_8wmqcHMN4U',subscriptionId:null,mandateId:'mdt_h3gAaD5zP',settlementId:'stl_jDk30akdN',profileId:'pfl_QkEhN94Ba',sequenceType:'first',
  settlementAmount:{value:'68.20',currency:'GBP'},createdAt:created,paidAt:'2026-12-10T10:05:00+00:00',metadata:{order:1},details:{cardHolder:'T. TEST',cardNumber:'6787',cardLabel:'Mastercard',cardCountryCode:'NL',cardSecurity:'3dsecure',feeRegion:'intra-eu'},_links:{self:{href:B+'payments/'+id}},...more});
 let x=mo({json:async url=>q(url).get('from')?page('payments',[pay('tr_3','2026-12-05T08:00:00+00:00',{}),pay('tr_4','2026-11-20T08:00:00+00:00',{}),pay('tr_5','2026-11-01T08:00:00+00:00',{})],B+'payments?from=tr_6&limit=250')
  :page('payments',[pay('tr_1','2026-12-10T10:00:00+00:00',{}),pay('tr_2','2026-12-09T10:00:00+02:00',{status:'failed',method:'directdebit',amountRefunded:undefined,amountRemaining:undefined,settlementAmount:undefined,settlementId:undefined,customerId:null,mandateId:null,paidAt:undefined,failedAt:'2026-12-11T10:00:00+00:00',details:{consumerName:'Jan Jansen',consumerAccount:'NL00MADE0000000000',bankReasonCode:'AM04',bankReason:'Insufficient funds'}})],'https://elsewhere.example/v2/payments?from=tr_3&limit=250')});
 let r=await run(mollie,'payments',{since:'2026-12-01'},x);
 assert.equal(x.calls.length,2);assert.ok(x.calls.every(c=>where(c.url)===B+'payments'&&c.o.headers.Authorization==='Bearer '+KEY&&c.o.noCache===true&&!c.url.includes('madeUp')));
 assert.deepEqual([[...q(x.calls[0].url)].map(e=>e.join('=')),[...q(x.calls[1].url)].map(e=>e.join('='))],[['limit=250'],['limit=250','from=tr_3']]);
 described(mollie,mollieSpec,'payments',r.rows);assert.deepEqual(r.rows.map(p=>p.id),['tr_1','tr_2','tr_3']);
 assert.deepEqual(r.rows[0],{id:'tr_1',status:'paid',amount:75,currency:'EUR',amount_refunded:10.5,amount_remaining:64.5,amount_captured:null,amount_charged_back:null,settlement_amount:68.2,settlement_currency:'GBP',description:'Order #12345',method:'creditcard',sequence_type:'first',customer_id:'cst_8wmqcHMN4U',subscription_id:null,mandate_id:'mdt_h3gAaD5zP',order_id:null,settlement_id:'stl_jDk30akdN',profile_id:'pfl_QkEhN94Ba',
  country:'NL',locale:'nl_NL',payer_name:'T. TEST',card_brand:'Mastercard',card_last4:'6787',card_country:'NL',failure_code:null,failure_message:null,mode:'test',created_at:'2026-12-10T10:00:00.000Z',paid_at:'2026-12-10T10:05:00.000Z',authorized_at:null,canceled_at:null,expired_at:null,failed_at:null});
 assert.deepEqual([r.rows[1].status,r.rows[1].amount_refunded,r.rows[1].settlement_amount,r.rows[1].settlement_currency,r.rows[1].customer_id,r.rows[1].payer_name,r.rows[1].card_brand,r.rows[1].failure_code,r.rows[1].failure_message,r.rows[1].created_at,r.rows[1].paid_at,r.rows[1].failed_at],['failed',null,null,null,null,'Jan Jansen',null,'AM04','Insufficient funds','2026-12-09T08:00:00.000Z',null,'2026-12-11T10:00:00.000Z']);
 // a status, a method, a customer and until are looked for among what is read; count ends the reading
 x=mo({json:async url=>q(url).get('from')?page('payments',[pay('tr_3','2026-12-05T08:00:00Z',{}),pay('tr_4','2026-11-20T08:00:00Z',{method:'ideal'})],null):page('payments',[pay('tr_1','2026-12-10T10:00:00Z',{}),pay('tr_2','2026-12-09T10:00:00Z',{status:'open'})],B+'payments?from=tr_3')});
 r=await run(mollie,'payments',{status:'paid',method:'creditcard',customer:'cst_8wmqcHMN4U',until:'2026-12-09'},x);assert.deepEqual(r.rows.map(p=>p.id),['tr_3']);assert.equal(x.calls.length,2);
 x=mo({json:async()=>page('payments',[pay('tr_1','2026-12-10T10:00:00Z',{}),pay('tr_2','2026-12-09T10:00:00Z',{})],B+'payments?from=tr_3')});r=await run(mollie,'payments',{count:2},x);assert.equal(r.rows.length,2);assert.equal(x.calls.length,1);assert.equal(q(x.calls[0].url).get('limit'),'2');

 // refunds
 const ref=(id,created,more)=>({resource:'refund',id,mode:'test',description:'Order #12345',amount:eur('5.95'),settlementAmount:eur('-5.95'),status:'refunded',paymentId:'tr_1',settlementId:'stl_jDk30akdN',createdAt:created,metadata:null,...more});
 x=mo({json:async()=>page('refunds',[ref('re_1','2026-12-12T09:00:00+00:00',{}),ref('re_2','2026-12-11T09:00:00+00:00',{status:'pending',paymentId:'tr_2',settlementAmount:null,settlementId:undefined,description:null}),ref('re_3','2026-11-30T09:00:00+00:00',{})],B+'refunds?from=re_4')});
 r=await run(mollie,'refunds',{since:'2026-12-01'},x);assert.equal(x.calls.length,1);assert.equal(where(x.calls[0].url),B+'refunds');described(mollie,mollieSpec,'refunds',r.rows);
 assert.deepEqual(r.rows,[{id:'re_1',payment_id:'tr_1',status:'refunded',amount:5.95,currency:'EUR',settlement_amount:-5.95,settlement_currency:'EUR',description:'Order #12345',settlement_id:'stl_jDk30akdN',mode:'test',created_at:'2026-12-12T09:00:00.000Z'},
  {id:'re_2',payment_id:'tr_2',status:'pending',amount:5.95,currency:'EUR',settlement_amount:null,settlement_currency:null,description:null,settlement_id:null,mode:'test',created_at:'2026-12-11T09:00:00.000Z'}]);
 r=await run(mollie,'refunds',{payment:'tr_2',status:'pending'},mo({json:async()=>page('refunds',[ref('re_1','2026-12-12T09:00:00Z',{}),ref('re_2','2026-12-11T09:00:00Z',{status:'pending',paymentId:'tr_2'})],null)}));assert.deepEqual(r.rows.map(f=>f.id),['re_2']);

 // customers
 x=mo({json:async()=>page('customers',[{resource:'customer',id:'cst_2',mode:'test',name:'Ann Lee',email:'Ann@Acme.example',locale:'nl_NL',metadata:null,createdAt:'2026-12-02T08:00:00+00:00'},{resource:'customer',id:'cst_1',mode:'test',name:null,email:null,locale:null,createdAt:'2026-11-02T08:00:00+00:00'}],null)});
 r=await run(mollie,'customers',{},x);assert.equal(where(x.calls[0].url),B+'customers');described(mollie,mollieSpec,'customers',r.rows);
 assert.deepEqual(r.rows,[{id:'cst_2',name:'Ann Lee',email:'Ann@Acme.example',locale:'nl_NL',mode:'test',created_at:'2026-12-02T08:00:00.000Z'},{id:'cst_1',name:null,email:null,locale:null,mode:'test',created_at:'2026-11-02T08:00:00.000Z'}]);
 r=await run(mollie,'customers',{email:'ann@acme.example'},x);assert.deepEqual(r.rows.map(u=>u.id),['cst_2']);

 // subscriptions: the list says no order, so an old one does not end the reading
 const sub=(id,created,more)=>({resource:'subscription',id,mode:'test',status:'active',amount:eur('25.00'),times:4,timesRemaining:3,interval:'3 months',startDate:'2026-06-01',nextPaymentDate:'2026-12-01',description:'Quarterly payment',method:null,mandateId:'mdt_38HS4fsS',customerId:'cst_2',webhookUrl:null,metadata:null,createdAt:created,...more});
 x=mo({json:async url=>q(url).get('from')?page('subscriptions',[sub('sub_3','2026-11-10T00:00:00+00:00',{amount:eur('7.00'),interval:'1 week',times:null,timesRemaining:null,method:'directdebit'}),sub('sub_4','2026-11-12T00:00:00+00:00',{interval:'whenever'})],null)
  :page('subscriptions',[sub('sub_1','2026-05-20T00:00:00+00:00',{}),sub('sub_2','2026-11-05T00:00:00+00:00',{status:'canceled',interval:'12 months',amount:eur('120.00'),nextPaymentDate:undefined,canceledAt:'2026-12-02T00:00:00+00:00',customerId:'cst_1'})],B+'subscriptions?from=sub_3&limit=250')});
 r=await run(mollie,'subscriptions',{since:'2026-11-01'},x);assert.equal(x.calls.length,2);assert.equal(where(x.calls[0].url),B+'subscriptions');assert.equal(q(x.calls[1].url).get('from'),'sub_3');described(mollie,mollieSpec,'subscriptions',r.rows);
 assert.deepEqual(r.rows.map(s=>[s.id,s.status,s.customer_id,s.amount,s.monthly_amount,s.interval,s.interval_count,s.times,s.method,s.next_billing_at,s.canceled_at,s.ended_at]),[['sub_2','canceled','cst_1',120,10,'month',12,4,null,null,'2026-12-02T00:00:00.000Z','2026-12-02T00:00:00.000Z'],['sub_3','active','cst_2',7,30.33,'week',1,null,'directdebit','2026-12-01',null,null],['sub_4','active','cst_2',25,null,null,null,4,null,'2026-12-01',null,null]]);
 assert.deepEqual([r.rows[1].plan,r.rows[1].currency,r.rows[1].started_at,r.rows[1].created_at,r.rows[1].mandate_id,r.rows[1].times_remaining,r.rows[1].mode],['Quarterly payment','EUR','2026-06-01','2026-11-10T00:00:00.000Z','mdt_38HS4fsS',null,'test']);
 r=await run(mollie,'subscriptions',{status:'active',customer:'cst_2'},x);assert.deepEqual(r.rows.map(s=>[s.id,s.monthly_amount]),[['sub_1',8.33],['sub_3',30.33],['sub_4',null]]);

 // what is refused is said in plain words; nothing is asked without a key, nor with an organisation's token
 await assert.rejects(run(mollie,'payments',{},mo({json:async()=>{throw refusal(401);}})),/did not accept the key/);
 await assert.rejects(run(mollie,'refunds',{},mo({json:async()=>{throw refusal(403);}})),/may not read refunds/);
 await assert.rejects(run(mollie,'customers',{},mo({json:async()=>{throw refusal(404);}})),/has no customers/);
 await assert.rejects(run(mollie,'subscriptions',{},mo({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(mollie,'payments',{},mo({json:async()=>{throw refusal(503);}})),/HTTP 503/);
 x=exitsOf({keyName:'MOLLIE_API_KEY'});await assert.rejects(run(mollie,'payments',{},x),/asked with a merchant's own key/);assert.equal(x.calls.length,0);
 x=exitsOf({key:'access_madeUpOrganisationToken0123',keyName:'MOLLIE_API_KEY'});await assert.rejects(run(mollie,'payments',{},x),/organisation's access token/);assert.equal(x.calls.length,0);
 await assert.rejects(run(mollie,'payments',{status:'refunded'},mo({})));await assert.rejects(run(mollie,'payments',{customer:'ctm_paddle'},mo({})));await assert.rejects(run(mollie,'refunds',{payment:'pay_1'},mo({})));
});
