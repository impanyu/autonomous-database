import type {ClassPack} from '../platform/application';
// Ready-made classes people fill in by hand, for the ways of showing that are read as shares, places and courses, or as
// a document: a market by segment and brand, what is left of those that began together, places period after period, a
// headcount counted out in pictures, one small chart for each figure, letters, certificates, work instructions, what
// changed release by release, abbreviations, packages to choose between. Each takes entries from members (@entries
// members) and names the pages of the page library that suit it (pagelib.ts); every one is checked by
// classes/tests/_entries_docs.mjs. No field is called version: the platform keeps that word for itself.
export const DOCS_ENTRIES:ClassPack[]=[
 {id:'market_share_entry',title:'Market shares',also:'market shares market share share of market competitors by segment brand share category share market map competitive landscape market size 市场份额 市场占有率 份额 竞品份额 细分市场 品牌份额 市场格局 竞争格局',means:'Who holds how much of a market: each brand in each segment, with what it sold in the period and where the figure is from.',
  pages:[{id:'mosaic'},{id:'entry',params:{fields:['brand','segment','period','sales','units','source','note']}},{id:'sheet',params:{fields:['brand','segment','period','sales','units']}},{id:'overtaking'},{id:'cross',params:{down:'brand',across:'segment',value:'sales'}}],
  definition:`class market_share_entry {
  @layer data
  @entries members
  @means "What one brand sold in one segment of a market in one period."
  brand: text, required, indexed, searchable "The brand or company whose share it is"
  segment: text, required, indexed "The part of the market: a product group, a price band, a kind of customer"
  period: text, indexed "The period counted, as 2026 or 2026 Q1"
  sales: number "What it sold in the segment in the period, in money"
  units: number "How many it sold"
  source: text "Where the figure is from: a report, a panel, an estimate"
  note: text "Anything to know about the figure"
}`},
 {id:'regional_sale',title:'Regional sales',also:'regional sales sales by region sales by product product mix territory sales sales breakdown revenue by region country sales 区域销售 分地区销售 各区销售额 产品结构 销售构成 地区销售 分区业绩 区域业绩',means:'What each product brought in in each region, month by month: the revenue, the units, what it was to bring in and how it was sold.',
  pages:[{id:'mosaic'},{id:'entry',params:{fields:['product','region','month','revenue','units','target','channel','note']}},{id:'sheet',params:{fields:['product','region','month','revenue','units','target']}},{id:'targets',params:{value:'revenue',target:'target'}},{id:'overtaking'}],
  definition:`class regional_sale {
  @layer data
  @entries members
  @means "What one product brought in in one region in one month."
  product: text, required, indexed, searchable "What was sold: a product or a product line"
  region: text, required, indexed "Where it was sold: a region, a country, a territory"
  month: text, indexed "The month counted, as 2026-03"
  revenue: number "What it brought in, in money"
  units: number "How many were sold"
  target: number "What it was to bring in"
  channel: text, indexed "How it was sold: shops, online, partners"
  note: text "Anything that explains the figure"
}`},
 {id:'retention_cohort',title:'Retention cohorts',also:'retention cohorts cohort analysis customer retention churn repeat customers still active survival curve subscribers kept renewal rate 留存 同期群 留存率 客户留存 流失率 复购率 续费率 群组分析 留存分析',means:'How many of those who began together are still there, month after month: the group, how long after its start, how many are left and how many orders they placed.',
  pages:[{id:'retention'},{id:'entry',params:{fields:['cohort','months_after','active','segment','orders','counted_on','note']}},{id:'sheet',params:{fields:['cohort','months_after','active','segment','orders']}},{id:'cross',params:{down:'cohort',across:'months_after',value:'active'}},{id:'bulk'}],
  definition:`class retention_cohort {
  @layer data
  @entries members
  @means "How many of one group that began together are still there, so many months after."
  cohort: text, required, indexed, searchable "The group that began together: the month they signed up, as 2026-03, or an intake"
  months_after: number, required "How many months after the start, 0 the start itself"
  active: number, required "How many of the group are still there in that month"
  segment: text, indexed "The kind of customer, or the plan, the group is of"
  orders: number "How many orders the group placed in that month"
  counted_on: date "The day it was counted"
  note: text "Anything that explains the figure"
}`},
 {id:'ranking_snapshot',title:'Rankings over time',also:'rankings ranking history rank tracking positions over time best sellers chart keyword rankings league positions top list week by week 排名记录 排名历史 排名跟踪 名次变化 畅销榜 关键词排名 榜单 历史排名',means:'Where things stood in a ranking, period after period: what is ranked, in which ranking, for which period and by how many points.',
  pages:[{id:'overtaking'},{id:'entry',params:{fields:['item','chart','period','points','unit','counted_on','note']}},{id:'sheet',params:{fields:['item','chart','period','points']}},{id:'top',params:{value:'points',by:'item'}},{id:'cross',params:{down:'item',across:'period',value:'points'}}],
  definition:`class ranking_snapshot {
  @layer data
  @entries members
  @means "What one thing scored in one ranking in one period."
  item: text, required, indexed, searchable "What is ranked: a product, a page, a team, a keyword"
  chart: text, indexed "Which ranking it is in: best sellers, search results, a league"
  period: text, required, indexed "The step it is counted for, as 2026-03 or 2026 week 12"
  points: number, required "What it is ranked by in that period: sales, points, visits"
  unit: text "What the points count"
  counted_on: date "The day it was counted"
  note: text "Anything that explains a jump or a fall"
}`},
 {id:'site_headcount',title:'Headcount by site',also:'headcount by site staff numbers people per office workforce by location staffing levels head count establishment open posts 各点人数 编制 人员编制 在岗人数 各分公司人数 员工人数 人力盘点 缺编',means:'How many people work at each site: the headcount, the posts not filled, what the budget allows, and who runs it.',
  pages:[{id:'pictogram'},{id:'entry',params:{fields:['name','region','headcount','open_posts','budgeted','manager','counted_on','note']}},{id:'tally',params:{count:'headcount'}},{id:'targets',params:{value:'headcount',target:'budgeted'}},{id:'top',params:{value:'headcount',by:'region'}}],
  definition:`class site_headcount {
  @layer data
  @entries members
  @means "How many people work at one site."
  name: text, required, searchable "What the site is called: an office, a shop, a plant, a depot"
  region: text, indexed "The region or country it is in"
  headcount: number, required "How many people work there"
  open_posts: number "How many posts are not filled"
  budgeted: number "How many posts the budget allows"
  manager: text "Who runs the site"
  counted_on: date "The day it was counted"
  note: text "Anything to know about the figure"
}`},
 {id:'school_class',title:'School classes',also:'school classes class sizes class list forms year groups homerooms class roll pupils per class teaching groups 班级 班级人数 班额 年级 班级名单 教学班 班主任 各班人数',means:'The classes of a school: what each is called, its year, who teaches it and where, how many students are in it and how many it has room for.',
  pages:[{id:'pictogram'},{id:'entry',params:{fields:['name','year_group','teacher','room','students','places','school_year','note']}},{id:'sheet',params:{fields:['name','year_group','teacher','room','students','places']}},{id:'tally',params:{count:'students'}},{id:'board',params:{by:'year_group'}}],
  definition:`class school_class {
  @layer data
  @entries members
  @means "One class of a school in one school year."
  name: text, required, searchable "What the class is called: 7B, Year 3 Blue"
  year_group: text, indexed "The year it is in"
  teacher: text, indexed "Who teaches it"
  room: text "The room it is taught in"
  students: number "How many students are in it"
  places: number "How many it has room for"
  school_year: text, indexed "The school year, as 2026/27"
  note: text "Anything to know about the class"
}`},
 {id:'kpi_reading',title:'Key figures',also:'kpi readings key figures metrics scorecard indicators performance figures monthly numbers kpi tracker dashboard figures 指标读数 关键指标 绩效指标 经营指标 指标跟踪 月度指标 核心数据 指标记录',means:'The figures a business watches, read off day by day or month by month: which figure, what it came to, what it was to reach and who answers for it.',
  pages:[{id:'small_charts'},{id:'entry',params:{fields:['metric','value','read_on','unit','target','owner','area','note']}},{id:'keyed',params:{amount:'value',fields:['metric','read_on']}},{id:'trend',params:{value:'value',date:'read_on'}},{id:'targets',params:{value:'value',target:'target'}}],
  definition:`class kpi_reading {
  @layer data
  @entries members
  @means "What one figure came to on one day."
  metric: text, required, indexed, searchable "Which figure it is: revenue, churn, on-time delivery"
  value: number, required "What it came to"
  read_on: date, required "The day it stands for"
  unit: text "What the value counts: percent, euros, days"
  target: number "What it was to reach"
  owner: text, indexed "Who answers for it"
  area: text, indexed "The part of the business it belongs to"
  note: text "What explains it"
}`},
 {id:'outgoing_letter',title:'Letters sent',also:'letters sent outgoing letters correspondence out mail log memos notices to tenants offer letters reference letters post book 发文 发函 信函 往来信函 外发信件 通知函 公函 发文登记 函件',means:'The letters and memos sent out: what each is about, whom it is to and where it goes, its words, who it is from and who signs, and the day it went.',
  pages:[{id:'letters'},{id:'entry',params:{fields:['subject','recipient','address','body','author','sent_on','signed_by','signatory_role','kind','our_ref']}},{id:'write',params:{body:'body'}},{id:'timeline',params:{date:'sent_on'}},{id:'board',params:{by:'kind'}}],
  definition:`class outgoing_letter {
  @layer data
  @entries members
  @means "One letter or memo sent to someone."
  subject: text, required, searchable "What it is about, in a line"
  recipient: text, required, indexed, searchable "Whom it is to"
  address: text "Where it goes: the address, on several lines"
  body: text, searchable "The words of the letter"
  author: text, indexed "Who it is from"
  sent_on: date "The day it was sent"
  signed_by: text "Who signs it"
  signatory_role: text "The role under the signature"
  kind: text, indexed "letter, memo, offer, notice, reminder or reference"
  our_ref: text "Our own reference on it"
}`},
 {id:'letter_template',title:'Letter templates',also:'letter templates standard letters form letters boilerplate mail merge templates model letters reminder letter offer letter template 信函模板 函件模板 标准信函 套用信函 模板 催款函模板 通知模板 范文',means:'The letters a business writes again and again, kept ready: what each is for, whom such a letter goes to, its words with the places to fill in, and who signs.',
  pages:[{id:'letters'},{id:'entry',params:{fields:['title','kind','addressee','body','signed_by','signatory_role','language','in_use','revised_on']}},{id:'write',params:{body:'body'}},{id:'answers'},{id:'board',params:{by:'kind'}}],
  definition:`class letter_template {
  @layer data
  @entries members
  @means "One letter kept ready to be filled in and sent."
  title: text, required, searchable "What the template is for, in a line"
  kind: text, indexed "offer, reminder, notice, reference, thanks or reply"
  addressee: text, indexed "Whom such a letter goes to: a customer, a tenant, an applicant"
  body: text, searchable "The words, with the places to fill in marked"
  signed_by: text "Who signs it"
  signatory_role: text "The role under the signature"
  language: text, indexed "The language it is written in"
  in_use: flag, indexed "Whether it is used now"
  revised_on: date "The day it was last changed"
}`},
 {id:'release_note',title:'Release notes',also:'release notes changelog what is new version history updates product updates patch notes change log 发布说明 更新日志 版本说明 版本记录 更新记录 新功能 更新内容 变更日志',means:'What changed in each release of a product, line by line: the change, the release it came in, whether it was added, changed, fixed or removed, and when it came out.',
  pages:[{id:'changelog'},{id:'entry',params:{fields:['change','release','kind','product','released_on','author','ticket','details']}},{id:'sheet',params:{fields:['change','release','kind','product','released_on']}},{id:'board',params:{by:'kind'}},{id:'timeline',params:{date:'released_on'}}],
  definition:`class release_note {
  @layer data
  @entries members
  @means "One change that came in one release."
  change: text, required, searchable "What changed, in a line"
  release: text, required, indexed "The release it came in, as 2.4 or 2026-05"
  kind: text, indexed "added, changed, fixed or removed"
  product: text, indexed "The product or the part of it the change is in"
  released_on: date "The day the release came out"
  author: text "Who made the change"
  ticket: text "The ticket or request it answers"
  details: text, searchable "More about it, for those who need it"
}`},
 {id:'document_revision',title:'Document revisions',also:'document revisions revision history document control amendments drawing revisions revision log controlled documents change record 文件修订 修订记录 文件版本 文控 图纸版本 修订历史 变更记录 受控文件',means:'The revisions of the documents a business keeps under control: which document, the revision, what changed, who revised and approved it, and when.',
  pages:[{id:'changelog'},{id:'entry',params:{fields:['title','revision','changes','revised_on','revised_by','approved_by','reason','file']}},{id:'attach',params:{file:'file',fields:['file','title','revision','changes','revised_on']}},{id:'timeline',params:{date:'revised_on'}},{id:'board',params:{by:'revised_by'}}],
  definition:`class document_revision {
  @layer data
  @entries members
  @means "One revision of one document."
  title: text, required, indexed, searchable "Which document: its title or its number"
  revision: text, required "The revision, as A, B or 3"
  changes: text "What changed, a line for each change"
  revised_on: date "The day it was revised"
  revised_by: text, indexed "Who revised it"
  approved_by: text "Who approved the revision"
  reason: text "Why it was revised"
  file: text "The revised document: a file kept here"
}`},
 {id:'award',title:'Awards',also:'awards prizes recognition employee of the month long service awards honours diplomas commendations certificates of merit 奖项 奖励 表彰 荣誉 获奖记录 优秀员工 奖状 荣誉证书 评优',means:'What was awarded to whom: the award, the day it was given and by whom, what it is for, and the number on its certificate.',
  pages:[{id:'certificates'},{id:'entry',params:{fields:['recipient','award','awarded_on','awarded_by','citation','certificate_no','category','presented']}},{id:'checklist',params:{done:'presented'}},{id:'timeline',params:{date:'awarded_on'}},{id:'board',params:{by:'category'}}],
  definition:`class award {
  @layer data
  @entries members
  @means "One award given to one person or team."
  recipient: text, required, indexed, searchable "Who it is given to"
  award: text, required, indexed "What it is: employee of the month, long service, a prize, a diploma"
  awarded_on: date "The day it was given"
  awarded_by: text "Who gives it: a person or a body"
  citation: text "What it is for, in a sentence or two"
  certificate_no: text "The number on the certificate"
  category: text, indexed "The kind of award: service, merit, sport, study"
  presented: flag, indexed "Whether it has been handed over"
}`},
 {id:'licence',title:'Licences and qualifications',also:'licences licenses qualifications certifications tickets held driving licence forklift licence professional registration credentials competency cards 证照 资格证 执照 上岗证 持证 资质证书 职业资格 证件管理 特种作业证',means:'The licences and qualifications people hold: who holds what, who issued it and when, its number, the day it runs out and whether the original was seen.',
  pages:[{id:'certificates'},{id:'entry',params:{fields:['holder','licence','issued_by','issued_on','expires_on','licence_no','document','verified']}},{id:'upcoming',params:{date:'expires_on'}},{id:'attach',params:{file:'document',fields:['document','holder','licence','issued_on','expires_on']}},{id:'board',params:{by:'licence'}}],
  definition:`class licence {
  @layer data
  @entries members
  @means "One licence or qualification one person holds."
  holder: text, required, indexed, searchable "Who holds it"
  licence: text, required, indexed "What it is: a forklift licence, a first aid certificate, a trade qualification"
  issued_by: text "Who issued it"
  issued_on: date "The day it was issued"
  expires_on: date "The day it runs out"
  licence_no: text "Its number"
  document: text "A scan of it: a file kept here"
  verified: flag, indexed "Whether someone has seen the original"
}`},
 {id:'work_instruction',title:'Work instructions',also:'work instructions standard operating procedures sop method statements set-up guides how to job cards standard work procedures 作业指导书 操作规程 标准作业程序 操作步骤 工艺卡 作业标准 操作手册 SOP',means:'How each job is done, step by step: what the job is, where it applies, the steps in order, what is needed, how long it should take and what to watch out for.',
  pages:[{id:'methods'},{id:'entry',params:{fields:['title','area','steps','tools','takes_minutes','hazards','owner','in_use','revised_on']}},{id:'cards'},{id:'board',params:{by:'area'}},{id:'browse'}],
  definition:`class work_instruction {
  @layer data
  @entries members
  @means "How one job is done."
  title: text, required, searchable "What the job is, in a line"
  area: text, indexed "Where it applies: a line, a machine, a department"
  steps: list "The steps, in order"
  tools: list "What is needed: tools, parts, protective gear"
  takes_minutes: number "How long it should take, in minutes"
  hazards: text "What to watch out for"
  owner: text, indexed "Who keeps it right"
  in_use: flag, indexed "Whether it is the one to follow now"
  revised_on: date "The day it was last changed"
}`},
 {id:'service_package',title:'Service packages',also:'service packages pricing plans price plans tiers bronze silver gold support plans care plans bundles subscription tiers 服务套餐 套餐 价格方案 定价方案 服务等级 基础版 专业版 订阅套餐 服务包',means:'The few packages a business sells its service in: what each is called and costs, for whom it is, what comes with it, and the one most should take.',
  pages:[{id:'plans'},{id:'entry',params:{fields:['name','price','period','tagline','includes','support','on_site','recommended','available']}},{id:'price_list'},{id:'matrix',params:{flags:['support','on_site','recommended','available']}},{id:'sheet',params:{fields:['name','price','period','tagline']}}],
  definition:`class service_package {
  @layer data
  @entries members
  @means "One package a service is sold in."
  name: text, required, searchable "What the package is called"
  price: number "What it costs for each period"
  period: text "What the price is for: a month, a year, a visit"
  tagline: text "For whom it is, in a line"
  includes: list "What comes with it, a line each"
  support: flag "Whether help by phone comes with it"
  on_site: flag "Whether visits on site come with it"
  recommended: flag, indexed "Whether it is the one most should take"
  available: flag, indexed "Whether it can be taken out now"
}`},
 {id:'abbreviation',title:'Abbreviations',also:'abbreviations acronyms short forms initialisms codes and meanings what it stands for jargon list 缩写 缩略语 简称 缩写词 代码含义 行话 全称 缩写表',means:'The abbreviations a team uses and what each stands for: the letters, the words in full, what it means here, and the subject it belongs to.',
  pages:[{id:'glossary'},{id:'entry',params:{fields:['abbreviation','stands_for','description','area','language','checked']}},{id:'sheet',params:{fields:['abbreviation','stands_for','area','language']}},{id:'bulk'},{id:'checklist',params:{done:'checked'}}],
  definition:`class abbreviation {
  @layer data
  @entries members
  @means "One abbreviation, and what it stands for."
  abbreviation: text, required, searchable "The letters, as they are written"
  stands_for: text, required, searchable "The words it stands for, in full"
  description: text, searchable "What it means here, in plain words"
  area: text, indexed "The subject it belongs to: finance, IT, medicine, shipping"
  language: text, indexed "The language it is used in"
  checked: flag, indexed "Whether someone who knows has checked it"
}`},
];
