import type {SourceSpec} from '../spec';
// A user's own Gmail, studied 2027-01-01 from the documentation only (no account: the live check has never run).
// Gmail API v1 — developers.google.com/workspace/gmail/api/reference/rest/v1: users.messages/list, users.messages/get,
// the Message resource, Format, users.labels/list; …/gmail/api/auth/scopes; …/reference/quota.
// Asked with the scope gmail.metadata: labels and headers, never the text. Under that scope Gmail refuses a search (q),
// so messages are narrowed by label only.
// Not said on the pages read: whether a message asked for as `metadata` carries internalDate (the page says "ID, labels,
// and email headers") — it is used when it comes, else the Date header is read; the values a label's type takes.
export const gmailSpec:SourceSpec={
 id:'gmail',name:'Gmail',publisher:'Google LLC',firstHand:true,
 homepage:'https://mail.google.com',docs:'https://developers.google.com/workspace/gmail/api/reference/rest',base:'https://gmail.googleapis.com',
 terms:{licence:'The user\'s own mailbox, under the Google Terms of Service and the Google APIs Terms of Service (with its User Data Policy)',use:'The messages belong to the account holder who connected them, and name other people (who wrote, to whom): what is read from them is theirs alone to see among the platform\'s users. The platform asks only for permission to see labels and headers — never the text of a message — and writes nothing there. The user may withdraw the platform\'s access at any time in their Google account, and connection.disconnect forgets the token here.'},
 access:{auth:'key',keyEnv:'GMAIL_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scopes:['https://www.googleapis.com/auth/gmail.metadata'],clientIdEnv:'GMAIL_CLIENT_ID',clientSecretEnv:'GMAIL_CLIENT_SECRET',extra:{access_type:'offline',prompt:'consent'}},
  rateLimit:'6,000 quota units a minute per user (a message read costs 20, a page of the list 5), 1,200,000 a minute per project; over it Gmail answers HTTP 403 "User rate limit exceeded" or 429.',
  notes:'Connected by signing in (connection.begin). The operator first creates an OAuth client (type "Web application") in a Google Cloud project with the Gmail API enabled and the redirect address <PLATFORM_URL>/connect/back, and sets GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET where the platform is started. gmail.metadata is a restricted scope: outside testing Google asks the operator to have the app verified, with a security assessment where the data is stored. Access tokens last an hour and are renewed by the platform.'},
 updates:'Live: each request reads the mailbox as it is at that moment.',
 coverage:'One Google account (the one that signed in): the labels of its mailbox, and for its messages who wrote, to whom, when, the subject and the labels — not the text, and not attachments.',
 operations:{
  labels:{means:'The labels of the mailbox: Gmail\'s own (INBOX, SENT, UNREAD…) and those the user made.',
   params:{},
   returns:{shape:'records',fields:[{name:'id',means:'The label\'s id: what messages takes',type:'id'},{name:'name',means:'Its name as shown',type:'string'},{name:'kind',means:'Whether it is Gmail\'s own or the user\'s (system or user)',type:'string'}]},
   examples:[{args:{},finds:'Every label of the mailbox.'}],pitfalls:['How many messages a label holds is not told here.']},
  messages:{means:'The messages of the mailbox, or of one label, the newest first: who wrote, to whom, when, the subject and its labels — not the text.',
   params:{label:{type:'string',means:'Only messages with this label, by its id from labels. Default: every message but spam and the bin.',example:'INBOX'},count:{type:'integer',means:'How many messages (default 50, up to 250: each is one request to Gmail).'}},
   returns:{shape:'records',paging:'ids come up to 500 a request (maxResults), the next page by pageToken; each message is then read by its id',fields:[{name:'id',means:'The message\'s id',type:'id'},{name:'thread_id',means:'The conversation it belongs to',type:'id'},{name:'subject',means:'Its subject',type:'string'},
    {name:'from',means:'Email of who wrote it',type:'string'},{name:'from_name',means:'Their name as written',type:'string'},{name:'to',means:'Emails it was sent to'},{name:'cc',means:'Emails it was copied to'},{name:'date',means:'When Gmail received it — or, where that is not given, the date the message itself states',unit:'ISO 8601, UTC',type:'date'},
    {name:'labels',means:'The ids of its labels'},{name:'unread',means:'true while it carries the label UNREAD'},{name:'size',means:'Its size as Gmail estimates it, where given',unit:'bytes',type:'number'}]},
   examples:[{args:{label:'INBOX'},finds:'The 50 newest messages of the inbox.'},{args:{label:'SENT',count:250},finds:'The 250 newest sent messages.'}],
   pitfalls:['There is no search by words or dates here: the permission asked for does not allow it. Narrow by label, then filter the rows.','Each message costs one request: large counts are slow, and 250 is the most a call reads.','from and to are read from the message\'s own headers, which a sender can write as they like.']},
 },
 check:{operation:'labels',args:{},expect:{minRows:1,fields:['id','name']}},
};
