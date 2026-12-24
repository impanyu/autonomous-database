import type {ClassPack} from '../platform/application';
// Ready-made classes people fill in by hand, for looking after people, teaching them and running what a community
// shares: who was seen and what they take, what a class is taught and how it did, who gives their time or their
// money, who belongs and what they owe. Each takes entries from members (@entries members) and names the pages of
// the page library that suit it (pagelib.ts); every one is checked by classes/tests/_entries_care.mjs.
export const CARE_ENTRIES:ClassPack[]=[
 {id:'patient_visit',title:'Patient visits',also:'patient visits consultations clinic notes encounters medical record surgery vet visit case notes 就诊记录 病历 门诊记录 看诊 问诊 诊疗记录 复诊 病人',means:'Each time a patient was seen: who, the day, by whom, why they came, what was found and done, and when they come again.',
  pages:[{id:'entry',params:{fields:['patient','seen_on','seen_by','reason','findings','treatment','notes','follow_up_on']}},{id:'timeline',params:{date:'seen_on'}},{id:'upcoming',params:{date:'follow_up_on'}},{id:'write',params:{body:'notes'}},{id:'sheet',params:{fields:['patient','seen_on','seen_by','reason','follow_up_on']}}],
  definition:`class patient_visit {
  @layer data
  @entries members
  @means "One time one patient was seen."
  patient: text, required, searchable "Who was seen"
  seen_on: date, required "The day they were seen"
  seen_by: text, indexed "Who saw them"
  reason: text, indexed "check-up, illness, injury, follow-up, vaccination or advice"
  findings: text, searchable "What was found"
  treatment: text, searchable "What was done or prescribed"
  fee: number "What the visit cost"
  follow_up_on: date "The day they come again"
  notes: text, searchable "What they said, and anything to remember"
}`},
 {id:'medication_log',title:'Medication log',also:'medication log medicine chart pills doses tablets mar drug round prescriptions taken 用药记录 服药 吃药 给药 药物记录 服药提醒 用药登记 药单',means:'Medicine given or taken, dose by dose: which, to whom, when, how much, by whom, and whether it was taken.',
  pages:[{id:'entry',params:{fields:['medicine','person','given_at','dose','quantity','given_by','note']}},{id:'checklist',params:{done:'taken'}},{id:'timeline',params:{date:'given_at'}},{id:'sheet',params:{fields:['medicine','person','given_at','dose','taken','given_by']}},{id:'tally',params:{count:'quantity'}}],
  definition:`class medication_log {
  @layer data
  @entries members
  @means "One dose of one medicine for one person."
  medicine: text, required, searchable "Which medicine"
  person: text, indexed, searchable "Who takes it"
  given_at: date, required "When it was due or taken"
  dose: text "How much, as prescribed: 500 mg, two drops"
  quantity: number "How many tablets, millilitres or puffs"
  taken: flag, indexed "Whether it was taken"
  given_by: text, indexed "Who gave it"
  note: text "Why it was missed, or how it was borne"
}`},
 {id:'symptom_log',title:'Symptom log',also:'symptoms symptom diary pain diary headache migraine flare how I feel health journal 症状记录 症状 病情记录 头痛日记 疼痛 不适 发作记录 身体状况',means:'How someone felt, day by day: the symptom, how bad, how long, what may have set it off.',
  pages:[{id:'entry',params:{fields:['symptom','day','severity','part_of_day','hours','trigger','note']}},{id:'trend',params:{date:'day',value:'severity'}},{id:'timeline',params:{date:'day'}},{id:'sheet',params:{fields:['symptom','day','severity','hours','trigger']}},{id:'steady',params:{date:'day',value:'severity'}}],
  definition:`class symptom_log {
  @layer data
  @entries members
  @means "One symptom felt on one day."
  symptom: text, required, searchable "What was felt: headache, cough, nausea, pain in the knee"
  person: text, indexed "Who felt it, where the log is kept for more than one"
  day: date, required "The day it was felt"
  severity: number "How bad, 1 (slight) to 10 (the worst)"
  part_of_day: text, indexed "When in the day: morning, afternoon, evening, night"
  hours: number "How long it lasted, in hours"
  trigger: text, indexed "What may have set it off: food, weather, stress, effort"
  note: text "What helped, and anything else"
}`},
 {id:'care_note',title:'Care notes',also:'care notes daily notes carers home care nursing notes resident handover wellbeing elderly 护理记录 照护记录 护理日志 看护 养老 交班记录 护工 陪护',means:'What carers write about the people they look after: who, the day and shift, how they were, what they ate, and what the next shift should know.',
  pages:[{id:'entry',params:{fields:['person','day','shift','mood','meals','note','needs_follow_up']}},{id:'write',params:{body:'note'}},{id:'timeline',params:{date:'day'}},{id:'cross',params:{down:'mood',across:'shift'}},{id:'board',params:{by:'mood'}}],
  definition:`class care_note {
  @layer data
  @entries members
  @means "One carer's note about one person for one shift."
  person: text, required, searchable "Whom the note is about"
  day: date, required "The day it is about"
  shift: text, indexed "morning, afternoon or night"
  mood: text, indexed "well, calm, low, restless or unwell"
  meals: text "What they ate and drank"
  note: text, searchable "How the shift went, and what the next should know"
  written_by: text, indexed "Who wrote it"
  needs_follow_up: flag, indexed "Whether someone has to look at it"
}`},
 {id:'allergy_record',title:'Allergies',also:'allergies allergy list intolerances dietary needs anaphylaxis epipen medical alerts reactions 过敏 过敏记录 过敏史 过敏原 忌口 食物过敏 药物过敏 饮食禁忌',means:'What people must not eat, take or touch: who, the allergen, how bad the reaction is, what to do, and the doctor\'s letter.',
  pages:[{id:'entry',params:{fields:['person','allergen','kind','severity','reaction','action','carries_medicine']}},{id:'sheet',params:{fields:['person','allergen','kind','severity','carries_medicine']}},{id:'board',params:{by:'severity'}},{id:'cross',params:{down:'kind',across:'severity'}},{id:'attach',params:{file:'document',fields:['document','person','allergen','severity']}}],
  definition:`class allergy_record {
  @layer data
  @entries members
  @means "One thing one person is allergic to."
  person: text, required, searchable "Who has it"
  allergen: text, required, indexed, searchable "What they react to: nuts, milk, penicillin, latex, bee stings"
  kind: text, indexed "food, medicine, insect, material or other"
  severity: text, indexed "mild, moderate or severe"
  reaction: text "What happens to them"
  action: text "What to do when it happens"
  carries_medicine: flag, indexed "Whether they carry medicine for it"
  confirmed_on: date "The day a doctor confirmed it"
  document: text "The doctor's letter: a file kept here"
}`},
 {id:'vaccination',title:'Vaccinations',also:'vaccinations vaccines immunisation immunization jabs shots booster vaccine record pets 疫苗 接种记录 疫苗接种 打疫苗 预防针 免疫 加强针 接种证',means:'Vaccines given: to whom, which, which dose, the day, when the next is due, and the certificate.',
  pages:[{id:'entry',params:{fields:['person','vaccine','dose','given_on','due_on','given_by','batch','note']}},{id:'upcoming',params:{date:'due_on'}},{id:'timeline',params:{date:'given_on'}},{id:'attach',params:{file:'document',fields:['document','person','vaccine','given_on']}},{id:'sheet',params:{fields:['person','vaccine','dose','given_on','due_on']}}],
  definition:`class vaccination {
  @layer data
  @entries members
  @means "One dose of one vaccine given to one person or animal."
  person: text, required, searchable "Who was vaccinated"
  vaccine: text, required, indexed "Which vaccine"
  dose: text, indexed "first, second, third or booster"
  given_on: date "The day it was given"
  due_on: date "The day the next dose is due"
  given_by: text "Who gave it, or where"
  batch: text "The batch number on the vial"
  document: text "The certificate: a file kept here"
  note: text "How it was borne"
}`},
 {id:'first_aid_log',title:'First aid log',also:'first aid accident book injuries treatment bumps school nurse sick bay medical room 急救记录 受伤登记 医务室 意外伤害 处置记录 校医 伤情 包扎',means:'First aid given: to whom, when and where, what the injury was, what was done, where they went after, and whether someone was told.',
  pages:[{id:'entry',params:{fields:['person','happened_at','area','injury','treatment','treated_by','outcome','told','details']}},{id:'timeline',params:{date:'happened_at'}},{id:'board',params:{by:'injury'}},{id:'cross',params:{down:'injury',across:'area'}},{id:'sheet',params:{fields:['person','happened_at','injury','treated_by','outcome','told']}}],
  definition:`class first_aid_log {
  @layer data
  @entries members
  @means "One time first aid was given to one person."
  person: text, required, searchable "Who was treated"
  happened_at: date, required "When it happened"
  injury: text, indexed "cut, burn, bump, sprain, faint, sting or other"
  area: text, indexed "Where it happened: playground, kitchen, workshop, pitch"
  treatment: text "What was done"
  treated_by: text, indexed "Who gave the first aid"
  outcome: text, indexed "back to work or class, sent home, to a doctor or to hospital"
  told: flag, indexed "Whether family or a manager was told"
  details: text, searchable "How it came about"
}`},
 {id:'grant_application',title:'Grant applications',also:'grants grant applications funding bids funders proposals foundation fundraising pipeline award 资助申请 基金申请 项目申报 经费申请 课题申报 拨款 申报书 资助',means:'Money asked of funders: for what, from whom, how much, the deadline, where it stands, what was awarded, and the application itself.',
  pages:[{id:'entry',params:{fields:['title','funder','amount','due_on','owner','status','notes']}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'due_on'}},{id:'stages',params:{by:'status',value:'amount'}},{id:'attach',params:{file:'file',fields:['file','title','funder','amount','due_on']}}],
  definition:`class grant_application {
  @layer data
  @entries members
  @means "One request for money made to one funder."
  title: text, required, searchable "What the money is for, in a line"
  funder: text, indexed, searchable "Who is asked"
  status: text, indexed "idea, being written, sent, won, refused or reported on"
  amount: number "How much is asked for"
  awarded: number "How much was given"
  due_on: date "The day it has to be in"
  sent_on: date "The day it was sent"
  owner: text, indexed "Who writes it"
  file: text "The application: a file kept here"
  notes: text, searchable "What the funder wants, and what they said"
}`},
 {id:'lesson_plan',title:'Lesson plans',also:'lesson plans teaching plan scheme of work lessons teacher planner curriculum unit plan 教案 备课 教学计划 课程设计 教学设计 课时计划 授课计划 教学安排',means:'Lessons a teacher plans: the subject and class, the day, what pupils should learn, the plan step by step, and whether it was taught.',
  pages:[{id:'entry',params:{fields:['title','subject','class_group','day','minutes','objectives','body','materials']}},{id:'write',params:{body:'body'}},{id:'upcoming',params:{date:'day'}},{id:'checklist',params:{done:'taught'}},{id:'reader'},{id:'board',params:{by:'subject'}}],
  definition:`class lesson_plan {
  @layer data
  @entries members
  @means "The plan of one lesson."
  title: text, required, searchable "What the lesson is about, in a line"
  subject: text, indexed "The subject it belongs to"
  class_group: text, indexed "The class it is taught to"
  day: date "The day it is taught"
  minutes: number "How long it lasts, in minutes"
  objectives: text, searchable "What pupils should know or be able to do after it"
  body: text, searchable "The plan itself, step by step"
  materials: list "What is needed: books, sheets, equipment"
  taught: flag, indexed "Whether it was taught"
}`},
 {id:'attendance_mark',title:'Attendance',also:'attendance register roll call present absent late truancy class register sign in sheet 考勤 点名 出勤 签到表 缺勤 迟到 出勤记录 点名册',means:'Who was there: each pupil or member on each day, present or not, how late, and why.',
  pages:[{id:'entry',params:{fields:['student','day','class_group','status','present','minutes_late','reason']}},{id:'checklist',params:{done:'present'}},{id:'sheet',params:{fields:['student','day','class_group','status','present','minutes_late']}},{id:'cross',params:{down:'class_group',across:'status'}},{id:'board',params:{by:'status'}}],
  definition:`class attendance_mark {
  @layer data
  @entries members
  @means "One person on one day: there or not."
  student: text, required, searchable "Whose mark it is"
  day: date, required "The day it is for"
  class_group: text, indexed "The class or group"
  status: text, indexed "present, late, away with word or away without"
  present: flag, indexed "Whether they were there"
  minutes_late: number "How many minutes late"
  reason: text "Why they were away or late"
  marked_by: text, indexed "Who took the register"
}`},
 {id:'grade_entry',title:'Grades',also:'grades marks gradebook scores results report card exam results assessment transcript 成绩 成绩单 分数 成绩登记 考试成绩 成绩册 评分 测验',means:'Marks given for work: whose, in which subject, for what, the score and what it is out of, the grade, and a comment.',
  pages:[{id:'entry',params:{fields:['student','course','assessment','score','out_of','grade','marked_on','term','comment']}},{id:'sheet',params:{fields:['student','course','assessment','score','out_of','grade']}},{id:'ratings',params:{score:'score'}},{id:'spread',params:{value:'score',by:'course'}},{id:'cross',params:{down:'course',across:'grade'}}],
  definition:`class grade_entry {
  @layer data
  @entries members
  @means "One mark for one piece of one student's work."
  student: text, required, searchable "Whose mark it is"
  course: text, indexed "The subject or course it is in"
  assessment: text "What was marked: a test, an essay, the term"
  score: number "The points reached"
  out_of: number "The most points there were"
  grade: text, indexed "The grade, as a letter or a word"
  marked_on: date "The day it was marked"
  term: text, indexed "The term it counts for"
  comment: text, searchable "What the teacher said of it"
}`},
 {id:'homework_task',title:'Homework',also:'homework assignments school work coursework due dates set work study planner worksheets 作业 家庭作业 布置作业 作业登记 作业清单 功课 课后作业 交作业',means:'Work set to be done at home: what, in which subject, for which class, due when, the worksheet, and whether it is done.',
  pages:[{id:'checklist',params:{done:'done'}},{id:'entry',params:{fields:['title','subject','class_group','set_on','due_on','minutes','details']}},{id:'upcoming',params:{date:'due_on'}},{id:'attach',params:{file:'attachment',fields:['attachment','title','subject','due_on']}},{id:'board',params:{by:'subject'}}],
  definition:`class homework_task {
  @layer data
  @entries members
  @means "One piece of homework."
  title: text, required, searchable "What is to be done, in a line"
  subject: text, indexed "The subject it is for"
  class_group: text, indexed "The class it is set for"
  done: flag, indexed "Whether it is done"
  set_on: date "The day it was set"
  due_on: date "The day it is to be handed in"
  minutes: number "How long it should take, in minutes"
  attachment: text "The worksheet, or the work handed in: a file kept here"
  details: text, searchable "What is asked, in full"
}`},
 {id:'tutoring_session',title:'Tutoring sessions',also:'tutoring sessions private lessons tuition coaching music lessons tutor pupils lesson log 家教 补课 一对一 辅导 课时记录 陪练 上课记录 私教',means:'Lessons given one to one: to whom, in what, when, how long, what was covered, the fee and whether it was paid, and when the next is.',
  pages:[{id:'entry',params:{fields:['student','course','starts_at','minutes','tutor','covered','fee','next_on']}},{id:'upcoming',params:{date:'next_on'}},{id:'checklist',params:{done:'paid'}},{id:'money',params:{date:'starts_at',amount:'fee'}},{id:'timeline',params:{date:'starts_at'}}],
  definition:`class tutoring_session {
  @layer data
  @entries members
  @means "One lesson given to one student."
  student: text, required, searchable "Who was taught"
  course: text, indexed "What was taught: the subject or the instrument"
  starts_at: date, required "When the lesson began"
  minutes: number "How long it lasted, in minutes"
  tutor: text, indexed "Who taught"
  covered: text, searchable "What was gone through"
  fee: number "What the lesson costs"
  paid: flag, indexed "Whether it was paid"
  next_on: date "The day of the next lesson"
  notes: text, searchable "How it went, and what to practise"
}`},
 {id:'permission_slip',title:'Permission slips',also:'permission slips consent forms parental consent trip consent waiver sign off guardian 家长同意书 同意书 回执 知情同意 家长签字 活动回执 授权书 签字确认',means:'A parent\'s or guardian\'s yes to something: for whom, for what and when, who signed, a number for the day, and the signature.',
  pages:[{id:'entry',params:{fields:['student','activity','activity_on','signed_by','contact','allowed','note']}},{id:'draw',params:{file:'signature',fields:['signature','student','activity','signed_by']}},{id:'checklist',params:{done:'allowed'}},{id:'upcoming',params:{date:'activity_on'}},{id:'sheet',params:{fields:['student','activity','activity_on','signed_by','allowed']}}],
  definition:`class permission_slip {
  @layer data
  @entries members
  @means "One person's leave to take part in one thing, signed by who answers for them."
  student: text, required, searchable "Whom it is for"
  activity: text, required, indexed "What is allowed: the museum trip, swimming, photographs"
  activity_on: date "The day it takes place"
  signed_by: text "The parent or guardian who signed"
  contact: text "A number to ring on the day"
  allowed: flag, indexed "Whether they said yes"
  signed_on: date "The day it was signed"
  signature: text "The signature: drawn here"
  note: text "Anything the leaders should know"
}`},
 {id:'student',title:'Students',also:'students pupils class list roster enrolment enrollment learners school register trainees 学生 学生名单 学员 花名册 学生档案 班级名单 学籍 学员登记',means:'The pupils of a school or a course: who they are, their class, who answers for them and how to reach them.',
  pages:[{id:'entry',params:{fields:['name','class_group','year','guardian','phone','email','birthday','notes']}},{id:'directory'},{id:'sheet',params:{fields:['name','class_group','year','guardian','phone','active']}},{id:'board',params:{by:'class_group'}},{id:'attach',params:{file:'photo',fields:['photo','name','class_group']}}],
  definition:`class student {
  @layer data
  @entries members
  @means "One pupil of a school or a course."
  name: text, required, searchable "Their name"
  class_group: text, indexed "The class they are in"
  year: text, indexed "The year or level they are in"
  guardian: text "Who answers for them"
  phone: text "A phone number for them or their guardian"
  email: text "An email address for them or their guardian"
  birthday: date "Their birthday"
  enrolled_on: date "The day they joined"
  active: flag, indexed "Whether they still attend"
  photo: text "A picture of them: a file kept here"
  notes: text, searchable "What teachers should know"
}`},
 {id:'library_loan',title:'Library loans',also:'library loans lending library borrowed books book loans due back overdue borrowers toy library 借书 借阅 图书借阅 借书登记 还书 图书馆 借阅记录 逾期',means:'Books and other things a library lent: what, to whom, the day, when it is due back and whether it came back.',
  pages:[{id:'entry',params:{fields:['title','author','copy_no','borrower','lent_on','due_on','note']}},{id:'checklist',params:{done:'returned'}},{id:'upcoming',params:{date:'due_on'}},{id:'board',params:{by:'kind'}},{id:'sheet',params:{fields:['title','borrower','lent_on','due_on','returned','renewals']}}],
  definition:`class library_loan {
  @layer data
  @entries members
  @means "One book or other thing a library lent to one borrower."
  title: text, required, searchable "What was lent"
  author: text, searchable "Who wrote it, for a book"
  copy_no: text "The number on the copy"
  kind: text, indexed "book, magazine, game, toy, film or instrument"
  borrower: text, indexed, searchable "Who has it"
  lent_on: date "The day it was lent"
  due_on: date "The day it is due back"
  returned: flag, indexed "Whether it came back"
  renewals: number "How many times the loan was made longer"
  note: text "The state it is in, and anything else"
}`},
 {id:'volunteer',title:'Volunteers',also:'volunteers helpers volunteer list volunteer hours rota charity helpers stewards marshals 志愿者 义工 志愿者名单 志愿服务 志愿时长 公益 志工 义工登记',means:'People who give their time: who they are, what they help with, when they can, what they are good at, and the hours they gave.',
  pages:[{id:'entry',params:{fields:['name','role','phone','email','availability','skills','notes']}},{id:'directory'},{id:'tally',params:{count:'hours'}},{id:'board',params:{by:'role'}},{id:'sheet',params:{fields:['name','role','phone','availability','hours','active']}}],
  definition:`class volunteer {
  @layer data
  @entries members
  @means "One person who gives their time."
  name: text, required, searchable "Their name"
  role: text, indexed "What they help with: driving, the shop, teaching, events"
  phone: text "Their phone number"
  email: text "Their email address"
  availability: text, indexed "When they can: weekdays, evenings, weekends"
  skills: list "What they are good at"
  hours: number "The hours they gave so far"
  joined_on: date "The day they began"
  active: flag, indexed "Whether they still help"
  notes: text, searchable "What to know about working with them"
}`},
 {id:'donation',title:'Donations',also:'donations gifts donors giving fundraising offerings collection tithes gift aid receipts 捐款 捐赠 善款 捐赠记录 募捐 捐款登记 功德 捐物',means:'What people gave: who, the day, how much or what, how it came, what it is for, and whether a receipt went out.',
  pages:[{id:'entry',params:{fields:['donor','given_on','amount','currency','kind','channel','campaign','note']}},{id:'money',params:{date:'given_on',amount:'amount'}},{id:'monthly',params:{date:'given_on',value:'amount'}},{id:'checklist',params:{done:'receipt_sent'}},{id:'top',params:{value:'amount',by:'campaign'}}],
  definition:`class donation {
  @layer data
  @entries members
  @means "One gift from one giver."
  donor: text, required, searchable "Who gave"
  given_on: date, required "The day it was given"
  amount: number, required "How much, or what the goods are worth"
  currency: text "The currency, as a three-letter code"
  kind: text, indexed "money, goods or time"
  channel: text, indexed "How it came: cash, transfer, card, cheque or online"
  campaign: text, indexed "What it was given for"
  receipt_sent: flag, indexed "Whether a receipt or a thank-you went out"
  receipt: text "The receipt: a file kept here"
  note: text "What was given in goods, and anything the giver asked"
}`},
 {id:'membership_fee',title:'Membership fees',also:'membership fees dues subscriptions subs club fees annual fee who has paid arrears 会费 会费缴纳 缴费记录 年费 社团会费 党费 收费登记 欠费',means:'What members owe and paid: who, for which period, how much, due when, and whether it came in.',
  pages:[{id:'entry',params:{fields:['member','period','amount','due_on','channel','note']}},{id:'checklist',params:{done:'paid'}},{id:'upcoming',params:{date:'due_on'}},{id:'money',params:{date:'due_on',amount:'amount'}},{id:'cross',params:{down:'period',across:'paid'}}],
  definition:`class membership_fee {
  @layer data
  @entries members
  @means "One member's fee for one period."
  member: text, required, searchable "Who owes it"
  period: text, indexed "The period it is for, as 2027 or 2027 spring"
  amount: number, required "How much"
  due_on: date "The day it is due"
  paid: flag, indexed "Whether it came in"
  paid_on: date "The day it came in"
  channel: text, indexed "How it was paid: cash, transfer, card or online"
  collected_by: text "Who took it"
  note: text "Anything agreed: a reduction, paying in parts"
}`},
 {id:'club_member',title:'Club members',also:'club members membership list society association team roster congregation choir members register 社团成员 会员名单 俱乐部 协会成员 成员名单 队员 社员 入会',means:'The people of a club or society: who they are, what they do in it, their team, how to reach them, and when their membership renews.',
  pages:[{id:'entry',params:{fields:['name','role','team','phone','email','joined_on','renews_on','emergency_contact','notes']}},{id:'directory'},{id:'upcoming',params:{date:'renews_on'}},{id:'sheet',params:{fields:['name','role','team','phone','renews_on','active']}},{id:'cards'}],
  definition:`class club_member {
  @layer data
  @entries members
  @means "One member of a club or society."
  name: text, required, searchable "Their name"
  role: text, indexed "What they are in it: member, committee, coach, treasurer"
  team: text, indexed "The team or section they are in"
  phone: text "Their phone number"
  email: text "Their email address"
  joined_on: date "The day they joined"
  renews_on: date "The day their membership renews"
  active: flag, indexed "Whether they are a member now"
  emergency_contact: text "Whom to ring if something happens"
  photo: text "A picture of them: a file kept here"
  notes: text, searchable "What to know about them"
}`},
];
