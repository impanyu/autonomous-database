import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Slack, studied 2026-12-22 from docs.slack.dev (the Web API, pagination, rate limits, conversations.list,
// conversations.history, users.list; no workspace: never asked live). A user's own workspace, asked at
// https://slack.com/api/<method> with the bot token of an app they made there, as a Bearer token (never in the
// address). An answer says ok; when it is false, error names why. Lists go on by cursor:
// response_metadata.next_cursor, empty at the end — a short page is not the end. The history of a conversation is
// given only where the app's bot is a member of it.
export const slack:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SLACK_BOT_TOKEN',ROOT='https://slack.com/api/';
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;
const moment=(s:string,end:boolean)=>s.length===10?s+(end?'T23:59:59Z':'T00:00:00Z'):/(Z|[+-]\d{2}:\d{2})$/.test(s)?s:s+(s.length===16?':00Z':'Z');
// A Slack time is seconds since 1970 with six decimals, as text ("1766400000.000200"): also the id of a message.
const when=(ts:unknown):string|null=>{const n=num(ts);return n===null||n<=0?null:new Date(Math.round(n*1000)).toISOString();};
const WHY:Record<string,string>={
 invalid_auth:'Slack did not accept the token of this connection: it is wrong, or the workspace allows it only from other addresses. Its user connects again with the Bot User OAuth Token of their app (xoxb-…).',
 not_authed:'Slack was given no token: its user connects again.',token_revoked:'The token of this connection was revoked, or the app was removed from the workspace. Its user installs the app again and connects with the new token.',
 token_expired:'The token of this connection ran out. Its user connects again with a current one.',account_inactive:'The token of this connection belongs to a removed user or workspace.',
 channel_not_found:'Slack knows no such conversation: give its id (channels lists them), not its name.',
 not_in_channel:'The app is not in that conversation: someone there adds it (/invite @<the app>), then its messages can be read.',
 ratelimited:'Slack is asked too fast for this app: wait a minute and ask for fewer.'};
const NEEDS:Record<string,string>={'conversations.list':'channels:read (and groups:read for private channels)','conversations.history':'channels:history (and groups:history for private channels)','users.list':'users:read (and users:read.email for addresses)'};
function open(c:ToolCtx):Record<string,string>{
 const key=c.env(KEY);
 if(!key)throw Error('Slack is asked with a user\'s own token: ask through a connection (connection.connect({source: "slack", secret: "<Bot User OAuth Token, xoxb-…>"})).');
 return {Authorization:'Bearer '+key};
}
async function list(c:ToolCtx,headers:Record<string,string>,method:string,at:string,want:number,size:number,filters:Record<string,unknown>):Promise<Obj[]>{
 const rows:Obj[]=[];let cursor='';
 for(let n=0;rows.length<want&&n<1000;n++){
  const p=new URLSearchParams();for(const [k,v] of Object.entries(filters))if(v!==undefined&&v!==null&&v!=='')p.set(k,String(v));
  p.set('limit',String(Math.min(size,Math.max(1,want-rows.length))));if(cursor)p.set('cursor',cursor);
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(ROOT+method+'?'+p,{headers,noCache:true}).catch((e:unknown)=>{
   if(e instanceof PublicHttpError&&e.status===429)throw Error(WHY.ratelimited);throw e;}) as Obj;
  if(r?.ok!==true){const why=String(r?.error||'no reason given');
   if(why==='missing_scope')throw Error('The app of this connection may not do this: it lacks a permission'+(r?.needed?' ('+r.needed+')':'')+'. '+method+' needs '+NEEDS[method]+': its user adds the scope to the app, installs it again and connects with the new token.');
   throw Error(WHY[why]||'Slack refused '+method+': '+why+'.');}
  const got:Obj[]=Array.isArray(r?.[at])?r[at]:[];rows.push(...got);
  cursor=String(r?.response_metadata?.next_cursor||'');if(!cursor)break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Slack Web API (the connected workspace)',rows});
const count=(d:number,most:number,each:number)=>opt(int('How many (default '+d+', up to '+most.toLocaleString('en-US')+'). Each '+each+' is one request.',1,most));
return {id:'slack',name:'Slack',description:'A user\'s own Slack workspace, read-only: its channels, the messages of a channel the app is in, and its people — asked with the bot token of an app the user made, through a connection.',available:env=>!!env(KEY),tools:[
 tool('channels','The channels of the workspace: name, topic, purpose, how many members, whether the app is in it.',{kind:opt(oneOf(['public','private','all'],'Public channels (default), private ones the app is in, or both.')),archived:opt(oneOf(['leave out','include'],'Archived channels: left out (default) or included.')),count:count(1000,20000,200)},
  async(a,c)=>{const h=open(c);return out('Slack channels',(await list(c,h,'conversations.list','channels',a.count||1000,200,{types:a.kind==='private'?'private_channel':a.kind==='all'?'public_channel,private_channel':'public_channel',exclude_archived:a.archived==='include'?'false':'true'}))
   .map(x=>({id:x.id,name:txt(x.name),private:x.is_private??null,archived:x.is_archived??null,general:x.is_general??null,app_is_member:x.is_member??null,members:num(x.num_members),topic:txt(x.topic?.value),purpose:txt(x.purpose?.value),creator_id:txt(x.creator),created_at:when(x.created),updated_at:x.updated?new Date(Number(x.updated)).toISOString():null})));}),
 tool('messages','The messages of one channel, newest first: who wrote, what, when, how many replies and reactions.',
  {channel:str('The channel, by its id (channels lists them), e.g. "C0123456789".',20,/^[A-Z][A-Z0-9]{5,}$/),from:opt(str('Written on or after this day or moment (UTC).',30,DATE)),to:opt(str('Written on or before this day or moment (UTC); a day covers the whole day.',30,DATE)),count:count(200,20000,200)},
  async(a,c)=>{const h=open(c);return out('Slack messages',(await list(c,h,'conversations.history','messages',a.count||200,200,{channel:a.channel,...(a.from?{oldest:String(Date.parse(moment(a.from,false))/1000)}:{}),...(a.to?{latest:String(Date.parse(moment(a.to,true))/1000),inclusive:'true'}:{})}))
   .map(x=>{const re:Obj[]=Array.isArray(x.reactions)?x.reactions:[];
    return {id:String(x.ts),channel_id:a.channel,user_id:txt(x.user),bot_id:txt(x.bot_id),kind:txt(x.subtype)||'message',text:txt(x.text),at:when(x.ts),thread_id:txt(x.thread_ts),replies:num(x.reply_count),repliers:num(x.reply_users_count),last_reply_at:when(x.latest_reply),
     reactions:re.reduce((s,r)=>s+(num(r?.count)||0),0),reaction_names:re.map(r=>String(r?.name||'')).filter(Boolean).join(', ')||null,files:Array.isArray(x.files)?x.files.length:0,edited_at:when(x.edited?.ts)};}));}),
 tool('users','The people of the workspace: name, title, time zone, whether a bot, an admin, a guest or removed.',{count:count(1000,50000,200)},
  async(a,c)=>{const h=open(c);return out('Slack users',(await list(c,h,'users.list','members',a.count||1000,200,{})).map(x=>{const p:Obj=x.profile||{};
   return {id:x.id,handle:txt(x.name),name:txt(x.real_name||p.real_name),display_name:txt(p.display_name),title:txt(p.title),email:txt(p.email),time_zone:txt(x.tz),bot:x.is_bot??null,admin:x.is_admin??null,owner:x.is_owner??null,guest:x.is_restricted??null,removed:x.deleted??null,updated_at:when(x.updated)};}));}),
]};
})();
