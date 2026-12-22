import type {SourceSpec,FieldSpec} from '../spec';
// Gorgias, studied 2026-12-22 from the documentation only (developers.gorgias.com): there was no account to ask, so
// the live check has never run. A per-user source: a shop connects its help desk with its own email and API key.
const at=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
export const gorgiasSpec:SourceSpec={
 id:'gorgias',name:'Gorgias',publisher:'Gorgias Inc.',firstHand:true,
 homepage:'https://www.gorgias.com',docs:'https://developers.gorgias.com/reference/introduction',base:'https://{domain}.gorgias.com/api',
 terms:{licence:'The shop\'s own records, under the Gorgias Terms of Service',use:'One\'s own help desk: seen by the user who connected the account alone. Tickets name the people who wrote in: the shop answers for how they are used. Read-only: nothing is changed.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'GORGIAS_API_KEY',perUser:true,paceMs:600,
  rateLimit:'40 requests in 20 seconds for an API key (a leaky bucket); over it HTTP 429 with Retry-after.',
  notes:'The secret of a connection is "<account email>:<API key>", sent as HTTP Basic. Setting: {domain} — the first part of the help desk\'s address ("acme" of acme.gorgias.com). Tickets cannot be asked by date: they are read the latest changed first, and a reading "since" a day stops at the first older ticket. Not documented, so assumed: where the key is made in the account, what an unknown key is answered with (401), and that the last page has no next_cursor. Customers are not read: their list is documented in two shapes that do not agree.'},
 updates:'Live: each request reads the help desk as it is at that moment.',
 coverage:'The tickets of one Gorgias help desk, those in the trash left out.',
 operations:{
  tickets:{means:'Tickets of the help desk, the latest changed first: subject and first lines, status (open or closed), priority, channel, who asked, who has it, tags, how many messages, and when it came, changed and was closed.',
   params:{since:{type:'string',means:'Only tickets changed since this day or moment (GMT).',example:'2026-12-01'},status:{type:'string',means:'Only tickets in this status: open or closed.',example:'open'},count:{type:'integer',means:'How many (default 500, up to 100,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (limit); the next is cursor=<meta.next_cursor>',fields:[{name:'id',means:'The ticket\'s id',type:'id'},s('subject','What it is about'),s('description','Its first lines'),s('status','open or closed'),s('priority','critical, high, normal or low'),s('channel','How it came: email, chat, instagram …'),s('via','Through what it was made'),s('language','Its language (two letters)'),{name:'requester_id',means:'The id of the customer who wrote',type:'id'},s('requester','Their name'),s('requester_email','Their email'),{name:'assignee_id',means:'The id of the agent who has it',type:'id'},s('assignee','Their name'),s('team','The team that has it'),s('tags','Its tags, comma-separated'),{name:'closed',means:'Whether it is closed (true or false)'},{name:'spam',means:'Whether it was marked as spam (true or false)'},{name:'from_agent',means:'Whether its first message was sent by an agent (true or false)'},{name:'messages',means:'How many messages it has',type:'number'},at('created_at','When it came'),at('updated_at','When it last changed'),at('closed_at','When it was closed; empty while open'),at('last_message_at','When its last message was sent'),at('last_received_at','When the customer last wrote'),at('snoozed_until','Until when it is put aside'),{name:'resolution_minutes',means:'Minutes from when it came to when it was closed, by the clock; empty while open',type:'number',unit:'minutes'}]},
   examples:[{args:{status:'open'},finds:'The open tickets, the latest changed first.'},{args:{since:'2026-12-01'},finds:'What changed since December.'}],
   pitfalls:['A ticket closed and opened again is open: closed_at is then empty though it was closed once.','Spam is among the rows, marked spam: leave it out when counting what customers asked.','status narrows after reading: count is of the tickets kept, and many requests may be spent to find them.']},
 },
 check:{operation:'tickets',args:{count:1},expect:{minRows:0,fields:['id','status']}},
};
