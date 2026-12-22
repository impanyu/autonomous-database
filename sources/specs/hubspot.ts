import type {SourceSpec,FieldSpec,ParamSpec} from '../spec';
// HubSpot, studied 2026-12-21 from the documentation only (developers.hubspot.com/docs/api-reference/latest/crm/objects:
// contacts, companies and deals "get" pages of version 2026-09; the CRM v3 guides for the page size and the paging;
// /docs/apps/developer-platform/build-apps/authentication/overview and /docs/apps/legacy-apps/private-apps/overview
// for the token and the limits): there was no account to ask, so the live check has never run. A per-user source:
// each user connects their own HubSpot account with a token made there.
const count:ParamSpec={type:'integer',means:'How many, oldest first (default 100, up to 50,000). Each 100 is one request.'};
const archived:ParamSpec={type:'boolean',means:'true: the ones in the recycling bin instead of the live ones.'};
const paging='100 a request (limit), in the order of record ids; the next page is after=<paging.next.after> until an answer has no paging';
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const stamps:FieldSpec[]=[time('created_at','When the record was created'),time('updated_at','Last change'),{name:'archived',means:'true for a record in the recycling bin'}];
const owner:FieldSpec={name:'owner_id',means:'The HubSpot user who owns the record (hubspot_owner_id)',type:'id'};
const place=(of:string):FieldSpec[]=>[{name:'city',means:of+' city',type:'string'},{name:'state',means:of+' state or region',type:'string'},{name:'country',means:of+' country, as it was typed (a name or a code)',type:'string'},{name:'zip',means:of+' postal code',type:'string'}];
export const hubspotSpec:SourceSpec={
 id:'hubspot',name:'HubSpot',publisher:'HubSpot, Inc.',firstHand:true,
 homepage:'https://www.hubspot.com',docs:'https://developers.hubspot.com/docs/api-reference/latest/crm/objects/contacts/get-contacts',base:'https://api.hubapi.com',
 terms:{licence:'The user\'s own account data, under the HubSpot Developer Terms and the customer\'s own agreement with HubSpot',use:'The data belongs to the account holder who connected it and is read with a token they made for this; it is theirs alone to see. Contacts hold personal data (names, emails, phones): the account holder is its controller. Read-only: nothing here creates or changes a record.'},
 access:{auth:'key',keyEnv:'HUBSPOT_ACCESS_TOKEN',perUser:true,paceMs:150,
  rateLimit:'Per app: 100 requests in 10 seconds on Free and Starter, 190 on Professional and Enterprise; per account 250,000 a day (625,000 Professional, 1,000,000 Enterprise). A refused request is HTTP 429.',
  notes:'The key of a connection is an access token of the account, sent as "Authorization: Bearer <token>": a service key, the token of an app with static auth, or the token of a legacy private app (Development > Legacy apps > the app > Auth > Show token; such apps can no longer be created since 26 October 2026, existing ones keep working). It needs the scopes crm.objects.contacts.read, crm.objects.companies.read and crm.objects.deals.read. No settings. Asked at the dated version 2026-09 of the CRM objects API (/crm/objects/2026-09/…), where deals are the object type 0-3.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'One HubSpot account (the one the token belongs to): its contacts, companies and deals, with HubSpot\'s standard properties — not the account\'s custom ones.',
 operations:{
  contacts:{means:'Contacts of the CRM, oldest first: who they are, how to reach them, where they stand.',params:{archived,count},
   returns:{shape:'records',paging,fields:[{name:'id',means:'Record id of the contact',type:'id'},{name:'email',means:'Primary email',type:'string'},{name:'first_name',means:'First name',type:'string'},{name:'last_name',means:'Last name',type:'string'},{name:'name',means:'First and last name',type:'string'},{name:'phone',means:'Phone',type:'string'},{name:'mobile',means:'Mobile phone',type:'string'},
    {name:'company',means:'Company name as typed on the contact',type:'string'},{name:'job_title',means:'Job title',type:'string'},{name:'lifecycle_stage',means:'subscriber, lead, marketingqualifiedlead, salesqualifiedlead, opportunity, customer, evangelist, other — or the account\'s own stages',type:'string'},{name:'lead_status',means:'Lead status (NEW, OPEN, IN_PROGRESS … as the account defines them)',type:'string'},
    ...place('Their'),{name:'website',means:'Website',type:'url'},{name:'company_id',means:'Record id of the contact\'s primary company (companies)',type:'id'},owner,...stamps]},
   examples:[{args:{count:1000},finds:'The first 1,000 contacts of the account.'},{args:{archived:true},finds:'Contacts in the recycling bin.'}],
   pitfalls:['The list cannot be filtered or sorted: it comes oldest first, so a small count shows the oldest contacts, not the newest.','Only HubSpot\'s standard properties are read; a property the account does not have comes back empty.','country is free text unless the account restricts it: "US", "USA" and "United States" may all appear.']},
  companies:{means:'Companies of the CRM, oldest first: name, domain, trade, size, place.',params:{archived,count},
   returns:{shape:'records',paging,fields:[{name:'id',means:'Record id of the company',type:'id'},{name:'name',means:'Name',type:'string'},{name:'domain',means:'Its website domain: what HubSpot tells companies apart by',type:'string'},{name:'website',means:'Website',type:'url'},{name:'industry',means:'Industry, in HubSpot\'s list (COMPUTER_SOFTWARE …)',type:'string'},{name:'kind',means:'Type: PROSPECT, PARTNER, RESELLER, VENDOR, OTHER — or the account\'s own',type:'string'},
    {name:'phone',means:'Phone',type:'string'},...place('Its'),{name:'employees',means:'Number of employees',type:'number'},{name:'annual_revenue',means:'Annual revenue',unit:'the account\'s company currency',type:'number'},{name:'lifecycle_stage',means:'lead, opportunity, customer …',type:'string'},{name:'description',means:'What the company does',type:'string'},owner,...stamps]},
   examples:[{args:{count:5000},finds:'The first 5,000 companies of the account.'}],
   pitfalls:['The list cannot be filtered or sorted: it comes oldest first.','annual_revenue carries no currency: it is in the account\'s company currency.']},
  deals:{means:'Deals of the CRM, oldest first: what each is worth, its stage and pipeline, when it closes, whether it was won.',params:{archived,count},
   returns:{shape:'records',paging,fields:[{name:'id',means:'Record id of the deal',type:'id'},{name:'name',means:'Deal name',type:'string'},{name:'amount',means:'What the deal is worth',unit:'`currency`, major units',type:'number'},{name:'currency',means:'Currency of the amount (ISO 4217); empty where the account has one currency only',type:'string'},
    {name:'stage',means:'The stage\'s internal id (appointmentscheduled, closedwon, closedlost … or a number for a stage the account made)',type:'string'},{name:'pipeline',means:'The pipeline\'s internal id ("default" for the first)',type:'string'},{name:'close_date',means:'When it closed or is expected to',unit:'ISO 8601, UTC',type:'date'},{name:'kind',means:'newbusiness or existingbusiness',type:'string'},
    {name:'closed',means:'true once it is in a closed stage, won or lost'},{name:'won',means:'true once it is closed and won'},{name:'probability',means:'The chance of winning its stage carries',unit:'0–1',type:'number'},{name:'company_id',means:'Record id of the first company it is linked to (companies)',type:'id'},owner,...stamps]},
   examples:[{args:{count:10000},finds:'The first 10,000 deals: summing amount where won is true gives what was sold.'}],
   pitfalls:['stage and pipeline are internal ids, not the labels the account shows: closed and won say how a deal ended whatever its stages are called.','The list cannot be filtered or sorted: it comes oldest first.','A deal linked to several companies shows only the first.','Never sum amount across currencies without grouping by currency.']},
 },
 check:{operation:'contacts',args:{count:1},expect:{minRows:1,fields:['id','created_at']}},
};
