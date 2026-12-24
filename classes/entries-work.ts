// Ready-made classes people enter themselves, for work and teams: projects and what moves them along, who works
// when, what waits for a yes, who is hired and taught, what is written down for everyone, and what went wrong.
// Each is one everyday scenario; the pages named with it are the ones that take the entry first.
import type {ClassPack} from '../platform/application';
export const WORK_ENTRIES:ClassPack[]=[
 {id:'project',title:'Projects',also:'projects programmes initiatives portfolio plan budget owner 项目 项目管理 立项 项目清单 预算 负责人',means:'The projects a team runs: what each is for, who owns it, when it runs, what it may cost, and where it stands.',pages:[{id:'entry',params:{fields:['name','summary','owner','status','start_on','due_on','budget','parent']}},{id:'board'},{id:'schedule'},{id:'targets'},{id:'upcoming'},{id:'tree'}],
  definition:`class project {
  @layer data
  @entries members
  @means "One project a team runs."
  name: text, required, searchable "What the project is called"
  summary: text, searchable "What it is for, in a few lines"
  status: text, indexed "planned, under way, on hold, done or dropped"
  owner: text, indexed "Who answers for it"
  start_on: date "The day it starts"
  due_on: date "The day it is to be finished"
  spent: number "What it has cost so far"
  budget: number "What it may cost in all"
  parent: ref project "The larger project it is part of (empty at the top)"
}`},
 {id:'milestone',title:'Milestones',also:'milestones deliverables deadlines checkpoints release dates 里程碑 节点 交付 截止日期 关键节点',means:'The points a project has to reach: what, by when, who sees to it, and whether it was reached.',with:['project'],pages:[{id:'checklist'},{id:'entry',params:{fields:['title','project','due_on','owner','note']}},{id:'upcoming'},{id:'timeline'},{id:'workload'}],
  definition:`class milestone {
  @layer data
  @entries members
  @means "One point a project has to reach by a day."
  title: text, required, searchable "What is to be reached"
  done: flag, indexed "Whether it was reached"
  due_on: date "The day it is to be reached"
  completed_on: date "The day it was reached (empty until then)"
  owner: text, indexed "Who sees to it"
  project: ref project "The project it belongs to"
  note: text "Anything more about it"
}`},
 {id:'sprint_task',title:'Sprint tasks',also:'sprint tasks kanban board scrum backlog stories assignee estimate 迭代 冲刺 看板 任务 敏捷 排期 工时 指派',means:'The tasks of a team working in sprints: what, who has it, where it stands, when it is due, and how long it should take.',with:['project'],pages:[{id:'board'},{id:'entry',params:{fields:['title','details','assignee','priority','sprint','due_on','estimate','project']}},{id:'sheet',params:{fields:['title','status','assignee','due_on','estimate','hours_spent']}},{id:'upcoming'},{id:'targets'}],
  definition:`class sprint_task {
  @layer data
  @entries members
  @means "One task on a team's board."
  title: text, required, searchable "What is to be done, in a line"
  status: text, indexed "to do, doing, in review or done"
  assignee: text, indexed "Who has it"
  sprint: text, indexed "The sprint it is in, by its name"
  priority: text "high, normal or low"
  due_on: date "The day it is due"
  hours_spent: number "Hours worked on it so far"
  estimate: number "Hours it should take"
  details: text, searchable "What is needed, in full"
  project: ref project "The project it belongs to"
}`},
 {id:'bug_report',title:'Bug reports',also:'bugs defects issues errors crash report qa testing 缺陷 故障 问题反馈 报错 测试 提bug',means:'What people found broken: what happens, how bad it is, who has it, and whether it is fixed.',pages:[{id:'entry',params:{fields:['title','details','expected','area','severity','attachment']}},{id:'attach',params:{fields:['attachment','title','details','severity']}},{id:'board'},{id:'workload'},{id:'cross'}],
  definition:`class bug_report {
  @layer data
  @entries members
  @means "One thing someone found broken."
  title: text, required, searchable "What is wrong, in a line"
  details: text, searchable "What happens, and the steps that show it"
  expected: text "What should have happened"
  status: text, indexed "new, confirmed, being fixed, fixed or not a bug"
  severity: text, indexed "blocker, major, minor or cosmetic"
  area: text, indexed "The part it is in"
  assignee: text "Who has it"
  reported_on: date "The day it was reported"
  resolved_on: date "The day it was fixed (empty while open)"
  attachment: text "A screenshot or a log: a file kept here"
}`},
 {id:'risk',title:'Risk register',also:'risks risk register likelihood impact mitigation owner assessment 风险 风险登记 风险清单 风险评估 可能性 影响 应对措施',means:'What could go wrong: how likely, how bad, who watches it, and what is done about it.',pages:[{id:'entry',params:{fields:['title','details','category','likelihood','impact','owner','mitigation','next_review']}},{id:'sheet',params:{fields:['title','likelihood','impact','owner','status','next_review']}},{id:'board'},{id:'upcoming'},{id:'cross'}],
  definition:`class risk {
  @layer data
  @entries members
  @means "One thing that could go wrong, and what is done about it."
  title: text, required, searchable "What could go wrong, in a line"
  details: text, searchable "How it would come about and what it would cost"
  status: text, indexed "open, watched, happened or closed"
  category: text, indexed "people, money, schedule, supplier, legal, technical or other"
  owner: text, indexed "Who watches it"
  likelihood: number "How likely, 1 (rare) to 5 (almost sure)"
  impact: number "How bad if it happens, 1 (slight) to 5 (severe)"
  mitigation: text, searchable "What is done to make it less likely or less bad"
  next_review: date "The day it is looked at again"
}`},
 {id:'okr',title:'Objectives and key results',also:'okr objectives key results goals targets kpi quarter progress 目标 关键结果 绩效 指标 季度目标 进度 完成率',means:'What a team aims at and how it will know: each objective, the key results under it, the number aimed at and the number reached.',pages:[{id:'entry',params:{fields:['title','kind','parent','owner','period','target','unit','due_on']}},{id:'targets'},{id:'tally',params:{count:'current'}},{id:'tree'},{id:'upcoming'}],
  definition:`class okr {
  @layer data
  @entries members
  @means "An objective, or a key result under one."
  title: text, required, searchable "What is aimed at, in a line"
  kind: text, indexed "objective or key result"
  owner: text, indexed "Who answers for it"
  period: text, indexed "The period it is for, as 2027 Q1"
  current: number "The number reached so far"
  target: number "The number aimed at"
  unit: text "What the numbers count: percent, customers, days"
  due_on: date "The day it is measured"
  parent: ref okr "The objective it is under (empty for an objective)"
  note: text "How it is going, in a line"
}`},
 {id:'standup_update',title:'Stand-up updates',also:'standup stand-up daily update scrum check-in blockers status 站会 每日站会 日报 晨会 进展 阻塞',means:'What each person says at the daily stand-up: what they did, what they will do, and what is in their way.',pages:[{id:'entry',params:{fields:['person','team_name','day','did','will_do','blockers','blocked']}},{id:'questionnaire',params:{fields:['person','team_name','day','did','will_do','blockers','blocked']}},{id:'timeline'},{id:'board'}],
  definition:`class standup_update {
  @layer data
  @entries members
  @means "One person's update for one day."
  person: text, required, searchable "Whose update it is"
  team_name: text, indexed "The team they are in"
  day: date, required "The day it is for"
  did: text, searchable "What they did since the last one"
  will_do: text, searchable "What they will do next"
  blockers: text, searchable "What is in their way"
  blocked: flag, indexed "Whether they are stuck and need help"
}`},
 {id:'shift',title:'Shifts',also:'shifts rota roster schedule duty who works when cover 排班 班表 值班 轮班 班次 考勤',means:'Who works when: the person, the post, the place, and from when to when.',pages:[{id:'entry',params:{fields:['person','position','site','starts_at','ends_at','hours','note']}},{id:'sheet',params:{fields:['person','position','site','starts_at','ends_at','hours']}},{id:'schedule'},{id:'upcoming'},{id:'cross'}],
  definition:`class shift {
  @layer data
  @entries members
  @means "One stretch of work one person is down for."
  person: text, required, searchable "Who works it"
  position: text, indexed "The post they fill: till, kitchen, front desk"
  site: text, indexed "Where they work it"
  starts_at: date "When it starts"
  ends_at: date "When it ends"
  hours: number "How many hours it is"
  confirmed: flag "Whether the person has said yes to it"
  note: text "Anything more about it"
}`},
 {id:'leave_request',title:'Leave requests',also:'leave request vacation holiday sick day time off absence approval 请假 休假 年假 病假 事假 调休 审批',means:'Days off people ask for: who, what kind, from when to when, and whether it was agreed.',pages:[{id:'entry',params:{fields:['person','kind','starts_on','ends_on','days','reason','covered_by']}},{id:'schedule'},{id:'board'},{id:'upcoming'},{id:'overview'}],
  definition:`class leave_request {
  @layer data
  @entries members
  @means "One request for days off."
  person: text, required, searchable "Who asks"
  status: text, indexed "asked, agreed, refused or withdrawn"
  kind: text, indexed "annual, sick, personal, parental, unpaid or other"
  starts_on: date, required "The first day away"
  ends_on: date "The last day away"
  days: number "How many working days it is"
  reason: text "Why, where one is given"
  covered_by: text "Who looks after their work meanwhile"
  approver: text, indexed "Who agrees to it"
}`},
 {id:'purchase_request',title:'Purchase requests',also:'purchase request requisition buy order procurement approval budget 采购申请 采购 请购 购买 审批 预算',means:'What people ask to buy: what, from whom, for how much, who agrees, and where it stands.',pages:[{id:'entry',params:{fields:['title','reason','supplier','amount','currency','due_on','approver','attachment']}},{id:'attach',params:{fields:['attachment','title','supplier','amount']}},{id:'board'},{id:'stages',params:{value:'amount'}},{id:'upcoming'}],
  definition:`class purchase_request {
  @layer data
  @entries members
  @means "One thing someone asks to buy."
  title: text, required, searchable "What is to be bought"
  reason: text, searchable "What it is for"
  status: text, indexed "asked, approved, ordered, received or refused"
  requester: text, indexed "Who asks"
  approver: text, indexed "Who has to agree"
  supplier: text "Who it is bought from"
  amount: number, required "What it costs"
  currency: text "The currency, as a three-letter code"
  requested_on: date "The day it was asked"
  due_on: date "The day it is needed by"
  attachment: text "The quote: a file kept here"
}`},
 {id:'approval',title:'Approvals',also:'approvals sign-off sign off permission yes no pending authorize 审批 批准 签字 待审批 同意 驳回 流程',means:'Things waiting for a yes or a no: what is asked, who asks, who answers, and what the answer was.',pages:[{id:'entry',params:{fields:['title','details','asked_by','approver','due_on']}},{id:'board'},{id:'upcoming'},{id:'workload'},{id:'browse'}],
  definition:`class approval {
  @layer data
  @entries members
  @means "One thing that waits for a yes or a no."
  title: text, required, searchable "What is asked, in a line"
  details: text, searchable "What it is about, in full"
  status: text, indexed "waiting, approved or refused"
  approver: text, indexed "Who answers"
  asked_by: text, indexed "Who asks"
  asked_on: date "The day it was asked"
  due_on: date "The day an answer is needed by"
  closed_on: date "The day it was answered (empty while waiting)"
  answer: text "What the approver said"
}`},
 {id:'contract',title:'Contracts',also:'contracts agreements renewal expiry counterparty signed legal 合同 协议 续约 到期 签约 合同管理 台账',means:'The contracts a company holds: with whom, what for, what it is worth, when it runs and renews, and the signed paper.',pages:[{id:'attach',params:{fields:['file','title','party','kind','value','starts_on','ends_on']}},{id:'entry',params:{fields:['title','party','kind','value','currency','starts_on','ends_on','renews_on','auto_renews','owner','notes']}},{id:'upcoming',params:{date:'ends_on'}},{id:'schedule'},{id:'sheet',params:{fields:['title','party','value','ends_on','renews_on','status']}},{id:'board'}],
  definition:`class contract {
  @layer data
  @entries members
  @means "One contract, and the days that matter in it."
  title: text, required, searchable "What the contract is, in a line"
  party: text, indexed "Who it is with"
  status: text, indexed "draft, signed, running, ended or cancelled"
  kind: text, indexed "sales, purchase, lease, service, employment, confidentiality or other"
  value: number "What it is worth in all"
  currency: text "The currency, as a three-letter code"
  starts_on: date "The day it starts"
  ends_on: date "The day it ends"
  renews_on: date "The day it renews, or has to be renewed by"
  auto_renews: flag "Whether it renews by itself"
  owner: text "Who looks after it"
  file: text "The signed contract: a file kept here"
  notes: text, searchable "What to remember about it"
}`},
 {id:'vendor',title:'Vendors',also:'vendors suppliers providers partners procurement contacts 供应商 厂商 供货商 服务商 合作方 供应商名录',means:'Who a company buys from: what they supply, who to talk to, how good they are, and where they are.',pages:[{id:'entry',params:{fields:['name','category','contact','email','phone','web_address','country','location','notes']}},{id:'sheet',params:{fields:['name','category','contact','email','phone','status']}},{id:'rate'},{id:'cards'},{id:'map'},{id:'overview'}],
  definition:`class vendor {
  @layer data
  @entries members
  @means "One company or person things are bought from."
  name: text, required, searchable "What they are called"
  category: text, indexed "What they supply: materials, software, logistics, services"
  status: text, indexed "active, on trial or stopped"
  contact: text "Who to talk to there"
  email: text "Their email address"
  phone: text "Their phone number"
  web_address: text "Their website"
  country: text, indexed "The country they are in"
  location: place "Where they are"
  rating: number "How good they are, 1 (poor) to 5 (very good)"
  notes: text, searchable "What to know about working with them"
}`},
 {id:'job_applicant',title:'Job applicants',also:'applicants candidates recruiting hiring pipeline resume cv talent 应聘者 候选人 招聘 简历 面试 人才库 求职',means:'People who applied for a job: who, for which role, how far along they are, how they rate, and their resume.',pages:[{id:'entry',params:{fields:['name','role','email','phone','source','applied_on','file','notes']}},{id:'attach',params:{fields:['file','name','role','email']}},{id:'board'},{id:'rate'},{id:'directory'},{id:'stages'}],
  definition:`class job_applicant {
  @layer data
  @entries members
  @means "One person who applied for a job."
  name: text, required, searchable "Their name"
  stage: text, indexed "applied, screened, interview, offer, hired or turned down"
  role: text, indexed "The job they applied for"
  source: text, indexed "How they came: referral, job board, agency, website"
  email: text "Their email address"
  phone: text "Their phone number"
  applied_on: date "The day they applied"
  rating: number "How they rate so far, 1 (poor) to 5 (very good)"
  file: text "Their resume: a file kept here"
  notes: text, searchable "What to remember about them"
}`},
 {id:'interview_note',title:'Interview notes',also:'interview notes feedback scorecard hiring candidate assessment 面试记录 面试评价 面评 面试反馈 候选人评估',means:'What an interviewer made of a candidate: who, for which job, the strong and weak points, a mark, and a verdict.',pages:[{id:'entry',params:{fields:['candidate','position','round','interviewer','held_on','strengths','concerns','rating','verdict']}},{id:'write'},{id:'rate'},{id:'timeline'},{id:'cross'}],
  definition:`class interview_note {
  @layer data
  @entries members
  @means "One interviewer's notes on one interview."
  candidate: text, required, searchable "Who was interviewed"
  position: text, indexed "The job they are seen for"
  verdict: text, indexed "hire, maybe or no"
  round: text, indexed "phone screen, first, second, final"
  interviewer: text, indexed "Who held it"
  held_on: date "The day it was held"
  rating: number "The mark, 1 (poor) to 5 (very good)"
  strengths: text, searchable "What spoke for them"
  concerns: text, searchable "What spoke against"
  notes: text, searchable "What was asked and said"
}`},
 {id:'onboarding_step',title:'Onboarding steps',also:'onboarding new hire checklist first day induction joiner setup 入职 新员工 入职清单 入职流程 入职引导 报到',means:'What has to be done for each newcomer: the step, for whom, who does it, by when, and whether it is done.',pages:[{id:'checklist'},{id:'entry',params:{fields:['title','newcomer','category','owner','due_on','note']}},{id:'sheet',params:{fields:['title','newcomer','owner','due_on','done']}},{id:'board'},{id:'upcoming'}],
  definition:`class onboarding_step {
  @layer data
  @entries members
  @means "One thing to be done for one newcomer."
  title: text, required, searchable "What is to be done"
  newcomer: text, indexed "Who it is for"
  done: flag, indexed "Whether it is done"
  category: text, indexed "papers, equipment, accounts, introductions or training"
  owner: text, indexed "Who does it"
  due_on: date "The day it is due"
  note: text "Anything more about it"
}`},
 {id:'training_record',title:'Training records',also:'training courses certificates learning compliance expiry skills 培训 培训记录 证书 课程 学习 资质 到期',means:'The training people took: who, which course, when, whether they passed, and when it has to be taken again.',pages:[{id:'entry',params:{fields:['person','course','provider','completed_on','expires_on','hours','cost','passed','document']}},{id:'attach',params:{fields:['document','person','course','completed_on','expires_on']}},{id:'upcoming'},{id:'sheet',params:{fields:['person','course','completed_on','expires_on','hours','passed']}},{id:'overview'}],
  definition:`class training_record {
  @layer data
  @entries members
  @means "One course one person took."
  person: text, required, searchable "Who took it"
  course: text, indexed "The course, by its name"
  provider: text, indexed "Who gave it"
  completed_on: date "The day it was finished"
  expires_on: date "The day it has to be taken again by"
  hours: number "How many hours it took"
  cost: number "What it cost"
  passed: flag, indexed "Whether they passed"
  document: text "The certificate: a file kept here"
  note: text "Anything more about it"
}`},
 {id:'policy_document',title:'Policies and handbook',also:'policies handbook wiki rules procedures guidelines manual knowledge base 制度 规章 员工手册 规定 流程 知识库 文档',means:'The rules and how-tos of a company, written as pages under pages: the title, the text, the section it is in, and who keeps it.',pages:[{id:'wiki'},{id:'write'},{id:'tree'},{id:'answers'},{id:'reader'},{id:'entry',params:{fields:['title','section','parent','owner','effective_on','next_review','body']}},{id:'upcoming'}],
  definition:`class policy_document {
  @layer data
  @entries members
  @means "One page of a company's rules or handbook."
  title: text, required, searchable "What the page is called"
  body: text, searchable "The text of the page"
  section: text, indexed "The section it is in: people, money, safety, IT"
  status: text, indexed "draft, in force or withdrawn"
  owner: text, indexed "Who keeps it right"
  parent: ref policy_document "The page it sits under (empty at the top)"
  effective_on: date "The day it comes into force"
  next_review: date "The day it is looked at again"
}`},
 {id:'announcement',title:'Announcements',also:'announcements notices news bulletin memo company update 公告 通知 通告 公司新闻 公示 内部消息',means:'What a company tells its people: the headline, the text, who it is for, and until when it matters.',pages:[{id:'entry',params:{fields:['title','body','audience','category','posted_on','expires_on','pinned']}},{id:'write'},{id:'reader'},{id:'timeline',params:{date:'posted_on'}},{id:'answers'}],
  definition:`class announcement {
  @layer data
  @entries members
  @means "One thing told to everyone, or to a group."
  title: text, required, searchable "The headline"
  body: text, searchable "What is told, in full"
  audience: text, indexed "Who it is for: everyone, a team, a site"
  category: text, indexed "news, people, change, event or reminder"
  author: text "Who tells it"
  posted_on: date "The day it was posted"
  expires_on: date "The day it stops mattering"
  pinned: flag "Whether it is kept at the top"
}`},
 {id:'visitor_log',title:'Visitor log',also:'visitors guests sign in sign out reception front desk badge 访客 来访登记 访客登记 前台 签到 来访',means:'Who came to visit: who they are, whom they came to see, when they came and whether they have left.',pages:[{id:'entry',params:{fields:['name','company','host','purpose','arrived_at','badge','note']}},{id:'checklist',params:{done:'signed_out'}},{id:'sheet',params:{fields:['name','company','host','arrived_at','left_at','badge']}},{id:'timeline',params:{date:'arrived_at'}},{id:'overview'}],
  definition:`class visitor_log {
  @layer data
  @entries members
  @means "One visit by one person."
  name: text, required, searchable "The visitor's name"
  company: text, indexed "Where they come from"
  host: text, indexed "Whom they came to see"
  purpose: text, indexed "meeting, delivery, interview, repair or other"
  arrived_at: date "When they came"
  left_at: date "When they left"
  signed_out: flag, indexed "Whether they have left"
  badge: text "The number of the badge they were given"
  note: text "Anything more about the visit"
}`},
 {id:'incident',title:'Incidents',also:'incidents accidents near miss safety outage security report 事故 事件 安全事故 隐患 事故报告 故障 上报',means:'What went wrong and when: what happened, how bad, where, what was done, and whether it is settled.',pages:[{id:'entry',params:{fields:['title','details','kind','severity','happened_on','site','location','people_affected','reported_by','photo']}},{id:'attach',params:{fields:['photo','title','details','severity','happened_on']}},{id:'checklist',params:{done:'resolved'}},{id:'map'},{id:'timeline',params:{date:'happened_on'}},{id:'workload'}],
  definition:`class incident {
  @layer data
  @entries members
  @means "One thing that went wrong."
  title: text, required, searchable "What happened, in a line"
  details: text, searchable "What happened, in full"
  severity: text, indexed "low, medium, high or critical"
  kind: text, indexed "injury, near miss, damage, outage, security or other"
  site: text, indexed "The building, floor or room"
  happened_on: date "When it happened"
  resolved_on: date "The day it was settled (empty while open)"
  resolved: flag, indexed "Whether it is settled"
  location: place "Where it happened"
  people_affected: number "How many people it touched"
  reported_by: text "Who reported it"
  action: text, searchable "What was done about it"
  photo: text "A photo of it: a file kept here"
}`},
 {id:'change_request',title:'Change requests',also:'change request change control rfc scope change release approval rollback 变更申请 变更 变更管理 需求变更 上线申请 发布 回滚',means:'Changes people ask to make to something that runs: what, why, how risky, when, and where it stands.',pages:[{id:'entry',params:{fields:['title','details','reason','kind','risk_level','planned_on','rollback','approver']}},{id:'board'},{id:'upcoming'},{id:'workload'},{id:'cross'}],
  definition:`class change_request {
  @layer data
  @entries members
  @means "One change someone asks to make."
  title: text, required, searchable "What is to be changed, in a line"
  details: text, searchable "What will be done, step by step"
  reason: text, searchable "Why it is needed"
  status: text, indexed "asked, approved, scheduled, done, rolled back or refused"
  risk_level: text, indexed "low, medium or high"
  kind: text, indexed "standard, normal or emergency"
  requester: text "Who asks"
  approver: text "Who has to agree"
  requested_on: date "The day it was asked"
  planned_on: date "The day it is to be made"
  completed_on: date "The day it was made (empty until then)"
  rollback: text "How it is undone if it goes wrong"
}`},
];
