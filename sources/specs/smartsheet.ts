import type {SourceSpec,FieldSpec} from '../spec';
// Smartsheet, studied 2026-12-23 from its API documentation (developers.smartsheet.com/api/smartsheet/:
// introduction, authentication, pagination, scalability options, and the reference pages List sheets and Get sheet).
// There was no account to ask, so the live check has never run. A per-user source: a user connects their own
// Smartsheet with an access token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string):FieldSpec=>({name,means,type:'number'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const smartsheetSpec:SourceSpec={
 id:'smartsheet',name:'Smartsheet',publisher:'Smartsheet Inc.',firstHand:true,
 homepage:'https://www.smartsheet.com',docs:'https://developers.smartsheet.com/api/smartsheet/introduction',base:'https://api.smartsheet.com/2.0',
 terms:{licence:'The user\'s own account data, under the Smartsheet user agreement and developer agreement',use:'The sheets are those the token\'s user can open, and what they hold is seen here by the user who connected alone. Read-only: only GET requests are made; no row is added, changed or deleted.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'SMARTSHEET_ACCESS_TOKEN',perUser:true,settings:['region?'],paceMs:250,
  rateLimit:'300 requests a minute for a token. Over the limit is HTTP 429 with errorCode 4003. Requests are spaced a quarter of a second apart.',
  notes:'The secret of a connection is an access token made in the product (Account > Personal Settings > API Access), sent as a Bearer token; it reads what its user can open. The setting region is "eu", "au" or "gov" for an account kept at smartsheet.eu, smartsheet.au or smartsheetgov.com (each has its own tokens); left out, smartsheet.com. Not read: how many rows a page of a sheet may hold at most, so the 100 it holds by default are asked for.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The sheets one Smartsheet user can open, and the cells of one sheet at a time. Reports, dashboards, attachments, discussions and cell history are not read.',
 operations:{
  sheets:{means:'The sheets the user can open: name, their access to it, when made and last changed, and its address.',
   params:{modified_since:{type:'string',means:'Only sheets changed on or after this day or moment (UTC).',example:'2026-11-01'},count:{type:'integer',means:'How many (default 1,000, up to 50,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (pageSize), page by page from 1 to totalPages',fields:[id('id','The sheet\'s id'),s('name','Its name'),s('access_level','The user\'s access: VIEWER, COMMENTER, EDITOR, EDITOR_SHARE, ADMIN or OWNER'),time('created_at','When it was made'),time('modified_at','When it last changed'),{name:'url',means:'Its address in Smartsheet',type:'url'}]},
   examples:[{args:{},finds:'Every sheet the user can open, with the ids cells asks for.'},{args:{modified_since:'2026-12-01'},finds:'Sheets changed since the first of December.'}]},
  cells:{means:'The filled cells of one sheet, row by row from the top: the row\'s number, the column\'s title and type, the value and how the sheet shows it. One row here for each cell that holds something.',
   params:{sheet:{type:'string',means:'The sheet, by its id (sheets lists them).',example:'4583173393803140',required:true},modified_since:{type:'string',means:'Only rows changed since this day or moment (UTC).',example:'2026-12-01'},rows:{type:'integer',means:'How many rows of the sheet to read, from the top (default 1,000, up to 100,000). Each 100 rows are one request.'}},
   returns:{shape:'records',paging:'100 rows of the sheet a request (pageSize), page by page from 1, until totalRowCount is read',fields:[id('sheet_id','The sheet'),id('row_id','The row\'s id'),n('row_number','Its place in the sheet, from 1'),id('parent_row_id','The row it is indented under'),id('column_id','The column\'s id'),s('column','The column\'s title'),
    s('column_type','What the column holds: TEXT_NUMBER, DATE, CONTACT_LIST, CHECKBOX, PICKLIST …'),n('column_index','The column\'s place, from 0'),s('value','The cell\'s value, as text: a number, a date, true or false, or the text itself'),n('number','The value as a number, where it is one'),s('display_value','How the sheet shows it: with its currency sign, its percent, the contact\'s name'),
    time('row_created_at','When the row was made'),time('row_modified_at','When the row last changed')]},
   examples:[{args:{sheet:'4583173393803140'},finds:'The first 1,000 rows of one sheet, cell by cell.'},{args:{sheet:'4583173393803140',modified_since:'2026-12-01'},finds:'The rows changed since the first of December.'}],
   pitfalls:['The shape is long: one row here is one cell. Turn on column to get the sheet back as a table, by row_number.','Empty cells are left out, so a row with nothing in it does not appear.','rows counts rows of the sheet, not rows returned: 1,000 rows of a twenty-column sheet are up to 20,000 here.','Each sheet has its own columns: read one sheet at a time and do not stack two.']},
 },
 check:{operation:'sheets',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
