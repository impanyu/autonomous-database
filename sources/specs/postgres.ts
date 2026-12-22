import type {SourceSpec,ParamSpec} from '../spec';
// A database of the user's own — PostgreSQL or MySQL — written 2026-12-21 against the engines' own catalogue
// (information_schema) and tried against a stand-in only: no real database outside was asked.
// A per-user source: each user connects their own database with a password; the place is in the settings.
const table:ParamSpec={type:'string',means:'The table, as tables names it: "orders", or "sales.orders" when it is in another schema than the connection\'s.',example:'orders',required:true};
const spec=(engine:'postgres'|'mysql'):SourceSpec=>{const pg=engine==='postgres',name=pg?'PostgreSQL':'MySQL';return {
 id:engine,name:name+' database',publisher:'The account holder (their own database)',firstHand:true,
 homepage:pg?'https://www.postgresql.org':'https://www.mysql.com',docs:pg?'https://www.postgresql.org/docs/current/information-schema.html':'https://dev.mysql.com/doc/refman/8.4/en/information-schema.html',base:'https://{host}',
 terms:{licence:'The user\'s own data',use:'The data belongs to whoever connected the database and is theirs alone to see. It may hold personal data of other people: the account holder is its controller. Read-only: the session cannot write, and nothing here asks it to.'},
 access:{auth:'key',keyEnv:pg?'OWN_POSTGRES_PASSWORD':'OWN_MYSQL_PASSWORD',perUser:true,settings:['database','user','port?','schema?','tls?'],paceMs:100,
  rateLimit:'The database\'s own limits. One connection a question, closed after it; a question has thirty seconds.',
  notes:'The key of a connection is the password of a database user — best one made for this that may only read (grant select). Settings: {"host": "db.example.com", "database": "shop", "user": "reader"}, and when they are not the usual: "port" ('+(pg?'5432':'3306')+'), "schema" ('+(pg?'public':'the database itself')+'), "tls". The database must accept connections from outside over an encrypted connection; a private address is never connected to. Its certificate is checked: where the provider signs with an authority of its own (Amazon RDS, '+(pg?'Supabase':'DigitalOcean')+'), connect with "tls": "encrypted" — still encrypted, the certificate not checked. '+(pg?'Supabase, Neon, RDS, Cloud SQL, Azure, Render, Railway and a server of one\'s own are all asked the same way.':'MariaDB, PlanetScale, RDS, Cloud SQL, Azure and a server of one\'s own (a shop\'s, a WordPress site\'s) are all asked the same way.')},
 updates:'Live: each request reads the database as it is at that moment.',
 coverage:'Every table and view the database user may read.',
 operations:{
  tables:{means:'The tables and views this user may read, with about how many rows each holds.',params:{},
   returns:{shape:'records',fields:[{name:'schema',means:'The schema it is in',type:'string'},{name:'table',means:'Its name',type:'string'},{name:'name',means:'What columns and rows take as table',type:'id'},{name:'kind',means:'table or view',type:'string'},{name:'about_rows',means:'About how many rows, as the database last counted (empty when it has not)',type:'number'}]},
   examples:[{args:{},finds:'Every table the user may read.'}],
   pitfalls:['about_rows is the database\'s own estimate: it can be zero for a table that was never analysed, and is empty for a view.']},
  columns:{means:'The columns of one table: name, type, whether it may be empty.',params:{table},
   returns:{shape:'records',fields:[{name:'column',means:'The column\'s name',type:'id'},{name:'type',means:'Its type, as the database says it',type:'string'},{name:'may_be_empty',means:'Whether a row may leave it empty (true or false)'},{name:'position',means:'Its place in the table',type:'number'}]},
   examples:[{args:{table:'orders'},finds:'What columns the table orders has.'}]},
  rows:{means:'The rows of one table as plain rows: the columns named (all when none), under one condition at most, in an order.',
   params:{table,columns:{type:'list',means:'Only these columns.',example:'id,email,total'},where_column:{type:'string',means:'A column the rows are chosen by: with where_value, the rows where it is exactly that.',example:'status'},where_value:{type:'string',means:'The value where_column must have.',example:'paid'},
    since_column:{type:'string',means:'A column of dates or rising numbers: with since, only the rows at or after it — for reading what is new.',example:'updated_at'},since:{type:'string',means:'The date or number since_column starts from.',example:'2026-01-01'},
    order_by:{type:'string',means:'The column the rows come ordered by; "-column" for the largest or newest first.',example:'-created_at'},count:{type:'integer',means:'How many rows (default 1,000, up to 200,000).'}},
   returns:{shape:'records',paging:'5,000 rows a question, by limit and offset',fields:[{name:'(the table\'s own columns)',means:'One column per column of the table, under its name: a date as ISO text, a number as a number, JSON as text; bytes are left out'}]},
   examples:[{args:{table:'orders',order_by:'-created_at',count:500},finds:'The newest 500 orders.'},{args:{table:'orders',since_column:'updated_at',since:'2026-12-01'},finds:'The orders changed since the first of December.'}],
   pitfalls:[...(pg?[]:['about_rows is an estimate for InnoDB tables and can be far off.']),'Without order_by (or since_column) the database gives rows in no promised order, and parts read one after another may overlap: name an order when reading more than 5,000.','A very large whole number or a number with many decimals comes as text, so that nothing is lost.','A table is read as it is: joins and sums are done after the rows are in, by the refinery.']},
 },
 check:{operation:'tables',args:{},expect:{minRows:1,fields:['name','kind']}},
};};
export const postgresSpec=spec('postgres'),mysqlSpec=spec('mysql');
