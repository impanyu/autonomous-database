// The refinery's tools for notes, pages and lists (see refine.ts): the words that mark a text out, the notes nearest
// a note, the links between pages and who points to whom, titles named but not linked, what is marked; a page's
// contents, its sections, its head, its tasks, its quotes, its terms, a table written in it; tags counted, streaks,
// what is due, when to review next, a day's agenda, a date that comes round, the order work can be done in. Each
// works on what the caller holds, reaches no layer, reads no clock ({today} is given) and asks no model.
import {type Tool,type Row,fail,rowsOf,field,fields,numOf,dayOf,round,plain} from './refine';
const has=(v:unknown)=>v!==null&&v!==undefined&&v!=='';
const isoDay=(days:number):string=>new Date(days*86400_000).toISOString().slice(0,10);
const dayI=(v:unknown):number|null=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}/.test(v))return null;const d=dayOf(v.slice(0,10));return d===null?null:Math.round(d);};
const whole=(v:unknown,otherwise:number,lo:number,hi:number,name:string):number=>{if(v===undefined||v===null)return otherwise;const n=Number(v);return Number.isInteger(n)&&n>=lo&&n<=hi?n:fail(name+' is a whole number from '+lo+' to '+hi+'.');};
const nameOf=(a:Row,key:string,otherwise:string):string=>a[key]===undefined?otherwise:typeof a[key]==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(a[key] as string)?a[key] as string:fail(key+' is the name the new field takes: lowercase letters, digits, underscores.');
const DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const weekdayOf=(day:number):number=>((day%7)+10)%7;                  // Monday is 0 (1970-01-01 was a Thursday)
const mondayOf=(day:number):number=>Math.floor((day+3)/7)*7-3;
const MAX_TEXT=400_000,MAX_ALL=5_000_000;
// One text, a list of texts, or the rows that carry them; each text is called by its number (1, 2, …) or by the row's {id}.
function textsOf(a:Row,most=20000):{texts:string[];rows:Row[]|null;ids:unknown[]}{
 let texts:string[],rows:Row[]|null=null;
 if(typeof a.text==='string')texts=[a.text];
 else if(Array.isArray(a.texts))texts=(a.texts as unknown[]).map(t=>typeof t==='string'?t:String(t??''));
 else if(a.rows!==undefined){rows=rowsOf(a);const f=field(a,'field');texts=rows.map(r=>typeof r[f]==='string'?r[f] as string:String(r[f]??''));}
 else return fail('Give text: "…", texts: ["…", "…"], or rows with the field meant: {rows, field: "body"}.');
 if(texts.length>most)fail('That is '+texts.length+' texts; at most '+most+' at a time.');
 let all=0;for(const t of texts){if(t.length>MAX_TEXT)fail('A text is longer than 400,000 letters: give a part of it.');all+=t.length;}
 if(all>MAX_ALL)fail('The texts hold more than 5,000,000 letters together: give fewer at a time.');
 const idf=rows&&typeof a.id==='string'&&a.id?a.id:null;
 return {texts,rows,ids:texts.map((_,i)=>idf&&has((rows as Row[])[i][idf])?(rows as Row[])[i][idf]:i+1)};
}
const C='\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}';
const CJK=new RegExp('['+C+']','u'),CJK_RUNS=new RegExp('['+C+']+|[^'+C+']+','gu');
// A word, or one Chinese or Japanese character: what a text's length is counted in.
const WORDS=new RegExp('['+C+']|(?:(?!['+C+'])[\\p{L}\\p{N}])+(?:[\'’-](?:(?!['+C+'])[\\p{L}\\p{N}])+)*','gu');
const wordsIn=(t:string):number=>(t.match(WORDS)||[]).length;
const STOP=new Set('a an the and or but if then else so than that this these those there here it its is are was were be been being am do does did done have has had having will would shall should can could may might must not no nor of in on at to from by for with without about into onto over under between through during before after above below up down out off again further once as i me my we us our you your he him his she her they them their what which who whom whose when where why how all any both each few more most other some such only own same too very just also one two don doesn didn isn aren wasn weren won wouldn couldn shouldn ll ve re via per etc'.split(' '));
const ZH_STOP=new Set([...'的了是在和也就都而及与或着吗呢吧啊把被这那我你他她它们']);
// The terms a text is compared by: its words in lowercase, the little words left out; Chinese and Japanese, which
// write no spaces, as every two characters that stand together (bigrams), those with a particle in them left out.
function termsOf(text:string):string[]{const out:string[]=[];
 for(const tok of text.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])for(const part of tok.match(CJK_RUNS)||[]){
  if(CJK.test(part)){const cs=[...part];if(cs.length===1){if(!ZH_STOP.has(cs[0]))out.push(cs[0]);}else for(let i=0;i+1<cs.length;i++)if(!ZH_STOP.has(cs[i])&&!ZH_STOP.has(cs[i+1]))out.push(cs[i]+cs[i+1]);}
  else if(part.length>1&&!STOP.has(part)&&!/^\d+$/.test(part))out.push(part);}
 return out;}
// A name and a word of saying, just before a quotation.
const SAID=new RegExp('(?:^|[\\s,，.。;；!！?？(（”"」』»])(?:((?:\\p{Lu}[\\p{L}.\'’-]*)(?: \\p{Lu}[\\p{L}.\'’-]*){0,3}) (?:said|says|wrote|writes|added|adds|asked|asks|replied|notes|noted)[,:]?|(['+C+']{2,12}?)(?:说道|表示|指出|认为|写道|强调|补充说|补充|回答|说|称)[，,:：])[ \\t]*$','u');
const counted=(list:string[]):Map<string,number>=>{const m=new Map<string,number>();for(const w of list)m.set(w,(m.get(w)||0)+1);return m;};
// Code is not prose: what stands in ``` fences or `ticks` is blanked (the lines and places of the rest kept).
const noCode=(t:string):string=>t.replace(/```[\s\S]*?```|`[^`\n]*`/g,m=>m.replace(/[^\n]/g,' '));
const bare=(s:string):string=>s.replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g,'$2').replace(/[*`]|~~|__/g,'').replace(/\s+/g,' ').trim();
// The headings of a markdown text: "# Title" to "###### Title", and a single line underlined with === (1) or --- (2);
// what stands in a code fence or in the head between --- lines is not a heading.
type Head={level:number;title:string;at:number;end:number};
function markdown(text:string):{lines:string[];heads:Head[];start:number}{const lines=text.split(/\r?\n/),heads:Head[]=[];let start=0,fence='';
 if(lines[0]?.trim()==='---'){const e=lines.findIndex((l,i)=>i>0&&/^(---|\.\.\.)\s*$/.test(l));if(e>0)start=e+1;}
 for(let i=start;i<lines.length;i++){const l=lines[i],f=/^\s{0,3}(`{3,}|~{3,})/.exec(l);
  if(f){if(!fence)fence=f[1][0];else if(f[1][0]===fence)fence='';continue;}if(fence)continue;
  const m=/^\s{0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(l);
  if(m){const title=bare(m[2]);if(title)heads.push({level:m[1].length,title,at:i,end:i});continue;}
  if(i>start&&/^\s{0,3}(=+|-{2,})\s*$/.test(l)&&lines[i-1].trim()&&!/^\s*([-*+>|#]|\d+[.)]\s|`{3}|~{3})/.test(lines[i-1])&&(i-2<start||!lines[i-2].trim())&&!(heads.length&&heads[heads.length-1].end===i-1)){const title=bare(lines[i-1]);if(title)heads.push({level:l.trim()[0]==='='?1:2,title,at:i-1,end:i});}}
 return {lines,heads,start};}
// For each line, the heading it stands under (null above the first).
const underOf=(lines:string[],heads:Head[]):(string|null)[]=>{const out:(string|null)[]=[];let h=0,cur:string|null=null;for(let i=0;i<lines.length;i++){while(h<heads.length&&heads[h].at<=i)cur=heads[h++].title;out.push(cur);}return out;};
// A heading's anchor as the common renderers make it: lowercase, signs dropped, spaces to hyphens; a second of the same gets -1.
const anchors=()=>{const seen=new Map<string,number>();return (title:string):string=>{const base=title.toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu,'').trim().replace(/ /g,'-'),n=seen.get(base)||0;seen.set(base,n+1);return n?base+'-'+n:base;};};
const scalar=(raw:string):unknown=>{const s=raw.trim();if(/^"[\s\S]*"$/.test(s)||/^'[\s\S]*'$/.test(s))return s.slice(1,-1);if(s==='true')return true;if(s==='false')return false;if(s==='null'||s==='~')return null;return /^-?(0|[1-9]\d*)(\.\d+)?$/.test(s)?Number(s):s;};
const cell=(raw:string,numbers:boolean):unknown=>{const s=raw.trim();if(s==='')return null;if(numbers&&/^-?(0|[1-9]\d*)(\.\d+)?$/.test(s))return Number(s);if(numbers&&/^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s))return Number(s.replace(/,/g,''));return s;};
const csvLine=(l:string):string[]=>{const out:string[]=[];let cur='',q=false;for(let i=0;i<l.length;i++){const c=l[i];if(q){if(c==='"'){if(l[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=c;}else if(c==='"'&&cur==='')q=true;else if(c===','){out.push(cur);cur='';}else cur+=c;}out.push(cur);return out;};
const listOf=(v:unknown):string[]=>(Array.isArray(v)?v:typeof v==='string'?v.split(/[,;，；、\n]+/):has(v)?[v]:[]).filter(has).map(x=>String(x).trim()).filter(x=>x);
const yes=(v:unknown):boolean=>v===true||(typeof v==='number'&&v!==0)||(typeof v==='string'&&v.trim()!==''&&!/^(false|no|0)$/i.test(v.trim()));
// A moment as it is written, in minutes — the clock on the wall, no zone converted; a day alone is its midnight.
const minuteOf=(v:unknown):{at:number;day:boolean}|null=>{if(typeof v!=='string')return null;const m=/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(v);if(!m)return null;const t=Date.UTC(+m[1],+m[2]-1,+m[3],m[4]?+m[4]:0,m[5]?+m[5]:0);return Number.isNaN(t)?null:{at:t/60000,day:!m[4]};};
const hm=(min:number):string=>String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0');
const clockOf=(v:unknown):number|null=>{const m=typeof v==='string'?/^(\d{1,2}):(\d{2})$/.exec(v):null;return m&&+m[1]<=24&&+m[2]<60&&+m[1]*60+ +m[2]<=1440?+m[1]*60+ +m[2]:null;};
// SM-2 (Wozniak, 1987): a grade below 3 begins again (repetitions 0, back tomorrow, ease kept); otherwise the gap is
// 1 day, then 6, then the last gap × ease (rounded), and ease moves by 0.1 − (5−q)(0.08 + (5−q)·0.02), never under 1.3.
const sm2=(q:number,reps:number,gap:number,ease:number):{reps:number;interval:number;ease:number}=>q<3?{reps:0,interval:1,ease}:{reps:reps+1,interval:reps===0?1:reps===1?6:Math.max(1,Math.round(gap*ease)),ease:Math.max(1.3,Number((ease+0.1-(5-q)*(0.08+(5-q)*0.02)).toFixed(4)))};
const WD:Record<string,number>={mon:0,tue:1,wed:2,thu:3,fri:4,sat:5,sun:6},NTH:Record<string,number>={first:1,'1st':1,second:2,'2nd':2,third:3,'3rd':3,fourth:4,'4th':4,last:-1};
const ymd=(day:number):[number,number,number]=>{const d=new Date(day*86400_000);return [d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()];};
const dayAt=(y:number,m:number,d:number):number=>Date.UTC(y,m,d)/86400_000;
const monthDays=(y:number,m:number):number=>new Date(Date.UTC(y,m+1,0)).getUTCDate();
const JOIN=new Set(['of','and','for','the','in','to','de']);

export const KNOW:Record<string,Tool>={
 // What sets each text apart from the others — tf-idf: (times in the text ÷ terms in the text) × ln(texts ÷ texts that have the word).
 'text.distinctive':{args:'{texts?, rows?, field?, id?, top?, as?}',title:'The words that mark each text out against the others: a word counts for more the more often the text uses it and the fewer of the other texts have it (tf-idf: its share of the text\'s words × ln(texts ÷ texts with it)) — so a word every text has marks out none. Little words are left out; Chinese and Japanese are read as pairs of characters. For each text its {top} words (5 unless said) with how often, in how many texts, and the score; with rows, the words beside each row as keywords (or {as}). For the tags a note could take, what a page is about beside its neighbours — text.keywords gives what the whole set is about',
  run:a=>{const {texts,rows,ids}=textsOf(a),top=whole(a.top,5,1,50,'top'),as=nameOf(a,'as','keywords'),N=texts.length;if(N<2)fail('Give at least two texts: a word marks a text out only against the others.');
   const tfs=texts.map(t=>counted(termsOf(t))),df=new Map<string,number>();for(const m of tfs)for(const w of m.keys())df.set(w,(df.get(w)||0)+1);
   const out=tfs.map((m,i)=>{let total=0;for(const n of m.values())total+=n;
    return {text:ids[i],words:[...m].map(([word,n])=>({word,n,in_texts:df.get(word) as number,score:round(n/total*Math.log(N/(df.get(word) as number)),6)})).filter(w=>w.score>0).sort((x,y)=>y.score-x.score||y.n-x.n||(x.word<y.word?-1:1)).slice(0,top)};});
   return {texts:out,...(rows?{rows:rows.map((r,i)=>({...r,[as]:out[i].words.map(w=>w.word)})),as}:{})};}},
 // Related notes — the cosine between tf-idf vectors, each word weighing times × (1 + ln(texts ÷ texts that have it)).
 'text.related':{args:'{texts?, rows?, field?, id?, top?, least?}',title:'For each text, the other texts of the same list nearest to it in what they say — "related notes": a score from 0 to 1 by the words they share (the cosine between them, a rarer word weighing more: times used × (1 + ln(texts ÷ texts with it))), with the words that tie them. {top}: how many for each (3); {least}: the lowest score kept (0.1). Texts are called by their number, or with rows by {id}. Up to 2,000 texts; by words, so two texts that say the same in other words are not found — that is an embedding\'s work. text.similar matches names across two lists',
  run:a=>{const {texts,ids}=textsOf(a,2000),top=whole(a.top,3,1,20,'top'),least=a.least===undefined?0.1:Number(a.least),N=texts.length;if(!(least>0&&least<=1))fail('least is the lowest score kept, above 0 and up to 1.');if(N<2)fail('Give at least two texts: each is set beside the others.');
   const tfs=texts.map(t=>counted(termsOf(t))),df=new Map<string,number>();for(const m of tfs)for(const w of m.keys())df.set(w,(df.get(w)||0)+1);
   const vecs=tfs.map(m=>{const v=new Map<string,number>();for(const [w,n] of m)v.set(w,n*(1+Math.log(N/(df.get(w) as number))));return v;}),norms=vecs.map(v=>{let s=0;for(const x of v.values())s+=x*x;return Math.sqrt(s);});
   const post=new Map<string,[number,number][]>();vecs.forEach((v,i)=>{for(const [w,x] of v){const p=post.get(w);if(p)p.push([i,x]);else post.set(w,[[i,x]]);}});let alone=0;
   const out=vecs.map((v,i)=>{const dot=new Map<number,number>();for(const [w,x] of v)for(const [j,y] of post.get(w) as [number,number][])if(j!==i)dot.set(j,(dot.get(j)||0)+x*y);
    const related=[...dot].map(([j,d])=>({j,score:round(d/(norms[i]*norms[j]),4)})).filter(r=>r.score>=least).sort((x,y)=>y.score-x.score||x.j-y.j).slice(0,top)
     .map(r=>({text:ids[r.j],score:r.score,shared:[...v].filter(([w])=>vecs[r.j].has(w)).map(([w,x])=>({w,p:x*(vecs[r.j].get(w) as number)})).sort((x,y)=>y.p-x.p||(x.w<y.w?-1:1)).slice(0,5).map(s=>s.w)}));
    if(!related.length)alone++;return {text:ids[i],related};});
   return {texts:out,alone};}},
 // Links read out of texts by their written forms: [[Page]], [[Page|shown]], [[Page#part]], [shown](address), page:id, a bare http address.
 'text.links':{args:'{texts?, rows?, field?, id?, known?}',title:'The links written in texts, as rows of {from, to, kind}: wiki links ([[Page]], [[Page|shown]], [[Page#part]] — kind "wiki"), pages named by id (page:abc, or [shown](page:abc) — "page"), web addresses bare or as [shown](https://…) ("url"), pictures (![…](…) — "image"), files ("path") and places on the same page ("section"). from is the text\'s number, or with rows the row\'s {id}. With {known: ["Home", "Pricing", …]} (the titles or ids that exist — with rows and {id}, those ids count too) it says which wiki and page links lead to nothing (to_nothing), names compared as text.normalize makes them. What stands in code is not read. The rows go to text.backlinks, graph.degree, graph.rank',
  run:a=>{const {texts,rows,ids}=textsOf(a),links:Row[]=[],kinds:Record<string,number>={};
   const re=/\[\[([^\[\]\n]+?)\]\]|(!?)\[([^\]\n]*)\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"\n]*")?\s*\)|(?<![\p{L}\p{N}])page:([A-Za-z0-9_][A-Za-z0-9_-]*)|https?:\/\/[^\s<>"'\]\u3000-\u303f\uff00-\uffef]+/gu;
   const add=(l:Row)=>{links.push(l);kinds[l.kind as string]=(kinds[l.kind as string]||0)+1;};
   texts.forEach((t,i)=>{for(const m of noCode(t).matchAll(re)){
    if(m[1]!==undefined){const bar=m[1].indexOf('|'),target=bar<0?m[1]:m[1].slice(0,bar),label=bar<0?'':m[1].slice(bar+1).trim(),hash=target.indexOf('#'),to=(hash<0?target:target.slice(0,hash)).trim(),part=hash<0?'':target.slice(hash+1).trim();
     if(to)add({from:ids[i],to,kind:'wiki',...(label?{label}:{}),...(part?{part}:{})});else if(part)add({from:ids[i],to:'#'+part,kind:'section',...(label?{label}:{})});}
    else if(m[4]!==undefined){const u=m[4],kind=m[2]?'image':/^page:/.test(u)?'page':/^(https?:|mailto:)/i.test(u)?'url':u.startsWith('#')?'section':'path';add({from:ids[i],to:kind==='page'?u.slice(5):u,kind,...(m[3]?{label:m[3]}:{})});}
    else if(m[5]!==undefined)add({from:ids[i],to:m[5],kind:'page'});
    else{const u=m[0].replace(/[.,;:!?)*_]+$/,'');if(u.length>10)add({from:ids[i],to:u,kind:'url'});}}});
   let known:Set<string>|null=null;
   if(a.known!==undefined){if(!Array.isArray(a.known)||a.known.length>100000)fail('known is the list of the titles or ids that exist, up to 100,000: ["Home", "Pricing"].');known=new Set((a.known as unknown[]).map(k=>plain(k)));}
   if(rows&&typeof a.id==='string'){known=known||new Set();for(const id of ids)known.add(plain(id));}
   const dead=new Map<string,Row>();if(known)for(const l of links)if((l.kind==='wiki'||l.kind==='page')&&!known.has(plain(l.to)))dead.set(String(l.from)+'\u001f'+plain(l.to),{from:l.from,to:l.to});
   return {links,n:links.length,kinds,...(known?{to_nothing:[...dead.values()]}:{})};}},
 // Backlinks — the link rows turned round: for each target, the distinct sources that name it.
 'text.backlinks':{args:'{rows, from?, to?, pages?}',title:'Who points to each page: from rows that each say one thing links to another ({from, to} unless other field names are given — what text.links gives as links), for each target the pages that point to it and how many, the most pointed-to first. A page that links to itself is not counted. With {pages: ["Home", "Pricing", …]} (every page there is) it also names the pages nothing points to (orphans), the pages that point to nothing (dead_ends) and what is pointed to but is no page (missing) — names taken as written',
  run:a=>{const rows=rowsOf(a),ff=typeof a.from==='string'&&a.from?a.from:'from',tf=typeof a.to==='string'&&a.to?a.to:'to',inn=new Map<string,Set<string>>(),out=new Map<string,Set<string>>();let self=0,used=0;
   for(const r of rows){if(!has(r[ff])||!has(r[tf]))continue;const f=String(r[ff]),t=String(r[tf]);if(f===t){self++;continue;}used++;if(!inn.has(t))inn.set(t,new Set());(inn.get(t) as Set<string>).add(f);if(!out.has(f))out.set(f,new Set());(out.get(f) as Set<string>).add(t);}
   if(rows.length&&!used&&!self)fail('No row has both '+ff+' and '+tf+': name the fields that say what links to what ({from: "source", to: "target"}).');
   const res:Row={rows:[...inn].map(([to,s])=>({to,from:[...s],n:s.size})).sort((x,y)=>y.n-x.n||(x.to<y.to?-1:1)),...(self?{to_itself:self}:{})};
   if(a.pages!==undefined){if(!Array.isArray(a.pages)||a.pages.length>100000)fail('pages is the list of every page there is, up to 100,000: ["Home", "Pricing"].');const pages=[...new Set((a.pages as unknown[]).filter(has).map(String))],set=new Set(pages);
    res.orphans=pages.filter(p=>!inn.has(p));res.dead_ends=pages.filter(p=>!out.has(p));res.missing=[...inn.keys()].filter(t=>!set.has(t));}
   return res;}},
 // Unlinked mentions — a page's title found written in another page's text, whole words only, outside any link.
 'text.unlinked':{args:'{rows, field, title, id?, aliases?}',title:'Where a page names another page without linking to it: each row is a page with its text ({field}) and its {title}; for each page, the other pages whose title stands in its text as plain words — not inside a link ([[…]], […](…)), an address or code — with how often, and the words around the first. Capitals aside; whole words only ("Art" is not found in "Article"); Chinese and Japanese titles wherever they are written. {aliases}: a field of other names a page goes by (a list, or names with commas). Titles under three letters (two characters in Chinese) are too short to go by. Pages are called by {id} (their title unless said). Up to 2,000 pages — the links a wiki is missing',
  run:a=>{const rows=rowsOf(a);if(rows.length>2000)fail('That is '+rows.length+' pages; at most 2,000 at a time.');const tf=field(a,'field'),nf=field(a,'title'),idf=typeof a.id==='string'&&a.id?a.id:nf,af=typeof a.aliases==='string'&&a.aliases?a.aliases:null;
   const first=new Map<string,{name:string;low:string;j:number}[]>(),cjk:{name:string;low:string;j:number}[]=[];let all=0;
   rows.forEach((r,j)=>{for(const name of [...new Set([...listOf(typeof r[nf]==='string'?[r[nf]]:[]),...(af?listOf(r[af]):[])])]){const low=name.toLowerCase();
    if(CJK.test(name)){if([...name].length>=2)cjk.push({name,low,j});}else if(name.length>=3){const w=(low.match(/[\p{L}\p{N}]+/u)||[''])[0];if(w){if(!first.has(w))first.set(w,[]);(first.get(w) as {name:string;low:string;j:number}[]).push({name,low,j});}}}});
   const edge=/[\p{L}\p{N}]/u,mentions:Row[]=[];
   rows.forEach((r,i)=>{const text=typeof r[tf]==='string'?r[tf] as string:'';all+=text.length;if(text.length>MAX_TEXT)fail('A text is longer than 400,000 letters: give a part of it.');if(all>MAX_ALL)fail('The texts hold more than 5,000,000 letters together: give fewer at a time.');if(!text)return;
    const masked=noCode(text).replace(/\[\[[^\]\n]*\]\]|!?\[[^\]\n]*\]\([^)\n]*\)|https?:\/\/\S+/g,m=>' '.repeat(m.length)),low=masked.toLowerCase(),same=low.length===text.length,found=new Map<number,{as:string;n:number;at:number;len:number}>();
    const look=(c:{name:string;low:string;j:number},whole:boolean)=>{if(c.j===i)return;let p=low.indexOf(c.low),n=0,at=-1;while(p>=0){if(!whole||(!(p>0&&edge.test(low[p-1]))&&!(p+c.low.length<low.length&&edge.test(low[p+c.low.length])))){n++;if(at<0)at=p;}p=low.indexOf(c.low,p+c.low.length);}
     if(n){const f=found.get(c.j);if(f)f.n+=n;else found.set(c.j,{as:c.name,n,at,len:c.low.length});}};
    for(const w of new Set(low.match(/[\p{L}\p{N}]+/gu)||[]))for(const c of first.get(w)||[])look(c,true);
    for(const c of cjk)look(c,false);
    for(const [j,f] of [...found].sort((x,y)=>y[1].n-x[1].n||x[0]-y[0]))mentions.push({from:has(r[idf])?r[idf]:i+1,to:has(rows[j][idf])?rows[j][idf]:j+1,as:f.as,n:f.n,near:(same?text:masked).slice(Math.max(0,f.at-30),f.at+f.len+30).replace(/\s+/g,' ').trim()});});
   return {mentions,n:mentions.length};}},
 // What a reader marked: ==so==, <mark>so</mark>, and with {bold} **so** — each with its line and the heading above.
 'text.highlights':{args:'{text?, texts?, rows?, field?, id?, bold?}',title:'What a reader marked in texts: the passages written ==like this== or <mark>like this</mark> — and with {bold: true} those in **bold** — each with the text it is in (its number, or the row\'s {id}), its line, and the heading it stands under. For reading notes: the marked lines of an article gathered as rows, to keep, to count by page, to review. What stands in code is not read',
  run:a=>{const {texts,ids}=textsOf(a),bold=a.bold===true,out:Row[]=[];
   texts.forEach((t,i)=>{const {lines,heads}=markdown(t),under=underOf(lines,heads),clean=noCode(t.replace(/\r\n/g,'\n')),hits:{at:number;s:string;kind:string}[]=[];
    for(const m of clean.matchAll(/==([^=\n](?:[^\n]*?[^=\n])?)==|<mark\b[^>]*>([\s\S]*?)<\/mark>/g))hits.push({at:m.index as number,s:m[1]??m[2],kind:'mark'});
    if(bold)for(const m of clean.matchAll(/\*\*([^*\n](?:[^\n]*?[^*\n])?)\*\*/g))hits.push({at:m.index as number,s:m[1],kind:'bold'});
    for(const h of hits.sort((x,y)=>x.at-y.at)){const s=bare(h.s.replace(/<[^>]+>/g,''));if(!s)continue;const line=clean.slice(0,h.at).split('\n').length;out.push({text:ids[i],highlight:s,line,under:under[line-1]??null,...(bold?{kind:h.kind}:{})});}});
   return {highlights:out,n:out.length};}},
 // A page's contents: its headings nested by level, numbered 1, 1.1, 1.2, 2 …, each with the anchor a renderer gives it.
 'text.outline':{args:'{text, depth?}',title:'The contents of a markdown text: its headings ("# Title" to "###### Title", or a line underlined with === or ---) as a list — level, title, number (1, 1.1, 1.2, 2), the anchor to link to it by (lowercase, signs dropped, spaces to hyphens; a second heading of the same name gets -1), the line it is on, and the anchor of the heading it stands inside — and the same nested (contents: each with its parts). {depth: 2} keeps the first two levels. A heading that skips a level stands inside the nearest above it; what is in a code fence is no heading. For a table of contents beside a long page',
  run:a=>{const text=typeof a.text==='string'?a.text:fail('text is the markdown text meant: {text: "# Title\\n…"}.');if(text.length>MAX_TEXT)fail('The text is longer than 400,000 letters: give a part of it.');const depth=whole(a.depth,6,1,6,'depth'),anchor=anchors();
   type Node={title:string;anchor:string;number:string;parts:Node[]};const contents:Node[]=[],headings:Row[]=[],stack:{level:number;node:Node}[]=[];
   for(const h of markdown(text).heads){if(h.level>depth)continue;while(stack.length&&stack[stack.length-1].level>=h.level)stack.pop();const up=stack.length?stack[stack.length-1].node:null,among=up?up.parts:contents;
    const node:Node={title:h.title,anchor:anchor(h.title),number:(up?up.number+'.':'')+(among.length+1),parts:[]};among.push(node);stack.push({level:h.level,node});
    headings.push({level:h.level,title:h.title,number:node.number,anchor:node.anchor,line:h.at+1,inside:up?up.anchor:null});}
   return {headings,contents,n:headings.length};}},
 // A page cut where its headings are: each section with the headings above it, its own text, and its length.
 'text.sections':{args:'{text, level?, least?}',title:'A markdown text cut at its headings: one row for each section — its title, level, the way down to it (path: ["Guide", "Install"]), its anchor, the text under it up to the next heading, and how many words that is (a Chinese character counts as one). What stands before the first heading comes first, with no title. {level: 2} cuts only at the first two levels, deeper headings staying in the text of their section; {least: 20} leaves out sections of fewer words. For a long page kept, searched or summarised part by part with each part knowing where it belongs — text.split cuts by length instead',
  run:a=>{const text=typeof a.text==='string'?a.text:fail('text is the markdown text meant: {text: "# Title\\n…"}.');if(text.length>MAX_TEXT)fail('The text is longer than 400,000 letters: give a part of it.');const level=whole(a.level,6,1,6,'level'),least=whole(a.least,0,0,100000,'least'),anchor=anchors();
   const {lines,heads:all,start}=markdown(text),heads=all.filter(h=>h.level<=level),sections:Row[]=[],stack:{level:number;title:string}[]=[];
   const put=(o:Row,from:number,to:number)=>{const body=lines.slice(from,to).join('\n').trim(),words=wordsIn(body);if(words>=least&&(o.title!==null||body))sections.push({...o,text:body,words});};
   put({title:null,level:0,path:[],anchor:null},start,heads.length?heads[0].at:lines.length);
   heads.forEach((h,i)=>{while(stack.length&&stack[stack.length-1].level>=h.level)stack.pop();stack.push({level:h.level,title:h.title});put({title:h.title,level:h.level,path:stack.map(s=>s.title),anchor:anchor(h.title)},h.end+1,i+1<heads.length?heads[i+1].at:lines.length);});
   return {sections,n:sections.length,words:sections.reduce((s,x)=>s+(x.words as number),0)};}},
 // The head of a note between two --- lines, read as fields: key: value, key: [a, b], or a key with "- item" lines under it.
 'text.frontmatter':{args:'{text?, texts?, rows?, field?, id?}',title:'The head of a note read as fields: what stands between two --- lines at the very top ("title: Pricing", "tags: [plan, 2026]", "draft: true", or a key with "- item" lines under it) as {fields}, and the text without it as body. Numbers, true/false and null are read as such; dates and everything else stay text; quotes are taken off. Lines it cannot read (anything nested deeper) are named in not_read, not guessed. With several texts, each one\'s fields and how many notes carry each key (keys); with rows, beside each row as front and body. For notes brought in from files, so their tags, dates and status become fields of an object',
  run:a=>{const {texts,rows,ids}=textsOf(a),keys:Record<string,number>={};
   const read=(t:string):Row=>{const m=/^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(t);if(!m)return {has:false,fields:{},body:t};const o:Row={},bad:string[]=[];let key='';
    for(const l of (m[1]||'').split(/\r?\n/)){if(!l.trim()||/^\s*#/.test(l))continue;const li=/^\s*-\s+(.*)$/.exec(l);
     if(li&&key&&(o[key]===null||Array.isArray(o[key]))){const list=(o[key] as unknown[]|null)||[];list.push(scalar(li[1]));o[key]=list;continue;}
     const kv=/^([^\s:#-][^:]*?)\s*:(?:\s+(.*))?$/.exec(l);
     if(kv){key=kv[1].trim();const v=(kv[2]??'').trim();o[key]=v===''?null:/^\[.*\]$/.test(v)?v.slice(1,-1).split(',').map(scalar).filter(x=>x!==''&&x!==null):scalar(v);continue;}
     key='';bad.push(l.trim());}
    for(const k of Object.keys(o))keys[k]=(keys[k]||0)+1;return {has:true,fields:o,body:t.slice(m[0].length),...(bad.length?{not_read:bad}:{})};};
   const out=texts.map(read);if(rows)return {rows:rows.map((r,i)=>({...r,front:out[i].fields,body:out[i].body})),with_a_head:out.filter(o=>o.has).length,keys};
   return typeof a.text==='string'?out[0]:{texts:out.map((o,i)=>({text:ids[i],...o})),with_a_head:out.filter(o=>o.has).length,keys};}},
 // Checklist lines ("- [ ] do this", "- [x] done") read as rows, with the date after "due", the @people and #tags written on them.
 'text.tasks':{args:'{text?, texts?, rows?, field?, id?, today?}',title:'The tasks written in notes, as rows: every checklist line ("- [ ] call the bank", "- [x] sent", "1. [ ] …") with whether it is done, the text it is in (its number, or the row\'s {id}), its line, how deep it is nested (1 at the top), the heading it stands under, the day it is due (a YYYY-MM-DD after "due", "by", 📅, 截止, or in @due(…)), who it names (@ann) and its tags (#q3) — those taken out of the task\'s words. Comes back how many, done, open, the share done (0 to 1), and with {today: "2026-12-23"} how many open ones are overdue. For the to-dos scattered through meeting notes, gathered into one list — calc.due then says what is due when',
  run:a=>{const {texts,ids}=textsOf(a),today=a.today===undefined?null:dayI(a.today)??fail('today is a day as YYYY-MM-DD: {today: "2026-12-23"}.'),tasks:Row[]=[];let done=0,overdue=0;
   const dueRe=/(?:📅|⏳|\bdue\b[:：]?|\bby\b|截止(?:日期)?[:：]?)\s*(\d{4}-\d{2}-\d{2})/iu;
   texts.forEach((t,i)=>{const {lines,heads}=markdown(t),under=underOf(lines,heads);let fence=false;
    lines.forEach((l,n)=>{if(/^\s{0,3}(`{3,}|~{3,})/.test(l)){fence=!fence;return;}if(fence)return;const m=/^(\s*)(?:[-*+]|\d+[.)])\s+\[([ xX✓✔])\]\s+(.+?)\s*$/.exec(l);if(!m)return;
     let body=m[3],due:string|null=null;const p=/@due\(\s*(\d{4}-\d{2}-\d{2})\s*\)/i.exec(body)||dueRe.exec(body);if(p&&dayI(p[1])!==null){due=p[1];body=body.replace(p[0],' ');}
     const who=[...body.matchAll(/(?<![\p{L}\p{N}.])@([\p{L}\p{N}_][\p{L}\p{N}_.-]*)/gu)].map(x=>x[1].replace(/[.-]+$/,'')),tags=[...body.matchAll(/(?<![\p{L}\p{N}&#])#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu)].map(x=>x[1]);
     body=bare(body.replace(/(?<![\p{L}\p{N}.])@[\p{L}\p{N}_][\p{L}\p{N}_.-]*/gu,' ').replace(/(?<![\p{L}\p{N}&#])#[\p{L}\p{N}_][\p{L}\p{N}_/-]*/gu,' ')).replace(/\s+([,.;:!?])/g,'$1');const isDone=m[2]!==' ';if(isDone)done++;else if(today!==null&&due&&(dayI(due) as number)<today)overdue++;
     tasks.push({text:ids[i],line:n+1,task:body,done:isDone,depth:Math.floor(m[1].replace(/\t/g,'  ').length/2)+1,under:under[n],due,who:[...new Set(who)],tags:[...new Set(tags)]});});});
   return {tasks,n:tasks.length,done,open:tasks.length-done,share_done:tasks.length?round(done/tasks.length,4):null,...(today!==null?{overdue}:{})};}},
 // What a text quotes: the words inside “ ”, " ", 「 」, 『 』 or « », and markdown blockquotes (> lines), with the name after a dash.
 'text.quotes':{args:'{text?, texts?, rows?, field?, id?, least?}',title:'What texts quote: the passages inside quotation marks (“…”, "…", 「…」, 『…』, «…») and the markdown blockquotes (lines beginning with >), in the order written, each with who said it when a dash and a name follow ("— Ada Lovelace", on the same line or as the last line of the blockquote) or a name and a word of saying stand just before (Ada Lovelace said, "…"; 王经理说：“…”) — null when neither does and the text it is in. A passage of fewer than {least} letters (8 unless said; a Chinese character counts as two) is taken for a word in quotes and left. For the sayings in an article gathered as rows — the words exactly as written, nothing reworded',
  run:a=>{const {texts,ids}=textsOf(a),least=whole(a.least,8,1,1000,'least'),out:Row[]=[];
   const long=(s:string)=>[...s].reduce((n,c)=>n+(CJK.test(c)?2:1),0)>=least,dash=/^\s*(?:[—–―]{1,2}|--)\s*(.+?)\s*$/,name=(s:string)=>s.replace(/[*_]/g,'').trim();
   texts.forEach((t,i)=>{const lines=t.split(/\r?\n/),hits:{at:number;quote:string;who:string|null;kind:string}[]=[];let off=0,block:string[]|null=null,blockAt=0;const rest:string[]=[];
    const close=()=>{if(!block)return;const ls=block.map(x=>x.trim()).filter(x=>x);let who:string|null=null;const d=ls.length>1?dash.exec(ls[ls.length-1]):null;if(d){who=name(d[1]);ls.pop();}const quote=bare(ls.join(' '));if(quote&&long(quote))hits.push({at:blockAt,quote,who,kind:'block'});block=null;};
    for(const l of lines){const m=/^\s{0,3}>+\s?(.*)$/.exec(l);if(m){if(!block){block=[];blockAt=off;}block.push(m[1].replace(/^(?:>\s?)+/,''));rest.push(' '.repeat(l.length));}else{close();rest.push(l);}off+=l.length+1;}close();
    const plainText=rest.join('\n');
    for(const m of plainText.matchAll(/“([^“”]{1,2000})”|"([^"\n]{1,2000})"|「([^「」]{1,2000})」|『([^『』]{1,2000})』|«([^«»]{1,2000})»/g)){const quote=(m[1]??m[2]??m[3]??m[4]??m[5]).replace(/\s+/g,' ').trim();if(!long(quote))continue;
     const after=/^[,，.。]?[ \t]*(?:[—–―]{1,2}|--)[ \t]*([^\n,，.。;；:：()（）]{1,60})/.exec(plainText.slice((m.index as number)+m[0].length,(m.index as number)+m[0].length+80));// …or when a name and a word of saying stand just before it: Ada Lovelace said, "…" — 王经理说：“…”
     const lead=after?null:SAID.exec(plainText.slice(Math.max(0,(m.index as number)-80),m.index as number));
     hits.push({at:m.index as number,quote,who:after?name(after[1])||null:lead?name(lead[1]??lead[2])||null:null,kind:'inline'});}
    for(const h of hits.sort((x,y)=>x.at-y.at))out.push({text:ids[i],quote:h.quote,who:h.who,kind:h.kind});});
   return {quotes:out,n:out.length,with_a_name:out.filter(q=>q.who).length};}},
 // The names a set of texts keeps using: runs of capitalised words, acronyms (with what they stand for where the text says), titles in 《》.
 'text.terms':{args:'{texts?, rows?, field?, least?, top?}',title:'The terms texts keep using, for a glossary: names written with capitals ("Knowledge Graph", "Bank of England" — a run of capitalised words, little joining words allowed inside; one capitalised word alone only where it does not begin a sentence), titles in 《》, and acronyms (API, GDPR; "APIs" counted with API) — each with how often and in how many texts, the commonest first. Where a text spells an acronym out ("Service Level Agreement (SLA)", or "SLA (Service Level Agreement)") it comes with what it means. {least}: the fewest times a term is used to be kept (1); {top}: how many of each kind (50). By the way words are written, so it finds names, not ideas; Chinese has no capitals, so there only 《titles》 and Latin names are found',
  run:a=>{const {texts}=textsOf(a),least=whole(a.least,1,1,100000,'least'),top=whole(a.top,50,1,500,'top'),terms=new Map<string,{n:number;in:Set<number>}>(),acr=new Map<string,{n:number;in:Set<number>;means?:string}>();
   const bump=<T extends {n:number;in:Set<number>}>(m:Map<string,T>,k:string,i:number)=>{let e=m.get(k);if(!e){e={n:0,in:new Set<number>()} as T;m.set(k,e);}e.n++;e.in.add(i);return e;};
   const acrOf=(w:string):string|null=>{const s=/^[A-Z][A-Z0-9&]*[A-Z0-9]s?$/.test(w)&&w.length<=11?w.replace(/s$/,''):'';return s&&(s.match(/[A-Z]/g)||[]).length>=2?s:null;};
   const initials=(ws:string[],letters:string):boolean=>ws.filter(w=>!JOIN.has(w.toLowerCase())).map(w=>w[0].toUpperCase()).join('')===letters;
   const lower=new Set<string>(),begun:{ws:string[];i:number}[]=[];for(const raw of texts)for(const w of raw.match(/(?<![\p{L}\p{N}])\p{Ll}[\p{L}\p{N}]*/gu)||[])lower.add(w);
   texts.forEach((raw,i)=>{const t=noCode(raw);
    for(const m of t.matchAll(/《([^《》\n]{1,60})》/g))bump(terms,m[1].trim(),i);
    for(const m of t.matchAll(/\(([A-Z][A-Z0-9&]{1,9})\)/g)){const letters=m[1].replace(/[^A-Z]/g,''),before=t.slice(Math.max(0,(m.index as number)-160),m.index).match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu)||[],picked:string[]=[];let k=letters.length-1;
     for(let j=before.length-1;j>=0&&k>=0;j--){const w=before[j];if(w[0].toUpperCase()===letters[k]){picked.unshift(w);k--;}else if(JOIN.has(w.toLowerCase())&&picked.length)picked.unshift(w);else break;}
     if(k<0&&letters.length>=2){const e=acr.get(m[1])||{n:0,in:new Set<number>()};if(!e.means)e.means=picked.join(' ');acr.set(m[1],e);}}
    for(const m of t.matchAll(/(?<![\p{L}\p{N}])([A-Z][A-Z0-9&]{1,9})\s*\(([^()\n]{3,80})\)/gu)){const letters=m[1].replace(/[^A-Z]/g,''),ws=m[2].match(/[\p{L}\p{N}]+/gu)||[];if(letters.length>=2&&initials(ws,letters)){const e=acr.get(m[1])||{n:0,in:new Set<number>()};if(!e.means)e.means=m[2].trim();acr.set(m[1],e);}}
    for(const s of t.split(/(?<=[.!?。！？])\s+|\n+/)){const toks=[...s.matchAll(/[\p{L}\p{N}]+(?:[-'’&][\p{L}\p{N}]+)*/gu)].map(m=>({w:m[0],at:m.index as number,end:(m.index as number)+m[0].length}));
     const cap=(k:number)=>/^\p{Lu}/u.test(toks[k].w)&&!CJK.test(toks[k].w),near=(k:number)=>k>0&&/^[ \t]+$/.test(s.slice(toks[k-1].end,toks[k].at));
     for(const tk of toks){const x=acrOf(tk.w);if(x)bump(acr,x,i);}
     for(let k=0;k<toks.length;){if(!cap(k)){k++;continue;}let run=[k],j=k+1;
      for(;j<toks.length;){if(near(j)&&cap(j)){run.push(j);j++;}else if(near(j)&&JOIN.has(toks[j].w.toLowerCase())&&j+1<toks.length&&near(j+1)&&cap(j+1)){run.push(j,j+1);j+=2;}else break;}
      const starts=k===0;if(starts&&STOP.has(toks[k].w.toLowerCase())){run=run.slice(1);while(run.length&&!cap(run[0]))run=run.slice(1);}
      k=j;if(!run.length)continue;const ws=run.map(r=>toks[r].w);
      if(ws.length===1){if(acrOf(ws[0])||ws[0].length<2||STOP.has(ws[0].toLowerCase())||(starts&&run[0]===0))continue;bump(terms,ws[0],i);}else if(starts&&run[0]===0&&lower.has(ws[0].toLowerCase()))begun.push({ws,i});else bump(terms,ws.join(' '),i);}}});
   // a run that begins a sentence with a word also written small ("Later Postgres …") is the name after it, when that name stands elsewhere
   for(const b of begun){const rest=b.ws.slice(1);if(rest.length===1&&acrOf(rest[0]))continue;bump(terms,terms.has(rest.join(' '))?rest.join(' '):b.ws.join(' '),b.i);}
   const order=<T extends {n:number}>(m:Map<string,T>)=>[...m].filter(([,e])=>e.n>=least).sort((x,y)=>y[1].n-x[1].n||(x[0]<y[0]?-1:1)).slice(0,top);
   return {terms:order(terms).map(([term,e])=>({term,n:e.n,in_texts:e.in.size})),acronyms:order(acr).map(([acronym,e])=>({acronym,n:e.n,in_texts:e.in.size,...(e.means?{means:e.means}:{})})),...(!terms.size&&!acr.size&&texts.some(t=>CJK.test(String(t??'')))?{note:'Nothing found: terms are known by capitals, which Chinese and Japanese do not have (only 《titles》 and Latin names are found there). text.keywords and text.distinctive give the words such texts are about.'}:{})};}},
 // A table as it is written or pasted — markdown pipes, tabs, commas, or columns two spaces apart — read as rows under its first line.
 'text.table':{args:'{text, header?, numbers?, which?}',title:'A table written in a text, read as rows: a markdown table (| a | b | with its |---| line), or one pasted from a spreadsheet or a page — cells parted by tabs, by commas ("quoted, cells" kept whole), or by two or more spaces. The first line names the fields unless {header: false} (then c1, c2, …) or {header: ["name", "price"]} gives them; a name used twice gets a 2. Cells that are plainly numbers ("1,234.5", "-3") come back as numbers unless {numbers: false}; "007" and the like stay text; an empty cell is null. When a text holds several markdown tables, {which: 2} takes the second. For figures someone pasted into a note or a message, made into rows for calc.*',
  run:a=>{const text=typeof a.text==='string'?a.text:fail('text is the text that holds the table: {text: "| name | price |\\n|---|---|\\n| Tea | 3 |"}.');if(text.length>MAX_TEXT)fail('The text is longer than 400,000 letters: give a part of it.');
   const numbers=a.numbers!==false,lines=text.split(/\r?\n/),blocks:string[][]=[];let cur:string[]|null=null;
   for(const l of lines){if(l.includes('|')&&l.trim()){if(!cur){cur=[];blocks.push(cur);}cur.push(l);}else cur=null;}
   let grid:string[][],kind:string;
   if(blocks.length){const which=whole(a.which,1,1,blocks.length,'which');kind='markdown';grid=blocks[which-1].map(l=>l.trim().replace(/^\|/,'').replace(/(?<!\\)\|$/,'').split(/(?<!\\)\|/).map(c=>bare(c.replace(/\\\|/g,'|')))).filter(r=>!(r.length&&r.every(c=>/^:?-+:?$/.test(c))));}
   else{const full=lines.filter(l=>l.trim());if(!full.length)fail('No table found: give the text that holds it — lines of cells parted by |, tabs, commas, or two or more spaces.');
    if(full.filter(l=>l.includes('\t')).length*2>=full.length){kind='tabs';grid=full.map(l=>l.split('\t').map(c=>c.trim()));}
    else if(full[0].includes(',')){kind='commas';grid=full.map(l=>csvLine(l).map(c=>c.trim()));}
    else{kind='spaces';grid=full.map(l=>l.trim().split(/\s{2,}/));}}
   if(!grid.length||Math.max(...grid.map(r=>r.length))<2)fail('No table found: give the text that holds it — lines of cells parted by |, tabs, commas, or two or more spaces.');
   let names:string[];const width=Math.max(...grid.map(r=>r.length));
   if(Array.isArray(a.header)){if(!a.header.length||a.header.some(h=>typeof h!=='string'||!h))fail('header is the list of the field names: ["name", "price"] — or false when the first line is already a row.');names=(a.header as string[]).slice();}
   else if(a.header===false)names=[];else names=(grid.shift() as string[]).slice();
   const seen=new Set<string>(),fieldsOut:string[]=[];for(let i=0;i<Math.max(width,names.length);i++){let n=(names[i]||'').trim()||'c'+(i+1);if(seen.has(n)){let k=2;while(seen.has(n+' '+k))k++;n=n+' '+k;}seen.add(n);fieldsOut.push(n);}
   if(grid.length>100000)fail('The table has more than 100,000 rows: give a part of it.');
   return {rows:grid.map(r=>Object.fromEntries(fieldsOut.map((f,i)=>[f,cell(r[i]??'',numbers)]))),fields:fieldsOut,kind,...(blocks.length>1?{tables:blocks.length}:{})};}},
 // Tags counted: a list field (or "a, b; c", or "#a #b") taken apart, capitals and a leading # aside, each tag once a row.
 'calc.tags':{args:'{rows, field, together?, top?}',title:'The tags of rows counted: {field} holds each row\'s tags — a list, or text with commas or semicolons between them, or "#a #b" — and comes back each tag with how many rows carry it and their share of all rows (0 to 1), the commonest first; capitals and a leading # aside, a tag counted once a row. Says how many rows have no tag. With {together: true}, also the pairs of tags that stand on the same row, with how many rows and how far the two go together (rows with both ÷ rows with either, 0 to 1). {top}: how many tags and pairs are given (50). For a tag cloud, a filter list, tags that should be one — calc.flatten gives a row for each tag instead',
  run:a=>{const rows=rowsOf(a),f=field(a,'field'),top=whole(a.top,50,1,1000,'top'),n=new Map<string,number>(),pairs=new Map<string,number>();let untagged=0;
   for(const r of rows){const v=r[f];let items=listOf(v);if(typeof v==='string'&&items.length===1&&/^\s*#\S+(\s+#\S+)+\s*$/.test(v))items=v.trim().split(/\s+/);
    const tags=[...new Set(items.map(x=>x.replace(/^#/,'').trim().toLowerCase()).filter(x=>x))];if(!tags.length){untagged++;continue;}for(const t of tags)n.set(t,(n.get(t)||0)+1);
    if(a.together===true&&tags.length<=50){tags.sort();for(let i=0;i<tags.length;i++)for(let j=i+1;j<tags.length;j++){const k=tags[i]+'\u001f'+tags[j];pairs.set(k,(pairs.get(k)||0)+1);}}}
   const tags=[...n].map(([tag,c])=>({tag,n:c,share:rows.length?round(c/rows.length,4):0})).sort((x,y)=>y.n-x.n||(x.tag<y.tag?-1:1));
   return {tags:tags.slice(0,top),kinds:tags.length,rows:rows.length,untagged,...(a.together===true?{together:[...pairs].map(([k,c])=>{const [x,y]=k.split('\u001f');return {tags:[x,y],n:c,together:round(c/((n.get(x) as number)+(n.get(y) as number)-c),4)};}).sort((x,y)=>y.n-x.n||y.together-x.together||(x.tags.join()<y.tags.join()?-1:1)).slice(0,top)}:{})};}},
 // Streaks: the days (or weeks, Monday to Sunday) that have an entry, and the longest and the latest unbroken run of them.
 'calc.streak':{args:'{rows, date, by?, every?, today?}',title:'How many days in a row: rows that each carry a {date} (a run, a lesson, a log entry) give the longest unbroken run of days with an entry (with the day it began and ended) and the current one — the run that reaches {today} or the day before, so a streak is not lost until a whole day is missed; 0 once it is broken. When {today} is left out, the run that ends at the last entry. {every: "week"} counts weeks (Monday to Sunday) with at least one entry instead. With {by} (a person, a habit) the same for each, the longest current streak first. Several entries on one day count once',
  run:a=>{const rows=rowsOf(a),df=field(a,'date'),by=a.by===undefined?[]:fields(a,'by'),every=String(a.every||'day'),today=a.today===undefined?null:dayI(a.today)??fail('today is a day as YYYY-MM-DD: {today: "2026-12-23"}.');if(!['day','week'].includes(every))fail('every is "day" or "week".');
   const unit=(d:number)=>every==='week'?Math.floor((d+3)/7):d,label=(u:number)=>isoDay(every==='week'?u*7-3:u),groups=new Map<string,{key:Row;units:Set<number>;entries:number}>();let left=0;
   for(const r of rows){const d=dayI(r[df]);if(d===null){left++;continue;}const k=by.map(f=>String(r[f]??'')).join('\u001f');let g=groups.get(k);if(!g){g={key:Object.fromEntries(by.map(f=>[f,r[f]??null])),units:new Set(),entries:0};groups.set(k,g);}g.units.add(unit(d));g.entries++;}
   const out=[...groups.values()].map(g=>{const us=[...g.units].sort((x,y)=>x-y);let best=0,bestFrom=0,bestTo=0,from=us[0],len=0;
    us.forEach((u,i)=>{if(i&&u===us[i-1]+1)len++;else{from=u;len=1;}if(len>best){best=len;bestFrom=from;bestTo=u;}});
    const past=today===null?us:us.filter(u=>u<=unit(today));let cur=0;if(past.length&&(today===null||past[past.length-1]>=unit(today)-1)){cur=1;for(let i=past.length-1;i>0&&past[i]===past[i-1]+1;i--)cur++;}
    return {...g.key,entries:g.entries,[every==='week'?'weeks':'days']:us.length,longest:best,longest_from:label(bestFrom),longest_to:label(bestTo),current:cur,last:label(us[us.length-1])};});
   if(!by.length)return {...(out[0]||{entries:0,[every==='week'?'weeks':'days']:0,longest:0,current:0}),...(left?{left_out:left}:{})};
   return {rows:out.sort((x,y)=>(y.current as number)-(x.current as number)||(y.longest as number)-(x.longest as number)),...(left?{left_out:left}:{})};}},
 // Dates set against today: days to go (below zero when overdue) and a word for when — the week running Monday to Sunday.
 'calc.due':{args:'{rows, due, today, done?}',title:'What is due when: each row has the day it is due ({due}); against {today} (given, as YYYY-MM-DD — no clock is read) each gets due_in (days to go; below zero when it is late), overdue_by, and when — "overdue", "today", "tomorrow", "this week" (up to Sunday), "next week", "later", or "no date". With {done} (a field that is true, or holds anything, once a thing is finished) finished rows are "done" and never overdue. Comes back the rows as given with those fields, how many of each (counts), and the longest anything is overdue. For a task list, renewals, follow-ups; biz.aging does the same for money owed, in bands',
  run:a=>{const rows=rowsOf(a),df=field(a,'due'),today=dayI(a.today)??fail('today is the day it is asked on, as YYYY-MM-DD: {today: "2026-12-23"} — no clock is read here.'),doneF=typeof a.done==='string'&&a.done?a.done:null,sunday=mondayOf(today)+6,counts:Record<string,number>={};let worst=0;
   const out=rows.map(r=>{const d=dayI(r[df]),fin=doneF!==null&&yes(r[doneF]);const when=fin?'done':d===null?'no date':d<today?'overdue':d===today?'today':d===today+1?'tomorrow':d<=sunday?'this week':d<=sunday+7?'next week':'later';
    counts[when]=(counts[when]||0)+1;if(when==='overdue')worst=Math.max(worst,today-(d as number));return {...r,due_in:d===null?null:d-today,overdue_by:when==='overdue'?today-(d as number):0,when};});
   return {rows:out,counts,today:isoDay(today),...(worst?{longest_overdue:worst}:{})};}},
 // When to review next (SM-2): grade 0-5; under 3 begin again tomorrow; else 1 day, 6 days, then gap × ease; ease += 0.1 − (5−q)(0.08 + (5−q)·0.02), at least 1.3.
 'calc.spaced':{args:'{grade, reps?, interval?, ease?, today?, rows?}',title:'When to look at a thing again so that it is remembered (spaced repetition, the SM-2 rule): {grade} says how the recall went, 0 to 5 (5 at once, 4 after a thought, 3 with effort, under 3 not recalled); {reps}, {interval} (days) and {ease} are what the last call gave back (left out for a card never seen: 0, 0, 2.5). Not recalled: it begins again and comes back tomorrow, ease unchanged. Recalled: the gap is 1 day, then 6, then the last gap × ease; and ease moves by 0.1 − (5 − grade) × (0.08 + (5 − grade) × 0.02), never under 1.3. Comes back reps, interval, ease — to keep for the next call — and with {today} the day it is due. With {rows}, grade, reps, interval and ease name fields (reps, interval, ease unless said) and each row gets its new state. For flashcards, notes to revisit, a reading list that comes round',
  run:a=>{const today=a.today===undefined?null:dayI(a.today)??fail('today is a day as YYYY-MM-DD: {today: "2026-12-23"}.');
   const step=(g:unknown,rp:unknown,iv:unknown,es:unknown):Row|null=>{const q=numOf(g),reps=has(rp)?numOf(rp):0,gap=has(iv)?numOf(iv):0,ease=has(es)?numOf(es):2.5;
    if(q===null||!Number.isInteger(q)||q<0||q>5||reps===null||!Number.isInteger(reps)||reps<0||gap===null||gap<0||ease===null||ease<1.3||ease>5)return null;const s=sm2(q,reps,gap,ease);return {...s,again:q<3,...(today!==null?{due:isoDay(today+s.interval)}:{})};};
   if(a.rows!==undefined){const rows=rowsOf(a),gf=field(a,'grade'),rf=typeof a.reps==='string'?a.reps:'reps',vf=typeof a.interval==='string'?a.interval:'interval',ef=typeof a.ease==='string'?a.ease:'ease';let left=0,again=0;
    const out=rows.map(r=>{const s=step(r[gf],r[rf],r[vf],r[ef]);if(!s){left++;return r;}if(s.again)again++;return {...r,[rf]:s.reps,[vf]:s.interval,[ef]:s.ease,...(s.due?{due:s.due}:{})};});return {rows:out,reviewed:rows.length-left,again,...(left?{left_out:left}:{})};}
   return step(a.grade,a.reps,a.interval,a.ease)??fail('grade is how the recall went, a whole number from 0 to 5; reps (0 or more), interval (days, 0 or more) and ease (1.3 to 5) are what the last call gave back — leave them out for a card never seen.');}},
 // A calendar day by day: what falls on each day, and inside the working hours the stretches nothing covers (busy spans joined first).
 'calc.agenda':{args:'{rows, start, end?, title?, from?, to?, hours?, least?}',title:'What each day holds and where it is free: rows that each run from a {start} to an {end} ("2026-03-02T10:00", or a day alone for the whole day; with no end, an hour) laid out day by day — the day\'s entries in order with their hours (and their {title} field when named), the minutes taken inside the working hours ({hours: ["09:00", "17:00"]} unless said), and the free stretches of at least {least} minutes (30) between them. Entries that overlap are named (clashes: their row numbers). From the first day to the last an entry touches, or {from} to {to} — a year at most, 5,000 rows. Times are taken as written, no time zone converted. For finding a slot, a day\'s plan, double bookings — calc.intervals joins spans without the days',
  run:a=>{const rows=rowsOf(a);if(rows.length>5000)fail('That is '+rows.length+' rows; at most 5,000 at a time — give the rows of the weeks meant.');const sf=field(a,'start'),ef=typeof a.end==='string'&&a.end?a.end:null,tf=typeof a.title==='string'&&a.title?a.title:null,least=whole(a.least,30,1,1440,'least');
   const hours=a.hours===undefined?['09:00','17:00']:a.hours,o0=Array.isArray(hours)?clockOf(hours[0]):null,s0=Array.isArray(hours)?clockOf(hours[1]):null;if(o0===null||s0===null||s0<=o0)fail('hours is when the working day begins and ends: ["09:00", "17:00"].');const open=o0 as number,shut=s0 as number;
   const evs:{n:number;s:number;e:number;title?:unknown}[]=[];let left=0;
   rows.forEach((r,i)=>{const s=minuteOf(r[sf]),e=ef?minuteOf(r[ef]):null;if(!s){left++;return;}const end=e?(e.day?e.at+1440:e.at):s.day?s.at+1440:s.at+60;if(end<=s.at){left++;return;}evs.push({n:i+1,s:s.at,e:end,...(tf?{title:r[tf]??null}:{})});});
   evs.sort((x,y)=>x.s-y.s||x.n-y.n);const fromD=a.from===undefined?null:dayI(a.from)??fail('from is a day as YYYY-MM-DD.'),toD=a.to===undefined?null:dayI(a.to)??fail('to is a day as YYYY-MM-DD.');
   if(!evs.length&&(fromD===null||toD===null))return {days:[],clashes:[],...(left?{left_out:left}:{})};
   const d0=fromD??Math.floor(Math.min(...evs.map(e=>e.s))/1440),d1=toD??Math.floor((Math.max(...evs.map(e=>e.e))-1)/1440);if(d1<d0)fail('to comes before from.');if(d1-d0>=366)fail('More than 366 days: give from and to closer together.');
   const clashes:Row[]=[];let clashing=0;for(let i=0;i<evs.length;i++)for(let j=i+1;j<evs.length&&evs[j].s<evs[i].e;j++){clashing++;if(clashes.length<200)clashes.push({rows:[evs[i].n,evs[j].n].sort((x,y)=>x-y),day:isoDay(Math.floor(evs[j].s/1440))});}
   const days:Row[]=[];for(let d=d0;d<=d1;d++){const ds=d*1440,on=evs.filter(e=>e.s<ds+1440&&e.e>ds),free:Row[]=[];let busy=0,at=open;
    for(const e of on){const s=Math.max(e.s-ds,open),t=Math.min(e.e-ds,shut);if(t<=s)continue;if(s>at){if(s-at>=least)free.push({from:hm(at),to:hm(s),minutes:s-at});busy+=t-s;at=t;}else if(t>at){busy+=t-at;at=t;}}
    if(shut-at>=least)free.push({from:hm(at),to:hm(shut),minutes:shut-at});
    days.push({day:isoDay(d),weekday:DAYS[weekdayOf(d)],entries:on.map(e=>({row:e.n,...(tf?{title:e.title}:{}),...(e.s<=ds&&e.e>=ds+1440?{all_day:true}:{from:hm(Math.max(e.s-ds,0)),to:hm(Math.min(e.e-ds,1440))})})),busy_minutes:busy,free_minutes:free.reduce((s,f)=>s+(f.minutes as number),0),free});}
   return {days,clashes,...(clashing>clashes.length?{clashes_in_all:clashing}:{}),hours:[hm(open),hm(shut)],...(left?{left_out:left}:{})};}},
 // A date that comes round: every n days, weeks (on given weekdays), months (on a day, the last day, or the 2nd Tuesday), years.
 'date.repeat':{args:'{from, every, on?, times?, until?, after?}',title:'The dates of something that comes round: beginning {from}, {every: "week"} ("day", "month", "year", or "2 weeks", "3 months") — with {on} saying which days: for weeks the weekdays ({on: ["Mon", "Thu"]}), for months a day of the month ({on: 15}; 31 falls on the last day of a shorter month), {on: "last"} (the last day), or a weekday by its place ("2nd Tue", "last Fri"). Without {on}, the same weekday or day of the month as {from}. Gives the next {times} dates (10 unless said, 1,000 at most), none before {from}, none past {until}, and with {after: "2026-12-23"} only those later than that day — "the next three from today". For rent days, standing meetings, review rounds, reports; date.range gives every date a step apart between two days',
  run:a=>{const from=dayI(a.from)??fail('from is the day it begins, as YYYY-MM-DD: {from: "2026-01-05", every: "week"}.'),ev=/^\s*(\d+)?\s*(day|week|month|year)s?\s*$/i.exec(String(a.every??''))??fail('every is how often: "day", "week", "month", "year", or with a number: "2 weeks", "3 months".');
   const n=ev[1]?Number(ev[1]):1,per=ev[2].toLowerCase();if(n<1||n>1000)fail('every takes a number from 1 to 1,000: "2 weeks".');const count=whole(a.times,10,1,1000,'times'),until=a.until===undefined?null:dayI(a.until)??fail('until is a day as YYYY-MM-DD.'),after=a.after===undefined?null:dayI(a.after)??fail('after is a day as YYYY-MM-DD.');
   const low=after===null?from:Math.max(from,after+1),ons=a.on===undefined||a.on===null?[]:Array.isArray(a.on)?a.on as unknown[]:[a.on],[fy,fm,fd]=ymd(from);
   const wd=(v:unknown):number=>WD[String(v).trim().slice(0,3).toLowerCase()]??fail('on names weekdays for weeks: ["Mon", "Thu"]; for months a day (15), "last", or a weekday by its place ("2nd Tue", "last Fri").');
   if(ons.length&&(per==='day'||per==='year'))fail('on goes with every: "week" (weekdays) or "month" (a day of the month, "last", "2nd Tue").');
   const weekdays=per==='week'?(ons.length?[...new Set(ons.map(wd))].sort((x,y)=>x-y):[weekdayOf(from)]):[];
   const inMonth=per==='month'?(ons.length?ons:[fd]).map(o=>{if(typeof o==='number'||/^\d+$/.test(String(o))){const d=Number(o);if(!Number.isInteger(d)||d<1||d>31)fail('A day of the month is 1 to 31.');return (y:number,m:number)=>dayAt(y,m,Math.min(d,monthDays(y,m)));}
    const s=String(o).trim().toLowerCase();if(s==='last')return (y:number,m:number)=>dayAt(y,m,monthDays(y,m));const p=/^(\S+)\s+(\S+)$/.exec(s),nth=p?NTH[p[1]]:undefined;if(!p||nth===undefined)return fail('on names weekdays for weeks: ["Mon", "Thu"]; for months a day (15), "last", or a weekday by its place ("2nd Tue", "last Fri").');const w=wd(p[2]);
    return (y:number,m:number):number|null=>{if(nth<0){const l=dayAt(y,m,monthDays(y,m));return l-((weekdayOf(l)-w+7)%7);}const f=dayAt(y,m,1),d=f+((w-weekdayOf(f)+7)%7)+(nth-1)*7;return d<=dayAt(y,m,monthDays(y,m))?d:null;};}):[];
   const gen=(k:number):number[]=>per==='day'?[from+k*n]:per==='week'?weekdays.map(w=>mondayOf(from)+k*n*7+w):per==='month'?(()=>{const t=fy*12+fm+k*n,y=Math.floor(t/12),m=t%12;return inMonth.map(f=>f(y,m)).filter((d):d is number=>d!==null).sort((x,y2)=>x-y2);})():[dayAt(fy+k*n,fm,Math.min(fd,monthDays(fy+k*n,fm)))];
   const span=per==='day'?n:per==='week'?7*n:per==='month'?31*n:366*n,dates:number[]=[];let more=false;
   outer:for(let k=Math.max(0,Math.floor((low-from)/span)-1),tries=0;tries<20000;k++,tries++){const ds=gen(k);if(until!==null&&ds.length&&ds[0]>until)break;for(const d of ds){if(d<low||(until!==null&&d>until))continue;if(dates.length>=count){more=true;break outer;}dates.push(d);}}
   return {dates:[...new Set(dates)].map(isoDay),n:dates.length,every:(n>1?n+' ':'')+per+(n>1?'s':''),...(more?{more:true}:{})};}},
 // The order work can be done in (a topological order): a row's step is one more than the latest step it waits for; with lengths, the longest chain.
 'graph.order':{args:'{rows, id, after, length?, done?}',title:'The order things can be done in, when some must wait for others: each row has its {id} and names in {after} what must come first (one id, a list, or ids with commas). Comes back the rows in an order that keeps every wait, each with its step (1: waits for nothing; otherwise one more than the latest step it waits for — what shares a step can go side by side). With {length} (a field: days, hours) each row gets when it can begin and end at the earliest and its slack, the whole takes total, and the rows with no slack are the longest chain — what must not slip (the critical path). With {done} (a field that is true once finished) it says what is ready to begin now and what each open row still waits for. Rows that wait on each other in a circle, and what is waited for but is no row, are named, not guessed',
  run:a=>{const rows=rowsOf(a),idf=field(a,'id'),af=field(a,'after'),lf=typeof a.length==='string'&&a.length?a.length:null,dnf=typeof a.done==='string'&&a.done?a.done:null;
   const byId=new Map<string,Row>();for(const r of rows)if(has(r[idf])&&!byId.has(String(r[idf])))byId.set(String(r[idf]),r);const deps=new Map<string,string[]>(),next=new Map<string,string[]>(),unknown=new Set<string>();
   for(const [id,r] of byId){const ds=[...new Set(listOf(r[af]))].filter(d=>{if(d===id)return false;if(!byId.has(d)){unknown.add(d);return false;}return true;});deps.set(id,ds);for(const d of ds){if(!next.has(d))next.set(d,[]);(next.get(d) as string[]).push(id);}}
   const left=new Map<string,number>([...deps].map(([id,ds])=>[id,ds.length])),queue=[...byId.keys()].filter(id=>!left.get(id)),order:string[]=[],step=new Map<string,number>(),begin=new Map<string,number>(),end=new Map<string,number>();
   const len=(id:string)=>lf?Math.max(0,numOf((byId.get(id) as Row)[lf])??0):0;
   for(let q=0;q<queue.length;q++){const id=queue[q],ds=deps.get(id) as string[];order.push(id);step.set(id,1+Math.max(0,...ds.map(d=>step.get(d) as number)));const b=Math.max(0,...ds.map(d=>end.get(d) as number));begin.set(id,b);end.set(id,b+len(id));
    for(const k of next.get(id)||[]){left.set(k,(left.get(k) as number)-1);if(!left.get(k))queue.push(k);}}
   const total=Math.max(0,...order.map(id=>end.get(id) as number)),late=new Map<string,number>();for(let i=order.length-1;i>=0;i--){const id=order[i];late.set(id,Math.min(total,...(next.get(id)||[]).filter(k=>late.has(k)).map(k=>(late.get(k) as number)-len(k))));}
   const isDone=(id:string)=>dnf!==null&&yes((byId.get(id) as Row)[dnf]),ready:string[]=[];
   const out=order.map(id=>{const r=byId.get(id) as Row,o:Row={...r,step:step.get(id)};if(lf){const slack=round((late.get(id) as number)-(end.get(id) as number));o.begins=round(begin.get(id) as number);o.ends=round(end.get(id) as number);o.slack=slack;}
    if(dnf){const waits=(deps.get(id) as string[]).filter(d=>!isDone(d));o.state=isDone(id)?'done':waits.length?'waiting':'ready';if(o.state==='waiting')o.waits_for=waits;if(o.state==='ready')ready.push(id);}return o;});
   const circle=[...byId.keys()].filter(id=>!step.has(id));
   return {rows:out,steps:Math.max(0,...out.map(o=>o.step as number)),...(lf?{total:round(total),longest_chain:out.filter(o=>o.slack===0&&(o.ends as number)>(o.begins as number)).map(o=>String(o[idf]))}:{}),...(dnf?{ready}:{}),...(circle.length?{in_a_circle:circle.slice(0,200)}:{}),...(unknown.size?{not_among_the_rows:[...unknown].slice(0,200)}:{})};}},
};
