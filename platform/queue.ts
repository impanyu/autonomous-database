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
  await emit(db as Db,'task.'+(status==='done'?'done':'failed'),{task:id,kind:t.kind,target:t.target,queue:t.pool,agent:t.pool,from:t.requested_by,status,chain:Number(t.chain)||0});
  await resume(db,id);}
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
 const came={asked:String(r.payload.what??r.payload.title??r.target).slice(0,600),of:r.pool,ended:r.status,said:String(r.result?.summary??'').slice(0,1200),at:new Date().toISOString()};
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
