import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The refinery's tools for running a business (refine-business.ts).
const {at}=scratch('refine-business-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});test.after(()=>db.close());
const c=layers.callerFor('refine','agent:refine'),t=(tool,a)=>o.callTool(db,c,tool,a);
const d=n=>new Date(Date.UTC(2026,0,1)+n*86400000).toISOString().slice(0,10);

test('customers by how lately, how often and how much; cohorts that stay or go',async()=>{
 const orders=[];
 for(let i=0;i<12;i++)orders.push({who:'ann',day:d(i*10),total:200});             // often, lately, much
 orders.push({who:'bob',day:d(2),total:30});                                        // once, long ago
 for(let i=0;i<6;i++)orders.push({who:'cy',day:d(i*5),total:150});                 // was often, then stopped (last on day 25)
 orders.push({who:'di',day:d(108),total:40});                                       // new
 for(let i=0;i<3;i++)orders.push({who:'ed',day:d(40+i*30),total:60});
 for(const w of ['f1','f2','f3','f4','f5'])orders.push({who:w,day:d(50),total:20},{who:w,day:d(80),total:20});
 const r=await t('biz.customers',{rows:orders,customer:'who',date:'day',amount:'total'});
 assert.equal(r.customers,10);assert.equal(r.as_of,d(110));const by=Object.fromEntries(r.rows.map(x=>[x.who,x]));
 assert.equal(by.ann.kind,'champion');assert.equal(by.ann.frequency,12);assert.equal(by.ann.monetary,2400);assert.equal(by.ann.recency_days,0);assert.equal(by.ann.usual_gap_days,10);assert.equal(by.ann.overdue,0);
 assert.equal(by.bob.kind,'lost');assert.equal(by.bob.usual_gap_days,null);assert.equal(by.di.kind,'new');
 assert.ok(['at risk','cannot lose'].includes(by.cy.kind),by.cy.kind);assert.equal(by.cy.overdue,17);          // 85 days since, usually 5 apart
 assert.equal(r.rows[0].who,'ann');assert.equal(r.kinds.reduce((s,k)=>s+k.customers,0),10);
 assert.equal((await t('biz.customers',{rows:orders,customer:'who',date:'day',today:d(120)})).rows.find(x=>x.who==='ann').recency_days,10);
 await assert.rejects(()=>t('biz.customers',{rows:orders.slice(0,3),customer:'who',date:'day'}),/Fewer than two/);
 // ten won in January: six buy again in February, three in March; five won in February: one buys in March
 const rows=[];for(let i=0;i<10;i++){rows.push({c:'j'+i,on:'2026-01-10',amt:10});if(i<6)rows.push({c:'j'+i,on:'2026-02-11',amt:10});if(i<3)rows.push({c:'j'+i,on:'2026-03-12',amt:10});}
 for(let i=0;i<5;i++){rows.push({c:'k'+i,on:'2026-02-03',amt:20});if(i<1)rows.push({c:'k'+i,on:'2026-03-04',amt:20});}
 const k=await t('biz.cohorts',{rows,customer:'c',date:'on',amount:'amt'});assert.equal(k.customers,15);
 assert.deepEqual(k.cohorts,[{cohort:'2026-01',size:10,retention:[1,0.6,0.3],spent:[100,60,30]},{cohort:'2026-02',size:5,retention:[1,0.2],spent:[100,20]}]);
 assert.deepEqual(k.typical,[1,round4(7/15),0.3]);assert.equal(k.rows.length,5);assert.deepEqual(k.rows[1],{cohort:'2026-01',period:1,share:0.6,customers:6});
 assert.equal((await t('biz.cohorts',{rows,customer:'c',date:'on',every:'quarter'})).cohorts[0].size,15);
});
function round4(x){return Math.round(x*1e4)/1e4;}
test('where people drop out; which few carry the trade; when to order again',async()=>{
 const ev=[];for(let i=0;i<100;i++){ev.push({u:i,what:'visit',on:d(1)});if(i<40)ev.push({u:i,what:'cart',on:d(2)});if(i<10)ev.push({u:i,what:'paid',on:d(3)});}
 ev.push({u:200,what:'paid',on:d(3)});                 // paid without the steps before: counts for nothing
 ev.push({u:99,what:'cart',on:d(0)});                  // a cart before the visit is not on the way
 const f=await t('biz.funnel',{rows:ev,who:'u',step:'what',steps:['visit','cart','paid'],date:'on'});
 assert.deepEqual(f.rows,[{step:'visit',reached:100,from_before:1,of_all:1,lost:0},{step:'cart',reached:40,from_before:0.4,of_all:0.4,lost:60},{step:'paid',reached:10,from_before:0.25,of_all:0.1,lost:30}]);
 assert.equal(f.most_lost_before,'paid');assert.equal(f.through,0.1);assert.equal((await t('biz.funnel',{rows:ev,who:'u',step:'what',steps:['visit','cart','paid']})).rows[1].reached,41);
 const goods=[{sku:'a',rev:500},{sku:'a',rev:300},{sku:'b',rev:100},{sku:'c',rev:50},{sku:'d',rev:30},{sku:'e',rev:20},{sku:'z',rev:0}];
 const abc=await t('biz.abc',{rows:goods,item:'sku',value:'rev'});assert.equal(abc.total,1000);assert.deepEqual(abc.rows.map(r=>r.sku+r.class),['aA','bB','cB','dC','eC']);assert.equal(abc.rows[0].share,0.8);
 assert.deepEqual(abc.classes[0],{class:'A',items:1,share_of_items:0.2,share_of_value:0.8});
 // four a day, every day: nothing varies, so the point is what goes while waiting; a bursty item needs a cushion
 const sold=[];for(let i=0;i<30;i++){sold.push({sku:'steady',on:d(i),n:4});if(i%10===0)sold.push({sku:'bursty',on:d(i),n:30});}
 const ro=await t('biz.reorder',{rows:sold,item:'sku',date:'on',quantity:'n',lead_days:5,days:30,stock:{steady:18,bursty:100}});
 const st=ro.rows.find(r=>r.sku==='steady'),bu=ro.rows.find(r=>r.sku==='bursty');assert.equal(st.per_day,4);assert.equal(st.safety_stock,0);assert.equal(st.reorder_point,20);assert.equal(st.days_left,4.5);assert.equal(st.order_now,true);
 assert.equal(bu.per_day,3);assert.ok(bu.safety_stock>25);assert.equal(bu.reorder_point,15+bu.safety_stock);assert.equal(bu.order_now,false);assert.equal(ro.order_now,1);assert.equal(ro.rows[0].sku,'steady');
 await assert.rejects(()=>t('biz.reorder',{rows:sold,item:'sku',date:'on',quantity:'n'}),/lead_days/);
});
test('what adverts bring back; which payment belongs to which order',async()=>{
 const ads=[{ch:'search',day:d(1),cost:100,shown:10000,clicks:200,sales:10,rev:500,fresh:5},{ch:'search',day:d(2),cost:100,shown:10000,clicks:200,sales:10,rev:500,fresh:5},{ch:'social',day:d(1),cost:300,shown:100000,clicks:300,sales:3,rev:150,fresh:3}];
 const a=await t('biz.ads',{rows:ads,by:'ch',spend:'cost',impressions:'shown',clicks:'clicks',conversions:'sales',revenue:'rev',customers:'fresh'});
 assert.deepEqual(a.rows[0],{ch:'social',spend:300,impressions:100000,clicks:300,conversions:3,revenue:150,customers:3,ctr:0.003,cpc:1,cpm:3,cvr:0.01,cpa:100,roas:0.5,profit_after_ads:-150,cac:100,share_of_spend:0.6});
 assert.equal(a.rows[1].roas,5);assert.equal(a.rows[1].cac,20);assert.equal(a.total.spend,500);assert.equal(a.total.roas,2.3);assert.deepEqual(a.best[0],{ch:'search',roas:5});
 const only=await t('biz.ads',{rows:ads,spend:'cost',clicks:'clicks'});assert.deepEqual(only,{total:{spend:500,clicks:700,cpc:0.7143}});
 const orders=[{no:'A-1',due:'2026-03-01',sum:120},{no:'A-2',due:'2026-03-02',sum:80},{no:'A-3',due:'2026-03-03',sum:80},{no:'A-4',due:'2026-03-05',sum:55.5},{no:'A-5',due:'2026-03-09',sum:10}];
 const bank=[{memo:'a 1',due:'2026-03-04',sum:119},{memo:'',due:'2026-03-03',sum:80},{memo:'',due:'2026-03-02',sum:80},{memo:'x',due:'2026-03-06',sum:55.5},{memo:'',due:'2026-03-20',sum:10},{memo:'',due:'2026-03-07',sum:999}];
 const r=await t('biz.reconcile',{left:orders.map(x=>({...x,ref:x.no})),right:bank.map(x=>({...x,ref:x.memo})),amount:'sum',date:'due',ref:'ref'});
 assert.equal(r.matched,4);assert.equal(r.by_ref,1);assert.equal(r.differing,1);assert.equal(r.pairs[0].difference,1);                       // A-1 found by its reference, a unit short
 const pair=no=>r.pairs.find(p=>p.left.no===no);assert.equal(pair('A-2').right.due,'2026-03-02');assert.equal(pair('A-3').right.due,'2026-03-03');assert.equal(pair('A-4').days_apart,1);
 assert.deepEqual(r.left_over.left.map(x=>x.no),['A-5']);assert.equal(r.only_right,2);assert.equal(r.only_right_amount,1009);                 // the ten came eleven days late: not matched
 assert.equal((await t('biz.reconcile',{left:orders,right:bank,amount:'sum',date:'due',days:14})).matched,4);
});

test('aged debt: what is owed by how long it is overdue, for all and by customer',async()=>{
 const rows=[{who:'Ann',due:'2026-12-30',left:100},{who:'Ann',due:'2026-12-12',left:50},{who:'Bo',due:'2026-11-01',left:300},{who:'Bo',due:'2026-08-01',left:40},{who:'Cy',due:'2026-10-10',left:25},{who:'Cy',due:null,left:9},{who:'Cy',due:'2026-12-22',left:5}];
 const r=await t('biz.aging',{rows,due:'due',amount:'left',today:'2026-12-22',by:'who'});
 assert.equal(r.total,520);assert.equal(r.overdue,415);assert.equal(r.oldest_days,143);assert.equal(r.left_out,1);
 assert.deepEqual(r.bands.map(b=>[b.band,b.amount,b.rows]),[['not_due',105,2],['1-30',50,1],['31-60',300,1],['61-90',25,1],['over_90',40,1]]);
 assert.deepEqual(r.rows.map(x=>[x.who,x.overdue,x.oldest_days]),[['Bo',340,143],['Ann',50,10],['Cy',25,73]]);assert.equal(r.rows[0]['31-60'],300);
 assert.deepEqual((await t('biz.aging',{rows,due:'due',amount:'left',today:'2026-12-22',edges:[14]})).bands.map(b=>b.band),['not_due','1-14','over_14']);
 await assert.rejects(t('biz.aging',{rows,due:'due',amount:'left'}),/today is a date/);
});
test('how long they stay: those still there count for as long as they were seen, so the young are not taken for the lost',async()=>{
 // ten began on 1 January: two left after 10 days, three after 100; five are still there on day 200. Ten more began 20 days ago, all still there
 const old=Array.from({length:10},(_,i)=>({plan:'old',began:'2026-01-01',left:i<2?'2026-01-11':i<5?'2026-04-11':null}));const young=Array.from({length:10},()=>({plan:'new',began:'2026-06-30',left:null}));
 const r=await t('biz.lifetime',{rows:[...old,...young],start:'began',end:'left',by:'plan',today:'2026-07-20',at:[30,150,365]});
 assert.equal(r.began,20);assert.equal(r.ended,5);assert.equal(r.still_at_30,0.9);assert.equal(r.still_at_365,null);
 // 18 of 20 after day 10 (0.9); by day 100 only the ten old ones are still seen: 3 of the 8 left → 0.9 × 5/8
 assert.equal(r.still_at_150,0.5625);assert.equal(r.median_days,null);
 const o=r.rows.find(x=>x.plan==='old'),n=r.rows.find(x=>x.plan==='new');assert.equal(o.still_at_150,0.5);assert.equal(o.median_days,100);assert.equal(n.still_at_30,null);assert.equal(n.ended,0);
});

test('money over time and against plan: worth, a loan, a variance split into quantity and price',async()=>{
 const w=await t('biz.worth',{flows:[-1000,500,500,500],rate:0.1});assert.equal(w.sum,500);assert.equal(w.worth_today,243.426);assert.ok(Math.abs(w.rate_of_return-0.2338)<0.0005);assert.equal(w.back_after,2);
 assert.equal((await t('biz.worth',{flows:[-100,60,60]})).back_after,1.67);assert.equal((await t('biz.worth',{flows:[100,50]})).rate_of_return,null);assert.match((await t('biz.worth',{flows:[-100,300,-250]})).note,/change sign 2 times/);
 assert.equal((await t('biz.worth',{rows:[{v:-200},{v:110},{v:121}],amount:'v',rate:0.1})).worth_today,0);
 const l=await t('biz.loan',{amount:10000,rate:0.06,periods:12});assert.equal(l.payment,860.66);assert.equal(l.rows.length,12);assert.equal(l.rows[0].interest,50);assert.equal(l.rows[11].left,0);assert.equal(l.interest,327.97);
 assert.equal((await t('biz.loan',{amount:1200,rate:0,periods:12})).payment,100);const by=await t('biz.loan',{amount:10000,rate:0.06,payment:900});assert.equal(by.periods,12);assert.ok(by.rows[11].payment<900);assert.equal(by.rows[11].left,0);
 await assert.rejects(t('biz.loan',{amount:10000,rate:0.12,payment:90}),/does not cover the interest/);
 const rows=[{dept:'North',sold:120,meant:100,price:9,list:10},{dept:'South',sold:80,meant:100,price:10,list:10},{dept:'North',sold:50,meant:50,price:11,list:10}];
 const v=await t('biz.variance',{rows,actual:'sold',plan:'meant',by:'dept'});assert.equal(v.difference,0);assert.deepEqual(v.rows.map(r=>[r.dept,r.difference]),[['North',20],['South',-20]]);
 const m=await t('biz.variance',{rows,actual:'sold',plan:'meant',by:'dept',price_actual:'price',price_plan:'list'});
 assert.equal(m.actual,2430);assert.equal(m.plan,2500);assert.equal(m.difference,-70);assert.equal(m.from_quantity,0);assert.equal(m.from_price,-70);                 // 120 sold a unit cheap, 50 a unit dear
 assert.deepEqual(m.rows.map(r=>[r.dept,r.from_quantity,r.from_price]),[['South',-200,0],['North',200,-70]]);
 await assert.rejects(t('biz.variance',{rows,actual:'sold',plan:'meant',price_actual:'price'}),/go together/);
});

test('biz.breakeven, biz.margin, biz.sample: what must be sold, what is left, how many a trial needs',async()=>{
 const b=await t('biz.breakeven',{fixed:10000,price:50,cost:30,target:5000});assert.equal(b.contribution,20);assert.equal(b.contribution_share,0.4);assert.equal(b.units,500);assert.equal(b.sales,25000);assert.deepEqual(b.target,{profit:5000,units:750,sales:37500});
 assert.equal((await t('biz.breakeven',{fixed:100,price:3,cost:0})).units,34);await assert.rejects(t('biz.breakeven',{fixed:100,price:5,cost:5}),/each one sold loses money/);await assert.rejects(t('biz.breakeven',{price:5,cost:1}),/fixed is/);
 const rows=[{p:'tea',rev:100,cost:60},{p:'tea',rev:50,cost:30},{p:'cake',rev:80,cost:95},{p:'jam',rev:20,cost:null}];
 const m=await t('biz.margin',{rows,revenue:'rev',cost:'cost',by:'p'});assert.equal(m.n,3);assert.equal(m.skipped,1);assert.equal(m.revenue,230);assert.equal(m.margin,45);assert.equal(m.margin_share,0.1957);
 assert.deepEqual(m.rows.map(r=>[r.p,r.margin]),[['tea',60],['cake',-15]]);assert.deepEqual(m.losing,['cake']);assert.equal(m.rows[0].margin_share,0.4);await assert.rejects(t('biz.margin',{rows:[{a:1}],revenue:'a',cost:'b'}),/No row has a number in both/);
 // the textbook case: 10% to 12% at 95% and 80% needs about 3,840 each
 const s=await t('biz.sample',{rate:0.1,change:0.2});assert.equal(s.rate_hoped,0.12);assert.ok(s.each>3700&&s.each<3950,String(s.each));assert.equal(s.both,2*s.each);
 assert.ok((await t('biz.sample',{rate:0.1,change:0.5})).each<s.each/4);assert.ok((await t('biz.sample',{rate:0.1,change:0.2,power:0.9})).each>s.each);await assert.rejects(t('biz.sample',{rate:4,change:0.1}),/rate is the share/);await assert.rejects(t('biz.sample',{rate:0.9,change:0.5}),/not a share between 0 and 1/);
});

test('biz.pipeline, biz.service: what is open stage by stage and the share won; how fast requests are dealt with and what waits',async()=>{
 const deals=[['Prospecting',1000,10],['Negotiation',4000,0.5],['Negotiation',2000,50],['Closed Won',3000,100],['Closed Won',5000,100],['Closed Lost',2000,0],[null,5,1],['Proposal','x',1]].map(([stage,amount,chance])=>({stage,amount,chance}));
 const p=await t('biz.pipeline',{rows:deals,stage:'stage',amount:'amount',probability:'chance'});
 assert.deepEqual({n:p.n,s:p.skipped,open:p.open,won:p.won,lost:p.lost,wr:p.win_rate,wa:p.win_rate_by_amount},{n:6,s:2,open:{n:3,amount:7000,weighted:3100},won:{n:2,amount:8000,average:4000},lost:{n:1,amount:2000},wr:0.6667,wa:0.8});
 assert.deepEqual(p.stages.map(x=>[x.stage,x.n,x.amount,x.share,x.weighted]),[['Negotiation',2,6000,0.8571,3000],['Prospecting',1,1000,0.1429,100]]);
 const named=await t('biz.pipeline',{rows:[{s:'成交',a:10},{s:'流失',a:5},{s:'洽谈',a:7}],stage:'s',amount:'a',won:['成交'],lost:['流失']});assert.deepEqual({o:named.open,w:named.win_rate},{o:{n:1,amount:7},w:0.5});
 assert.match((await t('biz.pipeline',{rows:[{s:'New',a:1}],stage:'s',amount:'a'})).note,/No deal has ended yet/);await assert.rejects(t('biz.pipeline',{rows:[{s:'New',a:1}],stage:'s',amount:'a',won:'Closed'}),/won is a list of stage names/);await assert.rejects(t('biz.pipeline',{rows:[{s:null,a:1}],stage:'s',amount:'a'}),/No row has both/);
 const tk=[['a','2026-12-01T08:00:00Z','2026-12-01T10:00:00Z','ana'],['b','2026-12-01T08:00:00Z','2026-12-01T12:00:00Z','ana'],['c','2026-12-01T00:00:00Z','2026-12-03T00:00:00Z','ben'],['d','2026-12-02T00:00:00Z',null,'ben'],['e','2026-11-01T00:00:00Z','','ben'],['f',null,null,'ana'],['g','2026-12-02T00:00:00Z','2026-12-01T00:00:00Z','ana']].map(([id,came,done,who])=>({id,came,done,who}));
 const s=await t('biz.service',{rows:tk,opened:'came',closed:'done',by:'who',target_hours:4,today:'2026-12-04'});
 assert.deepEqual({n:s.n,sk:s.skipped,done:s.done,med:s.median_hours,avg:s.average_hours,within:s.within_target,open:s.open,old:s.oldest_days,w:s.waiting},{n:5,sk:2,done:3,med:4,avg:18,within:0.6667,open:2,old:33,w:{under_1_day:0,days_1_to_3:1,days_3_to_7:0,days_7_to_30:0,over_30_days:1}});
 assert.deepEqual(s.rows.map(x=>[x.who,x.done,x.median_hours,x.within_target,x.open]),[['ben',1,48,0,2],['ana',2,3,1,0]]);
 const bare=await t('biz.service',{rows:tk,opened:'came'});assert.deepEqual({done:bare.done,open:bare.open,old:bare.oldest_days},{done:0,open:6,old:31});await assert.rejects(t('biz.service',{rows:[{x:1}],opened:'came'}),/No row has a date/);
});

test('biz.recurring, biz.runway: recurring revenue month by month with what moved it; how long the money lasts',async()=>{
 const subs=[['a',100,'2026-01-10',null],['b',50,'2026-01-20','2026-03-15'],['a',40,'2026-02-05',null],['c',80,'2026-02-11','2026-02-25'],['b',60,'2026-04-02',null],['d','x','2026-01-01',null]].map(([who,fee,from,to])=>({who,fee,from,to}));
 const r=await t('biz.recurring',{rows:subs,customer:'who',amount:'fee',start:'from',end:'to',today:'2026-04-30'});
 assert.deepEqual({n:r.n,s:r.skipped,mrr:r.mrr,arr:r.arr,c:r.customers,avg:r.average},{n:5,s:1,mrr:200,arr:2400,c:2,avg:100});
 assert.deepEqual(r.rows.map(x=>[x.month,x.mrr,x.customers,x.new,x.returned,x.expansion,x.churned,x.net]),[['2026-01',150,2,150,0,0,0,150],['2026-02',190,2,0,0,40,0,40],['2026-03',140,1,0,0,0,50,-50],['2026-04',200,2,0,60,0,0,60]]);
 assert.deepEqual([r.rows[2].customer_churn,r.rows[2].revenue_churn,r.rows[2].churned_customers,r.rows[3].returned_customers],[0.5,0.2632,1,1]);await assert.rejects(t('biz.recurring',{rows:[{who:'a'}],customer:'who',amount:'fee',start:'from'}),/No row has a customer/);
 const cash=[['2026-01-05',5000],['2026-01-20',-9000],['2026-02-03',6000],['2026-02-18',-9000],['2026-03-02',4000],['2026-03-31',-8000],['2026-04-10',-1000],['bad',5]].map(([on,sum])=>({on,sum}));
 const w=await t('biz.runway',{rows:cash,date:'on',amount:'sum',balance:22000});
 assert.deepEqual({u:w.months_used,i:w.average_in,o:w.average_out,n:w.average_net,b:w.burn,m:w.runway_months,out:w.runs_out,s:w.skipped},{u:['2026-01','2026-02','2026-03'],i:5000,o:8666.67,n:-3666.67,b:3666.67,m:6,out:'2026-10',s:1});
 assert.equal(w.rows.at(-1).part,true);assert.deepEqual(w.rows[0],{month:'2026-01',in:5000,out:9000,net:-4000});
 const fine=await t('biz.runway',{rows:[{on:'2026-01-05',sum:900},{on:'2026-01-31',sum:-100}],date:'on',amount:'sum',balance:10});assert.equal(fine.runway_months,null);assert.match(fine.note,/does not run out/);
 await assert.rejects(t('biz.runway',{rows:[{on:'2026-01-05',sum:-900}],date:'on',amount:'sum',balance:10}),/no full month yet/);await assert.rejects(t('biz.runway',{rows:cash,date:'on',amount:'sum'}),/balance is the cash at hand/);
});

test('biz.cycle, biz.attribution, biz.price: how long money is tied up; which channel gets the credit; how the quantity moves with the price',async()=>{
 const c=await t('biz.cycle',{revenue:365000,cost:219000,receivables:45000,inventory:30000,payables:18000});
 assert.deepEqual({a:c.days_to_be_paid,b:c.days_of_stock,p:c.days_to_pay,c:c.cycle_days,t:c.stock_turns_a_year,m:c.tied_up},{a:45,b:50,p:30,c:65,t:7.3,m:57000});assert.match(c.note,/about 65 days/);
 const q=await t('biz.cycle',{revenue:9000,cost:6000,receivables:1000,payables:3000,days:90});assert.deepEqual({a:q.days_to_be_paid,b:q.days_of_stock,p:q.days_to_pay,c:q.cycle_days},{a:10,b:null,p:45,c:-35});assert.match(q.note,/pays for itself/);
 await assert.rejects(t('biz.cycle',{revenue:0,cost:1,receivables:1}),/revenue is the sales/);await assert.rejects(t('biz.cycle',{revenue:5,cost:1}),/receivables is asked/);
 const touches=[['a','ads','2026-01-01',null],['a','email','2026-01-03',null],['a','search','2026-01-05',null],['a','direct','2026-01-06',100],['a','email','2026-02-01',50],['b','ads','2026-01-02',200],['c','search','2026-01-02',null],['c','ads','2026-01-04T10:00:00Z',null],['c','email','2026-01-04T08:00:00Z',80],['d','ads','2026-01-09',null],['e','ads','bad',5]].map(([who,via,on,worth])=>({who,via,on,worth}));
 const A=m=>t('biz.attribution',{rows:touches,customer:'who',channel:'via',date:'on',value:'worth',...(m?{model:m}:{})}),of=r=>Object.fromEntries(r.rows.map(x=>[x.channel,x.worth]));
 const lin=await A();assert.deepEqual({s:lin.sales,w:lin.worth,c:lin.customers,o:lin.one_touch_sales,k:lin.skipped,m:lin.model},{s:4,w:430,c:4,o:2,k:1,m:'linear'});assert.deepEqual(of(lin),{ads:225,email:115,search:65,direct:25});
 assert.deepEqual(of(await A('last')),{ads:200,email:130,direct:100,search:0});assert.deepEqual(of(await A('first')),{ads:300,search:80,email:50,direct:0});
 assert.deepEqual(of(await A('position')),{ads:240,email:100,direct:40,search:50});assert.equal(lin.rows.find(x=>x.channel==='ads').touches,4);assert.equal(lin.rows[0].share,0.5233);
 await assert.rejects(A('best'),/model is "last"/);await assert.rejects(t('biz.attribution',{rows:[{who:'a',via:'ads',on:'2026-01-01'}],customer:'who',channel:'via',date:'on',value:'worth'}),/none to give credit for/);
 const pq=[8,9,10,11,12,13].map(p=>({p,q:Math.round(100000*Math.pow(p,-2))/100}));const e=await t('biz.price',{rows:[...pq,{p:0,q:5}],price:'p',quantity:'q',cost:4});
 assert.ok(Math.abs(e.elasticity+2)<0.01,String(e.elasticity));assert.ok(e.fit>0.999);assert.ok(Math.abs(e.best_price-8)<0.1,String(e.best_price));assert.match(e.says,/^Sensitive/);assert.equal(e.skipped,1);assert.deepEqual(e.prices,{from:8,to:13});
 const flat=await t('biz.price',{rows:[[8,100],[9,97],[10,95],[11,93]].map(([p,q])=>({p,q})),price:'p',quantity:'q',cost:4});assert.ok(flat.elasticity>-1&&flat.elasticity<0);assert.equal(flat.best_price,null);assert.match(flat.says,/^Not sensitive/);
 const up=await t('biz.price',{rows:[[8,90],[9,97],[10,99],[11,120]].map(([p,q])=>({p,q})),price:'p',quantity:'q'});assert.match(up.says,/did not fall/);
 await assert.rejects(t('biz.price',{rows:pq.slice(0,3),price:'p',quantity:'q'}),/At least four rows/);await assert.rejects(t('biz.price',{rows:[1,2,3,4].map(q=>({p:5,q})),price:'p',quantity:'q'}),/same price/);
});

test('biz.satisfaction, biz.backlog: the net promoter score or the share satisfied; what came, was done and is still open week by week',async()=>{
 const nps=[10,10,9,9,8,7,6,3,0,10].map((v,i)=>({v,who:i<5?'web':'app',at:i<6?'2026-11-10':'2026-12-10'}));
 let r=await t('biz.satisfaction',{rows:[...nps,{v:null},{v:11}],score:'v',by:'who',date:'at'});
 assert.deepEqual({s:r.scale,n:r.n,sk:r.skipped,p:r.promoters,d:r.detractors,pa:r.passives,nps:r.nps,avg:r.average},{s:'nps',n:10,sk:2,p:0.5,d:0.3,pa:0.2,nps:20,avg:7.2});assert.equal(r.scores['10'],3);
 assert.deepEqual(r.rows.map(x=>[x.who,x.n,x.nps]),[['app',5,-40],['web',5,80]]);assert.deepEqual(r.months.map(x=>[x.month,x.n,x.nps]),[['2026-11',6,66.7],['2026-12',4,-50]]);
 r=await t('biz.satisfaction',{rows:[5,5,4,3,2,1,5,4].map(v=>({v})),score:'v'});assert.deepEqual({s:r.scale,sat:r.satisfied,dis:r.dissatisfied,neu:r.neutral,avg:r.average},{s:'five',sat:0.625,dis:0.25,neu:0.125,avg:3.63});
 r=await t('biz.satisfaction',{rows:[5,4,3].map(v=>({v})),score:'v',scale:'nps'});assert.deepEqual([r.scale,r.nps],['nps',-100]);
 await assert.rejects(t('biz.satisfaction',{rows:[{v:7}],score:'v',scale:'five'}),/takes scores from 1 to 5/);await assert.rejects(t('biz.satisfaction',{rows:[{v:'x'}],score:'v'}),/No row has a score/);await assert.rejects(t('biz.satisfaction',{rows:[{v:1}],score:'v',scale:'ten'}),/scale is "nps"/);
 // Monday 2026-11-30 begins a week; 2026-12-07 the next; 2026-12-14 the one looked from
 const w=[['2026-11-30','2026-12-01'],['2026-12-01','2026-12-08'],['2026-12-02',null],['2026-12-07','2026-12-09'],['2026-12-08','2026-12-10'],['2026-12-09',null],['2026-12-13',null],['2026-12-14',null],['bad',null],['2026-12-10','2026-12-01']].map(([came,done])=>({came,...(done?{done}:{})}));
 let b=await t('biz.backlog',{rows:w,opened:'came',closed:'done',today:'2026-12-15'});
 assert.deepEqual(b.rows,[{week:'2026-11-30',came:3,done:1,net:2,open:2},{week:'2026-12-07',came:4,done:3,net:1,open:3},{week:'2026-12-14',came:1,done:0,net:1,open:4}]);
 assert.deepEqual({n:b.n,sk:b.skipped,o:b.open,u:b.usual_done,c:b.periods_to_clear,t:b.trend,as:b.as_of},{n:8,sk:2,o:4,u:2,c:2,t:'growing',as:'2026-12-15'});
 b=await t('biz.backlog',{rows:w,opened:'came',closed:'done',every:'month',periods:1,today:'2026-12-15'});assert.deepEqual(b.rows,[{month:'2026-12',came:7,done:4,net:3,open:4}]);assert.equal(b.usual_done,0);assert.equal(b.periods_to_clear,null);
 b=await t('biz.backlog',{rows:w,opened:'came'});assert.equal(b.open,9);assert.match(b.note,/every row counts as still open/);await assert.rejects(t('biz.backlog',{rows:w,opened:'came',every:'day'}),/every is "week" or "month"/);
});


test('biz.rate: how often a field has a value, with its sure range, by group (told higher or lower when clear of the rest) and by month',async()=>{
 const rows=[];for(let i=0;i<200;i++)rows.push({st:i<40?'No Show':i<50?'canceled':'held',who:'web',at:i<100?'2026-11-10':'2026-12-10'});
 for(let i=0;i<50;i++)rows.push({st:i<30?'no show':'held',who:'ads',at:'2026-12-11'});for(let i=0;i<4;i++)rows.push({st:i<2?'no show':'held',who:'phone',at:'x'});rows.push({st:null,who:'web'},{st:'',who:'web'});
 let r=await t('biz.rate',{rows,field:'st',is:'no show',by:'who',date:'at'});
 assert.deepEqual({n:r.n,h:r.hits,rate:r.rate,sk:r.skipped,un:r.undated},{n:254,h:72,rate:0.2835,sk:2,un:4});assert.ok(r.low>0.23&&r.low<0.2835&&r.high>0.2835&&r.high<0.345,r.low+' '+r.high);
 assert.deepEqual(r.rows.map(x=>[x.who,x.n,x.hits,x.rate,x.differs]),[['ads',50,30,0.6,'higher'],['phone',4,2,0.5,null],['web',200,40,0.2,'lower']]);assert.deepEqual(r.months.map(x=>[x.month,x.n,x.hits]),[['2026-11',100,40],['2026-12',150,30]]);
 r=await t('biz.rate',{rows,field:'st',is:['canceled','no show'],among:['canceled','no show','held']});assert.deepEqual([r.n,r.hits,r.rate],[254,82,0.3228]);
 r=await t('biz.rate',{rows:[{won:true},{won:false},{won:false},{won:'open'}],field:'won',is:true,among:[true,false]});assert.deepEqual([r.n,r.hits,r.rate,r.skipped],[3,1,0.3333,1]);assert.ok(r.low>0.05&&r.high<0.8);
 r=await t('biz.rate',{rows,field:'st',is:'absent'});assert.equal(r.hits,0);assert.equal(r.low,0);assert.match(r.note,/check how the values are written/);
 await assert.rejects(t('biz.rate',{rows,field:'st'}),/is says which values/);await assert.rejects(t('biz.rate',{rows,field:'st',is:'no show',among:['held']}),/in is but not in among/);await assert.rejects(t('biz.rate',{rows:[{st:null}],field:'st',is:'x'}),/No row has a value/);
});

test('biz.headcount: joiners, leavers and headcount month by month; the turnover of twelve months; how long people stay; by department',async()=>{
 const P=[];for(let i=0;i<10;i++)P.push({h:'2024-01-15',l:null,d:'Ops'});for(let i=0;i<4;i++)P.push({h:'2026-02-10',l:null,d:'Sales'});
 P.push({h:'2024-01-15',l:'2026-03-20',d:'Ops'},{h:'2026-02-10',l:'2026-06-05',d:'Sales'},{h:'2026-02-10',l:'2026-09-05',d:'Sales'},{h:'bad',l:null,d:'Ops'},{h:'2026-05-01',l:'2026-04-01',d:'Ops'},{h:'2027-06-01',l:null,d:'Ops'});
 let r=await t('biz.headcount',{rows:P,hired:'h',left:'l',by:'d',months:3,today:'2026-12-15'});
 assert.deepEqual({n:r.n,sk:r.skipped,as:r.as_of,head:r.headcount,j:r.joined_12m,l:r.left_12m,first:r.left_in_first_year},{n:18,sk:2,as:'2026-12-15',head:14,j:6,l:3,first:2});
 // headcount at the ends of Jan..Dec 2026: 11, 17, 16, 16, 16, 15, 15, 15, 14, 14, 14, 14 → average 14.75; 3 left
 assert.equal(r.turnover_12m,0.2034);assert.deepEqual(r.rows,[{month:'2026-10',joined:0,left:0,headcount:14},{month:'2026-11',joined:0,left:0,headcount:14},{month:'2026-12',joined:0,left:0,headcount:14}]);
 assert.ok(r.tenure_years>2.8&&r.tenure_years<3,r.tenure_years);assert.ok(r.tenure_of_leavers_years>0.3&&r.tenure_of_leavers_years<0.6,r.tenure_of_leavers_years);
 assert.deepEqual(r.groups.map(g=>[g.d,g.headcount,g.left_12m,g.joined_12m,g.left_in_first_year]),[['Sales',4,2,6,2],['Ops',10,1,0,0]]);assert.ok(r.groups[0].turnover_12m>r.groups[1].turnover_12m);
 r=await t('biz.headcount',{rows:P,hired:'h',today:'2026-12-15'});assert.equal(r.headcount,18);assert.match(r.note,/everyone counts as still there/);assert.equal(r.rows.length,12);
 await assert.rejects(t('biz.headcount',{rows:[{h:null}],hired:'h'}),/No row has a date/);
});

test('biz.absence: days away shared between the months a spell crosses; who is away today; by kind; those away most',async()=>{
 const R=[{s:'2026-11-28',e:'2026-12-03',w:'Lea',k:'Vacation'},{s:'2026-12-14',e:'2026-12-16',w:'Sam',k:'Sick'},{s:'2026-12-22',e:'2027-01-02',w:'Lea',k:'Vacation'},{s:'2026-10-05',e:'2026-10-05',w:'Sam',k:'Sick'},{s:'bad',e:'2026-10-05',w:'Sam',k:'Sick'},{s:'2026-10-09',e:'2026-10-01',w:'Sam',k:'Sick'}];
 const r=await t('biz.absence',{rows:R,start:'s',end:'e',who:'w',kind:'k',months:3,today:'2026-12-15'});
 assert.deepEqual({n:r.n,sk:r.skipped,now:r.away_today,soon:r.begin_in_30_days,who:r.away_now,d:r.days_12m,p:r.people_12m},{n:4,sk:2,now:1,soon:1,who:['Sam'],d:9,p:2});
 assert.deepEqual(r.rows.map(x=>[x.month,x.days,x.spells,x.people,x.ahead||false]),[['2026-10',1,1,1,false],['2026-11',3,1,1,false],['2026-12',16,2,2,false],['2027-01',2,0,1,true],['2027-02',0,0,0,true],['2027-03',0,0,0,true]]);
 assert.deepEqual(r.kinds.map(x=>[x.k,x.days,x.spells]),[['Vacation',6,1],['Sick',3,2]]);assert.deepEqual(r.most.map(x=>[x.w,x.days,x.spells,x.short_spells]),[['Lea',6,1,0],['Sam',3,2,1]]);assert.deepEqual(r.often,[]);
 await assert.rejects(t('biz.absence',{rows:[{s:null,e:null}],start:'s',end:'e'}),/No row has dates/);
});

test('biz.utilization: the billable share of tracked time, in all, by person and by month; what is not yet invoiced; against capacity',async()=>{
 const R=[{w:'Lea',h:30,b:true,d:'2026-11-10',m:3000,i:true},{w:'Lea',h:10,b:false,d:'2026-11-12',m:0,i:false},{w:'Sam',h:10,b:true,d:'2026-11-20',m:800,i:false},{w:'Sam',h:30,b:false,d:'2026-12-02',m:0,i:false},{w:'Sam',h:'x',b:true,d:'2026-12-02'},{w:'Lea',h:20,b:'yes',d:'2026-12-03',m:2000,i:false}];
 const r=await t('biz.utilization',{rows:R,hours:'h',billable:'b',by:'w',date:'d',amount:'m',billed:'i',capacity:100,today:'2026-12-15'});
 assert.deepEqual({n:r.n,sk:r.skipped,h:r.hours,b:r.billable_hours,u:r.utilization,a:r.amount,o:r.not_invoiced,cm:r.capacity_month},{n:5,sk:1,h:100,b:60,u:0.6,a:5800,o:2800,cm:'2026-11'});
 assert.deepEqual(r.months,[{month:'2026-11',hours:50,billable_hours:40,utilization:0.8,amount:3800,not_invoiced:800},{month:'2026-12',hours:50,billable_hours:20,utilization:0.4,amount:2000,not_invoiced:2000}]);
 assert.deepEqual(r.groups,[{w:'Lea',hours:60,billable_hours:50,utilization:0.8333,amount:5000,not_invoiced:2000,last_month_billable:30,of_capacity:0.3},{w:'Sam',hours:40,billable_hours:10,utilization:0.25,amount:800,not_invoiced:800,low:true,last_month_billable:10,of_capacity:0.1}]);
 const q=await t('biz.utilization',{rows:R,hours:'h',billable:'b'});assert.deepEqual([q.hours,q.utilization,q.groups,q.months,q.amount],[100,0.6,undefined,undefined,undefined]);
 await assert.rejects(t('biz.utilization',{rows:[{h:null,b:true}],hours:'h',billable:'b'}),/No row has hours/);
});

test('biz.statement: income and expense month by month and by kind, with how each kind moved between the last two full months',async()=>{
 const R=[{d:'2026-01-10',a:1000,k:'Sales'},{d:'2026-01-20',a:-400,k:'Rent'},{d:'2026-01-25',a:-100,k:'Ads'},{d:'2026-02-10',a:1500,k:'Sales'},{d:'2026-02-12',a:200,k:'Interest'},{d:'2026-02-20',a:-400,k:'Rent'},{d:'2026-02-28',a:-300,k:'Ads'},{d:'2026-03-03',a:-2000,k:'Tax'},{d:'bad',a:5,k:'x'}];
 const r=await t('biz.statement',{rows:R,date:'d',amount:'a',kind:'k'});
 assert.deepEqual([r.from,r.to,r.income,r.expense,r.net,r.months,r.skipped],['2026-01','2026-03',2700,3200,-500,3,1]);
 assert.deepEqual(r.rows,[{month:'2026-01',income:1000,expense:500,net:500,margin:0.5},{month:'2026-02',income:1700,expense:700,net:1000,margin:0.5882},{month:'2026-03',income:0,expense:2000,net:-2000,margin:null,part:true}]);
 assert.deepEqual(r.compared,{last:'2026-02',before:'2026-01'});
 assert.deepEqual(r.expense_by_kind,[{kind:'Tax',amount:2000,share:0.625,last:0,before:0,change:0},{kind:'Rent',amount:800,share:0.25,last:400,before:400,change:0},{kind:'Ads',amount:400,share:0.125,last:300,before:100,change:200}]);
 assert.deepEqual(r.income_by_kind,[{kind:'Sales',amount:2500,share:0.9259,last:1500,before:1000,change:500},{kind:'Interest',amount:200,share:0.07407,last:200,before:0,change:200}]);
 const q=await t('biz.statement',{rows:R,date:'d',amount:'a',months:1,top:1});assert.deepEqual([q.from,q.income,q.expense,q.expense_by_kind,q.compared],['2026-03',0,2000,undefined,undefined]);
 assert.equal((await t('biz.statement',{rows:R,date:'d',amount:'a',kind:'k',top:1})).expense_kinds,3);
 await assert.rejects(t('biz.statement',{rows:[{d:'x',a:1}],date:'d',amount:'a'}),/No row has a date/);
});

test('a rate of the totals by group and week by week: ratio in calc.group and calc.periods, and what calc.shifts finds in it',async()=>{
 const R=[];for(let w=0;w<12;w++)for(let d=0;d<5;d++){const day=new Date(Date.UTC(2026,8,7+w*7+d)).toISOString().slice(0,10);R.push({day,who:'P',h:8,b:w<6?6.4:3.6},{day,who:'Q',h:8,b:5.6});}
 const g=await t('calc.group',{rows:R,by:['who'],agg:{share:'ratio:b/h',n:'count'}});assert.deepEqual(g.rows,[{who:'P',share:0.625,n:60},{who:'Q',share:0.7,n:60}]);
 assert.equal((await t('calc.group',{rows:[{k:'x',a:1,b:0},{k:'x',a:null,b:5}],by:['k'],agg:{r:'ratio:a/b'}})).rows[0].r,null);await assert.rejects(t('calc.group',{rows:R,by:['who'],agg:{r:'ratio:b'}}),/one number field over another/);
 const p=await t('calc.periods',{rows:R,date:'day',value:'b/h',every:'week',agg:'ratio',by:['who']});assert.equal(p.rows.length,24);assert.deepEqual([p.rows[0].period,p.rows[0].value,p.rows[11].period,p.rows[11].value],['2026-09-07',0.8,'2026-11-23',0.45]);
 const s=await t('calc.shifts',{rows:p.rows,date:'period',value:'value',by:['who']});const sp=(s.groups||s.rows||[]).find(x=>x.who==='P');assert.ok(JSON.stringify(sp).includes('2026-10-19'),'the week the level moved: '+JSON.stringify(s).slice(0,400));
});
