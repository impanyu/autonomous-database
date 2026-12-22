import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The SEC source's two business questions — find a company, and its yearly figures — against a stand-in shaped like
// EDGAR's company_tickers.json and companyfacts: the right concept for each year, annual reports only, the later
// filing where a year was restated.
const {at}=scratch('sec-test');const lib=await at('sources/index');const all=lib.sourceLibrary();
const f=(start,end,val,form,filed,accn='a')=>({...(start?{start}:{}),end,val,form,filed,accn,fy:Number(end.slice(0,4)),fp:'FY'});
const FACTS={entityName:'Shop Co',facts:{'us-gaap':{
 Revenues:{units:{USD:[f('2023-02-01','2024-01-31',900,'10-K','2024-03-20'),f('2022-02-01','2023-01-31',800,'10-K','2023-03-20'),f('2022-02-01','2023-01-31',810,'10-K','2024-03-20'),   // restated a year later
   f('2023-11-01','2024-01-31',260,'10-K','2024-03-20'),f('2023-02-01','2023-04-30',200,'10-Q','2023-06-01'),f('2023-02-01','2024-01-31',999,'8-K','2024-02-20')]}},
 SalesRevenueNet:{units:{USD:[f('2021-02-01','2022-01-31',700,'10-K','2022-03-20'),f('2022-02-01','2023-01-31',1,'10-K','2023-03-20')]}},                                      // the older name: used only where the usual one has no year
 NetIncomeLoss:{units:{USD:[f('2023-02-01','2024-01-31',90,'10-K','2024-03-20'),f('2022-02-01','2023-01-31',-40,'10-K','2023-03-20'),f('2021-02-01','2022-01-31',70,'10-K','2022-03-20'),f('2023-02-01','2024-01-31',95,'DEF 14A','2024-05-01')]}},
 Assets:{units:{USD:[f(null,'2024-01-31',5000,'10-K','2024-03-20'),f(null,'2023-01-31',4500,'10-K','2023-03-20'),f(null,'2023-10-31',4900,'10-Q','2023-12-01')]}},
 EarningsPerShareDiluted:{units:{'USD/shares':[f('2023-02-01','2024-01-31',1.25,'10-K','2024-03-20')]}}}}};
const TICKERS={0:{cik_str:1234,ticker:'SHOP',title:'Shop Co'},1:{cik_str:354950,ticker:'HD',title:'HOME DEPOT, INC.'},2:{cik_str:99,ticker:'HDX',title:'Other Depot Holdings'}};
const exits=()=>{const calls=[];return {calls,settings:{},env:n=>n==='SEC_USER_AGENT'?'Test desk test@example.org':undefined,http:{json:async(url,o)=>{calls.push({url,o});
  if(url==='https://www.sec.gov/files/company_tickers.json')return TICKERS;if(url==='https://data.sec.gov/api/xbrl/companyfacts/CIK0000001234.json')return FACTS;throw Object.assign(new Error('HTTP 404'),{status:404});}}};};

test('a company is found by its ticker or by words of its name',async()=>{
 const x=exits();assert.deepEqual((await all.sec.run('lookup',{query:'hd'},x)).rows.map(r=>r.ticker),['HD']);
 assert.deepEqual((await all.sec.run('lookup',{query:'depot'},x)).rows.map(r=>[r.ticker,r.cik]),[['HD',354950],['HDX',99]]);assert.equal(x.calls[0].o.headers['User-Agent'],'Test desk test@example.org');
});
test('yearly figures: from annual reports only, the usual concept first, a restated year as last reported',async()=>{
 const x=exits();const r=await all.sec.run('financials',{ticker:'shop'},x);assert.equal(r.company,'Shop Co');assert.equal(r.cik,1234);assert.match(r.filings,/CIK=0000001234&type=10-K/);
 assert.deepEqual(r.rows.map(y=>[y.fiscal_year_end,y.revenue,y.net_income,y.assets,y.eps_diluted,y.liabilities]),[['2024-01-31',900,90,5000,1.25,null],['2023-01-31',810,-40,4500,null,null],['2022-01-31',700,70,null,null,null]]);
 assert.deepEqual(r.rows.map(y=>y.taken_from.revenue),['Revenues','Revenues','SalesRevenueNet']);assert.deepEqual([r.rows[0].currency,r.rows[0].form,r.rows[0].filed],['USD','10-K','2024-03-20']);
 assert.equal((await all.sec.run('financials',{cik:1234,years:1},x)).rows.length,1);
 await assert.rejects(()=>all.sec.run('financials',{ticker:'NOPE'},x),/No listed company has the ticker "NOPE"/);await assert.rejects(()=>all.sec.run('financials',{},x),/Give a ticker/);
});
test('one concept of a company: the value of a period is what the periodic report gave, not what a proxy statement repeated',async()=>{
 const one={entityName:'Shop Co',units:{USD:[{start:'2023-02-01',end:'2024-01-31',val:90,form:'10-K',filed:'2024-03-20',fy:2023,fp:'FY'},{start:'2023-02-01',end:'2024-01-31',val:95,form:'DEF 14A',filed:'2024-05-01',fy:2023,fp:'FY',frame:'CY2023'},
  {start:'2022-02-01',end:'2023-01-31',val:-40,form:'10-K',filed:'2023-03-20',fy:2022,fp:'FY',frame:'CY2022'},{start:'2021-02-01',end:'2022-01-31',val:71,form:'DEF 14A',filed:'2022-05-01',fy:2021,fp:'FY',frame:'CY2021'}]}};
 const x={settings:{},env:()=>undefined,http:{json:async()=>one}};const r=await all.sec.run('company',{cik:1234,concept:'NetIncomeLoss'},x);
 assert.deepEqual(r.rows.map(y=>[y.period,y.value,y.form]),[['CY2023',90,'10-K'],['CY2022',-40,'10-K'],['CY2021',71,'DEF 14A']]);
});
