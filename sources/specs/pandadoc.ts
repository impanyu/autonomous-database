import type {SourceSpec,FieldSpec} from '../spec';
// PandaDoc, studied 2026-12-25 from its developer pages (developers.pandadoc.com/reference: API key authentication,
// List documents and Limits), its published OpenAPI file (github.com/PandaDoc/pandadoc-openapi-specification) and
// its API terms of use (pandadoc.com/api-terms-of-use). There was no account to ask, so the live check has never
// run. A per-user source: a workspace connects its own PandaDoc with an API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const COUNT={type:'integer' as const,means:'How many (default 500, up to 20,000). Each 100 are one request.'};
const SEARCH={type:'string' as const,means:'Only those whose name holds this (a document\'s reference number too).',example:'Acme'};
const PAGING='100 a request (count), page by page from 1 until a page is not full';
export const pandadocSpec:SourceSpec={
 id:'pandadoc',name:'PandaDoc',publisher:'PandaDoc',firstHand:true,
 homepage:'https://www.pandadoc.com',docs:'https://developers.pandadoc.com/reference/about',base:'https://api.pandadoc.com/public/v1',
 terms:{licence:'The workspace\'s own documents, under the PandaDoc terms and its API terms of use',use:'The documents and templates are the workspace\'s own, seen here by the user who connected alone. A document\'s name often names the customer it is for. PandaDoc\'s API terms forbid letting a third party reach its service through one\'s access and passing its service on, and ask that the API be used as documented; they do not speak of keeping what it returns, and let a user\'s content be handled only as that user allows. So what is read is for the workspace itself. Read-only: only GET requests are made; nothing is created, sent, signed or deleted, and a document\'s content, recipients and fields are not read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'PANDADOC_API_KEY',perUser:true,paceMs:200,
  rateLimit:'For a user, over a sliding minute, by kind of request: lists ("List, Status, Delete") 2,000 a minute with a production key; with a sandbox key 10 a minute for any endpoint. Over the limit is HTTP 429. Requests are spaced 0.2 seconds apart — too fast for a sandbox key on long reads.',
  notes:'The secret of a connection is an API key (Dev Center > Configuration), sent as "Authorization: API-Key <key>"; a sandbox key and a production key are both made there, on every plan. Several keys of one user share that user\'s limit. Statuses are filtered by number and come as words (document.draft …), given here without "document.". Not written in the pages read: how a list ends — no total and no next page come — so it is read until a page is not full; the time zone of the date filters (sent as UTC); and whether the key of one member reads the whole workspace\'s documents or that member\'s.'},
 updates:'Live: each request reads the workspace as it is at that moment.',
 coverage:'The documents and templates of one PandaDoc workspace, by name, status and dates. A document\'s content, value, recipients, fields and signatures, contacts, forms and folders are not read.',
 operations:{
  documents:{means:'Documents, as PandaDoc lists them (by when the status last changed): name, status, version, and when it was made, changed, sent, completed and expires.',
   params:{status:{type:'string',means:'Only documents in this status.',values:['draft','sent','completed','uploaded','error','viewed','waiting_approval','approved','rejected','waiting_pay','paid','voided','declined','external_review','scheduled']},search:SEARCH,since:{type:'string',means:'Only documents made at or after this day or moment (UTC).',example:'2026-12-01'},until:{type:'string',means:'Only documents made before this day or moment (UTC).',example:'2027-01-01'},
    modified_since:{type:'string',means:'Only documents changed at or after this day or moment (UTC).',example:'2026-12-01'},completed_since:{type:'string',means:'Only documents completed at or after this day or moment (UTC).',example:'2026-12-01'},count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The document\'s id'),s('name','Its name'),s('status','Where it stands: draft, sent, viewed, completed, paid, declined, voided …'),s('version','Its version'),time('date_created','When it was made'),time('date_modified','When it last changed'),time('date_sent','When it was sent'),time('date_completed','When everyone had signed'),time('expiration_date','When it expires')]},
   examples:[{args:{status:'sent'},finds:'Documents sent and not yet completed.'},{args:{status:'completed',completed_since:'2026-12-01'},finds:'What was signed since the first of December.'}],
   pitfalls:['The list carries no amount: what a quote is worth is not among the fields.','A document seen by its recipient moves from sent to viewed: count both as awaiting an answer.','The order of the rows is by when the status last changed, a date the list itself does not carry.']},
  templates:{means:'The templates documents are made from: name, version, and when it was made and last changed.',params:{search:SEARCH,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The template\'s id'),s('name','Its name'),s('version','Its version'),time('date_created','When it was made'),time('date_modified','When it last changed'),time('content_date_modified','When its content last changed')]},
   examples:[{args:{},finds:'The templates of the workspace, up to 500.'}]},
 },
 check:{operation:'templates',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
