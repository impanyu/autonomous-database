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
  kind: text, required, indexed "duplicate, outlier, summary, trend or match"
  about: text, required, indexed "The class it is about"
  subject: text, indexed "The object it is about, or the group or series (the values of the grouping fields)"
  says: text, searchable "The finding in a sentence"
  detail: json "The numbers and ids behind it"
  found_by: text, indexed "The job that found it"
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
 {id:'data.refresh',layer:'data',every:'1d',title:'A class brought up to date from all its feeds',
  means:'Runs every feed that fills a class, one after another, and says what each made, changed and left; the run stops when a feed failed or the class ends up empty — so one job keeps a class current and shows when it could not.',
  params:[{key:'class',type:'class',means:'The class to keep up to date.',required:true}],
  script:`let feeds = feed.list({where: {class: "{{class}}"}, limit: 200}).rows\nif (len(feeds) == 0) { stop("{{class}} has no feed", {}) }\nlet ran = []\nlet failed = []\nfor (f of feeds) {\n  if (f.status == "off") { continue }\n  let r = feed.run({id: f.id})\n  if (r.ok) { push(ran, {feed: f.id, created: r.created, updated: r.updated, same: r.same}) } else { push(failed, {feed: f.id, problem: r.problem}) }\n}\nlet n = {{class}}.list({count: true, limit: 1}).total\nif (len(failed) > 0) { stop(str(len(failed)) + " of the feeds of {{class}} failed", {failed: failed, ran: ran}) }\nif (n == 0) { stop("{{class}} holds nothing after its feeds ran", {ran: ran}) }\nreturn {objects: n, ran: ran}`},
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
