import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// More of the refinery's tools for everyday work (refine-work.ts).
const {at}=scratch('refine-work-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});test.after(()=>db.close());
const data=layers.callerFor('refine','agent:refine'),t=(tool,a)=>o.callTool(db,data,tool,a);

test('a figure tried many times, numbers rounded, a key for each row, amounts brought to one currency',async()=>{
 const s=await t('calc.simulate',{parts:[{name:'rent',low:100,high:100},{name:'sales',low:0,likely:50,high:100}],above:150,seed:3});
 assert.ok(Math.abs(s.middle-150)<2,'middle '+s.middle);assert.ok(Math.abs(s.mean-150)<1.5);assert.ok(s.nine_in_ten_between[0]>112&&s.nine_in_ten_between[0]<119&&s.nine_in_ten_between[1]>181&&s.nine_in_ten_between[1]<188);assert.ok(Math.abs(s.chance_above-50)<2.5);
 assert.deepEqual(await t('calc.simulate',{parts:[{low:1,high:9}],seed:3}),await t('calc.simulate',{parts:[{low:1,high:9}],seed:3}));
 const p=await t('calc.simulate',{parts:[{low:2,high:2},{low:10,high:20}],combine:'product',draws:2000});assert.ok(p.least>=20&&p.most<=40&&Math.abs(p.mean-30)<1);
 await assert.rejects(t('calc.simulate',{parts:[{low:5,high:1}]}),/low first/);
 const r=await t('calc.round',{rows:[{p:1.23,q:'x'},{p:1.275,q:2},{p:null}],fields:['p','q'],to:0.05});assert.deepEqual([r.rows.map(x=>x.p),r.rows[0].q,r.changed],[[1.25,1.3,null],'x',2]);
 assert.deepEqual((await t('calc.round',{rows:[{v:1499},{v:1500},{v:-20}],fields:'v',to:1000,way:'up'})).rows.map(x=>x.v),[2000,2000,0]);assert.deepEqual((await t('calc.round',{rows:[{v:2.5},{v:2.4}],fields:'v'})).rows.map(x=>x.v),[3,2]);
 const k=await t('calc.key',{rows:[{s:'Acme Corp.',n:'INV-001'},{s:'ACME corp',n:'inv 001'},{s:'Acme',n:'INV-002'},{s:null,n:''}],from:['s','n']});
 assert.equal(k.rows[0].key,k.rows[1].key);assert.notEqual(k.rows[0].key,k.rows[2].key);assert.match(k.rows[0].key,/^[0-9a-f]{16}$/);assert.deepEqual([k.rows[3].key,k.keys,k.share_a_key,k.nothing_to_go_by],[null,2,2,1]);
 const c=await t('calc.currency',{rows:[{a:100,c:'eur'},{a:50,c:'USD'},{a:10,c:'JPY'},{a:null,c:'EUR'}],amount:'a',currency:'c',to:'usd',rates:{EUR:1.08}});
 assert.deepEqual([c.rows.map(x=>x.a_usd),c.total,c.converted,c.not_in_rates],[[108,50,null,null],158,2,[{currency:'JPY',rows:1}]]);
});

test('when in the week things happen, whether a text is pleased, emails and phones written one way',async()=>{
 const rows=[{at:'2026-03-02T14:20:00Z',n:2},{at:'2026-03-02T14:50:00Z',n:3},{at:'2026-03-03T09:00:00Z',n:1},{at:'2026-03-04',n:9}];
 const r=await t('calc.rhythm',{rows,time:'at'});assert.deepEqual([r.grid,r.busiest_weekday,r.busiest_hour,r.counted,r.left_out],[[{weekday:'Monday',hour:14,n:2},{weekday:'Tuesday',hour:9,n:1}],'Monday',14,3,1]);
 const b=await t('calc.rhythm',{rows,time:'at',value:'n',offset:10});assert.deepEqual([b.grid[0],b.by_weekday[1].n],[{weekday:'Tuesday',hour:0,n:5},6]);
 const s=await t('text.sentiment',{texts:['Great service, very friendly and fast.','Terrible. The app crashed and support was rude.','Not good, not helpful.','The food was good but the room was dirty.','It arrived on Tuesday.','质量很好，客服也很耐心，推荐。','太慢了，还出错，非常失望。','还不错，没问题。']});
 assert.deepEqual(s.texts.map(x=>x.tone),['positive','negative','negative','mixed','neutral','positive','negative','positive']);assert.ok(s.texts[0].score===1&&s.texts[1].score===-1);assert.deepEqual(s.texts[2].words,['not good','not helpful']);
 assert.deepEqual(s.tones,{positive:3,negative:3,mixed:1,neutral:1});
 const rr=await t('text.sentiment',{rows:[{id:1,note:'I love it'}],field:'note'});assert.deepEqual([rr.rows[0].note_tone,rr.rows[0].note_score],['positive',1]);
 const c=await t('text.contact',{rows:[{email:'  Ann.Lee@Example.ORG ',phone:'(402) 555-0199'},{email:'not-an-email',phone:'+44 20 7946 0958'},{email:null,phone:'0171 555 12'},{email:'<bo@x.io>',phone:'12'}],email:'email',phone:'phone',country:1});
 assert.deepEqual(c.rows.map(x=>[x.email,x.email_domain,x.email_ok,x.phone,x.phone_ok]),[['ann.lee@example.org','example.org',true,'+14025550199',true],['not-an-email',null,false,'+442079460958',true],[null,undefined,undefined,'+117155512',true],['bo@x.io','x.io',true,'112',false]]);
 assert.deepEqual([c.emails_not_usable,c.phones_not_usable],[1,1]);
 assert.equal((await t('text.contact',{rows:[{p:'555 0199'}],phone:'p'})).rows[0].p_ok,false);
});

test('the order to visit stops in',async()=>{
 const stops=[[0,0],[0,3],[0,1],[0,2],[1,3],[1,0]].map(([lat,lon],i)=>({id:i,place:{lat,lon}}));
 const r=await t('geo.round',{rows:[...stops,{id:9,place:null}]});assert.deepEqual([r.rows.map(x=>x.id),r.rows.map(x=>x.stop),r.stops,r.without_a_place],[[0,2,3,1,4,5],[1,2,3,4,5,6],6,1]);assert.equal(r.rows[0].km_from_before,0);assert.ok(r.km>770&&r.km<790,'km '+r.km);
 const b=await t('geo.round',{rows:stops,start:{lat:1,lon:3},back:true});assert.equal(b.rows[0].id,4);assert.ok(b.km>880&&b.km<895,'km '+b.km);assert.equal(b.back_to_start,true);
 // a tangled order is untangled: no worse than going round the square
 const sq=[[0,0],[1,1],[0,1],[1,0]].map(([lat,lon],i)=>({id:i,place:{lat,lon}}));const q=await t('geo.round',{rows:sq,back:true});assert.ok(q.km<446,'km '+q.km);
});

test('what a thing is worth year by year, an amount through tiers, whether a budget will last',async()=>{
 const d=await t('biz.depreciation',{cost:10000,years:4,salvage:2000,start:2026});assert.deepEqual(d.rows,[{year:2026,written_down:2000,so_far:2000,worth:8000},{year:2027,written_down:2000,so_far:4000,worth:6000},{year:2028,written_down:2000,so_far:6000,worth:4000},{year:2029,written_down:2000,so_far:8000,worth:2000}]);
 const dd=await t('biz.depreciation',{cost:10000,years:5,method:'declining'});assert.deepEqual(dd.rows.map(r=>r.written_down),[4000,2400,1440,1080,1080]);assert.equal(dd.rows[4].worth,0);
 await assert.rejects(t('biz.depreciation',{cost:100,years:3,salvage:100}),/below the cost/);
 const tiers=[{up_to:20000,rate:0},{up_to:50000,rate:0.1},{rate:0.2}];
 const tx=await t('biz.tiers',{amount:60000,tiers});assert.deepEqual([tx.total,tx.over_all,tx.tiers.map(x=>[x.of,x.brings])],[5000,0.0833333,[[20000,0],[30000,3000],[10000,2000]]]);
 assert.equal((await t('biz.tiers',{amount:15000,tiers})).total,0);
 assert.deepEqual((await t('biz.tiers',{rows:[{sold:30000},{sold:null}],field:'sold',tiers,as:'commission'})).rows.map(r=>r.commission),[1000,null]);
 const capped=await t('biz.tiers',{amount:300,tiers:[{up_to:100,rate:1},{up_to:200,rate:0.5}]});assert.deepEqual([capped.total,capped.above_the_last_tier],[150,100]);
 await assert.rejects(t('biz.tiers',{amount:5,tiers:[{rate:1},{rate:2}]}),/Only the last tier/);
 const p=await t('biz.pace',{budget:3000,spent:1500,start:'2026-12-01',end:'2026-12-30',today:'2026-12-10'});
 assert.deepEqual([p.days,p.days_gone,p.days_left,p.time_gone,p.money_gone,p.by_the_end,p.over_by,p.a_day_so_far,p.a_day_from_now,p.state],[30,10,20,33.333,50,4500,1500,150,75,'over']);
 const rows=await t('biz.pace',{rows:[{c:'a',b:1000,s:250,from:'2026-12-01',to:'2026-12-20'},{c:'b',b:1000,s:100,from:'2026-12-01',to:'2026-12-20'},{c:'c',b:0,s:1,from:'2026-12-01',to:'2026-12-20'}],budget:'b',spent:'s',start:'from',end:'to',today:'2026-12-05'});
 assert.deepEqual([rows.rows.map(r=>r.state),rows.states,rows.left_out],[['on budget','under',undefined],{'on budget':1,under:1},1]);
 assert.equal((await t('biz.pace',{budget:100,spent:0,start:'2027-01-01',end:'2027-01-10',today:'2026-12-10'})).state,'not begun');
});
