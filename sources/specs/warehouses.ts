import type {SourceSpec,ParamSpec,OperationSpec} from '../spec';
// Two warehouses of the user's own — Snowflake and BigQuery — studied 2026-12-23 from their publishers' documentation
// only (docs.snowflake.com: the SQL API, programmatic access tokens, the information schema, identifiers, account
// identifiers; cloud.google.com/bigquery/docs: the REST reference, parameterized queries, the error table, paging):
// there was no account to ask, so neither live check has ever run. Both answer the same three questions as a database
// of the user's own (tables, columns, rows), and nobody writes SQL.
const rowParams=(table:ParamSpec,example:string):Record<string,ParamSpec>=>({table,columns:{type:'list',means:'Only these columns.',example},where_column:{type:'string',means:'A column the rows are chosen by: with where_value, the rows where it is exactly that.',example:'STATUS'},where_value:{type:'string',means:'The value where_column must have.',example:'paid'},
 since_column:{type:'string',means:'A column of dates or rising numbers: with since, only the rows at or after it — for reading what is new.',example:'UPDATED_AT'},since:{type:'string',means:'The date or number since_column starts from.',example:'2026-01-01'},
 order_by:{type:'string',means:'The column the rows come ordered by; "-column" for the largest or newest first.',example:'-CREATED_AT'},count:{type:'integer',means:'How many rows (default 1,000, up to 200,000).'}});
const tablesOp=(means:string,schema:string,rows:string,pitfalls:string[]):OperationSpec=>({means,params:{},
 returns:{shape:'records',fields:[{name:'schema',means:schema,type:'string'},{name:'table',means:'Its name',type:'string'},{name:'name',means:'What columns and rows take as table',type:'id'},{name:'kind',means:'table or view (BigQuery also: external, snapshot)',type:'string'},{name:'about_rows',means:rows,type:'number'}]},
 examples:[{args:{},finds:'Every table the connection may read.'}],pitfalls});
const columnsOp=(table:ParamSpec,example:string):OperationSpec=>({means:'The columns of one table: name, type, whether it may be empty.',params:{table},
 returns:{shape:'records',fields:[{name:'column',means:'The column\'s name',type:'id'},{name:'type',means:'Its type, as the warehouse says it',type:'string'},{name:'may_be_empty',means:'Whether a row may leave it empty (true or false)'},{name:'position',means:'Its place in the table',type:'number'}]},
 examples:[{args:{table:example},finds:'What columns the table has.'}]});
const OWN={licence:'The user\'s own data',use:'The data belongs to whoever connected the warehouse and is theirs alone to see. It may hold personal data of other people: the account holder is its controller. Read-only: every question is a reading one, put together by the platform; nothing here writes, creates or deletes.'};
const sfTable:ParamSpec={type:'string',means:'The table, as tables names it: "ORDERS", or "SALES.ORDERS" when it is in another schema than the connection\'s. A name written without capitals is also looked for in capitals.',example:'ORDERS',required:true};
export const snowflakeSpec:SourceSpec={
 id:'snowflake',name:'Snowflake',publisher:'The account holder (their own Snowflake account)',firstHand:true,
 homepage:'https://www.snowflake.com',docs:'https://docs.snowflake.com/en/developer-guide/sql-api/index',base:'https://{account}.snowflakecomputing.com',
 terms:OWN,
 access:{auth:'key',keyEnv:'SNOWFLAKE_ACCESS_TOKEN',perUser:true,settings:['database','warehouse?','schema?','role?'],paceMs:200,
  rateLimit:'Snowflake publishes no number: it answers HTTP 429 when asked too much. A question has a minute; the warehouse it runs on is billed to its owner for the time it runs.',
  notes:'The Snowflake SQL API (POST /api/v2/statements). The key of a connection is a programmatic access token of a Snowflake user — best a user made for this whose role may only read (grant usage on the warehouse, database and schemas, select on the tables). Snowflake lets a token in only when its user is under a network policy that admits the platform\'s address, unless the account relaxed that; a token lasts 15 days unless made to last longer (up to 365), after which its user connects again. It is sent as "Authorization: Bearer <token>", never in an address. Settings: {"account": "myorg-myaccount", "database": "SALES"}, and when the user\'s own defaults are not the ones meant: "warehouse", "schema" (PUBLIC when not said), "role". The account is the account identifier, organisation and account name joined by a hyphen (a legacy locator with its region, "xy12345.us-east-2.aws", also works). Not stated in the documentation read: what HTTP 401 says exactly, any rate limit, how long a result is kept.'},
 updates:'Live: each request reads the warehouse as it is at that moment.',
 coverage:'Every table and view of the connection\'s database that its role may read.',
 operations:{
  tables:tablesOp('The tables and views this role may read in the connection\'s database, with how many rows each holds.','The schema it is in','How many rows, as Snowflake counts them (empty for a view)',['Only the connection\'s database is listed: another database is another connection.','At most 2,000 are listed.']),
  columns:columnsOp(sfTable,'ORDERS'),
  rows:{means:'The rows of one table as plain rows: the columns named (all when none), under one condition at most, in an order.',params:rowParams(sfTable,'ID,EMAIL,TOTAL'),
   returns:{shape:'records',paging:'10,000 rows a question, by limit and offset; a large answer comes in partitions (GET …/statements/<handle>?partition=<n>)',fields:[{name:'(the table\'s own columns)',means:'One column per column of the table, under its name: a date or moment as ISO text (moments by UTC), a number as a number, a variant, object or array as JSON text; bytes are left out'}]},
   examples:[{args:{table:'ORDERS',order_by:'-CREATED_AT',count:500},finds:'The newest 500 orders.'},{args:{table:'ORDERS',since_column:'UPDATED_AT',since:'2026-12-01'},finds:'The orders changed since the first of December.'}],
   pitfalls:['Names are as the catalogue has them, usually in capitals; a column named without regard to capitals is found when only one is meant.','Without order_by (or since_column) Snowflake gives rows in no promised order, and parts read one after another may overlap: name an order when reading more than 10,000.','A very large whole number or a number with many decimals comes as text, so that nothing is lost.','Each question starts the warehouse if it is suspended, which its owner pays for.','A table is read as it is: joins and sums are done after the rows are in, by the refinery.']},
 },
 check:{operation:'tables',args:{},expect:{minRows:1,fields:['name','kind']}},
};
const bqTable:ParamSpec={type:'string',means:'The table, as tables names it: "orders" when the connection names a dataset, else "sales.orders" (dataset, then table).',example:'sales.orders',required:true};
export const bigquerySpec:SourceSpec={
 id:'bigquery',name:'BigQuery',publisher:'The account holder (their own Google Cloud project)',firstHand:true,
 homepage:'https://cloud.google.com/bigquery',docs:'https://cloud.google.com/bigquery/docs/reference/rest',base:'https://bigquery.googleapis.com',
 terms:OWN,
 access:{auth:'key',keyEnv:'BIGQUERY_ACCESS_TOKEN',perUser:true,settings:['project','dataset?','location?','max_gb?'],paceMs:200,
  signIn:{authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scopes:['https://www.googleapis.com/auth/bigquery.readonly'],clientIdEnv:'GOOGLE_DRIVE_CLIENT_ID',clientSecretEnv:'GOOGLE_DRIVE_CLIENT_SECRET',extra:{access_type:'offline',prompt:'consent'}},
  rateLimit:'The project\'s own quotas; over them BigQuery answers HTTP 403 with the reason rateLimitExceeded or quotaExceeded. Reading a table whole runs no query; a condition or an order runs one, which Google bills its project by the bytes read — never more than the connection\'s "max_gb" (10 when not said) a question.',
  notes:'The BigQuery REST API v2. A user signs in with Google and allows reading only (the scope bigquery.readonly); the account needs to read the data (the role BigQuery Data Viewer) and, for a condition or an order, to run jobs in the project (BigQuery Job User). Settings: {"project": "my-project"}, and "dataset" for the one whose tables are named without it, "location" when the data is not in the US, "max_gb" for how many gigabytes one question may bill. The pages read do not say how each type of value is written in an answer: values are read by the schema\'s type, and a moment is understood as microseconds or as seconds.'},
 updates:'Live: each request reads the warehouse as it is at that moment (rows still in the streaming buffer may be missing from a table read whole).',
 coverage:'Every table and view of the project that the account may read.',
 operations:{
  tables:tablesOp('The tables and views of the connection\'s dataset — or, when it names none, of every dataset of the project.','The dataset it is in','Always empty: BigQuery does not count rows in its list of tables',['At most 2,000 tables of 200 datasets are listed.']),
  columns:columnsOp(bqTable,'sales.orders'),
  rows:{means:'The rows of one table as plain rows: the columns named (all when none), under one condition at most, in an order. Read whole, a table runs no query; a condition, an order or a view runs one.',params:rowParams(bqTable,'id,email,total'),
   returns:{shape:'records',paging:'10,000 rows a request, by pageToken (tabledata.list for a table read whole; jobs.getQueryResults for a query, which itself runs once)',fields:[{name:'(the table\'s own columns)',means:'One column per column of the table, under its name: a moment as ISO text by UTC, a number as a number, a record or a repeated column as JSON text; bytes are left out'}]},
   examples:[{args:{table:'sales.orders',count:5000},finds:'5,000 rows of the table as it is, without a query.'},{args:{table:'sales.orders',since_column:'updated_at',since:'2026-12-01'},finds:'The orders changed since the first of December (a query).'}],
   pitfalls:['A condition or an order runs a query billed by the bytes of the columns it reads, whatever the count: name only the columns needed. A question that would bill more than "max_gb" is refused before it runs.','A project without billing can only read tables whole.','A view cannot be read whole: it always runs a query.','Read whole, rows come in the table\'s stored order, which is no promised order.','A very large whole number or a number with many decimals comes as text, so that nothing is lost.','A table is read as it is: joins and sums are done after the rows are in, by the refinery.']},
 },
 check:{operation:'tables',args:{},expect:{minRows:1,fields:['name','kind']}},
};
