// The refinery's tools that put rows in order before they are counted (see refine.ts): the value a row had before,
// one row kept of each thing, every period present, visits told apart, spans joined, rows checked against rules,
// names matched between two lists, the ways people go from one step to the next, how long things last — and a few
// for text, dates and places. Each works on rows the caller holds, reaches no layer and asks no model.
import {type Tool,type Row,fail,rowsOf,inRows,field,fields,numOf,dayOf,xOf,round,grouped,aggregate,plain,alike} from './refine';
const has=(v:unknown)=>v!==null&&v!==undefined&&v!=='';
const nameOf=(a:Row,key:string,otherwise:string):string=>a[key]===undefined?otherwise:typeof a[key]==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(a[key] as string)?a[key] as string:fail(key+' is the name the new field takes: lowercase letters, digits, underscores.');
const intOf=(a:Row,key:string,otherwise:number,least:number,most:number):number=>{if(a[key]===undefined)return otherwise;const n=Number(a[key]);return Number.isInteger(n)&&n>=least&&n<=most?n:fail(key+' is a whole number from '+least+' to '+most+'.');};
const cmp=(x:unknown,y:unknown):number=>{const hx=has(x),hy=has(y);if(!hx||!hy)return hx?-1:hy?1:0;const nx=xOf(x),ny=xOf(y);if(nx!==null&&ny!==null)return nx-ny;return String(x)<String(y)?-1:String(x)>String(y)?1:0;};
const byOf=(a:Row):string[]=>a.by===undefined?[]:fields(a,'by');
const groupsOf=(rows:Row[],by:string[]):Row[][]=>by.length?[...grouped(rows,by).values()]:[rows];
const inOrder=(rows:Row[],f:string):Row[]=>[...rows].sort((x,y)=>cmp(x[f],y[f]));
const pad=(n:number)=>String(n).padStart(2,'0');
const isoDay=(days:number):string=>new Date(days*86400_000).toISOString().slice(0,10);
const timeOf=(v:unknown):number|null=>{if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}/.test(v))return null;const t=Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(v)||v.length===10?v:v+'Z');return Number.isNaN(t)?null:t;};
// Chance that is the same each time for the same seed (so a check can be repeated).
const chance=(seed:number)=>{let s=(seed>>>0)||1;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};};
// Texts given as a list, or as a field of rows: what is made of each goes back the same way.
function textsOf(a:Row):{texts:string[];back:(made:unknown[],as:string)=>Row}{
 if(Array.isArray(a.texts)){if(a.texts.length>20000)fail('texts holds more than 20,000.');return {texts:(a.texts as unknown[]).map(t=>String(t??'')),back:made=>({texts:made})};}
 if(a.rows!==undefined){const rows=rowsOf(a),f=field(a,'field');return {texts:rows.map(r=>String(r[f]??'')),back:(made,as)=>({rows:rows.map((r,i)=>({...r,[as]:made[i]}))})};}
 return fail('Give texts: ["…", "…"], or rows with the field meant: {rows, field: "note"}.');
}
type Ring=[number,number][];
const ringsOf=(shape:unknown):Ring[][]=>{let g=shape as Row|null;if(typeof g==='string'){try{g=JSON.parse(g) as Row;}catch{g=null;}}if(g&&g.type==='Feature')g=g.geometry as Row|null;
 if(!g||typeof g!=='object'||!Array.isArray(g.coordinates))return fail('A shape is a GeoJSON Polygon or MultiPolygon.');
 const polys=(g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:fail('A shape is a GeoJSON Polygon or MultiPolygon, not '+String(g.type)+'.')) as unknown[];
 return polys.map(p=>(p as unknown[]).map(r=>(r as unknown[]).map(c=>{const [x,y]=c as number[];return typeof x==='number'&&typeof y==='number'?[x,y] as [number,number]:fail('A shape\'s points are [longitude, latitude].');})));};
const inRing=(lo:number,la:number,ring:Ring):boolean=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if((yi>la)!==(yj>la)&&lo<(xj-xi)*(la-yi)/(yj-yi)+xi)inside=!inside;}return inside;};
const inShape=(lo:number,la:number,polys:Ring[][]):boolean=>polys.some(p=>p.length>0&&inRing(lo,la,p[0])&&!p.slice(1).some(h=>inRing(lo,la,h)));
const MASKS:Record<string,[RegExp,string]>={
 emails:[/[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){1,6}/g,'[email]'],
 urls:[/\bhttps?:\/\/[^\s<>"')\]]{1,2000}/g,'[link]'],
 cards:[/\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{1,7}\b/g,'[card]'],
 ips:[/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g,'[address]'],
 phones:[/(?<![\w.])\+?\d[\d ().-]{7,18}\d(?![\w])/g,'[phone]'],
 numbers:[/\b\d{6,}\b/g,'[number]'],
};
const STOP=new Set('a an and are as at be been but by can could did do does for from had has have he her his i if in into is it its may me more most my no nor not of on or our she so than that the their them then there these they this to was we were what when which who will with would you your'.split(' '));
const CHECKS:Record<string,RegExp>={email:/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@.]{2,24}$/,url:/^https?:\/\/[^\s]{3,2000}$/,digits:/^\d+$/,phone:/^\+?[\d ().-]{7,20}$/,code:/^[A-Za-z0-9_-]+$/};

export const SHAPE:Record<string,Tool>={
 'calc.lag':{args:'{rows, field, order, by?, steps?, as?}',title:'Each row with the value the row before it had — the rows taken in {order} (a date, say), within each group with {by}: yesterday\'s price beside today\'s, the last order before this one, the reading before. {steps} rows back (1 unless said; -1 is the row after). Put beside the field as <field>_before (<field>_after), or {as}; empty where there is no such row',
  run:a=>{const rows=rowsOf(a),f=field(a,'field'),o=field(a,'order'),by=byOf(a),steps=a.steps===undefined?1:Number(a.steps);if(!Number.isInteger(steps)||steps===0||Math.abs(steps)>1000)fail('steps is a whole number of rows back (1), or forward (-1): not 0.');
   const as=nameOf(a,'as',f+(steps>0?'_before':'_after')),put=new Map<Row,unknown>();
   for(const g of groupsOf(rows,by)){const s=inOrder(g,o);s.forEach((r,i)=>{const from=s[i-steps];put.set(r,from&&has(from[f])?from[f]:null);});}
   const out=rows.map(r=>({...r,[as]:put.get(r)??null}));return {rows:out,as,with_a_value:out.filter(r=>r[as]!==null).length};}},
 'calc.dedupe':{args:'{rows, by, keep?, order?}',title:'One row kept of each thing: the rows that are the same in the fields named ({by: ["email"]}) brought down to one — {keep}: "first" (as given, or in {order}), "last", or "fullest" (the one with most fields filled; the first of those). Says how many were dropped. For near-spellings look first (calc.duplicates); this takes what is written the same',
  run:a=>{const rows=rowsOf(a),by=fields(a,'by'),keep=String(a.keep||'first');inRows(a,'by',by);if(!['first','last','fullest'].includes(keep))fail('keep is "first", "last" or "fullest".');
   const src=a.order===undefined?rows:inOrder(rows,field(a,'order')),filled=(r:Row)=>Object.values(r).filter(has).length,out:Row[]=[];let groups=0;
   for(const g of grouped(src,by).values()){groups++;out.push(keep==='first'?g[0]:keep==='last'?g[g.length-1]:g.reduce((b,r)=>filled(r)>filled(b)?r:b,g[0]));}
   return {rows:out,kept:out.length,dropped:rows.length-out.length,of:rows.length,things:groups};}},
 'calc.resample':{args:'{rows, date, every, agg, by?, fill?}',title:'Every period present, from the first to the last, also those in which nothing happened: the rows gathered by {every} ("day", "week" — named by its Monday — or "month") with what is counted ({agg: {orders: "count", revenue: "sum:amount"}}), and the periods with no rows put in with {fill}: "zero" (the default), "empty" or "previous" (the last period\'s figures carried on — for a level, not a flow). Within each group with {by}. For a chart with no holes, a moving average, a comparison week by week',
  run:a=>{const rows=rowsOf(a),df=field(a,'date'),every=String(a.every||''),by=byOf(a),fill=String(a.fill||'zero');if(!['day','week','month'].includes(every))fail('every is "day", "week" or "month".');if(!['zero','empty','previous'].includes(fill))fail('fill is "zero", "empty" or "previous".');
   const agg=a.agg as Row;if(!agg||typeof agg!=='object'||Array.isArray(agg)||!Object.keys(agg).length)fail('agg is what is counted for each period: {orders: "count", revenue: "sum:amount"}.');
   const keyOf=(d:number):string=>every==='day'?isoDay(d):every==='week'?isoDay(d-((new Date(d*86400_000).getUTCDay()+6)%7)):isoDay(d).slice(0,7);
   const next=(k:string):string=>{if(every==='month'){const [y,m]=k.split('-').map(Number);return m===12?(y+1)+'-01':y+'-'+pad(m+1);}return isoDay((dayOf(k) as number)+(every==='day'?1:7));};
   const out:Row[]=[];let skipped=0,added=0;
   for(const g of groupsOf(rows,by)){const per=new Map<string,Row[]>();for(const r of g){const d=dayOf(r[df]);if(d===null){skipped++;continue;}const k=keyOf(Math.floor(d));(per.get(k)||per.set(k,[]).get(k)!).push(r);}
    const keys=[...per.keys()].sort();if(!keys.length)continue;const head=Object.fromEntries(by.map(b=>[b,g[0][b]]));let last:Row|null=null,n=0;
    for(let k=keys[0];k<=keys[keys.length-1];k=next(k)){if(++n>5000)fail('More than 5,000 periods: take a longer period (every), or fewer rows.');const got=per.get(k);
     const figs:Row=got?Object.fromEntries(Object.entries(agg).map(([nm,spec])=>[nm,aggregate(got,String(spec))])):fill==='previous'&&last?{...last}:Object.fromEntries(Object.keys(agg).map(nm=>[nm,fill==='zero'?0:null]));
     if(got)last=figs;else added++;out.push({...head,[every]:k,...figs,...(got?{}:{filled:true})});}}
   if(out.length>20000)fail('That makes '+out.length+' rows: take a longer period, or fewer groups.');return {rows:out,every,periods:out.length,filled:added,...(skipped?{without_a_date:skipped}:{})};}},
 'calc.sessions':{args:'{rows, time, by?, gap?, as?}',title:'Visits told apart: rows that carry a moment ({time}: "2026-03-01T10:15:00Z") numbered by the sitting they belong to — a new one begins when more than {gap} minutes (30 unless said) pass with nothing, for each person or device with {by}. Each row gets its number (as session, or {as}); comes with one row a sitting (when it began and ended, how long, how many rows) — for clicks, messages, sensor readings, calls',
  run:a=>{const rows=rowsOf(a),tf=field(a,'time'),by=byOf(a),gap=a.gap===undefined?30:Number(a.gap),as=nameOf(a,'as','session');if(!(gap>0&&gap<=525600))fail('gap is a number of minutes above 0.');
   const num=new Map<Row,number>(),sessions:Row[]=[];let skipped=0;
   for(const g of groupsOf(rows,by)){const timed=g.map(r=>({r,t:timeOf(r[tf])})).filter(x=>{if(x.t===null){skipped++;return false;}return true;}).sort((x,y)=>(x.t as number)-(y.t as number));
    const head=Object.fromEntries(by.map(b=>[b,g[0][b]]));let n=0,cur:{from:number;to:number;rows:number}|null=null;
    const close=()=>{if(cur)sessions.push({...head,[as]:n,began:new Date(cur.from).toISOString(),ended:new Date(cur.to).toISOString(),minutes:round((cur.to-cur.from)/60000,4),rows:cur.rows});};
    for(const {r,t} of timed){if(!cur||(t as number)-cur.to>gap*60000){close();n++;cur={from:t as number,to:t as number,rows:0};}cur.to=t as number;cur.rows++;num.set(r,n);}close();}
   const mins=sessions.map(s=>s.minutes as number);
   return {rows:rows.map(r=>({...r,[as]:num.get(r)??null})),sessions,n:sessions.length,avg_minutes:sessions.length?round(mins.reduce((s,x)=>s+x,0)/mins.length,4):null,avg_rows:sessions.length?round(sessions.reduce((s,x)=>s+(x.rows as number),0)/sessions.length,4):null,...(skipped?{without_a_time:skipped}:{})};}},
 'calc.intervals':{args:'{rows, start, end, by?}',title:'Spans joined: rows that each run from a {start} to an {end} (dates, or numbers) brought down to the stretches they cover together — spans that overlap or touch become one — with how long each is, how much is covered in all, the gaps between, and which rows overlap another. Within each group with {by}. For bookings of a room, shifts, subscriptions, outages, leave',
  run:a=>{const rows=rowsOf(a),sf=field(a,'start'),ef=field(a,'end'),by=byOf(a);const covered:Row[]=[],gaps:Row[]=[],clash:Row[]=[];let skipped=0,total=0;
   const dates=rows.some(r=>typeof r[sf]==='string'),show=(x:number):unknown=>dates?isoDay(x):x;
   for(const g of groupsOf(rows,by)){const head=Object.fromEntries(by.map(b=>[b,g[0][b]]));
    const sp=g.map(r=>({r,s:xOf(r[sf]),e:xOf(r[ef])})).filter(x=>{if(x.s===null||x.e===null||x.e<x.s){skipped++;return false;}return true;}).sort((x,y)=>(x.s as number)-(y.s as number)) as {r:Row;s:number;e:number}[];
    let cur:{s:number;e:number;n:number}|null=null,latest:{r:Row;e:number}|null=null;
    for(const x of sp){if(latest&&x.s<latest.e&&clash.length<200)clash.push({...head,first:latest.r,second:x.r,shared:round(Math.min(latest.e,x.e)-x.s,6)});
     if(!latest||x.e>latest.e)latest={r:x.r,e:x.e};
     if(cur&&x.s<=cur.e){cur.e=Math.max(cur.e,x.e);cur.n++;}else{if(cur){covered.push({...head,start:show(cur.s),end:show(cur.e),length:round(cur.e-cur.s,6),rows:cur.n});total+=cur.e-cur.s;gaps.push({...head,start:show(cur.e),end:show(x.s),length:round(x.s-cur.e,6)});}cur={s:x.s,e:x.e,n:1};}}
    if(cur){covered.push({...head,start:show(cur.s),end:show(cur.e),length:round(cur.e-cur.s,6),rows:cur.n});total+=cur.e-cur.s;}}
   return {covered,gaps,overlaps:clash,covered_in_all:round(total,6),unit:dates?'days':'as given',...(skipped?{left_out:skipped,why:'no start, no end, or an end before its start'}:{})};}},
 'calc.check':{args:'{rows, rules}',title:'Rows checked against rules, before they are trusted: {rules: [{field: "email", required: true, is: "email"}, {field: "amount", type: "number", min: 0, max: 100000}, {field: "status", among: ["open", "closed"]}, {field: "id", unique: true}, {field: "code", longest: 12}]} — type is number, date, text or flag; is names a form (email, url, phone, digits, code). Gives, for each rule that is broken, how many rows break it with a few of them, and how many rows are clean — nothing is changed',
  run:a=>{const rows=rowsOf(a),rules=a.rules;if(!Array.isArray(rules)||!rules.length||rules.length>60)fail('rules is a list of up to 60 rules, each naming its field: [{field: "amount", type: "number", min: 0}].');
   const bad=new Set<number>(),problems:Row[]=[];
   const note=(rule:string,f:string,idx:number[])=>{if(!idx.length)return;idx.forEach(i=>bad.add(i));problems.push({field:f,rule,rows:idx.length,examples:idx.slice(0,5).map(i=>({row:i+1,value:rows[i][f]??null}))});};
   for(const ru of rules as Row[]){if(!ru||typeof ru!=='object'||typeof ru.field!=='string'||!ru.field)fail('Each rule names its field: {field: "amount", min: 0}.');const f=ru.field as string;
    const unknown=Object.keys(ru).filter(k=>!['field','required','type','is','min','max','among','unique','longest'].includes(k));if(unknown.length)fail('A rule says: field, required, type, is, min, max, among, unique, longest — not '+unknown.join(', ')+'.');
    const where=(test:(v:unknown)=>boolean):number[]=>rows.map((r,i)=>has(r[f])&&!test(r[f])?i:-1).filter(i=>i>=0);
    if(ru.required)note('required',f,rows.map((r,i)=>has(r[f])?-1:i).filter(i=>i>=0));
    if(ru.type!==undefined){const t=String(ru.type);if(!['number','date','text','flag'].includes(t))fail('type is number, date, text or flag.');
     note('type: '+t,f,where(v=>t==='number'?numOf(v)!==null:t==='date'?dayOf(v)!==null:t==='flag'?typeof v==='boolean':typeof v==='string'));}
    if(ru.is!==undefined){const re=CHECKS[String(ru.is)];if(!re)fail('is names a form: '+Object.keys(CHECKS).join(', ')+'.');note('is: '+String(ru.is),f,where(v=>typeof v==='string'&&v.length<=3000&&re.test(v.trim())));}
    if(ru.min!==undefined)note('min: '+String(ru.min),f,where(v=>cmp(v,ru.min)>=0));
    if(ru.max!==undefined)note('max: '+String(ru.max),f,where(v=>cmp(v,ru.max)<=0));
    if(ru.among!==undefined){if(!Array.isArray(ru.among)||!ru.among.length)fail('among is the list of values allowed.');const ok=new Set((ru.among as unknown[]).map(String));note('among',f,where(v=>ok.has(String(v))));}
    if(ru.longest!==undefined){const n=Number(ru.longest);if(!(n>=1))fail('longest is a number of letters.');note('longest: '+n,f,where(v=>String(v).length<=n));}
    if(ru.unique){const seen=new Map<string,number>(),twice:number[]=[];rows.forEach((r,i)=>{if(!has(r[f]))return;const k=typeof r[f]==='object'?JSON.stringify(r[f]):String(r[f]);if(seen.has(k))twice.push(i);else seen.set(k,i);});note('unique',f,twice);}}
   return {ok:problems.length===0,checked:rows.length,clean:rows.length-bad.size,with_a_problem:bad.size,problems};}},
 'calc.recode':{args:'{rows, field, map, otherwise?, as?}',title:'Values written many ways brought to one: {field: "country", map: {"USA": "United States", "U.S.": "United States", "UK": "United Kingdom"}} — compared without regard to capitals, accents, punctuation or spaces. What the map does not name is kept as it is, or takes {otherwise: {value: "Other"}}. Written back to the field, or beside it with {as}; says how many changed and which values the map did not name, the commonest first',
  run:a=>{const rows=rowsOf(a),f=field(a,'field'),as=nameOf(a,'as',f),m=a.map as Row;if(!m||typeof m!=='object'||Array.isArray(m)||!Object.keys(m).length)fail('map says what each value becomes: {"USA": "United States"}.');
   const tight=(v:string)=>plain(v).replace(/ /g,''),exact=new Map(Object.entries(m)),loose=new Map(Object.entries(m).map(([k,v])=>[tight(k),v]));const other=a.otherwise as Row|undefined;if(other!==undefined&&(!other||typeof other!=='object'||!('value' in other)))fail('otherwise is {value: …}: what a value the map does not name becomes.');
   let changed=0;const missed=new Map<string,number>();
   const out=rows.map(r=>{const v=r[f];if(!has(v))return as===f?r:{...r,[as]:v??null};const k=String(v);const to=exact.has(k)?exact.get(k):loose.has(tight(k))?loose.get(tight(k)):undefined;
    if(to===undefined){missed.set(k,(missed.get(k)||0)+1);return {...r,[as]:other?other.value:v};}if(to!==v)changed++;return {...r,[as]:to};});
   return {rows:out,changed,not_named:[...missed].sort((x,y)=>y[1]-x[1]).slice(0,30).map(([value,n])=>({value,rows:n}))};}},
 'calc.concentration':{args:'{rows, value, by?}',title:'How unevenly a total is spread: over the rows, or over what {by} names (customers, products, suppliers — their rows summed). Gives the Gini figure (0: all alike; towards 1: one holds everything), the Herfindahl figure (0 to 10,000: above 2,500 a few dominate), the share of the largest one, five and ten, and how many make up half. For dependence on a few customers, a market\'s shares, a long tail',
  run:a=>{const rows=rowsOf(a),vf=field(a,'value'),by=byOf(a);const parts=groupsOf(rows,by.length?by:[]).length&&by.length?[...grouped(rows,by).values()].map(g=>({name:by.map(b=>g[0][b]).join(' · '),v:g.reduce((s,r)=>s+(numOf(r[vf])??0),0)})):rows.map((r,i)=>({name:String(i+1),v:numOf(r[vf])??0}));
   const pos=parts.filter(p=>p.v>0).sort((x,y)=>y.v-x.v),n=pos.length,total=pos.reduce((s,p)=>s+p.v,0);if(n<2||!(total>0))fail('Fewer than two parts hold a number above 0 in "'+vf+'": there is nothing to compare.');
   const asc=[...pos].reverse();let cum=0,area=0;for(const p of asc){area+=cum+p.v/2;cum+=p.v;}const gini=1-2*area/(n*total);
   const share=(k:number)=>round(pos.slice(0,k).reduce((s,p)=>s+p.v,0)/total*100,4);let half=0,run=0;for(const p of pos){run+=p.v;half++;if(run>=total/2)break;}
   return {parts:n,total:round(total),gini:round(gini,4),herfindahl:Math.round(pos.reduce((s,p)=>s+(p.v/total*100)**2,0)),largest_share:share(1),largest_5_share:share(Math.min(5,n)),largest_10_share:share(Math.min(10,n)),make_up_half:half,
    largest:pos.slice(0,10).map(p=>({name:p.name,value:round(p.v),share:round(p.v/total*100,4)})),...(parts.length-n?{left_out:parts.length-n,why:'nothing above 0'}:{})};}},
 'calc.match':{args:'{rows, with, on, to?, least?, take?}',title:'Two lists that name the same things differently, put together: for each row, the row of {with} whose {to} field (the same name as {on} unless said) is most like its {on} — names compared as text.normalize makes them, near-spellings taken down to {least} (0.85 unless said). The fields named in {take} come over from the row found, with how alike (match_score); rows with no match stay, marked. For a customer list against invoices, suppliers against a register, products against a catalogue',
  run:a=>{const rows=rowsOf(a),other=rowsOf(a,'with'),on=field(a,'on'),to=typeof a.to==='string'&&a.to?a.to:on,least=a.least===undefined?0.85:Number(a.least),take=a.take===undefined?[]:fields(a,'take');
   if(!(least>0&&least<=1))fail('least is how alike two names must be, above 0 up to 1 (0.85 unless said).');if(rows.length*other.length>4_000_000)fail('That is '+rows.length+' rows against '+other.length+': too many to compare one by one (4,000,000 pairs at most). Narrow one list first.');
   const cand=other.map(r=>({r,k:plain(r[to])})).filter(c=>c.k),exact=new Map<string,Row>();for(const c of cand)if(!exact.has(c.k))exact.set(c.k,c.r);let matched=0,same=0;
   const out=rows.map(r=>{const k=plain(r[on]);let best:Row|null=null,score=0;if(k){const e=exact.get(k);if(e){best=e;score=1;same++;}else for(const c of cand){if(Math.abs(c.k.length-k.length)>Math.max(c.k.length,k.length)*(1-least))continue;const s=alike(k,c.k,least);if(s>score){score=s;best=c.r;}}}
    if(!best||score<least)return {...r,matched:false};matched++;return {...r,matched:true,match:best[to],match_score:round(score,4),...Object.fromEntries(take.map(t=>[r[t]===undefined?t:'match_'+t,best![t]??null]))};});
   return {rows:out,matched,written_the_same:same,near:matched-same,unmatched:rows.length-matched};}},
 'calc.paths':{args:'{rows, by, order, step, longest?}',title:'The ways people go from one step to the next: rows that say who ({by}), when ({order}) and what ({step} — a page, a stage, an event). Gives how often each step is followed by each other (with the share of those leaving the first), the commonest whole ways through (up to {longest} steps, 5 unless said), where people begin and where they end. For journeys through a site, a sales process, a support case',
  run:a=>{const rows=rowsOf(a),by=fields(a,'by'),o=field(a,'order'),sf=field(a,'step'),longest=intOf(a,'longest',5,2,12);
   const tr=new Map<string,Map<string,number>>(),ways=new Map<string,number>(),starts=new Map<string,number>(),ends=new Map<string,number>();let who=0;
   for(const g of grouped(rows,by).values()){const steps=inOrder(g,o).map(r=>r[sf]).filter(has).map(String);if(!steps.length)continue;who++;
    const seq=steps.filter((s,i)=>i===0||s!==steps[i-1]);starts.set(seq[0],(starts.get(seq[0])||0)+1);ends.set(seq[seq.length-1],(ends.get(seq[seq.length-1])||0)+1);
    for(let i=0;i+1<seq.length;i++){const m=tr.get(seq[i])||tr.set(seq[i],new Map()).get(seq[i])!;m.set(seq[i+1],(m.get(seq[i+1])||0)+1);}
    const w=seq.slice(0,longest).join(' → ')+(seq.length>longest?' → …':'');ways.set(w,(ways.get(w)||0)+1);}
   if(!who)fail('No row has a step in "'+sf+'".');const top=(m:Map<string,number>,k:number)=>[...m].sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0])).slice(0,k);
   const moves:Row[]=[];for(const [from,m] of tr){const all=[...m.values()].reduce((s,x)=>s+x,0);for(const [to,n] of m)moves.push({from,to,n,share:round(n/all*100,4)});}
   return {people:who,moves:moves.sort((x,y)=>(y.n as number)-(x.n as number)).slice(0,200),ways:top(ways,20).map(([way,n])=>({way,n,share:round(n/who*100,4)})),begin:top(starts,10).map(([step,n])=>({step,n})),end:top(ends,10).map(([step,n])=>({step,n}))};}},
 'calc.encode':{args:'{rows, field, most?}',title:'A field of kinds made into numbers: a column of 1 and 0 for each of its commonest values (<field>_<value>; up to {most}, 12 unless said — the rest fall in <field>_other), so that kinds can be correlated, regressed on or clustered with numbers. Says which columns were made',
  run:a=>{const rows=rowsOf(a),f=field(a,'field'),most=intOf(a,'most',12,1,40);const count=new Map<string,number>();for(const r of rows)if(has(r[f]))count.set(String(r[f]),(count.get(String(r[f]))||0)+1);if(!count.size)fail('No row has a value in "'+f+'".');
   const vals=[...count].sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0])).slice(0,most).map(v=>v[0]),used=new Set<string>();
   const cols=vals.map(v=>{let c=f+'_'+(plain(v).replace(/ /g,'_').replace(/[^a-z0-9_]/g,'').slice(0,30)||'value');while(used.has(c))c+='_';used.add(c);return {value:v,column:c};}),rest=count.size>vals.length?f+'_other':null,known=new Set(vals);
   return {rows:rows.map(r=>({...r,...Object.fromEntries(cols.map(c=>[c.column,has(r[f])&&String(r[f])===c.value?1:0])),...(rest?{[rest]:has(r[f])&&!known.has(String(r[f]))?1:0}:{})})),columns:[...cols,...(rest?[{value:'(the rest)',column:rest}]:[])]};}},
 'calc.split':{args:'{rows, share?, by?, seed?}',title:'Rows parted in two by chance: {share} of them (0.8 unless said) in the first part, the rest in the second — the same parts each time for the same {seed}. With {by}, each kind keeps its share in both parts. For a rule tried on rows it has not seen, a test group and a control group, a pilot',
  run:a=>{const rows=rowsOf(a),share=a.share===undefined?0.8:Number(a.share),by=byOf(a),rnd=chance(a.seed===undefined?1:Number(a.seed)||1);if(!(share>0&&share<1))fail('share is the part that goes first, between 0 and 1 (0.8).');
   const first:Row[]=[],second:Row[]=[];for(const g of groupsOf(rows,by)){const s=g.map(r=>({r,k:rnd()})).sort((x,y)=>x.k-y.k).map(x=>x.r),n=Math.round(s.length*share);first.push(...s.slice(0,n));second.push(...s.slice(n));}
   return {first,second,in_first:first.length,in_second:second.length};}},
 'calc.top':{args:'{rows, by, sort, n?, lowest?}',title:'The first few of each group: within what {by} names, the {n} rows (3 unless said) highest in {sort} — lowest with {lowest: true} — each with its place. The best sellers of each category, the latest order of each customer ({sort: "date", n: 1}), the three slowest tickets of each team',
  run:a=>{const rows=rowsOf(a),by=fields(a,'by'),sf0=field(a,'sort'),n=intOf(a,'n',3,1,1000),low=a.lowest===true;inRows(a,'by',by);inRows(a,'sort',[sf0]);
   // ("-amount", as the other tools write largest first, is the same as "amount" here: the highest come first unless {lowest})
   const sf=sf0.startsWith('-')&&!rows.some(r=>sf0 in r)?sf0.slice(1):sf0;const out:Row[]=[];
   for(const g of grouped(rows,by).values()){const s=inOrder(g.filter(r=>has(r[sf])),sf);if(!low)s.reverse();s.slice(0,n).forEach((r,i)=>out.push({...r,place:i+1}));}
   return {rows:out,groups:grouped(rows,by).size};}},
 'calc.weighted':{args:'{rows, value, weight, by?}',title:'An average in which each row counts by its weight: the mean of {value} weighted by {weight} — a price by the quantity sold at it, a rating by the number who gave it, a rate by the size of what it is a rate of. For each group with {by}. Beside it the plain mean, to show what the weighting changes',
  run:a=>{const rows=rowsOf(a),vf=field(a,'value'),wf=field(a,'weight'),by=byOf(a);
   const of=(g:Row[]):Row=>{let sw=0,swv=0,sv=0,n=0;for(const r of g){const v=numOf(r[vf]),w=numOf(r[wf]);if(v===null||w===null||w<0)continue;sw+=w;swv+=w*v;sv+=v;n++;}return {mean:sw>0?round(swv/sw):null,plain_mean:n?round(sv/n):null,weight:round(sw),rows:n};};
   return by.length?{rows:[...grouped(rows,by).values()].map(g=>({...Object.fromEntries(by.map(b=>[b,g[0][b]])),...of(g)})),overall:of(rows)}:of(rows);}},
 'calc.allocate':{args:'{rows, total, weight, as?, step?}',title:'A total shared out in proportion, so that the parts add up to it exactly: {total: 10000, weight: "headcount"} gives each row its part of the total by its weight, in units of {step} (0.01 unless said; 1 for whole things) — what rounding leaves over goes to the rows that lost most by it. Put beside each row as allocated, or {as}. For a budget over departments, a cost over products, seats over regions',
  run:a=>{const rows=rowsOf(a),wf=field(a,'weight'),as=nameOf(a,'as','allocated'),total=numOf(a.total),step=a.step===undefined?0.01:Number(a.step);if(total===null||total<0)fail('total is the number to share out, 0 or more.');if(!(step>0))fail('step is the smallest unit a part comes in: 0.01, or 1.');
   const w=rows.map(r=>Math.max(0,numOf(r[wf])??0)),sw=w.reduce((s,x)=>s+x,0);if(!(sw>0))fail('No row has a weight above 0 in "'+wf+'".');
   const units=Math.round((total as number)/step);if(Math.abs(units*step-(total as number))>step/1000)fail('The total is not a whole number of steps of '+step+'.');
   const raw=w.map(x=>units*x/sw),base=raw.map(Math.floor);let left=units-base.reduce((s,x)=>s+x,0);
   for(const i of raw.map((x,i)=>({i,f:x-Math.floor(x)})).sort((x,y)=>y.f-x.f||x.i-y.i).map(x=>x.i)){if(left<=0)break;base[i]++;left--;}
   const dp=Math.max(0,Math.ceil(-Math.log10(step)-1e-9));return {rows:rows.map((r,i)=>({...r,[as]:Number((base[i]*step).toFixed(dp))})),total,shared_among:w.filter(x=>x>0).length};}},
 'calc.survival':{args:'{rows, start, end, unit?, as_of?}',title:'How long things last, when some have not ended yet: rows with a {start} date and an {end} date that is empty while the thing goes on (customers, subscriptions, employees, machines, open cases). Gives, by the Kaplan-Meier way, the share still going after each length of time ({unit}: "days", "weeks" or "months" — months unless said), the length by which half have ended, and the share still going at 3, 6, 12 and 24. Those not ended are counted up to {as_of} (the latest date in the rows unless said) — leaving them out, or treating them as ended, both give a wrong answer',
  run:a=>{const rows=rowsOf(a),sf=field(a,'start'),ef=field(a,'end'),unit=String(a.unit||'months'),per=unit==='days'?1:unit==='weeks'?7:unit==='months'?30.4375:fail('unit is "days", "weeks" or "months".');
   // whole months by the calendar: from the 1st of January to the 1st of March is two
   const whole=(x:number,y:number):number=>{const p=new Date(x*86400_000),q=new Date(y*86400_000);return (q.getUTCFullYear()-p.getUTCFullYear())*12+q.getUTCMonth()-p.getUTCMonth()-(q.getUTCDate()<p.getUTCDate()?1:0);};
   let latest=-Infinity;for(const r of rows)for(const f of [sf,ef]){const d=dayOf(r[f]);if(d!==null&&d>latest)latest=d;}const asOf=a.as_of===undefined?latest:dayOf(a.as_of)??fail('as_of is a date: "2026-12-31".');
   const obs:{t:number;ended:boolean}[]=[];let skipped=0;for(const r of rows){const s=dayOf(r[sf]);if(s===null){skipped++;continue;}const e=has(r[ef])?dayOf(r[ef]):null;if(has(r[ef])&&e===null){skipped++;continue;}const until=e===null?asOf:e;if(until<s){skipped++;continue;}obs.push({t:unit==='months'?whole(s,until):Math.floor((until-s)/per),ended:e!==null});}
   if(obs.length<5)fail('Only '+obs.length+' rows have a start to count from: at least 5 are needed.');
   const times=[...new Set(obs.filter(o=>o.ended).map(o=>o.t))].sort((x,y)=>x-y);let still=1;const curve:Row[]=[];let median:number|null=null;
   for(const t of times){const atRisk=obs.filter(o=>o.t>=t).length,ended=obs.filter(o=>o.ended&&o.t===t).length;still*=1-ended/atRisk;curve.push({after:t,at_risk:atRisk,ended,still_going:round(still*100,4)});if(median===null&&still<=0.5+1e-9)median=t;}
   const at=(t:number):number=>{let v=100;for(const c of curve){if((c.after as number)<=t)v=c.still_going as number;else break;}return v;},longest=Math.max(...obs.map(o=>o.t));
   return {n:obs.length,ended:obs.filter(o=>o.ended).length,still_going:obs.filter(o=>!o.ended).length,unit,half_ended_after:median,...Object.fromEntries([3,6,12,24].filter(t=>t<=longest).map(t=>['still_going_after_'+t,at(t)])),curve:curve.slice(0,400),...(median===null?{note:'Fewer than half have ended: the length by which half end cannot be said yet.'}:{}),...(skipped?{left_out:skipped,why:'no start, or an end that is not a date or lies before the start'}:{})};}},
 'text.mask':{args:'{texts?, rows?, field?, what?, as?}',title:'What tells who someone is, taken out of a text before it is shown, embedded or sent to a model: emails, phones, cards, links, network addresses and long numbers (account and identity numbers) replaced by [email], [phone], [card], [link], [address], [number]. {what} names which (all unless said: ["emails", "phones"]). {texts}, or {rows, field} (written back to the field, or beside it with {as}). Says how many of each were taken out. By rule: a name or a street is not recognised — say so where it matters',
  run:a=>{const {texts,back}=textsOf(a),what=a.what===undefined?Object.keys(MASKS):fields(a,'what');const bad=what.filter(w=>!MASKS[w]);if(bad.length)fail('what names: '+Object.keys(MASKS).join(', ')+' — not '+bad.join(', ')+'.');
   const order=Object.keys(MASKS).filter(w=>what.includes(w)),took:Record<string,number>=Object.fromEntries(order.map(w=>[w,0]));
   const made=texts.map(t=>{let s=t.length>200000?t.slice(0,200000):t;for(const w of order)s=s.replace(MASKS[w][0],()=>{took[w]++;return MASKS[w][1];});return s;});
   return {...back(made,nameOf(a,'as',typeof a.field==='string'?a.field:'masked')),taken_out:took};}},
 'text.summary':{args:'{text, sentences?}',title:'A long text brought down to its few sentences that say most: the {sentences} (3 unless said) that carry the words the text uses most, given in the order they stand — taken out of the text as written, nothing reworded, no model asked. For a first look at a report, a description for a list; a summary in other words is a model\'s work',
  run:a=>{const text=typeof a.text==='string'?a.text:fail('text is the text to bring down.');if(text.length>400000)fail('The text is longer than 400,000 letters: give a part of it.');const want=intOf(a,'sentences',3,1,20);
   const sents=(text.replace(/\s+/g,' ').match(/[^.!?。！？]+[.!?。！？]+["”’)]*|[^.!?。！？]+$/g)||[]).map(s=>s.trim()).filter(s=>s.length>=8);if(sents.length<=want)return {summary:sents.join(' '),sentences:sents,of:sents.length};
   const wordsOf=(s:string):string[]=>{const out:string[]=[];for(const w of plain(s).split(' ')){if(!w)continue;if(/[\u3040-\u30ff\u3400-\u9fff]/.test(w)){for(let i=0;i+1<w.length;i++)out.push(w.slice(i,i+2));}else if(w.length>2&&!STOP.has(w))out.push(w);}return out;};
   const freq=new Map<string,number>(),per=sents.map(wordsOf);for(const ws of per)for(const w of new Set(ws))freq.set(w,(freq.get(w)||0)+1);
   const score=per.map((ws,i)=>{const u=[...new Set(ws)].filter(w=>(freq.get(w)||0)>1);return {i,s:ws.length?u.reduce((t,w)=>t+(freq.get(w) as number),0)/Math.sqrt(ws.length+4)*(i===0?1.15:1):0};});
   const keep=score.sort((x,y)=>y.s-x.s||x.i-y.i).slice(0,want).map(x=>x.i).sort((x,y)=>x-y).map(i=>sents[i]);return {summary:keep.join(' '),sentences:keep,of:sents.length};}},
 'date.fiscal':{args:'{date?, rows?, field?, starts?, as?}',title:'A date in the year a business keeps: with the business year beginning in month {starts} (4 for April; 1 unless said), the fiscal year — named by the calendar year it ends in — the quarter (1 to 4) and the month (1 to 12) of it. {date: "2026-05-20", starts: 4} is year 2027, quarter 1, month 2. With rows, put beside the field as fiscal_year, fiscal_quarter, fiscal_month and fiscal_period ("FY2027 Q1"), or under {as}_…',
  run:a=>{const starts=intOf(a,'starts',1,1,12),of=(v:unknown):Row|null=>{if(typeof v!=='string'||!/^\d{4}-\d{2}/.test(v))return null;const y=Number(v.slice(0,4)),m=Number(v.slice(5,7));if(!(m>=1&&m<=12))return null;
    const fm=(m-starts+12)%12+1,fy=starts===1?y:m>=starts?y+1:y,q=Math.ceil(fm/3);return {fiscal_year:fy,fiscal_quarter:q,fiscal_month:fm,fiscal_period:'FY'+fy+' Q'+q};};
   if(a.rows!==undefined){const rows=rowsOf(a),f=field(a,'field'),p=a.as===undefined?'':nameOf(a,'as','')+'_';let n=0;
    return {rows:rows.map(r=>{const x=of(r[f]);if(!x)return r;n++;return {...r,...Object.fromEntries(Object.entries(x).map(([k,v])=>[p?k.replace(/^fiscal_/,p):k,v]))};}),dated:n,starts};}
   return of(a.date)??fail('date is a date written year first: "2026-05-20" — or give {rows, field}.');}},
 'date.workday':{args:'{from?, days, rows?, off?, as?}',title:'The date so many working days on: {from: "2026-12-23", days: 5} is the fifth working day after — Saturdays and Sundays not counted, nor the days of {off: ["2026-12-25"]} (public holidays: the source nager_date has each country\'s). A negative number goes back. With rows, {from} names the date field and {days} a number or the field that holds it; put beside it as <from>_due, or {as}. For due dates, delivery promises, notice periods',
  run:a=>{const off=new Set(a.off===undefined?[]:Array.isArray(a.off)&&a.off.every(d=>typeof d==='string'&&dayOf(d)!==null)?(a.off as string[]).map(d=>d.slice(0,10)):fail('off is a list of dates left out: ["2026-12-25"].'));
   const free=(d:number)=>{const wd=new Date(d*86400_000).getUTCDay();return wd===0||wd===6||off.has(isoDay(d));};
   const move=(from:unknown,n:unknown):string|null=>{const s=dayOf(from),k=numOf(n);if(s===null||k===null||!Number.isInteger(k)||Math.abs(k)>5000)return null;let d=Math.floor(s),left=Math.abs(k);const dir=k<0?-1:1;while(left>0){d+=dir;if(!free(d))left--;}return isoDay(d);};
   if(a.rows!==undefined){const rows=rowsOf(a),f=field(a,'from'),as=nameOf(a,'as',f+'_due'),fixed=typeof a.days==='number'?a.days:null,df=fixed===null?field(a,'days'):'';let n=0;
    return {rows:rows.map(r=>{const v=move(r[f],fixed??r[df]);if(v)n++;return {...r,[as]:v};}),as,dated:n};}
   const got=move(a.from,a.days);return got?{date:got,weekday:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date(got+'T00:00:00Z').getUTCDay()]}:fail('Give from: a date written year first, and days: a whole number of working days (5,000 at most).');}},
 'geo.hull':{args:'{rows, place?}',title:'The outline round a set of places: the smallest shape with no dents that holds them all (the convex hull), as a GeoJSON Polygon — to draw the reach of a fleet, a sales territory, the ground a species was seen on; geo.area says how large it is. {place} names the field (place unless said). Not for places either side of the 180° line',
  run:a=>{const rows=rowsOf(a),pf=typeof a.place==='string'&&a.place?a.place:'place';const pts:[number,number][]=[];for(const r of rows){const p=r[pf] as Row|null;const la=numOf(p?.lat),lo=numOf(p?.lon);if(la!==null&&lo!==null&&Math.abs(la)<=90&&Math.abs(lo)<=180)pts.push([lo,la]);}
   const u=[...new Map(pts.map(p=>[p[0]+','+p[1],p])).values()].sort((x,y)=>x[0]-y[0]||x[1]-y[1]);if(u.length<3)fail('Fewer than three different places in "'+pf+'": no outline can be drawn.');
   const cross=(o:[number,number],p:[number,number],q:[number,number])=>(p[0]-o[0])*(q[1]-o[1])-(p[1]-o[1])*(q[0]-o[0]);const lower:[number,number][]=[],upper:[number,number][]=[];
   for(const p of u){while(lower.length>=2&&cross(lower[lower.length-2],lower[lower.length-1],p)<=0)lower.pop();lower.push(p);}
   for(const p of [...u].reverse()){while(upper.length>=2&&cross(upper[upper.length-2],upper[upper.length-1],p)<=0)upper.pop();upper.push(p);}
   const ring=[...lower.slice(0,-1),...upper.slice(0,-1)];if(ring.length<3)fail('The places lie on one line: no outline can be drawn.');
   return {shape:{type:'Polygon',coordinates:[[...ring,ring[0]]]},corners:ring.length,places:pts.length};}},
 'geo.inside':{args:'{rows, place?, areas, shape?, name?, as?}',title:'Which area each place lies in: {areas} is rows that each keep a GeoJSON Polygon or MultiPolygon in {shape} (shape unless said) and are called by {name} (name unless said) — districts, sales regions, delivery zones, parcels. Each row gets the name of the first area that holds its {place} (as area, or {as}; empty where none does), with how many fell in each area. geo.within asks about one boundary; this sorts into many',
  run:a=>{const rows=rowsOf(a),areas=rowsOf(a,'areas'),pf=typeof a.place==='string'&&a.place?a.place:'place',sf=typeof a.shape==='string'&&a.shape?a.shape:'shape',nf=typeof a.name==='string'&&a.name?a.name:'name',as=nameOf(a,'as','area');
   if(!areas.length||areas.length>5000)fail('areas is 1 to 5,000 rows, each with its shape.');
   const shapes=areas.map(r=>{const polys=ringsOf(r[sf]);let w=180,e=-180,s=90,n=-90;for(const p of polys)for(const [x,y] of p[0]||[]){if(x<w)w=x;if(x>e)e=x;if(y<s)s=y;if(y>n)n=y;}return {name:r[nf]??null,polys,w,e,s,n};});
   const count=new Map<unknown,number>();let none=0,nowhere=0;
   const out=rows.map(r=>{const p=r[pf] as Row|null,la=numOf(p?.lat),lo=numOf(p?.lon);if(la===null||lo===null){nowhere++;return {...r,[as]:null};}
    const hit=shapes.find(sh=>lo>=sh.w&&lo<=sh.e&&la>=sh.s&&la<=sh.n&&inShape(lo,la,sh.polys));if(!hit){none++;return {...r,[as]:null};}count.set(hit.name,(count.get(hit.name)||0)+1);return {...r,[as]:hit.name};});
   return {rows:out,in_each:shapes.map(sh=>({[nf]:sh.name,rows:count.get(sh.name)||0})),in_none:none,...(nowhere?{without_a_place:nowhere}:{})};}},
};
