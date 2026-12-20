import type {Db,Queryable,Row} from './db';import {migratePlatform} from './schema';
// Opening a database for the platform when it runs on its own: PostgreSQL by its address, or Postgres in memory
// (for trying it out and for tests). An application that brings its own database gives the platform that one instead.
// numeric and bigint come back as numbers on both.
const NUMERIC=1700,INT8=20;const toNumber=(v:string)=>Number(v);
export async function openDb(o:{url?:string;memory?:boolean;dir?:string}={}):Promise<Db>{
 let url=o.memory?undefined:o.url??process.env.PLATFORM_DB_URL;let db:Db;let after:(()=>Promise<void>)|null=null;
 // The suites ask for a database in memory. With PLATFORM_TEST_DB_URL they get a real PostgreSQL instead: a database
 // of its own for each, made now and dropped when it is closed — so the same tests check what production runs on.
 if(o.memory&&process.env.PLATFORM_TEST_DB_URL){const {default:pg}=await import('pg');const admin=process.env.PLATFORM_TEST_DB_URL;
  const name='adbt_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  const run=async(sql:string)=>{const c=new pg.Client({connectionString:admin});await c.connect();try{await c.query(sql);}finally{await c.end();}};
  await run('create database '+name);const u=new URL(admin);u.pathname='/'+name;url=u.toString();after=()=>run('drop database if exists '+name+' with (force)').catch(()=>{});}
 if(url){
  const {default:pg}=await import('pg');const builtin=pg.types;
  const types={getTypeParser:((oid:number,format?:'text'|'binary')=>oid===NUMERIC||oid===INT8?toNumber:builtin.getTypeParser(oid,format as 'text')) as never};
  const pool=new pg.Pool({connectionString:url,max:Number(process.env.PLATFORM_DB_POOL)||10,idleTimeoutMillis:30_000,types});
  // An idle connection the database dropped (a restart, a failover) is written down, and the next query takes a new one.
  pool.on('error',e=>console.error('[platform] database',e.message));
  db={kind:'postgres',query:async<T=Row>(sql:string,params?:unknown[])=>({rows:(await pool.query(sql,params as never[])).rows as T[]}),
   tx:async<T>(fn:(q:Queryable)=>Promise<T>)=>{const c=await pool.connect();
    try{await c.query('begin');const r=await fn({query:async<U=Row>(sql:string,params?:unknown[])=>({rows:(await c.query(sql,params as never[])).rows as U[]})});await c.query('commit');return r;}
    catch(e){await c.query('rollback').catch(()=>{});throw e;}finally{c.release();}},
   close:async()=>{await pool.end();if(after)await after();}};
 }else{
  const {PGlite}=await import('@electric-sql/pglite');const options={parsers:{[NUMERIC]:toNumber,[INT8]:toNumber}};
  const lite=o.dir?await PGlite.create(o.dir,options):await PGlite.create(options);
  db={kind:'pglite',query:async<T=Row>(sql:string,params?:unknown[])=>({rows:(await lite.query(sql,params as never[])).rows as T[]}),
   tx:<T>(fn:(q:Queryable)=>Promise<T>)=>lite.transaction(t=>fn({query:async<U=Row>(sql:string,params?:unknown[])=>({rows:(await t.query(sql,params as never[])).rows as U[]})})) as Promise<T>,
   close:()=>lite.close()};
 }
 await migratePlatform(db);return db;
}
