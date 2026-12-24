import type {SourceSpec,FieldSpec} from '../spec';
// Help Scout, studied 2026-12-23 from its Inbox API documentation (developer.helpscout.com/mailbox-api/:
// authentication, rate limiting, pagination, List Conversations v2 and v3, List Inboxes). There was no account to
// ask, so the live check has never run. A per-user source: a company connects its own Help Scout with an app's id and secret.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string):FieldSpec=>({name,means,type:'number'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const helpscoutSpec:SourceSpec={
 id:'helpscout',name:'Help Scout',publisher:'Help Scout PBC',firstHand:true,
 homepage:'https://www.helpscout.com',docs:'https://developer.helpscout.com/mailbox-api/',base:'https://api.helpscout.net',
 terms:{licence:'The company\'s own account data, under the Help Scout terms of service',use:'The conversations and inboxes are those the app\'s user may see, and are seen here by the user who connected alone. They name customers and colleagues: the company answers for how that is used. Read-only: only GET requests are made, and the one POST that exchanges the app\'s id and secret for a token; nothing is sent, changed or deleted.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'HELPSCOUT_API_KEY',perUser:true,paceMs:300,
  rateLimit:'By plan, counted by the minute for every user of the account together; the figures are in a help article that was not read. Over the limit is HTTP 429, with X-RateLimit-Retry-After. Requests are spaced 0.3 seconds apart.',
  notes:'The secret of a connection is "<app id>:<app secret>" of an app made in Help Scout (Your Profile > My Apps). With them a token is asked for at each run (the Client Credentials flow; a token is good for two days) and sent as a Bearer token. Conversations are read from the v3 list: the v2 list is deprecated and is removed on 2027-03-01. Inboxes are read from /v2/mailboxes, the only list of them in the pages read. Not read: how many conversations a v3 page holds.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The conversations and inboxes of one Help Scout account. The threads (messages) of a conversation are not read.',
 operations:{
  conversations:{means:'Conversations, the newest first: number, subject, status, inbox, who it is assigned to, the customer, tags, how it came in, when created and closed, and since when the customer waits.',
   params:{status:{type:'string',means:'Only conversations in this status (default all here; open: active and pending).',values:['active','pending','closed','spam','open','all']},inbox:{type:'string',means:'Only those of this inbox, by its id (inboxes lists them).',example:'123'},tag:{type:'string',means:'Only those with this tag; several, comma-separated, for any of them.',example:'vip'},
    assigned_to:{type:'string',means:'Only those assigned to this user, by id.',example:'1771'},since:{type:'string',means:'Only those created after this day or moment (UTC).',example:'2026-11-01'},modified_since:{type:'string',means:'Only those changed after this day or moment (UTC).',example:'2026-12-01'},
    sort:{type:'string',means:'What to order by, the latest first (default createdAt).',values:['createdAt','modifiedAt','waitingSince','number']},count:{type:'integer',means:'How many (default 500, up to 50,000). Each request brings one page of Help Scout\'s own size.'}},
   returns:{shape:'records',paging:'a page a request; the next is the address under _links.next, until it is absent; no total is given',fields:[id('id','The conversation\'s id'),n('number','Its number, as people see it'),s('subject','Its subject'),s('status','active, pending, closed or spam'),s('state','Its state, in Help Scout\'s own word: published … (the list was not read)'),s('kind','How it is held, in Help Scout\'s own word: email … (the list was not read)'),id('inbox_id','The inbox it is in'),
    s('assignee','Who it is assigned to'),s('assignee_email','Their email'),s('customer','The customer it is with'),s('customer_email','Their email'),s('tags','Its tags, comma-separated'),n('threads','How many threads (messages and notes) it holds'),s('source','How it came in, in Help Scout\'s own word: email …'),s('via','Who began it, in Help Scout\'s own word: customer …'),s('preview','The start of its latest text'),
    time('created_at','When it began'),time('closed_at','When it was closed'),s('closed_by','Who closed it'),time('updated_at','When a user last changed it'),time('waiting_since','Since when the customer waits for an answer'),{name:'url',means:'Its page in Help Scout',type:'url'}]},
   examples:[{args:{status:'open'},finds:'What is waiting to be dealt with.'},{args:{status:'closed',since:'2026-12-01'},finds:'Conversations begun since the first of December and closed by now.'}],
   pitfalls:['Help Scout itself lists only active conversations when no status is named; here all are asked for unless status says otherwise.','There is no total: the list is read page by page until the last.','since goes by when a conversation began, not when it was closed.']},
  inboxes:{means:'The inboxes (mailboxes) of the company: name, the address it receives at, when made and last changed.',params:{},
   returns:{shape:'records',paging:'50 a request (page), until the last of totalPages',fields:[id('id','The inbox\'s id'),s('name','Its name'),s('email','The address it receives at'),s('slug','Its short code'),time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'Every inbox of the account.'}]},
 },
 check:{operation:'inboxes',args:{},expect:{minRows:0,fields:['id','name']}},
};
