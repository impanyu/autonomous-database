import type {ClassPack} from '../platform/application';
// Ready-made classes people fill in by hand, for selling, serving and trading: the calls made, the samples and
// returns asked for, what suppliers offer and what came in at the door, the people who hold a card or wait their
// turn, what is lent, mended, owed and counted in the till. Each takes entries from members (@entries members) and
// names the pages of the page library that suit it (pagelib.ts); every one is checked by classes/tests/_entries_trade.mjs.
export const TRADE_ENTRIES:ClassPack[]=[
 {id:'sales_call',title:'Sales calls',also:'sales calls phone calls call log cold calls telesales outreach call sheet dialling 销售电话 电话记录 电销 电话销售 外呼 通话记录 陌拜 打电话',means:'Calls made to sell: who was rung, the day, what came of it, what the sale would be worth and when to ring again.',
  pages:[{id:'entry',params:{fields:['contact','company','phone','called_on','outcome','value','caller','notes','follow_up_on']}},{id:'board',params:{by:'outcome'}},{id:'upcoming',params:{date:'follow_up_on'}},{id:'timeline',params:{date:'called_on'}},{id:'sheet',params:{fields:['contact','company','called_on','outcome','caller','follow_up_on']}}],
  definition:`class sales_call {
  @layer data
  @entries members
  @means "One call made to someone who may buy."
  contact: text, required, searchable "Who was rung"
  company: text, indexed "Where they work"
  phone: text "The number rung"
  called_on: date "The day of the call"
  outcome: text, indexed "no answer, ring back, interested, offer asked for, sold or not interested"
  caller: text, indexed "Who made the call"
  minutes: number "How long the call took, in minutes"
  value: number "What the sale talked of would be worth"
  notes: text, searchable "What was said"
  follow_up_on: date "The day to ring again"
}`},
 {id:'sample_request',title:'Sample requests',also:'samples sample requests swatches trial pieces send a sample tester specimen 样品申请 寄样 索样 打样 样品 试用装 样品寄送 小样',means:'Samples customers asked for: what, for whom, how many, by when, where to send them and whether they went.',
  pages:[{id:'entry',params:{fields:['title','customer','quantity','needed_by','address','notes']}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'needed_by'}},{id:'workload',params:{opened:'requested_on',closed:'sent_on'}},{id:'sheet',params:{fields:['title','customer','quantity','status','needed_by','sent_on']}}],
  definition:`class sample_request {
  @layer data
  @entries members
  @means "One sample a customer asked to be sent."
  title: text, required, searchable "What is asked for, in a line"
  customer: text, indexed, searchable "Who asks"
  status: text, indexed "asked, sent, received, ordered after or dropped"
  quantity: number "How many pieces"
  requested_on: date "The day it was asked"
  needed_by: date "The day it has to be there"
  sent_on: date "The day it was sent (empty until then)"
  address: text "Where it is sent"
  handled_by: text, indexed "Who sees to it"
  notes: text, searchable "Colours, sizes, what they said of it afterwards"
}`},
 {id:'return_request',title:'Returns',also:'returns refunds send back exchange rma returned goods money back 退货 退款 退换货 退货申请 换货 售后退货 退单 七天无理由',means:'Goods customers want to send back: what, why, how much is to be paid back, where it stands, and a photo.',
  pages:[{id:'entry',params:{fields:['title','customer','order_no','reason','amount','details','photo']}},{id:'attach',params:{file:'photo',fields:['photo','title','customer','reason']}},{id:'board',params:{by:'status'}},{id:'workload',params:{opened:'requested_on',closed:'resolved_on'}},{id:'cross',params:{down:'reason',across:'status'}}],
  definition:`class return_request {
  @layer data
  @entries members
  @means "One thing a customer asks to send back."
  title: text, required, searchable "What is sent back, in a line"
  customer: text, searchable "Who sends it back"
  order_no: text "The number of the order it was bought with"
  status: text, indexed "asked, agreed, received, refunded, exchanged or refused"
  reason: text, indexed "faulty, wrong item, not as described, damaged on the way or changed mind"
  amount: number "What is to be paid back"
  requested_on: date "The day it was asked"
  resolved_on: date "The day it was settled (empty while open)"
  photo: text "A photo of what is sent back: a file kept here"
  details: text, searchable "What is wrong with it, in their words"
}`},
 {id:'warranty_claim',title:'Warranty claims',also:'warranty claims guarantee faulty product repair or replace after-sales rma 保修 保修申请 质保 三包 售后维修 保修单 换新 保修记录',means:'Claims made under a guarantee: which product, when it was bought, what is wrong, what was decided and what it cost.',
  pages:[{id:'entry',params:{fields:['title','customer','product','serial','bought_on','details','photo']}},{id:'attach',params:{file:'photo',fields:['photo','title','product','serial']}},{id:'board',params:{by:'status'}},{id:'workload',params:{opened:'claimed_on',closed:'closed_on'}},{id:'money',params:{date:'claimed_on',amount:'cost'}}],
  definition:`class warranty_claim {
  @layer data
  @entries members
  @means "One claim a customer makes under a guarantee."
  title: text, required, searchable "What is claimed, in a line"
  customer: text, searchable "Who claims"
  product: text, indexed "The product it is about"
  serial: text "Its serial number"
  status: text, indexed "new, checked, accepted, repaired, replaced or refused"
  bought_on: date "The day it was bought"
  claimed_on: date "The day the claim came"
  closed_on: date "The day it was settled (empty while open)"
  cost: number "What settling it cost"
  photo: text "A photo of the fault or the receipt: a file kept here"
  details: text, searchable "What is wrong, in full"
}`},
 {id:'price_list_item',title:'Price list',also:'price list prices rates tariff rate card price sheet catalogue services fees 价目表 价格表 报价表 收费标准 价格清单 服务价格 定价 价目',means:'What is sold and for how much: each line of a price list, its unit, from when to when the price holds, and whether it is on offer.',
  pages:[{id:'entry',params:{fields:['name','code','category','price','unit','currency','valid_from','valid_until','description']}},{id:'sheet',params:{fields:['name','code','category','price','unit','on_offer']}},{id:'board',params:{by:'category'}},{id:'checklist',params:{done:'on_offer'}},{id:'upcoming',params:{date:'valid_until'}}],
  definition:`class price_list_item {
  @layer data
  @entries members
  @means "One line of a price list: a thing or a service, and what it sells for."
  name: text, required, searchable "What is sold"
  code: text, indexed "Its code on the list"
  category: text, indexed "The part of the list it is in"
  price: number "What one sells for"
  unit: text "What the price is for: each, an hour, a kilo, a month"
  currency: text "The currency, as a three-letter code"
  valid_from: date "The first day the price holds"
  valid_until: date "The last day the price holds"
  on_offer: flag, indexed "Whether it is on offer now"
  description: text, searchable "What is in it, and what is not"
}`},
 {id:'supplier_quote',title:'Supplier quotes',also:'supplier quotes vendor quotes bids price comparison rfq quotations received tender offers 供应商报价 询价 比价 询价单 报价比较 采购报价 招标 供方报价',means:'Prices suppliers offered: for what, from whom, how much, how long delivery takes, until when it holds, and the quote as a file.',
  pages:[{id:'entry',params:{fields:['title','supplier','amount','currency','lead_days','received_on','valid_until','notes']}},{id:'attach',params:{file:'file',fields:['file','title','supplier','amount','valid_until']}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'valid_until'}},{id:'sheet',params:{fields:['title','supplier','amount','lead_days','valid_until','status']}}],
  definition:`class supplier_quote {
  @layer data
  @entries members
  @means "One price one supplier offered for one thing asked."
  title: text, required, searchable "What a price was asked for, in a line"
  supplier: text, indexed, searchable "Who offered it"
  status: text, indexed "asked, received, accepted, refused or expired"
  amount: number "The price they offered"
  currency: text "The currency, as a three-letter code"
  lead_days: number "How many days they need to deliver"
  received_on: date "The day the quote came"
  valid_until: date "The last day the price holds"
  file: text "The quote itself: a file kept here"
  notes: text, searchable "Terms, and how it compares"
}`},
 {id:'goods_receipt',title:'Goods received',also:'goods received receiving goods in delivery check grn inbound receipt note dock 收货 收货单 到货 验收 签收 入库验收 来货 收货记录',means:'What came in at the door: from whom, the day, how many parcels, in what state, who took it in, and their signature.',
  pages:[{id:'entry',params:{fields:['title','supplier','order_no','received_on','parcels','condition','received_by','notes']}},{id:'draw',params:{file:'signature',fields:['signature','title','supplier','received_on']}},{id:'checklist',params:{done:'checked'}},{id:'timeline',params:{date:'received_on'}},{id:'board',params:{by:'condition'}}],
  definition:`class goods_receipt {
  @layer data
  @entries members
  @means "One lot of goods taken in at the door."
  title: text, required, searchable "What came, in a line"
  supplier: text, indexed, searchable "Who it came from"
  order_no: text "The number of the order it answers"
  received_on: date, required "The day it came"
  parcels: number "How many parcels or pallets"
  condition: text, indexed "complete, short, damaged or wrong"
  received_by: text, indexed "Who took it in"
  checked: flag, indexed "Whether it was counted against the order"
  signature: text "The signature of who took it in: drawn here"
  notes: text, searchable "What was short or damaged"
}`},
 {id:'loyalty_member',title:'Loyalty members',also:'loyalty members membership card points club regulars rewards vip stamp card 会员 会员卡 积分 会员管理 老顾客 熟客 储值会员 会员登记',means:'Customers who hold a card: who they are, how to reach them, their tier and points, when they joined and last came.',
  pages:[{id:'entry',params:{fields:['name','phone','email','card_no','tier','birthday','notes']}},{id:'directory'},{id:'tally',params:{count:'points'}},{id:'upcoming',params:{date:'birthday'}},{id:'sheet',params:{fields:['name','phone','card_no','tier','points','last_visit_on']}}],
  definition:`class loyalty_member {
  @layer data
  @entries members
  @means "One customer who holds a loyalty card."
  name: text, required, searchable "Their name"
  phone: text "Their phone number"
  email: text "Their email address"
  card_no: text, indexed "The number on their card"
  tier: text, indexed "basic, silver, gold or VIP"
  points: number "The points they hold now"
  joined_on: date "The day they joined"
  last_visit_on: date "The day they last came"
  birthday: date "Their birthday"
  notes: text, searchable "What they like, and what to remember"
}`},
 {id:'gift_card',title:'Gift cards',also:'gift cards vouchers gift certificates store credit prepaid card coupons balance 礼品卡 代金券 购物卡 储值卡 礼券 提货券 消费卡 充值卡',means:'Gift cards sold: the number on each, who holds it, what it was sold for, what is left on it and when it runs out.',
  pages:[{id:'entry',params:{fields:['code','holder','value','balance','sold_on','expires_on','sold_by','note']}},{id:'sheet',params:{fields:['code','holder','value','balance','status','expires_on']}},{id:'upcoming',params:{date:'expires_on'}},{id:'board',params:{by:'status'}},{id:'money',params:{date:'sold_on',amount:'value'}}],
  definition:`class gift_card {
  @layer data
  @entries members
  @means "One gift card or voucher sold, and what is left on it."
  code: text, required, indexed, searchable "The number on the card"
  holder: text, searchable "Who has it, where that is known"
  status: text, indexed "active, used up, expired or cancelled"
  value: number "What it was sold for"
  balance: number "What is left on it"
  sold_on: date "The day it was sold"
  expires_on: date "The day it runs out"
  sold_by: text, indexed "Who sold it"
  note: text "Anything more about it"
}`},
 {id:'table_reservation',title:'Table reservations',also:'table reservations restaurant bookings reserve a table covers seating diners party size 订位 订座 订桌 餐厅订位 留位 包间预订 桌位 订餐',means:'Tables kept for guests: in whose name, when, for how many, which table, what they asked for and whether they came.',
  pages:[{id:'entry',params:{fields:['name','phone','starts_at','people','table_no','occasion','notes']}},{id:'upcoming',params:{date:'starts_at'}},{id:'board',params:{by:'status'}},{id:'timeline',params:{date:'starts_at'}},{id:'sheet',params:{fields:['name','phone','starts_at','people','table_no','status']}}],
  definition:`class table_reservation {
  @layer data
  @entries members
  @means "One table kept for one party at one time."
  name: text, required, searchable "In whose name it is kept"
  phone: text "Their phone number"
  starts_at: date, required "When they come"
  people: number "How many come"
  table_no: text, indexed "Which table or room"
  status: text, indexed "booked, confirmed, seated, did not come or cancelled"
  occasion: text "What it is for: a birthday, a business lunch"
  taken_by: text, indexed "Who took the reservation"
  notes: text "What they asked for: a high chair, the window, no nuts"
}`},
 {id:'rental',title:'Rentals',also:'rentals hire rent out equipment hire lease out bikes cars costumes deposit due back 租赁 出租 租借 租车 租用 押金 设备出租 归还',means:'Things let out for money: what, to whom, from when to when, the fee and the deposit, and whether it came back.',
  pages:[{id:'entry',params:{fields:['item','customer','phone','starts_on','due_on','fee','deposit','notes']}},{id:'schedule',params:{start:'starts_on',end:'due_on'}},{id:'upcoming',params:{date:'due_on'}},{id:'checklist',params:{done:'returned'}},{id:'board',params:{by:'status'}},{id:'money',params:{date:'starts_on',amount:'fee'}}],
  definition:`class rental {
  @layer data
  @entries members
  @means "One thing let out to one customer for a time."
  item: text, required, searchable "What is let out"
  customer: text, searchable "Who has it"
  phone: text "Their phone number"
  status: text, indexed "reserved, out, returned, late or cancelled"
  starts_on: date "The day it goes out"
  due_on: date "The day it is due back"
  returned_on: date "The day it came back (empty until then)"
  returned: flag, indexed "Whether it came back"
  fee: number "What the hire costs"
  deposit: number "What was left as a deposit"
  notes: text "The state it went out and came back in"
}`},
 {id:'repair_job',title:'Repair jobs',also:'repair jobs repairs workshop mending fix phone repair shoe repair tailor alterations job card 维修单 修理 维修登记 送修 手机维修 修鞋 改衣 取件',means:'Customers\' things taken in to be mended: what, whose, what is wrong, where the job stands, when it is promised and what it costs.',
  pages:[{id:'entry',params:{fields:['title','customer','contact','details','due_on','cost','technician','photo']}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'due_on'}},{id:'workload',params:{opened:'received_on',closed:'completed_on'}},{id:'attach',params:{file:'photo',fields:['photo','title','customer','details']}}],
  definition:`class repair_job {
  @layer data
  @entries members
  @means "One thing a customer left to be mended."
  title: text, required, searchable "What is mended, in a line"
  customer: text, searchable "Whose it is"
  contact: text "How to reach them when it is ready"
  status: text, indexed "taken in, looked at, waiting for parts, being mended, ready or collected"
  technician: text, indexed "Who mends it"
  received_on: date "The day it was taken in"
  due_on: date "The day it is promised for"
  completed_on: date "The day it was ready (empty until then)"
  cost: number "What the repair costs"
  photo: text "A photo of it as it came in: a file kept here"
  details: text, searchable "What is wrong, and what was done"
}`},
 {id:'callback_request',title:'Callback requests',also:'callbacks call back ring back phone messages missed calls call me return a call 回电 回电登记 回拨 来电登记 电话留言 回访电话 请回电 未接来电',means:'People who asked to be rung back: who, on which number, about what, by when, who rings and whether it was done.',
  pages:[{id:'entry',params:{fields:['name','phone','about','best_time','due_on','assigned_to','notes']}},{id:'checklist',params:{done:'done'}},{id:'upcoming',params:{date:'due_on'}},{id:'board',params:{by:'assigned_to'}},{id:'sheet',params:{fields:['name','phone','about','due_on','assigned_to','done']}}],
  definition:`class callback_request {
  @layer data
  @entries members
  @means "One person who asked to be rung back."
  name: text, required, searchable "Who asked"
  phone: text, required "The number to ring"
  about: text, indexed "What it is about: a sale, an order, a bill, a fault"
  best_time: text "When they would like the call"
  asked_on: date "The day they asked"
  due_on: date "The day they are to be rung by"
  assigned_to: text, indexed "Who rings them"
  done: flag, indexed "Whether they were rung back"
  notes: text, searchable "What they said, and what came of the call"
}`},
 {id:'testimonial',title:'Testimonials',also:'testimonials customer quotes reviews praise references case quotes endorsements word of mouth 客户评价 好评 客户见证 推荐语 口碑 用户心声 买家秀 感谢信',means:'What customers said that may be shown to others: who, their words, a mark, what it is about, and whether they agreed to it being shown.',
  pages:[{id:'entry',params:{fields:['name','company','role','text','rating','product','may_publish']}},{id:'voices'},{id:'rate',params:{score:'rating'}},{id:'checklist',params:{done:'may_publish'}},{id:'attach',params:{file:'photo',fields:['photo','name','company','text']}}],
  definition:`class testimonial {
  @layer data
  @entries members
  @means "What one customer said, kept to show to others."
  name: text, required, searchable "Who said it"
  company: text, indexed "Where they are from"
  role: text "What they do there"
  text: text, searchable "What they said, word for word"
  rating: number "The mark they gave, 1 (poor) to 5 (very good)"
  product: text, indexed "What it is about: a product, a service, a visit"
  given_on: date "The day they said it"
  may_publish: flag, indexed "Whether they agreed to it being shown"
  photo: text "A picture of them: a file kept here"
}`},
 {id:'special_order',title:'Special orders',also:'special orders customer orders order in back order pre-order reserve for customer on request 订货 客订 代订 预订商品 客户订货 调货 预购 到货通知',means:'Things ordered in for a customer: what, for whom, from which supplier, the price and deposit, when it is due and whether it was collected.',
  pages:[{id:'entry',params:{fields:['title','customer','phone','supplier','price','deposit','due_on','notes']}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'due_on'}},{id:'checklist',params:{done:'collected'}},{id:'sheet',params:{fields:['title','customer','phone','status','due_on','collected']}}],
  definition:`class special_order {
  @layer data
  @entries members
  @means "One thing ordered in for one customer."
  title: text, required, searchable "What is ordered in, in a line"
  customer: text, searchable "Who it is for"
  phone: text "The number to ring when it is in"
  status: text, indexed "asked, ordered, arrived, collected or cancelled"
  supplier: text, indexed "Who it is ordered from"
  price: number "What the customer pays"
  deposit: number "What they paid ahead"
  ordered_on: date "The day it was ordered"
  due_on: date "The day it is due in"
  collected: flag, indexed "Whether the customer has it"
  notes: text "Size, colour, and what was agreed"
}`},
 {id:'credit_sale',title:'Sold on credit',also:'credit sales on account tab owed debts receivables pay later customer debt iou 赊账 赊销 欠款 挂账 应收 欠条 记账本 客户欠款',means:'What was sold to be paid later: who owes, for what, how much, how much came back so far, by when, and whether it is settled.',
  pages:[{id:'entry',params:{fields:['customer','items','sold_on','amount','due_on','sold_by','note']}},{id:'checklist',params:{done:'settled'}},{id:'upcoming',params:{date:'due_on'}},{id:'money',params:{date:'sold_on',amount:'amount'}},{id:'sheet',params:{fields:['customer','items','sold_on','amount','paid','due_on','settled']}}],
  definition:`class credit_sale {
  @layer data
  @entries members
  @means "One sale to be paid for later."
  customer: text, required, searchable "Who owes"
  items: text "What they took"
  sold_on: date, required "The day of the sale"
  amount: number, required "What is owed for it"
  paid: number "What has been paid back so far"
  due_on: date "The day it is to be paid by"
  settled: flag, indexed "Whether it is paid in full"
  sold_by: text, indexed "Who let them have it"
  note: text "Anything agreed about paying"
}`},
 {id:'discount_code',title:'Discount codes',also:'discount codes promo codes coupons vouchers promotions offers sale code campaign 优惠码 折扣码 优惠券 促销 满减 折扣 促销活动 券码',means:'Codes that take something off the price: the code, what it gives, from when to when, how often it may be used and how often it was.',
  pages:[{id:'entry',params:{fields:['code','description','kind','amount','starts_on','ends_on','max_uses','active']}},{id:'schedule',params:{start:'starts_on',end:'ends_on'}},{id:'upcoming',params:{date:'ends_on'}},{id:'checklist',params:{done:'active'}},{id:'tally',params:{count:'uses'}},{id:'targets',params:{value:'uses',target:'max_uses'}}],
  definition:`class discount_code {
  @layer data
  @entries members
  @means "One code that takes something off the price."
  code: text, required, indexed, searchable "The code, as it is typed"
  description: text, searchable "What it is for, and what it may be used on"
  kind: text, indexed "per cent off, a sum off, free delivery or a gift"
  amount: number "How much it takes off: per cent, or a sum"
  starts_on: date "The first day it works"
  ends_on: date "The last day it works"
  uses: number "How many times it was used so far"
  max_uses: number "How many times it may be used in all"
  active: flag, indexed "Whether it works now"
}`},
 {id:'waitlist_entry',title:'Waiting list',also:'waiting list waitlist queue walk-ins standby next in line notify me back in stock 候补 排队 等位 候补名单 排号 等候名单 叫号 到货提醒',means:'People waiting their turn: who, how to reach them, what they wait for, how many they are, since when, and whether they were told.',
  pages:[{id:'entry',params:{fields:['name','phone','waiting_for','people','note']}},{id:'board',params:{by:'status'}},{id:'sheet',params:{fields:['name','phone','waiting_for','people','status','joined_on']}},{id:'timeline',params:{date:'joined_on'}},{id:'capture',params:{fields:['name','phone','waiting_for','people']}}],
  definition:`class waitlist_entry {
  @layer data
  @entries members
  @means "One person or party waiting their turn."
  name: text, required, searchable "Who waits"
  phone: text "How to reach them when it is their turn"
  waiting_for: text, indexed "What they wait for: a table, a product, a place on a course"
  people: number "How many they are"
  status: text, indexed "waiting, told, served or gave up"
  joined_on: date "When they were put on the list"
  note: text "Anything to know about them"
}`},
 {id:'price_check',title:'Price checks',also:'price checks competitor prices price watch market prices mystery shopping price survey comparison 比价 竞品价格 价格调查 市场价格 同行价格 询价记录 价格监测 行情',means:'Prices seen elsewhere: which product, whose price, how much against one\'s own, the day, and where it was seen.',
  pages:[{id:'entry',params:{fields:['product','seller','price','our_price','unit','checked_on','url','note']}},{id:'sheet',params:{fields:['product','seller','price','our_price','checked_on']}},{id:'trend',params:{date:'checked_on',value:'price'}},{id:'board',params:{by:'seller'}},{id:'clip'}],
  definition:`class price_check {
  @layer data
  @entries members
  @means "One price seen at one seller on one day."
  product: text, required, searchable "What was priced"
  seller: text, indexed "Whose price it is: a competitor, a shop, a website"
  price: number "What they ask"
  our_price: number "What we ask for the same"
  unit: text "What the price is for: each, a kilo, a month"
  checked_on: date "The day it was seen"
  checked_by: text, indexed "Who looked"
  url: text "The address of the page it was seen on"
  note: text "Offers, pack sizes, what makes it not quite the same"
}`},
 {id:'till_count',title:'Till counts',also:'till count cashing up daily takings end of day z report cash up close out float 日结 收银对账 营业额 交班 每日营业额 清点现金 收银 日销售额',means:'The till counted at the end of a day or a shift: the takings, how much in cash and by card, what is over or short, and who counted.',
  pages:[{id:'entry',params:{fields:['till','counted_on','total','cash','card','difference','counted_by','note']}},{id:'sheet',params:{fields:['till','counted_on','total','cash','card','difference','agreed']}},{id:'money',params:{date:'counted_on',amount:'total'}},{id:'monthly',params:{date:'counted_on',value:'total'}},{id:'checklist',params:{done:'agreed'}}],
  definition:`class till_count {
  @layer data
  @entries members
  @means "One till counted at the end of one day or shift."
  till: text, required, searchable "Which till or shift: front till, Saturday evening"
  counted_on: date, required "The day it was counted"
  total: number, required "The takings in all"
  cash: number "How much of it in cash"
  card: number "How much of it by card"
  difference: number "Counted less what the sales say: below zero is short"
  counted_by: text, indexed "Who counted"
  agreed: flag, indexed "Whether the count and the sales agree"
  note: text "What explains a difference"
}`},
];
