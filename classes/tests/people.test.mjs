import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from '../../sources/tests/_emit.mjs';
// The feeds no other test walks: customers, products, payments, companies, deals and invoices from WooCommerce, Stripe,
// Square, HubSpot, Klaviyo, Mailchimp, QuickBooks and Xero — the real code of each and the real classes with their
// feeds, from a connection to its user's own objects. Only the door out is a stand-in that answers in the shapes the
// publishers document. All names, keys and ids are made up.
process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
const {at}=scratch('class-people-test',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const real=lib.sourceLibrary(),packs=cls.classLibrary();
const ms=d=>'/Date('+Date.parse(d+'T00:00:00Z')+'+0000)/',usd=amount=>({amount,currency:'USD'}),list=(path,data)=>({object:'list',url:path,has_more:false,data});
const hub=(id,properties)=>({id,properties,createdAt:'2026-10-01T00:00:00.000Z',updatedAt:'2026-12-01T00:00:00.000Z',archived:false});
const STRIPE={'/v1/customers':[{id:'cus_1',object:'customer',address:{city:'Lincoln',country:'US',line1:'1 Main',line2:null,postal_code:'68501',state:'NE'},balance:0,created:1780893993,currency:'usd',delinquent:false,description:null,email:'jenny@buyer.example',livemode:false,metadata:{},name:'Jenny Rosen',phone:'+15550100',tax_exempt:'none'}],
 '/v1/products':[{id:'prod_1',object:'product',active:true,created:1778833149,default_price:{id:'price_1',object:'price',currency:'usd',recurring:{interval:'month',interval_count:1},type:'recurring',unit_amount:1500},description:'The gold one',images:[],livemode:false,metadata:{},name:'Gold Plan',shippable:null,unit_label:'seat',updated:1778833149,url:null}],
 '/v1/charges':[{id:'ch_1',object:'charge',amount:1099,amount_captured:1099,amount_refunded:100,balance_transaction:'txn_1',billing_details:{address:{city:null,country:'US',line1:null,line2:null,postal_code:null,state:null},email:'jenny@buyer.example',name:'Jenny Rosen',phone:null},captured:true,created:1779090539,currency:'usd',customer:'cus_1',description:'Gold Plan',disputed:false,
   failure_code:null,failure_message:null,livemode:false,paid:true,payment_intent:'pi_1',payment_method:'card_1',payment_method_details:{type:'card',card:{brand:'visa',last4:'4242'}},receipt_url:'https://pay.stripe.com/receipts/made-up',refunded:false,status:'succeeded'}],
 '/v1/invoices':[{id:'in_1',object:'invoice',amount_due:2400,amount_paid:0,amount_overpaid:0,amount_remaining:2400,attempt_count:1,billing_reason:'subscription_cycle',collection_method:'send_invoice',created:1780644467,currency:'usd',customer:'cus_1',customer_email:'jenny@buyer.example',customer_name:'Jenny Rosen',due_date:1783236467,
   hosted_invoice_url:null,invoice_pdf:null,livemode:false,number:'INV-0001',parent:null,period_end:1780644467,period_start:1777966067,status:'open',status_transitions:{finalized_at:1780644467,paid_at:null},subtotal:2400,total:2400,total_taxes:[]}]};
const WOO={'/wp-json/wc/v3/customers':[{id:25,date_created:'2026-03-21T16:09:28',date_created_gmt:'2026-03-21T19:09:28',date_modified:'2026-03-21T16:09:30',date_modified_gmt:'2026-03-21T19:09:30',email:'john.doe@buyer.example',first_name:'John',last_name:'Doe',role:'customer',username:'john.doe',
   billing:{first_name:'John',last_name:'Doe',company:'Doe Ltd',address_1:'969 Market',address_2:'',city:'San Francisco',state:'CA',postcode:'94103',country:'US',email:'john.doe@buyer.example',phone:'(555) 555-5555'},shipping:{},is_paying_customer:true,meta_data:[]}],
 '/wp-json/wc/v3/products':[{id:794,name:'Premium Quality',slug:'premium-quality-19',permalink:'https://shop.acme1.example/product/premium-quality-19/',date_created:'2026-03-23T17:01:14',date_created_gmt:'2026-03-23T20:01:14',date_modified:'2026-03-23T17:01:14',date_modified_gmt:'2026-03-23T20:01:14',type:'variable',status:'publish',featured:false,catalog_visibility:'visible',
   sku:'',price:'21.99',regular_price:'21.99',sale_price:'',on_sale:false,purchasable:true,total_sales:14,virtual:false,downloadable:false,manage_stock:true,stock_quantity:9,stock_status:'instock',average_rating:'4.50',rating_count:2,categories:[{id:9,name:'Clothing',slug:'clothing'}],tags:[],images:[],variations:[795,796]}]};
const asked=[];
const json=async url=>{asked.push(url);const u=new URL(url),w=u.origin+u.pathname;
 if(u.origin==='https://api.stripe.com'&&STRIPE[u.pathname])return list(u.pathname,STRIPE[u.pathname]);
 if(w==='https://connect.squareup.com/v2/locations')return {locations:[{id:'L1',name:'Main'}]};if(w==='https://connect.squareup.com/v2/payments')return {payments:[]};
 if(w==='https://connect.squareup.com/v2/customers')return {customers:[{id:'CUST1',given_name:'Bea',family_name:'Buyer',email_address:'bea@buyer.example',phone_number:'+15550111',address:{locality:'Austin',administrative_district_level_1:'TX',country:'US',postal_code:'73301'},creation_source:'THIRD_PARTY',created_at:'2026-09-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z'}]};
 if(w==='https://connect.squareup.com/v2/catalog/list')return {objects:[{type:'ITEM',id:'IT1',created_at:'2026-08-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z',item_data:{name:'Latte',description_plaintext:'Milk coffee',product_type:'REGULAR',variations:[{item_variation_data:{sku:'L1',price_money:usd(450)}},{item_variation_data:{price_money:usd(550)}}]}}]};
 if(w==='https://api.hubapi.com/crm/objects/2026-09/contacts')return {results:[hub('101',{email:'cara@client.example',firstname:'Cara',lastname:'Client',phone:'+15550122',city:'Paris',country:'France',company:'Client SA',lifecyclestage:'customer'})]};
 if(w==='https://api.hubapi.com/crm/objects/2026-09/companies')return {results:[hub('201',{name:'Client SA',domain:'client.example',website:'https://client.example',industry:'RETAIL',type:'CUSTOMER',city:'Paris',country:'France',numberofemployees:'40',annualrevenue:'1500000.00'})]};
 if(w==='https://api.hubapi.com/crm/objects/2026-09/0-3')return {results:[{...hub('301',{dealname:'Client renewal',amount:'12000.00',deal_currency_code:'EUR',dealstage:'contractsent',pipeline:'default',closedate:'2026-12-20T00:00:00Z',dealtype:'existingbusiness',hs_is_closed:'false',hs_is_closed_won:'false',hs_deal_stage_probability:'0.8'}),associations:{companies:{results:[{id:'201',type:'deal_to_company'}]}}}]};
 if(w==='https://a.klaviyo.com/api/profiles')return {data:[{type:'profile',id:'KP1',attributes:{email:'kai@reader.example',phone_number:'+15550133',first_name:'Kai',last_name:'Reader',organization:null,location:{city:'Oslo',region:null,country:'Norway',zip:'0150'},created:'2026-07-01T00:00:00+00:00',updated:'2026-12-01T00:00:00+00:00'}}],links:{next:null}};
 if(w==='https://us19.api.mailchimp.com/3.0/lists')return {lists:[{id:'l1',name:'Newsletter',stats:{member_count:1}}],total_items:1};
 if(w==='https://us19.api.mailchimp.com/3.0/lists/l1/members')return {members:[{id:'mm1',list_id:'l1',email_address:'mo@reader.example',full_name:'Mo Reader',merge_fields:{FNAME:'Mo',LNAME:'Reader',PHONE:''},status:'subscribed',member_rating:4,vip:false,language:'en',location:{country_code:'GB',timezone:'Europe/London'},
   stats:{avg_open_rate:0.5,avg_click_rate:0.1,ecommerce_data:{total_revenue:80,number_of_orders:2,currency_code:'GBP'}},tags:[{id:1,name:'vip'}],source:'API',timestamp_signup:'2026-06-01T00:00:00+00:00',timestamp_opt:'2026-06-01T00:05:00+00:00',last_changed:'2026-12-01T00:00:00+00:00'}],total_items:1};
 if(w==='https://quickbooks.api.intuit.com/v3/company/4620816365000000000/query'){const ql=u.searchParams.get('query')||'';
  return {QueryResponse:/from Customer/i.test(ql)&&/startposition 1 /.test(ql)?{Customer:[{Id:'1',DisplayName:'Amy\'s Bird Sanctuary',CompanyName:'Amy\'s Bird Sanctuary',GivenName:'Amy',FamilyName:'Lauterbach',PrimaryEmailAddr:{Address:'birds@client.example'},PrimaryPhone:{FreeFormNumber:'(650) 555-3311'},BillAddr:{Line1:'4581 Finch St.',City:'Bayshore',CountrySubDivisionCode:'CA',PostalCode:'94326',Country:'USA'},Balance:239,CurrencyRef:{value:'USD'},Active:true,MetaData:{CreateTime:'2026-01-02T00:00:00-08:00',LastUpdatedTime:'2026-01-03T00:00:00-08:00'}}]}:{},time:'2026-12-21T00:00:00Z'};}
 if(w==='https://api.xero.com/connections')return [{id:'c-1',tenantId:'tenant-1',tenantType:'ORGANISATION',tenantName:'Made Up Ltd'}];
 if(w==='https://api.xero.com/api.xro/2.0/Invoices')return {Invoices:u.searchParams.get('page')&&u.searchParams.get('page')!=='1'?[]:[{InvoiceID:'xi-1',InvoiceNumber:'INV-0042',Type:'ACCREC',Status:'AUTHORISED',Contact:{ContactID:'con-9',Name:'Ridge Ltd'},DateString:'2026-11-05T00:00:00',Date:ms('2026-11-05'),DueDateString:'2026-12-05T00:00:00',DueDate:ms('2026-12-05'),
   SubTotal:'500.00',TotalTax:'75.00',Total:'575.00',AmountDue:'200.00',AmountPaid:'375.00',AmountCredited:'0.00',CurrencyCode:'NZD',Reference:'PO-7',UpdatedDateUTC:ms('2026-11-06')}]};
 throw new Error('the stand-in has no answer for '+url);};
const raw=async url=>{asked.push(url);const u=new URL(url);if(u.origin!=='https://shop.acme1.example'||!WOO[u.pathname])throw new Error('the stand-in has no answer for '+url);
 return {status:200,url,headers:{'content-type':'application/json; charset=UTF-8','x-wp-total':'1','x-wp-totalpages':'1'},bytes:new TextEncoder().encode(JSON.stringify(WOO[u.pathname]))};};
const PACKS=['customer','product','payment','company','deal','invoice'],need=[...new Set(PACKS.flatMap(p=>packs[p].needs))];
const stood=Object.fromEntries(need.map(id=>[id,{describe:real[id].describe,run:(op,params,exits)=>real[id].run(op,params,{...exits,http:{...exits.http,json,raw}})}]));
app.install({sources:stood,packs:Object.fromEntries(PACKS.map(id=>[id,packs[id]]))});
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana'),out=layers.callerFor('io_out','user:admin');const call=(c,t,a)=>o.callTool(db,c,t,a);
const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'},bob={writes:[],sees:['io_out'],by:'user:bob',user:'bob'};
const of=async kind=>Object.fromEntries((await db.query('select id, readers, data from objects where kind=$1 order by id',[kind])).rows.map(r=>[r.id,r.data]));

test('eight connected accounts fill their user\'s customers, products, payments, companies, deals and invoices',async()=>{
 await call(boss,'class.install',{ids:PACKS});
 const C={woocommerce:['ck_made_up_123456:cs_made_up_123456',{site:'shop.acme1.example'}],stripe:['sk_test_made_up_1234567890',{}],square:['EAAA-made-up-token-123456',{}],hubspot:['pat-made-up-hubspot-123456',{}],klaviyo:['pk_made_up_1234567890',{}],mailchimp:['mc-key-made-up-123456-us19',{dc:'us19'}],quickbooks:['eyJ-made-up-token-1234567890',{realm:'4620816365000000000'}],xero:['xero-token-made-up-1234',{}]};
 for(const [id,[secret,settings]] of Object.entries(C))await call(amy,'connection.connect',{source:id,secret,...(Object.keys(settings).length?{settings}:{})});
 const due=await call(dana,'feed.due',{limit:80});assert.deepEqual(due.ran.filter(x=>x.error),[]);
 const cu=await of('customer');assert.deepEqual(Object.keys(cu),['amy:hubspot:101','amy:klaviyo:KP1','amy:mailchimp:mm1','amy:quickbooks:1','amy:square:CUST1','amy:stripe:cus_1','amy:woocommerce:25']);
 assert.deepEqual(Object.fromEntries(Object.entries(cu).map(([k,d])=>[k.split(':')[1],[d.name,d.email,d.city??null,d.country??null]])),{hubspot:['Cara Client','cara@client.example','Paris','France'],klaviyo:['Kai Reader','kai@reader.example','Oslo','Norway'],mailchimp:['Mo Reader','mo@reader.example',null,'GB'],
  quickbooks:['Amy\'s Bird Sanctuary','birds@client.example','Bayshore','USA'],square:['Bea Buyer','bea@buyer.example','Austin','US'],stripe:['Jenny Rosen','jenny@buyer.example','Lincoln','US'],woocommerce:['John Doe','john.doe@buyer.example','San Francisco','US']});
 assert.deepEqual([cu['amy:mailchimp:mm1'].orders,cu['amy:mailchimp:mm1'].spent,cu['amy:mailchimp:mm1'].currency],[2,80,'GBP']);
 const pr=await of('product');assert.deepEqual(Object.keys(pr),['amy:square:IT1','amy:stripe:prod_1','amy:woocommerce:794']);
 assert.deepEqual(Object.fromEntries(Object.entries(pr).map(([k,d])=>[k.split(':')[1],[d.name,d.price,d.currency??null,d.status]])),{square:['Latte',4.5,'USD','active'],stripe:['Gold Plan',15,'USD','active'],woocommerce:['Premium Quality',21.99,null,'publish']});assert.equal(pr['amy:woocommerce:794'].stock,9);
 const pay=await of('payment');assert.deepEqual(Object.keys(pay),['amy:stripe:ch_1']);const p=pay['amy:stripe:ch_1'];assert.deepEqual({a:p.amount,r:p.refunded,cur:p.currency,s:p.status,c:p.customer_id,n:p.customer_name,e:p.customer_email,co:p.country,by:p.paid_by,d:p.description},{a:10.99,r:1,cur:'USD',s:'succeeded',c:'cus_1',n:'Jenny Rosen',e:'jenny@buyer.example',co:'US',by:'card',d:'Gold Plan'});
 const co=(await of('company'))['amy:hubspot:201'];assert.deepEqual({n:co.name,d:co.domain,i:co.industry,k:co.kind,e:co.employees,c:co.country},{n:'Client SA',d:'client.example',i:'RETAIL',k:'CUSTOMER',e:40,c:'France'});
 const de=(await of('deal'))['amy:hubspot:301'];assert.deepEqual({n:de.name,a:de.amount,cur:de.currency,s:de.stage,p:de.probability,c:String(de.closes_at).slice(0,10),won:de.won,closed:de.closed},{n:'Client renewal',a:12000,cur:'EUR',s:'contractsent',p:0.8,c:'2026-12-20',won:false,closed:false});
 const iv=await of('invoice');assert.deepEqual(Object.keys(iv),['amy:stripe:in_1','amy:xero:xi-1']);const xi=iv['amy:xero:xi-1'];
 assert.deepEqual({n:xi.number,c:xi.customer,ci:xi.customer_id,is:String(xi.issued_at).slice(0,10),du:String(xi.due_at).slice(0,10),t:xi.total,x:xi.tax,b:xi.balance,cur:xi.currency},{n:'INV-0042',c:'Ridge Ltd',ci:'con-9',is:'2026-11-05',du:'2026-12-05',t:575,x:75,b:200,cur:'NZD'});
 const si=iv['amy:stripe:in_1'];assert.deepEqual({n:si.number,c:si.customer,ci:si.customer_id,e:si.customer_email,t:si.total,b:si.balance,s:si.status,cur:si.currency},{n:'INV-0001',c:'Jenny Rosen',ci:'cus_1',e:'jenny@buyer.example',t:24,b:24,s:'open',cur:'USD'});
 assert.ok(asked.every(u=>!/made-up|made_up/.test(u)),'no key or token is in an address');
});

test('one directory of customers from seven platforms, searched by words; another member sees none',async()=>{
 const site=await call(out,'page.install',{id:'browse',params:{class:'customer'},audience:'members'});const id=site.made[0].id;
 const all=await call(amy,'page.show',{id});assert.equal(all.blocks[0].rows.length,7);const found=await call(amy,'page.show',{id,block:0,q:'Rosen'});assert.deepEqual(found.blocks[0].rows.map(r=>r.name),['Jenny Rosen']);
 assert.equal((await call(bob,'page.show',{id})).blocks[0].rows.length,0);
});
