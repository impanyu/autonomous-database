import type {SourceSpec,FieldSpec,ParamSpec} from '../spec';
// Copper, studied 2026-12-23 from its developer documentation (developer.copper.com: authentication, requests and
// rate limits, pagination, responses, best practices, and the pages List People, List Companies, List Opportunities
// (each a search), List Pipelines and List Users). There was no account to ask, so the live check has never run.
// A per-user source: a business connects its own Copper with a user's email and API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const MADE:Record<string,ParamSpec>={since:{type:'string',means:'Only those made at or after this day or moment (UTC).',example:'2026-11-01'},until:{type:'string',means:'Only those made at or before this day or moment (UTC).',example:'2026-12-01'},
 count:{type:'integer',means:'How many (default 1,000, up to 100,000 — a search gives no more). Each 200 are one request.'}};
const PAGING='200 a request (page_size, in the body of the search), page by page from 1 until a page is not full; never past the first 100,000';
export const copperSpec:SourceSpec={
 id:'copper',name:'Copper',publisher:'Copper',firstHand:true,
 homepage:'https://www.copper.com',docs:'https://developer.copper.com',base:'https://api.copper.com/developer_api/v1',
 terms:{licence:'The business\'s own account data, under the Copper terms of service',use:'The people, companies and opportunities are those the key\'s user may see, and are seen here by the user who connected alone. They name customers: the business answers for how that is used, and Copper\'s terms forbid gathering contacts for unasked-for messages and making the service available to third parties. Read-only: Copper lists these only by a search sent as a body (POST …/search), which asks and changes nothing; pipelines are read by GET. Nothing is created, changed or deleted.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'COPPER_API_KEY',perUser:true,paceMs:350,
  rateLimit:'180 requests a minute for all calls, counted over a rolling window. Over the limit is HTTP 429. Requests are spaced 0.35 seconds apart.',
  notes:'The secret of a connection is "<email>:<API key>": the email of the user the key belongs to and a key made under System settings > API Keys. They go in the headers X-PW-UserEmail and X-PW-AccessToken, with X-PW-Application: developer_api. The API follows that user\'s permissions: an admin\'s key reads everything. Times come as seconds since 1970 and are given as ISO 8601. Not read: whether monetary_value is in whole units (the examples read so), which of day and month comes first in close_date, and the terms of service word for word.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The people, companies, opportunities, pipelines and users of one Copper account. Leads, tasks, activities, projects and custom field definitions are not read.',
 operations:{
  people:{means:'People (contacts), the most recently changed first: name, title, company, first email and phone, where they are, who they are assigned to, tags, how often and when last in touch.',params:MADE,
   returns:{shape:'records',paging:PAGING,fields:[id('id','The person\'s id'),s('name','Full name'),s('first_name','First name'),s('last_name','Last name'),s('title','Job title'),id('company_id','The company they belong to'),s('company','That company\'s name'),s('email','Their first email'),s('phone','Their first phone number'),
    s('city','City'),s('state','State or province'),s('country','Country (two letters)'),id('assignee_id','The user they are assigned to (users names them)'),id('contact_type_id','The contact type, by id'),s('tags','Tags, comma-separated'),n('interactions','How many interactions are on record'),time('created_at','When the record was made'),time('updated_at','When it last changed'),time('last_contacted_at','When last in touch')]},
   examples:[{args:{},finds:'The 1,000 people most recently changed.'},{args:{since:'2026-12-01'},finds:'People added since the first of December.'}],
   pitfalls:['Ids are unique within a kind of record only: a person and a company may share a number.','Only the first email and phone of each person are given.']},
  companies:{means:'Companies, the most recently changed first: name, email domain, first phone, where it is, who it is assigned to, its main contact, tags, and how often in touch.',params:MADE,
   returns:{shape:'records',paging:PAGING,fields:[id('id','The company\'s id'),s('name','Its name'),s('email_domain','The domain of its email addresses'),s('phone','Its first phone number'),{name:'website',means:'Its first website',type:'url'},s('city','City'),s('state','State or province'),s('country','Country'),id('assignee_id','The user it is assigned to'),
    id('primary_contact_id','The person who is its main contact'),id('contact_type_id','The contact type, by id'),s('tags','Tags, comma-separated'),s('details','What is written of it'),n('interactions','How many interactions are on record'),time('created_at','When the record was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'The 1,000 companies most recently changed.'}]},
  opportunities:{means:'Opportunities (deals), the most recently changed first: name, status, priority, pipeline and stage, company, value, chance of winning, close date, who it is assigned to, and when made, changed and last moved to another stage.',
   params:{status:{type:'string',means:'Only opportunities in this status.',values:['Open','Won','Lost','Abandoned']},...MADE,modified_since:{type:'string',means:'Only those changed at or after this day or moment (UTC).',example:'2026-12-01'}},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The opportunity\'s id'),s('name','Its name'),s('status','Open, Won, Lost or Abandoned'),s('priority','None, Low, Medium or High'),id('pipeline_id','The pipeline it is in (pipelines names it)'),id('stage_id','The stage it is at (pipelines names it)'),id('company_id','The company it is with'),s('company','That company\'s name'),
    id('primary_contact_id','The person it is with'),id('assignee_id','The user it is assigned to'),n('monetary_value','What it is worth, as Copper gives it — the documentation does not say the unit; its examples read as whole units'),s('monetary_unit','The currency of the value, where given'),n('win_probability','The chance of winning','percent'),
    s('close_date','The day it is expected to close or closed, as Copper writes it: "1/16/2017"'),id('customer_source_id','Where the customer came from, by id'),id('loss_reason_id','Why it was lost, by id'),s('tags','Tags, comma-separated'),n('interactions','How many interactions are on record'),time('created_at','When it was made'),time('updated_at','When it last changed'),
    time('stage_changed_at','When it last moved to another stage'),time('last_contacted_at','When last in touch')]},
   examples:[{args:{status:'Open'},finds:'The open pipeline.'},{args:{modified_since:'2026-12-01'},finds:'Opportunities changed since the first of December.'}],
   pitfalls:['close_date is text in the account\'s own order of day and month: read a few before parsing.','Pipelines and stages come as ids: join pipelines on stage_id.','monetary_unit is missing on some accounts\' answers: the value is then in the account\'s currency.']},
  pipelines:{means:'The pipelines and their stages, a row a stage in the pipeline\'s order: the names behind the pipeline and stage ids of an opportunity, and each stage\'s chance of winning.',params:{},
   returns:{shape:'records',fields:[id('pipeline_id','The pipeline\'s id'),s('pipeline','Its name'),s('pipeline_type','opportunity, project or item'),{name:'is_revenue',means:'Whether it counts as revenue (true or false)'},id('stage_id','The stage\'s id'),s('stage','Its name'),n('position','Its place in the pipeline, from 1'),n('win_probability','The chance of winning at this stage','percent')]},
   examples:[{args:{},finds:'Every stage of every pipeline.'}]},
  users:{means:'The users of the account: name and email — the names behind an assignee id.',params:{},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The user\'s id'),s('name','Their name'),s('email','Their email')]},
   examples:[{args:{},finds:'Everyone in the account.'}]},
 },
 check:{operation:'pipelines',args:{},expect:{minRows:0,fields:['pipeline_id','stage']}},
};
