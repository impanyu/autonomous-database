import type {SourceSpec,FieldSpec} from '../spec';
// Calendly, studied 2026-12-22 from the API description Calendly publishes (the OpenAPI file behind
// developer.calendly.com/api-docs); its pages on rate limits and on personal access tokens could not be read. There
// was no account to ask, so the live check has never run. A per-user source: each user connects their own Calendly.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,...(unit?{unit}:{}),type:'number'});
const WHEN={since:{type:'string' as const,means:'Only meetings that start on or after this day or moment (UTC).',example:'2026-11-01'},until:{type:'string' as const,means:'Only meetings that start before this day or moment (UTC).',example:'2027-01-01'},canceled:{type:'boolean' as const,means:'true: only canceled ones; false: only those not canceled. Left out: both.'}};
const MEETING:FieldSpec[]=[s('kind','The kind of meeting, by its name: Intro call'),time('starts','When it starts'),time('ends','When it ends'),n('minutes','How long it is','minutes'),s('host','Who hosts it'),s('place','How it is held: zoom, google_conference, physical, outbound_call …'),s('where','The address or the link to join')];
export const calendlySpec:SourceSpec={
 id:'calendly',name:'Calendly',publisher:'Calendly, LLC',firstHand:true,
 homepage:'https://calendly.com',docs:'https://developer.calendly.com/api-docs',base:'https://api.calendly.com',
 terms:{licence:'The user\'s own account data, under the Calendly Terms and its developer terms',use:'The meetings are those of the user who connected the account and are theirs alone to see. They name the people who booked, with their emails and what they answered: the account holder answers for how that is used. Read-only: nothing is booked, changed or canceled.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'CALENDLY_ACCESS_TOKEN',perUser:true,paceMs:900,
  rateLimit:'Not read: the page on rate limits would not open. Over the limit is HTTP 429; requests are spaced apart.',
  notes:'The secret of a connection is a personal access token (Integrations & apps > API & webhooks), sent as a Bearer token. No settings. Only the meetings of the token\'s own user are read; those of every member of an organisation need an owner\'s or admin\'s token and are not asked for. Which plans may make a token was not read. bookings asks once more for each meeting: narrow it with since.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The meetings booked with one Calendly user, past and to come, canceled ones too, and the people who booked them.',
 operations:{
  meetings:{means:'Meetings booked with the token\'s user, latest first: what kind each is, when it starts and ends, who hosts it, where it is held, how many were invited, and whether it was canceled and why.',
   params:{...WHEN,count:{type:'integer',means:'How many (default 500, up to 20,000). Each 100 is one request.'}},
   returns:{shape:'records',paging:'100 a request (count), the next is page_token=<pagination.next_page_token>',fields:[{name:'id',means:'The meeting\'s id',type:'id'},s('name','What the meeting is called'),...MEETING,s('status','active or canceled'),s('host_email','The host\'s email'),n('invitees','How many are invited and have not canceled'),n('seats','How many may book it'),s('canceled_by','Who canceled it'),s('canceled_why','The reason given'),s('notes','The host\'s notes'),time('created_at','When it was booked'),time('updated_at','Last change')]},
   examples:[{args:{since:'2026-12-01'},finds:'Meetings from the first of December on.'},{args:{canceled:true},finds:'Canceled meetings.'}]},
  bookings:{means:'Who booked each meeting, latest meeting first — one row for each person invited: their name and email, the meeting and when it is, whether they canceled or did not show, what they answered to the booking questions, where they came from, and what they paid.',
   params:{...WHEN,count:{type:'integer',means:'How many meetings are read (default 200, up to 2,000). Each is one request.'}},
   returns:{shape:'records',paging:'meetings 100 a request; the people invited to each, one request (100 at most)',fields:[{name:'id',means:'The booking\'s id',type:'id'},s('name','Who booked'),s('email','Their email'),s('meeting','The id of the meeting'),...MEETING,s('status','booked (to come), held (its time has passed), canceled or no show'),s('canceled_by','Who canceled'),s('canceled_why','The reason given'),{name:'rescheduled',means:'Whether this booking was moved to another time (true or false)'},
    s('answers','What they answered when booking, a line each: the question, a colon, the answer'),s('timezone','Their time zone'),s('source','Where they came from (utm_source)'),s('medium','By what means (utm_medium)'),s('campaign','The campaign (utm_campaign)'),n('paid','What they paid to book'),s('currency','In which currency'),time('booked_at','When they booked'),time('updated_at','Last change')]},
   examples:[{args:{since:'2026-12-01'},finds:'Who booked the meetings from the first of December on.'}],
   pitfalls:['held says only that the time has passed and no one canceled or was marked a no show: Calendly does not know whether a meeting took place.','A rescheduled booking shows twice: the old one canceled with rescheduled true, the new one beside it.','One request a meeting: narrow with since rather than read years.']},
 },
 check:{operation:'meetings',args:{count:1},expect:{minRows:0,fields:['id','starts']}},
};
