import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The refinery's tools for operations and quality (refine-ops.ts) — called as they are, each a plain function.
const {at}=scratch('refine-ops-test');
const {OPS}=await at('refine-ops'),t=(tool,a)=>OPS[tool].run(a);

test('requests against the hours allowed, hours worked, a register, final marks',()=>{
 assert.equal(Object.keys(OPS).length,20);for(const [name,k] of Object.entries(OPS))assert.ok(/^(calc|date)\.[a-z]+$/.test(name)&&k.title.length>40&&k.args.startsWith('{')&&typeof k.run==='function',name);
 // high has 4 hours, normal 24. 09:00 + 4 h is due 13:00: closed 12:00 is met, took 3. 10:00 + 4 h is due 14:00: closed 16:30 is 2.5 h late.
 // normal 2 Mar 09:00 is due 3 Mar 09:00: closed 08:00 is met, took 23. Open since 1 Mar 09:00, due 2 Mar 09:00: at 3 Mar 09:00 it is 24 h late.
 // Open since 3 Mar 08:00 is due 4 Mar 08:00: still "open". Met 2 of the 3 closed: 0.6667. "low" has no hours; a row with no opened is left out.
 const s=t('calc.sla',{rows:[{p:'high',o:'2026-03-02T09:00',c:'2026-03-02T12:00'},{p:'High',o:'2026-03-02T10:00',c:'2026-03-02T16:30'},{p:'normal',o:'2026-03-02T09:00',c:'2026-03-03T08:00'},{p:'normal',o:'2026-03-01T09:00',c:null},{p:'normal',o:'2026-03-03T08:00'},{p:'low',o:'2026-03-03T08:00'},{p:'high',o:null}],
  opened:'o',closed:'c',priority:'p',hours:{high:4,normal:24},now:'2026-03-03T09:00'});
 assert.deepEqual(s.rows.slice(0,5).map(r=>[r.due,r.state,r.late_by,r.took]),[['2026-03-02T13:00','met',0,3],['2026-03-02T14:00','breached',2.5,6.5],['2026-03-03T09:00','met',0,23],['2026-03-02T09:00','late',24,undefined],['2026-03-04T08:00','open',0,undefined]]);
 assert.deepEqual([s.n,s.met,s.breached,s.late,s.open,s.share_met,s.longest_late,s.no_hours_for,s.left_out,s.rows[5].state],[5,2,1,1,1,0.6667,24,1,1,undefined]);
 assert.deepEqual(s.priorities,[{priority:'high',n:2,met:1,breached:1,late:0,open:0,share_met:0.5},{priority:'normal',n:3,met:1,breached:0,late:1,open:1,share_met:1}]);
 assert.deepEqual(t('calc.sla',{rows:[],opened:'o',hours:8}),{rows:[],n:0,met:0,breached:0,late:0,open:0,share_met:null,longest_late:0});
 assert.equal(t('calc.sla',{rows:[{o:'2026-03-02',c:'2026-03-02T08:00',k:'x'}],opened:'o',closed:'c',priority:'k',hours:{otherwise:8}}).rows[0].state,'met');
 assert.throws(()=>t('calc.sla',{rows:[],opened:'o',hours:{high:4}}),/priority names the field/);assert.throws(()=>t('calc.sla',{rows:[],opened:'o'}),/hours is the hours allowed/);
 assert.throws(()=>t('calc.sla',{rows:[],opened:'o',hours:8,now:'today'}),/no clock is read/);
 // ann: Monday 2 Mar 09:00–17:30 less a 30-minute break is 8 h; Tuesday to Friday 09:00–19:00 is 10 h each: 48 h, 8 past 40; past 8 a day: 4 × 2 = 8.
 // The night of Monday 9 Mar 22:00 to 06:00 is 8 h in the week of the 9th. bob: 09:00–13:00 and 12:00–14:00 on one day are 6 h and overlap.
 const shifts=[['ann','2026-03-02T09:00','2026-03-02T17:30',30],['ann','2026-03-03T09:00','2026-03-03T19:00'],['ann','2026-03-04T09:00','2026-03-04T19:00'],['ann','2026-03-05T09:00','2026-03-05T19:00'],['ann','2026-03-06T09:00','2026-03-06T19:00'],
  ['ann','2026-03-09T22:00','2026-03-10T06:00'],['bob','2026-03-02T09:00','2026-03-02T13:00'],['bob','2026-03-02T12:00','2026-03-02T14:00'],['bob','2026-03-03T09:00','2026-03-03T08:00'],['bob','2026-03-03',null]].map(([who,s,e,b])=>({who,s,e,b}));
 const h=t('calc.timesheet',{rows:shifts,who:'who',start:'s',end:'e',break:'b',daily:8});
 assert.deepEqual(h.weeks,[{who:'ann',week:'2026-03-02',shifts:5,hours:48,overtime:8,over_daily:8},{who:'ann',week:'2026-03-09',shifts:1,hours:8,overtime:0,over_daily:0},{who:'bob',week:'2026-03-02',shifts:2,hours:6,overtime:0,over_daily:0}]);
 assert.deepEqual([h.people,h.hours,h.overtime,h.overlaps,h.left_out],[[{who:'ann',shifts:6,weeks:2,hours:56,overtime:8},{who:'bob',shifts:2,weeks:1,hours:6,overtime:0}],62,8,[{who:'bob',rows:[7,8]}],2]);
 // with no break taken off, Monday is 8.5 h: 48.5 in the week, 3.5 past 45
 assert.deepEqual([t('calc.timesheet',{rows:shifts.slice(0,5),who:'who',start:'s',end:'e',weekly:45}).overtime,t('calc.timesheet',{rows:[],who:'who',start:'s',end:'e'})],[3.5,{weeks:[],people:[],hours:0,overtime:0,overlaps:[]}]);
 assert.throws(()=>t('calc.timesheet',{rows:[],who:'who',start:'s'}),/end is the name of a field/);assert.throws(()=>t('calc.timesheet',{rows:[],who:'who',start:'s',end:'e',weekly:0}),/weekly is the hours of a week/);
 // ann: present, P, late, absent — there 3 of 4: 0.75, late 1 of the 3 there: 0.3333. bob: yes, sick (excused: counts neither way), A, false — there 1 of 3: 0.3333.
 // In all 3 present + 1 late of 7 that count: 0.5714; late 1 of 4: 0.25. The week of 2 Mar: 3 there of 3; the week of 9 Mar: 1 (late) of 4.
 const marks=[['ann','2026-03-02','present'],['ann','2026-03-03','P'],['ann','2026-03-09','late'],['ann','2026-03-10','absent'],['bob','2026-03-02','yes'],['bob','2026-03-03','sick'],['bob','2026-03-09','A'],['bob','2026-03-10',false],['cy','2026-03-10','??'],['cy','2026-03-10',null]].map(([who,d,m])=>({who,d,m}));
 const r=t('calc.attendance',{rows:marks,who:'who',mark:'m',date:'d'});
 assert.deepEqual([r.n,r.present,r.late,r.absent,r.excused,r.attendance,r.late_share,r.not_read,r.left_out,r.every],[8,3,1,3,1,0.5714,0.25,['??'],2,'week']);
 assert.deepEqual(r.people,[{who:'bob',n:4,present:1,late:0,absent:2,excused:1,attendance:0.3333,late_share:0},{who:'ann',n:4,present:2,late:1,absent:1,excused:0,attendance:0.75,late_share:0.3333}]);
 assert.deepEqual(r.periods,[{period:'2026-03-02',n:4,present:3,late:0,absent:0,excused:1,attendance:1,late_share:0},{period:'2026-03-09',n:4,present:0,late:1,absent:3,excused:0,attendance:0.25,late_share:1}]);
 assert.deepEqual(t('calc.attendance',{rows:marks,who:'who',mark:'m',date:'d',every:'month'}).periods.map(p=>[p.period,p.n]),[['2026-03',8]]);
 const own=t('calc.attendance',{rows:[{w:1,m:'here'},{w:1,m:'Gone'},{w:1,m:'p'}],who:'w',mark:'m',present:['here'],absent:'gone'});assert.deepEqual([own.attendance,own.periods,own.people[0].absent],[0.6667,undefined,1]);
 assert.deepEqual(t('calc.attendance',{rows:[],who:'w',mark:'m'}),{n:0,present:0,late:0,absent:0,excused:0,attendance:null,late_share:null,people:[]});
 assert.throws(()=>t('calc.attendance',{rows:[],who:'w',mark:'m',every:'year'}),/"day", "week" or "month"/);assert.throws(()=>t('calc.attendance',{rows:[],who:'w',mark:'m',late:[{}]}),/marks that mean late/);
 // Homework is out of 50, weights 0.2, 0.3, 0.5. A: 40/50 = 80 → 16 + 0.3 × 70 = 21 + 0.5 × 90 = 45: 82. B: 20 + 27 + 47.5 = 94.5.
 // C has no final: over what it has, (0.2 × 50 + 0.3 × 60) ÷ 0.5 = 56 — with a missing part as 0, 28. D has nothing. Mean of 82, 94.5, 56: 77.5.
 const pupils=[{n:'A',hw:40,mid:70,fin:90},{n:'B',hw:50,mid:90,fin:95},{n:'C',hw:25,mid:60,fin:null},{n:'D'}],parts={hw:0.2,mid:0.3,fin:0.5};
 const g=t('calc.grades',{rows:pupils,parts,out_of:{hw:50},bands:{A:90,B:80,C:70,D:60}});
 assert.deepEqual(g.rows,[{n:'A',hw:40,mid:70,fin:90,mark:82,letter:'B',rank:2,percentile:66.67},{n:'B',hw:50,mid:90,fin:95,mark:94.5,letter:'A',rank:1,percentile:100},{n:'C',hw:25,mid:60,fin:null,mark:56,letter:null,rank:3,percentile:33.33,missing:['fin']},{n:'D',mark:null,letter:null,rank:null,percentile:null,missing:['hw','mid','fin']}]);
 assert.deepEqual([g.n,g.mean,g.median,g.highest,g.lowest,g.letters,g.incomplete,g.left_out],[3,77.5,82,94.5,56,{B:1,A:1},1,1]);
 const z=t('calc.grades',{rows:pupils,parts,out_of:{hw:50},missing:'zero',as:'final_mark'});assert.deepEqual([z.rows[2].final_mark,z.rows[2].letter,z.rows[0].rank,z.as],[28,undefined,2,'final_mark']);
 assert.deepEqual(t('calc.grades',{rows:[{a:10},{a:10}],parts:{a:1},out_of:20}).rows.map(x=>[x.mark,x.rank,x.percentile]),[[50,1,100],[50,1,100]]);assert.equal(t('calc.grades',{rows:[],parts:{a:1}}).mean,null);
 assert.throws(()=>t('calc.grades',{rows:[],parts:{a:0}}),/parts names each field/);assert.throws(()=>t('calc.grades',{rows:[],parts:{a:1},missing:'drop'}),/missing is "skip"/);assert.throws(()=>t('calc.grades',{rows:[],parts:{a:1},bands:['A']}),/bands gives each letter/);
});

test('meter readings, fuel, what is due for service',()=>{
 // Meter A every ten days: 100, 150, 200, 260, 500 — usage 50, 50, 60, 240; a day 5, 5, 6, 24. The median rate is 5.5, and 24 > 3 × 5.5 is a jump.
 // In all 400 over 40 days: 10 a day. Meter B goes from 900 to 880: backwards, and counted in no total.
 const c=t('calc.consumption',{rows:[{m:'A',d:'2026-01-11',v:150},{m:'A',d:'2026-01-01',v:100},{m:'A',d:'2026-01-21',v:200},{m:'A',d:'2026-01-31',v:260},{m:'A',d:'2026-02-10',v:500},{m:'B',d:'2026-01-01',v:900},{m:'B',d:'2026-02-01',v:880},{m:'B',d:null,v:1}],meter:'m',date:'d',reading:'v'});
 assert.deepEqual(c.rows,[{meter:'A',from:'2026-01-01',to:'2026-01-11',days:10,usage:50,per_day:5},{meter:'A',from:'2026-01-11',to:'2026-01-21',days:10,usage:50,per_day:5},{meter:'A',from:'2026-01-21',to:'2026-01-31',days:10,usage:60,per_day:6},{meter:'A',from:'2026-01-31',to:'2026-02-10',days:10,usage:240,per_day:24,flag:'jump'},{meter:'B',from:'2026-01-01',to:'2026-02-01',days:31,usage:null,per_day:null,flag:'backwards'}]);
 assert.deepEqual([c.meters,c.left_out],[[{meter:'A',readings:5,from:'2026-01-01',to:'2026-02-10',usage:400,days:40,per_day:10,backwards:0,jumps:1},{meter:'B',readings:2,from:'2026-01-01',to:'2026-02-01',usage:0,days:0,per_day:null,backwards:1,jumps:0}],1]);
 assert.deepEqual(t('calc.consumption',{rows:[{d:'2026-01-01',v:'1,000'},{d:'2026-01-03',v:1030}],date:'d',reading:'v'}),{rows:[{from:'2026-01-01',to:'2026-01-03',days:2,usage:30,per_day:15}],meters:[{readings:2,from:'2026-01-01',to:'2026-01-03',usage:30,days:2,per_day:15,backwards:0,jumps:0}]});
 assert.deepEqual(t('calc.consumption',{rows:[],date:'d',reading:'v'}),{rows:[],meters:[]});assert.throws(()=>t('calc.consumption',{rows:[],date:'d',reading:'v',jump:1}),/a number above 1/);assert.throws(()=>t('calc.consumption',{rows:[],date:'d'}),/reading is the name of a field/);
 // The fill at 1000 only sets the start. To 1500 on 40: 500 ÷ 40 = 12.5 a unit, 8 per 100, 64 ÷ 500 = 0.128 a distance.
 // The part fill at 1900 (20, costing 30) goes with the full one at 2300 (44, costing 66): 800 on 64 is 12.5, 8 per 100, 96 ÷ 800 = 0.12.
 // In all 1300 on 104: 12.5; 160 ÷ 1300 = 0.1231. The truck does 300 on 60: 5 a unit — the thirstiest comes first.
 const f=t('calc.fuel',{rows:[{v:'car',o:1500,l:40,c:64,full:true},{v:'car',o:1000,l:40,c:60,full:true},{v:'car',o:1900,l:20,c:30,full:false},{v:'car',o:2300,l:44,c:66,full:true},{v:'truck',o:100,l:80,c:100,full:true},{v:'truck',o:400,l:60,c:90,full:true},{v:'truck',o:500,l:null}],vehicle:'v',odometer:'o',fuel:'l',cost:'c',full:'full'});
 assert.deepEqual(f.rows,[{vehicle:'car',from:1000,to:1500,distance:500,fuel:40,per_fuel:12.5,per_100:8,cost:64,cost_per_distance:0.128},{vehicle:'car',from:1500,to:2300,distance:800,fuel:64,per_fuel:12.5,per_100:8,cost:96,cost_per_distance:0.12},{vehicle:'truck',from:100,to:400,distance:300,fuel:60,per_fuel:5,per_100:20,cost:90,cost_per_distance:0.3}]);
 assert.deepEqual([f.vehicles,f.left_out],[[{vehicle:'truck',fills:2,stretches:1,distance:300,fuel:60,per_fuel:5,per_100:20,cost:90,cost_per_distance:0.3},{vehicle:'car',fills:4,stretches:2,distance:1300,fuel:104,per_fuel:12.5,per_100:8,cost:160,cost_per_distance:0.1231}],1]);
 assert.deepEqual(t('calc.fuel',{rows:[{o:10,l:5}],odometer:'o',fuel:'l'}),{rows:[],vehicles:[{fills:1,stretches:0,distance:0,fuel:0,per_fuel:null,per_100:null}]});
 assert.deepEqual(t('calc.fuel',{rows:[{o:0,l:5},{o:100,l:10}],odometer:'o',fuel:'l'}).rows,[{from:0,to:100,distance:100,fuel:10,per_fuel:10,per_100:10}]);
 assert.throws(()=>t('calc.fuel',{rows:[],fuel:'l'}),/odometer is the name of a field/);
 // Today is 23 Dec 2026. A: done 1 Jun, every 180 days: due 28 Nov, 25 days late. B: done 1 Dec, every 30: due 31 Dec, in 8 days — soon.
 // C: at 14,800, serviced at 10,000, every 5,000: 200 left, at 50 a day 4 days — due 27 Dec. D: at 15,200: 200 over. E: every 365 days (due 1 Dec 2027,
 // in 343 days) and 9,000 of 10,000 left: ok. F says nothing.
 const m=t('calc.upkeep',{rows:[{id:'A',last:'2026-06-01',every:180},{id:'B',last:'2026-12-01',every:30},{id:'C',km:14800,at:10000,gap:5000,daily:50},{id:'D',km:15200,at:10000,gap:5000},{id:'E',last:'2026-12-01',every:365,km:1000,at:0,gap:10000},{id:'F'}],
  today:'2026-12-23',last:'last',every_days:'every',usage:'km',last_usage:'at',every_usage:'gap',per_day:'daily'});
 assert.deepEqual(m.rows.map(r=>[r.id,r.next_due,r.due_in,r.usage_left,r.state]),[['A','2026-11-28',-25,null,'overdue'],['B','2026-12-31',8,null,'due soon'],['C','2026-12-27',4,200,'due soon'],['D',null,null,-200,'overdue'],['E','2027-12-01',343,9000,'ok'],['F',null,null,null,'no schedule']]);
 assert.deepEqual([m.counts,m.today],[{overdue:2,'due soon':2,ok:1,'no schedule':1},'2026-12-23']);
 const m2=t('calc.upkeep',{rows:[{last:'2026-12-01'},{last:'2026-06-01'},{last:'soon'}],today:'2026-12-23',last:'last',every_days:30,soon:3});assert.deepEqual(m2.rows.map(r=>[r.due_in,r.state,r.usage_left]),[[8,'ok',undefined],[-175,'overdue',undefined],[null,'no schedule',undefined]]);
 // by use alone, with no usual day: 400 of 5,000 left is under a tenth — due soon
 assert.equal(t('calc.upkeep',{rows:[{km:4600,at:0}],today:'2026-12-23',usage:'km',last_usage:'at',every_usage:5000}).rows[0].state,'due soon');
 assert.deepEqual(t('calc.upkeep',{rows:[],today:'2026-12-23',last:'last',every_days:30}),{rows:[],counts:{},today:'2026-12-23'});
 assert.throws(()=>t('calc.upkeep',{rows:[],last:'last',every_days:30}),/no clock is read/);assert.throws(()=>t('calc.upkeep',{rows:[],today:'2026-12-23',last:'last'}),/Say how service comes round/);
});

test('bookings against room, staff against the ratio, a waiting line',()=>{
 // Yoga on Monday: 2 + 1 + 1 = 4 of 4, full. Yoga on Tuesday: 6 of 4, over by 2 (fill 1.5). Pilates: 1 of 10. Spin has no capacity. Known: 11 of 18 = 0.6111.
 const c=t('calc.capacity',{rows:[{k:'yoga',d:'mon',n:2},{k:'yoga',d:'mon',n:1},{k:'yoga',d:'mon',n:1},{k:'yoga',d:'tue',n:6},{k:'pilates',d:'mon',n:1},{k:'spin',d:'mon',n:1},{k:null,d:'mon',n:1}],slot:['k','d'],amount:'n',capacity:{yoga:4,pilates:10}});
 assert.deepEqual(c.slots,[{k:'yoga',d:'tue',bookings:1,booked:6,capacity:4,free:-2,fill:1.5,state:'over'},{k:'yoga',d:'mon',bookings:3,booked:4,capacity:4,free:0,fill:1,state:'full'},{k:'pilates',d:'mon',bookings:1,booked:1,capacity:10,free:9,fill:0.1,state:'room'},{k:'spin',d:'mon',bookings:1,booked:1,capacity:null,free:null,fill:null,state:'no capacity'}]);
 assert.deepEqual([c.n,c.over,c.full,c.booked,c.capacity,c.fill,c.left_out],[4,1,1,11,18,0.6111,1]);
 assert.deepEqual(t('calc.capacity',{rows:[{s:'a'},{s:'a'},{s:'b'}],slot:'s',capacity:2}).slots.map(x=>[x.s,x.booked,x.state]),[['a',2,'full'],['b',1,'room']]);
 assert.deepEqual(t('calc.capacity',{rows:[{s:'a',cap:3,room:'R'},{s:'a',cap:3,room:'R'}],slot:'s',capacity:'cap'}).slots[0].free,1);assert.equal(t('calc.capacity',{rows:[{s:'a',room:'R'}],slot:'s',resource:'room',capacity:{R:5}}).slots[0].capacity,5);
 assert.deepEqual(t('calc.capacity',{rows:[],slot:'s',capacity:2}),{slots:[],n:0,over:0,full:0,booked:0,capacity:0,fill:null});
 assert.throws(()=>t('calc.capacity',{rows:[],slot:'s'}),/capacity is the room a slot has/);assert.throws(()=>t('calc.capacity',{rows:[],capacity:3}),/slot is a field/);
 // One member of staff for every four: 9 need 3 (2 there: 1 short), 8 need 2 (exact), 3 need 1 (1 to spare), nobody needs none (1 to spare).
 const s=t('calc.staffing',{rows:[{d:9,s:2},{d:8,s:2},{d:3,s:2},{d:0,s:1},{d:null,s:1}],demand:'d',staff:'s',ratio:4});
 assert.deepEqual(s.rows.slice(0,4).map(r=>[r.needed,r.short,r.spare,r.each_has,r.state]),[[3,1,0,4.5,'short'],[2,0,0,4,'exact'],[1,0,1,1.5,'spare'],[0,0,1,0,'spare']]);
 assert.deepEqual([s.slots,s.short,s.staff_short,s.spare,s.demand,s.staff,s.needed,s.left_out,s.rows[4]],[4,1,1,2,20,7,6,1,{d:null,s:1}]);
 // never fewer than two while anyone is there; infants at one for three: 7 need 3
 assert.deepEqual(t('calc.staffing',{rows:[{d:3,s:2,q:4},{d:7,s:2,q:3},{d:6,s:0,q:3}],demand:'d',staff:'s',ratio:'q',least:2}).rows.map(r=>[r.needed,r.state,r.each_has]),[[2,'exact',1.5],[3,'short',3.5],[2,'short',null]]);
 assert.deepEqual(t('calc.staffing',{rows:[],demand:'d',staff:'s',ratio:4}),{rows:[],slots:0,short:0,staff_short:0,spare:0,demand:0,staff:0,needed:0});
 assert.throws(()=>t('calc.staffing',{rows:[],demand:'d',staff:'s'}),/ratio is how many one member of staff may look after/);assert.throws(()=>t('calc.staffing',{rows:[],demand:'d',staff:'s',ratio:0}),/a number above 0/);
 // One server, 8 come an hour, 10 served an hour: ρ = 0.8, P(wait) = 0.8, waiting 0.8 × 0.8 ÷ 0.2 = 3.2, wait 3.2 ÷ 8 h = 24 min, in all 24 + 6 = 30 min, 4 there.
 assert.deepEqual(t('calc.queue',{arrivals:8,service:10}),{servers:1,load:0.8,utilisation:0.8,stable:true,wait_share:0.8,waiting:3.2,wait_minutes:24,time_minutes:30,in_all:4,least_servers:1});
 // Two servers, 8 an hour, 5 each: a = 1.6, ρ = 0.8. Erlang C = (1.6² ÷ 2 ÷ 0.2) ÷ (1 + 1.6 + 6.4) = 6.4 ÷ 9 = 0.7111; waiting 0.7111 × 4 = 2.8444;
 // wait 2.8444 ÷ 8 h = 21.3333 min; in all + 12 = 33.3333 min. With three: (0.682667 ÷ 0.466667) ÷ (3.88 + 1.462857) = 0.2738 → a wait of 2.35 min, within 5.
 assert.deepEqual(t('calc.queue',{arrivals:8,service:5,servers:2,target:5}),{servers:2,load:1.6,utilisation:0.8,stable:true,wait_share:0.7111,waiting:2.8444,wait_minutes:21.3333,time_minutes:33.3333,in_all:4.4444,least_servers:2,servers_for_target:3});
 assert.equal(t('calc.queue',{arrivals:8,service:5,servers:3}).wait_minutes,2.3468);
 assert.deepEqual(t('calc.queue',{arrivals:10,service:5,servers:2}),{servers:2,load:2,utilisation:1,stable:false,least_servers:3});
 assert.throws(()=>t('calc.queue',{service:5}),/arrivals is how many come in an hour/);assert.throws(()=>t('calc.queue',{arrivals:1,service:5,servers:0}),/servers is a whole number/);
});

test('a control chart, a process against its limits, checklists, doses',()=>{
 // The first eight (10, 12, 11, 13, 10, 12, 11, 13): mean 92 ÷ 8 = 11.5; steps 2, 1, 2, 3, 2, 1, 2 average 13 ÷ 7 = 1.857143; ÷ 1.128 = 1.6464;
 // limits 11.5 ± 4.9392 = 16.4392 and 6.5608. The ninth (20) is out; from the eighth (13) to the sixteenth every point is above 11.5: a run of 9.
 const values=[10,12,11,13,10,12,11,13,20,12,12,13,12,12,13,12];
 const k=t('calc.control',{values,base:8});
 assert.deepEqual(k,{n:16,base:8,centre:11.5,sigma:1.6464,upper:16.4392,lower:6.5608,out:[{at:9,value:20,side:'above'}],runs:[{from:8,to:16,side:'above',length:9}],in_control:false});
 const steady=t('calc.control',{rows:[{d:'2026-03-03',v:11},{d:'2026-03-01',v:10},{d:'2026-03-02',v:12},{d:'2026-03-04',v:'n/a'},{d:null,v:99}],field:'v',order:'d'});
 // 10, 12, 11 in order of date: mean 11, steps 2 and 1 → 1.5 ÷ 1.128 = 1.3298; limits 11 ± 3.9894
 assert.deepEqual(steady,{n:3,base:3,centre:11,sigma:1.3298,upper:14.9894,lower:7.0106,out:[],runs:[],in_control:true,left_out:2});
 assert.deepEqual(t('calc.control',{values:[5,5,5,6],base:3,run:2}),{n:4,base:3,centre:5,sigma:0,upper:5,lower:5,out:[{at:4,value:6,side:'above'}],runs:[],in_control:false});
 assert.throws(()=>t('calc.control',{values:[1]}),/at least two numbers/);assert.throws(()=>t('calc.control',{values:[1,2,3],base:9}),/base is a whole number from 2 to 3/);assert.throws(()=>t('calc.control',{}),/Give values/);
 // 9.8, 10, 10.2, 10, 10: mean 10; s = √(0.08 ÷ 4) = 0.1414. Between 9.4 and 10.6: cp = 1.2 ÷ (6 × 0.141421) = 1.4142, cpk the same (it is centred).
 // Between 9.9 and 10.1: cp = 0.2 ÷ 0.848528 = 0.2357; one below, one above: 2 of 5 out. With only an upper limit of 10.3: cpk = 0.3 ÷ 0.424264 = 0.7071.
 const sizes=[9.8,10,10.2,10,10,null];
 assert.deepEqual(t('calc.capability',{values:sizes,lower:9.4,upper:10.6}),{n:5,mean:10,stdev:0.1414,lower:9.4,upper:10.6,cp:1.4142,cpk:1.4142,below:0,above:0,out:0,share_out:0,verdict:'capable',left_out:1});
 assert.deepEqual(t('calc.capability',{rows:sizes.map(v=>({v})),field:'v',lower:9.9,upper:10.1}),{n:5,mean:10,stdev:0.1414,lower:9.9,upper:10.1,cp:0.2357,cpk:0.2357,below:1,above:1,out:2,share_out:0.4,verdict:'not capable',left_out:1});
 const up=t('calc.capability',{values:sizes,upper:10.3});assert.deepEqual([up.cp,up.cpk,up.lower,up.verdict],[undefined,0.7071,undefined,'not capable']);
 // off-centre: between 9.4 and 10.5 the nearer limit is 0.5 away: cpk = 0.5 ÷ 0.424264 = 1.1785 — just capable
 assert.deepEqual([t('calc.capability',{values:sizes,lower:9.4,upper:10.5}).cpk,t('calc.capability',{values:sizes,lower:9.4,upper:10.5}).verdict],[1.1785,'just capable']);
 assert.throws(()=>t('calc.capability',{values:[1,2]}),/lower and upper are the least and the most allowed/);assert.throws(()=>t('calc.capability',{values:[1,2],lower:3,upper:2}),/lower under upper/);
 assert.throws(()=>t('calc.capability',{values:[2,2,2],upper:3}),/all the same/);assert.throws(()=>t('calc.capability',{values:[],upper:3}),/at least two numbers/);
 // Six lines, three done: 0.5. The morning round has 2 of 3, the evening 1 of 3, none complete. ann did 2 of 2, bob 1 of 4.
 // "fridge temp" was left both times it was asked (1), "bins" once of two (0.5).
 const lines=[['am','ann','floor',true],['am','ann','bins','yes'],['am','bob','fridge temp',null],['pm','bob','floor','x'],['pm','bob','bins','no'],['pm','bob','fridge temp',false]].map(([l,w,i,ok])=>({l,w,i,ok}));
 assert.deepEqual(t('calc.checklist',{rows:lines,done:'ok',list:'l',who:'w',item:'i'}),{n:6,done:3,open:3,share_done:0.5,lists:[{list:'pm',n:3,done:1,share_done:0.3333},{list:'am',n:3,done:2,share_done:0.6667}],complete:0,
  people:[{who:'bob',n:4,done:1,share_done:0.25},{who:'ann',n:2,done:2,share_done:1}],undone:[{item:'fridge temp',n:2,undone:2,share_undone:1},{item:'bins',n:2,undone:1,share_undone:0.5}]});
 assert.deepEqual([t('calc.checklist',{rows:lines.slice(0,2),done:'ok',list:'l'}).complete,t('calc.checklist',{rows:lines,done:'ok',item:'i',top:1}).undone.length,t('calc.checklist',{rows:[],done:'ok'})],[1,1,{n:0,done:0,open:0,share_done:null}]);
 assert.throws(()=>t('calc.checklist',{rows:lines}),/done is the name of a field/);assert.throws(()=>t('calc.checklist',{rows:lines,done:'ok',top:0}),/top is a whole number/);
 // Every 8 hours from 2 Mar 08:00 to 3 Mar 08:00: 08:00, 16:00, 00:00, 08:00. Given at 08:10 (10 min off), 17:30 (90 min from 16:00: fits no dose —
 // the 16:00 is missed), 23:45 (15 min early). At 3 Mar 02:00 the last is still to come. Taken 2 of the 3 that are settled: 0.6667.
 const d=t('calc.dose',{from:'2026-03-02T08:00',to:'2026-03-03T08:00',every:8,rows:[{at:'2026-03-02T23:45'},{at:'2026-03-02T08:10'},{at:'2026-03-02T17:30'},{at:'later'}],time:'at',now:'2026-03-03T02:00'});
 assert.deepEqual(d,{doses:[{due:'2026-03-02T08:00',state:'taken',at:'2026-03-02T08:10',off_by:10},{due:'2026-03-02T16:00',state:'missed'},{due:'2026-03-03T00:00',state:'taken',at:'2026-03-02T23:45',off_by:-15},{due:'2026-03-03T08:00',state:'to come'}],
  n:4,taken:2,missed:1,due:0,to_come:1,share_taken:0.6667,extra:['2026-03-02T17:30'],within:60,left_out:1});
 // at 16:20 the 16:00 dose is not given yet but its hour is not up: "due"; with no {now} it would be missed; within 90 minutes the 17:30 counts
 assert.deepEqual(t('calc.dose',{from:'2026-03-02T08:00',to:'2026-03-02T16:00',every:8,rows:[],time:'at',now:'2026-03-02T16:20'}).doses.map(x=>x.state),['missed','due']);
 const wide=t('calc.dose',{from:'2026-03-02T08:00',to:'2026-03-02T16:00',every:8,rows:[{at:'2026-03-02T17:30'}],time:'at',within:90});assert.deepEqual([wide.doses.map(x=>x.state),wide.doses[1].off_by,wide.share_taken,wide.due],[['missed','taken'],90,0.5,undefined]);
 assert.deepEqual(t('calc.dose',{from:'2026-03-02',to:'2026-03-02T12:00',every:6}),{doses:[{due:'2026-03-02T00:00'},{due:'2026-03-02T06:00'},{due:'2026-03-02T12:00'}],n:3,every_minutes:360});
 assert.throws(()=>t('calc.dose',{from:'2026-03-02T08:00',to:'2027-03-02T08:00',every:1}),/at most 1,000/);assert.throws(()=>t('calc.dose',{from:'8am',to:'2026-03-02',every:8}),/from is a moment/);
 assert.throws(()=>t('calc.dose',{from:'2026-03-02',to:'2026-03-03',every:8,within:300}),/within is a whole number from 0 to 240/);assert.throws(()=>t('calc.dose',{from:'2026-03-02',to:'2026-03-03',every:0}),/hours between doses/);
});

test('a stock count, yield, OEE, vehicle loads, time between failures, a rota',()=>{
 // Gloves: 100 expected, 92 counted: −8 at 2.5 = −20. Masks: 50 → 53: +3 at 1 = +3. Tape: 10 → 10. Shrink 20, surplus 3, net −17;
 // expected value 250 + 50 + 40 = 340 (and the uncounted 5 × 4 = 20: 360): shrink 20 ÷ 360 = 0.0556. One of three as expected: 0.3333.
 const st=t('calc.stocktake',{rows:[{i:'tape',e:10,c:10,u:4},{i:'masks',e:50,c:53,u:1},{i:'gloves',e:100,c:92,u:2.5},{i:'pens',e:5,c:null,u:4},{i:'??',e:null,c:3}],expected:'e',counted:'c',cost:'u'});
 assert.deepEqual(st.rows,[{i:'gloves',e:100,c:92,u:2.5,variance:-8,variance_share:-0.08,value:-20,state:'short'},{i:'masks',e:50,c:53,u:1,variance:3,variance_share:0.06,value:3,state:'over'},{i:'tape',e:10,c:10,u:4,variance:0,variance_share:0,value:0,state:'as expected'},{i:'pens',e:5,c:null,u:4,variance:null,state:'not counted'}]);
 assert.deepEqual([st.counted,st.as_expected,st.accuracy,st.short,st.over,st.units_short,st.units_over,st.shrink,st.surplus,st.net,st.shrink_share,st.not_counted,st.left_out],[3,1,0.3333,1,1,8,3,20,3,-17,0.0556,1,1]);
 const loose=t('calc.stocktake',{rows:[{e:10,c:7},{e:50,c:53}],expected:'e',counted:'c',tolerance:3});assert.deepEqual([loose.accuracy,loose.shrink,loose.rows.map(r=>r.variance)],[1,undefined,[-3,3]]);
 assert.deepEqual(t('calc.stocktake',{rows:[],expected:'e',counted:'c'}),{rows:[],counted:0,as_expected:0,accuracy:null,short:0,over:0,units_short:0,units_over:0});
 assert.throws(()=>t('calc.stocktake',{rows:[],expected:'e'}),/counted is the name of a field/);assert.throws(()=>t('calc.stocktake',{rows:[],expected:'e',counted:'c',tolerance:-1}),/tolerance is how many units off/);
 // 95 of 100, 190 of 200, 75 of 100: 360 of 400 = 0.9 (the mean of the three yields would be 0.8833). Lost 40: 25 burnt (0.625), 15 spilt (0.375).
 const y=t('calc.yield',{rows:[{l:'x',i:100,o:95,why:'spill'},{l:'x',i:200,o:190,why:'spill'},{l:'y',i:100,o:75,why:'burnt'},{l:'y',i:null,o:5}],input:'i',output:'o',by:'l',reason:'why'});
 assert.deepEqual([y.rows.slice(0,3).map(r=>[r.yield,r.loss]),y.batches,y.input,y.output,y.yield,y.loss,y.lowest,y.left_out],[[[0.95,5],[0.95,10],[0.75,25]],3,400,360,0.9,40,0.75,1]);
 assert.deepEqual([y.groups,y.reasons],[[{l:'y',batches:1,input:100,output:75,yield:0.75,loss:25},{l:'x',batches:2,input:300,output:285,yield:0.95,loss:15}],[{reason:'burnt',loss:25,share:0.625},{reason:'spill',loss:15,share:0.375}]]);
 // through three stages: 100 → 90 (0.9), 90 → 81 (0.9), 81 → 81 (1): the whole gives 0.9 × 0.9 × 1 = 0.81
 const st3=t('calc.yield',{rows:[{s:'cut',i:100,o:90},{s:'weld',i:90,o:81},{s:'paint',i:81,o:81}],input:'i',output:'o',step:'s'});assert.deepEqual([st3.steps.map(x=>[x.step,x.yield]),st3.rolled],[[['cut',0.9],['weld',0.9],['paint',1]],0.81]);
 assert.deepEqual(t('calc.yield',{rows:[],input:'i',output:'o'}),{rows:[],batches:0,input:0,output:0,yield:null,loss:0,lowest:null});assert.throws(()=>t('calc.yield',{rows:[],input:'i'}),/output is the name of a field/);
 // Shift 1: ran 400 of 480 min (0.8333), made 360 of the 400 it could at one a minute (0.9), 342 good (0.95): 342 ÷ 480 = 0.7125.
 // Shift 2: ran all 480, made 250 (0.5208), 245 good (0.98): 245 ÷ 480 = 0.5104. In all: 880 ÷ 960 = 0.9167, 610 ÷ 880 = 0.6932, 587 ÷ 610 = 0.9623; 587 ÷ 960 = 0.6115.
 const o=t('calc.oee',{rows:[{m:'A',p:480,r:400,made:360,good:342},{m:'B',p:480,r:480,made:250,good:245},{m:'B',p:0,r:0,made:0,good:0}],planned:'p',run:'r',made:'made',good:'good',ideal:1,by:'m'});
 assert.deepEqual(o.rows.slice(0,2).map(r=>[r.availability,r.performance,r.quality,r.oee]),[[0.8333,0.9,0.95,0.7125],[1,0.5208,0.98,0.5104]]);
 assert.deepEqual([o.runs,o.planned,o.run,o.made,o.good,o.availability,o.performance,o.quality,o.oee,o.loss,o.left_out],[2,960,880,610,587,0.9167,0.6932,0.9623,0.6115,'performance',1]);
 assert.deepEqual(o.groups,[{m:'B',runs:1,planned:480,run:480,made:250,good:245,availability:1,performance:0.5208,quality:0.98,oee:0.5104,loss:'performance'},{m:'A',runs:1,planned:480,run:400,made:360,good:342,availability:0.8333,performance:0.9,quality:0.95,oee:0.7125,loss:'availability'}]);
 // the ideal rate may differ by row: 100 min at 2 a minute could give 200; 150 made, all good, of 100 planned: 1 × 0.75 × 1
 assert.deepEqual(t('calc.oee',{rows:[{p:100,r:100,made:150,good:150,rate:2}],planned:'p',run:'r',made:'made',good:'good',ideal:'rate'}).oee,0.75);
 assert.deepEqual(t('calc.oee',{rows:[],planned:'p',run:'r',made:'made',good:'good',ideal:1}),{rows:[],runs:0,planned:0,run:0,made:0,good:0,availability:null,performance:null,quality:null,oee:null,loss:null});
 assert.throws(()=>t('calc.oee',{rows:[],planned:'p',run:'r',made:'made',good:'good'}),/ideal is how many are made in a minute at best/);
 // Van 1 carries 600 + 500 = 1100 of 1000 (1.1: over) and 4 + 5 = 9 of 12 (0.75), 2 stops of 3. Van 2: 300 of 1000, 2 of 12, 1 stop. One stop has no van.
 const stops=[{v:'Van 2',kg:300,m3:2},{v:'Van 1',kg:600,m3:4},{v:'Van 1',kg:500,m3:5},{v:null,kg:50,m3:1}];
 assert.deepEqual(t('calc.loads',{rows:stops,vehicle:'v',weight:'kg',volume:'m3',capacity:{weight:1000,volume:12,stops:3}}),{vehicles:[{vehicle:'Van 1',stops:2,weight:1100,volume:9,weight_fill:1.1,volume_fill:0.75,stops_fill:0.6667,over:['weight']},{vehicle:'Van 2',stops:1,weight:300,volume:2,weight_fill:0.3,volume_fill:0.1667,stops_fill:0.3333,over:[]}],n:2,over:1,unassigned:1});
 // each van its own: Van 2 takes only 250, Van 1 (by "otherwise") 2000 — and one stop a van
 assert.deepEqual(t('calc.loads',{rows:stops,vehicle:'v',weight:'kg',capacity:{'Van 2':{weight:250},otherwise:{weight:2000,stops:1}}}).vehicles,[{vehicle:'Van 1',stops:2,weight:1100,weight_fill:0.55,stops_fill:2,over:['stops']},{vehicle:'Van 2',stops:1,weight:300,weight_fill:1.2,over:['weight']}]);
 assert.deepEqual(t('calc.loads',{rows:[],vehicle:'v',capacity:{stops:5}}),{vehicles:[],n:0,over:0,unassigned:0});
 assert.throws(()=>t('calc.loads',{rows:[],vehicle:'v',capacity:{seats:5}}),/capacity says what a vehicle takes/);assert.throws(()=>t('calc.loads',{rows:[],vehicle:'v'}),/capacity says what a vehicle takes/);
 // 1 to 11 March is 240 hours. Pump 1 was down twice for 6 h: 12 h down, repaired in 6 on average, up 228 h: 114 between failures, available 0.95.
 // Pump 2 went down on the 10th and is still down: 24 h; up 216 h: 0.9. Across both: 36 of 480 hours down: 0.925. An outage in February is outside the span.
 const outs=[{a:'P1',s:'2026-03-02T00:00',e:'2026-03-02T06:00'},{a:'P1',s:'2026-03-05T12:00',e:'2026-03-05T18:00'},{a:'P2',s:'2026-03-10T00:00',e:null},{a:'P1',s:'2026-02-01T00:00',e:'2026-02-02T00:00'},{a:'P2',s:'when'}];
 assert.deepEqual(t('calc.mtbf',{rows:outs,start:'s',end:'e',asset:'a',from:'2026-03-01',to:'2026-03-11'}),{assets:[{asset:'P2',failures:1,down_hours:24,mttr_hours:24,mtbf_hours:216,availability:0.9},{asset:'P1',failures:2,down_hours:12,mttr_hours:6,mtbf_hours:114,availability:0.95}],n:2,failures:3,down_hours:36,availability:0.925,hours:240,left_out:1});
 // as one thing, outages that overlap joined: 00:00–06:00 and 04:00–08:00 are one failure of 8 h; up 232 of 240: 0.9667
 assert.deepEqual(t('calc.mtbf',{rows:[{s:'2026-03-02T00:00',e:'2026-03-02T06:00'},{s:'2026-03-02T04:00',e:'2026-03-02T08:00'}],start:'s',end:'e',from:'2026-03-01',to:'2026-03-11'}),{failures:1,down_hours:8,mttr_hours:8,mtbf_hours:232,availability:0.9667,hours:240});
 assert.deepEqual(t('calc.mtbf',{rows:[],start:'s',from:'2026-03-01',to:'2026-03-11'}),{failures:0,down_hours:0,mttr_hours:null,mtbf_hours:null,availability:1,hours:240});
 assert.throws(()=>t('calc.mtbf',{rows:[],start:'s',from:'2026-03-11',to:'2026-03-01'}),/to comes after from/);assert.throws(()=>t('calc.mtbf',{rows:[],start:'s',to:'2026-03-01'}),/from is a moment/);
 // 2 March 2026 is a Monday. Day, day, night, off from then: D D N off D D. Team B, two days into the round: N off D D N off.
 const pattern=['D','D','N','off'];
 assert.deepEqual(t('date.rota',{from:'2026-03-02',pattern,days:6}),{days:[['2026-03-02','Monday','D'],['2026-03-03','Tuesday','D'],['2026-03-04','Wednesday','N'],['2026-03-05','Thursday','off'],['2026-03-06','Friday','D'],['2026-03-07','Saturday','D']].map(([date,weekday,shift])=>({date,weekday,shift})),n:6,counts:{D:4,N:1,off:1},round:4});
 const two=t('date.rota',{from:'2026-03-02',pattern,to:'2026-03-07',teams:{A:0,B:2}});assert.deepEqual([two.days.map(x=>x.A+'/'+x.B),two.counts,two.days[0]],[['D/N','D/off','N/D','off/D','D/N','D/off'],{A:{D:4,N:1,off:1},B:{N:2,off:2,D:2}},{date:'2026-03-02',weekday:'Monday',A:'D',B:'N'}]);
 // 10 March is 8 days on — the round begins again; 28 February is 2 days before: the third day of the round
 assert.deepEqual([t('date.rota',{from:'2026-03-02',pattern,first:'2026-03-10',days:2}).days.map(x=>x.shift),t('date.rota',{from:'2026-03-02',pattern,first:'2026-02-28',days:1}).days[0],t('date.rota',{from:'2026-03-02',pattern}).n],[['D','D'],{date:'2026-02-28',weekday:'Saturday',shift:'N'},28]);
 assert.throws(()=>t('date.rota',{from:'2026-03-02',pattern:[]}),/pattern is the shifts of one round/);assert.throws(()=>t('date.rota',{pattern}),/from is the day the pattern begins/);
 assert.throws(()=>t('date.rota',{from:'2026-03-02',pattern,teams:{date:0}}),/teams says how many days/);assert.throws(()=>t('date.rota',{from:'2026-03-02',pattern,days:2000}),/days is a whole number from 1 to 1000/);
});

// Every call may carry the platform's own true-or-false arguments (dry, read_only, count, all, renew): a tool that
// used one of those names for something else would be refused before it ran.
test('no tool here takes one of the platform\'s own arguments for its own use, and none takes more rows than the refinery allows',()=>{
 for(const [id,tool] of Object.entries(OPS))assert.ok(!/[{ ,](dry|read_only|count|all|renew)\??[,}]/.test(tool.args),id+' takes '+tool.args);
 const many=Array.from({length:100001},()=>({}));
 for(const [id,tool] of Object.entries(OPS))if(/\{rows[,}]/.test(tool.args))assert.throws(()=>tool.run({rows:many}),/at most 100000 at a time/,id);
 assert.throws(()=>t('calc.sla',{rows:'x',opened:'o',hours:1}),/rows is a list of rows/);assert.throws(()=>t('calc.control',{values:'x'}),/values is a list/);
});
