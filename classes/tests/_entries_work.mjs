// An audit, run by hand (node classes/tests/_entries_work.mjs): each work-and-team entry class is defined, the page
// patterns that fit it are listed, the pages its pack names and every other fitting pattern are made, and each is shown.
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('entries-work-audit',['platform','sources','classes']);
const mod=await at('classes/entries-work'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const db=await openDb({memory:true});const boss=layers.callerFor('work','user:admin'),out=layers.callerFor('io_out','agent:io_out');const call=(c,t,a)=>o.callTool(db,c,t,a);
const bad=[],few=[];let made=0,shown=0;
const make=async(p,id,params)=>{try{const m=await call(out,'page.install',{id,params:{class:p.id,...(params||{})},audience:'members',reason:'audit'});
  for(const pg of m.made){made++;if((pg.params||[]).length)continue;const s=await call(boss,'page.show',{id:pg.id});if(!s.blocks.length)throw new Error('no blocks');shown++;}}
 catch(e){bad.push(p.id+' '+id+(params?' '+JSON.stringify(params):'')+': '+String(e.message).slice(0,240));}};
for(const p of mod.WORK_ENTRIES){
 try{await call(boss,'class.define',{reason:'audit',source:p.definition});}catch(e){bad.push(p.id+' define: '+String(e.message).slice(0,200));continue;}
 const rows=(await call(out,'page.library',{class:p.id})).rows;const fits=rows.filter(x=>x.fits&&!(x.note&&String(x.note).startsWith('It is told'))).map(x=>x.id);
 const named=(p.pages||[]).map(x=>x.id);
 for(const g of p.pages||[]){if(!fits.includes(g.id))bad.push(p.id+' names "'+g.id+'" which does not fit: '+String(rows.find(x=>x.id===g.id)?.note||'not in the library'));else await make(p,g.id,g.params);}
 for(const id of fits)if(id!=='site'&&!named.includes(id))await make(p,id);
 if(fits.length<8)few.push(p.id+' ('+fits.length+')');
 console.log(p.id.padEnd(18),String(fits.length).padStart(2),' ',fits.join(' '),'\n'+' '.repeat(22)+'pages: '+named.join(' '));}
console.log('classes:',mod.WORK_ENTRIES.length,' pages made:',made,' shown:',shown,' under 8 patterns:',few.join(', ')||'none','\nfailed:',bad.length);bad.forEach(b=>console.log(' ',b));await db.close();
