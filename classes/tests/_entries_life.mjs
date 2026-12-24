// An audit, run by hand (node classes/tests/_entries_life.mjs): each class of classes/entries-life.ts is defined, the page
// patterns that fit it are listed and counted, and every one — those its pack names (with their params) and the rest
// that fit — is made and shown.
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('entries-life-audit',['platform','sources','classes']);
const mod=await at('classes/entries-life'),main=await at('classes/index'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const db=await openDb({memory:true});const boss=layers.callerFor('work','user:admin'),out=layers.callerFor('io_out','agent:io_out');const call=(c,t,a)=>o.callTool(db,c,t,a);
const bad=[],few=[];let defined=0,made=0,shown=0;const taken=new Set(main.PACKS.map(p=>p.id)),seen=new Set();
for(const p of mod.LIFE_ENTRIES){
 if(taken.has(p.id)||seen.has(p.id))bad.push(p.id+': the id is already taken');seen.add(p.id);
 if(!p.title||!p.means||!/[\u4e00-\u9fff]/.test(p.also||'')||!/[a-z]/.test(p.also||''))bad.push(p.id+': title, means, or search words in both languages missing');
 try{await call(boss,'class.define',{reason:'audit',source:p.definition});defined++;}catch(e){bad.push(p.id+' define: '+String(e.message).slice(0,200));continue;}
 const rows=(await call(out,'page.library',{class:p.id})).rows;const fits=rows.filter(x=>x.fits&&!x.note&&x.id!=='site').map(x=>x.id);
 const named=(p.pages||[]).map(x=>x.id);for(const id of named)if(!fits.includes(id))bad.push(p.id+' names "'+id+'", which does not fit: '+String(rows.find(x=>x.id===id)?.note||'no such pattern'));
 const todo=[...(p.pages||[]).map(x=>({id:x.id,params:x.params||{},name:p.id+'_pk_'+x.id})),...fits.filter(id=>!named.includes(id)).map(id=>({id,params:{}}))];
 for(const t of todo){try{const m=await call(out,'page.install',{id:t.id,params:{...t.params,class:p.id},audience:'members',reason:'audit'});
   for(const pg of m.made){made++;if(pg.params&&pg.params.length)continue;const s=await call(boss,'page.show',{id:pg.id});shown++;if(!s.blocks.length)throw new Error('no blocks');}}
  catch(e){bad.push(p.id+' '+t.id+': '+String(e.message).slice(0,240));}}
 if(fits.length<8)few.push(p.id+' ('+fits.length+')');
 console.log(p.id.padEnd(16),String(fits.length).padStart(2),' pages: '+named.join(' ')+'\n'+' '.repeat(21)+'fits: '+fits.join(' ')+'\n'+' '.repeat(21)+'not:  '+rows.filter(x=>!x.fits&&x.id!=='site').map(x=>x.id).join(' '));}
console.log('classes:',mod.LIFE_ENTRIES.length,'defined:',defined,'pages made:',made,'shown:',shown,'under 8 patterns:',few.length?few.join(', '):'none','\nfailed:',bad.length);bad.forEach(b=>console.log(' ',b));await db.close();
