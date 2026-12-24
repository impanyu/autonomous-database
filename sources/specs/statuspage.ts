import type {SourceSpec,FieldSpec} from '../spec';
// Statuspage (Atlassian), studied 2026-12-23 from its API documentation (the one page at developer.statuspage.io).
// There was no account to ask, so the live check has never run. A per-user source: an organisation connects its own
// Statuspage with an API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const PAGE={type:'string' as const,means:'The status page, by its id (pages lists them).',example:'5hv9vvbxclgp',required:true};
export const statuspageSpec:SourceSpec={
 id:'statuspage',name:'Statuspage',publisher:'Atlassian',firstHand:true,
 homepage:'https://www.atlassian.com/software/statuspage',docs:'https://developer.statuspage.io/',base:'https://api.statuspage.io/v1',
 terms:{licence:'The organisation\'s own account data, under the Atlassian customer agreement',use:'The pages, incidents and components are those the key reaches, and are seen here by the user who connected alone. Read-only: only GET requests are made; no incident is posted and no component changed. The documentation asks that the API not be abused.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'STATUSPAGE_API_KEY',perUser:true,paceMs:1100,
  rateLimit:'One request a second for a key, measured over a rolling 60 seconds. Over the limit is HTTP 420 or 429. Requests are spaced 1.1 seconds apart.',
  notes:'The secret of a connection is an API key of the organisation (the avatar > API info), sent as "Authorization: OAuth <key>" — the documentation says OAuth is only a prefix kept from before, not an Atlassian OAuth token. Not read: whether a list\'s "page" counts from 0 or from 1, so the first request names no page, the second asks page 1 and keeps only what is new, and so on; and the values a status or an impact may take (the page folds them away).'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The status pages of one Statuspage organisation, with the incidents, scheduled maintenances and components of each. Subscribers and metrics are not read.',
 operations:{
  pages:{means:'The status pages the key reaches: name, its address, time zone, when made and last changed.',params:{},
   returns:{shape:'records',fields:[id('id','The page\'s id'),s('name','Its name'),s('description','What it says of itself'),s('headline','Its headline'),s('subdomain','Its address at statuspage.io'),s('domain','Its own domain, where it has one'),{name:'url',means:'The organisation\'s website it names',type:'url'},s('time_zone','Its time zone'),time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'Every status page of the organisation, with the ids the other operations ask for.'}]},
  incidents:{means:'The incidents and scheduled maintenances of one status page, as Statuspage orders them: name, status, impact, the components named, how many updates were posted, when it began, was being monitored and was resolved, and how many minutes it took.',
   params:{page:PAGE,search:{type:'string',means:'Only those whose name, status, postmortem or updates hold this text.',example:'database'},count:{type:'integer',means:'How many (default 500, up to 20,000). Each 100 are one request, a second apart.'}},
   returns:{shape:'records',paging:'100 a request (limit), page by page until one is not full',fields:[id('id','The incident\'s id'),id('page_id','The page it is on'),s('name','Its name'),s('status','Where it stands, in Statuspage\'s own word: investigating, scheduled … (the documentation read shows these two and folds the list away)'),s('impact','How grave, in Statuspage\'s own word: critical, minor, none … (the list was not read)'),s('impact_override','The impact set by hand, where it was'),
    s('components','The components it names, comma-separated'),n('updates','How many updates were posted on it'),time('created_at','When it was opened'),time('updated_at','When it last changed'),time('monitoring_at','When it went to monitoring'),time('resolved_at','When it was resolved'),n('minutes_to_resolve','From opened to resolved; none while open','minutes'),
    time('scheduled_for','When a maintenance is to begin'),time('scheduled_until','When a maintenance is to end'),{name:'url',means:'Its short link',type:'url'}]},
   examples:[{args:{page:'5hv9vvbxclgp'},finds:'The last 500 incidents and maintenances of one page.'},{args:{page:'5hv9vvbxclgp',search:'database'},finds:'Those that name the database.'}],
   pitfalls:['Scheduled maintenances are among the rows: tell them by scheduled_for, and leave them out of counts of outages.','The values status and impact may take were not read (the documentation folds the lists away): look at the values that come before filtering on one.','minutes_to_resolve is resolved_at less created_at: an incident opened after the fact still counts from when it was written.']},
  components:{means:'The components of one status page — the parts of a service whose state it shows: name, status, the group it is in, whether it is itself a group, when made and last changed.',
   params:{page:PAGE,count:{type:'integer',means:'How many (default 1,000, up to 20,000). Each 100 are one request, a second apart.'}},
   returns:{shape:'records',paging:'100 a request (per_page), page by page until one is not full',fields:[id('id','The component\'s id'),id('page_id','The page it is on'),s('name','Its name'),s('description','What it is'),s('status','Where it stands, in Statuspage\'s own word: operational … (the list was not read)'),id('group_id','The group it is in'),b('is_group','Whether it is itself a group of components'),
    n('position','Its place in the list'),b('showcase','Whether its uptime is shown'),b('only_show_if_degraded','Whether it is hidden while all is well'),{name:'start_date',means:'The day its uptime is counted from',unit:'YYYY-MM-DD',type:'date'},time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{page:'5hv9vvbxclgp'},finds:'Every component of one page and where each stands now.'}],pitfalls:['The values status may take were not read: look at the values that come before filtering on one.']},
 },
 check:{operation:'pages',args:{},expect:{minRows:0,fields:['id','name']}},
};
