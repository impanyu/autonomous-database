import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// A user's own Google Calendar, studied 2027-01-01 from the documentation only (see specs/calendar.ts) — never asked
// live. GET www.googleapis.com/calendar/v3/users/me/calendarList and …/calendars/{id}/events, the token as Bearer;
// pages by pageToken. Events are asked with singleEvents=true, which is what allows orderBy=startTime.
type Obj=Record<string,any>;
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const WHEN=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
// Google takes a moment with its offset (RFC 3339); a day alone is read as midnight UTC of that day
const moment=(v:string):string=>v.length===10?v+'T00:00:00Z':/T\d{2}:\d{2}(Z|[+-])/.test(v)?v.replace(/(T\d{2}:\d{2})/,'$1:00'):v;

export const googleCalendar:ProviderDef=(()=>{
const KEY='GOOGLE_CALENDAR_ACCESS_TOKEN',API='https://www.googleapis.com/calendar/v3/';
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Google Calendar is asked with a user\'s own account: ask through a connection (connection.begin({source: "google_calendar"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Google did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===404)throw Error('Google Calendar has no calendar with that id that this account may read (HTTP 404): calendars lists those it has.');
 throw e;};
const pages=async(c:ToolCtx,path:string,p:Record<string,string>,per:number,want:number):Promise<Obj[]>=>{const rows:Obj[]=[];let page='';
 for(;;){const q=new URLSearchParams({...p,maxResults:String(Math.min(per,want-rows.length))});if(page)q.set('pageToken',page);
  const r=await c.http.json(API+path+'?'+q,{headers:auth(c),noCache:true}).catch(refused) as Obj;rows.push(...(r?.items||[]));
  if(!r?.nextPageToken||rows.length>=want||!(r.items||[]).length)break;page=String(r.nextPageToken);}
 return rows.slice(0,want);};
return {id:'google_calendar',name:'Google Calendar',description:'A user\'s own Google Calendar: the calendars on its list, and the events of one between two moments.',tools:[
 tool('calendars','The calendars on the account\'s list: its own, and those shared with it or subscribed to.',
  {count:opt(int('How many calendars (default 250, up to 5,000).',1,5000))},
  async(a,c)=>({title:'Google calendars',source:'Google Calendar API v3 (the connected account)',rows:(await pages(c,'users/me/calendarList',{},250,a.count||250)).map(x=>({id:x.id??null,name:x.summaryOverride||x.summary||null,description:x.description??null,
   time_zone:x.timeZone??null,primary:x.primary===true,access:x.accessRole??null,selected:x.selected===true,hidden:x.hidden===true,colour:x.backgroundColor??null}))})),
 tool('events','The events of one calendar between two moments, soonest first; an event that repeats is given once for each time it takes place.',
  {calendar:opt(str('The calendar, by its id from calendars (default: the account\'s main calendar).',300)),from:opt(str('Events that end after this: a day (2027-01-01) or a moment with its offset (2027-01-01T09:00:00+01:00). Default: now.',40,WHEN)),
   to:opt(str('Events that start before this: a day or a moment with its offset. Default: no end.',40,WHEN)),words:opt(str('Only events with these words in their title, description, place or people.',200)),count:opt(int('How many events (default 250, up to 50,000).',1,50000))},
  async(a,c)=>{const from=a.from?moment(a.from):new Date(Date.now()).toISOString(),to=a.to?moment(a.to):'';
   if(to&&!(Date.parse(from)<Date.parse(to)))throw Error('from must be before to.');
   const p:Record<string,string>={singleEvents:'true',orderBy:'startTime',timeMin:from};if(to)p.timeMax=to;if(a.words)p.q=a.words;
   const items=await pages(c,'calendars/'+encodeURIComponent(a.calendar||'primary')+'/events',p,2500,a.count||250);
   return {title:'Google Calendar events',source:'Google Calendar API v3 (the connected account): calendar '+(a.calendar||'primary')+', from '+from+(to?' to '+to:''),rows:items.map(x=>{const who:Obj[]=Array.isArray(x.attendees)?x.attendees:[];
    return {id:x.id??null,title:x.summary??null,start:x.start?.dateTime??x.start?.date??null,end:x.end?.dateTime??x.end?.date??null,all_day:!!x.start?.date&&!x.start?.dateTime,status:x.status??null,place:x.location??null,description:x.description??null,
     organizer:x.organizer?.email??null,attendees:who.filter(w=>w?.email&&w.resource!==true).map(w=>String(w.email)),accepted:who.filter(w=>w?.responseStatus==='accepted').length,declined:who.filter(w=>w?.responseStatus==='declined').length,
     my_answer:who.find(w=>w?.self===true)?.responseStatus??null,kind:x.eventType??null,busy:x.transparency!=='transparent',series_id:x.recurringEventId??null,meeting:x.hangoutLink??null,link:x.htmlLink??null,created:x.created??null,updated:x.updated??null};})};}),
]};
})();
