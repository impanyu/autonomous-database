import type {SourceSpec,ParamSpec} from '../spec';
// Airtable, studied 2026-12-21 from the documentation only (airtable.com/developers/web/api: list-bases,
// get-base-schema, list-records, rate-limits): there was no account to ask, so the live check has never run.
// A per-user source: each user connects their own Airtable account with a personal access token.
const base:ParamSpec={type:'string',means:'The base, by its id (app…): bases lists them, and it is in the base\'s address, airtable.com/app…/….',example:'appSW9R5uCNmRmfl6',required:true};
export const airtableSpec:SourceSpec={
 id:'airtable',name:'Airtable',publisher:'Formagrid Inc. (Airtable)',firstHand:true,
 homepage:'https://www.airtable.com',docs:'https://airtable.com/developers/web/api/introduction',base:'https://api.airtable.com',
 terms:{licence:'The user\'s own bases, under the Airtable Terms of Service and Developer Policy',use:'The data belongs to the account holder who connected it and is read with a token they made for this; it is theirs alone to see. A base may hold personal data of other people: the account holder is its controller. Read-only: nothing here creates or changes a record.'},
 access:{auth:'key',keyEnv:'AIRTABLE_ACCESS_TOKEN',perUser:true,paceMs:250,
  rateLimit:'5 requests a second per base, and 50 a second for all the personal access tokens of one user. A request over the limit is HTTP 429, and so is every other for the next 30 seconds.',
  notes:'The key of a connection is a personal access token (pat…), made at airtable.com/create/tokens with the scopes data.records:read and schema.bases:read and with access to the bases to be read — a token reaches only the bases it was given. It is sent as "Authorization: Bearer <token>". No settings.'},
 updates:'Live: each request reads the base as it is at that moment.',
 coverage:'The Airtable bases one personal access token was given: their tables, columns and records.',
 operations:{
  bases:{means:'The bases the token reaches.',params:{count:{type:'integer',means:'How many (default 1,000, up to 10,000).'}},
   returns:{shape:'records',paging:'1,000 a request; the next page is offset=<offset> while the answer carries one',fields:[{name:'id',means:'Base id (app…): what tables and records take as base',type:'id'},{name:'name',means:'The base\'s name',type:'string'},{name:'permission',means:'What the token may do there: none, read, comment, edit or create',type:'string'}]},
   examples:[{args:{},finds:'Every base the token was given.'}],
   pitfalls:['A base the token was not given access to is not listed, even if its user can open it.']},
  tables:{means:'The tables of one base, each with its columns (name and type) and its views.',params:{base},
   returns:{shape:'records',fields:[{name:'id',means:'Table id (tbl…)',type:'id'},{name:'name',means:'The table\'s name: what records takes as table',type:'string'},{name:'description',means:'Its description, when it has one',type:'string'},{name:'primary_field',means:'The column that names each record',type:'string'},{name:'fields',means:'How many columns it has',type:'number'},
    {name:'columns',means:'Its columns, each as "name (type)", comma-separated',type:'string'},{name:'views',means:'Its views by name, comma-separated',type:'string'}]},
   examples:[{args:{base:'appSW9R5uCNmRmfl6'},finds:'The tables of that base and what columns each has.'}]},
  records:{means:'The records of one table as rows, one column per column of the table, each cell as one plain value.',
   params:{base,table:{type:'string',means:'The table, by its id (tbl…) or its name. An id still works after the table is renamed.',example:'Orders',required:true},view:{type:'string',means:'Only the records of this view, in the view\'s order: its id (viw…) or name.',example:'Grid view'},
    fields:{type:'list',means:'Only these columns, by name.',example:'Name,Status'},formula:{type:'string',means:'Only the records for which this Airtable formula is true.',example:'{Status} = \'Done\''},count:{type:'integer',means:'How many (default 100, up to 50,000). Each 100 is one request.'}},
   returns:{shape:'records',paging:'100 a request (pageSize); the next page is offset=<offset> while the answer carries one',fields:[{name:'record_id',means:'Record id (rec…)',type:'id'},{name:'created_time',means:'When the record was created',unit:'ISO 8601, UTC',type:'date'},
    {name:'(the table\'s own columns)',means:'One column per column of the table, under its name: text, numbers and flags as they are; several choices, linked records or lookups joined by commas; an attachment as its address; a collaborator as their name'}]},
   examples:[{args:{base:'appSW9R5uCNmRmfl6',table:'Orders',count:1000},finds:'The first 1,000 records of the table Orders.'},{args:{base:'appSW9R5uCNmRmfl6',table:'Orders',view:'Open orders'},finds:'The records of one view, in its order.'}],
   pitfalls:['Airtable leaves an empty cell out: a column that is empty in every record read does not appear at all.','A linked record comes as its record id (rec…), not as the name it shows in Airtable.','An attachment\'s address expires after a few hours.','Paging can time out when the pages are asked too slowly (LIST_RECORDS_ITERATOR_NOT_AVAILABLE): the list is then asked again from the start.','Without a view the order is not the one seen in Airtable.']},
 },
 check:{operation:'bases',args:{count:1},expect:{minRows:1,fields:['id','name']}},
};
