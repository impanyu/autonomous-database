import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Zoom, studied 2027-01-01 from the documentation only (see specs/meetings.ts) — never asked live.
// GET api.zoom.us/v2/users/me/meetings and …/users/me/recordings, the token as Bearer; 30 a page, the next by
// next_page_token.
type Obj=Record<string,any>;
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const DAY=/^\d{4}-\d{2}-\d{2}$/,KIND:Record<string,string>={1:'instant',2:'scheduled',3:'recurring (no fixed time)',8:'recurring (fixed time)'};

export const zoom:ProviderDef=(()=>{
const KEY='ZOOM_ACCESS_TOKEN',API='https://api.zoom.us/v2/users/me/';
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Zoom is asked with a user\'s own account: ask through a connection (connection.begin({source: "zoom"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Zoom did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===404)throw Error('Zoom has nothing of the kind for this user (HTTP 404): cloud recording may not be part of their plan.');
 throw e;};
const pages=async(c:ToolCtx,path:string,p:Record<string,string>,want:number):Promise<Obj[]>=>{const rows:Obj[]=[];let next='';
 for(let n=0;n<400&&rows.length<want;n++){const q=new URLSearchParams({...p,page_size:'30'});if(next)q.set('next_page_token',next);
  const r=await c.http.json(API+path+'?'+q,{headers:auth(c),noCache:true}).catch(refused) as Obj;const got:Obj[]=r?.meetings||[];rows.push(...got);
  if(!got.length||typeof r?.next_page_token!=='string'||!r.next_page_token)break;next=r.next_page_token;}
 return rows.slice(0,want);};
return {id:'zoom',name:'Zoom',description:'A user\'s own Zoom: the meetings they scheduled, and their cloud recordings.',tools:[
 tool('meetings','The meetings the user scheduled: what each is about, when it starts and how long it is set to last.',
  {which:opt(str('scheduled (every one not yet expired — the default), upcoming, live, or previous_meetings.',20,/^(scheduled|upcoming|live|previous_meetings)$/)),count:opt(int('How many meetings (default 300, up to 5,000).',1,5000))},
  async(a,c)=>({title:'Zoom meetings',source:'Zoom API v2 (the connected account): '+(a.which||'scheduled'),rows:(await pages(c,'meetings',{type:a.which||'scheduled'},a.count||300)).map(m=>({id:m.id??null,uuid:m.uuid??null,topic:m.topic??null,kind:KIND[String(m.type)]??null,
   start:m.start_time??null,minutes:typeof m.duration==='number'?m.duration:null,time_zone:m.timezone??null,agenda:m.agenda||null,host_id:m.host_id??null,link:m.join_url??null,created:m.created_at??null}))})),
 tool('recordings','The user\'s cloud recordings between two days: the meeting, when it was, how long, how much was recorded, and where to watch it.',
  {from:opt(str('From this day, UTC (2026-12-01). Default: 30 days before to.',10,DAY)),to:opt(str('To this day, UTC, at most a month after from. Default: today.',10,DAY)),count:opt(int('How many recorded meetings (default 300, up to 5,000).',1,5000))},
  async(a,c)=>{const to=a.to||new Date(Date.now()).toISOString().slice(0,10),from=a.from||new Date(Date.parse(to+'T00:00:00Z')-30*86400000).toISOString().slice(0,10);
   if(!(from<=to))throw Error('from must not be after to.');if(Date.parse(to)-Date.parse(from)>31*86400000)throw Error('Zoom gives a month of recordings at a time: ask month by month.');
   return {title:'Zoom recordings',source:'Zoom API v2 (the connected account), from '+from+' to '+to,rows:(await pages(c,'recordings',{from,to},a.count||300)).map(m=>{const files:Obj[]=Array.isArray(m.recording_files)?m.recording_files:[];
    return {id:m.id??null,uuid:m.uuid??null,topic:m.topic??null,start:m.start_time??null,minutes:typeof m.duration==='number'?m.duration:null,size:typeof m.total_size==='number'?m.total_size:null,files:typeof m.recording_count==='number'?m.recording_count:files.length,
     kinds:[...new Set(files.map(f=>f?.file_type).filter(Boolean))],host_id:m.host_id??null,link:m.share_url??null};})};}),
]};
})();
