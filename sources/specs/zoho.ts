import type {SourceSpec} from '../spec';
// Zoho CRM API v8, studied 2027-01-01 from the documentation only (zoho.com/crm/developer/docs/api/v8: get-records,
// modules-api, field-meta, auth-request, access-refresh, refresh, multi-dc, api-limits) — no account: the live check
// has never run. Zoho keeps accounts in separate data centres, each with its own addresses; a source is declared for
// each of those whose two addresses (where one signs in, where the API answers) are both written on the pages read:
// the United States, Europe and China. India, Australia, Japan, Canada, Saudi Arabia and the United Kingdom are not
// declared: their API addresses were not found written there.
// Not said on the pages read: a permission that reads every module without also writing (ZohoCRM.modules.ALL is the
// one that names no module); what comes back when a module is empty (taken as no rows); whether renewing a token
// accepts the client in the form rather than in the address.
const zoho=(id:string,where:string,accounts:string,api:string,env:string):SourceSpec=>({
 id,name:'Zoho CRM'+(where?' ('+where+')':''),publisher:'Zoho Corporation',firstHand:true,
 homepage:'https://www.zoho.com/crm/',docs:'https://www.zoho.com/crm/developer/docs/api/v8/get-records.html',base:api,
 terms:{licence:'The user\'s own Zoho CRM organisation, under the Zoho Terms of Service and its API terms',use:'The records belong to the organisation whose user connected them: what is read is theirs alone to see among the platform\'s users. Zoho offers no permission that reads every module without also writing; the platform asks for it, reads records and the names of modules and fields, and writes nothing there. The user may withdraw the platform\'s access at any time in their Zoho account, and connection.disconnect forgets the token here.'},
 access:{auth:'key',keyEnv:'ZOHO_CRM_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:accounts+'/oauth/v2/auth',token:accounts+'/oauth/v2/token',scopes:['ZohoCRM.modules.ALL','ZohoCRM.settings.modules.READ','ZohoCRM.settings.fields.READ'],clientIdEnv:env+'_CLIENT_ID',clientSecretEnv:env+'_CLIENT_SECRET',extra:{access_type:'offline'}},
  rateLimit:'Counted in credits over a rolling 24 hours — 5,000 on the free edition, 50,000 and more on paid ones; a page of records costs 1. Up to 5 to 25 calls at once by edition; there is no limit by the minute.',
  notes:'Connected by signing in (connection.begin). The operator first registers a server-based client in the Zoho API console of this data centre with the redirect address <PLATFORM_URL>/connect/back, and sets '+env+'_CLIENT_ID and '+env+'_CLIENT_SECRET where the platform is started. Access tokens last an hour and are renewed by the platform. An account kept in another data centre signs in to the source declared for that one.'},
 updates:'Live: each request reads the organisation as it is at that moment.',
 coverage:'One Zoho CRM organisation'+(where?' kept in '+where:'')+': the records of any of its modules — leads, contacts, accounts, deals, and the organisation\'s own — with the fields asked for.',
 operations:{
  modules:{means:'The modules of the organisation: what each is called and the name records takes.',params:{},
   returns:{shape:'records',fields:[{name:'module',means:'The name records and fields take (the API name)',type:'string'},{name:'name',means:'What it is called, in the plural',type:'string'},{name:'one',means:'What one of them is called',type:'string'},
    {name:'kind',means:'default (Zoho\'s own), custom, subform, linking or web',type:'string'},{name:'readable',means:'true when it can be read through the API'},{name:'visible',means:'true when it is shown in the organisation'}]},
   examples:[{args:{},finds:'Every module, Zoho\'s own and the organisation\'s.'}],pitfalls:['The module of meetings is named Events.']},
  fields:{means:'The fields of one module: the name records takes for each, its label and what it holds.',
   params:{module:{type:'string',means:'The module, by its name from modules.',example:'Leads',required:true}},
   returns:{shape:'records',fields:[{name:'field',means:'The name records takes (the API name)',type:'string'},{name:'label',means:'What it is called on the screen',type:'string'},{name:'type',means:'What it holds: text, email, phone, integer, currency, date, datetime, picklist, lookup, ownerlookup, boolean…',type:'string'},
    {name:'custom',means:'true for a field the organisation added'},{name:'read_only',means:'true when it cannot be written'},{name:'length',means:'How long its value may be',type:'number'}]},
   examples:[{args:{module:'Deals'},finds:'The fields of deals.'}],pitfalls:['Ask this first: records wants the fields named, by these names.']},
  records:{means:'The records of one module with the fields named, the most recently changed first.',
   params:{module:{type:'string',means:'The module, by its name from modules.',example:'Deals',required:true},fields:{type:'string',means:'The fields wanted, by their names from fields, with commas; up to 50.',example:'Deal_Name,Amount,Stage,Closing_Date,Owner',required:true},
    count:{type:'integer',means:'How many records (default 200, up to 100,000).'}},
   returns:{shape:'table',paging:'200 a request (per_page); the next page is page_token=<info.next_page_token> while info.more_records is true',fields:[{name:'id',means:'The record\'s id',type:'id'},{name:'(the fields asked for)',means:'Each under its own name; a field that points to another record or to a user gives that one\'s name, with its id under <field>_id'}],limits:'Up to 100,000 records of a module can be paged through.'},
   examples:[{args:{module:'Deals',fields:'Deal_Name,Amount,Stage,Closing_Date,Owner'},finds:'The 200 most recently changed deals.'},{args:{module:'Leads',fields:'Last_Name,Company,Email,Lead_Source,Created_Time',count:5000},finds:'5,000 leads.'}],
   pitfalls:['Field names are Zoho\'s API names (Deal_Name, not "Deal Name"): fields lists them.','Each 200 records cost one credit of the organisation\'s day.','A page token lasts 24 hours and is its user\'s own.']},
 },
 check:{operation:'modules',args:{},expect:{minRows:1,fields:['module','name']}},
});
export const zohoCrmSpecs:SourceSpec[]=[
 zoho('zoho_crm','','https://accounts.zoho.com','https://www.zohoapis.com','ZOHO_CRM'),
 zoho('zoho_crm_eu','Europe','https://accounts.zoho.eu','https://www.zohoapis.eu','ZOHO_CRM_EU'),
 zoho('zoho_crm_cn','China','https://accounts.zoho.com.cn','https://www.zohoapis.com.cn','ZOHO_CRM_CN'),
];
