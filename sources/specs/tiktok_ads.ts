import type {SourceSpec,FieldSpec} from '../spec';
// TikTok Ads, studied 2026-12-23 from the documentation only, read in a browser (business-api.tiktok.com/portal/docs,
// version 2.0: run a synchronous report, report types, supported metrics for Ad Reports, obtain an advertiser access
// token, return codes): there was no account to ask, so the live check has never run. A per-user source: each user
// connects their own ad account with an advertiser access token.
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
export const tiktokAdsSpec:SourceSpec={
 id:'tiktok_ads',name:'TikTok Ads',publisher:'TikTok for Business',firstHand:true,
 homepage:'https://ads.tiktok.com',docs:'https://business-api.tiktok.com/portal/docs/run-a-synchronous-report/v2.0',base:'https://business-api.tiktok.com',
 terms:{licence:'The user\'s own account data, under the TikTok for Business developer terms',use:'The numbers belong to the business that connected them and are read with a token its own app was given for the ad account; they are theirs alone to see among the platform\'s users. Read-only: nothing here creates or changes a campaign, an ad or a budget.'},
 access:{auth:'key',keyEnv:'TIKTOK_ADS_ACCESS_TOKEN',perUser:true,settings:['account','currency?'],paceMs:300,
  rateLimit:'TikTok limits calls by endpoint, by app and by user, without publishing the numbers on the pages read; over them it answers with the codes 40100, 40132 or 40133. One answer reports on 20,000 ads at most.',
  notes:'TikTok API for Business, version 2.0 (GET /open_api/v2.0/report/integrated/get/). The key of a connection is an advertiser access token: made by the user\'s own developer app (business-api.tiktok.com, My Apps) once the ad account has authorised it — a long-term one, which does not expire (a short-term one runs out after 24 hours). It is sent in the header "Access-Token", never in an address. Settings: {"account": "<advertiser ID>"} — the number of the ad account, as TikTok Ads Manager shows it — and optionally "currency", the account\'s currency as a three-letter code, which the report itself does not give at this level. Not read in the documentation: which metrics each dimension allows, and how to list the ad accounts a token reaches in version 2.0.'},
 updates:'TikTok keeps crediting conversions to past days for as long as the attribution window; days are counted in the ad account\'s time zone.',
 coverage:'One ad account on TikTok, and what each of its campaigns did each day: spend, impressions, clicks to the destination, conversions, website purchases and what they were worth.',
 operations:{
  results:{means:'What the advertising of the ad account did each day, a row a campaign and day: spend, impressions, clicks, conversions, website purchases and what they were worth.',
   params:{account:{type:'string',means:'The ad account, by its number (the advertiser ID). Default: the connection\'s own setting.',example:'7012345678901234567'},
    from:{type:'string',means:'First day, YYYY-MM-DD, by the ad account\'s clock. Default: 30 days up to `to`.',example:'2026-11-01'},to:{type:'string',means:'Last day, included. Default: today.',example:'2026-11-30'},
    count:{type:'integer',means:'How many rows (default 20,000, up to 100,000). Each 1,000 is one request.'}},
   returns:{shape:'records',paging:'1,000 a request (page_size), page after page up to page_info.total_page; a period longer than 30 days is asked 30 days at a time',fields:[{name:'id',means:'Names the row: ad account, campaign and day',type:'id'},{name:'channel',means:'Always "TikTok Ads": what the advertising went through',type:'string'},{name:'account_id',means:'The ad account\'s number',type:'id'},
    {name:'campaign_id',means:'The campaign\'s number',type:'id'},{name:'campaign',means:'The campaign\'s name',type:'string'},{name:'date',means:'The day',unit:'YYYY-MM-DD, the ad account\'s time zone',type:'date'},n('spend','What was spent','the account\'s currency, major units'),n('impressions','Times an ad was shown'),n('clicks','Clicks from an ad to its destination'),
    n('conversions','Times an ad led to the event the campaign is optimised for'),n('purchases','Website purchases credited to the ads'),n('purchase_value','What those website purchases were worth','the account\'s currency'),{name:'currency',means:'The connection\'s "currency" setting (empty when it has none): TikTok does not give it at this level',type:'string'}]},
   examples:[{args:{},finds:'The last 30 days of the connection\'s ad account, a row a campaign and day.'},{args:{from:'2026-09-01',to:'2026-11-30'},finds:'Three months, asked 30 days at a time.'}],
   pitfalls:['A campaign that spent nothing and was not shown on a day may have no row for it.','purchases and purchase_value are website purchases only (the TikTok pixel or Events API); they are empty when the business sends none, and when TikTok refuses those figures for the report.','An account with more than 20,000 ads is reported in part (the answer says so): ask for fewer days.','conversions are whatever each campaign is optimised for — different campaigns count different things.','Never sum spend across ad accounts of different currencies.']},
 },
 check:{operation:'results',args:{count:1},expect:{minRows:0,fields:['id','spend']}},
};
