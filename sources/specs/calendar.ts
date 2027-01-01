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
