import type {SourceSpec} from '../spec';
// Gusto, studied 2027-01-01 from the documentation only (docs.gusto.com/app-integrations: docs/oauth2, docs/pagination,
// docs/api-versioning, docs/scopes; reference get-v1-token-info, get-v1-companies-company_id-employees,
// get-v1-companies-company_id-payrolls) — no account: the live check has never run.
// Not said on the pages read: the address of the production API in so many words (the sign-in is at api.gusto.com,
// and the reference shows only the demo server) — api.gusto.com is used (asked without a token on 2027-01-01,
// api.gusto.com/v1/token_info answered HTTP 401: the address is there); the most employees a page may hold (the
// stated default, 25, is asked for); how fast Gusto may be asked (its page on that was not found); whether a payroll's
// totals come without being asked for (they are taken where they come).
// What an application may read is set by Gusto when it reviews the application, not asked for at sign-in.
export const gustoSpec:SourceSpec={
 id:'gusto',name:'Gusto',publisher:'Gusto, Inc.',firstHand:true,
 homepage:'https://gusto.com',docs:'https://docs.gusto.com/app-integrations/docs/oauth2',base:'https://api.gusto.com',
 terms:{licence:'The company\'s own payroll records, under the Gusto Terms of Service and its API terms',use:'Who works for a company and what a payroll came to are among the most private things it keeps: what is read belongs to the company whose administrator connected it and is theirs alone to see among the platform\'s users. The platform reads and writes nothing there. The administrator may withdraw the platform\'s access at any time in Gusto, and connection.disconnect forgets the token here.'},
 access:{auth:'key',keyEnv:'GUSTO_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://api.gusto.com/oauth/authorize',token:'https://api.gusto.com/oauth/token',clientIdEnv:'GUSTO_CLIENT_ID',clientSecretEnv:'GUSTO_CLIENT_SECRET',secretIn:'json'},
  rateLimit:'Not read: Gusto\'s page on how fast it may be asked was not found.',
  notes:'Connected by signing in (connection.begin). The operator first registers an application in the Gusto developer portal with the redirect address <PLATFORM_URL>/connect/back, has Gusto approve it for production with the permissions employees:read and payrolls:read (compensations:read too, for pay rates), and sets GUSTO_CLIENT_ID and GUSTO_CLIENT_SECRET where the platform is started. A sign-in is for one company. Access tokens last two hours; each renewal gives a new token to renew with, which the platform keeps.'},
 updates:'Live: each request reads the company as it is at that moment.',
 coverage:'One company in Gusto (the one its administrator signed in for): its employees with their job, and its payrolls with their dates and totals.',
 operations:{
  employees:{means:'The people the company employs: name, work email, department, job, when hired, and whether they still work there.',
   params:{left:{type:'boolean',means:'true: only those who have left; false: only those who have not. Default: both.'},count:{type:'integer',means:'How many employees (default 1000, up to 20,000).'}},
   returns:{shape:'records',paging:'25 a request (per), the next by page',fields:[{name:'id',means:'The employee\'s id',type:'id'},{name:'first_name',means:'First name',type:'string'},{name:'last_name',means:'Last name',type:'string'},{name:'work_email',means:'Work email',type:'string'},
    {name:'email',means:'Personal email',type:'string'},{name:'department',means:'Department',type:'string'},{name:'title',means:'The title of their main job',type:'string'},{name:'hired',means:'The day they were hired for it',unit:'ISO 8601',type:'date'},
    {name:'rate',means:'What that job pays, where the application may see pay',type:'number'},{name:'per',means:'For what that rate is paid: Hour, Week, Month, Year or Paycheck',type:'string'},{name:'status',means:'Their employment status as Gusto words it',type:'string'},
    {name:'left',means:'true when they no longer work there'},{name:'onboarded',means:'true when they finished joining'}]},
   examples:[{args:{},finds:'Everyone, past and present.'},{args:{left:false},finds:'Those who work there now.'}],
   pitfalls:['rate and per are empty unless Gusto let the application see compensations.','A person with several jobs is one row, told by the main one.']},
  payrolls:{means:'The company\'s processed regular payrolls between two days: the period paid for, the day of the cheques, and what it came to.',
   params:{from:{type:'string',means:'From this day. Default: six months back, as Gusto gives.',example:'2026-07-01'},to:{type:'string',means:'To this day (no more than a year after from). Default: today.',example:'2026-12-31'},count:{type:'integer',means:'How many payrolls (default 100, up to 2,000).'}},
   returns:{shape:'records',paging:'up to 100 a request (per), the next by page',fields:[{name:'id',means:'The payroll\'s id',type:'id'},{name:'period_start',means:'First day of the period paid for',unit:'ISO 8601',type:'date'},{name:'period_end',means:'Its last day',unit:'ISO 8601',type:'date'},
    {name:'check_date',means:'The day the pay is dated',unit:'ISO 8601',type:'date'},{name:'processed',means:'true when it was run'},{name:'processed_date',means:'When it was run',unit:'ISO 8601',type:'date'},{name:'off_cycle',means:'true for a payroll outside the schedule'},
    {name:'gross_pay',means:'Pay before anything is taken off, where given',type:'number'},{name:'net_pay',means:'What the employees receive, where given',type:'number'},{name:'employer_taxes',means:'Taxes the company pays, where given',type:'number'},{name:'employee_taxes',means:'Taxes taken from the employees, where given',type:'number'}]},
   examples:[{args:{},finds:'The regular payrolls of the past six months.'},{args:{from:'2026-01-01',to:'2026-12-31'},finds:'Those of 2026.'}],
   pitfalls:['from and to may be at most a year apart.','Only processed, regular payrolls: off-cycle ones are not asked for.','The amounts are in the company\'s currency, US dollars.']},
 },
 check:{operation:'employees',args:{count:1},expect:{minRows:0,fields:['id','last_name']}},
};
