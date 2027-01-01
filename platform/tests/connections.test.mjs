import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {scratch} from './_emit.mjs';
// A user's own account at a source (connections.ts): the key is kept sealed and never shown, the source is asked with
// it, and what comes through is that user's alone to read.
process.env.PLATFORM_LOCAL_SOURCES='on';process.env.PLATFORM_SECRET_KEY='a-test-master-key-of-enough-length';
const {at}=scratch('connections-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});
const boss=layers.callerFor('work','user:admin'),ina=layers.callerFor('io_in','user:ina'),dana=layers.callerFor('data','user:dana');
const member=id=>({writes:[],sees:['io_out'],by:'user:'+id,user:id});const amy=member('amy'),bob=member('bob');
const call=(c,tool,args)=>o.callTool(db,c,tool,args);
// A stand-in for a shop platform: each shop has its own orders, and answers only its own token.
const SHOPS={'amy-shop':{token:'amy-token-123456',orders:[{number:1001,total:20,buyer:'Kim'},{number:1002,total:35,buyer:'Lee'}]},'bob-shop':{token:'bob-token-654321',orders:[{number:1001,total:99,buyer:'Max'}]}};
const seen=[];const server=createServer((req,res)=>{const u=new URL(req.url,'http://x');const [,shop,what]=u.pathname.split('/');seen.push(req.headers['x-shop-token']);
 const send=(code,body)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(body));};
 const s=SHOPS[shop];if(!s||what!=='orders')return send(404,{});if(req.headers['x-shop-token']!==s.token)return send(401,{error:'no'});send(200,{orders:s.orders});});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/{shop}';
test.after(async()=>{server.close();await db.close();});

test('a source asked per user names a setting of the account in its address; another source may not',async()=>{
 await assert.rejects(()=>call(ina,'source.create',{id:'plain',data:{base},reason:'a plain source'}),/Only a source asked per user/);
 await call(boss,'source.create',{id:'shop',data:{title:'Shop platform',base,per_user:true,key_in:'header:X-Shop-Token',licence:'the user\'s own data',status:'on',operations:{orders:{path:'/orders',rows:'orders'}}},reason:'a shop platform'});
 await assert.rejects(()=>call(ina,'source.ask',{id:'shop',operation:'orders'}),/asked with a user's own account/);
});
test('a person connects their own account; the key is sealed, never shown, and nobody writes a connection by hand',async()=>{
 await assert.rejects(()=>call(amy,'connection.connect',{source:'shop',secret:SHOPS['amy-shop'].token}),/needs \{settings: \{"shop"/);
 await assert.rejects(()=>call(amy,'connection.connect',{source:'shop',secret:'x'.repeat(20),settings:{shop:'a/b'}}),/settings are plain names/);
 await assert.rejects(()=>call(amy,'connection.connect',{source:'shop',secret:SHOPS['bob-shop'].token,settings:{shop:'bob-shop'},user:'bob'}),/only an administrator connects one for another user/);
 await assert.rejects(()=>call({...ina,by:'agent:io_in'},'connection.connect',{source:'shop',secret:'x'.repeat(20),settings:{shop:'s'}}),/Only a person connects/);
 const r=await call(amy,'connection.connect',{source:'shop',secret:SHOPS['amy-shop'].token,settings:{shop:'amy-shop'}});assert.equal(r.connected.id,'shop.amy');
 await call(boss,'connection.connect',{source:'shop',secret:SHOPS['bob-shop'].token,settings:{shop:'bob-shop'},user:'bob'});
 assert.ok(!JSON.stringify(r).includes(SHOPS['amy-shop'].token));
 const everything=JSON.stringify([(await db.query('select * from objects')).rows,(await db.query('select * from secrets')).rows,(await db.query('select * from object_changes').catch(()=>({rows:[]}))).rows]);
 assert.ok(!everything.includes('amy-token')&&!everything.includes('bob-token'),'a key is stored in the clear');
 assert.deepEqual((await call(amy,'connection.mine',{})).rows.map(x=>x.id),['shop.amy']);assert.deepEqual((await call(boss,'connection.mine',{})).rows.map(x=>x.id),['shop.amy','shop.bob']);
 await assert.rejects(()=>call(ina,'connection.create',{id:'shop.eve',data:{source:'shop',user:'eve'},reason:'by hand'}),/made by its user/);
 await assert.rejects(()=>call(ina,'connection.update',{id:'shop.amy',data:{user:'eve'},reason:'take it'}),/made by its user/);
});
test('the source is asked with the user\'s key at the user\'s address, and the answer is not kept for anyone else',async()=>{
 const a=await call(boss,'source.ask',{id:'shop',operation:'orders',connection:'shop.amy'});assert.deepEqual([a.total,a.readers,a.rows[0].buyer],[2,['amy'],'Kim']);
 const b=await call(boss,'source.ask',{id:'shop',operation:'orders',connection:'shop.bob'});assert.deepEqual([b.total,b.readers,b.rows[0].buyer],[1,['bob'],'Max']);
 assert.deepEqual(seen.slice(-2),[SHOPS['amy-shop'].token,SHOPS['bob-shop'].token]);
 await assert.rejects(()=>call(boss,'source.ask',{id:'shop',operation:'orders',connection:'shop.nobody'}),/No connection/);
});
test('a feed through a connection: the objects are the user\'s alone to read and named after them',async()=>{
 await call(dana,'class.define',{reason:'orders',source:'class order {\n  @layer data\n  number: number\n  total: number\n  buyer: text, searchable\n}'});

 for(const u of ['amy','bob'])await call(dana,'feed.create',{id:'orders-'+u,data:{class:'order',source:'shop',operation:'orders',key:'number',connection:'shop.'+u},reason:'orders of '+u});
 assert.deepEqual(await call(dana,'feed.run',{id:'orders-amy'}).then(r=>[r.ok,r.created]),[true,2]);assert.deepEqual(await call(dana,'feed.run',{id:'orders-bob'}).then(r=>[r.ok,r.created]),[true,1]);
 const rows=(await db.query(`select id, readers, data->>'buyer' buyer from objects where kind='order' order by id`)).rows;
 assert.deepEqual(rows.map(r=>[r.id,r.readers,r.buyer]),[['amy:shop:1001',['amy'],'Kim'],['amy:shop:1002',['amy'],'Lee'],['bob:shop:1001',['bob'],'Max']]);
 assert.deepEqual(await call(dana,'feed.run',{id:'orders-amy'}).then(r=>[r.created,r.same]),[0,2]);
 // at the presentation layer each user reads only their own
 const out=id=>({writes:[],sees:['io_out','data'],by:'user:'+id,user:id});
 assert.deepEqual((await o.list(db,out('amy'),{class:'order',sort:'id'})).rows.map(r=>r.id),['amy:shop:1001','amy:shop:1002']);
 assert.deepEqual((await o.list(db,out('bob'),{class:'order',sort:'id'})).rows.map(r=>r.id),['bob:shop:1001']);
});
test('an account that is the business\'s own is shared by its user alone: with named colleagues, or with everyone here',async()=>{
 const out=id=>({writes:[],sees:['io_out','data'],by:'user:'+id,user:id});
 for(const u of ['amy','bob','cal'])await db.query(`insert into objects(kind,id,data,version,created_by,updated_by) values ('user',$1,'{}'::jsonb,1,'t','t') on conflict do nothing`,[u]);
 await assert.rejects(()=>call(bob,'connection.share',{id:'shop.amy',with:['bob']}),/No connection "shop.amy" of yours/);
 await assert.rejects(()=>call(boss,'connection.share',{id:'shop.amy',with:'everyone'}),/Only the user of a connection/);        // not an administrator either
 await assert.rejects(()=>call(amy,'connection.share',{id:'shop.amy',with:['nobody']}),/No user nobody here/);
 await assert.rejects(()=>call(amy,'connection.share',{id:'shop.amy',with:'staff'}),/a list of user ids.*or "everyone"/);
 // with a colleague: what was brought in, and what comes in, is read by both — and by no one else
 const s=await call(amy,'connection.share',{id:'shop.amy',with:['cal']});assert.deepEqual(s.shared_with,['cal']);assert.equal(s.relabelled,2,JSON.stringify((await db.query(`select kind,id,readers from objects where id like 'amy:shop:%'`)).rows));
 assert.deepEqual((await o.list(db,out('cal'),{class:'order',sort:'id'})).rows.map(r=>r.id),['amy:shop:1001','amy:shop:1002']);assert.deepEqual((await o.list(db,out('bob'),{class:'order',sort:'id'})).rows.map(r=>r.id),['bob:shop:1001']);
 assert.deepEqual((await call(boss,'source.ask',{id:'shop',operation:'orders',connection:'shop.amy'})).readers,['amy','cal']);
 SHOPS['amy-shop'].orders.push({number:1003,total:5,buyer:'Noa'});assert.deepEqual(await call(dana,'feed.run',{id:'orders-amy'}).then(r=>[r.ok,r.created,r.same]),[true,1,2]);
 assert.deepEqual((await db.query(`select readers from objects where kind='order' and id='amy:shop:1003'`)).rows[0].readers,['amy','cal']);
 // with everyone: ordinary data of the platform, still named after the account
 const e=await call(amy,'connection.share',{id:'shop.amy',with:'everyone'});assert.equal(e.relabelled,3);
 assert.deepEqual((await o.list(db,out('bob'),{class:'order',sort:'id'})).rows.map(r=>r.id),['amy:shop:1001','amy:shop:1002','amy:shop:1003','bob:shop:1001']);
 assert.equal((await call(boss,'source.ask',{id:'shop',operation:'orders',connection:'shop.amy'})).readers,undefined);
 await assert.rejects(()=>call(dana,'source.ask',{id:'shop',operation:'orders',connection:'shop.bob'}),/unless its user shares it with everyone/);assert.equal((await call(dana,'source.ask',{id:'shop',operation:'orders',connection:'shop.amy'})).total,3);   // those who work in a layer ask a shared account directly
 SHOPS['amy-shop'].orders.push({number:1004,total:7,buyer:'Oz'});assert.deepEqual(await call(dana,'feed.run',{id:'orders-amy'}).then(r=>[r.ok,r.created,r.same]),[true,1,3]);
 assert.equal((await db.query(`select readers from objects where kind='order' and id='amy:shop:1004'`)).rows[0].readers,null);
 // and back to the user alone
 const b=await call(amy,'connection.share',{id:'shop.amy',with:[]});assert.equal(b.relabelled,4);assert.deepEqual((await o.list(db,out('bob'),{class:'order',sort:'id'})).rows.map(r=>r.id),['bob:shop:1001']);
 assert.equal((await call(amy,'connection.mine',{})).rows.find(r=>r.id==='shop.amy').shared_with,undefined);
 SHOPS['amy-shop'].orders.length=2;await db.query(`delete from objects where kind='order' and id in ('amy:shop:1003','amy:shop:1004')`);
});
test('ending a connection throws the key away; what was taken in stays',async()=>{
 await assert.rejects(()=>call(bob,'connection.disconnect',{id:'shop.amy'}),/No connection "shop.amy" of yours/);
 await call(amy,'connection.disconnect',{id:'shop.amy'});assert.equal((await db.query(`select 1 from secrets where id='connection:shop.amy'`)).rows.length,0);
 const r=await call(dana,'feed.run',{id:'orders-amy'});assert.equal(r.ok,false);assert.match(r.problem,/is ended/);
 assert.equal((await db.query(`select count(*)::int n from objects where kind='order' and id like 'amy:%'`)).rows[0].n,2);
 process.env.PLATFORM_SECRET_KEY='another-master-key-of-enough-length';
 await assert.rejects(()=>call(boss,'source.ask',{id:'shop',operation:'orders',connection:'shop.bob'}),/cannot be opened/);
});
test('a feed of such a source that names no account is a pattern: every connected account gets its own feed, when the pattern runs and when a user connects',async()=>{
 await call(boss,'class.define',{reason:'orders of users\' shops',source:'class shop_order {\n  @layer data\n  number: number\n  total: number\n  buyer: text, searchable\n}'});
 await call(dana,'feed.create',{id:'shop-orders',data:{class:'shop_order',source:'shop',operation:'orders',key:'number',every:'1d'},reason:'each user\'s own orders'});
 await call(amy,'connection.connect',{source:'shop',secret:SHOPS['amy-shop'].token,settings:{shop:'amy-shop'}});      // (her connection was ended above; the pattern feed takes hers in as she connects)
 await call(boss,'connection.connect',{source:'shop',secret:SHOPS['bob-shop'].token,settings:{shop:'bob-shop'},user:'bob'});
 const r=await call(dana,'feed.run',{id:'shop-orders'});assert.equal(r.ok,true,JSON.stringify(r).slice(0,600));assert.equal(r.pattern,true);assert.equal(r.accounts,2);assert.deepEqual(r.made,[]);assert.equal(r.created,0);assert.equal(r.same,3);assert.deepEqual(r.ran.map(x=>x.feed),['shop-orders.amy','shop-orders.bob']);
 // each sees only their own, on a page for members
 await call(boss,'page.create',{id:'my_orders',data:{title:'My orders',audience:'members',blocks:[{title:'Orders',class:'shop_order',fields:['number','total','buyer'],sort:'number'}]},reason:'members see their orders'});
 assert.deepEqual((await call(amy,'page.show',{id:'my_orders'})).blocks[0].rows.map(x=>x.buyer),['Kim','Lee']);assert.deepEqual((await call(bob,'page.show',{id:'my_orders'})).blocks[0].rows.map(x=>x.buyer),['Max']);
 // again: nothing new; the accounts' feeds have no timer of their own
 const again=await call(dana,'feed.run',{id:'shop-orders'});assert.deepEqual([again.made.length,again.created,again.same],[0,0,3]);assert.equal((await call(dana,'feed.get',{id:'shop-orders.amy'})).every,undefined);
 // a user who connects later finds their orders at once
 SHOPS['cy-shop']={token:'cy-token-0000001',orders:[{number:7,total:5,buyer:'Ann'}]};const cy=member('cy');
 const c=await call(cy,'connection.connect',{source:'shop',secret:SHOPS['cy-shop'].token,settings:{shop:'cy-shop'}});assert.ok(c.feeds.includes('shop-orders.cy'));
 assert.deepEqual((await call(cy,'page.show',{id:'my_orders'})).blocks[0].rows.map(x=>x.buyer),['Ann']);
});
test('a number goes into a text field as text; a feed whose every row is refused fails and says why',async()=>{
 await call(boss,'class.define',{reason:'orders kept by a text number',source:'class text_order {\n  @layer data\n  number: text\n  total: number\n}'});
 await call(dana,'feed.create',{id:'text-orders',data:{class:'text_order',source:'shop',operation:'orders',key:'number'},reason:'numbers as text'});
 const r=await call(dana,'feed.run',{id:'text-orders'});assert.equal(r.ok,true,JSON.stringify(r).slice(0,500));assert.equal(r.created,4);
 await call(boss,'class.define',{reason:'a class the rows do not fit',source:'class odd_order {\n  @layer data\n  number: number\n  buyer: number\n}'});
 await call(dana,'feed.create',{id:'odd-orders',data:{class:'odd_order',source:'shop',operation:'orders',key:'number'},reason:'rows that do not fit'});
 const bad=await call(dana,'feed.run',{id:'odd-orders'});assert.equal(bad.ok,false);assert.match(bad.problem,/None of the 1 rows was taken|None of the \d+ rows was taken/);assert.match(bad.problem,/not a number/);
});
