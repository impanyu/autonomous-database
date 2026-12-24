import type {ClassPack} from '../platform/application';
// Ready-made classes people fill in by hand, for operations, field work, customers and small businesses: the
// hand-kept versions of what a larger firm has a system for — leads, stock, deliveries, equipment, inspections,
// bookings, events, cases, the cash tin. Each takes entries from members (@entries members) and names the pages of
// the page library that suit it (pagelib.ts); every one is checked by classes/tests/_entries_ops.mjs.
// A class that points to another comes after it, and names it in "with".
export const OPS_ENTRIES:ClassPack[]=[
 {id:'sales_lead',title:'Sales leads',also:'leads prospects pipeline sales funnel crm opportunities follow up 销售线索 潜在客户 商机 客户跟进 销售漏斗 意向客户 跟单',means:'People and firms who may buy: who they are, how far the talk has got, what the sale would be worth, who looks after it and the next step.',
  pages:[{id:'entry',params:{fields:['name','company','contact','stage','value','owner','source','next_step','next_step_on']}},{id:'board',params:{by:'stage'}},{id:'upcoming',params:{date:'next_step_on'}},{id:'stages',params:{by:'stage',value:'value'}},{id:'sheet'}],
  definition:`class sales_lead {
  @layer data
  @entries members
  @means "Someone who may buy, and how far the talk with them has got."
  name: text, required, searchable "Who the lead is: a person or a firm"
  company: text, indexed "Where they work"
  contact: text "How to reach them: a phone number or an email address"
  stage: text, indexed "new, contacted, offer made, negotiating, won or lost"
  value: number "What the sale would be worth"
  owner: text, indexed "Who looks after this lead"
  source: text, indexed "Where the lead came from: referral, walk-in, website, fair, call"
  next_step: text "What is to be done next"
  next_step_on: date "The day the next step is due"
  first_contact_on: date "The day they were first spoken to"
  notes: text, searchable "What was said so far"
}`},
 {id:'customer_visit',title:'Customer visits',also:'visits calls field sales visit report check in route client meeting 客户拜访 拜访记录 外勤 走访 签到 回访 上门',means:'Visits paid to customers: who was seen, when and where, what came of it, and when to follow up.',
  pages:[{id:'entry',params:{fields:['customer','visited_on','place','visited_by','purpose','outcome','notes','follow_up_on']}},{id:'map'},{id:'upcoming',params:{date:'follow_up_on'}},{id:'timeline',params:{date:'visited_on'}},{id:'sheet'}],
  definition:`class customer_visit {
  @layer data
  @entries members
  @means "One visit paid to a customer."
  customer: text, required, searchable "Who was visited"
  visited_on: date "The day of the visit"
  place: place "Where the visit was"
  address: text "The address, in words"
  visited_by: text, indexed "Who went"
  purpose: text, indexed "What the visit was for: sale, service, delivery, complaint, courtesy"
  outcome: text, indexed "What came of it: order, offer asked for, nothing yet, lost"
  minutes: number "How long the visit took, in minutes"
  notes: text, searchable "What was said"
  follow_up_on: date "The day to get in touch again"
}`},
 {id:'quote_offer',title:'Quotes',also:'quotes quotations offers estimates proposals price offer tender 报价 报价单 估价 报价记录 询价 方案报价',means:'Prices offered to customers: for what, how much, until when it holds, where it stands, and the quote itself as a file.',
  pages:[{id:'entry',params:{fields:['title','customer','amount','currency','issued_on','valid_until','status','notes']}},{id:'attach',params:{file:'file',fields:['file','title','customer','amount','valid_until']}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'valid_until'}},{id:'money',params:{date:'issued_on',amount:'amount'}}],
  definition:`class quote_offer {
  @layer data
  @entries members
  @means "One price offered to a customer."
  title: text, required, searchable "What is offered, in a line"
  customer: text, indexed "Who it is offered to"
  status: text, indexed "draft, sent, accepted, refused or expired"
  amount: number "The price offered"
  currency: text "The currency, as a three-letter code"
  issued_on: date "The day it was sent"
  valid_until: date "The last day the price holds"
  prepared_by: text, indexed "Who wrote the quote"
  file: text "The quote itself: a file kept here"
  notes: text, searchable "Terms, and anything else said"
}`},
 {id:'stock_item',title:'Stock list',also:'stock inventory items goods warehouse store sku stocktake reorder parts materials 库存 进销存 盘点 存货 仓库 货品 物料 补货 库存表',means:'What a shop or store room holds: each item, how many are on hand, at how many to order more, where it is kept and what one costs.',
  pages:[{id:'stock',params:{stock:'on_hand'}},{id:'tally',params:{count:'on_hand'}},{id:'sheet',params:{fields:['name','sku','on_hand','reorder_level','unit','location','unit_cost']}},{id:'entry',params:{fields:['name','sku','category','on_hand','reorder_level','unit','unit_cost','location','supplier']}},{id:'browse'}],
  definition:`class stock_item {
  @layer data
  @entries members
  @means "One item kept in stock, and how many are on hand."
  name: text, required, searchable "What the item is"
  sku: text, indexed "Its code or part number"
  category: text, indexed "What kind of item it is"
  on_hand: number "How many are on hand now"
  reorder_level: number "At or below how many more are ordered"
  unit: text "What one is counted in: piece, box, kg, litre"
  unit_cost: number "What one costs to buy"
  location: text, indexed "Where it is kept: a room, a shelf, a bin"
  supplier: text, indexed "Who it is bought from"
  counted_on: date "The day it was last counted"
  note: text "Anything more about it"
}`},
 {id:'stock_movement',title:'Stock in and out',also:'stock movements goods in goods out receiving issue inventory log transfers 出入库 入库 出库 进货 领料 库存流水 调拨 进销存',means:'Goods coming in and going out: which item, the day, how many, and why.',with:['stock_item'],
  pages:[{id:'entry',params:{fields:['item_name','moved_on','quantity','reason','location','moved_by','remark']}},{id:'sheet',params:{fields:['item_name','moved_on','quantity','reason','moved_by']}},{id:'tally',params:{count:'quantity'}},{id:'timeline',params:{date:'moved_on'}},{id:'monthly',params:{date:'moved_on',value:'quantity'}}],
  definition:`class stock_movement {
  @layer data
  @entries members
  @means "Some of one item coming into stock or going out of it."
  item_name: text, required, searchable "The item that moved, by name"
  item: ref stock_item "The same item in the stock list, where it is kept there"
  moved_on: date, required "The day it moved"
  quantity: number, required "How many: above zero in, below zero out"
  reason: text, indexed "Why: delivery, sale, return, damage, count correction, transfer"
  location: text, indexed "Where it came into or went out of"
  moved_by: text, indexed "Who moved it"
  remark: text "Anything more about it"
}`},
 {id:'supplier_order',title:'Orders to suppliers',also:'purchase orders suppliers buying procurement restock vendors po 采购单 采购 订货 进货单 供应商 补货 采购记录',means:'What was ordered from suppliers: from whom, what, how much, when it is due, and whether it came.',
  pages:[{id:'entry',params:{fields:['title','supplier','order_no','ordered_on','due_on','total','currency','status','notes']}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'due_on'}},{id:'checklist',params:{done:'received'}},{id:'money',params:{date:'ordered_on',amount:'total'}},{id:'attach',params:{file:'document',fields:['document','title','supplier','total']}}],
  definition:`class supplier_order {
  @layer data
  @entries members
  @means "One order placed with a supplier."
  title: text, required, searchable "What was ordered, in a line"
  supplier: text, indexed "Who it was ordered from"
  status: text, indexed "draft, sent, confirmed, part received, received or cancelled"
  order_no: text "The number of the order"
  ordered_on: date "The day it was ordered"
  due_on: date "The day it is due to arrive"
  total: number "What the order costs in all"
  currency: text "The currency, as a three-letter code"
  received: flag, indexed "Whether all of it came"
  delivered_on: date "The day it came"
  ordered_by: text, indexed "Who placed the order"
  document: text "The order or its confirmation: a file kept here"
  notes: text, searchable "What is in the order, and anything agreed"
}`},
 {id:'delivery',title:'Deliveries',also:'deliveries drops shipping dispatch courier route driver proof of delivery 送货 配送 派送 发货 签收 送货单 司机 物流',means:'Goods taken to people: to whom and where, the day planned, who drives, where it stands, and a photo as proof.',
  pages:[{id:'entry',params:{fields:['recipient','address','place','items','scheduled_on','driver','status','notes']}},{id:'checklist',params:{done:'delivered'}},{id:'attach',params:{file:'photo',fields:['photo','recipient','delivered_on','notes']}},{id:'map'},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'scheduled_on'}}],
  definition:`class delivery {
  @layer data
  @entries members
  @means "One delivery to one address."
  recipient: text, required, searchable "Who it goes to"
  address: text, searchable "The address, in words"
  place: place "Where the address is"
  items: text "What is delivered"
  parcels: number "How many parcels"
  scheduled_on: date "The day it is planned for"
  status: text, indexed "planned, loaded, on the way, delivered or failed"
  driver: text, indexed "Who takes it"
  delivered: flag, indexed "Whether it was handed over"
  delivered_on: date "The day it was handed over"
  photo: text "Proof of delivery: a photo kept here"
  notes: text "Anything the driver should know, or what happened"
}`},
 {id:'asset',title:'Equipment register',also:'assets equipment register tools machines devices vehicles fixed assets inventory of equipment 设备台账 固定资产 资产登记 设备管理 工具 机器 资产清单',means:'The equipment a business owns: what it is, its serial number, where it is, who has it, what it is worth and when it is next serviced.',
  pages:[{id:'entry',params:{fields:['name','kind','serial','location','place','assigned_to','bought_on','value','next_service_on','status']}},{id:'sheet',params:{fields:['name','serial','location','assigned_to','status','next_service_on']}},{id:'upcoming',params:{date:'next_service_on'}},{id:'map'},{id:'board',params:{by:'status'}}],
  definition:`class asset {
  @layer data
  @entries members
  @means "One piece of equipment the business owns."
  name: text, required, searchable "What it is"
  kind: text, indexed "What kind: machine, tool, vehicle, computer, furniture"
  status: text, indexed "in use, spare, in repair or retired"
  serial: text, indexed "Its serial number or tag"
  location: text, indexed "Where it is kept, in words"
  place: place "Where it is, on the map"
  assigned_to: text, indexed "Who has it"
  bought_on: date "The day it was bought"
  value: number "What it is worth"
  next_service_on: date "The day it is next due for service"
  photo: text "A photo of it: one kept here"
  notes: text, searchable "Anything more about it"
}`},
 {id:'maintenance_log',title:'Maintenance log',also:'maintenance service repairs upkeep work log servicing breakdown 维修记录 保养 维护 检修 设备保养 维保 报修记录',means:'Work done on equipment: which piece, the day, what was done, what it cost, and when it is due again.',with:['asset'],
  pages:[{id:'entry',params:{fields:['asset_name','done_on','kind','details','cost','done_by','next_due_on']}},{id:'timeline',params:{date:'done_on'}},{id:'upcoming',params:{date:'next_due_on'}},{id:'money',params:{date:'done_on',amount:'cost'}},{id:'sheet',params:{fields:['asset_name','done_on','kind','cost','done_by','next_due_on']}}],
  definition:`class maintenance_log {
  @layer data
  @entries members
  @means "One piece of work done on one piece of equipment."
  asset_name: text, required, searchable "The equipment worked on, by name"
  asset: ref asset "The same equipment in the register, where it is kept there"
  done_on: date "The day the work was done"
  kind: text, indexed "service, repair, inspection, cleaning or replacement"
  details: text, searchable "What was done"
  cost: number "What it cost"
  done_by: text, indexed "Who did the work"
  next_due_on: date "The day it is due again"
}`},
 {id:'inspection',title:'Inspections',also:'inspections audits checks rounds safety quality site check walk round 巡检 检查 安全检查 质检 验收 巡查 点检 检查记录',means:'Checks made on a site: where, the day, who checked, whether it passed, the score, what was found, and a photo.',
  pages:[{id:'entry',params:{fields:['site','place','inspected_on','inspector','kind','passed','score','findings','follow_up_on']}},{id:'checklist',params:{done:'passed'}},{id:'attach',params:{file:'photo',fields:['photo','site','inspected_on','findings']}},{id:'map'},{id:'ratings',params:{score:'score'}},{id:'upcoming',params:{date:'follow_up_on'}}],
  definition:`class inspection {
  @layer data
  @entries members
  @means "One check made on one site."
  site: text, required, searchable "What was inspected: a site, a room, a line"
  place: place "Where the site is"
  inspected_on: date, required "The day it was inspected"
  inspector: text, indexed "Who inspected it"
  kind: text, indexed "safety, quality, hygiene, fire or handover"
  passed: flag, indexed "Whether it passed"
  score: number "The mark it got, 0 to 100"
  findings: text, searchable "What was found"
  photo: text "A photo of what was found: one kept here"
  follow_up_on: date "The day it is looked at again"
}`},
 {id:'site_report',title:'Site reports',also:'daily report site diary field report construction log progress crew weather 施工日志 现场日报 工地日报 外勤日报 进度 日报 现场记录',means:'The day on a site, as the people there wrote it: where, the weather, how many worked, what was done, what held it up, and a photo.',
  pages:[{id:'entry',params:{fields:['site','reported_on','place','weather','crew','hours','summary','issues','percent_done']}},{id:'attach',params:{file:'photo',fields:['photo','site','reported_on','summary']}},{id:'write',params:{body:'summary'}},{id:'map'},{id:'timeline',params:{date:'reported_on'}}],
  definition:`class site_report {
  @layer data
  @entries members
  @means "One day on one site, as reported from there."
  site: text, required, searchable "Which site"
  reported_on: date "The day the report is about"
  place: place "Where the site is"
  weather: text, indexed "The weather: dry, rain, wind, snow, heat"
  crew: number "How many people worked"
  hours: number "How many hours were worked in all"
  percent_done: number "How far the job has got, per cent"
  summary: text, searchable "What was done that day"
  issues: text, searchable "What held the work up"
  reported_by: text, indexed "Who wrote the report"
  photo: text "A photo of the day's work: one kept here"
}`},
 {id:'field_sample',title:'Field samples',also:'samples sampling survey lab specimens measurements field data water soil 采样 样品 样本 取样 检测 野外调查 水样 土样 化验',means:'Samples taken in the field: its number, where and when it was taken, what of, and what was measured.',
  pages:[{id:'entry',params:{fields:['sample_no','place','site','taken_on','kind','measure','value','unit','taken_by','note']}},{id:'sheet',params:{fields:['sample_no','taken_on','kind','measure','value','unit']}},{id:'map'},{id:'trend',params:{date:'taken_on',value:'value'}},{id:'attach',params:{file:'photo',fields:['photo','sample_no','taken_on','note']}}],
  definition:`class field_sample {
  @layer data
  @entries members
  @means "One sample taken in the field, and what was measured in it."
  sample_no: text, required, indexed, searchable "The number on the sample"
  place: place "Where it was taken"
  site: text, indexed "The site, in words"
  taken_on: date "The day it was taken"
  kind: text, indexed "What it is a sample of: water, soil, air, plant, tissue"
  measure: text, indexed "What was measured: pH, nitrate, moisture, count"
  value: number "What the measure came to"
  unit: text "The unit of the value"
  taken_by: text, indexed "Who took it"
  photo: text "A photo of the spot or the sample: one kept here"
  note: text, searchable "Anything seen when it was taken"
}`},
 {id:'property_listing',title:'Property listings',also:'properties listings real estate houses flats apartments rentals lettings for sale 房源 房产 租房 二手房 出租 出售 楼盘 中介 挂牌',means:'Homes and premises for sale or to rent: the address, the price, the rooms and floor area, where it stands, and a photo.',
  pages:[{id:'entry',params:{fields:['title','address','place','kind','deal','price','bedrooms','bathrooms','area_m2','status','agent','description']}},{id:'attach',params:{file:'photo',fields:['photo','title','address','price']}},{id:'map'},{id:'gallery'},{id:'board',params:{by:'status'}}],
  definition:`class property_listing {
  @layer data
  @entries members
  @means "One home or premises offered for sale or to rent."
  title: text, required, searchable "The listing, in a line"
  address: text, searchable "The address, in words"
  place: place "Where it is"
  status: text, indexed "available, under offer, sold, let or withdrawn"
  kind: text, indexed "flat, house, office, shop or land"
  deal: text, indexed "for sale or to rent"
  price: number "The asking price, or the rent for a month"
  bedrooms: number "How many bedrooms"
  bathrooms: number "How many bathrooms"
  area_m2: number "Floor area, square metres"
  listed_on: date "The day it was listed"
  agent: text, indexed "Who shows it"
  photo: text "A photo of it: one kept here"
  description: text, searchable "What it is like"
}`},
 {id:'room_booking',title:'Room bookings',also:'room booking meeting rooms reservations resources calendar hall desk 会议室预订 会议室 订房间 场地预约 预订 预约 排期',means:'Rooms booked: which room, from when to when, by whom and what for.',
  pages:[{id:'entry',params:{fields:['title','room','starts_at','ends_at','booked_by','people','needs']}},{id:'schedule',params:{start:'starts_at',end:'ends_at'}},{id:'upcoming',params:{date:'starts_at'}},{id:'board',params:{by:'room'}},{id:'sheet'}],
  definition:`class room_booking {
  @layer data
  @entries members
  @means "One room booked for one stretch of time."
  title: text, required, searchable "What it is booked for, in a line"
  room: text, required, indexed "Which room"
  starts_at: date, required "When it begins"
  ends_at: date "When it ends"
  booked_by: text, indexed "Who booked it"
  people: number "How many come"
  needs: text "What the room must have: a screen, chairs, coffee"
}`},
 {id:'event_plan',title:'Events',also:'events planning conference workshop party wedding venue programme 活动策划 活动 会议 婚礼 年会 场地 活动安排 办活动',means:'Events being planned: what, when, where, how many it holds, the budget and what is spent, and where the planning stands.',
  pages:[{id:'entry',params:{fields:['name','kind','starts_on','ends_on','venue','place','capacity','budget','status','organiser','description']}},{id:'schedule',params:{start:'starts_on',end:'ends_on'}},{id:'upcoming',params:{date:'starts_on'}},{id:'targets',params:{value:'spent',target:'budget'}},{id:'map'},{id:'board',params:{by:'status'}}],
  definition:`class event_plan {
  @layer data
  @entries members
  @means "One event being planned."
  name: text, required, searchable "What the event is called"
  kind: text, indexed "conference, workshop, party, wedding, fair or meeting"
  status: text, indexed "idea, planned, announced, held or cancelled"
  starts_on: date "The day it begins"
  ends_on: date "The day it ends"
  venue: text "Where it is held, in words"
  place: place "Where the venue is"
  capacity: number "How many people it holds"
  budget: number "What may be spent on it"
  spent: number "What has been spent so far"
  organiser: text, indexed "Who runs it"
  description: text, searchable "What it is about"
}`},
 {id:'event_attendee',title:'Event attendees',also:'attendees guests guest list registration rsvp tickets check in participants 参会人员 嘉宾名单 报名 签到 来宾 门票 参加者 签到表',means:'Who comes to an event: their name, how to reach them, their ticket, whether they paid and whether they came.',with:['event_plan'],
  pages:[{id:'entry',params:{fields:['name','email','phone','event','ticket','paid','note']}},{id:'checklist',params:{done:'checked_in'}},{id:'sheet',params:{fields:['name','email','ticket','paid','checked_in']}},{id:'directory'},{id:'board',params:{by:'ticket'}}],
  definition:`class event_attendee {
  @layer data
  @entries members
  @means "One person coming to one event."
  name: text, required, searchable "Their name"
  email: text "Their email address"
  phone: text "Their phone number"
  event: ref event_plan "The event they come to"
  ticket: text, indexed "The kind of ticket: standard, VIP, student, guest or speaker"
  paid: flag, indexed "Whether they paid"
  amount_paid: number "How much they paid"
  checked_in: flag, indexed "Whether they came through the door"
  registered_on: date "The day they signed up"
  note: text "Anything to know: food, access, who they come with"
}`},
 {id:'menu_item',title:'Menu',also:'menu dishes food drinks restaurant cafe price list catering 菜单 菜品 餐厅 饮品 价目表 点餐 外卖 菜谱',means:'What a kitchen or cafe sells: each dish, its kind, its price, whether it is on today, and a photo.',
  pages:[{id:'entry',params:{fields:['name','category','price','description','allergens','available']}},{id:'sheet',params:{fields:['name','category','price','available']}},{id:'checklist',params:{done:'available'}},{id:'attach',params:{file:'photo',fields:['photo','name','category','price']}},{id:'gallery'}],
  definition:`class menu_item {
  @layer data
  @entries members
  @means "One dish or drink on the menu."
  name: text, required, searchable "What it is called"
  category: text, indexed "starter, main, dessert, drink or side"
  price: number "What it sells for"
  cost: number "What it costs to make"
  available: flag, indexed "Whether it can be ordered today"
  description: text, searchable "What is in it"
  allergens: list "What in it people may not eat: nuts, milk, gluten"
  photo: text "A photo of it: one kept here"
}`},
 {id:'appointment',title:'Appointments',also:'appointments bookings diary clients salon clinic slots reservations 预约 预约登记 挂号 约时间 美容院 门诊 上门服务 日程',means:'Times kept for clients: who comes, when, for what service, with whom, and whether they came.',
  pages:[{id:'entry',params:{fields:['client','phone','starts_at','ends_at','service','with_whom','status','notes']}},{id:'schedule',params:{start:'starts_at',end:'ends_at'}},{id:'upcoming',params:{date:'starts_at'}},{id:'board',params:{by:'status'}},{id:'sheet',params:{fields:['client','starts_at','service','with_whom','status']}}],
  definition:`class appointment {
  @layer data
  @entries members
  @means "One time kept for one client."
  client: text, required, searchable "Who comes"
  phone: text "Their phone number"
  starts_at: date "When it begins"
  ends_at: date "When it ends"
  status: text, indexed "booked, confirmed, came, did not come or cancelled"
  service: text, indexed "What they come for"
  with_whom: text, indexed "Who sees them"
  price: number "What the service costs"
  notes: text, searchable "Anything to know before, or what was done"
}`},
 {id:'client_case',title:'Client cases',also:'cases case file clients matters casework advice social work legal file 案件 个案 客户档案 案卷 服务对象 跟进记录 个案管理',means:'Matters handled for clients: whose it is, when it was opened, where it stands, what it is about and the next thing to do.',
  pages:[{id:'entry',params:{fields:['title','client','kind','handler','opened_on','status','summary','next_action','next_action_on']}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'next_action_on'}},{id:'write',params:{body:'summary'}},{id:'workload',params:{opened:'opened_on',closed:'closed_on'}}],
  definition:`class client_case {
  @layer data
  @entries members
  @means "One matter handled for one client."
  title: text, required, searchable "What the case is, in a line"
  client: text, indexed, searchable "Whose case it is"
  status: text, indexed "open, waiting, under way or closed"
  kind: text, indexed "What kind of matter it is"
  handler: text, indexed "Who handles it"
  opened_on: date "The day it was opened"
  summary: text, searchable "What it is about, and what has happened"
  next_action: text "What is to be done next"
  next_action_on: date "The day the next thing is due"
  closed_on: date "The day it was closed"
}`},
 {id:'complaint',title:'Complaints',also:'complaints grievances customer complaints issues problems returns dissatisfied 投诉 客诉 意见 投诉处理 售后 纠纷 差评 投诉记录',means:'What people complained of: who, about what, how serious, when it came, where it stands and how it was settled.',
  pages:[{id:'entry',params:{fields:['subject','from_whom','contact','about','severity','received_on','details']}},{id:'board',params:{by:'status'}},{id:'workload',params:{opened:'received_on',closed:'resolved_on'}},{id:'timeline',params:{date:'received_on'}},{id:'cross',params:{down:'severity',across:'status'}}],
  definition:`class complaint {
  @layer data
  @entries members
  @means "One complaint someone made."
  subject: text, required, searchable "What is complained of, in a line"
  from_whom: text, searchable "Who complained"
  contact: text "How to reach them"
  status: text, indexed "new, looked into, answered or closed"
  severity: text, indexed "low, medium or high"
  about: text, indexed "What it is about: a product, a service, a person, a bill"
  received_on: date "The day it came"
  details: text, searchable "What they said, in full"
  handler: text, indexed "Who deals with it"
  resolution: text, searchable "How it was settled"
  resolved_on: date "The day it was settled"
}`},
 {id:'petty_cash',title:'Petty cash',also:'petty cash cash book float till cash tin small expenses cash in cash out 备用金 零用金 现金日记账 现金收支 小额支出 流水账 记账',means:'The cash tin: each time money went in or out, the day, how much, what for, and the receipt.',
  pages:[{id:'entry',params:{fields:['what_for','day','amount','category','paid_to','handled_by']}},{id:'attach',params:{file:'receipt',fields:['receipt','what_for','day','amount']}},{id:'money',params:{date:'day',amount:'amount'}},{id:'monthly',params:{date:'day',value:'amount'}},{id:'sheet',params:{fields:['what_for','day','amount','category']}}],
  definition:`class petty_cash {
  @layer data
  @entries members
  @means "Money going into the cash tin or out of it, once."
  what_for: text, required, searchable "What the money was for"
  day: date, required "The day it went in or out"
  amount: number, required "How much: above zero in, below zero out"
  category: text, indexed "top-up, supplies, travel, food, postage or other"
  paid_to: text "Who was paid, or who paid in"
  handled_by: text, indexed "Who took or put the money"
  receipt: text "The receipt: a file kept here"
}`},
 {id:'mileage_log',title:'Mileage log',also:'mileage trips driving log vehicle log kilometres business travel car logbook 里程 行车记录 用车登记 公里数 出车 车辆使用 油费报销',means:'Trips driven for work: the day, from where to where, how far, what for and in which vehicle.',
  pages:[{id:'entry',params:{fields:['purpose','day','from_place','to_place','distance_km','vehicle','driver','round_trip']}},{id:'sheet',params:{fields:['purpose','day','from_place','to_place','distance_km','vehicle']}},{id:'tally',params:{count:'distance_km'}},{id:'monthly',params:{date:'day',value:'distance_km'}},{id:'timeline',params:{date:'day'}}],
  definition:`class mileage_log {
  @layer data
  @entries members
  @means "One trip driven for work."
  purpose: text, required, searchable "What the trip was for"
  day: date, required "The day of the trip"
  from_place: text "Where it began"
  to_place: text "Where it ended"
  distance_km: number, required "How far, in kilometres"
  vehicle: text, indexed "Which vehicle"
  driver: text, indexed "Who drove"
  round_trip: flag "Whether the distance counts the way back"
  odometer_end: number "What the odometer read at the end"
  amount: number "What is claimed for the trip"
}`},
];
