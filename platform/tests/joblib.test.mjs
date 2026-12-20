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
 // the way out does not read the refinery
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
 // the data layer's and the way out's own patterns
 await call('job.install',{id:'data.refresh',params:{class:'output_trend'}},data);const up=await run('data.refresh_output_trend',data);assert.equal(up.error,undefined,JSON.stringify(up).slice(0,500));assert.deepEqual(up.returned.ran.map(x=>x.feed),['trends']);assert.equal(up.returned.objects,1);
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
