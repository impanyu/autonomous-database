// An audit, run by hand (node classes/tests/_newfits.mjs): each ready-made class has the pages of the in-place components made for it where they fit, and each is shown.
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('newfits-audit',['platform','sources','classes']);
const cls=await at('classes/index'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const db=await openDb({memory:true});const boss=layers.callerFor('work','user:admin'),out=layers.callerFor('io_out','agent:io_out');const call=(c,t,a)=>o.callTool(db,c,t,a);
const NEW=['sheet','tally','questionnaire','directory','upcoming','targets','answers','voices'];const n={},bad=[];
for(const p of cls.PACKS){
 try{await call(boss,'class.define',{reason:'audit',source:p.definition});}catch(e){bad.push(p.id+' define: '+String(e.message).slice(0,120));continue;}
 const r=(await call(out,'page.library',{class:p.id})).rows.filter(x=>x.fits&&NEW.includes(x.id)).map(x=>x.id);
 for(const id of r){n[id]=(n[id]||0)+1;try{const m=await call(out,'page.install',{id,params:{class:p.id},audience:'members',reason:'audit'});for(const pg of m.made){const s=await call(boss,'page.show',{id:pg.id});if(!s.blocks.length)throw new Error('no blocks');}}catch(e){bad.push(p.id+' '+id+': '+String(e.message).slice(0,200));}}
 console.log(p.id.padEnd(18),r.join(' '));}
console.log(JSON.stringify(n),'\nfailed:',bad.length);bad.forEach(b=>console.log(' ',b));await db.close();
