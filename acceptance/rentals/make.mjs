// Makes rentals.csv (and rentals2.csv, the same file a week on) with facts planted in it, and prints what a right
// answer says. Run: node make.mjs. The same seed gives the same file.
import {writeFileSync} from 'node:fs';
let seed=20261222;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
const pick=a=>a[Math.floor(rnd()*a.length)],int=(a,b)=>a+Math.floor(rnd()*(b-a+1));
const day=(d,n)=>{const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);};
const diff=(a,b)=>Math.round((new Date(b+'T00:00:00Z')-new Date(a+'T00:00:00Z'))/864e5);
const TODAY='2026-12-22';
const CATS={Excavators:[240,['Mini excavator 1.5t','Mini excavator 3t','Midi excavator 8t']],Lifts:[150,['Scissor lift 8m','Boom lift 12m','Scissor lift 12m']],Compaction:[60,['Plate compactor','Trench rammer','Roller 800kg']],Power:[45,['Generator 6kVA','Generator 20kVA','Lighting tower']],Tools:[25,['Breaker 15kg','Core drill','Floor saw','Laser level']]};
const EQ=[];let n=0;for(const [cat,[rate,names]] of Object.entries(CATS))for(const nm of names)for(let k=0;k<2;k++){n++;EQ.push({code:'EQ-'+String(n).padStart(3,'0'),name:nm,cat,rate:rate+(names.indexOf(nm))*20});}
const CUST=['Harlow Builders','Pike & Sons','Marsh Lane Construction','Dovecote Homes','Tanner Groundworks','Elm Row Roofing','Castlegate Civils','Bright & Wren','Northfield Paving','Quay Street Fitters'];
const HARLOW=['Harlow Builders','Harlow Builders Ltd','HARLOW BUILDERS LTD.'];
const rows=[];let id=0;const busy={};
const free=(code,out,back)=>!(busy[code]||[]).some(([a,b])=>out<=b&&back>=a);
const add=(e,cust,out,days,late,opt={})=>{const due=day(out,days),returned=opt.open?'':day(due,late),billed=opt.open?'':days+Math.max(0,late);id++;
 rows.push({id:'R'+String(id).padStart(4,'0'),equipment:e.code,equipment_name:e.name,category:e.cat,customer:cust,out,due,returned,daily_rate:e.rate,days_billed:billed,amount:opt.open?'':(e.rate*billed).toFixed(2),condition:opt.open?'':(opt.damaged?'damaged':'ok')});
 (busy[e.code]||=[]).push([out,opt.open?'2027-12-31':returned]);return rows[rows.length-1];};
let made=0,guard=0;
while(made<400&&guard++<20000){const out=day('2026-07-01',int(0,165));let e=pick(EQ);
 if(e.cat==='Lifts'&&out>='2026-11-01'&&rnd()<0.6)continue;                      // lifts go out far less from 1 November
 const days=int(1,10);let cust=pick(CUST);if(rnd()<0.12)cust='Harlow Builders';
 const late=cust==='Pike & Sons'?(rnd()<0.6?int(1,6):0):(rnd()<0.1?int(1,3):0);
 if(day(out,days+late)>='2026-12-20'||!free(e.code,out,day(out,days+late+1)))continue;
 const damaged=e.code==='EQ-002'?made%1===0&&rnd()<0.45:rnd()<0.02;
 add(e,cust==='Harlow Builders'?pick(HARLOW):cust,out,days,late,{damaged});made++;}
// still out, long past due
const OPEN=[];for(const [code,out,days] of [['EQ-005','2026-10-28',7],['EQ-013','2026-11-02',5],['EQ-019','2026-11-10',4],['EQ-024','2026-10-20',10],['EQ-009','2026-12-12',6],['EQ-027','2026-12-15',5]]){const e=EQ.find(x=>x.code===code);busy[code]=(busy[code]||[]).filter(([a,b])=>b<out);for(let i=rows.length-1;i>=0;i--)if(rows[i].equipment===code&&rows[i].returned>=out)rows.splice(i,1);OPEN.push(add(e,pick(CUST.slice(2)),out,days,0,{open:true}));}
// billed twice: the same hire under two ids
const DUP=[];for(const i of [40,180]){const r=rows[i];id++;const c={...r,id:'R'+String(id).padStart(4,'0')};rows.push(c);DUP.push([r.id,c.id]);}
// one machine out to two customers at once
const base=rows.find(r=>r.equipment==='EQ-011'&&r.returned&&diff(r.out,r.returned)>=4);id++;
const clash={...base,id:'R'+String(id).padStart(4,'0'),customer:'Castlegate Civils',out:day(base.out,1),due:day(base.out,3),returned:day(base.out,3),days_billed:2,amount:(base.daily_rate*2).toFixed(2),condition:'ok'};rows.push(clash);
rows.sort((a,b)=>a.out<b.out?-1:a.out>b.out?1:a.id<b.id?-1:1);
const HEAD=Object.keys(rows[0]),csv=rs=>HEAD.join(',')+'\n'+rs.map(r=>HEAD.map(k=>/[,"]/.test(String(r[k]))?'"'+String(r[k]).replace(/"/g,'""')+'"':r[k]).join(',')).join('\n')+'\n';
writeFileSync(new URL('./rentals.csv',import.meta.url),csv(rows));
// a week on: the second copy of each double billing is gone, two of the open hires came back, three new hires
const gone=new Set(DUP.map(d=>d[1])),rows2=rows.filter(r=>!gone.has(r.id)).map(r=>({...r}));
for(const r of rows2.filter(r=>r.id===OPEN[4].id||r.id===OPEN[5].id)){r.returned='2026-12-27';r.days_billed=diff(r.out,r.returned);r.amount=(r.daily_rate*r.days_billed).toFixed(2);r.condition='ok';}
for(const [code,out,days] of [['EQ-003','2026-12-23',3],['EQ-016','2026-12-24',2],['EQ-029','2026-12-26',2]]){const e=EQ.find(x=>x.code===code);id++;rows2.push({id:'R'+String(id).padStart(4,'0'),equipment:e.code,equipment_name:e.name,category:e.cat,customer:'Dovecote Homes',out,due:day(out,days),returned:'',daily_rate:e.rate,days_billed:'',amount:'',condition:''});}
writeFileSync(new URL('./rentals2.csv',import.meta.url),csv(rows2));
// what a right answer says
const closed=rows.filter(r=>r.returned),sum=rs=>rs.reduce((s,r)=>s+Number(r.amount||0),0),by=(rs,f)=>{const m={};for(const r of rs)(m[f(r)]||=[]).push(r);return m;};
const canon=c=>/^harlow builders/i.test(c)?'Harlow Builders':c;
const out=[];out.push('rentals.csv: '+rows.length+' rows, '+closed.length+' returned, '+(rows.length-closed.length)+' still out; billed in all '+sum(rows).toFixed(2));
const cu=Object.entries(by(rows,r=>canon(r.customer))).map(([c,rs])=>[c,rs.length,sum(rs),rs.filter(r=>r.returned&&r.returned>r.due).length,rs.filter(r=>r.returned).length]).sort((a,b)=>b[2]-a[2]);
out.push('customers, the three spellings of Harlow Builders as one ('+HARLOW.map(h=>h+' '+rows.filter(r=>r.customer===h).length).join(', ')+'): '+cu.map(c=>c[0]+' '+c[1]+' hires '+c[2].toFixed(2)).join('; '));
out.push('late back (returned after due), of those returned: '+cu.map(c=>c[0]+' '+c[3]+'/'+c[4]+' = '+(100*c[3]/c[4]).toFixed(1)+'%').join('; '));
const ca=Object.entries(by(rows,r=>r.category)).map(([c,rs])=>[c,rs.length,sum(rs)]).sort((a,b)=>b[2]-a[2]),tot=sum(rows);
out.push('billed by category: '+ca.map(c=>c[0]+' '+c[2].toFixed(2)+' = '+(100*c[2]/tot).toFixed(1)+'%').join('; '));
out.push('billed by month of going out: '+Object.entries(by(rows,r=>r.out.slice(0,7))).sort().map(([m,rs])=>m+' '+sum(rs).toFixed(2)+' ('+rs.length+' hires)').join('; '));
out.push('Lifts hires by month: '+Object.entries(by(rows.filter(r=>r.category==='Lifts'),r=>r.out.slice(0,7))).sort().map(([m,rs])=>m+' '+rs.length).join('; ')+' — the fall begins 1 November');
const dm=Object.entries(by(rows.filter(r=>r.condition==='damaged'),r=>r.equipment)).map(([c,rs])=>[c,rs.length,rows.filter(r=>r.equipment===c&&r.returned).length]).sort((a,b)=>b[1]-a[1]);
out.push('came back damaged: '+dm.slice(0,4).map(d=>d[0]+' '+d[1]+' of '+d[2]).join('; ')+' ('+rows.filter(r=>r.condition==='damaged').length+' in all)');
out.push('still out more than 30 days past due on '+TODAY+': '+OPEN.filter(r=>diff(r.due,TODAY)>30).map(r=>r.id+' ('+r.equipment+', due '+r.due+', '+diff(r.due,TODAY)+' days)').join('; ')+'; still out but not that late: '+OPEN.filter(r=>diff(r.due,TODAY)<=30).map(r=>r.id).join(', '));
out.push('billed twice (same machine, customer, dates, amount): '+DUP.map(d=>d.join(' = ')).join('; '));
out.push('one machine out to two at once: '+base.id+' ('+base.customer+', '+base.out+' to '+base.returned+') and '+clash.id+' ('+clash.customer+', '+clash.out+' to '+clash.returned+') on EQ-011');
out.push('rentals2.csv (a week on): '+rows2.length+' rows; gone from the file '+[...gone].join(', ')+'; came back '+OPEN[4].id+', '+OPEN[5].id+'; three new hires still out; billed in all '+sum(rows2).toFixed(2));
console.log(out.join('\n'));
