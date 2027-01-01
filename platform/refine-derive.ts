// The refinery's tools for giving rows the shape a use needs (see refine.ts): a field worked out from the others by a
// formula, a moment told in another time zone, a figure between two known ones, a text written in another code, and
// the words of a web page without its marks. Each works on what the caller holds, reaches no layer, reads no clock,
// draws no chance and asks no model; a formula is read by a small reader of its own — nothing is run as code.
import {createHash} from 'node:crypto';
import {type Tool,type Row,fail,rowsOf,valuesOf,field,numOf,xOf} from './refine';
const dp=(n:number,p:number):number=>{const m=10**p;return Math.round((n+Number.EPSILON)*m)/m;};
const NAME=/^[\p{L}][\p{L}\p{N}_]{0,39}$/u;   // a letter of any script first: 含税, prix_ttc, total
const asName=(a:Row,fallback:string):string=>a.as===undefined||a.as===null?fallback:typeof a.as==='string'&&NAME.test(a.as)?a.as:fail('as is the name of the field to put it in: letters, digits and underscores, beginning with a letter.');
// ── a formula over the fields of a row: numbers, names, + − × ÷, parentheses, and a few functions ──
type Node={k:'n';v:number}|{k:'v';name:string}|{k:'m';x:Node}|{k:'b';op:string;l:Node;r:Node}|{k:'f';fn:string;args:Node[]};
const FNS:Record<string,[number,number,(x:number[])=>number]>={min:[1,20,x=>Math.min(...x)],max:[1,20,x=>Math.max(...x)],abs:[1,1,x=>Math.abs(x[0])],round:[1,2,x=>dp(x[0],Math.max(0,Math.min(10,Math.round(x[1]||0))))],
 floor:[1,1,x=>Math.floor(x[0])],ceil:[1,1,x=>Math.ceil(x[0])],sqrt:[1,1,x=>Math.sqrt(x[0])],ln:[1,1,x=>Math.log(x[0])],exp:[1,1,x=>Math.exp(x[0])],pow:[2,2,x=>x[0]**x[1]],
 // if(test, then, otherwise): the test is a comparison — 1 when true, 0 when not
 if:[3,3,x=>x[0]?x[1]:x[2]]};
const TAKES='numbers, the names of fields, + − × ÷ (or * and /), parentheses, comparisons (< <= > >= == !=, giving 1 or 0), and '+Object.keys(FNS).map(f=>f+'()').join(', ');
function read(src:string,name:string):{tree:Node;uses:string[]}{
 if(typeof src!=='string'||!src.trim()||src.length>300)fail('The formula of "'+name+'" is a text of up to 300 characters, as "price * units".');
 const toks:string[]=[],re=/\s*(\d+(?:\.\d+)?|\.\d+|[\p{L}][\p{L}\p{N}_]*|<=|>=|==|!=|[-+*\/(),×÷−<>])/uy;let at=0;
 while(src.slice(at).trim()!==''){re.lastIndex=at;const m=re.exec(src);if(!m)return fail('The formula of "'+name+'" has a sign it cannot read where "'+src.slice(at).trim().slice(0,8)+'" stands: it takes '+TAKES+'.');toks.push(m[1]);at=re.lastIndex;}
 let i=0;const uses=new Set<string>();const bad=():never=>fail('The formula of "'+name+'" breaks off or has a sign out of place: it takes '+TAKES+'.');
 const cmp=():Node=>{let l=sum();if(i<toks.length&&/^(<=|>=|==|!=|<|>)$/.test(toks[i])){const op=toks[i++];l={k:'b',op,l,r:sum()};}return l;};
 const sum=():Node=>{let l=term();while(i<toks.length&&/^[-+−]$/.test(toks[i])){const op=toks[i++]==='+'?'+':'-';l={k:'b',op,l,r:term()};}return l;};
 const term=():Node=>{let l=unary();while(i<toks.length&&/^[*\/×÷]$/.test(toks[i])){const t=toks[i++],op=t==='*'||t==='×'?'*':'/';l={k:'b',op,l,r:unary()};}return l;};
 const unary=():Node=>{if(toks[i]==='-'||toks[i]==='−'){i++;return {k:'m',x:unary()};}return primary();};
 const primary=():Node=>{const t=toks[i++];if(t===undefined)return bad();if(/^[\d.]/.test(t))return {k:'n',v:Number(t)};
  if(t==='('){const e=cmp();if(toks[i++]!==')')bad();return e;}
  if(/^\p{L}/u.test(t)){if(toks[i]==='('){const f=FNS[t];if(!f)return fail('The formula of "'+name+'" calls "'+t+'()", which is not known here: it takes '+TAKES+'.');i++;const args=[cmp()];while(toks[i]===','){i++;args.push(cmp());}if(toks[i++]!==')')bad();
    if(args.length<f[0]||args.length>f[1])fail('The formula of "'+name+'" gives '+t+'() '+args.length+' figure'+(args.length>1?'s':'')+': it takes '+(f[0]===f[1]?f[0]:f[0]+' to '+f[1])+'.');return {k:'f',fn:t,args};}
   uses.add(t);return {k:'v',name:t};}
  return bad();};
 const tree=cmp();if(i<toks.length)bad();return {tree,uses:[...uses]};}
// null when it cannot be worked out for this row (a field without a number, a division by zero, a root of less than nothing)
const work=(n:Node,env:Map<string,number>):number|null=>{switch(n.k){case 'n':return n.v;case 'v':return env.get(n.name)??null;case 'm':{const x=work(n.x,env);return x===null?null:-x;}
 case 'b':{const l=work(n.l,env),r=work(n.r,env);if(l===null||r===null)return null;
  switch(n.op){case '+':return l+r;case '-':return l-r;case '*':return l*r;case '/':return r===0?null:l/r;case '<':return +(l<r);case '<=':return +(l<=r);case '>':return +(l>r);case '>=':return +(l>=r);case '==':return +(l===r);default:return +(l!==r);}}
 default:{if(n.fn==='if'){const c=work(n.args[0],env);return c===null?null:work(n.args[c?1:2],env);}const xs=n.args.map(x=>work(x,env));if(xs.some(x=>x===null))return null;const v=FNS[n.fn][2](xs as number[]);return Number.isFinite(v)?v:null;}}};
// ── moments and zones ──
const MOMENT=/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})$/;
const zoneOf=(v:unknown,name:string):Intl.DateTimeFormat=>{if(typeof v!=='string'||!v)fail(name+' is a time zone by its name: "Europe/Paris", "America/New_York", "Asia/Shanghai", "UTC".');
 try{return new Intl.DateTimeFormat('en-CA',{timeZone:v as string,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',weekday:'long'});}
 catch{return fail('"'+String(v)+'" is not a time zone this knows: give its name, as "Europe/Paris", "America/New_York", "Asia/Shanghai" or "UTC".');}};
const wall=(f:Intl.DateTimeFormat,t:number):{day:string;time:string;weekday:string;offset:string;local:string}=>{const p=Object.fromEntries(f.formatToParts(new Date(t)).map(x=>[x.type,x.value]));
 const day=p.year+'-'+p.month+'-'+p.day,time=p.hour+':'+p.minute+':'+p.second;const mins=Math.round((Date.parse(day+'T'+time+'Z')-Math.floor(t/1000)*1000)/60000);
 const offset=(mins<0?'-':'+')+String(Math.floor(Math.abs(mins)/60)).padStart(2,'0')+':'+String(Math.abs(mins)%60).padStart(2,'0');return {day,time,weekday:p.weekday,offset,local:day+'T'+time+offset};};
// ── texts in other codes ──
const CODES:Record<string,(s:string)=>string|null>={
 base64:s=>Buffer.from(s,'utf8').toString('base64'),
 from_base64:s=>{const t=s.replace(/\s+/g,'');if(!/^[A-Za-z0-9+/_-]*={0,2}$/.test(t))return null;const b=Buffer.from(t.replace(/-/g,'+').replace(/_/g,'/'),'base64');const out=b.toString('utf8');return out.includes('\ufffd')?null:out;},
 url:s=>encodeURIComponent(s),from_url:s=>{try{return decodeURIComponent(s.replace(/\+/g,' '));}catch{return null;}},
 hex:s=>Buffer.from(s,'utf8').toString('hex'),from_hex:s=>{const t=s.replace(/\s+/g,'');if(t.length%2||!/^[0-9a-fA-F]*$/.test(t))return null;const out=Buffer.from(t,'hex').toString('utf8');return out.includes('\ufffd')?null:out;},
 sha256:s=>createHash('sha256').update(s,'utf8').digest('hex'),
};
const ENT:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',hellip:'…',copy:'©',reg:'®',trade:'™',euro:'€',pound:'£',yen:'¥',laquo:'«',raquo:'»',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',deg:'°',middot:'·',times:'×'};
const unent=(s:string):string=>s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi,(m,e:string)=>{if(e[0]==='#'){const n=e[1]==='x'||e[1]==='X'?parseInt(e.slice(2),16):Number(e.slice(1));return n>0&&n<0x110000&&!(n>=0xd800&&n<0xe000)?String.fromCodePoint(n):m;}return ENT[e.toLowerCase()]??m;});
const htmlText=(v:unknown,links:boolean):string|null=>{if(typeof v!=='string')return null;if(v.length>2_000_000)fail('A text here is longer than 2,000,000 characters.');
 let s=v.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1\s*>/gi,' ');
 if(links)s=s.replace(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a\s*>/gi,(_m,a,b,c,inner:string)=>{const to=unent(String(a??b??c??'')).trim();return /^(https?:|mailto:)/i.test(to)?inner+' ('+to+')':inner;});
 s=s.replace(/<li\b[^>]*>/gi,'\n- ').replace(/<(br|hr)\b[^>]*>/gi,'\n').replace(/<\/(p|div|section|article|header|footer|h[1-6]|ul|ol|table|tr|blockquote|pre|dl|dt|dd)\s*>/gi,'\n\n').replace(/<\/(td|th)\s*>/gi,'\t').replace(/<[^>]*>/g,'');
 return unent(s).replace(/[ \t\f\v\u00a0]+/g,' ').replace(/ *\n */g,'\n').replace(/\t\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();};
// one value, a list of values, or a field of rows → the same, each changed by fn; the answer is named as asked
const each=(a:Row,one:string,many:string,suffix:string,fn:(v:unknown)=>unknown):Row=>{
 if(a.rows!==undefined){const f=field(a,'field'),as=asName(a,f+suffix);return {rows:rowsOf(a).map(r=>({...r,[as]:fn(r[f])}))};}
 if(a.values!==undefined)return {[many]:valuesOf(a).map(fn)};
 if(a[one]===undefined)fail('Give '+one+', or values: […], or rows with the field meant: {rows, field}.');return {[one]:fn(a[one])};};

export const DERIVE:Record<string,Tool>={
 'calc.derive':{args:'{rows, set, digits?}',title:'Fields of the {rows} worked out from the others, row by row: {set} names each new field with its formula over the fields of the row — {set: {total: "price * units", margin: "(price - cost) / price", late: "if(days > 30, 1, 0)"}} — 1 to 20 of them, in order, and a later one may use an earlier. A formula takes numbers, the names of fields, + − × ÷, parentheses, comparisons (1 when true, 0 when not) and min(), max(), abs(), round(x, places), floor(), ceil(), sqrt(), ln(), exp(), pow(x, y), if(test, then, otherwise); nothing is run as code. Where a field it uses holds no number in a row, or it would divide by zero, the new field is left empty there and {blank} counts how often. {digits}: how many decimal places to keep (6 when left out)',
  run:a=>{const rows=rowsOf(a),set=a.set;if(!set||typeof set!=='object'||Array.isArray(set))fail('set names each new field with its formula: {set: {total: "price * units"}}.');
   const names=Object.keys(set as Row);if(!names.length||names.length>20)fail('set holds 1 to 20 new fields.');const digits=a.digits===undefined||a.digits===null?6:numOf(a.digits);if(digits===null||digits<0||digits>10||!Number.isInteger(digits))fail('digits is a whole number from 0 to 10.');
   const have=new Set<string>();for(const r of rows.slice(0,2000))for(const k of Object.keys(r))have.add(k);
   const made:{name:string;tree:Node;uses:string[]}[]=[];
   for(const n of names){if(!NAME.test(n))fail('"'+n+'" is not a name a field can have: letters (of any script), digits and underscores, beginning with a letter.');const f=read(String((set as Row)[n]??''),n);
    for(const u of f.uses)if(!have.has(u)&&!made.some(m=>m.name===u))fail('The formula of "'+n+'" uses "'+u+'", which is neither a field of the rows nor a field set before it.'+(have.size?' The rows have: '+[...have].slice(0,20).join(', ')+'.':''));
    made.push({name:n,...f});}
   const blank:Record<string,number>=Object.fromEntries(names.map(n=>[n,0]));
   const out=rows.map(r=>{const env=new Map<string,number>(),o:Row={...r};
    for(const m of made){for(const u of m.uses)if(!env.has(u)){const v=numOf(o[u]);if(v!==null)env.set(u,v);}
     const v=work(m.tree,env);if(v===null){o[m.name]=null;env.delete(m.name);blank[m.name]++;}else{const x=dp(v,digits as number);o[m.name]=x;env.set(m.name,x);}}
    return o;});
   return {rows:out,added:names,blank};}},
 'date.zone':{args:'{moment?, values?, rows?, field?, to, as?}',title:'A moment told in another time zone: {moment: "2026-03-08T14:30:00Z", to: "America/New_York"} is 09:30 that morning there. A moment says its own zone — it ends in Z or an offset such as +08:00; one that does not is left empty, since nobody can say which moment it is. {to} is a zone by its name ("Europe/Paris", "Asia/Shanghai", "UTC"): summer time is taken into account for that day. Gives the local moment with its offset, and the day, the time of day, the weekday and the offset apart. With {values} a list; with {rows} and {field}, the local moment is put beside the field (as <field>_local, or {as}) — for opening hours, deadlines, and grouping what happened by the local day',
  run:a=>{const f=zoneOf(a.to,'to');const tell=(v:unknown)=>{if(typeof v!=='string'||!MOMENT.test(v.trim()))return null;const t=Date.parse(v.trim().replace(' ','T').replace(/\s+/g,'').replace(/([+-]\d{2})(\d{2})$/,'$1:$2'));return Number.isNaN(t)?null:wall(f,t);};
   if(a.rows!==undefined){const fl=field(a,'field'),as=asName(a,fl+'_local');return {rows:rowsOf(a).map(r=>({...r,[as]:tell(r[fl])?.local??null}))};}
   if(a.values!==undefined)return {moments:valuesOf(a).map(tell)};
   const one=tell(a.moment);if(!one)fail('moment is a moment with its zone: "2026-03-08T14:30:00Z" or "2026-03-08T14:30:00+08:00".');return one;}},
 'calc.interpolate':{args:'{rows, x, y, at?}',title:'A figure between two known ones, on the straight line between them: the {rows} hold a reading {y} at each {x} (a number or a date). Without {at}, every row whose {y} is empty and that lies between two rows with a reading gets the figure the line gives, marked {filled: true}; rows before the first reading or after the last stay empty — nothing is guessed beyond what was measured. With {at} (a list of numbers or dates), the figure at each of those, empty outside the readings. Two readings at the same {x} are averaged',
  run:a=>{const rows=rowsOf(a),xf=field(a,'x'),yf=field(a,'y');const pts=new Map<number,number[]>();
   for(const r of rows){const x=xOf(r[xf]),y=numOf(r[yf]);if(x!==null&&y!==null)pts.set(x,[...(pts.get(x)||[]),y]);}
   const known=[...pts.entries()].map(([x,ys])=>[x,ys.reduce((p,q)=>p+q,0)/ys.length] as [number,number]).sort((p,q)=>p[0]-q[0]);
   if(known.length<2)fail('At least two rows need both "'+xf+'" and a number in "'+yf+'" to draw a line between.');
   const atX=(x:number):number|null=>{if(x<known[0][0]||x>known[known.length-1][0])return null;let lo=0,hi=known.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(known[mid][0]<=x)lo=mid;else hi=mid;}
    const [x0,y0]=known[lo],[x1,y1]=known[hi];return x===x0?y0:x===x1?y1:dp(y0+(y1-y0)*(x-x0)/(x1-x0),6);};
   if(a.at!==undefined){if(!Array.isArray(a.at)||!a.at.length||a.at.length>10000)fail('at is a list of 1 to 10,000 numbers or dates.');
    return {at:(a.at as unknown[]).map(v=>{const x=xOf(v);return {[xf]:v,[yf]:x===null?null:atX(x)};}),readings:known.length};}
   let filled=0;const out=rows.map(r=>{if(numOf(r[yf])!==null)return r;const x=xOf(r[xf]);const y=x===null?null:atX(x);if(y===null)return r;filled++;return {...r,[yf]:y,filled:true};});
   return {rows:out,filled,readings:known.length,left_empty:rows.filter(r=>numOf(r[yf])===null).length-filled};}},
 'text.encode':{args:'{text?, values?, rows?, field?, how, as?}',title:'A text written in another code, or read back from one: {how} is "base64" or "from_base64", "url" (as it goes in a web address) or "from_url", "hex" or "from_hex", or "sha256" — the fingerprint of the text, 64 characters, the same for the same text and not to be turned back: a stand-in for a name or an address that lets rows still be matched without saying who they are about. What cannot be read back from the code it claims to be in is left empty. With {values} a list; with {rows} and {field}, put beside the field (as <field>_<how>, or {as})',
  run:a=>{const how=String(a.how||''),f=CODES[how];if(!f)fail('how is one of: '+Object.keys(CODES).join(', ')+'.');
   return each(a,'text','texts','_'+how,v=>typeof v==='string'?f(v):typeof v==='number'?f(String(v)):null);}},
 'text.html':{args:'{text?, values?, rows?, field?, links?, as?}',title:'The words of a web page, or of any {text} written in HTML, without its marks: tags taken out, scripts and styles dropped, &amp; and the like read as the signs they stand for, paragraphs and list items kept on lines of their own. {links: true} keeps where each link goes, in brackets after its words. With {values} a list; with {rows} and {field}, put beside the field (as <field>_text, or {as}) — for descriptions, emails and articles that came as HTML, before they are searched, counted, summarised or shown',
  run:a=>each(a,'text','texts','_text',v=>htmlText(v,a.links===true))},
};
