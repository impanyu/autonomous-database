import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// A warehouse of the user's own (Snowflake, BigQuery): none is asked here — the code runs against a stand-in for
// what the platform hands a source's code, whose answers are shaped like the publishers' documented ones. Nobody
// writes SQL: every statement is put together by the source from names checked against the catalogue, with every
// value apart. All tokens, accounts and projects below are made up.
const {at}=scratch('warehouses-test');
const lib=await at('sources/index'),{LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');
const all=lib.sourceLibrary();
const refusal=(status,host,detail)=>Object.assign(new Error('The source answered '+status),{status,host,detail});
const exitsOf=({key,keyName,settings={},json,post})=>{const calls=[];
 return {calls,settings,env:n=>n===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return json(url,o);},post:async(url,body,o)=>{calls.push({how:'post',url,body,o});return post(url,body,o);}}};};

test('the two warehouses are described as asked per user, and their descriptions hold',()=>{
 const sf=all.snowflake.describe,bq=all.bigquery.describe;
 assert.deepEqual([sf.per_user,sf.key_name,sf.base,sf.account_settings,sf.sign_in],[true,'SNOWFLAKE_ACCESS_TOKEN','https://{account}.snowflakecomputing.com',['database','warehouse?','schema?','role?'],undefined]);   // the account is in the address
 assert.deepEqual([bq.per_user,bq.key_name,bq.base,bq.account_settings,bq.sign_in.scopes],[true,'BIGQUERY_ACCESS_TOKEN','https://bigquery.googleapis.com',['project','dataset?','location?','max_gb?'],['https://www.googleapis.com/auth/bigquery.readonly']]);
 for(const id of ['snowflake','bigquery']){assert.deepEqual(Object.keys(all[id].describe.operations).sort(),['columns','rows','tables']);assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id===id)),[]);}
});

// ── Snowflake: POST …/api/v2/statements; GET …/statements/<handle>[?partition=n] ──
const SF_COLS=[['ID','NUMBER','NO',1],['EMAIL','TEXT','YES',2],['TOTAL','NUMBER','YES',3],['CREATED_AT','TIMESTAMP_TZ','YES',4],['DAY','DATE','YES',5],['odd"name','TEXT','YES',6]];
const meta=(types,parts=[1])=>({numRows:1,format:'jsonv2',rowType:types.map(([name,type,scale=0])=>({name,type,scale})),partitionInfo:parts.map(rowCount=>({rowCount}))});
const sfExits=(o={})=>exitsOf({key:'pat-made-up',keyName:'SNOWFLAKE_ACCESS_TOKEN',settings:{account:'MyOrg-My_Account',database:'SALES',warehouse:'WH'},...o});
const sfPost=(more={})=>async(url,body)=>{const st=body.statement;
 if(/information_schema\.tables/.test(st))return {statementHandle:'h0',resultSetMetaData:meta([['TABLE_SCHEMA','text'],['TABLE_NAME','text'],['TABLE_TYPE','text'],['ROW_COUNT','fixed']]),data:[['PUBLIC','ORDERS','BASE TABLE','1200'],['MART','BY_MONTH','VIEW',null]]};
 if(/information_schema\.columns/.test(st))return {statementHandle:'h1',resultSetMetaData:meta([]),data:body.bindings['1'].value==='PUBLIC'&&body.bindings['2'].value==='ORDERS'?SF_COLS:[]};
 return more.rows?more.rows(body):{statementHandle:'h2',resultSetMetaData:meta([['ID','fixed'],['TOTAL','fixed',2],['CREATED_AT','timestamp_tz'],['DAY','date']]),data:[['1','19.90','2026-12-01 10:00:00.000 +0000','2026-12-01'],['2',null,'1764583200.000000000 1440','20423']]};};
test('snowflake: tables, columns and rows are asked with statements put together here — names quoted, values bound, the token in a header',async()=>{
 const x=sfExits({post:sfPost()});
 const t=await all.snowflake.run('tables',{},x);
 assert.deepEqual(t.rows,[{schema:'PUBLIC',table:'ORDERS',name:'ORDERS',kind:'table',about_rows:1200},{schema:'MART',table:'BY_MONTH',name:'MART.BY_MONTH',kind:'view',about_rows:null}]);
 const c0=x.calls[0];assert.equal(c0.url,'https://myorg-my-account.snowflakecomputing.com/api/v2/statements');assert.equal(c0.o.headers.Authorization,'Bearer pat-made-up');
 assert.deepEqual([c0.body.database,c0.body.warehouse,c0.body.schema,c0.body.timeout,c0.body.parameters.timezone,c0.body.parameters.date_output_format],['SALES','WH',undefined,60,'UTC','YYYY-MM-DD']);
 const cols=await all.snowflake.run('columns',{table:'orders'},x);       // written without capitals: looked for in capitals too
 assert.deepEqual(cols.rows[2],{column:'TOTAL',type:'NUMBER',may_be_empty:true,position:3});assert.deepEqual(x.calls.at(-1).body.bindings,{1:{type:'TEXT',value:'PUBLIC'},2:{type:'TEXT',value:'ORDERS'}});
 const r=await all.snowflake.run('rows',{table:'ORDERS',columns:['id','TOTAL','CREATED_AT','DAY'],where_column:'EMAIL',where_value:"a'; drop table x; --",since_column:'CREATED_AT',since:'2026-12-01',order_by:'-CREATED_AT',count:2},x);
 const last=x.calls.at(-1).body;
 assert.equal(last.statement,'select "ID", "TOTAL", "CREATED_AT", "DAY" from "PUBLIC"."ORDERS" where cast("EMAIL" as varchar) = ? and "CREATED_AT" >= ? order by "CREATED_AT" desc limit 2 offset 0');
 assert.deepEqual(last.bindings,{1:{type:'TEXT',value:"a'; drop table x; --"},2:{type:'TEXT',value:'2026-12-01'}});
 assert.deepEqual(r.rows,[{ID:1,TOTAL:19.9,CREATED_AT:'2026-12-01T10:00:00.000+00:00',DAY:'2026-12-01'},{ID:2,TOTAL:null,CREATED_AT:'2025-12-01T10:00:00.000Z',DAY:'2025-12-01'}]);
 await all.snowflake.run('rows',{table:'ORDERS',columns:['odd"name']},x);assert.ok(x.calls.at(-1).body.statement.startsWith('select "odd""name" from "PUBLIC"."ORDERS" limit 1000'));
 await assert.rejects(()=>all.snowflake.run('rows',{table:'ORDERS',columns:['ID; drop']},x),/has no column "ID; drop" \(columns\)\. It has: ID, EMAIL/);
 await assert.rejects(()=>all.snowflake.run('rows',{table:'ORDERS',where_column:'EMAIL'},x),/go together/);
 await assert.rejects(()=>all.snowflake.run('columns',{table:'nothing'},x),/no table "PUBLIC\.NOTHING" that this role may read/);
 assert.ok(x.calls.every(c=>!c.url.includes('pat-made-up')));
});
test('snowflake: a statement still running is asked again by its handle, further partitions are read, and each refusal says what to do',async()=>{
 let polls=0;const x=sfExits({post:sfPost({rows:()=>({code:'333334',message:'in progress',statementHandle:'slow'})}),
  json:async url=>url.endsWith('?partition=1')?{data:[['3']]}:++polls<2?{code:'333334',statementHandle:'slow'}:{statementHandle:'slow',resultSetMetaData:meta([['ID','fixed']],[2,1]),data:[['1'],['2']]}});
 const r=await all.snowflake.run('rows',{table:'ORDERS',columns:['ID']},x);assert.deepEqual(r.rows,[{ID:1},{ID:2},{ID:3}]);
 assert.deepEqual(x.calls.filter(c=>c.how==='json').map(c=>c.url.split('/api/v2/')[1]),['statements/slow','statements/slow','statements/slow?partition=1']);
 await assert.rejects(()=>all.snowflake.run('tables',{},exitsOf({keyName:'SNOWFLAKE_ACCESS_TOKEN',settings:{account:'a-b',database:'D'}})),/asked with a user's own key: ask through a connection \(connection\.connect\(\{source: "snowflake"/);
 await assert.rejects(()=>all.snowflake.run('tables',{},sfExits({settings:{database:'D'}})),/does not say its account/);
 await assert.rejects(()=>all.snowflake.run('tables',{},sfExits({settings:{account:'evil.example/x',database:'D'}})),/does not say its account/);
 await assert.rejects(()=>all.snowflake.run('tables',{},sfExits({settings:{account:'a-b'}})),/does not say its database/);
 const fail=status=>sfExits({post:async()=>{throw refusal(status,'a.snowflakecomputing.com','no');}});
 await assert.rejects(()=>all.snowflake.run('tables',{},fail(401)),e=>/did not accept the token of this connection \(HTTP 401\)/.test(e.message)&&!e.message.includes('pat-made-up'));
 await assert.rejects(()=>all.snowflake.run('tables',{},fail(422)),/could not answer \(HTTP 422\).*"warehouse", "role"/);
 await assert.rejects(()=>all.snowflake.run('tables',{},fail(429)),/asked too much for now/);
 await assert.rejects(()=>all.snowflake.run('tables',{},fail(408)),/longer than a minute/);
});

// ── BigQuery: GET …/datasets, …/tables, …/tables/<t>, …/tables/<t>/data; POST …/queries; GET …/queries/<job> ──
const FIELDS=[{name:'id',type:'INTEGER',mode:'REQUIRED'},{name:'email',type:'STRING',mode:'NULLABLE'},{name:'total',type:'NUMERIC'},{name:'paid',type:'BOOLEAN'},{name:'created_at',type:'TIMESTAMP'},{name:'tags',type:'STRING',mode:'REPEATED'},{name:'buyer',type:'RECORD',fields:[{name:'name',type:'STRING'},{name:'age',type:'INTEGER'}]}];
const row=i=>({f:[{v:String(i)},{v:'a'+i+'@example.org'},{v:'19.90'},{v:'true'},{v:'1764583200000000'},{v:[{v:'x'},{v:'y'}]},{v:{f:[{v:'Ann'},{v:'41'}]}}]});
const bqExits=(o={})=>exitsOf({key:'ya29.made-up',keyName:'BIGQUERY_ACCESS_TOKEN',settings:{project:'my-project',dataset:'sales'},...o});
const bqJson=(type='TABLE')=>async url=>{const u=new URL(url),p=u.pathname.split('/bigquery/v2/projects/my-project')[1];
 if(p==='/datasets')return {datasets:[{datasetReference:{datasetId:'sales'}},{datasetReference:{datasetId:'mart'}}]};
 if(p==='/datasets/sales/tables')return {tables:[{tableReference:{tableId:'orders'},type:'TABLE'},{tableReference:{tableId:'by_month'},type:'VIEW'}]};
 if(p==='/datasets/mart/tables')return {tables:[{tableReference:{tableId:'ext'},type:'EXTERNAL'}]};
 if(p==='/datasets/sales/tables/orders')return {type,schema:{fields:FIELDS},numRows:'3'};
 if(p==='/datasets/sales/tables/orders/data'){const sel=u.searchParams.get('selectedFields').split(','),keep=r=>({f:r.f.filter((_,i)=>sel.includes(FIELDS[i].name))});return u.searchParams.get('pageToken')?{rows:[keep(row(3))]}:{rows:[keep(row(1)),keep(row(2))],pageToken:'p2'};}
 if(p==='/queries/job1')return u.searchParams.get('pageToken')?{jobComplete:true,rows:[{f:[{v:'9'},{v:'1764583200000000'}]}]}:{jobComplete:true,schema:{fields:[FIELDS[0],FIELDS[4]]},rows:[{f:[{v:'8'},{v:'1.7645832E9'}]}],pageToken:'q2'};
 throw refusal(404,'bigquery.googleapis.com','notFound');};
test('bigquery: a table read whole runs no query; values are read by the schema\'s type',async()=>{
 const x=bqExits({json:bqJson()});
 assert.deepEqual((await all.bigquery.run('tables',{},x)).rows,[{schema:'sales',table:'orders',name:'orders',kind:'table',about_rows:null},{schema:'sales',table:'by_month',name:'by_month',kind:'view',about_rows:null}]);
 const wide=bqExits({settings:{project:'my-project'},json:bqJson()});assert.deepEqual((await all.bigquery.run('tables',{},wide)).rows.map(r=>r.name+' '+r.kind),['sales.orders table','sales.by_month view','mart.ext external']);
 const cols=await all.bigquery.run('columns',{table:'orders'},x);assert.deepEqual([cols.rows[0],cols.rows[5]],[{column:'id',type:'INTEGER',may_be_empty:false,position:1},{column:'tags',type:'REPEATED STRING',may_be_empty:true,position:6}]);
 const r=await all.bigquery.run('rows',{table:'sales.orders',count:3},x);
 assert.equal(x.calls.filter(c=>c.how==='post').length,0,'no query ran');assert.equal(r.rows.length,3);
 assert.deepEqual(r.rows[0],{id:1,email:'a1@example.org',total:19.9,paid:true,created_at:'2025-12-01T10:00:00.000Z',tags:'["x","y"]',buyer:'{"name":"Ann","age":41}'});
 const data=x.calls.filter(c=>c.url.includes('/data?')).map(c=>new URL(c.url).searchParams);assert.deepEqual([data[0].get('formatOptions.useInt64Timestamp'),data[0].get('maxResults'),data[1].get('pageToken'),data[1].get('maxResults')],['true','3','p2','1']);
 const some=await all.bigquery.run('rows',{table:'orders',columns:['created_at','id'],count:1},x);assert.deepEqual(some.rows,[{created_at:'2025-12-01T10:00:00.000Z',id:1}]);
 assert.ok(x.calls.every(c=>!c.url.includes('ya29')&&c.o.headers.Authorization==='Bearer ya29.made-up'&&c.o.noCache===true));
});
test('bigquery: a condition or an order runs one query — names between backticks, values as named parameters, a ceiling on what it may bill — and its pages are read from the same job',async()=>{
 const x=bqExits({settings:{project:'my-project',dataset:'sales',location:'EU',max_gb:'2'},json:bqJson(),post:async()=>({jobComplete:false,jobReference:{projectId:'my-project',jobId:'job1',location:'EU'}})});
 const r=await all.bigquery.run('rows',{table:'orders',columns:['id','created_at'],where_column:'email',where_value:"a'; drop table x; --",since_column:'created_at',since:'2026-12-01',order_by:'-created_at',count:5},x);
 const posts=x.calls.filter(c=>c.how==='post');assert.equal(posts.length,1);const b=posts[0].body;assert.equal(posts[0].url,'https://bigquery.googleapis.com/bigquery/v2/projects/my-project/queries');
 assert.equal(b.query,'select `id`, `created_at` from `my-project.sales.orders` where cast(`email` as STRING) = @w and `created_at` >= cast(@s as TIMESTAMP) order by `created_at` desc limit 5');
 assert.deepEqual([b.useLegacySql,b.parameterMode,b.maximumBytesBilled,b.location,b.formatOptions],[false,'NAMED','2000000000','EU',{useInt64Timestamp:true}]);
 assert.deepEqual(b.queryParameters,[{name:'w',parameterType:{type:'STRING'},parameterValue:{value:"a'; drop table x; --"}},{name:'s',parameterType:{type:'STRING'},parameterValue:{value:'2026-12-01'}}]);
 assert.deepEqual(r.rows,[{id:8,created_at:'2025-12-01T10:00:00.000Z'},{id:9,created_at:'2025-12-01T10:00:00.000Z'}]);
 const again=x.calls.filter(c=>c.url.includes('/queries/job1')).map(c=>new URL(c.url).searchParams);assert.deepEqual([again.length,again[0].get('location'),again[1].get('pageToken')],[2,'EU','q2']);
 const view=bqExits({json:bqJson('VIEW'),post:async(_u,body)=>({jobComplete:true,schema:{fields:[FIELDS[0]]},rows:[{f:[{v:'1'}]}],jobReference:{jobId:'j'},q:body.query})});
 await all.bigquery.run('rows',{table:'orders',columns:['id']},view);assert.equal(view.calls.filter(c=>c.how==='post')[0].body.maximumBytesBilled,'10000000000','a view always runs a query, under the usual ceiling');
 await assert.rejects(()=>all.bigquery.run('rows',{table:'orders',columns:['id`; drop']},x),/has no column/);
 await assert.rejects(()=>all.bigquery.run('rows',{table:'orders',since_column:'buyer',since:'1'},x),/since_column is a column of dates, moments, numbers or text; "buyer" is RECORD/);
 await assert.rejects(()=>all.bigquery.run('rows',{table:'sales.or`ders'},x),/named "dataset\.table"/);
});
test('bigquery: no sign-in, no project, no dataset, and each of Google\'s refusals say what to do, never showing the token',async()=>{
 await assert.rejects(()=>all.bigquery.run('tables',{},exitsOf({keyName:'BIGQUERY_ACCESS_TOKEN',settings:{project:'my-project'}})),/asked with a user's own account: ask through a connection \(connection\.begin\(\{source: "bigquery"/);
 await assert.rejects(()=>all.bigquery.run('tables',{},bqExits({settings:{}})),/does not say its project/);
 await assert.rejects(()=>all.bigquery.run('columns',{table:'orders'},bqExits({settings:{project:'my-project'}})),/Say the dataset with the table/);
 const fail=(status,detail)=>bqExits({json:async()=>{throw refusal(status,'bigquery.googleapis.com',detail);}});
 await assert.rejects(()=>all.bigquery.run('columns',{table:'orders'},fail(401,'unauthenticated')),e=>/signs in again/.test(e.message)&&!e.message.includes('ya29'));
 await assert.rejects(()=>all.bigquery.run('columns',{table:'orders'},fail(403,'accessDenied')),/may not read table "sales\.orders" \(HTTP 403\).*BigQuery Data Viewer/);
 await assert.rejects(()=>all.bigquery.run('columns',{table:'orders'},fail(403,'rateLimitExceeded')),/asked too much for now/);
 await assert.rejects(()=>all.bigquery.run('columns',{table:'orders'},fail(403,'billingNotEnabled')),/has no billing/);
 await assert.rejects(()=>all.bigquery.run('columns',{table:'orders'},fail(404,'notFound')),/knows no table "sales\.orders"/);
});
