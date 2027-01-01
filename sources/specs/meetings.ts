import type {SourceSpec} from '../spec';
// Zoom, studied 2027-01-01 from the documentation only (developers.zoom.us: docs/api/meetings — "List meetings" and
// "List all recordings"; docs/integrations/oauth; docs/integrations/oauth-scopes-granular; docs/api/using-zoom-apis) —
// no account: the live check has never run.
// Not said on the pages read: the host the API answers at, in so many words (paths are written /v2/users/me/…;
// api.zoom.us is used — asked without a token on 2027-01-01, /v2/users/me/meetings there answered HTTP 401
// "Invalid access token": the address is there); the most a page may hold (the stated default, 30, is asked for); the units of a meeting's
// duration (taken as minutes) and of a recording's size (taken as bytes); how many requests a minute "MEDIUM" allows.
export const zoomSpec:SourceSpec={
 id:'zoom',name:'Zoom',publisher:'Zoom Communications, Inc.',firstHand:true,
 homepage:'https://zoom.us',docs:'https://developers.zoom.us/docs/api/meetings/',base:'https://api.zoom.us',
 terms:{licence:'The user\'s own Zoom account, under the Zoom Terms of Service and its API terms',use:'The meetings and recordings belong to the account holder who connected them: what is read is theirs alone to see among the platform\'s users. The platform asks only to list meetings and recordings, and writes nothing there; it lists recordings and does not fetch them. The user may withdraw the platform\'s access at any time in their Zoom account, and connection.disconnect forgets the token here.'},
 access:{auth:'key',keyEnv:'ZOOM_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://zoom.us/oauth/authorize',token:'https://zoom.us/oauth/token',scopes:['meeting:read:list_meetings','cloud_recording:read:list_user_recordings'],clientIdEnv:'ZOOM_CLIENT_ID',clientSecretEnv:'ZOOM_CLIENT_SECRET',secretIn:'header'},
  rateLimit:'Both operations are in Zoom\'s "MEDIUM" class; over the limit Zoom answers HTTP 429.',
  notes:'Connected by signing in (connection.begin). The operator first creates a General app (user-managed) in the Zoom App Marketplace with the scopes meeting:read:list_meetings and cloud_recording:read:list_user_recordings and the redirect address <PLATFORM_URL>/connect/back, and sets ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET where the platform is started. Access tokens last an hour and are renewed by the platform; each renewal gives a new token to renew with, good for 90 days.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'One Zoom user (the one who signed in): the meetings they scheduled, and their cloud recordings (on a plan that has them).',
 operations:{
  meetings:{means:'The meetings the user scheduled: what each is about, when it starts and how long it is set to last.',
   params:{which:{type:'string',means:'scheduled (every one not yet expired — the default), upcoming, live, or previous_meetings.',example:'upcoming'},count:{type:'integer',means:'How many meetings (default 300, up to 5,000).'}},
   returns:{shape:'records',paging:'30 a request (page_size); the next page is next_page_token, good for 15 minutes',fields:[{name:'id',means:'The meeting\'s number',type:'id'},{name:'uuid',means:'The id of this one occurrence',type:'id'},{name:'topic',means:'What it is about',type:'string'},
    {name:'kind',means:'instant, scheduled, recurring (no fixed time) or recurring (fixed time)',type:'string'},{name:'start',means:'When it starts',unit:'ISO 8601, UTC',type:'date'},{name:'minutes',means:'How long it is set to last',unit:'minutes',type:'number'},{name:'time_zone',means:'The time zone it was scheduled in',type:'string'},
    {name:'agenda',means:'Its description, cut at 250 characters',type:'string'},{name:'host_id',means:'The id of its host',type:'id'},{name:'link',means:'The address to join it',type:'url'},{name:'created',means:'When it was scheduled',unit:'ISO 8601, UTC',type:'date'}]},
   examples:[{args:{},finds:'Every scheduled meeting not yet expired.'},{args:{which:'upcoming',count:50},finds:'The next 50.'},{args:{which:'previous_meetings'},finds:'Those of the last six months.'}],
   pitfalls:['Instant meetings are not listed, nor expired ones.','upcoming and previous_meetings go back or forward six months at most.','A recurring meeting without a fixed time has no start.','Who came is not told here.']},
  recordings:{means:'The user\'s cloud recordings between two days: the meeting, when it was, how long, how much was recorded, and where to watch it.',
   params:{from:{type:'string',means:'From this day (UTC). Default: 30 days before to.',example:'2026-12-01'},to:{type:'string',means:'To this day (UTC), at most a month after from. Default: today.',example:'2026-12-31'},count:{type:'integer',means:'How many recorded meetings (default 300, up to 5,000).'}},
   returns:{shape:'records',paging:'30 a request (page_size); the next page is next_page_token, good for 15 minutes',fields:[{name:'id',means:'The meeting\'s number',type:'id'},{name:'uuid',means:'The id of this one occurrence',type:'id'},{name:'topic',means:'What it was about',type:'string'},
    {name:'start',means:'When it started',unit:'ISO 8601, UTC',type:'date'},{name:'minutes',means:'How long it lasted',unit:'minutes',type:'number'},{name:'size',means:'How much was recorded in all',unit:'bytes',type:'number'},{name:'files',means:'How many files it has',type:'number'},
    {name:'kinds',means:'What kinds of files: MP4, M4A, CHAT, TRANSCRIPT, CC, SUMMARY…'},{name:'host_id',means:'The id of its host',type:'id'},{name:'link',means:'Where the recording is watched, for those it is shared with',type:'url'}]},
   examples:[{args:{},finds:'The recordings of the last 30 days.'},{args:{from:'2026-11-01',to:'2026-11-30'},finds:'Those of November 2026.'}],
   pitfalls:['Zoom gives a month at a time: ask month by month for longer.','Cloud recording needs a paid Zoom plan with it switched on.','The files themselves are not fetched, only listed; recordings in the bin are left out.']},
 },
 check:{operation:'meetings',args:{count:1},expect:{minRows:0,fields:['id','topic']}},
};
