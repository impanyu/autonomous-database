import type {SourceSpec,FieldSpec} from '../spec';
// Front, studied 2026-12-23 from its developer documentation (dev.frontapp.com: authentication, API tokens, rate
// limits, pagination, the query object, and the reference pages of the three lists read). There was no account to
// ask, so the live check has never run. A per-user source: a company connects its own Front with an API token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const frontSpec:SourceSpec={
 id:'front',name:'Front',publisher:'FrontApp, Inc.',firstHand:true,
 homepage:'https://front.com',docs:'https://dev.frontapp.com/reference/introduction',base:'https://api2.frontapp.com',
 terms:{licence:'The company\'s own account data, under the Front terms of service',use:'The conversations, inboxes and teammates are those the token reaches, and are seen here by the user who connected alone. They name customers and colleagues: the company answers for how that is used. Read-only: only GET requests are made; nothing is sent, changed or deleted.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'FRONT_API_TOKEN',perUser:true,paceMs:1300,
  rateLimit:'50 requests a minute on the Starter plan, 100 on Professional, 200 on Enterprise, counted for the whole company and not for one token. Over the limit is HTTP 429 with a retry-after header. Requests are spaced 1.3 seconds apart, the pace of the smallest plan.',
  notes:'The secret of a connection is an API token (Settings > Developers > API tokens) with the feature "Access resources" and the Read permission, sent as a Bearer token; its namespaces (global, shared, private) decide which inboxes and conversations it reaches. Front names the next page by a whole address on the company\'s own host: only its page_token is taken and asked for at api2.frontapp.com. Times come as seconds since 1970 and are given as ISO 8601.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The conversations, inboxes and teammates of one Front company that the token reaches. Messages and comments inside a conversation are not read.',
 operations:{
  conversations:{means:'Conversations, the most recently updated first: subject, status, who it is assigned to, the main recipient, tags, when created, last updated and waiting since.',
   params:{status:{type:'string',means:'Only conversations in this status. Left out: whatever Front lists by default.',values:['assigned','unassigned','archived','trashed']},count:{type:'integer',means:'How many (default 500, up to 50,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (limit); the next is the page_token of _pagination.next, until that is null',fields:[id('id','The conversation\'s id (cnv_…)'),s('subject','The subject of its first message'),s('status','assigned, unassigned, archived or deleted'),s('status_category','open, waiting or resolved — where ticketing is on'),s('kind','conversation, discussion or task'),
    s('assignee','The teammate it is assigned to, by name'),s('assignee_email','Their email'),s('recipient','The main recipient\'s handle: an email address, a phone number …'),s('recipient_name','Their name'),s('recipient_role','from, to, cc, bcc or reply-to'),s('tags','Its tags, comma-separated'),s('tickets','The ticket ids tied to it, comma-separated'),
    b('private','Whether it is private'),time('created_at','When it began'),time('updated_at','When it was last updated'),time('waiting_since','When the oldest message still unanswered came in')]},
   examples:[{args:{status:'unassigned'},finds:'What nobody has taken yet.'},{args:{count:2000},finds:'The 2,000 most recently updated conversations.'}],
   pitfalls:['A page may hold fewer than 100 and not be the last: only a missing next page ends the list, so a count is not known in advance.','status says deleted where the filter says trashed.','waiting_since is given for every conversation the API gives it for: read it with status, an archived one is not waiting.']},
  inboxes:{means:'The inboxes of the company that the token reaches: name, and whether it is one teammate\'s own or open to a whole team.',params:{},
   returns:{shape:'records',fields:[id('id','The inbox\'s id (inb_…)'),s('name','Its name'),b('private','Whether it is one teammate\'s own'),b('public','Whether every member of its team has it by default')]},
   examples:[{args:{},finds:'Every inbox the token reaches.'}]},
  teammates:{means:'The teammates of the company: name, username, email, whether an admin, available or blocked, and what kind of teammate.',params:{},
   returns:{shape:'records',fields:[id('id','The teammate\'s id (tea_…)'),s('name','First and last name'),s('username','The name used in @ mentions'),s('email','Their email'),s('first_name','First name'),s('last_name','Last name'),b('admin','Whether an admin of the company'),b('available','Whether marked available'),b('blocked','Whether the account is blocked'),
    s('kind','user for a person; visitor, rule, integration, api … for what acts in a person\'s place')]},
   examples:[{args:{},finds:'Everyone in the company, and what acts in its name.'}],pitfalls:['Rules, integrations and bots are among the rows: keep kind "user" for people.']},
 },
 check:{operation:'inboxes',args:{},expect:{minRows:0,fields:['id','name']}},
};
