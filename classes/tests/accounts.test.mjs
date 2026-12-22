import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from '../../sources/tests/_emit.mjs';
// The whole way from a connected WooCommerce shop and QuickBooks company to what their owner asks: the real code of
// both and the real classes order and invoice with their feeds, then the jobs and pages made ready for them. Only the
// door out is a stand-in that answers as the publishers document. All names are made up.
process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
const {at}=scratch('class-accounts-test',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const real=lib.sourceLibrary(),packs=cls.classLibrary();
const wooOrder=(i,day,total,customer)=>({id:700+i,parent_id:0,number:String(700+i),order_key:'wc_order_made_up',created_via:'checkout',version:'9.4.0',status:'processing',currency:'EUR',date_created:day+'T12:00:00',date_created_gmt:day+'T11:00:00',date_modified:day+'T12:05:00',date_modified_gmt:day+'T11:05:00',
 discount_total:'5.00',discount_tax:'0.00',shipping_total:'10.00',shipping_tax:'0.00',cart_tax:'1.35',total:String(total),total_tax:'1.35',prices_include_tax:false,customer_id:customer,customer_note:'',
 billing:{first_name:'John',last_name:'Doe',company:'',address_1:'1 Made Up St',address_2:'',city:'Lyon',state:'',postcode:'69001',country:'FR',email:'john.doe@shop.example',phone:''},shipping:{first_name:'John',last_name:'Doe',city:'Lyon',state:'',postcode:'69001',country:'FR'},
 payment_method:'bacs',payment_method_title:'Direct Bank Transfer',transaction_id:'',date_paid:day+'T12:01:00',date_paid_gmt:day+'T11:01:00',date_completed:null,date_completed_gmt:null,
 line_items:[{id:315,name:'Thing',product_id:93,variation_id:0,quantity:2,subtotal:'6.00',subtotal_tax:'0.45',total:'6.00',total_tax:'0.45',sku:'',price:3}]});
const qbInvoice=(i,due,balance)=>({Id:String(i),DocNumber:'10'+i,TxnDate:'2026-11-0'+i,DueDate:due,TotalAmt:400,Balance:balance,CustomerRef:{value:String(20+i%2),name:i%2?'Odd Store':'Even Store'},CurrencyRef:{value:'USD',name:'United States Dollar'},BillEmail:{Address:'buyer@store.example'},EmailStatus:'EmailSent',
 TxnTaxDetail:{TotalTax:20},MetaData:{CreateTime:'2026-11-01T10:33:39-07:00',LastUpdatedTime:'2026-11-02T10:33:39-07:00'}});
const asked=[];const door={
 raw:async url=>{asked.push(url);if(!/^https:\/\/shop\.acme1\.example\/wp-json\/wc\/v3\/orders\?/.test(url))throw new Error('the stand-in has no answer for '+url);const list=[wooOrder(1,'2026-11-02',30,25),wooOrder(2,'2026-11-20',50,0),wooOrder(3,'2026-12-01',70,25)];
  return {status:200,url,headers:{'content-type':'application/json; charset=UTF-8','x-wp-total':'3','x-wp-totalpages':'1'},bytes:new TextEncoder().encode(JSON.stringify(list))};},
 json:async url=>{asked.push(url);if(!/quickbooks\.api\.intuit\.com\/v3\/company\/4620816365000000000\/query\?/.test(url))throw new Error('the stand-in has no answer for '+url);
  return {QueryResponse:/startposition 1 /.test(decodeURIComponent(url).replace(/\+/g,' '))?{Invoice:[qbInvoice(1,'2020-01-01',400),qbInvoice(2,'2099-01-01',150),qbInvoice(3,'2026-11-10',0)],startPosition:1,maxResults:3}:{},time:'2026-12-21T00:00:00Z'};}};
const need=[...new Set([...packs.order.needs,...packs.invoice.needs])];
const stood=Object.fromEntries(need.map(id=>[id,{describe:real[id].describe,run:(op,params,exits)=>real[id].run(op,params,{...exits,http:{...exits.http,...door}})}]));
app.install({sources:stood,packs:{order:packs.order,invoice:packs.invoice}});
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana'),refine=layers.callerFor('refine','user:admin'),out=layers.callerFor('io_out','user:admin');const call=(c,t,a)=>o.callTool(db,c,t,a);
const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'},bob={writes:[],sees:['io_out'],by:'user:bob',user:'bob'};

test('a connected WooCommerce shop and QuickBooks company fill their user\'s orders and invoices',async()=>{
 await call(boss,'class.install',{ids:['order','invoice']});
 const w=await call(amy,'connection.connect',{source:'woocommerce',secret:'ck_made_up_123456:cs_made_up_123456',settings:{site:'shop.acme1.example'}});assert.deepEqual(w.feeds,['order-woocommerce.amy']);
 const q=await call(amy,'connection.connect',{source:'quickbooks',secret:'eyJ-made-up-token-1234567890',settings:{realm:'4620816365000000000'}});assert.deepEqual(q.feeds,['invoice-quickbooks.amy']);
 const due=await call(dana,'feed.due',{limit:50});assert.deepEqual(due.ran.filter(x=>x.error),[]);
 const of=async kind=>Object.fromEntries((await db.query('select id, readers, data from objects where kind=$1 order by id',[kind])).rows.map(r=>[r.id,r]));
 const od=await of('order');assert.deepEqual(Object.keys(od),['amy:woocommerce:701','amy:woocommerce:702','amy:woocommerce:703']);assert.deepEqual(od['amy:woocommerce:701'].readers,['amy']);const a=od['amy:woocommerce:701'].data;
 assert.deepEqual({n:a.number,p:String(a.placed_at).slice(0,10),s:a.status,t:a.total,d:a.discounts,sh:a.shipping,c:a.customer_id,cn:a.customer_name,ce:a.customer_email,co:a.country,cur:a.currency},{n:'701',p:'2026-11-02',s:'processing',t:30,d:5,sh:10,c:'25',cn:'John Doe',ce:'john.doe@shop.example',co:'FR',cur:'EUR'});
 assert.ok(!od['amy:woocommerce:702'].data.customer_id,'a guest order (customer 0) names no customer');
 const iv=await of('invoice');assert.deepEqual(Object.keys(iv),['amy:quickbooks:1','amy:quickbooks:2','amy:quickbooks:3']);const i=iv['amy:quickbooks:1'].data;
 assert.deepEqual({n:i.number,c:i.customer,ci:i.customer_id,e:i.customer_email,is:String(i.issued_at).slice(0,10),du:String(i.due_at).slice(0,10),t:i.total,x:i.tax,b:i.balance,s:i.status,cur:i.currency},{n:'101',c:'Odd Store',ci:'21',e:'buyer@store.example',is:'2026-11-01',du:'2020-01-01',t:400,x:20,b:400,s:'overdue',cur:'USD'});
 assert.equal(iv['amy:quickbooks:3'].data.status,'paid');assert.ok(asked.every(u=>!/made_up_123456|made-up-token/.test(u)),'no key is in an address');
});

test('what is owed by how late, and the pages made ready, work on those classes as they are',async()=>{
 await call(refine,'job.install',{id:'refine.aging',params:{class:'invoice',due:'due_at',amount:'balance',by:'customer'},every:'off'});
 const r=await call(refine,'job.run',{id:'refine.aging_invoice'});assert.equal(r.error,undefined,JSON.stringify(r).slice(0,500));assert.deepEqual({t:r.returned.total,o:r.returned.overdue},{t:550,o:400});
 const f=(await call(refine,'finding.list',{where:{about:'invoice'},limit:20})).rows;assert.match(f.map(x=>x.says).join('\n'),/Odd Store/);
 const pg=await call(out,'page.install',{id:'monthly',params:{class:'order',value:'total'},audience:'members'});const shown=await call(amy,'page.show',{id:pg.made[0].id});
 assert.deepEqual(shown.blocks[0].rows,[{placed_at_month:'2026-11',total:80},{placed_at_month:'2026-12',total:70}]);
 const st=await call(out,'page.install',{id:'stages',params:{class:'invoice',by:'status',value:'balance'},audience:'members'});const sv=await call(amy,'page.show',{id:st.made[0].id});
 assert.deepEqual(sv.blocks[0].rows,[{status:'overdue',balance:400},{status:'open',balance:150},{status:'paid',balance:0}]);assert.equal(sv.blocks[3].rows[0].number,'101');
 assert.deepEqual((await call(bob,'page.show',{id:st.made[0].id})).blocks[0].rows,[]);assert.deepEqual((await call(bob,'page.show',{id:pg.made[0].id})).blocks[0].rows,[]);
});
