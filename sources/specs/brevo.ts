import type {SourceSpec,FieldSpec} from '../spec';
// Brevo (once Sendinblue), studied 2026-12-22 from the documentation only (developers.brevo.com): there was no
// account to ask, so the live check has never run. A per-user source: its owner connects it with their own API key.
const at=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string):FieldSpec=>({name,means,type:'number'});
export const brevoSpec:SourceSpec={
 id:'brevo',name:'Brevo',publisher:'Sendinblue SAS (Brevo)',firstHand:true,
 homepage:'https://www.brevo.com',docs:'https://developers.brevo.com/docs/getting-started',base:'https://api.brevo.com/v3',
 terms:{licence:'The account\'s own records, under the Brevo Terms of Use',use:'One\'s own mailings and their numbers: seen by the user who connected the account alone. Read-only: nothing is sent or changed.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'BREVO_API_KEY',perUser:true,paceMs:2000,
  rateLimit:'100 requests an hour on most plans (200 on Professional, 600 on Enterprise) for the campaigns endpoint; over it HTTP 429, with x-sib-ratelimit-reset saying how long to wait.',
  notes:'The secret of a connection is an API key of the account, sent in the header api-key. Numbers come for the events of the last six months alone. Not documented, so assumed: what an unknown key is answered with (401), how many campaigns a page may hold at most (50, the default, are asked for), and which numbers are filled for the whole mailing — where they are empty, those of each list it went to are added up. Contacts are not read: at 100 requests an hour a large list would not be finished.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The classic email campaigns of one Brevo account; automated (trigger) mailings are not among them.',
 operations:{
  campaigns:{means:'Email campaigns, the newest first: name, subject, status, when it went out, and — for those of the last six months — how many were sent and delivered, how many people opened and clicked, and the bounces, unsubscriptions and complaints.',
   params:{status:{type:'string',means:'Only campaigns in this status: sent (the default), draft, queued, suspended, archive or inProcess.',example:'sent'},from:{type:'string',means:'Only campaigns sent on or after this day (said together with to; two years at most).',example:'2026-07-01'},to:{type:'string',means:'Only campaigns sent on or before this day.',example:'2026-12-31'},count:{type:'integer',means:'How many (default 200, up to 5,000). Each 50 are one request.'}},
   returns:{shape:'records',paging:'50 a request (limit), by offset; a short page is the last',fields:[{name:'id',means:'The campaign\'s id',type:'id'},s('name','What its makers call it'),s('subject','The subject line (the first of two in an A/B test)'),s('status','draft, sent, archive, queued, suspended, in_process …'),s('tag','Its tag'),s('sender','The address it is sent from'),s('audience','The lists it went to, by their ids'),{name:'ab_test',means:'Whether it is an A/B test (true or false)'},at('sent_at','When it went out'),at('scheduled_at','When it is to go out'),at('created_at','When it was made'),at('modified_at','When it last changed'),n('recipients','How many were sent'),n('delivered','How many arrived'),n('unique_opens','How many people opened it'),n('opens','How many times it was opened'),n('unique_clicks','How many people clicked'),n('clicks','How many different links were clicked, by person'),n('bounces','Soft and hard bounces together'),n('unsubscribes','How many unsubscribed'),n('complaints','How many marked it as spam'),{name:'open_rate',means:'People who opened it, as a share of what was delivered',type:'number',unit:'share (0 to 1)'},{name:'click_rate',means:'People who clicked, as a share of what was delivered',type:'number',unit:'share (0 to 1)'}]},
   examples:[{args:{},finds:'The 200 latest sent campaigns.'},{args:{from:'2026-07-01',to:'2026-12-31'},finds:'Campaigns sent in the second half of 2026.'}],
   pitfalls:['A campaign older than six months has no numbers: empty is not zero.','Opens are swollen by mail programs that fetch images on their own (Apple Mail): compare clicks rather than opens.']},
 },
 check:{operation:'campaigns',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
