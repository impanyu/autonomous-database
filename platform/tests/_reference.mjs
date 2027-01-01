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
 // The standard library: what is at hand before anything is written — tools, components, pages and jobs made ready.
 const rf=await at('refine'),rm=await at('refine-more'),rb=await at('refine-business'),rl=await at('refine-learn'),comps=await at('components'),pl=await at('pagelib'),jl=await at('joblib');
 const tools={...rf.TOOLS,...rm.MORE,...rb.BUSINESS,...rl.LEARN,...(await at('refine-find')).FIND,...(await at('refine-know')).KNOW,...(await at('refine-ops')).OPS,...(await at('refine-plan')).PLAN,...(await at('refine-shape')).SHAPE,...(await at('refine-signal')).SIGNAL,...(await at('refine-work')).WORK,...(await at('refine-arrange')).ARRANGE,...(await at('refine-derive')).DERIVE};const first=t=>cell(String(t||'').split(/(?<=[a-z\)])[:.] /)[0]);
 out.push('## The standard library','','What is at hand before anything is written. Each is asked about in full where it is used: `describe`, `component.list`, `page.library`, `job.library`, `source.library`.','',
  '### Refinery tools ('+Object.keys(tools).length+')','','| Tool | Told | Does |','|---|---|---|',...Object.keys(tools).sort().map(n=>'| `'+n+'` | `'+cell(tools[n].args)+'` | '+first(tools[n].title)+' |'),'',
  '### Components ('+Object.keys(comps.COMPONENTS).length+')','','| Component | Shows | Fits |','|---|---|---|',...Object.entries(comps.COMPONENTS).map(([id,c])=>'| `'+id+'` | '+cell(c.means)+' | '+cell(c.fits)+' |'),'',
  '### Pages made ready ('+Object.keys(pl.PATTERNS).length+')','','| Page | Told | Makes |','|---|---|---|',...Object.values(pl.PATTERNS).map(x=>'| `'+x.id+'` | '+cell(x.params.map(q=>q.key+(q.required?'':'?')).join(', '))+' | '+cell(x.means)+' |'),'',
  '### Jobs made ready ('+Object.keys(jl.PATTERNS).length+')','','| Job | Layer | Told | Does |','|---|---|---|---|',...Object.values(jl.PATTERNS).map(x=>'| `'+x.id+'` | '+x.layer+' | '+cell(x.params.map(q=>q.key+(q.required?'':'?')).join(', '))+' | '+cell(x.title)+' |'),'');
 await db.close();return out.join('\n');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){fs.mkdirSync(path.dirname(FILE),{recursive:true});fs.writeFileSync(FILE,await reference());console.log('written',FILE);}
