import type {SourceSpec,FieldSpec} from '../spec';
// LinkedIn Ads, studied 2026-12-23 from the documentation only (learn.microsoft.com/en-us/linkedin/marketing: the
// versioning guide, getting access, the ad accounts, campaigns and ad analytics references, the rate limits and the
// error codes): there was no account to ask, so the live check has never run. A per-user source: each user connects
// their own advertising with an access token of a LinkedIn member who has a role on the ad account.
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
export const linkedinAdsSpec:SourceSpec={
 id:'linkedin_ads',name:'LinkedIn Ads',publisher:'LinkedIn Corporation',firstHand:true,
 homepage:'https://business.linkedin.com/marketing-solutions/ads',docs:'https://learn.microsoft.com/en-us/linkedin/marketing/integrations/ads-reporting/ads-reporting',base:'https://api.linkedin.com',
 terms:{licence:'The user\'s own account data, under the LinkedIn API Terms of Use and the LinkedIn Marketing API Program terms',use:'The numbers belong to the business that connected them and are read with a token of one of its members, allowed to read only (r_ads, r_ads_reporting); they are theirs alone to see among the platform\'s users. Read-only: nothing here creates or changes a campaign, an ad or a budget.'},
 access:{auth:'key',keyEnv:'LINKEDIN_ADS_ACCESS_TOKEN',perUser:true,settings:['account?'],paceMs:300,
  rateLimit:'A number of calls a day for the app and for each member, which LinkedIn shows in the app\'s own developer page and does not publish; the ad analytics also allow 45 million metric values in five minutes. Over either LinkedIn answers HTTP 429.',
  notes:'The versioned Marketing API (LinkedIn-Version 202611, X-Restli-Protocol-Version 2.0.0). The key of a connection is an access token of a LinkedIn member with a role on the ad account, made through an app that has the Advertising API product — which LinkedIn grants on application — with the permissions r_ads and r_ads_reporting. An app in the development tier reads up to five ad accounts. A token lasts 60 days, after which its user connects again with a new one. The token is sent as "Authorization: Bearer <token>", never in an address. Settings: {account} — optional, the number of the ad account read when an operation is not told one. A version is served for about a year: when LinkedIn stops serving this one it answers HTTP 426 and the platform needs a newer one.'},
 updates:'LinkedIn keeps crediting conversions to past days for as long as the campaign\'s own conversion window; days are counted in UTC.',
 coverage:'The ad accounts a member\'s token reaches on LinkedIn, their campaigns, and what each campaign did each day: spend, impressions, clicks, clicks through to the landing page, conversions and what they were worth.',
 operations:{
  accounts:{means:'The ad accounts the token reaches: name, currency, status, kind.',params:{count:{type:'integer',means:'How many (default 200, up to 5,000).'}},
   returns:{shape:'records',paging:'1,000 a request (pageSize); the next page is pageToken=<metadata.nextPageToken> while the answer gives one',fields:[{name:'id',means:'The ad account\'s number: what campaigns and results take as account',type:'id'},{name:'name',means:'The ad account\'s name',type:'string'},{name:'currency',means:'The currency it is billed in (ISO 4217)',type:'string'},
    {name:'status',means:'As LinkedIn says it: ACTIVE, DRAFT, CANCELED, PENDING_DELETION or REMOVED',type:'string'},{name:'kind',means:'BUSINESS or ENTERPRISE',type:'string'},{name:'test',means:'Whether it is a test account: true or false',type:'string'}]},
   examples:[{args:{},finds:'Every ad account the token reaches.'}],
   pitfalls:['Only the ad accounts on which the token\'s member has a role are listed.']},
  campaigns:{means:'The campaigns of one ad account: name, status, kind, how they are paid for.',
   params:{account:{type:'string',means:'The ad account, by its number (accounts lists them). Default: the connection\'s own setting, or the only one the token reaches.',example:'512345678'},count:{type:'integer',means:'How many (default 1000, up to 20,000).'}},
   returns:{shape:'records',paging:'1,000 a request (pageSize); the next page is pageToken=<metadata.nextPageToken> while the answer gives one',fields:[{name:'id',means:'The campaign\'s number',type:'id'},{name:'account_id',means:'The ad account\'s number',type:'id'},{name:'name',means:'The campaign\'s name',type:'string'},
    {name:'status',means:'As LinkedIn says it: ACTIVE, PAUSED, ARCHIVED, COMPLETED, CANCELED, DRAFT, PENDING_DELETION or REMOVED',type:'string'},{name:'kind',means:'TEXT_AD, SPONSORED_UPDATES, SPONSORED_INMAILS or DYNAMIC',type:'string'},{name:'cost_type',means:'How it is paid for: CPM, CPC or CPV',type:'string'},{name:'group_id',means:'The number of the campaign group it is in',type:'id'}]},
   examples:[{args:{},finds:'The campaigns of the connection\'s ad account.'}],
   pitfalls:['Campaigns of every status are listed, the archived and removed among them.']},
  results:{means:'What the advertising of one ad account did each day, a row a campaign and day: spend, impressions, clicks, conversions and what they were worth.',
   params:{account:{type:'string',means:'The ad account, by its number (accounts lists them). Default: the connection\'s own setting, or the only one the token reaches.',example:'512345678'},
    from:{type:'string',means:'First day, YYYY-MM-DD, by UTC. Default: 30 days up to `to`.',example:'2026-11-01'},to:{type:'string',means:'Last day, included. Default: today.',example:'2026-11-30'}},
   returns:{shape:'records',paging:'none: one answer of at most 15,000 rows',fields:[{name:'id',means:'Names the row: ad account, campaign and day',type:'id'},{name:'channel',means:'Always "LinkedIn Ads": what the advertising went through',type:'string'},{name:'account_id',means:'The ad account\'s number',type:'id'},{name:'account',means:'The ad account\'s name',type:'string'},
    {name:'campaign_id',means:'The campaign\'s number',type:'id'},{name:'campaign',means:'The campaign\'s name',type:'string'},{name:'date',means:'The day',unit:'YYYY-MM-DD, UTC',type:'date'},n('spend','What was spent','`currency`, major units'),n('impressions','Times an ad was on screen'),n('clicks','Clicks LinkedIn charges for or counts on the ad'),
    n('landing_page_clicks','Clicks that led to the advertiser\'s own page'),n('conversions','Conversions on the advertiser\'s site credited to the ads'),n('conversion_value','What those conversions were worth, as the advertiser set it','`currency`'),{name:'currency',means:'The ad account\'s currency (ISO 4217)',type:'string'}]},
   examples:[{args:{},finds:'The last 30 days of the connection\'s ad account, a row a campaign and day.'},{args:{account:'512345678',from:'2026-11-01',to:'2026-11-07'},finds:'The first week of November 2026.'}],
   pitfalls:['A campaign that was not shown on a day has no row for it.','LinkedIn gives 15,000 rows at most and no next page: a long period of an account with many campaigns is cut (the answer says so) — ask for fewer days.','conversions and conversion_value are empty unless the advertiser set up conversion tracking with LinkedIn.','Days are counted in UTC, not in the advertiser\'s own time zone.','Never sum spend across ad accounts of different currencies.']},
 },
 check:{operation:'accounts',args:{count:1},expect:{minRows:1,fields:['id','currency']}},
};
