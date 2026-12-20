import {randomBytes} from 'node:crypto';
import type {Db} from './db';import type {Caller} from './layers';import {shell} from './shell';
// The platform as a set of tools for an agent from outside (the Model Context Protocol, over POST /mcp): the same
// three things the other doors offer — what classes there are, one method of one class, a script — as the user whose
// key is sent. It gives an agent nothing a person with that key does not have.
const VERSIONS=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];   // (several messages in one request are taken, as the earlier versions allow)
type Msg={jsonrpc?:unknown;id?:unknown;method?:unknown;params?:unknown};
const TOOLS=(scripts:boolean)=>[
 {name:'classes',description:'What classes this key reaches, each with its layer and what it means; with name, one class in full: its fields, its methods and how each is called. Start here.',
  inputSchema:{type:'object',properties:{name:{type:'string',description:'A class to describe in full, for example "city".'}}}},
 {name:'call',description:'Call one method of one class: "<class>.<method>" with its arguments. Every class has get {id}, list {where, q, sort, limit, offset, fields, count, group, agg} and history {id}; those that may write it also create {id, data, reason}, update {id | where, data, reason}, delete {id | where, reason}, restore, import. Every write names its reason.',
  inputSchema:{type:'object',properties:{method:{type:'string',description:'For example "city.list".'},args:{type:'object',description:'The arguments of the method.'}},required:['method']}},
 ...(scripts?[{name:'run',description:'Run a script in the platform\'s language (written like JavaScript: let, if, for … of, functions; it can only call methods of the classes this key reaches — <class>.<method>({…}) — and return a value). Use it for several calls in one go. Its answer names the run: task.undo({id: <run>, reason}) takes back everything it changed.',
  inputSchema:{type:'object',properties:{source:{type:'string',description:'The script, for example: return city.list({limit: 3}).rows'},args:{description:'Read in the script as args.'}},required:['source']}}]:[]),
];
const text=(v:unknown,isError=false)=>({content:[{type:'text',text:typeof v==='string'?v:JSON.stringify(v??null)}],...(isError?{isError:true}:{})});
// One message in, one answer out (null for a notification, which has no answer).
export async function mcp(db:Db,caller:Caller,m:Msg):Promise<Record<string,unknown>|null>{
 const id=m.id,answer=(result:unknown)=>({jsonrpc:'2.0',id,result}),refuse=(code:number,message:string)=>({jsonrpc:'2.0',id:id??null,error:{code,message}});
 if(m.jsonrpc!=='2.0'||typeof m.method!=='string')return refuse(-32600,'This door speaks the Model Context Protocol: JSON-RPC 2.0 messages such as {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}.');
 if(id===undefined)return null;                                          // a notification: nothing is answered
 if(id===null)return refuse(-32600,'A request has an id that is a text or a number; a message without one is a notification.');
 const p=(m.params&&typeof m.params==='object'&&!Array.isArray(m.params)?m.params:{}) as Record<string,unknown>;
 const scripts=caller.writes.length>0;
 switch(m.method){
  case 'initialize':return answer({protocolVersion:VERSIONS.includes(String(p.protocolVersion))?p.protocolVersion:VERSIONS[0],capabilities:{tools:{}},serverInfo:{name:'autonomous-database',title:'Autonomous Database',version:'1'},
   instructions:'A data platform: classes of objects, each with methods. Call classes first to see what this key reaches, then call (one method) or run (a script). You act as '+caller.by+(caller.readonly?', with a key that only reads':'')+'. Every write needs a reason and is kept as a version that can be taken back.'});
  case 'ping':return answer({});
  case 'tools/list':return answer({tools:TOOLS(scripts)});
  case 'tools/call':{const name=String(p.name||''),a=(p.arguments&&typeof p.arguments==='object'&&!Array.isArray(p.arguments)?p.arguments:{}) as Record<string,unknown>;
   const o=await import('./objects');
   try{
    if(name==='classes')return answer(text(await o.describe(db,caller,{name:typeof a.name==='string'&&a.name?a.name:undefined})));
    if(name==='call'){const method=String(a.method||'');if(!/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/.test(method))return answer(text('method is "<class>.<method>", for example "city.list".',true));
     return answer(text(await o.callTool(db,caller,method,(a.args&&typeof a.args==='object'&&!Array.isArray(a.args)?a.args:{}) as Record<string,unknown>)));}
    if(name==='run'&&scripts){if(typeof a.source!=='string'||!a.source.trim())return answer(text('Send the script as source.',true));
     const run='run_'+randomBytes(9).toString('base64url');const r=await shell(db,caller,a.source,{args:(a.args??null) as never,task:run});
     return answer(text(r.ok?{result:r.returned??null,prints:r.prints,calls:r.calls,run}:{error:r.stopped?'Stopped: '+r.stopped.reason:'Line '+(r.error?.line??'?')+': '+(r.error?.message??'failed'),prints:r.prints,calls:r.calls,run},!r.ok));}
    return refuse(-32602,'There is no tool "'+name+'". Tools: '+TOOLS(scripts).map(t=>t.name).join(', ')+'.');
   }catch(e){const er=e as Error&{code?:unknown;severity?:unknown};
    // A refusal is the platform's own words, for the agent to act on; a fault inside is not told (the server logs it).
    if(!(e instanceof Error)||e instanceof TypeError||e instanceof RangeError||e instanceof ReferenceError||e instanceof SyntaxError||typeof er.severity==='string'||(typeof er.code==='string'&&/^(E[A-Z]+|[0-9A-Z]{5})$/.test(er.code)))throw e;
    return answer(text(er.message,true));}}
  default:return refuse(-32601,'"'+m.method+'" is not offered here: this door has tools only (initialize, tools/list, tools/call, ping).');
 }
}
