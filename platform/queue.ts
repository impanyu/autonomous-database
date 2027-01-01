import type {Queryable,Db} from './db';import {installed} from './application';
// The work queue. A task is one piece of agent work: a kind (what to do), a target (a class key of the class tree, or a
// page), a pool (who does it), a priority. One waiting task per kind and target: asking
// again adds the request to the waiting task (its payload's requests). Work being processed is never joined: what is
// asked meanwhile waits as a new task, taken only after the one in progress ends (one agent per object at a time).
// A pool is the queue of one recipient: an agent (its id: the five the platform starts with, and any agent object the
// manager adds), a job (its id, which always has a dot: layer.name — platform/jobs.ts fills and empties those), or
// "admin" (the people who administer the platform). One waiting task per pool, kind and target.
export type Pool=string;
export type Task={id:string;kind:string;pool:Pool;target:string;priority:number;status:string;payload:Record<string,unknown>;parent_id:string|null;requested_by:string;attempts:number;result:Record<string,unknown>|null;created_at:string};
// In SQL: the work of agents (and people), not the runs of jobs.
export const AGENT_WORK="position('.' in pool)=0";
export const INSTANCE=process.env.PLATFORM_INSTANCE||(process.env.PLATFORM_ROLE||'app')+':'+(process.env.PORT||'');

export async function enqueue(db:Queryable,t:{kind:string;pool:Pool;target:string;priority?:number;payload?:Record<string,unknown>;parentId?:string|null;requestedBy?:string;message?:number}):Promise<{id:string;created:boolean}>{
 const payload=t.payload||{};
 // The application may send a piece of work somewhere else first (work that must wait for other work, say).
 const {redirectWork}=(await installed()).hooks;
 if(redirectWork){const to=await redirectWork(db,{...t,payload});if(to)return enqueue(db,to);}
 // Every task comes from a message: the one the router is delivering, or (asked for directly by a program) one recorded now.
 const mid=t.message??await (await import('./jobs')).record(db,{topic:t.kind,about:t.target,body:payload,from:t.requestedBy||'trigger',priority:t.priority});
 const r=await db.query<{id:string}>(`insert into work_tasks(kind,pool,target,priority,payload,parent_id,requested_by,messages) values ($1,$2,$3,$4,$5::jsonb,$6::uuid,$7,jsonb_build_array($8::bigint))
  on conflict (pool, kind, target) where status = 'queued' do nothing returning id`,[t.kind,t.pool,t.target,t.priority??50,JSON.stringify({...payload,requests:[{by:t.requestedBy||'trigger',at:new Date().toISOString(),...payload}]}),t.parentId||null,t.requestedBy||'trigger',mid]);
 // Arrived while the same work is being processed: it waits as a message of its own (marked, so that before an agent
 // is woken for it the program can see whether the run in progress already covered it).
 if(r.rows[0]&&t.requestedBy!=='retry'&&t.requestedBy!=='continuation')await db.query(`update work_tasks set payload=payload||'{"duringRun":true}'::jsonb where id=$1::uuid
  and exists (select 1 from work_tasks x where x.pool=$4 and x.kind=$2 and x.target=$3 and x.status='running')`,[r.rows[0].id,t.kind,t.target,t.pool]).catch(()=>{});
 if(r.rows[0])return {id:r.rows[0].id,created:true};
 // Already waiting: the new request joins it (and may raise its priority).
 const o=await db.query<{id:string}>(`update work_tasks set priority=greatest(priority,$3), messages=messages||to_jsonb($6::bigint), payload=jsonb_set(payload,'{requests}',coalesce(payload->'requests','[]'::jsonb)||$4::jsonb)
  where kind=$1 and target=$2 and pool=$5 and status = 'queued' returning id`,[t.kind,t.target,t.priority??50,JSON.stringify([{by:t.requestedBy||'trigger',at:new Date().toISOString(),...payload}]),t.pool,mid]);
 if(o.rows[0])return {id:o.rows[0].id,created:false};
 // Only while the previous index is still in place (see schema version 56): the request joins the task in progress.
 const run=await db.query<{id:string}>(`update work_tasks set messages=messages||to_jsonb($5::bigint), payload=jsonb_set(payload,'{requests}',coalesce(payload->'requests','[]'::jsonb)||$3::jsonb)
  where kind=$1 and target=$2 and pool=$4 and status = 'running' returning id`,[t.kind,t.target,JSON.stringify([{by:t.requestedBy||'trigger',at:new Date().toISOString(),...payload}]),t.pool,mid]);
 return {id:run.rows[0]?.id||'',created:false};
}
// The work open on these targets: the most advanced state, when it started, and how many queued tasks are ahead.
export async function openWork(db:Queryable,targets:string[]):Promise<{status:'queued'|'running'|'none';ahead:number;startedAt:string|null}>{
 if(!targets.length)return {status:'none',ahead:0,startedAt:null};
 const r=(await db.query<{status:string;priority:number;created_at:string;started_at:string|null}>(`select status, priority, created_at, started_at from work_tasks
  where target = any($1::text[]) and status in ('queued','running') order by (status='running') desc, priority desc limit 1`,[targets])).rows[0];
 if(!r)return {status:'none',ahead:0,startedAt:null};
 const ahead=r.status==='queued'?Number((await db.query<{n:number}>(`select count(*)::int n from work_tasks where status='queued' and (priority > $1::int or (priority = $1::int and created_at < $2::timestamptz))`,[r.priority,r.created_at])).rows[0]?.n||0):0;
 return {status:r.status as 'queued'|'running',ahead,startedAt:r.started_at?new Date(r.started_at).toISOString():null};
}
// The highest-priority queued task of a pool, leased to this process.
export async function claim(db:Queryable,pool:Pool):Promise<Task|null>{
 // Work whose worker went away (a restart, a crash) and whose lease has run out goes back to wait — or is dropped when
 // the same thing was asked again meanwhile, or failed after three tries — so it does not block what waits behind it.
 await db.query(`update work_tasks t set status=case when t.attempts>=3 then 'failed' when exists (select 1 from work_tasks w where w.pool=t.pool and w.kind=t.kind and w.target=t.target and w.status='queued') then 'cancelled' else 'queued' end,
   worker=null, lease_until=null, finished_at=case when t.attempts>=3 or exists (select 1 from work_tasks w where w.pool=t.pool and w.kind=t.kind and w.target=t.target and w.status='queued') then now() else null end,
   result=coalesce(t.result,'{}'::jsonb)||jsonb_build_object('note','its worker stopped before it ended')
  where t.pool=$1 and t.status='running' and t.lease_until is not null and t.lease_until < now()`,[pool]);
 return (await db.query<Task>(`update work_tasks set status='running', started_at=now(), worker=$2, lease_until=now()+interval '5 minutes', attempts=attempts+1
  where id=(select t.id from work_tasks t where t.pool=$1 and t.status='queued'
    and not exists (select 1 from work_tasks x where x.pool=t.pool and x.kind=t.kind and x.target=t.target and x.status='running')
   order by t.priority desc, t.created_at limit 1 for update skip locked) returning *`,[pool,INSTANCE])).rows[0]??null;
}
export async function renew(db:Queryable,ids:string[]){if(ids.length)await db.query(`update work_tasks set lease_until=now()+interval '5 minutes' where id=any($1::uuid[]) and status='running'`,[ids]);}
export async function finish(db:Queryable,id:string,status:'done'|'failed'|'returned'|'cancelled'|'queued',result:Record<string,unknown>){
 // Back to the queue while the same work was asked again meanwhile: the waiting request takes over (one waiting task
 // per kind and target).
 if(status==='queued'&&(await db.query(`select 1 from work_tasks r join work_tasks w on w.pool=r.pool and w.kind=r.kind and w.target=r.target and w.status='queued' and w.id<>r.id where r.id=$1::uuid limit 1`,[id])).rows.length){status='cancelled';result={...result,note:'the request waiting behind it takes over'};}
 const t=(await db.query<{kind:string;target:string;pool:string;requested_by:string;chain:string|null}>(`update work_tasks set status=$2, result=$3::jsonb, finished_at=case when $2='queued' then null else now() end, worker=null, lease_until=null where id=$1::uuid
  returning kind, target, pool, requested_by, payload->>'chain' chain`,[id,status,JSON.stringify(result)])).rows[0];
 // The outcome is a message too: whoever asked, or any job, can follow up on task.done / task.failed.
 if(t&&(status==='done'||status==='failed'||status==='returned')){const {emit}=await import('./jobs');
  await emit(db as Db,'task.'+(status==='done'?'done':'failed'),{task:id,kind:t.kind,target:t.target,queue:t.pool,agent:t.pool,from:t.requested_by,status,chain:Number(t.chain)||0});}
 if(t&&status!=='queued')await ended(db,id);
}
// ───────────── replies ─────────────
// A request is a message as it lies in one recipient's queue: a row here, with how it stands and what came of it. The
// reply to it is nothing sent anywhere: it is what the request ended with, and whoever waits for it is found by the
// request's id — the one run of a program that paused at a wait(), or the one piece of an agent's work that asked.
// Called whenever a request ends, however it ended.
export async function ended(db:Queryable,id:string):Promise<void>{
 await resume(db,id).catch(e=>console.error('[queue] giving work again failed',(e as Error).message));
 await wake(db,id).catch(e=>console.error('[queue] waking failed',(e as Error).message));
}
const OPEN="('queued','running','waiting')";
// The runs that wait for this request go back to their program's queue when what they wait for is in: every reply, or
// the first when one is enough. (With no id: every waiting run is looked at — the ones whose time ran out among them.)
export async function wake(db:Queryable,id?:string):Promise<number>{
 const ws=(await db.query<{id:string;ids:string[];any:boolean;until:number}>(`select id::text, payload->'waits'->'ids' ids, coalesce((payload->'waits'->>'any')::boolean,false) "any", coalesce((payload->'waits'->>'until')::float8,0) until
  from work_tasks where status='waiting' and ($1::text is null or payload->'waits'->'ids' ? $1)`,[id??null])).rows;
 let woke=0;
 for(const w of ws){const ids=(Array.isArray(w.ids)?w.ids:[]).filter(x=>UUID.test(String(x)));
  const c=(await db.query<{open:number}>(`select count(*) filter (where status in ${OPEN})::int open from work_tasks where id=any($1::uuid[])`,[ids])).rows[0];
  const open=Number(c?.open||0);                                       // (a request that is gone counts as ended: the wait says so)
  if(!(Number(w.until)<=Date.now()||(w.any?open<ids.length:open===0)))continue;
  woke+=(await db.query(`update work_tasks set status='queued' where id=$1::uuid and status='waiting' returning id`,[w.id])).rows.length;}
 if(woke)setTimeout(()=>{void import('./jobs').then(j=>j.dispatch(db as never)).catch(()=>{});},0);
 return woke;
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const short=(v:unknown,n=1200):string=>{const s=typeof v==='string'?v:JSON.stringify(v??null);return (s||'').slice(0,n);};
// How the requests one piece of work made stand now (only its own: `of` is the work that asked).
export async function repliesOf(db:Queryable,of:string,ids:string[]):Promise<{id:string;status:'open'|'done'|'failed';result?:unknown;error?:string}[]>{
 const rows=(await db.query<{id:string;status:string;result:Record<string,unknown>|null;pool:string}>(`select id::text, status, result, pool from work_tasks where id=any($1::uuid[]) and parent_id=$2::uuid`,[ids.filter(x=>UUID.test(x)),of])).rows;
 const by=new Map(rows.map(r=>[r.id,r]));
 return ids.map(id=>{const r=by.get(id);if(!r)return {id,status:'failed' as const,error:'there is no such request of this run'};
  const program=r.pool.includes('.'),res=r.result||{};
  if(r.status==='done')return {id,status:'done' as const,result:program?(res.returned??null):res};
  if(r.status==='queued'||r.status==='running'||r.status==='waiting')return {id,status:'open' as const};
  const stopped=res.stopped as {reason?:string}|undefined,err=res.error as {message?:string;line?:number}|undefined;
  const why=r.status==='cancelled'?'it was cancelled'+(res.note?' ('+short(res.note,300)+')':''):program?(stopped?'it stopped: '+short(stopped.reason,600):err?'line '+(err.line??'?')+': '+short(err.message,600):'it failed'):short(res.summary??res.note??res.error??(r.status==='returned'?'it was given back undone':'it failed'),600);
  return {id,status:'failed' as const,error:why};});
}
// A request is called off by the one that made it, with everything it asked of others in turn: what has not begun, or
// waits, is cancelled; what is being worked on at this moment is left to end (its result then goes nowhere).
export async function cancelDown(db:Queryable,of:string,id:string):Promise<{cancelled:number;running:number}>{
 if(!UUID.test(id)||!(await db.query(`select 1 from work_tasks where id=$1::uuid and parent_id=$2::uuid`,[id,of])).rows.length)throw new Error('There is no request "'+id+'" made by this run.');
 const all=(await db.query<{id:string;status:string}>(`with recursive down(id) as (select $1::uuid union select t.id from work_tasks t join down d on t.parent_id=d.id)
  select t.id::text, t.status from work_tasks t join down d on d.id=t.id`,[id])).rows;
 const off=all.filter(t=>t.status==='queued'||t.status==='waiting').map(t=>t.id);
 if(off.length)await db.query(`update work_tasks set status='cancelled', finished_at=now(), worker=null, lease_until=null, payload=payload-'journal', result=coalesce(result,'{}'::jsonb)||'{"note":"called off by the one that asked"}'::jsonb where id=any($1::uuid[]) and status in ('queued','waiting')`,[off]);
 for(const x of off)await wake(db,x);
 return {cancelled:off.length,running:all.filter(t=>t.status==='running').length};
}
// Work goes on when what it asked for comes back. A piece of work an agent asked for while working on another belongs
// to that other: when it ends, the asker is given its own work again — the same goal, with what was asked and what
// came of it so far (progress) — and decides the next step, or that it is done. A goal is given again a limited number
// of times; what is still open then is said, not chased.
const MAX_ROUNDS=12;
async function resume(db:Queryable,childId:string):Promise<void>{
 const r=(await db.query<{pool:string;kind:string;target:string;status:string;result:Record<string,unknown>|null;payload:Record<string,unknown>;pid:string;ppool:string;pkind:string;ptarget:string;ppayload:Record<string,unknown>;presult:Record<string,unknown>|null;pstatus:string;pparent:string|null;pby:string;ppriority:number}>(
  `select c.pool, c.kind, c.target, c.status, c.result, c.payload, p.id pid, p.pool ppool, p.kind pkind, p.target ptarget, p.payload ppayload, p.result presult, p.status pstatus, p.parent_id pparent, p.requested_by pby, p.priority ppriority
   from work_tasks c join work_tasks p on p.id=c.parent_id where c.id=$1::uuid`,[childId])).rows[0];
 if(!r||r.ppool.includes('.')||r.ppool==='admin')return;                       // (a job's run, or the people: nothing to give again)
 const came={asked:String(r.payload.what??r.payload.title??r.target).slice(0,600),of:r.pool,ended:r.status,said:String(r.result?.summary??(r.pool.includes('.')&&r.result?(r.result.returned!==undefined?JSON.stringify(r.result.returned):JSON.stringify(r.result.stopped??r.result.error??'')):'')).slice(0,1200),at:new Date().toISOString()};
 const {requests:_r,progress:had,round:was,...goal}=r.ppayload as Record<string,unknown>&{progress?:unknown[];round?:number};void _r;
 const round=(Number(was)||0)+1;if(round>MAX_ROUNDS)return;
 const mine=r.pstatus==='running'||!r.presult?.summary?[]:[{you_said:String(r.presult.summary).slice(0,1200)}];
 const waiting=(await db.query<{id:string}>(`select id from work_tasks where pool=$1 and kind=$2 and target=$3 and status='queued' limit 1`,[r.ppool,r.pkind,r.ptarget])).rows[0];
 if(waiting){await db.query(`update work_tasks set payload=jsonb_set(payload,'{progress}',coalesce(payload->'progress','[]'::jsonb)||$2::jsonb) where id=$1::uuid`,[waiting.id,JSON.stringify([came])]);return;}
 const still=Number((await db.query<{n:number}>(`select count(*)::int n from work_tasks where parent_id=$1::uuid and status in ('queued','running')`,[r.pid])).rows[0]?.n||0);
 await enqueue(db,{kind:r.pkind,pool:r.ppool,target:r.ptarget,priority:r.ppriority,parentId:r.pparent,requestedBy:r.pby,
  payload:{...goal,round,progress:[...(Array.isArray(had)?had:[]),...mine,came],...(still?{still_out:still}:{})}});
}
export async function comment(db:Queryable,id:string,by:string,text:string){
 await db.query(`update work_tasks set comments=comments||jsonb_build_array(jsonb_build_object('by',$2::text,'at',now(),'text',$3::text)) where id=$1::uuid`,[id,by,text.slice(0,2000)]);
}
// What is waiting and running, per pool and kind (the manager's and operators' view).
export async function queueState(db:Queryable){
 return (await db.query(`select pool, kind, status, count(*)::int n from work_tasks where status in ('queued','running') or finished_at > now() - interval '1 day' group by 1,2,3 order by 1,2,3`)).rows;
}
