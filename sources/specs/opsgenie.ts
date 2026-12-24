import type {SourceSpec,FieldSpec} from '../spec';
// Opsgenie, studied 2026-12-23 from its documentation (docs.opsgenie.com: API overview, authentication, API key
// management, API access management, pagination, response, rate limiting, the Alert API with its search query help,
// the Incident API and the Team API) and Atlassian's announcement of its end. There was no account to ask, so the
// live check has never run. A per-user source: an account connects its own Opsgenie with an API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const COUNT={type:'integer' as const,means:'How many (default 500, up to 19,900 — Opsgenie lists no further; narrow with since or the query). Each 100 are one request.'};
const QUERY={type:'string' as const,means:'A search in Opsgenie\'s own words, as in its search box.',example:'priority: P1 AND tag: database'};
const PAGING='100 a request (limit), the next by offset until a page is not full; offset and limit together stay under 20,000';
export const opsgenieSpec:SourceSpec={
 id:'opsgenie',name:'Opsgenie',publisher:'Atlassian',firstHand:true,
 homepage:'https://www.atlassian.com/software/opsgenie',docs:'https://docs.opsgenie.com/docs/api-overview',base:'https://api.opsgenie.com',
 terms:{licence:'The account\'s own data, under the Atlassian terms for Opsgenie',use:'The alerts, incidents and teams are those the key reaches, and are seen here by the user who connected alone. Alerts name the people who own and answer them: the account answers for how that is used. Read-only: only GET requests are made; no alert is raised, acknowledged or closed. A key with the access right Read alone is enough and is the one to give. Atlassian\'s developer and cloud terms were not read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'OPSGENIE_API_KEY',perUser:true,settings:['region?'],paceMs:300,
  rateLimit:'By plan, number of users and kind of request (alerts, incidents, configuration …), each by the minute and by the second; no fixed figures are published. Over the limit is HTTP 429, and X-RateLimit-State tells OK, BURST or THROTTLED. Requests are spaced 0.3 seconds apart.',
  notes:'Atlassian has ended sales of Opsgenie and shuts it off on 2027-04-05, deleting what was not moved to Jira Service Management or Compass: this source is of use until then. The secret of a connection is an API key (Settings > App settings > API key management, with the access right Read and — for teams — Configuration access), sent as "Authorization: GenieKey <key>"; a team\'s integration key reads that team\'s alerts only. The setting region is "eu" for an account on the EU instance (api.eu.opsgenie.com); left out, api.opsgenie.com. Incidents are for Standard and Enterprise plans. Not written in the pages read: the unit of ack_time and close_time (given as they come), and the figures of the rate limits.'},
 updates:'Live: each request reads the account as it is at that moment. Opsgenie itself ends on 2027-04-05.',
 coverage:'The alerts, incidents and teams of one Opsgenie account, the newest 19,900 of a search at most. Schedules, on-call turns, notes, logs and notifications are not read.',
 operations:{
  alerts:{means:'Alerts, the newest first: message, whether open or closed, acknowledged, seen, snoozed, priority, source, owner, tags, how often it occurred and when last, the integration it came through, who acknowledged and closed it, and when made and last changed.',
   params:{status:{type:'string',means:'Only alerts in this status.',values:['open','closed']},since:{type:'string',means:'Only alerts made at or after this day or moment (UTC).',example:'2026-11-01'},until:{type:'string',means:'Only alerts made before this day or moment (UTC).',example:'2026-12-01'},query:QUERY,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The alert\'s id'),s('tiny_id','Its short number, as people see it; numbers are used again in time, so not a key'),s('alias','Its alias'),s('message','What it says'),s('status','open or closed'),b('acknowledged','Whether someone acknowledged it'),b('seen','Whether someone has seen it'),b('snoozed','Whether it is snoozed'),time('snoozed_until','Until when'),
    s('priority','P1 to P5'),s('source','Where it came from'),s('owner','Who owns it'),s('tags','Its tags, comma-separated'),n('occurrences','Its count, as Opsgenie gives it: how many times it occurred'),s('integration','The integration it came through, by name'),s('integration_type','That integration\'s kind: API, Datadog …'),n('responders','How many teams, users, escalations and schedules it was sent to'),
    n('ack_time','How long until it was acknowledged, as Opsgenie reports it — the unit is not documented; read it against created_at before use'),n('close_time','How long until it was closed, likewise'),s('acknowledged_by','Who acknowledged it'),s('closed_by','Who closed it'),time('created_at','When it was made'),time('updated_at','When it last changed'),time('last_occurred_at','When it last occurred')]},
   examples:[{args:{status:'open'},finds:'What is open now.'},{args:{since:'2026-12-01',query:'priority: P1'},finds:'The highest-priority alerts since the first of December.'}],
   pitfalls:['Past 19,900 alerts of a search Opsgenie gives no more: ask month by month with since and until.','ack_time and close_time have no documented unit.']},
  incidents:{means:'Incidents, the newest first (Standard and Enterprise plans): message, status, priority, tags, how many responders and services are involved, and when made and last changed.',
   params:{status:{type:'string',means:'Only incidents in this status.',values:['open','resolved','closed']},since:{type:'string',means:'Only incidents made at or after this day or moment (UTC).',example:'2026-11-01'},query:QUERY,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The incident\'s id'),s('tiny_id','Its short number'),s('message','What it says'),s('status','open, resolved or closed'),s('priority','P1 to P5'),s('tags','Its tags, comma-separated'),n('responders','How many teams and users answer it'),n('services','How many services it affects'),time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{status:'open'},finds:'Incidents still open.'}],pitfalls:['On a plan without incidents Opsgenie answers HTTP 402.']},
  teams:{means:'The teams of the account: name and description.',params:{},
   returns:{shape:'records',fields:[id('id','The team\'s id'),s('name','Its name'),s('description','What it says of itself')]},
   examples:[{args:{},finds:'Every team of the account.'}]},
 },
 check:{operation:'teams',args:{},expect:{minRows:0,fields:['id','name']}},
};
