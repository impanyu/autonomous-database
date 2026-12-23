import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The refinery's tools that put rows in order before they are counted (refine-shape.ts).
const {at}=scratch('refine-shape-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});test.after(()=>db.close());
const data=layers.callerFor('refine','agent:refine'),t=(tool,a)=>o.callTool(db,data,tool,a);

test('the row before, one row of each thing, the first few of each group',async()=>{
 const rows=[{shop:'a',day:'2026-01-02',price:12},{shop:'a',day:'2026-01-01',price:10},{shop:'b',day:'2026-01-01',price:7},{shop:'a',day:'2026-01-03',price:15}];
 const l=await t('calc.lag',{rows,field:'price',order:'day',by:'shop'});assert.deepEqual(l.rows.map(r=>r.price_before),[10,null,null,12]);assert.equal(l.with_a_value,2);
 assert.deepEqual((await t('calc.lag',{rows,field:'price',order:'day',by:'shop',steps:-1,as:'next'})).rows.map(r=>r.next),[15,12,null,null]);
 await assert.rejects(t('calc.lag',{rows,field:'price',order:'day',steps:0}),/not 0/);
 const people=[{email:'a@x.org',name:'Ann'},{email:'b@x.org',name:'Bo',phone:'1',city:'Oslo'},{email:'a@x.org',name:'Ann B',phone:'2'}];
 const d=await t('calc.dedupe',{rows:people,by:'email'});assert.deepEqual([d.rows.map(r=>r.name),d.dropped,d.things],[['Ann','Bo'],1,2]);
 assert.deepEqual((await t('calc.dedupe',{rows:people,by:'email',keep:'fullest'})).rows.map(r=>r.name),['Ann B','Bo']);assert.deepEqual((await t('calc.dedupe',{rows:people,by:'email',keep:'last'})).rows.map(r=>r.name),['Ann B','Bo']);
 const top=await t('calc.top',{rows,by:'shop',sort:'price',n:2});assert.deepEqual(top.rows.map(r=>[r.shop,r.price,r.place]),[['a',15,1],['a',12,2],['b',7,1]]);
 assert.deepEqual((await t('calc.top',{rows,by:'shop',sort:'day',n:1,lowest:true})).rows.map(r=>r.price),[10,7]);
});

test('every period present, visits told apart, spans joined',async()=>{
 const rows=[{day:'2026-03-02',amount:5},{day:'2026-03-02',amount:7},{day:'2026-03-05',amount:1},{day:null,amount:9}];
 const r=await t('calc.resample',{rows,date:'day',every:'day',agg:{n:'count',total:'sum:amount'}});
 assert.deepEqual(r.rows.map(x=>[x.day,x.n,x.total,x.filled||false]),[['2026-03-02',2,12,false],['2026-03-03',0,0,true],['2026-03-04',0,0,true],['2026-03-05',1,1,false]]);assert.deepEqual([r.filled,r.without_a_date],[2,1]);
 assert.deepEqual((await t('calc.resample',{rows,date:'day',every:'day',agg:{total:'sum:amount'},fill:'previous'})).rows.map(x=>x.total),[12,12,12,1]);
 const m=await t('calc.resample',{rows:[{d:'2025-11-20',v:1},{d:'2026-02-03',v:2}],date:'d',every:'month',agg:{v:'sum:v'},fill:'empty'});assert.deepEqual(m.rows.map(x=>[x.month,x.v]),[['2025-11',1],['2025-12',null],['2026-01',null],['2026-02',2]]);
 const w=await t('calc.resample',{rows:[{d:'2026-03-04',v:1},{d:'2026-03-18',v:2}],date:'d',every:'week',agg:{v:'sum:v'}});assert.deepEqual(w.rows.map(x=>x.week),['2026-03-02','2026-03-09','2026-03-16']);
 const clicks=[{who:'u1',at:'2026-03-01T10:00:00Z'},{who:'u1',at:'2026-03-01T10:10:00Z'},{who:'u1',at:'2026-03-01T11:30:00Z'},{who:'u2',at:'2026-03-01T10:05:00Z'},{who:'u1',at:'nonsense'}];
 const s=await t('calc.sessions',{rows:clicks,time:'at',by:'who'});assert.deepEqual(s.rows.map(x=>x.session),[1,1,2,1,null]);assert.deepEqual([s.n,s.sessions[0].minutes,s.sessions[0].rows,s.without_a_time],[3,10,2,1]);
 assert.equal((await t('calc.sessions',{rows:clicks,time:'at',by:'who',gap:120})).n,2);
 const stays=[{room:'1',from:'2026-05-01',to:'2026-05-04'},{room:'1',from:'2026-05-03',to:'2026-05-06'},{room:'1',from:'2026-05-10',to:'2026-05-12'},{room:'2',from:'2026-05-01',to:'2026-05-02'},{room:'2',from:'2026-05-09',to:'2026-05-01'}];
 const i=await t('calc.intervals',{rows:stays,start:'from',end:'to',by:'room'});
 assert.deepEqual(i.covered.map(c=>[c.room,c.start,c.end,c.length,c.rows]),[['1','2026-05-01','2026-05-06',5,2],['1','2026-05-10','2026-05-12',2,1],['2','2026-05-01','2026-05-02',1,1]]);
 assert.deepEqual([i.gaps.map(g=>[g.start,g.end,g.length]),i.overlaps.length,i.overlaps[0].shared,i.covered_in_all,i.left_out,i.unit],[[['2026-05-06','2026-05-10',4]],1,1,8,1,'days']);
});

test('rows checked against rules, values brought to one, a field of kinds made into numbers',async()=>{
 const rows=[{id:1,email:'a@x.org',amount:5,status:'open'},{id:2,email:'not an email',amount:-3,status:'lost'},{id:2,email:'',amount:'many',status:'closed'}];
 const c=await t('calc.check',{rows,rules:[{field:'email',required:true,is:'email'},{field:'amount',type:'number',min:0},{field:'status',among:['open','closed']},{field:'id',unique:true}]});
 assert.deepEqual([c.ok,c.checked,c.clean,c.with_a_problem],[false,3,1,2]);
 assert.deepEqual(c.problems.map(p=>[p.field,p.rule,p.rows,p.examples[0].row]),[['email','required',1,3],['email','is: email',1,2],['amount','type: number',1,3],['amount','min: 0',1,2],['status','among',1,2],['id','unique',1,3]]);
 assert.equal((await t('calc.check',{rows:[rows[0]],rules:[{field:'email',is:'email'}]})).ok,true);
 await assert.rejects(t('calc.check',{rows,rules:[{field:'x',pattern:'.*'}]}),/not pattern/);
 const where=[{c:'USA'},{c:'u.s.a.'},{c:'UK'},{c:'Norway'},{c:null}];
 const r=await t('calc.recode',{rows:where,field:'c',map:{USA:'United States','U.S.A':'United States',UK:'United Kingdom'}});
 assert.deepEqual([r.rows.map(x=>x.c),r.changed,r.not_named],[['United States','United States','United Kingdom','Norway',null],3,[{value:'Norway',rows:1}]]);
 assert.deepEqual((await t('calc.recode',{rows:where,field:'c',map:{USA:'US'},otherwise:{value:'Other'},as:'region'})).rows.map(x=>x.region),['US','US','Other','Other',null]);
 const e=await t('calc.encode',{rows:[{k:'Red'},{k:'Blue'},{k:'Red'},{k:'Green'},{k:null}],field:'k',most:2});
 assert.deepEqual([e.columns.map(x=>x.column),e.rows.map(x=>[x.k_red,x.k_blue,x.k_other])],[['k_red','k_blue','k_other'],[[1,0,0],[0,1,0],[1,0,0],[0,0,1],[0,0,0]]]);
});

test('how unevenly a total is spread, an average by weight, a total shared out exactly, rows parted in two',async()=>{
 const even=await t('calc.concentration',{rows:[{v:10},{v:10},{v:10},{v:10}],value:'v'});assert.deepEqual([even.gini,even.herfindahl,even.largest_share,even.make_up_half],[0,2500,25,2]);
 const sales=[{who:'Big',v:60},{who:'Big',v:30},{who:'Mid',v:6},{who:'Small',v:3},{who:'Tiny',v:1},{who:'None',v:0}];
 const c=await t('calc.concentration',{rows:sales,value:'v',by:'who'});assert.deepEqual([c.parts,c.total,c.largest_share,c.make_up_half,c.largest[0].name,c.left_out],[4,100,90,1,'Big',1]);assert.ok(c.gini>0.6&&c.gini<0.75,'gini '+c.gini);assert.equal(c.herfindahl,8146);
 const w=await t('calc.weighted',{rows:[{p:10,q:1},{p:20,q:3},{p:99,q:null}],value:'p',weight:'q'});assert.deepEqual([w.mean,w.plain_mean,w.weight,w.rows],[17.5,15,4,2]);
 assert.deepEqual((await t('calc.weighted',{rows:[{g:'a',p:10,q:1},{g:'a',p:20,q:1},{g:'b',p:5,q:2}],value:'p',weight:'q',by:'g'})).rows.map(r=>[r.g,r.mean]),[['a',15],['b',5]]);
 const al=await t('calc.allocate',{rows:[{d:'a',h:1},{d:'b',h:1},{d:'c',h:1}],total:100,weight:'h'});assert.deepEqual(al.rows.map(r=>r.allocated),[33.34,33.33,33.33]);assert.equal(Math.round(al.rows.reduce((s,r)=>s+r.allocated*100,0)),10000);
 assert.deepEqual((await t('calc.allocate',{rows:[{h:5},{h:3},{h:0}],total:10,weight:'h',step:1,as:'seats'})).rows.map(r=>r.seats),[6,4,0]);
 await assert.rejects(t('calc.allocate',{rows:[{h:0}],total:10,weight:'h'}),/No row has a weight/);
 const many=[];for(let i=0;i<100;i++)many.push({id:i,kind:i<20?'rare':'common'});
 const s=await t('calc.split',{rows:many,share:0.75,by:'kind',seed:4});assert.deepEqual([s.in_first,s.in_second,s.first.filter(r=>r.kind==='rare').length],[75,25,15]);
 assert.deepEqual((await t('calc.split',{rows:many,share:0.75,by:'kind',seed:4})).first.map(r=>r.id),s.first.map(r=>r.id));assert.notDeepEqual((await t('calc.split',{rows:many,share:0.75,by:'kind',seed:5})).first.map(r=>r.id),s.first.map(r=>r.id));
});

test('two lists matched by name, the ways from step to step, how long things last',async()=>{
 const m=await t('calc.match',{rows:[{name:'Acme Corp.'},{name:'Globex Corporation'},{name:'Nobody Ltd'},{name:''}],with:[{name:'ACME Corp',vat:'A1'},{name:'Globex Corporatoin',vat:'G2'},{name:'Initech',vat:'I3'}],on:'name',take:['vat']});
 assert.deepEqual(m.rows.map(r=>[r.matched,r.vat||null]),[[true,'A1'],[true,'G2'],[false,null],[false,null]]);assert.deepEqual([m.matched,m.written_the_same,m.near,m.unmatched],[2,1,1,2]);assert.ok(m.rows[1].match_score<1&&m.rows[1].match_score>0.85);
 const ev=[{u:1,t:1,p:'home'},{u:1,t:2,p:'cart'},{u:1,t:3,p:'pay'},{u:2,t:1,p:'home'},{u:2,t:2,p:'home'},{u:2,t:3,p:'cart'},{u:3,t:1,p:'home'},{u:3,t:2,p:'help'}];
 const p=await t('calc.paths',{rows:ev,by:'u',order:'t',step:'p'});
 assert.deepEqual([p.people,p.moves[0],p.ways[0].way,p.begin,p.end.map(e=>e.step).sort()],[3,{from:'home',to:'cart',n:2,share:66.667},'home → cart',[{step:'home',n:3}],['cart','help','pay']]);
 const subs=[];for(let i=0;i<10;i++)subs.push({start:'2026-01-01',end:i<5?'2026-0'+(2+Math.floor(i/2))+'-01':null});
 const s=await t('calc.survival',{rows:subs,start:'start',end:'end',unit:'months',as_of:'2026-07-01'});
 assert.deepEqual([s.n,s.ended,s.still_going,s.half_ended_after,s.curve.map(c=>[c.after,c.at_risk,c.ended,c.still_going])],[10,5,5,3,[[1,10,2,80],[2,8,2,60],[3,6,1,50]]]);assert.equal(s.still_going_after_3,50);
 const young=await t('calc.survival',{rows:subs.map((r,i)=>i<2?r:{...r,end:null}),start:'start',end:'end',as_of:'2026-07-01'});assert.equal(young.half_ended_after,null);assert.match(young.note,/Fewer than half/);
});

test('what tells who someone is taken out, a text brought down to its sentences',async()=>{
 const m=await t('text.mask',{texts:['Write to ann@example.org or call +1 (402) 555-0199. Card 4111 1111 1111 1111, see https://example.org/a?b=1 from 10.0.0.7, account 12345678.','Nothing here.']});
 assert.equal(m.texts[0],'Write to [email] or call [phone]. Card [card], see [link] from [address], account [number].');assert.equal(m.texts[1],'Nothing here.');assert.deepEqual(m.taken_out,{emails:1,urls:1,cards:1,ips:1,phones:1,numbers:1});
 const r=await t('text.mask',{rows:[{note:'mail bo@x.io, ring 555 010 0199'}],field:'note',what:['emails'],as:'safe'});assert.deepEqual([r.rows[0].safe,r.rows[0].note,r.taken_out],['mail [email], ring 555 010 0199','mail bo@x.io, ring 555 010 0199',{emails:1}]);
 await assert.rejects(t('text.mask',{texts:['x'],what:['names']}),/what names/);
 const text='The river rose on Monday. The river flooded the lower road and the river kept rising all week. A dog barked. Engineers said the river defences on the lower road had failed. Lunch was served.';
 const s=await t('text.summary',{text,sentences:2});assert.deepEqual(s.sentences,['The river flooded the lower road and the river kept rising all week.','Engineers said the river defences on the lower road had failed.']);assert.equal(s.of,5);
 assert.equal((await t('text.summary',{text:'One sentence only.'})).summary,'One sentence only.');
 const zh=await t('text.summary',{text:'河水周一上涨。河水淹没了低处的公路，河水整周持续上涨。一只狗叫了。工程师说低处公路的河水防线已经失守。午饭准备好了。',sentences:2});assert.equal(zh.sentences.length,2);assert.ok(zh.sentences.every(x=>/河水/.test(x)));
});

test('a date in the business year, the date so many working days on, an outline round places, which area a place lies in',async()=>{
 assert.deepEqual(await t('date.fiscal',{date:'2026-05-20',starts:4}),{fiscal_year:2027,fiscal_quarter:1,fiscal_month:2,fiscal_period:'FY2027 Q1'});
 assert.deepEqual(await t('date.fiscal',{date:'2026-03-31',starts:4}),{fiscal_year:2026,fiscal_quarter:4,fiscal_month:12,fiscal_period:'FY2026 Q4'});
 assert.equal((await t('date.fiscal',{date:'2026-11-02'})).fiscal_period,'FY2026 Q4');
 const f=await t('date.fiscal',{rows:[{d:'2026-07-01'},{d:null}],field:'d',starts:7});assert.deepEqual([f.rows[0].fiscal_year,f.rows[0].fiscal_month,f.rows[1].fiscal_year,f.dated],[2027,1,undefined,1]);
 assert.deepEqual(await t('date.workday',{from:'2026-12-23',days:5,off:['2026-12-25']}),{date:'2026-12-31',weekday:'Thursday'});
 assert.equal((await t('date.workday',{from:'2026-12-28',days:-1})).date,'2026-12-25');
 const due=await t('date.workday',{rows:[{asked:'2026-12-04',within:2},{asked:null,within:2}],from:'asked',days:'within'});assert.deepEqual([due.rows.map(r=>r.asked_due),due.dated],[['2026-12-08',null],1]);
 const pts=[[0,0],[4,0],[4,4],[0,4],[2,2],[1,3]].map(([lon,lat],i)=>({id:i,place:{lat,lon}}));
 const h=await t('geo.hull',{rows:pts});assert.deepEqual([h.corners,h.places,h.shape.coordinates[0]],[4,6,[[0,0],[4,0],[4,4],[0,4],[0,0]]]);
 await assert.rejects(t('geo.hull',{rows:pts.slice(0,2)}),/Fewer than three/);
 const areas=[{name:'West',shape:{type:'Polygon',coordinates:[[[0,0],[2,0],[2,4],[0,4],[0,0]]]}},{name:'East',shape:JSON.stringify({type:'Polygon',coordinates:[[[2,0],[4,0],[4,4],[2,4],[2,0]],[[2.5,1.5],[3.5,1.5],[3.5,2.5],[2.5,2.5],[2.5,1.5]]]})}];
 const inn=await t('geo.inside',{rows:[{place:{lat:1,lon:1}},{place:{lat:3,lon:3}},{place:{lat:2,lon:3}},{place:{lat:9,lon:9}},{place:null}],areas});
 assert.deepEqual([inn.rows.map(r=>r.area),inn.in_each,inn.in_none,inn.without_a_place],[['West','East',null,null,null],[{name:'West',rows:1},{name:'East',rows:1}],2,1]);
});
