import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Salesforce (Sales Cloud), studied 2026-12-22 from developer.salesforce.com (REST API Developer Guide: execute a SOQL
// query) and help.salesforce.com (OAuth 2.0 web server flow); no org: never asked live. A user's own org, signed in to
// (OAuth 2, authorization code with PKCE) and asked with the access token as a Bearer token at
// https://<MyDomainName>.my.salesforce.com/services/data/v64.0/query?q=<SOQL>. An answer holds records, totalSize and
// done; when it is not done, nextRecordsUrl is the address of the rest (asked as it is, no parameters). Only the
// standard fields of the standard objects are asked for: an org's own fields (…__c) differ by org.
export const salesforce:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SALESFORCE_ACCESS_TOKEN',VERSION='v64.0';
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DAY=/^\d{4}-\d{2}-\d{2}$/;
type Org={root:string;headers:Record<string,string>;domain:string};
function open(c:ToolCtx):Org{
 const key=c.env(KEY);
 if(!key)throw Error('Salesforce is asked with a user\'s own sign-in: ask through a connection (connection.begin({source: "salesforce", settings: {domain: "<MyDomainName>"}}) gives the address to sign in at).');
 const domain=String(c.settings?.domain||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\.(my\.salesforce|lightning\.force)\.com.*$/,'');
 if(!/^[a-z0-9][a-z0-9-]{0,62}(--[a-z0-9]+)?(\.(sandbox|develop|scratch|trailblaze))?$/.test(domain))throw Error('The connection does not say which org: settings {domain: "<MyDomainName>"}, the first part of the org\'s address (MyDomainName.my.salesforce.com; shown in Setup under My Domain).');
 return {root:'https://'+domain+'.my.salesforce.com',headers:{Authorization:'Bearer '+key,Accept:'application/json'},domain};
}
async function query(c:ToolCtx,o:Org,soql:string,want:number):Promise<Obj[]>{
 const rows:Obj[]=[];let next='/services/data/'+VERSION+'/query?q='+encodeURIComponent(soql);
 for(let n=0;rows.length<want&&next&&n<1000;n++){
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(o.root+next,{headers:o.headers,noCache:true}).catch((e:unknown)=>{
   if(e instanceof PublicHttpError&&e.status===401)throw Error('Salesforce did not accept this connection (HTTP 401): the session ran out or access was withdrawn. Its user signs in again (connection.begin({source: "salesforce"})).');
   if(e instanceof PublicHttpError&&e.status===403)throw Error('Salesforce refused this (HTTP 403): the org\'s API requests for the day are used up, or its edition or this user\'s profile has no API access. '+e.message);
   if(e instanceof PublicHttpError&&e.status===400)throw Error('Salesforce could not answer for this user (HTTP 400): a standard field or the object itself is hidden from them in this org, or the object is not in its edition. '+e.message);
   if(e instanceof PublicHttpError&&e.status===404)throw Error('There is no such org or API version at '+o.domain+'.my.salesforce.com (HTTP 404): check the domain of the connection.');
   throw e;}) as Obj;
  const got:Obj[]=Array.isArray(r?.records)?r.records:[];rows.push(...got);
  next=r?.done===false&&typeof r?.nextRecordsUrl==='string'&&r.nextRecordsUrl.startsWith('/services/data/')?r.nextRecordsUrl:'';
  if(!got.length)break;}
 return rows.slice(0,want);
}
// One object: its fields, the filters asked for, last changed first.
const read=(c:ToolCtx,object:string,fields:string[],where:string[],want:number)=>{const o=open(c);
 return query(c,o,'SELECT '+fields.join(', ')+' FROM '+object+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY LastModifiedDate DESC LIMIT '+want,want).then(rows=>({o,rows}));};
const since=(d?:string)=>d?['LastModifiedDate >= '+d+'T00:00:00Z']:[];
const out=(title:string,rows:Obj[])=>({title,source:'Salesforce REST API '+VERSION+' (the connected org)',rows});
const page=(o:Org,id:unknown)=>o.root+'/'+id;
const count=opt(int('How many (default 500, up to 50,000). Each 2,000 is one request.',1,50000));
const changed_from=opt(str('Only those changed on or after this day (UTC).',10,DAY));
return {id:'salesforce',name:'Salesforce',description:'A user\'s own Salesforce org, read-only: accounts, contacts, leads, opportunities (the pipeline) and cases, with the people who own them — asked after its user signed in, through a connection.',available:env=>!!env(KEY),tools:[
 tool('accounts','Accounts (companies you sell to): name, industry, size, where, who owns it.',{changed_from,count},
  async(a,c)=>{const {o,rows}=await read(c,'Account',['Id','Name','Type','Industry','AnnualRevenue','NumberOfEmployees','Website','Phone','BillingCity','BillingState','BillingCountry','ParentId','OwnerId','Owner.Name','CreatedDate','LastModifiedDate'],since(a.changed_from),a.count||500);
   return out('Salesforce accounts',rows.map(x=>({id:x.Id,name:txt(x.Name),type:txt(x.Type),industry:txt(x.Industry),annual_revenue:num(x.AnnualRevenue),employees:num(x.NumberOfEmployees),website:txt(x.Website),phone:txt(x.Phone),city:txt(x.BillingCity),state:txt(x.BillingState),country:txt(x.BillingCountry),parent_id:txt(x.ParentId),owner_id:txt(x.OwnerId),owner:txt(x.Owner?.Name),created_at:txt(x.CreatedDate),updated_at:txt(x.LastModifiedDate),url:page(o,x.Id)})));}),
 tool('contacts','Contacts (people at accounts): name, title, address, the account each is of.',{changed_from,count},
  async(a,c)=>{const {o,rows}=await read(c,'Contact',['Id','Name','FirstName','LastName','Title','Department','Email','Phone','MobilePhone','AccountId','Account.Name','LeadSource','MailingCity','MailingCountry','OwnerId','Owner.Name','CreatedDate','LastModifiedDate'],since(a.changed_from),a.count||500);
   return out('Salesforce contacts',rows.map(x=>({id:x.Id,name:txt(x.Name),first_name:txt(x.FirstName),last_name:txt(x.LastName),title:txt(x.Title),department:txt(x.Department),email:txt(x.Email),phone:txt(x.Phone),mobile:txt(x.MobilePhone),account_id:txt(x.AccountId),account:txt(x.Account?.Name),lead_source:txt(x.LeadSource),city:txt(x.MailingCity),country:txt(x.MailingCountry),owner_id:txt(x.OwnerId),owner:txt(x.Owner?.Name),created_at:txt(x.CreatedDate),updated_at:txt(x.LastModifiedDate),url:page(o,x.Id)})));}),
 tool('leads','Leads (people not yet qualified): name, company, where they came from, status, whether converted.',{status:opt(oneOf(['open','converted'],'Only leads not yet converted, or only converted ones.')),changed_from,count},
  async(a,c)=>{const {o,rows}=await read(c,'Lead',['Id','Name','Company','Title','Email','Phone','Status','LeadSource','Industry','Rating','AnnualRevenue','NumberOfEmployees','City','Country','IsConverted','ConvertedDate','ConvertedAccountId','ConvertedOpportunityId','OwnerId','Owner.Name','CreatedDate','LastModifiedDate'],
    [...(a.status?['IsConverted = '+(a.status==='converted')]:[]),...since(a.changed_from)],a.count||500);
   return out('Salesforce leads',rows.map(x=>({id:x.Id,name:txt(x.Name),company:txt(x.Company),title:txt(x.Title),email:txt(x.Email),phone:txt(x.Phone),status:txt(x.Status),source:txt(x.LeadSource),industry:txt(x.Industry),rating:txt(x.Rating),annual_revenue:num(x.AnnualRevenue),employees:num(x.NumberOfEmployees),city:txt(x.City),country:txt(x.Country),converted:x.IsConverted??null,converted_on:txt(x.ConvertedDate),converted_account_id:txt(x.ConvertedAccountId),converted_opportunity_id:txt(x.ConvertedOpportunityId),owner_id:txt(x.OwnerId),owner:txt(x.Owner?.Name),created_at:txt(x.CreatedDate),updated_at:txt(x.LastModifiedDate),url:page(o,x.Id)})));}),
 tool('opportunities','Opportunities (deals, the pipeline): stage, amount, close date, probability, won or lost, the account and the owner.',
  {status:opt(oneOf(['open','won','lost'],'Only deals still open, only won, or only lost.')),close_from:opt(str('Closing on or after this day.',10,DAY)),close_to:opt(str('Closing on or before this day.',10,DAY)),changed_from,count},
  async(a,c)=>{const {o,rows}=await read(c,'Opportunity',['Id','Name','StageName','Amount','Probability','ExpectedRevenue','CloseDate','IsClosed','IsWon','ForecastCategoryName','Type','LeadSource','NextStep','AccountId','Account.Name','OwnerId','Owner.Name','CreatedDate','LastModifiedDate'],
    [...(a.status==='open'?['IsClosed = false']:a.status==='won'?['IsWon = true']:a.status==='lost'?['IsClosed = true','IsWon = false']:[]),...(a.close_from?['CloseDate >= '+a.close_from]:[]),...(a.close_to?['CloseDate <= '+a.close_to]:[]),...since(a.changed_from)],a.count||500);
   return out('Salesforce opportunities',rows.map(x=>({id:x.Id,name:txt(x.Name),stage:txt(x.StageName),amount:num(x.Amount),probability:num(x.Probability)===null?null:num(x.Probability)!/100,expected_revenue:num(x.ExpectedRevenue),close_date:txt(x.CloseDate),closed:x.IsClosed??null,won:x.IsWon??null,forecast:txt(x.ForecastCategoryName),type:txt(x.Type),source:txt(x.LeadSource),next_step:txt(x.NextStep),account_id:txt(x.AccountId),account:txt(x.Account?.Name),owner_id:txt(x.OwnerId),owner:txt(x.Owner?.Name),created_at:txt(x.CreatedDate),updated_at:txt(x.LastModifiedDate),url:page(o,x.Id)})));}),
 tool('cases','Cases (customer service): subject, status, priority, how it came, when it was closed, the account and contact.',{status:opt(oneOf(['open','closed'],'Only cases still open, or only closed ones.')),changed_from,count},
  async(a,c)=>{const {o,rows}=await read(c,'Case',['Id','CaseNumber','Subject','Status','Priority','Origin','Type','Reason','IsClosed','IsEscalated','ClosedDate','AccountId','Account.Name','ContactId','Contact.Name','OwnerId','CreatedDate','LastModifiedDate'],
    [...(a.status?['IsClosed = '+(a.status==='closed')]:[]),...since(a.changed_from)],a.count||500);
   return out('Salesforce cases',rows.map(x=>({id:x.Id,number:txt(x.CaseNumber),subject:txt(x.Subject),status:txt(x.Status),priority:txt(x.Priority),origin:txt(x.Origin),type:txt(x.Type),reason:txt(x.Reason),closed:x.IsClosed??null,escalated:x.IsEscalated??null,closed_at:txt(x.ClosedDate),account_id:txt(x.AccountId),account:txt(x.Account?.Name),contact_id:txt(x.ContactId),contact:txt(x.Contact?.Name),owner_id:txt(x.OwnerId),created_at:txt(x.CreatedDate),updated_at:txt(x.LastModifiedDate),url:page(o,x.Id)})));}),
]};
})();
