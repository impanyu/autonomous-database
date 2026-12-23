import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';import {scratch} from './_emit.mjs';
// The source library, installed into a platform with nothing else: what it offers, that every source has both its
// specification and its code, that it reaches nothing but the platform and its own files, and that a platform can
// bring every one of its sources in.
const {at}=scratch('library-test');
const lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const all=lib.sourceLibrary();app.install({sources:all});
const db=await openDb({memory:true});test.after(()=>db.close());
const ina=layers.callerFor('io_in','user:ina'),dana=layers.callerFor('data','user:dana');const call=(c,t,a)=>o.callTool(db,c,t,a);

test('every specification has its code and every code its specification',()=>{
 assert.deepEqual(lib.unmatched(),{specs:[],providers:[]});assert.ok(Object.keys(all).length>300,'the library holds '+Object.keys(all).length+' sources');
});
test('the library reaches only its own files, the platform, and what it names as needed',()=>{
 const root=new URL('../',import.meta.url);const files=[...readdirSync(root).filter(f=>f.endsWith('.ts')),...readdirSync(new URL('specs/',root)).map(f=>'specs/'+f),...readdirSync(new URL('providers/',root)).map(f=>'providers/'+f)];
 const ALLOWED=/^(\.\.?\/|node:|zod$|exceljs$|jszip$|yauzl$|fs\/promises$|fs$|zlib$|readline$|stream$|path$|os$|crypto$)/;const bad=[];
 for(const f of files){const src=readFileSync(new URL(f,root),'utf8');
  for(const m of src.matchAll(/(?:^|[;\n])\s*(?:import|export)\s[^'"\n;]*?from\s*['"]([^'"]+)['"]|(?<![.\w])import\(\s*['"]([^'"]+)['"]\s*\)/g)){const spec=m[1]||m[2];
   if(!ALLOWED.test(spec))bad.push(f+' → '+spec);
   else if(spec.startsWith('..')&&f.split('/').length===1&&!spec.startsWith('../platform/'))bad.push(f+' → '+spec);
   else if(spec.startsWith('../..'))bad.push(f+' → '+spec);}
  // no request of its own: the code is handed its Http (the file helper falls back to its own only outside a platform)
  if(f!=='dump.ts'&&f!=='door.ts'&&/(?<![.\w])fetch\(/.test(src))bad.push(f+' calls fetch itself');}
 assert.deepEqual(bad,[]);
});
test('a platform lists what the library offers and brings its sources in; each says its licence, operations and check',async()=>{
 const offered=await call(dana,'source.library',{limit:2000});assert.equal(offered.total,Object.keys(all).length);assert.ok(offered.rows.every(r=>r.installed===false));
 const found=await call(dana,'source.library',{q:'world bank'});assert.ok(found.rows.some(r=>r.id==='worldbank'),JSON.stringify(found.rows.map(r=>r.id)));
 const r=await call(ina,'source.install',{all:true});assert.deepEqual(r,{created:Object.keys(all).length,updated:0,same:0});
 assert.deepEqual(await call(ina,'source.install',{ids:['worldbank','deezer']}),{created:0,updated:0,same:2});
 const s=await call(dana,'source.get',{id:'deezer'});assert.equal(s.publisher,'Deezer S.A.');assert.equal(s.status,'on');assert.ok(s.licence);assert.equal(s.operations.chart.native,true);
 assert.deepEqual(s.operations.chart.params.find(p=>p.name==='of').values,['tracks','albums','artists','podcasts']);assert.equal(s.check.operation,'chart');
 // parameters are held to the description before any code runs
 await assert.rejects(()=>call(dana,'source.ask',{id:'deezer',operation:'chart',params:{of:'films'}}),/"of" is one of tracks, albums, artists, podcasts/);
 await assert.rejects(()=>call(dana,'source.ask',{id:'deezer',operation:'chart'}),/needs "of"/);
 // found by words like any object
 assert.ok((await call(dana,'source.list',{q:'radio stations'})).rows.some(x=>x.id==='radio_browser'));
});

test('a library operation read in turns: a feed takes the whole list, a script as many as it wants, and one who names the turn gets that turn',async()=>{
 // the UK recalls source with a stand-in for its code: 4,500 notices, given as its search gives them (count and skip)
 const real=all.uk_product_safety,asked=[];const rows=Array.from({length:4500},(_,i)=>({product:'P'+i,type:'Product recall',date:'2026-01-01',url:'https://www.gov.uk/n/'+i}));
 app.install({sources:{...all,uk_product_safety:{...real,run:async(op,a)=>{asked.push({op,skip:a.skip,count:a.count});const from=a.skip||0;return {source:'stand-in',total:rows.length,rows:rows.slice(from,from+(a.count||50))};}}}});
 try{await call(ina,'source.install',{ids:['uk_product_safety']});
  assert.deepEqual((await call(ina,'source.get',{id:'uk_product_safety'})).operations.search.pages,{param:'skip',size:'count',by:2000});
  await call(dana,'class.define',{reason:'notices',source:'class uk_notice {\n  @layer data\n  product: text\n  url: text\n}'});
  await call(dana,'feed.create',{id:'uk-notices',data:{class:'uk_notice',source:'uk_product_safety',operation:'search',key:'url'},reason:'all of them'});
  const run=await call(dana,'feed.run',{id:'uk-notices'});assert.deepEqual([run.ok,run.created],[true,4500],JSON.stringify(run).slice(0,400));assert.deepEqual(asked.map(x=>[x.skip,x.count]),[[0,2000],[2000,2000],[4000,2000]]);
  asked.length=0;assert.equal((await call(ina,'source.ask',{id:'uk_product_safety',operation:'search',limit:500})).rows.length,500);assert.equal(asked.length,1);
  asked.length=0;const one=await call(ina,'source.ask',{id:'uk_product_safety',operation:'search',params:{skip:4400,count:500},limit:500});assert.deepEqual([one.rows.length,one.rows[0].product,asked.length],[100,'P4400',1]);
 }finally{app.install({sources:all});}
});

test('a portal that writes in several languages: the title is the English one, else the first that says something',async()=>{
 const {scratch}=await import('./_emit.mjs');const {at}=scratch('library-test');const all=(await at('sources/index')).sourceLibrary();
 const json=async()=>({result:{count:1,results:[{name:'zaehldaten',title:{de:'Verkehrszähldaten',en:'',fr:'',it:''},notes:{de:'Die Messergebnisse',en:''},organization:{title:{de:'Stadt Zürich',en:'City of Zurich'}},resources:[{id:'r1',name:{de:'Daten',en:''},format:'CSV',url:'https://example.org/a.csv'}]}]}});
 const no=async()=>{throw new Error('not asked');};const r=await all['portal:ckan.opendata.swiss'].run('search',{},{settings:{},env:()=>undefined,http:{json,post:no,raw:no,text:no,download:no}});
 const d=r.rows[0];assert.equal(d.title,'Verkehrszähldaten');assert.equal(d.organization,'City of Zurich');assert.equal(d.notes,'Die Messergebnisse');assert.equal(d.resources[0].name,'Daten');
});

// A source is found by what people look for, not only by its name: the trade's words and everyday ones, in English and
// Chinese. The one wanted is among the first eight.
test('the source library is found by the words people look for a source by',async()=>{
 const W={"gdp":"worldbank","population":"worldbank","inflation":"worldbank","unemployment":"bls","weather":"openmeteo","exchange rates":"sdmx","stock":"nasdaq_symbols","earthquake":"usgs_earthquakes","air quality":"epa_air","clinical trials":"clinicaltrials","company filings":"sec","10-k":"sec","bitcoin":"coingecko","crypto":"coingecko","geocoding":"openstreetmap","postcode":"geonames","movies":"imdb","nutrition":"openfoodfacts","real estate":"zillow","house prices":"zillow","flights":"dot_aviation","shipping":"imf_portwatch","tariff":"comtrade","imports":"comtrade","exports":"comtrade","holidays":"nager_date","papers":"arxiv","news":"hackernews","wikipedia":"wikipedia","google sheets":"google_drive","spreadsheet":"airtable","accounting":"quickbooks","invoices":"stripe","payments":"stripe","orders":"shopify","ecommerce":"shopify","crm":"hubspot","tickets":"zendesk","sprints":"jira","team chat":"slack","channels":"slack","团队聊天":"slack","opportunities":"salesforce","sales pipeline":"salesforce","商机":"salesforce","bugs":"jira","project management":"jira","项目管理":"jira","customer support":"zendesk","客服":"zendesk","newsletter":"mailchimp","facebook ads":"meta_ads","seo":"search_console","web analytics":"google_analytics","sql":"postgres","commodity prices":"pink_sheet","oil":"pink_sheet","gold":"pink_sheet","interest rates":"treasury_yields","cost of living":"numbeo","crime":"police_uk","recalls":"cpsc","vulnerabilities":"nvd","games":"steam","books":"openlibrary","music":"musicbrainz","jobs":"bls","wages":"bls","electricity":"ember","drugs":"openfda","hospitals":"cms","elections":"openfec","国内生产总值":"worldbank","天气":"openmeteo","汇率":"sdmx","订单":"shopify","发票":"quickbooks","广告":"google_ads","房价":"zillow","比特币":"coingecko","地震":"usgs_earthquakes","财报":"sec","进出口":"comtrade","数据库":"postgres","邮件营销":"mailchimp","节假日":"nager_date","论文":"arxiv"};
 const miss=[];for(const [q,want] of Object.entries(W)){const r=await call(dana,'source.library',{q,limit:8});if(!r.rows.some(x=>x.id===want))miss.push(q+' → '+want+' (got '+r.rows.slice(0,4).map(x=>x.id).join(', ')+')');}
 assert.deepEqual(miss,[]);
 // a short word inside a longer name is not a hit, and what is found by its name comes first
 assert.equal((await call(dana,'source.library',{q:'ebay'})).total,0);assert.deepEqual((await call(dana,'source.library',{q:'ads',limit:4})).rows.map(x=>x.id).sort(),['google_ads','linkedin_ads','meta_ads','tiktok_ads']);
 const src=await at('platform/sources');assert.deepEqual(Object.keys(src.KNOWN_AS).filter(id=>!all[id]),[]);
});
