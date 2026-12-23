import type {Db,Row} from './db';import type {Caller} from './layers';
// Classes a library brings ready-made. A platform starts with no data classes of its own; a class library offers
// some — a country, an airport, a volcano — each with the feeds that fill it from the source library. Nothing of
// a library is here until an administrator brings a class in: then its sources are installed, the class is defined
// from its text (as if it had been typed in the shell), and its feeds are written, for the platform's own job to run
// when they are due. From then on the class is the platform's: its fields and feeds are changed like any other.
const canon=(v:unknown):string=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,(x as Row)[k]])):x);
export async function library(db:Db,c:Caller,a:{q?:unknown}={}):Promise<Row>{
 const packs=(await (await import('./application')).installed()).packs;const here=new Set((await db.query<{name:string}>('select name from object_kinds')).rows.map(r=>r.name));
 const fed=new Set((await db.query<{id:string}>("select id from objects where kind='feed'")).rows.map(r=>r.id));
 const {foundBy}=await import('./joblib');const asked=String(a.q||'').trim()!=='';
 // Found by what it is called (its name, title and what it is also called) first, then by what it means, its fields and its sources.
 const rank=(p:{id:string;title:string;means:string;definition:string;also?:string;needs?:string[]})=>{if(!asked)return 0;const name=p.id.replace(/_/g,' ')+' '+p.title+' '+(p.also||'');return foundBy(a.q,name)?0:foundBy(a.q,name+' '+p.means+' '+p.definition.replace(/[_"@{}:,]/g,' ')+' '+(p.needs||[]).join(' '))?1:2;};
 const rows=Object.values(packs).map(p=>({rank:rank(p),row:{id:p.id,title:p.title,means:p.means,sources:p.needs||[],with:p.with||[],feeds:(p.feeds||[]).length,...(here.has(p.id)&&(p.feeds||[]).length&&!(p.feeds||[]).some(f=>fed.has(String(f.id)))?{installed:false,note:'A class named "'+p.id+'" is here, and it is not this one: class.install({ids: ["'+p.id+'"]}) says what differs.'}:{installed:here.has(p.id)})}}))
  .filter(x=>x.rank<2).sort((x,y)=>x.rank-y.rank||x.row.id.localeCompare(y.row.id)).map(x=>x.row);
 return {total:rows.length,rows};
}
// A class that is already here is left as the platform has it — it may have been changed since — and only what is
// missing is added; {renew: true} brings its definition and feeds back to what the library says.
// A feed of the library from a source asked per user is a pattern: each connected account gets its own
// ("<feed>.<user>"), when the class is brought in and whenever a user connects — so a person who connects their shop
// finds their orders here without anyone writing a feed. Only missing ones are made.
export async function feedsOfAccounts(db:Db,c:Caller,a:{classes?:string[];connection?:string;status?:string}={}):Promise<{created:number;feeds:string[]}>{
 const o=await import('./objects');const packs=(await (await import('./application')).installed()).packs;
 const here=new Set((await db.query<{name:string}>('select name from object_kinds')).rows.map(r=>r.name));
 const conns=(await db.query<{id:string;data:Row}>(`select id, data from objects where kind='connection' and data->>'status'='on'`)).rows.filter(r=>!a.connection||r.id===a.connection);
 const made:string[]=[];
 for(const p of Object.values(packs)){if(!here.has(p.id)||(a.classes&&!a.classes.includes(p.id)))continue;
  for(const f of p.feeds||[])for(const conn of conns.filter(x=>x.data.source===f.source)){
   const {id:fid,...rest}=f as Row&{id:string};const id=fid+'.'+String(conn.data.user);
   if((await db.query(`select 1 from objects where kind='feed' and id=$1`,[id])).rows.length)continue;
   await o.create(db,c,{class:'feed',id,data:{class:p.id,...rest,connection:conn.id,status:a.status||'on'},reason:'the account '+conn.id+' was connected'});made.push(id);}}
 return {created:made.length,feeds:made};
}
export async function install(db:Db,c:Caller,a:{ids?:unknown;all?:unknown;feeds?:unknown;renew?:unknown;pages?:unknown;reason?:unknown}):Promise<Row>{
 const o=await import('./objects');const packs=(await (await import('./application')).installed()).packs;
 const asked=a.all===true?Object.keys(packs):(Array.isArray(a.ids)?a.ids:a.ids?[a.ids]:[]).map(String);if(!asked.length)throw new Error('Name the classes: {ids: ["…"]} — class.library({}) lists what the library offers — or {all: true}.');
 const unknown=asked.filter(i=>!packs[i]);if(unknown.length)throw new Error('The library has no class '+unknown.map(u=>'"'+u+'"').join(', ')+'. class.library({q: "…"}) finds what it has.');
 // The classes a class points to come first, and come along when they were not asked for.
 const order:string[]=[];const visit=(id:string,trail:string[]=[])=>{if(order.includes(id)||trail.includes(id))return;for(const w of packs[id].with||[])if(packs[w])visit(w,[...trail,id]);order.push(id);};asked.forEach(i=>visit(i));
 const reason=String(a.reason||'brought in from the class library');const status=a.feeds==='off'?'off':'on';const out:Row[]=[];
 // Before anything is changed: a class of that name that is already here and is not the library's (it lacks fields
 // the library's feeds fill) stops the whole install — nothing is brought in halfway.
 if(a.renew!==true)for(const id of order){
  if(!(await db.query('select 1 from object_kinds where name=$1',[id])).rows.length)continue;
  const have=new Set(((await o.describe(db,c,{name:id})) as {fields:{key:string}[]}).fields.map(f=>f.key));
  const lacks=[...new Set((packs[id].feeds||[]).flatMap(f=>Object.keys(((f as Row).map||{}) as Row)).filter(k=>!have.has(k)))];
  if(lacks.length)throw new Error('There is already a class "'+id+'" here, and it is not the one of the library: it has no '+lacks.slice(0,8).join(', ')+'. Nothing was installed. Delete or rename yours, or take the definition of the library in its place with {renew: true}.');}
 for(const id of order){const p=packs[id];
  const sources=p.needs?.length?await (await import('./sources')).install(db,c,{ids:p.needs,reason}):{created:0,updated:0,same:0};
  const here=(await db.query('select 1 from object_kinds where name=$1',[id])).rows.length>0,renew=a.renew===true;
  const perUser=new Set((await db.query<{id:string}>(`select id from objects where kind='source' and data->>'per_user'='true'`)).rows.map(r=>r.id));
  const defined=here&&!renew?{defined:[] as Row[]}:await o.define(db,c,{source:p.definition,reason}) as {defined?:Row[];problems?:string[]};
  if((defined as {problems?:string[]}).problems?.length)throw new Error('The class "'+id+'" of the library could not be defined: '+(defined as {problems:string[]}).problems.join('; '));
  let created=0,updated=0,same=0;
  for(const f of p.feeds||[]){const {id:fid,...rest}=f as Row&{id:string};const data:Row={class:id,...rest};
   if(perUser.has(String(f.source)))continue;                         // one per connected account, below
   const cur=await o.get(db,c,{class:'feed',id:fid}).catch(()=>null) as Row|null;
   if(!cur){await o.create(db,c,{class:'feed',id:fid,data:{...data,status},reason});created++;continue;}
   if(!renew){same++;continue;}
   const diff:Row={};for(const [k,v] of Object.entries(data))if(canon(cur[k]??null)!==canon(v??null))diff[k]=v;
   if(Object.keys(diff).length){await o.update(db,c,{class:'feed',id:fid,data:diff,reason});updated++;}else same++;}
  const accounts=await feedsOfAccounts(db,c,{classes:[id],status});created+=accounts.created;
  // The jobs that belong to it (a class of addresses to read comes with the job that reads them): set to work once.
  const jobs:string[]=[];
  for(const j of p.jobs||[]){try{const r=await (await import('./joblib')).install(db,c,{id:j.id,params:{class:id,...(j.params||{})},reason}) as {job:string};jobs.push(r.job);}
   catch(e){if(!/There is a job .* already/.test((e as Error).message))throw e;}}
  out.push({class:id,...(here&&!renew?{kept:true}:{defined:(defined.defined||[]).map(d=>d.class)}),sources,feeds:{created,updated,same},...(jobs.length?{jobs}:{})});}
 // Its pages with it, when asked: the page library lays out the ordinary set for each class (the page of one, the
 // list, the class at a glance, the map and the timeline where it has them). Pages that are here already are left.
 if(a.pages!==undefined&&a.pages!==null&&a.pages!==false){const audience=a.pages===true?'members':String(a.pages);const pl=await import('./pagelib');
  for(const row of out){try{const r=await pl.install(db,c,{id:'site',params:{class:row.class},audience,reason}) as {made:Row[]};row.pages=r.made.map(m=>m.id);}
   catch(e){const m=(e as Error).message;if(/already/.test(m))row.pages='kept (there are pages of that name already)';else throw e;}
   // and the pages made for this class in particular: where its people add to it and work with what they added
   for(const pg of packs[String(row.class)].pages||[]){try{const r=await pl.install(db,c,{id:pg.id,params:{class:row.class,...(pg.params||{})},audience,reason}) as {made:Row[]};row.pages=[...(Array.isArray(row.pages)?row.pages as string[]:[]),...r.made.map(m=>String(m.id))];}
    catch(e){if(!/already/.test((e as Error).message))throw e;}}}}
 return {installed:out,next:status==='on'?'The feeds run by themselves when they are due (feed.due({}) runs them now).':'The feeds are off: turn one on with feed.update({id, data: {status: "on"}, reason}).'};
}
