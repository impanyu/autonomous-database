import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Advertising, web analytics and accounting, asked per user: Google Analytics, Google Search Console, Google Ads,
// Meta Ads, QuickBooks Online, Xero. No account is ever asked here: each operation runs against a stand-in for what
// the platform hands a source's code (the token of a connection under env, its settings, and a door whose answers are
// shaped like the publishers' documented ones, second page included). All keys and ids below are made up.
const {at}=scratch('marketing-accounting-test');
const lib=await at('sources/index'),{LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');
const all=lib.sourceLibrary();
const run=(id,operation,params,exits)=>all[id].run(operation,params,exits);
const exitsOf=({key,keyName,settings={},json,post})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{
  json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},
  post:async(url,body,o)=>{calls.push({how:'post',url,body,o});return (post||no('post'))(url,body,o,calls.length);},
  raw:no('raw'),text:no('text'),download:no('download')}};};
const refusal=(status,host,detail)=>Object.assign(new Error('The source answered '+status),{status,host,detail});
const q=url=>new URL(url).searchParams;
const GOOGLE=['https://accounts.google.com/o/oauth2/v2/auth','https://oauth2.googleapis.com/token'];

test('the six are described as asked per user: how each is connected, with which permissions, and what a user says of their account',()=>{
 const want={
  google_analytics:['GOOGLE_ANALYTICS_ACCESS_TOKEN','https://analyticsdata.googleapis.com',['property?'],['properties','report'],[...GOOGLE,['https://www.googleapis.com/auth/analytics.readonly'],'GOOGLE_DRIVE_CLIENT_ID','GOOGLE_DRIVE_CLIENT_SECRET']],
  search_console:['SEARCH_CONSOLE_ACCESS_TOKEN','https://www.googleapis.com',['site?'],['performance','sites'],[...GOOGLE,['https://www.googleapis.com/auth/webmasters.readonly'],'GOOGLE_DRIVE_CLIENT_ID','GOOGLE_DRIVE_CLIENT_SECRET']],
  google_ads:['GOOGLE_ADS_ACCESS_TOKEN','https://googleads.googleapis.com',['customer?','login_customer?'],['ad_groups','campaigns','customers'],[...GOOGLE,['https://www.googleapis.com/auth/adwords'],'GOOGLE_DRIVE_CLIENT_ID','GOOGLE_DRIVE_CLIENT_SECRET']],
  meta_ads:['META_ADS_ACCESS_TOKEN','https://graph.facebook.com',['account?'],['accounts','insights'],null],
  quickbooks:['QUICKBOOKS_ACCESS_TOKEN','https://quickbooks.api.intuit.com',['realm'],['bills','customers','invoices','items','payments','profit_and_loss'],['https://appcenter.intuit.com/connect/oauth2','https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer',['com.intuit.quickbooks.accounting'],'QUICKBOOKS_CLIENT_ID','QUICKBOOKS_CLIENT_SECRET']],
  xero:['XERO_ACCESS_TOKEN','https://api.xero.com',['tenant?'],['bank_transactions','contacts','invoices','organisations','payments','profit_and_loss'],['https://login.xero.com/identity/connect/authorize','https://identity.xero.com/connect/token',['offline_access','accounting.invoices.read','accounting.payments.read','accounting.banktransactions.read','accounting.contacts.read','accounting.reports.profitandloss.read'],'XERO_CLIENT_ID',undefined]]};
 const FORBIDDEN=/^(PLATFORM_|PG|POSTGRES|DATABASE_|DB_|NODE_|NPM_|AWS_|GOOGLE_APPLICATION|SSH_|GIT_)/;
 for(const [id,[key,base,settings,operations,signIn]] of Object.entries(want)){const d=all[id].describe;
  assert.equal(d.per_user,true,id);assert.equal(d.key_name,key);assert.equal(d.base,base);assert.deepEqual(d.account_settings,settings,id);assert.equal(d.status,'on');assert.ok(d.licence&&d.terms&&d.note,id+' says its terms');
  assert.deepEqual(Object.keys(d.operations).sort(),operations,id);
  assert.ok(Object.values(d.operations).every(o=>o.native===true&&o.returns.fields.length&&o.examples.length));assert.ok(d.operations[d.check.operation]);
  assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id===id)),[]);
  if(!signIn){assert.equal(d.sign_in,undefined,id+' is connected with a pasted key');continue;}
  assert.deepEqual([d.sign_in.authorize,d.sign_in.token,d.sign_in.scopes,d.sign_in.client_id,d.sign_in.client_secret],signIn,id);
  for(const name of [key,d.sign_in.client_id,d.sign_in.client_secret].filter(Boolean))assert.ok(/^[A-Z][A-Z0-9_]+$/.test(name)&&!FORBIDDEN.test(name),name+' is a name a platform accepts for a key');
  assert.match(d.note,/<PLATFORM_URL>\/connect\/back/,id+' says where the publisher sends the user back');}
 assert.match(all.google_ads.describe.note,/GOOGLE MUST APPROVE/);assert.match(all.google_ads.describe.note,/No developer token is used/);
 assert.match(all.quickbooks.describe.note,/INTUIT MUST APPROVE/);
 assert.equal(all.xero.paces['*'],1100);                       // sixty requests a minute for an organisation
});

// ── Google Analytics: GET …/v1beta/accountSummaries; POST …/v1beta/properties/<id>:runReport ──
const gaExits=(o={})=>exitsOf({key:'ya29.fake',keyName:'GOOGLE_ANALYTICS_ACCESS_TOKEN',...o});
const summaries=(n=1)=>({accountSummaries:[{name:'accountSummaries/1000',account:'accounts/1000',displayName:'Shop Ltd',propertySummaries:Array.from({length:n},(_,i)=>({property:'properties/'+(2000+i),displayName:'Site '+i,propertyType:'PROPERTY_TYPE_ORDINARY',parent:'accounts/1000'}))}]});
const gaReport=(dims,rows,rowCount)=>({dimensionHeaders:dims.map(name=>({name})),metricHeaders:['sessions','totalUsers','newUsers','engagedSessions','screenPageViews','keyEvents','totalRevenue'].map(name=>({name,type:name==='totalRevenue'?'TYPE_CURRENCY':'TYPE_INTEGER'})),
 rows:rows.map(([d,m])=>({dimensionValues:d.map(value=>({value})),metricValues:m.map(value=>({value}))})),rowCount:rowCount??rows.length,metadata:{currencyCode:'EUR',timeZone:'Europe/Paris'},kind:'analyticsData#runReport'});
test('google analytics: properties are listed by page token; a report is a POST read with the token as Bearer, rows by offset up to rowCount',async()=>{
 let x=gaExits({json:async url=>q(url).get('pageToken')?{accountSummaries:[{account:'accounts/1001',displayName:'Other',propertySummaries:[{property:'properties/3000',displayName:'App',propertyType:'PROPERTY_TYPE_ORDINARY',parent:'accounts/1001'}]}]}:{...summaries(2),nextPageToken:'p2'}});
 let r=await run('google_analytics','properties',{},x);
 assert.deepEqual(r.rows.map(p=>[p.id,p.name,p.account_id,p.account]),[['2000','Site 0','1000','Shop Ltd'],['2001','Site 1','1000','Shop Ltd'],['3000','App','1001','Other']]);
 assert.equal(new URL(x.calls[0].url).origin+new URL(x.calls[0].url).pathname,'https://analyticsadmin.googleapis.com/v1beta/accountSummaries');assert.equal(q(x.calls[0].url).get('pageSize'),'200');assert.equal(q(x.calls[1].url).get('pageToken'),'p2');
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer ya29.fake'&&c.o.noCache===true));

 x=gaExits({settings:{property:'2000'},post:async(url,body)=>body.offset==='0'?gaReport(['date','sessionDefaultChannelGroup'],[[['20261201','Organic Search'],['120','100','40','90','300','7','512.5']],[['20261201','Direct'],['30','28','5','20','61','0','0']]],3):gaReport(['date','sessionDefaultChannelGroup'],[[['20261130','Paid Search'],['10','9','9','4','12','1','20']]],3)});
 r=await run('google_analytics','report',{from:'2026-11-30',to:'2026-12-01',count:3},x);
 assert.equal(x.calls.length,2,'the connection\'s own property is asked without looking any up');assert.ok(x.calls.every(c=>c.how==='post'&&c.url==='https://analyticsdata.googleapis.com/v1beta/properties/2000:runReport'&&c.o.headers.Authorization==='Bearer ya29.fake'));
 const b=x.calls[0].body;assert.deepEqual(b.dateRanges,[{startDate:'2026-11-30',endDate:'2026-12-01'}]);assert.deepEqual(b.dimensions,[{name:'date'},{name:'sessionDefaultChannelGroup'}]);
 assert.deepEqual(b.metrics.map(m=>m.name),['sessions','totalUsers','newUsers','engagedSessions','screenPageViews','keyEvents','totalRevenue']);assert.equal(x.calls[1].body.offset,'2');
 assert.deepEqual(r.rows[0],{id:'2000|channel|2026-12-01|Organic Search',property:'2000',date:'2026-12-01',channel:'Organic Search',source:null,medium:null,landing_page:null,country:null,sessions:120,users:100,new_users:40,engaged_sessions:90,views:300,key_events:7,revenue:512.5,currency:'EUR'});
 assert.deepEqual(r.rows.map(w=>w.date),['2026-12-01','2026-12-01','2026-11-30']);

 x=gaExits({json:async()=>summaries(1),post:async()=>gaReport(['sessionSource','sessionMedium'],[[['google','organic'],['5','5','1','3','9','0','0']]])});
 r=await run('google_analytics','report',{by:'source_medium',daily:false},x);
 assert.equal(x.calls[0].how,'json','with no property said, the only one the account reaches is found');assert.ok(x.calls[1].url.endsWith('/properties/2000:runReport'));
 assert.deepEqual(x.calls[1].body.dateRanges,[{startDate:'28daysAgo',endDate:'yesterday'}]);assert.deepEqual(x.calls[1].body.dimensions,[{name:'sessionSource'},{name:'sessionMedium'}]);
 assert.deepEqual([r.rows[0].id,r.rows[0].date,r.rows[0].source,r.rows[0].medium],['2000|source_medium|all|google|organic',null,'google','organic']);
 x=gaExits({settings:{property:'2000'},post:async()=>gaReport(['date','landingPagePlusQueryString'],[[['20261201','/'+'a'.repeat(300)],['1','1','1','1','1','0','0']]])});
 r=await run('google_analytics','report',{by:'landing_page'},x);assert.match(r.rows[0].id,/^2000\|landing_page\|2026-12-01\|[0-9a-f]{20}$/,'a long name is a hash, not a cut');
 assert.deepEqual((await run('google_analytics','report',{},gaExits({settings:{property:'2000'},post:async()=>({kind:'analyticsData#runReport'})}))).rows,[],'an empty report has no rows at all');
});
test('google analytics: no sign-in, several properties, a refused token and a used-up quota each say so, and never show the token',async()=>{
 await assert.rejects(()=>run('google_analytics','report',{},exitsOf({keyName:'GOOGLE_ANALYTICS_ACCESS_TOKEN'})),/through a connection \(connection\.begin\(\{source: "google_analytics"/);
 await assert.rejects(()=>run('google_analytics','report',{},gaExits({json:async()=>summaries(2)})),/reaches 2 properties: say which .*2000 \(Site 0\), 2001 \(Site 1\)/);
 await assert.rejects(()=>run('google_analytics','report',{},gaExits({json:async()=>({})})),/reaches no Google Analytics property/);
 await assert.rejects(()=>run('google_analytics','report',{property:'2000'},gaExits({post:async()=>{throw refusal(401,'analyticsdata.googleapis.com','UNAUTHENTICATED');}})),e=>/signs in again/.test(e.message)&&!e.message.includes('ya29'));
 await assert.rejects(()=>run('google_analytics','report',{property:'2000'},gaExits({post:async()=>{throw refusal(403,'analyticsdata.googleapis.com','PERMISSION_DENIED');}})),/may not read the property 2000 \(HTTP 403\)/);
 await assert.rejects(()=>run('google_analytics','report',{property:'2000'},gaExits({post:async()=>{throw refusal(429,'analyticsdata.googleapis.com','RESOURCE_EXHAUSTED');}})),/quota of tokens is used up/);
 await assert.rejects(()=>run('google_analytics','report',{property:'2000',by:'city'},gaExits()),/by/);
 await assert.rejects(()=>run('google_analytics','report',{property:'2000',from:'2026-12-02',to:'2026-12-01'},gaExits()),/from is not after to/);
});

// ── Search Console: GET …/webmasters/v3/sites; POST …/sites/<site>/searchAnalytics/query ──
const scExits=(o={})=>exitsOf({key:'ya29.fake',keyName:'SEARCH_CONSOLE_ACCESS_TOKEN',...o});
const sites=(...urls)=>({siteEntry:urls.map(siteUrl=>({siteUrl,permissionLevel:siteUrl.includes('unverified')?'siteUnverifiedUser':'siteOwner'}))});
test('search console: sites are listed; performance is a POST read to the site\'s encoded address, pages by startRow until one is not full',async()=>{
 let x=scExits({json:async()=>sites('sc-domain:example.com','https://shop.example.com/')});
 assert.deepEqual((await run('search_console','sites',{},x)).rows,[{site:'sc-domain:example.com',kind:'domain',permission:'siteOwner'},{site:'https://shop.example.com/',kind:'url_prefix',permission:'siteOwner'}]);
 assert.equal(x.calls[0].url,'https://www.googleapis.com/webmasters/v3/sites');assert.equal(x.calls[0].o.headers.Authorization,'Bearer ya29.fake');

 x=scExits({settings:{site:'example.com'},json:async()=>sites('https://example.com/','sc-domain:example.com'),
  post:async()=>({rows:[{keys:['2026-12-01','blue widgets','https://example.com/widgets'],clicks:12,impressions:300,ctr:0.04,position:3.5},{keys:['2026-12-01','red widgets','https://example.com/widgets?c=red'],clicks:1,impressions:50,ctr:0.02,position:9.25}],responseAggregationType:'byPage'})});
 let r=await run('search_console','performance',{by:'date,query,page',from:'2026-12-01',to:'2026-12-01'},x);
 const ask=x.calls.at(-1);assert.equal(ask.how,'post');assert.equal(ask.url,'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aexample.com/searchAnalytics/query','a bare domain is found among the account\'s sites, the domain property first');
 assert.deepEqual(ask.body,{startDate:'2026-12-01',endDate:'2026-12-01',dimensions:['date','query','page'],type:'web',rowLimit:1000,startRow:0});assert.equal(ask.o.headers.Authorization,'Bearer ya29.fake');
 assert.deepEqual(r.rows[0],{id:'sc-domain:example.com|web|2026-12-01|blue widgets|https://example.com/widgets',site:'sc-domain:example.com',date:'2026-12-01',query:'blue widgets',page:'https://example.com/widgets',country:null,device:null,clicks:12,impressions:300,ctr:0.04,position:3.5});

 const row=i=>({keys:['q'+i,'usa'],clicks:1,impressions:2,ctr:0.5,position:1});
 x=scExits({post:async(url,body)=>({rows:Array.from({length:body.startRow===0?25000:10},(_,i)=>row(body.startRow+i))})});
 r=await run('search_console','performance',{site:'https://shop.example.com/',by:['query','country'],type:'image',count:30000},x);
 assert.equal(x.calls.length,2,'a site written as Search Console writes it is not looked up');assert.ok(x.calls[0].url.includes('/sites/https%3A%2F%2Fshop.example.com%2F/searchAnalytics/query'));
 assert.deepEqual([x.calls[0].body.rowLimit,x.calls[0].body.startRow,x.calls[1].body.rowLimit,x.calls[1].body.startRow,x.calls[0].body.type],[25000,0,5000,25000,'image']);
 assert.equal(r.rows.length,25010);assert.equal(r.rows[0].country,'USA');assert.equal(r.rows[0].date,null);
 const to=x.calls[0].body.endDate,from=x.calls[0].body.startDate;assert.equal((Date.parse(to)-Date.parse(from))/86400000,27,'28 days when none are said');assert.ok(Date.now()-Date.parse(to)>2*86400000,'ending three days ago');
 assert.deepEqual((await run('search_console','performance',{site:'sc-domain:example.com'},scExits({post:async()=>({responseAggregationType:'byProperty'})}))).rows,[]);
});
test('search console: no sign-in, no such site, several sites and a refusal each say so',async()=>{
 await assert.rejects(()=>run('search_console','sites',{},exitsOf({keyName:'SEARCH_CONSOLE_ACCESS_TOKEN'})),/through a connection \(connection\.begin\(\{source: "search_console"/);
 await assert.rejects(()=>run('search_console','performance',{site:'other.org'},scExits({json:async()=>sites('sc-domain:example.com')})),/has no Search Console site "other\.org"\. It has: sc-domain:example\.com/);
 await assert.rejects(()=>run('search_console','performance',{},scExits({json:async()=>sites('sc-domain:a.com','sc-domain:b.com')})),/has 2 sites in Search Console: say which/);
 const one=scExits({json:async()=>sites('sc-domain:a.com','https://unverified.example/'),post:async()=>({rows:[]})});await run('search_console','performance',{},one);
 assert.ok(one.calls.at(-1).url.includes('sc-domain%3Aa.com'),'a site the account is not verified for does not count');
 await assert.rejects(()=>run('search_console','performance',{site:'sc-domain:a.com'},scExits({post:async()=>{throw refusal(403,'www.googleapis.com','forbidden');}})),/may not read the site sc-domain:a\.com \(HTTP 403\)/);
 await assert.rejects(()=>run('search_console','performance',{site:'sc-domain:a.com'},scExits({post:async()=>{throw refusal(401,'www.googleapis.com','authError');}})),e=>/signs in again/.test(e.message)&&!e.message.includes('ya29'));
 await assert.rejects(()=>run('search_console','performance',{site:'sc-domain:a.com',by:['date','searchAppearance']},scExits()),/by is one or more of date, query, page, country, device/);
});

// ── Google Ads: GET …/v26/customers:listAccessibleCustomers; POST …/v26/customers/<id>/googleAds:search ──
const adsExits=(o={})=>exitsOf({key:'ya29.fake',keyName:'GOOGLE_ADS_ACCESS_TOKEN',...o});
const adsRow=(i,date='2026-12-01')=>({customer:{resourceName:'customers/1234567890',id:'1234567890',descriptiveName:'Shop Ltd',currencyCode:'EUR'},campaign:{resourceName:'customers/1234567890/campaigns/'+i,id:String(i),name:'Campaign '+i,status:'ENABLED',advertisingChannelType:'SEARCH'},
 segments:{date},metrics:{impressions:'10922',clicks:'321',costMicros:'45670000',conversions:12.5,conversionsValue:980.75}});
test('google ads: the question is written here in Google\'s query language and sent as a POST read; pages follow nextPageToken; money comes out of micros',async()=>{
 let x=adsExits({settings:{customer:'123-456-7890',login_customer:'999-888-7777'},post:async(url,body)=>body.pageToken?{results:[adsRow(3,'2026-11-30')]}:{results:[adsRow(1),adsRow(2)],nextPageToken:'tok2',fieldMask:'campaign.id'}});
 let r=await run('google_ads','campaigns',{from:'2026-11-30',to:'2026-12-01'},x);
 assert.equal(x.calls.length,2);assert.ok(x.calls.every(c=>c.how==='post'&&c.url==='https://googleads.googleapis.com/v26/customers/1234567890/googleAds:search'));
 assert.equal(x.calls[0].body.query,"SELECT customer.id, customer.descriptive_name, customer.currency_code, campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value FROM campaign WHERE segments.date BETWEEN '2026-11-30' AND '2026-12-01' ORDER BY segments.date DESC");
 assert.deepEqual(x.calls[1].body,{query:x.calls[0].body.query,pageToken:'tok2'});
 const h=x.calls[0].o.headers;assert.equal(h.Authorization,'Bearer ya29.fake');assert.equal(h['login-customer-id'],'9998887777','the manager\'s number, without dashes');assert.equal(h['developer-token'],undefined,'no developer token is sent');
 assert.deepEqual(r.rows[0],{id:'1234567890-1-2026-12-01',channel:'Google Ads',account_id:'1234567890',account:'Shop Ltd',campaign_id:'1',campaign:'Campaign 1',status:'ENABLED',type:'SEARCH',date:'2026-12-01',impressions:10922,clicks:321,cost:45.67,conversions:12.5,conversion_value:980.75,currency:'EUR'});
 assert.equal(r.rows.length,3);

 x=adsExits({json:async()=>({resourceNames:['customers/1234567890']}),post:async()=>({results:[{...adsRow(1),adGroup:{id:'77',name:'Widgets',status:'PAUSED'}}]})});
 r=await run('google_ads','ad_groups',{},x);
 assert.equal(x.calls[0].url,'https://googleads.googleapis.com/v26/customers:listAccessibleCustomers','with no account said, the only one the user reaches is found');assert.equal(x.calls[0].o.headers.Authorization,'Bearer ya29.fake');
 assert.match(x.calls[1].body.query,/^SELECT customer\.id, .*ad_group\.id, ad_group\.name, ad_group\.status, segments\.date, .* FROM ad_group WHERE segments\.date BETWEEN '\d{4}-\d{2}-\d{2}' AND '\d{4}-\d{2}-\d{2}' ORDER BY segments\.date DESC$/);
 assert.equal(x.calls[1].o.headers['login-customer-id'],undefined);
 assert.deepEqual([r.rows[0].id,r.rows[0].ad_group_id,r.rows[0].ad_group,r.rows[0].status,r.rows[0].campaign,r.rows[0].cost],['1234567890-77-2026-12-01','77','Widgets','PAUSED','Campaign 1',45.67]);

 x=adsExits({json:async()=>({resourceNames:['customers/1234567890','customers/5550001111']}),post:async url=>{if(url.includes('/5550001111/'))throw refusal(403,'googleads.googleapis.com','{"error":{"code":403,"status":"PERMISSION_DENIED","details":[{"errors":[{"errorCode":{"authorizationError":"CUSTOMER_NOT_ENABLED"}}]}]}}');
  return {results:[{customer:{id:'1234567890',descriptiveName:'Shop Ltd',currencyCode:'EUR',timeZone:'Europe/Paris',manager:false,testAccount:false,status:'ENABLED'}}]};}});
 r=await run('google_ads','customers',{},x);
 assert.deepEqual(r.rows[0],{id:'1234567890',name:'Shop Ltd',currency:'EUR',timezone:'Europe/Paris',manager:false,test:false,status:'ENABLED',note:null});
 assert.equal(r.rows[1].id,'5550001111');assert.equal(r.rows[1].name,null);assert.match(r.rows[1].note,/is not active/);
 assert.equal(x.calls[1].body.query,'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone, customer.manager, customer.test_account, customer.status FROM customer LIMIT 1');
 assert.deepEqual((await run('google_ads','campaigns',{customer:'1234567890'},adsExits({post:async()=>({fieldMask:'campaign.id'})}))).rows,[]);
});
test('google ads: nobody passes a question in; no sign-in, several accounts, an unapproved platform, a manager account and a refused token each say so',async()=>{
 const x=adsExits({post:async()=>({results:[]})});
 await run('google_ads','campaigns',{customer:'1234567890',query:'SELECT campaign.id FROM campaign',where:"1=1'"},x);assert.match(x.calls[0].body.query,/^SELECT customer\.id, .* FROM campaign WHERE segments\.date BETWEEN /,'a question handed in is dropped');
 await assert.rejects(()=>run('google_ads','campaigns',{customer:'1234567890',from:"2026-01-01' OR '1'='1"},adsExits()),/from/);
 await assert.rejects(()=>run('google_ads','campaigns',{customer:'12 OR 1'},adsExits()),/customer/);
 await assert.rejects(()=>run('google_ads','campaigns',{},exitsOf({keyName:'GOOGLE_ADS_ACCESS_TOKEN'})),/through a connection \(connection\.begin\(\{source: "google_ads"/);
 await assert.rejects(()=>run('google_ads','campaigns',{},adsExits({json:async()=>({resourceNames:['customers/1','customers/2']})})),/reaches 2 Google Ads accounts: say which .* 1, 2\./);
 const fail=(status,code)=>adsExits({post:async()=>{throw refusal(status,'googleads.googleapis.com','{ "error": { "code": '+status+', "message": "x", "details": [ { "errors": [ { "errorCode": { "e": "'+code+'" } } ] } ] } }');}});
 await assert.rejects(()=>run('google_ads','campaigns',{customer:'1234567890'},fail(403,'CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION')),/Google has not approved this platform .* Test access only/);
 await assert.rejects(()=>run('google_ads','campaigns',{customer:'1234567890'},fail(400,'REQUESTED_METRICS_FOR_MANAGER')),/1234567890 is a manager account.*login_customer/);
 await assert.rejects(()=>run('google_ads','campaigns',{customer:'1234567890'},fail(403,'USER_PERMISSION_DENIED')),/connect with settings \{"login_customer"/);
 await assert.rejects(()=>run('google_ads','campaigns',{customer:'1234567890'},adsExits({post:async()=>{throw refusal(401,'googleads.googleapis.com','UNAUTHENTICATED');}})),e=>/signs in again/.test(e.message)&&!e.message.includes('ya29'));
 await assert.rejects(()=>run('google_ads','campaigns',{customer:'1234567890'},adsExits({post:async()=>{throw refusal(429,'googleads.googleapis.com','RESOURCE_EXHAUSTED');}})),/daily operations/);
});

// ── Meta Ads: GET …/v27.0/me/adaccounts; GET …/v27.0/act_<id>/insights ──
const metaExits=(o={})=>exitsOf({key:'EAAfaketoken',keyName:'META_ADS_ACCESS_TOKEN',...o});
const insight=(i,more={})=>({account_id:'1234567890',account_name:'Shop Ltd',account_currency:'USD',campaign_id:'2380000'+i,campaign_name:'Campaign '+i,spend:'5339.5',impressions:'361324',clicks:'4100',inline_link_clicks:'3900',reach:'200000',
 actions:[{action_type:'link_click',value:'3900'},{action_type:'offsite_conversion.fb_pixel_purchase',value:'40'},{action_type:'omni_purchase',value:'52'}],action_values:[{action_type:'offsite_conversion.fb_pixel_purchase',value:'3100.10'},{action_type:'omni_purchase',value:'4012.55'}],date_start:'2026-12-01',date_stop:'2026-12-01',...more});
test('meta ads: the token goes as a Bearer header, never in an address; pages follow the cursor while there is a next; purchases are taken once',async()=>{
 let x=metaExits({json:async()=>({data:[{id:'act_1234567890',account_id:'1234567890',name:'Shop Ltd',currency:'USD',account_status:1,timezone_name:'America/New_York',business_name:'Shop Business'},{id:'act_222',account_id:'222',name:'Old',currency:'EUR',account_status:101}],paging:{cursors:{before:'a',after:'b'}}})});
 let r=await run('meta_ads','accounts',{},x);
 assert.deepEqual(r.rows,[{id:'1234567890',name:'Shop Ltd',currency:'USD',status:'active',timezone:'America/New_York',business:'Shop Business'},{id:'222',name:'Old',currency:'EUR',status:'closed',timezone:null,business:null}]);
 assert.equal(new URL(x.calls[0].url).origin+new URL(x.calls[0].url).pathname,'https://graph.facebook.com/v27.0/me/adaccounts');assert.equal(x.calls[0].o.headers.Authorization,'Bearer EAAfaketoken');assert.equal(x.calls[0].o.noCache,true);

 x=metaExits({settings:{account:'act_1234567890'},json:async url=>q(url).get('after')?{data:[insight(3,{actions:undefined,action_values:undefined})],paging:{cursors:{after:'c2'}}}
  :{data:[insight(1),insight(2,{actions:[{action_type:'purchase',value:'9'}],action_values:[{action_type:'purchase',value:'90'}]})],paging:{cursors:{before:'c0',after:'c1'},next:'https://graph.facebook.com/v27.0/act_1234567890/insights?access_token=EAAfaketoken&after=c1'}}});
 r=await run('meta_ads','insights',{from:'2026-12-01',to:'2026-12-07'},x);
 assert.equal(x.calls.length,2);const u=new URL(x.calls[0].url);assert.equal(u.origin+u.pathname,'https://graph.facebook.com/v27.0/act_1234567890/insights');
 assert.deepEqual([u.searchParams.get('level'),u.searchParams.get('time_increment'),u.searchParams.get('time_range'),u.searchParams.get('limit')],['campaign','1','{"since":"2026-12-01","until":"2026-12-07"}','500']);
 assert.equal(u.searchParams.get('fields'),'account_id,account_name,account_currency,campaign_id,campaign_name,spend,impressions,clicks,inline_link_clicks,reach,actions,action_values');
 assert.equal(q(x.calls[1].url).get('after'),'c1');assert.ok(x.calls.every(c=>!c.url.includes('EAAfaketoken')&&!c.url.includes('access_token')&&c.o.headers.Authorization==='Bearer EAAfaketoken'),'the token is in no address');
 assert.deepEqual(r.rows[0],{id:'1234567890-23800001-2026-12-01',channel:'Meta Ads',account_id:'1234567890',account:'Shop Ltd',campaign_id:'23800001',campaign:'Campaign 1',adset_id:null,adset:null,ad_id:null,ad:null,date:'2026-12-01',spend:5339.5,impressions:361324,clicks:4100,link_clicks:3900,reach:200000,purchases:52,purchase_value:4012.55,currency:'USD'});
 assert.deepEqual([r.rows[1].purchases,r.rows[1].purchase_value,r.rows[2].purchases,r.rows[2].purchase_value],[9,90,null,null]);

 x=metaExits({json:async url=>url.includes('/me/adaccounts')?{data:[{account_id:'77',name:'Only'}]}:{data:[insight(1,{adset_id:'5',adset_name:'Set',ad_id:'6',ad_name:'Ad'})]}});
 r=await run('meta_ads','insights',{level:'ad'},x);
 assert.ok(x.calls[1].url.includes('/act_77/insights'),'with no account said, the only one the token reaches is found');assert.equal(q(x.calls[1].url).get('date_preset'),'last_30d');assert.equal(q(x.calls[1].url).get('time_range'),null);
 assert.ok(q(x.calls[1].url).get('fields').includes('adset_id,adset_name,ad_id,ad_name'));assert.deepEqual([r.rows[0].id,r.rows[0].adset,r.rows[0].ad],['77-6-2026-12-01','Set','Ad']);
});
test('meta ads: no key, several accounts, a dead token, a missing permission and a rate limit each say so, and never show the token',async()=>{
 await assert.rejects(()=>run('meta_ads','insights',{},exitsOf({keyName:'META_ADS_ACCESS_TOKEN'})),/asked with a user's own key: ask through a connection \(connection\.connect\(\{source: "meta_ads"/);
 await assert.rejects(()=>run('meta_ads','insights',{},metaExits({json:async()=>({data:[{account_id:'1',name:'A'},{account_id:'2',name:'B'}]})})),/reaches 2 ad accounts: say which .*1 \(A\), 2 \(B\)/);
 const fail=(code,message='x')=>metaExits({json:async()=>{throw refusal(400,'graph.facebook.com','{"error":{"message":"'+message+'","type":"OAuthException","code":'+code+',"fbtrace_id":"Afake"}}');}});
 await assert.rejects(()=>run('meta_ads','insights',{account:'1'},fail(190)),e=>/did not accept the token of this connection \(error 190\)/.test(e.message)&&!e.message.includes('EAAfake'));
 await assert.rejects(()=>run('meta_ads','insights',{account:'1'},fail(200)),/may not read the ad account 1 \(Meta error 200\): it needs the permission ads_read/);
 await assert.rejects(()=>run('meta_ads','insights',{account:'1'},fail(80000)),/asked too fast for this ad account \(error 80000\)/);
 await assert.rejects(()=>run('meta_ads','insights',{account:'my account'},metaExits()),/account/);
 await assert.rejects(()=>run('meta_ads','insights',{account:'1',level:'account'},metaExits()),/level/);
});

// ── QuickBooks Online: GET …/v3/company/<realm>/query?query=…; GET …/reports/ProfitAndLoss ──
const qbExits=(o={})=>exitsOf({key:'eyJfake',keyName:'QUICKBOOKS_ACCESS_TOKEN',settings:{realm:'4620816365000000000'},...o});
const qbInvoice=(i,more={})=>({Id:String(i),DocNumber:'10'+i,TxnDate:'2026-11-0'+i,DueDate:'2099-01-01',TotalAmt:362.07,Balance:362.07,CustomerRef:{value:'24',name:'Sonnenschein Family Store'},CurrencyRef:{value:'USD',name:'United States Dollar'},BillEmail:{Address:'buyer@example.com'},EmailStatus:'EmailSent',
 TxnTaxDetail:{TotalTax:26.82},MetaData:{CreateTime:'2026-11-01T10:33:39-07:00',LastUpdatedTime:'2026-11-02T10:33:39-07:00'},...more});
test('quickbooks: lists are questions in Intuit\'s query language written here, at the company of the settings, a thousand a page by startposition',async()=>{
 let x=qbExits({json:async(url,o,n)=>({QueryResponse:{Invoice:n===1?Array.from({length:1000},(_,i)=>qbInvoice(1)):[qbInvoice(2,{Balance:0}),qbInvoice(3,{DueDate:'2020-01-01'})],startPosition:1,maxResults:1000},time:'2026-12-21T00:00:00Z'})});
 let r=await run('quickbooks','invoices',{from:'2026-01-01',to:'2026-12-31',count:1500},x);
 const u=new URL(x.calls[0].url);assert.equal(u.origin+u.pathname,'https://quickbooks.api.intuit.com/v3/company/4620816365000000000/query');assert.equal(u.searchParams.get('minorversion'),'75');
 assert.equal(u.searchParams.get('query'),"select * from Invoice where TxnDate >= '2026-01-01' and TxnDate <= '2026-12-31' orderby TxnDate desc startposition 1 maxresults 1000");
 assert.equal(q(x.calls[1].url).get('query'),"select * from Invoice where TxnDate >= '2026-01-01' and TxnDate <= '2026-12-31' orderby TxnDate desc startposition 1001 maxresults 500");
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer eyJfake'&&c.o.headers.Accept==='application/json'&&c.o.noCache===true));assert.equal(r.rows.length,1002);
 assert.deepEqual(r.rows[0],{id:'1',number:'101',date:'2026-11-01',due_date:'2099-01-01',total:362.07,balance:362.07,tax:26.82,status:'open',currency:'USD',customer_id:'24',customer:'Sonnenschein Family Store',email:'buyer@example.com',email_status:'EmailSent',note:null,created_at:'2026-11-01T10:33:39-07:00',updated_at:'2026-11-02T10:33:39-07:00'});
 assert.deepEqual([r.rows[1000].status,r.rows[1001].status],['paid','overdue']);

 x=qbExits({json:async()=>({QueryResponse:{Customer:[{Id:'1',DisplayName:'Amy\'s Bird Sanctuary',CompanyName:'Amy\'s Bird Sanctuary',GivenName:'Amy',FamilyName:'Lauterbach',PrimaryEmailAddr:{Address:'birds@example.com'},PrimaryPhone:{FreeFormNumber:'(650) 555-3311'},BillAddr:{Line1:'4581 Finch St.',City:'Bayshore',CountrySubDivisionCode:'CA',PostalCode:'94326',Country:'USA'},Balance:239,CurrencyRef:{value:'USD'},Active:true,MetaData:{CreateTime:'2026-01-02T00:00:00-08:00',LastUpdatedTime:'2026-01-03T00:00:00-08:00'}}]}})});
 r=await run('quickbooks','customers',{inactive:true},x);
 assert.equal(q(x.calls[0].url).get('query'),'select * from Customer where Active IN (true,false) orderby DisplayName startposition 1 maxresults 1000');
 assert.deepEqual(r.rows[0],{id:'1',name:'Amy\'s Bird Sanctuary',company:'Amy\'s Bird Sanctuary',first_name:'Amy',last_name:'Lauterbach',email:'birds@example.com',phone:'(650) 555-3311',address:'4581 Finch St.',city:'Bayshore',state:'CA',zip:'94326',country:'USA',balance:239,currency:'USD',active:true,created_at:'2026-01-02T00:00:00-08:00',updated_at:'2026-01-03T00:00:00-08:00'});
 for(const [operation,entity,order,one,want] of [
  ['payments','Payment','TxnDate desc',{Id:'9',TxnDate:'2026-12-02',TotalAmt:55,UnappliedAmt:0,CustomerRef:{value:'24',name:'Sonnenschein'},PaymentMethodRef:{value:'2'},PaymentRefNum:'1053',DepositToAccountRef:{value:'4'}},{id:'9',date:'2026-12-02',amount:55,unapplied:0,currency:null,customer_id:'24',customer:'Sonnenschein',method_id:'2',reference:'1053',deposit_account_id:'4',created_at:null,updated_at:null}],
  ['bills','Bill','TxnDate desc',{Id:'25',DocNumber:'B-7',TxnDate:'2026-12-02',DueDate:'2020-01-01',TotalAmt:103.55,Balance:103.55,VendorRef:{value:'56',name:'Bob\'s Burger Joint'},APAccountRef:{value:'33'},CurrencyRef:{value:'USD'}},{id:'25',number:'B-7',date:'2026-12-02',due_date:'2020-01-01',total:103.55,balance:103.55,status:'overdue',currency:'USD',vendor_id:'56',vendor:'Bob\'s Burger Joint',payable_account_id:'33',created_at:null,updated_at:null}],
  ['items','Item','Name',{Id:'11',Name:'Pump',Sku:'P461-17',Type:'Inventory',Description:'Fountain pump',UnitPrice:15,PurchaseCost:10,QtyOnHand:25,Active:true,Taxable:true,IncomeAccountRef:{value:'79',name:'Sales of Product Income'}},{id:'11',name:'Pump',sku:'P461-17',type:'Inventory',description:'Fountain pump',price:15,cost:10,quantity_on_hand:25,active:true,taxable:true,income_account_id:'79',income_account:'Sales of Product Income',created_at:null,updated_at:null}]]){
  x=qbExits({json:async()=>({QueryResponse:{[entity]:[one]}})});r=await run('quickbooks',operation,{},x);
  assert.equal(q(x.calls[0].url).get('query'),'select * from '+entity+' orderby '+order+' startposition 1 maxresults 1000');assert.deepEqual(r.rows[0],want,operation);}
 assert.deepEqual((await run('quickbooks','invoices',{},qbExits({json:async()=>({QueryResponse:{},time:'2026-12-21T00:00:00Z'})}))).rows,[],'an empty answer has no list at all');
});
test('quickbooks: the profit and loss report\'s tree comes out as rows, one a line and column',async()=>{
 const report={Header:{ReportName:'ProfitAndLoss',ReportBasis:'Accrual',StartPeriod:'2026-01-01',EndPeriod:'2026-02-28',Currency:'USD',SummarizeColumnsBy:'Month',Option:[{Name:'NoReportData',Value:'false'}]},
  Columns:{Column:[{ColTitle:'',ColType:'Account'},{ColTitle:'Jan 2026',ColType:'Money'},{ColTitle:'Feb 2026',ColType:'Money'},{ColTitle:'Total',ColType:'Money'}]},
  Rows:{Row:[{type:'Section',group:'Income',Header:{ColData:[{value:'Income'},{value:''},{value:''},{value:''}]},Rows:{Row:[
     {type:'Data',ColData:[{value:'Design income',id:'82'},{value:'100.00'},{value:'125.50'},{value:'225.50'}]},
     {type:'Section',Header:{ColData:[{value:'Landscaping Services',id:'45'},{value:'10.00'},{value:''},{value:'10.00'}]},Rows:{Row:[{type:'Data',ColData:[{value:'Job Materials',id:'46'},{value:''},{value:'40.00'},{value:'40.00'}]}]},Summary:{ColData:[{value:'Total Landscaping Services'},{value:'10.00'},{value:'40.00'},{value:'50.00'}]}}]},
    Summary:{ColData:[{value:'Total Income'},{value:'110.00'},{value:'165.50'},{value:'275.50'}]}},
   {type:'Section',group:'NetIncome',Summary:{ColData:[{value:'Net Income'},{value:'110.00'},{value:'165.50'},{value:'275.50'}]}}]}};
 const x=qbExits({json:async()=>report});const r=await run('quickbooks','profit_and_loss',{from:'2026-01-01',to:'2026-02-28',by:'Month',method:'Accrual'},x);
 const u=new URL(x.calls[0].url);assert.equal(u.pathname,'/v3/company/4620816365000000000/reports/ProfitAndLoss');
 assert.deepEqual([u.searchParams.get('start_date'),u.searchParams.get('end_date'),u.searchParams.get('summarize_column_by'),u.searchParams.get('accounting_method')],['2026-01-01','2026-02-28','Month','Accrual']);
 const about={from:'2026-01-01',to:'2026-02-28',basis:'Accrual',currency:'USD'};
 assert.deepEqual(r.rows[0],{section:'Income',line:'Design income',kind:'account',parent:'Income',account_id:'82',column:'Jan 2026',amount:100,...about});
 assert.deepEqual(r.rows.map(w=>[w.line,w.kind,w.parent,w.column,w.amount]),[['Design income','account','Income','Jan 2026',100],['Design income','account','Income','Feb 2026',125.5],['Design income','account','Income','Total',225.5],
  ['Landscaping Services','account','Income','Jan 2026',10],['Landscaping Services','account','Income','Total',10],['Job Materials','account','Income > Landscaping Services','Feb 2026',40],['Job Materials','account','Income > Landscaping Services','Total',40],
  ['Total Landscaping Services','total','Income','Jan 2026',10],['Total Landscaping Services','total','Income','Feb 2026',40],['Total Landscaping Services','total','Income','Total',50],
  ['Total Income','total',null,'Jan 2026',110],['Total Income','total',null,'Feb 2026',165.5],['Total Income','total',null,'Total',275.5],['Net Income','total',null,'Jan 2026',110],['Net Income','total',null,'Feb 2026',165.5],['Net Income','total',null,'Total',275.5]]);
 assert.deepEqual([...new Set(r.rows.map(w=>w.section))],['Income','NetIncome']);
});
test('quickbooks: no sign-in, no company, a refused token and a throttle each say so; a day is a day',async()=>{
 await assert.rejects(()=>run('quickbooks','invoices',{},exitsOf({keyName:'QUICKBOOKS_ACCESS_TOKEN',settings:{realm:'4620816365000000000'}})),/through a connection \(connection\.begin\(\{source: "quickbooks"\}\) gives the address where its user signs in and picks the company/);
 await assert.rejects(()=>run('quickbooks','invoices',{},qbExits({settings:{}})),/does not say which company: its user signs in again .* and picks the company/);
 await assert.rejects(()=>run('quickbooks','invoices',{},qbExits({json:async()=>{throw refusal(401,'quickbooks.api.intuit.com','AuthenticationFailed');}})),e=>/signs in again/.test(e.message)&&!e.message.includes('eyJfake'));
 await assert.rejects(()=>run('quickbooks','bills',{},qbExits({json:async()=>{throw refusal(403,'quickbooks.api.intuit.com','')}})),/may not read bills \(HTTP 403\)/);
 await assert.rejects(()=>run('quickbooks','items',{},qbExits({json:async()=>{throw refusal(429,'quickbooks.api.intuit.com','')}})),/Wait a minute/);
 await assert.rejects(()=>run('quickbooks','invoices',{from:"2026-01-01' or Id > '0"},qbExits()),/from/);
});

// ── Xero: GET api.xero.com/connections; GET api.xero.com/api.xro/2.0/<Things>; GET …/Reports/ProfitAndLoss ──
const TENANT='11111111-2222-4333-8444-555555555555',OTHER='99999999-2222-4333-8444-555555555555';
const xeroExits=(o={})=>exitsOf({key:'eyJxero',keyName:'XERO_ACCESS_TOKEN',settings:{tenant:TENANT},...o});
const connections=(...ids)=>ids.map((tenantId,i)=>({id:'c'+i,authEventId:'e'+i,tenantId,tenantType:'ORGANISATION',tenantName:'Org '+i,createdDateUtc:'2026-07-09T23:40:30.1833130',updatedDateUtc:'2026-07-10T01:00:00.0000000'}));
const xInvoice=(i,more={})=>({Type:'ACCREC',InvoiceID:'inv-'+i,InvoiceNumber:'INV-000'+i,Reference:'PO 7',Status:'AUTHORISED',Contact:{ContactID:'con-1',Name:'City Agency'},Date:'\/Date(1764547200000+0000)\/',DateString:'2025-12-01T00:00:00',DueDate:'\/Date(1765756800000+0000)\/',DueDateString:'2025-12-15T00:00:00',
 SubTotal:'2025.00',TotalTax:202.5,Total:'2227.50',AmountDue:1000,AmountPaid:1227.5,AmountCredited:0,CurrencyCode:'NZD',UpdatedDateUTC:'\/Date(1764633600000)\/',...more});
test('xero: every request names the organisation and asks for JSON; lists are pages by number; dates come out of /Date(…)/',async()=>{
 let x=xeroExits({json:async url=>({Id:'r',Status:'OK',pagination:{page:Number(q(url).get('page')),pageSize:500,pageCount:2,itemCount:501},Invoices:q(url).get('page')==='1'?Array.from({length:500},()=>xInvoice(1)):[xInvoice(2,{Type:'ACCPAY',Status:'PAID',FullyPaidOnDate:'\/Date(1765756800000+0000)\/'})]})});
 let r=await run('xero','invoices',{kind:'sales',status:'AUTHORISED',from:'2025-12-01',to:'2025-12-31',count:600},x);
 assert.equal(x.calls.length,2);const u=new URL(x.calls[0].url);assert.equal(u.origin+u.pathname,'https://api.xero.com/api.xro/2.0/Invoices');
 assert.deepEqual([u.searchParams.get('where'),u.searchParams.get('Statuses'),u.searchParams.get('order'),u.searchParams.get('page'),u.searchParams.get('pageSize')],['Type=="ACCREC" and Date >= DateTime(2025, 12, 01) and Date <= DateTime(2025, 12, 31)','AUTHORISED','Date DESC','1','500']);
 assert.equal(q(x.calls[1].url).get('page'),'2');assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer eyJxero'&&c.o.headers['xero-tenant-id']===TENANT&&c.o.headers.Accept==='application/json'&&c.o.noCache===true));
 assert.deepEqual(r.rows[0],{id:'inv-1',number:'INV-0001',kind:'sale',status:'AUTHORISED',date:'2025-12-01',due_date:'2025-12-15',total:2227.5,subtotal:2025,tax:202.5,amount_due:1000,amount_paid:1227.5,amount_credited:0,currency:'NZD',contact_id:'con-1',contact:'City Agency',reference:'PO 7',paid_on:null,updated_at:'2025-12-02T00:00:00.000Z'});
 assert.deepEqual([r.rows.length,r.rows[500].kind,r.rows[500].paid_on],[501,'bill','2025-12-15']);

 x=xeroExits({settings:{},json:async url=>url.endsWith('/connections')?connections(TENANT):{Contacts:[{ContactID:'con-1',Name:'City Agency',FirstName:'Ann',LastName:'Lee',EmailAddress:'ann@example.com',ContactStatus:'ACTIVE',IsCustomer:'true',IsSupplier:false,DefaultCurrency:'NZD',TaxNumber:'111-222',
  Phones:[{PhoneType:'FAX',PhoneNumber:''},{PhoneType:'DEFAULT',PhoneNumber:'1234567',PhoneAreaCode:'04',PhoneCountryCode:'64'}],Addresses:[{AddressType:'POBOX',City:'Wellington'},{AddressType:'STREET',AddressLine1:'1 Main St',City:'Auckland',Region:'AKL',PostalCode:'1010',Country:'New Zealand'}],UpdatedDateUTC:'\/Date(1764633600000+0000)\/'}]}});
 r=await run('xero','contacts',{archived:true},x);
 assert.equal(x.calls[0].url,'https://api.xero.com/connections','with no organisation said, the only one the sign-in reaches is found');assert.equal(x.calls[1].o.headers['xero-tenant-id'],TENANT);
 assert.deepEqual([q(x.calls[1].url).get('order'),q(x.calls[1].url).get('includeArchived')],['Name','true']);
 assert.deepEqual(r.rows[0],{id:'con-1',name:'City Agency',first_name:'Ann',last_name:'Lee',email:'ann@example.com',phone:'64 04 1234567',status:'ACTIVE',is_customer:true,is_supplier:false,address:'1 Main St',city:'Auckland',region:'AKL',postal_code:'1010',country:'New Zealand',currency:'NZD',account_number:null,tax_number:'111-222',updated_at:'2025-12-02T00:00:00.000Z'});

 x=xeroExits({json:async()=>({Payments:[{PaymentID:'pay-1',Date:'\/Date(1764547200000+0000)\/',Amount:'500.00',PaymentType:'ACCRECPAYMENT',Status:'AUTHORISED',Reference:'chq 1',IsReconciled:'true',Account:{AccountID:'acc-1',Code:'090'},Invoice:{Type:'ACCREC',InvoiceID:'inv-1',InvoiceNumber:'INV-0001',CurrencyCode:'NZD',Contact:{ContactID:'con-1',Name:'City Agency'}},UpdatedDateUTCString:'2025-12-02T09:12:30Z'}]})});
 r=await run('xero','payments',{from:'2025-12-01'},x);assert.equal(q(x.calls[0].url).get('where'),'Date >= DateTime(2025, 12, 01)');
 assert.deepEqual(r.rows[0],{id:'pay-1',date:'2025-12-01',amount:500,currency:'NZD',type:'ACCRECPAYMENT',status:'AUTHORISED',reference:'chq 1',reconciled:true,invoice_id:'inv-1',invoice_number:'INV-0001',contact_id:'con-1',contact:'City Agency',account_id:'acc-1',account_code:'090',updated_at:'2025-12-02T09:12:30.000Z'});
 x=xeroExits({json:async()=>({BankTransactions:[{BankTransactionID:'bt-1',Type:'SPEND',Status:'AUTHORISED',Contact:{ContactID:'con-2',Name:'Power Co'},BankAccount:{AccountID:'acc-1',Code:'090',Name:'Business Bank'},DateString:'2025-12-03T00:00:00',Date:'\/Date(1764720000000+0000)\/',Reference:'Dec',SubTotal:'100.00',TotalTax:'15.00',Total:'115.00',CurrencyCode:'NZD',IsReconciled:false,UpdatedDateUTC:'\/Date(1764633600000+0000)\/'}]})});
 r=await run('xero','bank_transactions',{},x);assert.equal(new URL(x.calls[0].url).pathname,'/api.xro/2.0/BankTransactions');assert.equal(q(x.calls[0].url).get('where'),null);
 assert.deepEqual(r.rows[0],{id:'bt-1',type:'SPEND',status:'AUTHORISED',date:'2025-12-03',total:115,amount:-115,subtotal:100,tax:15,currency:'NZD',contact_id:'con-2',contact:'Power Co',account_id:'acc-1',account:'Business Bank',account_code:'090',reference:'Dec',reconciled:false,updated_at:'2025-12-02T00:00:00.000Z'});
 x=xeroExits({json:async()=>connections(TENANT,OTHER)});r=await run('xero','organisations',{},x);
 assert.deepEqual(r.rows[0],{id:TENANT,name:'Org 0',type:'ORGANISATION',connected_at:'2026-07-09T23:40:30.183Z',updated_at:'2026-07-10T01:00:00.000Z'});assert.equal(x.calls[0].o.headers['xero-tenant-id'],undefined);
});
test('xero: the profit and loss report\'s sections come out as rows, one a line and column',async()=>{
 const cell=(Value,account)=>({Value,...(account?{Attributes:[{Value:account,Id:'account'}]}:{})});
 const report={Reports:[{ReportID:'ProfitAndLoss',ReportName:'Profit and Loss',ReportType:'ProfitLoss',ReportTitles:['Profit and Loss','Demo Company (NZ)','1 November 2026 to 30 November 2026'],ReportDate:'21 December 2026',UpdatedDateUTC:'\/Date(1766275200000)\/',Rows:[
  {RowType:'Header',Cells:[cell(''),cell('30 Nov 26'),cell('31 Oct 26')]},
  {RowType:'Section',Title:' Income',Rows:[{RowType:'Row',Cells:[cell('Sales','acc-200'),cell('9220.05','acc-200'),cell('8000.00','acc-200')]},{RowType:'SummaryRow',Cells:[cell('Total Income'),cell('9220.05'),cell('8000.00')]}]},
  {RowType:'Section',Title:'Less Operating Expenses',Rows:[{RowType:'Row',Cells:[cell('Rent','acc-469'),cell('1000.00','acc-469'),cell('','acc-469')]}]},
  {RowType:'Section',Rows:[{RowType:'Row',Cells:[cell('NET PROFIT'),cell('8220.05'),cell('8000.00')]}]}]}]};
 const x=xeroExits({json:async()=>report});const r=await run('xero','profit_and_loss',{from:'2026-11-01',to:'2026-11-30',timeframe:'MONTH',periods:1},x);
 const u=new URL(x.calls[0].url);assert.equal(u.pathname,'/api.xro/2.0/Reports/ProfitAndLoss');assert.deepEqual([u.searchParams.get('fromDate'),u.searchParams.get('toDate'),u.searchParams.get('timeframe'),u.searchParams.get('periods')],['2026-11-01','2026-11-30','MONTH','1']);
 assert.deepEqual(r.rows[0],{section:'Income',line:'Sales',kind:'account',account_id:'acc-200',column:'30 Nov 26',amount:9220.05,period:'1 November 2026 to 30 November 2026'});
 assert.deepEqual(r.rows.map(w=>[w.section,w.line,w.kind,w.column,w.amount]),[['Income','Sales','account','30 Nov 26',9220.05],['Income','Sales','account','31 Oct 26',8000],['Income','Total Income','total','30 Nov 26',9220.05],['Income','Total Income','total','31 Oct 26',8000],
  ['Less Operating Expenses','Rent','account','30 Nov 26',1000],[null,'NET PROFIT','account','30 Nov 26',8220.05],[null,'NET PROFIT','account','31 Oct 26',8000]]);
});
test('xero: no sign-in, several organisations, a refused token, an organisation not connected and a rate limit each say so',async()=>{
 await assert.rejects(()=>run('xero','invoices',{},exitsOf({keyName:'XERO_ACCESS_TOKEN'})),/through a connection \(connection\.begin\(\{source: "xero"/);
 await assert.rejects(()=>run('xero','invoices',{},xeroExits({settings:{},json:async()=>connections(TENANT,OTHER)})),/reaches 2 organisations: its user connects again with settings \{"tenant"/);
 await assert.rejects(()=>run('xero','invoices',{},xeroExits({settings:{tenant:'acme'}})),/setting tenant is the id of an organisation/);
 await assert.rejects(()=>run('xero','invoices',{},xeroExits({json:async()=>{throw refusal(401,'api.xero.com','TokenExpired');}})),e=>/signs in again/.test(e.message)&&!e.message.includes('eyJxero'));
 await assert.rejects(()=>run('xero','payments',{},xeroExits({json:async()=>{throw refusal(403,'api.xero.com','AuthenticationUnsuccessful');}})),/may not read payments \(HTTP 403\): the organisation \(tenant\) is not one its user connected/);
 await assert.rejects(()=>run('xero','contacts',{},xeroExits({json:async()=>{throw refusal(429,'api.xero.com','')}})),/60 requests a minute/);
 await assert.rejects(()=>run('xero','invoices',{status:'OVERDUE'},xeroExits()),/status/);
});

// ── LinkedIn Ads: GET …/rest/adAccounts?q=search; GET …/rest/adAccounts/<id>/adCampaigns?q=search; GET …/rest/adAnalytics?q=analytics ──
const liExits=(o={})=>exitsOf({key:'AQVfaketoken',keyName:'LINKEDIN_ADS_ACCESS_TOKEN',...o});
test('linkedin ads: described as asked per user with a pasted token; the token and the version go in headers, never in an address; a row is a campaign and day',async()=>{
 const d=all.linkedin_ads.describe;assert.deepEqual([d.per_user,d.key_name,d.base,d.account_settings,Object.keys(d.operations).sort(),d.sign_in],[true,'LINKEDIN_ADS_ACCESS_TOKEN','https://api.linkedin.com',['account?'],['accounts','campaigns','results'],undefined]);
 assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='linkedin_ads')),[]);
 let x=liExits({json:async url=>url.includes('pageToken=')?{elements:[{id:2,name:'Old',currency:'EUR',status:'CANCELED',type:'BUSINESS',test:true}],metadata:{}}:{elements:[{id:512345678,name:'Shop Ltd',currency:'USD',status:'ACTIVE',type:'BUSINESS',test:false}],metadata:{nextPageToken:'p2'}}});
 let r=await run('linkedin_ads','accounts',{},x);
 assert.deepEqual(r.rows,[{id:'512345678',name:'Shop Ltd',currency:'USD',status:'ACTIVE',kind:'BUSINESS',test:false},{id:'2',name:'Old',currency:'EUR',status:'CANCELED',kind:'BUSINESS',test:true}]);
 assert.ok(x.calls[0].url.startsWith('https://api.linkedin.com/rest/adAccounts?q=search&pageSize='));assert.ok(x.calls[1].url.includes('pageToken=p2'));
 assert.deepEqual([x.calls[0].o.headers.Authorization,x.calls[0].o.headers['LinkedIn-Version'],x.calls[0].o.headers['X-Restli-Protocol-Version'],x.calls[0].o.noCache],['Bearer AQVfaketoken','202611','2.0.0',true]);
 x=liExits({settings:{account:'512345678'},json:async url=>url.includes('adAnalytics')?{elements:[{dateRange:{start:{year:2026,month:12,day:1},end:{year:2026,month:12,day:1}},pivotValues:['urn:li:sponsoredCampaign:901'],impressions:1200,clicks:30,landingPageClicks:22,costInLocalCurrency:'19.91',externalWebsiteConversions:3,conversionValueInLocalCurrency:'450.00'},
   {dateRange:{start:{year:2026,month:12,day:2}},pivotValues:['urn:li:sponsoredCampaign:902'],impressions:10,clicks:0,costInLocalCurrency:'0.5'}]}
  :url.includes('adCampaigns')?{elements:[{id:901,name:'Hiring managers',status:'ACTIVE',type:'SPONSORED_UPDATES',costType:'CPM',campaignGroup:'urn:li:sponsoredCampaignGroup:77'},{id:902,name:'Retarget'}],metadata:{}}:{id:512345678,name:'Shop Ltd',currency:'USD'}});
 r=await run('linkedin_ads','results',{from:'2026-12-01',to:'2026-12-07'},x);
 assert.equal(x.calls[0].url,'https://api.linkedin.com/rest/adAnalytics?q=analytics&pivot=CAMPAIGN&timeGranularity=DAILY&dateRange=(start:(year:2026,month:12,day:1),end:(year:2026,month:12,day:7))&accounts=List(urn%3Ali%3AsponsoredAccount%3A512345678)&fields=dateRange,pivotValues,impressions,clicks,landingPageClicks,costInLocalCurrency,externalWebsiteConversions,conversionValueInLocalCurrency');
 assert.deepEqual(r.rows[0],{id:'512345678-901-2026-12-01',channel:'LinkedIn Ads',account_id:'512345678',account:'Shop Ltd',campaign_id:'901',campaign:'Hiring managers',date:'2026-12-01',spend:19.91,impressions:1200,clicks:30,landing_page_clicks:22,conversions:3,conversion_value:450,currency:'USD'});
 assert.deepEqual([r.rows[1].id,r.rows[1].campaign,r.rows[1].spend,r.rows[1].conversions],['512345678-902-2026-12-02','Retarget',0.5,null]);assert.ok(x.calls.every(c=>!c.url.includes('AQVfaketoken')));
 r=await run('linkedin_ads','campaigns',{},x);assert.deepEqual(r.rows[0],{id:'901',account_id:'512345678',name:'Hiring managers',status:'ACTIVE',kind:'SPONSORED_UPDATES',cost_type:'CPM',group_id:'77'});
});
test('linkedin ads: no key, several accounts, a dead token, a missing permission, too many calls and a retired version each say so, and never show the token',async()=>{
 await assert.rejects(()=>run('linkedin_ads','results',{},exitsOf({keyName:'LINKEDIN_ADS_ACCESS_TOKEN'})),/asked with a user's own key: ask through a connection \(connection\.connect\(\{source: "linkedin_ads"/);
 await assert.rejects(()=>run('linkedin_ads','results',{},liExits({json:async()=>({elements:[{id:1,name:'A'},{id:2,name:'B'}],metadata:{}})})),/reaches 2 ad accounts: say which .*1 \(A\), 2 \(B\)/);
 await assert.rejects(()=>run('linkedin_ads','results',{account:'abc'},liExits({})),/./);
 const fail=status=>liExits({json:async()=>{throw refusal(status,'api.linkedin.com','{"message":"no"}');}});
 await assert.rejects(()=>run('linkedin_ads','results',{account:'1'},fail(401)),e=>/did not accept the token of this connection \(HTTP 401\)/.test(e.message)&&!e.message.includes('AQVfake'));
 await assert.rejects(()=>run('linkedin_ads','results',{account:'1'},fail(403)),/needs the permissions r_ads and r_ads_reporting/);
 await assert.rejects(()=>run('linkedin_ads','results',{account:'1'},fail(429)),/asked too much for now \(HTTP 429\)/);
 await assert.rejects(()=>run('linkedin_ads','results',{account:'1'},fail(426)),/no longer serves the version 202611/);
});

// ── TikTok Ads: GET …/open_api/v2.0/report/integrated/get/ ──
const ttExits=(o={})=>exitsOf({key:'tt-made-up-token',keyName:'TIKTOK_ADS_ACCESS_TOKEN',settings:{account:'7012345678901234567',currency:'usd'},...o});
const ttRow=(c,day,more={})=>({dimensions:{campaign_id:c,stat_time_day:day},metrics:{campaign_name:'Camp '+c,spend:'12.50',impressions:'1000',clicks:'40',conversion:'3',complete_payment:'2',total_complete_payment_rate:'80.00',...more}});
test('tiktok ads: the token goes in the Access-Token header; a row is a campaign and day; pages and 30-day parts are followed',async()=>{
 const d=all.tiktok_ads.describe;assert.deepEqual([d.per_user,d.key_name,d.base,d.account_settings,Object.keys(d.operations),d.sign_in],[true,'TIKTOK_ADS_ACCESS_TOKEN','https://business-api.tiktok.com',['account','currency?'],['results'],undefined]);
 assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='tiktok_ads')),[]);
 let x=ttExits({json:async url=>q(url).get('page')==='1'?{code:0,message:'OK',data:{list:[ttRow('11','2026-12-01'),ttRow('12','2026-12-01 00:00:00',{complete_payment:'-',total_complete_payment_rate:'-'})],page_info:{page:1,page_size:1000,total_number:3,total_page:2}}}
  :{code:0,data:{list:[ttRow('11','2026-12-02')],page_info:{page:2,total_page:2}}}});
 let r=await run('tiktok_ads','results',{from:'2026-12-01',to:'2026-12-07'},x);
 const u=new URL(x.calls[0].url);assert.equal(u.origin+u.pathname,'https://business-api.tiktok.com/open_api/v2.0/report/integrated/get/');
 assert.deepEqual([u.searchParams.get('advertiser_ids'),u.searchParams.get('dimensions'),u.searchParams.get('start_date'),u.searchParams.get('end_date'),u.searchParams.get('page_size')],['["7012345678901234567"]','["campaign_id","stat_time_day"]','2026-12-01','2026-12-07','1000']);
 assert.deepEqual(JSON.parse(u.searchParams.get('metrics')),['campaign_name','spend','impressions','clicks','conversion','complete_payment','total_complete_payment_rate']);
 assert.ok(x.calls.every(c=>c.o.headers['Access-Token']==='tt-made-up-token'&&c.o.noCache===true&&!c.url.includes('tt-made-up')));assert.equal(x.calls.length,2);
 assert.deepEqual(r.rows[0],{id:'7012345678901234567-11-2026-12-01',channel:'TikTok Ads',account_id:'7012345678901234567',campaign_id:'11',campaign:'Camp 11',date:'2026-12-01',spend:12.5,impressions:1000,clicks:40,conversions:3,purchases:2,purchase_value:80,currency:'USD'});
 assert.deepEqual([r.rows[1].date,r.rows[1].purchases,r.rows[1].purchase_value,r.rows.length],['2026-12-01',null,null,3]);
 x=ttExits({json:async()=>({code:0,data:{list:[],page_info:{total_page:1}}})});await run('tiktok_ads','results',{from:'2026-09-01',to:'2026-11-10'},x);
 assert.deepEqual(x.calls.map(c=>q(c.url).get('start_date')+'..'+q(c.url).get('end_date')),['2026-09-01..2026-09-30','2026-10-01..2026-10-30','2026-10-31..2026-11-10']);
 x=ttExits({json:async url=>JSON.parse(q(url).get('metrics')).includes('complete_payment')?{code:40002,message:'metrics not supported'}:{code:0,data:{list:[ttRow('11','2026-12-01',{complete_payment:undefined,total_complete_payment_rate:undefined})],page_info:{total_page:1}}}});
 r=await run('tiktok_ads','results',{from:'2026-12-01',to:'2026-12-01'},x);assert.deepEqual([x.calls.length,r.rows[0].spend,r.rows[0].purchases],[2,12.5,null],'refused the purchase figures, the report is asked again without them');
});
test('tiktok ads: no key, no account, a dead token, a missing permission and a rate limit each say so, and never show the token',async()=>{
 await assert.rejects(()=>run('tiktok_ads','results',{},exitsOf({keyName:'TIKTOK_ADS_ACCESS_TOKEN'})),/asked with a user's own key: ask through a connection \(connection\.connect\(\{source: "tiktok_ads"/);
 await assert.rejects(()=>run('tiktok_ads','results',{},ttExits({settings:{}})),/does not say its ad account/);
 const fail=code=>ttExits({json:async()=>({code,message:'no: tt-made-up-token'.replace('tt-made-up-token','…')})});
 await assert.rejects(()=>run('tiktok_ads','results',{},fail(40105)),e=>/did not accept the token of this connection \(code 40105\)/.test(e.message)&&!e.message.includes('tt-made-up'));
 await assert.rejects(()=>run('tiktok_ads','results',{},fail(40001)),/may not read the ad account 7012345678901234567 \(code 40001\)/);
 await assert.rejects(()=>run('tiktok_ads','results',{},fail(40100)),/asked too much for now \(code 40100\)/);
 await assert.rejects(()=>run('tiktok_ads','results',{},fail(50000)),/could not answer \(code 50000\)/);
});
