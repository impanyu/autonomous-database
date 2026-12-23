#!/usr/bin/env node
// A worker of the model pool (platform/pool.ts): it runs beside a model server that speaks the usual API (vLLM,
// SGLang, Ollama, llama.cpp) on a machine of your own — a lab GPU, a job on a cluster — and answers the platform's
// requests by PULLING them over outbound HTTPS. No port to open, no tunnel, nothing to install (Node 18 or later).
//
//   PLATFORM_URL=https://your.platform PLATFORM_POOL_TOKEN=… LOCAL_BASE=http://127.0.0.1:8000/v1 LOCAL_MODEL=<name the server serves> \
//   POOL_MODEL=<name the model resource asks for> [CONCURRENCY=8] [EMBEDDINGS=on] node pool-worker.mjs
//
// The model resource on the platform: {kind: "model", where: "pool", settings: {model: "<POOL_MODEL>"}, serves: [...]}.
// EMBEDDINGS=on says the local server also answers /embeddings. Stop with Ctrl-C: requests in hand are answered first.
import {hostname} from 'node:os';
const env=k=>process.env[k]||'';
const AT=(env('PLATFORM_URL')||env('RANKWIKI_URL')).replace(/\/+$/,''),TOKEN=env('PLATFORM_POOL_TOKEN')||env('LLM_POOL_TOKEN'),LOCAL=(env('LOCAL_BASE')||'http://127.0.0.1:8000/v1').replace(/\/+$/,'');
const LOCAL_MODEL=env('LOCAL_MODEL'),POOL_MODEL=env('POOL_MODEL')||'local',SLOTS=Math.max(1,Number(env('CONCURRENCY')||8)),PATHS=env('EMBEDDINGS')==='on'?['/embeddings']:[];
const WORKER=env('WORKER_ID')||(hostname()+'-'+process.pid),LOCAL_KEY=env('LOCAL_API_KEY')||'none';
if(!AT||!TOKEN||!LOCAL_MODEL){console.error('Set PLATFORM_URL, PLATFORM_POOL_TOKEN and LOCAL_MODEL (see the head of this file).');process.exit(1);}
let busy=0,stopping=false,done=0,failed=0;
const post=(path,body,signal)=>fetch(AT+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+TOKEN},body:JSON.stringify(body),signal});
async function answer(job){
 busy++;const t0=Date.now();
 try{
  const path=PATHS.includes(job.path)?job.path:'/chat/completions';
  const r=await fetch(LOCAL+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+LOCAL_KEY},body:JSON.stringify({...job.body,model:LOCAL_MODEL,...(path==='/chat/completions'?{stream:false}:{})}),signal:AbortSignal.timeout(280_000)});
  const text=await r.text();let data;try{data=JSON.parse(text);}catch{throw Error('local server: HTTP '+r.status+' '+text.slice(0,200));}
  if(!r.ok||data.error)throw Error('local server: HTTP '+r.status+' '+JSON.stringify(data.error||data).slice(0,300));
  await post('/api/llm/pool/result',{worker:WORKER,id:job.id,ok:true,response:data});done++;
  console.log(new Date().toISOString(),'answered',job.id.slice(0,8),((Date.now()-t0)/1000).toFixed(1)+'s');
 }catch(e){failed++;console.warn(new Date().toISOString(),'failed',job.id.slice(0,8),e.message);
  await post('/api/llm/pool/result',{worker:WORKER,id:job.id,ok:false,error:e.message}).catch(()=>{});}
 finally{busy--;}
}
console.log(`worker ${WORKER}: ${SLOTS} slots, serving "${POOL_MODEL}" with ${LOCAL_MODEL} at ${LOCAL}, pulling from ${AT}`);
process.on("SIGINT",()=>{if(stopping)process.exit(1);stopping=true;console.log("stopping after the requests in hand…");});process.on("SIGTERM",()=>{stopping=true;});
while(!stopping){
 const free=SLOTS-busy;
 try{
  const r=await post('/api/llm/pool/claim',{worker:WORKER,models:[POOL_MODEL],max:free,info:{local:LOCAL_MODEL,slots:SLOTS,busy,done,failed,paths:PATHS}},AbortSignal.timeout(40_000));
  if(!r.ok){console.warn('claim: HTTP',r.status,(await r.text()).slice(0,200));await new Promise(s=>setTimeout(s,10_000));continue;}
  const {jobs=[]}=await r.json();for(const j of jobs)void answer(j);
  // every slot busy: a heartbeat every half minute; otherwise ask again at once (the question itself waits for work)
  if(free<=0)await new Promise(s=>setTimeout(s,30_000));else if(!jobs.length)await new Promise(s=>setTimeout(s,200));
 }catch(e){console.warn('claim failed:',e.message);await new Promise(s=>setTimeout(s,10_000));}
}
while(busy)await new Promise(s=>setTimeout(s,500));
console.log(`stopped: ${done} answered, ${failed} failed`);
