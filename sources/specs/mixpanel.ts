import type {SourceSpec,FieldSpec,ParamSpec} from '../spec';
// Mixpanel, studied 2026-12-23 from its reference pages (docs.mixpanel.com/reference, where developer.mixpanel.com/
// reference now leads: service-accounts, query-api, list-recent-events, query-top-events, segmentation-query,
// raw-event-export) and its page of default properties. There was no account to ask, so the live check has never run.
// Not confirmed: that the export takes a service account is said only by its project_id parameter; distinct_id is not
// in the one example event; what a refusal's answer looks like. A per-user source: each user connects their own project.
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,...(unit?{unit}:{}),type:'number'});
const TYPE:ParamSpec={type:'string',means:'What is counted: general — how many times it happened (default); unique — how many different users did it; average — the average number of times per user.',values:['general','unique','average']};
const until:ParamSpec={type:'string',means:'Last day of the period, counted too (default: today).',example:'2026-12-23'};
const EVENTS=(means:string):ParamSpec=>({type:'list',means,example:'["Signed up","Purchase"]'});
export const mixpanelSpec:SourceSpec={
 id:'mixpanel',name:'Mixpanel',publisher:'Mixpanel, Inc.',firstHand:true,
 homepage:'https://mixpanel.com',docs:'https://docs.mixpanel.com/reference/query-api',base:'https://mixpanel.com/api/query',
 terms:{licence:'The user\'s own project data, under the Mixpanel Terms of Use',use:'The events are those of the project whose service account was connected and are that user\'s alone to see. Raw events name the people who did them (distinct ids, and whatever the project sends beside): the account holder answers for how that is used. Read-only: nothing is sent, changed or deleted.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'MIXPANEL_SERVICE_ACCOUNT',perUser:true,settings:['project','region?'],paceMs:1100,
  rateLimit:'Counts (the Query API): 60 queries a minute and 200 an hour, 5 at a time. Raw events (the export): 60 queries an hour, 3 a second. Over the limit is HTTP 429.',
  notes:'The secret of a connection is "<service account username>:<its secret>" of the organization, sent as HTTP Basic auth. Settings: {project} — the project\'s id, a number shown in the project\'s settings, which a service account must say on every request; {region} — us (default), eu or in, where the project\'s data lives: the hosts are mixpanel.com, eu.mixpanel.com, in.mixpanel.com for counts and data.mixpanel.com, data-eu.mixpanel.com, data-in.mixpanel.com for raw events. The service account needs a role in the project. Every request is a GET. Never asked live: there was no account.'},
 updates:'Live: each request reads the project as it is at that moment; today\'s counts grow through the day.',
 coverage:'One Mixpanel project: how often its events happened by day, today\'s most common events, and its raw events.',
 operations:{
  events_by_day:{means:'How often each named event happened each day of a period — one row for each event and day, with the count. Without events, today\'s ten most common ones are taken.',
   params:{events:EVENTS('The events, by their exact names. Up to 25. Left out: today\'s ten most common (one more request).'),since:{type:'string',means:'First day of the period (default: 29 days before until).',example:'2026-12-01'},until,type:TYPE},
   returns:{shape:'records',paging:'none: one request for the whole period',fields:[s('event','The event\'s name'),{name:'day',means:'The day',unit:'YYYY-MM-DD',type:'date'},n('count','How often it happened that day (or how many users did it, or the average per user, by type); 0 when it did not')]},
   examples:[{args:{events:['Signed up','Purchase'],since:'2026-12-01',until:'2026-12-23'},finds:'Sign-ups and purchases, day by day, from 1 to 23 December 2026.'},{args:{type:'unique'},finds:'How many different users did each of today\'s ten most common events, each of the last 30 days.'}],
   pitfalls:['An event is named exactly as the project sends it, capitals and spaces too: a name it does not have gives no rows rather than an error.','In which time zone a day is cut is not said in the pages read; Mixpanel keeps a time zone for each project.','unique counts the users of each day: the days do not add up to the users of the period.','Today is not over: its count is still growing.']},
  top_events:{means:'Today\'s most common events, the most common first: how often each happened so far today and how that compares with yesterday.',
   params:{type:TYPE,count:{type:'integer',means:'How many (default 100, up to 1,000).'}},
   returns:{shape:'records',paging:'none: one request (limit)',fields:[n('rank','Its place, 1 the most common'),s('event','The event\'s name'),n('count','How often it happened so far today (or users, or average per user, by type)'),n('change','The change from yesterday as Mixpanel gives it (percent_change, "normalized"): -0.36 and 1 in its example')]},
   examples:[{args:{count:20},finds:'The twenty most common events so far today.'}],
   pitfalls:['Only today: for another period ask events_by_day with the names.','How change is normalized is not said in the page read: take its sign and size, not an exact percentage.']},
  events:{means:'The raw events of a period, as they were sent: the event\'s name, when it happened, who did it, where and with what, and the rest of what it carries as JSON.',
   params:{since:{type:'string',means:'First day of the period (default: 6 days before until).',example:'2026-12-17'},until,events:EVENTS('Only these events, by their exact names. Up to 25.'),count:{type:'integer',means:'How many at most (default 1,000, up to 10,000).'}},
   returns:{shape:'records',paging:'none: one request, cut off at count (limit)',limits:'10,000 events a request here; Mixpanel itself allows 100,000',fields:[s('event','The event\'s name'),{name:'time',means:'When it happened',unit:'ISO 8601',type:'date'},s('distinct_id','Who did it: the user\'s id in the project (distinct_id, else $user_id, else $device_id)'),s('insert_id','The event\'s own id, by which repeats are told ($insert_id)'),
    s('city','The city it came from ($city)'),s('region','The state or province ($region)'),s('country','The country, two letters (mp_country_code)'),s('browser','The browser ($browser)'),s('os','The operating system ($os)'),s('device','The device ($device)'),s('url','The page it happened on ($current_url)'),s('referring_domain','The site the visit came from ($referring_domain)'),s('library','The Mixpanel library that sent it (mp_lib)'),
    {name:'properties',means:'Everything else the event carries, the project\'s own properties among it',unit:'JSON text',type:'string'}]},
   examples:[{args:{since:'2026-12-22',until:'2026-12-23',events:['Purchase'],count:500},finds:'Up to 500 purchases of 22 and 23 December 2026, each with what it carried.'}],
   pitfalls:['The events come in no promised order, and count cuts them off anywhere in the period: narrow the period or name the events rather than read the first thousand of a busy week.','For a project made before 2023 the days are days in the project\'s time zone; for a later one, UTC.','time is read as seconds since 1970, as in Mixpanel\'s example; the page does not say more of it.','Only 60 such requests an hour.','For counts, events_by_day asks far less of Mixpanel than counting raw events.']},
 },
 check:{operation:'top_events',args:{count:1},expect:{minRows:0,fields:['event','count']}},
};
