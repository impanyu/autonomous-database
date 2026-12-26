import type {SourceSpec,FieldSpec} from '../spec';
// Baserow, studied 2026-12-25 from its documentation (baserow.io/docs/apis/rest-api), the OpenAPI file it publishes
// (api.baserow.io/api/schema.json: the database token scheme, and the all-tables, fields and rows endpoints) and
// its terms and conditions. There was no account to ask, so the live check has never run. A per-user source: a
// workspace connects its own Baserow tables with a database token.
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const TABLE={type:'integer' as const,means:'The table, by its number (tables lists them).',example:'123',required:true};
export const baserowSpec:SourceSpec={
 id:'baserow',name:'Baserow',publisher:'Baserow',firstHand:true,
 homepage:'https://baserow.io',docs:'https://baserow.io/docs/apis/rest-api',base:'https://api.baserow.io',
 terms:{licence:'The workspace\'s own tables, under the Baserow terms and conditions',use:'The tables and rows are those the token was allowed, and are seen here by the user who connected alone. A table holds whatever the team keeps in it — people, customers, money: the team answers for how that is used. Baserow\'s terms, as read, do not speak of the API or of keeping what it returns; they forbid passing its software on to others and use that overloads its service. Read-only: only GET requests are made; no row is added, changed or deleted. A token allowed to read alone is enough and is the one to give.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'BASEROW_DATABASE_TOKEN',perUser:true,paceMs:500,
  rateLimit:'No figure is published in the pages read. Over a limit is taken to be HTTP 429. Requests are spaced 0.5 seconds apart.',
  notes:'The secret of a connection is a database token, made with the permissions it is to have, sent as "Authorization: Token <token>". It reaches only the tables it was allowed; the list of tables works with a database token alone. This is Baserow\'s own cloud (api.baserow.io): a Baserow someone hosts themselves is at another address and is not asked here. Not written in the pages read: any rate limit; the largest page — so no size is asked for and the pages come as large as Baserow makes them; how a choice, a linked row or a file comes in a row (an object is given by its value or name, failing that as JSON); and where in the app a token is made.'},
 updates:'Live: each request reads the table as it is at that moment.',
 coverage:'The tables a database token reaches on Baserow\'s cloud, their fields and their rows as plain values. Views, files, row comments and history, and self-hosted Baserow are not read.',
 operations:{
  tables:{means:'The tables the token may create, read, change or delete rows in: number, name, place in its database, and the database it is in.',params:{},
   returns:{shape:'records',fields:[id('id','The table\'s number: what fields and rows take as table'),s('name','Its name'),{name:'position',means:'Its place among the tables of its database',type:'number'},id('database_id','The database it is in')]},
   examples:[{args:{},finds:'Every table the token reaches.'}]},
  fields:{means:'The fields (columns) of one table: name, kind, whether it is the one that names a row, whether read-only, and its description.',params:{table:TABLE},
   returns:{shape:'records',fields:[id('table_id','The table asked for'),id('id','The field\'s number'),s('name','Its name'),s('type','Its kind: text, long_text, number, boolean, date, link_row, single_select, formula …'),{name:'position',means:'Its place among the fields',type:'number'},b('is_primary','Whether it is the field that names a row'),b('read_only','Whether its values cannot be written'),s('description','What is written of it')]},
   examples:[{args:{table:123},finds:'What the table\'s columns are, before reading its rows.'}]},
  rows:{means:'The rows of one table: each row\'s number and one field per column of the table — text, numbers and true or false as they are, a choice or a linked row by its value or name, several as comma-separated text.',
   params:{table:TABLE,search:{type:'string',means:'Only rows in which this is found.',example:'Acme'},view:{type:'integer',means:'Only the rows of this view, with its filters and order, by its number.',example:'456'},count:{type:'integer',means:'How many (default 500, up to 100,000). Each page is one request.'}},
   returns:{shape:'records',paging:'page by page from 1, of the size Baserow gives, while the answer names a next page',fields:[id('row_id','The row\'s number'),{name:'(the table\'s columns)',means:'One field per column, named after it in lower case with _ for what is not a letter or digit: text, a number, true or false; several values as comma-separated text; anything else by its value or name, or as JSON'}]},
   examples:[{args:{table:123},finds:'The first 500 rows, one field per column.'},{args:{table:123,search:'Acme'},finds:'Rows in which "Acme" is found.'}],
   pitfalls:['A number field may come as text ("12.50"): make it a number before adding up.','A column named row_id, or like another column once in lower case, gets a _ after its name.']},
 },
 check:{operation:'tables',args:{},expect:{minRows:0,fields:['id','name']}},
};
