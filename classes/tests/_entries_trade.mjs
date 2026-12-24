// An audit, run by hand (node classes/tests/_entries_trade.mjs): each hand-kept class of classes/entries-trade.ts is defined, the page patterns that fit it by themselves are listed and counted (not the site, nor those that fit only when told their fields), and the pages it names — and every other that fits — are made and shown.
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('entries-trade-audit',['platform','sources','classes']);
const mod=await at('classes/entries-trade'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const db=await openDb({memory:true});const boss=layers.callerFor('work','user:admin'),out=layers.callerFor('io_out','agent:io_out');const call=(c,t,a)=>o.callTool(db,c,t,a);
const bad=[],few=[];let pages=0;const ids=new Set();
for(const p of mod.TRADE_ENTRIES){
 if(ids.has(p.id))bad.push(p.id+': id twice');ids.add(p.id);
 try{await call(boss,'class.define',{reason:'audit',source:p.definition});}catch(e){bad.push(p.id+' define: '+String(e.message).slice(0,200));continue;}
 const lib=(await call(out,'page.library',{class:p.id})).rows;const fits=lib.filter(x=>x.fits&&!x.note&&x.id!=='site').map(x=>x.id);
 const named=(p.pages||[]).map(x=>x.id);
 for(const g of p.pages||[]){const row=lib.find(x=>x.id===g.id);if(!row)bad.push(p.id+' '+g.id+': no such pattern');else if(!row.fits&&!g.params)bad.push(p.id+' '+g.id+': does not fit — '+row.note);}
 const todo=[...(p.pages||[]).map(g=>({id:g.id,params:g.params||{},named:true})),...lib.filter(x=>x.fits&&!x.note&&x.id!=='site'&&!named.includes(x.id)).map(x=>({id:x.id,params:{}}))];
 for(const t of todo){try{const m=await call(out,'page.install',{id:t.id,params:{...t.params,class:p.id},audience:'members',reason:'audit'});
   for(const pg of m.made){pages++;if(pg.params&&pg.params.length)continue;const s=await call(boss,'page.show',{id:pg.id});if(!s.blocks.length)throw new Error('no blocks');}}
  catch(e){bad.push(p.id+' '+t.id+(t.named?' (named)':'')+': '+String(e.message).slice(0,240));}}
 if(fits.length<8)few.push(p.id+' '+fits.length);
 const not=lib.filter(x=>!x.fits).map(x=>x.id),told=lib.filter(x=>x.fits&&x.note).map(x=>x.id);
 console.log(p.id.padEnd(18),String(fits.length).padStart(2),'fit | pages:',named.join(' '),'\n   fits:',fits.join(' '),'\n   not: ',not.join(' '),'| told:',told.join(' '));}
console.log('classes:',mod.TRADE_ENTRIES.length,'pages made:',pages,'under 8:',few.length?few.join(', '):'none','\nfailed:',bad.length);bad.forEach(b=>console.log(' ',b));await db.close();
