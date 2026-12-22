import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from '../../sources/tests/_emit.mjs';
// The whole way from a connected account to its user's own objects for six more sources — Mailchimp, Klaviyo, Square,
// PayPal, Google Ads, Google Analytics: the real code of each and the real classes with their feeds, then jobs and
// pages on what they filled. Only the door out is a stand-in that answers in the shapes the publishers document.
process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
const {at}=scratch('class-rest-test',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers'),doors=await at('sources/door');
const real=lib.sourceLibrary(),packs=cls.classLibrary();
const usd=amount=>({amount,currency:'USD'});
const adsRow=(i,date,cost,clicks)=>({customer:{resourceName:'customers/1234567890',id:'1234567890',descriptiveName:'Shop Ltd',currencyCode:'EUR'},campaign:{resourceName:'customers/1234567890/campaigns/'+i,id:String(i),name:'Search '+i,status:'ENABLED',advertisingChannelType:'SEARCH'},segments:{date},metrics:{impressions:String(clicks*30),clicks:String(clicks),costMicros:String(cost*1e6),conversions:4,conversionsValue:320.5}});
const gaReport=rows=>({dimensionHeaders:['date','sessionDefaultChannelGroup'].map(name=>({name})),metricHeaders:['sessions','totalUsers','newUsers','engagedSessions','screenPageViews','keyEvents','totalRevenue'].map(name=>({name,type:name==='totalRevenue'?'TYPE_CURRENCY':'TYPE_INTEGER'})),
 rows:rows.map(([d,m])=>({dimensionValues:d.map(value=>({value})),metricValues:m.map(value=>({value}))})),rowCount:rows.length,metadata:{currencyCode:'EUR',timeZone:'Europe/Paris'},kind:'analyticsData#runReport'});
const pp=(id,day,value,code,fee)=>({transaction_info:{transaction_id:id,transaction_event_code:code,transaction_initiation_date:day+'T10:00:00+0000',transaction_updated_date:day+'T10:00:05+0000',transaction_amount:{currency_code:'USD',value:String(value)},...(fee?{fee_amount:{currency_code:'USD',value:String(fee)}}:{}),transaction_status:'S',transaction_subject:'Order made up',ending_balance:{currency_code:'USD',value:'1000.00'}},
 payer_info:{account_id:'PAYER1',email_address:'payer@buyer.example',payer_name:{given_name:'Pat',surname:'Payer',alternate_full_name:'Pat Payer'},country_code:'US'}});
const asked=[];let paypalAsked=0;
const json=async url=>{asked.push(url);const u=new URL(url),w=u.origin+u.pathname;
 if(w==='https://us19.api.mailchimp.com/3.0/campaigns')return {campaigns:[{id:'mc1',web_id:11,type:'regular',create_time:'2026-11-01T10:00:00+00:00',send_time:'2026-11-02T10:00:00+00:00',status:'sent',emails_sent:1000,long_archive_url:'https://mailchi.mp/made-up',recipients:{list_id:'l1',list_name:'Newsletter',recipient_count:1000},
   settings:{subject_line:'Winter sale',title:'November letter',from_name:'Shop',reply_to:'hi@shop.example'},report_summary:{opens:600,unique_opens:400,open_rate:0.4,clicks:90,subscriber_clicks:60,click_rate:0.06,ecommerce:{total_orders:5,total_spent:300,total_revenue:300}}}],total_items:1};
 if(w==='https://a.klaviyo.com/api/campaigns')return {data:[{type:'campaign',id:'K1',attributes:{created_at:'2026-11-10T00:00:00+00:00',updated_at:'2026-11-12T00:00:00+00:00',definition:{name:'Black Friday',builder:'canvas',archived:false,description:null}},relationships:{'campaign-messages':{data:[{type:'campaign-message',id:'M1'}]}}}],
   included:[{type:'campaign-message',id:'M1',attributes:{created:'2026-11-10T00:00:00+00:00',definition:{name:'Black Friday',status:'Sent',send_options:{send_strategy:'static',send_time:'2026-11-27T09:00:00+00:00'}}}}],links:{self:url,next:null}};
 if(w==='https://a.klaviyo.com/api/metrics')return {data:[{type:'metric',id:'MET1',attributes:{name:'Placed Order'}}]};
 if(w==='https://connect.squareup.com/v2/locations')return {locations:[{id:'L1',name:'Main',status:'ACTIVE'}]};
 if(w==='https://connect.squareup.com/v2/payments'){assert.equal(u.searchParams.get('location_id'),'L1');return {payments:[{id:'sqp1',created_at:'2026-12-01T10:00:00Z',updated_at:'2026-12-01T10:00:05Z',amount_money:usd(2500),tip_money:usd(300),total_money:usd(2800),status:'COMPLETED',source_type:'CARD',card_details:{card:{card_brand:'VISA',last_4:'1111'}},customer_id:'CUST1',buyer_email_address:'bea@buyer.example',order_id:'sqo1',location_id:'L1',receipt_number:'r1'}]};}
 if(w==='https://api-m.paypal.com/v1/reporting/transactions'){assert.equal(u.searchParams.get('fields'),'transaction_info,payer_info');paypalAsked++;return {transaction_details:Date.now()-Date.parse(u.searchParams.get('end_date'))>86400_000?[]:[pp('PP1','2026-12-01',120,'T0006',-3.78),pp('PP2','2026-12-02',-40,'T1107')],total_pages:1,page:1};}
 throw new Error('the stand-in has no answer for '+url);};
const post=async(url,body)=>{asked.push(url);
 if(url==='https://api-m.paypal.com/v1/oauth2/token'){assert.equal(body,'grant_type=client_credentials');return {access_token:'A21-made-up-access',token_type:'Bearer',expires_in:32400};}
 if(url==='https://a.klaviyo.com/api/campaign-values-reports')return {data:{type:'campaign-values-report',attributes:{results:[{groupings:{campaign_id:'K1',campaign_message_id:'M1',send_channel:'email'},statistics:{recipients:2000,delivered:1950,opens:900,opens_unique:780,open_rate:0.4,clicks:150,clicks_unique:117,click_rate:0.06,unsubscribes:4,bounced:50}}]}}};
 if(url==='https://connect.squareup.com/v2/orders/search'){assert.deepEqual(body.location_ids,['L1']);return {orders:[{id:'sqo1',location_id:'L1',state:'COMPLETED',source:{name:'Point of Sale'},total_money:usd(2800),total_tax_money:usd(200),total_discount_money:usd(0),total_tip_money:usd(300),line_items:[{uid:'a',name:'Thing',quantity:'2'},{uid:'b',name:'Other',quantity:'1'}],customer_id:'CUST1',
   created_at:'2026-12-01T09:59:00Z',updated_at:'2026-12-01T10:00:05Z',closed_at:'2026-12-01T10:00:05Z',fulfillments:[{type:'PICKUP',state:'COMPLETED',pickup_details:{recipient:{display_name:'Bea Buyer',email_address:'bea@buyer.example',address:{locality:'Austin',country:'US'}}}}]}]};}
 if(url==='https://googleads.googleapis.com/v26/customers/1234567890/googleAds:search')return body.pageToken?{results:[]}:{results:[adsRow(1,'2026-12-01',45.67,300),adsRow(1,'2026-12-02',20,100),adsRow(2,'2026-12-01',80,90)],fieldMask:'campaign.id'};
 if(url==='https://analyticsdata.googleapis.com/v1beta/properties/2000:runReport')return gaReport(body.offset&&body.offset!=='0'?[]:[[['20261201','Organic Search'],['120','100','40','90','300','7','512.5']],[['20261201','Direct'],['30','28','5','20','61','0','0']],[['20261202','Organic Search'],['150','120','50','100','320','9','600']]]);
 throw new Error('the stand-in has no answer for '+url);};
const door={text:async url=>{throw new Error('the stand-in has no page for '+url);},post,download:async url=>{throw new Error('nothing is downloaded: '+url);}};
const IDS=['mailchimp','klaviyo','square','paypal','google_ads','google_analytics'],PACKS=['email_campaign','order','payment','money_movement','ad_result','web_traffic'];
const need=[...new Set(PACKS.flatMap(p=>packs[p].needs))];
const stood=Object.fromEntries(need.map(id=>[id,{describe:real[id].describe,run:(op,params,exits)=>doors.throughDoor(door,()=>real[id].run(op,params,{...exits,http:{...exits.http,json,post}}))}]));
app.install({sources:stood,packs:Object.fromEntries(PACKS.map(id=>[id,packs[id]]))});
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana'),refine=layers.callerFor('refine','user:admin'),out=layers.callerFor('io_out','user:admin');const call=(c,t,a)=>o.callTool(db,c,t,a);
const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'},bob={writes:[],sees:['io_out'],by:'user:bob',user:'bob'};
const of=async kind=>Object.fromEntries((await db.query('select id, readers, data from objects where kind=$1 order by id',[kind])).rows.map(r=>[r.id,r]));

test('six more connected accounts fill their user\'s campaigns, orders, payments, money movements, advert results and web traffic',async()=>{
 await call(boss,'class.install',{ids:PACKS});
 const C={mailchimp:['mc-key-made-up-123456-us19',{dc:'us19'}],klaviyo:['pk_made_up_1234567890',{}],square:['EAAA-made-up-token-123456',{}],paypal:['client-made-up-1234:secret-made-up-1234',{}],google_ads:['ya29.made-up-ads-token-123',{customer:'1234567890'}],google_analytics:['ya29.made-up-ga-token-1234',{property:'2000'}]};
 const feeds={};for(const id of IDS){const r=await call(amy,'connection.connect',{source:id,secret:C[id][0],...(Object.keys(C[id][1]).length?{settings:C[id][1]}:{})});feeds[id]=r.feeds.sort();}
 assert.deepEqual(feeds,{mailchimp:['email-campaign-mailchimp.amy'],klaviyo:['email-campaign-klaviyo.amy'],square:['order-square.amy','payment-square.amy'],paypal:['money-movement-paypal.amy','payment-paypal.amy'],google_ads:['ad-result-google-ads.amy'],google_analytics:['web-traffic-google-analytics.amy']});
 const due=await call(dana,'feed.due',{limit:50});assert.deepEqual(due.ran.filter(x=>x.error),[]);
 const ec=await of('email_campaign');assert.deepEqual(Object.keys(ec),['amy:klaviyo:K1','amy:mailchimp:mc1']);assert.deepEqual(ec['amy:mailchimp:mc1'].readers,['amy']);
 const m=ec['amy:mailchimp:mc1'].data;assert.deepEqual({n:m.name,s:m.subject,st:m.status,a:m.audience,at:String(m.sent_at).slice(0,10),r:m.recipients,o:m.opens,c:m.clicks,or:m.open_rate,cr:m.click_rate},{n:'November letter',s:'Winter sale',st:'sent',a:'Newsletter',at:'2026-11-02',r:1000,o:400,c:60,or:0.4,cr:0.06});
 const k=ec['amy:klaviyo:K1'].data;assert.deepEqual({n:k.name,st:k.status,at:String(k.sent_at).slice(0,10),r:k.recipients,o:k.opens,c:k.clicks,or:k.open_rate,cr:k.click_rate},{n:'Black Friday',st:'Sent',at:'2026-11-27',r:2000,o:780,c:117,or:0.4,cr:0.06});
 const od=(await of('order'))['amy:square:sqo1'].data;assert.deepEqual({p:String(od.placed_at).slice(0,10),s:od.status,f:od.fulfillment,t:od.total,x:od.tax,d:od.discounts,i:od.items,c:od.customer_id,cn:od.customer_name,ce:od.customer_email,ci:od.city,co:od.country,cur:od.currency},{p:'2026-12-01',s:'completed',f:'completed',t:28,x:2,d:0,i:3,c:'CUST1',cn:'Bea Buyer',ce:'bea@buyer.example',ci:'Austin',co:'US',cur:'USD'});
 const pay=await of('payment');assert.deepEqual(Object.keys(pay),['amy:paypal:PP1','amy:square:sqp1']);
 const sp=pay['amy:square:sqp1'].data;assert.deepEqual({at:String(sp.made_at).slice(0,10),a:sp.amount,cur:sp.currency,s:sp.status,c:sp.customer_id,e:sp.customer_email,by:sp.paid_by},{at:'2026-12-01',a:28,cur:'USD',s:'completed',c:'CUST1',e:'bea@buyer.example',by:'card'});
 const ppay=pay['amy:paypal:PP1'].data;assert.deepEqual({at:String(ppay.made_at).slice(0,10),a:ppay.amount,cur:ppay.currency,s:ppay.status,c:ppay.customer_id,n:ppay.customer_name,e:ppay.customer_email,co:ppay.country,d:ppay.description},{at:'2026-12-01',a:120,cur:'USD',s:'succeeded',c:'PAYER1',n:'Pat Payer',e:'payer@buyer.example',co:'US',d:'Order made up'});
 const mv=await of('money_movement');assert.deepEqual(Object.keys(mv),['amy:paypal:PP1','amy:paypal:PP2']);assert.ok(paypalAsked>=13+1,'a year of movements is asked for, a month at a time');assert.deepEqual([mv['amy:paypal:PP1'].data.amount,mv['amy:paypal:PP1'].data.fee,mv['amy:paypal:PP1'].data.kind,mv['amy:paypal:PP2'].data.amount],[120,-3.78,'T0006',-40]);
 const ads=Object.values(await of('ad_result'));assert.equal(ads.length,3);const g=ads.find(r=>r.data.campaign==='Search 1'&&String(r.data.day).startsWith('2026-12-01')).data;
 assert.deepEqual({ch:g.channel,ac:g.account,s:g.spend,i:g.impressions,c:g.clicks,v:g.conversions,r:g.revenue,cur:g.currency},{ch:'Google Ads',ac:'Shop Ltd',s:45.67,i:9000,c:300,v:4,r:320.5,cur:'EUR'});
 const wt=Object.values(await of('web_traffic'));assert.equal(wt.length,3);const t=wt.find(r=>r.data.channel==='Organic Search'&&String(r.data.day).startsWith('2026-12-02')).data;
 assert.deepEqual({p:t.property,s:t.sessions,u:t.users,n:t.new_users,v:t.conversions,r:t.revenue,cur:t.currency},{p:'2000',s:150,u:120,n:50,v:9,r:600,cur:'EUR'});
 assert.ok(asked.every(u=>!/made-up|made_up/.test(u)),'no key or token is in an address');
});

test('the adverts job and pages work on what those accounts filled; another member sees none of it',async()=>{
 await call(refine,'job.install',{id:'refine.adverts',params:{class:'ad_result',by:['channel','campaign'],spend:'spend',clicks:'clicks',impressions:'impressions',conversions:'conversions',revenue:'revenue'},every:'off'});
 const r=await call(refine,'job.run',{id:'refine.adverts_ad_result'});assert.equal(r.error,undefined,JSON.stringify(r).slice(0,500));assert.deepEqual({g:r.returned.groups,s:r.returned.spend},{g:2,s:145.67});
 const pg=await call(out,'page.install',{id:'monthly',params:{class:'web_traffic',value:'sessions'},audience:'members'});const shown=await call(amy,'page.show',{id:pg.made[0].id});assert.deepEqual(shown.blocks[0].rows,[{day_month:'2026-12',sessions:300}]);
 const top=await call(out,'page.install',{id:'top',params:{class:'email_campaign',value:'recipients'},audience:'members'});const tv=await call(amy,'page.show',{id:top.made[0].id});assert.match(JSON.stringify(tv.blocks[0].rows[0]),/Black Friday/);
 for(const id of [pg.made[0].id,top.made[0].id])assert.deepEqual((await call(bob,'page.show',{id})).blocks[0].rows,[]);
});
