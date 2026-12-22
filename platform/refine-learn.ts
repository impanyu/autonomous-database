// The refinery's tools that learn from rows (see refine.ts): a rule learned from rows whose answer is known and used on
// rows whose answer is not; many numbers brought down to two or three; what is bought together; a series taken apart
// into its trend, its season and the rest; the language of a text. Each works on rows the caller holds, reaches no
// layer and asks no model: what comes back is worked out, the same every time, and says how far it can be trusted.
import {type Tool,type Row,fail,rowsOf,field,fields,numOf,dayOf,round} from './refine';
const has=(v:unknown)=>v!==null&&v!==undefined&&v!=='';
const nameOf=(a:Row,key:string,otherwise:string):string=>a[key]===undefined?otherwise:typeof a[key]==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(a[key] as string)?a[key] as string:fail(key+' is the name the new field takes: lowercase letters, digits, underscores.');
const median=(v:number[]):number=>{const s=[...v].sort((x,y)=>x-y);return s.length?s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2:0;};

// ── Rows as numbers: a number field is one column (what is missing takes the median); a field of kinds is a column for
// each of its most common values (1 where the row has it).
type Col={field:string;value?:string;mid?:number};
function columns(rows:Row[],feats:string[]):{cols:Col[];of:(r:Row)=>number[]}{
 const cols:Col[]=[];
 for(const f of feats){const vals=rows.map(r=>r[f]).filter(has);if(!vals.length)fail('No row has a value in "'+f+'".');
  const nums=vals.map(v=>typeof v==='number'?v:typeof v==='string'&&v.trim()!==''&&!Number.isNaN(Number(v))?Number(v):null);
  if(nums.filter(v=>v!==null).length>=vals.length*.9)cols.push({field:f,mid:median(nums.filter((v):v is number=>v!==null))});
  else{const count=new Map<string,number>();for(const v of vals){const k=String(v);count.set(k,(count.get(k)||0)+1);}
   for(const [value] of [...count].sort((x,y)=>y[1]-x[1]).slice(0,12))cols.push({field:f,value});}}
 if(cols.length>120)fail('These fields make '+cols.length+' columns: give fewer fields, or fields with fewer kinds.');
 return {cols,of:r=>cols.map(c=>c.value!==undefined?(String(r[c.field]??'')===c.value?1:0):(numOf(r[c.field])??(typeof r[c.field]==='string'&&r[c.field]!==''&&!Number.isNaN(Number(r[c.field]))?Number(r[c.field]):c.mid as number)))};
}
// ── A tree of questions (CART): at each step the one question — is this number at most that? — that best splits the
// rows into groups alike in their answer.
type Node={leaf:true;says:number|string;sure:number;n:number}|{leaf:false;col:number;at:number;low:Node;high:Node};
function grow(X:number[][],y:(number|string)[],idx:number[],numeric:boolean,depth:number,least:number,gain:number[]):Node{
 const leafOf=():Node=>{if(numeric){const m=idx.reduce((s,i)=>s+(y[i] as number),0)/idx.length;return {leaf:true,says:m,sure:1,n:idx.length};}
  const c=new Map<string,number>();for(const i of idx)c.set(y[i] as string,(c.get(y[i] as string)||0)+1);const top=[...c].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];return {leaf:true,says:top[0],sure:top[1]/idx.length,n:idx.length};};
 const impurity=(ids:number[]):number=>{if(!ids.length)return 0;if(numeric){let s=0,ss=0;for(const i of ids){const v=y[i] as number;s+=v;ss+=v*v;}return ss-s*s/ids.length;}
  const c=new Map<string,number>();for(const i of ids)c.set(y[i] as string,(c.get(y[i] as string)||0)+1);let g=1;for(const n of c.values())g-=(n/ids.length)**2;return g*ids.length;};
 const here=impurity(idx);if(depth<=0||idx.length<least*2||here<1e-12)return leafOf();
 let best:{col:number;at:number;score:number}|null=null;const d=X[0].length;
 for(let col=0;col<d;col++){const vals=[...new Set(idx.map(i=>X[i][col]))].sort((a,b)=>a-b);if(vals.length<2)continue;
  const cuts:number[]=[];const step=Math.max(1,Math.floor((vals.length-1)/32));for(let k=0;k<vals.length-1;k+=step)cuts.push((vals[k]+vals[k+1])/2);
  for(const at of cuts){const lo:number[]=[],hi:number[]=[];for(const i of idx)(X[i][col]<=at?lo:hi).push(i);if(lo.length<least||hi.length<least)continue;
   const score=here-impurity(lo)-impurity(hi);if(score>1e-12&&(!best||score>best.score))best={col,at,score};}}
 if(!best)return leafOf();gain[best.col]+=best.score;const lo:number[]=[],hi:number[]=[];for(const i of idx)(X[i][best.col]<=best.at?lo:hi).push(i);
 return {leaf:false,col:best.col,at:best.at,low:grow(X,y,lo,numeric,depth-1,least,gain),high:grow(X,y,hi,numeric,depth-1,least,gain)};
}
const ask=(n:Node,x:number[]):{says:number|string;sure:number}=>{while(!n.leaf)n=x[n.col]<=n.at?n.low:n.high;return n;};
// ── The nearest rows vote (k nearest neighbours), every column first put on a common scale.
function neighbours(X:number[][],y:(number|string)[],numeric:boolean){
 const d=X[0].length,mean=Array(d).fill(0),sd=Array(d).fill(0);for(const r of X)r.forEach((v,j)=>{mean[j]+=v/X.length;});for(const r of X)r.forEach((v,j)=>{sd[j]+=(v-mean[j])**2/X.length;});
 const sc=(r:number[])=>r.map((v,j)=>sd[j]>0?(v-mean[j])/Math.sqrt(sd[j]):0);const S=X.map(sc),k=Math.max(1,Math.min(15,Math.round(Math.sqrt(X.length)/2)|1));
 return (x:number[]):{says:number|string;sure:number}=>{const q=sc(x);const near=S.map((r,i)=>[r.reduce((s,v,j)=>s+(v-q[j])**2,0),i] as [number,number]).sort((a,b)=>a[0]-b[0]).slice(0,k);
  if(numeric)return {says:near.reduce((s,[,i])=>s+(y[i] as number),0)/near.length,sure:1};
  const c=new Map<string,number>();for(const [,i] of near)c.set(y[i] as string,(c.get(y[i] as string)||0)+1);const top=[...c].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];return {says:top[0],sure:top[1]/near.length};};
}
const describeTree=(n:Node,cols:Col[],depth=0,out:string[]=[]):string[]=>{if(out.length>=40)return out;const pad='  '.repeat(depth);
 if(n.leaf){out.push(pad+'→ '+(typeof n.says==='number'?round(n.says,4):n.says)+' ('+n.n+' rows)');return out;}
 const c=cols[n.col];out.push(pad+(c.value!==undefined?c.field+' is not "'+c.value+'"':c.field+' ≤ '+round(n.at,4))+':');describeTree(n.low,cols,depth+1,out);
 out.push(pad+(c.value!==undefined?c.field+' is "'+c.value+'"':c.field+' > '+round(n.at,4))+':');describeTree(n.high,cols,depth+1,out);return out;};

// ── Languages told by their writing, and those in Latin letters by their commonest words.
const SCRIPTS:[string,RegExp][]=[['ja',/[\u3040-\u30ff]/g],['ko',/[\uac00-\ud7af]/g],['zh',/[\u4e00-\u9fff]/g],['ru',/[\u0400-\u04ff]/g],['ar',/[\u0600-\u06ff]/g],['hi',/[\u0900-\u097f]/g],['el',/[\u0370-\u03ff]/g],['he',/[\u0590-\u05ff]/g],['th',/[\u0e00-\u0e7f]/g]];
const WORDS:Record<string,string>={
 en:'the and of to in is that it for was on with as are this be at by have from or not but had his they you which one were her all she there would their we him been has when who will more if out so said what up its about into than them can only other new some could time these two may then do first any my now such like our over man me even most made after also did many before must through back years where much your way well down should because each just those people how too little state good very make world still own see men work long get here between both life being under never day same another know while last might us great old year off come since against go came right used take three',
 es:'de la que el en y a los del se las por un para con no una su al lo como más pero sus le ya o este sí porque esta entre cuando muy sin sobre también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mí antes algunos qué unos yo otro otras otra él tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros',
 fr:'de la le et les des en un du une que est pour qui dans a par plus pas au sur ne se ce il sont la les mais avec son ou comme cette ses aux être fait ont elle nous tout on même leur sans peut ces deux bien où entre aussi était encore très après autres avoir depuis je y sous dont ils vous été leurs si ans cet tous faire',
 de:'der die und in den von zu das mit sich des auf für ist im dem nicht ein eine als auch es an werden aus er hat dass sie nach wird bei einer um am sind noch wie einem über einen so zum war haben nur oder aber vor zur bis mehr durch man sein wurde sei kann wenn ich doch schon wir was diese',
 pt:'de a o que e do da em um para é com não uma os no se na por mais as dos como mas foi ao ele das tem à seu sua ou ser quando muito há nos já está eu também só pelo pela até isso ela entre era depois sem mesmo aos ter seus quem nas me esse eles estão você tinha foram essa num nem suas meu às minha têm numa pelos elas',
 it:'di e il la che in un a per è una del non sono con si le da i della dei al come più ha lo ma nel anche alla gli su o se ci questo essere dal delle tra sua suo ai nella hanno fra cui dalla era degli tutti fu loro stato due molto così quando solo alle',
 nl:'de van het een en in is dat op te zijn met voor niet aan er om ook als dan maar bij of uit nog naar door over ze zich heeft hij was worden wordt kan deze dit tot die we geen meer hebben wel zo werd',
 sv:'och i att det som en på är av för med till den har de inte om ett han men var jag sig från vi så kan när år säger hon under också efter eller nu sin där vid mot ska skulle kommer ut får finns vara hade alla andra mycket än här',
 pl:'w i na z do nie się że jest to o po jak a przez za od co dla ale tak ze był czy jego ich są tym już być może który oraz lub tego ma pod przy także jej przed tylko',
 tr:'ve bir bu da de için ile olarak çok daha gibi en ne var kadar sonra olan ama ya o ise ki mi değil her bunu ben biz siz onlar şu göre ancak veya hem diğer yeni büyük',
 id:'yang dan di itu dengan untuk tidak ini dari dalam akan pada juga saya ke karena tersebut bisa ada mereka lebih kata tahun sudah atau saat oleh menjadi orang ia telah adalah seperti',
 vi:'và của là có trong được cho không người một những các đã với này để cũng khi về như từ ra tại đó nhiều đến lại sẽ còn nhưng hay vào năm phải làm trên'};
const WORDSETS=Object.fromEntries(Object.entries(WORDS).map(([k,v])=>[k,new Set(v.split(' '))]));
export function languageOf(text:string):{language:string|null;sure:number}{
 const t=String(text||'');const letters=(t.match(/\p{L}/gu)||[]).length;if(letters<2)return {language:null,sure:0};
 for(const [code,re] of SCRIPTS){const n=(t.match(re)||[]).length;if(code==='zh'){if(n/letters>.3)return {language:'zh',sure:round(Math.min(1,n/letters+.2),3)};}else if(n/letters>(code==='ja'?.1:.3))return {language:code,sure:round(Math.min(1,n/letters+.3),3)};}
 const words=t.toLowerCase().match(/\p{L}+/gu)||[];if(!words.length)return {language:null,sure:0};
 const score=Object.entries(WORDSETS).map(([k,set])=>[k,words.filter(w=>set.has(w)).length] as [string,number]).sort((a,b)=>b[1]-a[1]);
 if(!score[0][1])return {language:null,sure:0};const [best,second]=score;const share=best[1]/words.length,lead=(best[1]-second[1])/best[1];
 return share<.08||(words.length<4&&lead<.5)?{language:null,sure:0}:{language:best[0],sure:round(Math.min(1,.4*Math.min(1,share*3)+.6*lead),3)};
}

export const LEARN:Record<string,Tool>={
 'calc.learn':{args:'{rows, target, features, method?, as?}',title:'A rule learned from the rows whose {target} is known, and used on the rows where it is empty. {features} are the fields to go by (numbers, or kinds). The target may be a kind (the rule sorts) or a number (it estimates). method "tree" (a tree of questions, the default: it can be read, and says which fields matter) or "neighbours" (the most alike rows vote). Comes back with how often the rule is right on rows held out from learning, beside what guessing the commonest answer would score — a rule no better than that has learned nothing',
  run:a=>{const rows=rowsOf(a),tf=field(a,'target'),feats=fields(a,'features'),method=String(a.method||'tree'),as=nameOf(a,'as',tf+'_estimated');if(!['tree','neighbours'].includes(method))fail('method is "tree" or "neighbours".');
   if(feats.includes(tf))fail('The target is not one of the features.');if(rows.length>20000)fail('At most 20,000 rows are learned from at once: take a sample (calc.sample).');
   const known=rows.filter(r=>has(r[tf])),open=rows.filter(r=>!has(r[tf]));if(known.length<20)fail('Only '+known.length+' rows have a '+tf+': a rule needs 20 at least to learn from.');
   const numeric=known.every(r=>typeof r[tf]==='number');const y:(number|string)[]=known.map(r=>numeric?r[tf] as number:String(r[tf]));
   if(!numeric){const kinds=new Set(y);if(kinds.size<2)fail('Every row has the same '+tf+': there is nothing to learn.');if(kinds.size>40)fail(tf+' has '+kinds.size+' kinds: a rule sorts into 40 at most.');}
   const {cols,of}=columns(known,feats),X=known.map(of),least=Math.max(2,Math.round(known.length/100)),depth=6;
   const fit=(ids:number[],gain:number[]):((x:number[])=>{says:number|string;sure:number})=>{const Xs=ids.map(i=>X[i]),ys=ids.map(i=>y[i]);
    if(method==='neighbours')return neighbours(Xs,ys,numeric);const tree=grow(Xs,ys,Xs.map((_,i)=>i),numeric,depth,least,gain);return x=>ask(tree,x);};
   // held out: each fifth of the rows is estimated by a rule learned from the other four fifths
   const folds=5;let right=0,sq=0;const all=known.map((_,i)=>i);
   for(let f=0;f<folds;f++){const rule=fit(all.filter(i=>i%folds!==f),Array(cols.length).fill(0));for(const i of all.filter(i=>i%folds===f)){const p=rule(X[i]).says;if(numeric)sq+=((p as number)-(y[i] as number))**2;else if(p===y[i])right++;}}
   const gain=Array(cols.length).fill(0),rule=fit(all,gain);let check:Row;
   if(numeric){const my=(y as number[]).reduce((s,v)=>s+v,0)/y.length,sst=(y as number[]).reduce((s,v)=>s+(v-my)**2,0);check={typical_miss:round(Math.sqrt(sq/y.length),4),spread_of_target:round(Math.sqrt(sst/y.length),4),explains:sst?round(Math.max(0,1-sq/sst),4):null,means:'On rows held out from learning the rule misses by typical_miss; always answering the mean would miss by spread_of_target. explains is the share of the ups and downs accounted for (0: nothing learned).'};}
   else{const c=new Map<string,number>();for(const v of y as string[])c.set(v,(c.get(v)||0)+1);const base=Math.max(...c.values())/y.length;check={right:round(right/y.length,4),by_guessing:round(base,4),means:'On rows held out from learning the rule is right this often; always answering the commonest kind would be right by_guessing of the time.'};}
   const total=gain.reduce((s,v)=>s+v,0),by=new Map<string,number>();cols.forEach((c,j)=>by.set(c.field,(by.get(c.field)||0)+gain[j]));
   const matters=method==='tree'&&total>0?[...by].map(([f,g])=>({field:f,share:round(g/total,4)})).sort((p,q)=>q.share-p.share):undefined;
   const out=open.map(r=>{const p=rule(of(r));return {...r,[as]:typeof p.says==='number'?round(p.says,6):p.says,...(numeric?{}:{[as+'_sure']:round(p.sure,3)})};});
   return {learned_from:known.length,method,target_is:numeric?'a number':'a kind',check,...(matters?{matters}:{}),...(method==='tree'?{rule:describeTree(grow(X,y,all,numeric,3,Math.max(least,Math.round(known.length/20)),Array(cols.length).fill(0)),cols)}:{}),estimated:out.length,rows:out,
    note:'An estimate is what a rule says, not a fact: keep it in its own field ('+as+'), never in '+tf+'.'};}},
 'calc.reduce':{args:'{rows, fields, to?, as?}',title:'Many numbers of each row brought down to {to} (2, or 3) that keep as much of the difference between rows as that many can (principal components): each row gets <as>1, <as>2 … to plot, and each new number says how much of the difference it keeps and which fields it is mostly made of. For seeing rows of many measures on one plot',
  run:a=>{const rows=rowsOf(a),fs=fields(a,'fields'),to=a.to===undefined?2:Number(a.to),as=nameOf(a,'as','c');if(![2,3].includes(to))fail('to is 2 or 3.');if(fs.length<to+1)fail('Give more than '+to+' fields: there is nothing to bring down.');
   const use=rows.filter(r=>fs.every(f=>numOf(r[f])!==null));if(use.length<fs.length+2)fail('Only '+use.length+' rows have all of these numbers.');
   const d=fs.length,mean=fs.map(f=>use.reduce((s,r)=>s+(numOf(r[f]) as number),0)/use.length),sd=fs.map((f,j)=>Math.sqrt(use.reduce((s,r)=>s+((numOf(r[f]) as number)-mean[j])**2,0)/use.length));
   const flat=fs.filter((_,j)=>!(sd[j]>0));if(flat.length)fail('Every row has the same '+flat.join(', ')+': leave '+(flat.length>1?'them':'it')+' out.');
   const Z=use.map(r=>fs.map((f,j)=>((numOf(r[f]) as number)-mean[j])/sd[j]));let C=Array.from({length:d},(_,i)=>Array.from({length:d},(_2,j)=>Z.reduce((s,z)=>s+z[i]*z[j],0)/use.length));
   const parts:{share:number;w:number[]}[]=[];
   for(let k=0;k<to;k++){let v=Array.from({length:d},(_,i)=>1/Math.sqrt(d)+i*1e-3),val=0;
    for(let it=0;it<500;it++){const w=C.map(row=>row.reduce((s,c,j)=>s+c*v[j],0));const n=Math.hypot(...w);if(!(n>1e-12)){val=0;break;}const nv=w.map(x=>x/n);const moved=Math.hypot(...nv.map((x,i)=>x-v[i]));v=nv;val=n;if(moved<1e-10)break;}
    const big=v.reduce((m,x,i)=>Math.abs(x)>Math.abs(v[m])?i:m,0);if(v[big]<0)v=v.map(x=>-x);                 // the same way round every time
    parts.push({share:val/d,w:v});C=C.map((row,i)=>row.map((c,j)=>c-val*v[i]*v[j]));}
   return {n:use.length,left_out:rows.length-use.length,parts:parts.map((p,k)=>({field:as+(k+1),keeps:round(p.share,4),made_of:fs.map((f,j)=>({field:f,weight:round(p.w[j],4)})).sort((x,y)=>Math.abs(y.weight)-Math.abs(x.weight)).slice(0,6)})),
    keeps:round(parts.reduce((s,p)=>s+p.share,0),4),rows:use.map((r,i)=>({...r,...Object.fromEntries(parts.map((p,k)=>[as+(k+1),round(Z[i].reduce((s,z,j)=>s+z*p.w[j],0),5)]))}))};}},
 'calc.rules':{args:'{rows, group, item, least?, top?}',title:'What goes together: rows say which {item} is in which {group} (a product in a basket, a symptom in a patient, a tag on an article); comes back with the pairs found together more often than chance — "who has A also has B" — each with how many groups hold both, how often B comes with A (confidence), and how many times more often than if they had nothing to do with each other (lift; 1 is chance)',
  run:a=>{const rows=rowsOf(a),gf=field(a,'group'),itf=field(a,'item'),top=a.top===undefined?50:Number(a.top);if(!Number.isInteger(top)||top<1||top>500)fail('top is a whole number from 1 to 500.');
   const groups=new Map<string,Set<string>>();for(const r of rows){if(!has(r[gf])||!has(r[itf]))continue;const g=String(r[gf]);let s=groups.get(g);if(!s)groups.set(g,s=new Set());s.add(String(r[itf]));}
   const n=groups.size;if(n<5)fail('Only '+n+' groups: at least 5 are needed to say what goes together.');const least=a.least===undefined?Math.max(2,Math.ceil(n*.01)):Number(a.least);if(!Number.isInteger(least)||least<1)fail('least is the fewest groups a pair must be found in.');
   const count=new Map<string,number>();for(const s of groups.values())for(const it of s)count.set(it,(count.get(it)||0)+1);
   const common=new Set([...count].filter(([,c])=>c>=least).sort((x,y)=>y[1]-x[1]).slice(0,300).map(([k])=>k));const pair=new Map<string,number>();
   for(const s of groups.values()){const its=[...s].filter(x=>common.has(x)).sort();if(its.length>60)its.length=60;for(let i=0;i<its.length;i++)for(let j=i+1;j<its.length;j++){const k=its[i]+'\u0000'+its[j];pair.set(k,(pair.get(k)||0)+1);}}
   const out:Row[]=[];for(const [k,c] of pair){if(c<least)continue;const [x,y]=k.split('\u0000');const cx=count.get(x) as number,cy=count.get(y) as number,lift=c*n/(cx*cy);
    for(const [p,q,cp] of [[x,y,cx],[y,x,cy]] as [string,string,number][])out.push({has:p,also:q,together:c,confidence:round(c/cp,4),lift:round(lift,4)});}
   out.sort((p,q)=>(q.lift as number)*Math.log(1+(q.together as number))-(p.lift as number)*Math.log(1+(p.together as number))||(q.confidence as number)-(p.confidence as number));
   return {groups:n,items:count.size,least,total:out.length,rows:out.filter(r=>(r.lift as number)>1).slice(0,top)};}},
 'calc.seasons':{args:'{rows, date, value, period?}',title:'A number counted over time taken apart into three: its trend (where it is heading, the season smoothed away), its season (what each month, quarter or weekday adds or takes, the same every round), and the rest (what neither explains). {period} is how many steps make a round (12 for months, 4 for quarters, 7 for days; told from the dates when left out). Each row gets trend, season and rest; the season comes back by itself too, with how strong it is',
  run:a=>{const df=field(a,'date'),vf=field(a,'value');const pts=rowsOf(a).map(r=>({r,t:dayOf(r[df]),v:numOf(r[vf])})).filter((p):p is {r:Row;t:number;v:number}=>p.t!==null&&p.v!==null).sort((x,y)=>x.t-y.t);
   if(pts.length<8)fail('Only '+pts.length+' rows have a date and a number: too few to take apart.');const gaps=pts.slice(1).map((p,i)=>p.t-pts[i].t),gap=median(gaps);
   const period=a.period===undefined?(gap<=1.5?7:gap<=10?52:gap<=45?12:gap<=120?4:0):Number(a.period);if(!Number.isInteger(period)||period<2||period>366)fail(a.period===undefined?'These dates are about '+Math.round(gap)+' days apart: say how many steps make a round ({period}).':'period is a whole number from 2 to 366.');
   if(pts.length<period*2)fail('Two rounds at least are needed: '+(period*2)+' rows for a period of '+period+', and there are '+pts.length+'.');
   const n=pts.length,v=pts.map(p=>p.v),half=Math.floor(period/2),trend:(number|null)[]=Array(n).fill(null);
   for(let i=half;i<n-half;i++){let s=0;if(period%2){for(let j=i-half;j<=i+half;j++)s+=v[j];trend[i]=s/period;}else{for(let j=i-half;j<=i+half;j++)s+=v[j]*(j===i-half||j===i+half?.5:1);trend[i]=s/period;}}
   const sums=Array(period).fill(0),cnt=Array(period).fill(0);for(let i=0;i<n;i++)if(trend[i]!==null){sums[i%period]+=v[i]-(trend[i] as number);cnt[i%period]++;}
   const raw=sums.map((s,k)=>cnt[k]?s/cnt[k]:0),mid=raw.reduce((s,x)=>s+x,0)/period,season=raw.map(x=>x-mid);
   let vr=0,vsr=0;const rows=pts.map((p,i)=>{const s=season[i%period],t=trend[i],rest=t===null?null:v[i]-t-s;if(rest!==null){vr+=rest*rest;vsr+=(rest+s)**2;}return {...p.r,trend:t===null?null:round(t,6),season:round(s,6),rest:rest===null?null:round(rest,6)};});
   const label=(k:number):string=>{const day=new Date(pts[k].t*86400_000);return period===12?day.toISOString().slice(5,7):period===7?['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][day.getUTCDay()]:period===4?'Q'+(Math.floor(day.getUTCMonth()/3)+1):String(k+1);};
   return {n,period,strength:vsr?round(Math.max(0,1-vr/vsr),4):0,strength_means:'0: no season to speak of; near 1: the season explains nearly all that the trend does not.',
    season:season.map((s,k)=>({step:label(k),adds:round(s,6)})),rows,note:'The first and last '+half+' rows have no trend: a trend is an average over a whole round.'};}},
 'text.language':{args:'{texts?, rows?, field?, as?}',title:'The language each text is written in, as a code (en, zh, es, fr, de, ja, ko, ru, ar, pt, it, nl, sv, pl, tr, id, vi, hi, el, he, th), with how sure — told from its writing and its commonest words, by rule; null where a text is too short or in none of these. {texts}, or {rows, field} to give each row its language',
  run:a=>{if(a.rows!==undefined){const rows=rowsOf(a),f=field(a,'field'),as=nameOf(a,'as','language');const count:Record<string,number>={};
    const out=rows.map(r=>{const l=languageOf(String(r[f]??''));if(l.language)count[l.language]=(count[l.language]||0)+1;return {...r,[as]:l.language};});return {rows:out,counts:Object.entries(count).sort((x,y)=>y[1]-x[1]).map(([language,n])=>({language,n}))};}
   const texts=Array.isArray(a.texts)?a.texts:typeof a.text==='string'?[a.text]:fail('texts is a list of texts (or give rows and field).');if(texts.length>10000)fail('At most 10,000 texts at once.');
   return {languages:texts.map(t=>languageOf(String(t??'')))};}},
};
