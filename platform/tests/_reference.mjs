// The reference in docs/reference.md is written by the platform itself: what it says about its own classes, their
// fields and actions.   node platform/tests/_reference.mjs   writes it; reference.test.mjs fails when it is out of date.
import {scratch} from './_emit.mjs';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
export const FILE=path.join(path.dirname(fileURLToPath(import.meta.url)),'../../docs/reference.md');
export async function reference(){
 process.env.PLATFORM_SECRET_KEY||='a-test-master-key-of-enough-length';
 const {at}=scratch('reference');const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),ops=await at('operations');
 const db=await openDb({memory:true});const boss=layers.callerFor('work','user:admin');
 const cell=v=>String(v??'').replace(/\|/g,'\\|').replace(/\s*\n\s*/g,' ');
 const all=await o.describe(db,boss,{});const out=['# Reference','','Written by the platform from what it says about itself (`node platform/tests/_reference.mjs`); do not edit by hand.','',
  '## On every class','',cell(all.general),'','## Messages','','| Message | Sent | Listen | Carries |','|---|---|---|---|',...all.messages.map(m=>'| '+[m.message,m.sent,m.listen,m.carries].map(cell).join(' | ')+' |'),'','## The platform\'s own classes',''];
 const byLayer={};for(const c of all.classes)(byLayer[c.layer]||=[]).push(c);
 for(const layer of Object.keys(byLayer).sort())for(const c of byLayer[layer].sort((a,b)=>a.class.localeCompare(b.class))){
  const d=await o.describe(db,boss,{name:c.class});
  out.push('### `'+d.class+'` — '+cell(d.is),'','Layer: '+cell(d.layer)+'. '+cell(d.means),'','| Field | Type | Marks | Means |','|---|---|---|---|',
   ...d.fields.map(f=>'| `'+f.key+'` | '+f.type+(f.ref?' → '+f.ref:'')+' | '+['required','unique','indexed','searchable','semantic'].filter(m=>f[m]).concat(f.by?['by '+f.by]:[]).join(', ')+' | '+cell(f.means)+' |'),'');
  if((d.actions||[]).length)out.push('| Action | Does | On |','|---|---|---|',...d.actions.map(a=>'| `'+d.class+'.'+a.action+'` | '+cell(a.does)+' | '+cell(a.on)+' |'),'');}
 const jobs=ops.PLATFORM_JOBS;const list=Array.isArray(jobs)?jobs:Object.entries(jobs||{}).map(([id,j])=>({id,...j}));
 if(list.length)out.push('## Jobs the platform starts with','','| Job | Runs | Does |','|---|---|---|',...list.map(j=>'| `'+cell(j.id)+'` | '+cell(j.every||j.schedule||(j.triggers?JSON.stringify(j.triggers):''))+' | '+cell(j.title||j.means||j.does||'')+' |'),'');
 await db.close();return out.join('\n');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){fs.mkdirSync(path.dirname(FILE),{recursive:true});fs.writeFileSync(FILE,await reference());console.log('written',FILE);}
