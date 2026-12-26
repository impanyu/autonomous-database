import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {scratch} from '../../sources/tests/_emit.mjs';
// The class library, installed into a platform beside the source library: every class it offers can be defined, every
// feed names a source and an operation the source library has, parameters that operation takes, and columns it gives.
const {at}=scratch('class-library-test',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const sources=lib.sourceLibrary(),packs=cls.classLibrary();app.install({sources,packs});
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),dana=layers.callerFor('data','user:dana');const call=(c,t,a)=>o.callTool(db,c,t,a);
const norm=s=>String(s).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');

test('the class library reaches nothing but the platform\'s types',()=>{
 const of=f=>[...readFileSync(new URL('../'+f,import.meta.url),'utf8').matchAll(/(?:^|[;\n])\s*import\s[^'"\n;]*?from\s*['"]([^'"]+)['"]/g)].map(m=>m[1]);
 assert.deepEqual(of('index.ts'),['../platform/application','./entries-work','./entries-life','./entries-ops','./entries-trade','./entries-care','./entries-field','./entries-more','./entries-docs']);
 for(const f of ['entries-work.ts','entries-life.ts','entries-ops.ts','entries-trade.ts','entries-care.ts','entries-field.ts','entries-more.ts','entries-docs.ts'])assert.deepEqual(of(f),['../platform/application']);
});
test('every class names what it needs, and every feed is one its source can answer',()=>{
 const bad=[];
 for(const p of Object.values(packs)){
  for(const w of p.with||[])if(!packs[w])bad.push(p.id+': points to "'+w+'", which the library does not have');
  for(const f of p.feeds||[]){const s=sources[f.source];
   if(!(p.needs||[]).includes(f.source))bad.push(f.id+': its source "'+f.source+'" is not among the class\'s needs');
   if(!s){bad.push(f.id+': no source "'+f.source+'" in the source library');continue;}
   const op=s.describe.operations[f.operation];if(!op){bad.push(f.id+': '+f.source+' has no operation "'+f.operation+'"');continue;}
   for(const k of Object.keys(f.params||{}))if(!op.params.some(x=>x.name===k))bad.push(f.id+': '+f.source+'.'+f.operation+' takes no "'+k+'"');
   for(const x of op.params)if(x.required&&(f.params||{})[x.name]===undefined)bad.push(f.id+': '+f.source+'.'+f.operation+' needs "'+x.name+'"');
   const refused=lib.argsProblem(f.source,f.operation,f.params||{});if(refused)bad.push(f.id+': '+refused);
   const given=new Set((op.returns?.fields||[]).map(x=>norm(x.name)));
   for(const col of [f.key,...Object.values(f.map||{})].filter(Boolean))if(!given.has(norm(col)))bad.push(f.id+': '+f.source+'.'+f.operation+' gives no "'+col+'" (it gives '+[...given].join(', ')+')');}}
 assert.deepEqual(bad,[]);
});
test('every class of the library is brought in: defined, with its sources and its feeds',async()=>{
 const offered=await call(dana,'class.library',{});assert.equal(offered.total,Object.keys(packs).length);
 const r=await call(boss,'class.install',{all:true,feeds:'off'});assert.deepEqual(r.installed.map(x=>x.class).sort(),Object.keys(packs).sort());
 for(const p of Object.values(packs)){
  const d=await o.describe(db,dana,{name:p.id});assert.equal(d.layer,'data',p.id);
  // every field a feed fills is a field of the class, and every field has its meaning said
  for(const f of d.fields)if(f.key!=='id')assert.ok(String(f.means||'').length>3,p.id+'.'+f.key+' does not say what it means');
  for(const f of p.feeds||[]){if(sources[f.source].describe.per_user)continue;   // one per connected account, made when a user connects
   const feed=await call(dana,'feed.get',{id:f.id});assert.equal(feed.class,p.id);assert.equal(feed.status,'off');}}
 // a class that points to another came with it
 assert.ok((await o.describe(db,dana,{name:'airport'})).fields.some(f=>f.key==='country'&&f.ref==='country'));
});

// A number of a class is filled from a column its source says is a number, a date from a date: what a feed would
// otherwise find out only when it runs against an account.
test('every feed fills numbers from numbers and dates from dates',()=>{
 const bad=[];let checked=0;
 for(const p of Object.values(packs)){
  const fields=Object.fromEntries([...p.definition.matchAll(/^\s{2}([a-z][a-z0-9_]*):\s*([a-z]+)/gm)].map(m=>[m[1],m[2]]));
  for(const f of p.feeds||[]){const op=sources[f.source]?.describe.operations[f.operation];if(!op)continue;const given=Object.fromEntries((op.returns?.fields||[]).map(x=>[norm(x.name),x]));
   for(const [k,t] of Object.entries(fields)){const col=given[norm((f.map||{})[k]??k)];if(!col||(t!=='number'&&t!=='date'))continue;checked++;
    if(col.type!==t)bad.push(p.id+'.'+k+' ('+t+') is filled from '+f.source+'.'+f.operation+'.'+col.name+' ('+col.type+')');}}}
 assert.deepEqual(bad,[]);assert.ok(checked>250,String(checked));
});

// A class is found by what people call the thing, in English and Chinese, not only by its own name — and by its
// fields and sources after that.
test('the class library is found by the words people look for a class by',async()=>{
 const W={orders:'order',timesheets:'time_entry','工时':'time_entry',vacation:'time_off','请假':'time_off',staff:'employee',headcount:'employee','员工':'employee',appointments:'booking','预约':'booking',sales:'order',clients:'customer',inventory:'product',pipeline:'deal',opportunities:'deal',tickets:'support_ticket','help desk':'support_ticket',tasks:'work_item',surveys:'form_response','问卷':'form_response',bugs:'work_item',mrr:'subscription','cash flow':'money_movement',invoices:'invoice',newsletter:'email_campaign',seo:'search_query',movies:'film',medicines:'drug',recalls:'product_recall',
  '订单':'order','客户':'customer','商机':'deal','工单':'support_ticket','任务':'work_item','订阅':'subscription','现金流':'money_movement','发票':'invoice','地震':'earthquake','机场':'airport',
  // by a field, and by a source
  'iso3':'country','zendesk':'support_ticket','jira':'work_item'};
 const miss=[];for(const [q,want] of Object.entries(W)){const r=await call(dana,'class.library',{q});if(!r.rows.slice(0,5).some(x=>x.id===want))miss.push(q+' → '+want+' (got '+r.rows.slice(0,5).map(x=>x.id).join(', ')+')');}
 assert.deepEqual(miss,[]);
 assert.equal((await call(dana,'class.library',{q:'deal'})).rows[0].id,'deal');assert.equal((await call(dana,'class.library',{q:'zzzz'})).total,0);assert.equal((await call(dana,'class.library',{})).total,Object.keys(packs).length);
});

// Pages name an object by a class's field called name (title, subject …), else by its first field of words. So the
// first field of words of a class is one that says which thing it is — not its currency, its status or where it is.
test('the field a page names each object by says which thing it is',async()=>{
 const pl=await at('platform/pagelib');const poor=[];
 for(const id of Object.keys(packs)){const d=await o.describe(db,boss,{name:id}).catch(()=>null);if(!d)continue;const s=pl.shapeOf(id,d);
  if(/^(currency|status|state|site|property|account|account_id|country|region|city|kind_id|.*_id)$/.test(s.name)&&!['subscription','inspection','site_report'].includes(id))poor.push(id+' is named by '+s.name);}
 assert.deepEqual(poor,[]);
 const names=Object.fromEntries(await Promise.all(['payment','money_movement','ad_result','web_traffic','search_query','order','support_ticket'].map(async id=>[id,pl.shapeOf(id,await o.describe(db,boss,{name:id})).name])));
 assert.deepEqual(names,{payment:'customer_name',money_movement:'kind',ad_result:'campaign',web_traffic:'channel',search_query:'query',order:'number',support_ticket:'subject'});
});

test('the front page offers, before they exist, the pages the page library could make for each class people enter into: one chosen brings its class in and is made on the spot',async()=>{
 const {route}=await at('platform/route'),pl=await at('platform/pagelib'),{parseDefs}=await at('platform/language/define');const amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'};
 // every class people enter into has pages to offer, each named once
 const all=Object.values(packs).flatMap(p=>{const c=parseDefs(p.definition).classes.find(x=>x.name===p.id);return c&&c.entries==='members'?pl.readyFor(p.id,{means:c.means,fields:c.fields,entries:'members'},p.title+' '+(p.also||'')):[];});
 const entered=Object.values(packs).filter(p=>/@entries members/.test(p.definition));assert.ok(entered.every(p=>all.filter(r=>r.cls===p.id).length>=4),'each has at least four');
 assert.equal(new Set(all.map(r=>r.id)).size,all.length);assert.ok(all.every(r=>r.title&&r.summary.length>20));
 const one=all.find(r=>r.cls==='drive_item'&&r.pattern==='folders');assert.equal(one.id,'drive_item_folders');
 const cls0=(await db.query(`select 1 from object_kinds where name='drive_item'`)).rows.length;
 const r=await route(db,amy,{make:'drive_item_folders'});assert.deepEqual([r.page.id,r.made],['drive_item_folders',true]);
 assert.equal((await db.query(`select 1 from object_kinds where name='drive_item'`)).rows.length,1);assert.ok(cls0===0||cls0===1);
 // the person who asked can use it at once: a folder made by them at the top
 await call(amy,'page.enter',{id:'drive_item_folders',block:1,data:{name:'Mine'}});const top=await call(amy,'page.show',{id:'drive_item_folders'});assert.deepEqual(top.blocks[0].rows.map(x=>x.name),['Mine']);
});
