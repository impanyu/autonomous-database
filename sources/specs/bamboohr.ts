import type {SourceSpec,FieldSpec} from '../spec';
// BambooHR, studied 2026-12-22 from the documentation only (documentation.bamboohr.com): there was no account to
// ask, so the live check has never run. A per-user source: a user of the company connects it with their API key.
const day=(name:string,means:string):FieldSpec=>({name,means,unit:'YYYY-MM-DD',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
export const bamboohrSpec:SourceSpec={
 id:'bamboohr',name:'BambooHR',publisher:'Bamboo HR LLC',firstHand:true,
 homepage:'https://www.bamboohr.com',docs:'https://documentation.bamboohr.com/docs/getting-started',base:'https://{domain}.bamboohr.com/api/v1',
 terms:{licence:'The company\'s own records, under the BambooHR Terms of Service and its API terms',use:'Records of people at work: who they are, what they do, when they were hired and left, when they are away. They are seen by the user who connected the account alone, and only as far as that user may see them in BambooHR. The company answers for how they are used, under the employment and data protection law that binds it. Pay, birth dates, addresses at home and identity numbers are never read. Read-only: nothing is changed.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'BAMBOOHR_API_KEY',perUser:true,paceMs:1000,
  rateLimit:'No number is given. Over the limit is HTTP 429 with Retry-After (503 until September 2026); requests are spaced a second apart.',
  notes:'The secret of a connection is an API key (the user menu > API Keys), sent as the name of HTTP Basic with "x" as the password; it sees what its user sees. Setting: {domain} — the company\'s part of its address ("acme" of acme.bamboohr.com). A field the key\'s user may not read comes back empty and is named in a note. A key refused several times is shut out for a while (HTTP 403). Time off of people the key\'s user may not see comes back as nothing at all, not as a refusal.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The employees of one company, those who left too, and the time off asked for within a span of days.',
 operations:{
  employees:{means:'Employees, by last name: each one\'s name, work email, job, department, division, location, manager, whether still with the company, and the days they were hired and left.',
   params:{active:{type:'boolean',means:'true: only those with the company now; false: only those who left. Left out: both.'},count:{type:'integer',means:'How many (default 2,000, up to 100,000). Each 250 is one request.'}},
   returns:{shape:'records',paging:'250 a request (page[limit]), the next is page[after]=<meta.page.nextCursor>',fields:[{name:'id',means:'The employee\'s id',type:'id'},s('name','Their name as shown'),s('first_name','First name'),s('last_name','Last name'),s('preferred_name','The name they go by'),s('email','Work email'),s('job_title','Their job'),s('department','Department'),s('division','Division'),s('location','Where they work'),s('manager','Who they report to'),s('status','Active or Inactive'),{name:'active',means:'Whether they are with the company now (true or false)'},s('employment','Full-time, part-time, contractor, terminated …, in the company\'s own words'),s('city','City'),s('state','State or province'),s('country','Country'),day('hired','The day they were hired'),day('left','The day they left')]},
   examples:[{args:{},finds:'Everyone, those who left too.'},{args:{active:true},finds:'Those with the company now.'}],
   pitfalls:['Those who left are among the rows unless active is true: count heads with active.','hired is the latest hire date; someone who left and came back has one row.']},
  time_off:{means:'Time off asked for that falls within a span of days (left out: from a year ago to half a year from now): who, what kind (vacation, sick …), from when to when, how many days or hours, and whether it was approved.',
   params:{from:{type:'string',means:'The first day of the span. Left out: a year ago.',example:'2026-12-01'},to:{type:'string',means:'The last day of the span. Left out: half a year from now.',example:'2026-12-31'},status:{type:'string',means:'Only requests in this state: approved, denied, requested, canceled or superceded; several with commas.',example:'approved'}},
   returns:{shape:'records',fields:[{name:'id',means:'The request\'s id',type:'id'},s('employee_id','The id of the employee'),s('name','Who'),s('kind','Vacation, sick …, as the company names it'),s('status','approved, denied, requested, canceled or superceded'),day('starts','The first day away'),day('ends','The last day away'),{name:'amount',means:'How much time, in unit',type:'number'},s('unit','days or hours'),day('asked_on','When it was asked for'),day('decided_on','When its state last changed'),s('note','What the employee wrote')]},
   examples:[{args:{from:'2026-12-01',to:'2026-12-31',status:'approved'},finds:'Approved time off that touches December.'}],
   pitfalls:['A request that starts before the span or ends after it is given whole: amount is of the whole request, not of the days inside the span.','superceded is BambooHR\'s own spelling.']},
 },
 check:{operation:'employees',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
