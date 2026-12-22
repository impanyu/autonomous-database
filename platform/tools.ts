// Tools outside: the one door to what other people's software can do. A server of tools (a resource of kind tools,
// set up by an administrator) is spoken to in the Model Context Protocol over https; what it offers is listed
// (tool.list) and called (tool.call) by name, like the platform's own tools. Whatever such a tool is, it is reached
// this one way — the platform holds no code for any of them.
// What is sent leaves the platform. So a run that has read objects that name their readers sends nothing out, and
// what comes back is material: text or values, never instructions.
import type {Db,Row} from './db';import type {Caller} from './layers';
type Server={id:string;where:string;key_name?:string;status?:string;limit?:{calls_per_day?:number};settings?:{allow?:string[];timeout_ms?:number}};
type Offered={name:string;means:string;args:unknown};
const PROTOCOL='2025-06-18',MAX=2_000_000;
export function checkTools(next:Row):void{
 let u:URL;try{u=new URL(String(next.where||''));}catch{throw new Error('where is the https address of the tool server, for example https://tools.example.org/mcp.');}
 const loop=process.env.PLATFORM_LOCAL_SOURCES==='on'&&u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname);
 if(u.protocol!=='https:'&&!loop)throw new Error('A tool server is reached over https.');
 const s=next.settings as Row|undefined;if(s&&s.allow!==undefined&&(!Array.isArray(s.allow)||s.allow.some(x=>typeof x!=='string')))throw new Error('settings.allow is the list of tools that may be called: ["name", …].');
}
async function servers(db:Db):Promise<Server[]>{
 return (await db.query<{id:string;data:Row}>(`select id, data from objects where kind='resource' and data->>'kind'='tools' and coalesce(data->>'status','on')<>'off' order by id`)).rows.map(r=>({id:r.id,...(r.data as object)} as Server));
}
// One conversation with a server: it is greeted, then asked. An answer comes as JSON or as a stream of events.
type Session={id?:string;at:number;tools?:Offered[]};
const sessions=new Map<string,Session>();
async function rpc(s:Server,sess:Session,method:string,params:Row|undefined,note=false):Promise<Row>{
 const {send,publicHost}=await import('./sources');const u=new URL(s.where);await publicHost(u);
 const key=s.key_name?process.env[s.key_name]:undefined;if(s.key_name&&!key)throw new Error('its key ('+s.key_name+') is not set where the platform was started');
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),Math.min(300_000,s.settings?.timeout_ms||60_000));
 try{
  const r=await send(u,{method:'POST',signal:ctl.signal,headers:{'content-type':'application/json',accept:'application/json, text/event-stream','mcp-protocol-version':PROTOCOL,...(sess.id?{'mcp-session-id':sess.id}:{}),...(key?{authorization:'Bearer '+key}:{})},
   body:JSON.stringify({jsonrpc:'2.0',...(note?{}:{id:1}),method,...(params?{params}:{})})});
  const sid=r.headers.get('mcp-session-id');if(sid)sess.id=sid;
  if(note)return {};
  if(r.status===404&&sess.id){sess.id=undefined;throw Object.assign(new Error('its session ended'),{again:true});}
  if(!r.ok)throw new Error('it answered '+r.status+(r.status===401||r.status===403?' (its key is refused)':''));
  const buf=Buffer.from(await r.arrayBuffer());if(buf.length>MAX)throw new Error('its answer is larger than '+MAX+' bytes');
  const text=buf.toString('utf8');let msg:Row|null=null;
  if(String(r.headers.get('content-type')||'').includes('text/event-stream')){
   for(const ev of text.split(/\r?\n\r?\n/)){const data=ev.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');if(!data)continue;
    try{const m=JSON.parse(data) as Row;if(m.id===1&&(m.result!==undefined||m.error!==undefined)){msg=m;break;}}catch{/* not a message */}}
  }else{try{msg=JSON.parse(text) as Row;}catch{msg=null;}}
  if(!msg)throw new Error('its answer was not understood');
  if(msg.error)throw new Error('it refused: '+String((msg.error as Row).message||'').slice(0,300));
  return (msg.result||{}) as Row;
 }catch(e){throw (e as Error).name==='AbortError'?new Error('it did not answer in time'):e;}finally{clearTimeout(timer);}
}
async function open(s:Server):Promise<Session>{
 const key=s.id+'|'+s.where;const had=sessions.get(key);if(had&&Date.now()-had.at<600_000)return had;
 const sess:Session={at:Date.now()};
 await rpc(s,sess,'initialize',{protocolVersion:PROTOCOL,capabilities:{},clientInfo:{name:'autonomous-database',version:'1'}});
 await rpc(s,sess,'notifications/initialized',undefined,true).catch(()=>undefined);
 sessions.set(key,sess);return sess;
}
async function offered(s:Server):Promise<Offered[]>{
 const sess=await open(s);if(sess.tools)return sess.tools;
 const all:Offered[]=[];let cursor:unknown;
 for(let page=0;page<20;page++){const r=await rpc(s,sess,'tools/list',cursor?{cursor}:undefined);
  for(const t of (Array.isArray(r.tools)?r.tools:[]) as Row[])if(typeof t.name==='string')all.push({name:t.name,means:String(t.description||'').slice(0,600),args:t.inputSchema??null});
  cursor=r.nextCursor;if(!cursor)break;}
 const allow=s.settings?.allow;sess.tools=allow?all.filter(t=>allow.includes(t.name)):all;return sess.tools;
}
export async function list(db:Db,_c:Caller,a:{resource?:unknown;q?:unknown}={}):Promise<Row>{
 const all=(await servers(db)).filter(s=>!a.resource||s.id===String(a.resource));
 if(a.resource!==undefined&&a.resource!==null&&typeof a.resource!=='string')throw new Error('resource names one tool server: a word.');
 if(a.resource&&!all.length)throw new Error('There is no tool server "'+String(a.resource)+'" that is on. An administrator adds one: a resource of kind tools.');
 const words=String(a.q||'').toLowerCase().split(/\s+/).filter(Boolean);const rows:Row[]=[],problems:Row[]=[];
 for(const s of all){try{for(const t of await offered(s))if(!words.length||words.every(w=>(t.name+' '+t.means).toLowerCase().includes(w)))rows.push({resource:s.id,name:t.name,means:t.means,args:t.args});}
  catch(e){sessions.delete(s.id+'|'+s.where);problems.push({resource:s.id,problem:(e as Error).message});}}
 return {total:rows.length,rows:rows.slice(0,300),...(problems.length?{problems}:{}),...(!all.length?{note:'No tool server is set up. An administrator adds one: resource.create({id, data: {kind: "tools", where: "https://…/mcp", key_name?}}).'}:{})};
}
export async function call(db:Db,c:Caller,a:{resource?:unknown;name?:unknown;args?:unknown}):Promise<Row>{
 const s=(await servers(db)).find(x=>x.id===String(a.resource||''));if(!s)throw new Error('There is no tool server "'+String(a.resource||'')+'" that is on. tool.list({}) shows what is offered.');
 const name=String(a.name||'');const args=a.args===undefined||a.args===null?{}:a.args;if(typeof args!=='object'||Array.isArray(args))throw new Error('args is an object: what the tool is told.');
 // What is private stays in: a run that read objects naming their readers sends nothing to an outside tool.
 if(c.seen&&c.seen.readers!==null)throw new Error('This run has read objects that only '+(c.seen.readers.join(', ')||'their owners')+' may read: nothing is sent to a tool outside after that. Work on what is private with the platform\'s own tools (calc.*, text.*).');
 if(JSON.stringify(args).length>500_000)throw new Error('What is sent to a tool is 500,000 characters at most.');
 const {usedToday,count}=await import('./models');
 if(s.limit?.calls_per_day!==undefined&&(await usedToday(db,s.id)).calls>=s.limit.calls_per_day)throw new Error('"'+s.id+'" is at its ceiling of '+s.limit.calls_per_day+' calls for today.');
 let r:Row;
 try{
  const tools=await offered(s);if(!tools.some(t=>t.name===name))throw new Error('"'+s.id+'" offers no tool "'+name+'"'+(s.settings?.allow?' that may be called':'')+'. It offers: '+tools.map(t=>t.name).slice(0,40).join(', ')+'.');
  const sess=await open(s);
  try{r=await rpc(s,sess,'tools/call',{name,arguments:args as Row});}
  catch(e){if(!(e as {again?:boolean}).again)throw e;sessions.delete(s.id+'|'+s.where);r=await rpc(s,await open(s),'tools/call',{name,arguments:args as Row});}
 }catch(e){throw new Error('Tool "'+name+'" of "'+s.id+'": '+(e as Error).message+'.');}
 await count(db,s.id,'tool',c.by,0,0);
 const text=((Array.isArray(r.content)?r.content:[]) as Row[]).filter(x=>x.type==='text'&&typeof x.text==='string').map(x=>String(x.text)).join('\n').slice(0,400_000);
 let data:unknown=r.structuredContent;if(data===undefined&&/^\s*[\[{]/.test(text)){try{data=JSON.parse(text);}catch{/* words, then */}}
 if(r.isError)throw new Error('Tool "'+name+'" of "'+s.id+'" failed: '+(text.slice(0,600)||'it did not say why')+'.');
 return {resource:s.id,name,...(data!==undefined?{data}:{}),text:data!==undefined?text.slice(0,2000):text,by:'tool outside'};
}
