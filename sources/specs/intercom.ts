import type {SourceSpec,FieldSpec,ParamSpec} from '../spec';
// Intercom, studied 2026-12-22 from the documentation only (developers.intercom.com/docs: authentication, pagination,
// rate-limiting, http-responses, update-your-api-version; the reference of listconversations, the conversation
// model, listcontacts, the contact model, at version 2.19): there was no account to ask, so the live check has never
// run. The conversation's statistics and SLA were read from a summary of a page too long to read whole. A per-user
// source: each user connects their own workspace with an access token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const count:ParamSpec={type:'integer',means:'How many (default 500, up to 50,000). Each 150 is one request.'};
const paging='150 a request (per_page); the next page is starting_after=<pages.next.starting_after> until pages has no next';
export const intercomSpec:SourceSpec={
 id:'intercom',name:'Intercom',publisher:'Intercom R&D Unlimited Company',firstHand:true,
 homepage:'https://www.intercom.com',docs:'https://developers.intercom.com/docs/references/rest-api/api.intercom.io/conversations/listconversations',base:'https://{host}.intercom.io',
 terms:{licence:'The user\'s own workspace data, under the Intercom Developer Terms and the customer\'s own agreement with Intercom',use:'The data belongs to the workspace that connected it and is read with an access token of one of its teammates; it is that user\'s alone to see. Conversations and contacts hold personal data of the people who wrote in: the account holder answers for how it is used. Read-only: nothing here writes to a conversation or a contact.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'INTERCOM_ACCESS_TOKEN',perUser:true,paceMs:100,
  rateLimit:'10,000 requests a minute for a workspace\'s own apps, counted in windows of 10 seconds (a sixth each); over it is HTTP 429.',
  notes:'REST API version 2.19 (sent as Intercom-Version). Settings: {host} — where the workspace is kept: "api" (the United States), "api.eu" (Europe) or "api.au" (Australia). The secret of a connection is the access token of an app the workspace made for itself (Developer Hub > the app > Authentication), sent as "Authorization: Bearer <token>"; it sees the conversations its teammate may see. Everything here is read; nothing is written. Companies and custom attributes are not read.'},
 updates:'Live: each request reads the workspace as it is at that moment. A change made while the pages are being read may be seen twice or missed.',
 coverage:'One Intercom workspace: its conversations with their first message, state, rating and timings, and its contacts (users and leads; merged ones left out). The replies within a conversation, companies and help-centre articles are not read.',
 operations:{
  conversations:{means:'Conversations: what was asked and how, who asked, who has it, its state and priority, the rating given, and how long the first reply and the closing took.',params:{count},
   returns:{shape:'records',paging,fields:[id('id','Id of the conversation'),s('subject','Its title, or the subject of its first message, or — a chat having neither — the first line of what was written'),s('description','The first message, as plain text'),s('state','open, closed or snoozed'),s('priority','low, medium, high or urgent; empty when none'),s('channel','How it began (source.type): conversation, email, facebook, twitter …'),{name:'read',means:'true once it was read'},{name:'closed',means:'true when its state is closed'},
    id('requester_id','Id of the contact who asked (contacts)'),id('requester_external_id','That contact\'s id in the user\'s own systems'),s('requester_email','Their email'),s('requester_name','Their name, where the first message was theirs'),id('assignee_id','Id of the teammate who has it'),id('team_id','Id of the team it is with'),s('tags','Its tags, comma-separated'),n('rating','The rating the asker gave, 1 to 5'),s('rating_remark','What they wrote with it'),
    {name:'with_ai_agent',means:'true when the AI agent took part'},s('sla','How it stands by its service-level agreement: hit, missed, canceled or active'),time('created_at','When it began'),time('updated_at','Last change'),time('waiting_since','Since when the asker waits for a reply'),time('first_replied_at','When a teammate first replied'),time('first_closed_at','When it was first closed'),time('closed_at','When it was last closed'),
    n('first_reply_minutes','From its beginning to the first reply of a teammate','minutes'),n('resolution_minutes','From its beginning to its last closing','minutes'),n('reopens','Times it was opened again'),n('parts','How many parts (messages, notes, changes) it has'),{name:'page_url',means:'The page the asker was on when it began',type:'url'}]},
   examples:[{args:{count:5000},finds:'Up to 5,000 conversations of the workspace.'}],
   pitfalls:['The list cannot be filtered or put in order here: a small count is not "the latest".','The timings are there only on plans that keep statistics; elsewhere they are empty.','Only the first message is given, not the replies.']},
  contacts:{means:'Contacts — the users and leads of the workspace: who they are, how to reach them, where they are, when they were last seen.',params:{count},
   returns:{shape:'records',paging,fields:[id('id','Id of the contact'),id('external_id','Their id in the user\'s own systems'),s('role','user or lead'),s('name','Name'),s('email','Email'),s('phone','Phone'),s('city','City'),s('region','State or region'),s('country','Country, by name'),id('owner_id','Id of the teammate who owns the contact'),{name:'unsubscribed',means:'true when they unsubscribed from emails'},{name:'bounced',means:'true when an email to them bounced for good'},
    s('language','The language set for them'),s('browser','The browser they last used'),s('os','The system they last used'),n('companies','How many companies they belong to'),time('signed_up_at','When they signed up'),time('since','When they signed up, else when the contact was made'),time('last_seen_at','When they were last seen'),time('last_contacted_at','When they were last written to'),time('last_replied_at','When they last replied'),time('created_at','When the contact was made'),time('updated_at','Last change')]},
   examples:[{args:{count:20000},finds:'Up to 20,000 contacts of the workspace.'}],
   pitfalls:['Leads are people who wrote in without an account: role tells them from users.','Where they are is what Intercom last worked out from their connection, not what they said.']},
 },
 check:{operation:'contacts',args:{count:1},expect:{minRows:0,fields:['id','role']}},
};
