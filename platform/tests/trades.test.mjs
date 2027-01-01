import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Three small businesses' data with facts planted in it, and no model anywhere: the jobs the library itself offers for
// each class (job.library({class})), installed as offered, must say what was planted. What an agent would do in a few
// calls is done here by hand, so that the pieces are known to reach the answers before any agent is asked to.
const {at}=scratch('trades-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),refine=layers.callerFor('refine','agent:refine'),out=layers.callerFor('io_out','agent:io_out'),member={writes:[],sees:['io_out'],by:'user:m',user:'m'};
const call=(c,t,a)=>o.callTool(db,c,t,a);
let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;},between=(a,b)=>a+(b-a)*rnd();
const days=(from,to,f)=>{for(let t=Date.parse(from+'T00:00:00Z');t<=Date.parse(to+'T00:00:00Z');t+=86400000)f(new Date(t).toISOString().slice(0,10),new Date(t).getUTCDay());};
const load=async(cls,def,rows)=>{await call(boss,'class.define',{reason:'a trade',source:def});for(let i=0;i<rows.length;i+=400){const r=await call(boss,cls+'.create',{reason:'rows',items:rows.slice(i,i+400).map((data,j)=>({id:'r'+(i+j),data}))});assert.equal(r.failed?.length||0,0,JSON.stringify(r.failed?.[0]));}};
const offered=async(cls,id)=>{const j=(await call(refine,'job.library',{class:cls})).rows.find(x=>x.id===id);assert.equal(j.ready,true,id+' on '+cls+': '+(j.note||''));await call(refine,'job.install',{id,params:j.with,every:'off'});const r=await call(boss,'job.run',{id:id+'_'+cls});assert.equal(r.error,undefined,JSON.stringify(r).slice(0,400));return {told:j.with,returned:r.returned};};
const found=async cls=>(await call(refine,'finding.list',{where:{about:cls},limit:300})).rows;

test('a consulting firm\'s timesheets: the billable share, whose share fell and from which week, what is not yet invoiced',async()=>{
 const T=[];days('2026-09-07','2026-11-27',(day,wd)=>{if(wd===0||wd===6)return;for(const person of ['Priya','Marco','Lena']){const share=person==='Priya'?(day<'2026-10-19'?0.8:0.45):0.7,b=Math.round(8*share*between(0.95,1.05)*2)/2,late=day>='2026-11-16';
  T.push({day,person,project:'Harbor audit',hours:b,billable:true,billable_amount:b*100,billed:!late});T.push({day,person,project:'Internal',hours:8-b,billable:false,billable_amount:0,billed:false});}});
 await load('time_block','class time_block {\n  @layer data\n  day: date, indexed\n  person: text, indexed\n  project: text, indexed\n  hours: number\n  billable: flag\n  billable_amount: number\n  billed: flag\n}',T);
 const all=T.reduce((s,r)=>s+r.hours,0),bill=T.filter(r=>r.billable).reduce((s,r)=>s+r.hours,0),open=T.filter(r=>r.billable&&!r.billed).reduce((s,r)=>s+r.billable_amount,0);
 const u=await offered('time_block','refine.utilization');assert.deepEqual(u.told,{class:'time_block',hours:'hours',billable:'billable',by:'person',date:'day',amount:'billable_amount',billed:'billed'});
 assert.equal(u.returned.hours,all);assert.ok(Math.abs(u.returned.utilization-bill/all)<0.001);
 const f=await found('time_block'),whole=f.find(x=>x.subject==='all');assert.match(whole.says,new RegExp(open+' of it not yet invoiced'));assert.ok(f.some(x=>x.subject==='Priya'));
 // from which week: the weekly rate by person, then where its level moved
 const rows=(await call(refine,'time_block.list',{fields:['day','person','hours','billable_amount'],limit:500})).rows.concat((await call(refine,'time_block.list',{fields:['day','person','hours','billable_amount'],limit:500,offset:500})).rows).map(r=>({...r,billable_hours:r.billable_amount/100}));
 const weekly=await call(refine,'calc.periods',{rows,date:'day',value:'billable_hours/hours',agg:'percent',every:'week',by:['person']});
 const moved=await call(refine,'calc.shifts',{rows:weekly.rows,date:'period',value:'value',by:['person']}),text=JSON.stringify(moved);
 assert.ok(text.includes('2026-10-19'),'the week Priya\'s share fell: '+text.slice(0,500));
});

test('an online shop\'s adverts: the rates of the totals, what loses money, and a page of them',async()=>{
 const A=[],C=[['Brand search','Google Ads',0.06,0.5,0.08,40],['Lookalike','Meta Ads',0.018,0.7,0.012,35],['Decision makers','LinkedIn Ads',0.006,3.6,0.03,90]];
 days('2026-10-01','2026-11-30',day=>{for(const [campaign,channel,ctr,cpc,cvr,worth] of C){const impressions=Math.round(between(6000,12000)),clicks=Math.round(impressions*ctr),spend=Math.round(clicks*cpc*100)/100,conversions=Math.round(clicks*cvr);A.push({day,channel,campaign,impressions,clicks,spend,conversions,revenue:conversions*worth});}});
 await load('ad_row','class ad_row {\n  @layer data\n  day: date, indexed\n  channel: text, indexed\n  campaign: text, indexed\n  impressions: number\n  clicks: number\n  spend: number\n  conversions: number\n  revenue: number\n}',A);
 const sum=(k,f=()=>true)=>A.filter(f).reduce((s,r)=>s+r[k],0);
 const a=await offered('ad_row','refine.adverts');assert.equal(a.returned.losing,2);assert.ok(Math.abs(a.returned.spend-sum('spend'))<0.01);
 const lost=(await found('ad_row')).filter(x=>x.kind==='advert loses money').map(x=>x.subject).sort();assert.deepEqual(lost,['Decision makers','Lookalike']);
 const by=(await call(refine,'ad_row.list',{group:['channel'],agg:{click:'percent:clicks/impressions',cpc:'ratio:spend/clicks',back:'ratio:revenue/spend'},sort:'channel'})).rows;
 for(const r of by){const is=x=>x.channel===r.channel;assert.ok(Math.abs(r.click-100*sum('clicks',is)/sum('impressions',is))<0.001&&Math.abs(r.cpc-sum('spend',is)/sum('clicks',is))<0.0001&&Math.abs(r.back-sum('revenue',is)/sum('spend',is))<0.0001,r.channel);}
 assert.ok(by.find(r=>r.channel==='Google Ads').back>3&&by.find(r=>r.channel==='Meta Ads').back<1);
 const fit=(await call(out,'page.library',{class:'ad_row'})).rows.find(x=>x.id==='results');assert.equal(fit.fits,true);
 const made=await call(out,'page.install',{id:'results',params:{class:'ad_row'},audience:'members'}),pg=await call(member,'page.show',{id:made.made[0].id});
 assert.ok(Math.abs(pg.blocks[1].rows[0].click_rate_percent-100*sum('clicks')/sum('impressions'))<0.001);assert.ok(Math.abs(pg.blocks[1].rows[0].return_on_spend-sum('revenue')/sum('spend'))<0.0001);
});

test('a studio\'s ledger: income and expense by month and kind, a cost that rose, a payment made twice, how long the money lasts',async()=>{
 const L=[];for(let m=7;m<=11;m++){const ym='2026-'+String(m).padStart(2,'0');L.push({date:ym+'-01',amount:-2400,category:'Rent',description:'Studio rent'});if(m===10)L.push({date:ym+'-01',amount:-2400,category:'Rent',description:'Studio rent'});
  for(let k=0;k<5;k++)L.push({date:ym+'-'+String(3+k*5).padStart(2,'0'),amount:Math.round(between(1800,2600)),category:'Workshops',description:'Workshop fees '+m+'/'+k});
  L.push({date:ym+'-05',amount:m>=10?-1900:-950,category:'Software',description:'Subscriptions '+m});L.push({date:ym+'-25',amount:-6200,category:'Wages',description:'Wages '+m});}
 L.push({date:'2026-11-30',amount:-9000,category:'Tax',description:'Quarterly tax'});
 await load('ledger_line','class ledger_line {\n  @layer data\n  date: date, indexed\n  amount: number\n  category: text, indexed\n  description: text\n}',L);
 const inc=L.filter(r=>r.amount>0).reduce((s,r)=>s+r.amount,0),exp=-L.filter(r=>r.amount<0).reduce((s,r)=>s+r.amount,0);
 const s=await offered('ledger_line','refine.statement');assert.deepEqual([s.told,s.returned.income,s.returned.expense],[{class:'ledger_line',date:'date',amount:'amount',kind:'category'},inc,exp]);
 const f=await found('ledger_line'),says=(k,sub)=>f.find(x=>x.kind===k&&x.subject===sub)?.says||'';
 assert.match(says('expense kind','Software'),/^Software: 6650 spent/);assert.match(says('statement month','2026-11'),/short/);assert.match(says('income kind','Workshops'),/100% of all income/);
 // the same payment twice: the library's own job for what is there twice, told the fields that make two lines the same
 await call(refine,'job.install',{id:'refine.duplicates',params:{class:'ledger_line',by:['date','amount','description']},every:'off'});const d=await call(boss,'job.run',{id:'refine.duplicates_ledger_line'});assert.equal(d.error,undefined,JSON.stringify(d).slice(0,300));
 const twice=(await found('ledger_line')).filter(x=>/duplicate|twice|same/i.test(x.kind));assert.equal(twice.length,1,JSON.stringify(twice.map(x=>x.says)).slice(0,300));assert.match(twice[0].says,/^2 objects of ledger_line look like the same thing \(2026-10-01[^,]*, -2400, Studio rent\): r\d+, r\d+$/);
 const rows=(await call(refine,'ledger_line.list',{fields:['date','amount'],limit:500})).rows,run=await call(refine,'biz.runway',{rows,date:'date',amount:'amount',balance:14000});assert.ok(run.runway_months===null||run.runway_months>0);assert.equal(run.months_used.length,3);
 assert.equal((await call(out,'page.library',{class:'ledger_line'})).rows.find(x=>x.id==='money').fits,true);
});

test('what the library offers ready for a shop\'s order lines, a help desk\'s tickets and a staff list — and what it does not',async()=>{
 const def=(cls,fields)=>call(boss,'class.define',{reason:'a trade',source:'class '+cls+' {\n  @layer data\n'+fields.map(f=>'  '+f).join('\n')+'\n}'});
 const ready=async cls=>Object.fromEntries((await call(refine,'job.library',{class:cls})).rows.filter(x=>x.ready&&x.id.startsWith('refine.')&&x.id!=='refine.hotspots').map(x=>[x.id.slice(7),x.with]));
 await def('order_line',['order_id: text, indexed','customer_id: text, indexed','placed_at: date, indexed','product: text, indexed','quantity: number','total: number','cost: number','status: text, indexed']);
 const shop=await ready('order_line');assert.deepEqual(Object.keys(shop).sort(),['best_sellers','cohorts','customers','margin','pairs','reorder']);
 assert.deepEqual([shop.margin,shop.pairs,shop.best_sellers],[{class:'order_line',revenue:'total',cost:'cost',by:'product'},{class:'order_line',group:'order_id',item:'product'},{class:'order_line',item:'product',value:'total'}]);
 await def('help_ticket',['subject: text, searchable','since: date, indexed','solved_at: date','status: text, indexed','assignee: text, indexed','requester_id: text, indexed']);
 const desk=await ready('help_ticket');assert.deepEqual(Object.keys(desk).sort(),['backlog','service'],'a requester of help is not a buyer');assert.deepEqual(desk.service,{class:'help_ticket',opened:'since',closed:'solved_at',by:'assignee'});
 await def('staff_member',['name: text, searchable','department: text, indexed','since: date, indexed','left: date']);
 // the same things under other common names: memberships, what is owed, survey answers, a budget
 await def('membership',['member: text, indexed','plan: text, indexed','started_at: date, indexed','cancelled_at: date','monthly_fee: number']);assert.deepEqual((await ready('membership')).recurring,{class:'membership',customer:'member',amount:'monthly_fee',start:'started_at',end:'cancelled_at'});
 await def('receivable',['invoice_number: text, indexed','customer_name: text, indexed','issued_on: date','due_date: date, indexed','amount_due: number','total: number']);assert.deepEqual((await ready('receivable')).aging,{class:'receivable',due:'due_date',amount:'amount_due',by:'customer_name'});
 await def('survey_answer',['respondent: text','submitted_at: date, indexed','score: number','segment: text, indexed']);assert.deepEqual((await ready('survey_answer')).satisfaction,{class:'survey_answer',score:'score',date:'submitted_at'});
 await def('budget_line',['department: text, indexed','month: date, indexed','planned: number','actual: number']);assert.deepEqual((await ready('budget_line')).variance,{class:'budget_line',actual:'actual',plan:'planned',by:'department'});
 await def('shipment',['tracking: text, indexed','carrier: text, indexed','shipped_at: date, indexed','delivered_at: date']);assert.deepEqual((await ready('shipment')).service,{class:'shipment',opened:'shipped_at',closed:'delivered_at'});assert.deepEqual(Object.keys(await ready('survey_answer')).sort(),['outliers','satisfaction'],'an answer handed in is not work waiting');
 // the only number a class has is the number a job about one number means; with two, it is asked which
 assert.deepEqual((await ready('survey_answer')).outliers,{class:'survey_answer',field:'score'});assert.equal((await ready('order_line')).outliers,undefined);
 // a class no feed fills has nothing to be brought up to date from
 {const r=(await call(boss,'job.library',{class:'survey_answer'})).rows.find(x=>x.id==='data.refresh');assert.deepEqual([r.fits,r.ready],[false,undefined]);assert.match(r.note,/No feed fills "survey_answer"/);}
 // where things are: a field of type place serves, and a class that says nowhere where it is does not fit
 await def('depot',['name: text, searchable','spot: place']);const lib=Object.fromEntries((await call(refine,'job.library',{class:'depot'})).rows.map(x=>[x.id,x]));
 assert.deepEqual([lib['refine.hotspots'].fits,lib['refine.hotspots'].ready,lib['refine.hotspots'].with],[true,true,{class:'depot',place:'spot'}]);
 const none=(await call(refine,'job.library',{class:'survey_answer'})).rows.find(x=>x.id==='refine.hotspots');assert.equal(none.fits,false);assert.match(none.note,/place, or lat and lon/);
 await assert.rejects(()=>call(refine,'job.install',{id:'refine.hotspots',params:{class:'survey_answer'},reason:'nowhere'}),/needs place, or lat and lon/);
 await call(boss,'depot.create',{reason:'depots',items:Array.from({length:7},(_,i)=>({id:'d'+i,data:{name:'Depot '+i,spot:{lat:41+i*0.01,lon:-96+i*0.01}}}))});
 const made=await call(refine,'job.install',{id:'refine.hotspots',params:lib['refine.hotspots'].with,reason:'where depots gather'});const ran=await call(refine,'job.run',{id:made.id||made.job,reason:'now'});
 assert.equal(ran.error,undefined,JSON.stringify(ran).slice(0,400));assert.equal((ran.returned||ran.result||ran).groups,1,JSON.stringify(ran).slice(0,400));
 const staff=await ready('staff_member');assert.deepEqual(Object.keys(staff).sort(),['headcount','lifetime']);assert.deepEqual(staff.headcount,{class:'staff_member',hired:'since',left:'left',by:'department'});
});

test('a warehouse\'s stock: what ran out, the money tied up, and the few things that hold most of it',async()=>{
 const I=[['Tent',12,140,220,'Camping'],['Stove',0,25,60,'Camping'],['Lamp',3,9,25,'Camping'],['Rope',400,4,12,'Climbing'],['Boots',30,95,130,'Footwear'],['Laces',900,0.5,2,'Footwear']].map(([name,on_hand,unit_cost,price,category])=>({name,on_hand,unit_cost,price,category}));
 await load('stock_item','class stock_item {\n  @layer data\n  name: text, searchable\n  category: text, indexed\n  on_hand: number\n  unit_cost: number\n  price: number\n}',I);
 const s=await offered('stock_item','refine.stock');assert.deepEqual(s.told,{class:'stock_item',stock:'on_hand',cost:'unit_cost',price:'price',name:'name',by:'category'});assert.deepEqual(s.returned.kinds!==undefined&&[s.returned.kinds,s.returned.units,s.returned.ran_out,s.returned.running_low],[6,1345,1,1]);
 const f=await found('stock_item'),whole=f.find(x=>x.subject==='all');const cost=12*140+3*9+400*4+30*95+900*0.5,sale=12*220+3*25+400*12+30*130+900*2;
 assert.equal(whole.kind,'stock ran out');assert.equal(whole.says,'stock_item: 6 kinds, 1345 units; 1 ran out, 1 more at or below 5; '+cost+' tied up at cost; would sell for '+sale+', leaving '+(sale-cost)+'; 3 of 6 make 80% of the value at cost');
 assert.match(f.find(x=>x.kind==='stock held'&&x.subject==='Boots').says,/^Boots: 30 units, 2850 \(value at cost\), 43\.\d% of all$/);assert.match(f.find(x=>x.kind==='stock kind'&&x.subject==='Camping').says,/^Camping: 3 kinds, 15 units; 1 ran out, 1 more at or below 5; 1707 tied up at cost/);
 const bare=await call(refine,'biz.stock',{rows:[{q:2},{q:0},{q:null}],stock:'q'});assert.deepEqual([bare.kinds,bare.units,bare.ran_out,bare.running_low,bare.ranked_by,bare.skipped,bare.value_at_cost],[2,2,1,1,'units',1,undefined]);
 for(const q of ['inventory','库存','stock value']){const l=await call(refine,'job.library',{q});assert.ok(l.rows.slice(0,3).some(x=>x.id==='refine.stock'),q+' → '+l.rows.slice(0,3).map(x=>x.id));}
});
