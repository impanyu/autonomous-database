import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Smartsheet and Webflow, asked per user: a user's own sheets and their cells, a site owner's sites, CMS collections
// and items as plain rows. No account is ever asked here: each operation runs against a stand-in for what the
// platform hands a source's code, answering in the shapes the publishers document, second page and refusals
// included. All tokens and ids below are made up, and put together as the test runs.
const {at}=scratch('sheets-sites-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const {smartsheet}=await at('sources/providers/smartsheet'),{smartsheetSpec}=await at('sources/specs/smartsheet'),{webflow}=await at('sources/providers/webflow'),{webflowSpec}=await at('sources/specs/webflow');
const exitsOf=({key,keyName,settings={},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);}}};};
// As the library's index runs an operation: the parameters checked against the tool's own, then its code with the exits.
const run=async(provider,operation,params,x)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return tool.run(parseToolArgs(provider.id,tool,params),{http:x.http,env:x.env,settings:x.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const path=url=>new URL(url).pathname;
const described=(provider,spec,operation,rows)=>{assert.ok(rows.length,operation+' gave rows');
 for(const r of rows)assert.deepEqual(Object.keys(r).sort(),spec.operations[operation].returns.fields.map(f=>f.name).sort(),operation+': the fields returned are those described');};
const plain=rows=>{for(const r of rows)for(const [k,v] of Object.entries(r)){assert.match(k,/^[a-z][a-z0-9_]*$/);assert.ok(v===null||['string','number','boolean'].includes(typeof v),k+' is a plain value');}};
const sameShape=(provider,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(spec.id,provider.id);assert.equal(spec.access.perUser,true);assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools){const o=spec.operations[t.name];assert.deepEqual(Object.keys(t.args).sort(),Object.keys(o.params).sort(),t.name+': the parameters taken are the parameters described');
  assert.deepEqual(Object.keys(t.args).filter(k=>!t.args[k].optional).sort(),Object.keys(o.params).filter(k=>o.params[k].required).sort(),t.name+': the parameters required are those said to be');}
 for(const [name,o] of Object.entries(spec.operations))for(const e of o.examples)parseToolArgs(provider.id,provider.tools.find(t=>t.name===name),e.args);
 parseToolArgs(provider.id,provider.tools.find(t=>t.name===spec.check.operation),spec.check.args);};
const made=(lead,part)=>lead+part.repeat(4);                    // a made-up key, put together here

test('smartsheet: the token goes as Bearer to the host of the account\'s region; sheets page to totalPages; a sheet comes 100 rows at a time and is given cell by cell, empty cells left out',async()=>{
 sameShape(smartsheet,smartsheetSpec);assert.equal(smartsheetSpec.access.keyEnv,'SMARTSHEET_ACCESS_TOKEN');assert.deepEqual(smartsheetSpec.access.settings,['region?']);
 const KEY=made('sst','2c1d'),ss=o=>exitsOf({key:KEY,keyName:'SMARTSHEET_ACCESS_TOKEN',...o}),B='https://api.smartsheet.com/2.0/';
 const sheet=i=>({id:4583173393803140+i,name:'Plan '+i,accessLevel:'OWNER',permalink:'https://app.smartsheet.example/sheets/abc'+i,createdAt:'2026-01-10T10:00:00Z',modifiedAt:'2026-12-10T10:00:00Z'});
 let x=ss({json:async url=>{const p=Number(q(url).get('page'));return {pageNumber:p,pageSize:100,totalPages:2,totalCount:101,data:p===1?Array.from({length:100},(_,i)=>sheet(i)):[sheet(100)]};}});
 let r=await run(smartsheet,'sheets',{modified_since:'2026-12-01'},x);assert.equal(r.rows.length,101);described(smartsheet,smartsheetSpec,'sheets',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[1,2].map(p=>B+'sheets?page='+p+'&pageSize=100&modifiedSince=2026-12-01T00%3A00%3A00Z'));
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer '+KEY&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'4583173393803140',name:'Plan 0',access_level:'OWNER',created_at:'2026-01-10T10:00:00Z',modified_at:'2026-12-10T10:00:00Z',url:'https://app.smartsheet.example/sheets/abc0'});
 // cells: two pages of rows; the columns give each cell its title and type; a number stays a number beside its text
 const S='4583173393803140',columns=[{id:11,index:0,title:'Task',type:'TEXT_NUMBER',primary:true},{id:12,index:1,title:'Cost',type:'TEXT_NUMBER'},{id:13,index:2,title:'Done',type:'CHECKBOX'},{id:14,index:3,title:'Due',type:'DATE'}];
 const row=(n,more)=>({id:7000+n,rowNumber:n,parentId:n>1?7001:undefined,createdAt:'2026-12-01T08:00:00Z',modifiedAt:'2026-12-05T08:00:00Z',cells:[{columnId:11,value:'Task '+n,displayValue:'Task '+n},{columnId:12,value:1250.5,displayValue:'$1,250.50'},{columnId:13,value:true},{columnId:14}],...more});
 x=ss({json:async url=>{const p=Number(q(url).get('page'));return {id:Number(S),name:'Launch plan',totalRowCount:101,columns,rows:p===1?Array.from({length:100},(_,i)=>row(i+1)):[row(101,{cells:[{columnId:11,value:''},{columnId:14,value:'2026-12-31'},{columnId:99,value:'stray'}]})]};}});
 r=await run(smartsheet,'cells',{sheet:S,modified_since:'2026-12-01T00:00:00Z'},x);described(smartsheet,smartsheetSpec,'cells',r.rows);plain(r.rows);assert.equal(r.rows.length,302);assert.equal(r.title,'Smartsheet cells: Launch plan');assert.equal(r.note,undefined);
 assert.deepEqual(x.calls.map(c=>c.url),[1,2].map(p=>B+'sheets/'+S+'?page='+p+'&pageSize=100&rowsModifiedSince=2026-12-01T00%3A00%3A00Z'));
 assert.deepEqual(r.rows[0],{sheet_id:S,row_id:'7001',row_number:1,parent_row_id:null,column_id:'11',column:'Task',column_type:'TEXT_NUMBER',column_index:0,value:'Task 1',number:null,display_value:'Task 1',row_created_at:'2026-12-01T08:00:00Z',row_modified_at:'2026-12-05T08:00:00Z'});
 assert.deepEqual([r.rows[1].column,r.rows[1].value,r.rows[1].number,r.rows[1].display_value],['Cost','1250.5',1250.5,'$1,250.50']);assert.deepEqual([r.rows[2].column,r.rows[2].column_type,r.rows[2].value,r.rows[2].display_value],['Done','CHECKBOX','true',null]);assert.equal(r.rows[3].parent_row_id,'7001');
 assert.deepEqual(r.rows.slice(300).map(c=>[c.row_number,c.column,c.value]),[[101,'Due','2026-12-31'],[101,null,'stray']]);
 // fewer rows asked for than the sheet has: one request, and a note says so; in Europe the EU host is asked
 x=ss({settings:{region:'eu'},json:async()=>({id:Number(S),name:'Launch plan',totalRowCount:5000,columns,rows:Array.from({length:100},(_,i)=>row(i+1))})});
 r=await run(smartsheet,'cells',{sheet:S,rows:2},x);assert.equal(x.calls.length,1);assert.ok(x.calls[0].url.startsWith('https://api.smartsheet.eu/2.0/sheets/'+S+'?'));assert.deepEqual([...new Set(r.rows.map(c=>c.row_number))],[1,2]);assert.match(r.note,/has 5000 rows/);
 x=ss({settings:{region:'gov'},json:async()=>({data:[],totalPages:1})});await run(smartsheet,'sheets',{},x);assert.equal(x.calls[0].url,'https://api.smartsheetgov.com/2.0/sheets?page=1&pageSize=100');
 x=ss({settings:{region:'moon'}});await assert.rejects(run(smartsheet,'sheets',{},x),/"region" of a Smartsheet connection/);assert.equal(x.calls.length,0);
 // refusals
 await assert.rejects(run(smartsheet,'sheets',{},ss({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(smartsheet,'sheets',{},ss({json:async()=>{throw refusal(403);}})),/may not read sheets/);
 await assert.rejects(run(smartsheet,'cells',{sheet:S},ss({json:async()=>{throw refusal(404);}})),/no sheet 4583173393803140/);
 await assert.rejects(run(smartsheet,'sheets',{},ss({json:async()=>{throw refusal(429);}})),/too fast.*300 requests a minute/);
 await assert.rejects(run(smartsheet,'sheets',{},ss({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(smartsheet,'sheets',{},ss({json:async()=>({errorCode:1})})),/did not answer with a list of sheets/);
 await assert.rejects(run(smartsheet,'cells',{sheet:S},ss({json:async()=>({errorCode:1})})),/did not answer with sheet/);
 await assert.rejects(run(smartsheet,'sheets',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(smartsheet,'cells',{},ss({})),/Invalid arguments/);
 await assert.rejects(run(smartsheet,'cells',{sheet:'plan/../x'},ss({})),/Invalid arguments/);
});

test('webflow: a site token goes as Bearer; sites and collections come in one answer, items 100 at a time by offset to the total; an item\'s own fields come as one JSON text',async()=>{
 sameShape(webflow,webflowSpec);assert.equal(webflowSpec.access.keyEnv,'WEBFLOW_API_TOKEN');
 const KEY=made('wft','0e9f'),wf=o=>exitsOf({key:KEY,keyName:'WEBFLOW_API_TOKEN',...o}),B='https://api.webflow.com/v2/',SITE='580e63e98c9a982ac9b8b741',COL='580e63fc8c9a982ac9b8b745';
 let x=wf({json:async()=>({sites:[{id:SITE,workspaceId:'580e63fc8c9a982ac9b8b740',createdOn:'2025-05-01T10:00:00.000Z',displayName:'Heart of Gold',shortName:'heartofgold',lastPublished:'2026-12-01T10:00:00.000Z',lastUpdated:'2026-12-02T10:00:00.000Z',previewUrl:'https://screens.example/heartofgold.png',timeZone:'America/Los_Angeles',
  parentFolderId:null,customDomains:[{id:'d1',url:'heartofgold.example',lastPublished:null},{id:'d2',url:'www.heartofgold.example'}],locales:{},dataCollectionEnabled:false},{id:'580e63e98c9a982ac9b8b742',displayName:'Draft site'}]})});
 let r=await run(webflow,'sites',{},x);described(webflow,webflowSpec,'sites',r.rows);plain(r.rows);assert.equal(x.calls[0].url,B+'sites');
 assert.deepEqual(r.rows[0],{id:SITE,name:'Heart of Gold',short_name:'heartofgold',workspace_id:'580e63fc8c9a982ac9b8b740',time_zone:'America/Los_Angeles',domains:'heartofgold.example, www.heartofgold.example',preview_url:'https://screens.example/heartofgold.png',created_at:'2025-05-01T10:00:00.000Z',last_published_at:'2026-12-01T10:00:00.000Z'});
 assert.deepEqual([r.rows[1].name,r.rows[1].domains,r.rows[1].last_published_at],['Draft site',null,null]);
 x=wf({json:async()=>({collections:[{id:COL,displayName:'Blog Posts',singularName:'Blog Post',slug:'post',createdOn:'2025-05-02T10:00:00.000Z',lastUpdated:'2026-11-02T10:00:00.000Z'}]})});
 r=await run(webflow,'collections',{site:SITE},x);described(webflow,webflowSpec,'collections',r.rows);plain(r.rows);assert.equal(x.calls[0].url,B+'sites/'+SITE+'/collections');
 assert.deepEqual(r.rows,[{id:COL,site_id:SITE,name:'Blog Posts',singular_name:'Blog Post',slug:'post',created_at:'2025-05-02T10:00:00.000Z',updated_at:'2026-11-02T10:00:00.000Z'}]);
 // items: two pages; the dates the latest first, a name from A
 const item=(i,more)=>({id:'62b720ef280c7a7a3be8cab'+i,cmsLocaleId:'653ad57de882f528b32e810e',lastPublished:'2026-12-01T10:00:00.000Z',lastUpdated:'2026-12-02T10:00:00.000Z',createdOn:'2026-11-01T10:00:00.000Z',isArchived:false,isDraft:false,fieldData:{name:'Post '+i,slug:'post-'+i,date:'2026-11-01T00:00:00.000Z',featured:true,author:'62b720ef280c7a7a3be8ca00'},...more});
 x=wf({json:async url=>({items:q(url).get('offset')==='0'?Array.from({length:100},(_,i)=>item(i)):[item(100,{isDraft:true,lastPublished:null,fieldData:undefined})],pagination:{limit:100,offset:Number(q(url).get('offset')),total:101}})});
 r=await run(webflow,'items',{collection:COL,name:'Post 1',slug:'post-1'},x);assert.equal(r.rows.length,101);described(webflow,webflowSpec,'items',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),['0','100'].map(o=>B+'collections/'+COL+'/items?limit=100&offset='+o+'&sortBy=lastUpdated&sortOrder=desc&name=Post+1&slug=post-1'));
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer '+KEY&&c.o.noCache===true&&!c.url.includes(KEY)));
 assert.deepEqual(r.rows[0],{id:'62b720ef280c7a7a3be8cab0',collection_id:COL,name:'Post 0',slug:'post-0',draft:false,archived:false,locale_id:'653ad57de882f528b32e810e',fields:'{"name":"Post 0","slug":"post-0","date":"2026-11-01T00:00:00.000Z","featured":true,"author":"62b720ef280c7a7a3be8ca00"}',
  created_at:'2026-11-01T10:00:00.000Z',updated_at:'2026-12-02T10:00:00.000Z',last_published_at:'2026-12-01T10:00:00.000Z'});
 assert.deepEqual([r.rows[100].draft,r.rows[100].last_published_at,r.rows[100].name,r.rows[100].fields],[true,null,null,'{}']);
 x=wf({json:async()=>({items:Array.from({length:100},(_,i)=>item(i)),pagination:{limit:100,offset:0,total:100}})});r=await run(webflow,'items',{collection:COL,sort:'name'},x);assert.equal(x.calls.length,1);assert.deepEqual([q(x.calls[0].url).get('sortBy'),q(x.calls[0].url).get('sortOrder')],['name','asc']);
 // refusals
 await assert.rejects(run(webflow,'sites',{},wf({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(webflow,'collections',{site:SITE},wf({json:async()=>{throw refusal(403);}})),/needs the scope cms:read/);
 await assert.rejects(run(webflow,'items',{collection:COL},wf({json:async()=>{throw refusal(404);}})),/no items of collection/);
 await assert.rejects(run(webflow,'sites',{},wf({json:async()=>{throw refusal(429);}})),/too fast.*60 or 120 requests a minute/);
 await assert.rejects(run(webflow,'sites',{},wf({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(webflow,'sites',{},wf({json:async()=>({message:'x'})})),/did not answer with a list of sites/);
 await assert.rejects(run(webflow,'sites',{},exitsOf({})),/own key: ask through a connection/);
 await assert.rejects(run(webflow,'collections',{},wf({})),/Invalid arguments/);
 await assert.rejects(run(webflow,'items',{collection:'../sites'},wf({})),/Invalid arguments/);
 await assert.rejects(run(webflow,'items',{collection:COL,sort:'random'},wf({})),/Invalid arguments/);
});
