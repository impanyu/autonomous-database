import type {SourceSpec,FieldSpec} from '../spec';
// Datadog, studied 2026-12-23 from its documentation (docs.datadoghq.com: API authentication and the list of sites,
// personal access tokens, rate limits, and the reference pages Get all monitors and Get all dashboards). There was
// no organisation to ask, so the live check has never run. A per-user source: an organisation connects its own
// Datadog with an access token.
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const datadogSpec:SourceSpec={
 id:'datadog',name:'Datadog',publisher:'Datadog, Inc.',firstHand:true,
 homepage:'https://www.datadoghq.com',docs:'https://docs.datadoghq.com/api/latest/',base:'https://api.datadoghq.com',
 terms:{licence:'The organisation\'s own account data, under the Datadog master subscription agreement',use:'The monitors and dashboards are those the token may read, and are seen here by the user who connected alone. Read-only: only GET requests are made; no monitor is made, muted or changed and no data is sent in. A token scoped to monitors_read and dashboards_read is enough and is the one to give.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'DATADOG_ACCESS_TOKEN',perUser:true,settings:['site?'],paceMs:300,
  rateLimit:'Differs by endpoint and by organisation; none is stated for these two lists. Each answer tells its own in X-RateLimit-Limit, -Period, -Remaining and -Reset. Over the limit is HTTP 429. Requests are spaced 0.3 seconds apart.',
  notes:'The secret of a connection is a personal access token or a service access token (Personal Settings > Access Tokens), sent alone as a Bearer token; it carries its own scopes and needs no API key beside it. The older pair of an API key and an application key is not used here. The setting site is the Datadog site the organisation is on — datadoghq.com (left out), us3.datadoghq.com, us5.datadoghq.com, datadoghq.eu, ap1.datadoghq.com, ap2.datadoghq.com, uk1.datadoghq.com, ddog-gov.com or us2.ddog-gov.com — and requests go to api.<site>; a token is of one site.'},
 updates:'Live: each request reads the organisation as it is at that moment.',
 coverage:'The monitors and the custom dashboards of one Datadog organisation. Metrics, logs, traces, events and SLOs are not read.',
 operations:{
  monitors:{means:'Monitors, by id from the lowest: name, type, the query it watches, its state, tags, priority, who made it, when made and last edited.',
   params:{name:{type:'string',means:'Only monitors whose name holds this text.',example:'checkout'},tags:{type:'string',means:'Only monitors scoped to these tags, comma-separated.',example:'host:host0'},monitor_tags:{type:'string',means:'Only monitors carrying these service or custom tags, comma-separated.',example:'service:my-app'},count:{type:'integer',means:'How many (default 1,000, up to 50,000). Each request brings as many as Datadog gives at once.'}},
   returns:{shape:'records',paging:'by id: the first request asks from id 0 (id_offset), each next from the last id that came, until an answer is empty',fields:[id('id','The monitor\'s id'),s('name','Its name'),s('type','What kind: metric alert, query alert, service check, log alert …'),s('query','The query it watches'),s('message','What it says when it fires, with whom it notifies'),s('state','Alert, Ignored, No Data, OK, Skipped, Unknown or Warn'),
    {name:'priority',means:'Its priority, 1 (highest) to 5; none where unset',type:'number'},s('tags','Its tags, comma-separated'),s('creator','Who made it'),s('creator_email','Their email'),{name:'multi',means:'Whether it watches several groups at once (true or false)'},s('draft_status','draft or published'),time('created_at','When it was made'),time('modified_at','When it was last edited')]},
   examples:[{args:{},finds:'The first 1,000 monitors, with the state each is in.'},{args:{monitor_tags:'service:my-app'},finds:'The monitors of one service.'}],
   pitfalls:['state is of the monitor as a whole: one that watches several groups is in Alert when any of them is.','Muted monitors are among the rows and are not marked here.','modified_at is when the monitor was edited, not when its state changed.']},
  dashboards:{means:'Custom dashboards — those made or cloned in the organisation, not Datadog\'s ready-made ones: title, description, layout, author, when made and last changed.',
   params:{shared:{type:'boolean',means:'true: only dashboards that are shared.'},count:{type:'integer',means:'How many (default 1,000, up to 50,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (count), the next by start, until a page is not full',fields:[id('id','The dashboard\'s id'),s('title','Its title'),s('description','What it says of itself'),s('layout','ordered or free'),s('author','Who made it, by handle'),s('url','Its path on the organisation\'s Datadog site (begins /dashboard/)'),time('created_at','When it was made'),time('modified_at','When it was last changed')]},
   examples:[{args:{},finds:'Every custom dashboard of the organisation.'}],pitfalls:['url is a path, not a whole address: it goes after the site the organisation signs in at.','What a dashboard shows (its widgets) is not read.']},
 },
 check:{operation:'dashboards',args:{count:1},expect:{minRows:0,fields:['id','title']}},
};
