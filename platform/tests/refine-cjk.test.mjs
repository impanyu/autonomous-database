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
