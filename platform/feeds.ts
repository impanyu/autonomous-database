import type {Db,Row} from './db';import type {Caller} from './layers';
// Feeds: how a class of the data layer gets its data from the sources. A source (the source layer) only knows how to be
// asked; which class its rows become, which column is which field, which column names the object, how often — that
// is said here, by the data layer, one feed per (class, source operation). A class may have many feeds (several
// sources filling one class), and one source operation may feed many classes.
//
// Running a feed is the same step as taking in a file (import.ts takeRows): objects not there are made, those there
// are changed where they differ, the same rows again change nothing; every change says which source it came from.
// A feed that is off does not run by itself; it can still be run by hand. A source on trial feeds at most 200 rows at a time. When a feed last ran is kept beside it (feed_runs), not in
// the feed itself, so running it does not make a new version of what the data layer wrote.
const EVERY=/^(\d{1,4})(m|h|d)$/;
const msOf=(every:string):number=>{const m=EVERY.exec(every);return m?Number(m[1])*({m:60_000,h:3600_000,d:86400_000})[m[2] as 'm'|'h'|'d']:0;};
export async function checkFeed(db:Db,c:Caller,next:Row):Promise<void>{
 const o=await import('./objects');
 const k=await o.describe(db,c,{name:String(next.class||'')}).catch(()=>null) as {class:string;layer:string;by:string;fields:{key:string;type?:string}[]}|null;
 if(!k)throw new Error('class names the class this feed fills (no class "'+String(next.class||'')+'").');
 if(k.layer!=='data'&&k.layer!=='refine')throw new Error('A feed fills a class of the data layer; "'+k.class+'" is of the '+k.layer+' layer.');
 const from=next.from!==undefined&&next.from!==null&&String(next.from)!=='';
 if(from===(next.source!==undefined&&next.source!==null&&String(next.source)!==''))throw new Error('A feed takes from a source ({source, operation}) or from what the refinery worked out ({from: "<class>"}): name one of the two.');
 if(from){
  const fk=await o.describe(db,c,{name:String(next.from)}).catch(()=>null) as {class:string;layer:string}|null;
  if(!fk)throw new Error('from names a class of the refinery (no class "'+String(next.from)+'").');
  if(fk.layer!=='refine')throw new Error('from names a class of the refine layer — what was worked out; "'+fk.class+'" is of the '+fk.layer+' layer.');
  if(k.layer!=='data')throw new Error('What the refinery worked out is fed into a class of the data layer; "'+k.class+'" is of the '+k.layer+' layer.');
  for(const x of ['operation','params','connection'])if(next[x]!==undefined&&next[x]!==null&&next[x]!=='')throw new Error(x+' belongs to a feed from a source; this one takes from the class "'+fk.class+'".');
  if(next.where!==undefined&&next.where!==null){if(typeof next.where!=='object'||Array.isArray(next.where))throw new Error('where is an object, as list takes it: {"kind": "trend"}.');
   try{await o.list(db,c,{class:fk.class,where:next.where as Row,limit:1} as never);}catch(e){throw new Error('where cannot be read: '+(e as Error).message);}}
  if(next.removes===true&&next.match)throw new Error('removes is for a feed that names its objects itself (no match).');
 }else{
  for(const x of ['where','removes'])if(next[x]!==undefined&&next[x]!==null&&next[x]!==false)throw new Error(x+' belongs to a feed from a class of the refinery ({from}).');
  const s=await o.get(db,c,{class:'source',id:String(next.source||'')}).catch(()=>null) as Row|null;
  if(!s)throw new Error('source names the source it asks (no source "'+String(next.source||'')+'"; source.list({}) lists them).');
  const ops=(s.operations||{}) as Record<string,{params?:{name:string}[]}>;const op=ops[String(next.operation||'')];
  if(!op)throw new Error('operation is one of the source\'s operations: '+(Object.keys(ops).sort().join(', ')||'(it has none yet)')+'.');
  if(next.params!==undefined&&next.params!==null){if(typeof next.params!=='object'||Array.isArray(next.params))throw new Error('params is an object: {"year": 2026}.');
   for(const p of Object.keys(next.params as Row))if(!(op.params||[]).some(x=>x.name===p))throw new Error('The operation has no parameter "'+p+'". Its parameters: '+((op.params||[]).map(x=>x.name).join(', ')||'(none)')+'.');}
  if((s as Row).per_user!==true&&next.connection)throw new Error('The source "'+String(next.source)+'" is not asked per user: leave connection out.');
 }
 if(next.map!==undefined&&next.map!==null){if(typeof next.map!=='object'||Array.isArray(next.map))throw new Error('map is an object, field ← column: {"name": "title"}.');
  for(const f of Object.keys(next.map as Row))if(!k.fields.some(x=>x.key===f))throw new Error('map names "'+f+'", which is not a field of '+k.class+'.');}
 if(next.match!==undefined&&next.match!==null&&String(next.match)!==''&&!k.fields.some(x=>x.key===String(next.match)))throw new Error('match names the field the key column is matched against; "'+String(next.match)+'" is not a field of '+k.class+'.');
 if(next.refs!==undefined&&next.refs!==null){if(typeof next.refs!=='object'||Array.isArray(next.refs))throw new Error('refs is an object: {"country": {"by": "iso2"}} — the ref field, and the field of the class it points to that the source gives.');
  for(const f of Object.keys(next.refs as Row))if(!(k.fields as {key:string;type?:string}[]).some(x=>x.key===f&&x.type==='ref'))throw new Error('refs names "'+f+'", which is not a ref field of '+k.class+'.');}
 if(next.every!==undefined&&next.every!==null&&String(next.every)!==''&&!msOf(String(next.every)))throw new Error('every is how often it runs: "30m", "6h", "1d" — or leave it out to run it by hand.');
 if(next.status!==undefined&&next.status!==null&&!['on','off'].includes(String(next.status)))throw new Error('status is on or off.');
}
export async function run(db:Db,c:Caller,a:{id?:unknown;dry?:unknown;reason?:unknown}):Promise<Row>{
 const o=await import('./objects');const {ask}=await import('./sources');const {takeRows,idOf}=await import('./import');
 const f=await o.get(db,c,{class:'feed',id:String(a.id||'')}) as Row|null;if(!f)throw new Error('No feed "'+String(a.id||'')+'". feed.list({}) lists the feeds.');
 const started=new Date().toISOString();let result:Row;
 try{
  if(f.from){
   // What the refinery worked out comes in like a source's rows. Who may read what was read limits who may read what is made of it.
   const cc:Caller={...c,seen:c.seen??{readers:null}};const rows:Row[]=[];
   for(let off=0;off<50_000;off+=500){const got=await o.list(db,cc,{class:String(f.from),...(f.where?{where:f.where as Row}:{}),sort:'id',limit:500,offset:off} as never) as {rows:Row[]};rows.push(...got.rows);if(got.rows.length<500)break;}
   const flat=rows.map(r=>{const out:Row={};for(const [k2,v] of Object.entries(r)){if(['version','updated_at','updated_by','readers','writers'].includes(k2))continue;out[k2]=v;
     if(v&&typeof v==='object'&&!Array.isArray(v))for(const [k3,x] of Object.entries(v as Row))out[k2+'.'+k3]=x;}return out;});
   const columns=[...new Set(flat.flatMap(r=>Object.keys(r)))];const key=String(f.key||'id');
   const taken=rows.length?await takeRows(db,cc,{class:String(f.class),table:{format:'json',columns,rows:flat.map(r=>Object.fromEntries(columns.map(k2=>[k2,r[k2]??null])))},key,map:f.map||undefined,match:f.match||undefined,refs:f.refs||undefined,...(f.create===false?{create:false}:{}),
    reason:String(a.reason||'fed from what the refinery worked out'),dry:a.dry===true,origin:'from the class '+f.from+'; feed '+f.id,numbered:String(f.from)}):{class:f.class,rows:0,created:0,updated:0,same:0,failed:[]};
   let removed=0;
   if(f.removes===true&&!f.match){const keep=new Set(flat.map(r=>idOf(r[key])));
    for(let off=0;off<200_000;){const had=await o.list(db,cc,{class:String(f.class),fields:[],sort:'id',limit:500,offset:off} as never) as {rows:Row[]};let gone=0;
     for(const x of had.rows)if(!keep.has(String(x.id))){if(a.dry!==true){await o.remove(db,cc,{class:String(f.class),id:String(x.id),reason:'no longer among what the feed '+f.id+' takes from '+f.from});gone++;}removed++;}
     if(had.rows.length<500)break;off+=500-gone;}}
   result={ok:true,feed:f.id,from:f.from,...taken,...(f.removes===true?{removed}:{})};
  }else{
  // A feed of a source asked per user that names no account is a pattern: every connected account gets a feed of its
  // own ("<feed>.<user>"), made when it is missing, and running the pattern runs them all.
  {const ps=await o.get(db,c,{class:'source',id:String(f.source)}) as Row|null;
   if(ps&&ps.per_user===true&&!f.connection){const sp=await spread(db,c,f,{dry:a.dry===true});
    result={ok:!sp.ran.some(r=>r.problem),feed:f.id,source:f.source,operation:f.operation,pattern:true,accounts:sp.accounts,made:sp.made,ran:sp.ran,created:sp.ran.reduce((n,r)=>n+(Number(r.created)||0),0),updated:sp.ran.reduce((n,r)=>n+(Number(r.updated)||0),0),same:sp.ran.reduce((n,r)=>n+(Number(r.same)||0),0),failed:[],
     ...(sp.accounts?{}:{note:'No account is connected at "'+String(f.source)+'" yet: a user connects their own (connection.connect), and this feed then takes in what is theirs.'}),...(sp.ran.some(r=>r.problem)?{problem:sp.ran.filter(r=>r.problem).map(r=>r.feed+': '+r.problem).join('; ')}:{})};
    if(!a.dry)await db.query(`insert into feed_runs(feed,at,ok,result,failures) values ($1,$2,$3,$4::jsonb,case when $3 then 0 else 1 end) on conflict (feed) do update set at=excluded.at, ok=excluded.ok, result=excluded.result, failures=case when excluded.ok then 0 else feed_runs.failures+1 end`,[String(f.id),started,result.ok===true,JSON.stringify(result)]);
    return result;}}
  // through a feed the rows go into objects that are their owner's alone, and are not handed to the caller
  const got=await ask(db,c,{id:f.source,operation:f.operation,params:f.params,limit:1,...(f.connection?{connection:f.connection}:{})},{feed:true});const owner=(got as Row).readers as string[]|undefined,whose=(got as Row).owner as string|undefined;
  const src=await o.get(db,c,{class:'source',id:String(f.source)}) as Row|null;if(!src)throw new Error('The feed\'s source "'+String(f.source)+'" is not here any more: source.install({ids: ["'+String(f.source)+'"]}) brings a library source back.');
  const trial=String(src.status||'trial')==='trial';
  const table=trial&&got.table.rows.length>200?{...got.table,rows:got.table.rows.slice(0,200)}:got.table;
  const taken=await takeRows(db,c,{class:String(f.class),table,key:f.key||undefined,map:f.map||undefined,match:f.match||undefined,refs:f.refs||undefined,...(f.create===false?{create:false}:{}),...(owner?{readers:owner}:{}),...(whose?{prefix:whose+':'+String(f.source)+':'}:{}),reason:String(a.reason||'fed from the source'),dry:a.dry===true,
   origin:'from the source '+f.source+', '+f.operation+'; feed '+f.id+(got.licence?'; licence: '+got.licence:''),numbered:String(f.source)+'.'+String(f.operation)});
  result={ok:true,feed:f.id,source:f.source,operation:f.operation,url:got.url,fetched_at:got.fetched_at,licence:got.licence,...taken,...(trial&&got.table.rows.length>200?{trial:'The source is on trial: 200 of '+got.table.rows.length+' rows were taken. Turn the source on to take them all.'}:{})};
  // nothing taken and rows refused: the feed did not work, and says why
  {const t=taken as Row,bad=(t.failed as Row[]|undefined)||[];if(bad.length&&!(Number(t.created)||Number(t.updated)||Number(t.same)))result={...result,ok:false,problem:'None of the '+String(t.rows)+' rows was taken: '+String(bad[0].error)};}
  }
 }catch(e){result={ok:false,feed:f.id,...(f.from?{from:f.from}:{source:f.source,operation:f.operation}),problem:String((e as Error).message)};}
 if(!a.dry)await db.query(`insert into feed_runs(feed,at,ok,result,failures) values ($1,$2,$3,$4::jsonb,case when $3 then 0 else 1 end) on conflict (feed) do update set at=excluded.at, ok=excluded.ok, result=excluded.result, failures=case when excluded.ok then 0 else feed_runs.failures+1 end`,[String(f.id),started,result.ok===true,JSON.stringify(result)]);
 return result;
}
// The feeds whose time has come are run, oldest first; one that fails is told and does not stop the others.
export async function runDue(db:Db,c:Caller,a:{limit?:unknown}={}):Promise<Row>{
 const o=await import('./objects');const every:Row[]=[];            // all of them, however many there are
 for(let offset=0;;offset+=500){const page=((await o.list(db,c,{class:'feed',limit:500,offset,sort:'id'} as never)) as {rows:Row[]}).rows;every.push(...page);if(page.length<500)break;}
 const feeds=every.filter(f=>String(f.status||'on')==='on'&&msOf(String(f.every||'')));
 const last=new Map((await db.query<{feed:string;at:Date}>('select feed, at from feed_runs')).rows.map(r=>[r.feed,new Date(r.at).getTime()]));
 const due=feeds.filter(f=>Date.now()-(last.get(String(f.id))||0)>=msOf(String(f.every))).sort((x,y)=>(last.get(String(x.id))||0)-(last.get(String(y.id))||0)).slice(0,Math.min(50,Math.max(1,Number(a.limit)||10)));
 const ran:Row[]=[];for(const f of due){const r=await run(db,c,{id:f.id});ran.push(r.ok?{feed:f.id,created:r.created,updated:r.updated,same:r.same,failed:(r.failed as unknown[]).length}:{feed:f.id,problem:r.problem});}
 return {feeds:feeds.length,due:due.length,ran,failed:ran.filter(r=>r.problem).map(r=>r.feed)};
}
export async function state(db:Db,a:{id?:unknown}):Promise<Row>{
 const rows=(await db.query<Row>(`select feed, at, ok, failures, result from feed_runs${a.id?' where feed = $1':''} order by at desc limit 500`,a.id?[String(a.id)]:[])).rows;
 return {rows:rows.map(r=>({...r,at:r.at instanceof Date?r.at.toISOString():r.at}))};
}

// The feeds of the accounts of one pattern: made where missing (one a connection, without a timer of their own — the
// pattern's timer runs them), then run. only: one connection (when a user has just connected).
export async function spread(db:Db,c:Caller,f:Row,o2:{dry?:boolean;only?:string}={}):Promise<{accounts:number;made:string[];ran:Row[]}>{
 const o=await import('./objects');
 const conns=(await db.query<{id:string;data:Row}>(`select id, data from objects where kind='connection' and data->>'source'=$1 and data->>'status'='on' order by id`,[String(f.source)])).rows.filter(r=>!o2.only||r.id===o2.only);
 const made:string[]=[],ran:Row[]=[];
 for(const conn of conns){const id=String(f.id)+'.'+String(conn.data.user);
  if(!(await db.query(`select 1 from objects where kind='feed' and id=$1`,[id])).rows.length){if(o2.dry)continue;
   const {id:_i,version:_v,updated_at:_u,updated_by:_b,every:_e,note:_n,readers:_r,writers:_w,...rest}=f;void _i;void _v;void _u;void _b;void _e;void _n;void _r;void _w;
   await o.create(db,c,{class:'feed',id,data:{...rest,connection:conn.id,note:'The account '+conn.id+' of the feed '+String(f.id)+'.'},reason:'the account '+conn.id+' is connected'});made.push(id);}
  const r=await run(db,c,{id,dry:o2.dry});ran.push(r.ok?{feed:id,created:r.created,updated:r.updated,same:r.same}:{feed:id,problem:r.problem});}
 return {accounts:conns.length,made,ran};
}
// When a user connects an account: every pattern of that source takes in what is theirs.
export async function spreadFor(db:Db,c:Caller,source:string,connection:string):Promise<string[]>{
 const o=await import('./objects');const out:string[]=[];
 const pats=((await o.list(db,c,{class:'feed',where:{source},limit:200} as never)) as {rows:Row[]}).rows.filter(f=>!f.connection&&!f.from);
 for(const f of pats){try{const sp=await spread(db,c,f,{only:connection});out.push(...sp.ran.map(r=>String(r.feed)));}catch{/* the pattern's own run tells it */}}
 return out;
}
