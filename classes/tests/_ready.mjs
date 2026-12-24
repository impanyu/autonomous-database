// An audit, run by hand (node classes/tests/_ready.mjs): every page the front page's box may offer before it exists
// (pagelib.readyFor, for each class of the library people enter into) is made as the box would make it, and shown.
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('ready-audit',['platform','sources','classes']);
const cls=await at('classes/index'),lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers'),pl=await at('platform/pagelib'),{parseDefs}=await at('platform/language/define'),packs=await at('platform/packs');
app.install({sources:lib.sourceLibrary(),packs:cls.classLibrary()});
const db=await openDb({memory:true});const boss=layers.callerFor('work','user:admin'),amy={writes:[],sees:['io_out'],by:'user:amy',user:'amy'},sys={writes:[...layers.LAYERS],sees:[...layers.LAYERS],by:'route:audit'};
let made=0,shown=0;const bad=[],seen=new Set();
for(const p of cls.PACKS){const c=parseDefs(p.definition).classes.find(x=>x.name===p.id);if(!c||c.entries!=='members')continue;
 const ready=pl.readyFor(p.id,{many:p.title,means:c.means,fields:c.fields,entries:'members'},p.title+' '+(p.also||''));
 try{await packs.install(db,sys,{ids:[p.id],reason:'audit'});}catch(e){bad.push(p.id+' class: '+String(e.message).slice(0,160));continue;}
 for(const pattern of [...new Set(ready.map(r=>r.pattern))]){
  try{const m=await pl.install(db,sys,{id:pattern,params:{class:p.id},audience:'members',renew:true,reason:'audit'});made+=m.made.length;
   for(const r of ready.filter(x=>x.pattern===pattern)){if(seen.has(r.id))bad.push(r.id+': offered twice');seen.add(r.id);if(!m.made.some(x=>x.id===r.id)){bad.push(r.id+': offered but not made');continue;}
    const s=await o.callTool(db,amy,'page.show',{id:r.id});if(!s.blocks.length)bad.push(r.id+': no blocks');else shown++;if(s.title!==r.title)bad.push(r.id+': offered as "'+r.title+'", made as "'+s.title+'"');}
  }catch(e){bad.push(p.id+' '+pattern+': '+String(e.message).slice(0,220));}}}
console.log('offered:',seen.size,'made:',made,'shown:',shown,'failed:',bad.length);bad.slice(0,40).forEach(b=>console.log(' ',b));await db.close();
