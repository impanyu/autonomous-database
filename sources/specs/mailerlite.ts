import type {SourceSpec,FieldSpec} from '../spec';
// MailerLite, studied 2026-12-25 from its developer pages (developers.mailerlite.com/docs: the introduction,
// subscribers, campaigns and groups) and its terms of service. There was no account to ask, so the live check has
// never run. A per-user source: an account connects its own MailerLite with an API token.
const time=(name:string,means:string):FieldSpec=>({name,means:means+'; the time zone is not documented',unit:'YYYY-MM-DD HH:MM:SS',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string):FieldSpec=>({name,means,type:'number'});
const r=(name:string,means:string):FieldSpec=>({name,means:means+', as MailerLite gives it — whether a share of one or of a hundred is not documented',type:'number'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const mailerliteSpec:SourceSpec={
 id:'mailerlite',name:'MailerLite',publisher:'MailerLite',firstHand:true,
 homepage:'https://www.mailerlite.com',docs:'https://developers.mailerlite.com/docs/',base:'https://connect.mailerlite.com/api',
 terms:{licence:'The account\'s own lists and campaigns, under the MailerLite terms of service',use:'The subscribers, campaigns and groups are the account\'s own, seen here by the user who connected alone. Subscribers are people with their email addresses: personal data the account answers for, and MailerLite\'s terms forbid sharing email lists with others. The terms, as read, have no rule on the API itself; MailerLite may limit use that strains its service. Read-only: only GET requests are made; no one is subscribed, unsubscribed or written to. A subscriber\'s IP address is never read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'MAILERLITE_API_TOKEN',perUser:true,paceMs:550,
  rateLimit:'120 requests a minute; each answer tells X-RateLimit-Limit and -Remaining. Over the limit is HTTP 429 with Retry-After. Requests are spaced 0.55 seconds apart.',
  notes:'The secret of a connection is an API token (made under Integrations > MailerLite API), sent as "Authorization: Bearer <token>". A token belongs to the user who made it and stops working when that user is removed. Not written in the pages read: whether a rate is a share of one or of a hundred, the time zone of the dates, and the largest page of groups (they come 1,000 a page, "the most groups an account can have").'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The subscribers, campaigns and groups of one MailerLite account. Automations, forms, segments, custom fields beyond name, company and place, and who opened or clicked what are not read.',
 operations:{
  subscribers:{means:'Subscribers: email, status, where they came from, name and place, how many mails they were sent, opened and clicked, and when they subscribed and unsubscribed.',
   params:{status:{type:'string',means:'Only subscribers in this status.',values:['active','unsubscribed','unconfirmed','bounced','junk']},count:{type:'integer',means:'How many (default 1,000, up to 200,000). Each 1,000 are one request.'}},
   returns:{shape:'records',paging:'1,000 a request (limit); the next by cursor = meta.next_cursor while one is given',fields:[id('id','The subscriber\'s id'),s('email','Their email'),s('status','active, unsubscribed, unconfirmed, bounced or junk'),s('source','How they were added: api …'),s('name','First name'),s('last_name','Last name'),s('company','Company'),s('country','Country'),s('city','City'),
    n('sent','Mails sent to them'),n('opens_count','Opens'),n('clicks_count','Clicks'),r('open_rate','Their open rate'),r('click_rate','Their click rate'),time('subscribed_at','When they subscribed'),time('unsubscribed_at','When they unsubscribed'),time('created_at','When the record was made'),time('updated_at','When it last changed')]},
   examples:[{args:{status:'active'},finds:'1,000 active subscribers.'},{args:{status:'unsubscribed',count:5000},finds:'5,000 who unsubscribed, in five requests.'}],pitfalls:['The order of the rows is MailerLite\'s own and is not documented.','These are people: keep the rows to what the account may do with its list.']},
  campaigns:{means:'Campaigns: name, kind, status, subject and sender of its first email, how many were sent, opened, clicked, unsubscribed, marked spam and bounced, and when it was made, scheduled and finished.',
   params:{status:{type:'string',means:'Only campaigns in this status. Left out: every status.',values:['sent','draft','ready']},count:{type:'integer',means:'How many (default 100, up to 10,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (limit), page by page from 1 until meta.last_page',fields:[id('id','The campaign\'s id'),s('name','Its name'),s('type','regular, ab, resend, rss or multivariate'),s('status','sent, draft or ready'),s('subject','The subject of its first email'),s('from_address','The address it is sent from'),s('from_name','The sender\'s name'),n('sent','Mails sent'),n('opens_count','Opens'),n('unique_opens_count','People who opened'),r('open_rate','Open rate'),
    n('clicks_count','Clicks'),n('unique_clicks_count','People who clicked'),r('click_rate','Click rate'),n('unsubscribes_count','Unsubscribes'),n('spam_count','Spam complaints'),n('hard_bounces_count','Hard bounces'),n('soft_bounces_count','Soft bounces'),time('created_at','When it was made'),time('updated_at','When it last changed'),time('scheduled_for','When it is to be sent'),time('started_at','When sending began'),time('finished_at','When sending ended')]},
   examples:[{args:{status:'sent'},finds:'The 100 sent campaigns MailerLite lists first, with what each did.'}],pitfalls:['An A/B campaign has several emails: subject and sender here are of the first.','A draft has no figures yet.']},
  groups:{means:'The groups subscribers are sorted into, by name: how many active, unsubscribed, unconfirmed, bounced and junk each holds, how many mails it was sent, and its open and click rates.',params:{},
   returns:{shape:'records',paging:'1,000 a request (limit), page by page from 1 until meta.last_page',fields:[id('id','The group\'s id'),s('name','Its name'),n('active_count','Active subscribers in it'),n('sent_count','Mails sent to it'),n('opens_count','Opens'),r('open_rate','Open rate'),n('clicks_count','Clicks'),r('click_rate','Click rate'),n('unsubscribed_count','Unsubscribed'),n('unconfirmed_count','Unconfirmed'),n('bounced_count','Bounced'),n('junk_count','Marked junk'),time('created_at','When it was made')]},
   examples:[{args:{},finds:'Every group of the account.'}],pitfalls:['A subscriber may be in several groups: do not add the groups up to count people.']},
 },
 check:{operation:'groups',args:{},expect:{minRows:0,fields:['id','name']}},
};
