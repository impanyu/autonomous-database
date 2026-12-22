import type {SourceSpec,FieldSpec} from '../spec';
// PayPal, studied 2026-12-21 from the documentation only (developer.paypal.com/api/rest/authentication,
// /docs/api/transaction-search/v1 and its search-get page, /docs/integration/direct/transaction-search/
// transaction-event-codes): there was no account to ask, so the live check has never run. A per-user source: each
// user connects their own business account with the client id and secret of a REST app they made there.
const money=(name:string,means:string):FieldSpec=>({name,means,unit:'major units of `currency`',type:'number'});
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
export const paypalSpec:SourceSpec={
 id:'paypal',name:'PayPal',publisher:'PayPal Holdings, Inc.',firstHand:true,
 homepage:'https://www.paypal.com',docs:'https://developer.paypal.com/docs/api/transaction-search/v1/',base:'https://api-m.paypal.com',
 terms:{licence:'The user\'s own account data, under the PayPal Developer Agreement and User Agreement',use:'The data belongs to the account holder who connected it and is read with credentials of an app they made for this; it is theirs alone to see. Transactions hold personal data of the people who paid (names, emails): the account holder is its controller. Read-only: nothing here pays, refunds or moves money.'},
 access:{auth:'key',keyEnv:'PAYPAL_API_KEY',perUser:true,
  rateLimit:'PayPal does not publish a number: an app asked too fast is answered HTTP 429 (RATE_LIMIT_REACHED).',
  notes:'The key of a connection is "<client id>:<client secret>" of a REST app made at developer.paypal.com (Apps & Credentials, Live), with the feature "Transaction search" ticked. The two are exchanged at each run for an access token good for some hours (client credentials), which is sent as "Authorization: Bearer <token>". No settings. Only the live account is asked (api-m.paypal.com), not the sandbox. The secret can do everything the app\'s features allow: an app made for this with Transaction search alone can only read.'},
 updates:'A movement shows in the list up to three hours after it happened.',
 coverage:'One PayPal business account: every movement of its balance over the last three years — payments received and sent, refunds, fees, withdrawals, currency conversions.',
 operations:{
  transactions:{means:'Movements of the account, the latest month first: payments received and sent, refunds, fees, withdrawals, each with its amount, fee, state and the other party.',
   params:{from:{type:'string',means:'From this day or moment (UTC): 2026-01-01 or 2026-01-01T12:00:00Z. Default: `days` before `to`.',example:'2026-11-01'},to:{type:'string',means:'To this day or moment (UTC); a day covers the whole day. Default: now.',example:'2026-11-30'},
    days:{type:'integer',means:'Without from: how many days back from `to` (default 31, up to 1,095). Each 30 days is at least one request.'},received:{type:'boolean',means:'true: only payments received — money in, of the payment kinds (event codes T00…) — leaving out fees, withdrawals, refunds and transfers.'},
    status:{type:'string',means:'Only movements in this state.',values:['succeeded','pending','denied','reversed']},count:{type:'integer',means:'How many (default 500, up to 50,000).'}},
   returns:{shape:'records',paging:'30 days in one question (PayPal allows 31), the latest first; within it 500 a request (page_size), page=1, 2, … up to total_pages',limits:'the last three years only',fields:[{name:'id',means:'Transaction id (17 to 19 characters). Not always one of a kind: the two sides of one event may share it',type:'id'},time('made_at','When it was started'),time('updated_at','Last change'),
    {name:'event_code',means:'PayPal\'s code for the kind of movement: T00… payments (T0006 Express Checkout, T0002 subscription), T01… fees, T02… currency transfers, T03 and above deposits, withdrawals, refunds, reversals and holds',type:'string'},money('amount','The amount: money in is positive, money out negative'),money('fee','PayPal\'s fee on it, as PayPal signs it (usually negative)'),
    {name:'currency',means:'ISO 4217 code',type:'string'},{name:'status',means:'succeeded, pending, denied or reversed',type:'string'},{name:'subject',means:'What it was for, as the payer or the shop wrote it',type:'string'},{name:'note',means:'The payer\'s note',type:'string'},{name:'invoice_id',means:'The shop\'s invoice number, when it sent one',type:'string'},
    {name:'custom_field',means:'The shop\'s own value passed along with the payment',type:'string'},{name:'reference_id',means:'The transaction this one refers to (a refund\'s payment)',type:'id'},{name:'payer_id',means:'PayPal account id of the other party',type:'id'},{name:'payer_email',means:'Their email',type:'string'},{name:'payer_name',means:'Their name',type:'string'},
    {name:'country',means:'Their country (ISO alpha-2)',type:'string'},{name:'paid_by',means:'How it was funded, where PayPal says (PAYPAL, CREDITCARD …)',type:'string'},money('balance','The account\'s balance after it; empty when the list was filtered')]},
   examples:[{args:{from:'2026-11-01',to:'2026-11-30',count:10000},finds:'Every movement of November 2026.'},{args:{received:true,days:90},finds:'Payments received over the last 90 days.'},{args:{status:'pending'},finds:'Movements of the last 31 days still pending.'}],
   pitfalls:['The list is the account\'s ledger, not a list of sales: a sale, its fee, a refund and a withdrawal to the bank are separate rows unless received is true.','A fee is on the payment\'s row (fee) and not a row of its own for ordinary payments; net is amount plus fee.','An account that holds several currencies has movements in each: never sum amount without grouping by currency.','The newest three hours may be missing.','Rows come month by month, the latest first, and within a month in PayPal\'s order: sort by made_at before reading them as a series.']},
 },
 check:{operation:'transactions',args:{days:31,count:1},expect:{minRows:1,fields:['id','made_at']}},
};
