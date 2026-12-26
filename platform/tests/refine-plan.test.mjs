import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The refinery's tools for planning and deciding (refine-plan.ts) — called as they are, each a plain function.
const {at}=scratch('refine-plan-test');
const {PLAN}=await at('refine-plan'),t=(tool,a)=>PLAN[tool].run(a);

test('how much to order, which goods sell steadily, how many to stock for one season',()=>{
 assert.equal(Object.keys(PLAN).length,20);for(const [name,k] of Object.entries(PLAN))assert.ok(/^calc\.[a-z]+$/.test(name)&&k.title.length>40&&k.args.startsWith('{')&&typeof k.run==='function',name);
 // 1,200 a year, 50 an order, 3 a unit a year: √(2 × 1200 × 50 ÷ 3) = √40000 = 200. 1200 ÷ 200 = 6 orders, 360 ÷ 6 = 60 days apart;
 // ordering 6 × 50 = 300, holding 100 × 3 = 300: 600. 1200 ÷ 360 = 3.3333 a day; a delivery of 10 days needs 33.3333 in stock.
 assert.deepEqual(t('calc.eoq',{demand:1200,order_cost:50,holding:3,days:360,lead_days:10}),{quantity:200,orders:6,cycle_days:60,average_stock:100,ordering_cost:300,holding_cost:300,yearly_cost:600,per_day:3.3333,reorder_point:33.3333});
 // In packs of 150: 150 costs 8 × 50 + 75 × 3 = 625, 300 costs 4 × 50 + 150 × 3 = 650 — 150 it is; 365 × 150 ÷ 1200 = 45.625 days.
 assert.deepEqual(t('calc.eoq',{demand:1200,order_cost:50,holding:3,pack:150}),{quantity:150,orders:8,cycle_days:45.625,average_stock:75,ordering_cost:400,holding_cost:225,yearly_cost:625,exact:200});
 // a pack larger than the best quantity: one pack of 500 — 2.4 orders × 50 = 120, 250 × 3 = 750
 assert.deepEqual([t('calc.eoq',{demand:1200,order_cost:50,holding:3,pack:500}).quantity,t('calc.eoq',{demand:1200,order_cost:50,holding:3,pack:500}).yearly_cost],[500,870]);
 assert.throws(()=>t('calc.eoq',{demand:0,order_cost:50,holding:3}),/demand is the units used in a year/);assert.throws(()=>t('calc.eoq',{demand:10,order_cost:50}),/holding is what keeping one unit/);assert.throws(()=>t('calc.eoq',{demand:10,order_cost:5,holding:1,days:0}),/days is a whole number from 1 to 366/);
 // Four months. A: 10 each — spread 0, cv 0: X. B: 10, 20, 10, 20 — mean 15, each 5 off: sd 5, cv 0.3333: X. D: 2, 10, 2, 10 — mean 6, sd 4, cv 0.6667: Y.
 // C sold 40 in March only: 0, 0, 40, 0 — mean 10, sd √((3 × 100 + 900) ÷ 4) = √300 = 17.3205, cv 1.7321: Z.
 const sold=[['A','01',10],['A','02',10],['A','03',4],['A','03',6],['A','04',10],['B','01',10],['B','02',20],['B','03',10],['B','04',20],['C','03',40],['D','01',2],['D','02',10],['D','03',2],['D','04',10],['D','04',null]].map(([i,p,q])=>({i,p,q}));
 assert.deepEqual(t('calc.xyz',{rows:sold,item:'i',quantity:'q',period:'p'}),{items:[{item:'A',periods:4,total:40,mean:10,sd:0,cv:0,class:'X'},{item:'B',periods:4,total:60,mean:15,sd:5,cv:0.3333,class:'X'},{item:'D',periods:4,total:24,mean:6,sd:4,cv:0.6667,class:'Y'},{item:'C',periods:4,total:40,mean:10,sd:17.3205,cv:1.7321,class:'Z'}],n:4,classes:{X:2,Y:1,Z:1},periods:4,left_out:1});
 // with no period named each row is a period: C's one row is steady by itself; with X only up to 0.2, B (0.3333) is Y
 const flat=t('calc.xyz',{rows:sold,item:'i',quantity:'q',x:0.2});assert.deepEqual([flat.items.find(x=>x.item==='C'),flat.items.find(x=>x.item==='B').class,flat.periods],[{item:'C',periods:1,total:40,mean:40,sd:0,cv:0,class:'X'},'Y',undefined]);
 // nothing sold at all has no cv: it goes with the irregular
 assert.deepEqual([t('calc.xyz',{rows:[{i:'N',q:0},{i:'N',q:0}],item:'i',quantity:'q'}).items[0].cv,t('calc.xyz',{rows:[{i:'N',q:0}],item:'i',quantity:'q'}).classes,t('calc.xyz',{rows:[],item:'i',quantity:'q'})],[null,{X:0,Y:0,Z:1},{items:[],n:0,classes:{X:0,Y:0,Z:0}}]);
 assert.throws(()=>t('calc.xyz',{rows:[],item:'i',quantity:'q',x:2}),/with x under y/);assert.throws(()=>t('calc.xyz',{rows:[],item:'i'}),/quantity is the name of a field/);
 // Sells for 10, costs 5, nothing for left-overs: (10 − 5) ÷ 10 = 0.5 — cover half the demands: z = 0, stock the mean, 100.
 // Short on average 20 × φ(0) = 20 × 0.398942 = 7.9788; sold 92.0212, left 7.9788; profit 10 × 92.0212 − 5 × 100 = 420.21.
 assert.deepEqual(t('calc.newsvendor',{price:10,cost:5,mean:100,sd:20}),{ratio:0.5,z:0,quantity:100,expected_sold:92.0212,expected_left:7.9788,expected_short:7.9788,expected_profit:420.21});
 // Costs 2: (10 − 2) ÷ 10 = 0.8, and 80% of a normal curve lies below z = 0.8416: 100 + 0.8416 × 20 = 116.8324.
 const nv=t('calc.newsvendor',{price:10,cost:2,mean:100,sd:20});assert.deepEqual([nv.ratio,nv.z,nv.quantity],[0.8,0.8416,116.8324]);
 // Left-overs fetch 1 and a customer turned away costs 3: (10 − 5 + 3) ÷ (10 − 1 + 3) = 8 ÷ 12 = 0.6667. Demand known for sure: stock it, earn 5 × 100.
 assert.deepEqual([t('calc.newsvendor',{price:10,cost:5,mean:100,sd:20,salvage:1,shortage:3}).ratio,t('calc.newsvendor',{price:10,cost:5,mean:100,sd:0})],[0.6667,{ratio:0.5,z:0,quantity:100,expected_sold:100,expected_left:0,expected_short:0,expected_profit:500}]);
 assert.throws(()=>t('calc.newsvendor',{price:5,cost:5,mean:100,sd:20}),/with price above cost/);assert.throws(()=>t('calc.newsvendor',{price:10,cost:5,mean:100,sd:20,salvage:5}),/salvage is what one left over fetches, under its cost/);assert.throws(()=>t('calc.newsvendor',{price:10,cost:5,sd:20}),/mean is the demand expected/);
});

test('margin and markup, tax on a bill, an amount over its months, who owes whom',()=>{
 // Costs 60, sells for 100: 40 left — 0.4 of the price (margin), 0.6667 of the cost (markup). 10% off: 90, margin (0.4 − 0.1) ÷ 0.9 = 0.3333,
 // and 0.4 ÷ 0.3 − 1 = 0.3333 more must sell. To hold 25%: 1 − 0.6 ÷ 0.75 = 0.2 off at most — 80.
 assert.deepEqual(t('calc.markup',{cost:60,price:100,discount:0.1,keep:0.25}),{cost:60,price:100,profit:40,margin:0.4,markup:0.6667,discount:0.1,price_after:90,margin_after:0.3333,more_units:0.3333,keep:0.25,deepest_discount:0.2,lowest_price:80});
 // a price for a margin wanted: 60 ÷ (1 − 0.4) = 100; a cost from a price and a markup of 25%: 100 ÷ 1.25 = 80, a margin of 0.2
 assert.deepEqual([t('calc.markup',{cost:60,margin:0.4}),t('calc.markup',{price:100,markup:0.25}),t('calc.markup',{markup:0.25})],[{cost:60,price:100,profit:40,margin:0.4,markup:0.6667},{cost:80,price:100,profit:20,margin:0.2,markup:0.25},{margin:0.2,markup:0.25}]);
 // a discount as deep as the margin leaves nothing, and no number of sales makes it up; sold under cost: −20 is −0.25 of the price, −0.2 of the cost
 assert.deepEqual([t('calc.markup',{margin:0.2,discount:0.2}),t('calc.markup',{cost:100,price:80}),t('calc.markup',{margin:0.2,keep:0.5}).deepest_discount],[{margin:0.2,markup:0.25,discount:0.2,margin_after:0,more_units:null},{cost:100,price:80,profit:-20,margin:-0.25,markup:-0.2},0]);
 assert.throws(()=>t('calc.markup',{}),/Give two of cost, price and one rate/);assert.throws(()=>t('calc.markup',{margin:0.4,markup:0.5}),/never margin and markup together/);assert.throws(()=>t('calc.markup',{cost:1,price:2,margin:0.5}),/Give two of/);
 assert.throws(()=>t('calc.markup',{cost:1,margin:1}),/margin is what is left as a share of the price/);assert.throws(()=>t('calc.markup',{cost:1,price:2,discount:1}),/discount is the share taken off/);
 // Three lines of 1.05 at 10%: each 0.105 of tax, rounded up to 0.11 — 0.33 by the line; added first, 3.15 × 0.1 = 0.315 → 0.32. One of 10 at 20%: 2.
 // By the line: net 13.15, tax 2.33, gross 15.48; by the total: tax 2.32, gross 15.47. A rate of 20 (not 0.2) and an amount that is no number are left out.
 const bill=[{a:1.05,r:0.1},{a:1.05,r:0.1},{a:1.05,r:0.1},{a:10,r:0.2},{a:'x',r:0.2},{a:5,r:20}];
 const byLine=t('calc.tax',{rows:bill,amount:'a',rate:'r'});
 assert.deepEqual([byLine.rows[0],byLine.rows[4],byLine.rates,byLine.net,byLine.tax,byLine.gross,byLine.prices,byLine.rounding,byLine.left_out],[{a:1.05,r:0.1,net:1.05,tax:0.11,gross:1.16},{a:'x',r:0.2},[{rate:0.1,lines:3,net:3.15,tax:0.33,gross:3.48},{rate:0.2,lines:1,net:10,tax:2,gross:12}],13.15,2.33,15.48,'net','line',2]);
 const byTotal=t('calc.tax',{rows:bill,amount:'a',rate:'r',rounding:'total'});assert.deepEqual([byTotal.rows[0].tax,byTotal.rates[0],byTotal.tax,byTotal.gross],[0.105,{rate:0.1,lines:3,net:3.15,tax:0.32,gross:3.47},2.32,15.47]);
 // Prices with 20% in them: 120 holds 100 and 20; 10 holds 10 ÷ 1.2 = 8.33 and 1.67. To five cents: 10.03 × 0.077 = 0.7723 → 0.75.
 const incl=t('calc.tax',{rows:[{a:120},{a:10}],amount:'a',rate:0.2,prices:'gross'});assert.deepEqual([incl.rows.map(r=>[r.net,r.tax,r.gross]),incl.net,incl.tax,incl.gross],[[[100,20,120],[8.33,1.67,10]],108.33,21.67,130]);
 assert.deepEqual([t('calc.tax',{rows:[{a:10.03}],amount:'a',rate:0.077,step:0.05}).tax,t('calc.tax',{rows:[],amount:'a',rate:0.2})],[0.75,{rows:[],rates:[],net:0,tax:0,gross:0,prices:'net',rounding:'line'}]);
 assert.throws(()=>t('calc.tax',{rows:[],amount:'a',rate:20}),/rate is the tax as a share of the net price/);assert.throws(()=>t('calc.tax',{rows:[],amount:'a',rate:0.2,prices:'both'}),/prices is "net"/);assert.throws(()=>t('calc.tax',{rows:[],amount:'a',rate:0.2,rounding:'up'}),/rounding is "line"/);
 // 16 January to 15 March 2026: 16 days of January, 28 of February, 15 of March — 59. 1000 × 16 ÷ 59 = 271.186, × 28 = 474.576, × 15 = 254.237:
 // rounded down 271.18 + 474.57 + 254.23 = 999.98; the two cents over go to March (.73 of a cent lost) and January (.64): 271.19, 474.57, 254.24.
 assert.deepEqual(t('calc.prorate',{amount:1000,from:'2026-01-16',to:'2026-03-15'}),{periods:[{period:'2026-01',from:'2026-01-16',to:'2026-01-31',days:16,amount:271.19},{period:'2026-02',from:'2026-02-01',to:'2026-02-28',days:28,amount:474.57},{period:'2026-03',from:'2026-03-01',to:'2026-03-15',days:15,amount:254.24}],n:3,days:59,per_day:16.949153,amount:1000,every:'month'});
 // 365 over the quarters of 2026: 90, 91, 92, 92 days. July 2026 to June 2027 by the year: 184 days in 2026, 181 in 2027.
 assert.deepEqual([t('calc.prorate',{amount:365,from:'2026-01-01',to:'2026-12-31',every:'quarter'}).periods.map(p=>[p.period,p.amount]),t('calc.prorate',{amount:365,from:'2026-07-01',to:'2027-06-30',every:'year',step:1}).periods.map(p=>[p.period,p.days,p.amount])],[[['2026-Q1',90],['2026-Q2',91],['2026-Q3',92],['2026-Q4',92]],[['2026',184,184],['2027',181,181]]]);
 // a single day takes it all; a credit of 100 over the last of January and the first of February: −50 each
 assert.deepEqual([t('calc.prorate',{amount:99.99,from:'2026-02-28',to:'2026-02-28'}).periods,t('calc.prorate',{amount:-100,from:'2026-01-31',to:'2026-02-01'}).periods.map(p=>p.amount)],[[{period:'2026-02',from:'2026-02-28',to:'2026-02-28',days:1,amount:99.99}],[-50,-50]]);
 assert.throws(()=>t('calc.prorate',{amount:10,from:'2026-03-01',to:'2026-02-01'}),/to comes before from/);assert.throws(()=>t('calc.prorate',{amount:10,from:'jan',to:'2026-02-01'}),/from is the first day the amount covers/);assert.throws(()=>t('calc.prorate',{from:'2026-01-01',to:'2026-02-01'}),/amount is what the whole span costs/);
 // ann paid 90 for all three (30 each); bob paid 30 for ann and himself (15 each); cy paid nothing. Shares: ann 45, bob 45, cy 30.
 // ann is owed 45, bob owes 15, cy owes 30: cy (who owes most) pays ann 30, then bob pays her 15.
 assert.deepEqual(t('calc.settle',{rows:[{by:'ann',x:90},{by:'bob',x:30,to:'ann, bob'},{by:'cy',x:null}],paid_by:'by',amount:'x',among:'to',people:['cy']}),{people:[{who:'ann',paid:90,share:45,balance:45},{who:'bob',paid:30,share:45,balance:-15},{who:'cy',paid:0,share:30,balance:-30}],
  transfers:[{from:'cy',to:'ann',amount:30},{from:'bob',to:'ann',amount:15}],total:120,left_out:1});
 // 10.00 among three is 3.33 each and a cent over, which the first by name (ann) takes: she is owed 6.66, the others pay 3.33 each
 assert.deepEqual(t('calc.settle',{rows:[{by:'ann',x:10,to:['cy','ann','bob']}],paid_by:'by',amount:'x',among:'to'}),{people:[{who:'ann',paid:10,share:3.34,balance:6.66},{who:'bob',paid:0,share:3.33,balance:-3.33},{who:'cy',paid:0,share:3.33,balance:-3.33}],transfers:[{from:'bob',to:'ann',amount:3.33},{from:'cy',to:'ann',amount:3.33}],total:10});
 // two who paid the same owe each other nothing
 assert.deepEqual([t('calc.settle',{rows:[{by:'a',x:20},{by:'b',x:20}],paid_by:'by',amount:'x'}).transfers,t('calc.settle',{rows:[],paid_by:'by',amount:'x'})],[[],{people:[],transfers:[],total:0}]);
 assert.throws(()=>t('calc.settle',{rows:[],paid_by:'by',amount:'x',people:'ann'}),/people is the list of everyone who shares/);assert.throws(()=>t('calc.settle',{rows:[],amount:'x'}),/paid_by is the name of a field/);
});

test('what money grows to, the cash ahead, what a customer is worth',()=>{
 // 1,000 at 10% with 100 put in at each period's end: 1000 × 1.1 + 100 = 1200, then 1200 × 1.1 + 100 = 1420
 // (the formula: 1000 × 1.21 + 100 × 0.21 ÷ 0.1 = 1210 + 210). Paid in 1,200; growth 220.
 assert.deepEqual(t('calc.compound',{rate:0.1,start:1000,add:100,periods:2}),{end:1420,paid_in:1200,growth:220,periods:2,rate:0.1,start:1000,add:100,rows:[{period:1,interest:100,added:100,balance:1200},{period:2,interest:120,added:100,balance:1420}]});
 // to reach 1,420 in two periods from 1,000: (1420 − 1210) ÷ 2.1 = 100 a period
 const need=t('calc.compound',{rate:0.1,start:1000,goal:1420,periods:2});assert.deepEqual([need.add,need.end,need.reached],[100,1420,true]);
 // how long to 2,000: 1200, 1420, 1662, 1928.2, 2221.02 — five periods
 const long=t('calc.compound',{rate:0.1,start:1000,add:100,goal:2000});assert.deepEqual([long.periods,long.end,long.paid_in,long.growth,long.rows.length],[5,2221.02,1500,721.02,5]);
 // with nothing earned and nothing added it never gets there; at no interest three payments of 100 are 300
 assert.deepEqual([t('calc.compound',{rate:0,start:10,goal:100}),t('calc.compound',{rate:0,add:100,periods:3}).end,t('calc.compound',{rate:0.05,start:500,goal:400}).periods],[{reached:false,periods:1200,end:10,goal:100,rate:0,start:10,add:0},300,0]);
 assert.throws(()=>t('calc.compound',{rate:0.1}),/Give periods \(how long it runs\) or goal/);assert.throws(()=>t('calc.compound',{rate:0.1,add:5,goal:100,periods:3}),/add is what is worked out/);assert.throws(()=>t('calc.compound',{start:5,periods:3}),/rate is what the money earns a period/);
 // From 1,000 on 1 January 2026, three months. Rent of 800 on the 5th of each month (begun in December); 500 in every two weeks from 9 January
 // (9 and 23 Jan, 6 and 20 Feb, 6 and 20 Mar); 900 out once on 10 February; 100 in on the last of the month until 28 February (31 Jan, 28 Feb).
 // January: 200 (5th), 700, 1200, 1300 — in 1100, out 800. February: 500 (5th), 1000, 100 (10th), 600, 700 — in 1100, out 1700.
 // March: −100 (5th), 400, 900 — in 1000, out 800. Lowest −100 on 5 March, the first day under 0; under 150 already on 10 February.
 const plan=[{d:'2025-12-05',x:-800,e:'month'},{d:'2026-01-09',x:500,e:'2 weeks'},{d:'2026-02-10',x:-900},{d:'2026-01-31',x:100,e:'monthly',u:'2026-02-28'},{d:'2026-01-10',x:5,e:'sometimes'},{d:null,x:5}];
 assert.deepEqual(t('calc.cashflow',{rows:plan,date:'d',amount:'x',every:'e',until:'u',balance:1000,from:'2026-01-01',months:3}),{months:[{month:'2026-01',in:1100,out:800,net:300,balance:1300},{month:'2026-02',in:1100,out:1700,net:-600,balance:700},{month:'2026-03',in:1000,out:800,net:200,balance:900}],
  from:'2026-01-01',to:'2026-03-31',opening:1000,closing:900,lowest:-100,lowest_on:'2026-03-05',short_on:'2026-03-05',floor:0,entries:12,left_out:2});
 assert.equal(t('calc.cashflow',{rows:plan,date:'d',amount:'x',every:'e',until:'u',balance:1000,from:'2026-01-01',months:3,floor:150}).short_on,'2026-02-10');
 // asked on 23 December for two months: December (what is left of it) and January; with nothing expected the balance stands
 assert.deepEqual(t('calc.cashflow',{rows:[],date:'d',amount:'x',balance:50,from:'2026-12-23',months:2}),{months:[{month:'2026-12',in:0,out:0,net:0,balance:50},{month:'2027-01',in:0,out:0,net:0,balance:50}],from:'2026-12-23',to:'2027-01-31',opening:50,closing:50,lowest:50,lowest_on:'2026-12-23',short_on:null,floor:0,entries:0});
 // an entry before the day asked on is past; a yearly one from 2020 falls on its day again; a balance under the floor is short at once
 const y=t('calc.cashflow',{rows:[{d:'2026-12-01',x:-10},{d:'2020-12-28',x:-30,e:'year'}],date:'d',amount:'x',every:'e',balance:20,from:'2026-12-23',months:1});assert.deepEqual([y.months,y.lowest_on,y.short_on,y.entries],[[{month:'2026-12',in:0,out:30,net:-30,balance:-10}],'2026-12-28','2026-12-28',1]);
 assert.equal(t('calc.cashflow',{rows:[],date:'d',amount:'x',balance:-5,from:'2026-12-23',months:1}).short_on,'2026-12-23');
 assert.throws(()=>t('calc.cashflow',{rows:[],date:'d',amount:'x',balance:5}),/no clock is read/);assert.throws(()=>t('calc.cashflow',{rows:[],date:'d',amount:'x',balance:5,from:'2026-12-23',months:0}),/months is a whole number from 1 to 120/);assert.throws(()=>t('calc.cashflow',{rows:[],date:'d',amount:'x',from:'2026-12-23'}),/balance is the cash at hand/);
 // 50 a month at a margin of 0.8 leaves 40; 5% lost a month is a life of 20 months: 40 × 20 = 800. Won for 200: 4 times over, paid back in 5 months.
 assert.deepEqual(t('calc.ltv',{revenue:50,churn:0.05,margin:0.8,acquisition:200}),{lifetime:20,per_period:40,ltv:800,acquisition:200,ratio:4,payback:5,verdict:'healthy'});
 // with money at 1% a month: 40 × 1.01 ÷ 0.06 = 673.33; all lost each period: one payment; worth 50, won for 100: loses money; for 40: thin
 assert.deepEqual([t('calc.ltv',{revenue:50,churn:0.05,margin:0.8,rate:0.01}).ltv,t('calc.ltv',{revenue:50,churn:1}),t('calc.ltv',{revenue:50,churn:1,acquisition:100}).verdict,t('calc.ltv',{revenue:50,churn:1,acquisition:40}).verdict],[673.33,{lifetime:1,per_period:50,ltv:50},'loses money','thin']);
 assert.throws(()=>t('calc.ltv',{revenue:50,churn:0}),/churn is the share of customers lost each period/);assert.throws(()=>t('calc.ltv',{revenue:50,churn:0.1,margin:2}),/margin is the share of the revenue left/);assert.throws(()=>t('calc.ltv',{churn:0.1}),/revenue is what one customer pays/);
});

test('a model under several cases, which input matters most, the input that reaches a target',()=>{
 // 100 units at 10 are 1000; they cost 100 × 6 + 300 = 900; profit 100, a margin of 0.1.
 // At a price of 12: 1200 − 900 = 300 (0.25). At 9 with 80 units: 720 − (480 + 300) = −60, −60 ÷ 720 = −0.083333.
 const inputs={price:10,units:100,unit_cost:6,fixed:300},formulas={revenue:'price * units',cost:'units × unit_cost + fixed',profit:'revenue − cost',margin:'profit / revenue'};
 assert.deepEqual(t('calc.scenario',{inputs,formulas,scenarios:{high:{price:12},low:{units:80,price:9}}}),{scenarios:[{scenario:'base',changed:{},values:{revenue:1000,cost:900,profit:100,margin:0.1}},
  {scenario:'high',changed:{price:12},values:{revenue:1200,cost:900,profit:300,margin:0.25},change:{revenue:200,cost:0,profit:200,margin:0.15}},
  {scenario:'low',changed:{units:80,price:9},values:{revenue:720,cost:780,profit:-60,margin:-0.083333},change:{revenue:-280,cost:-120,profit:-160,margin:-0.183333}}],n:3,inputs,outputs:['revenue','cost','profit','margin']});
 // max(3, −4, 2) + min(3, −4) = 3 − 4 = −1; |−4| × (3 − 1) ÷ 2 = 4; −(3 − 4) × 0.5 = 0.5; 2 − 3 − 4 = −5 and 8 ÷ 4 ÷ 2 = 1 (left to right); 2 + 3 × 4 = 14
 assert.deepEqual(t('calc.scenario',{inputs:{a:3,b:-4},formulas:{m:'max(a, b, 2) + min(a,b)',n:'abs(b) × (a − 1) ÷ 2',k:'-(a+b)*.5',l:'2 - 3 - 4',d:'8 / 4 / 2',p:'2 + a * 4 - 0 * n'}}).scenarios,[{scenario:'base',changed:{},values:{m:-1,n:4,k:0.5,l:-5,d:1,p:14}}]);
 // a formula is read, not run: nothing but figures, names and signs gets through
 for(const [f,why] of [['price +',/breaks off or has a sign out of place/],['(price',/breaks off/],['price units',/breaks off/],['price $ 2',/has a sign it cannot read where "\$ 2"/],['process.exit()',/has a sign it cannot read/],['sqrt(price)',/only min\(\), max\(\) and abs\(\) are known/],['abs(price, 2)',/abs\(\) more than one figure/],['price * cost',/uses "cost", which is neither an input nor a formula before it/],['price / (units - 100)',/divides by zero with these inputs/],['price * 1e300',/breaks off/],['price * 99999999999999999999 * 99999999999999999999',/gives a figure too large to work with/]])
  assert.throws(()=>t('calc.scenario',{inputs:{price:10,units:100},formulas:{x:f}}),why,f);
 assert.throws(()=>t('calc.scenario',{inputs,formulas:{price:'units'}}),/formulas names each figure worked out/);assert.throws(()=>t('calc.scenario',{inputs:{min:1},formulas}),/inputs names each figure/);assert.throws(()=>t('calc.scenario',{formulas}),/inputs names each figure/);
 assert.throws(()=>t('calc.scenario',{inputs,formulas,scenarios:{x:{nope:1}}}),/scenarios names each case/);assert.throws(()=>t('calc.scenario',{inputs:JSON.parse('{"__proto__": 1}'),formulas}),/inputs names each figure/);
 // a name is only a name: one that an object would know by itself is worked out like any other
 assert.deepEqual(t('calc.scenario',{inputs:{toString:2},formulas:{constructor:'toString * 3'}}).scenarios[0].values,{constructor:6});
 // Each input 10% down and up, the profit of 100 watched. price 9 → 900 − 900 = 0, 11 → 200: swing 200, (200 − 0) ÷ 100 ÷ 0.2 = 10.
 // unit_cost 5.4 → 1000 − 840 = 160, 6.6 → 40: 120, −6. units 90 → 900 − 840 = 60, 110 → 140: 80, 4. fixed 270 → 130, 330 → 70: 60, −3.
 assert.deepEqual(t('calc.sensitivity',{inputs,formulas,output:'profit'}),{output:'profit',base:100,by:0.1,inputs:[{input:'price',value:10,low:0,high:200,swing:200,elasticity:10},{input:'unit_cost',value:6,low:160,high:40,swing:120,elasticity:-6},{input:'units',value:100,low:60,high:140,swing:80,elasticity:4},{input:'fixed',value:300,low:130,high:70,swing:60,elasticity:-3}]});
 // by a half: price 5 → −400, 15 → 600; an input at 0 cannot be moved by a share; a result of 0 has no elasticity
 const wide=t('calc.sensitivity',{inputs:{...inputs,extra:0},formulas:{...formulas,net:'profit - extra - 100'},output:'net',by:0.5});assert.deepEqual([wide.inputs[0],wide.still,wide.base],[{input:'price',value:10,low:-500,high:500,swing:1000,elasticity:null},['extra'],0]);
 assert.throws(()=>t('calc.sensitivity',{inputs,formulas,output:'sales'}),/output is the name of the formula whose result is watched: one of revenue, cost, profit, margin/);assert.throws(()=>t('calc.sensitivity',{inputs,formulas,output:'profit',by:2}),/by is the share each input is moved/);
 // profit = units × (10 − 6) − 300 is 0 at 75 units; a margin of 0.25 needs (100 × price − 900) ÷ (100 × price) = 0.25: a price of 12
 const plain={revenue:'price * units',cost:'units * unit_cost + fixed',profit:'revenue - cost'};
 assert.deepEqual(t('calc.goalseek',{inputs,formulas:plain,output:'profit',target:0,change:'units'}),{change:'units',value:75,was:100,output:'profit',target:0,gives:0,values:{revenue:750,cost:750,profit:0}});
 const pr=t('calc.goalseek',{inputs,formulas,output:'margin',target:0.25,change:'price',low:7});assert.deepEqual([pr.value,pr.gives,pr.values.profit],[12,0.25,300]);
 // met at the end of the range: with no units the profit is −300; going down as the input goes up is found too: fixed costs of 500 leave −100
 assert.deepEqual([t('calc.goalseek',{inputs,formulas:plain,output:'profit',target:-300,change:'units'}).value,t('calc.goalseek',{inputs,formulas:plain,output:'profit',target:-100,change:'fixed'}).value],[0,500]);
 assert.throws(()=>t('calc.goalseek',{inputs,formulas:plain,output:'profit',target:1e6,change:'units'}),/With units from 0 to 1000, profit goes from -300 to 3700 and does not cross 1000000/);
 assert.throws(()=>t('calc.goalseek',{inputs,formulas:plain,output:'profit',target:0,change:'profit'}),/change is the name of the input that may move: one of price, units, unit_cost, fixed/);assert.throws(()=>t('calc.goalseek',{inputs,formulas:plain,output:'profit',change:'units'}),/target is what the output should come to/);
 assert.throws(()=>t('calc.goalseek',{inputs,formulas:plain,output:'profit',target:0,change:'units',low:5,high:5}),/with low under high/);
});

test('options against what may happen, three-point estimates, the most worth within a budget',()=>{
 // Boom 0.3, flat 0.5, bust 0.2. big: 0.3 × 200 + 0.5 × 50 − 0.2 × 120 = 61; small: 24 + 30 + 4 = 58; none: 0.
 // The best in each case is 200, 60, 20. Regret — big: 0, 10, 140 → 140; small: 120, 0, 0 → 120; none: 200.
 // Knowing the case beforehand: 0.3 × 200 + 0.5 × 60 + 0.2 × 20 = 94, 33 more than the best expected.
 const options=[{o:'small',boom:80,flat:60,bust:20},{o:'big',boom:200,flat:50,bust:-120},{o:'none',boom:0,flat:0,bust:0},{o:'half',boom:1}];
 assert.deepEqual(t('calc.payoff',{rows:options,option:'o',chances:{boom:0.3,flat:0.5,bust:0.2}}),{rows:[{option:'big',expected:61,worst:-120,best:200,regret:140},{option:'small',expected:58,worst:20,best:80,regret:120},{option:'none',expected:0,worst:0,best:0,regret:200}],n:3,by_expected:'big',cautious:'small',least_regret:'small',worth_knowing:33,left_out:1});
 // one option alone is every pick and nothing is worth knowing; no options, no pick
 assert.deepEqual([t('calc.payoff',{rows:options.slice(0,1),option:'o',chances:{boom:0.5,bust:0.5}}),t('calc.payoff',{rows:[],option:'o',chances:{boom:1}})],[{rows:[{option:'small',expected:50,worst:20,best:80,regret:0}],n:1,by_expected:'small',cautious:'small',least_regret:'small',worth_knowing:0},{rows:[],n:0,by_expected:null,cautious:null,least_regret:null,worth_knowing:null}]);
 assert.throws(()=>t('calc.payoff',{rows:[],option:'o',chances:{boom:0.3,bust:0.6}}),/adding up to 1/);assert.throws(()=>t('calc.payoff',{rows:[],option:'o',chances:['boom']}),/chances names the field of each case/);assert.throws(()=>t('calc.payoff',{rows:[],chances:{boom:1}}),/option is the name of a field/);
 // (2 + 4 × 4 + 12) ÷ 6 = 5, sd 10 ÷ 6 = 1.6667; (3 + 20 + 7) ÷ 6 = 5, sd 0.6667; a sure 1. Sum 11; sd √(2.7778 + 0.4444) = 1.7951.
 // p80 11 + 0.8416 × 1.795055 = 12.5107; p90 + 1.2816 × … = 13.3005; p95 + 1.6449 × … = 13.9527; range 11 ± 1.96 × 1.795055 = 7.4817 to 14.5183.
 const est=t('calc.estimate',{rows:[{l:2,m:4,h:12},{l:3,m:5,h:7},{l:1,m:1,h:1},{l:5,m:4,h:9},{l:1}],low:'l',likely:'m',high:'h'});
 assert.deepEqual([est.rows.slice(0,4),est.n,est.expected,est.sd,est.p50,est.p80,est.p90,est.p95,est.range,est.left_out],[[{l:2,m:4,h:12,expected:5,sd:1.6667},{l:3,m:5,h:7,expected:5,sd:0.6667},{l:1,m:1,h:1,expected:1,sd:0},{l:5,m:4,h:9}],3,11,1.7951,11,12.5107,13.3005,13.9527,[7.4817,14.5183],2]);
 assert.deepEqual(t('calc.estimate',{rows:[],low:'l',likely:'m',high:'h'}),{rows:[],n:0,expected:0,sd:0,p50:0,p80:0,p90:0,p95:0,range:[0,0]});assert.throws(()=>t('calc.estimate',{rows:[],low:'l',high:'h'}),/likely is the name of a field/);
 // A budget of 10. A (60 for 5) + B (50 for 4) + E (10 for 1) = 120 for 10; nothing else that fits comes to as much (B + C: 90; A + D + E: 100).
 const things=[{n:'A',v:60,c:5},{n:'B',v:50,c:4},{n:'C',v:40,c:6},{n:'D',v:30,c:3},{n:'E',v:10,c:1},{n:'F',v:0,c:0},{n:'G',v:9}];
 const pk=t('calc.pick',{rows:things,value:'v',cost:'c',budget:10});assert.deepEqual([pk.rows.filter(r=>r.picked).map(r=>r.n),pk.picked,pk.value,pk.cost,pk.left,pk.budget,pk.method,pk.left_out,pk.rows[6]],[['A','B','E'],3,120,10,0,10,'exact',1,{n:'G',v:9,picked:false}]);
 // C must be taken (6): of the 4 left, B (50) beats D + E (40) — 90 in all
 const must=t('calc.pick',{rows:things.map(r=>({...r,m:r.n==='C'})),value:'v',cost:'c',budget:10,must:'m'});assert.deepEqual([must.rows.filter(r=>r.picked).map(r=>r.n),must.value,must.cost],[['B','C'],90,10]);
 // X is worth most for its cost (66 for 6) but Y + Z (50 for 5 each) fill the 10 better: found when every sum is tried — with a cost of 6.001 the
 // sums are too fine to try, and the best worth for its cost goes first: X alone, 3.999 left
 const three=[{n:'X',v:66,c:6},{n:'Y',v:50,c:5},{n:'Z',v:50,c:5}];
 assert.deepEqual([t('calc.pick',{rows:three,value:'v',cost:'c',budget:10}).value,t('calc.pick',{rows:three,value:'v',cost:'c',budget:10.5}).method,(g=>[g.value,g.left,g.method])(t('calc.pick',{rows:[{n:'X',v:66,c:6.001},...three.slice(1)],value:'v',cost:'c',budget:10}))],[100,'exact',[66,3.999,'greedy']]);
 assert.deepEqual(t('calc.pick',{rows:[],value:'v',cost:'c',budget:0}),{rows:[],picked:0,value:0,cost:0,left:0,budget:0,method:'exact'});
 assert.throws(()=>t('calc.pick',{rows:things.map(r=>({...r,m:true})),value:'v',cost:'c',budget:10,must:'m'}),/What must be taken costs 19, more than the budget of 10/);assert.throws(()=>t('calc.pick',{rows:[],value:'v',cost:'c'}),/budget is what there is to spend/);
});

test('tasks fitted to people, limits against use, a target over the months, how far forecasts were off',()=>{
 // ann gives 6 hours a day, bob 8, for 2 days (12 and 16). T1 (8 h): bob ends it in 1 day, ann in 1.33 — bob. T2 (6): ann in 1, bob in 1.75 — ann.
 // T3 (4): ann 10 ÷ 6 = 1.67, bob 12 ÷ 8 = 1.5 — bob, on day 2. T4 (5) is ann's: 11 of her 12, day 2. T5 (6) fits nobody (17 > 12, 18 > 16).
 // T6 (2): bob, 14 of 16. T7 names someone who is not there. T8 has no hours.
 const tasks=[{t:'T1',h:8},{t:'T2',h:6},{t:'T3',h:4},{t:'T4',h:5,w:'ann'},{t:'T5',h:6},{t:'T6',h:2},{t:'T7',h:1,w:'zed'},{t:'T8',h:null}];
 const fit=t('calc.assign',{rows:tasks,hours:'h',who:'w',people:{ann:6,bob:8},days:2});
 assert.deepEqual(fit.rows.map(r=>[r.t,r.assigned,r.from_day,r.to_day,r.why]),[['T1','bob',1,1,undefined],['T2','ann',1,1,undefined],['T3','bob',2,2,undefined],['T4','ann',2,2,undefined],['T5',null,null,null,'no room in the days'],['T6','bob',2,2,undefined],['T7',null,null,null,'nobody of that name'],['T8',undefined,undefined,undefined,undefined]]);
 assert.deepEqual([fit.people,fit.fitted,fit.not_fitted,fit.hours_not_fitted,fit.days,fit.left_out],[[{who:'ann',tasks:2,hours:11,capacity:12,free:1,busy_until:2},{who:'bob',tasks:3,hours:14,capacity:16,free:2,busy_until:2}],5,2,7,2,1]);
 // a task of 20 hours at 8 a day runs from day 1 into day 3; the next begins on day 3 and fills the week
 assert.deepEqual([t('calc.assign',{rows:[{h:20},{h:20}],hours:'h',people:{sam:8}}).rows.map(r=>[r.from_day,r.to_day]),t('calc.assign',{rows:[],hours:'h',people:{sam:8}})],[[[1,3],[3,5]],{rows:[],people:[{who:'sam',tasks:0,hours:0,capacity:40,free:40,busy_until:0}],fitted:0,not_fitted:0,hours_not_fitted:0,days:5}]);
 assert.throws(()=>t('calc.assign',{rows:[],hours:'h',people:{}}),/people names who there is/);assert.throws(()=>t('calc.assign',{rows:[],hours:'h',people:{sam:30}}),/people names who there is/);assert.throws(()=>t('calc.assign',{rows:[],hours:'h',people:{sam:8},days:0}),/days is a whole number from 1 to 366/);
 // Asked on 23 December 2026. A: 80 of 100 at 2 a day — 20 left, 10 days: 2 January, soon. B: 100 of 500 at 1 a day — 400 days: 27 January 2028.
 // C: 60 of 50 — over. D: 9.5 of 10 with no rate — nine tenths gone: soon. E has no limit. F: 10 of 10 — full.
 const quotas=[{n:'A',lim:100,u:80,r:2},{n:'B',lim:500,u:100,r:1},{n:'C',lim:50,u:60,r:1},{n:'D',lim:10,u:9.5},{n:'E',lim:null,u:3},{n:'F',lim:10,u:10}];
 const hr=t('calc.headroom',{rows:quotas,limit:'lim',used:'u',rate:'r',today:'2026-12-23'});
 assert.deepEqual(hr.rows.map(r=>[r.n,r.left,r.share_used,r.days_left,r.reached_on,r.state]),[['C',-10,1.2,0,null,'over'],['F',0,1,0,null,'full'],['A',20,0.8,10,'2027-01-02','soon'],['D',0.5,0.95,null,null,'soon'],['B',400,0.2,400,'2028-01-27','ok'],['E',null,null,null,undefined,'no limit']]);
 assert.deepEqual([hr.counts,hr.today],[{soon:2,ok:1,over:1,'no limit':1,full:1},'2026-12-23']);
 // one rate for all, no day given: 20 left at 4 a day is 5 days — soon within 7, not within 3; at a rate of 0 nothing is ever reached
 assert.deepEqual([t('calc.headroom',{rows:quotas.slice(0,1),limit:'lim',used:'u',rate:4,soon:7}).rows[0],t('calc.headroom',{rows:quotas.slice(0,1),limit:'lim',used:'u',rate:4,soon:3}).rows[0].state,t('calc.headroom',{rows:[{lim:10,u:9.9}],limit:'lim',used:'u',rate:0}).rows[0].state,t('calc.headroom',{rows:[],limit:'lim',used:'u'})],
  [{n:'A',lim:100,u:80,r:2,left:20,share_used:0.8,days_left:5,state:'soon'},'ok','ok',{rows:[],counts:{}}]);
 assert.throws(()=>t('calc.headroom',{rows:[],limit:'lim',used:'u',today:'now'}),/no clock is read/);assert.throws(()=>t('calc.headroom',{rows:[],limit:'lim',used:'u',rate:{}}),/rate is the use added in a day/);assert.throws(()=>t('calc.headroom',{rows:[],limit:'lim'}),/used is the name of a field/);
 // The past: January 60 + 40 = 100, February 100, March 200, December 300 + 300 (two years) = 600 — 1,000 in all: shares 0.1, 0.1, 0.2, 0.6.
 // A target of 1,200: 120, 120, 240, 720; the other eight months get nothing.
 const ph=t('calc.phasing',{rows:[{d:'2025-01-10',v:60},{d:'2025-01-20',v:40},{d:'2025-02-01',v:100},{d:'2025-03-15',v:200},{d:'2024-12-01',v:300},{d:'2025-12-24',v:300},{d:'x',v:1}],date:'d',value:'v',target:1200,year:2027});
 assert.deepEqual([ph.months.filter(m=>m.past>0),ph.months.length,ph.months[5],ph.target,ph.past,ph.peak,ph.empty_months,ph.left_out],[[{month:'2027-01',past:100,share:0.1,plan:120},{month:'2027-02',past:100,share:0.1,plan:120},{month:'2027-03',past:200,share:0.2,plan:240},{month:'2027-12',past:600,share:0.6,plan:720}],12,{month:'2027-06',past:0,share:0,plan:0},1200,1000,'2027-12',8,1]);
 // 100 whole things over three equal months: 33 each and one over, which the first takes — 34 + 33 + 33
 const whole=t('calc.phasing',{rows:[{d:'2025-01',v:1},{d:'2025-02',v:1},{d:'2025-03',v:1}],date:'d',value:'v',target:100,step:1});assert.deepEqual([whole.months.slice(0,4).map(m=>[m.month,m.plan]),whole.target],[[['01',34],['02',33],['03',33],['04',0]],100]);
 assert.throws(()=>t('calc.phasing',{rows:[{d:'2025-01-01',v:0}],date:'d',value:'v',target:100}),/hold nothing to take a shape from/);assert.throws(()=>t('calc.phasing',{rows:[],date:'d',value:'v'}),/target is what the year should come to/);
 // Forecast 110, 180, 60, 5 against 100, 200, 50, 0: errors 10, −20, 10, 5. Bias 5 ÷ 4 = 1.25; mae 45 ÷ 4 = 11.25; rmse √(625 ÷ 4) = 12.5;
 // mape (0.1 + 0.1 + 0.2) ÷ 3 = 0.1333 (the actual of 0 has none); wape 45 ÷ 350 = 0.1286; tracking 5 ÷ 11.25 = 0.4444.
 // x: errors 10, −20 — bias −5, mae 15, rmse √250 = 15.8114, wape 30 ÷ 300 = 0.1, tracking −0.6667. y: 10, 5 — 7.5, 7.5, √62.5 = 7.9057, 15 ÷ 50 = 0.3, 2.
 const acc=t('calc.accuracy',{rows:[{a:100,f:110,g:'x'},{a:200,f:180,g:'x'},{a:50,f:60,g:'y'},{a:0,f:5,g:'y'},{a:null,f:5,g:'y'}],actual:'a',forecast:'f',by:'g'});
 assert.deepEqual([acc.rows.map(r=>[r.error,r.error_share]),acc.n,acc.bias,acc.mae,acc.rmse,acc.mape,acc.wape,acc.tracking,acc.lean,acc.left_out],[[[10,0.1],[-20,-0.1],[10,0.2],[5,null],[undefined,undefined]],4,1.25,11.25,12.5,0.1333,0.1286,0.4444,'none',1]);
 assert.deepEqual(acc.groups,[{g:'y',n:2,bias:7.5,mae:7.5,rmse:7.9057,mape:0.2,wape:0.3,tracking:2,lean:'none'},{g:'x',n:2,bias:-5,mae:15,rmse:15.8114,mape:0.1,wape:0.1,tracking:-0.6667,lean:'none'}]);
 // five forecasts each 10 too high: Σ error 50 ÷ mae 10 = 5 — it leans high; each 10 too low, low; spot on, no lean to tell
 const five=k=>Array.from({length:5},(_,i)=>({a:100+i,f:100+i+k}));
 assert.deepEqual([t('calc.accuracy',{rows:five(10),actual:'a',forecast:'f'}).lean,t('calc.accuracy',{rows:five(-10),actual:'a',forecast:'f'}).tracking,t('calc.accuracy',{rows:five(-10),actual:'a',forecast:'f'}).lean,t('calc.accuracy',{rows:five(0),actual:'a',forecast:'f'}).lean],['high',-5,'low',null]);
 assert.deepEqual(t('calc.accuracy',{rows:[],actual:'a',forecast:'f'}),{rows:[],n:0,bias:null,mae:null,rmse:null,mape:null,wape:null,tracking:null,lean:null});assert.throws(()=>t('calc.accuracy',{rows:[],actual:'a'}),/forecast is the name of a field/);
});

// Every call may carry the platform's own true-or-false arguments (dry, read_only, count, all, renew): a tool that
// used one of those names for something else would be refused before it ran.
test('no tool here takes one of the platform\'s own arguments for its own use, and none takes more rows than the refinery allows',()=>{
 for(const [id,tool] of Object.entries(PLAN))assert.ok(!/[{ ,](dry|read_only|count|all|renew)\??[,}]/.test(tool.args),id+' takes '+tool.args);
 const many=Array.from({length:100001},()=>({}));
 for(const [id,tool] of Object.entries(PLAN))if(/\{rows[,}]/.test(tool.args))assert.throws(()=>tool.run({rows:many}),/at most 100000 at a time/,id);
 assert.throws(()=>t('calc.tax',{rows:'x',amount:'a',rate:0.2}),/rows is a list of rows/);
});

// Whatever it is handed, a tool answers with a result made of real numbers or refuses in plain words that say what
// the argument should be — never with the engine's own complaint.
const BAD=['undefined','nan','cannot read','is not a function','is not iterable','not defined','of null','column','relation','[object','syntax error','maximum call','invalid array'];
const numbersOk=v=>typeof v==='number'?Number.isFinite(v):Array.isArray(v)?v.every(numbersOk):v&&typeof v==='object'?Object.values(v).every(numbersOk):true;
test('given nothing, junk or sevens, every tool answers or refuses in plain words',()=>{
 for(const id of Object.keys(PLAN))for(const w of BAD)assert.ok(!id.includes(w),id);
 const junk=[null,7,'q',{},{a:{}}],junk2=[{a:null,b:null},{a:'q',b:5},{},{a:{}},{b:[null,{}]},{a:7,b:'2026-01-05'}];let answered=0,refused=0;
 for(const [id,tool] of Object.entries(PLAN)){const names=tool.args.replace(/[{}?\s]/g,'').split(','),sevens=Object.fromEntries(names.map(n=>[n,7])),ab=Object.fromEntries(names.map((n,i)=>[n,i%2?'b':'a']));
  const tries=[{},{rows:[]},{rows:junk},sevens,{rows:junk2},{...ab,rows:junk2},{...sevens,rows:junk2},{...ab,rows:[]},...names.map(n=>({...sevens,[n]:'a'})),...names.map(n=>({...ab,rows:junk2,[n]:7})),...names.map(n=>({...sevens,[n]:{a:7,b:'q'}})),...names.map(n=>({...sevens,[n]:[7,'q',null]})),...names.map(n=>({...sevens,[n]:-7})),...names.map(n=>({...sevens,[n]:1e308})),...names.map(n=>({...sevens,[n]:0}))];
  for(const args of tries){let r;try{r=tool.run(args);}catch(e){refused++;const said=String(e&&e.message).toLowerCase();assert.ok(e&&e.constructor===Error,id+' threw '+(e&&e.constructor&&e.constructor.name)+': '+said+' for '+JSON.stringify(args));
    for(const w of BAD)assert.ok(!said.includes(w),id+' says "'+said+'" for '+JSON.stringify(args));assert.ok(said.length>15,id+': '+said);continue;}
   answered++;assert.ok(r&&typeof r==='object'&&numbersOk(r),id+' gives a number that is none for '+JSON.stringify(args));assert.ok(!/\[object/.test(JSON.stringify(r)),id);}}
 assert.ok(answered>=5&&refused>200,answered+' answered, '+refused+' refused');
 // each tool on rows that hold nothing of use, with arguments otherwise sound: an answer, with real numbers in it
 const m={inputs:{a:7,b:0},formulas:{c:'a * b + a'}};
 const ok={'calc.eoq':{demand:7,order_cost:7,holding:7,days:7,lead_days:7,pack:7},'calc.xyz':{rows:junk2,item:'a',quantity:'b',period:'a'},'calc.newsvendor':{price:8,cost:7,mean:7,sd:7,salvage:0,shortage:7},'calc.markup':{cost:7,price:7,discount:0.7,keep:0.7},'calc.tax':{rows:junk2,amount:'a',rate:'b'},
  'calc.prorate':{amount:7,from:'2026-01-31',to:'2028-02-29',every:'quarter',step:7},'calc.settle':{rows:junk2,paid_by:'a',amount:'a',among:'b',people:[7,'q']},'calc.compound':{rate:7,start:7,add:7,periods:7},'calc.cashflow':{rows:junk2,date:'b',amount:'a',every:'a',until:'b',balance:7,from:'2026-01-01',months:7,floor:7},
  'calc.ltv':{revenue:7,churn:0.7,margin:0.7,acquisition:7,rate:7},'calc.scenario':{...m,scenarios:{s:{b:7}}},'calc.sensitivity':{...m,output:'c',by:0.7},'calc.goalseek':{...m,output:'c',target:7,change:'b'},'calc.payoff':{rows:junk2,option:'a',chances:{a:0.7,b:0.3}},'calc.estimate':{rows:junk2,low:'a',likely:'a',high:'a'},
  'calc.pick':{rows:junk2,value:'a',cost:'a',budget:7,must:'b'},'calc.assign':{rows:junk2,hours:'a',people:{a:7},days:7,who:'b'},'calc.headroom':{rows:junk2,limit:'a',used:'a',rate:'b',today:'2026-12-23',soon:7},'calc.phasing':{rows:junk2,date:'b',value:'a',target:7,year:2027,step:7},'calc.accuracy':{rows:junk2,actual:'a',forecast:'a',by:['a','b']}};
 assert.deepEqual(Object.keys(ok).sort(),Object.keys(PLAN).sort());for(const [name,args] of Object.entries(ok)){const r=PLAN[name].run(args);assert.ok(r&&typeof r==='object'&&numbersOk(r)&&!/\[object/.test(JSON.stringify(r)),name);}
});

// The same question twice gives the same answer, and what was handed in is left as it was.
test('each tool is a pure function: the same answer twice, the arguments untouched',()=>{
 const rows=[{a:3,b:1,d:'2026-01-05',n:'x'},{a:5,b:2,d:'2026-02-05',n:'y'},{a:2,b:4,d:'2026-03-05',n:'x'}],m={inputs:{a:7,b:2},formulas:{c:'a * b + a'}};
 const calls={'calc.eoq':{demand:500,order_cost:20,holding:2},'calc.xyz':{rows,item:'n',quantity:'a',period:'d'},'calc.newsvendor':{price:9,cost:4,mean:50,sd:10},'calc.markup':{cost:4,price:9},'calc.tax':{rows,amount:'a',rate:0.2},'calc.prorate':{amount:500,from:'2026-01-10',to:'2026-04-09'},'calc.settle':{rows,paid_by:'n',amount:'a'},
  'calc.compound':{rate:0.02,start:100,add:10,periods:12},'calc.cashflow':{rows,date:'d',amount:'a',balance:10,from:'2026-01-01',months:4},'calc.ltv':{revenue:30,churn:0.1},'calc.scenario':{...m,scenarios:{s:{b:3}}},'calc.sensitivity':{...m,output:'c'},'calc.goalseek':{...m,output:'c',target:70,change:'b'},
  'calc.payoff':{rows,option:'n',chances:{a:0.5,b:0.5}},'calc.estimate':{rows:[{l:1,m:2,h:6}],low:'l',likely:'m',high:'h'},'calc.pick':{rows,value:'a',cost:'b',budget:5},'calc.assign':{rows,hours:'a',people:{p:4,q:4}},'calc.headroom':{rows,limit:'a',used:'b',rate:0.5,today:'2026-12-23'},'calc.phasing':{rows,date:'d',value:'a',target:120},'calc.accuracy':{rows,actual:'a',forecast:'b'}};
 assert.deepEqual(Object.keys(calls).sort(),Object.keys(PLAN).sort());
 for(const [id,args] of Object.entries(calls)){const before=JSON.stringify(args),first=JSON.stringify(PLAN[id].run(args));assert.equal(JSON.stringify(PLAN[id].run(args)),first,id);assert.equal(JSON.stringify(args),before,id);}
});

// One who paid nothing still shares: Ann 90, Bob 30, Cy 0 → 40 each; Cy pays Ann 40, Bob pays Ann 10.
test('calc.settle counts in a person whose row says they paid nothing',async()=>{
 const {PLAN}=await at('refine-plan');const r=PLAN['calc.settle'].run({rows:[{p:'Ann',a:90},{p:'Bob',a:30},{p:'Cy',a:0}],paid_by:'p',amount:'a'});
 assert.deepEqual(r.transfers,[{from:'Cy',to:'Ann',amount:40},{from:'Bob',to:'Ann',amount:10}]);assert.equal(r.left_out,undefined);assert.equal(r.people.length,3);
});
