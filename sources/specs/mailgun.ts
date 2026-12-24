import type {SourceSpec,FieldSpec} from '../spec';
// Mailgun, studied 2026-12-23 from its documentation (documentation.mailgun.com: the API overview with regions and
// rate limits, authentication, and in the Send API's OpenAPI file the domains list and a domain's bounces,
// unsubscribes and complaints). There was no account to ask, so the live check has never run. A per-user source: an
// account connects its own Mailgun with its private API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const DOMAIN={type:'string' as const,means:'The sending domain, as Mailgun lists it (domains lists them).',example:'mg.example.com',required:true};
const COUNT={type:'integer' as const,means:'How many (default 5,000, up to 500,000). Each 1,000 are one request.'};
const PAGING='1,000 a request (limit); the next is the address in paging.next, until a page comes empty';
export const mailgunSpec:SourceSpec={
 id:'mailgun',name:'Mailgun',publisher:'Mailgun',firstHand:true,
 homepage:'https://www.mailgun.com',docs:'https://documentation.mailgun.com/docs/mailgun/api-reference/api-overview',base:'https://api.mailgun.net',
 terms:{licence:'The account\'s own data, under the Mailgun terms of service',use:'The domains and suppression lists are the account\'s own, seen here by the user who connected alone. The lists are of people\'s email addresses — those who bounced, unsubscribed or complained: kept to honour what they asked, not to write to them again; the account answers for how that is used. Read-only: only GET requests are made; no message is sent and no address is added to or taken off a list. A domain\'s SMTP password is never read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'MAILGUN_API_KEY',perUser:true,settings:['region?'],paceMs:100,
  rateLimit:'300 requests a second for most endpoints, for an account; each answer tells its own in X-RateLimit-Limit, -Remaining and -Reset. Over the limit is HTTP 429. Requests are spaced 0.1 seconds apart.',
  notes:'The secret of a connection is the account\'s private API key (Account Settings > API Keys), sent as the password of HTTP Basic with the name "api"; a domain\'s sending key only sends and reads nothing. On plans with roles, a key of the role Analyst does not read suppressions. The setting region is "eu" for domains made in the EU region (api.eu.mailgun.net); left out, api.mailgun.net — a domain and its lists are in the region it was made in. Not read here: events (logs) and stats — the GET lists of both are deprecated for a Logs and a Metrics API that are asked by POST. Not written in the pages read: how a suppression list ends (it is followed until a page comes empty), and several fields of a domain were read in summary only (spam_action, wildcard, require_tls, is_disabled). Dates come as "Thu, 11 Dec 2025 01:49:40 UTC" and are given as ISO 8601.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The sending domains of one Mailgun account in one region, and each domain\'s bounces, unsubscribes and complaints. Messages, events, statistics, mailing lists and templates are not read.',
 operations:{
  domains:{means:'The sending domains of the account: name, whether active, unverified or disabled, whether a sandbox, what is done with spam, and when it was added.',params:{state:{type:'string',means:'Only domains in this state.',values:['active','unverified','disabled']}},
   returns:{shape:'records',paging:'100 a request (limit), the next by skip, until total_count is reached or a page is not full',fields:[{name:'id',means:'The domain\'s id',type:'id'},s('name','The domain: mg.example.com'),s('state','active, unverified or disabled'),s('kind','custom (the account\'s own) or sandbox'),s('spam_action','What is done with incoming spam: disabled, tag or block'),b('wildcard','Whether it takes mail for its subdomains too'),b('require_tls','Whether it sends over TLS only'),b('disabled','Whether Mailgun has disabled it'),time('created_at','When it was added')]},
   examples:[{args:{},finds:'Every domain of the account in this region.'},{args:{state:'unverified'},finds:'Domains whose DNS records are not yet verified.'}],pitfalls:['Domains made in the other region are not among the rows: connect that region too.']},
  bounces:{means:'The addresses of a domain that bounced and are no longer sent to: the address, the mail server\'s code and words, and when.',params:{domain:DOMAIN,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[s('domain','The sending domain asked for'),s('address','The address that bounced'),s('code','The mail server\'s code: 550 …'),s('error','What the mail server said'),time('created_at','When the bounce was recorded')]},
   examples:[{args:{domain:'mg.example.com'},finds:'The addresses this domain no longer sends to because they bounced.'}],pitfalls:['A list is of one domain: the same address may be on another domain\'s list too.']},
  unsubscribes:{means:'The addresses of a domain that unsubscribed and are no longer sent to: the address, the tags unsubscribed from, and when.',params:{domain:DOMAIN,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[s('domain','The sending domain asked for'),s('address','The address that unsubscribed'),s('tags','The tags unsubscribed from, comma-separated'),time('created_at','When')]},
   examples:[{args:{domain:'mg.example.com'},finds:'Who unsubscribed from this domain\'s mail.'}]},
  complaints:{means:'The addresses of a domain that marked a message as spam and are no longer sent to: the address and when.',params:{domain:DOMAIN,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[s('domain','The sending domain asked for'),s('address','The address that complained'),time('created_at','When')]},
   examples:[{args:{domain:'mg.example.com'},finds:'Who marked this domain\'s mail as spam.'}]},
 },
 check:{operation:'domains',args:{},expect:{minRows:0,fields:['id','name']}},
};
