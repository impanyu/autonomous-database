import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Cal.com (scheduling), studied 2026-12-25 from its documentation (cal.com/docs/api-reference/v2/introduction, read
// as the page's own markdown: an API key made under Settings > Security, prefixed cal_ — cal_live_ in live mode —
// sent as Authorization: Bearer; 120 requests a minute for a key; a key with an expiry answers 401 after it) and
// its published OpenAPI file (github.com/calcom/cal.com, docs/api-reference/v2/openapi.json: GET /v2/bookings —
// header cal-api-version: 2024-08-13; status upcoming | recurring | past | cancelled | unconfirmed, afterStart,
// beforeEnd, sortStart, take — default 100 — and skip; {status, data, pagination:{hasNextPage …}} — and GET /v2/
// event-types — header cal-api-version: 2024-06-14; {status, data}). There was no account to ask, so it was never
// asked live. A user's own calendar bookings. Without the version header an endpoint "will default to an older
// version": it is always sent. Not written in the pages read: the address itself (https://api.cal.com is the one
// the file's own example and the page that serves the file use), the largest take (the default, 100, is asked
// for), that event types asked without a username are the key's own (the description implies it), and the statuses
// of refusals other than 401. Only GET requests are made.
export const calcom:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='CALCOM_API_KEY',BASE='https://api.cal.com/v2/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const names=(v:unknown,k:string):string|null=>(Array.isArray(v)?v:[]).map(x=>txt(x?.[k])).filter(Boolean).join(', ')||null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const iso=(d:string):string=>d.length===10?d+'T00:00:00.000Z':d;
async function ask(c:ToolCtx,path:string,version:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Cal.com is asked with a user\'s own key: ask through a connection (connection.connect({source: "calcom", secret: "<API key>"})).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,'cal-api-version':version,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Cal.com did not accept the key of this connection (HTTP 401): it is wrong, was deleted, or has passed its expiry. Its user connects again with a current API key (Settings > Security > API keys).');
  if(e.status===403)throw Error('The key of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===400)throw Error('Cal.com did not take the question about '+what+' (HTTP 400): a filter it does not know. '+e.message);
  if(e.status===429)throw Error('Cal.com is asked too fast (HTTP 429): 120 requests a minute for an API key. '+e.message);
  throw e;}
}
const out=(title:string,rows:Obj[])=>({title,source:'Cal.com API v2 (the connected user)',rows});
return {id:'calcom',name:'Cal.com',description:'A user\'s own Cal.com, read-only: their bookings — what was booked, when, with whom, whether accepted, pending or cancelled and why — and the event types people can book, with length, price and address, asked with an API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('bookings','Bookings, the latest starting first: title, status, start and end, length, the event type, where it takes place, hosts and attendees, why it was cancelled or moved, and when it was made.',
  {status:opt(oneOf(['upcoming','recurring','past','cancelled','unconfirmed'],'Only bookings of this kind.')),since:opt(str('Only bookings that start after this day or moment (UTC), "2026-12-01".',20,DATE)),until:opt(str('Only bookings that end before this day or moment (UTC).',20,DATE)),count:opt(int('How many (default 500, up to 20,000). Each 100 are one request.',1,20000))},
  async(a,c)=>{const want=a.count||500,rows:Obj[]=[];
   for(let skip=0;skip<200000&&rows.length<want;skip+=PAGE){const p=new URLSearchParams();if(a.status)p.set('status',a.status);if(a.since)p.set('afterStart',iso(a.since));if(a.until)p.set('beforeEnd',iso(a.until));p.set('sortStart','desc');p.set('take',String(PAGE));p.set('skip',String(skip));
    const r=await ask(c,'bookings?'+p,'2024-08-13','bookings');if(!Array.isArray(r?.data))throw Error('Cal.com did not answer with a list of bookings.');
    rows.push(...r.data as Obj[]);if(r.pagination?.hasNextPage!==true||!r.data.length)break;}
   return out('Cal.com bookings',rows.slice(0,want).map(v=>({id:String(v.id),uid:txt(v.uid),title:txt(v.title),status:txt(v.status),start:txt(v.start),end:txt(v.end),duration_minutes:num(v.duration),event_type_id:txt(v.eventType?.id??v.eventTypeId),event_type:txt(v.eventType?.slug),location:txt(v.location),hosts:names(v.hosts,'name'),attendees:Array.isArray(v.attendees)?v.attendees.length:null,attendee_names:names(v.attendees,'name'),attendee_emails:names(v.attendees,'email'),
    guests:Array.isArray(v.guests)?v.guests.length:null,cancellation_reason:txt(v.cancellationReason),rescheduling_reason:txt(v.reschedulingReason),rescheduled_from_uid:txt(v.rescheduledFromUid),recurring_uid:txt(v.recurringBookingUid),rating:num(v.rating),absent_host:flag(v.absentHost),created_at:txt(v.createdAt),updated_at:txt(v.updatedAt)})));}),
 tool('event_types','The event types the key\'s user offers: title, slug, length, price, whether hidden, the buffers around it, and the address people book it at.',{},
  async(_a,c)=>{const r=await ask(c,'event-types','2024-06-14','event types');if(!Array.isArray(r?.data))throw Error('Cal.com did not answer with a list of event types.');
   return out('Cal.com event types',(r.data as Obj[]).map(v=>({id:String(v.id),title:txt(v.title),slug:txt(v.slug),description:txt(v.description),length_minutes:num(v.lengthInMinutes),price:num(v.price),currency:txt(v.currency),hidden:flag(v.hidden),minimum_booking_notice:num(v.minimumBookingNotice),before_buffer:num(v.beforeEventBuffer),after_buffer:num(v.afterEventBuffer),schedule_id:txt(v.scheduleId),owner_id:txt(v.ownerId),booking_url:txt(v.bookingUrl)})));}),
]};
})();
