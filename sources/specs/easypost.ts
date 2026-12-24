import type {SourceSpec,FieldSpec} from '../spec';
// EasyPost, studied 2026-12-23 from its documentation (docs.easypost.com: authentication, pagination, the rate
// limiting guide, errors, and the pages of shipments, rates, parcels, fees and trackers) and its agreement and API
// addendum at legal.easypost.com. There was no account to ask, so the live check has never run. A per-user source:
// a shipper connects their own EasyPost with an API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const SINCE={type:'string' as const,means:'Only those made after this day or moment (UTC). Left out: a month before until, or the last month.',example:'2026-11-23'},UNTIL={type:'string' as const,means:'Only those made before this day or moment (UTC). Left out: a month after since, or now.',example:'2026-12-23'};
const COUNT={type:'integer' as const,means:'How many (default 500, up to 50,000). Each 100 are one request.'};
const PAGING='100 a request (page_size), the newest first; the next by before_id — the id of the last one received — while has_more is true';
const STATUS='unknown, pre_transit, in_transit, out_for_delivery, delivered, available_for_pickup, return_to_sender, failure, cancelled or error';
export const easypostSpec:SourceSpec={
 id:'easypost',name:'EasyPost',publisher:'EasyPost',firstHand:true,
 homepage:'https://www.easypost.com',docs:'https://docs.easypost.com',base:'https://api.easypost.com/v2',
 terms:{licence:'The shipper\'s own account data, under the EasyPost customer agreement and API addendum',use:'The shipments and trackers are the account\'s own, seen here by the user who connected alone. They name the people parcels go to: the shipper answers for how that is used. EasyPost\'s agreement forbids letting third parties use its service or reselling it; each carrier\'s own terms apply to what it reports. Read-only: only GET requests are made; no postage is bought or refunded and no tracker made. The address of a label\'s file is not read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'EASYPOST_API_KEY',perUser:true,paceMs:250,
  rateLimit:'Five requests a second across the list endpoints; buying and rating are limited by load. Over the limit is HTTP 429. Requests are spaced 0.25 seconds apart.',
  notes:'The secret of a connection is an API key of the account (the dashboard\'s API Keys page), sent as the name of HTTP Basic with no password. A production key reads what was really shipped; a test key reads test data only (mode tells which). Left to itself a list covers the last month only: since and until widen it — the documentation does not say whether a span longer than a month is given when both are named, so long spans are best asked month by month. Rates and fees come as text and are given as numbers; a weight is in ounces. Not read: the carriers\' own terms, and the agreement from end to end (a search of it found nothing on keeping copies of one\'s own data).'},
 updates:'Live: each request reads the account as it is at that moment. Where a parcel stands is as the carrier last told EasyPost.',
 coverage:'The shipments and the trackers of one EasyPost account. Rates not chosen, each scan of a tracker, refunds, insurance, batches and customs forms are not read.',
 operations:{
  shipments:{means:'Shipments, the newest first — those whose postage was bought, unless said otherwise: carrier and service, what the postage and the fees cost, the tracking code and where the parcel stands, whether a return or refunded, weight, and where it goes from and to.',
   params:{since:SINCE,until:UNTIL,purchased:{type:'boolean',means:'false: shipments not bought too (rated only). Left out: bought ones only.'},count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The shipment\'s id (shp_…)'),s('mode','test or production'),s('status','Where the parcel stands: '+STATUS),s('tracking_code','The carrier\'s tracking code'),s('reference','The shipper\'s own reference; need not be unique'),s('carrier','The carrier of the rate bought: USPS, UPS …'),s('service','The service bought: Priority …'),
    n('rate','What the postage cost'),s('currency','The currency of the rate (ISO 4217)'),n('delivery_days','Days the carrier gives for delivery'),n('fees','The fees charged on it, all kinds together — postage among them','USD'),n('insurance','The insured amount, where insured'),b('is_return','Whether a return'),s('refund_status','submitted, refunded or rejected, where a refund was asked'),n('weight_oz','The parcel\'s weight','ounces'),n('usps_zone','The USPS zone, for USPS'),
    s('from_city','The city it goes from'),s('from_state','The state or province'),s('from_country','The country (two letters)'),s('to_name','Who it goes to'),s('to_city','The city it goes to'),s('to_state','The state or province'),s('to_zip','The postal code'),s('to_country','The country (two letters)'),{name:'tracking_url',means:'EasyPost\'s public tracking page for it',type:'url'},time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'Shipments bought in the last month.'},{args:{since:'2026-11-01',until:'2026-12-01'},finds:'Shipments bought in November, with what each cost.'}],
   pitfalls:['Left to itself the list is of the last month only.','fees holds the postage too (a fee of the kind PostageFee) beside EasyPost\'s own: do not add it to rate.','Take off what refund_status says was refunded before summing what was spent.','With a test key every row is test data: no postage was bought.']},
  trackers:{means:'Trackers, the newest first: the tracking code, carrier and service, where the parcel stands and in what detail, who signed, when delivery is expected, from where to where, and how many scans it has.',
   params:{since:SINCE,until:UNTIL,carrier:{type:'string',means:'Only trackers of this carrier, as EasyPost names it.',example:'USPS'},count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The tracker\'s id (trk_…)'),s('mode','test or production'),s('tracking_code','The carrier\'s tracking code; carriers use codes again in time'),s('status',STATUS),s('status_detail','More closely: arrived_at_facility, out_for_delivery, delayed, weather_delay …'),s('carrier','The carrier'),s('service','The carrier\'s service'),s('signed_by','Who signed for it'),
    n('weight_oz','The weight as the carrier measured it','ounces'),time('est_delivery_date','When delivery is expected'),id('shipment_id','The shipment it belongs to, where bought through EasyPost'),s('origin','Where it set out from, as the carrier writes it'),s('destination','Where it goes, as the carrier writes it'),n('scans','How many scans (tracking details) it has'),{name:'url',means:'EasyPost\'s public tracking page for it',type:'url'},
    time('created_at','When the tracker was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'Trackers of the last month, with where each parcel stands.'},{args:{carrier:'USPS'},finds:'USPS parcels of the last month.'}],
   pitfalls:['shipment_id is empty where a tracker does not belong to a shipment of the account.','Left to itself the list is of the last month only.']},
 },
 check:{operation:'trackers',args:{count:1},expect:{minRows:0,fields:['id','status']}},
};
