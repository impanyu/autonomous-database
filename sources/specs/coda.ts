import type {SourceSpec,FieldSpec} from '../spec';
// Coda — now published as Superhuman Docs — studied 2026-12-25 from its API reference (coda.io/developers/apis/v1,
// which answers at docs.superhuman.com/developers/apis/v1) and the OpenAPI file it publishes (coda.io/apis/v1/
// openapi.json: the introduction, list endpoints, rate limiting, consistency, and List available docs, List tables,
// List columns and List table rows). There was no account to ask, so the live check has never run. A per-user
// source: a user connects their own docs with an API token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const u=(name:string,means:string):FieldSpec=>({name,means,type:'url'});
const DOC={type:'string' as const,means:'The doc, by its id (docs lists them; it follows "_d" in the doc\'s address).',example:'AbCDeFGH',required:true};
const TABLE={type:'string' as const,means:'The table or view, by its id (tables lists them) or its name.',example:'grid-pqRst-U',required:true};
const PAGING='the next page by pageToken = nextPageToken, sent alone, while the answer carries one';
export const codaSpec:SourceSpec={
 id:'coda',name:'Coda (Superhuman Docs)',publisher:'Superhuman (formerly Coda)',firstHand:true,
 homepage:'https://coda.io',docs:'https://coda.io/developers/apis/v1',base:'https://docs.superhuman.com/apis/v1',
 terms:{licence:'The user\'s own docs, under the terms of Superhuman Docs (formerly Coda)',use:'The docs, tables and rows are those the token\'s user may open, and are seen here by the user who connected alone. A table holds whatever the team keeps in it — people, customers, money: the team answers for how that is used. The developer terms were not read, so what they say of keeping copies is not known here.  Read-only: only GET requests are made; no row is added, changed or deleted and no doc is made or shared.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'CODA_API_TOKEN',perUser:true,paceMs:1600,
  rateLimit:'For a user, across all docs: reading 100 requests in 6 seconds, listing docs 4 in 6 seconds; the figures may change without notice. Over the limit is HTTP 429. Requests are spaced 1.6 seconds apart — under four in six seconds, whichever list is read.',
  notes:'The secret of a connection is an API token made under My account, sent as "Authorization: Bearer <token>". Coda is now called Superhuman Docs and its API answers at docs.superhuman.com/apis/v1, the address the reference itself gives. What is read is the doc\'s latest snapshot, which the reference says "might be slightly stale". The reference warns that the largest page may change at any time: 100 docs and columns and 200 rows are asked for and whatever comes is read on by its token. A removed API may go with three months\' notice. Not read: the developer terms, and what a token limited to one doc or to reading looks like when refused.'},
 updates:'Live, slightly behind: each request reads the latest snapshot of the doc.',
 coverage:'The docs a user has opened, a doc\'s tables and views, a table\'s columns and its rows as plain values. Pages and their text, formulas, controls, comments, permissions and analytics are not read.',
 operations:{
  docs:{means:'The docs the token\'s user may open and has opened at least once, the latest touched first: name, owner, workspace, folder, and when it was made and last changed.',
   params:{search:{type:'string',means:'Only docs that match this.',example:'launch'},owned:{type:'boolean',means:'true: only docs the user owns.'},count:{type:'integer',means:'How many (default 200, up to 5,000). Each 100 are one request, and listing docs is allowed four in six seconds.'}},
   returns:{shape:'records',paging:'100 a request (limit); '+PAGING,fields:[id('id','The doc\'s id: what tables, columns and rows take as doc'),s('name','Its name'),s('owner','The owner\'s email'),s('owner_name','The owner\'s name'),id('workspace_id','The workspace it is in'),id('folder_id','The folder it is in'),time('created_at','When it was made'),time('updated_at','When it last changed'),u('url','Its address')]},
   examples:[{args:{},finds:'The 200 docs the user touched last.'},{args:{search:'launch',owned:true},finds:'The user\'s own docs that match "launch".'}],pitfalls:['A doc shared with the user but never opened is not listed.']},
  tables:{means:'The tables and views of one doc: name, whether a table or a view, and the page it is on.',params:{doc:DOC},
   returns:{shape:'records',paging:PAGING,fields:[id('doc_id','The doc asked for'),id('id','The table\'s id: what columns and rows take as table'),s('name','Its name'),s('kind','table, view or database'),s('page','The page it is on'),id('page_id','That page\'s id'),u('url','Its address')]},
   examples:[{args:{doc:'AbCDeFGH'},finds:'Every table and view of the doc.'}],pitfalls:['A view shows rows of a table: reading both counts the same rows twice.']},
  columns:{means:'The columns of one table: name, kind of value, whether it is the column that names a row, and its formula where it is calculated.',params:{doc:DOC,table:TABLE},
   returns:{shape:'records',paging:PAGING,fields:[id('doc_id','The doc asked for'),s('table','The table asked for'),id('id','The column\'s id'),s('name','Its name'),s('kind','The kind of value: text, number, currency, date, person, lookup, checkbox, select …'),b('is_list','Whether a cell may hold several values'),b('display','Whether it is the column that names a row'),b('calculated','Whether it has a formula'),s('formula','That formula')]},
   examples:[{args:{doc:'AbCDeFGH',table:'grid-pqRst-U'},finds:'What the table\'s columns are, before reading its rows.'}]},
  rows:{means:'The rows of one table: each row\'s id, name, place, when made and changed, and one field per column of the table — text, numbers and true or false as they are, a list as comma-separated text.',
   params:{doc:DOC,table:TABLE,visible_only:{type:'boolean',means:'true: only the rows and columns the table shows.'},count:{type:'integer',means:'How many (default 500, up to 100,000). Each 200 asked for are one request; Coda may give fewer a page.'}},
   returns:{shape:'records',paging:'200 a request asked for (limit); '+PAGING,fields:[id('row_id','The row\'s id'),s('row_name','The row\'s name: the value of its display column'),{name:'row_index',means:'Its place in the table',type:'number'},time('row_created_at','When the row was made'),time('row_updated_at','When it last changed — not counting columns that are calculated'),u('row_url','Its address'),
    {name:'(the table\'s columns)',means:'One field per column, named after it in lower case with _ for what is not a letter or digit: text, a number, true or false; several values as comma-separated text; anything else as JSON'}]},
   examples:[{args:{doc:'AbCDeFGH',table:'grid-pqRst-U'},finds:'The first 500 rows, oldest first, one field per column.'}],
   pitfalls:['Money and dates come as the doc shows them ("$12.34"), as text: clean them before adding up.','A column named like one of the row_ fields, or like another column once in lower case, gets a _ after its name.','Rows come in the order they were made, not the order on screen.']},
 },
 check:{operation:'docs',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
