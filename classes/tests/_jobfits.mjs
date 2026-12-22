// An audit, run by hand (node classes/tests/_jobfits.mjs): which jobs of the library say they are ready for each ready-made business class, and with which fields.
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('jobfits-audit',['platform','sources','classes']);
const cls=await at('classes/index'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const db=await openDb({memory:true});const boss=layers.callerFor('work','user:admin');const call=(t,a)=>o.callTool(db,boss,t,a);
const only=process.argv.slice(2);
for(const p of cls.PACKS.filter(p=>only.length?only.includes(p.id):(p.needs||[]).length)){
 try{await call('class.define',{reason:'an audit',source:p.definition});const r=(await call('job.library',{class:p.id})).rows;console.log(p.id+': '+r.filter(x=>x.ready).map(x=>x.id.replace('refine.','')+'('+Object.entries(x.with).filter(([k])=>k!=='class').map(([k,v])=>k+'='+v).join(',')+')').join(' '));}catch(e){console.log(p.id,'!',String(e.message).slice(0,160));}}
await db.close();
