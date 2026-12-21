import type {Db} from './db';import {authored} from './db';import type {Caller,Layer} from './layers';import {LAYERS} from './layers';
import {run,type RunResult,type Value,type Budget} from './language/interpreter';
// The shell: the one way anyone — a person, a program, an agent — talks to the platform. What is sent is a text in
// the platform's language; it runs as the caller, so it reaches exactly the classes and methods the caller's layers
// reach, and nothing else exists for it. Every write it makes is recorded under the caller's name.
export async function shell(db:Db,caller:Caller,source:string,o:{args?:Value;budget?:Partial<Budget>;task?:string;outside?:boolean}={}):Promise<RunResult>{
 const {callTool,scriptTools,methodParams}=await import('./objects');const {getJob}=await import('./jobs');
 const layers=caller.writes.filter(l=>LAYERS.includes(l as Layer)) as Layer[];
 // (the conversation, chat.ts, runs a script for a person from outside too: it reaches only what is open to them)
 if(!layers.length&&!o.outside)throw new Error('The shell is for those who work in a layer; from outside, call a method of a class you may use.');
 const tools=layers.length?[...new Set((await Promise.all((layers.includes('work')?['work' as Layer]:layers).map(l=>scriptTools(db,l)))).flat())]
  :await (async()=>{const ops=(await (await import('./application')).installed()).operations;return Object.keys(ops).filter(n=>ops[n].personal&&ops[n].reads);})();
 // One caller for the whole run: it remembers what the run has read, which bounds who may read what it writes.
 const c:Caller={...caller,seen:caller.seen??{readers:null},...(o.task?{task:o.task}:{})};
 const plain=(v:unknown):Value=>v===undefined?null:JSON.parse(JSON.stringify(v));
 const done=await authored({by:caller.by,...(o.task?{task:o.task}:{})},()=>run(source,{tools,
  call:async(tool,args)=>plain(await callTool(db,c,tool,(args&&typeof args==='object'&&!Array.isArray(args)?args:{}) as Record<string,unknown>)),
  job:async id=>(await getJob(db,id))?.script??null,params:tool=>methodParams(db,tool)},{args:o.args??null,budget:o.budget}));
 // What a run returns is sent as JSON: a value that holds itself cannot be.
 if(done.ok){try{JSON.stringify(done.returned);}catch{return {...done,ok:false,returned:undefined,error:{line:0,message:'What the script returns holds itself: return a plain value.'}} as RunResult;}}
 return done;
}
