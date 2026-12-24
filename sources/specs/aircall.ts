import type {SourceSpec,FieldSpec} from '../spec';
// Aircall, studied 2026-12-23 from its API reference (developers.aircall.io/api-references: Basic Auth for Aircall
// customers, pagination, rate limiting, List all Calls, List all Users (V2) and List all Numbers) and the API
// License Agreement at legal.aircall.io. There was no account to ask, so the live check has never run. A per-user
// source: a company connects its own Aircall with an API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const PAGING='50 a request (per_page), page by page from 1 while meta names a next page';
export const aircallSpec:SourceSpec={
 id:'aircall',name:'Aircall',publisher:'Aircall',firstHand:true,
 homepage:'https://aircall.io',docs:'https://developers.aircall.io/api-references',base:'https://api.aircall.io',
 terms:{licence:'The company\'s own account data, under Aircall\'s terms and its API License Agreement (version 3.0, in force since 2024-01-22)',use:'The calls, users and numbers are the company\'s own, seen here by the user who connected alone. Calls carry the phone numbers of the people called and calling: personal data the company answers for. Aircall\'s API License Agreement allows a key\'s Basic Auth to a direct subscriber for an application that is not published, asks that only what is strictly necessary be processed and what is not needed be deleted promptly, and forbids passing customer data to third parties without consent or reselling access. Recordings and voicemails are not read. Read-only: only GET requests are made; no call is placed, tagged or changed.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'AIRCALL_API_KEY',perUser:true,paceMs:550,
  rateLimit:'120 requests a minute for a company. Over the limit is HTTP 429; X-AircallApi-Limit, -Remaining and -Reset tell the count. Requests are spaced 0.55 seconds apart.',
  notes:'The secret of a connection is "<api id>:<api token>" of an API key added in the company\'s Aircall settings (API Keys; the token is shown once), sent as HTTP Basic. Calls reach back six months and a list stops at 10,000 items: more is read in parts, by since and until. Users are read from User V2 (V1 was announced to end on 2026-09-30). Call times come as UNIX timestamps and are given as ISO 8601; the documentation does not say seconds — its examples have ten digits and are read so. Not read: what a list answers past 10,000 items, and the customer terms and data processing agreement.'},
 updates:'Live: each request reads the account as it is at that moment. A call still going on has status initial or answered and no end.',
 coverage:'The calls of the last six months, the users and the numbers of one Aircall company. Calls between colleagues are not given by the API. Recordings, voicemails, transcripts, contacts and messages are not read.',
 operations:{
  calls:{means:'Phone calls of the last six months: direction, whether answered or missed and why, when it began, was answered and ended, how long it lasted and how long was talked, the outside number, the Aircall number and the agent, tags and teams.',
   params:{since:{type:'string',means:'Only calls begun at or after this day or moment (UTC).',example:'2026-11-01'},until:{type:'string',means:'Only calls begun at or before this day or moment (UTC).',example:'2026-12-01'},order:{type:'string',means:'desc (default here): the newest first; asc: the oldest first.',values:['desc','asc']},
    count:{type:'integer',means:'How many (default 500, up to 10,000 — Aircall lists no further; narrow with since and until). Each 50 are one request.'}},
   returns:{shape:'records',paging:PAGING+'; never past 10,000 items',fields:[id('id','The call\'s id'),s('direction','inbound or outbound'),s('status','initial, answered or done'),b('answered','Whether someone picked up'),s('missed_call_reason','Why an inbound call was missed: out_of_opening_hours, short_abandoned, abandoned_in_ivr, abandoned, no_available_agent or agents_did_not_answer'),
    time('started_at','When it began'),time('answered_at','When it was picked up'),time('ended_at','When it ended'),n('duration_seconds','From beginning to end, ringing included','seconds'),n('talk_seconds','From pick-up to end, worked out here','seconds'),s('raw_digits','The outside party\'s number, as dialled or shown'),s('number','The Aircall number used, by name'),s('number_digits','That number'),
    s('user','The agent who took or made it'),s('user_email','Their email'),s('assigned_to','Who it is assigned to'),s('transferred_to','Who it was transferred to'),s('tags','Its tags, comma-separated'),s('teams','The teams it rang, comma-separated — on answered inbound calls'),n('comments','How many comments it has'),b('archived','Whether archived')]},
   examples:[{args:{since:'2026-12-01'},finds:'Calls since the first of December, the newest first.'},{args:{since:'2026-12-01',until:'2026-12-08',count:10000},finds:'A week of calls in full.'}],
   pitfalls:['duration_seconds includes ringing: use talk_seconds for time spoken.','A missed inbound call has answered false, no user and a missed_call_reason; the reason is given for inbound calls.','A busy company passes 10,000 calls within weeks: ask week by week.','Older than six months is not given at all.']},
  users:{means:'The users (agents) of the company: name, email, whether available, time zone, language, extension, wrap-up time and when the account was made.',params:{},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The user\'s id'),s('name','Their name'),s('email','Their email'),b('available','Whether available'),s('availability_status','available, custom or unavailable'),s('substatus','always_opened, always_closed, or the reason chosen for being unavailable'),s('time_zone','Their time zone'),s('language','Their language'),s('extension','Their extension'),
    n('wrap_up_seconds','Their wrap-up time','seconds'),time('created_at','When the account was made')]},
   examples:[{args:{},finds:'Every agent of the company.'}]},
  numbers:{means:'The phone numbers of the company: name, the number, country, time zone, whether open, whether calls are recorded, and when it was added.',params:{},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The number\'s id'),s('name','Its name'),s('digits','The number, as written'),s('country','Its country (two letters)'),s('time_zone','Its time zone'),s('availability_status','open, custom (by its hours) or closed'),b('recording','Whether its calls are recorded'),n('priority','Its priority: 0 or 1, or none'),time('created_at','When it was added')]},
   examples:[{args:{},finds:'Every number of the company.'}]},
 },
 check:{operation:'numbers',args:{},expect:{minRows:0,fields:['id','digits']}},
};
