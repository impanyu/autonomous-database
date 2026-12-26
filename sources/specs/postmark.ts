import type {SourceSpec,FieldSpec} from '../spec';
// Postmark, studied 2026-12-25 from its developer pages (postmarkapp.com/developer/api: overview, bounce-api,
// messages-api and stats-api) and its terms of service. There was no account to ask, so the live check has never
// run. A per-user source: a user connects one Postmark server with that server's API token.
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const SINCE={type:'string' as const,means:'From this day or moment, in Eastern Time as Postmark reads it.',example:'2026-12-01'},UNTIL={type:'string' as const,means:'To this day or moment (Eastern Time), itself included.',example:'2026-12-07T23:00:00'};
const TAG={type:'string' as const,means:'Only mail sent with this tag.',example:'Invitation'},STREAM={type:'string' as const,means:'Only this message stream, by its id.',example:'outbound'};
const COUNT={type:'integer' as const,means:'How many (default 500, up to 10,000 — Postmark lists no further; narrow with since and until). Each 500 are one request.'};
const PAGING='500 a request (count), the next by offset until a page is not full or TotalCount is reached; count and offset together stay within 10,000';
export const postmarkSpec:SourceSpec={
 id:'postmark',name:'Postmark',publisher:'ActiveCampaign (Postmark)',firstHand:true,
 homepage:'https://postmarkapp.com',docs:'https://postmarkapp.com/developer/api/overview',base:'https://api.postmarkapp.com',
 terms:{licence:'The server\'s own mail records, under the Postmark terms of service',use:'The messages, bounces and figures are the server\'s own, seen here by the user who connected alone. Messages and bounces carry the email addresses of the people written to: personal data the sender answers for; a bounced address is kept to stop writing to it. Postmark\'s terms ask that the service be reached through its approved APIs, forbid scripts that scrape it, and give a licence that is not passed on to others: what is read is for the account itself. They say nothing of keeping what the API returns. Read-only: only GET requests are made; no mail is sent, no bounce is activated, and no message body or bounce dump is read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'POSTMARK_SERVER_TOKEN',perUser:true,paceMs:250,
  rateLimit:'No figure is published: over what Postmark finds acceptable is HTTP 429, and it asks that the rate be reduced. Requests are spaced 0.25 seconds apart.',
  notes:'The secret of a connection is a server API token (the server\'s API Tokens tab), sent in the header X-Postmark-Server-Token: it reads that one server; an account token does not. A list reaches 10,000 rows of a search and no further: more is read span by span. Dates to filter by are read in Eastern Time, and the days of sent_by_day are Eastern days. With no stream named, messages and bounces are those of the default transactional stream ("outbound"); the figures are of every stream. Not written in the pages read: whether a recipient or tag is matched whole or in part, every status a message can show, and whether the two rates are of a hundred (the example reads so).'},
 updates:'Live: each request reads the server as it is at that moment.',
 coverage:'The outbound messages, the bounces and the sending figures of one Postmark server. Inbound mail, message bodies, opens and clicks one by one, templates and suppressions are not read.',
 operations:{
  messages:{means:'Messages the server sent, as Postmark lists them: from, to, subject, tag, stream, status, when it was received for sending, and whether opens and links are tracked.',
   params:{recipient:{type:'string',means:'Only messages to this address.',example:'ann@example.org'},status:{type:'string',means:'Only messages in this status.',values:['queued','sent']},since:SINCE,until:UNTIL,tag:TAG,stream:STREAM,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('message_id','The message\'s id'),s('stream','The message stream it went through'),s('tag','Its tag'),s('from_address','The sender, as written: "Name" <address>'),s('to_address','The addresses it was to, comma-separated'),n('recipients','How many it went to in all, copies included'),s('subject','Its subject'),s('status','Its status, in Postmark\'s word: Sent, Queued …'),
    {name:'received_at',means:'When Postmark received it for sending',unit:'ISO 8601 with its offset',type:'date'},b('track_opens','Whether opens are tracked'),s('track_links','Which links are tracked, in Postmark\'s word: HtmlAndText …'),n('attachments','How many attachments'),b('sandboxed','Whether it was sent in sandbox mode, not delivered')]},
   examples:[{args:{since:'2026-12-01'},finds:'The 500 messages Postmark lists first since the first of December.'},{args:{recipient:'ann@example.org'},finds:'What was sent to one address.'}],
   pitfalls:['Past 10,000 messages of a search nothing more comes: ask day by day.','Only the default transactional stream is listed unless a stream is named.','The order of the rows is Postmark\'s own and is not documented: sort by received_at.']},
  bounces:{means:'Addresses that bounced, as Postmark lists them: the address, the kind of bounce, what the mail server said, the message and its subject, when, and whether the address is now inactive.',
   params:{type:{type:'string',means:'Only bounces of this kind, in Postmark\'s own word.',example:'HardBounce'},inactive:{type:'boolean',means:'true: only addresses made inactive by the bounce; false: only those still sent to.'},since:SINCE,until:UNTIL,tag:TAG,stream:STREAM,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The bounce\'s id'),s('type','Its kind, in Postmark\'s word: HardBounce …'),n('type_code','That kind\'s number'),s('name','The kind in plain words'),s('tag','The tag of the message'),id('message_id','The message that bounced'),s('stream','Its message stream'),s('description','What this kind of bounce means'),s('details','What the mail server said'),
    s('email','The address that bounced'),s('from_address','The sender'),s('subject','The subject of the message'),{name:'bounced_at',means:'When it bounced',unit:'ISO 8601 with its offset',type:'date'},b('inactive','Whether Postmark has stopped sending to the address'),b('can_activate','Whether the address can be made active again')]},
   examples:[{args:{type:'HardBounce',since:'2026-12-01'},finds:'Addresses that do not exist, since the first of December.'},{args:{inactive:true},finds:'Addresses Postmark no longer sends to.'}],
   pitfalls:['Postmark counts spam complaints among its kinds of bounce: read type before calling a row a bounce.','Past 10,000 bounces of a search nothing more comes: ask span by span.']},
  stats:{means:'The server\'s sending figures over a span, as one row: sent, bounced, spam complaints, the two rates, opens, clicks and how much was tracked.',params:{since:SINCE,until:UNTIL,tag:TAG,stream:STREAM},
   returns:{shape:'records',fields:[n('sent','Messages sent'),n('bounced','Messages that bounced'),n('smtp_api_errors','Messages refused at sending'),n('bounce_rate','Bounced among sent, as Postmark gives it — the example reads as a percentage'),n('spam_complaints','Spam complaints'),n('spam_complaints_rate','Complaints among sent, likewise'),n('opens','Opens'),n('unique_opens','Messages opened at least once'),
    n('tracked','Messages sent with tracking'),n('with_link_tracking','Messages sent with link tracking'),n('with_open_tracking','Messages sent with open tracking'),n('tracked_links_sent','Tracked links sent'),n('unique_links_clicked','Tracked links clicked at least once'),n('total_clicks','Clicks')]},
   examples:[{args:{since:'2026-12-01',until:'2026-12-31'},finds:'December as one row.'}],pitfalls:['One row for the whole span: for a series ask sent_by_day, or one span at a time.','Opens and clicks count only mail sent with tracking.']},
  sent_by_day:{means:'How many messages the server sent on each day of a span.',params:{since:SINCE,until:UNTIL,tag:TAG,stream:STREAM},
   returns:{shape:'series',fields:[{name:'date',means:'The day, in Eastern Time',unit:'YYYY-MM-DD',type:'date'},n('sent','Messages sent that day')]},
   examples:[{args:{since:'2026-12-01',until:'2026-12-31'},finds:'December, day by day.'}],pitfalls:['A day on which nothing was sent has no row.']},
 },
 check:{operation:'stats',args:{},expect:{minRows:1,fields:['sent','bounced']}},
};
