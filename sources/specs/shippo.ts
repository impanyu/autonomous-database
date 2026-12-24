import type {SourceSpec,FieldSpec} from '../spec';
// Shippo, studied 2026-12-23 from its documentation (docs.goshippo.com: authentication, the API reference overview,
// rate limits, API versions, and the reference pages List all shipping labels and List all orders). There was no
// account to ask, so the live check has never run. A per-user source: a seller connects their own Shippo with an API token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const COUNT={type:'integer' as const,means:'How many (default 500, up to 50,000). Each 100 are one request, and lists are allowed 50 requests a minute.'};
export const shippoSpec:SourceSpec={
 id:'shippo',name:'Shippo',publisher:'Shippo (Popout, Inc.)',firstHand:true,
 homepage:'https://goshippo.com',docs:'https://docs.goshippo.com/api-reference/overview',base:'https://api.goshippo.com',
 terms:{licence:'The seller\'s own account data, under the Shippo terms of use',use:'The labels and orders are the account\'s own, seen here by the user who connected alone. Orders name the people parcels go to: the seller answers for how that is used. Read-only: only GET requests are made; no label is bought, refunded or changed. The address of a label\'s file is not read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'SHIPPO_API_TOKEN',perUser:true,paceMs:1300,
  rateLimit:'A list (GET of many) is allowed 50 requests a minute with a live token and 10 with a test one; one object by id, 4,000 and 400. Over the limit is HTTP 429. Requests are spaced 1.3 seconds apart, the pace of a live token\'s lists.',
  notes:'The secret of a connection is an API token of the account (Settings > API), sent as "Authorization: ShippoToken <token>". A live token reads what was really bought; a test token reads test data only, at a fifth of the pace. No Shippo-API-Version is sent: the account\'s own version answers, and the fields read are those of version 2018-02-08, the one the reference describes. Amounts come as text in whole units and are given as numbers.'},
 updates:'Live: each request reads the account as it is at that moment. Where a parcel stands is as the carrier last told Shippo.',
 coverage:'The shipping labels bought with one Shippo account and the orders held in it. Shipments, rates not bought, refunds and manifests are not read.',
 operations:{
  labels:{means:'Shipping labels bought (Shippo calls them transactions), as Shippo orders them: whether the purchase succeeded, the carrier and service, what it cost, the tracking number, where the parcel stands and when it is expected.',
   params:{status:{type:'string',means:'Only labels whose purchase is in this status.',values:['WAITING','QUEUED','SUCCESS','ERROR','REFUNDED','REFUNDPENDING','REFUNDREJECTED']},tracking_status:{type:'string',means:'Only labels whose parcel stands here.',values:['UNKNOWN','PRE_TRANSIT','TRANSIT','DELIVERED','RETURNED','FAILURE']},
    since:{type:'string',means:'Only labels made at or after this day or moment (UTC).',example:'2026-11-01'},until:{type:'string',means:'Only labels made before this day or moment (UTC).',example:'2026-12-01'},count:COUNT},
   returns:{shape:'records',paging:'100 a request (results), page by page from 1 while next is given',fields:[id('id','The label\'s id (the transaction\'s object_id)'),s('status','WAITING, QUEUED, SUCCESS, ERROR, REFUNDED, REFUNDPENDING or REFUNDREJECTED'),s('state','Whether the object is VALID or INVALID'),s('carrier','The carrier: USPS, UPS …'),s('service','The service bought: Priority Mail …'),
    n('amount','What the label cost'),s('currency','The currency of the amount (ISO 4217)'),id('rate_id','The rate it was bought at'),id('parcel_id','The parcel it is for'),s('tracking_number','The carrier\'s tracking number'),s('tracking_status','UNKNOWN, PRE_TRANSIT, TRANSIT, DELIVERED, RETURNED or FAILURE'),{name:'tracking_url',means:'The carrier\'s page for the parcel',type:'url'},
    time('eta','When the carrier expects to deliver'),{name:'test',means:'Whether it was made with a test token (true or false)'},time('created_at','When the label was made'),time('updated_at','When it last changed')]},
   examples:[{args:{since:'2026-12-01',status:'SUCCESS'},finds:'Labels really bought since the first of December, with what each cost.'},{args:{tracking_status:'TRANSIT'},finds:'Parcels on their way.'}],
   pitfalls:['carrier, service, amount and currency are there only where Shippo gives the rate in full; where it gives the rate\'s id alone they are empty.','Labels whose purchase failed (ERROR) cost nothing: sum SUCCESS only, and take off REFUNDED.','A month of labels at 100 a request and 50 requests a minute is slow for a large seller: narrow with since and until.']},
  orders:{means:'Orders to ship, as Shippo orders them: the shop\'s order number, status, where it came from, when it was placed, what the buyer paid in all, in tax and for shipping, its weight, and where it goes.',
   params:{status:{type:'string',means:'Only orders in this status.',values:['UNKNOWN','AWAITPAY','PAID','REFUNDED','CANCELLED','PARTIALLY_FULFILLED','SHIPPED']},since:{type:'string',means:'Only orders placed after this day or moment (UTC).',example:'2026-11-01'},until:{type:'string',means:'Only orders placed before this day or moment (UTC).',example:'2026-12-01'},count:COUNT},
   returns:{shape:'records',paging:'100 a request (results), page by page from 1 while next is given',fields:[id('id','The order\'s id in Shippo'),s('order_number','The shop\'s own number for it; need not be unique'),s('status','UNKNOWN, AWAITPAY, PAID, REFUNDED, CANCELLED, PARTIALLY_FULFILLED or SHIPPED'),s('shop_app','Where it came from: Shopify, WooCommerce, Amazon, Shippo …'),time('placed_at','When the buyer placed it'),
    s('currency','The currency of total_price and total_tax'),n('total_price','What the buyer paid in all'),n('subtotal_price','Before tax and shipping'),n('total_tax','The tax paid'),n('shipping_cost','What the buyer paid for shipping — not what the label cost'),s('shipping_cost_currency','The currency of shipping_cost'),s('shipping_method','The shipping the buyer chose'),
    n('weight','Its total weight'),s('weight_unit','The unit of the weight: g, kg, lb or oz'),s('to_name','Who it goes to'),s('to_city','The city it goes to'),s('to_state','The state or province'),s('to_zip','The postal code'),s('to_country','The country (two letters)'),n('items','How many lines the order has'),n('labels','How many labels were bought for it')]},
   examples:[{args:{status:'PAID'},finds:'Orders paid and waiting to be shipped.'},{args:{since:'2026-12-01'},finds:'Orders placed since the first of December.'}],
   pitfalls:['since and until go by when the buyer placed the order, not when it reached Shippo.','shipping_cost is what the buyer paid; what the seller paid the carrier is the amount of the label.']},
 },
 check:{operation:'orders',args:{count:1},expect:{minRows:0,fields:['id','status']}},
};
