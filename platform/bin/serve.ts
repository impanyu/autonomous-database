import {openDb} from '../open';import {serve} from '../server';import {firstAdmin} from '../access';
// Start the platform on its own:  PLATFORM_DB_URL=postgres://…  PLATFORM_PORT=8080  node dist/serve.mjs
// Without a database address it keeps its database in a folder (PLATFORM_DB_DIR: one machine, no Postgres to run), or
// with neither in memory (to try it out; nothing is kept).
const db=await openDb(process.env.PLATFORM_DB_URL?{}:process.env.PLATFORM_DB_DIR?{dir:process.env.PLATFORM_DB_DIR}:{memory:true});
// node dist/serve.mjs admin-key — a new key for an administrator, for when theirs are lost; then it ends.
if(process.argv[2]==='admin-key'){const {rescueKey}=await import('../access');await firstAdmin(db);const r=await rescueKey(db);console.log('A new key for the administrator "'+r.user+'", shown this once — keep it:\n  '+r.key);await db.close();process.exit(0);}
const key=await firstAdmin(db);
// What it runs on is written down before the first request, so the administrator sees it at once.
await (await import('../resources')).check(db).catch(e=>console.error('[resources]',(e as Error).message));
const {port,close}=await serve(db,{port:Number(process.env.PLATFORM_PORT)||8080,host:process.env.PLATFORM_HOST||'127.0.0.1',runJobs:process.env.PLATFORM_JOBS!=='off'});
console.log('The platform is listening on port '+port+(process.env.PLATFORM_DB_URL?'':' (a database in memory: nothing is kept)')+'.');
if(key)console.log('The first administrator\'s key, shown this once — keep it:\n  '+key);
// Asked to stop (a restart, a new build): take no new requests, let those under way end, then let go of the database.
// A second signal, or twenty seconds, stops it at once.
let stopping=false;
for(const sig of ['SIGTERM','SIGINT'] as const)process.on(sig,()=>{if(stopping)process.exit(1);stopping=true;
 console.log('Stopping ('+sig+'): finishing what is under way.');setTimeout(()=>process.exit(1),20_000).unref();
 void close().then(()=>db.close()).then(()=>process.exit(0),e=>{console.error('[platform] stopping',(e as Error).message);process.exit(1);});});
// A fault nobody caught is written down, not left to end the process without a word.
process.on('unhandledRejection',e=>console.error('[platform] unhandled',e instanceof Error?e.stack||e.message:e));
