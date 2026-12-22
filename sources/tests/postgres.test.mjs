import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// A database of the user's own (PostgreSQL): no database is asked here — the code runs against a stand-in for the
// door the platform hands it, which records each question. Nobody writes SQL: the questions are put together by the
// source from names checked against the catalogue, with every value apart.
const {at}=scratch('postgres-test');
const lib=await at('sources/index'),{LIBRARY_SPECS}=await at('sources/registry'),{specProblems}=await at('sources/spec');
const all=lib.sourceLibrary();
const COLUMNS=[['id','integer','NO'],['email','text','YES'],['total','numeric','YES'],['status','text','YES'],['created_at','timestamp with time zone','YES'],['meta','jsonb','YES'],['odd"name','text','YES']];
const exitsOf=(settings={host:'db.example.com',database:'shop',user:'reader'},key='pw',keyName='OWN_POSTGRES_PASSWORD',home='public')=>{const asked=[],opened=[];let closed=0;
 return {asked,opened,closed:()=>closed,settings,env:n=>n===keyName?key:undefined,http:{},
  sql:async at=>{opened.push(at);return {close:async()=>{closed++;},ask:async(text,values=[])=>{asked.push({text,values});
   if(/information_schema\.tables/.test(text))return [{table_schema:home,table_name:'orders',table_type:'BASE TABLE',about_rows:'1200'},{table_schema:'sales',table_name:'by_month',table_type:'VIEW',about_rows:null}];
   if(/information_schema\.columns/.test(text))return values[1]==='orders'&&values[0]===home?COLUMNS.map(([column_name,data_type,is_nullable],i)=>({column_name,data_type,is_nullable,ordinal_position:i+1})):[];
   const m=/limit (\d+) offset (\d+)/.exec(text),n=Number(m[1]),off=Number(m[2]);const total=7000;
   return Array.from({length:Math.max(0,Math.min(n,total-off))},(_,i)=>({id:off+i+1,email:'a'+(off+i)+'@example.org',total:'19.90',status:'paid',created_at:new Date('2026-12-01T10:00:00Z'),meta:{tags:['x']},'odd"name':null}));}};}};};

test('the source is described as asked per user, and its description holds',()=>{
 const d=all.postgres.describe;assert.equal(d.per_user,true);assert.equal(d.key_name,'OWN_POSTGRES_PASSWORD');assert.equal(d.base,'https://{host}');assert.deepEqual(d.account_settings,['database','user','port?','schema?','tls?']);
 assert.deepEqual(Object.keys(d.operations).sort(),['columns','rows','tables']);assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='postgres')),[]);
});

test('tables and columns are read from the database\'s own catalogue; the connection is closed after each question',async()=>{
 const x=exitsOf({host:'db.example.com',database:'shop',user:'reader',port:'6543',tls:'encrypted'});
 const t=await all.postgres.run('tables',{},x);assert.deepEqual(t.rows,[{schema:'public',table:'orders',name:'orders',kind:'table',about_rows:1200},{schema:'sales',table:'by_month',name:'sales.by_month',kind:'view',about_rows:null}]);
 assert.deepEqual(x.opened[0],{engine:'postgres',host:'db.example.com',port:6543,database:'shop',user:'reader',password:'pw',tls:'encrypted'});assert.equal(x.closed(),1);
 const c=await all.postgres.run('columns',{table:'orders'},x);assert.deepEqual(c.rows[2],{column:'total',type:'numeric',may_be_empty:true,position:3});assert.equal(x.closed(),2);
 await assert.rejects(()=>all.postgres.run('columns',{table:'nothing'},x),/no table "public\.nothing" that this user may read/);assert.equal(x.closed(),3);
 await assert.rejects(()=>all.postgres.run('tables',{},exitsOf({host:'db.example.com'})),/does not say its database/);
 await assert.rejects(()=>all.postgres.run('tables',{},exitsOf(undefined,'')),/asked with a user's own account/);
});

test('rows are asked by names checked against the catalogue, values apart; what is not a column is refused before anything is asked',async()=>{
 const x=exitsOf();const r=await all.postgres.run('rows',{table:'orders',columns:['id','total','created_at','meta'],where_column:'status',where_value:"paid' or 1=1 --",since_column:'created_at',since:'2026-12-01',order_by:'-created_at',count:3},x);
 assert.deepEqual(r.rows[0],{id:1,total:19.9,created_at:'2026-12-01T10:00:00.000Z',meta:'{"tags":["x"]}'});assert.equal(r.rows.length,3);
 const asked=x.asked[1];assert.equal(asked.text,'select "id", "total", "created_at", "meta" from "public"."orders" where "status"::text = $1 and "created_at" >= $2 order by "created_at" desc limit 3 offset 0');
 assert.deepEqual(asked.values,["paid' or 1=1 --",'2026-12-01']);        // a value never becomes part of the question
 for(const bad of [{columns:['id','password; drop table orders']},{where_column:'x"; --',where_value:'1'},{order_by:'-nothing'},{since_column:'1=1',since:'0'}]){const y=exitsOf();
  await assert.rejects(()=>all.postgres.run('rows',{table:'orders',...bad},y),/has no column/);assert.equal(y.asked.length,1);}
 await assert.rejects(()=>all.postgres.run('rows',{table:'orders',where_column:'status'},exitsOf()),/where_column and where_value go together/);
 // a name with a quote in it is still one name
 const z=exitsOf();await all.postgres.run('rows',{table:'orders',columns:['odd"name'],count:1},z);assert.match(z.asked[1].text,/^select "odd""name" from "public"\."orders" limit 1 offset 0$/);
 // many rows come a part at a time
 const big=exitsOf();const all7=await all.postgres.run('rows',{table:'orders',columns:['id'],order_by:'id',count:20000},big);assert.equal(all7.rows.length,7000);
 assert.deepEqual(big.asked.slice(1).map(a=>/limit \d+ offset \d+/.exec(a.text)[0]),['limit 5000 offset 0','limit 5000 offset 5000']);assert.equal(big.closed(),1);
});

test('MySQL is asked the same way, in its own words: names in backticks, a value\'s place a question mark, the database as the schema',async()=>{
 const d=all.mysql.describe;assert.equal(d.per_user,true);assert.equal(d.key_name,'OWN_MYSQL_PASSWORD');assert.deepEqual(specProblems(LIBRARY_SPECS.find(s=>s.id==='mysql')),[]);
 const my=()=>exitsOf({host:'db.example.com',database:'shop',user:'reader'},'pw','OWN_MYSQL_PASSWORD','shop');
 const x=my();const t=await all.mysql.run('tables',{},x);assert.equal(x.opened[0].engine,'mysql');assert.equal(t.rows[0].name,'orders');assert.equal(t.rows[1].name,'sales.by_month');
 const y=my();const r=await all.mysql.run('rows',{table:'orders',columns:['id','total'],where_column:'status',where_value:'paid',since_column:'created_at',since:'2026-12-01',order_by:'-id',count:2},y);
 assert.deepEqual(r.rows[0],{id:1,total:19.9});assert.deepEqual(y.asked[0].values,['shop','orders']);
 assert.equal(y.asked[1].text,'select `id`, `total` from `shop`.`orders` where cast(`status` as char) = ? and `created_at` >= ? order by `id` desc limit 2 offset 0');assert.deepEqual(y.asked[1].values,['paid','2026-12-01']);
 await assert.rejects(()=>all.mysql.run('rows',{table:'orders',columns:['id`; drop table orders; --']},my()),/has no column/);
 await assert.rejects(()=>all.mysql.run('tables',{},exitsOf(undefined,'pw')),/asked with a user's own account/);       // the other engine's key is not this one's
});

test('a platform brings the database in, is told the account\'s settings on connecting, and asks it through its own door',async()=>{
 process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
 const app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
 app.install({sources:all});const db=await openDb({memory:true});
 try{const ina=layers.callerFor('io_in','user:ina'),amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'};
  assert.deepEqual(await o.callTool(db,ina,'source.install',{ids:['postgres','mysql']}),{created:2,updated:0,same:0});
  await assert.rejects(()=>o.callTool(db,amy,'connection.connect',{source:'postgres',secret:'a-password-123',settings:{host:'db.example.com'}}),/needs \{settings: \{"database": "…"\}\}: it is told database, user, port\?, schema\?, tls\?/);
  const mine=await o.callTool(db,amy,'connection.mine',{});assert.deepEqual(mine.offered.find(x=>x.id==='postgres').needs,['host','database','user','port?','schema?','tls?']);
  // a private address is never connected to, whoever asks
  await o.callTool(db,amy,'connection.connect',{source:'postgres',secret:'a-password-123',settings:{host:'10.0.0.5',database:'shop_prod',user:'read_only'}});
  await assert.rejects(()=>o.callTool(db,layers.callerFor('work','user:admin'),'source.ask',{id:'postgres',operation:'tables',connection:'postgres.amy'}),/10\.0\.0\.5 is on this machine or a private network: only a database at a public address is connected to/);
 }finally{await db.close();}
});

// A real PostgreSQL, spoken to over the wire by the platform's own door: the engine the platform's tests run on
// (PGlite), behind a small listener that passes the protocol's bytes through. What the source asks is then answered
// by PostgreSQL itself — its catalogue, its types, its refusal of a write in a read-only session.
test('the source\'s questions are answered by a real PostgreSQL through the platform\'s door',async()=>{
 process.env.PLATFORM_LOCAL_SOURCES='on';
 const {PGlite}=await import('@electric-sql/pglite');const {createServer}=await import('node:net');const pgl=new PGlite();
 await pgl.exec(`create table orders (id serial primary key, email text, total numeric(10,2), status text, created_at timestamptz, meta jsonb, big bigint);
  insert into orders (email,total,status,created_at,meta,big) select 'a'||g||'@example.org', (g*1.5)::numeric(10,2), case when g%3=0 then 'refunded' else 'paid' end, timestamptz '2026-11-01 00:00+00' + g*interval '1 day', jsonb_build_object('n',g), 9007199254740993 from generate_series(1,40) g;
  create schema sales; create view sales.by_status as select status, count(*)::int as n from orders group by status;`);
 const server=createServer(sock=>{let chain=Promise.resolve();sock.on('data',d=>{chain=chain.then(async()=>{const out=await pgl.execProtocolRaw(new Uint8Array(d));if(!sock.destroyed)sock.write(out);}).catch(()=>sock.destroy());});sock.on('error',()=>{});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const src=await at('platform/sources');const real=src.exitsFor(all.postgres,[],{},{});
  const exits={...real,settings:{host:'127.0.0.1',port:String(server.address().port),database:'postgres',user:'postgres'},env:n=>n==='OWN_POSTGRES_PASSWORD'?'pw':undefined};
  const t=await all.postgres.run('tables',{},exits);assert.deepEqual(t.rows.map(r=>[r.name,r.kind]),[['orders','table'],['sales.by_status','view']]);
  const c=await all.postgres.run('columns',{table:'orders'},exits);assert.deepEqual(c.rows.map(r=>r.column+':'+r.type),['id:integer','email:text','total:numeric','status:text','created_at:timestamp with time zone','meta:jsonb','big:bigint']);
  const r=await all.postgres.run('rows',{table:'orders',columns:['id','total','created_at','meta','big'],where_column:'status',where_value:'paid',since_column:'created_at',since:'2026-12-01',order_by:'-id',count:3},exits);
  assert.deepEqual(r.rows[0],{id:40,total:60,created_at:'2026-12-11T00:00:00.000Z',meta:'{"n":40}',big:'9007199254740993'});assert.equal(r.rows.length,3);       // a number too large to hold exactly stays text
  assert.deepEqual((await all.postgres.run('rows',{table:'sales.by_status',order_by:'status'},exits)).rows,[{status:'paid',n:27},{status:'refunded',n:13}]);
  await assert.rejects(()=>all.postgres.run('rows',{table:'orders',where_column:'id; drop table orders',where_value:'1'},exits),/has no column/);
  // the session is read-only: PostgreSQL itself refuses a write
  const door=await real.sql({engine:'postgres',host:'127.0.0.1',port:server.address().port,database:'postgres',user:'postgres',password:'pw'});
  await assert.rejects(()=>door.ask('delete from orders'),/read-only transaction/);assert.equal((await door.ask('select count(*)::int as n from orders'))[0].n,40);await door.close();
 }finally{server.close();await pgl.close();}
});
