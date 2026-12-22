// The library of jobs: pipelines made ready, one for each kind of work a layer does again and again. A pattern is a
// script in the platform's language with what it is told (its parameters) left open; bringing one in (job.install)
// makes an ordinary job of the layer, with the parameters written at its top — so it is read, changed and copied like
// any job, and is an example of how the next one is written. Nothing here does what a script could not: a pattern
// calls classes' methods and the platform's tools only.
import type {Layer} from './layers';import type {Caller} from './layers';import type {Db} from './db';
type Row=Record<string,unknown>;
export type PatternParam={key:string;type:'class'|'field'|'fields'|'number'|'text'|'ref'|'json'|'list';of?:string;means:string;required?:boolean;default?:unknown};
export type Pattern={id:string;layer:Layer;title:string;means:string;params:PatternParam[];every?:string;classes?:string;script:string};

// What the refinery's ready-made jobs write: one class for everything worked out, told apart by kind.
const FINDING=`class finding {
  @layer refine
  @means "Something a job of the refinery worked out about the data: of what kind, about which class and object, said in a sentence, with the numbers behind it"
  kind: text, required, indexed "duplicate, outlier, summary, trend, match, anomaly, forecast, growth, label, keywords, hotspot, correlation, difference, customer kind, win back, cohort, best seller, reorder or advert"
  about: text, required, indexed "The class it is about"
  subject: text, indexed "The object it is about, or the group or series (the values of the grouping fields)"
  says: text, searchable "The finding in a sentence"
  detail: json "The numbers and ids behind it"
  found_by: text, indexed "The job that found it"
}`;
// What the refinery found, as the data layer keeps it for the way out.
const INSIGHT=`class insight {
  @layer data
  @means "Something the refinery worked out, kept in the data layer so that pages show it and outlets send it: of what kind, about which class and object, said in a sentence"
  kind: text, indexed "win back, reorder, outlier, trend, advert, best seller…"
  about: text, indexed "The class it is about"
  subject: text, indexed "The object, group or series it is about"
  says: text, searchable "The finding in a sentence"
}`;
// Parts every refinery pattern shares, written out in each job so that the job reads whole.
const READ=`function read(fields) {
  let out = []
  let off = 0
  while (off < p.most) {
    let r = {{class}}.list({fields: fields, limit: 500, offset: off})
    for (x of r.rows) { push(out, x) }
    if (len(r.rows) < 500) { break }
    off = off + 500
  }
  if (off >= p.most) { stop("{{class}} has more than " + str(p.most) + " objects: a part would give a wrong answer. Install the job again with a larger most.", {}) }
  return out
}`;
// A finding is kept under a name that says what it is about, so a later run changes it rather than adding another;
// what an earlier run of this job found and this run did not is taken away.
const KEEP=`let found_now = []
let kept = {}
function keep(id, data) {
  data.id = id
  data.found_by = p.job
  push(found_now, data)
  kept[id] = true
}
function sweep() {
  let took = {created: 0, updated: 0}
  if (len(found_now) > 0) { took = finding.import({rows: found_now, key: "id", reason: "found by " + p.job}) }
  let gone = 0
  let off = 0
  while (true) {
    let old = finding.list({where: {found_by: p.job}, fields: ["kind"], sort: "id", limit: 500, offset: off}).rows
    for (f of old) { if (kept[f.id] == null) { finding.delete({id: f.id, reason: "no longer found by " + p.job}); gone = gone + 1 } }
    if (len(old) < 500) { break }
    off = off + 500 - gone
  }
  return {new: took.created, changed: took.updated, taken_away: gone}
}`;
const MOST:PatternParam={key:'most',type:'number',means:'How many objects are read at most.',default:100000};

export const PATTERNS:Record<string,Pattern>=Object.fromEntries(([
 {id:'refine.duplicates',layer:'refine',every:'7d',classes:FINDING,title:'Objects that look like the same thing written twice',
  means:'Reads a class, compares the fields named (as names are compared: case, accents and punctuation aside; near-spellings when least is under 1) and keeps one finding for each group of objects that look the same — to be looked at and merged by the data layer.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'by',type:'fields',of:'class',means:'The fields that say two objects are the same thing.',required:true},{key:'least',type:'number',means:'How alike, 0.5 to 1 (1: the same once compared as names).',default:1},MOST],
  script:`${READ}\n${KEEP}\nlet found = calc.duplicates({rows: read(p.by), by: p.by, least: p.least})\nfor (g of found.groups) {\n  let ids = []\n  for (x of g.rows) { push(ids, x.id) }\n  ids = sort(ids)\n  keep("duplicate.{{class}}." + ids[0], {kind: "duplicate", about: "{{class}}", subject: ids[0], says: str(len(ids)) + " objects of {{class}} look like the same thing: " + join(ids, ", "), detail: {ids: ids, score: g.score, by: p.by}})\n}\nreturn {checked: found.checked, groups: len(found.groups), findings: sweep()}`},
 {id:'refine.outliers',layer:'refine',every:'7d',classes:FINDING,title:'Numbers that stand far from the rest',
  means:'Reads a number field of a class and keeps one finding for each object whose value lies far outside the middle half of all of them — a slip of the source or of the unit more often than a true extreme; to be checked, not thrown away.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'field',type:'field',of:'class',means:'The number field.',required:true},{key:'k',type:'number',means:'How far: quartile-ranges beyond the middle half.',default:3},MOST],
  script:`${READ}\n${KEEP}\nlet found = calc.outliers({rows: read([p.field]), field: p.field, k: p.k})\nfor (x of found.outliers) {\n  keep("outlier.{{class}}." + p.field + "." + x.id, {kind: "outlier", about: "{{class}}", subject: x.id, says: p.field + " of " + x.id + " is " + str(x[p.field]) + ", outside " + str(found.low) + " to " + str(found.high), detail: {field: p.field, value: x[p.field], low: found.low, high: found.high}})\n}\nreturn {checked: found.n, outliers: len(found.outliers), findings: sweep()}`},
 {id:'refine.summary',layer:'refine',every:'1d',classes:FINDING,title:'A number summed up, for each group',
  means:'Reads a number field of a class and keeps, for each value of the grouping fields, how many there are, their sum, mean, median, least, most and spread — the table a page or an answer shows without reading every object.',
  params:[{key:'class',type:'class',means:'The class to sum up.',required:true},{key:'field',type:'field',of:'class',means:'The number field.',required:true},{key:'by',type:'fields',of:'class',means:'The fields to group by.',required:true},MOST],
  script:`${READ}\n${KEEP}\nlet s = calc.stats({rows: read(p.by + [p.field]), field: p.field, by: p.by})\nfor (g of s.groups) {\n  let name = []\n  for (f of p.by) { push(name, str(g[f])) }\n  keep("summary.{{class}}." + p.field + "." + text.normalize({values: [join(name, " ")], as: "key"}).values[0], {kind: "summary", about: "{{class}}", subject: join(name, ", "), says: p.field + " of {{class}} where " + join(p.by, ", ") + " is " + join(name, ", ") + ": " + str(g.n) + " values, mean " + str(g.mean) + ", median " + str(g.median), detail: g})\n}\nreturn {groups: len(s.groups), findings: sweep()}`},
 {id:'refine.trend',layer:'refine',every:'7d',classes:FINDING,title:'How a number moves over time, for each group',
  means:'Reads a class that holds a number at dates (or years) and keeps, for each value of the grouping fields, the straight line through its points: how much it changes a year, and how well a line fits.',
  params:[{key:'class',type:'class',means:'The class that holds the numbers over time.',required:true},{key:'x',type:'field',of:'class',means:'The date or year field.',required:true},{key:'y',type:'field',of:'class',means:'The number field.',required:true},{key:'by',type:'fields',of:'class',means:'The fields that tell one series from another.',required:true},MOST],
  script:`${READ}\n${KEEP}\nlet series = {}\nlet names = {}\nfor (r of read(p.by + [p.x, p.y])) {\n  let name = []\n  for (f of p.by) { push(name, str(r[f])) }\n  let k = join(name, ", ")\n  if (series[k] == null) { series[k] = []; names[k] = name }\n  push(series[k], r)\n}\nlet n = 0\nfor (k of keys(series)) {\n  if (len(series[k]) < 3) { continue }\n  let t = calc.trend({rows: series[k], x: p.x, y: p.y})\n  if (t.slope == null) { continue }\n  keep("trend.{{class}}." + p.y + "." + text.normalize({values: [join(names[k], " ")], as: "key"}).values[0], {kind: "trend", about: "{{class}}", subject: k, says: p.y + " of " + k + " changes by " + str(t.slope) + " for each " + p.x + " (fit " + str(t.r2) + ", " + str(t.n) + " points)", detail: t})\n  n = n + 1\n}\nreturn {series: n, findings: sweep()}`},
 {id:'refine.match',layer:'refine',every:'7d',classes:FINDING,title:'The same things found in two classes that name them differently',
  means:'Reads the names in one class and in another and keeps, for each object of the first, the object of the second whose name is most like it — how two sources that spell things differently are brought together. What finds no match is counted.',
  params:[{key:'class',type:'class',means:'The class whose objects are matched.',required:true},{key:'field',type:'field',of:'class',means:'Its name field.',required:true},{key:'other',type:'class',means:'The class they are matched to.',required:true},{key:'other_field',type:'field',of:'other',means:'Its name field.',required:true},{key:'least',type:'number',means:'How alike at least, 0.3 to 1.',default:0.85},{key:'most',type:'number',means:'How many objects of each are read at most (their product is 2 million at most).',default:1400}],
  script:`${READ}\n${KEEP}\nlet left = read([p.field])\nlet right = []\nlet off = 0\nwhile (off < p.most) {\n  let r = {{other}}.list({fields: [p.other_field], limit: 500, offset: off})\n  for (x of r.rows) { push(right, x) }\n  if (len(r.rows) < 500) { break }\n  off = off + 500\n}\nif (off >= p.most) { stop("{{other}} has more than " + str(p.most) + " objects: a part would give a wrong answer. Install the job again with a larger most.", {}) }\nlet names = []\nlet where = {}\nfor (x of right) { if (x[p.other_field] != null) { push(names, x[p.other_field]); where[str(x[p.other_field])] = x.id } }\nlet asked = []\nlet mine = {}\nfor (x of left) {\n  if (x[p.field] == null) { continue }\n  let k = str(x[p.field])\n  if (mine[k] == null) { mine[k] = []; push(asked, x[p.field]) }\n  push(mine[k], x.id)\n}\nlet m = text.similar({left: asked, right: names, least: p.least})\nlet matched = 0\nfor (hit of m.pairs) {\n  for (id of mine[str(hit.left)]) {\n    keep("match.{{class}}.{{other}}." + id, {kind: "match", about: "{{class}}", subject: id, says: id + " (" + str(hit.left) + ") is " + where[str(hit.right)] + " (" + str(hit.right) + ") of {{other}}", detail: {other: "{{other}}", other_id: where[str(hit.right)], score: hit.score}})\n    matched = matched + 1\n  }\n}\nreturn {matched: matched, unmatched: m.unmatched, findings: sweep()}`},
 {id:'io_in.source_watch',layer:'io_in',every:'1d',title:'Whether a source still answers as it did',
  means:'Asks one operation of a source and looks at what comes: the run stops when it fails, gives fewer rows than the least expected, or no longer gives a column that is needed — a source that moved or changed shape shows as a failed check before the data goes stale.',
  params:[{key:'source',type:'ref',of:'source',means:'The source to watch.',required:true},{key:'operation',type:'text',means:'Which of its operations.',required:true},{key:'params',type:'json',means:'The parameters it is asked with.',default:{}},{key:'least',type:'number',means:'The fewest rows it should give.',default:1},{key:'columns',type:'list',means:'Columns that must be there.',default:[]}],
  script:`let got = null\ntry { got = source.ask({id: p.source, operation: p.operation, params: p.params, limit: 500}) } catch (e) { stop(p.source + "." + p.operation + " does not answer: " + str(e), {source: p.source}) }\nlet have = []\nif (len(got.rows) > 0) { have = keys(got.rows[0]) }\nlet missing = []\nfor (c of p.columns) { if (!contains(have, c)) { push(missing, c) } }\nif (len(got.rows) < p.least) { stop(p.source + "." + p.operation + " gave " + str(len(got.rows)) + " rows, fewer than " + str(p.least), {columns: have}) }\nif (len(missing) > 0) { stop(p.source + "." + p.operation + " no longer gives " + join(missing, ", "), {columns: have}) }\nreturn {rows: len(got.rows), columns: have}`},
 {id:'data.insights',layer:'data',every:'1d',classes:INSIGHT,title:'What the refinery found, kept in the data layer',
  means:'Brings the refinery\'s findings into the data layer as the class insight — customers to win back, items to order again, outliers, trends — so that pages show them and outlets send them: the way out reads the data layer only. What the refinery no longer finds is taken away. (The numbers behind one kind of finding come in by a feed of their own: {from: "finding", where: {kind: …}, map: {…: "detail.…"}}.)',
  params:[],
  script:`let have = feed.list({where: {class: "insight"}, limit: 5}).rows\nif (len(have) == 0) {\n  feed.create({id: "insights", data: {class: "insight", from: "finding", map: {kind: "kind", about: "about", subject: "subject", says: "says"}, removes: true}, reason: "what the refinery found, kept for pages and outlets"})\n}\nlet r = feed.run({id: "insights"})\nif (r.ok == false) { stop("the findings could not be brought in: " + str(r.problem), {}) }\nreturn {created: r.created, updated: r.updated, same: r.same, insights: insight.list({count: true, limit: 1}).total}`},
 {id:'data.refresh',layer:'data',every:'1d',title:'A class brought up to date from all its feeds',
  means:'Runs every feed that fills a class, one after another, and says what each made, changed and left; the run stops when a feed failed or the class ends up empty — so one job keeps a class current and shows when it could not.',
  params:[{key:'class',type:'class',means:'The class to keep up to date.',required:true}],
  script:`let feeds = feed.list({where: {class: "{{class}}"}, limit: 200}).rows\nif (len(feeds) == 0) { stop("{{class}} has no feed", {}) }\nlet ran = []\nlet failed = []\nfor (f of feeds) {\n  if (f.status == "off") { continue }\n  let r = feed.run({id: f.id})\n  if (r.ok) { push(ran, {feed: f.id, created: r.created, updated: r.updated, same: r.same}) } else { push(failed, {feed: f.id, problem: r.problem}) }\n}\nlet n = {{class}}.list({count: true, limit: 1}).total\nif (len(failed) > 0) { stop(str(len(failed)) + " of the feeds of {{class}} failed", {failed: failed, ran: ran}) }\nif (n == 0) { stop("{{class}} holds nothing after its feeds ran", {ran: ran}) }\nreturn {objects: n, ran: ran}`},
 {id:'data.from_file',layer:'data',every:'15m',title:'A class kept in step with a file that is sent again',
  means:'Takes the newest file sent under a name into a class: new rows are made, changed ones changed, the same ones left — so sending the file again is all it takes to bring the class up to date. A workbook with several sheets takes one such job a sheet ({how: {sheet: "…"}}). The run stops when there is no such file, when rows failed, or when the class ends up empty.',
  params:[{key:'class',type:'class',means:'The class the rows go into.',required:true},{key:'file',type:'text',means:'The name the file is sent under ("orders.csv"): the newest of that name is taken each time.',required:true},{key:'key',type:'text',means:'The column that names each row (the one file.inspect found when left out).'},{key:'how',type:'json',means:'Which part of the file, when it holds more than one, as file.inspect takes it: {sheet: "Invoices"} of a workbook, {table: 2}, {entry: "data.csv"} of a zip.'}],
  script:`let a = {file: p.file, reason: "kept in step with the file " + p.file}\nif (p.key != null && p.key != "") { a.key = p.key }\nif (p.how != null) { a.how = p.how }\nlet r = {{class}}.import(a)\nlet n = {{class}}.list({count: true, limit: 1}).total\nif (r.failed != null && len(r.failed) > 0) { stop(str(len(r.failed)) + " rows of " + p.file + " were not taken", {failed: r.failed, created: r.created, updated: r.updated}) }\nif (n == 0) { stop("{{class}} holds nothing after " + p.file + " was taken in", {}) }\nreturn {objects: n, created: r.created, updated: r.updated, same: r.same}`},
 {id:'io_out.send_rows',layer:'io_out',every:'1d',title:'A class\'s rows sent out, by chat or mail',
  means:'Reads the first rows of a class — in an order, under a condition — and sends them out by an outlet as a small table: the orders of the day, what is low in stock, the newest sign-ups, or what the refinery found (the class insight, once the data layer keeps it: the job data.insights). Nothing is sent when there are no rows. With date and days only what is recent goes (the new notices of a week); with on, only on that day of the week; and it sends at most once a day, however often it is run.',
  params:[{key:'class',type:'class',means:'The class to send rows of.',required:true},{key:'fields',type:'fields',of:'class',means:'The fields to show, a few.',required:true},{key:'outlet',type:'text',means:'The outlet to send by (outlet.list({}) lists them).',required:true},{key:'title',type:'text',means:'What the message is called.'},{key:'sort',type:'text',means:'The order: a field, or "-field" for the largest first.'},{key:'where',type:'json',means:'Only the rows under this condition: {status: "open"} or {stock: {lt: 10}}.'},{key:'rows',type:'number',means:'How many rows at most (50 at most).',default:20},{key:'date',type:'field',of:'class',means:'A date field, to send only what is recent (with days).'},{key:'days',type:'number',means:'Only the rows whose date is within this many days back from today (with date): 7 for the news of a week.'},{key:'on',type:'text',means:'Only on this day of the week ("Monday"); on other days the job does nothing. Leave the job running daily.'}],
  script:`let day0 = today()\nif (p.on != null && p.on != "") {\n  let wd = weekday(day0)\n  if (lower(wd) != lower(trim(p.on))) { return {sent: false, why: "today is " + wd + ", not " + p.on} }\n}\nlet q = {fields: p.fields, limit: p.rows}\nif (p.sort != null && p.sort != "") { q.sort = p.sort }\nlet w = {}\nif (p.where != null) { w = p.where }\nlet from = null\nif (p.date != null && p.date != "" && p.days != null) {\n  from = day(day0, 0 - p.days)\n  w[p.date] = {gte: from}\n}\nif (len(keys(w)) > 0) { q.where = w }\nlet r = {{class}}.list(q)\nif (len(r.rows) == 0) { return {sent: false, why: "no rows"} }\nlet title = p.title\nif (title == null || title == "") { title = "{{class}}" }\nlet shown = []\nfor (x of r.rows) {\n  let row = {}\n  for (f of p.fields) { row[f] = x[f] }\n  push(shown, row)\n}\nlet said = str(len(shown)) + " shown."\nif (from != null) { said = str(len(shown)) + " shown, from " + from + " to " + day0 + "." }\nlet s = outlet.send({to: p.outlet, subject: title, text: said, rows: shown, once: p.job + " " + day0})\nif (s.sent == false) { return {sent: false, why: s.why} }\nreturn {sent: true, rows: len(shown), left_today: s.left_today}`},
 {id:'io_out.page_check',layer:'io_out',every:'1d',title:'Whether a page still shows something in every block',
  means:'Opens a page as its readers see it and looks at each block: the run stops when the page cannot be opened or a block shows nothing — a page that went empty shows as a failed check before a reader finds it.',
  params:[{key:'page',type:'ref',of:'page',means:'The page to check.',required:true}],
  script:`let pg = null\ntry { pg = page.show({id: p.page}) } catch (e) { stop("the page " + p.page + " cannot be opened: " + str(e), {}) }\nlet empty = []\nlet shown = {}\nfor (b of pg.blocks) { shown[b.title] = len(b.rows); if (len(b.rows) == 0) { push(empty, b.title) } }\nif (len(empty) > 0) { stop("the page " + p.page + " shows nothing in: " + join(empty, ", "), {rows: shown}) }\nreturn {page: p.page, rows: shown}`},
 {id:'audit.completeness',layer:'audit',every:'1d',title:'How much of a class is filled in',
  means:'Reads a class and says, for each field named, what share of the objects have a value. The run stops, with the shares as evidence, when a field is filled in less than the bar — so an unfilled class shows as a failed check.',
  params:[{key:'class',type:'class',means:'The class to check.',required:true},{key:'fields',type:'fields',of:'class',means:'The fields that should be filled in.',required:true},{key:'least',type:'number',means:'The share, 0 to 1, each must reach.',default:0.9},MOST],
  script:`${READ}\nlet rows = read(p.fields)\nlet shares = {}\nlet low = []\nfor (f of p.fields) {\n  let have = 0\n  for (r of rows) { if (r[f] != null && r[f] != "") { have = have + 1 } }\n  let share = 0\n  if (len(rows) > 0) { share = round(have / len(rows), 3) }\n  shares[f] = share\n  if (share < p.least) { push(low, f) }\n}\nif (len(rows) == 0) { stop("{{class}} holds nothing", {objects: 0}) }\nif (len(low) > 0) { stop("{{class}}: " + join(low, ", ") + " filled in less than " + str(p.least), {objects: len(rows), shares: shares}) }\nreturn {objects: len(rows), shares: shares}`},
 {id:'audit.freshness',layer:'audit',every:'1d',title:'Whether a class is still being kept up',
  means:'Looks at when the objects of a class last changed. The run stops when the newest change is older than the days given — a feed that went quiet, a source that changed its address — so staleness shows as a failed check.',
  params:[{key:'class',type:'class',means:'The class to check.',required:true},{key:'days',type:'number',means:'How many days without any change is too long.',default:35}],
  script:`let r = {{class}}.list({sort: "-updated_at", limit: 1, count: true})\nif (len(r.rows) == 0) { stop("{{class}} holds nothing", {objects: 0}) }\nlet last = r.rows[0].updated_at\nif (ms(last) == null) { stop("{{class}}: the last change has no readable time", {last_change: last}) }\nlet days = (ms() - ms(last)) / 86400000\nlet age = round(days, 1)\nif (days > p.days) { stop("{{class}} has not changed for " + str(age) + " days", {last_change: last, objects: r.total}) }\nreturn {objects: r.total, last_change: last, days_ago: age}`},
 {id:'refine.anomalies',layer:'refine',every:'1d',classes:FINDING,title:'The moments a number counted over time stepped out of line',
  means:'Reads a class that holds a number at dates and keeps one finding for each object whose value stands far from the middle of the ones just before it — a spike, a drop, a slip of the source; each says what was expected.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'date',type:'field',of:'class',means:'The date field.',required:true},{key:'value',type:'field',of:'class',means:'The number field.',required:true},{key:'window',type:'number',means:'How many earlier rows say what is usual.',default:7},{key:'k',type:'number',means:'How many typical swings away is out of line.',default:3},MOST],
  script:`${READ}\n${KEEP}\nlet found = calc.anomalies({rows: read([p.date, p.value]), date: p.date, value: p.value, window: p.window, k: p.k})\nfor (x of found.anomalies) {\n  keep("anomaly.{{class}}." + p.value + "." + x.id, {kind: "anomaly", about: "{{class}}", subject: x.id, says: p.value + " was " + str(x[p.value]) + " on " + str(x[p.date]) + ", " + x.direction + " the " + str(x.expected) + " expected", detail: {field: p.value, date: x[p.date], value: x[p.value], expected: x.expected, off_by: x.off_by, direction: x.direction}})\n}\nreturn {checked: found.n, anomalies: found.found, findings: sweep()}`},
 {id:'refine.forecast',layer:'refine',every:'7d',classes:FINDING,title:'What a number counted over time comes to next',
  means:'Reads a class that holds a number at dates (one object a period) and keeps one finding for each of the next periods: the value its course so far leads to, and the range it will most likely fall in. A course carried on, not a promise.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'date',type:'field',of:'class',means:'The date or period field.',required:true},{key:'value',type:'field',of:'class',means:'The number field.',required:true},{key:'ahead',type:'number',means:'How many periods ahead.',default:3},MOST],
  script:`${READ}\n${KEEP}\nlet f = null\ntry { f = calc.forecast({rows: read([p.date, p.value]), date: p.date, value: p.value, ahead: p.ahead}) } catch (e) { stop("{{class}}: " + p.value + " cannot be carried forward: " + str(e), {}) }\nlet i = 0\nfor (x of f.forecast) {\n  i = i + 1\n  keep("forecast.{{class}}." + p.value + "." + str(i), {kind: "forecast", about: "{{class}}", subject: str(x[p.date]), says: p.value + " of {{class}} at " + str(x[p.date]) + ": about " + str(x[p.value]) + " (most likely " + str(x.low) + " to " + str(x.high) + ")", detail: {field: p.value, at: x[p.date], value: x[p.value], low: x.low, high: x.high, trend_per_period: f.trend_per_period, from_points: f.n}})\n}\nreturn {points: f.n, trend_per_period: f.trend_per_period, findings: sweep()}`},
 {id:'refine.growth',layer:'refine',every:'7d',classes:FINDING,title:'How fast a number grew, for each group',
  means:'Reads a class that holds a number over time and keeps, for each value of the grouping fields, the change from its first point to its last and the steady yearly rate that would give it — what "grew 4% a year" is taken from.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'field',type:'field',of:'class',means:'The number field.',required:true},{key:'order',type:'field',of:'class',means:'The date or year field.',required:true},{key:'by',type:'fields',of:'class',means:'The fields that tell one series from another.',required:true},MOST],
  script:`${READ}\n${KEEP}\nlet g = calc.growth({rows: read(p.by + [p.order, p.field]), field: p.field, order: p.order, by: p.by})\nlet n = 0\nfor (x of g.groups) {\n  if (x.n < 2) { continue }\n  let name = []\n  for (f of p.by) { push(name, str(x[f])) }\n  let says = p.field + " of " + join(name, ", ") + " went from " + str(x.first) + " (" + str(x.from) + ") to " + str(x.last) + " (" + str(x.to) + ")"\n  if (x.rate_percent != null) { says = says + ": " + str(round(x.rate_percent, 2)) + "% a period" }\n  keep("growth.{{class}}." + p.field + "." + text.normalize({values: [join(name, " ")], as: "key"}).values[0], {kind: "growth", about: "{{class}}", subject: join(name, ", "), says: says, detail: x})\n  n = n + 1\n}\nreturn {series: n, findings: sweep()}`},
 {id:'refine.customers',layer:'refine',every:'1d',classes:FINDING,title:'Which customers are worth what, and who is slipping away',
  means:'Reads what customers bought and keeps one finding for each kind of customer there is (champions, loyal, new, at risk, lost …) with how many and how much they spent, and one for each customer worth winning back — at risk, or too good to lose — saying how overdue their next purchase is.',
  params:[{key:'class',type:'class',means:'The class of what was bought: orders, payments, visits.',required:true},{key:'customer',type:'field',of:'class',means:'The field that says who bought.',required:true},{key:'date',type:'field',of:'class',means:'The date of the purchase.',required:true},{key:'amount',type:'field',of:'class',means:'The amount paid.',required:true},MOST],
  script:`${READ}\n${KEEP}\nlet r = biz.customers({rows: read([p.customer, p.date, p.amount]), customer: p.customer, date: p.date, amount: p.amount})\nfor (k of r.kinds) {\n  keep("customers.{{class}}.kind." + text.normalize({values: [k.kind], as: "key"}).values[0], {kind: "customer kind", about: "{{class}}", subject: k.kind, says: str(k.customers) + " " + k.kind + " customers of " + str(r.customers) + ", who spent " + str(k.monetary) + " in all", detail: k})\n}\nlet back = 0\nfor (x of r.rows) {\n  if (x.kind != "at risk" && x.kind != "cannot lose") { continue }\n  back = back + 1\n  let says = str(x[p.customer]) + " (" + x.kind + ") bought " + str(x.frequency) + " times, " + str(x.monetary) + " in all, last on " + x.last + " — " + str(x.recency_days) + " days ago"\n  if (x.usual_gap_days != null) { says = says + ", usually every " + str(round(x.usual_gap_days, 0)) + " days" }\n  keep("customers.{{class}}.back." + text.normalize({values: [str(x[p.customer])], as: "key"}).values[0], {kind: "win back", about: "{{class}}", subject: str(x[p.customer]), says: says, detail: x})\n}\nreturn {customers: r.customers, as_of: r.as_of, kinds: len(r.kinds), win_back: back, findings: sweep()}`},
 {id:'refine.cohorts',layer:'refine',every:'7d',classes:FINDING,title:'Whether customers won in one month still buy in the next',
  means:'Reads what customers bought, groups them by the month of their first purchase and keeps one finding a group: how many they were and what share still bought one, two, three … months later — and one for the typical share over all groups.',
  params:[{key:'class',type:'class',means:'The class of what was bought: orders, payments, visits.',required:true},{key:'customer',type:'field',of:'class',means:'The field that says who bought.',required:true},{key:'date',type:'field',of:'class',means:'The date of the purchase.',required:true},{key:'every',type:'text',means:'The period: week, month or quarter.',default:'month'},MOST],
  script:`${READ}\n${KEEP}\nlet r = biz.cohorts({rows: read([p.customer, p.date]), customer: p.customer, date: p.date, every: p.every})\nfor (c of r.cohorts) {\n  let says = str(c.size) + " customers first bought in " + c.cohort\n  if (len(c.retention) > 1) { says = says + "; " + str(round(c.retention[1] * 100, 1)) + "% bought again the " + p.every + " after" }\n  keep("cohort.{{class}}." + c.cohort, {kind: "cohort", about: "{{class}}", subject: c.cohort, says: says, detail: c})\n}\nkeep("cohort.{{class}}.typical", {kind: "cohort", about: "{{class}}", subject: "typical", says: "Of all customers, the share still buying 0, 1, 2 … " + p.every + "s after their first purchase", detail: {every: r.every, typical: r.typical, customers: r.customers}})\nreturn {customers: r.customers, cohorts: len(r.cohorts), findings: sweep()}`},
 {id:'refine.best_sellers',layer:'refine',every:'7d',classes:FINDING,title:'Which few goods (or customers) carry the trade',
  means:'Adds up a number for each item — sales of each product, spending of each customer — and keeps one finding for each item of class A (the few that together make the first 80% of the whole), and one for the classes: how many items each holds and what share of the whole.',
  params:[{key:'class',type:'class',means:'The class to look through: order lines, sales.',required:true},{key:'item',type:'field',of:'class',means:'The field that names the item.',required:true},{key:'value',type:'field',of:'class',means:'The number to add up.',required:true},MOST],
  script:`${READ}\n${KEEP}\nlet r = biz.abc({rows: read([p.item, p.value]), item: p.item, value: p.value})\nlet n = 0\nfor (x of r.rows) {\n  if (x.class != "A") { continue }\n  n = n + 1\n  keep("abc.{{class}}." + p.value + "." + text.normalize({values: [str(x[p.item])], as: "key"}).values[0], {kind: "best seller", about: "{{class}}", subject: str(x[p.item]), says: str(x[p.item]) + " is number " + str(x.rank) + " by " + p.value + ": " + str(x[p.value]) + ", " + str(round(x.share * 100, 1)) + "% of the whole", detail: x})\n}\nkeep("abc.{{class}}." + p.value, {kind: "best seller", about: "{{class}}", subject: "classes", says: str(n) + " of " + str(r.items) + " make the first 80% of " + p.value + " (" + str(r.total) + " in all)", detail: {classes: r.classes, total: r.total, items: r.items}})\nreturn {items: r.items, a: n, findings: sweep()}`},
 {id:'refine.reorder',layer:'refine',every:'1d',classes:FINDING,title:'When to order each item again',
  means:'Reads what was sold and keeps one finding an item: how much goes in a day, how much that varies, and the stock at which to order again so that it lasts the days a delivery takes.',
  params:[{key:'class',type:'class',means:'The class of what was sold: order lines, sales.',required:true},{key:'item',type:'field',of:'class',means:'The field that names the item.',required:true},{key:'date',type:'field',of:'class',means:'The date of the sale.',required:true},{key:'quantity',type:'field',of:'class',means:'How many were sold.',required:true},{key:'lead_days',type:'number',means:'How many days a delivery takes.',default:7},{key:'days',type:'number',means:'How many days back to look.',default:90},MOST],
  script:`${READ}\n${KEEP}\nlet r = biz.reorder({rows: read([p.item, p.date, p.quantity]), item: p.item, date: p.date, quantity: p.quantity, lead_days: p.lead_days, days: p.days})\nfor (x of r.rows) {\n  keep("reorder.{{class}}." + text.normalize({values: [str(x[p.item])], as: "key"}).values[0], {kind: "reorder", about: "{{class}}", subject: str(x[p.item]), says: str(x[p.item]) + ": about " + str(round(x.per_day, 2)) + " a day; order again when " + str(x.reorder_point) + " are left (" + str(x.safety_stock) + " of them a cushion)", detail: x})\n}\nreturn {items: r.items, from: r.from, to: r.to, findings: sweep()}`},
 {id:'refine.adverts',layer:'refine',every:'1d',classes:FINDING,title:'What each advertising channel brings back',
  means:'Adds up what was spent on adverts and what came of it, for each channel or campaign, and keeps one finding each: cost per click, cost per sale, and the money back for each unit spent — with one for all of them together.',
  params:[{key:'class',type:'class',means:'The class of advertising results, a row a campaign and day.',required:true},{key:'by',type:'fields',of:'class',means:'The fields to group by: channel, campaign.',required:true},{key:'spend',type:'field',of:'class',means:'What was spent.',required:true},{key:'clicks',type:'field',of:'class',means:'Clicks.'},{key:'impressions',type:'field',of:'class',means:'Times shown.'},{key:'conversions',type:'field',of:'class',means:'Sales or sign-ups that came of it.'},{key:'revenue',type:'field',of:'class',means:'The money those brought.'},MOST],
  script:`${READ}\n${KEEP}\nlet want = p.by + [p.spend]\nlet told = {rows: [], by: p.by, spend: p.spend}\nfor (k of ["clicks", "impressions", "conversions", "revenue"]) {\n  if (p[k] != null && p[k] != "") {\n    push(want, p[k])\n    told[k] = p[k]\n  }\n}\ntold.rows = read(want)\nlet r = biz.ads(told)\nfor (x of r.rows) {\n  let name = []\n  for (f of p.by) { push(name, str(x[f])) }\n  let says = join(name, ", ") + ": spent " + str(x.spend)\n  if (x.roas != null) { says = says + ", " + str(x.roas) + " back for each unit spent" }\n  if (x.cpa != null) { says = says + ", " + str(x.cpa) + " a sale" }\n  if (x.cpc != null) { says = says + ", " + str(x.cpc) + " a click" }\n  keep("adverts.{{class}}." + text.normalize({values: [join(name, " ")], as: "key"}).values[0], {kind: "advert", about: "{{class}}", subject: join(name, ", "), says: says, detail: x})\n}\nkeep("adverts.{{class}}", {kind: "advert", about: "{{class}}", subject: "all", says: "All adverts together: spent " + str(r.total.spend), detail: r.total})\nreturn {groups: len(r.rows), spend: r.total.spend, findings: sweep()}`},
 {id:'refine.labels',layer:'refine',every:'1d',classes:FINDING,title:'Texts sorted into kinds by the words they hold',
  means:'Reads a text field of a class and keeps, for each object, the kind its words put it in — by rule, with no model asked: the same answer every time, and the words that decided it are kept. What matches no kind is counted and left out.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'field',type:'field',of:'class',means:'The text field.',required:true},{key:'kinds',type:'json',means:'The kinds and the words of each: {air: ["air", "emission"], water: ["water", "wetland"]}.',required:true},MOST],
  script:`${READ}\n${KEEP}\nlet r = text.label({rows: read([p.field]), field: p.field, kinds: p.kinds})\nlet n = 0\nfor (x of r.rows) {\n  if (x.kind == "other") { continue }\n  keep("label.{{class}}." + p.field + "." + x.id, {kind: "label", about: "{{class}}", subject: x.id, says: x.id + " is " + x.kind + " (" + join(x.kind_because, ", ") + ")", detail: {field: p.field, label: x.kind, because: x.kind_because}})\n  n = n + 1\n}\nreturn {labelled: n, counts: r.counts, findings: sweep()}`},
 {id:'refine.kinds_by_meaning',layer:'refine',every:'1d',classes:FINDING,title:'Texts sorted into kinds by what they mean',
  means:'Reads a text field of a class and keeps, for each object, the kind a model puts it in by its meaning — where words would miss what is called otherwise (a ring light is electrical, a sensory ball a toy). Each text is asked about once: a later run asks only for what is new or whose text changed, so a daily run costs little. What fits no kind is kept as "none". For a long history sort by words (refine.labels) and keep this for the rows where the kind matters — narrowed with where.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'field',type:'field',of:'class',means:'The text field (its first 1,500 characters are read).',required:true},{key:'kinds',type:'json',means:'The kinds, each with what it means: {toy: "anything made for children to play with", electrical: "small household goods that plug in or hold a battery"} (2 to 40, lowercase words).',required:true},{key:'about',type:'text',means:'What the texts are, in a few words: "product recall notices".'},{key:'where',type:'json',means:'Only the objects under this condition: {recent: true} or {published: {gte: "2026-12-01"}}.'},{key:'most',type:'number',means:'How many objects are sorted at most.',default:500}],
  script:`${KEEP}
let rows = []
let off = 0
while (off < p.most) {
  let q = {fields: [p.field], limit: 500, offset: off, sort: "id"}
  if (p.where != null) { q.where = p.where }
  let r = {{class}}.list(q)
  for (x of r.rows) { push(rows, x) }
  if (len(r.rows) < 500) { break }
  off = off + 500
}
if (off >= p.most) { stop("More than " + str(p.most) + " objects of {{class}} would be sorted: narrow them with where (the last days, the open ones), or install the job again with a larger most.", {}) }
let old = {}
off = 0
while (true) {
  let f = finding.list({where: {found_by: p.job}, fields: ["subject", "says", "detail"], sort: "id", limit: 500, offset: off}).rows
  for (o of f) { old[o.subject] = o }
  if (len(f) < 500) { break }
  off = off + 500
}
let todo = []
let same = 0
for (x of rows) {
  if (x[p.field] == null) { continue }
  let t = str(x[p.field]).slice(0, 1500)
  if (trim(t) == "") { continue }
  let o = old[x.id]
  if (o != null && o.detail != null && o.detail.text == t) {
    keep(o.id, {kind: "label", about: "{{class}}", subject: x.id, says: o.says, detail: o.detail})
    same = same + 1
  } else { push(todo, {id: x.id, text: t}) }
}
let kinds = []
for (k of keys(p.kinds)) { push(kinds, {key: k, means: str(p.kinds[k])}) }
let counts = {}
let asked = 0
let model_name = null
let i = 0
while (i < len(todo)) {
  let part = todo.slice(i, i + 50)
  let texts = []
  for (x of part) { push(texts, x.text) }
  let a = {texts: texts, kinds: kinds}
  if (p.about != null && p.about != "") { a.about = p.about }
  let r = model.classify(a)
  model_name = r.model
  asked = asked + 1
  let j = 0
  for (x of part) {
    let k = r.kinds[j]
    j = j + 1
    let says = x.id + " fits none of the kinds"
    if (k != null) { says = x.id + " is " + k }
    if (k == null) { k = "none" }
    keep("meaning.{{class}}." + p.field + "." + x.id, {kind: "label", about: "{{class}}", subject: x.id, says: says + " (sorted by meaning, by " + r.model + ")", detail: {field: p.field, label: k, by: "model", model: r.model, text: x.text}})
  }
  i = i + 50
}
for (f of found_now) { let k = f.detail.label; if (counts[k] == null) { counts[k] = 0 }; counts[k] = counts[k] + 1 }
return {sorted: len(todo), kept_as_before: same, model_calls: asked, model: model_name, counts: counts, findings: sweep()}`},
 {id:'refine.keywords',layer:'refine',every:'7d',classes:FINDING,title:'The words that mark each group out',
  means:'Reads a text field of a class and keeps, for each value of the grouping fields, the words its texts use far more than the others do — what each maker, region or year is about, without anyone reading them all.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'field',type:'field',of:'class',means:'The text field.',required:true},{key:'by',type:'fields',of:'class',means:'The fields to group by.',required:true},{key:'top',type:'number',means:'How many words a group.',default:8},MOST],
  script:`${READ}\n${KEEP}\nlet k = text.keywords({rows: read(p.by + [p.field]), field: p.field, by: p.by, top: p.top})\nlet n = 0\nfor (g of k.groups) {\n  if (len(g.keywords) == 0) { continue }\n  let name = []\n  for (f of p.by) { push(name, str(g[f])) }\n  let words = []\n  for (w of g.keywords) { push(words, w.word) }\n  keep("keywords.{{class}}." + p.field + "." + text.normalize({values: [join(name, " ")], as: "key"}).values[0], {kind: "keywords", about: "{{class}}", subject: join(name, ", "), says: join(name, ", ") + " (" + str(g.texts) + " texts): " + join(words, ", "), detail: {field: p.field, texts: g.texts, keywords: g.keywords}})\n  n = n + 1\n}\nreturn {groups: n, findings: sweep()}`},
 {id:'refine.hotspots',layer:'refine',every:'7d',classes:FINDING,title:'Where the objects of a class stand close together',
  means:'Reads where the objects of a class are and keeps one finding for each group that stands together — each within the distance given of another, along the chain: its middle, how many it holds, a few of them. Clusters of sites, outbreaks, events.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'lat',type:'field',of:'class',means:'The latitude field.',default:'lat'},{key:'lon',type:'field',of:'class',means:'The longitude field.',default:'lon'},{key:'km',type:'number',means:'How near two must be to stand together, kilometres.',default:50},{key:'least',type:'number',means:'The fewest a group holds.',default:5},MOST],
  script:`${READ}\n${KEEP}\nlet c = geo.cluster({rows: read([p.lat, p.lon]), lat: p.lat, lon: p.lon, km: p.km, least: p.least})\nlet some = {}\nfor (r of c.rows) { if (r.group != null) { let k = str(r.group); if (some[k] == null) { some[k] = [] }; if (len(some[k]) < 20) { push(some[k], r.id) } } }\nfor (g of c.groups) {\n  let ids = sort(some[str(g.group)])\n  keep("hotspot.{{class}}." + ids[0], {kind: "hotspot", about: "{{class}}", subject: ids[0], says: str(g.n) + " of {{class}} stand within " + str(p.km) + " km of one another around " + str(round(g.lat, 3)) + ", " + str(round(g.lon, 3)), detail: {n: g.n, lat: g.lat, lon: g.lon, km: p.km, some: ids}})\n}\nreturn {groups: len(c.groups), alone: c.alone, findings: sweep()}`},
 {id:'refine.correlations',layer:'refine',every:'7d',classes:FINDING,title:'Which numbers of a class move together',
  means:'Reads the number fields named and keeps, for each pair, how closely they move together (−1 to 1) — where to look for what drives what; moving together is not yet a cause.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'fields',type:'fields',of:'class',means:'The number fields, two to ten.',required:true},MOST],
  script:`${READ}\n${KEEP}\nif (len(p.fields) < 2) { stop("fields names two number fields at least", {}) }\nlet rows = read(p.fields)\nlet pairs = 0\nlet i = 0\nwhile (i < len(p.fields)) {\n  let j = i + 1\n  while (j < len(p.fields)) {\n    let c = calc.correlate({rows: rows, x: p.fields[i], y: p.fields[j]})\n    if (c.r != null) {\n      let how = "hardly move together"\n      if (c.r >= 0.7) { how = "rise together" }\n      if (c.r <= -0.7) { how = "move against each other" }\n      if (c.r > 0.3 && c.r < 0.7) { how = "tend to rise together" }\n      if (c.r < -0.3 && c.r > -0.7) { how = "tend to move against each other" }\n      keep("correlation.{{class}}." + p.fields[i] + "." + p.fields[j], {kind: "correlation", about: "{{class}}", subject: p.fields[i] + ", " + p.fields[j], says: p.fields[i] + " and " + p.fields[j] + " of {{class}} " + how + " (r " + str(c.r) + ", " + str(c.n) + " objects)", detail: {x: p.fields[i], y: p.fields[j], r: c.r, n: c.n}})\n      pairs = pairs + 1\n    }\n    j = j + 1\n  }\n  i = i + 1\n}\nreturn {pairs: pairs, findings: sweep()}`},
 {id:'refine.difference',layer:'refine',every:'7d',classes:FINDING,title:'Whether a number differs between two groups',
  means:'Reads a number field of a class and a field that sorts its objects into two groups, and keeps one finding: the two means, how far apart, and whether the difference is more than chance would give (a test of two groups).',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'field',type:'field',of:'class',means:'The number field.',required:true},{key:'by',type:'field',of:'class',means:'The field with two values.',required:true},MOST],
  script:`${READ}\n${KEEP}\nlet t = null\ntry { t = calc.test({rows: read([p.by, p.field]), field: p.field, by: p.by}) } catch (e) { stop("{{class}}: " + p.field + " by " + p.by + " cannot be tested: " + str(e), {}) }\nlet a = t.groups[0]\nlet b = t.groups[1]\nlet verdict = "no more than chance would give"\nif (t.differ) { verdict = "more than chance would give" }\nkeep("difference.{{class}}." + p.field + "." + p.by, {kind: "difference", about: "{{class}}", subject: p.field + " by " + p.by, says: p.field + " of {{class}}: " + str(a.name) + " " + str(a.mean) + " (" + str(a.n) + "), " + str(b.name) + " " + str(b.mean) + " (" + str(b.n) + ") — a difference of " + str(t.difference) + ", " + verdict + " (p " + str(t.p) + ")", detail: t})\nreturn {differ: t.differ, difference: t.difference, p: t.p, findings: sweep()}`},
 {id:'refine.standouts',layer:'refine',every:'1d',classes:FINDING,title:'Which groups stand out in a number or a rate',
  means:'Reads a field of a class — a number, or yes/no for a rate — and up to six fields that sort its objects into kinds (a driver, a zone, a weekday, a channel), and keeps one finding for each kind, or pair of kinds from two of them, that differs from the rest by more than chance would give after allowing for how many were tried. The strongest is taken first and set aside, so one cause is said once. Where nothing stands out, one finding says so.',
  params:[{key:'class',type:'class',means:'The class to look through.',required:true},{key:'field',type:'field',of:'class',means:'The number field, or a yes/no field for a rate.',required:true},{key:'by',type:'fields',of:'class',means:'The fields that sort the objects into kinds, one to six.',required:true},MOST],
  script:`${READ}\n${KEEP}\nlet t = null\ntry { t = calc.standouts({rows: read(p.by.concat([p.field])), field: p.field, by: p.by}) } catch (e) { stop("{{class}}: " + p.field + " cannot be compared by " + join(p.by, ", ") + ": " + str(e), {}) }\nfor (g of t.rows) {\n  let way = "higher"\n  if (g.difference < 0) { way = "lower" }\n  keep("standout.{{class}}." + p.field + "." + g.group, {kind: "standout", about: "{{class}}", subject: g.group, says: p.field + " of {{class}} is " + way + " for " + g.group + ": " + str(g.mean) + " over " + str(g.n) + " objects, against " + str(g.others) + " for the others (p " + str(g.p) + ", allowing for " + str(t.tried) + " groups tried)", detail: g})\n}\nif (t.found == 0) { keep("standout.{{class}}." + p.field + ".none", {kind: "standout", about: "{{class}}", subject: join(p.by, ", "), says: "No kind of " + join(p.by, ", ") + " stands out in " + p.field + " of {{class}}: none of the " + str(t.tried) + " groups tried differs from the others by more than chance would give", detail: {tried: t.tried, of: t.of, mean: t.mean}}) }\nreturn {found: t.found, tried: t.tried, findings: sweep()}`},
 {id:'audit.ranges',layer:'audit',every:'1d',title:'Whether a number stays within what is possible',
  means:'Reads a number field of a class and looks for values below the lowest or above the highest it can sensibly take (an age of 240, a negative price). The run stops, naming a few of them, when any are found — so an impossible value shows as a failed check.',
  params:[{key:'class',type:'class',means:'The class to check.',required:true},{key:'field',type:'field',of:'class',means:'The number field.',required:true},{key:'low',type:'number',means:'The lowest it may be.',required:true},{key:'high',type:'number',means:'The highest it may be.',required:true},MOST],
  script:`${READ}\nlet rows = read([p.field])\nlet out = []\nlet n = 0\nlet filled = 0\nfor (r of rows) {\n  if (r[p.field] == null) { continue }\n  filled = filled + 1\n  if (r[p.field] < p.low || r[p.field] > p.high) { n = n + 1; if (len(out) < 20) { push(out, {id: r.id, value: r[p.field]}) } }\n}\nif (n > 0) { stop("{{class}}: " + str(n) + " values of " + p.field + " lie outside " + str(p.low) + " to " + str(p.high), {outside: n, some: out, checked: filled}) }\nreturn {checked: filled, outside: 0}`},
 {id:'audit.references',layer:'audit',every:'1d',title:'Whether what a class points to is there',
  means:'Reads a field of a class that holds the id of an object of another class and looks for ids that are not there. The run stops, naming a few, when any point to nothing — a broken link between two classes shows as a failed check.',
  params:[{key:'class',type:'class',means:'The class to check.',required:true},{key:'field',type:'field',of:'class',means:'The field that holds the id.',required:true},{key:'other',type:'class',means:'The class it points to.',required:true},MOST],
  script:`${READ}\nlet there = {}\nlet off = 0\nwhile (off < p.most) {\n  let r = {{other}}.list({fields: ["id"], limit: 500, offset: off})\n  for (x of r.rows) { there[str(x.id)] = true }\n  if (len(r.rows) < 500) { break }\n  off = off + 500\n}\nif (off >= p.most) { stop("{{other}} has more than " + str(p.most) + " objects: a part would give a wrong answer. Install the job again with a larger most.", {}) }\nlet lost = []\nlet n = 0\nlet pointing = 0\nfor (r of read([p.field])) {\n  if (r[p.field] == null || r[p.field] == "") { continue }\n  pointing = pointing + 1\n  if (there[str(r[p.field])] == null) { n = n + 1; if (len(lost) < 20) { push(lost, {id: r.id, points_to: r[p.field]}) } }\n}\nif (n > 0) { stop("{{class}}: " + str(n) + " objects point by " + p.field + " to a {{other}} that is not there", {lost: n, some: lost, checked: pointing}) }\nreturn {checked: pointing, lost: 0}`},
 {id:'audit.unique',layer:'audit',every:'1d',title:'Whether a value that should be one of a kind is',
  means:'Reads a field of a class whose values should each appear once (a code, a number, an address) and looks for values held by more than one object. The run stops, naming a few, when any repeat.',
  params:[{key:'class',type:'class',means:'The class to check.',required:true},{key:'field',type:'field',of:'class',means:'The field whose values should not repeat.',required:true},MOST],
  script:`${READ}\nlet seen = {}\nlet again = {}\nlet n = 0\nlet filled = 0\nfor (r of read([p.field])) {\n  if (r[p.field] == null || r[p.field] == "") { continue }\n  filled = filled + 1\n  let k = str(r[p.field])\n  if (seen[k] == null) { seen[k] = r.id; continue }\n  if (again[k] == null) { n = n + 1; if (n <= 20) { again[k] = [seen[k]] } }\n  if (again[k] != null && len(again[k]) < 10) { push(again[k], r.id) }\n}\nif (n > 0) { stop("{{class}}: " + str(n) + " values of " + p.field + " are held by more than one object", {repeated: n, some: again, checked: filled}) }\nreturn {checked: filled, repeated: 0}`},
 {id:'io_out.pages_check',layer:'io_out',every:'1d',title:'Whether every page still opens and shows something',
  means:'Opens each page that takes no parameters as its readers see it. The run stops, naming them, when a page cannot be opened or shows nothing in any block — one job watches the whole site.',
  params:[],
  script:`let pages = page.list({limit: 500}).rows\nlet broken = []\nlet empty = []\nlet ok = 0\nfor (g of pages) {\n  if (g.params != null && len(g.params) > 0) { continue }\n  let pg = null\n  try { pg = page.show({id: g.id}) } catch (e) { push(broken, {page: g.id, problem: str(e)}); continue }\n  let rows = 0\n  for (b of pg.blocks) { rows = rows + len(b.rows) }\n  if (rows == 0) { push(empty, g.id) } else { ok = ok + 1 }\n}\nif (len(broken) > 0 || len(empty) > 0) { stop(str(len(broken)) + " pages cannot be opened, " + str(len(empty)) + " show nothing", {broken: broken, empty: empty, fine: ok}) }\nreturn {pages: ok}`},
] as Pattern[]).map(p=>[p.id,p]));

const NAME=/^[a-z][a-z0-9_]{1,39}$/;
// A value as the language writes it.
const lit=(v:unknown):string=>Array.isArray(v)?'['+v.map(lit).join(', ')+']':v&&typeof v==='object'?'{'+Object.entries(v as Row).map(([k,x])=>k+': '+lit(x)).join(', ')+'}':JSON.stringify(v??null);
export async function library(db:Db,c:Caller,a:{q?:unknown;id?:unknown}={}):Promise<Row>{
 const here=(await db.query<{id:string;description:string}>(`select id, description from jobs`)).rows;
 const made=(id:string)=>here.filter(j=>String(j.description||'').startsWith('From the library: '+id+'.')).map(j=>j.id);
 if(a.id!==undefined&&a.id!==null&&a.id!==''){const p=PATTERNS[String(a.id)];if(!p)throw new Error('The library has no job "'+String(a.id)+'". job.library({}) lists them.');
  return {id:p.id,layer:p.layer,title:p.title,means:p.means,params:p.params.map(x=>({key:x.key,type:x.type,means:x.means,...(x.required?{required:true}:{}),...(x.default!==undefined?{default:x.default}:{})})),every:p.every||null,...(p.classes?{brings:'class finding (refine)'}:{}),script:p.script,here:made(p.id)};}
 const words=String(a.q||'').toLowerCase().split(/\s+/).filter(Boolean);
 const rows=Object.values(PATTERNS).filter(p=>(c.writes.includes('work')||c.sees.includes(p.layer))&&(!words.length||words.every(w=>(p.id+' '+p.title+' '+p.means).toLowerCase().includes(w))))
  .map(p=>({id:p.id,layer:p.layer,title:p.title,means:p.means,params:p.params.map(x=>x.key+(x.required?'':'?')),here:made(p.id)}));
 return {total:rows.length,rows,next:'job.library({id: "…"}) shows one with its script; job.install({id: "…", params: {…}}) makes a job of it.'};
}
export async function install(db:Db,c:Caller,a:{id?:unknown;name?:unknown;params?:unknown;every?:unknown;reason?:unknown}):Promise<Row>{
 const o=await import('./objects');const p=PATTERNS[String(a.id||'')];if(!p)throw new Error('The library has no job "'+String(a.id||'')+'". job.library({}) lists them.');
 if(!c.writes.includes(p.layer)&&!c.writes.includes('work'))throw new Error('"'+p.id+'" is a job of the '+p.layer+' layer; you write '+(c.writes.join(' and ')||'no layer')+'. Ask that layer with a request (emit request({to: "'+p.layer+'", …})).');
 const given=(a.params&&typeof a.params==='object'&&!Array.isArray(a.params)?a.params:{}) as Row;
 const unknown=Object.keys(given).filter(k=>!p.params.some(x=>x.key===k));if(unknown.length)throw new Error('"'+p.id+'" is not told '+unknown.join(', ')+'. It is told: '+p.params.map(x=>x.key+(x.required?'':'?')+' ('+x.means+')').join(' ')+'.');
 const vals:Row={};const fieldsOf=new Map<string,string[]>();
 for(const x of p.params){let v=given[x.key];if(v===undefined||v===null||v===''){if(x.required)throw new Error('"'+p.id+'" needs '+x.key+': '+x.means);v=x.default;}
  if(x.type==='class'){const d=await o.describe(db as never,{writes:[],sees:[...c.sees],by:c.by},{name:String(v)}).catch(()=>null) as {fields?:{key:string}[]}|null;
   if(!d||!NAME.test(String(v)))throw new Error(x.key+': there is no class "'+String(v)+'" that the '+p.layer+' layer reads.');fieldsOf.set(x.key,(d.fields||[]).map(f=>f.key));}
  else if(v===undefined||v===null){v=null;}       // what may be left out, left out: the script sees null
  else if(x.type==='field'||x.type==='fields'){const list=x.type==='fields'?(typeof v==='string'?[v]:v):[v];
   if(!Array.isArray(list)||!list.length||list.length>10||list.some(f=>typeof f!=='string'))throw new Error(x.key+' is '+(x.type==='fields'?'a list of fields':'a field')+' of the class: '+x.means);
   const have=fieldsOf.get(x.of||'')||[];const bad=(list as string[]).filter(f=>!have.includes(f));if(bad.length)throw new Error(x.key+': "'+String(vals[x.of||''])+'" has no field '+bad.join(', ')+'. It has: '+have.join(', ')+'.');
   v=x.type==='fields'?list:list[0];}
  else if(x.type==='ref'){const got=await o.get(db as never,{writes:[],sees:[...c.sees],by:c.by},{class:String(x.of),id:String(v)}).catch(()=>null);if(!got)throw new Error(x.key+': there is no '+String(x.of)+' "'+String(v)+'". '+String(x.of)+'.list({}) lists them.');v=String(v);}
  else if(x.type==='json'){if(!v||typeof v!=='object'||Array.isArray(v))throw new Error(x.key+' is an object: '+x.means);}
  else if(x.type==='list'){if(!Array.isArray(v)||v.some(y=>typeof y!=='string'))throw new Error(x.key+' is a list of words: '+x.means);}
  else if(x.type==='number'){const n=Number(v);if(!Number.isFinite(n))throw new Error(x.key+' is a number: '+x.means);v=n;}
  else v=String(v);
  vals[x.key]=v;}
 const first=p.params.find(x=>x.type==='class'||x.type==='ref');const name=String(a.name||(p.id.split('.')[1]+(first?'_'+String(vals[first.key]).toLowerCase().replace(/[^a-z0-9]+/g,'_'):''))).slice(0,40);
 if(!NAME.test(name))throw new Error('name is a lowercase word (letters, digits, _), the job\'s own name in its layer.');
 const id=p.layer+'.'+name;if((await db.query(`select 1 from jobs where id=$1`,[id])).rows.length)throw new Error('There is a job "'+id+'" already. Give this one another name ({name: "…"}), or change that one (job.update).');
 const every=a.every===undefined?p.every:a.every===null||a.every===''||a.every==='off'?undefined:String(a.every);
 const reason=String(a.reason||'').trim()||'from the library: '+p.id;
 if(p.classes){const cls=/^class (\w+)/.exec(p.classes)![1];if(!(await db.query(`select 1 from object_kinds where name=$1`,[cls])).rows.length)await o.callTool(db as never,c,'class.define',{source:p.classes,reason:'what the library\'s jobs of the refinery write'});}
 let script=p.script;for(const x of p.params)if(x.type==='class')script=script.split('{{'+x.key+'}}').join(String(vals[x.key]));
 const told={...Object.fromEntries(p.params.filter(x=>x.type!=='class').map(x=>[x.key,vals[x.key]])),job:id};
 script='// '+p.title+' (from the library: '+p.id+'). What it is told:\nlet p = '+lit(told)+'\n'+script;
 await o.create(db as never,c,{class:'job',id,data:{layer:p.layer,title:p.title+(first?': '+String(vals[first.key]):''),description:'From the library: '+p.id+'. '+p.means,script,triggers:every?[{every}]:[]},reason});
 return {job:id,from:p.id,told:vals,runs:every?'every '+every:'by hand',next:'job.run({id: "'+id+'"}) runs it now; job.get("'+id+'") shows its script, which is changed like any job\'s.'};
}
