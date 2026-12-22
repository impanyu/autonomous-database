import type {SourceSpec,FieldSpec} from '../spec';
// monday.com, studied 2026-12-22 from the documentation only (developer.monday.com/api-reference): there was no
// account to ask, so the live check has never run. A per-user source: each user connects their own account.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string):FieldSpec=>({name,means,type:'number'});
export const mondaySpec:SourceSpec={
 id:'monday',name:'monday.com',publisher:'monday.com Ltd.',firstHand:true,
 homepage:'https://monday.com',docs:'https://developer.monday.com/api-reference',base:'https://api.monday.com/v2',
 terms:{licence:'The user\'s own account data, under the monday.com Terms of Service and its developer terms',use:'The data belongs to the account of the user who connected it and is read with a token they made; it is theirs alone to see. Items name people (who has one, who made it): the account holder answers for how that is used. Read-only: only questions are sent, nothing is changed.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'MONDAY_API_TOKEN',perUser:true,settings:['board?'],paceMs:1500,
  rateLimit:'Calls a day: 200 on a free account, 1,000 on Basic and Standard, 10,000 on Pro, 25,000 on Enterprise (reset at midnight UTC). Besides, 10,000,000 points of complexity a minute for a personal token (1,000,000 on free and trial accounts) and 5,000,000 a question. Over it is HTTP 429 or an error in the answer.',
  notes:'GraphQL: every question is a POST to https://api.monday.com/v2. The secret of a connection is a personal token (profile picture > Developers > My access tokens), sent in the header Authorization as it is, without "Bearer"; it sees what its user sees. Every request says API-Version 2026-10, the current one when studied: monday.com retires versions by the quarter, and this one will need renewing. Setting, optional: board, the id of one board — without it items are read from the 25 boards used last. A free account\'s 200 calls a day are few: name one board and a count. A board\'s columns are its user\'s own, so of an item come its first status, people and date column and every column as words; whether a status counts as not begun is told from its words (To do, Not started, Backlog …). Archived and deleted items, subitems, updates and files are not read.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The boards a token reaches and the active items on them, with each item\'s columns as words.',
 operations:{
  boards:{means:'The boards the token reaches, last used first: each one\'s name, workspace, kind and how many items it holds.',
   params:{count:{type:'integer',means:'How many (default 100, up to 2,000). Each 100 is one request.'}},
   returns:{shape:'records',paging:'100 a request (limit), the next is page+1 until a page of fewer',fields:[{name:'id',means:'The board\'s id',type:'id'},s('name','Its name'),s('workspace','The workspace it is in'),s('kind','public, private or share'),s('state','active, archived or deleted'),s('description','What it says of itself'),n('items','How many items it holds'),time('updated_at','Last change'),{name:'url',means:'Its page',type:'url'}]},
   examples:[{args:{},finds:'The 100 boards used last.'}]},
  items:{means:'The items of a board — tasks, deals, requests, whatever the board holds: what each is, its group, its status and whether that counts as done, who has it, when it is due, and every column as words.',
   params:{board:{type:'string',means:'The id of one board (boards lists them). Left out: the one the connection names, else the 25 used last.',example:'1234567890'},count:{type:'integer',means:'How many (default 500, up to 50,000). Each 100 is one request.'}},
   returns:{shape:'records',paging:'100 a request (items_page limit), the next is next_items_page(cursor) while a cursor comes back',fields:[{name:'id',means:'The item\'s id',type:'id'},s('name','What it is'),s('board','The board it is on'),s('board_id','That board\'s id'),s('group','The group of the board it is in'),s('status','What its first status column says, in the team\'s own words'),{name:'done',means:'Whether that status counts as done on the board (true or false)'},s('status_category','To Do, In Progress or Done'),s('assignee','Who its first people column names, comma-separated'),{name:'due',means:'The day in its first date column',unit:'YYYY-MM-DD',type:'date'},s('creator','Who made it'),s('parent','The id of the item above it'),
    s('columns','Every column that says something, a line each: the column, a colon, what it says'),time('created_at','When it was made'),time('updated_at','Last change'),{name:'url',means:'Its page',type:'url'}]},
   examples:[{args:{board:'1234567890'},finds:'The first 500 items of one board.'},{args:{},finds:'Items of the boards used last.'}],
   pitfalls:['A board may hold deals, leads or stock as well as tasks: status, assignee and due are only its first columns of those kinds — columns has them all.','There is no day an item was done: done says only that it is done now.','Without board only the 25 boards used last are read.']},
 },
 check:{operation:'boards',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
