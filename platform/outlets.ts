import type {Db,Row} from './db';import type {Caller} from './layers';
// Outlets: where the platform sends word out — a channel of a chat (Slack, Discord), an address that takes a POST
// (a webhook), or letters by mail (SMTP). An outlet is a resource of kind outlet that an administrator sets up, and
// it is a fixed place: who receives is written in the outlet, never given by the one who sends. So a job or an agent
// of the presentation layer can say something to "the owners" or "the sales channel" and to no one else.
//   - chat and webhook: the address to post to is itself a secret, so it is kept where the platform is started and
//     the outlet names it (key_name); provider says how the words are put: slack, discord, or webhook (plain JSON).
//   - mail: where is the mail server (smtps://smtp.example.com:465, or smtp://…:587 which is made secure before
//     anything is said), key_name names its password, settings {user, from, to: [addresses]}.
// A ceiling on how many a day (limit.per_day, 50 when not said) keeps a job that went wrong from flooding anyone.
// What was read from one user's own account is theirs alone and is not sent out.
const PROVIDERS=['slack','discord','webhook','email'] as const;
const ADDRESS=/^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
export type Outlet={id:string;provider:string;where?:string;key_name?:string;status?:string;limit?:{per_day?:number};settings?:{user?:string;from?:string;to?:string[];name?:string}};
const local=()=>process.env.PLATFORM_LOCAL_SOURCES==='on';
function mailAt(where:unknown):{host:string;port:number;secure:boolean}{
 let u:URL;try{u=new URL(String(where||''));}catch{throw new Error('For mail, where is the mail server: smtps://smtp.example.com:465, or smtp://smtp.example.com:587.');}
 if(u.protocol!=='smtps:'&&u.protocol!=='smtp:')throw new Error('For mail, where is the mail server: smtps://smtp.example.com:465, or smtp://smtp.example.com:587.');
 if(u.username||u.password)throw new Error('where must not carry a name and password: give the place only.');
 return {host:u.hostname,port:Number(u.port)||(u.protocol==='smtps:'?465:587),secure:u.protocol==='smtps:'};
}
export function checkOutlet(next:Row):void{
 if(!(PROVIDERS as readonly string[]).includes(String(next.provider)))throw new Error('An outlet\'s provider is how it sends: '+PROVIDERS.join(', ')+'.');
 if(typeof next.key_name!=='string'||!next.key_name)throw new Error(next.provider==='email'?'key_name names the mail server\'s password, kept where the platform is started.':'key_name names the address to post to, kept where the platform is started (that address is itself a secret, so it is not written here).');
 const lim=next.limit as Row|undefined;if(lim&&lim.per_day!==undefined&&!(typeof lim.per_day==='number'&&Number.isInteger(lim.per_day)&&lim.per_day>=0&&lim.per_day<=10_000))throw new Error('limit.per_day is how many may be sent in a day, 10,000 at most.');
 const s=(next.settings||{}) as Row;
 if(next.provider==='email'){mailAt(next.where);
  if(typeof s.from!=='string'||!ADDRESS.test(s.from))throw new Error('settings.from is the address the letters come from.');
  if(!Array.isArray(s.to)||!s.to.length||s.to.length>50||s.to.some(x=>typeof x!=='string'||!ADDRESS.test(x)))throw new Error('settings.to is who receives: a list of 1 to 50 addresses.');
  if(s.user!==undefined&&(typeof s.user!=='string'||!s.user||/[\r\n\0]/.test(s.user)))throw new Error('settings.user is the name the mail server knows the sender by (often the same as from).');
  if(s.name!==undefined&&(typeof s.name!=='string'||/[\r\n"<>]/.test(s.name)||s.name.length>80))throw new Error('settings.name is the sender\'s name as shown, a few words.');}
}
// ── mail, said the way mail servers are spoken to (SMTP) ──
async function mail(o:Outlet,password:string,subject:string,text:string):Promise<void>{
 const {host,port,secure}=mailAt(o.where),s=o.settings||{},from=String(s.from),to=(s.to||[]) as string[];
 const here=local()&&['127.0.0.1','localhost'].includes(host);let address=host;
 if(!here){const {lookup}=await import('node:dns/promises');const {publicHost}=await import('./sources');await publicHost(new URL('https://'+host));address=(await lookup(host)).address;}
 const net=await import('node:net'),tls=await import('node:tls');
 type Sock=import('node:net').Socket;let sock:Sock=secure?tls.connect({host:address,port,servername:host}):net.connect({host:address,port});
 let buf='',wake:(()=>void)|null=null,broken:Error|null=null;
 const listen=(k:Sock)=>{k.setEncoding('utf8');k.on('data',(d:string)=>{buf+=d;wake?.();});k.on('error',e=>{broken=e;wake?.();});k.on('close',()=>{broken=broken||new Error('the mail server closed the connection');wake?.();});};listen(sock);
 const until=Date.now()+30_000;
 // An answer is one or more lines "250-…", the last "250 …".
 const answer=async():Promise<{code:number;text:string}>=>{for(;;){const m=/^(?:\d{3}-[^\n]*\n)*(\d{3}) [^\n]*\n/.exec(buf);if(m){const all=m[0];buf=buf.slice(all.length);return {code:Number(m[1]),text:all.trim()};}
   if(broken)throw broken;if(Date.now()>until)throw new Error('the mail server did not answer in time');await new Promise<void>(r=>{wake=r;setTimeout(r,1000);});wake=null;}};
 const say=async(line:string,want:number,what:string):Promise<string>=>{if(line)sock.write(line+'\r\n');const a=await answer();if(a.code!==want)throw new Error('the mail server refused '+what+' ('+a.code+(a.code===535?': the name or password is not accepted':'')+')');return a.text;};
 try{
  await say('',220,'the connection');await say('EHLO autonomous-data-platform',250,'the greeting');
  if(!secure&&!here){await say('STARTTLS',220,'a secure connection');sock.removeAllListeners('data');sock.removeAllListeners('error');sock.removeAllListeners('close');
   sock=await new Promise<Sock>((ok,no)=>{const t=tls.connect({socket:sock,servername:host},()=>ok(t));t.once('error',no);});buf='';broken=null;listen(sock);await say('EHLO autonomous-data-platform',250,'the greeting');}
  if(secure||!here||password)await say('AUTH PLAIN '+Buffer.from('\0'+String(s.user||from)+'\0'+password).toString('base64'),235,'the sign-in');
  await say('MAIL FROM:<'+from+'>',250,'the sender');for(const t of to)await say('RCPT TO:<'+t+'>',250,'a receiver');await say('DATA',354,'the letter');
  const b64=(v:string)=>'=?UTF-8?B?'+Buffer.from(v).toString('base64')+'?=';const name=s.name?b64(String(s.name))+' ':'';
  const body=Buffer.from(text.replace(/\r?\n/g,'\r\n')).toString('base64').replace(/.{76}/g,'$&\r\n');
  const letter=['From: '+name+'<'+from+'>','To: '+to.join(', '),'Subject: '+b64(subject),'Date: '+new Date().toUTCString().replace('GMT','+0000'),'Message-ID: <'+Date.now().toString(36)+'.'+Math.random().toString(36).slice(2)+'@'+from.split('@')[1]+'>',
   'MIME-Version: 1.0','Content-Type: text/plain; charset=utf-8','Content-Transfer-Encoding: base64','Auto-Submitted: auto-generated','',body].join('\r\n');
  await say(letter+'\r\n.',250,'the letter');sock.write('QUIT\r\n');
 }finally{sock.destroy();}
}
// Rows as a small table of plain text, for a place that shows only text; rows of one field are said a line each.
const oneField=(rows:Row[]):boolean=>new Set(rows.flatMap(r=>Object.keys(r))).size===1;
function tableOf(rows:Row[]):string{
 if(oneField(rows))return rows.map(r=>'- '+String(Object.values(r)[0]??'').replace(/\s+/g,' ').slice(0,300)).join('\n');
 const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))].slice(0,8),cell=(v:unknown)=>{const t=v===null||v===undefined?'':typeof v==='object'?JSON.stringify(v):String(v);return t.replace(/\s+/g,' ').slice(0,40);};
 const wide=keys.map(k=>Math.max(k.length,...rows.map(r=>cell(r[k]).length)));const line=(c:string[])=>c.map((x,i)=>x.padEnd(wide[i])).join('  ').trimEnd();
 return [line(keys),line(wide.map(w=>'-'.repeat(w))),...rows.map(r=>line(keys.map(k=>cell(r[k]))))].join('\n');
}
export async function send(db:Db,c:Caller,a:{to?:unknown;subject?:unknown;text?:unknown;rows?:unknown;link?:unknown;once?:unknown}):Promise<Row>{
 const {get}=await import('./objects');const o=await get(db,{writes:['work'],sees:['io_in','data','refine','io_out','audit','work'],by:'platform'} as Caller,{class:'resource',id:String(a.to||'')}) as unknown as (Outlet&{kind?:string})|null;
 if(!o||o.kind!=='outlet')throw new Error('No outlet "'+String(a.to||'')+'" here. outlet.list({}) lists them; an administrator adds one (a resource of kind outlet).');
 if(String(o.status||'on')!=='on')throw new Error('The outlet "'+o.id+'" is turned off.');
 if(c.seen&&c.seen.readers!==null)throw new Error('What was read from a user\'s own account is theirs alone: it is not sent out.');
 const subject=String(a.subject??'').replace(/\s+/g,' ').trim();if(!subject||subject.length>200)throw new Error('subject is what it is about, one line of 200 characters at most.');
 const rows=a.rows===undefined||a.rows===null?[]:a.rows;if(!Array.isArray(rows)||rows.length>50||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw new Error('rows is a list of up to 50 rows to show as a small table (send the first, and say how many more there are).');
 let link='';if(a.link!==undefined&&a.link!==null&&a.link!==''){try{const u=new URL(String(a.link));if(u.protocol!=='https:'||u.username||u.password)throw new Error('no');link=u.toString();}catch{throw new Error('link is an https address where more is to be read, for example a page here.');}}
 const said=String(a.text??'').replace(/\r\n?/g,'\n').trim();if(said.length>8000)throw new Error('text is 8,000 characters at most: say the short of it and give a link.');
 if(!said&&!rows.length)throw new Error('There is nothing to send: text says it, rows shows it.');
 // once: a name for this word ("digest 2026-12-21", "quake us7000u7qu"). What this outlet already sent under that name
 // is not sent again — a job that runs twice, or again after a failure further on, tells people once.
 let once='';if(a.once!==undefined&&a.once!==null&&a.once!==''){once=String(a.once).trim();if(!once||once.length>200)throw new Error('once is a name for this message, 200 characters at most ("digest 2026-12-21"): what was sent under it is not sent again.');
  const had=(await db.query(`select at from outlet_once where outlet=$1 and key=$2`,[o.id,once])).rows[0];if(had)return {sent:false,why:'already sent under "'+once+'"',at:new Date(had.at as string).toISOString(),outlet:o.id};}
 const {usedToday,count}=await import('./models');const most=o.limit?.per_day??50,used=(await usedToday(db,o.id)).calls;
 if(used>=most)throw new Error('The outlet "'+o.id+'" has sent its '+most+' for today (limit.per_day): nothing more is sent until tomorrow.');
 const {keyNameProblem}=await import('./sources');const kp=keyNameProblem(o.key_name);if(kp)throw new Error('The key '+o.key_name+' '+kp+'.');
 const secret=process.env[String(o.key_name)];if(!secret&&!(o.provider==='email'&&local()))throw new Error('The outlet "'+o.id+'" needs '+o.key_name+', which is not set where the platform was started.');
 const table=rows.length?tableOf(rows as Row[]):'';
 try{
  if(o.provider==='email')await mail(o,secret||'',subject,[said,table,link].filter(Boolean).join('\n\n'));
  else{let u:URL;try{u=new URL(String(secret));}catch{throw new Error(o.key_name+' does not hold an address');}
   const {publicHost,send:post,AGENT}=await import('./sources');await publicHost(u);
   const fence=!table?'':oneField(rows as Row[])?table:'```\n'+table+'\n```';
   const body=o.provider==='slack'?{text:['*'+subject+'*',said,fence,link].filter(Boolean).join('\n')}:o.provider==='discord'?{content:['**'+subject+'**',said,fence,link].filter(Boolean).join('\n').slice(0,2000)}
    :{subject,text:said,...(rows.length?{rows}:{}),...(link?{link}:{}),from:'autonomous-database',by:c.by,at:new Date().toISOString()};
   const r=await post(u,{headers:{'user-agent':AGENT,'content-type':'application/json'},method:'POST',body:JSON.stringify(body),signal:AbortSignal.timeout(20_000)});await r.body?.cancel().catch(()=>{});
   if(!r.ok)throw new Error('it answered '+r.status);}
 }catch(e){throw new Error('The outlet "'+o.id+'" could not send: '+String((e as Error).message).replace(/https?:\/\/\S+/g,'(an address)').slice(0,200)+'.');}
 await count(db,o.id,'send',c.by,0,0);
 if(once)await db.query(`insert into outlet_once(outlet,key,by) values ($1,$2,$3) on conflict do nothing`,[o.id,once,c.by]);
 return {sent:true,outlet:o.id,by:o.provider,...(o.provider==='email'?{receivers:(o.settings?.to||[]).length}:{}),left_today:Math.max(0,most-used-1)};
}
// The outlets there are, for whoever sends: what each is for, never where it goes.
export async function outlets(db:Db):Promise<Row>{
 const {list}=await import('./objects');const {usedToday}=await import('./models');
 const all=((await list(db,{writes:['work'],sees:['io_in','data','refine','io_out','audit','work'],by:'platform'} as Caller,{class:'resource',where:{kind:'outlet'},limit:100,sort:'id'} as never)) as {rows:Row[]}).rows;
 const rows=[];for(const r of all){const most=(r.limit as Row|undefined)?.per_day as number|undefined??50;rows.push({id:r.id,by:r.provider,status:r.status||'on',note:r.note||'',...(r.provider==='email'?{receivers:((r.settings as Row|undefined)?.to as unknown[]||[]).length}:{}),sent_today:(await usedToday(db,String(r.id))).calls,per_day:most});}
 return {rows,total:rows.length,...(rows.length?{}:{note:'No outlet is set up. An administrator adds a resource of kind outlet: a chat channel, a webhook, or mail.'})};
}
