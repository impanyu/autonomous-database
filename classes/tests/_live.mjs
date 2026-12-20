// Ask real sources through the door (not part of the suites: it needs the network).  node classes/tests/_live.mjs [n|ids…]
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('live-check',['platform','sources','classes']);
const lib=await at('sources/index'),app=await at('platform/application'),{openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers');
const sources=lib.sourceLibrary();app.install({sources,packs:{}});const db=await openDb({memory:true});
const boss=layers.callerFor('work','user:admin');const call=(t,a)=>o.callTool(db,boss,t,a);
const args=process.argv.slice(2);const all=Object.keys(sources).filter(id=>!sources[id].describe.per_user&&!sources[id].describe.key_name).sort();
const ids=args.length&&isNaN(Number(args[0]))?args:(()=>{const n=Number(args[0])||12;const step=Math.max(1,Math.floor(all.length/n));return all.filter((_,i)=>i%step===0).slice(0,n);})();
await call('source.install',{ids});let ok=0;
for(const id of ids){const t=Date.now();try{const r=await call('source.check',{id});const bad=r.operations.filter(x=>x.ok===false);if(r.ok)ok++;console.log((r.ok?'ok  ':'FAIL')+' '+id+' '+(Date.now()-t)+'ms'+(bad.length?' — '+String(bad[0].problem||bad[0].why||'').slice(0,160):''));}
 catch(e){console.log('FAIL '+id+' — '+String(e.message).slice(0,160));}}
console.log(ok+' of '+ids.length+' answer as described');await db.close();
