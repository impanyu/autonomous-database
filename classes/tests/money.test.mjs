import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from '../../sources/tests/_emit.mjs';
// The whole way from a connected payment account and bank ledger to what a business asks of them: the real code of
// Stripe and Xero and the real classes subscription and money_movement with their feeds, then the jobs and the page
// made ready for them. Only the door out is a stand-in that answers as the publishers document. All names are made up.
process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
const {at}=scratch('class-money-test',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const real=lib.sourceLibrary(),packs=cls.classLibrary();
const s=d=>Date.parse(d+'T12:00:00Z')/1000,ms=d=>'/Date('+Date.parse(d+'T00:00:00Z')+'+0000)/';
const sub=(id,customer,unit,interval,start,ended)=>({id,object:'subscription',cancel_at:null,cancel_at_period_end:false,canceled_at:ended?s(ended):null,collection_method:'charge_automatically',created:s(start),currency:'usd',customer,ended_at:ended?s(ended):null,
 items:{object:'list',data:[{id:'si_'+id,object:'subscription_item',created:s(start),current_period_start:s(start),current_period_end:s(start)+2592000,price:{id:'price_'+id,object:'price',active:true,currency:'usd',product:'prod_made_up',recurring:{interval,interval_count:1,usage_type:'licensed'},type:'recurring',unit_amount:unit},quantity:1}],has_more:false},latest_invoice:null,livemode:false,start_date:s(start),status:ended?'canceled':'active',trial_end:null,trial_start:null});
const txn=(id,day,cents,type)=>({id,object:'balance_transaction',amount:cents,available_on:s(day),balance_type:'payments',created:s(day),currency:'usd',description:type+' made up',exchange_rate:null,fee:0,fee_details:[],net:cents,reporting_category:type,source:null,status:'available',type});
const line=(id,day,type,total,ref)=>({BankTransactionID:id,Type:type,Status:'AUTHORISED',Contact:{ContactID:'con-1',Name:'Made Up Ltd'},BankAccount:{AccountID:'acc-1',Code:'090',Name:'Business Bank'},DateString:day+'T00:00:00',Date:ms(day),Reference:ref,SubTotal:String(total),TotalTax:'0.00',Total:String(total),CurrencyCode:'USD',IsReconciled:true,UpdatedDateUTC:ms(day)});
const ANSWERS=[
 [/api\.stripe\.com\/v1\/subscriptions\?/,{object:'list',url:'/v1/subscriptions',has_more:false,data:[sub('sub_a','cus_1',10000,'month','2026-01-10',null),sub('sub_b','cus_2',120000,'year','2026-02-01','2026-04-15')]}],
 [/api\.stripe\.com\/v1\/balance_transactions\?/,{object:'list',url:'/v1/balance_transactions',has_more:false,data:[txn('txn_1','2026-01-05',500000,'charge'),txn('txn_2','2026-01-20',-900000,'payout'),txn('txn_3','2026-02-03',600000,'charge'),txn('txn_4','2026-03-02',400000,'charge'),txn('txn_5','2026-03-31',-800000,'payout')]}],
 [/api\.xero\.com\/connections/,[{id:'c-1',tenantId:'tenant-1',tenantType:'ORGANISATION',tenantName:'Made Up Ltd'}]],
 [/api\.xero\.com\/api\.xro\/2\.0\/BankTransactions/,{BankTransactions:[line('bt-1','2026-02-18','SPEND','9000.00','Rent'),line('bt-2','2026-04-10','SPEND','1000.00','Tools')]}]];
const asked=[];const door={json:async url=>{asked.push(url);const hit=ANSWERS.find(([re])=>re.test(url));if(!hit)throw new Error('the stand-in has no answer for '+url);return hit[1];}};
const stood=Object.fromEntries(['stripe','xero','paypal','chargebee'].map(id=>[id,{describe:real[id].describe,run:(op,params,exits)=>real[id].run(op,params,{...exits,http:{...exits.http,...door}})}]));
app.install({sources:stood,packs:Object.fromEntries(['subscription','money_movement'].map(id=>[id,packs[id]]))});
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana'),refine=layers.callerFor('refine','user:admin'),out=layers.callerFor('io_out','user:admin');const call=(c,t,a)=>o.callTool(db,c,t,a);
const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'},bob={writes:[],sees:['io_out'],by:'user:bob',user:'bob'};

test('a connected payment account and bank ledger fill their user\'s subscriptions and money movements',async()=>{
 await call(boss,'class.install',{ids:['subscription','money_movement']});
 const st=await call(amy,'connection.connect',{source:'stripe',secret:'sk_test_made_up_1234567890'});assert.deepEqual(st.feeds.sort(),['money-movement-stripe.amy','subscription-stripe.amy']);
 const xe=await call(amy,'connection.connect',{source:'xero',secret:'xero-token-made-up-1234'});assert.deepEqual(xe.feeds,['money-movement-xero.amy']);
 const due=await call(dana,'feed.due',{limit:50});assert.deepEqual(due.ran.filter(x=>x.error),[]);
 const of=async kind=>Object.fromEntries((await db.query('select id, readers, data from objects where kind=$1 order by id',[kind])).rows.map(r=>[r.id,r]));
 const su=await of('subscription');assert.deepEqual(Object.keys(su),['amy:stripe:sub_a','amy:stripe:sub_b']);assert.deepEqual(su['amy:stripe:sub_a'].readers,['amy']);
 const b=su['amy:stripe:sub_b'].data;assert.deepEqual({c:b.customer_id,s:b.status,a:b.amount,m:b.monthly_amount,i:b.interval,cur:b.currency,since:String(b.since).slice(0,10),end:String(b.ended_at).slice(0,10)},{c:'cus_2',s:'canceled',a:1200,m:100,i:'year',cur:'USD',since:'2026-02-01',end:'2026-04-15'});
 assert.equal(su['amy:stripe:sub_a'].data.monthly_amount,100);assert.ok(!su['amy:stripe:sub_a'].data.ended_at);
 const mv=await of('money_movement');assert.deepEqual(Object.keys(mv),['amy:stripe:txn_1','amy:stripe:txn_2','amy:stripe:txn_3','amy:stripe:txn_4','amy:stripe:txn_5','amy:xero:bt-1','amy:xero:bt-2']);
 assert.deepEqual(['amy:stripe:txn_2','amy:xero:bt-1'].map(k=>{const d=mv[k].data;return [String(d.on).slice(0,10),d.amount,d.kind,d.currency,d.description];}),[['2026-01-20',-9000,'payout','USD','payout made up'],['2026-02-18',-9000,'SPEND','USD','Rent']]);
});

test('recurring revenue, runway and the money page work on those classes as they are',async()=>{
 await call(refine,'job.install',{id:'refine.recurring',params:{class:'subscription',customer:'customer_id',amount:'monthly_amount',start:'since',end:'ended_at'},every:'off'});
 const r=await call(refine,'job.run',{id:'refine.recurring_subscription'});assert.equal(r.error,undefined,JSON.stringify(r).slice(0,500));assert.deepEqual({m:r.returned.mrr,c:r.returned.customers,n:r.returned.months},{m:100,c:1,n:4});
 const f=(await call(refine,'finding.list',{where:{about:'subscription'},limit:20})).rows;assert.match(f.find(x=>x.subject==='2026-03').says,/2026-03: 200 a month from 2 customers/);assert.match(f.find(x=>x.subject==='2026-04').says,/2026-04: 100 a month from 1 customers \(-100\).*lost 100 \(50% of customers\)/);
 await call(refine,'job.install',{id:'refine.runway',params:{class:'money_movement',date:'on',amount:'amount',balance:22000},every:'off'});
 const w=await call(refine,'job.run',{id:'refine.runway_money_movement'});assert.equal(w.error,undefined,JSON.stringify(w).slice(0,500));assert.deepEqual({b:w.returned.burn,m:w.returned.runway_months,o:w.returned.runs_out},{b:3666.67,m:6,o:'2026-10'});
 const pg=await call(out,'page.install',{id:'money',params:{class:'money_movement'},audience:'members'});const shown=await call(amy,'page.show',{id:pg.made[0].id});
 assert.deepEqual(shown.blocks.map(x=>x.show||'table'),['column','numbers','column','column','table','table']);
 assert.deepEqual(shown.blocks[0].rows,[{on_month:'2026-01',net:-4000},{on_month:'2026-02',net:-3000},{on_month:'2026-03',net:-4000},{on_month:'2026-04',net:-1000}]);
 assert.deepEqual(shown.blocks[4].rows.map(x=>[x.kind,x.net]),[['payout',-17000],['SPEND',-10000],['charge',15000]]);assert.deepEqual(shown.blocks[5].rows.map(x=>x.amount),[-9000,-9000,-8000,-1000]);
 const his=await call(bob,'page.show',{id:pg.made[0].id});assert.deepEqual(his.blocks[0].rows,[]);assert.equal(his.blocks[5].rows.length,0);
});
