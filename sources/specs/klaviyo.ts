import type {SourceSpec,FieldSpec,ParamSpec} from '../spec';
// Klaviyo, studied 2026-12-21 from the documentation only (developers.klaviyo.com/en/reference: api_overview,
// get_profiles, get_campaigns, get_metrics, query_campaign_values, at revision 2026-10-15): there was no account to
// ask, so the live check has never run. A per-user source: each user connects their own account.
const count:ParamSpec={type:'integer',means:'How many, newest first (default 100, up to 50,000). Each 100 is one request.'};
const paging='100 a request (page[size]); the next page is the address in links.next while there is one';
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const tally=(name:string,means:string):FieldSpec=>({name,means:means+', over the last twelve months',type:'number'});
export const klaviyoSpec:SourceSpec={
 id:'klaviyo',name:'Klaviyo',publisher:'Klaviyo, Inc.',firstHand:true,
 homepage:'https://www.klaviyo.com',docs:'https://developers.klaviyo.com/en/reference/api_overview',base:'https://a.klaviyo.com',
 terms:{licence:'The user\'s own account data, under the Klaviyo API Terms of Use',use:'The data belongs to the account holder who connected it and is read with a key they made for this; it is theirs alone to see. Profiles hold personal data (names, emails, phones, places): the account holder is its controller. Read-only: nothing here sends, subscribes or changes anything.'},
 access:{auth:'key',keyEnv:'KLAVIYO_API_KEY',perUser:true,paceMs:400,
  rateLimit:'Per account and endpoint, in a short and a long window: profiles 75 a second and 700 a minute; campaigns and metrics 10 a second and 150 a minute; the report of campaign numbers 1 a second, 2 a minute and 225 a day. A refused request is HTTP 429.',
  notes:'The key of a connection is a private API key (pk_…) made under Settings > API keys, best a read-only one or one with the scopes profiles:read, campaigns:read and metrics:read. It is sent as "Authorization: Klaviyo-API-Key <key>". No settings. The API revision is pinned to 2026-10-15 with the revision header.'},
 updates:'Live: each request reads the account as it is at that moment. The numbers of a campaign keep moving for days after it is sent.',
 coverage:'One Klaviyo account: its profiles and its campaigns, with what each campaign\'s messages did over the last twelve months. Not flows, lists or events.',
 operations:{
  profiles:{means:'Profiles — the people the account knows — newest first: address, name, place.',
   params:{email:{type:'string',means:'Only the profile with this email.',example:'jenny@example.com'},from:{type:'string',means:'Created after this day or moment (UTC): 2026-01-01 or 2026-01-01T12:00:00Z.',example:'2026-01-01'},count},
   returns:{shape:'records',paging,fields:[{name:'id',means:'Profile id',type:'id'},{name:'email',means:'Email address',type:'string'},{name:'phone',means:'Phone number (E.164)',type:'string'},{name:'first_name',means:'First name',type:'string'},{name:'last_name',means:'Last name',type:'string'},{name:'name',means:'First and last name',type:'string'},
    {name:'organization',means:'The company they work for',type:'string'},{name:'title',means:'Job title',type:'string'},{name:'locale',means:'Language and region (en-US)',type:'string'},{name:'city',means:'City',type:'string'},{name:'region',means:'State or region',type:'string'},{name:'country',means:'Country, as it was given (a name or a code)',type:'string'},{name:'zip',means:'Postal code',type:'string'},
    {name:'timezone',means:'Timezone name',type:'string'},{name:'external_id',means:'Their id in the account holder\'s own system, when one was given',type:'id'},time('created_at','When the profile was made'),time('updated_at','Last change'),time('last_event_at','When they last did anything Klaviyo saw')]},
   examples:[{args:{count:1000},finds:'The 1,000 newest profiles.'},{args:{email:'jenny@example.com'},finds:'One profile by email.'}],
   pitfalls:['A profile is anyone the account has seen — a visitor who gave an email, a buyer, an imported contact — not only people who may be mailed: whether they are subscribed is not read here.','The place is often Klaviyo\'s guess from where a mail was opened.','Custom properties of a profile are not returned.']},
  campaigns:{means:'Campaigns, newest first: name, status, when it was sent, and — for those of the last twelve months — to how many, and how many opened and clicked.',
   params:{archived:{type:'boolean',means:'true: only archived campaigns; false: only those that are not.'},stats:{type:'boolean',means:'false: leave the numbers (recipients, opens, clicks) out and spare the rationed report. Default true.'},count},
   returns:{shape:'records',paging,limits:'the numbers come from one report over the last twelve months, of which Klaviyo answers 2 a minute and 225 a day',fields:[{name:'id',means:'Campaign id',type:'id'},{name:'name',means:'The campaign\'s name',type:'string'},{name:'status',means:'Where its first message stands (Draft, Scheduled, Sending, Sent, Cancelled …)',type:'string'},{name:'archived',means:'true if archived'},{name:'description',means:'Its description',type:'string'},
    {name:'messages',means:'How many messages it has (one, or several for a test of variants)',type:'number'},time('sent_at','When its first message was sent or is set to be'),time('created_at','When it was made'),time('updated_at','Last change'),tally('recipients','Messages sent'),tally('delivered','Messages delivered'),tally('opens','Times opened, repeats counted'),tally('unique_opens','People who opened'),
    {name:'open_rate',means:'People who opened, of the messages delivered',unit:'a share, 0–1',type:'number'},tally('clicks','Clicks, repeats counted'),tally('unique_clicks','People who clicked'),{name:'click_rate',means:'People who clicked, of the messages delivered',unit:'a share, 0–1',type:'number'},tally('unsubscribes','People who unsubscribed from it'),tally('bounced','Messages that bounced')]},
   examples:[{args:{count:200},finds:'The 200 newest campaigns with their numbers.'},{args:{stats:false,archived:false},finds:'The campaigns that are not archived, without their numbers.'}],
   pitfalls:['The numbers cover the last twelve months only: an older campaign has them empty.','When Klaviyo refuses the report (it is rationed) the campaigns still come, their numbers empty, and the answer says so in its note.','The subject line is not on the campaign in this revision of the API and is not returned.','Campaigns of every channel (email, SMS, push) are listed together.','Opens are overcounted where a mail program loads images by itself (Apple Mail).','Flows (automations) are not campaigns and are not listed.']},
 },
 check:{operation:'profiles',args:{count:1},expect:{minRows:1,fields:['id','created_at']}},
};
