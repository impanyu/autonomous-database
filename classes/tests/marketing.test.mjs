import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from '../../sources/tests/_emit.mjs';
// The whole way from a connected advertising account and search property to what a marketer asks of them: the real
// code of Meta Ads and Search Console and the real classes ad_result and search_query with their feeds, then the job
// and pages made ready for them. Only the door out is a stand-in that answers as the publishers document. All made up.
process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
const {at}=scratch('class-marketing-test',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const real=lib.sourceLibrary(),packs=cls.classLibrary();
const insight=(i,day,spend,clicks,buys,worth)=>({account_id:'1234567890',account_name:'Shop Ltd',account_currency:'USD',campaign_id:'2380000'+i,campaign_name:'Campaign '+i,spend:String(spend),impressions:String(clicks*50),clicks:String(clicks),inline_link_clicks:String(clicks),reach:'1000',
 actions:[{action_type:'omni_purchase',value:String(buys)}],action_values:[{action_type:'omni_purchase',value:String(worth)}],date_start:day,date_stop:day});
const seen=(day,query,page,clicks,impressions,position)=>({keys:[day,query,page],clicks,impressions,ctr:clicks/impressions,position});
const asked=[];const door={
 json:async url=>{asked.push(url);if(/graph\.facebook\.com\/v[0-9.]+\/act_1234567890\/insights/.test(url))return {data:[insight(1,'2026-12-01',100,200,10,500),insight(1,'2026-12-02',100,300,10,700),insight(2,'2026-12-01',300,150,3,120)],paging:{cursors:{after:'c1'}}};
  if(/googleapis\.com\/webmasters\/v3\/sites$/.test(url))return {siteEntry:[{siteUrl:'sc-domain:shop.example',permissionLevel:'siteOwner'}]};throw new Error('the stand-in has no answer for '+url);},
 post:async(url,body)=>{asked.push(url);if(!/webmasters\/v3\/sites\/sc-domain%3Ashop\.example\/searchAnalytics\/query$/.test(url))throw new Error('the stand-in has no answer for '+url);
  return {rows:body.startRow?[]:[seen('2026-12-01','blue widgets','https://shop.example/widgets',12,300,3.5),seen('2026-12-01','red widgets','https://shop.example/widgets?c=red',1,50,9.25),seen('2026-12-02','blue widgets','https://shop.example/widgets',20,400,3)]};}};
const need=[...packs.ad_result.needs,...packs.search_query.needs];
const stood=Object.fromEntries(need.map(id=>[id,{describe:real[id].describe,run:(op,params,exits)=>real[id].run(op,params,{...exits,http:{...exits.http,...door}})}]));
app.install({sources:stood,packs:{ad_result:packs.ad_result,search_query:packs.search_query}});
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana'),refine=layers.callerFor('refine','user:admin'),out=layers.callerFor('io_out','user:admin');const call=(c,t,a)=>o.callTool(db,c,t,a);
const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'},bob={writes:[],sees:['io_out'],by:'user:bob',user:'bob'};

test('a connected advertising account and search property fill their user\'s advert results and search queries',async()=>{
 await call(boss,'class.install',{ids:['ad_result','search_query']});
 const m=await call(amy,'connection.connect',{source:'meta_ads',secret:'EAA-made-up-token-1234567890',settings:{account:'act_1234567890'}});assert.deepEqual(m.feeds,['ad-result-meta-ads.amy']);
 const g=await call(amy,'connection.connect',{source:'search_console',secret:'ya29.made-up-token-1234567890',settings:{site:'shop.example'}});assert.deepEqual(g.feeds,['search-query-search-console.amy']);
 const due=await call(dana,'feed.due',{limit:50});assert.deepEqual(due.ran.filter(x=>x.error),[]);
 const of=async kind=>(await db.query('select id, readers, data from objects where kind=$1 order by id',[kind])).rows;
 const ads=await of('ad_result');assert.equal(ads.length,3);assert.deepEqual(ads[0].readers,['amy']);const a=ads.find(r=>r.id.endsWith('23800001-2026-12-02')).data;
 assert.deepEqual({ch:a.channel,ac:a.account,c:a.campaign,d:String(a.day).slice(0,10),s:a.spend,i:a.impressions,k:a.clicks,v:a.conversions,r:a.revenue,cur:a.currency},{ch:'Meta Ads',ac:'Shop Ltd',c:'Campaign 1',d:'2026-12-02',s:100,i:15000,k:300,v:10,r:700,cur:'USD'});
 const sq=await of('search_query');assert.equal(sq.length,3);const q=sq.find(r=>r.data.query==='red widgets').data;assert.deepEqual({s:q.site,d:String(q.day).slice(0,10),p:q.page,c:q.clicks,i:q.impressions,ctr:q.ctr,pos:q.position},{s:'sc-domain:shop.example',d:'2026-12-01',p:'https://shop.example/widgets?c=red',c:1,i:50,ctr:0.02,pos:9.25});
 assert.ok(asked.every(u=>!u.includes('made-up-token')),'no token is in an address');
});

test('the adverts job and the pages made ready work on those classes as they are',async()=>{
 await call(refine,'job.install',{id:'refine.adverts',params:{class:'ad_result',by:['campaign'],spend:'spend',clicks:'clicks',impressions:'impressions',conversions:'conversions',revenue:'revenue'},every:'off'});
 const r=await call(refine,'job.run',{id:'refine.adverts_ad_result'});assert.equal(r.error,undefined,JSON.stringify(r).slice(0,500));assert.deepEqual({g:r.returned.groups,s:r.returned.spend},{g:2,s:500});
 const f=(await call(refine,'finding.list',{where:{about:'ad_result'},limit:20})).rows;const says=f.map(x=>x.says).join('\n');assert.match(says,/Campaign 1/);assert.match(says,/Campaign 2/);
 const top=await call(out,'page.install',{id:'top',params:{class:'search_query',value:'clicks'},audience:'members'});const shown=await call(amy,'page.show',{id:top.made[0].id});assert.ok(shown.blocks.length>=2);assert.match(JSON.stringify(shown.blocks[0].rows[0]),/blue widgets/);
 const mo=await call(out,'page.install',{id:'trend',params:{class:'ad_result',date:'day',value:'spend'},audience:'members'});const tr=await call(amy,'page.show',{id:mo.made[0].id});assert.deepEqual(tr.blocks[0].rows.map(x=>[String(x.day).slice(0,10),x.spend]),[['2026-12-01',400],['2026-12-02',100]]);
 const his=await call(bob,'page.show',{id:mo.made[0].id});assert.deepEqual(his.blocks[0].rows,[]);assert.doesNotMatch(JSON.stringify((await call(bob,'page.show',{id:top.made[0].id})).blocks),/widgets/);
});
