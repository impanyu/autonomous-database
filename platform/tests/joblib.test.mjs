import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The library of jobs (joblib.ts): pipelines made ready. Bringing one in makes an ordinary job of its layer.
const {at}=scratch('joblib-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),refine=layers.callerFor('refine','agent:refine'),audit=layers.callerFor('audit','agent:audit'),data=layers.callerFor('data','agent:data');
const call=(t,a,c=boss)=>o.callTool(db,c,t,a);
await call('class.define',{reason:'to try',source:'class maker {\n  @layer data\n  name: text, searchable\n  country: text, indexed\n  staff: number\n}\nclass firm {\n  @layer data\n  title: text\n}\nclass output {\n  @layer data\n  maker: text, indexed\n  year: number\n  units: number\n}'});
await call('maker.create',{reason:'makers',items:[['m1','Pfizer Inc.','US',100],['m2','PFIZER INC','US',120],['m3','Novartis','CH',110],['m4','Roche','CH',90],['m5','Bayer','DE',105],['m6','Sanofi','FR',95],['m7','Teva','IL',99000],['m8','Merck','US',null]].map(([id,name,country,staff])=>({id,data:{name,country,staff}}))});
await call('firm.create',{reason:'firms',items:[['f1','Novartis AG'],['f2','Pfizer, Inc'],['f3','Roche Holding'],['f4','Unknown Co']].map(([id,title])=>({id,data:{title}}))});
await call('output.create',{reason:'outputs',items:[2019,2020,2021,2022].flatMap((y,i)=>[{id:'a'+y,data:{maker:'m1',year:y,units:10+5*i}},{id:'b'+y,data:{maker:'m3',year:y,units:40-2*i}}])});
const run=async(id,c=boss)=>{const r=await call('job.run',{id},c);return r;};

test('the library is listed and shown; a pattern is brought in by the layer it belongs to, told what it needs',async()=>{
 const lib=await call('job.library',{},refine);assert.ok(lib.rows.some(r=>r.id==='refine.duplicates'));assert.deepEqual((await call('job.library',{q:'twice'})).rows.map(r=>r.id),['refine.duplicates']);
 const one=await call('job.library',{id:'refine.outliers'});assert.match(one.script,/calc\.outliers/);assert.deepEqual(one.params.map(p=>p.key),['class','field','k','most']);
 await assert.rejects(call('job.install',{id:'refine.duplicates',params:{class:'maker',by:['name']}},data),/job of the refine layer; you write data/);
 await assert.rejects(call('job.install',{id:'refine.duplicates',params:{class:'maker'}},refine),/needs by/);
 await assert.rejects(call('job.install',{id:'refine.duplicates',params:{class:'maker',by:['colour']}},refine),/"maker" has no field colour\. It has: id, name, country, staff/);
 await assert.rejects(call('job.install',{id:'refine.duplicates',params:{class:'unicorn',by:['name']}},refine),/no class "unicorn"/);
 await assert.rejects(call('job.install',{id:'refine.duplicates',params:{class:'maker',by:['name'],colour:1}},refine),/is not told colour/);
 const made=await call('job.install',{id:'refine.duplicates',params:{class:'maker',by:['name']}},refine);assert.equal(made.job,'refine.duplicates_maker');assert.equal(made.runs,'every 7d');
 const job=await call('job.get',{id:'refine.duplicates_maker'},refine);assert.match(job.script,/^\/\/ .*\nlet p = \{by: \["name"\], least: 1, most: 100000, job: "refine.duplicates_maker"\}\n/);assert.match(job.script,/maker\.list\(/);assert.deepEqual(job.triggers,[{every:'7d'}]);
 await assert.rejects(call('job.install',{id:'refine.duplicates',params:{class:'maker',by:['name']}},refine),/already/);
 assert.deepEqual((await call('job.library',{id:'refine.duplicates'})).here,['refine.duplicates_maker']);
});
test('the refinery\'s patterns write findings, change them on a later run and take away what is no longer found',async()=>{
 const r=await run('refine.duplicates_maker',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));assert.deepEqual(r.returned,{checked:8,groups:1,findings:{new:1,changed:0,taken_away:0}});assert.deepEqual((await run('refine.duplicates_maker',refine)).returned.findings,{new:0,changed:0,taken_away:0});
 const f=await call('finding.list',{where:{kind:'duplicate'}},refine);assert.equal(f.rows.length,1);assert.deepEqual(f.rows[0].detail.ids,['m1','m2']);assert.equal(f.rows[0].subject,'m1');
 await call('maker.update',{id:'m2',data:{name:'Pfizer Deutschland'},reason:'it was another firm'});
 assert.deepEqual((await run('refine.duplicates_maker',refine)).returned,{checked:8,groups:0,findings:{new:0,changed:0,taken_away:1}});assert.equal((await call('finding.list',{where:{kind:'duplicate'}},refine)).rows.length,0);
 await call('job.install',{id:'refine.outliers',params:{class:'maker',field:'staff'},every:'off'},refine);const out=await run('refine.outliers_maker',refine);assert.equal(out.error,undefined,JSON.stringify(out).slice(0,600));assert.equal(out.returned.outliers,1);
 assert.equal((await call('finding.get',{id:'outlier.maker.staff.m7'},refine)).detail.value,99000);assert.deepEqual((await call('job.get',{id:'refine.outliers_maker'},refine)).triggers,[]);
 await call('job.install',{id:'refine.summary',params:{class:'maker',field:'staff',by:'country'}},refine);const s=await run('refine.summary_maker',refine);assert.equal(s.error,undefined,JSON.stringify(s).slice(0,600));assert.equal(s.returned.groups,5);
 assert.equal((await call('finding.get',{id:'summary.maker.staff.ch'},refine)).detail.mean,100);
 await call('job.install',{id:'refine.trend',params:{class:'output',x:'year',y:'units',by:['maker']}},refine);const t=await run('refine.trend_output',refine);assert.equal(t.error,undefined,JSON.stringify(t).slice(0,600));assert.equal(t.returned.series,2);
 assert.equal((await call('finding.get',{id:'trend.output.units.m1'},refine)).detail.slope,5);assert.equal((await call('finding.get',{id:'trend.output.units.m3'},refine)).detail.slope,-2);
 await call('job.install',{id:'refine.match',params:{class:'firm',field:'title',other:'maker',other_field:'name',least:0.6}},refine);const m=await run('refine.match_firm',refine);assert.equal(m.error,undefined,JSON.stringify(m).slice(0,600));
 assert.equal((await call('finding.get',{id:'match.firm.maker.f2'},refine)).detail.other_id,'m1');assert.equal((await call('finding.get',{id:'match.firm.maker.f1'},refine)).detail.other_id,'m3');assert.equal(m.returned.unmatched>=1,true);
});
test('rows a caller holds are taken into a class in one call: made, changed where they differ, left when the same',async()=>{
 const a=await call('firm.import',{rows:[{id:'f1',title:'Novartis AG'},{id:'f9',title:'Bayer AG'},{id:'f2',title:'Pfizer Incorporated'}],reason:'worked out'},data);assert.deepEqual([a.created,a.updated,a.same],[1,1,1]);
 assert.equal((await call('firm.get',{id:'f2'})).title,'Pfizer Incorporated');await assert.rejects(call('firm.import',{rows:'no',reason:'worked out'},data),/list of objects/);await assert.rejects(call('firm.import',{rows:[{id:'f1'}],file:'x',reason:'worked out'},data),/a file or rows/);
});
test('the auditor\'s patterns end as a failed check when the bar is not met',async()=>{
 await call('job.install',{id:'audit.completeness',params:{class:'maker',fields:['name','staff'],least:0.95}},audit);const c=await run('audit.completeness_maker',audit);
 assert.match(JSON.stringify(c),/staff filled in less than 0\.95/);assert.match(JSON.stringify(c),/0\.875/);
 await call('job.install',{id:'audit.completeness',name:'names_filled',params:{class:'maker',fields:['name']}},audit);assert.deepEqual((await run('audit.names_filled',audit)).returned,{objects:8,shares:{name:1}});
 await call('job.install',{id:'audit.freshness',params:{class:'maker',days:1}},audit);const f=await run('audit.freshness_maker',audit);assert.equal(f.error,undefined,JSON.stringify(f).slice(0,600));assert.equal(f.returned.objects,8);assert.ok(f.returned.days_ago<1);
 await call('job.install',{id:'audit.freshness',name:'always_stale',params:{class:'maker',days:0}},audit);assert.match(JSON.stringify(await run('audit.always_stale',audit)),/maker has not changed for/);
 const {shell}=await at('shell');const m=await shell(db,audit,'return [ms("2024-01-02T00:00:00Z") - ms("2024-01-01T00:00:00Z"), ms("not a date"), ms() > 1700000000000]');assert.deepEqual(m.returned,[86400000,null,true]);
});
test('what the refinery worked out enters the data layer through a feed, and only from there is it shown',async()=>{
 const out=layers.callerFor('io_out','user:otto'),clerk=layers.callerFor('io_in','user:ina');
 // the presentation layer does not read the refinery
 await assert.rejects(call('finding.list',{},out),/not reached from io_out/);
 await call('class.define',{reason:'trends to show',source:'class output_trend {\n  @layer data\n  @means "How a maker\'s output moves"\n  says: text, searchable\n  maker: text, indexed\n  slope: number\n  points: number\n}'});
 await assert.rejects(call('feed.create',{id:'trends',data:{class:'output_trend',from:'maker'},reason:'to show trends'},data),/from names a class of the refine layer/);
 await assert.rejects(call('feed.create',{id:'trends',data:{class:'output_trend'},reason:'to show trends'},data),/name one of the two/);
 await assert.rejects(call('feed.create',{id:'trends',data:{class:'output_trend',from:'finding',where:{colour:1}},reason:'to show trends'},data),/where cannot be read/);
 await call('feed.create',{id:'trends',data:{class:'output_trend',from:'finding',where:{kind:'trend'},map:{slope:'detail.slope',points:'detail.n',maker:'subject'},removes:true},reason:'to show trends'},data);
 const r=await call('feed.run',{id:'trends'},data);assert.equal(r.ok,true,JSON.stringify(r).slice(0,500));assert.equal(r.created,2);assert.equal(r.removed,0);
 const got=await call('output_trend.get',{id:'trend.output.units.m1'},out);assert.equal(got.slope,5);assert.equal(got.points,4);assert.match(got.says,/changes by 5/);
 assert.equal((await call('feed.run',{id:'trends'},data)).same,2);
 // a series that is no longer found leaves the data layer too
 await call('output.delete',{where:{maker:'m3'},reason:'withdrawn'});await run('refine.trend_output',refine);
 const again=await call('feed.run',{id:'trends'},data);assert.equal(again.removed,1);assert.equal((await call('output_trend.list',{},out)).rows.length,1);
 // the data layer's and the presentation layer's own patterns
 await call('job.install',{id:'data.refresh',params:{class:'output_trend'}},data);const up=await run('data.refresh_output_trend',data);assert.equal(up.error,undefined,JSON.stringify(up).slice(0,500));assert.deepEqual(up.returned.ran.map(x=>x.feed),['trends']);assert.equal(up.returned.objects,1);
 {const lib=c=>call('job.library',{class:c},data).then(r=>r.rows.find(x=>x.id==='data.refresh'));assert.deepEqual([(await lib('output_trend')).ready,(await lib('firm')).fits],[true,false]);}
 await call('job.install',{id:'data.refresh',params:{class:'firm'}},data);assert.match(JSON.stringify(await run('data.refresh_firm',data)),/firm has no feed/);
 await assert.rejects(call('job.install',{id:'io_out.page_check',params:{page:'nowhere'}},out),/no page "nowhere"/);await assert.rejects(call('job.install',{id:'io_in.source_watch',params:{source:'nowhere',operation:'x'}},clerk),/no source "nowhere"/);
 // and a page for staff shows it
 await call('page.create',{id:'trends',data:{title:'Output trends',audience:'staff',blocks:[{title:'Trends',class:'output_trend',fields:['says','slope'],search:true}]},reason:'staff look trends up'},out);
 const p=await call('page.show',{id:'trends',block:0,q:'m1'},clerk);assert.equal(p.blocks[0].rows[0].slope,5);
 await call('job.install',{id:'io_out.page_check',params:{page:'trends'}},out);const ok=await run('io_out.page_check_trends',out);assert.equal(ok.error,undefined,JSON.stringify(ok).slice(0,500));assert.deepEqual(ok.returned,{page:'trends',rows:{Trends:1}});
 await call('output_trend.delete',{where:{},reason:'emptied to try the check'});assert.match(JSON.stringify(await run('io_out.page_check_trends',out)),/shows nothing in: Trends/);
});
test('a pattern does not answer from a part of a class: more objects than it may read stops it, saying so',async()=>{
 await call('class.define',{reason:'many rows',source:'class reading {\n  @layer data\n  site: text\n  value: number\n}'});
 for(let n=0;n<1200;n+=400)await call('reading.create',{reason:'rows',items:Array.from({length:400},(_,i)=>({id:'r'+(n+i),data:{site:'s'+((n+i)%7),value:n+i}}))});
 const small=await call('job.install',{id:'refine.summary',name:'summary_small',params:{class:'reading',field:'value',by:['site'],most:1000},reason:'too small a ceiling'},refine);
 const r=await run(small.id||small.job||'refine.summary_small',refine);assert.equal(r.ok,false);assert.match(JSON.stringify(r),/reading has more than 1000 objects/);
 const whole=await call('job.install',{id:'refine.summary',name:'summary_whole',params:{class:'reading',field:'value',by:['site']},reason:'the default ceiling'},refine);
 const ok=await run(whole.id||whole.job||'refine.summary_whole',refine);assert.equal(ok.ok,true,JSON.stringify(ok).slice(0,300));assert.equal(ok.returned.groups,7);
});
test('more patterns of the refinery and of the auditor: what stepped out of line, what comes next, growth, kinds, words, hot spots, what moves together, two groups; ranges, links, repeats; every page',async()=>{
 const out=layers.callerFor('io_out','agent:io_out');
 await call('class.define',{reason:'more to try',source:'class count {\n  @layer data\n  day: date\n  n: number\n  site: text, indexed\n  note: text\n  maker: text\n  code: text\n  lat: number\n  lon: number\n}'});
 const notes=['clean air rules for plants','air emission limits','drinking water safety','water and wetland care','a meeting notice'];
 await call('count.create',{reason:'counts',items:Array.from({length:24},(_,i)=>({id:'c'+String(i).padStart(2,'0'),data:{day:'2024-01-'+String(i+1).padStart(2,'0'),n:i===18?90:10+i%3,site:i%2?'east':'west',note:notes[i%5],maker:i===5?'m99':'m'+(i%4+1),code:i===7?'K3':'K'+i,lat:i<12?40+i*0.01:10+i,lon:i<12?-96+i*0.01:20+i*3}}))});
 const ok=async(id,params,c,name)=>{await call('job.install',{id,params,every:'off',...(name?{name}:{})},c);const r=await run((id.split('.')[0])+'.'+(name||id.split('.')[1]+(params.class?'_'+params.class:'')),c);return r;};
 const an=await ok('refine.anomalies',{class:'count',date:'day',value:'n'},refine);assert.equal(an.error,undefined,JSON.stringify(an).slice(0,500));assert.equal(an.returned.anomalies,1);assert.match((await call('finding.get',{id:'anomaly.count.n.c18'},refine)).says,/n was 90 on 2024-01-19.*above the 1[01] expected/);
 const fc=await ok('refine.forecast',{class:'output',date:'year',value:'units',ahead:2},refine);assert.equal(fc.error,undefined,JSON.stringify(fc).slice(0,500));assert.equal((await call('finding.list',{where:{kind:'forecast'}},refine)).rows.length,2);
 const gr=await ok('refine.growth',{class:'output',field:'units',order:'year',by:['maker']},refine);assert.equal(gr.error,undefined,JSON.stringify(gr).slice(0,500));assert.equal(gr.returned.series,1);const g1=await call('finding.get',{id:'growth.output.units.m1'},refine);assert.equal(g1.detail.change,15);assert.match(g1.says,/went from 10 \(2019\) to 25 \(2022\)/);
 const lb=await ok('refine.labels',{class:'count',field:'note',kinds:{air:['air','emission'],water:['water','wetland']}},refine);assert.equal(lb.error,undefined,JSON.stringify(lb).slice(0,500));assert.deepEqual(lb.returned.counts,{air:10,water:10,other:4});assert.equal((await call('finding.get',{id:'label.count.note.c02'},refine)).detail.label,'water');
 const kw=await ok('refine.keywords',{class:'count',field:'note',by:['site'],top:3},refine);assert.equal(kw.error,undefined,JSON.stringify(kw).slice(0,500));assert.equal(kw.returned.groups,2);
 const hs=await ok('refine.hotspots',{class:'count',km:20,least:5},refine);assert.equal(hs.error,undefined,JSON.stringify(hs).slice(0,500));assert.equal(hs.returned.groups,1);assert.equal((await call('finding.get',{id:'hotspot.count.c00'},refine)).detail.n,12);
 const co=await ok('refine.correlations',{class:'count',fields:['lat','lon','n']},refine);assert.equal(co.error,undefined,JSON.stringify(co).slice(0,500));assert.equal(co.returned.pairs,3);assert.match((await call('finding.get',{id:'correlation.count.lat.lon'},refine)).says,/lat and lon of count (rise together|tend to|move|hardly)/);
 const df=await ok('refine.difference',{class:'count',field:'n',by:'site'},refine);assert.equal(df.error,undefined,JSON.stringify(df).slice(0,500));assert.equal(df.returned.differ,false);
 const so=await ok('refine.standouts',{class:'count',field:'n',by:['site']},refine);assert.equal(so.error,undefined,JSON.stringify(so).slice(0,500));assert.equal(typeof so.returned.found,'number');assert.ok(so.returned.tried>=1);
 const sf=(await call('finding.list',{where:{kind:'standout'}},refine)).rows;assert.ok(sf.length>=1);assert.match(sf[0].says,/n of count is (higher|lower) for site: |No kind of site stands out in n of count/);
 // the auditor's
 assert.match(JSON.stringify(await ok('audit.ranges',{class:'count',field:'n',low:0,high:50},audit)),/1 values of n lie outside 0 to 50/);
 assert.deepEqual((await ok('audit.ranges',{class:'count',field:'n',low:0,high:100},audit,'n_possible')).returned,{checked:24,outside:0});
 assert.match(JSON.stringify(await ok('audit.references',{class:'count',field:'maker',other:'maker'},audit)),/1 objects point by maker to a maker that is not there.*m99/);
 assert.match(JSON.stringify(await ok('audit.unique',{class:'count',field:'code'},audit)),/1 values of code are held by more than one object/);
 assert.deepEqual((await ok('audit.unique',{class:'count',field:'day'},audit,'days_once')).returned,{checked:24,repeated:0});
 // the whole site
 await call('page.create',{id:'counts',data:{title:'Counts',audience:'staff',blocks:[{title:'All',class:'count',fields:['day','n']}]},reason:'a page'},out);
 // one page shows rows, one (left empty by an earlier test) shows nothing: the check stops and names it
 const pc=await ok('io_out.pages_check',{},out);assert.deepEqual(pc.stopped,{reason:'0 pages cannot be opened, 1 show nothing',evidence:{broken:[],empty:['trends'],fine:1}});
 assert.ok((await call('job.library',{})).total>=22);
});

test('patterns for a business: customers worth winning back, cohorts, what carries the trade, when to order again, what adverts bring back',async()=>{
 await call('class.define',{reason:'a shop',source:'class purchase {\n  @layer data\n  buyer: text, indexed\n  on: date\n  paid: number\n  sku: text, indexed\n  qty: number\n}\nclass advert_day {\n  @layer data\n  channel: text, indexed\n  on: date\n  cost: number\n  clicks: number\n  sales: number\n  income: number\n}'});
 const day=n=>new Date(Date.UTC(2026,0,1)+n*86400000).toISOString().slice(0,10);const items=[];let k=0;const buy=(buyer,n,paid,sku)=>items.push({id:'p'+(k++),data:{buyer,on:day(n),paid,sku,qty:1}});
 for(let i=0;i<12;i++)buy('ann',i*10,200,'bread');for(let i=0;i<6;i++)buy('cy',i*5,150,'bread');buy('bob',2,30,'jam');buy('di',108,40,'jam');for(const w of ['f1','f2','f3','f4','f5']){buy(w,50,20,'tea');buy(w,80,20,'tea');}
 await call('purchase.create',{reason:'purchases',items});
 const ok=async(id,params,name)=>{await call('job.install',{id,params,every:'off'},refine);const r=await run('refine.'+id.split('.')[1]+'_'+params.class,refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));return r;};
 const cu=await ok('refine.customers',{class:'purchase',customer:'buyer',date:'on',amount:'paid'});assert.equal(cu.returned.customers,9);assert.equal(cu.returned.win_back,1);
 const back=await call('finding.get',{id:'customers.purchase.back.cy'},refine);assert.equal(back.kind,'win back');assert.match(back.says,/^cy \((at risk|cannot lose)\) bought 6 times, 900 in all, last on 2026-01-26 — 85 days ago, usually every 5 days$/);
 assert.ok((await call('finding.list',{where:{kind:'customer kind',about:'purchase'}},refine)).rows.length>=3);
 const co=await ok('refine.cohorts',{class:'purchase',customer:'buyer',date:'on'});assert.equal(co.returned.customers,9);const jan=await call('finding.get',{id:'cohort.purchase.2026-01'},refine);assert.equal(jan.detail.size,3);assert.match(jan.says,/^3 customers first bought in 2026-01; 33\.3% bought again the month after$/);
 const bs=await ok('refine.best_sellers',{class:'purchase',item:'sku',value:'paid'});assert.equal(bs.returned.a,1);assert.match((await call('finding.get',{id:'abc.purchase.paid.bread'},refine)).says,/^bread is number 1 by paid: 3300, 9[0-9.]+% of the whole$/);
 const ro=await ok('refine.reorder',{class:'purchase',item:'sku',date:'on',quantity:'qty',lead_days:10,days:60});assert.ok(ro.returned.items>=2);assert.match((await call('finding.get',{id:'reorder.purchase.tea'},refine)).says,/^tea: about 0\.08 a day; order again when 5 are left \(4 of them a cushion\)$/);
 await call('advert_day.create',{reason:'adverts',items:[{id:'a1',data:{channel:'search',on:day(1),cost:100,clicks:200,sales:10,income:500}},{id:'a2',data:{channel:'search',on:day(2),cost:100,clicks:200,sales:10,income:500}},{id:'a3',data:{channel:'social',on:day(1),cost:300,clicks:300,sales:3,income:150}}]});
 await call('job.install',{id:'refine.adverts',params:{class:'advert_day',by:['channel'],spend:'cost',clicks:'clicks',conversions:'sales',revenue:'income'},every:'off'},refine);
 const ad=await run('refine.adverts_advert_day',refine);assert.equal(ad.error,undefined,JSON.stringify(ad).slice(0,600));assert.equal(ad.returned.spend,500);
 assert.equal((await call('finding.get',{id:'adverts.advert_day.search'},refine)).says,'search: spent 200, 5 back for each unit spent, 10 a sale, 0.5 a click');assert.equal((await call('finding.get',{id:'adverts.advert_day'},refine)).detail.roas,2.3);
 {const all=await call('finding.get',{id:'adverts.advert_day'},refine);assert.match(all.says,/^All adverts together: spent 500, 2\.3 back for each unit spent/);const l=(await call('finding.list',{where:{about:'advert_day',kind:'advert loses money'}},refine)).rows;assert.equal(l.length,ad.returned.losing);for(const x of l)assert.match(x.says,/less comes back than is spent$/);}
});

test('texts sorted into kinds by meaning: the model is asked once for each text, and again only for what is new or changed',async()=>{
 const {createServer}=await import('node:http');const asked=[];
 const server=createServer((req,res)=>{let b='';req.on('data',d=>b+=d);req.on('end',()=>{const body=JSON.parse(b||'{}');const user=body.messages.at(-1).content;const texts=[...user.matchAll(/<text n="\d+">\n([\s\S]*?)\n<\/text>/g)].map(m=>m[1]);asked.push(texts);
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({kinds:texts.map(t=>/light|charger/.test(t)?'electrical':/ball|doll/.test(t)?'toy':null)})}}],usage:{prompt_tokens:100,completion_tokens:10}}));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));test.after(()=>server.close());
 await call('resource.create',{id:'ponder',data:{kind:'model',status:'on',where:'http://127.0.0.1:'+server.address().port,settings:{model:'stand-in'},serves:['think']},reason:'a model'});
 await call('class.define',{reason:'notices',source:'class notice {\n  @layer data\n  product: text\n  recent: flag\n}'});
 await call('notice.create',{reason:'notices',items:[['n1','TONEOF ring light',true],['n2','Magnetic sensory ball',true],['n3','Ladies shoes',true],['n4','An old doll',false]].map(([id,product,recent])=>({id,data:{product,recent}}))});
 const params={class:'notice',field:'product',kinds:{toy:'made for children to play with',electrical:'plugs in or holds a battery'},about:'product recall notices',where:{recent:true}};
 await call('job.install',{id:'refine.kinds_by_meaning',params,every:'off'},refine);
 const r1=await run('refine.kinds_by_meaning_notice',refine);assert.equal(r1.error,undefined,JSON.stringify(r1).slice(0,600));
 assert.deepEqual([r1.returned.sorted,r1.returned.kept_as_before,r1.returned.model_calls,r1.returned.counts],[3,0,1,{electrical:1,toy:1,none:1}]);assert.deepEqual(asked,[['TONEOF ring light','Magnetic sensory ball','Ladies shoes']]);
 const f=await call('finding.get',{id:'meaning.notice.product.n1'},refine);assert.equal(f.detail.label,'electrical');assert.match(f.says,/n1 is electrical \(sorted by meaning, by ponder\)/);
 await call('notice.update',{id:'n3',data:{product:'USB charger'},reason:'corrected'});await call('notice.create',{id:'n5',data:{product:'A doll house',recent:true},reason:'new'});
 const r2=await run('refine.kinds_by_meaning_notice',refine);assert.deepEqual([r2.returned.sorted,r2.returned.kept_as_before,r2.returned.model_calls],[2,2,1],JSON.stringify(r2).slice(0,600));assert.deepEqual(asked[1],['USB charger','A doll house']);
 assert.equal((await call('finding.get',{id:'meaning.notice.product.n3'},refine)).detail.label,'electrical');assert.equal((await call('finding.list',{where:{found_by:'refine.kinds_by_meaning_notice'}},refine)).rows.length,4);
});

test('data.from_file: a class follows a file as it is sent again under its name',async()=>{
 const imp=await at('import');const way=layers.callerFor('io_in','agent:io_in');const enc=s=>new TextEncoder().encode(s);
 await call('class.define',{reason:'shelf',source:'class shelf_item {\n  @layer data\n  name: text\n  on_hand: number\n}'});
 await call('job.install',{id:'data.from_file',params:{class:'shelf_item',file:'shelf.csv',key:'sku'}},data);
 assert.match(JSON.stringify(await run('data.from_file_shelf_item',data)),/No file with the id or the name/);
 await imp.keep(db,way,{name:'shelf.csv',bytes:enc('sku,name,on_hand\nS1,Hammer,4\nS2,Saw,9\n')});
 const one=await run('data.from_file_shelf_item',data);assert.equal(one.error,undefined,JSON.stringify(one).slice(0,400));assert.deepEqual(one.returned,{objects:2,created:2,updated:0,same:0});
 await new Promise(r=>setTimeout(r,15));await imp.keep(db,way,{name:'shelf.csv',bytes:enc('sku,name,on_hand\nS1,Hammer,1\nS2,Saw,9\nS3,Level,6\n')});
 assert.deepEqual((await run('data.from_file_shelf_item',data)).returned,{objects:3,created:1,updated:1,same:1});
 // a part of the file is named the way file.inspect takes it
 await call('class.define',{reason:'bins',source:'class bin_item {\n  @layer data\n  name: text\n}'});await imp.keep(db,way,{name:'bins.txt',bytes:enc('code;name\nB1;Nails\nB2;Screws\n')});
 await call('job.install',{id:'data.from_file',params:{class:'bin_item',file:'bins.txt',key:'code',how:{separator:';'}}},data);
 const bins=await run('data.from_file_bin_item',data);assert.equal(bins.error,undefined,JSON.stringify(bins).slice(0,400));assert.equal(bins.returned.created,2);
 // what left the file leaves the class when the job is told so — but not what a person entered, and never more than half at once
 await call('class.define',{reason:'a register that is the whole truth',source:'class tenant {\n  @layer data\n  @entries members\n  name: text\n}'});
 await imp.keep(db,way,{name:'tenants.csv',bytes:enc('code,name\nT1,Ada\nT2,Ben\nT3,Cai\nT4,Dee\n')});
 await call('job.install',{id:'data.from_file',params:{class:'tenant',file:'tenants.csv',key:'code',gone:'remove'}},data);
 const t1=await run('data.from_file_tenant',data);assert.equal(t1.error,undefined,JSON.stringify(t1).slice(0,500));assert.deepEqual(t1.returned,{objects:4,created:4,updated:0,same:0,removed:0});
 const access=await at('access'),o=await at('objects');await o.create(db,access.callerOfUser({id:'amy',role:'member'}),{class:'tenant',id:'by-hand',data:{name:'Eve'},reason:'entered by hand'});
 await new Promise(r=>setTimeout(r,15));await imp.keep(db,way,{name:'tenants.csv',bytes:enc('code,name\nT1,Ada\nT2,Ben\nT4,Dee\n')});
 assert.deepEqual((await run('data.from_file_tenant',data)).returned,{objects:4,created:0,updated:0,same:3,removed:1});
 assert.equal(await call('tenant.get',{id:'T3'},data),null);assert.equal((await call('tenant.get',{id:'by-hand'},data)).name,'Eve');
 await new Promise(r=>setTimeout(r,15));await imp.keep(db,way,{name:'tenants.csv',bytes:enc('code,name\nT1,Ada\n')});
 const cut=(await run('data.from_file_tenant',data)).returned;assert.equal(cut.removed,undefined);assert.match(cut.note,/more than half/);assert.equal((await call('tenant.get',{id:'T4'},data)).name,'Dee');
 await assert.rejects(call('tenant.import',{rows:[{id:'T1',name:'Ada'}],gone:'yes',reason:'wrong word'},data),/gone is "remove"/);
});

test('data.from_file on a workbook: one job a sheet, and both follow the workbook as it is sent again',async()=>{
 const imp=await at('import'),{readFileSync}=await import('node:fs');const way=layers.callerFor('io_in','agent:io_in');const book=n=>new Uint8Array(readFileSync(new URL('./data/ledger-'+n+'.xlsx',import.meta.url)));
 await call('class.define',{reason:'ledger',source:'class bill {\n  @layer data\n  customer: text\n  due: date\n  amount: number\n}\nclass receipt {\n  @layer data\n  invoice: ref bill\n  paid_on: date\n  amount: number\n}'});
 await imp.keep(db,way,{name:'ledger.xlsx',bytes:book(1)});
 await call('job.install',{id:'data.from_file',params:{class:'bill',file:'ledger.xlsx',key:'invoice',how:{sheet:'Invoices'}}},data);
 await call('job.install',{id:'data.from_file',params:{class:'receipt',file:'ledger.xlsx',key:'payment',how:{sheet:'Payments'}}},data);
 assert.deepEqual((await run('data.from_file_bill',data)).returned,{objects:2,created:2,updated:0,same:0});assert.deepEqual((await run('data.from_file_receipt',data)).returned,{objects:1,created:1,updated:0,same:0});
 await new Promise(r=>setTimeout(r,15));await imp.keep(db,way,{name:'ledger.xlsx',bytes:book(2)});
 assert.deepEqual((await run('data.from_file_bill',data)).returned,{objects:3,created:1,updated:0,same:2});assert.deepEqual((await run('data.from_file_receipt',data)).returned,{objects:2,created:1,updated:0,same:1});
 const p=await call('receipt.get',{id:'P-2'},data);assert.equal(p.invoice,'I-1');assert.equal(p.amount,60.5);assert.equal(String((await call('bill.get',{id:'I-3'},data)).due).slice(0,10),'2027-01-05');
});

test('refine.aging and refine.lifetime: what is owed by age and by whom; how long members stay, by kind',async()=>{
 await call('class.define',{reason:'owed',source:'class open_bill {\n  @layer data\n  who: text, indexed\n  due: date\n  left: number\n}\nclass member {\n  @layer data\n  plan: text, indexed\n  began: date\n  left_on: date\n}'});
 const ago=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
 await call('open_bill.create',{reason:'bills',items:[['b1','Ann',-8,100],['b2','Ann',10,50],['b3','Bo',45,300],['b4','Bo',140,40]].map(([id,who,late,left])=>({id,data:{who,due:ago(late),left}}))});
 await call('member.create',{reason:'members',items:[...Array.from({length:10},(_,i)=>({id:'o'+i,data:{plan:'old',began:ago(200),...(i<2?{left_on:ago(190)}:i<5?{left_on:ago(100)}:{})}})),...Array.from({length:10},(_,i)=>({id:'n'+i,data:{plan:'new',began:ago(20)}}))]});
 const run1=async(id,params)=>{await call('job.install',{id,params,every:'off'},refine);const r=await run('refine.'+id.split('.')[1]+'_'+params.class,refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));return r.returned;};
 const ag=await run1('refine.aging',{class:'open_bill',due:'due',amount:'left',by:'who'});assert.equal(ag.total,490);assert.equal(ag.overdue,390);assert.equal(ag.late,2);
 const f=(await call('finding.list',{where:{about:'open_bill'},limit:20},refine)).rows;assert.match(f.find(x=>x.subject==='Bo').says,/Bo owes 340 overdue of 340 in all; the oldest is 140 days late/);assert.match(f.find(x=>x.subject==='all').says,/490 is owed, 390 of it overdue .*31-60 300.*over_90 40/);
 const lf=await run1('refine.lifetime',{class:'member',start:'began',end:'left_on',by:'plan'});assert.equal(lf.began,20);assert.equal(lf.ended,5);assert.equal(lf.kinds,2);
 const g=(await call('finding.list',{where:{about:'member'},limit:20},refine)).rows;assert.match(g.find(x=>x.subject==='old').says,/old: 10 began, 5 ended; 80% still there after 30 days; 80% still there after 90 days; 50% still there after 180 days; half have gone by day 100/);
});

test('refine.variance: actual against plan kept as findings, the whole and each kind that is off',async()=>{
 await call('class.define',{reason:'budget',source:'class budget_line {\n  @layer data\n  dept: text, indexed\n  spent: number\n  meant: number\n}'});
 await call('budget_line.create',{reason:'lines',items:[['l1','Ops',130,100],['l2','Ops',70,80],['l3','Sales',40,60],['l4','Admin',50,50]].map(([id,dept,spent,meant])=>({id,data:{dept,spent,meant}}))});
 await call('job.install',{id:'refine.variance',params:{class:'budget_line',actual:'spent',plan:'meant',by:'dept'},every:'off'},refine);const r=await run('refine.variance_budget_line',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.equal(r.returned.difference,0);assert.equal(r.returned.off,2);const f=(await call('finding.list',{where:{about:'budget_line'},limit:20},refine)).rows;assert.equal(f.length,3);
 assert.match(f.find(x=>x.subject==='Ops').says,/Ops: 200 against 180, over by 20 \(11\.1% of plan\)/);assert.match(f.find(x=>x.subject==='Sales').says,/under by 20 \(-33\.3% of plan\)/);assert.match(f.find(x=>x.subject==='all').says,/290 against a plan of 290: over by 0/);
});

test('refine.shifts: the day a line went bad is kept as a finding, each line looked at on its own',async()=>{
 await call('class.define',{reason:'checks',source:'class check {\n  @layer data\n  line: text, indexed\n  day: date\n  rate: number\n}'});
 let k=11;const noise=()=>{k=(k+0x6D2B79F5)|0;let x=Math.imul(k^(k>>>15),1|k);x=(x+Math.imul(x^(x>>>7),61|x))^x;return (((x^(x>>>14))>>>0)/4294967296-0.5)*0.6;};const day=i=>new Date(Date.UTC(2026,8,1)+i*86400000).toISOString().slice(0,10);
 const items=[];for(let i=0;i<60;i++){items.push({id:'a'+i,data:{line:'L1',day:day(i),rate:1.2+noise()}});items.push({id:'b'+i,data:{line:'L3',day:day(i),rate:(i<40?1.1:5.3)+noise()}});}
 await call('check.create',{reason:'checks',items});
 await call('job.install',{id:'refine.shifts',params:{class:'check',date:'day',value:'rate',by:['line']},every:'off'},refine);const r=await run('refine.shifts_check',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.equal(r.returned.series,2);assert.equal(r.returned.shifts,1);const f=(await call('finding.list',{where:{about:'check'},limit:10},refine)).rows;assert.equal(f.length,1);assert.match(f[0].says,new RegExp('^L3: rate went up from 1\\.\\d+ to 5\\.\\d+ from '+day(40)+' \\(40 rows before, 20 since\\)'));
});

// A pattern brought in before its class has anything in it (the usual order: the job first, the rows later) stops and
// says so; it does not fail. And what a tool refuses with is said in its own words, not as a record.
test('every pattern of the refine layer stops in words on a class that holds nothing yet',async()=>{
 const f='  name: text\n  kind: text\n  who: text\n  day: date\n  till: date\n  amount: number\n  plan: number\n  lat: number\n  lon: number\n  note: text\n';
 await call('class.define',{reason:'to try',source:'class void_ {\n  @layer data\n'+f+'}\nclass lone_ {\n  @layer data\n'+f+'}'});
 await call('lone_.create',{reason:'one row',id:'one',data:{name:'only',kind:'k',who:'w',day:'2026-01-01',till:'2026-02-01',amount:5,plan:5,lat:1,lon:1,note:'n'}});
 const pick={x:'day',y:'amount',date:'day',due:'till',start:'day',end:'till',value:'amount',amount:'amount',actual:'amount',plan:'plan',customer:'who',item:'name',order:'day',lat:'lat',lon:'lon',quantity:'amount',spend:'amount'};
 const fill=(P,cls)=>{const a={};for(const x of P){if(x.type==='class')a[x.key]=x.key==='other'?'lone_':cls;else if(x.type==='field')a[x.key]=x.key==='by'?'kind':x.key==='field'?(/text|name/i.test(x.means)?'note':'amount'):pick[x.key]||'amount';else if(x.type==='fields')a[x.key]=x.key==='by'?['kind']:['amount','plan'];else if(x.required&&x.type==='number')a[x.key]=1;else if(x.required&&x.type==='json')a[x.key]={a:['x'],b:['n']};else if(x.required&&x.type==='list')a[x.key]=['a','b'];else if(x.required)a[x.key]='x';}return a;};
 const lib=(await call('job.library',{})).rows.filter(p=>p.layer==='refine');assert.ok(lib.length>=20);const odd=[];
 for(const row of lib){const P=(await call('job.library',{id:row.id})).params;if(!P.some(x=>x.key==='class'))continue;
  const m=await call('job.install',{id:row.id,params:fill(P,'void_'),every:'off',reason:'before any row'});const r=await run(m.job).catch(e=>({threw:e.message}));
  if(!r.stopped||!/void_ holds nothing yet/.test(String(r.stopped.reason)))odd.push(row.id+': '+JSON.stringify(r).slice(0,160));}
 assert.deepEqual(odd,[]);
 const fc=await call('job.library',{id:'refine.forecast'});const m=await call('job.install',{id:'refine.forecast',params:fill(fc.params,'lone_'),every:'off',reason:'one row'});const r=await run(m.job);
 assert.match(r.stopped.reason,/cannot be carried forward: .*needs at least 4/);assert.doesNotMatch(r.stopped.reason,/\{"message"/);
});

test('refine.funnel, refine.seasons and refine.pairs: where people drop out, what a month adds, what goes together',async()=>{
 await call('class.define',{reason:'three more',source:'class shop_event {\n  @layer data\n  visitor: text, indexed\n  did: text, indexed\n  day: date\n}\nclass month_sale {\n  @layer data\n  month: date\n  sold: number\n}\nclass basket_line {\n  @layer data\n  basket: text, indexed\n  good: text, indexed\n}'});
 const run1=async(id,params)=>{await call('job.install',{id,params,every:'off'},refine);const r=await run('refine.'+id.split('.')[1]+'_'+params.class,refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));return r.returned||r;};
 // ten visit, six put in the cart, three pay
 const ev=[];for(let i=0;i<10;i++){ev.push(['visit',i,1]);if(i<6)ev.push(['cart',i,2]);if(i<3)ev.push(['paid',i,3]);}
 await call('shop_event.create',{reason:'events',items:ev.map(([did,i,d],k)=>({id:'e'+k,data:{visitor:'v'+i,did,day:'2026-12-0'+d}}))});
 const fu=await run1('refine.funnel',{class:'shop_event',who:'visitor',step:'did',steps:['visit','cart','paid'],date:'day'});assert.equal(fu.started,10);assert.equal(fu.finished,3);assert.equal(fu.most_lost_before,'paid');
 const ff=(await call('finding.list',{where:{about:'shop_event'},limit:20},refine)).rows;assert.match(ff.find(x=>x.subject==='all').says,/3 of 10 went all the way through visit, cart, paid \(30%\); most were lost before paid/);assert.match(ff.find(x=>x.subject==='cart').says,/6 reached cart: 60% of those at the step before, 4 lost/);
 // three years of months: December is always 50 above, the rest flat with a slow rise
 await call('month_sale.create',{reason:'months',items:Array.from({length:36},(_,i)=>({id:'m'+i,data:{month:(2024+Math.floor(i/12))+'-'+String(1+i%12).padStart(2,'0')+'-01',sold:100+i+(i%12===11?50:0)}}))});
 const se=await run1('refine.seasons',{class:'month_sale',date:'month',value:'sold'});assert.equal(se.period,12);assert.equal(se.highest,'12');assert.ok(se.strength>0.8,String(se.strength));
 const sf=(await call('finding.list',{where:{about:'month_sale'},limit:40},refine)).rows;assert.match(sf.find(x=>x.kind==='season').says,/sold of month_sale has a round of 12 steps, strength [\d.]+ .*highest at 12 \(4\d/);assert.match(sf.find(x=>x.kind==='season step'&&x.subject==='12').says,/^12 adds 4\d/);assert.equal(sf.filter(x=>x.kind==='season step').length,12);
 // bread and butter in eight baskets of ten; milk here and there
 const bl=[];for(let b=0;b<10;b++){if(b<8){bl.push([b,'bread']);bl.push([b,'butter']);}else bl.push([b,'tea']);if(b%2)bl.push([b,'milk']);}
 await call('basket_line.create',{reason:'lines',items:bl.map(([b,good],k)=>({id:'l'+k,data:{basket:'b'+b,good}}))});
 const pr=await run1('refine.pairs',{class:'basket_line',group:'basket',item:'good'});assert.equal(pr.groups,10);assert.ok(pr.pairs>=2);
 const pf=(await call('finding.list',{where:{about:'basket_line'},limit:40},refine)).rows;assert.match(pf.find(x=>x.subject==='bread → butter').says,/who has bread also has butter in 100% of cases \(8 baskets hold both; 1\.25 times chance\)/);
 // too little to take apart: it stops in words
 await call('class.define',{reason:'short',source:'class short_run {\n  @layer data\n  month: date\n  sold: number\n}'});await call('short_run.create',{reason:'two',items:[{id:'a',data:{month:'2026-01-01',sold:1}},{id:'b',data:{month:'2026-02-01',sold:2}}]});
 await call('job.install',{id:'refine.seasons',params:{class:'short_run',date:'month',value:'sold'},every:'off'},refine);const st=await run('refine.seasons_short_run',refine);assert.match(st.stopped.reason,/short_run: sold cannot be taken apart: .*Only 2 rows/);
});

test('refine.reconcile: orders matched to payments by reference, then by amount and day; what is left over is kept',async()=>{
 await call('class.define',{reason:'two sides',source:'class sale_order {\n  @layer data\n  number: text\n  total: number\n  placed: date\n}\nclass bank_line {\n  @layer data\n  memo: text\n  paid: number\n  booked: date\n}'});
 await call('sale_order.create',{reason:'orders',items:[['s1','A-1',100,'2026-12-01'],['s2','A-2',250,'2026-12-02'],['s3','A-3',80,'2026-12-03'],['s4','A-4',999,'2026-12-04']].map(([id,number,total,placed])=>({id,data:{number,total,placed}}))});
 await call('bank_line.create',{reason:'lines',items:[['k1','a-1',100,'2026-12-02'],['k2','A-2',240,'2026-12-03'],['k3','',80,'2026-12-04'],['k4','',55,'2026-12-09']].map(([id,memo,paid,booked])=>({id,data:{memo,paid,booked}}))});
 await call('job.install',{id:'refine.reconcile',params:{class:'sale_order',amount:'total',other:'bank_line',other_amount:'paid',date:'placed',other_date:'booked',ref:'number',other_ref:'memo'},every:'off'},refine);
 const r=await run('refine.reconcile_sale_order',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.deepEqual({m:r.returned.matched,ref:r.returned.by_ref,d:r.returned.differing,l:r.returned.only_left,rt:r.returned.only_right},{m:3,ref:2,d:1,l:1,rt:1});
 const f=(await call('finding.list',{where:{found_by:'refine.reconcile_sale_order'},limit:20},refine)).rows;
 assert.match(f.find(x=>x.subject==='all').says,/3 of sale_order matched to bank_line \(2 by reference\); 1 of sale_order without one \(999\), 1 of bank_line without one \(55\); 1 pairs differ in amount/);
 assert.match(f.find(x=>x.subject==='s4').says,/s4 of sale_order \(999\) has nothing of bank_line to it/);assert.match(f.find(x=>x.subject==='k4').says,/k4 of bank_line \(55\) has nothing of sale_order to it/);
 assert.match(f.find(x=>x.kind==='amounts differ').says,/s2 of sale_order \(250\) is matched to k2 of bank_line \(240\) by ref: they differ by 10/);
});

test('refine.margin: what is left of what was sold, by product, and what loses money',async()=>{
 await call('class.define',{reason:'lines',source:'class sold_line {\n  @layer data\n  good: text, indexed\n  took: number\n  spent: number\n}'});
 await call('sold_line.create',{reason:'lines',items:[['a','tea',100,60],['b','tea',50,30],['c','cake',80,95],['d','jam',40,10]].map(([id,good,took,spent])=>({id,data:{good,took,spent}}))});
 await call('job.install',{id:'refine.margin',params:{class:'sold_line',revenue:'took',cost:'spent',by:'good'},every:'off'},refine);const r=await run('refine.margin_sold_line',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.deepEqual({m:r.returned.margin,l:r.returned.losing},{m:75,l:1});
 const f=(await call('finding.list',{where:{about:'sold_line'},limit:20},refine)).rows;
 assert.match(f.find(x=>x.subject==='all').says,/sold_line brought in 270 and cost 195: 75 is left \(27\.8% of what it brought in\); 1 of 3 by good lose money/);
 assert.match(f.find(x=>x.subject==='cake').says,/cake loses 15 \(-18\.[78]% of what it brought in\): brought in 80, cost 95/);assert.equal(f.find(x=>x.subject==='cake').kind,'loses money');assert.match(f.find(x=>x.subject==='tea').says,/tea leaves 60 \(40% of what it brought in\)/);
});

test('refine.pipeline and refine.service: the deals open and the share won; how fast requests are done and what waits',async()=>{
 await call('class.define',{reason:'deals',source:'class deal {\n  @layer data\n  stage: text, indexed\n  worth: number\n  chance: number\n}'});
 await call('deal.create',{reason:'deals',items:[['a','Negotiation',4000,0.5],['b','Prospecting',1000,0.1],['c','Closed Won',3000,1],['d','Closed Lost',1000,0]].map(([id,stage,worth,chance])=>({id,data:{stage,worth,chance}}))});
 await call('job.install',{id:'refine.pipeline',params:{class:'deal',stage:'stage',amount:'worth',probability:'chance'},every:'off'},refine);const r=await run('refine.pipeline_deal',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.deepEqual({o:r.returned.open,s:r.returned.stages,w:r.returned.win_rate},{o:5000,s:2,w:0.5});const f=(await call('finding.list',{where:{about:'deal'},limit:20},refine)).rows;
 assert.match(f.find(x=>x.subject==='all').says,/deal: 2 deals open, worth 5000 \(2100 weighted by the chance of winning\); 50% of ended deals were won \(1 won, 1 lost\), 3000 a deal won/);assert.match(f.find(x=>x.subject==='Negotiation').says,/Negotiation: 1 deals, 4000 \(80% of what is open\)/);
 await call('class.define',{reason:'tickets',source:'class help_ticket {\n  @layer data\n  came: date\n  done: date\n  agent: text, indexed\n}'});
 await call('help_ticket.create',{reason:'tickets',items:[['a','2026-12-01T08:00:00Z','2026-12-01T10:00:00Z','ana'],['b','2026-12-01T08:00:00Z','2026-12-01T12:00:00Z','ana'],['c','2026-12-01T00:00:00Z','2026-12-03T00:00:00Z','ben'],['d','2026-11-23T00:00:00Z',null,'ben']].map(([id,came,done,agent])=>({id,data:{came,agent,...(done?{done}:{})}}))});
 await call('job.install',{id:'refine.service',params:{class:'help_ticket',opened:'came',closed:'done',by:'agent',target_hours:4},every:'off'},refine);const s=await run('refine.service_help_ticket',refine);assert.equal(s.error,undefined,JSON.stringify(s).slice(0,600));
 assert.deepEqual({d:s.returned.done,o:s.returned.open,m:s.returned.median_hours},{d:3,o:1,m:4});const g=(await call('finding.list',{where:{about:'help_ticket'},limit:20},refine)).rows;
 assert.match(g.find(x=>x.subject==='all').says,/help_ticket: 3 done, usually in 4 hours \(nine in ten within 39\.2\), 66\.7% within 4 hours; 1 still open, the oldest for 10 days/);assert.match(g.find(x=>x.subject==='ben').says,/ben: 1 done, usually in 48 hours .* 0% within 4 hours; 1 still open/);assert.match(g.find(x=>x.subject==='ana').says,/ana: 2 done, usually in 3 hours .* 100% within 4 hours; 0 still open/);
});

test('refine.recurring and refine.runway: what recurs a month and who was lost; how long the money lasts',async()=>{
 await call('class.define',{reason:'subs',source:'class plan_sub {\n  @layer data\n  who: text, indexed\n  fee: number\n  began: date\n  ended: date\n}'});
 await call('plan_sub.create',{reason:'subs',items:[['s1','a',100,'2026-01-10',null],['s2','b',50,'2026-01-20','2026-03-15'],['s3','a',40,'2026-02-05',null],['s4','b',60,'2026-04-02',null]].map(([id,who,fee,began,ended])=>({id,data:{who,fee,began,...(ended?{ended}:{})}}))});
 await call('job.install',{id:'refine.recurring',params:{class:'plan_sub',customer:'who',amount:'fee',start:'began',end:'ended'},every:'off'},refine);const r=await run('refine.recurring_plan_sub',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.deepEqual({m:r.returned.mrr,c:r.returned.customers,n:r.returned.months},{m:200,c:2,n:4});const f=(await call('finding.list',{where:{about:'plan_sub'},limit:30},refine)).rows;
 assert.match(f.find(x=>x.subject==='now').says,/plan_sub: 200 a month recurring \(2400 a year\) from 2 customers, 100 each on average; about 25% of customers are lost a month/);
 assert.match(f.find(x=>x.subject==='2026-03').says,/2026-03: 140 a month from 1 customers \(-50\): new 0, back 0, paying more 0, paying less 0, lost 50 \(50% of customers\)/);assert.match(f.find(x=>x.subject==='2026-04').says,/\(\+60\): new 0, back 60/);
 await call('class.define',{reason:'cash',source:'class bank_move {\n  @layer data\n  on: date\n  sum: number\n}'});
 await call('bank_move.create',{reason:'cash',items:[['m1','2026-01-05',5000],['m2','2026-01-20',-9000],['m3','2026-02-03',6000],['m4','2026-02-18',-9000],['m5','2026-03-02',4000],['m6','2026-03-31',-8000],['m7','2026-04-10',-1000]].map(([id,on,sum])=>({id,data:{on,sum}}))});
 await call('job.install',{id:'refine.runway',params:{class:'bank_move',date:'on',amount:'sum',balance:22000},every:'off'},refine);const w=await run('refine.runway_bank_move',refine);assert.equal(w.error,undefined,JSON.stringify(w).slice(0,600));
 assert.deepEqual({b:w.returned.burn,m:w.returned.runway_months,o:w.returned.runs_out},{b:3666.67,m:6,o:'2026-10'});const g=(await call('finding.list',{where:{about:'bank_move'},limit:30},refine)).rows;
 assert.match(g.find(x=>x.subject==='all').says,/bank_move: in a usual month 5000 comes in and 8666\.67 goes out: 3666\.67 is burnt a month, so 22000 lasts 6 months, until 2026-10/);assert.equal(g.find(x=>x.subject==='all').kind,'runway');
 assert.match(g.find(x=>x.subject==='2026-04').says,/2026-04 \(not over yet\): 0 in, 1000 out, 1000 short/);assert.match(g.find(x=>x.subject==='2026-01').says,/2026-01: 5000 in, 9000 out, 4000 short/);
});

test('refine.attribution and refine.price: the credit of each channel; how the quantity moves with the price',async()=>{
 await call('class.define',{reason:'touches',source:'class touch {\n  @layer data\n  who: text, indexed\n  via: text, indexed\n  on: date\n  worth: number\n}'});
 await call('touch.create',{reason:'touches',items:[['a','ads','2026-01-01',null],['a','email','2026-01-03',null],['a','direct','2026-01-06',90],['b','ads','2026-01-02',200],['c','email','2026-01-04',null]].map(([who,via,on,worth],i)=>({id:'t'+i,data:{who,via,on,...(worth?{worth}:{})}}))});
 await call('job.install',{id:'refine.attribution',params:{class:'touch',customer:'who',channel:'via',date:'on',value:'worth'},every:'off'},refine);const r=await run('refine.attribution_touch',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.deepEqual({s:r.returned.sales,w:r.returned.worth,c:r.returned.channels},{s:2,w:290,c:3});const f=(await call('finding.list',{where:{about:'touch'},limit:30},refine)).rows;
 assert.match(f.find(x=>x.subject==='all').says,/touch: 2 sales worth 290 from 3 customers, credit shared by the linear rule; 1 of them after one touch only/);
 assert.match(f.find(x=>x.subject==='ads').says,/ads: 230 credited \(79\.3% of the whole\) for 1\.33 sales, from 2 touches/);assert.match(f.find(x=>x.subject==='email').says,/email: 30 credited/);
 await call('job.install',{id:'refine.attribution',params:{class:'touch',customer:'who',channel:'via',date:'on',value:'worth',model:'last'},name:'attr_last',every:'off'},refine);{const l=await run('refine.attr_last',refine);assert.equal(l.error,undefined,JSON.stringify(l).slice(0,400));}
 const g=(await call('finding.list',{where:{about:'touch'},limit:30},refine)).rows;assert.match(g.find(x=>x.subject==='direct').says,/direct: 90 credited/);assert.match(g.find(x=>x.subject==='email').says,/email: 0 credited/);
 await call('class.define',{reason:'prices',source:'class price_week {\n  @layer data\n  price: number\n  sold: number\n}'});
 await call('price_week.create',{reason:'prices',items:[8,9,10,11,12,13].map(p=>({id:'w'+p,data:{price:p,sold:Math.round(100000*Math.pow(p,-2))/100}}))});
 await call('job.install',{id:'refine.price',params:{class:'price_week',price:'price',quantity:'sold',cost:4},every:'off'},refine);const w=await run('refine.price_price_week',refine);assert.equal(w.error,undefined,JSON.stringify(w).slice(0,600));
 assert.ok(Math.abs(w.returned.elasticity+2)<0.01);assert.ok(Math.abs(w.returned.best_price-8)<0.1);const h=(await call('finding.list',{where:{about:'price_week'},limit:5},refine)).rows[0];
 assert.match(h.says,/price_week: a price 1% higher sells 2% less \(elasticity -2[.0-9]*, from 6 rows, prices 8 to 13\)\. Sensitive .* The price that leaves the most over: (8|7\.9|8\.0)[0-9]*\./);assert.equal(h.kind,'price');
});

// The library is found by the words of the trade, not only by its own: what a shop owner, an analyst or an accountant
// would type. Each word asked begins a word of the pattern's name, what it does, or what it is also called.
test('the job library is found by the words people of the trade use',async()=>{
 const J={attribution:'refine.attribution','price elasticity':'refine.price',pricing:'refine.price',mrr:'refine.recurring',subscriptions:'refine.recurring','burn rate':'refine.runway','cash flow':'refine.runway','win rate':'refine.pipeline',deals:'refine.pipeline',sla:'refine.service','response time':'refine.service',backlog:'refine.service',profit:'refine.margin','profit margin':'refine.margin','loss':'refine.margin','drop off':'refine.funnel','conversion':'refine.funnel','funnel':'refine.funnel','seasonality':'refine.seasons','seasonal':'refine.seasons','weekday':'refine.seasons','basket':'refine.pairs','bought together':'refine.pairs','association':'refine.pairs','cross-sell':'refine.pairs','reconcile':'refine.reconcile','bank':'refine.reconcile','payments':'refine.reconcile','unpaid':'refine.aging','receivables':'refine.aging','overdue':'refine.aging','budget':'refine.variance','churn':'refine.lifetime','retention':'refine.cohorts','rfm':'refine.customers','segments':'refine.customers','inventory':'refine.reorder','stock':'refine.reorder','forecast':'refine.forecast','predict':'refine.forecast','outlier':'refine.outliers','anomaly':'refine.anomalies','spike':'refine.anomalies','duplicate':'refine.duplicates','dedupe':'refine.duplicates','missing':'audit.completeness','stale':'audit.freshness','sentiment':'refine.kinds_by_meaning','classify':'refine.kinds_by_meaning','categorize':'refine.labels','tags':'refine.labels','topics':'refine.keywords','hotspot':'refine.hotspots','correlation':'refine.correlations','ab test':'refine.difference','compare groups':'refine.difference','pareto':'refine.best_sellers','top products':'refine.best_sellers','ads':'refine.adverts','roas':'refine.adverts','csv':'data.from_file','excel':'data.from_file','email':'io_out.send_rows','report':'io_out.send_rows','growth':'refine.growth','trend':'refine.trend','foreign key':'audit.references','unique':'audit.unique','range check':'audit.ranges'};
 const miss=[];for(const [q,want] of Object.entries(J)){const ids=(await call('job.library',{q})).rows.map(x=>x.id);if(!ids.includes(want))miss.push(q+' → '+want+' (got '+ids.slice(0,3).join(', ')+')');}
 assert.deepEqual(miss,[]);
 // a word inside another word is not a hit ("ads" is not in "loads"), and every pattern has its other names
 const ads=(await call('job.library',{q:'ads'})).rows.map(x=>x.id);assert.deepEqual(ads,['refine.adverts']);
 const Z={'归因':'refine.attribution','定价':'refine.price','订阅':'refine.recurring','现金流':'refine.runway','商机':'refine.pipeline','赢单率':'refine.pipeline','工单':'refine.service','响应时间':'refine.service','利润':'refine.margin','毛利率':'refine.margin','亏钱':'refine.margin','漏斗':'refine.funnel','转化率':'refine.funnel','应收账款':'refine.aging','逾期':'refine.aging','对账':'refine.reconcile','银行流水':'refine.reconcile','库存':'refine.reorder','补货':'refine.reorder','预测':'refine.forecast','流失':'refine.lifetime','留存率':'refine.cohorts','客户分层':'refine.customers','预算':'refine.variance','季节性':'refine.seasons','购物篮':'refine.pairs','去重':'refine.duplicates','缺失':'audit.completeness','广告':'refine.adverts','同比':'refine.growth','异常':'refine.anomalies','邮件':'io_out.send_rows','导入':'data.from_file'};
 const zm=[];for(const [q,want] of Object.entries(Z)){const ids=(await call('job.library',{q})).rows.map(x=>x.id);if(!ids.includes(want))zm.push(q+' → '+want);}assert.deepEqual(zm,[]);
 const lib=await at('joblib');assert.deepEqual(Object.keys(lib.PATTERNS).filter(id=>!lib.ALSO[id]),[]);
});

test('refine.satisfaction and refine.backlog: the net promoter score by channel and month; what came, was done and is open week by week',async()=>{
 await call('class.define',{reason:'answers',source:'class survey_answer {\n  @layer data\n  score: number\n  channel: text, indexed\n  given: date\n}'});
 await call('survey_answer.create',{reason:'answers',items:[10,10,9,9,8,7,6,3,0,10].map((score,i)=>({id:'a'+i,data:{score,channel:i<5?'web':'app',given:i<6?'2026-11-10':'2026-12-10'}}))});
 await call('job.install',{id:'refine.satisfaction',params:{class:'survey_answer',score:'score',by:'channel',date:'given'},every:'off'},refine);const r=await run('refine.satisfaction_survey_answer',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.deepEqual({s:r.returned.scale,n:r.returned.n,nps:r.returned.nps},{s:'nps',n:10,nps:20});const f=(await call('finding.list',{where:{about:'survey_answer'},limit:20},refine)).rows;
 assert.match(f.find(x=>x.subject==='all').says,/survey_answer: a net promoter score of 20 from 10 answers \(50% promoters, 30% detractors\), 7\.2 on average/);assert.match(f.find(x=>x.subject==='app').says,/app: a net promoter score of -40 from 5 answers/);assert.match(f.find(x=>x.subject==='2026-12').says,/2026-12: a net promoter score of -50 from 4 answers/);
 await call('class.define',{reason:'work',source:'class chore {\n  @layer data\n  came: date\n  done: date\n}'});
 await call('chore.create',{reason:'work',items:[['2026-11-30','2026-12-01'],['2026-12-01','2026-12-08'],['2026-12-02',null],['2026-12-07','2026-12-09'],['2026-12-08','2026-12-10'],['2026-12-09',null],['2026-12-13',null],['2026-12-14',null]].map(([came,done],i)=>({id:'c'+i,data:{came,...(done?{done}:{})}}))});
 await call('job.install',{id:'refine.backlog',params:{class:'chore',opened:'came',closed:'done'},every:'off'},refine);const b=await run('refine.backlog_chore',refine);assert.equal(b.error,undefined,JSON.stringify(b).slice(0,600));
 assert.deepEqual({o:b.returned.open,u:b.returned.usual_done,t:b.returned.trend,p:b.returned.periods},{o:4,u:2,t:'growing',p:3});const g=(await call('finding.list',{where:{about:'chore'},limit:20},refine)).rows;
 assert.match(g.find(x=>x.subject==='now').says,/chore: 4 open, 2 done in a usual week — 2 weeks of work at that pace; the pile is growing/);assert.match(g.find(x=>x.subject==='2026-12-07').says,/2026-12-07: 4 came, 3 done \(\+1\), 3 open at its end/);
 const J={nps:'refine.satisfaction','满意度':'refine.satisfaction','customer satisfaction':'refine.satisfaction',backlog:'refine.backlog','积压':'refine.backlog',throughput:'refine.backlog'};
 for(const [q,id] of Object.entries(J)){const l=await call('job.library',{q},refine);assert.ok((l.rows||l.patterns||l.items||[]).slice(0,3).some(x=>x.id===id),q+' → '+JSON.stringify((l.rows||l.patterns||l.items||[]).slice(0,3).map(x=>x.id)));}
});

test('refine.rate: a no-show rate kept as findings — the whole, the channels that stand clear of it, and each month',async()=>{
 await call('class.define',{reason:'bookings',source:'class visit_slot {\n  @layer data\n  outcome: text, indexed\n  channel: text, indexed\n  starts: date\n}'});
 const items=[];for(let i=0;i<200;i++)items.push({id:'w'+i,data:{outcome:i<40?'no show':i<50?'canceled':'held',channel:'web',starts:i<100?'2026-11-10':'2026-12-10'}});for(let i=0;i<50;i++)items.push({id:'a'+i,data:{outcome:i<30?'no show':'held',channel:'ads',starts:'2026-12-11'}});for(let i=0;i<4;i++)items.push({id:'p'+i,data:{outcome:i<2?'no show':'held',channel:'phone',starts:'2026-12-12'}});
 for(let i=0;i<items.length;i+=100)await call('visit_slot.create',{reason:'rows',items:items.slice(i,i+100)});
 await call('job.install',{id:'refine.rate',params:{class:'visit_slot',field:'outcome',is:'no show, canceled',by:'channel',date:'starts'},every:'off'},refine);const r=await run('refine.rate_visit_slot',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.deepEqual({n:r.returned.n,h:r.returned.hits,rate:r.returned.rate},{n:254,h:82,rate:0.3228});const f=(await call('finding.list',{where:{about:'visit_slot'},limit:20},refine)).rows;
 assert.match(f.find(x=>x.subject==='all').says,/visit_slot: 32\.3% no show or canceled \(82 of 254; surely between 2\d\.\d% and 3\d\.\d%\)/);assert.match(f.find(x=>x.subject==='ads').says,/ads: 60% no show or canceled \(30 of 50; .*\) — higher than the 32\.3% of all/);
 assert.equal(f.find(x=>x.subject==='phone'),undefined,'four rows say nothing sure');assert.match(f.find(x=>x.subject==='web').says,/lower than/);assert.match(f.find(x=>x.subject==='2026-11').says,/2026-11: 50% no show or canceled \(50 of 100/);
 for(const q of ['no-show rate','win rate','转化率','退货率']){const l=await call('job.library',{q},refine);assert.ok((l.rows||l.patterns||l.items||[]).slice(0,3).some(x=>x.id==='refine.rate'),q+' → '+JSON.stringify((l.rows||l.patterns||l.items||[]).slice(0,3).map(x=>x.id)));}
});

test('refine.headcount: a staff kept as findings — where it stands, each department, each month',async()=>{
 await call('class.define',{reason:'staff',source:'class crew_member {\n  @layer data\n  dept: text, indexed\n  joined: date\n  gone: date\n}'});
 const items=[];for(let i=0;i<10;i++)items.push({id:'o'+i,data:{dept:'Ops',joined:'2024-01-15'}});for(let i=0;i<4;i++)items.push({id:'s'+i,data:{dept:'Sales',joined:'2026-02-10'}});
 items.push({id:'x1',data:{dept:'Ops',joined:'2024-01-15',gone:'2026-03-20'}},{id:'x2',data:{dept:'Sales',joined:'2026-02-10',gone:'2026-06-05'}},{id:'x3',data:{dept:'Sales',joined:'2026-02-10',gone:'2026-09-05'}});
 await call('crew_member.create',{reason:'rows',items});
 await call('job.install',{id:'refine.headcount',params:{class:'crew_member',hired:'joined',left:'gone',by:'dept',months:3},every:'off'},refine);const r=await run('refine.headcount_crew_member',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.equal(r.returned.headcount,14);const f=(await call('finding.list',{where:{about:'crew_member'},limit:20},refine)).rows;
 assert.match(f.find(x=>x.subject==='now').says,/crew_member: 14 now; \d+ joined and \d+ left in twelve months \(a turnover of [\d.]+%\); those here have usually been [\d.]+ years/);assert.match(f.find(x=>x.subject==='Sales').says,/Sales: 4 now; .*2 left within their first year/);assert.equal(f.filter(x=>x.kind==='headcount month').length,3);
 for(const q of ['turnover','headcount','离职率','attrition']){const l=await call('job.library',{q},refine);assert.ok((l.rows||l.patterns||l.items||[]).slice(0,3).some(x=>x.id==='refine.headcount'),q+' → '+JSON.stringify((l.rows||l.patterns||l.items||[]).slice(0,3).map(x=>x.id)));}
});

test('refine.absence: time off kept as findings — where it stands, each kind, each person, each month',async()=>{
 await call('class.define',{reason:'leave',source:'class leave_spell {\n  @layer data\n  who: text, indexed\n  sort: text, indexed\n  first_day: date\n  last_day: date\n}'});
 await call('leave_spell.create',{reason:'rows',items:[{id:'a',data:{who:'Lea',sort:'Vacation',first_day:'2026-11-28',last_day:'2026-12-03'}},{id:'b',data:{who:'Sam',sort:'Sick',first_day:'2026-12-14',last_day:'2026-12-16'}},{id:'c',data:{who:'Sam',sort:'Sick',first_day:'2026-10-05',last_day:'2026-10-05'}}]});
 await call('job.install',{id:'refine.absence',params:{class:'leave_spell',start:'first_day',end:'last_day',who:'who',kind:'sort',months:2},every:'off'},refine);const r=await run('refine.absence_leave_spell',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 const f=(await call('finding.list',{where:{about:'leave_spell'},limit:30},refine)).rows;assert.match(f.find(x=>x.subject==='now').says,/leave_spell: \d+ away today; \d+ more spells begin within thirty days; \d+ days away in twelve months/);
 assert.match(f.find(x=>x.kind==='absence kind'&&x.subject==='Sick').says,/Sick: 2 days in 2 spells/);assert.match(f.find(x=>x.kind==='absence person'&&x.subject==='Lea').says,/Lea: 6 days away in 1 spells/);assert.equal(f.filter(x=>x.kind==='absence month').length,5);
 for(const q of ['absence','请假','sick days']){const l=await call('job.library',{q},refine);assert.ok((l.rows||[]).slice(0,3).some(x=>x.id==='refine.absence'),q+' → '+JSON.stringify((l.rows||[]).slice(0,3).map(x=>x.id)));}
});

test('refine.utilization: tracked time kept as findings — the whole, each person, each month',async()=>{
 await call('class.define',{reason:'time',source:'class hour_log {\n  @layer data\n  who: text, indexed\n  hours: number\n  billable: flag\n  billed: flag\n  worth: number\n  day: date\n}'});
 await call('hour_log.create',{reason:'rows',items:[['Lea',30,true,'2026-11-10',3000,true],['Lea',10,false,'2026-11-12',0,false],['Sam',10,true,'2026-11-20',800,false],['Sam',30,false,'2026-12-02',0,false]].map(([who,hours,billable,day,worth,billed],i)=>({id:'h'+i,data:{who,hours,billable,day,worth,billed}}))});
 await call('job.install',{id:'refine.utilization',params:{class:'hour_log',hours:'hours',billable:'billable',by:'who',date:'day',amount:'worth',billed:'billed'},every:'off'},refine);const r=await run('refine.utilization_hour_log',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.equal(r.returned.utilization,0.5);const f=(await call('finding.list',{where:{about:'hour_log'},limit:20},refine)).rows;
 assert.equal(f.find(x=>x.subject==='all').says,'hour_log: 80 hours, 40 of them billable (50%), worth 3800, 800 of it not yet invoiced');assert.match(f.find(x=>x.subject==='Sam').says,/Sam: 40 hours, 10 of them billable \(25%\), worth 800, 800 of it not yet invoiced — well below the rest/);assert.equal(f.filter(x=>x.kind==='utilization month').length,2);
 for(const q of ['utilization','利用率','billable hours']){const l=await call('job.library',{q},refine);assert.ok((l.rows||[]).slice(0,3).some(x=>x.id==='refine.utilization'),q+' → '+JSON.stringify((l.rows||[]).slice(0,3).map(x=>x.id)));}
});

const b_none=r=>r.fits===true||r.fits===false;
test('job.library({class}): which jobs could work on a class and with which of its fields — named only where the name tells, never guessed',async()=>{
 await call('class.define',{reason:'staff',source:'class staffer {\n  @layer data\n  name: text\n  team: text, indexed\n  since: date\n  left: date\n  salary_band: number\n}'});
 await call('class.define',{reason:'plain',source:'class plain_row {\n  @layer data\n  name: text\n  status: text, indexed\n  since: date\n  amount: number\n}'});
 const of=async cls=>Object.fromEntries((await call('job.library',{class:cls},refine)).rows.map(r=>[r.id,r]));
 const a=await of('staffer');assert.deepEqual([a['refine.headcount'].fits,a['refine.headcount'].ready,a['refine.headcount'].with],[true,true,{class:'staffer',hired:'since',left:'left',by:'team'}]);
 assert.deepEqual([a['refine.utilization'].fits,a['refine.utilization'].ready],[true,undefined]);assert.match(a['refine.utilization'].note,/Say hours \(a number\): salary_band/);assert.equal(b_none(a['refine.aging']),true);
 assert.equal(a['refine.absence'].ready,undefined);assert.match(a['refine.absence'].note,/Say start \(a date\): since, left; end \(a date\): since, left\./);
 const b=await of('plain_row');assert.equal(b['refine.headcount'].ready,undefined,'a date called since alone does not make a staff');assert.match(b['refine.headcount'].note,/found by names any class may have \(since\)/);assert.deepEqual(b['refine.headcount'].with,{class:'plain_row',hired:'since'});
 assert.equal(b['refine.pipeline'].ready,undefined);assert.equal(b['refine.reconcile'].ready,undefined);assert.match(b['refine.reconcile'].note,/Say .*other/);
 const rows=(await call('job.library',{class:'staffer'},refine)).rows;assert.ok(rows[0].ready&&rows.findIndex(r=>r.id==='refine.headcount')<rows.findIndex(r=>!r.fits));assert.match((await call('job.library',{class:'staffer'},refine)).next,/likely, not certain/);
 // a job told a list of fields is given the one its names find, as a list
 await call('class.define',{reason:'ads',source:'class ad_line {\n  @layer data\n  campaign: text, indexed\n  day: date\n  spend: number\n  clicks: number\n  impressions: number\n}'});
 {const ad=(await of('ad_line'))['refine.adverts'];assert.deepEqual([ad.ready,ad.with],[true,{class:'ad_line',by:['campaign'],spend:'spend',clicks:'clicks',impressions:'impressions'}]);
  await call('ad_line.create',{reason:'rows',items:[{id:'x1',data:{campaign:'A',day:'2026-01-01',spend:10,clicks:5,impressions:100}}]},data);await call('job.install',{id:'refine.adverts',params:ad.with,every:'off'},refine);const r=await run('refine.adverts_ad_line',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,400));}
 assert.equal((await call('job.library',{},refine)).rows[0].fits,undefined);await assert.rejects(call('job.library',{class:'no_such'},refine),/There is no class "no_such"/);
 await call('job.install',{id:'refine.headcount',params:a['refine.headcount'].with,every:'off'},refine);assert.ok((await of('staffer'))['refine.headcount'].here.includes('refine.headcount_staffer'));
});

test('refine.statement: income and expense kept as findings — the whole, each month, each kind',async()=>{
 await call('class.define',{reason:'ledger',source:'class cash_line {\n  @layer data\n  posted_at: date, indexed\n  amount: number\n  category: text, indexed\n}'});
 const L=[['2026-01-10',1000,'Sales'],['2026-01-20',-400,'Rent'],['2026-02-10',1500,'Sales'],['2026-02-20',-400,'Rent'],['2026-02-28',-300,'Ads']];
 await call('cash_line.create',{reason:'rows',items:L.map((x,i)=>({id:'l'+i,data:{posted_at:x[0],amount:x[1],category:x[2]}}))},data);
 const fit=(await call('job.library',{class:'cash_line'},refine)).rows.find(x=>x.id==='refine.statement');assert.deepEqual([fit.ready,fit.with],[true,{class:'cash_line',date:'posted_at',amount:'amount',kind:'category'}]);
 await call('job.install',{id:'refine.statement',params:fit.with,every:'off'},refine);const r=await run('refine.statement_cash_line',refine);assert.equal(r.error,undefined,JSON.stringify(r).slice(0,600));
 assert.deepEqual([r.returned.income,r.returned.expense,r.returned.net],[2500,1100,1400]);
 const f=(await call('finding.list',{where:{about:'cash_line'},limit:50},refine)).rows,says=k=>f.find(x=>x.kind===k[0]&&x.subject===k[1]).says;
 assert.equal(says(['income and expense','all']),'cash_line, 2026-01 to 2026-02: 2500 in, 1100 out, 1400 left (56% of income)');
 assert.equal(says(['statement month','2026-02']),'2026-02: 1500 in, 700 out, 800 left (53.3% of income)');
 assert.equal(says(['expense kind','Ads']),'Ads: 300 spent, 27.3% of all expense; 2026-02 against 2026-01: up 300');assert.equal(says(['expense kind','Rent']),'Rent: 800 spent, 72.7% of all expense');
 assert.equal(says(['income kind','Sales']),'Sales: 2500 earned, 100% of all income; 2026-02 against 2026-01: up 500');
});
// The whole way from what was bought to the page of who stays: the refinery works it out, the data layer keeps the
// steps as a table, and the ready-made page "retention" fits that table with nothing told.
test('who stays, period by period, is kept as a table the page "retention" fits',async()=>{
 const steps=await call('finding.list',{where:{kind:'cohort step'},limit:200},refine);assert.ok(steps.rows.length>=3,'a step for each group and period (the job ran above): '+steps.rows.length);
 const start=steps.rows.find(r=>r.detail.period===0);assert.equal(start.detail.share,1,'everyone is there at the start');
 const ins=await call('job.install',{id:'data.retention',params:{},every:'off'},data);const got=await call('job.run',{id:ins.job||'data.retention'},data);
 assert.equal(got.error,undefined,JSON.stringify(got).slice(0,600));assert.equal(got.returned.steps,steps.rows.length);
 const row=(await call('cohort_step.list',{limit:1,sort:'period'},data)).rows[0];assert.deepEqual([typeof row.cohort,row.period,row.share,row.about],['string',0,1,'purchase']);
 const lib=(await call('page.library',{class:'cohort_step'})).rows.find(r=>r.id==='retention');assert.equal(lib.fits,true,JSON.stringify(lib).slice(0,300));
});
