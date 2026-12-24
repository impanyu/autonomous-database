import type {ClassPack} from '../platform/application';
// Ready-made classes people fill in by hand, out on sites, with vehicles, on farms and around buildings: what the
// meters read, what the vehicles took and whether they are fit, who has which tool and which key, what was cleaned,
// seen, sown, watered, sprayed and brought in, what came to the gate and what was carried away. Each takes entries
// from members (@entries members) and names the pages of the page library that suit it (pagelib.ts); every one is
// checked by classes/tests/_entries_field.mjs. A class that points to itself says so in its field.
export const FIELD_ENTRIES:ClassPack[]=[
 {id:'meter_reading',title:'Meter readings',also:'meter readings utility meters electricity water gas energy consumption submeter read the meter kwh 抄表 电表 水表 燃气表 抄表记录 能耗 用电量 用水量',means:'What the meters showed: which meter, the day, the reading, how much was used since the last, and a photo of the dial.',
  pages:[{id:'entry',params:{fields:['meter','kind','read_on','reading','unit','used','location','read_by','note']}},{id:'trend',params:{date:'read_on',value:'reading'}},{id:'monthly',params:{date:'read_on',value:'used'}},{id:'attach',params:{file:'photo',fields:['photo','meter','read_on','reading']}},{id:'sheet',params:{fields:['meter','kind','read_on','reading','used','unit']}}],
  definition:`class meter_reading {
  @layer data
  @entries members
  @means "One reading of one meter on one day."
  meter: text, required, indexed, searchable "Which meter: its name or its number"
  kind: text, indexed "electricity, water, gas, heat or fuel"
  read_on: date, required "The day it was read"
  reading: number, required "What the meter showed"
  unit: text "The unit of the reading: kWh, cubic metres, litres"
  used: number "How much was used since the last reading"
  location: text, indexed "Where the meter is: a building, a floor, a unit"
  read_by: text, indexed "Who read it"
  photo: text "A photo of the dial: a file kept here"
  note: text "Anything odd about the reading"
}`},
 {id:'fuel_log',title:'Fuel log',also:'fuel log refuelling fill-ups petrol diesel fuel cards fleet fuel litres consumption charging 加油记录 油耗 加油 油费 燃油 车辆油耗 加油登记 充电记录',means:'Fuel put into vehicles: which vehicle, the day, how many litres, what it cost, what the odometer read, and the receipt.',
  pages:[{id:'entry',params:{fields:['vehicle','filled_on','litres','cost','odometer','fuel','station','driver','full_tank']}},{id:'money',params:{date:'filled_on',amount:'cost'}},{id:'monthly',params:{date:'filled_on',value:'litres'}},{id:'attach',params:{file:'receipt',fields:['receipt','vehicle','filled_on','litres','cost']}},{id:'sheet',params:{fields:['vehicle','filled_on','litres','cost','odometer','driver']}}],
  definition:`class fuel_log {
  @layer data
  @entries members
  @means "One time one vehicle was filled up."
  vehicle: text, required, indexed, searchable "Which vehicle: its plate or its name"
  filled_on: date, required "The day it was filled"
  litres: number, required "How many litres went in"
  cost: number "What it cost"
  odometer: number "What the odometer read"
  fuel: text, indexed "petrol, diesel, gas or electricity"
  station: text "Where it was filled"
  driver: text, indexed "Who filled it"
  full_tank: flag "Whether the tank was filled to the top"
  receipt: text "The receipt: a file kept here"
}`},
 {id:'vehicle_check',title:'Vehicle checks',also:'vehicle checks walkaround pre-trip inspection daily check driver check defects roadworthy fleet forklift 车辆检查 出车检查 车辆点检 行车前检查 车况 例检 叉车点检 安全检查表',means:'The check a driver makes before setting off: which vehicle, the day, tyres, lights and brakes, what is wrong, and a photo.',
  pages:[{id:'entry',params:{fields:['vehicle','checked_on','driver','odometer','tyres_ok','lights_ok','brakes_ok','passed','defects']}},{id:'checklist',params:{done:'passed'}},{id:'attach',params:{file:'photo',fields:['photo','vehicle','checked_on','defects']}},{id:'timeline',params:{date:'checked_on'}},{id:'sheet',params:{fields:['vehicle','checked_on','driver','odometer','passed','defects']}}],
  definition:`class vehicle_check {
  @layer data
  @entries members
  @means "One check of one vehicle before it is driven."
  vehicle: text, required, indexed, searchable "Which vehicle: its plate or its name"
  checked_on: date, required "The day it was checked"
  driver: text, indexed "Who checked it"
  odometer: number "What the odometer read"
  passed: flag, indexed "Whether it is fit to drive"
  tyres_ok: flag "Whether the tyres are sound"
  lights_ok: flag "Whether the lights work"
  brakes_ok: flag "Whether the brakes hold"
  defects: text, searchable "What is wrong with it"
  photo: text "A photo of the defect: a file kept here"
}`},
 {id:'tool_checkout',title:'Tools signed out',also:'tool checkout tool crib tools issued sign out equipment loan borrowed tools store room returns 工具领用 工具借用 领用登记 借用登记 工具归还 工具管理 领料 借还',means:'Tools taken from the store: which, by whom, for which job, due back when, whether it came back and in what state.',
  pages:[{id:'entry',params:{fields:['tool','taken_by','job','taken_on','due_on','note']}},{id:'checklist',params:{done:'returned'}},{id:'upcoming',params:{date:'due_on'}},{id:'board',params:{by:'taken_by'}},{id:'sheet',params:{fields:['tool','taken_by','job','taken_on','due_on','returned','condition']}}],
  definition:`class tool_checkout {
  @layer data
  @entries members
  @means "One tool taken from the store by one person."
  tool: text, required, searchable "Which tool: its name or its tag"
  taken_by: text, indexed, searchable "Who has it"
  job: text, indexed "The job or site it is for"
  taken_on: date "The day it was taken"
  due_on: date "The day it is due back"
  returned: flag, indexed "Whether it came back"
  returned_on: date "The day it came back"
  condition: text, indexed "How it came back: good, worn, damaged or lost"
  note: text "Anything more about it"
}`},
 {id:'key_handover',title:'Keys handed out',also:'key handover key register keys issued key log access cards fobs key sign out lockbox 钥匙交接 钥匙登记 钥匙领用 门禁卡 钥匙管理 交钥匙 钥匙借用 房卡',means:'Keys and cards given out: which, to whom, by whom, the day, due back when, whether it came back, and a signature for it.',
  pages:[{id:'entry',params:{fields:['key_label','given_to','given_by','given_on','due_on','note']}},{id:'draw',params:{file:'signature',fields:['signature','key_label','given_to','given_on']}},{id:'checklist',params:{done:'returned'}},{id:'upcoming',params:{date:'due_on'}},{id:'sheet',params:{fields:['key_label','given_to','given_on','due_on','returned']}}],
  definition:`class key_handover {
  @layer data
  @entries members
  @means "One key or card given to one person."
  key_label: text, required, searchable "Which key or card: its tag, or the door it opens"
  given_to: text, indexed, searchable "Who has it"
  given_by: text, indexed "Who gave it out"
  given_on: date "The day it was given"
  due_on: date "The day it is due back"
  returned: flag, indexed "Whether it came back"
  returned_on: date "The day it came back"
  signature: text "The signature of who took it: drawn here"
  note: text "What it was given for"
}`},
 {id:'cleaning_round',title:'Cleaning rounds',also:'cleaning rounds cleaning log housekeeping janitorial toilets checked cleaning schedule sanitising rota 保洁 清洁记录 卫生检查 打扫 保洁记录 消毒记录 清扫 厕所清洁',means:'What was cleaned and when: the area, the kind of clean, who did it, how long it took, what was found, and a photo.',
  pages:[{id:'checklist',params:{done:'done'}},{id:'entry',params:{fields:['area','cleaned_at','kind','cleaned_by','minutes','supplies_low','issues']}},{id:'timeline',params:{date:'cleaned_at'}},{id:'board',params:{by:'kind'}},{id:'attach',params:{file:'photo',fields:['photo','area','cleaned_at','issues']}}],
  definition:`class cleaning_round {
  @layer data
  @entries members
  @means "One area cleaned once."
  area: text, required, searchable "What was cleaned: a room, a floor, the toilets"
  cleaned_at: date, required "When it was cleaned"
  kind: text, indexed "daily, deep, disinfection, windows or after an event"
  cleaned_by: text, indexed "Who cleaned it"
  done: flag, indexed "Whether it is done"
  minutes: number "How long it took, in minutes"
  supplies_low: flag, indexed "Whether soap, paper or bags are running out"
  issues: text, searchable "What was found broken or missing"
  photo: text "A photo of it: a file kept here"
}`},
 {id:'pest_sighting',title:'Pest sightings',also:'pest sightings pest control rodents rats mice insects infestation traps bait stations vermin 虫害 鼠害 病虫害 害虫 虫情 灭鼠 除虫 虫害记录',means:'Pests seen: what, where and when, how many, what was done about it, and a photo.',
  pages:[{id:'entry',params:{fields:['pest','seen_on','place','area','severity','count','seen_by','action']}},{id:'map'},{id:'attach',params:{file:'photo',fields:['photo','pest','seen_on','area']}},{id:'checklist',params:{done:'treated'}},{id:'timeline',params:{date:'seen_on'}}],
  definition:`class pest_sighting {
  @layer data
  @entries members
  @means "One time a pest was seen in one spot."
  pest: text, required, searchable "What was seen: rats, cockroaches, aphids, locusts, moths"
  seen_on: date, required "The day it was seen"
  place: place "Where it was seen"
  area: text, indexed "The spot, in words: store room, north field, kitchen"
  severity: text, indexed "a few, many or overrun"
  count: number "How many were seen or caught"
  seen_by: text, indexed "Who saw it"
  action: text "What was done: trap, bait, spray, told the contractor"
  treated: flag, indexed "Whether it was dealt with"
  photo: text "A photo of it: a file kept here"
}`},
 {id:'field_plot',title:'Fields and plots',also:'fields plots parcels farm map paddocks land blocks acreage hectares orchards greenhouses 地块 田块 农田 地块管理 大棚 果园 耕地 土地台账',means:'The fields of a farm: each one\'s name, where it is, how large, what grows on it, where the crop stands and when harvest is due.',
  pages:[{id:'entry',params:{fields:['name','place','area_ha','crop','soil','status','sown_on','due_on','farmer','notes']}},{id:'map'},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'due_on'}},{id:'top',params:{value:'area_ha',by:'crop'}},{id:'sheet',params:{fields:['name','area_ha','crop','status','sown_on','due_on']}}],
  definition:`class field_plot {
  @layer data
  @entries members
  @means "One field or plot of a farm."
  name: text, required, searchable "What the field is called"
  place: place "Where it is"
  area_ha: number "How large, in hectares"
  crop: text, indexed "What grows on it now"
  soil: text, indexed "The soil: sand, loam, clay, peat"
  status: text, indexed "fallow, sown, growing or harvested"
  sown_on: date "The day it was sown or planted"
  due_on: date "The day harvest is expected"
  farmer: text, indexed "Who works it"
  notes: text, searchable "What to know about it: drainage, slope, what grew before"
}`},
 {id:'crop_note',title:'Crop notes',also:'crop notes scouting field notes crop diary growth stage agronomy observations farm diary 农事记录 作物记录 田间记录 长势 农事日志 田间观察 种植记录 苗情',means:'What was seen in the crop: which plot and crop, the day, how far it has grown, what troubles it, where, and a photo.',
  pages:[{id:'entry',params:{fields:['title','plot','crop','day','stage','issue','place','notes']}},{id:'attach',params:{file:'photo',fields:['photo','title','plot','day']}},{id:'timeline',params:{date:'day'}},{id:'map'},{id:'board',params:{by:'stage'}}],
  definition:`class crop_note {
  @layer data
  @entries members
  @means "One thing seen or done in a crop on one day."
  title: text, required, searchable "What was seen or done, in a line"
  plot: text, indexed "Which field or plot"
  crop: text, indexed "Which crop"
  day: date "The day it was seen"
  stage: text, indexed "sown, emerging, growing, flowering, ripening or harvested"
  issue: text, indexed "none, weeds, pests, disease, drought, flooding or lodging"
  place: place "Where in the field"
  photo: text "A photo of it: a file kept here"
  notes: text, searchable "What it looked like, and what to do"
}`},
 {id:'harvest_log',title:'Harvest log',also:'harvest log picking yield crop yield tonnage bins crates produce picked harvest record 收获记录 采收 产量 采摘 收成 亩产 收割 采收记录',means:'What was brought in: from which plot, which crop, the day, how much, of what grade, and what it sold for.',
  pages:[{id:'entry',params:{fields:['plot','crop','harvested_on','quantity','unit','grade','workers','sold_to','price','note']}},{id:'monthly',params:{date:'harvested_on',value:'quantity'}},{id:'tally',params:{count:'quantity'}},{id:'top',params:{value:'quantity',by:'crop'}},{id:'sheet',params:{fields:['plot','crop','harvested_on','quantity','unit','grade']}}],
  definition:`class harvest_log {
  @layer data
  @entries members
  @means "What was brought in from one plot on one day."
  plot: text, required, searchable "Which field or plot it came from"
  crop: text, required, indexed "Which crop"
  harvested_on: date, required "The day it was brought in"
  quantity: number, required "How much"
  unit: text "What it is counted in: kg, tonnes, crates, bins"
  grade: text, indexed "first, second or reject"
  workers: number "How many people picked"
  sold_to: text, indexed "Who bought it"
  price: number "What one unit sold for"
  note: text "Anything more about the day"
}`},
 {id:'livestock_record',title:'Livestock',also:'livestock animals herd flock cattle sheep goats pigs poultry ear tags stock book 牲畜 畜牧 养殖档案 牛羊 耳标 存栏 家畜 养殖记录',means:'The animals of a farm: each one\'s tag, species and sex, when it was born, its mother, its weight, where it is kept and where it stands.',
  pages:[{id:'entry',params:{fields:['tag','species','sex','born_on','weight_kg','pen','mother','status','notes']}},{id:'sheet',params:{fields:['tag','species','sex','born_on','weight_kg','pen','status']}},{id:'board',params:{by:'status'}},{id:'attach',params:{file:'photo',fields:['photo','tag','species']}},{id:'tree'}],
  definition:`class livestock_record {
  @layer data
  @entries members
  @means "One animal of a farm."
  tag: text, required, indexed, searchable "Its ear tag or its name"
  species: text, indexed "cattle, sheep, goat, pig, poultry or horse"
  sex: text, indexed "female, male or castrated"
  born_on: date "The day it was born"
  weight_kg: number "What it weighed last, in kilograms"
  status: text, indexed "in the herd, sold, died or culled"
  pen: text, indexed "Where it is kept: a pen, a paddock, a barn"
  mother: ref livestock_record "The animal it was born to (empty where not known)"
  photo: text "A photo of it: a file kept here"
  notes: text, searchable "Treatments, calvings, anything to remember"
}`},
 {id:'irrigation_log',title:'Irrigation log',also:'irrigation log watering water use drip sprinkler pump hours water schedule fields watered 灌溉记录 浇水记录 灌溉 滴灌 喷灌 用水记录 浇地 水肥',means:'Watering done: which plot, the day, how long, how much water, by what method and from where.',
  pages:[{id:'entry',params:{fields:['plot','watered_on','minutes','water_m3','technique','source','done_by','note']}},{id:'monthly',params:{date:'watered_on',value:'water_m3'}},{id:'trend',params:{date:'watered_on',value:'water_m3'}},{id:'timeline',params:{date:'watered_on'}},{id:'sheet',params:{fields:['plot','watered_on','minutes','water_m3','technique','source']}}],
  definition:`class irrigation_log {
  @layer data
  @entries members
  @means "One plot watered once."
  plot: text, required, searchable "Which field or plot was watered"
  watered_on: date, required "The day it was watered"
  minutes: number "How long the water ran, in minutes"
  water_m3: number "How much water, in cubic metres"
  technique: text, indexed "drip, sprinkler, flood or by hand"
  source: text, indexed "Where the water came from: well, canal, tank, mains"
  done_by: text, indexed "Who watered"
  note: text "Anything more: pressure, leaks, how wet the ground was"
}`},
 {id:'weather_note',title:'Weather notes',also:'weather notes rainfall rain gauge weather diary frost temperature log farm weather site weather 天气记录 降雨量 雨量 气象记录 天气日志 霜冻 气温记录 晴雨表',means:'The weather as it was noted on the spot: where, the day, the sky, how much rain, the warmest and coldest, the wind, and frost.',
  pages:[{id:'entry',params:{fields:['spot','day','sky','rain_mm','high_c','low_c','wind','frost','note']}},{id:'trend',params:{date:'day',value:'rain_mm'}},{id:'monthly',params:{date:'day',value:'rain_mm'}},{id:'timeline',params:{date:'day'}},{id:'sheet',params:{fields:['spot','day','sky','rain_mm','high_c','low_c','wind']}}],
  definition:`class weather_note {
  @layer data
  @entries members
  @means "The weather at one spot on one day, as someone there noted it."
  spot: text, required, searchable "Where it was noted: the farm, a field, a site"
  day: date, required "The day it is about"
  sky: text, indexed "clear, cloudy, rain, storm, snow or fog"
  rain_mm: number "How much rain fell, in millimetres"
  high_c: number "The warmest it got, in degrees Celsius"
  low_c: number "The coldest it got, in degrees Celsius"
  wind: text, indexed "calm, breeze, strong or gale"
  frost: flag, indexed "Whether there was frost"
  note: text "What it meant for the work"
}`},
 {id:'safety_observation',title:'Safety observations',also:'safety observations hazard report unsafe act unsafe condition safety card hse behaviour observation hazards spotted 安全观察 隐患排查 安全隐患 隐患上报 随手拍 不安全行为 安全巡查 隐患整改',means:'What people noticed about safety before anything happened: what, where, how risky, what was done, whether it is closed, and a photo.',
  pages:[{id:'entry',params:{fields:['title','details','kind','risk','area','seen_on','action','photo']}},{id:'attach',params:{file:'photo',fields:['photo','title','area','risk']}},{id:'checklist',params:{done:'closed'}},{id:'board',params:{by:'risk'}},{id:'workload',params:{opened:'seen_on',closed:'closed_on'}},{id:'cross',params:{down:'kind',across:'risk'}}],
  definition:`class safety_observation {
  @layer data
  @entries members
  @means "One thing someone noticed that bears on safety."
  title: text, required, searchable "What was noticed, in a line"
  details: text, searchable "What was seen, in full"
  kind: text, indexed "unsafe act, unsafe condition, near miss or good practice"
  risk: text, indexed "low, medium or high"
  area: text, indexed "Where: a site, a line, a room"
  seen_on: date "The day it was seen"
  seen_by: text, indexed "Who noticed it"
  action: text, searchable "What was done about it"
  closed: flag, indexed "Whether it is put right"
  closed_on: date "The day it was put right (empty while open)"
  photo: text "A photo of it: a file kept here"
}`},
 {id:'work_permit',title:'Permits to work',also:'permit to work work permits hot work permit confined space work at height contractors authorisation ptw 作业许可 作业票 动火证 动火作业 高处作业 受限空间 施工许可 作业审批',means:'Leave given for risky work: what work, of which kind, where, by which contractor, from when to when, the precautions, and the signature of who allowed it.',
  pages:[{id:'entry',params:{fields:['title','kind','area','contractor','valid_from','valid_until','precautions','issued_by']}},{id:'draw',params:{file:'signature',fields:['signature','title','issued_by','valid_until']}},{id:'schedule',params:{start:'valid_from',end:'valid_until'}},{id:'board',params:{by:'status'}},{id:'upcoming',params:{date:'valid_until'}}],
  definition:`class work_permit {
  @layer data
  @entries members
  @means "Leave given for one piece of risky work, for a time."
  title: text, required, searchable "The work allowed, in a line"
  kind: text, indexed "hot work, work at height, confined space, electrical, digging or lifting"
  status: text, indexed "asked, issued, in force, closed or cancelled"
  area: text, indexed "Where the work is done"
  contractor: text, indexed "Who does the work"
  valid_from: date "When the permit begins"
  valid_until: date "When the permit ends"
  issued_by: text, indexed "Who allowed it"
  precautions: text, searchable "What has to be in place: isolation, a fire watch, a harness"
  signature: text "The signature of who allowed it: drawn here"
}`},
 {id:'parcel_log',title:'Parcels at the desk',also:'parcel log mailroom packages post room incoming mail parcels received front desk collection couriers 快递登记 包裹登记 收发室 代收快递 快递签收 取件登记 邮件登记 传达室',means:'Parcels that came for people: for whom, by which carrier, the day, where it waits, whether it was fetched, and a signature for it.',
  pages:[{id:'entry',params:{fields:['recipient','carrier','tracking','arrived_on','parcels','kept_at']}},{id:'checklist',params:{done:'collected'}},{id:'draw',params:{file:'signature',fields:['signature','recipient','collected_by','collected_on']}},{id:'timeline',params:{date:'arrived_on'}},{id:'sheet',params:{fields:['recipient','carrier','arrived_on','kept_at','collected','collected_by']}}],
  definition:`class parcel_log {
  @layer data
  @entries members
  @means "One parcel that came for someone and waits to be fetched."
  recipient: text, required, searchable "Who it is for"
  carrier: text, indexed "Who brought it"
  tracking: text "The number on the label"
  arrived_on: date "The day it came"
  parcels: number "How many pieces"
  kept_at: text, indexed "Where it waits: a shelf, a locker, the desk"
  collected: flag, indexed "Whether it was fetched"
  collected_on: date "The day it was fetched"
  collected_by: text "Who fetched it"
  signature: text "The signature of who fetched it: drawn here"
}`},
 {id:'lost_item',title:'Lost and found',also:'lost and found lost property found items lost items left behind unclaimed claim an item 失物招领 失物 拾物 遗失物品 招领 寻物启事 失物登记 捡到',means:'Things lost and things found: what, when and where, where it is kept, whether its owner has it back, and a photo.',
  pages:[{id:'entry',params:{fields:['title','kind','category','day','spot','kept_at','description','photo']}},{id:'attach',params:{file:'photo',fields:['photo','title','category','spot']}},{id:'gallery'},{id:'checklist',params:{done:'claimed'}},{id:'board',params:{by:'category'}}],
  definition:`class lost_item {
  @layer data
  @entries members
  @means "One thing someone lost or someone found."
  title: text, required, searchable "What it is, in a line"
  kind: text, indexed "lost or found"
  category: text, indexed "phone, keys, wallet, clothing, bag, papers or other"
  day: date "The day it was lost or found"
  spot: text "Where it was lost or found"
  kept_at: text "Where it is kept now"
  claimed: flag, indexed "Whether its owner has it back"
  claimed_by: text "Who took it, and how they showed it was theirs"
  photo: text "A photo of it: a file kept here"
  description: text, searchable "What it looks like: colour, make, what is in it"
}`},
 {id:'waste_log',title:'Waste log',also:'waste log rubbish recycling skips bins waste transfer disposal hazardous waste scrap tonnage 垃圾清运 废弃物 废料 垃圾分类 危废 固废台账 回收 清运记录',means:'What was carried away as waste: from where, of what kind, the day, how heavy, where it went, who took it, what it cost, and the ticket.',
  pages:[{id:'entry',params:{fields:['area','stream','collected_on','weight_kg','containers','destination','carrier','cost','note']}},{id:'monthly',params:{date:'collected_on',value:'weight_kg'}},{id:'top',params:{value:'weight_kg',by:'stream'}},{id:'cross',params:{down:'stream',across:'destination'}},{id:'attach',params:{file:'document',fields:['document','area','stream','collected_on','weight_kg']}}],
  definition:`class waste_log {
  @layer data
  @entries members
  @means "One lot of waste carried away."
  area: text, required, searchable "Where it came from: the kitchen, the workshop, a site"
  stream: text, required, indexed "general, paper, plastic, glass, metal, food, rubble or hazardous"
  collected_on: date, required "The day it was carried away"
  weight_kg: number "How heavy, in kilograms"
  containers: number "How many bins, bags or skips"
  destination: text, indexed "landfill, recycling, compost, burning or reuse"
  carrier: text, indexed "Who took it"
  cost: number "What taking it away cost"
  document: text "The ticket or transfer note: a file kept here"
  note: text "Anything more about it"
}`},
 {id:'spray_record',title:'Spray records',also:'spray records spraying pesticide fertiliser fertilizer application chemical use crop protection herbicide 施药记录 打药 施肥记录 农药使用 喷药 用药台账 施肥 植保',means:'What was put on the land: which plot, which product, how much, against what, who applied it, and from when the plot is safe again.',
  pages:[{id:'entry',params:{fields:['plot','product','kind','applied_on','quantity','unit','against','operator','safe_on','note']}},{id:'timeline',params:{date:'applied_on'}},{id:'upcoming',params:{date:'safe_on'}},{id:'board',params:{by:'kind'}},{id:'sheet',params:{fields:['plot','product','kind','applied_on','quantity','unit','safe_on']}}],
  definition:`class spray_record {
  @layer data
  @entries members
  @means "One product put on one plot on one day."
  plot: text, required, searchable "Which field or plot"
  product: text, required, indexed "What was applied, by its name"
  kind: text, indexed "herbicide, insecticide, fungicide, fertiliser or manure"
  applied_on: date, required "The day it was applied"
  quantity: number "How much was used"
  unit: text "What it is counted in: litres, kg"
  against: text "What it was for: a weed, a pest, a disease, feeding"
  operator: text, indexed "Who applied it"
  safe_on: date "The day the plot may be entered or picked again"
  note: text "The weather, the wind, anything else"
}`},
 {id:'temperature_log',title:'Temperature log',also:'temperature log fridge temperatures freezer checks cold chain haccp food safety cold room probe 温度记录 冰箱温度 冷链 冷库温度 测温 食品安全 温控记录 留样',means:'Temperatures taken to show things were kept right: which fridge, room or vehicle, when, the reading against its limits, and what was done when it was out.',
  pages:[{id:'entry',params:{fields:['equipment','taken_at','temperature_c','low_limit','high_limit','in_range','taken_by','action']}},{id:'steady',params:{date:'taken_at',value:'temperature_c'}},{id:'trend',params:{date:'taken_at',value:'temperature_c'}},{id:'checklist',params:{done:'in_range'}},{id:'sheet',params:{fields:['equipment','taken_at','temperature_c','in_range','taken_by','action']}}],
  definition:`class temperature_log {
  @layer data
  @entries members
  @means "One temperature taken of one fridge, room or vehicle."
  equipment: text, required, indexed, searchable "What was measured: a fridge, a freezer, a cold room, a van"
  taken_at: date, required "When it was taken"
  temperature_c: number, required "The reading, in degrees Celsius"
  low_limit: number "The coldest it may be"
  high_limit: number "The warmest it may be"
  in_range: flag, indexed "Whether the reading is within its limits"
  taken_by: text, indexed "Who took it"
  action: text "What was done when it was out of range"
}`},
];
