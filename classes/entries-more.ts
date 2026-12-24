import type {ClassPack} from '../platform/application';
// Ready-made classes people fill in by hand, for the ways of showing no other class of the library reached by itself:
// the lines of a bill, what was said turn by turn, a picture before and after, who reports to whom, an order made by
// hand, what is taken and what is free, who moved up and down, several things judged on one scale, ticks and crosses,
// what each costs, tickets with their codes. Each takes entries from members (@entries members) and names the pages of
// the page library that suit it (pagelib.ts); every one is checked by classes/tests/_entries_more.mjs. A class that
// points to itself says so in its field.
export const MORE_ENTRIES:ClassPack[]=[
 {id:'invoice_line',title:'Invoice lines',also:'invoice lines line items billing items billed items invoice details charges itemised bill 发票明细 发票行 账单明细 开票明细 收费明细 费用明细 账单项目',means:'The lines of the invoices sent out: what is billed, on which invoice, how many at what price, and what the line comes to.',
  pages:[{id:'bill'},{id:'entry',params:{fields:['item','invoice','customer','quantity','unit','unit_price','amount','kind','billed_on']}},{id:'sheet',params:{fields:['item','invoice','quantity','unit_price','amount','billed_on']}},{id:'top',params:{value:'amount',by:'customer'}},{id:'board',params:{by:'kind'}}],
  definition:`class invoice_line {
  @layer data
  @entries members
  @means "One line of one invoice."
  item: text, required, searchable "What is billed, in a line"
  invoice: text, required, indexed, searchable "The number of the invoice it is on"
  customer: text, indexed "Who the invoice is to"
  quantity: number "How many"
  unit: text "What is counted: each, hours, kilos, days"
  unit_price: number "The price of one"
  amount: number "What the line comes to"
  tax_rate: number "The tax on it, in percent"
  kind: text, indexed "goods, labour, travel, a fee or a discount"
  billed_on: date "The day of the invoice"
}`},
 {id:'order_line',title:'Order lines',also:'order lines order items items ordered line items basket what was ordered order details pick list 订单明细 订单行 订购明细 订单商品 订货明细 下单明细 拣货单',means:'The lines of the orders taken: what was ordered, on which order, how many at what price, what the line comes to and how far it has got.',
  pages:[{id:'bill'},{id:'entry',params:{fields:['item','order','sku','quantity','unit_price','amount','status','ordered_on','note']}},{id:'board',params:{by:'status'}},{id:'sheet',params:{fields:['item','order','sku','quantity','unit_price','amount','status']}},{id:'labels'}],
  definition:`class order_line {
  @layer data
  @entries members
  @means "One line of one order."
  item: text, required, searchable "What was ordered"
  order: text, required, indexed, searchable "The number of the order it is on"
  sku: text, indexed "Its stock number"
  quantity: number "How many were ordered"
  unit_price: number "The price of one"
  amount: number "What the line comes to"
  status: text, indexed "open, picked, shipped, back-ordered or cancelled"
  ordered_on: date "The day of the order"
  note: text "Anything asked for with it: a colour, a size, an engraving"
}`},
 {id:'team_message',title:'Team messages',also:'team messages team chat channel messages internal chat shift notes handover messages group chat noticeboard talk 团队消息 内部聊天 群聊 工作群 留言 交接班留言 团队沟通 群消息',means:'What a team says to one another: the message, who sent it, in which channel and when, and what it is about.',
  pages:[{id:'conversation'},{id:'entry',params:{fields:['message','sender','channel','sent_at','about']}},{id:'timeline',params:{date:'sent_at'}},{id:'board',params:{by:'channel'}},{id:'attach',params:{file:'file',fields:['file','message','sender','sent_at']}}],
  definition:`class team_message {
  @layer data
  @entries members
  @means "One thing one person of a team said to the others."
  message: text, required, searchable "What was said"
  sender: text, required, indexed "Who said it"
  channel: text, indexed "Where it was said: a team, a project, a shift"
  sent_at: date, required "When it was sent"
  about: text, searchable "What it is about: an order, a job, a customer"
  pinned: flag, indexed "Whether it is kept at the top"
  file: text "A file sent with it: one kept here"
}`},
 {id:'customer_message',title:'Customer messages',also:'customer messages customer conversations correspondence message log contact history inbox replies whatsapp sms chat with customers 客户消息 客户沟通记录 往来消息 沟通记录 客户留言 聊天记录 回复记录 客户对话',means:'What was said between a business and its customers, turn by turn: with whom, the message, who said it, by which channel and when, and whether it was answered.',
  pages:[{id:'conversation'},{id:'entry',params:{fields:['customer','message','sender','direction','channel','sent_at','about']}},{id:'checklist',params:{done:'answered'}},{id:'board',params:{by:'channel'}},{id:'timeline',params:{date:'sent_at'}}],
  definition:`class customer_message {
  @layer data
  @entries members
  @means "One message to or from one customer."
  customer: text, required, indexed, searchable "Who the talk is with"
  message: text, required, searchable "What was said"
  sender: text, indexed "Who said it: the customer, or one of us by name"
  direction: text, indexed "Which way it went: in or out"
  channel: text, indexed "email, phone, chat, text message or in person"
  sent_at: date, required "When it was sent"
  about: text, searchable "The order, booking or case it is about"
  answered: flag, indexed "Whether it has been answered"
}`},
 {id:'renovation_photo',title:'Renovation photos',also:'renovation photos before and after refurbishment makeover building work progress photos remodel fit-out decorating site photos 装修前后对比 装修照片 翻新 施工前后 改造对比 施工照片 装修对比 前后对比',means:'A room, a wall or a roof before the work and after it: what is shown, on which job, the two pictures, when the work began and ended, and who did it.',
  pages:[{id:'before_after'},{id:'entry',params:{fields:['title','job','area','photo_before','photo_after','started_on','finished_on','done_by','note']}},{id:'board',params:{by:'area'}},{id:'timeline',params:{date:'started_on'}},{id:'sheet',params:{fields:['title','job','area','started_on','finished_on','done_by']}}],
  definition:`class renovation_photo {
  @layer data
  @entries members
  @means "One view of one job, before the work and after it."
  title: text, required, searchable "What is shown: a room, a wall, a roof"
  job: text, indexed, searchable "The job or site it belongs to"
  area: text, indexed "kitchen, bathroom, living room, roof, facade or garden"
  photo_before: text "The picture before the work: a file kept here"
  photo_after: text "The picture after the work: a file kept here"
  started_on: date "The day the work began"
  finished_on: date "The day the work was done"
  done_by: text, indexed "Who did the work"
  note: text "What was done, in a few words"
}`},
 {id:'treatment_result',title:'Before and after results',also:'before and after results treatment results salon results hair colour teeth whitening skin care car detailing transformation portfolio 前后对比 效果对比 护理效果 美容效果 美发效果 术前术后 案例对比 效果图',means:'What a treatment did, as two pictures: whose, what was done, before and after, the day, who did it, and whether the client lets it be shown.',
  pages:[{id:'before_after'},{id:'entry',params:{fields:['client','treatment','before','after','treated_on','done_by','may_show','note']}},{id:'board',params:{by:'treatment'}},{id:'timeline',params:{date:'treated_on'}},{id:'sheet',params:{fields:['client','treatment','treated_on','done_by','may_show']}}],
  definition:`class treatment_result {
  @layer data
  @entries members
  @means "One treatment of one client, pictured before and after."
  client: text, required, searchable "Whose it is"
  treatment: text, indexed "What was done: a colour, a cut, whitening, a facial, a detail"
  before: text "The picture before: a file kept here"
  after: text "The picture after: a file kept here"
  treated_on: date "The day it was done"
  done_by: text, indexed "Who did it"
  may_show: flag, indexed "Whether the client lets it be shown to others"
  note: text "What was used, and what to do next time"
}`},
 {id:'org_position',title:'Positions',also:'positions org chart organisation chart organization chart posts roles reporting lines who reports to whom hierarchy job positions vacancies 岗位 职位 组织架构图 汇报关系 组织结构 岗位设置 编制 上下级',means:'The posts of an organisation and who each reports to: what the post is called, who holds it, the post above it, its department and where it is.',
  pages:[{id:'reporting'},{id:'tree'},{id:'entry',params:{fields:['title','holder','reports_to','department','location','grade','vacant','since']}},{id:'board',params:{by:'department'}},{id:'sheet',params:{fields:['title','holder','department','location','grade','vacant']}}],
  definition:`class org_position {
  @layer data
  @entries members
  @means "One post in an organisation."
  title: text, required, searchable "What the post is called"
  holder: text, searchable "Who holds it now (empty when nobody does)"
  reports_to: ref org_position "The post it reports to (empty at the top)"
  department: text, indexed "The department it is in"
  location: text, indexed "Where it is based"
  grade: text, indexed "junior, senior, lead, manager or director"
  vacant: flag, indexed "Whether nobody holds it"
  since: date "The day its holder took it"
}`},
 {id:'department',title:'Departments',also:'departments divisions org units business units teams company structure organisation structure branches offices 部门 事业部 组织架构 组织单元 科室 分公司 团队结构 机构设置',means:'The parts of an organisation and what each is part of: its name, the department above it, who leads it, where it is and how many people it has.',
  pages:[{id:'reporting'},{id:'tree'},{id:'entry',params:{fields:['name','part_of','kind','head','location','people','cost_centre','set_up_on']}},{id:'board',params:{by:'kind'}},{id:'sheet',params:{fields:['name','kind','head','location','people','cost_centre']}}],
  definition:`class department {
  @layer data
  @entries members
  @means "One part of an organisation."
  name: text, required, searchable "What it is called"
  part_of: ref department "The department it is part of (empty at the top)"
  kind: text, indexed "division, department, team, branch or office"
  head: text, searchable "Who leads it"
  location: text, indexed "Where it is"
  people: number "How many people work in it"
  cost_centre: text, indexed "Its code in the accounts"
  set_up_on: date "The day it was set up"
}`},
 {id:'agenda_item',title:'Agenda items',also:'agenda items meeting agenda running order points to discuss order of business topics for the meeting talking points 议程 会议议程 议题 会议议题 议程项 讨论事项 会议安排',means:'What a meeting is to go through, in order: the point, which meeting, its place, who leads it, how long it is given and what came of it.',
  pages:[{id:'ordering'},{id:'entry',params:{fields:['title','meeting','meeting_on','position','presenter','kind','minutes_allowed']}},{id:'checklist',params:{done:'done'}},{id:'board',params:{by:'meeting'}},{id:'sheet',params:{fields:['title','meeting','position','presenter','kind','minutes_allowed','done']}}],
  definition:`class agenda_item {
  @layer data
  @entries members
  @means "One point on the agenda of one meeting."
  title: text, required, searchable "What is to be talked about"
  meeting: text, indexed "The meeting it is for"
  meeting_on: date "The day of the meeting"
  position: number "Its place in the running order, 1 first"
  presenter: text, indexed "Who leads it"
  kind: text, indexed "to inform, to discuss or to decide"
  minutes_allowed: number "How long it is given, in minutes"
  done: flag, indexed "Whether it has been dealt with"
  outcome: text, searchable "What came of it"
}`},
 {id:'roadmap_item',title:'Roadmap',also:'roadmap priorities product roadmap backlog order what comes first ranked priorities plan for the year initiatives 路线图 产品路线图 优先级 优先级排序 规划 年度规划 待办排序 重点事项',means:'What is to be done, in the order it matters: each thing, its place in the order, what it belongs to, when it is meant for, how far it is and who owns it.',
  pages:[{id:'ordering'},{id:'entry',params:{fields:['title','theme','priority','quarter','status','owner','target_on','why']}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'target_on'}},{id:'sheet',params:{fields:['title','priority','theme','quarter','status','owner']}}],
  definition:`class roadmap_item {
  @layer data
  @entries members
  @means "One thing on the roadmap."
  title: text, required, searchable "What is to be done, in a line"
  theme: text, indexed "The larger aim it belongs to"
  priority: number "Its place in the order of what comes first, 1 the top"
  quarter: text, indexed "When it is meant for, as 2026 Q3"
  status: text, indexed "idea, planned, in progress, shipped or dropped"
  owner: text, indexed "Who sees it through"
  target_on: date "The day it is meant to be there"
  why: text, searchable "Why it matters, and to whom"
}`},
 {id:'parking_bay',title:'Parking bays',also:'parking bays parking spaces car park parking lot parking spots garage spaces staff parking visitor parking 车位 停车位 停车场 车位管理 车位分配 访客车位 车库',means:'The bays of a car park and which are taken: the number on the bay, its level, its kind, who has it and which vehicle stands on it.',
  pages:[{id:'seating'},{id:'entry',params:{fields:['bay','level','kind','taken','holder','plate','held_until','note']}},{id:'board',params:{by:'kind'}},{id:'sheet',params:{fields:['bay','level','kind','taken','holder','plate','held_until']}},{id:'cards'}],
  definition:`class parking_bay {
  @layer data
  @entries members
  @means "One bay of a car park."
  bay: text, required, searchable "The number on the bay"
  level: text, indexed "The level or zone it is on"
  kind: text, indexed "standard, wide, charging, motorcycle, visitor or disabled"
  taken: flag, indexed "Whether it is taken"
  holder: text, searchable "Who has it: a tenant, one of the staff, a visitor"
  plate: text, searchable "The plate of the vehicle that stands on it"
  held_until: date "The day it is held until"
  note: text "Anything more about it"
}`},
 {id:'locker',title:'Lockers',also:'lockers locker register changing room lockers staff lockers locker keys gym lockers school lockers cabinets 储物柜 更衣柜 储物柜管理 柜子分配 员工储物柜 寄存柜 钥匙柜',means:'Lockers and who has each: its number, the block it is in, its size, who holds it, since when and until when, and the state it is in.',
  pages:[{id:'seating'},{id:'entry',params:{fields:['locker_no','block','size','holder','given_on','due_on','condition','key_no','note']}},{id:'status_board'},{id:'periods'},{id:'sheet',params:{fields:['locker_no','block','size','holder','given_on','due_on','condition']}}],
  definition:`class locker {
  @layer data
  @entries members
  @means "One locker."
  locker_no: text, required, searchable "The number on the locker"
  block: text, indexed "The block or room it is in"
  size: text, indexed "small, medium or large"
  holder: text, searchable "Who has it (empty when it is free)"
  given_on: date "The day it was given"
  due_on: date "The day it is to be given back"
  condition: text, indexed "good, damaged or out of order"
  key_no: text "The number on its key"
  note: text "Anything more about it"
}`},
 {id:'league_entry',title:'League standings',also:'league standings league table ladder rankings tournament table teams points scoreboard season table 积分榜 联赛排名 排名表 排行榜 比赛积分 球队排名 赛季排名',means:'A league table: each team, the place it holds and the place it held before, its points, and what it played, won, drew and lost.',
  pages:[{id:'standings'},{id:'entry',params:{fields:['team','league','rank','last_rank','points','played','wins','draws','losses','updated_on']}},{id:'sheet',params:{fields:['team','league','rank','last_rank','points','played','wins','draws','losses']}},{id:'top',params:{value:'points',by:'team'}},{id:'board',params:{by:'league'}}],
  definition:`class league_entry {
  @layer data
  @entries members
  @means "One team's place in one league table."
  team: text, required, searchable "The team or the player"
  league: text, indexed "The league or the season it plays in"
  rank: number "The place it holds now, 1 the top"
  last_rank: number "The place it held before"
  points: number "Its points"
  played: number "How many games it played"
  wins: number "How many it won"
  draws: number "How many it drew"
  losses: number "How many it lost"
  updated_on: date "The day the table was brought up to date"
}`},
 {id:'sales_leaderboard',title:'Sales leaderboard',also:'sales leaderboard sales ranking top sellers sales league best sellers of the month sales contest rep ranking 销售排行榜 销售排名 业绩排名 销售龙虎榜 业绩榜 销冠 销售竞赛',means:'Who sold most, period by period: the seller, the place they hold and the place they held before, what they sold, how many sales they closed and what they were to sell.',
  pages:[{id:'standings'},{id:'entry',params:{fields:['seller','period','team','rank','previous_rank','sales','deals','target','as_of']}},{id:'sheet',params:{fields:['seller','period','team','rank','previous_rank','sales','deals','target']}},{id:'top',params:{value:'sales',by:'seller'}},{id:'board',params:{by:'team'}}],
  definition:`class sales_leaderboard {
  @layer data
  @entries members
  @means "One seller's place among the sellers in one period."
  seller: text, required, searchable "Who sold"
  period: text, indexed "The month or quarter that is counted, as 2026-03 or 2026 Q1"
  team: text, indexed "The team they sell in"
  rank: number "The place they hold now, 1 the top"
  previous_rank: number "The place they held the period before"
  sales: number "What they sold in the period, in money"
  deals: number "How many sales they closed"
  target: number "What they were to sell"
  as_of: date "The day it was counted"
}`},
 {id:'supplier_scorecard',title:'Supplier scorecards',also:'supplier scorecards supplier review vendor rating supplier evaluation vendor performance supplier assessment vendor scorecard 供应商评分 供应商考核 供应商评估 供应商评价 供应商绩效 供方评审 供应商打分',means:'How a supplier did in a period, judged on one scale: the quality of what came, whether it came on time, how they talk, whether it is worth the money, and all in all.',
  pages:[{id:'survey_scale'},{id:'entry',params:{fields:['supplier','period','quality','punctuality','communication','value_for_money','overall','reviewed_on','reviewed_by','comment']}},{id:'sheet',params:{fields:['supplier','period','quality','punctuality','communication','value_for_money','overall']}},{id:'top',params:{value:'overall',by:'supplier'}},{id:'timeline',params:{date:'reviewed_on'}}],
  definition:`class supplier_scorecard {
  @layer data
  @entries members
  @means "One review of one supplier for one period."
  supplier: text, required, indexed, searchable "Who is judged"
  period: text, indexed "The quarter or year that is judged, as 2026 Q1"
  quality: number "How good what they deliver is, 1 (poor) to 5 (very good)"
  punctuality: number "Whether it comes when promised, 1 (poor) to 5 (very good)"
  communication: number "How they answer and tell, 1 (poor) to 5 (very good)"
  value_for_money: number "Whether it is worth what it costs, 1 (poor) to 5 (very good)"
  overall: number "All in all, 1 (poor) to 5 (very good)"
  reviewed_on: date "The day they were judged"
  reviewed_by: text, indexed "Who judged them"
  comment: text, searchable "Why, and what they are asked to change"
}`},
 {id:'course_feedback',title:'Course feedback',also:'course feedback training feedback course evaluation workshop feedback happy sheet trainer rating training evaluation class survey 课程反馈 培训反馈 课程评价 培训评估 培训满意度 讲师评分 课后评价 课程评分',means:'What those who took a course made of it: which course and trainer, marks for how clear and how useful it was and how well the trainer knew it, and what to change.',
  pages:[{id:'survey_scale'},{id:'entry',params:{fields:['course','trainer','clarity','usefulness','knowledge','overall','would_recommend','given_on','comment']}},{id:'sheet',params:{fields:['course','trainer','clarity','usefulness','knowledge','overall','would_recommend']}},{id:'top',params:{value:'overall',by:'course'}},{id:'board',params:{by:'trainer'}}],
  definition:`class course_feedback {
  @layer data
  @entries members
  @means "One person's marks for one course they took."
  course: text, required, indexed, searchable "The course, by its name"
  trainer: text, indexed "Who gave it"
  clarity: number "How clear it was, 1 (poor) to 5 (very good)"
  usefulness: number "How much use it is for the work, 1 (poor) to 5 (very good)"
  knowledge: number "How well the trainer knew the subject, 1 (poor) to 5 (very good)"
  overall: number "All in all, 1 (poor) to 5 (very good)"
  would_recommend: flag, indexed "Whether they would tell others to take it"
  given_on: date "The day the marks were given"
  comment: text, searchable "What to keep and what to change"
}`},
 {id:'skills_matrix',title:'Skills matrix',also:'skills matrix competency matrix who can do what training matrix qualifications matrix cover who is trained cross-training 技能矩阵 技能表 资质矩阵 上岗资格 培训矩阵 多能工 技能盘点 持证情况',means:'Who can do what, a row for each person: whether they are trained in first aid, as a fire warden, on the forklift, in food hygiene, to hold the keys and to drive.',
  pages:[{id:'matrix'},{id:'entry',params:{fields:['person','team','first_aid','fire_warden','forklift','food_hygiene','key_holder','driver','reviewed_on']}},{id:'sheet',params:{fields:['person','team','first_aid','fire_warden','forklift','food_hygiene','key_holder','driver']}},{id:'board',params:{by:'team'}},{id:'cards'}],
  definition:`class skills_matrix {
  @layer data
  @entries members
  @means "What one person is trained and allowed to do."
  person: text, required, searchable "Who it is"
  team: text, indexed "The team or shift they work in"
  first_aid: flag "Whether they are trained in first aid"
  fire_warden: flag "Whether they are a fire warden"
  forklift: flag "Whether they may drive the forklift"
  food_hygiene: flag "Whether they are trained in food hygiene"
  key_holder: flag "Whether they may open and lock up"
  driver: flag "Whether they may drive the company's vehicles"
  reviewed_on: date "The day this was last gone through"
  note: text "What they are to learn next"
}`},
 {id:'closing_check',title:'Opening and closing checks',also:'opening and closing checks opening checklist closing checklist lock-up end of day checks shop opening store closing daily checks 开店检查 闭店检查 开关店检查 打烊检查 每日巡检 开档收档 营业前检查 下班检查',means:'The round made when a shop or a kitchen opens and when it closes: where, the day, by whom, and whether doors, alarm, till, fridges and lights were each seen to.',
  pages:[{id:'matrix'},{id:'entry',params:{fields:['location','day','round','checked_by','doors_checked','alarm_checked','till_counted','fridges_checked','lights_checked','problems']}},{id:'timeline',params:{date:'day'}},{id:'board',params:{by:'round'}},{id:'sheet',params:{fields:['location','day','round','checked_by','doors_checked','alarm_checked','till_counted']}}],
  definition:`class closing_check {
  @layer data
  @entries members
  @means "One round made at one place when it opened or closed."
  location: text, required, indexed, searchable "Which shop, kitchen or site"
  day: date, required "The day of the round"
  round: text, indexed "opening or closing"
  checked_by: text, indexed "Who made the round"
  doors_checked: flag "Whether the doors are as they should be: open to open, locked to close"
  alarm_checked: flag "Whether the alarm is as it should be: off to open, set to close"
  till_counted: flag "Whether the till was counted"
  fridges_checked: flag "Whether the fridges are shut and cold"
  lights_checked: flag "Whether the lights and the machines are as they should be"
  problems: text, searchable "What was found wrong"
}`},
 {id:'membership_plan',title:'Membership plans',also:'membership plans membership options tariffs gym memberships subscription plans pricing plans packages tiers passes 会员套餐 会员方案 会籍类型 会员价格 办卡方案 套餐价格 会员卡种 收费标准',means:'The memberships on offer and what each costs: its name, its kind, the price for each period, the fee to join, the shortest stay, and what comes with it.',
  pages:[{id:'price_list'},{id:'entry',params:{fields:['name','kind','price','period','joining_fee','min_months','available','valid_from','description']}},{id:'cards'},{id:'board',params:{by:'kind'}},{id:'sheet',params:{fields:['name','kind','price','period','joining_fee','min_months','available']}}],
  definition:`class membership_plan {
  @layer data
  @entries members
  @means "One membership on offer."
  name: text, required, searchable "What it is called"
  kind: text, indexed "individual, family, student, corporate or day pass"
  price: number "What it costs for each period"
  period: text, indexed "What the price is for: a month, a quarter, a year, a visit"
  joining_fee: number "What is paid once to join"
  min_months: number "The fewest months it is taken for"
  available: flag, indexed "Whether it can be taken out now"
  valid_from: date "The first day the price holds"
  description: text, searchable "What comes with it, and what does not"
}`},
 {id:'event_ticket',title:'Event tickets',also:'event tickets tickets admission entry passes concert tickets seat tickets box office ticket numbers door list 门票 活动门票 入场券 票务 电子票 演出票 检票 座位票',means:'The tickets given out for an event: whose each is, for which event and day, the number shown at the door, the seat, and whether it was let in.',
  pages:[{id:'tickets'},{id:'seating'},{id:'entry',params:{fields:['holder','event','event_date','ticket_no','kind','row','seat','section']}},{id:'checklist',params:{done:'checked_in'}},{id:'sheet',params:{fields:['holder','event','event_date','ticket_no','kind','row','seat','checked_in']}}],
  definition:`class event_ticket {
  @layer data
  @entries members
  @means "One ticket for one event."
  holder: text, required, searchable "Whose ticket it is"
  event: text, indexed, searchable "The event it is for"
  event_date: date "The day of the event"
  ticket_no: text, indexed, searchable "The number on the ticket, shown at the door"
  kind: text, indexed "standard, VIP, student, guest or staff"
  row: text "The row the seat is in"
  seat: text "The seat"
  section: text, indexed "The block of the hall it is in"
  checked_in: flag, indexed "Whether it was let in"
}`},
];
