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

// ── Outlook: Microsoft Graph, GET graph.microsoft.com/v1.0/me/…; pages by the whole address given as @odata.nextLink,
//    followed only while it stays at graph.microsoft.com; times come in UTC without an offset and are given one ──
export const outlook:ProviderDef=(()=>{
const KEY='OUTLOOK_ACCESS_TOKEN',API='https://graph.microsoft.com/v1.0/me/';
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Outlook is asked with a user\'s own account: ask through a connection (connection.begin({source: "outlook"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Microsoft did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===404)throw Error('Outlook has no calendar with that id that this account may read (HTTP 404): calendars lists those it has.');
 throw e;};
const pages=async(c:ToolCtx,first:string,want:number):Promise<Obj[]>=>{const rows:Obj[]=[];let url=first;
 for(let n=0;n<200;n++){const r=await c.http.json(url,{headers:auth(c),noCache:true}).catch(refused) as Obj;rows.push(...(r?.value||[]));const next=r?.['@odata.nextLink'];
  if(typeof next!=='string'||rows.length>=want||!(r.value||[]).length||!next.startsWith('https://graph.microsoft.com/'))break;url=next;}
 return rows.slice(0,want);};
// a dateTimeTimeZone without a Prefer header is UTC, written without an offset and with seven decimals
const utc=(d:Obj|undefined):string|null=>typeof d?.dateTime==='string'?d.dateTime.replace(/(\.\d{3})\d*$/,'$1').replace(/\.000$/,'')+(/(Z|[+-]\d{2}:\d{2})$/.test(d.dateTime)?'':'Z'):null;
const mail=(r:Obj|undefined):string|null=>r?.emailAddress?.address??null;
return {id:'outlook',name:'Outlook (Microsoft 365)',description:'A user\'s own Outlook: its calendars, the events of one between two moments, and the messages of its mailbox without their text.',tools:[
 tool('calendars','The calendars of the account.',{count:opt(int('How many calendars (default 250, up to 5,000).',1,5000))},
  async(a,c)=>({title:'Outlook calendars',source:'Microsoft Graph v1.0 (the connected account)',rows:(await pages(c,API+'calendars',a.count||250)).map(x=>({id:x.id??null,name:x.name??null,default:x.isDefaultCalendar===true,can_edit:x.canEdit===true,shared_with_me:x.isSharedWithMe===true,owner:x.owner?.address??null,colour:x.hexColor||null}))})),
 tool('events','The events of a calendar between two moments, soonest first; an event that repeats is given once for each time it takes place.',
  {calendar:opt(str('The calendar, by its id from calendars (default: the account\'s default calendar).',400,/^[A-Za-z0-9_=+\/-]{5,400}$/)),from:opt(str('From this day (2027-01-01) or moment with its offset. Default: now.',40,WHEN)),to:opt(str('Up to this day or moment. Default: 30 days after from.',40,WHEN)),count:opt(int('How many events (default 250, up to 50,000).',1,50000))},
  async(a,c)=>{const from=a.from?moment(a.from):new Date(Date.now()).toISOString(),to=a.to?moment(a.to):new Date(Date.parse(from)+30*86400000).toISOString();
   if(!(Date.parse(from)<Date.parse(to)))throw Error('from must be before to.');const want=a.count||250;
   const items=await pages(c,API+(a.calendar?'calendars/'+encodeURIComponent(a.calendar)+'/':'')+'calendarView?'+new URLSearchParams({startDateTime:from,endDateTime:to,$top:String(Math.min(1000,want))}),want);
   const rows=items.map(x=>{const who:Obj[]=(Array.isArray(x.attendees)?x.attendees:[]).filter((w:Obj)=>w?.type!=='resource');
    return {id:x.id??null,title:x.subject??null,start:utc(x.start),end:utc(x.end),all_day:x.isAllDay===true,cancelled:x.isCancelled===true,place:x.location?.displayName||null,organizer:mail(x.organizer),attendees:who.map(mail).filter(Boolean),
     accepted:who.filter(w=>w?.status?.response==='accepted').length,declined:who.filter(w=>w?.status?.response==='declined').length,shows_as:x.showAs??null,kind:x.type??null,series_id:x.seriesMasterId??null,importance:x.importance??null,
     categories:Array.isArray(x.categories)?x.categories:[],meeting:x.onlineMeeting?.joinUrl??null,link:x.webLink??null,created:x.createdDateTime??null,updated:x.lastModifiedDateTime??null};});
   rows.sort((p,q)=>String(p.start||'').localeCompare(String(q.start||'')));
   return {title:'Outlook events',source:'Microsoft Graph v1.0 (the connected account): '+(a.calendar?'calendar '+a.calendar:'the default calendar')+', from '+from+' to '+to,rows};}),
 tool('messages','The messages of the mailbox, the newest first: who wrote, to whom, when, and the subject — not the text.',
  {since:opt(str('Only messages received from this day (2027-01-01) or moment on.',40,WHEN)),count:opt(int('How many messages (default 100, up to 50,000).',1,50000))},
  async(a,c)=>{const want=a.count||100,p=new URLSearchParams({$top:String(Math.min(1000,want)),$orderby:'receivedDateTime desc',
    $select:'id,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,isRead,isDraft,hasAttachments,importance,conversationId,parentFolderId,categories,webLink'});
   // what is put in order must be what is narrowed by first
   if(a.since)p.set('$filter','receivedDateTime ge '+new Date(Date.parse(moment(a.since))).toISOString());
   return {title:'Outlook messages',source:'Microsoft Graph v1.0 (the connected account)'+(a.since?', received since '+moment(a.since):''),rows:(await pages(c,API+'messages?'+p,want)).map(x=>({id:x.id??null,subject:x.subject??null,from:mail(x.from),from_name:x.from?.emailAddress?.name??null,
    to:(x.toRecipients||[]).map(mail).filter(Boolean),cc:(x.ccRecipients||[]).map(mail).filter(Boolean),received:x.receivedDateTime??null,sent:x.sentDateTime??null,read:x.isRead===true,draft:x.isDraft===true,attachments:x.hasAttachments===true,
    importance:x.importance??null,conversation_id:x.conversationId??null,folder_id:x.parentFolderId??null,categories:Array.isArray(x.categories)?x.categories:[],link:x.webLink??null}))};}),
]};
})();
