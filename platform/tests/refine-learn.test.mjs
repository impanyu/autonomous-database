import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The refinery's tools that learn from rows (refine-learn.ts).
const {at}=scratch('refine-learn-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});test.after(()=>db.close());
const data=layers.callerFor('refine','agent:refine'),t=(tool,a)=>o.callTool(db,data,tool,a);
let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};

test('a rule learned from rows whose answer is known sorts and estimates the rows where it is not, and says how far to trust it',async()=>{
 // ripe when sugar is high and the fruit is not green; the colour is a kind, the sugar a number, the noise tells nothing
 const rows=[];for(let i=0;i<300;i++){const sugar=Math.round(rnd()*200)/10,colour=['green','yellow','red'][Math.floor(rnd()*3)],noise=Math.round(rnd()*100);rows.push({id:i,sugar,colour,noise,ripe:i<260?(sugar>10&&colour!=='green'?'yes':'no'):null});}
 const r=await t('calc.learn',{rows,target:'ripe',features:['sugar','colour','noise']});
 assert.equal(r.learned_from,260);assert.equal(r.target_is,'a kind');assert.equal(r.estimated,40);assert.ok(r.check.right>0.93,'right '+r.check.right);assert.ok(r.check.right>r.check.by_guessing+0.15);
 assert.deepEqual(r.matters.slice(0,2).map(m=>m.field).sort(),['colour','sugar']);assert.ok(r.matters.find(m=>m.field==='noise').share<0.1);
 const wrong=r.rows.filter(x=>x.ripe_estimated!==(x.sugar>10&&x.colour!=='green'?'yes':'no')).length;assert.ok(wrong<=3,'wrong '+wrong);assert.ok(r.rows.every(x=>x.ripe===null&&x.ripe_estimated_sure>0.5));
 assert.ok(r.rule.some(l=>/sugar ≤/.test(l)));
 const k=await t('calc.learn',{rows,target:'ripe',features:['sugar','colour'],method:'neighbours',as:'guess'});assert.ok(k.check.right>0.9);assert.equal(k.matters,undefined);assert.ok('guess' in k.rows[0]);
 // a number: the price steps up with size; and a target that the features say nothing about learns nothing — and says so
 const homes=[];for(let i=0;i<240;i++){const size=40+Math.round(rnd()*160),old=Math.round(rnd()*80);homes.push({size,old,price:i<200?size*3+(size>120?200:0)+Math.round(rnd()*20):null,coin:rnd()<.5?'h':'t'});}
 const p=await t('calc.learn',{rows:homes,target:'price',features:['size','old']});assert.equal(p.target_is,'a number');assert.ok(p.check.explains>0.9,'explains '+p.check.explains);assert.ok(p.check.typical_miss<p.check.spread_of_target/3);assert.equal(p.matters[0].field,'size');
 assert.ok(p.rows.every(x=>Math.abs(x.price_estimated-(x.size*3+(x.size>120?200:0)+10))<90));
 const c=await t('calc.learn',{rows:homes,target:'coin',features:['size','old']});assert.ok(c.check.right<c.check.by_guessing+0.1);
 await assert.rejects(()=>t('calc.learn',{rows:rows.slice(0,10),target:'ripe',features:['sugar']}),/20 at least/);await assert.rejects(()=>t('calc.learn',{rows,target:'ripe',features:['ripe']}),/not one of the features/);
});
test('many numbers brought down to two; what goes together; a series taken apart; the language of a text',async()=>{
 // three measures that are one thing seen three ways, and one that is its own
 const rows=[];for(let i=0;i<200;i++){const s=rnd()*10,o2=rnd()*10;rows.push({id:i,height:s*2+rnd()*.2,weight:s*5+rnd()*.5,reach:s*1.9+rnd()*.2,age:o2});}
 const r=await t('calc.reduce',{rows,fields:['height','weight','reach','age']});assert.equal(r.n,200);assert.ok(r.parts[0].keeps>0.7&&r.parts[0].keeps<0.8);assert.ok(r.keeps>0.99);
 assert.ok(!r.parts[0].made_of.slice(0,3).some(m=>m.field==='age'));assert.equal(r.parts[1].made_of[0].field,'age');assert.ok('c1' in r.rows[0]&&'c2' in r.rows[0]);
 await assert.rejects(()=>t('calc.reduce',{rows:rows.map(x=>({...x,flat:1})),fields:['height','weight','flat']}),/same flat/);
 // bread and butter go together; milk is in every other basket whatever else is
 const lines=[];for(let b=0;b<100;b++){if(b%2===0){lines.push({basket:b,item:'bread'},{basket:b,item:'butter'});}if(b%2===1&&b%10===1)lines.push({basket:b,item:'bread'});if(b%4<2)lines.push({basket:b,item:'milk'});lines.push({basket:b,item:'bag'});}
 const g=await t('calc.rules',{rows:lines,group:'basket',item:'item'});assert.equal(g.groups,100);const bb=g.rows.find(x=>x.has==='butter'&&x.also==='bread');assert.equal(bb.together,50);assert.equal(bb.confidence,1);assert.ok(bb.lift>1.5);
 assert.ok(!g.rows.some(x=>x.has==='bag'||x.also==='bag'));       // what is in every basket goes with nothing in particular
 // a rising line with a yearly wave
 const wave=[30,10,-5,-20,-25,-10,0,15,25,10,-10,-20],series=[];for(let i=0;i<48;i++)series.push({month:(2021+Math.floor(i/12))+'-'+String(i%12+1).padStart(2,'0'),sold:100+i*2+wave[i%12]});
 const s=await t('calc.seasons',{rows:series,date:'month',value:'sold'});assert.equal(s.period,12);assert.ok(s.strength>0.98);assert.equal(s.season[0].step,'01');assert.ok(Math.abs(s.season[0].adds-30)<1.5);assert.ok(Math.abs(s.season[4].adds+25)<1.5);
 assert.equal(s.rows[0].trend,null);assert.ok(Math.abs(s.rows[20].trend-(100+20*2))<1.5);assert.ok(Math.abs(s.rows[20].rest)<1.5);
 await assert.rejects(()=>t('calc.seasons',{rows:series.slice(0,14),date:'month',value:'sold'}),/Two rounds/);
 const l=await t('text.language',{texts:['The weather is nice and we are going to the market.','今天天气很好，我们去市场买东西。','El tiempo es bueno y vamos al mercado con los niños.','Das Wetter ist schön und wir gehen auf den Markt.','今日はいい天気ですね。','Сегодня хорошая погода.','42','Le temps est beau et nous allons au marché avec les enfants.']});
 assert.deepEqual(l.languages.map(x=>x.language),['en','zh','es','de','ja','ru',null,'fr']);
 const lr=await t('text.language',{rows:[{id:1,note:'This is the first of the notes.'},{id:2,note:'这是第二条记录。'}],field:'note'});assert.deepEqual(lr.rows.map(x=>x.language),['en','zh']);assert.deepEqual(lr.counts.length,2);
});
