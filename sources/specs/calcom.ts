import type {SourceSpec,FieldSpec} from '../spec';
// Cal.com, studied 2026-12-25 from its documentation (cal.com/docs/api-reference/v2/introduction), its published
// OpenAPI file (github.com/calcom/cal.com: docs/api-reference/v2/openapi.json — Get all bookings, Get all event
// types) and its terms (cal.com/terms). There was no account to ask, so the live check has never run. A per-user
// source: a user connects their own Cal.com with an API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const calcomSpec:SourceSpec={
 id:'calcom',name:'Cal.com',publisher:'Cal.com, Inc.',firstHand:true,
 homepage:'https://cal.com',docs:'https://cal.com/docs/api-reference/v2/introduction',base:'https://api.cal.com/v2',
 terms:{licence:'The user\'s own bookings and event types, under the Cal.com terms',use:'The bookings and event types are the key\'s user\'s own, seen here by the user who connected alone. Bookings name the people who booked, with their email addresses: personal data the user answers for. Cal.com\'s terms forbid reaching the service by automated means other than its documented API, ask that the API be used within its rate limits, and forbid offering the service on to others unless the plan allows it; they say nothing in particular of keeping what the API returns. Read-only: only GET requests are made; nothing is booked, moved or cancelled.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'CALCOM_API_KEY',perUser:true,paceMs:550,
  rateLimit:'120 requests a minute for an API key (Cal.com raises it on request). Over the limit is taken to be HTTP 429. Requests are spaced 0.55 seconds apart.',
  notes:'The secret of a connection is an API key (Settings > Security; live keys begin cal_live_), sent as "Authorization: Bearer <key>". A key made with an expiry answers 401 once past it, and a new one must then be connected. Each endpoint is asked with the version header the reference requires (cal-api-version: 2024-08-13 for bookings, 2024-06-14 for event types): without it an older shape comes. Cal.com says it recommends OAuth for applications; a key is what a user\'s own reading needs. Not written in the pages read: the address itself (https://api.cal.com is the one the file\'s own example uses), the largest page (the default, 100, is asked for), that event types asked without a username are the key\'s own (the description implies it), the unit of an event type\'s price, and the statuses of refusals other than 401.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The bookings and event types of one Cal.com user. A team\'s or organisation\'s bookings beyond those the user is part of, schedules, availability and calendars are not read.',
 operations:{
  bookings:{means:'Bookings, the latest starting first: title, status, start and end, length, the event type, where it takes place, hosts and attendees, why it was cancelled or moved, and when it was made.',
   params:{status:{type:'string',means:'Only bookings of this kind.',values:['upcoming','recurring','past','cancelled','unconfirmed']},since:{type:'string',means:'Only bookings that start after this day or moment (UTC).',example:'2026-12-01'},until:{type:'string',means:'Only bookings that end before this day or moment (UTC).',example:'2026-12-31'},count:{type:'integer',means:'How many (default 500, up to 20,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (take), the next by skip while pagination.hasNextPage is true',fields:[id('id','The booking\'s number'),id('uid','Its id, as addresses and emails carry it'),s('title','Its title'),s('status','accepted, pending, cancelled or rejected'),time('start','When it starts'),time('end','When it ends'),n('duration_minutes','How long it is','minutes'),id('event_type_id','The event type booked'),s('event_type','That event type\'s slug'),s('location','Where it takes place: an address or a link'),
    s('hosts','The hosts, by name, comma-separated'),n('attendees','How many attendees'),s('attendee_names','Their names, comma-separated'),s('attendee_emails','Their emails, comma-separated'),n('guests','How many guests were added'),s('cancellation_reason','Why it was cancelled'),s('rescheduling_reason','Why it was moved'),id('rescheduled_from_uid','The booking it was moved from'),id('recurring_uid','The series it belongs to, where it recurs'),
    n('rating','The rating the attendee gave'),b('absent_host','Whether the host was marked absent'),time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{status:'upcoming'},finds:'What is booked ahead.'},{args:{status:'past',since:'2026-12-01',until:'2026-12-31'},finds:'December\'s meetings that took place.'}],
   pitfalls:['The status to filter by (upcoming, past …) is not the status of a row (accepted, pending, cancelled, rejected).','A booking that was moved appears twice: the old one cancelled, the new one naming it in rescheduled_from_uid.','These are people: keep the rows to what the user may do with their bookings.']},
  event_types:{means:'The event types the key\'s user offers: title, slug, length, price, whether hidden, the buffers around it, and the address people book it at.',params:{},
   returns:{shape:'records',fields:[id('id','The event type\'s id'),s('title','Its title'),s('slug','Its slug, as the booking address carries it'),s('description','What it says of itself'),n('length_minutes','How long a booking is','minutes'),n('price','Its price, as Cal.com gives it; the unit is not documented'),s('currency','The currency of the price'),b('hidden','Whether it is hidden from the user\'s page'),
    n('minimum_booking_notice','How far ahead it must be booked, as Cal.com gives it'),n('before_buffer','Time kept free before it'),n('after_buffer','Time kept free after it'),id('schedule_id','The schedule it follows'),id('owner_id','The user it belongs to'),{name:'booking_url',means:'Where people book it',type:'url'}]},
   examples:[{args:{},finds:'What can be booked with the user.'}],pitfalls:['The units of the notice and the buffers are not documented: read them against the event type\'s settings.']},
 },
 check:{operation:'event_types',args:{},expect:{minRows:0,fields:['id','title']}},
};
