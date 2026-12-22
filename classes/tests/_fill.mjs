// Bring classes of the library in and really run their feeds (not part of the suites: it needs the network).
//   node classes/tests/_fill.mjs [class ids…]     — all classes of sources that need no key when none are named
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('fill-check',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const sources=lib.sourceLibrary(),packs=cls.classLibrary();app.install({sources,packs});const db=await openDb({memory:true});
const boss=layers.callerFor('work','user:admin'),data=layers.callerFor('data','agent:data');const call=(t,a,c=boss)=>o.callTool(db,c,t,a);
const open=id=>(packs[id].needs||[]).every(s=>!sources[s].describe.per_user&&!sources[s].describe.key_name);
const ids=process.argv.slice(2).length?process.argv.slice(2):Object.keys(packs).filter(open).sort();let ok=0;
for(const id of ids){const t=Date.now();try{
  await call('class.install',{ids:[id],feeds:'off'});let made=0;const said=[];
  for(const f of packs[id].feeds||[]){const r=await call('feed.run',{id:f.id},data);if(!r.ok)said.push(f.id+': '+String(r.problem||'').slice(0,140));made+=(r.created||0)+(r.updated||0);}
  const d=await o.describe(db,data,{name:id});const rows=(await call(id+'.list',{limit:200},data)).rows;const n=(await call(id+'.list',{limit:1,count:true},data)).total;
  const empty=d.fields.filter(f=>f.key!=='id').filter(f=>rows.length&&rows.every(r=>r[f.key]===null||r[f.key]===undefined||r[f.key]==='')).map(f=>f.key);
  const fine=n>0&&!said.length;if(fine)ok++;console.log((fine?'ok  ':'FAIL')+' '+id+' '+n+' objects '+(Date.now()-t)+'ms'+(empty.length?' — never filled in the first 200: '+empty.join(', '):'')+(said.length?' — '+said.join('; '):''));
 }catch(e){console.log('FAIL '+id+' — '+String(e.message).slice(0,200));}}
console.log(ok+' of '+ids.length+' classes filled');await db.close();
