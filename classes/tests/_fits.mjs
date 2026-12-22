// An audit, run by hand (node classes/tests/_fits.mjs): which pages of the library say they fit each ready-made business class.
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('fits-audit',['platform','sources','classes']);
const cls=await at('classes/index'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const db=await openDb({memory:true});const boss=layers.callerFor('work','user:admin'),out=layers.callerFor('io_out','agent:io_out');const call=(c,t,a)=>o.callTool(db,c,t,a);
const ALWAYS=['browse','detail','overview','cards','findings','site','cross','top','spread','trend','steady','timeline','monthly','board','stages'];
for(const p of cls.PACKS.slice(-18)){
 try{await call(boss,'class.define',{reason:'audit',source:p.definition});const r=(await call(out,'page.library',{class:p.id})).rows;console.log(p.id.padEnd(16),r.filter(x=>x.fits&&!ALWAYS.includes(x.id)).map(x=>x.id).join(' '));}catch(e){console.log(p.id,'!',String(e.message).slice(0,160));}}
await db.close();
