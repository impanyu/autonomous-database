import fs from 'node:fs';
let seed=48;const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296};const pick=(a,w)=>{let t=rnd()*w.reduce((x,y)=>x+y,0);for(let i=0;i<a.length;i++){t-=w[i];if(t<0)return a[i]}return a[a.length-1]};
const B=['Harbor Court','Elm Row','Mill House','Garden Terrace','Station Lofts'],BW=[38,18,16,15,13];
const C={Plumbing:['Northside Plumbing',[180,520]],Heating:['Warmline Heating',[150,420]],Electrical:['Brightwire Electric',[90,300]],Appliances:['FixRight Appliances',[70,240]],General:['Handy & Sons',[40,160]]},CW=[30,20,18,16,16];
const day=n=>new Date(Date.UTC(2026,6,1)+n*864e5).toISOString().slice(0,10),nOf=d=>Math.round((Date.parse(d)-Date.UTC(2026,6,1))/864e5);
const TODAY='2026-12-22',LAST=nOf('2026-12-20'),TURN=nOf('2026-11-16');const rows=[];
for(let i=0;i<420;i++){const o=Math.floor(rnd()*(LAST+1)),cat=pick(Object.keys(C),CW),[who,[lo,hi]]=C[cat],b=pick(B,BW);
 let days=1+Math.floor(rnd()*5);if(who==='Northside Plumbing')days=o>=TURN?5+Math.floor(rnd()*5):2+Math.floor(rnd()*3);
 const c=o+days,closed=c<=LAST?day(c):'';rows.push({opened:day(o),closed,building:b,unit:String(1+Math.floor(rnd()*24)),category:cat,contractor:who,cost:closed?Math.round((lo+rnd()*(hi-lo))*100)/100:'',status:closed?'closed':'open'})}
// planted: nine requests left open more than 30 days, six of them Heating
const old=[['Heating',6],['Electrical',2],['General',1]];for(const [cat,n] of old)for(let k=0;k<n;k++){const o=nOf('2026-10-05')+Math.floor(rnd()*40);rows.push({opened:day(o),closed:'',building:pick(B,BW),unit:String(1+Math.floor(rnd()*24)),category:cat,contractor:C[cat][0],cost:'',status:'open'})}
// planted: two jobs billed twice (the same building, unit, category, contractor, day closed and cost)
const done=rows.filter(r=>r.closed&&r.cost>200);for(const k of [17,91]){rows.push({...done[k]})}
rows.sort((a,b)=>a.opened<b.opened?-1:a.opened>b.opened?1:0);rows.forEach((r,i)=>r.id='W'+String(i+1).padStart(4,'0'));
const H=['id','opened','closed','building','unit','category','contractor','cost','status'];
fs.writeFileSync('new URL('./workorders.csv',import.meta.url)',[H.join(','),...rows.map(r=>H.map(h=>r[h]).join(','))].join('\n')+'\n');
// what is in it
const sum=a=>a.reduce((x,y)=>x+y,0),r2=x=>Math.round(x*100)/100,by=(a,f)=>{const m={};for(const r of a)(m[f(r)]||(m[f(r)]=[])).push(r);return m};
const out=[];out.push('workorders/ (goal48.json), today 2026-12-22','requests '+rows.length+', closed '+rows.filter(r=>r.closed).length+', open '+rows.filter(r=>!r.closed).length);
const bb=by(rows,r=>r.building);out.push('by building: '+Object.entries(bb).sort((a,b)=>b[1].length-a[1].length).map(([k,v])=>k+' '+v.length+' ('+r2(v.length/rows.length*100)+'%)').join('; '));
const cl=rows.filter(r=>r.closed),tot=sum(cl.map(r=>r.cost));out.push('cost in all '+r2(tot));
out.push('cost by category: '+Object.entries(by(cl,r=>r.category)).map(([k,v])=>[k,sum(v.map(r=>r.cost))]).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+r2(v)+' ('+r2(v/tot*100)+'%)').join('; '));
const dd=r=>nOf(r.closed)-nOf(r.opened),mean=a=>r2(sum(a)/a.length);
out.push('days to close, by contractor: '+Object.entries(by(cl,r=>r.contractor)).map(([k,v])=>k+' '+mean(v.map(dd))).join('; '));
const np=cl.filter(r=>r.contractor==='Northside Plumbing');out.push('Northside Plumbing: opened before 2026-11-16 mean '+mean(np.filter(r=>r.opened<'2026-11-16').map(dd))+' days ('+np.filter(r=>r.opened<'2026-11-16').length+'); opened from 2026-11-16 mean '+mean(np.filter(r=>r.opened>='2026-11-16').map(dd))+' days ('+np.filter(r=>r.opened>='2026-11-16').length+')');
const stale=rows.filter(r=>!r.closed&&nOf(TODAY)-nOf(r.opened)>30);out.push('open more than 30 days: '+stale.length+' — '+Object.entries(by(stale,r=>r.category)).map(([k,v])=>k+' '+v.length).join(', ')+' — '+stale.map(r=>r.id).join(' '));
const dup=Object.values(by(cl,r=>[r.building,r.unit,r.category,r.contractor,r.closed,r.cost].join('|'))).filter(v=>v.length>1);out.push('billed twice: '+dup.map(v=>v.map(r=>r.id).join('+')+' ('+v[0].cost+', '+v[0].building+' unit '+v[0].unit+', closed '+v[0].closed+')').join('; '));
const mo=by(cl,r=>r.closed.slice(0,7));out.push('cost by month closed: '+Object.keys(mo).sort().map(k=>k+' '+r2(sum(mo[k].map(r=>r.cost)))+' ('+mo[k].length+')').join('; '));
console.log(out.join('\n'));
