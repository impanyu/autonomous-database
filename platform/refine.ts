// The refinery's tools: what is worked out from rows by program — counted, compared, matched, reshaped. An agent
// cannot write code, so the working-out it needs is here, ready, as operations it calls with rows and names of
// fields: calc.* for numbers and tables, text.* for words. Each takes rows (a list of objects, as list and source.ask
// give them) or values (a list), does one thing, and gives back plain values. Nothing is read or written here: what
// goes in is what the caller already holds, so these reach no layer. No model is asked.
export type Row=Record<string,unknown>;
const MAX_ROWS=100_000;
export const fail=(m:string):never=>{throw new Error(m);};
export function rowsOf(a:Row,name='rows'):Row[]{const v=a[name];
 if(!Array.isArray(v))fail(name+' is a list of rows (objects), as <class>.list({…}).rows or source.ask({…}).rows gives them.');
 const rows=v as unknown[];if(rows.length>MAX_ROWS)fail(name+' holds '+rows.length+' rows; at most '+MAX_ROWS+' at a time.');
 if(rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))fail(name+' is a list of rows (objects).');return rows as Row[];}
export function valuesOf(a:Row):unknown[]{
 if(a.values!==undefined){if(!Array.isArray(a.values))fail('values is a list.');if((a.values as unknown[]).length>MAX_ROWS)fail('values holds more than '+MAX_ROWS+'.');return a.values as unknown[];}
 if(a.rows!==undefined&&typeof a.field==='string')return rowsOf(a).map(r=>r[a.field as string]);
 return fail('Give values: [1, 2, 3], or rows with the field meant: {rows, field: "amount"}.');}
// A field named that no row has is a slip of the pen, and is said — not answered with nothing: the rows given are
// looked through (the first 2,000), and the names they do have are listed. Used where a wrong name would otherwise give
// an answer that looks like one: putting in order, grouping, taking the top.
export const inRows=(a:Row,name:string,keys:string[]):void=>{const rows=a.rows;if(!Array.isArray(rows)||!rows.length)return;const some=rows.slice(0,2000) as Row[];
 for(const k0 of keys){const k=k0.startsWith('-')&&!some.some(r=>r&&typeof r==='object'&&k0 in r)?k0.slice(1):k0;if(some.some(r=>r&&typeof r==='object'&&k in r))continue;
  const have=[...new Set(some.flatMap(r=>r&&typeof r==='object'?Object.keys(r):[]))].slice(0,40);fail(name+': no row has a field "'+k+'". The rows have: '+have.join(', ')+'.');}};
export const field=(a:Row,name:string):string=>typeof a[name]==='string'&&(a[name] as string)!==''?a[name] as string:fail(name+' is the name of a field of the rows.');
export const fields=(a:Row,name:string):string[]=>{const v=typeof a[name]==='string'?[a[name]]:a[name];return Array.isArray(v)&&v.length>0&&v.length<=20&&v.every(x=>typeof x==='string'&&x)?v as string[]:fail(name+' is a field, or a list of fields, of the rows.');};
// A number as it is, or as it is written ("1,234.5", "12%"); a date as the days since 1970.
export const numOf=(v:unknown):number|null=>{if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v==='boolean'||v===null||v===undefined)return null;
 const s=String(v).trim();if(s==='')return null;const n=Number(s.replace(/,(?=\d{3}(\D|$))/g,''));return Number.isFinite(n)?n:null;};
export const dayOf=(v:unknown):number|null=>{if(typeof v!=='string'||!/^\d{4}-\d{2}(-\d{2})?/.test(v))return null;const t=Date.parse(v.length===7?v+'-01':v);return Number.isNaN(t)?null:t/86400_000;};
export const xOf=(v:unknown):number|null=>numOf(v)??dayOf(v);
export const round=(n:number,p=6):number=>Number.isFinite(n)?Number(n.toPrecision(p+Math.max(0,Math.floor(Math.log10(Math.abs(n)||1))))):n;
export const quantile=(sorted:number[],q:number):number=>{if(!sorted.length)return NaN;const at=(sorted.length-1)*q,lo=Math.floor(at),hi=Math.ceil(at);return sorted[lo]+(sorted[hi]-sorted[lo])*(at-lo);};
export function describe(values:unknown[]):Row{
 const nums=values.map(numOf).filter((n):n is number=>n!==null).sort((x,y)=>x-y);const n=nums.length;
 if(!n)return {n:0,missing:values.length};
 const sum=nums.reduce((s,x)=>s+x,0),mean=sum/n,variance=n>1?nums.reduce((s,x)=>s+(x-mean)**2,0)/(n-1):0;
 return {n,missing:values.length-n,sum:round(sum),mean:round(mean),median:round(quantile(nums,0.5)),min:nums[0],max:nums[n-1],stdev:round(Math.sqrt(variance)),q1:round(quantile(nums,0.25)),q3:round(quantile(nums,0.75))};
}
const keyOf=(r:Row,by:string[]):string=>JSON.stringify(by.map(k=>r[k]??null));
export function grouped(rows:Row[],by:string[]):Map<string,Row[]>{const m=new Map<string,Row[]>();for(const r of rows){const k=keyOf(r,by);const g=m.get(k);if(g)g.push(r);else m.set(k,[r]);}return m;}
// An aggregate, written as list writes it ("count", "sum:amount"), with a few more that a database does not give simply.
const AGGS=['count','sum','avg','min','max','median','first','last','list','ratio','percent'];
export function aggregate(rows:Row[],spec:string):unknown{
 const [fn,f]=String(spec).split(':');if(!AGGS.includes(fn))fail('An aggregate is one of '+AGGS.join(', ')+', with its field: "sum:amount" ("count" alone counts rows).');
 if(fn==='count')return f?rows.filter(r=>r[f]!==null&&r[f]!==undefined&&r[f]!=='').length:rows.length;
 if(!f)fail('"'+fn+'" names its field: "'+fn+':amount".');
 // one sum over another, as list gives it: a rate of the totals, of the rows that hold both; empty where the lower sum is zero
 if(fn==='ratio'||fn==='percent'){const m=/^([^/]+)\/([^/]+)$/.exec(f);if(!m)fail('A '+fn+' is one number field over another: "'+fn+':clicks/impressions".');let t=0,u=0;for(const r of rows){const x=numOf(r[m![1]]),y=numOf(r[m![2]]);if(x===null||y===null)continue;t+=x;u+=y;}return u===0?null:fn==='percent'?round(100*t/u,4):round(t/u,6);}
 if(fn==='first'||fn==='last'){const have=rows.map(r=>r[f]).filter(v=>v!==null&&v!==undefined&&v!=='');return have.length?(fn==='first'?have[0]:have[have.length-1]):null;}
 if(fn==='list')return [...new Set(rows.map(r=>r[f]).filter(v=>v!==null&&v!==undefined&&v!=='').map(v=>typeof v==='object'?JSON.stringify(v):v))].slice(0,1000);
 if(fn==='min'||fn==='max'){const have=rows.map(r=>r[f]).filter(v=>v!==null&&v!==undefined&&v!=='');if(!have.length)return null;
  const nums=have.map(numOf);if(nums.every(n=>n!==null))return fn==='min'?Math.min(...(nums as number[])):Math.max(...(nums as number[]));
  const s=have.map(String).sort();return fn==='min'?s[0]:s[s.length-1];}
 const nums=rows.map(r=>numOf(r[f])).filter((n):n is number=>n!==null);if(!nums.length)return null;
 if(fn==='sum')return round(nums.reduce((s,x)=>s+x,0));if(fn==='avg')return round(nums.reduce((s,x)=>s+x,0)/nums.length);
 return round(quantile(nums.sort((x,y)=>x-y),0.5));
}
// ── words ──
// A name as it is compared: lowercase, accents folded, what is not a letter or a digit dropped, spaces single.
export const plain=(v:unknown):string=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
// How alike two texts are, 0 to 1: by the letters that must change (edit distance), and by the words they share whatever their order.
function distance(a:string,b:string,most:number):number{
 if(Math.abs(a.length-b.length)>most)return most+1;let prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){const cur=[i];let low=i;for(let j=1;j<=b.length;j++){const v=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));cur.push(v);if(v<low)low=v;}if(low>most)return most+1;prev=cur;}
 return prev[b.length];
}
export function alike(x:string,y:string,least=0):number{
 if(x===y)return x?1:0;if(!x||!y)return 0;const long=Math.max(x.length,y.length),most=Math.floor(long*(1-least));
 const d=distance(x,y,Math.min(most,long));const byLetters=d>long?0:1-d/long;
 const xs=new Set(x.split(' ')),ys=new Set(y.split(' '));let shared=0;for(const w of xs)if(ys.has(w))shared++;
 const byWords=xs.size>1||ys.size>1?(2*shared)/(xs.size+ys.size):0;
 return round(Math.max(byLetters,byWords),4);
}
// ── amounts ──
const UNITS:Record<string,[string,number,number?]>={
 mm:['length',0.001],cm:['length',0.01],m:['length',1],km:['length',1000],in:['length',0.0254],ft:['length',0.3048],yd:['length',0.9144],mi:['length',1609.344],nmi:['length',1852],
 mg:['mass',1e-6],g:['mass',0.001],kg:['mass',1],t:['mass',1000],oz:['mass',0.028349523125],lb:['mass',0.45359237],short_ton:['mass',907.18474],long_ton:['mass',1016.0469088],
 m2:['area',1],km2:['area',1e6],ha:['area',1e4],acre:['area',4046.8564224],ft2:['area',0.09290304],mi2:['area',2589988.110336],
 ml:['volume',1e-6],l:['volume',0.001],m3:['volume',1],gal:['volume',0.003785411784],gal_uk:['volume',0.00454609],bbl:['volume',0.158987294928],ft3:['volume',0.028316846592],
 s:['time',1],min:['time',60],h:['time',3600],d:['time',86400],wk:['time',604800],yr:['time',31557600],
 ms:['speed',1],kmh:['speed',1/3.6],mph:['speed',0.44704],kn:['speed',0.514444],
 j:['energy',1],kj:['energy',1000],mj:['energy',1e6],wh:['energy',3600],kwh:['energy',3.6e6],mwh:['energy',3.6e9],cal:['energy',4.184],kcal:['energy',4184],btu:['energy',1055.05585262],
 w:['power',1],kw:['power',1000],mw:['power',1e6],hp:['power',745.699872],
 b:['data',1],kb:['data',1e3],mb:['data',1e6],gb:['data',1e9],tb:['data',1e12],kib:['data',1024],mib:['data',1048576],gib:['data',1073741824],
 pa:['pressure',1],kpa:['pressure',1000],bar:['pressure',1e5],psi:['pressure',6894.757293168],atm:['pressure',101325],
 c:['temperature',1,273.15],k:['temperature',1,0],f:['temperature',5/9,459.67*5/9]};
const unit=(u:unknown):[string,number,number]=>{const k=String(u??'').toLowerCase().replace(/[\s²]/g,m=>m==='²'?'2':'').replace(/^°/,'').replace('/','');const d=UNITS[k==='km/h'?'kmh':k];
 if(u===undefined||u===null||u===''||typeof u!=='string')fail('A unit is named on both sides: {from: "km", to: "mi"}. Units: '+Object.keys(UNITS).join(', ')+'.');
 if(!d)fail('"'+String(u)+'" is not a unit known here. Units: '+Object.keys(UNITS).join(', ')+'.');return [d[0],d[1],d[2]??0];};
const SCALE:Record<string,number>={thousand:1e3,k:1e3,million:1e6,mn:1e6,m:1e6,mio:1e6,billion:1e9,bn:1e9,b:1e9,trillion:1e12,tn:1e12};
const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
// What a text says, read as a number, a share, an amount of money or a day; null when it does not say one.
function parseAs(v:unknown,as:string):unknown{
 if(v===null||v===undefined)return null;if(as!=='date'&&typeof v==='number')return Number.isFinite(v)?(as==='money'?{amount:v,currency:null}:v):null;
 const s=String(v).trim();if(!s)return null;
 if(as==='date'){if(/^\d{4}-\d{2}-\d{2}/.test(s)){const t=Date.parse(s.slice(0,10)+'T00:00:00Z');return Number.isNaN(t)||new Date(t).toISOString().slice(0,10)!==s.slice(0,10)?null:s.slice(0,10);}
  const iso=(y:number,m:number,d:number):string|null=>{if(y<100)y+=y<70?2000:1900;const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):null;};
  const mon=(w:string):number=>MONTHS.indexOf(w.slice(0,3).toLowerCase())+1;let m:RegExpMatchArray|null;
  if((m=s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s.\-/]+([A-Za-z]{3,9})\.?,?[\s.\-/]+(\d{2,4})$/))&&mon(m[2]))return iso(Number(m[3]),mon(m[2]),Number(m[1]));
  if((m=s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/))&&mon(m[1]))return iso(Number(m[3]),mon(m[1]),Number(m[2]));
  if((m=s.match(/^([A-Za-z]{3,9})\.?,?\s+(\d{4})$/))&&mon(m[1]))return iso(Number(m[2]),mon(m[1]),1);
  if((m=s.match(/^(\d{4})[./](\d{1,2})[./](\d{1,2})$/)))return iso(Number(m[1]),Number(m[2]),Number(m[3]));
  if((m=s.match(/^(\d{4})$/)))return iso(Number(m[1]),1,1);
  return null;}   // (3/4/2024 is the third of April or the fourth of March: not guessed)
 const neg=/^\(.*\)$/.test(s)||/^[-−–]/.test(s.replace(/^[^\d(−–-]+/,''));
 const m=s.replace(/[\u00a0\s]/g,' ').match(/(\d[\d,.' ]*\d|\d)\s*(%|‰|[A-Za-z]+)?/);if(!m)return null;
 let digits=m[1].replace(/[' ]/g,'');
 // 1.234,56 (a comma before the last two or so digits) is read the continental way; 1,234.56 the other.
 if(/,\d{1,2}$/.test(digits)&&!/\.\d/.test(digits.replace(/\.\d{3}/g,''))||/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(digits))digits=digits.replace(/\./g,'').replace(',','.');else digits=digits.replace(/,/g,'');
 let n=Number(digits);if(!Number.isFinite(n))return null;const word=(m[2]||'').toLowerCase();
 if(as==='percent'){if(word==='‰')n=n/10;return round(neg?-n:n);}
 if(SCALE[word]!==undefined&&(as==='money'||word.length>1))n=n*SCALE[word];
 if(neg)n=-n;
 if(as==='money'){const sign:Record<string,string>={'$':'USD','€':'EUR','£':'GBP','¥':'JPY','₹':'INR','₩':'KRW','₽':'RUB','₣':'CHF'};
  const code=s.match(/\b([A-Z]{3})\b/)?.[1]||Object.entries(sign).find(([k])=>s.includes(k))?.[1]||null;return {amount:round(n),currency:code};}
 return round(n);
}

// A place on the earth: degrees north and east. The distance is along the great circle.
export const place=(v:unknown,name:string):[number,number]=>{const p=v as Row|null;const la=numOf(p?.lat),lo=numOf(p?.lon);if(la===null||lo===null||Math.abs(la)>90||Math.abs(lo)>180)fail(name+' is a place: {lat: 35.68, lon: 139.69} (degrees north and east).');return [la as number,lo as number];};
export const km=(la1:number,lo1:number,la2:number,lo2:number):number=>{const r=Math.PI/180,h=Math.sin((la2-la1)*r/2)**2+Math.cos(la1*r)*Math.cos(la2*r)*Math.sin((lo2-lo1)*r/2)**2;return Math.round(2*6371.0088*Math.asin(Math.min(1,Math.sqrt(h)))*10)/10;};
export type Tool={title:string;args:string;run:(a:Row)=>unknown};
export const TOOLS:Record<string,Tool>={
 'calc.stats':{args:'{values?, rows?, field?, by?}',title:'What a list of numbers is like: how many, their sum, mean, median, least, most, spread (stdev) and quartiles; with {by: ["country"]}, the same for each group of rows',
  run:a=>{if(typeof a.field==='string')inRows(a,'field',[a.field]);if(a.by!==undefined){const by=fields(a,'by'),f=field(a,'field');inRows(a,'by',by);return {groups:[...grouped(rowsOf(a),by)].map(([,rs])=>({...Object.fromEntries(by.map(k=>[k,rs[0][k]??null])),...describe(rs.map(r=>r[f]))}))};}return describe(valuesOf(a));}},
 'calc.outliers':{args:'{rows, field, method?, k?}',title:'The rows whose number in a field stands far from the rest: beyond k quartile-ranges from the middle half (method "iqr", k 1.5), or k spreads from the mean ("z", k 3) — to be looked at, not thrown away',
  run:a=>{const rows=rowsOf(a),f=field(a,'field'),method=String(a.method||'iqr');if(!['iqr','z'].includes(method))fail('method is "iqr" or "z".');
   const d=describe(rows.map(r=>r[f]));if(!d.n)return {n:0,outliers:[]};const k=numOf(a.k)??(method==='iqr'?1.5:3);
   const low=method==='iqr'?(d.q1 as number)-k*((d.q3 as number)-(d.q1 as number)):(d.mean as number)-k*(d.stdev as number),high=method==='iqr'?(d.q3 as number)+k*((d.q3 as number)-(d.q1 as number)):(d.mean as number)+k*(d.stdev as number);
   return {n:d.n,method,low:round(low),high:round(high),outliers:rows.filter(r=>{const n=numOf(r[f]);return n!==null&&(n<low||n>high);})};}},
 'calc.trend':{args:'{rows, x, y}',title:'The straight line through points: how much y changes for one more of x (slope), where it starts, and how well a line fits (r2, 0 to 1). x is a number or a date (the slope is then per day, with per_year beside it)',
  run:a=>{const rows=rowsOf(a),fx=field(a,'x'),fy=field(a,'y');const dated=rows.some(r=>dayOf(r[fx])!==null&&numOf(r[fx])===null);
   const pts=rows.map(r=>[xOf(r[fx]),numOf(r[fy])] as [number|null,number|null]).filter((p):p is [number,number]=>p[0]!==null&&p[1]!==null);const n=pts.length;if(n<2)return {n,note:'A line needs two points at least.'};
   const mx=pts.reduce((s,p)=>s+p[0],0)/n,my=pts.reduce((s,p)=>s+p[1],0)/n;let sxx=0,sxy=0,syy=0;for(const [x,y] of pts){sxx+=(x-mx)**2;sxy+=(x-mx)*(y-my);syy+=(y-my)**2;}
   if(!sxx)return {n,note:'Every point has the same x.'};const slope=sxy/sxx;
   return {n,slope:round(slope),intercept:round(my-slope*mx),r2:syy?round(sxy*sxy/(sxx*syy),4):1,...(dated?{per:'day',per_year:round(slope*365.25)}:{})};}},
 'calc.correlate':{args:'{rows, x, y}',title:'How two numbers of the rows go together, -1 to 1 (r): near 1 they rise together, near -1 one falls as the other rises, near 0 neither tells the other',
  run:a=>{const rows=rowsOf(a),fx=field(a,'x'),fy=field(a,'y');const pts=rows.map(r=>[xOf(r[fx]),numOf(r[fy])] as [number|null,number|null]).filter((p):p is [number,number]=>p[0]!==null&&p[1]!==null);const n=pts.length;if(n<3)return {n,note:'Three points at least.'};
   const mx=pts.reduce((s,p)=>s+p[0],0)/n,my=pts.reduce((s,p)=>s+p[1],0)/n;let sxx=0,sxy=0,syy=0;for(const [x,y] of pts){sxx+=(x-mx)**2;sxy+=(x-mx)*(y-my);syy+=(y-my)**2;}
   return {n,r:sxx&&syy?round(sxy/Math.sqrt(sxx*syy),4):null};}},
 'calc.group':{args:'{rows, by, agg}',title:'Rows gathered by fields, with what is counted for each group — for rows that are not stored (a source\'s answer, another tool\'s result): {by: ["country"], agg: {n: "count", total: "sum:amount", mid: "median:amount", names: "list:name"}}. Aggregates: count, sum, avg, min, max, median, first, last, list, ratio (one sum over another: "ratio:clicks/impressions") and percent (the same times 100)',
  run:a=>{const rows=rowsOf(a),by=fields(a,'by');inRows(a,'by',by);const agg=(a.agg&&typeof a.agg==='object'&&!Array.isArray(a.agg)?a.agg:{n:'count'}) as Record<string,string>;
   return {rows:[...grouped(rows,by)].map(([,rs])=>({...Object.fromEntries(by.map(k=>[k,rs[0][k]??null])),...Object.fromEntries(Object.entries(agg).map(([name,spec])=>[name,aggregate(rs,String(spec))]))}))};}},
 'calc.join':{args:'{left, right, on, keep?}',title:'Two lists of rows put side by side where a field agrees: {on: "country"} or {on: {left: "iso", right: "code"}}; keep "matched" (only rows found on both sides), "left" (every left row; the default) or "all". A field both have keeps the left\'s; the right\'s comes as right_<field>. Each left row takes the first right row that agrees; unmatched says how many found none',
  run:a=>{const left=rowsOf(a,'left'),right=rowsOf(a,'right');const on=a.on as unknown;const lk=typeof on==='string'?on:String((on as Row)?.left||''),rk=typeof on==='string'?on:String((on as Row)?.right||'');
   if(!lk||!rk)fail('on is the field that agrees: "country", or {left: "iso", right: "code"}.');const keep=String(a.keep||'left');if(!['matched','left','all'].includes(keep))fail('keep is "matched", "left" or "all".');
   const norm=(v:unknown)=>v===null||v===undefined||v===''?null:typeof v==='string'?v.trim().toLowerCase():JSON.stringify(v);
   const index=new Map<string,Row>(),used=new Set<Row>();for(const r of right){const k=norm(r[rk]);if(k!==null&&!index.has(k))index.set(k,r);}
   const merge=(l:Row|null,r:Row|null):Row=>{const out:Row={...(l||{})};if(r)for(const [k,v] of Object.entries(r)){if(k===rk&&l)continue;out[l&&k in l?'right_'+k:k]=v;}return out;};
   const rows:Row[]=[];let unmatched=0;
   for(const l of left){const k=norm(l[lk]);const r=k===null?undefined:index.get(k);if(r){used.add(r);rows.push(merge(l,r));}else{unmatched++;if(keep!=='matched')rows.push(merge(l,null));}}
   let rightOnly=0;if(keep==='all')for(const r of right)if(!used.has(r)){rightOnly++;rows.push(merge(null,r));}
   return {rows,matched:left.length-unmatched,unmatched,...(keep==='all'?{right_only:rightOnly}:{})};}},
 'calc.pivot':{args:'{rows, row, column, value, agg?}',title:'Long rows made wide: one row for each value of {row}, one column for each value of {column}, holding {value} (agg when several meet: sum, count, avg, min, max, first — sum unless said)',
  run:a=>{const rows=rowsOf(a),by=fields(a,'row'),col=field(a,'column'),val=field(a,'value'),fn=String(a.agg||'sum');inRows(a,'row',by);inRows(a,'column',[col]);if(fn!=='count')inRows(a,'value',[val]);if(!['sum','count','avg','min','max','first'].includes(fn))fail('agg is sum, count, avg, min, max or first.');
   const cols=[...new Set(rows.map(r=>String(r[col]??'')))].filter(Boolean).sort();if(cols.length>500)fail('"'+col+'" has '+cols.length+' different values: too many columns (500 at most).');
   return {columns:cols,rows:[...grouped(rows,by)].map(([,rs])=>({...Object.fromEntries(by.map(k=>[k,rs[0][k]??null])),...Object.fromEntries(cols.map(c=>[c,aggregate(rs.filter(r=>String(r[col]??'')===c),fn==='count'?'count':fn+':'+val)]))}))};}},
 'calc.unpivot':{args:'{rows, keep, name, value, columns?}',title:'Wide rows made long: the fields in {keep} stay; every other field (or those in {columns}) becomes a row of its own, its name under {name} and what it held under {value} — a table with a column per year becomes one row per year. Empty cells give no row',
  run:a=>{const rows=rowsOf(a),keep=fields(a,'keep'),name=field(a,'name'),value=field(a,'value');inRows(a,'keep',keep);const only=a.columns===undefined?null:fields(a,'columns');const out:Row[]=[];
   for(const r of rows)for(const [k,v] of Object.entries(r)){if(keep.includes(k)||(only&&!only.includes(k))||v===null||v===undefined||v==='')continue;out.push({...Object.fromEntries(keep.map(f=>[f,r[f]??null])),[name]:k,[value]:v});if(out.length>MAX_ROWS*5)fail('More than '+MAX_ROWS*5+' rows would come of it: give fewer rows at a time.');}
   return {rows:out};}},
 'calc.convert':{args:'{value?, values?, from, to}',title:'An amount in another unit: {value: 12, from: "mi", to: "km"}. Lengths, masses, areas, volumes, times, speeds, energies, powers, data sizes, pressures, temperatures — a unit converts to another of its own kind only',
  run:a=>{const [fk,ff,fo]=unit(a.from),[tk,tf,to]=unit(a.to);if(fk!==tk)fail('"'+String(a.from)+'" is a '+fk+' and "'+String(a.to)+'" a '+tk+': an amount converts within one kind.');
   const one=(v:unknown)=>{const n=numOf(v);return n===null?null:round(((n*ff+fo)-to)/tf,9);};
   return a.values!==undefined?{values:valuesOf(a).map(one)}:{value:one(a.value)};}},
 'text.normalize':{args:'{values?, rows?, field?, as?}',title:'Names as they are compared: lowercase, accents folded, punctuation dropped, spaces single ("São Tomé & Príncipe" → "sao tome and principe"); as: "key" joins the words with _ (for an id)',
  run:a=>{const as=String(a.as||'name');if(!['name','key'].includes(as))fail('as is "name" or "key".');return {values:valuesOf(a).map(v=>v===null||v===undefined?null:as==='key'?plain(v).replace(/ /g,'_').slice(0,80):plain(v))};}},
 'text.similar':{args:'{left, right, least?, top?}',title:'For each text of one list, the texts of another most like it (score 0 to 1, by the letters that differ and the words they share): matching names across two sources that spell them differently. least: the lowest score kept (0.8); top: how many for each (1)',
  run:a=>{const L=Array.isArray(a.left)?a.left as unknown[]:fail('left is a list of texts.'),R=Array.isArray(a.right)?a.right as unknown[]:fail('right is a list of texts.');
   if(L.length*R.length>2_000_000)fail('That is '+L.length+' × '+R.length+' comparisons; 2 million at most: give fewer at a time (narrow one side first, by country or first letter).');
   const least=Math.min(1,Math.max(0.3,numOf(a.least)??0.8)),top=Math.min(10,Math.max(1,Math.floor(numOf(a.top)??1)));const rp=R.map(plain);const exact=new Map<string,number>();rp.forEach((p,i)=>{if(p&&!exact.has(p))exact.set(p,i);});
   const pairs:Row[]=[];let none=0;
   for(const l of L){const lp=plain(l);if(!lp){none++;continue;}const hit=exact.get(lp);
    if(hit!==undefined&&top===1){pairs.push({left:l,right:R[hit],score:1});continue;}
    const found:[number,number][]=[];for(let i=0;i<rp.length;i++){if(!rp[i])continue;const s=alike(lp,rp[i],least);if(s>=least)found.push([s,i]);}
    if(!found.length){none++;continue;}found.sort((x,y)=>y[0]-x[0]);for(const [s,i] of found.slice(0,top))pairs.push({left:l,right:R[i],score:s});}
   return {pairs,unmatched:none};}},
 'calc.duplicates':{args:'{rows, by, least?}',title:'Rows that look like the same thing written twice: alike in the fields named ({by: ["name", "country"]}) once names are compared as text.normalize makes them. least 1 (the default) is the same after that; lower (0.85) also takes near-spellings. Gives groups of rows to look at and merge — nothing is changed',
  run:a=>{const rows=rowsOf(a),by=fields(a,'by'),least=Math.min(1,Math.max(0.5,numOf(a.least)??1));const keys=rows.map(r=>by.map(k=>plain(r[k])).join(' | '));
   const exact=new Map<string,number[]>();keys.forEach((k,i)=>{if(k.replace(/[ |]/g,'')==='')return;const g=exact.get(k);if(g)g.push(i);else exact.set(k,[i]);});
   let groups=[...exact.entries()].map(([k,is])=>({key:k,is,score:1}));
   if(least<1){if(groups.length>2000)fail('Near-spellings are looked for among 2,000 different values at most ('+groups.length+' here): narrow the rows, or use least: 1.');
    const parent=groups.map((_,i)=>i),score=groups.map(()=>1);const find=(i:number):number=>parent[i]===i?i:(parent[i]=find(parent[i]));
    for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){const s=alike(groups[i].key,groups[j].key,least);if(s>=least){const x=find(i),y=find(j);if(x!==y){parent[y]=x;score[x]=Math.min(score[x],score[y],s);}else score[x]=Math.min(score[x],s);}}
    const merged=new Map<number,{key:string;is:number[];score:number}>();groups.forEach((g,i)=>{const root=find(i);const m=merged.get(root);if(m){m.is.push(...g.is);}else merged.set(root,{key:g.key,is:[...g.is],score:score[root]});});groups=[...merged.values()];}
   const out=groups.filter(g=>g.is.length>1).sort((x,y)=>y.is.length-x.is.length).slice(0,2000).map(g=>({score:g.score,rows:g.is.map(i=>rows[i])}));
   return {groups:out,rows_in_groups:out.reduce((s,g)=>s+g.rows.length,0),checked:rows.length};}},
 'calc.periods':{args:'{rows, date, value, every?, agg?, by?}',title:'A number over time, gathered into periods ({every}: "week" (named by its Monday), "month", "quarter" or "year" — year unless said; {agg}: sum, avg, count, min, max, last — sum unless said — or ratio (percent: the same times 100), with {value} written "clicks/impressions": the rate of the totals of each period): one row a period with its value, its change from the period before and that change as a share; with {by}, for each group',
  run:a=>{const rows=rowsOf(a),fd=field(a,'date'),fv=field(a,'value'),every=String(a.every||'year'),fn=String(a.agg||'sum');inRows(a,'date',[fd]);if(!['week','month','quarter','year'].includes(every))fail('every is "week", "month", "quarter" or "year".');if(!['sum','avg','count','min','max','last','ratio','percent'].includes(fn))fail('agg is sum, avg, count, min, max, last, ratio or percent.');
   const by=a.by===undefined?[]:fields(a,'by');const period=(v:unknown):string|null=>{const s=typeof v==='number'&&v>1000&&v<3000?String(v)+'-01-01':String(v??'');const m=/^(\d{4})(?:-(\d{2}))?/.exec(s);if(!m)return null;const mo=Number(m[2]||1);if(every==='week'){const t=Date.parse(s.slice(0,10)+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}/.test(s)||Number.isNaN(t))return null;const d=new Date(t);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}return every==='year'?m[1]:every==='quarter'?m[1]+'-Q'+Math.ceil(mo/3):m[1]+'-'+String(mo).padStart(2,'0');};
   const out:Row[]=[];let unread=0;
   for(const [,rs] of by.length?grouped(rows,by):new Map([['',rows]])){const per=new Map<string,Row[]>();for(const r of rs){const p=period(r[fd]);if(!p){unread++;continue;}const g=per.get(p);if(g)g.push(r);else per.set(p,[r]);}
    let before:number|null=null;for(const p of [...per.keys()].sort()){const v=aggregate(per.get(p)!,fn==='count'?'count':fn+':'+fv) as number|null;
     out.push({...Object.fromEntries(by.map(k=>[k,rs[0][k]??null])),period:p,value:v,change:v!==null&&before!==null?round(v-before):null,change_share:v!==null&&before?round((v-before)/Math.abs(before),4):null});before=v;}}
   return {rows:out,...(unread?{unread}:{})};}},
 'geo.distance':{args:'{from?, to, rows?, lat?, lon?}',title:'How far apart two places are over the earth\'s surface, in km: {from: {lat, lon}, to: {lat, lon}}; or, for rows that hold a latitude and a longitude ({rows, lat: "lat", lon: "lon", to: {lat, lon}}), each row with its km from the place',
  run:a=>{const to=place(a.to,'to');if(a.rows!==undefined){const fl=field(a,'lat'),fo=field(a,'lon');return {rows:rowsOf(a).map(r=>{const la=numOf(r[fl]),lo=numOf(r[fo]);return {...r,km:la===null||lo===null?null:km(la,lo,to[0],to[1])};})};}
   const from=place(a.from,'from');return {km:km(from[0],from[1],to[0],to[1])};}},
 'geo.nearest':{args:'{left, right, lat, lon, within?, top?}',title:'For each row of one list, the rows of another nearest to it over the earth\'s surface ({lat, lon}: the fields that hold the place in both, or {lat: {left, right}, lon: {left, right}}); within: km beyond which nothing is near; top: how many for each (1). Gives pairs of left, right and km',
  run:a=>{const L=rowsOf(a,'left'),R=rowsOf(a,'right');if(L.length*R.length>4_000_000)fail('That is '+L.length+' × '+R.length+' comparisons; 4 million at most: give fewer at a time.');
   const side=(v:unknown,s:'left'|'right',n:string):string=>typeof v==='string'&&v?v:v&&typeof v==='object'&&typeof (v as Row)[s]==='string'?String((v as Row)[s]):fail(n+' is the field that holds it: "'+n+'", or {left: "…", right: "…"}.');
   const lla=side(a.lat,'left','lat'),llo=side(a.lon,'left','lon'),rla=side(a.lat,'right','lat'),rlo=side(a.lon,'right','lon');const within=numOf(a.within)??Infinity,top=Math.min(10,Math.max(1,Math.floor(numOf(a.top)??1)));
   const rp=R.map(r=>[numOf(r[rla]),numOf(r[rlo])] as [number|null,number|null]);const pairs:Row[]=[];let none=0;
   for(const l of L){const la=numOf(l[lla]),lo=numOf(l[llo]);if(la===null||lo===null){none++;continue;}const found:[number,number][]=[];
    for(let i=0;i<rp.length;i++){const [ra,ro]=rp[i];if(ra===null||ro===null)continue;const d=km(la,lo,ra,ro);if(d<=within)found.push([d,i]);}
    if(!found.length){none++;continue;}found.sort((x,y)=>x[0]-y[0]);for(const [d,i] of found.slice(0,top))pairs.push({left:l,right:R[i],km:d});}
   return {pairs,unmatched:none};}},
 'text.parse':{args:'{values?, rows?, field?, as}',title:'What texts say, read as: "number" ("1,234.5", "3.2 million"), "percent" ("45%"), "money" ("€1.2bn" → {amount, currency}), or "date" ("12 March 2024", "Mar 2024", "2024" → 2024-03-12, the first day when only a month or a year is said). What does not plainly say one gives null — a day written 3/4/2024 is not guessed',
  run:a=>{const as=String(a.as||'');if(!['number','percent','money','date'].includes(as))fail('as is "number", "percent", "money" or "date".');const out=valuesOf(a).map(v=>parseAs(v,as));return {values:out,unread:out.filter((v,i)=>v===null&&(valuesOf(a)[i]??'')!=='').length};}},
};
