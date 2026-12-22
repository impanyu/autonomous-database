import type {SourceSpec,FieldSpec} from '../spec';
// Slack, studied 2026-12-22 from the documentation only (docs.slack.dev: the Web API, pagination, rate limits,
// conversations.list, conversations.history, users.list): there was no workspace to ask, so the live check has never
// run. A per-user source: each user connects their own workspace with an app they made in it.
const paging='200 a request (limit), then cursor with response_metadata.next_cursor until it is empty';
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string):FieldSpec=>({name,means,type:'number'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const slackSpec:SourceSpec={
 id:'slack',name:'Slack',publisher:'Slack Technologies, LLC (Salesforce)',firstHand:true,
 homepage:'https://slack.com',docs:'https://docs.slack.dev/apis/web-api/',base:'https://slack.com',
 terms:{licence:'The workspace\'s own content, under its agreement with Slack and the Slack API Terms of Service',use:'What is read belongs to the workspace and the people who wrote it; it is read with the token of an app a member made and the workspace allowed, and is that user\'s alone to see here. Messages are what people said to each other: the workspace answers for how they are used. Slack\'s API terms do not allow its data to be used to train a language model.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'SLACK_BOT_TOKEN',perUser:true,
  rateLimit:'Per method, workspace and app, each minute: channels and users about 20 requests, messages about 50 — for an app made in the workspace itself. An app handed to other workspaces without being in the Slack Marketplace gets 1 request of messages a minute, 15 messages each. One more is HTTP 429 with Retry-After.',
  notes:'Slack Web API. The key of a connection is the Bot User OAuth Token (xoxb-…) of an app its user made at api.slack.com/apps in their own workspace, with the scopes channels:read, channels:history and users:read (groups:read and groups:history for private channels, users:read.email for addresses), installed to the workspace. Messages are given only of channels the app was added to (/invite @app). Everything here is read; nothing is posted (sending to Slack is an outlet of the platform, another thing).'},
 updates:'Live: each request reads the workspace at that moment.',
 coverage:'One Slack workspace, as its app sees it: channels, the messages of channels the app is in (top-level messages; replies inside threads are counted, not given), and people.',
 operations:{
  channels:{means:'The channels of the workspace: name, topic, purpose, how many members, whether the app is in it.',
   params:{kind:{type:'string',means:'Public channels (default), private ones the app is in, or both.',values:['public','private','all']},archived:{type:'string',means:'Archived channels: left out (default) or included.',values:['leave out','include']},count:{type:'integer',means:'How many (default 1,000, up to 20,000). Each 200 is one request.'}},
   returns:{shape:'records',paging,fields:[id('id','Channel id: what messages takes as channel'),s('name','Name, without #'),s('private','Whether private'),s('archived','Whether archived'),s('general','Whether the workspace\'s general channel'),s('app_is_member','Whether the app is in it (its messages can be read only then)'),n('members','Members'),s('topic','Topic'),s('purpose','Purpose'),id('creator_id','The user who made it'),time('created_at','When it was made'),time('updated_at','Last change of the channel itself')]},
   examples:[{args:{},finds:'The public channels that are not archived.'}],pitfalls:['Direct messages are not listed.','A private channel is seen only when the app is in it and has the scope groups:read.']},
  messages:{means:'The messages of one channel, newest first: who wrote, what, when, how many replies and reactions.',
   params:{channel:{type:'string',means:'The channel, by its id (channels lists them).',required:true,example:'C0123456789'},from:{type:'string',means:'Written on or after this day or moment (UTC). Sent as oldest.',example:'2026-12-01'},to:{type:'string',means:'Written on or before this day or moment (UTC); a day covers the whole day. Sent as latest.',example:'2026-12-31'},count:{type:'integer',means:'How many (default 200, up to 20,000). Each 200 is one request.'}},
   returns:{shape:'records',paging,fields:[id('id','The message\'s time stamp, which is its id within the channel'),id('channel_id','The channel asked'),id('user_id','Who wrote it (users gives the name)'),id('bot_id','The bot that wrote it, when one did'),s('kind','message, or what else it is: channel_join, bot_message, thread_broadcast…'),s('text','The text, in Slack\'s own marking (<@U…> is a person, <#C…> a channel)'),time('at','When it was written'),id('thread_id','The id of the message that began its thread'),n('replies','Replies in its thread'),n('repliers','People who replied'),time('last_reply_at','Last reply'),n('reactions','Reactions in all'),s('reaction_names','Which emoji, comma-separated'),n('files','Files attached'),time('edited_at','When it was last edited')]},
   examples:[{args:{channel:'C0123456789',from:'2026-12-01'},finds:'What was written in that channel since 1 December 2026.'}],
   pitfalls:['The app must be in the channel (else Slack says not_in_channel): someone there adds it with /invite.','Replies inside a thread are counted on the message that began it, not given.','People are ids: users gives their names; mentions inside text are ids too.','An app not made in the workspace itself is held to one request a minute of 15 messages.']},
  users:{means:'The people of the workspace: name, title, time zone, whether a bot, an admin, a guest or removed.',params:{count:{type:'integer',means:'How many (default 1,000, up to 50,000). Each 200 is one request.'}},
   returns:{shape:'records',paging,fields:[id('id','User id: what messages name as user_id'),s('handle','Their handle'),s('name','Real name'),s('display_name','The name they show'),s('title','What they do'),s('email','Address (only with the scope users:read.email)'),s('time_zone','Time zone'),s('bot','Whether a bot'),s('admin','Whether an admin'),s('owner','Whether an owner'),s('guest','Whether a guest'),s('removed','Whether deactivated'),time('updated_at','Last change')]},
   examples:[{args:{},finds:'Everyone of the workspace, bots and removed ones included.'}],pitfalls:['Bots and deactivated people are in the list: keep bot false and removed false for the people there now.']},
 },
 check:{operation:'channels',args:{count:1},expect:{minRows:1,fields:['id','name']}},
};
