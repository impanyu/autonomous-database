import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The text tools on a script written without spaces (Chinese, Japanese): what they are asked in and answer in.
const {at}=scratch('refine-cjk-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});test.after(()=>db.close());
const data=layers.callerFor('data','agent:data'),t=(tool,a)=>o.callTool(db,data,tool,a);
const T='本季度北京门店销售额同比增长百分之十二，客流稳定。上海门店冷柜温度偏高，供应商下周上门检修。北京门店消防通道堵塞，已要求三日内整改。';
const docs=['北京门店销售额同比增长，客流稳定','上海门店冷柜温度偏高，供应商上门检修','北京门店销售额下降，客流减少','Sales grew in the north; the harbour cafe did well'];

test('the words a set of Chinese texts is about are words, not whole clauses',async()=>{
 const k=(await t('text.keywords',{values:docs,top:60})).keywords;assert.equal(k[0].word,'门店');const w=Object.fromEntries(k.map(x=>[x.word,x.texts]));
 assert.equal(w['门店'],3);assert.equal(w['北京'],2);assert.equal(w['销售'],2);assert.ok(k.every(x=>[...x.word].length<=8),'no clause is a word: '+k.map(x=>x.word).join(' '));
 // other scripts as before, beside them
 const e=(await t('text.keywords',{values:docs,top:40})).keywords.map(x=>x.word);assert.ok(e.includes('harbour')&&e.includes('sales')&&!e.includes('the'));
 // pairs of words: four characters
 const p=(await t('text.keywords',{values:docs,words:2,top:60})).keywords;assert.equal(p.find(x=>x.word==='北京门店').texts,2);
 assert.ok(!(await t('text.keywords',{values:['我的店在这里'],top:9})).keywords.some(x=>/[的在这]/.test(x.word)),'a pair with a particle in it is left out');
});
test('the passage that shows why a Chinese text was found: some text either side, the word marked once',async()=>{
 const s=await t('text.snippet',{text:T,query:'供应商',size:20});
 assert.match(s.snippet,/\*\*供应商\*\*/,'one mark around the word: '+s.snippet);assert.ok(!/\*\*\*\*/.test(s.snippet));assert.ok([...s.snippet.replace(/[*…]/g,'')].length>=12,'the text around it is there: '+s.snippet);
 assert.match(s.snippet,/^…/);assert.equal(s.hits,3);
 const e=await t('text.snippet',{text:'The late invoice was paid on Monday after a long wait in the queue.',query:'invoice paid',size:30});assert.match(e.snippet,/\*\*invoice\*\* was \*\*paid\*\*/,'words apart are marked apart, cut at whole words: '+e.snippet);
});
test('two Chinese texts are compared by their characters and their sentences; an English rule does not score a Chinese text',async()=>{
 const d=await t('text.diff',{before:'北京门店销售额同比增长',after:'北京门店销售额同比下降',by:'words'});assert.deepEqual([d.same,d.taken_out,d.put_in],[9,2,2]);assert.ok(d.alike>0.8);
 const s=await t('text.diff',{before:'客流稳定。销售增长。环境整洁。',after:'客流稳定。销售下降。环境整洁。',by:'sentences'});assert.deepEqual([s.same,s.taken_out,s.put_in],[2,1,1]);
 const e=await t('text.diff',{before:'The cat sat. It purred.',after:'The cat sat. It slept.',by:'sentences'});assert.deepEqual([e.same,e.taken_out,e.put_in],[1,1,1],'English as before');
 const r=await t('text.readability',{values:['本季度北京门店销售额同比增长百分之十二，客流稳定。','The cat sat on the mat. It was warm.']});
 assert.deepEqual([r.texts[0].ease,r.texts[0].level],[null,null]);assert.match(r.texts[0].note,/Not an English text/);assert.equal(typeof r.texts[1].ease,'number');assert.equal(r.ease,r.texts[1].ease,'the average is of what was scored');
});
test('tools that go by letters say so when given Chinese, rather than answer nothing',async()=>{
 const g=await t('text.terms',{texts:['北京门店销售额同比增长','上海门店冷柜温度偏高']});assert.deepEqual(g.terms,[]);assert.match(g.note,/text\.keywords/);
 assert.equal((await t('text.terms',{texts:['The Bank of England met.']})).note,undefined);
 const s=await t('text.suggest',{query:'北京 invioce',known:['invoice','inventory']});assert.equal(s.did_you_mean,'北京 invoice');assert.ok(s.words.filter(w=>/[北京]/.test(w.word)).every(w=>w.known&&!w.suggestions));assert.match(s.note,/text\.similar/);
 assert.equal((await t('text.suggest',{query:'invioce',known:['invoice']})).note,undefined);
});
test('Chinese words sort texts into kinds, widen a query, and Chinese dates and mobile numbers are picked out',async()=>{
 const l=await t('text.label',{values:['客流稳定，服务很好','冷柜故障，投诉增加','The air is clean'],kinds:{好:['稳定','很好'],坏:['故障','投诉'],air:['air']}});assert.deepEqual(l.kinds,['好','坏','air']);assert.deepEqual(l.because[1],['故障','投诉']);
 assert.deepEqual((await t('text.label',{values:['a fairground'],kinds:{air:['air']}})).kinds,['other'],'a Latin word is still a whole word');
 const s=await t('text.synonyms',{query:'冷柜 故障 late bill',synonyms:{冷柜:['冰柜','冷藏柜'],bill:['invoice']}});
 assert.deepEqual(s.terms,[{term:'冷柜',also:['冰柜','冷藏柜']},{term:'故障'},{term:'late'},{term:'bill',also:['invoice']}]);assert.equal(s.expanded,'冷柜 OR 冰柜 OR 冷藏柜 故障 late bill OR invoice');
 const e=(await t('text.extract',{values:['电话13812345678，2027年1月10日到货，另见 2026-12-01 和 555-123-4567，编号202701101234567'],what:['phone','date']})).found[0];
 assert.deepEqual(e.date,['2027年1月10日','2026-12-01']);assert.ok(e.phone.includes('13812345678')&&e.phone.some(p=>p.includes('123-4567')));assert.ok(!e.phone.some(p=>/^2027/.test(p)),'a long number is not a phone: '+e.phone);
});
test('who said a quote, when a name and a word of saying stand before it',async()=>{
 const q=(await t('text.quotes',{text:'会后，王经理说：“本月客流稳定，销售额同比增长。”李娜表示：“冷柜下周检修完毕。”\nAda Lovelace said, "The engine weaves algebraic patterns." Then came "a quote with nobody before it" and “a saying of some length” — Grace Hopper'})).quotes;
 assert.deepEqual(q.map(x=>x.who),['王经理','李娜','Ada Lovelace',null,'Grace Hopper']);
});
test('Chinese quantities, amounts and names in order',async()=>{
 const u=await t('clean.units',{values:['5公斤','3.2 千克','120厘米','2小时','500克','10 km','三斤'],to:undefined});
 assert.deepEqual(u.values.slice(0,6).map(v=>v&&[v.amount,v.unit]),[[5,'kg'],[3.2,'kg'],[120,'cm'],[2,'h'],[500,'g'],[10,'km']]);assert.equal(u.not_read,1);
 const s=(await t('calc.sort',{rows:[{n:'张伟'},{n:'李娜'},{n:'王芳'},{n:'陈静'},{n:'Adams'}],by:'n'})).rows.map(r=>r.n);assert.deepEqual(s.filter(x=>x!=='Adams'),['陈静','李娜','王芳','张伟'],'by sound: chen, li, wang, zhang');
 const m=(await t('text.extract',{values:['合同金额3.5万元，首付￥800，尾款1200元，另付 $50'],what:'money'})).found[0].money;assert.deepEqual(m,['3.5万元','￥800','1200元','$50']);
 const f=await at('formats');assert.deepEqual(['3.5万','1.2亿元','￥800','1,200元','¥1,200.50','12万人'].map(x=>f.numberOf(x)),[35000,120000000,800,1200,1200.5,null]);
});
test('Chinese dates written in characters are read, by the tools and on import',async()=>{
 const d=(await t('date.parse',{values:['二〇二五年一月八日','二零二五年十二月三十一号','2025年3月','2025年11月20日','二〇二五年十三月一日','2025年3月5号']})).dates;
 assert.deepEqual(d,['2025-01-08','2025-12-31','2025-03-01','2025-11-20',null,'2025-03-05']);
 const f=await at('formats');assert.deepEqual(['二〇二五年一月八日','二〇二四年二月二十九日','2025年3月5号','二〇二五年二月三十日','一月八日'].map(x=>f.dateOf(x)),['2025-01-08','2024-02-29','2025-03-05',null,null]);
});
test('rows with Chinese field names are worked on as any others; a worked-out field takes a Chinese name; a field no row has is said, not answered with nothing',async()=>{
 const rows=[{姓名:'张伟',城市:'北京',金额:1200},{姓名:'李娜',城市:'上海',金额:89.5},{姓名:'王芳',城市:'北京',金额:300}];
 assert.deepEqual((await t('calc.group',{rows,by:['城市'],agg:{合计:'sum:金额',人数:'count'}})).rows,[{城市:'北京',合计:1500,人数:2},{城市:'上海',合计:89.5,人数:1}]);
 const d=(await t('calc.derive',{rows,set:{含税:'金额 * 1.13',大单:'金额 > 500'}})).rows;assert.equal(d[0].含税,1356);assert.deepEqual(d.map(r=>r.大单),[1,0,0]);
 assert.deepEqual((await t('calc.sort',{rows,by:['-金额']})).rows.map(r=>r.姓名),['张伟','王芳','李娜']);
 assert.deepEqual((await t('calc.top',{rows,by:['城市'],sort:'金额',n:1})).rows.map(r=>r.姓名),['张伟','李娜']);
 assert.deepEqual((await t('calc.top',{rows,by:['城市'],sort:'-金额',n:1})).rows.map(r=>r.姓名),['张伟','李娜'],'"-field" is read as the other tools write it');
 for(const [tool,a] of [['calc.group',{by:['城巿'],agg:{n:'count'}}],['calc.sort',{by:['金额错']}],['calc.top',{by:['城市'],sort:'金额错',n:1}],['calc.dedupe',{by:['名字']}],['calc.stats',{field:'金客'}],['calc.pivot',{row:'城市',column:'月份',value:'金额'}],['calc.share',{field:'金客'}],['calc.rank',{field:'金客'}],['calc.select',{keep:['名字']}],['calc.periods',{date:'日子',value:'金额'}]])
  await assert.rejects(t(tool,{rows,...a}),/no row has a field ".*"\. The rows have: 姓名, 城市, 金额\./,tool);
 assert.deepEqual((await t('calc.group',{rows:[],by:['x'],agg:{n:'count'}})).rows,[],'no rows, nothing to check');
});
