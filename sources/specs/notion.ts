import type {SourceSpec} from '../spec';
// Notion, studied 2026-12-21 from the documentation only (developers.notion.com/reference: post-search,
// query-a-data-source, page-property-values, request-limits, versioning; the upgrade guides of 2025-09-03,
// 2026-03-11 and 2026-12-01): there was no workspace to ask, so the live check has never run. A per-user source:
// each user connects their own workspace with the token of an integration they made there.
export const notionSpec:SourceSpec={
 id:'notion',name:'Notion',publisher:'Notion Labs, Inc.',firstHand:true,
 homepage:'https://www.notion.com',docs:'https://developers.notion.com/reference/query-a-data-source',base:'https://api.notion.com',
 terms:{licence:'The user\'s own workspace content, under the Notion terms for developers and the workspace\'s own agreement with Notion',use:'The content belongs to the workspace that connected it and is read with the token of an integration made there; it is theirs alone to see. Only the pages and databases shared with that integration are reached. Read-only: nothing here creates or changes a page.'},
 access:{auth:'key',keyEnv:'NOTION_ACCESS_TOKEN',perUser:true,paceMs:350,
  rateLimit:'180 requests a minute per connection (3 a second on average; 600 a minute on Business and Enterprise), and about 3 a second for queries of a data source. A request over the limit is HTTP 429 with Retry-After in seconds.',
  notes:'The key of a connection is the token of an internal integration (a "connection") made in the workspace at notion.so/profile/integrations with the capability to read content, sent as "Authorization: Bearer <token>". It reaches only what was shared with it: each database is given to it from the database\'s ••• menu > Connections. No settings. The Notion-Version header is pinned to 2026-03-11: from 2026-12-01 a row comes with its title only unless each other property is asked for by name.'},
 updates:'Live: each request reads the workspace as it is at that moment.',
 coverage:'The databases of one Notion workspace that were shared with the integration, and their rows. Not the text inside pages.',
 operations:{
  databases:{means:'The databases the integration was given — each data source of a database is one row — the last changed first.',
   params:{query:{type:'string',means:'Only those whose title has these words.',example:'Tasks'},count:{type:'integer',means:'How many (default 100, up to 10,000).'}},
   returns:{shape:'records',paging:'100 a request (page_size); the next page is start_cursor=<next_cursor> while has_more is true',fields:[{name:'id',means:'Id of the data source: what rows takes as database',type:'id'},{name:'title',means:'Its title',type:'string'},{name:'description',means:'Its description',type:'string'},
    {name:'database_id',means:'The database that holds it (the id seen in the database\'s address)',type:'id'},{name:'url',means:'Its page in Notion',type:'url'},{name:'properties',means:'Its columns, each as "name (type)", comma-separated',type:'string'},{name:'created_at',means:'When it was made',unit:'ISO 8601, UTC',type:'date'},{name:'updated_at',means:'Last change',unit:'ISO 8601, UTC',type:'date'},{name:'in_trash',means:'true if it is in the bin'}]},
   examples:[{args:{},finds:'Every database shared with the integration.'},{args:{query:'Tasks'},finds:'The databases whose title has "Tasks".'}],
   pitfalls:['A database not shared with the integration is not listed, even if its user can open it.','A database with several data sources is several rows, with the same title.','The search matches titles only, and a database made a moment ago may not be found yet.']},
  rows:{means:'The rows (pages) of one database, one column per property, each as one plain value.',
   params:{database:{type:'string',means:'The database: the id of its data source as databases lists it, or the id of the database itself — the 32 letters and digits in its address; its first data source is then read.',example:'98024f3c-b1d3-4aec-a301-f01e0dacf023',required:true},count:{type:'integer',means:'How many (default 100, up to 10,000). Each 100 is one request.'}},
   returns:{shape:'records',paging:'100 a request (page_size); the next page is start_cursor=<next_cursor> while has_more is true',limits:'Notion stops a query at 10,000 results',fields:[{name:'page_id',means:'Id of the row\'s page',type:'id'},{name:'url',means:'The row\'s page in Notion',type:'url'},{name:'created_time',means:'When the row was made',unit:'ISO 8601, UTC',type:'date'},{name:'last_edited_time',means:'Last change',unit:'ISO 8601, UTC',type:'date'},
    {name:'(the database\'s own properties)',means:'One column per property, under its name: text as text; a number, a checkbox as they are; a select or status as its name; several choices, people or related pages joined by commas; a date as its start, or start/end for a range; a formula or rollup as what it works out'}]},
   examples:[{args:{database:'98024f3c-b1d3-4aec-a301-f01e0dacf023',count:1000},finds:'The first 1,000 rows of that database.'}],
   pitfalls:['A related page comes as its id, not as its title; a relation shows at most 25 of them.','A person comes as their name, or their id when the integration may not read names.','A file kept in Notion comes as its name only: its address expires within the hour.','A date with a time carries its offset; one without is a plain day.','Rows in the bin are left out.']},
 },
 check:{operation:'databases',args:{count:1},expect:{minRows:1,fields:['id','title']}},
};
