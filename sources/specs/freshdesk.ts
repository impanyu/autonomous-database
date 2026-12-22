import type {SourceSpec,FieldSpec} from '../spec';
// Freshdesk, studied 2026-12-22 from the documentation only (developers.freshdesk.com/api: authentication, schema,
// pagination, rate limit, errors, the ticket attributes and properties, List All Tickets): there was no account to
// ask, so the live check has never run. The sections on contacts, companies, agents and satisfaction ratings could
// not be read, so only tickets are here. A per-user source: each user connects their own help desk with an API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
export const freshdeskSpec:SourceSpec={
 id:'freshdesk',name:'Freshdesk',publisher:'Freshworks Inc.',firstHand:true,
 homepage:'https://www.freshworks.com/freshdesk/',docs:'https://developers.freshdesk.com/api/',base:'https://{domain}.freshdesk.com',
 terms:{licence:'The user\'s own account data, under the Freshworks Terms of Service and its API terms',use:'The data belongs to the help desk that connected it and is read with an API key of one of its agents; it is that user\'s alone to see. Tickets hold personal data of the people who wrote in (names, addresses, what they asked): the account holder answers for how it is used. Read-only: nothing here creates or changes a ticket.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'FRESHDESK_API_KEY',perUser:true,paceMs:700,
  rateLimit:'By plan, for the whole help desk: from 100 requests a minute on the smallest plan to 700 on the largest, the list of tickets less; a page here costs three (the list and its two embedded parts). Over it is HTTP 429 with Retry-After (seconds).',
  notes:'API v2, asked at https://<domain>.freshdesk.com/api/v2/ — the help desk\'s own freshdesk.com address, not a custom one. Settings: {domain} — the first part of that address (yours.freshdesk.com). The secret of a connection is the API key of an agent (Profile settings > View API key), sent as the user name of HTTP Basic auth with any password; it can do whatever that agent can. Everything here is read; nothing is written. The address given for a ticket\'s page (/a/tickets/<id>) is how the help desk writes it, not something the API documentation states.'},
 updates:'Live: each request reads the help desk as it is at that moment.',
 coverage:'One Freshdesk help desk: its tickets that are neither deleted nor spam, changed in the period asked — 30,000 at most a question. Contacts, companies, agents and satisfaction ratings are not read: who asked comes with the ticket (name and email), who has it by id only.',
 operations:{
  tickets:{means:'Tickets changed since a day, last changed first: subject, status, priority, channel, who asked, who has it, and when it was first replied to and resolved.',
   params:{since:{type:'string',means:'Only tickets changed since this day or moment (UTC). Default: two years ago.',example:'2026-11-01'},status:{type:'string',means:'Only tickets in this status.',values:['open','pending','resolved','closed']},count:{type:'integer',means:'How many (default 500, up to 30,000). Each 100 is one request.'}},
   returns:{shape:'records',paging:'100 a request (per_page), the next is page=<n+1> until a page is not full',limits:'300 pages (30,000 tickets) at most; the answer says when that end was reached.',fields:[id('id','Number of the ticket'),s('subject','What it is about'),s('description','What was asked, as plain text (only where the help desk gives it in lists)'),s('status','open, pending, resolved or closed — or "status <n>" for one of the help desk\'s own'),s('priority','low, medium, high or urgent'),s('type','The sort of request, as the help desk names its types'),
    s('channel','email, portal, phone, chat, feedback widget, outbound email — or "source <n>"'),id('requester_id','Id of the contact who asked'),s('requester_name','Their name'),s('requester_email','Their email'),id('assignee_id','Id of the agent who has it (responder_id)'),id('group_id','Id of the group it is with'),id('organization_id','Id of the company of the one who asked (company_id)'),id('product_id','Id of the product it is about'),
    s('tags','Its tags, comma-separated'),{name:'closed',means:'true when resolved or closed'},{name:'escalated',means:'true when it went past its due time'},{name:'first_reply_late',means:'true when the first reply went past its due time'},time('created_at','When it came'),time('updated_at','Last change'),time('due_at','When it is due'),time('first_reply_due_at','When the first reply is due'),
    time('first_replied_at','When an agent first replied'),time('solved_at','When it was resolved'),time('closed_at','When it was closed'),n('first_reply_minutes','From its coming to the first reply, by the clock','minutes'),n('resolution_minutes','From its coming to its resolution, by the clock','minutes'),{name:'url',means:'Its page in the help desk',type:'url'}]},
   examples:[{args:{},finds:'The 500 tickets changed last, of the last two years.'},{args:{since:'2026-12-01',status:'open',count:5000},finds:'Open tickets changed since the first of December.'}],
   pitfalls:['status is asked of each page after it is read: a rare status among many tickets takes many requests.','The minutes are by the clock, not by business hours.','A help desk made after November 2018 gives no description in lists: it is empty there.','Deleted tickets and spam are not listed.']},
 },
 check:{operation:'tickets',args:{count:1},expect:{minRows:0,fields:['id','subject','status']}},
};
