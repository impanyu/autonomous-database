import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from '../../sources/tests/_emit.mjs';
// The whole way from a connected shop to what its owner asks of it: the real code of Shopify and the real classes
// order, customer and product with their feeds, then the jobs and pages made ready for them. Only the door out is a
// stand-in that answers as Shopify documents. All names are made up.
process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
const {at}=scratch('class-shop-test',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const real=lib.sourceLibrary(),packs=cls.classLibrary();
const bag=amount=>({shopMoney:{amount:String(amount),currencyCode:'CAD'}});
const order=(n,day,total,who)=>({id:'gid://shopify/Order/'+n,legacyResourceId:String(n),name:'#'+n,createdAt:day+'T10:00:00Z',processedAt:day+'T10:00:01Z',updatedAt:day+'T11:00:00Z',cancelledAt:null,closedAt:null,cancelReason:null,displayFinancialStatus:'PAID',displayFulfillmentStatus:'FULFILLED',
 currencyCode:'CAD',test:false,sourceName:'web',tags:[],note:null,email:who?who[2]:null,subtotalLineItemsQuantity:2,totalPriceSet:bag(total),subtotalPriceSet:bag(total),totalTaxSet:bag(0),totalShippingPriceSet:bag(0),totalDiscountsSet:bag(0),totalRefundedSet:bag(0),
 customer:who?{id:'gid://shopify/Customer/'+who[0],displayName:who[1],defaultEmailAddress:{emailAddress:who[2]}}:null,shippingAddress:{city:'Ottawa',provinceCode:'ON',countryCodeV2:'CA'}});
const JEN=[77,'Jenny Rosen','jenny@shop.example'],SAM=[78,'Sam Lee','sam@shop.example'];
const customer=(w,n,spent)=>({id:'gid://shopify/Customer/'+w[0],legacyResourceId:String(w[0]),displayName:w[1],firstName:w[1].split(' ')[0],lastName:w[1].split(' ')[1],createdAt:'2026-09-01T00:00:00Z',updatedAt:'2026-12-03T00:00:00Z',numberOfOrders:String(n),state:'ENABLED',verifiedEmail:true,tags:[],note:null,locale:'en-CA',taxExempt:false,
 amountSpent:{amount:String(spent),currencyCode:'CAD'},defaultEmailAddress:{emailAddress:w[2],marketingState:'SUBSCRIBED'},defaultPhoneNumber:null,defaultAddress:{city:'Ottawa',provinceCode:'ON',countryCodeV2:'CA',zip:'K1A 0B1'}});
const product={id:'gid://shopify/Product/501',legacyResourceId:'501',title:'Snowboard',handle:'snowboard',status:'ACTIVE',vendor:'Snowdevil',productType:'snowboard',tags:['winter'],createdAt:'2026-01-05T00:00:00Z',updatedAt:'2026-02-01T00:00:00Z',publishedAt:'2026-01-06T00:00:00Z',totalInventory:42,tracksInventory:true,hasOnlyDefaultVariant:false,isGiftCard:false,
 onlineStoreUrl:'https://my-shop.example.com/products/snowboard',variantsCount:{count:3},category:{name:'Snowboards'},priceRangeV2:{minVariantPrice:{amount:'499.0',currencyCode:'CAD'},maxVariantPrice:{amount:'699.95'}}};
const LISTS={orders:[order(1001,'2026-10-05',100,JEN),order(1002,'2026-10-20',40,SAM),order(1003,'2026-11-07',150,JEN),order(1004,'2026-11-21',25,null),order(1005,'2026-12-02',200,JEN),order(1006,'2026-12-03',60,SAM)],customers:[customer(JEN,3,450),customer(SAM,2,100)],products:[product]};
const asked=[];const door={post:async(url,body)=>{asked.push(url);assert.equal(url,'https://my-shop.myshopify.com/admin/api/2026-10/graphql.json');const m=/\{(orders|customers|products)\(/.exec(body.query);if(!m)throw new Error('the stand-in has no answer for '+String(body.query).slice(0,80));
 return {data:{[m[1]]:{nodes:LISTS[m[1]],pageInfo:{hasNextPage:false,endCursor:null}}},extensions:{cost:{requestedQueryCost:10,actualQueryCost:10,throttleStatus:{maximumAvailable:2000,currentlyAvailable:1990,restoreRate:100}}}};}};
const stood=Object.fromEntries(Object.keys(real).filter(id=>[...packs.order.needs,...packs.customer.needs,...packs.product.needs].includes(id)).map(id=>[id,{describe:real[id].describe,run:(op,params,exits)=>real[id].run(op,params,{...exits,http:{...exits.http,...door}})}]));
app.install({sources:stood,packs:Object.fromEntries(['order','customer','product'].map(id=>[id,packs[id]]))});
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana'),refine=layers.callerFor('refine','user:admin'),out=layers.callerFor('io_out','user:admin');const call=(c,t,a)=>o.callTool(db,c,t,a);
const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'},bob={writes:[],sees:['io_out'],by:'user:bob',user:'bob'};

test('a connected shop fills its user\'s orders, customers and products',async()=>{
 await call(boss,'class.install',{ids:['order','customer','product']});
 const c=await call(amy,'connection.connect',{source:'shopify',secret:'shpat_made_up_1234567890',settings:{shop:'my-shop'}});assert.deepEqual(c.feeds.sort(),['customer-shopify.amy','order-shopify.amy','product-shopify.amy']);
 const due=await call(dana,'feed.due',{limit:50});assert.deepEqual(due.ran.filter(x=>x.error),[]);
 const of=async kind=>Object.fromEntries((await db.query('select id, readers, data from objects where kind=$1 order by id',[kind])).rows.map(r=>[r.id,r]));
 const od=await of('order');assert.equal(Object.keys(od).length,6);assert.deepEqual(od['amy:shopify:1001'].readers,['amy']);const a=od['amy:shopify:1001'].data;
 assert.deepEqual({n:a.number,p:String(a.placed_at).slice(0,10),s:a.status,f:a.fulfillment,t:a.total,i:a.items,c:a.customer_id,cn:a.customer_name,ce:a.customer_email,co:a.country},{n:'#1001',p:'2026-10-05',s:'paid',f:'fulfilled',t:100,i:2,c:'77',cn:'Jenny Rosen',ce:'jenny@shop.example',co:'CA'});
 assert.ok(!od['amy:shopify:1004'].data.customer_id,'a guest order names no customer');
 const cu=await of('customer');assert.deepEqual(Object.keys(cu),['amy:shopify:77','amy:shopify:78']);const j=cu['amy:shopify:77'].data;assert.deepEqual({n:j.name,e:j.email,o:j.orders,s:j.spent,c:j.country,since:String(j.since).slice(0,10)},{n:'Jenny Rosen',e:'jenny@shop.example',o:3,s:450,c:'CA',since:'2026-09-01'});
 const pr=(await of('product'))['amy:shopify:501'].data;assert.deepEqual({n:pr.name,s:pr.status,k:pr.kind,p:pr.price,st:pr.stock},{n:'Snowboard',s:'active',k:'snowboard',p:499,st:42});
});

test('the jobs and pages made ready work on the shop\'s classes as they are',async()=>{
 await call(refine,'job.install',{id:'refine.customers',params:{class:'order',customer:'customer_id',date:'placed_at',amount:'total'},every:'off'});
 const r=await call(refine,'job.run',{id:'refine.customers_order'});assert.equal(r.error,undefined,JSON.stringify(r).slice(0,500));assert.equal(r.returned.customers,2,'the guest order is left out, not counted as a customer');assert.equal(r.returned.as_of,'2026-12-03');
 await call(refine,'job.install',{id:'refine.cohorts',params:{class:'order',customer:'customer_id',date:'placed_at'},every:'off'});
 const h=await call(refine,'job.run',{id:'refine.cohorts_order'});assert.equal(h.error,undefined,JSON.stringify(h).slice(0,500));assert.deepEqual({c:h.returned.customers,n:h.returned.cohorts},{c:2,n:1});
 await call(refine,'job.install',{id:'refine.best_sellers',params:{class:'customer',item:'name',value:'spent'},every:'off'});
 const b=await call(refine,'job.run',{id:'refine.best_sellers_customer'});assert.equal(b.error,undefined,JSON.stringify(b).slice(0,500));assert.equal(b.returned.items,2);
 const pg=await call(out,'page.install',{id:'monthly',params:{class:'order',value:'total'},audience:'members'});const shown=await call(amy,'page.show',{id:pg.made[0].id});
 assert.deepEqual(shown.blocks[0].rows,[{placed_at_month:'2026-10',total:140},{placed_at_month:'2026-11',total:175},{placed_at_month:'2026-12',total:260}]);assert.deepEqual([shown.blocks[1].rows[0].total,shown.blocks[1].rows[0].counted],[575,6]);
 const his=await call(bob,'page.show',{id:pg.made[0].id});assert.deepEqual(his.blocks[0].rows,[]);
 const site=await call(out,'page.install',{id:'site',params:{class:'customer'},audience:'members'});assert.ok(site.made.length>=2);const ls=await call(amy,'page.show',{id:'customer_list'});assert.equal(ls.blocks[0].rows.length,2);const one=await call(amy,'page.show',{id:'customer_page',params:{id:'amy:shopify:77'}});assert.match(JSON.stringify(one.blocks[0].rows),/Jenny Rosen/);
 assert.equal((await call(bob,'page.show',{id:'customer_list'})).blocks[0].rows.length,0);assert.doesNotMatch(JSON.stringify((await call(bob,'page.show',{id:'customer_page',params:{id:'amy:shopify:77'}})).blocks),/Jenny/);
});
