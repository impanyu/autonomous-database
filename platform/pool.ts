import type {Db,Row} from './db';
// Models on machines of one's own — a lab GPU, a job on a university cluster — that cannot be reached from outside:
// they reach in. A model resource whose where is the word "pool" is served by workers (bin/pool-worker.mjs, beside
// any server that speaks chat completions) that pull its requests from here over outbound HTTPS and send the answers
// back: no port to open, no tunnel. A request waits in model_jobs; a worker that checks in is alive for a minute and
// a half. With no worker alive the model is passed over at once, as one at its ceiling is.
// Workers show the pool's token (PLATFORM_POOL_TOKEN, set where the platform is started) — never a person's key.
const ALIVE_S=90;
export function authorized(header:string|undefined):boolean{
 const token=process.env.PLATFORM_POOL_TOKEN||'',given=String(header||'').replace(/^Bearer\s+/i,'');if(!token||given.length!==token.length)return false;
 let diff=0;for(let i=0;i<token.length;i++)diff|=token.charCodeAt(i)^given.charCodeAt(i);return diff===0;
}
// One request, asked of the pool: queued, awaited, and given up when no worker takes it.
export async function ask(db:Db,model:string,path:string,body:Row,timeoutMs:number):Promise<Row>{
 const alive=async()=>(await db.query(`select 1 from model_workers where $1 = any(models) and last_seen > now() - interval '${ALIVE_S} seconds' and ($2 = '/chat/completions' or $2 = any(paths)) limit 1`,[model,path])).rows.length>0;
 if(!await alive())throw new Error('no worker of the pool is checking in for "'+model+'"');
 const id=(await db.query<{id:string}>(`insert into model_jobs(model,path,body) values ($1,$2,$3::jsonb) returning id`,[model,path,JSON.stringify(body)])).rows[0].id;
 const until=Date.now()+timeoutMs;
 try{for(let n=0;;n++){
   const j=(await db.query<{status:string;result:Row|null;error:string|null}>('select status, result, error from model_jobs where id=$1',[id])).rows[0];
   if(j?.status==='done'&&j.result)return j.result;
   if(j?.status==='failed')throw new Error('its worker said: '+String(j.error||'failed').slice(0,300));
   if(Date.now()>until)throw new Error('it did not answer in time');
   // not taken within half a minute, or its workers went quiet: the next model is asked instead
   if(j?.status==='queued'&&n%20===19&&(Date.now()>until-timeoutMs+30_000||!await alive()))throw new Error('no worker of the pool took it');
   await new Promise(r=>setTimeout(r,n<20?150:400));}}
 finally{await db.query(`delete from model_jobs where id=$1 or finished_at < now() - interval '1 hour' or (status<>'done' and created_at < now() - interval '1 hour')`,[id]).catch(()=>{});}
}
// A worker asks for work for the models it serves (and is recorded as alive); the question waits up to 20 s for some.
export async function claim(db:Db,b:Row,gone:()=>boolean):Promise<Row>{
 const worker=String(b.worker||'').slice(0,80),models=(Array.isArray(b.models)?b.models:[]).map(String).filter(m=>/^[\w.:-]{1,60}$/.test(m)).slice(0,8);
 const info=(b.info&&typeof b.info==='object'?b.info:{}) as Row,paths=['/chat/completions',...(Array.isArray(info.paths)?info.paths.map(String).filter(p=>/^\/[a-z/]{1,40}$/.test(p)):[])].slice(0,6);
 const max=Math.max(0,Math.min(32,Math.floor(Number(b.max)||0)));        // 0: a heartbeat from a worker whose slots are all busy
 if(!worker||!models.length)throw Object.assign(new Error('worker and models are required.'),{status:400});
 await db.query(`insert into model_workers(id,models,paths,info,last_seen) values ($1,$2::text[],$3::text[],$4::jsonb,now()) on conflict (id) do update set models=excluded.models, paths=excluded.paths, info=excluded.info, last_seen=now()`,[worker,models,paths,JSON.stringify(info).slice(0,4000)]);
 if(max===0)return {jobs:[]};
 for(const until=Date.now()+20_000;;){
  const jobs=(await db.query<{id:string;model:string;path:string;body:Row}>(`update model_jobs set status='claimed', claimed_by=$1, claimed_at=now()
    where id in (select id from model_jobs where status='queued' and model = any($2::text[]) and path = any($4::text[]) order by created_at limit $3 for update skip locked) returning id, model, path, body`,[worker,models,max,paths])).rows;
  if(jobs.length||Date.now()>until||gone())return {jobs};
  await new Promise(r=>setTimeout(r,400));}
}
// A worker gives back the answer to a request it took: the model's own response, or what went wrong.
export async function result(db:Db,b:Row):Promise<Row>{
 if(!/^[0-9a-f-]{36}$/.test(String(b.id||'')))throw Object.assign(new Error('id is required.'),{status:400});
 const r=await db.query(`update model_jobs set status=$3, result=$4::jsonb, error=$5, finished_at=now() where id=$1::uuid and claimed_by=$2 and status='claimed' returning 1`,
  [b.id,String(b.worker||''),b.ok?'done':'failed',b.ok?JSON.stringify(b.response??null):null,b.ok?null:String(b.error||'failed').slice(0,2000)]);
 return {saved:r.rows.length>0};
}
// Who serves the pool now: for the administrators' view of the models.
export async function workers(db:Db):Promise<Row[]>{
 return (await db.query<Row>(`select id, models, paths, info, last_seen, last_seen > now() - interval '${ALIVE_S} seconds' as alive from model_workers where last_seen > now() - interval '1 day' order by last_seen desc limit 100`)).rows;
}
