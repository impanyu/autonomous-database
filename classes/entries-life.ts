import type {ClassPack} from '../platform/application';
// Classes people fill in themselves, for their own life, what they know and what they learn: a wiki, bookmarks,
// books read, flashcards, recipes, habits, workouts, a budget, trips, the people they know, the things they own.
// Each is one everyday scenario; its fields are named so that the pages of the page library fit it as they are
// (a date to look ahead to, a yes/no to tick, a number to count, a long text to write, a file to drop).
export const LIFE_ENTRIES:ClassPack[]=[
 {id:'wiki_page',title:'Wiki pages',also:'wiki knowledge base pages handbook docs manual articles how-to 维基 知识库 百科 文档 手册 词条 页面',means:'Pages of a shared wiki: a title, the text, the section it is in, the page it sits under, and the pages it points to.',pages:[{id:'wiki'},{id:'write'},{id:'tree'},{id:'reader'},{id:'board'},{id:'capture'}],
  definition:`class wiki_page {
  @layer data
  @entries members
  @means "One page of a wiki: something worth writing down once so it is not explained again."
  title: text, required, searchable "What the page is about, in a line"
  body: text, searchable "The page itself"
  section: text, indexed "The part of the wiki it belongs to: how-to, people, tools, rules"
  parent: ref wiki_page "The page it sits under (empty at the top)"
  status: text, indexed "draft, published or out of date"
  tags: list "Words to find it by"
  links: list "Titles of other pages it points to"
  checked_on: date "The day it was last read through and found right"
}`},
 {id:'topic',title:'Topics',also:'topics subjects themes interests areas categories follow 主题 话题 专题 分类 领域 关注 兴趣',means:'Subjects someone follows, to put notes and readings under: a name, what it covers, the wider topic it belongs to.',pages:[{id:'wiki'},{id:'entry'},{id:'tree'},{id:'checklist',params:{done:'following'}},{id:'answers'},{id:'cards'}],
  definition:`class topic {
  @layer data
  @entries members
  @means "A subject someone follows and gathers notes and readings under."
  name: text, required, searchable "What the subject is called"
  summary: text, searchable "What it covers, and what is known so far"
  parent: ref topic "The wider topic it belongs to (empty at the top)"
  area: text, indexed "The field it is in: work, science, money, health, hobby"
  following: flag, indexed "Whether it is still followed"
  tags: list "Words to find it by"
  since: date "The day it was taken up"
}`},
 {id:'bookmark',title:'Bookmarks',also:'bookmarks favourites favorites saved links urls websites link collection 书签 收藏夹 网址 链接 收藏 常用网站',means:'Addresses of the web worth keeping: the link, what it is, the folder it is filed in, and tags.',pages:[{id:'clip'},{id:'sheet'},{id:'board'},{id:'checklist',params:{done:'visited'}}],
  definition:`class bookmark {
  @layer data
  @entries members
  @means "The address of a page someone wants to find again."
  title: text, searchable "What the page is, in a line"
  url: text, required "The address of the page"
  folder: text, indexed "The folder it is filed in: work, recipes, travel, tools"
  tags: list "Words to find it by"
  why: text, searchable "Why it was kept"
  visited: flag, indexed "Whether it has been gone back to"
  saved_on: date "The day it was kept"
}`},
 {id:'highlight',title:'Highlights',also:'highlights quotes excerpts passages annotations kindle notes underline 摘抄 划线 摘录 金句 书摘 引用 批注',means:'Passages kept from something read: the words, where they are from, and what the reader thought.',pages:[{id:'entry',params:{fields:['text','title','author','my_note','url']}},{id:'voices'},{id:'wall',params:{fields:['text','title','author']}},{id:'timeline'}],
  definition:`class highlight {
  @layer data
  @entries members
  @means "A passage someone kept from a book, an article or a talk."
  title: text, searchable "What it is from: the book, the article, the talk"
  text: text, searchable "The passage, word for word"
  author: text, indexed "Who wrote or said it"
  url: text "The address of the page it is from, when there is one"
  page_number: number "The page of the book it is on"
  my_note: text, searchable "What the reader thought of it"
  tags: list "Words to find it by"
  kept_on: date "The day it was kept"
}`},
 {id:'book_log',title:'Books read',also:'books reading log book list read finished to read bookshelf review 读书笔记 书单 已读 在读 想读 读书记录 书架 书评',means:'Books someone read or means to read: the title, the author, where it stands, a mark, and notes.',pages:[{id:'entry',params:{fields:['title','author','status','started','finished','rating','notes']}},{id:'board',params:{by:'status'}},{id:'rate',params:{score:'rating'}},{id:'write',params:{body:'notes'}},{id:'sheet'}],
  definition:`class book_log {
  @layer data
  @entries members
  @means "One book in someone's reading: read, being read, or meant to be."
  title: text, required, searchable "The title of the book"
  author: text, searchable "Who wrote it"
  status: text, indexed "to read, reading, finished or given up"
  genre: text, indexed "What kind of book: novel, history, science, business"
  rating: number "The mark given, 1 (poor) to 5 (very good)"
  pages: number "How many pages it has"
  started: date "The day it was begun"
  finished: date "The day it was finished"
  notes: text, searchable "What it says, and what the reader made of it"
}`},
 {id:'flashcard',title:'Flashcards',also:'flashcards cards deck memorise memorize spaced repetition anki vocabulary quiz revision 抽认卡 记忆卡 单词卡 背单词 间隔重复 复习 卡片',means:'Cards to learn by heart: a question on the front, the answer on the back, the deck, and when to look at it next.',pages:[{id:'entry',params:{fields:['front','back','deck','hint','next_review']}},{id:'sheet'},{id:'upcoming',params:{date:'next_review'}},{id:'tally',params:{count:'times_right'}},{id:'checklist',params:{done:'learned'}}],
  definition:`class flashcard {
  @layer data
  @entries members
  @means "One card to learn: what is asked, and the answer."
  front: text, required, searchable "What is asked: a word, a question, a date"
  back: text, searchable "The answer"
  deck: text, indexed "The deck it is in: Spanish verbs, anatomy, capitals"
  hint: text "A word to help when stuck"
  next_review: date "The day to look at it again"
  times_right: number "How many times it was answered right"
  times_wrong: number "How many times it was answered wrong"
  learned: flag, indexed "Whether it is known by heart"
}`},
 {id:'course_note',title:'Course notes',also:'course notes lecture notes class study school university lesson mooc 课堂笔记 课程笔记 听课 讲义 学习笔记 上课 网课',means:'Notes taken in a course: the course, the lecture, the day, and what was said.',pages:[{id:'write'},{id:'capture',params:{fields:['title','course','lecture','day','body']}},{id:'reader'},{id:'timeline'},{id:'checklist',params:{done:'reviewed'}}],
  definition:`class course_note {
  @layer data
  @entries members
  @means "The notes of one lecture or lesson of a course."
  title: text, required, searchable "What the lecture was about, in a line"
  course: text, indexed "The course it belongs to"
  lecture: text "Which lecture: its number or its name"
  day: date "The day of the lecture"
  body: text, searchable "The notes themselves"
  tags: list "Words to find it by"
  reviewed: flag, indexed "Whether the notes were gone over afterwards"
}`},
 {id:'research_source',title:'Research sources',also:'sources citations references papers bibliography literature review articles zotero 文献 参考文献 引用 论文 资料来源 文献综述 书目',means:'Things read for a piece of research: the title, who wrote it, the year, where it appeared, the file, what it says and how much it matters.',pages:[{id:'entry',params:{fields:['title','authors','year','venue','url','summary','rating','status']}},{id:'attach',params:{fields:['file','title','authors','year']}},{id:'clip'},{id:'board',params:{by:'status'}},{id:'reader'}],
  definition:`class research_source {
  @layer data
  @entries members
  @means "A paper, a book or a report someone draws on in their research."
  title: text, searchable "Its title"
  authors: text, searchable "Who wrote it, as it is cited"
  year: number "The year it came out"
  venue: text, indexed "Where it appeared: the journal, the conference, the publisher"
  status: text, indexed "to read, read or cited"
  url: text "The address where it is read"
  file: text "The paper itself: a file kept here"
  summary: text, searchable "What it says, in the reader's words"
  rating: number "How much it matters to the work, 1 (little) to 5 (central)"
  tags: list "Words to find it by"
  added_on: date "The day it was added"
}`},
 {id:'glossary_term',title:'Glossary',also:'glossary terms definitions vocabulary dictionary jargon abbreviations 术语 词汇表 名词解释 定义 缩写 术语表 词典',means:'Words a team or a learner uses, and what each means.',pages:[{id:'entry',params:{fields:['term','description','section','example','same_as']}},{id:'answers'},{id:'sheet'},{id:'board',params:{by:'section'}}],
  definition:`class glossary_term {
  @layer data
  @entries members
  @means "One word or short phrase, and what it means here."
  term: text, required, searchable "The word or phrase"
  description: text, searchable "What it means, in plain words"
  section: text, indexed "The subject it belongs to: finance, law, product, medicine"
  example: text "A sentence that uses it"
  same_as: list "Other words that mean the same"
  checked: flag, indexed "Whether someone who knows has checked the meaning"
}`},
 {id:'recipe',title:'Recipes',also:'recipes cooking cookbook dishes meals kitchen baking ingredients 菜谱 食谱 做菜 烹饪 家常菜 烘焙 配料',means:'Dishes someone cooks: what goes in, the steps, how long it takes, how many it feeds, a photo and a mark.',pages:[{id:'entry',params:{fields:['title','course','ingredients','body','minutes','servings']}},{id:'write'},{id:'attach',params:{file:'photo',fields:['photo','title','course']}},{id:'gallery'},{id:'rate',params:{score:'rating'}}],
  definition:`class recipe {
  @layer data
  @entries members
  @means "How one dish is made."
  title: text, searchable "What the dish is called"
  course: text, indexed "When it is eaten: breakfast, main, side, dessert, drink"
  ingredients: list "What goes in, each with how much"
  body: text, searchable "The steps, in order"
  minutes: number "How long it takes, in minutes"
  servings: number "How many people it feeds"
  rating: number "How good it turned out, 1 (poor) to 5 (very good)"
  photo: text "A photo of the dish: a file kept here"
  url: text "The address it was found at, when it came from the web"
  tags: list "Words to find it by"
}`},
 {id:'habit_log',title:'Habit log',also:'habits habit tracker streak daily routine check in 习惯 打卡 习惯养成 每日打卡 坚持 自律 签到',means:'A habit kept day by day: which habit, the day, whether it was done, and how many times.',pages:[{id:'checklist'},{id:'tally'},{id:'entry'},{id:'sheet'},{id:'trend'}],
  definition:`class habit_log {
  @layer data
  @entries members
  @means "One day of one habit: done or not, and how much."
  habit: text, required, searchable "The habit: read, walk, no sugar, practise piano"
  day: date "The day it is about"
  done: flag, indexed "Whether it was done that day"
  count: number "How many times, minutes or pages that day"
  part_of_day: text, indexed "When in the day: morning, afternoon, evening"
  note: text "Anything worth remembering about that day"
}`},
 {id:'workout',title:'Workouts',also:'workouts exercise training fitness gym running cycling swimming sport log 健身 运动 锻炼 训练 跑步 骑行 游泳 运动记录',means:'Exercise someone did: the day, what kind, how long, how far, and how it went.',pages:[{id:'entry',params:{fields:['title','day','kind','minutes','distance_km','notes']}},{id:'sheet'},{id:'trend'},{id:'monthly'},{id:'timeline'}],
  definition:`class workout {
  @layer data
  @entries members
  @means "One session of exercise."
  title: text, required, searchable "What was done, in a line: morning run, leg day"
  day: date "The day it was done"
  kind: text, indexed "run, walk, ride, swim, weights, yoga or other"
  minutes: number "How long it lasted, in minutes"
  distance_km: number "How far, in kilometres"
  effort: number "How hard it felt, 1 (easy) to 5 (all out)"
  notes: text "How it went"
}`},
 {id:'health_reading',title:'Health readings',also:'health readings measurements weight blood pressure heart rate sleep glucose temperature body 健康记录 体重 血压 心率 血糖 体温 睡眠 测量',means:'Measurements someone takes of their own body: the day, what was measured, the figure and its unit.',pages:[{id:'entry',params:{fields:['kind','value','unit','day','part_of_day','note']}},{id:'sheet'},{id:'trend'},{id:'steady'},{id:'timeline'}],
  definition:`class health_reading {
  @layer data
  @entries members
  @means "One measurement of one's own body on one day."
  kind: text, required, indexed "What was measured: weight, blood pressure upper, blood pressure lower, pulse, sleep, glucose"
  value: number "The figure"
  unit: text "The unit of the figure: kg, mmHg, beats a minute, hours"
  day: date "The day it was taken"
  part_of_day: text, indexed "When in the day: morning, noon, evening"
  note: text "Anything that explains the figure"
}`},
 {id:'budget_entry',title:'Budget entries',also:'budget spending income expenses money household accounts bookkeeping ledger 记账 账本 收支 预算 花销 支出 收入 家庭账',means:'Money that came in or went out of a household: the day, the category, how much, and which way.',pages:[{id:'entry',params:{fields:['title','amount','direction','category','day','note']}},{id:'sheet'},{id:'money'},{id:'monthly'},{id:'cross'}],
  definition:`class budget_entry {
  @layer data
  @entries members
  @means "One sum of money a household earned or spent."
  title: text, required, searchable "What it was, in a line: rent, groceries, salary"
  day: date "The day it was paid or received"
  category: text, indexed "housing, food, transport, health, fun, savings, salary or other"
  amount: number "How much"
  direction: text, indexed "income or spend"
  account: text "Where the money came from or went to: cash, card, bank"
  note: text "Anything more about it"
}`},
 {id:'personal_goal',title:'Personal goals',also:'goals targets resolutions objectives progress milestones new year 目标 个人目标 计划 进度 新年计划 里程碑 愿望',means:'Things someone is working towards: the goal, the number aimed at, where it stands, by when, and whether it is reached.',pages:[{id:'entry',params:{fields:['title','target','current','unit','due','area','notes']}},{id:'targets',params:{value:'current',target:'target'}},{id:'tally',params:{count:'current'}},{id:'checklist'},{id:'upcoming'}],
  definition:`class personal_goal {
  @layer data
  @entries members
  @means "Something a person set out to reach, with a number to reach it by."
  title: text, required, searchable "The goal, in a line: read 20 books, save for a trip"
  area: text, indexed "The part of life it is in: health, money, learning, family, work"
  current: number "Where it stands now"
  target: number "The number aimed at"
  unit: text "What the numbers count: books, kilometres, dollars"
  due: date "The day it is to be reached by"
  done: flag, indexed "Whether it is reached"
  notes: text "Why it matters, and how to get there"
}`},
 {id:'trip',title:'Trips',also:'trips travel journeys holidays vacation itinerary plans 旅行 出行 旅游 行程 假期 度假 出差',means:'Trips taken or planned: the name, the days, where to, the budget, and notes.',pages:[{id:'entry',params:{fields:['name','start','end','place','budget','status','notes']}},{id:'schedule'},{id:'upcoming',params:{date:'start'}},{id:'targets',params:{value:'spent',target:'budget'}},{id:'map'},{id:'write',params:{body:'notes'}}],
  definition:`class trip {
  @layer data
  @entries members
  @means "One trip: where, from when to when, and what it may cost."
  name: text, required, searchable "What the trip is called: Lisbon in May"
  start: date "The first day"
  end: date "The last day"
  place: place "Where it goes to"
  status: text, indexed "idea, planned, booked or done"
  spent: number "What it has cost so far"
  budget: number "What it may cost in all"
  companions: list "Who is coming"
  notes: text, searchable "Plans, bookings, things not to forget"
}`},
 {id:'packing_item',title:'Packing list',also:'packing list luggage suitcase things to bring travel checklist 行李清单 打包 行李 必带 出行清单 收拾行李',means:'Things to take on a trip: the thing, the trip, how many, and whether it is packed.',with:['trip'],pages:[{id:'checklist'},{id:'tally'},{id:'sheet'},{id:'board',params:{by:'category'}}],
  definition:`class packing_item {
  @layer data
  @entries members
  @means "One thing to take along on a trip."
  item: text, required, searchable "The thing to take"
  trip: ref trip, indexed "The trip it is for"
  category: text, indexed "clothes, toiletries, papers, electronics, medicine or other"
  count: number "How many of it"
  packed: flag, indexed "Whether it is in the bag"
  note: text "Anything to remember about it"
}`},
 {id:'contact_person',title:'People I know',also:'contacts people address book network friends acquaintances personal crm relationships 联系人 通讯录 人脉 朋友 熟人 名片 关系',means:'People someone knows: the name, what they do and where, how to reach them, when they last spoke, and notes.',pages:[{id:'entry',params:{fields:['name','role','company','email','phone','circle','notes']}},{id:'directory'},{id:'upcoming',params:{date:'follow_up'}},{id:'sheet'},{id:'cards'}],
  definition:`class contact_person {
  @layer data
  @entries members
  @means "A person someone knows and wants to keep in touch with."
  name: text, required, searchable "Their name"
  role: text "What they do"
  company: text, indexed "Where they work"
  circle: text, indexed "How they are known: family, friend, work, school, neighbour"
  email: text "Their email address"
  phone: text "Their phone number"
  last_contact: date "The day they last spoke"
  follow_up: date "The day to get in touch again"
  photo: text "A picture of them: a file kept here"
  notes: text, searchable "What to remember about them"
}`},
 {id:'gift_idea',title:'Gift ideas',also:'gifts presents gift ideas wishlist birthday christmas shopping 礼物 送礼 礼物清单 生日礼物 心愿单 礼品',means:'Presents someone thinks of giving: what, for whom, for which occasion, the price, and whether it is bought.',pages:[{id:'entry',params:{fields:['title','for_whom','occasion','price','due','url','notes']}},{id:'checklist',params:{done:'bought'}},{id:'upcoming'},{id:'board',params:{by:'for_whom'}},{id:'clip'}],
  definition:`class gift_idea {
  @layer data
  @entries members
  @means "A present someone might give."
  title: text, searchable "The present, in a line"
  for_whom: text, indexed "Who it is for"
  occasion: text, indexed "What for: birthday, wedding, new year, thank you"
  price: number "What it costs"
  due: date "The day it is needed by"
  bought: flag, indexed "Whether it is bought"
  url: text "The address where it is sold"
  notes: text "Size, colour, where the idea came from"
}`},
 {id:'watch_list',title:'Watch list',also:'watch list films movies shows series tv to watch watched streaming 想看 片单 电影 电视剧 剧集 追剧 已看 观影记录',means:'Films and shows to watch or already watched: the title, what kind, where it stands, and a mark.',pages:[{id:'entry',params:{fields:['title','kind','status','service','rating','notes']}},{id:'board',params:{by:'status'}},{id:'rate',params:{score:'rating'}},{id:'sheet'}],
  definition:`class watch_list {
  @layer data
  @entries members
  @means "A film or a show someone means to watch, is watching, or has watched."
  title: text, required, searchable "The title of the film or show"
  kind: text, indexed "film, series, documentary or other"
  status: text, indexed "to watch, watching or watched"
  service: text "Where it can be watched: a cinema, a streaming service"
  rating: number "The mark given, 1 (poor) to 5 (very good)"
  told_by: text "Who said it was worth watching"
  watched_on: date "The day it was watched"
  notes: text "What it was like"
}`},
 {id:'home_inventory',title:'Home inventory',also:'home inventory belongings possessions household items insurance warranty appliances furniture 家庭物品 家当 物品清单 家电 保修 家具 资产 收纳',means:'Things kept at home: the thing, the room, what it is worth, when it was bought, the receipt and a photo.',pages:[{id:'entry',params:{fields:['item','room','value','bought','count','serial','notes']}},{id:'attach',params:{file:'receipt',fields:['receipt','item','room','value','bought']}},{id:'sheet'},{id:'tally',params:{count:'count'}},{id:'upcoming',params:{date:'expires'}},{id:'gallery'}],
  definition:`class home_inventory {
  @layer data
  @entries members
  @means "One thing someone owns and keeps at home."
  item: text, required, searchable "What the thing is"
  room: text, indexed "The room it is kept in"
  value: number "What it is worth"
  count: number "How many of it"
  bought: date "The day it was bought"
  expires: date "The day its warranty runs out"
  serial: text "Its serial number, as written on it"
  receipt: text "The receipt: a file kept here"
  photo: text "A photo of it: a file kept here"
  notes: text "Anything more: the model, the shop, where the manual is"
}`},
 {id:'plant_care',title:'Plants',also:'plants houseplants garden watering plant care flowers gardening 植物 养花 浇水 绿植 盆栽 园艺 花草',means:'Plants someone looks after: the name, what kind, where it stands, when to water it next, notes and a photo.',pages:[{id:'entry',params:{fields:['name','kind','spot','every_days','next_watering','notes']}},{id:'upcoming',params:{date:'next_watering'}},{id:'sheet'},{id:'attach',params:{file:'photo',fields:['photo','name','kind']}},{id:'gallery'}],
  definition:`class plant_care {
  @layer data
  @entries members
  @means "One plant someone looks after."
  name: text, required, searchable "What the plant is called at home"
  kind: text, indexed "What plant it is: monstera, basil, orchid"
  spot: text, indexed "Where it stands: living room window, balcony, garden"
  every_days: number "How many days between waterings"
  next_watering: date "The day it is to be watered next"
  last_watered: date "The day it was last watered"
  photo: text "A photo of it: a file kept here"
  notes: text "What it likes, and how it is doing"
}`},
];
