import type {SourceSpec,ParamSpec} from '../spec';
// A user's own calendar, studied 2027-01-01 from the documentation only (no account: the live check has never run).
// Google Calendar API v3 — developers.google.com/workspace/calendar/api/v3/reference: events/list, calendarList/list,
// the Events and CalendarList resources, and the page of scopes (…/calendar/api/auth). Connected by signing in: the
// operator registers an OAuth client at Google once; each user signs in to their own account. Read only.
// Not said on the pages read: which scope is the narrowest for both operations — the two asked here are the read-only
// ones each operation's own table lists (calendar.events.readonly for events, calendar.calendarlist.readonly for the list).
const count=(what:string,max:string):ParamSpec=>({type:'integer',means:'How many '+what+' (default 250, up to '+max+').'});

export const googleCalendarSpec:SourceSpec={
 id:'google_calendar',name:'Google Calendar',publisher:'Google LLC',firstHand:true,
 homepage:'https://calendar.google.com',docs:'https://developers.google.com/workspace/calendar/api/v3/reference',base:'https://www.googleapis.com',
 terms:{licence:'The user\'s own calendar, under the Google Terms of Service and the Google APIs Terms of Service (with its User Data Policy)',use:'The events belong to the account holder who connected them, and name other people (who was invited, who answered what): what is read from them is theirs alone to see among the platform\'s users. The platform asks for permission to read only and writes nothing there. The user may withdraw the platform\'s access at any time in their Google account, and connection.disconnect forgets the token here.'},
 access:{auth:'key',keyEnv:'GOOGLE_CALENDAR_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scopes:['https://www.googleapis.com/auth/calendar.events.readonly','https://www.googleapis.com/auth/calendar.calendarlist.readonly'],clientIdEnv:'GOOGLE_CALENDAR_CLIENT_ID',clientSecretEnv:'GOOGLE_CALENDAR_CLIENT_SECRET',extra:{access_type:'offline',prompt:'consent'}},
  rateLimit:'Google rations per project and per user and answers HTTP 403 or 429 when asked too fast.',
  notes:'Connected by signing in (connection.begin). The operator first creates an OAuth client (type "Web application") in a Google Cloud project with the Google Calendar API enabled and the redirect address <PLATFORM_URL>/connect/back, and sets GOOGLE_CALENDAR_CLIENT_ID and GOOGLE_CALENDAR_CLIENT_SECRET where the platform is started (the same client as Google Drive\'s may be named again). Access tokens last an hour and are renewed by the platform.'},
 updates:'Live: each request reads the calendar as it is at that moment.',
 coverage:'One Google account (the one that signed in): the calendars on its list — its own and those it subscribed to or was given — and the events of any of them.',
 operations:{
  calendars:{means:'The calendars on the account\'s list: its own, and those shared with it or subscribed to.',
   params:{count:count('calendars','5,000')},
   returns:{shape:'records',paging:'up to 250 a request (maxResults); the next page is pageToken=<nextPageToken>',fields:[{name:'id',means:'The calendar\'s id: what events takes',type:'id'},{name:'name',means:'Its title — the one the user gave it, where they renamed it',type:'string'},{name:'description',means:'Its description',type:'string'},
    {name:'time_zone',means:'Its time zone, by name',type:'string'},{name:'primary',means:'true for the account\'s own main calendar'},{name:'access',means:'What the account may do there: freeBusyReader, reader, writerWithoutPrivateAccess, writer or owner',type:'string'},
    {name:'selected',means:'true when it is shown in the user\'s calendar'},{name:'hidden',means:'true when the user hid it from the list'},{name:'colour',means:'Its colour, as #rrggbb',type:'string'}]},
   examples:[{args:{},finds:'Every calendar on the list.'}],
   pitfalls:['With access freeBusyReader only busy times can be read: events of such a calendar carry no titles.','A reader sees that private events exist, not what they are.']},
  events:{means:'The events of one calendar between two moments, soonest first; an event that repeats is given once for each time it takes place.',
   params:{calendar:{type:'string',means:'The calendar, by its id from calendars. Default: the account\'s main calendar.',example:'primary'},
    from:{type:'string',means:'Events that end after this: a day, or a moment with its offset. Default: now.',example:'2027-01-01'},to:{type:'string',means:'Events that start before this: a day, or a moment with its offset. Default: no end.',example:'2027-02-01T00:00:00+01:00'},
    words:{type:'string',means:'Only events with these words in their title, description, place, or the names and addresses of who is in them.',example:'review'},count:count('events','50,000')},
   returns:{shape:'records',paging:'up to 2,500 a request (maxResults); the next page is pageToken=<nextPageToken>',fields:[{name:'id',means:'The event\'s id; for one time of a repeating event, the id of that time',type:'id'},{name:'title',means:'Its title',type:'string'},
    {name:'start',means:'When it starts: a moment with its offset, or for an all-day event the day',unit:'ISO 8601',type:'date'},{name:'end',means:'When it ends (exclusive: an all-day event of one day ends on the next day)',unit:'ISO 8601',type:'date'},{name:'all_day',means:'true for an event that takes whole days'},
    {name:'status',means:'confirmed, tentative or cancelled',type:'string'},{name:'place',means:'Where, as free text',type:'string'},{name:'description',means:'Its description; may contain HTML',type:'string'},{name:'organizer',means:'Email of who organises it',type:'string'},
    {name:'attendees',means:'Emails of those invited'},{name:'accepted',means:'How many of them accepted',type:'number'},{name:'declined',means:'How many declined',type:'number'},{name:'my_answer',means:'What the account itself answered: needsAction, declined, tentative or accepted',type:'string'},
    {name:'kind',means:'default, birthday, focusTime, fromGmail, outOfOffice or workingLocation',type:'string'},{name:'busy',means:'false when the event leaves the time shown as free'},{name:'series_id',means:'For one time of a repeating event: the id of the event that repeats',type:'id'},
    {name:'meeting',means:'The address of the video meeting attached to it',type:'url'},{name:'link',means:'Where it opens in Google Calendar',type:'url'},{name:'created',means:'When it was created',unit:'ISO 8601, UTC',type:'date'},{name:'updated',means:'When it was last changed',unit:'ISO 8601, UTC',type:'date'}]},
   examples:[{args:{},finds:'The next 250 events of the main calendar, from now on.'},{args:{from:'2027-01-01',to:'2027-02-01',count:2000},finds:'Everything in January 2027 (days are read as UTC).'},{args:{words:'review',from:'2026-01-01'},finds:'Events since 2026 that mention "review".'}],
   pitfalls:['A day given as from or to is midnight UTC of that day: give a moment with its offset to mean a local day.','start and end of an all-day event are days, not moments: they have no time zone.','Cancelled events are left out.','What others answered is only as current as the organiser\'s copy.']},
 },
 check:{operation:'calendars',args:{count:1},expect:{minRows:1,fields:['id','name']}},
};

// Outlook through Microsoft Graph v1.0, studied 2027-01-01 from the documentation only (learn.microsoft.com/graph/api:
// user-list-calendars, user-list-calendarview, calendar-list-calendarview, user-list-messages; resources event, message,
// calendar, dateTimeTimeZone, recipient, emailAddress, attendee, responseStatus, location, onlineMeetingInfo; graph/paging;
// the identity platform's authorization code flow) — no account: the live check has never run.
// Not said on the pages read: the default page size and the order of a calendar view (the rows are put in order here);
// which $select a calendar view takes (none is sent); the exact wording of what Calendars.ReadBasic and Mail.ReadBasic
// leave out was read from a summary of the permissions page, not the page itself — bodies and previews are not asked for.
export const outlookSpec:SourceSpec={
 id:'outlook',name:'Outlook (Microsoft 365)',publisher:'Microsoft Corporation',firstHand:true,
 homepage:'https://outlook.office.com',docs:'https://learn.microsoft.com/en-us/graph/api/resources/mail-api-overview',base:'https://graph.microsoft.com',
 terms:{licence:'The user\'s own calendar and mailbox, under the Microsoft Services Agreement and the Microsoft APIs Terms of Use',use:'The events and messages belong to the account holder who connected them, and name other people (who wrote, who was invited): what is read from them is theirs alone to see among the platform\'s users. The platform asks for the narrowest permissions to read — without the text of messages or events — and writes nothing there. The user may withdraw the platform\'s access at any time in their Microsoft account, and connection.disconnect forgets the token here.'},
 access:{auth:'key',keyEnv:'OUTLOOK_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',token:'https://login.microsoftonline.com/common/oauth2/v2.0/token',scopes:['Calendars.ReadBasic','Mail.ReadBasic','offline_access'],clientIdEnv:'OUTLOOK_CLIENT_ID',clientSecretEnv:'OUTLOOK_CLIENT_SECRET',extra:{response_mode:'query'}},
  rateLimit:'Microsoft Graph answers HTTP 429 with Retry-After (seconds) when asked too fast.',
  notes:'Connected by signing in (connection.begin). The operator first registers an application in Microsoft Entra (accounts in any organisation and personal Microsoft accounts) with the delegated permissions Calendars.ReadBasic, Mail.ReadBasic and offline_access and the redirect address <PLATFORM_URL>/connect/back (type "Web"), creates a client secret, and sets OUTLOOK_CLIENT_ID and OUTLOOK_CLIENT_SECRET where the platform is started (the application registered for OneDrive may be named again, with these permissions added). Not verified against a live account.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'One Microsoft account (the one that signed in), work, school or personal: its calendars with their events, and the messages of its mailbox — who, when and the subject, not the text.',
 operations:{
  calendars:{means:'The calendars of the account.',
   params:{count:count('calendars','5,000')},
   returns:{shape:'records',paging:'the next page is the address Graph gives as @odata.nextLink',fields:[{name:'id',means:'The calendar\'s id: what events takes',type:'id'},{name:'name',means:'Its name',type:'string'},{name:'default',means:'true for the account\'s default calendar'},{name:'can_edit',means:'true when the account may write to it'},
    {name:'shared_with_me',means:'true when it is someone else\'s, shared with the account'},{name:'owner',means:'Email of whose calendar it is',type:'string'},{name:'colour',means:'Its colour as #rrggbb, when the user set one',type:'string'}]},
   examples:[{args:{},finds:'Every calendar of the account.'}],pitfalls:['A calendar shared with the account may show only busy times.']},
  events:{means:'The events of a calendar between two moments, soonest first; an event that repeats is given once for each time it takes place.',
   params:{calendar:{type:'string',means:'The calendar, by its id from calendars. Default: the account\'s default calendar.',example:'AAMkAGI2TGuLAAA='},
    from:{type:'string',means:'From this day or moment. Default: now.',example:'2027-01-01'},to:{type:'string',means:'Up to this day or moment. Default: 30 days after from.',example:'2027-02-01T00:00:00+01:00'},count:count('events','50,000')},
   returns:{shape:'records',paging:'up to 1,000 a request ($top); the next page is the address Graph gives as @odata.nextLink',fields:[{name:'id',means:'The event\'s id',type:'id'},{name:'title',means:'Its subject',type:'string'},
    {name:'start',means:'When it starts',unit:'ISO 8601, UTC',type:'date'},{name:'end',means:'When it ends',unit:'ISO 8601, UTC',type:'date'},{name:'all_day',means:'true for an event that takes whole days'},{name:'cancelled',means:'true when it was called off'},
    {name:'place',means:'Where, by the name it was given',type:'string'},{name:'organizer',means:'Email of who organises it',type:'string'},{name:'attendees',means:'Emails of those invited, rooms left out'},{name:'accepted',means:'How many of them accepted',type:'number'},{name:'declined',means:'How many declined',type:'number'},
    {name:'shows_as',means:'free, tentative, busy, oof (out of office), workingElsewhere or unknown',type:'string'},{name:'kind',means:'singleInstance, occurrence (one time of a series), exception or seriesMaster',type:'string'},{name:'series_id',means:'For one time of a repeating event: the id of the series',type:'id'},
    {name:'importance',means:'low, normal or high',type:'string'},{name:'categories',means:'The categories the user put on it'},{name:'meeting',means:'The address that opens its online meeting',type:'url'},{name:'link',means:'Where it opens in Outlook on the web',type:'url'},
    {name:'created',means:'When it was created',unit:'ISO 8601, UTC',type:'date'},{name:'updated',means:'When it was last changed',unit:'ISO 8601, UTC',type:'date'}]},
   examples:[{args:{},finds:'The events of the next 30 days in the default calendar.'},{args:{from:'2027-01-01',to:'2027-02-01',count:2000},finds:'Everything in January 2027 (days are read as UTC).'}],
   pitfalls:['start and end are in UTC: an all-day event starts at midnight of the user\'s own zone, which may be the evening before in UTC.','A day given as from or to is midnight UTC of that day.','Graph always wants an end: without to, 30 days are read.','The text of an event is not read: the permission asked for leaves it out.']},
  messages:{means:'The messages of the mailbox, the newest first: who wrote, to whom, when, and the subject — not the text.',
   params:{since:{type:'string',means:'Only messages received from this day or moment on.',example:'2027-01-01'},count:{type:'integer',means:'How many messages (default 100, up to 50,000).'}},
   returns:{shape:'records',paging:'up to 1,000 a request ($top; 10 by default); the next page is the address Graph gives as @odata.nextLink',fields:[{name:'id',means:'The message\'s id; it changes when the message is moved to another folder',type:'id'},{name:'subject',means:'Its subject',type:'string'},
    {name:'from',means:'Email of who wrote it',type:'string'},{name:'from_name',means:'Their name as shown',type:'string'},{name:'to',means:'Emails it was sent to'},{name:'cc',means:'Emails it was copied to'},{name:'received',means:'When it arrived',unit:'ISO 8601, UTC',type:'date'},{name:'sent',means:'When it was sent',unit:'ISO 8601, UTC',type:'date'},
    {name:'read',means:'true when it was read'},{name:'draft',means:'true for a draft'},{name:'attachments',means:'true when it carries attachments (inline ones not counted)'},{name:'importance',means:'low, normal or high',type:'string'},{name:'conversation_id',means:'The conversation it belongs to',type:'id'},
    {name:'folder_id',means:'The folder it is in',type:'id'},{name:'categories',means:'The categories the user put on it'},{name:'link',means:'Where it opens in Outlook on the web',type:'url'}]},
   examples:[{args:{},finds:'The 100 newest messages.'},{args:{since:'2027-01-01',count:5000},finds:'What arrived since 1 January 2027.'}],
   pitfalls:['Every folder is read, sent items and drafts included: tell them apart by draft and by from.','The text and its preview are not read: the permission asked for leaves them out.','For how many per day or per sender, count after reading: Graph does not add up.']},
 },
 check:{operation:'calendars',args:{count:1},expect:{minRows:1,fields:['id','name']}},
};
