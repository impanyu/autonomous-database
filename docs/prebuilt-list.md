# 系统预制清单：组件与网页

2026-12-29 的现状，供审阅。两个类：

- **组件**：一个个独立的显示形式，只管怎么画、需要什么样的数据，和内容无关。
- **网页**：一个或多个组件的排版（12 栏网格，可嵌套容器），加上各组件显示的内容，通过网址参数化。

括号里是系统内的标识。

---

## 一、组件（146 个）

### 1. 列表与记录（13）
表格（table）、列表（list）、卡片（cards）、单条记录（record）、并排对比（compare）、交叉表（crosstab）、标签（tags）、人员名录（people）、链接集（links）、文件夹（folder）、文件列表（files）、问答折叠（faq）、引语（quote）

### 2. 指标与进度（11）
数字（numbers）、带涨跌的数字（change）、进度条（progress）、仪表盘（gauge）、对照目标（bullet）、倒计日（countdown）、状态灯（lights）、星级（stars）、百格图（waffle）、象形图（pictogram）、排名榜（ranking）

### 3. 基础图表（12）
条形图（bar）、柱状图（column）、堆叠条（stacked）、折线图（line）、面积图（area）、堆叠面积（layers）、占比环图（pie）、散点图（scatter）、气泡图（bubble）、热力图（heatmap）、迷你折线（sparklines）、小多图（multiples）

### 4. 统计与分析图表（22）
直方图（histogram）、箱线图（boxplot）、帕累托图（pareto）、控制图（control）、瀑布图（waterfall）、漏斗图（funnel）、雷达图（radar）、矩形树图（treemap）、马赛克图（marimekko）、双层环图（sunburst）、全年日历热力图（yearmap）、同期群网格（cohort）、排名变化（bump）、名次升降（ladder）、高低区间（range）、双侧对比（pyramid）、前后斜线（slope）、K 线图（candlestick）、词云（wordcloud）、带区间的走势线（band）、平行坐标（parallel）、集合交叠（overlap）

### 5. 关系与结构（6）
树（tree）、组织架构图（orgchart）、关系网络（network）、流向图（flow）、路径（path）、步骤（steps）

### 6. 时间（7）
时间线（timeline）、日历（calendar）、当月记录（month）、周课表（week）、甘特条（gantt）、设定时段（period）、改期（snooze）

### 7. 地图与地理（10）
点位地图（map）、密度图（density）、聚合地图（clusters）、国家着色（countries）、网格地图（gridmap）、轨迹（track）、区域形状（shapes）、地图流向（flows）、地球（globe）、地图落点（pin，录入）

### 8. 三维（5）
三维散点（scatter3d）、三维柱（bars3d）、三维曲面（surface）、三维场景（world）、三维模型（model）

### 9. 媒体与文档（14）
图片（image）、图库（gallery）、前后对比图（swipe）、图片标记展示（marks）、视频（video）、音频（audio）、文档阅读（document）、文字（text）、代码（code）、文本差异（diff）、对话（thread）、公告（notices）、更新日志（changelog）、术语表（glossary）

### 10. 单据与凭证（12）
明细与合计（invoice）、价目表（prices）、套餐对比（plans）、规格表（spec）、勾叉矩阵（ticks）、票券（ticket）、证书（certificate）、信函（letter）、名片（vcard）、食谱/工序卡（recipe）、二维码（qr）、条形码（barcode）

### 11. 录入：表单与批量（10）
表单（form）、快速录入一行（quick）、多行一次录入（repeater）、可编辑表格（grid）、粘贴多行（paste）、分步问卷（survey）、写作台（write）、文件上传（upload）、手绘板（sketch）、语音笔记（voice）

### 12. 录入：单项输入（17）
评分（rate）、同意度量表（likert）、投票（poll）、单选设定（pick）、多选（choose）、滑块（slider）、高低双柄（between）、数字键盘（keypad）、计数器（counter）、时长（duration）、秒表（timer）、选多个日期（dates）、颜色（swatch）、地址（address）、扫码（scan）、分配总量（allot）、图片上标点（annotate）

### 13. 操作与流转（7）
看板（board）、分桶拖拽（buckets）、清单打勾（check）、审批通过/驳回（approve）、手动排序（sorter）、打标签（tagger）、座位/占用图（seats）

---

## 二、网页（94 种做法）

每一种是“若干组件的排版 + 需要什么样的内容”。配上一个数据类就是一张网页；现有 232 个数据类，适用的搭配约 4400 张，用到哪张当场生成。

### 1. 浏览与查找（9）
可搜索筛选的列表（browse）、单个对象的详情页（detail）、卡片目录（cards）、人员名录（directory）、图库（gallery）、文档阅读（reader）、常见问答（answers）、术语表 A–Z（glossary）、公告栏（notice_board）

### 2. 总览与统计（15）
数量与分类总览（overview）、前几名及集中度（top）、两个维度交叉（cross）、数值分布（spread）、每百个里各占多少（shares）、马赛克双占比（mosaic）、用小图标数出来（pictogram）、每项一张小图（small_charts）、各自对照目标（targets）、评分汇总（ratings）、星级（starred）、用白话写出的发现（findings）、两个数值的关系（relation）、多指标并排比较（profiles）、哪些标记一起出现（together）

### 3. 趋势与时间（9）
数值随时间（trend）、按月（monthly）、是否在正常范围内（steady）、留存（retention）、排名超越（overtaking）、名次升降（standings）、时间线（timeline）、即将到来（upcoming）、起止日程（schedule）

### 4. 地图（3）
在哪里（map）、各国数量（world）、手动落点（spot）

### 5. 结构与关系（4）
上下级树（tree）、关联网络（network）、汇报关系（reporting）、谁有什么的矩阵（matrix）

### 6. 业务运营（10）
各阶段的量（stages）、看板（board）、进出工作量（workload）、库存与缺货（stock）、投入与产出（results）、收支（money）、状态灯板（status_board）、座位占用（seating）、周/月课表（timetable）、审批（approvals）

### 7. 单据与对外（10）
逐单明细合计（bill）、价目表（price_list）、套餐对比（plans）、票券（tickets）、打印扫码标签（labels）、证书（certificates）、信函（letters）、名片（contact_cards）、更新日志（changelog）、做法与步骤（methods）

### 8. 录入与协作（24）
新增表单并可改自己的（entry）、随手记一行（capture）、清单打勾（checklist）、五分评分（rate）、收藏网址待读（clip）、大家都能写的墙（wall）、交文件（attach）、手绘（draw）、口述（dictate）、文件夹（folders）、层级文档（wiki）、写作台（write）、就地改的表格（sheet）、手动计数（tally）、逐题问卷（questionnaire）、同一量表评多项（survey_scale）、大键盘录数（keyed）、设定起止日（periods）、打标签（tagging）、改期（postpone）、秒表计时（timed）、手动排序（ordering）、批量粘贴（bulk）、对话记录（conversation）

### 9. 其他（4）
引语墙（voices）、前后对比滑动（before_after）、一站式工作台：新增、打勾、查找（desk）、为一个类生成整套网页（site）

---

## 三、我认为还缺的

**组件**
- 富文本/Markdown 编辑（现在的写作台是纯文字）
- 数据透视表（可拖维度）
- 桑基图、旭日图、日历热力图
- 聊天式问数（在页面里对当前数据提问）
- 评论区（挂在任意记录下）
- 通知/待办收件箱
- 打印版式（A4 分页）

**网页**
- 综合仪表盘：指标行 + 两图并排 + 明细表（现在要靠智能体拼，没有现成做法）
- 左列表右详情（主从页）
- 对象 360 页：一条记录及其所有关联记录
- 两个时段对比（本月对上月）
- 个人首页：我的待办、我录入的、等我审批的
- 审计与变更历史页

## 四、和刚定的设计不一致、要改的
- 网页做法里结构和内容还写在一起，要明确拆成“排版与组件”加“内容”两部分。
- 系统里早先的“拼出来的组件”要退掉（已不允许复合组件）。
- 库里的页面现在默认上 12 栏网格：有两个以上窄块（图表、数字）的页面，窄块并排，一行放不满时把最后一块拉宽补齐；全是整行块（表格、地图、表单）的页面仍然上下排。
- 新增六种通用做法：仪表盘（dashboard）、列表加详情（master_detail）、多种看法（full_view）、两个对比（versus）、我的（mine）、最近改动（history）。
