import type {SourceSpec,FieldSpec} from '../spec';
// Close, studied 2026-12-23 from its developer documentation (developer.close.com: API key authentication,
// pagination, rate limits, and the reference pages List leads, List opportunities and List users, with the
// site's openapi.json). There was no account to ask, so the live check has never run. A per-user source: a business
// connects its own Close with an API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const COUNT={type:'integer' as const,means:'How many (default 500, up to 35,000 — Close reads a list no further for some organisations). Each 100 are one request.'};
const PAGING='100 a request (_limit), the next by _skip while has_more is true';
export const closeSpec:SourceSpec={
 id:'close',name:'Close',publisher:'Close',firstHand:true,
 homepage:'https://www.close.com',docs:'https://developer.close.com',base:'https://api.close.com/api/v1',
 terms:{licence:'The business\'s own account data, under the Close terms of service',use:'The leads, opportunities and users are the organisation\'s own, seen here by the user who connected alone. They name customers and colleagues: the business answers for how that is used. Close\'s terms forbid making its service available to third parties: what is read is for the business itself. Read-only: only GET requests are made; nothing is created, changed or deleted. A key with the scope "read" is enough and is the one to give.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'CLOSE_API_KEY',perUser:true,paceMs:300,
  rateLimit:'No figures are published: limits go by group of endpoints, for a key and — three times higher — for the whole organisation. Over the limit is HTTP 429, with the headers ratelimit and retry-after. Requests are spaced 0.3 seconds apart.',
  notes:'The secret of a connection is an API key of the organisation (Settings > Developer > API Keys), sent as the name of HTTP Basic with an empty password; a key made "Read only" is enough. Lists are read 100 at a time (the documented default; the largest page differs by resource and was not read for leads and users). Close lets a list be read only so far (_skip): "35,000 for some organizations" — past that, opportunities are narrowed by date; leads have no date filter on this list. An opportunity\'s value comes in cents and is given here in whole units. Not read: the terms of service in full (a search of them found nothing on keeping copies of one\'s own data).'},
 updates:'Live: each request reads the organisation as it is at that moment. Leads come from Close\'s search index: one just made or changed may be missing for a moment.',
 coverage:'The leads, opportunities and users of one Close organisation. Contacts, activities (calls, emails, notes), tasks and custom fields are not read.',
 operations:{
  leads:{means:'Leads — the companies or people sold to — the most recently updated first: name, status, description, website, where it is, who made and last changed it, and when.',params:{count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The lead\'s id (lead_…)'),s('name','Its name as shown'),s('status','Its status, by the label the organisation gave it: Potential, Customer …'),id('status_id','The status\'s id'),s('description','What is written of it'),{name:'website',means:'Its website',type:'url'},s('city','The city of its first address'),s('state','The state or province'),s('country','The country (two letters)'),
    s('created_by','Who made it'),s('updated_by','Who last changed it'),time('created_at','When it was made'),time('updated_at','When it last changed'),{name:'url',means:'Its page in Close',type:'url'}]},
   examples:[{args:{},finds:'The 500 leads most recently updated.'},{args:{count:5000},finds:'5,000 leads, in fifty requests.'}],
   pitfalls:['This list takes no filter: every lead comes, the most recently updated first.','Statuses are the organisation\'s own words: read which mean a customer before counting.','An organisation with more leads than Close lets this list be read to (35,000 for some) is not read to its end here.']},
  opportunities:{means:'Opportunities (deals), the newest first: the lead it is with, its status and whether that is active, won or lost, the pipeline, its value and what the value is for, confidence, who owns it, and when it was made, changed, won or lost.',
   params:{status:{type:'string',means:'Only opportunities whose status is of this kind.',values:['active','won','lost']},since:{type:'string',means:'Only those made at or after this day or moment (UTC).',example:'2026-11-01'},until:{type:'string',means:'Only those made at or before this day or moment (UTC).',example:'2026-12-01'},updated_since:{type:'string',means:'Only those changed at or after this day or moment (UTC).',example:'2026-12-01'},count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The opportunity\'s id (oppo_…)'),id('lead_id','The lead it is with'),s('lead','The lead\'s name'),s('contact','The contact it is with, where one is named'),s('status','Its status, by the organisation\'s own label'),s('status_kind','active, won or lost'),s('pipeline','The pipeline it is in'),
    n('value','What it is worth, in whole units of its currency — for one value_period'),s('currency','The currency of the value (ISO 4217)'),s('value_period','What the value is for: one_time, monthly or annual'),n('annualized_value','The value over a year: a monthly one times twelve'),n('expected_value','The value times the confidence'),n('confidence','How likely it is to be won','percent'),
    s('owner','The user it belongs to'),id('owner_id','That user\'s id'),s('note','The note written on it'),{name:'won_on',means:'The day it was or is expected to be won',unit:'YYYY-MM-DD',type:'date'},time('lost_at','When it was lost'),time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{status:'active'},finds:'The open pipeline, with what each deal is worth.'},{args:{status:'won',since:'2026-01-01'},finds:'Deals made since the first of January and won by now.'}],
   pitfalls:['value is for one value_period: a monthly 50 and a one-time 50 are not the same money — sum annualized_value, or by period.','won_on is set on open opportunities too, as the day a win is expected: read it with status_kind.','since and until go by when the opportunity was made, not when it was won.','Amounts are in the organisation\'s currency as Close gives it; do not add across currencies.']},
  users:{means:'The users who are members of the organisation: name, email, when the account was made and last changed.',params:{},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The user\'s id (user_…)'),s('name','First and last name'),s('first_name','First name'),s('last_name','Last name'),s('email','Their email'),time('created_at','When the account was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'Everyone in the organisation.'}]},
 },
 check:{operation:'users',args:{},expect:{minRows:0,fields:['id','email']}},
};
