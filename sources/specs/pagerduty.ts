import type {SourceSpec,FieldSpec} from '../spec';
// PagerDuty, studied 2026-12-23 from its developer documentation (docs.pagerduty.com/developer/: authentication,
// versioning, pagination, REST API rate limits, errors, and the reference pages List incidents, List services and
// List all of the on-calls). There was no account to ask, so the live check has never run. A per-user source: an
// organisation connects its own PagerDuty with a REST API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const PAGING='100 a request (limit), the next by offset while more is true; offset and limit together may not pass 10,000';
export const pagerdutySpec:SourceSpec={
 id:'pagerduty',name:'PagerDuty',publisher:'PagerDuty, Inc.',firstHand:true,
 homepage:'https://www.pagerduty.com',docs:'https://developer.pagerduty.com/api-reference/',base:'https://api.pagerduty.com',
 terms:{licence:'The organisation\'s own account data, under the PagerDuty terms of service',use:'The incidents, services and on-call turns are those the key reaches, and are seen here by the user who connected alone. They name the people on call: the organisation answers for how that is used. Read-only: only GET requests are made; no incident is raised, acknowledged or resolved. A read-only key is enough and is the one to give.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'PAGERDUTY_API_KEY',perUser:true,paceMs:100,
  rateLimit:'960 requests a minute for a key, across the whole REST API. Over the limit is HTTP 429; the headers ratelimit-limit, ratelimit-remaining and ratelimit-reset tell the count.',
  notes:'The secret of a connection is a REST API key — one of the account (Integrations > API Access Keys; it may be made read-only) or one of a user (My Profile > User Settings) — sent as "Authorization: Token token=<key>", with the Accept header that names version 2. Times are asked for in UTC. Not read: whether an account kept in the EU is asked at another address; only api.pagerduty.com is in the pages read.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The incidents, services and on-call turns of one PagerDuty account. Alerts, log entries and notes inside an incident are not read. A list is paged through to 10,000 rows at most.',
 operations:{
  incidents:{means:'Incidents, the newest first: number, title, status, urgency, priority, the service and its escalation policy, teams, who it is assigned to, when created and resolved, and how many minutes that took.',
   params:{status:{type:'string',means:'Only incidents in this status.',values:['triggered','acknowledged','resolved']},urgency:{type:'string',means:'Only incidents of this urgency.',values:['high','low']},service:{type:'string',means:'Only incidents of this service, by its id (services lists them).',example:'PIJ90N7'},
    since:{type:'string',means:'Only incidents created from this day or moment on (UTC). With until, six months at most.',example:'2026-11-01'},until:{type:'string',means:'Only incidents created before this day or moment (UTC).',example:'2026-12-01'},count:{type:'integer',means:'How many (default 500, up to 10,000 — the most PagerDuty pages through). Each 100 are one request.'}},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The incident\'s id'),n('number','Its number, as people see it'),s('title','What it says'),s('status','triggered, acknowledged or resolved'),s('urgency','high or low'),s('priority','Its priority, by name, where the account uses priorities'),s('service','The service it is on'),id('service_id','That service\'s id'),s('escalation_policy','The escalation policy it follows'),
    s('teams','The teams it belongs to, comma-separated'),s('assigned_to','Who it is assigned to now, comma-separated; none once resolved'),n('alerts','How many alerts it gathers'),s('incident_key','The key that keeps duplicates out'),time('created_at','When it was triggered'),time('updated_at','When it last changed'),time('last_status_change_at','When its status last changed'),time('resolved_at','When it was resolved'),
    n('minutes_to_resolve','From created to resolved; none while open','minutes'),{name:'url',means:'Its page in PagerDuty',type:'url'}]},
   examples:[{args:{status:'triggered'},finds:'What nobody has acknowledged yet, of the last month.'},{args:{since:'2026-11-01',until:'2026-12-01',urgency:'high'},finds:'The high-urgency incidents of November.'}],
   pitfalls:['Left to itself PagerDuty lists the last month only: name since and until for another span, six months at most.','No more than 10,000 incidents come for one question: narrow the span for a busy account.','minutes_to_resolve is resolved less created: time to acknowledge is not in this list.']},
  services:{means:'Services — what incidents are raised on: name, status, escalation policy, teams, after how long an incident resolves or is raised again by itself, and when the service was made.',
   params:{search:{type:'string',means:'Only services whose name matches this text.',example:'checkout'},count:{type:'integer',means:'How many (default 1,000, up to 10,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The service\'s id'),s('name','Its name'),s('status','active, warning, critical, maintenance or disabled'),s('escalation_policy','The escalation policy its incidents follow'),s('teams','The teams it belongs to, comma-separated'),s('alert_creation','Whether its incidents gather alerts, in PagerDuty\'s own word'),
    n('auto_resolve_seconds','After how long an open incident resolves by itself; none where it never does','seconds'),n('acknowledgement_timeout_seconds','After how long an acknowledged incident is triggered again; none where never','seconds'),n('integrations','How many integrations feed it'),time('created_at','When it was made'),{name:'url',means:'Its page in PagerDuty',type:'url'}]},
   examples:[{args:{},finds:'Every service, by name, with where each stands.'}]},
  oncalls:{means:'Who is on call: one row for each person, escalation policy and level, with the schedule it comes from and when the turn starts and ends.',
   params:{since:{type:'string',means:'Turns that overlap a span starting at this day or moment (UTC).',example:'2026-12-24'},until:{type:'string',means:'The end of that span (UTC); not before since.',example:'2026-12-31'},count:{type:'integer',means:'How many (default 1,000, up to 10,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:PAGING,fields:[s('user','Who is on call'),id('user_id','Their id'),s('schedule','The schedule the turn comes from; none where they are named on the policy directly'),id('schedule_id','That schedule\'s id'),s('escalation_policy','The escalation policy they are on call for'),id('escalation_policy_id','That policy\'s id'),n('escalation_level','The level of the policy they answer at: 1 is asked first'),
    time('start','When the turn begins; none where they are always on call'),time('end','When it ends; none where they are always on call')]},
   examples:[{args:{},finds:'Who is on call at this moment.'},{args:{since:'2026-12-24',until:'2026-12-31'},finds:'Who is on call over the last week of December.'}],
   pitfalls:['One person is a row for every policy and level they answer at: count people by user_id, not rows.','Left to itself PagerDuty answers for this moment alone.']},
 },
 check:{operation:'services',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
