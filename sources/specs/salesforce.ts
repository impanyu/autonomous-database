import type {SourceSpec,FieldSpec,ParamSpec} from '../spec';
// Salesforce (Sales Cloud), studied 2026-12-22 from the documentation only (developer.salesforce.com REST API
// Developer Guide: execute a SOQL query; help.salesforce.com: OAuth 2.0 web server flow): there was no org to ask, so
// the live check has never run. A per-user source: each user signs in to their own org.
const count:ParamSpec={type:'integer',means:'How many (default 500, up to 50,000). Each 2,000 is one request.'};
const changed_from:ParamSpec={type:'string',means:'Only those changed on or after this day (UTC): what is new since the last time.',example:'2026-12-01'};
const paging='up to 2,000 a request; while done is false, nextRecordsUrl gives the rest';
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const owner=[id('owner_id','The user who owns it'),s('owner','That user\'s name')],stamps=[time('created_at','When it was made'),time('updated_at','Last change'),{name:'url',means:'Its page in the org',type:'url'} as FieldSpec];
const hidden='A standard field an org hides from the signed-in user makes Salesforce refuse the whole question (HTTP 400).';
export const salesforceSpec:SourceSpec={
 id:'salesforce',name:'Salesforce',publisher:'Salesforce, Inc.',firstHand:true,
 homepage:'https://www.salesforce.com',docs:'https://developer.salesforce.com/docs/platform/api-rest/guide/dome-query.html',base:'https://{domain}.my.salesforce.com',
 terms:{licence:'The user\'s own org data, under the org\'s agreement with Salesforce and the Salesforce API Terms of Service',use:'The data belongs to the org whose user signed in; it shows what that user may see there, and is theirs alone to see here. Contacts and leads are personal data of other people: the org answers for how it is used.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'SALESFORCE_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://login.salesforce.com/services/oauth2/authorize',token:'https://login.salesforce.com/services/oauth2/token',scopes:['api','refresh_token'],clientIdEnv:'SALESFORCE_CLIENT_ID',clientSecretEnv:'SALESFORCE_CLIENT_SECRET'},
  rateLimit:'An org has a number of API requests for each 24 hours, by edition and licences (100,000 and more in Enterprise); past it, HTTP 403 REQUEST_LIMIT_EXCEEDED.',
  notes:'REST API v64.0, SOQL queries only. Settings: {domain} — the org\'s My Domain name, the first part of its address (MyDomainName.my.salesforce.com; Setup > My Domain); a sandbox is "MyDomainName--sandboxname.sandbox". The operator of the platform registers an external client app (or connected app) in a Salesforce org with the platform\'s callback address and the scopes api and refresh_token, and sets SALESFORCE_CLIENT_ID and SALESFORCE_CLIENT_SECRET; each user then signs in at Salesforce. The org\'s edition must have API access (Enterprise, Unlimited, Developer, Performance; Professional with the API add-on). Only standard fields of standard objects are read; an org\'s own fields (…__c) are not. Nothing is written.'},
 updates:'Live: each request reads the org at that moment.',
 coverage:'One Salesforce org, as the signed-in user sees it: accounts, contacts, leads, opportunities and cases.',
 operations:{
  accounts:{means:'Accounts (the companies you sell to): name, industry, size, where, who owns it — last changed first.',params:{changed_from,count},
   returns:{shape:'records',paging,fields:[id('id','Account id'),s('name','Name'),s('type','Customer, Prospect, Partner…'),s('industry','Industry'),n('annual_revenue','Annual revenue','the org\'s currency'),n('employees','Employees'),s('website','Website'),s('phone','Phone'),s('city','Billing city'),s('state','Billing state'),s('country','Billing country'),id('parent_id','The account above it'),...owner,...stamps]},
   examples:[{args:{count:2000},finds:'The 2,000 accounts changed last.'}],pitfalls:[hidden]},
  contacts:{means:'Contacts (people at accounts): name, title, address, the account each is of.',params:{changed_from,count},
   returns:{shape:'records',paging,fields:[id('id','Contact id'),s('name','Full name'),s('first_name','First name'),s('last_name','Last name'),s('title','Job title'),s('department','Department'),s('email','Email'),s('phone','Phone'),s('mobile','Mobile'),id('account_id','Their account'),s('account','That account\'s name'),s('lead_source','Where they first came from'),s('city','Mailing city'),s('country','Mailing country'),...owner,...stamps]},
   examples:[{args:{changed_from:'2026-12-01'},finds:'Contacts changed since 1 December 2026.'}],pitfalls:[hidden]},
  leads:{means:'Leads (people not yet qualified): name, company, where they came from, status, whether converted.',params:{status:{type:'string',means:'Only leads not yet converted, or only converted ones.',values:['open','converted']},changed_from,count},
   returns:{shape:'records',paging,fields:[id('id','Lead id'),s('name','Full name'),s('company','Company'),s('title','Job title'),s('email','Email'),s('phone','Phone'),s('status','Status, by the org\'s own names'),s('source','Where the lead came from'),s('industry','Industry'),s('rating','Hot, Warm or Cold'),n('annual_revenue','Annual revenue','the org\'s currency'),n('employees','Employees'),s('city','City'),s('country','Country'),s('converted','Whether converted'),{name:'converted_on',means:'Day converted',unit:'YYYY-MM-DD',type:'date'},id('converted_account_id','The account it became'),id('converted_opportunity_id','The opportunity it became'),...owner,...stamps]},
   examples:[{args:{status:'open'},finds:'Leads still to be worked.'}],pitfalls:[hidden]},
  opportunities:{means:'Opportunities (deals, the sales pipeline): stage, amount, close date, probability, won or lost, the account and the owner.',
   params:{status:{type:'string',means:'Only deals still open, only won, or only lost.',values:['open','won','lost']},close_from:{type:'string',means:'Closing on or after this day.',example:'2026-10-01'},close_to:{type:'string',means:'Closing on or before this day.',example:'2026-12-31'},changed_from,count},
   returns:{shape:'records',paging,fields:[id('id','Opportunity id'),s('name','Name'),s('stage','Stage, by the org\'s own names'),n('amount','Amount','the org\'s currency'),n('probability','Chance of winning','a share, 0–1'),n('expected_revenue','Amount times probability','the org\'s currency'),{name:'close_date',means:'Day it closed or is expected to',unit:'YYYY-MM-DD',type:'date'},s('closed','Whether closed'),s('won','Whether won'),s('forecast','Forecast category: Pipeline, Best Case, Commit, Closed, Omitted'),s('type','New Business, Existing Business…'),s('source','Where the lead came from'),s('next_step','Next step'),id('account_id','Its account'),s('account','That account\'s name'),...owner,...stamps]},
   examples:[{args:{status:'open'},finds:'The open pipeline.'},{args:{status:'won',close_from:'2026-10-01',close_to:'2026-12-31'},finds:'Deals won in the last quarter of 2026.'}],
   pitfalls:['Salesforce gives probability as per cent; it is divided by 100 here.','In an org with several currencies the amounts are each in its own currency, which is not given here.',hidden]},
  cases:{means:'Cases (customer service): subject, status, priority, how it came, when it was closed, the account and contact.',params:{status:{type:'string',means:'Only cases still open, or only closed ones.',values:['open','closed']},changed_from,count},
   returns:{shape:'records',paging,fields:[id('id','Case id'),s('number','Case number'),s('subject','Subject'),s('status','Status, by the org\'s own names'),s('priority','Priority'),s('origin','How it came: Phone, Email, Web…'),s('type','Type'),s('reason','Reason'),s('closed','Whether closed'),s('escalated','Whether escalated'),time('closed_at','When it was closed'),id('account_id','Its account'),s('account','That account\'s name'),id('contact_id','Its contact'),s('contact','That contact\'s name'),id('owner_id','The user or queue that owns it'),...stamps]},
   examples:[{args:{status:'open'},finds:'Cases still open.'}],pitfalls:['An org without Service Cloud may have no cases.',hidden]},
 },
 check:{operation:'accounts',args:{count:1},expect:{minRows:1,fields:['id','name']}},
};
