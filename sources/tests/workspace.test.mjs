import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Airtable and Notion, asked per user: a user's own bases and databases as plain rows. No account is ever asked here:
// each operation runs against a stand-in for what the platform hands a source's code, answering in the shapes the
// publishers document, second page included. All tokens and ids below are made up.
const {at}=scratch('workspace-test');
const lib=await at('sources/index'),{PublicHttpError}=await at('sources/http');
const all=lib.sourceLibrary();const run=(id,operation,params,exits)=>all[id].run(operation,params,exits);
const exitsOf=({key,keyName,settings={},json,post})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);},post:async(url,body,o)=>{calls.push({how:'post',url,body,o});return (post||no('post'))(url,body,o,calls.length);},raw:no('raw'),text:no('text'),download:no('download')}};};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;

test('airtable: the token goes as Bearer; bases, tables and records come as plain rows; pages follow offset; an empty cell is filled in as null',async()=>{
 const air=o=>exitsOf({key:'pat-made-up.123456',keyName:'AIRTABLE_ACCESS_TOKEN',...o});
 let x=air({json:async url=>q(url).get('offset')?{bases:[{id:'appSECOND0000001',name:'Second',permissionLevel:'read'}]}:{bases:[{id:'appFIRST00000001',name:'First',permissionLevel:'create'}],offset:'itrNext/1'}});
 let r=await run('airtable','bases',{},x);assert.deepEqual(r.rows,[{id:'appFIRST00000001',name:'First',permission:'create'},{id:'appSECOND0000001',name:'Second',permission:'read'}]);
 assert.equal(new URL(x.calls[0].url).origin+new URL(x.calls[0].url).pathname,'https://api.airtable.com/v0/meta/bases');assert.equal(q(x.calls[1].url).get('offset'),'itrNext/1');
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Bearer pat-made-up.123456'&&c.o.noCache===true&&!c.url.includes('pat-made-up')));
 x=air({json:async()=>({tables:[{id:'tblOne',name:'Clients',description:'Who we sell to',primaryFieldId:'fld1',fields:[{id:'fld1',name:'Name',type:'singleLineText'},{id:'fld2',name:'Spent',type:'currency'}],views:[{id:'viw1',name:'Grid',type:'grid'},{id:'viw2',name:'Open',type:'grid'}]}]})});
 r=await run('airtable','tables',{base:'appFIRST00000001'},x);assert.equal(x.calls[0].url,'https://api.airtable.com/v0/meta/bases/appFIRST00000001/tables');
 assert.deepEqual(r.rows,[{id:'tblOne',name:'Clients',description:'Who we sell to',primary_field:'Name',fields:2,columns:'Name (singleLineText), Spent (currency)',views:'Grid, Open'}]);
 x=air({json:async url=>q(url).get('offset')?{records:[{id:'rec3',createdTime:'2026-12-03T00:00:00.000Z',fields:{Name:'Cy',Tags:['a','b'],Owner:{id:'usr1',email:'o@acme.example',name:'Olu'}}}]}
  :{records:[{id:'rec1',createdTime:'2026-12-01T00:00:00.000Z',fields:{Name:'Ann',Spent:120.5,Active:true,Files:[{id:'att1',url:'https://files.example/a.pdf',filename:'a.pdf'}]}},{id:'rec2',createdTime:'2026-12-02T00:00:00.000Z',fields:{Name:'Bo'}}],offset:'itrA/rec2'}});
 r=await run('airtable','records',{base:'appFIRST00000001',table:'Client list',view:'Open',fields:['Name','Spent'],formula:"{Active} = 1",count:250},x);
 const u=new URL(x.calls[0].url);assert.equal(u.origin+u.pathname,'https://api.airtable.com/v0/appFIRST00000001/Client%20list');assert.deepEqual([u.searchParams.get('pageSize'),u.searchParams.get('view'),u.searchParams.get('filterByFormula'),u.searchParams.getAll('fields[]')],['100','Open','{Active} = 1',['Name','Spent']]);
 assert.equal(q(x.calls[1].url).get('offset'),'itrA/rec2');assert.equal(x.calls.length,2);
 assert.deepEqual(r.rows,[{record_id:'rec1',created_time:'2026-12-01T00:00:00.000Z',Name:'Ann',Spent:120.5,Active:true,Files:'https://files.example/a.pdf',Tags:null,Owner:null},{record_id:'rec2',created_time:'2026-12-02T00:00:00.000Z',Name:'Bo',Spent:null,Active:null,Files:null,Tags:null,Owner:null},
  {record_id:'rec3',created_time:'2026-12-03T00:00:00.000Z',Name:'Cy',Spent:null,Active:null,Files:null,Tags:'a, b',Owner:'Olu'}]);
 await assert.rejects(run('airtable','records',{base:'appFIRST00000001',table:'T'},air({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run('airtable','records',{base:'appFIRST00000001',table:'T'},air({json:async()=>{throw refusal(403);}})),/data\.records:read/);
 await assert.rejects(run('airtable','records',{base:'appFIRST00000001',table:'T'},air({json:async()=>{throw refusal(404);}})),/no the table "T"|has no the table|check the base and the table/);
 await assert.rejects(run('airtable','records',{base:'not-a-base',table:'T'},air({})),/base/i);await assert.rejects(run('airtable','bases',{},exitsOf({keyName:'AIRTABLE_ACCESS_TOKEN'})),/asked with a user's own key/);
});

test('notion: questions go as a body with the token as Bearer; databases and rows come as plain values; pages follow next_cursor; a database\'s own id is led to its data source',async()=>{
 const no=o=>exitsOf({key:'ntn_made_up_123456',keyName:'NOTION_ACCESS_TOKEN',...o});const rt=s=>[{type:'text',plain_text:s}];
 let x=no({post:async(url,body)=>body.start_cursor?{results:[],has_more:false,next_cursor:null}:{results:[{object:'data_source',id:'11111111-2222-3333-4444-555555555555',title:rt('Tasks'),description:rt('What is to do'),parent:{type:'database_id',database_id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'},url:'https://www.notion.so/made-up',
   properties:{Name:{id:'title',type:'title'},Status:{id:'s',type:'status'}},created_time:'2026-11-01T00:00:00.000Z',last_edited_time:'2026-12-01T00:00:00.000Z',in_trash:false}],has_more:true,next_cursor:'cur2'}});
 let r=await run('notion','databases',{query:'Tasks'},x);assert.equal(x.calls.length,2);assert.ok(x.calls.every(c=>c.how==='post'&&c.url==='https://api.notion.com/v1/search'&&c.o.headers.Authorization==='Bearer ntn_made_up_123456'&&c.o.headers['Notion-Version']==='2026-03-11'));
 assert.deepEqual(x.calls[0].body,{query:'Tasks',filter:{property:'object',value:'data_source'},sort:{timestamp:'last_edited_time',direction:'descending'},page_size:100});assert.equal(x.calls[1].body.start_cursor,'cur2');
 assert.deepEqual(r.rows,[{id:'11111111-2222-3333-4444-555555555555',title:'Tasks',description:'What is to do',database_id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',url:'https://www.notion.so/made-up',properties:'Name (title), Status (status)',created_at:'2026-11-01T00:00:00.000Z',updated_at:'2026-12-01T00:00:00.000Z',in_trash:false}]);
 const page=(id,props)=>({object:'page',id,url:'https://www.notion.so/'+id,created_time:'2026-12-01T00:00:00.000Z',last_edited_time:'2026-12-02T00:00:00.000Z',properties:props});
 const P1={Name:{type:'title',title:rt('Ship it')},Status:{type:'status',status:{name:'Doing'}},Points:{type:'number',number:5},Done:{type:'checkbox',checkbox:false},Tags:{type:'multi_select',multi_select:[{name:'a'},{name:'b'}]},When:{type:'date',date:{start:'2026-12-10',end:'2026-12-12'}},
  Who:{type:'people',people:[{id:'u1',name:'Mia'},{id:'u2',person:{email:'sam@acme.example'}}]},Sum:{type:'formula',formula:{type:'number',number:12}},Ref:{type:'unique_id',unique_id:{prefix:'TASK',number:7}},Roll:{type:'rollup',rollup:{type:'array',array:[{type:'number',number:1},{type:'number',number:2}]}},Kind:{type:'select',select:null}};
 x=no({post:async(url,body)=>body.start_cursor?{results:[page('p2',{Name:{type:'title',title:rt('Rest')}})],has_more:false}:{results:[page('p1',P1)],has_more:true,next_cursor:'c2'}});
 r=await run('notion','rows',{database:'11111111-2222-3333-4444-555555555555'},x);assert.equal(x.calls[0].url,'https://api.notion.com/v1/data_sources/11111111-2222-3333-4444-555555555555/query');assert.deepEqual(x.calls[1].body,{page_size:99,start_cursor:'c2'});
 assert.deepEqual(r.rows[0],{page_id:'p1',url:'https://www.notion.so/p1',created_time:'2026-12-01T00:00:00.000Z',last_edited_time:'2026-12-02T00:00:00.000Z',Name:'Ship it',Status:'Doing',Points:5,Done:false,Tags:'a, b',When:'2026-12-10/2026-12-12',Who:'Mia, sam@acme.example',Sum:12,Ref:'TASK-7',Roll:'1, 2',Kind:null});
 assert.deepEqual([r.rows[1].Name,r.rows[1].Status,r.rows[1].Points],['Rest',null,null]);
 // the id in a database's address is the database's, not its data source's: the first data source is read, and said
 x=no({post:async url=>{if(url.includes('aaaaaaaa'))throw refusal(404);return {results:[page('p9',{Name:{type:'title',title:rt('Found')}})],has_more:false};},json:async()=>({object:'database',id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',data_sources:[{id:'11111111-2222-3333-4444-555555555555',name:'Tasks'},{id:'99999999-2222-3333-4444-555555555555',name:'Archive'}]})});
 r=await run('notion','rows',{database:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'},x);assert.deepEqual(x.calls.map(c=>c.how),['post','json','post']);assert.equal(x.calls[1].url,'https://api.notion.com/v1/databases/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');assert.equal(r.rows[0].Name,'Found');assert.match(r.note,/2 data sources; the first \("Tasks"\) was read/);
 await assert.rejects(run('notion','rows',{database:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'},no({post:async()=>{throw refusal(404);},json:async()=>{throw refusal(404);}})),/must be shared with the integration/);
 await assert.rejects(run('notion','databases',{},no({post:async()=>{throw refusal(401);}})),/did not accept the token/);await assert.rejects(run('notion','rows',{database:'nope'},no({})),/database/i);
});
