import type {SourceSpec,FieldSpec} from '../spec';
// Fathom Analytics, studied 2026-12-25 from its API pages (usefathom.com/api, api/v1/sites, api/v1/reports and
// api/v1/rate-limits) and its terms (usefathom.com/terms). There was no account to ask, so the live check has never
// run. A per-user source: an account connects its own Fathom with an API token.
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const SITE={type:'string' as const,means:'The site, by its id (sites lists them).',example:'CDBUGS',required:true};
export const fathomSpec:SourceSpec={
 id:'fathom',name:'Fathom Analytics',publisher:'Fathom Analytics',firstHand:true,
 homepage:'https://usefathom.com',docs:'https://usefathom.com/api',base:'https://api.usefathom.com/v1',
 terms:{licence:'The account\'s own statistics, under the Fathom Analytics terms',use:'The sites and their figures are the account\'s own, seen here by the user who connected alone. Fathom counts visits without naming visitors: no person is in the rows. Its terms, as read, say nothing of the API or of keeping what it returns; they let a user offer the service to their own customers but not to compete with Fathom. Read-only: only GET requests are made; no site is made or changed and no event is recorded.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'FATHOM_API_TOKEN',perUser:true,paceMs:6000,
  rateLimit:'For an account, across every endpoint: 600 requests an hour and 5 at once on the included tier (paid tiers go from 1,000 an hour to 16,000). Over the limit is HTTP 429 with Retry-After. Requests are spaced 6 seconds apart — 600 an hour.',
  notes:'The secret of a connection is an API token of the account, sent as "Authorization: Bearer <token>". Aggregations are right for data from March 2021 on, and one question gives 1,000 rows at most, with no next page: narrow the span. Dates to filter by are read in the site\'s own time zone. Fathom gives every number as text; here they are numbers. A version 2 of the API is announced as coming soon, with no date. Not written in the pages read: the name of the key that holds the date when figures are grouped by hour, day, month or year — so no grouping by date is offered; the units of avg_duration and bounce_rate (given as they come); the time zone of a site\'s created_at; the statuses of refusals other than 429; whether a request counts toward the account\'s monthly pageviews (the first page says it does; the limits page does not).'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The sites of one Fathom account, a site\'s pageview figures in all or by one dimension, and the pages being viewed now. Events (goals), figures by date and site settings are not read.',
 operations:{
  sites:{means:'The sites of the account, the oldest first: id, name, whether its dashboard is shared, and when it was added.',params:{},
   returns:{shape:'records',paging:'100 a request (limit), the next after the last id received (starting_after) while has_more is true',fields:[id('id','The site\'s id: what pageviews and current_visitors are asked by'),s('name','Its name'),s('sharing','Whether its dashboard is shared: none, private or public'),s('time_zone','The site\'s time zone, where given'),{name:'created_at',means:'When it was added, as Fathom writes it; the time zone is not documented',unit:'YYYY-MM-DD HH:MM:SS',type:'date'}]},
   examples:[{args:{},finds:'Every site of the account.'}]},
  pageviews:{means:'The traffic of one site over a span: pageviews, visits, unique visitors, average time and bounce rate — as one total, or one row for each page, referrer, country, browser, device or campaign, the most viewed first.',
   params:{site:SITE,by:{type:'string',means:'One row for each value of this; left out, one row for the whole span.',values:['hostname','pathname','entry_page','exit_page','referrer_hostname','referrer_source','browser','country_code','city','region','device_type','operating_system','utm_campaign','utm_medium','utm_source']},
    since:{type:'string',means:'From this day or moment, in the site\'s own time zone. Left out: from the site\'s first data.',example:'2026-12-01'},until:{type:'string',means:'To the end of this day, or to this moment. Left out: to now.',example:'2026-12-07 23:59:59'},count:{type:'integer',means:'How many rows when grouped (default 500, up to 1,000 — Fathom gives no more for one question).'}},
   returns:{shape:'records',limits:'1,000 rows at most for one question; there is no next page',fields:[id('site_id','The site asked for'),s('grouped_by','What the rows are by; none for the one total'),s('value','The value of that for this row: a path, a referrer, a country code …'),n('pageviews','Pages viewed'),n('visits','Visits'),n('uniques','Unique visitors — Fathom says it gives the same number as visits'),
    n('avg_duration','Average time, as Fathom gives it; the unit is not documented'),n('bounce_rate','Bounce rate, as Fathom gives it; whether a share of one or of a hundred is not documented')]},
   examples:[{args:{site:'CDBUGS',since:'2026-12-01',until:'2026-12-07'},finds:'The first week of December as one row.'},{args:{site:'CDBUGS',by:'pathname',since:'2026-12-01'},finds:'The 500 most viewed pages since the first of December.'}],
   pitfalls:['Figures by day are not offered: ask one span at a time.','Past 1,000 rows of a grouping nothing more comes: the rest is the long tail.','avg_duration and bounce_rate have no documented unit: read them against Fathom\'s own dashboard before use.']},
  current_visitors:{means:'The pages of one site being looked at right now, the busiest first (150 at most): host, path, and how many people are on each, with the site\'s total beside.',params:{site:SITE},
   returns:{shape:'records',fields:[id('site_id','The site asked for'),s('hostname','The host of the page'),s('pathname','Its path'),n('visitors','People on that page now'),n('site_total','People on the whole site now — the same on every row')]},
   examples:[{args:{site:'CDBUGS'},finds:'What is being read at this moment.'}],pitfalls:['With no one on the site there are no rows.']},
 },
 check:{operation:'sites',args:{},expect:{minRows:0,fields:['id','name']}},
};
