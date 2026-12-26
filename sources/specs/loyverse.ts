import type {SourceSpec,FieldSpec} from '../spec';
// Loyverse, studied 2026-12-25 from its API reference (developer.loyverse.com/docs, read as the OpenAPI file the
// page loads: authorization, pagination, rate limits, dates, errors, and the receipts, items, customers and stores
// endpoints with their schemas). There was no account to ask, so the live check has never run. A per-user source: a
// shop connects its own Loyverse with a personal access token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const m=(name:string,means:string):FieldSpec=>n(name,means,'the account\'s currency');
const SINCE={type:'string' as const,means:'Only those made after this day or moment (UTC).',example:'2026-12-01'},UNTIL={type:'string' as const,means:'Only those made before this day or moment (UTC).',example:'2026-12-31'},UPDATED={type:'string' as const,means:'Only those changed after this day or moment (UTC).',example:'2026-12-01T08:00:00Z'};
const COUNT={type:'integer' as const,means:'How many (default 1,000, up to 100,000). Each 250 are one request, and an account is allowed one a second.'};
const PAGING='250 a request (limit); the next by the cursor of the answer, while it carries one';
export const loyverseSpec:SourceSpec={
 id:'loyverse',name:'Loyverse',publisher:'Loyverse',firstHand:true,
 homepage:'https://loyverse.com',docs:'https://developer.loyverse.com/docs/',base:'https://api.loyverse.com/v1.0',
 terms:{licence:'The shop\'s own sales records, under the Loyverse terms and its API terms of use',use:'The receipts, items, customers and stores are the account\'s own, seen here by the user who connected alone. Customers are people with their contact details and what they spent: personal data the shop answers for. Loyverse names an "API Terms of Use" beside its terms; its text could not be read, so what it says of keeping copies is not known here. Read-only: only GET requests are made; no receipt is made or refunded and nothing is changed. A personal access token has no scope: Loyverse says it "gives unlimited access to the targeted account", so it is kept as a secret and used here only to read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'LOYVERSE_ACCESS_TOKEN',perUser:true,paceMs:1000,
  rateLimit:'300 requests in 300 seconds for an account. Over the limit is HTTP 429. Requests are spaced 1 second apart.',
  notes:'The secret of a connection is a personal access token (Loyverse back office > Integrations > Access tokens), sent as "Authorization: Bearer <token>". An account whose subscription has lapsed is answered HTTP 402. All dates are UTC. Amounts carry no currency: they are in the account\'s own. Not written in the reference: the order in which a receipt\'s amounts add up (total_money is taken as what was paid), whether stores come in pages (the list is read whole), and the API terms of use.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The receipts, items, customers and stores of one Loyverse account. Stock levels, categories, employees, shifts, discounts, taxes and suppliers are not read; of an item only its first variant\'s price and cost.',
 operations:{
  receipts:{means:'Receipts, the newest first: number, whether a sale or a refund (and of which receipt), the date of the sale, total, tax, discount, tip and surcharge, how many lines and items, how it was paid, the store, employee, customer and device, and loyalty points.',
   params:{store:{type:'string',means:'Only receipts of this store, by its id (stores lists them).',example:'42dc2cec-6f40-11ea-bde9-1269e7c5a22d'},since:SINCE,until:UNTIL,updated_since:UPDATED,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('receipt_number','The receipt\'s number: 2-1008'),s('receipt_type','SALE or REFUND'),id('refund_for','The receipt a refund gives back'),s('order','The order it came from'),s('source','What made it: the point of sale, or an application\'s name'),s('note','The note on it'),time('receipt_date','When the sale took place'),m('total_money','What was paid in all'),m('total_tax','Tax in it'),m('total_discount','Discount given'),m('tip','Tip'),m('surcharge','Surcharge'),
    n('lines','How many lines it has'),n('items','How many items in all: the quantities added up'),s('payments','How it was paid, by the names of the payment types, comma-separated'),s('dining_option','Dine in, takeaway …'),id('store_id','The store'),id('employee_id','The employee who made the sale'),id('customer_id','The customer, where one was named'),id('pos_device_id','The device it was rung up on'),
    n('points_earned','Loyalty points earned'),n('points_deducted','Points spent'),n('points_balance','The customer\'s points after it'),time('created_at','When the receipt was recorded'),time('updated_at','When it last changed'),time('cancelled_at','When it was cancelled')]},
   examples:[{args:{since:'2026-12-01',until:'2026-12-08'},finds:'A week of receipts.'},{args:{store:'42dc2cec-6f40-11ea-bde9-1269e7c5a22d',count:5000},finds:'5,000 receipts of one store, in twenty requests.'}],
   pitfalls:['A refund is a receipt of its own, with receipt_type REFUND and positive amounts: take refunds from sales before calling the sum revenue.','A cancelled receipt stays in the list with cancelled_at set.','since and until go by when the receipt was recorded (created_at), which is not always when the sale took place (receipt_date): a sale made offline is recorded later.','Amounts are in the account\'s currency; none is named.']},
  items:{means:'The items sold, the newest first: name, category, whether stock is tracked, sold by weight or made of other items, how many variants, and the first variant\'s SKU, barcode, price and cost.',params:{since:SINCE,until:UNTIL,updated_since:UPDATED,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The item\'s id'),s('name','Its name'),s('handle','Its handle'),s('reference_id','The shop\'s own reference for it'),id('category_id','Its category'),b('track_stock','Whether stock is tracked'),b('sold_by_weight','Whether sold by weight or measure'),b('is_composite','Whether made of other items'),n('variants','How many variants it has'),s('sku','The first variant\'s SKU'),s('barcode','Its barcode'),
    m('price','The first variant\'s price; none where the price is set at the sale'),s('pricing_type','FIXED, or VARIABLE where the price is set at the sale'),m('cost','The first variant\'s cost'),time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'The 1,000 newest items.'}],pitfalls:['An item with several variants shows the first one\'s price and cost only.','A store may set its own price for a variant: the price here is the default one.','Deleted items are not among the rows.']},
  customers:{means:'Customers, the newest first: name, contact, place, the shop\'s own code and note, first and last visit, how many visits, how much spent, and the points balance.',params:{since:SINCE,until:UNTIL,updated_since:UPDATED,count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The customer\'s id'),s('name','Their name'),s('email','Their email'),s('phone_number','Their phone'),s('city','City'),s('region','Province or state'),s('postal_code','Postal code'),s('country_code','Country (two letters)'),s('customer_code','The shop\'s own code for them'),s('note','The note about them'),
    time('first_visit','Their first visit'),time('last_visit','Their latest visit'),n('total_visits','How many visits'),m('total_spent','How much they have spent'),n('total_points','Their loyalty points now'),time('created_at','When the record was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'The 1,000 newest customers.'}],pitfalls:['These are people: keep the rows to what the shop may do with its customers\' details.']},
  stores:{means:'The stores of the account: name, address, phone and description.',params:{},
   returns:{shape:'records',fields:[id('id','The store\'s id: what receipts takes as store'),s('name','Its name'),s('address','Its street address'),s('city','City'),s('state','State or province'),s('postal_code','Postal code'),s('country','Country (two letters)'),s('phone_number','Phone'),s('description','What is written of it'),time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{},finds:'Every store of the account.'}]},
 },
 check:{operation:'stores',args:{},expect:{minRows:0,fields:['id','name']}},
};
