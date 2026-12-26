import type {SourceSpec,FieldSpec} from '../spec';
// Better Stack, studied 2026-12-25 from its documentation (betterstack.com/docs/uptime/api: getting started, List
// all existing monitors and List all incidents), its published OpenAPI file (betterstack.com/openapi/latest/
// incidents.json) and its website terms (betterstack.com/terms). There was no account to ask, so the live check has
// never run. A per-user source: a team connects its own Better Stack with a team API token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const betterstackSpec:SourceSpec={
 id:'betterstack',name:'Better Stack',publisher:'Better Stack',firstHand:true,
 homepage:'https://betterstack.com',docs:'https://betterstack.com/docs/uptime/api/getting-started-with-uptime-api/',base:'https://uptime.betterstack.com/api',
 terms:{licence:'The team\'s own monitoring records, under the Better Stack terms',use:'The monitors and incidents are the team\'s own, seen here by the user who connected alone. An incident names who acknowledged and resolved it: the team answers for how that is used. The website terms, as read, do not speak of the API or of keeping what it returns; Better Stack may set limits on use. The agreement for the product itself was not read. Read-only: only GET requests are made; no monitor is made, paused or changed and no incident acknowledged. A monitor\'s request headers, body and passwords, and an incident\'s response body and screenshot, are never read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'BETTERSTACK_API_TOKEN',perUser:true,paceMs:300,
  rateLimit:'No figure is published in the pages read. Over a limit is taken to be HTTP 429. Requests are spaced 0.3 seconds apart.',
  notes:'The secret of a connection is a team\'s API token made for "Incidents" (Better Stack > API tokens > Team-based tokens), sent as "Authorization: Bearer <token>". A global token reaches several teams and is not what is asked for. The API answers at uptime.betterstack.com and, the same, at incidents.betterstack.com; monitors are read from version 6 and incidents from version 8, the ones the pages name. The next page is asked by its number while the answer names one. Not written in the pages read: a rate limit, the unit of check_frequency (the examples read as seconds), and what a refusal other than a missing token looks like.'},
 updates:'Live: each request reads the team as it is at that moment.',
 coverage:'The monitors and incidents of one Better Stack team. Heartbeats, on-call calendars, escalation policies, status pages and response times are not read.',
 operations:{
  monitors:{means:'Monitors: name, the address watched, kind, whether up, down, paused, pending, validating or in maintenance, how often it checks, from which regions, when last checked, and which ways it alerts.',
   params:{status:{type:'string',means:'Only monitors in this status.',values:['up','down','paused','pending','maintenance','validating']},count:{type:'integer',means:'How many (default 1,000, up to 20,000). Each 250 are one request.'}},
   returns:{shape:'records',paging:'250 a request (per_page), page by page from 1 while pagination names a next page',fields:[id('id','The monitor\'s id'),s('name','Its name, as it is said aloud in an alert'),{name:'url',means:'The address it watches',type:'url'},s('type','What it checks: status, keyword, ping …'),s('status','up, down, paused, pending, maintenance or validating'),b('paused','Whether it is paused'),
    n('check_frequency','How often it checks — the examples read as seconds'),s('regions','Where it checks from, comma-separated: us, eu, as, au'),s('http_method','The method of its request'),s('expected_status_codes','The answers it takes as well, comma-separated'),b('email','Whether it alerts by email'),b('sms','By text message'),b('call','By phone call'),b('push','By push notification'),
    n('ssl_expiration','How many days before its certificate ends it warns','days'),n('domain_expiration','How many days before its domain ends it warns','days'),s('team','The team it belongs to'),time('last_checked_at','When it was last checked'),time('paused_at','When it was paused'),time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'Every monitor of the team, up to 1,000.'},{args:{status:'down'},finds:'What is down now.'}]},
  incidents:{means:'Incidents, the latest begun first: name, the address that failed, the cause, whether started, acknowledged or resolved, the monitor or heartbeat that raised it, when it began, was acknowledged and resolved and by whom.',
   params:{since:{type:'string',means:'Only incidents from this day on (UTC).',example:'2026-12-01'},until:{type:'string',means:'Only incidents up to this day (UTC); needs since.',example:'2026-12-31'},resolved:{type:'boolean',means:'true: only resolved incidents; false: only those still open.'},monitor:{type:'string',means:'Only incidents of this monitor, by its id (monitors lists them).',example:'123456'},count:{type:'integer',means:'How many (default 200, up to 10,000). Each 50 are one request.'}},
   returns:{shape:'records',paging:'50 a request (per_page), page by page from 1 while pagination names a next page',fields:[id('id','The incident\'s id'),s('name','What it is about'),{name:'url',means:'The address that failed',type:'url'},s('cause','Why: Status 404, Timeout …'),s('status','Started, Acknowledged, Resolved, Validating or Unconfirmed'),id('monitor_id','The monitor that raised it'),id('heartbeat_id','The heartbeat that raised it'),s('http_method','The method of the request that failed'),
    s('regions','The regions that saw it, comma-separated'),s('team','The team it belongs to'),time('started_at','When it began'),time('acknowledged_at','When someone acknowledged it'),s('acknowledged_by','Who'),time('resolved_at','When it was resolved'),s('resolved_by','Who or what resolved it')]},
   examples:[{args:{since:'2026-12-01'},finds:'The 200 latest incidents since the first of December.'},{args:{resolved:false},finds:'What is still open.'}],
   pitfalls:['until is taken only with since.','How long an incident lasted is resolved_at less started_at; one still open has no resolved_at.']},
 },
 check:{operation:'monitors',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
