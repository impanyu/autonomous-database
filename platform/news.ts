// What is new for one person, read from what the platform already records — nothing is sent and nothing is kept
// for this: the files others shared with them (the change record of the share), and the things they asked for that
// have ended (their own requests: a page they wanted, a program they started, a question to an agent).
import type {Db} from './db';
import type {Caller} from './layers';
type Row=Record<string,unknown>;
const personOf=(c:Caller):string=>c.user||(c.by.startsWith('user:')?c.by.slice(5):'');
const ENDED:Record<string,string>={done:'done',failed:'failed',returned:'sent back',cancelled:'cancelled'};

export async function news(db:Db,c:Caller,a:{days?:unknown;since?:unknown}):Promise<Row>{
 const me=personOf(c);if(!me)throw new Error('This is a person\'s own: what is new for the one who asks.');
 const days=a.days===undefined?14:Number(a.days);if(!Number.isInteger(days)||days<1||days>90)throw new Error('days is how far back to look: a whole number from 1 to 90 (14 when not said).');
 const since=a.since===undefined?null:String(a.since);if(since!==null&&(!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(since)||Number.isNaN(Date.parse(since))))throw new Error('since is a moment as this operation gives them (2027-01-01T08:00:00.000Z): what came after it is counted as new.');
 const by='user:'+me,rows:Row[]=[];
 // files others shared with this person, and still do
 const shared=(await db.query<{id:string;by:string;at:Date;data:Row}>(`select distinct on (c.object_id) c.object_id id, c.by, c.at, o.data from object_changes c join objects o on o.kind='file' and o.id=c.object_id
   where c.kind='file' and c.changes ? 'shared' and c.by<>$1 and c.at > now() - $2::int * interval '1 day' and (o.data->'shared' ? $3 or o.data->'shared' ? 'members') and coalesce(o.data->>'owner','')<>$3 and o.data->>'trashed' is null
   order by c.object_id, c.at desc limit 200`,[by,days,me])).rows;
 for(const s of shared)rows.push({what:'shared',at:new Date(s.at).toISOString(),title:String(s.data.name||s.id),says:String(s.by).replace(/^user:/,'')+' shared this '+(s.data.folder===true?'folder':'file')+' with you',by:String(s.by).replace(/^user:/,''),folder:s.data.folder===true,file:s.id});
 // what this person asked for that has ended
 const ended=(await db.query<{id:string;kind:string;pool:string;target:string;status:string;at:Date;payload:Row;result:Row|null}>(`select id::text, kind, pool, target, status, finished_at at, payload, result from work_tasks
   where requested_by in ($1, 'chat:'||$1) and status in ('done','failed','returned','cancelled') and finished_at > now() - $2::int * interval '1 day' order by finished_at desc limit 100`,[by,days])).rows;
 for(const t of ended){const p=t.payload||{},r=t.result||{},page=p.kind==='page'||String(t.target).startsWith('page:');
  const title=String(p.page_wanted||p.question||p.title||t.target||t.kind).replace(/\s+/g,' ').slice(0,200);
  const told=typeof r.summary==='string'?r.summary:typeof r.says==='string'?r.says:typeof r.error==='string'?r.error:'';
  rows.push({what:page?'page':'request',at:new Date(t.at).toISOString(),title,says:(page?'The page you asked for: ':'What you asked of '+t.pool+': ')+ENDED[t.status]+(told?' — '+told.replace(/\s+/g,' ').slice(0,300):''),ended:t.status,of:t.pool,...(told?{told:told.replace(/\s+/g,' ').slice(0,300)}:{}),request:t.id});}
 rows.sort((x,y)=>String(y.at).localeCompare(String(x.at)));
 return {days,total:rows.length,...(since?{new:rows.filter(r=>String(r.at)>since).length}:{}),rows:rows.slice(0,100)};
}

// The people one may share with, found by a few letters of their id or name: the id and the name and nothing more,
// a few at a time — a way to find a colleague, not a list of everyone.
export async function people(db:Db,c:Caller,a:{q?:unknown}):Promise<Row>{
 const me=personOf(c);if(!me)throw new Error('This is a person\'s own: those they may share with.');
 const q=typeof a.q==='string'?a.q.trim().toLowerCase():'';if(q.length<2||q.length>60)throw new Error('q is a few letters of a person\'s id or name: two at least.');
 const like='%'+q.replace(/[\\%_]/g,m=>'\\'+m)+'%';
 const rows=(await db.query<{id:string;name:string|null}>(`select id, data->>'name' name from objects where kind='user' and id<>$1 and coalesce(data->>'status','')<>'suspended' and (lower(id) like $2 or lower(coalesce(data->>'name','')) like $2)
   order by (lower(id) like $3 or lower(coalesce(data->>'name','')) like $3) desc, id limit 8`,[me,like,like.slice(1)])).rows;
 return {q,rows:rows.map(r=>({id:r.id,name:r.name||r.id}))};
}
