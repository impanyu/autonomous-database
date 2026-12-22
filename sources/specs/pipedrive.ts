import type {SourceSpec,FieldSpec,ParamSpec} from '../spec';
// Pipedrive, studied 2026-12-22 from the documentation only (developers.pipedrive.com/docs/api/v1 — the v2 lists of
// Deals, Persons, Organizations, Stages and Pipelines; pipedrive.readme.io — authentication, requests, pagination,
// rate limiting, the v2 migration guide, HTTP status codes; the item types of pipedrive/client-nodejs, generated from
// the v2 specification): there was no account to ask, so the live check has never run. A per-user source: each user
// connects their own Pipedrive account with their API token.
const count:ParamSpec={type:'integer',means:'How many, oldest first (default 500, up to 50,000). Each 500 is one request.'};
const since:ParamSpec={type:'string',means:'Only those changed since this day or moment (UTC).',example:'2026-11-01'};
const paging='500 a request (limit), in the order of ids; the next page is cursor=<additional_data.next_cursor> until it is null';
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const stamps:FieldSpec[]=[time('created_at','When it was added'),time('updated_at','Last change')];
const deleted:FieldSpec={name:'deleted',means:'true for one that was deleted'};
const place:FieldSpec[]=[s('city','City (locality)'),s('region','State or region (admin_area_level_1)'),s('country','Country, as the address has it'),s('zip','Postal code')];
export const pipedriveSpec:SourceSpec={
 id:'pipedrive',name:'Pipedrive',publisher:'Pipedrive OÜ',firstHand:true,
 homepage:'https://www.pipedrive.com',docs:'https://developers.pipedrive.com/docs/api/v1',base:'https://{domain}.pipedrive.com',
 terms:{licence:'The user\'s own account data, under the Pipedrive Terms of Service and its API terms',use:'The data belongs to the account holder who connected it and is read with their own API token; it is theirs alone to see. Persons hold personal data (names, emails, phones): the account holder is its controller. Read-only: nothing here creates or changes a record.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'PIPEDRIVE_API_TOKEN',perUser:true,paceMs:150,
  rateLimit:'A budget of tokens a day for the whole company (30,000 × the plan\'s multiplier × seats), a list here costing 5 to 10; and by token 20 requests in 2 seconds on the smallest plan, up to 120 on the largest. Over either is HTTP 429; kept up after that, HTTP 403.',
  notes:'API v2, asked at https://<domain>.pipedrive.com/api/v2/. Settings: {domain} — the first part of the account\'s address (yours.pipedrive.com). The secret of a connection is the user\'s API token (Personal preferences > API), sent in the header x-api-token; a user has one token at a time, and it can do whatever that user can. Everything here is read; nothing is written. Custom fields are not read.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'One Pipedrive account, as the token\'s user sees it: its deals (archived ones left out), persons, organizations, and the stages of its pipelines — Pipedrive\'s standard fields, not the account\'s custom ones.',
 operations:{
  deals:{means:'Deals, oldest first: what each is worth, its stage and pipeline by name, whether it is open, won or lost, and when.',
   params:{status:{type:'string',means:'Only deals in this state. Default: every one not deleted.',values:['open','won','lost','deleted']},since,count},
   returns:{shape:'records',paging,fields:[id('id','Id of the deal'),s('name','Its title'),n('amount','What it is worth (value)'),s('currency','Currency of the amount, ISO 4217'),s('status','open, won, lost or deleted'),s('stage','The name of the stage it is at'),id('stage_id','Id of that stage'),s('pipeline','The name of its pipeline'),id('pipeline_id','Id of that pipeline'),
    n('probability','The chance of winning: 1 when won, 0 when lost, else the deal\'s own or its stage\'s','a share, 0–1'),{name:'closed',means:'true when won or lost'},{name:'won',means:'true when won'},
    time('close_date','When it was won or lost, or — still open — the day it is expected to close'),{name:'expected_close_date',means:'The day it is expected to close',unit:'YYYY-MM-DD',type:'date'},time('won_at','When it was won'),time('lost_at','When it was lost'),s('lost_reason','Why it was lost, as typed'),
    id('person_id','Id of its person (persons)'),id('organization_id','Id of its organization (organizations)'),id('owner_id','Id of the Pipedrive user who owns it'),s('origin','How it came to be (ManuallyCreated, API …)'),{name:'archived',means:'true for an archived deal'},deleted,time('stage_changed_at','When it last changed stage'),...stamps]},
   examples:[{args:{},finds:'The first 500 deals of the account.'},{args:{status:'open',count:5000},finds:'Up to 5,000 open deals.'},{args:{since:'2026-12-01'},finds:'Deals changed since the first of December.'}],
   pitfalls:['Archived deals are not in this list.','Amounts are each in the deal\'s own currency: do not add across currencies.','Two more requests read the stages and pipelines to name them.','A small count shows the oldest deals, not the newest.']},
  persons:{means:'People — the contacts of the account — oldest first: name, how to reach them, the organization they belong to.',params:{since,count},
   returns:{shape:'records',paging,fields:[id('id','Id of the person'),s('name','Full name'),s('first_name','First name'),s('last_name','Last name'),s('email','Their primary email, or the first'),s('phone','Their primary phone, or the first'),s('job_title','Job title (only where contact sync is on)'),id('organization_id','Id of their organization (organizations)'),
    ...place,id('owner_id','Id of the Pipedrive user who owns the person'),deleted,...stamps]},
   examples:[{args:{count:5000},finds:'The first 5,000 persons of the account.'}],
   pitfalls:['The postal address and job title are there only for accounts with contact sync: elsewhere city, country and job_title are empty.','A person may have several emails and phones: only the primary is given.']},
  organizations:{means:'Organizations — the companies of the account — oldest first: name, address, size.',params:{since,count},
   returns:{shape:'records',paging,fields:[id('id','Id of the organization'),s('name','Its name'),{name:'website',means:'Website',type:'url'},{name:'linkedin',means:'LinkedIn page',type:'url'},s('address','The address in one line'),...place,n('employees','How many people work there (employee_count)'),n('annual_revenue','Annual revenue, in the account\'s currency'),
    id('owner_id','Id of the Pipedrive user who owns it'),deleted,...stamps]},
   examples:[{args:{},finds:'The first 500 organizations of the account.'}],
   pitfalls:['Industry is a number of Pipedrive\'s own list and is not read.']},
  stages:{means:'The stages of every pipeline, in order: the steps a deal moves along and the chance of winning each carries.',params:{},
   returns:{shape:'records',fields:[id('id','Id of the stage'),s('name','Its name'),id('pipeline_id','Id of its pipeline'),s('pipeline','The name of its pipeline'),n('position','Its place in the pipeline, from the first (order_nr)'),n('probability','The chance of winning a deal at this stage carries','a share, 0–1'),
    n('rots_after_days','Days after which a deal left here counts as stale, where the stage says so','days'),deleted,...stamps]},
   examples:[{args:{},finds:'Every stage of every pipeline, pipeline by pipeline, in order.'}],
   pitfalls:['The probability counts only in pipelines that use deal probability.']},
 },
 check:{operation:'stages',args:{},expect:{minRows:1,fields:['id','name','pipeline']}},
};
