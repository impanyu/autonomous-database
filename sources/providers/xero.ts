import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Xero, studied 2026-12-21 from developer.xero.com (no account: never asked live). A user's own organisation's books,
// read through the Accounting API with the token of a sign-in (OAuth 2 with PKCE) sent as a Bearer token. A token
// may reach several organisations ("tenants"): GET https://api.xero.com/connections lists them ([{tenantId,
// tenantType, tenantName}]) and every other request says which in the header xero-tenant-id — the connection's
// setting tenant, or the only organisation there is. Lists are GET https://api.xero.com/api.xro/2.0/<Things>?page=1
// &pageSize=…&where=…&order=…, answered as JSON only when asked (Accept), {pagination:{page,pageSize,pageCount,
// itemCount}, <Things>:[…]}; a filter is written in Xero's own way (Type=="ACCREC", Date >= DateTime(2026, 01, 01)).
// A date comes as "/Date(1518685950940+0000)/" (milliseconds), amounts sometimes as text. A report is GET
// …/Reports/ProfitAndLoss?fromDate=…&toDate=…, answered {Reports:[{Rows:[{RowType:"Header",Cells}, {RowType:
// "Section", Title, Rows:[{RowType:"Row"|"SummaryRow", Cells:[{Value, Attributes:[{Id:"account",Value}]}]}]}]}]}.
export const xero:ProviderDef=(()=>{
const {str,int,bool,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='XERO_ACCESS_TOKEN',API='https://api.xero.com/api.xro/2.0/',CONNECTIONS='https://api.xero.com/connections',PAGE=500;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const flag=(v:unknown):boolean|null=>v===true||v==='true'?true:v===false||v==='false'?false:null;
const DAY=/^\d{4}-\d{2}-\d{2}$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// "/Date(1518685950940+0000)/" → a moment; day: only its day (the dates of documents are days, given at midnight UTC).
const moment=(v:unknown,twin?:unknown):string|null=>{const m=/\/Date\((-?\d+)(?:[+-]\d{4})?\)\//.exec(String(v??''));
 if(m){const d=new Date(Number(m[1]));return Number.isNaN(d.getTime())?null:d.toISOString();}
 const s=txt(twin)||txt(v);if(!s)return null;const d=new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(s)?s:s+'Z');return Number.isNaN(d.getTime())?null:d.toISOString();};
const dayOf=(v:unknown,twin?:unknown):string|null=>{const m=moment(v,twin);return m?m.slice(0,10):null;};
const bearer=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Xero is asked with a user\'s own account: ask through a connection (connection.begin({source: "xero"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key,Accept:'application/json'};};
const refused=(what:string)=>(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Xero did not accept this connection (HTTP 401): access was withdrawn or ran out, or the sign-in did not allow reading '+what+'. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===403)throw Error('This connection may not read '+what+' (HTTP 403): the organisation (tenant) is not one its user connected, or the user\'s role in Xero does not show these. '+e.message);
 if(e instanceof PublicHttpError&&e.status===429)throw Error('Xero is asked too fast or too much (HTTP 429): 60 requests a minute and a daily number for an organisation. Wait, then ask again. '+e.message);
 throw e;};
async function tenants(c:ToolCtx):Promise<Obj[]>{
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 const r=await c.http.json(CONNECTIONS,{headers:bearer(c),noCache:true}).catch(refused('the organisations'));
 return (Array.isArray(r)?r:[]).map((x:Obj)=>({id:txt(x.tenantId),name:txt(x.tenantName),type:txt(x.tenantType),connected_at:moment(x.createdDateUtc),updated_at:moment(x.updatedDateUtc)}));
}
// Which organisation: the connection's own, or the only one the sign-in reaches.
async function open(c:ToolCtx):Promise<{headers:Record<string,string>;tenant:string}>{
 const headers=bearer(c),said=String(c.settings?.tenant||'').trim();
 if(said){if(!UUID.test(said))throw Error('The connection\'s setting tenant is the id of an organisation, as organisations lists it.');return {headers:{...headers,'xero-tenant-id':said},tenant:said};}
 const all=(await tenants(c)).filter(t=>t.type==='ORGANISATION'&&t.id);
 if(all.length===1)return {headers:{...headers,'xero-tenant-id':String(all[0].id)},tenant:String(all[0].id)};
 if(!all.length)throw Error('This sign-in reaches no Xero organisation.');
 throw Error('This sign-in reaches '+all.length+' organisations: its user connects again with settings {"tenant": "<id>"}. '+all.slice(0,20).map(t=>t.id+' ('+t.name+')').join(', ')+'.');
}
// One list, page after page; `at` is the name the answer keeps its objects under.
async function list(c:ToolCtx,at:string,want:number,params:Record<string,string|undefined>):Promise<{rows:Obj[];tenant:string}>{
 const o=await open(c),rows:Obj[]=[];
 for(let page=1;rows.length<want;page++){
  const p=new URLSearchParams(Object.entries(params).filter(([,v])=>v!==undefined&&v!=='') as [string,string][]);p.set('page',String(page));p.set('pageSize',String(PAGE));
  const r=await c.http.json(API+at+'?'+p,{headers:o.headers,noCache:true}).catch(refused(at.toLowerCase())) as Obj;
  const got:Obj[]=Array.isArray(r?.[at])?r[at]:[];rows.push(...got);
  if(got.length<PAGE||(Number(r?.pagination?.pageCount)>0&&page>=Number(r.pagination.pageCount)))break;}
 return {rows:rows.slice(0,want),tenant:o.tenant};
}
const dateTime=(d:string)=>'DateTime('+d.slice(0,4)+', '+d.slice(5,7)+', '+d.slice(8,10)+')';
const between=(a:Obj):string[]=>{if(a.from&&a.to&&a.from>a.to)throw Error('from is not after to.');return [...(a.from?['Date >= '+dateTime(a.from)]:[]),...(a.to?['Date <= '+dateTime(a.to)]:[])];};
const out=(title:string,tenant:string,rows:Obj[])=>({title,source:'Xero Accounting API 2.0 (the connected account): organisation '+tenant,rows});
const from=opt(str('Dated on or after this day, "2026-01-01".',10,DAY)),to=opt(str('Dated on or before this day.',10,DAY));
const count=opt(int('How many, the latest first (default 1000, up to 50,000). Each 500 is one request.',1,50000));
return {id:'xero',name:'Xero',description:'A user\'s own Xero organisation, read-only: invoices and bills, contacts, payments, bank transactions, and the profit and loss report as rows.',available:env=>!!env(KEY),tools:[
 tool('organisations','The Xero organisations this sign-in reaches.',{},
  async(_a,c)=>({title:'Xero organisations',source:'Xero API (the connected account)',rows:await tenants(c)})),
 tool('invoices','Invoices, the latest first: sales invoices sent to customers and bills received from suppliers — number, contact, dates, total, what is still owed, status.',
  {kind:opt(oneOf(['sales','bills'],'Only sales invoices (to customers) or only bills (from suppliers). Default: both.')),status:opt(oneOf(['DRAFT','SUBMITTED','AUTHORISED','PAID','VOIDED','DELETED'],'Only invoices in this status (AUTHORISED: approved and awaiting payment).')),from,to,count},
  async(a,c)=>{const r=await list(c,'Invoices',a.count||1000,{where:[...(a.kind?['Type=="'+(a.kind==='sales'?'ACCREC':'ACCPAY')+'"']:[]),...between(a)].join(' and ')||undefined,Statuses:a.status,order:'Date DESC'});
   return out('Xero invoices',r.tenant,r.rows.map(x=>({id:String(x.InvoiceID),number:txt(x.InvoiceNumber),kind:x.Type==='ACCREC'?'sale':x.Type==='ACCPAY'?'bill':txt(x.Type),status:txt(x.Status),date:dayOf(x.Date,x.DateString),due_date:dayOf(x.DueDate,x.DueDateString),total:num(x.Total),subtotal:num(x.SubTotal),tax:num(x.TotalTax),
    amount_due:num(x.AmountDue),amount_paid:num(x.AmountPaid),amount_credited:num(x.AmountCredited),currency:txt(x.CurrencyCode),contact_id:txt(x.Contact?.ContactID),contact:txt(x.Contact?.Name),reference:txt(x.Reference),paid_on:dayOf(x.FullyPaidOnDate),updated_at:moment(x.UpdatedDateUTC,x.UpdatedDateUTCString)})));}),
 tool('contacts','Contacts of the organisation — customers and suppliers — by name: how to reach them, where they are.',{archived:opt(bool('true: archived contacts too.')),count:opt(int('How many, by name (default 1000, up to 50,000).',1,50000))},
  async(a,c)=>{const r=await list(c,'Contacts',a.count||1000,{order:'Name',includeArchived:a.archived?'true':undefined});
   return out('Xero contacts',r.tenant,r.rows.map(x=>{const ph:Obj=(x.Phones||[]).find((p:Obj)=>p?.PhoneNumber&&p.PhoneType==='DEFAULT')||(x.Phones||[]).find((p:Obj)=>p?.PhoneNumber)||{};
    const ad:Obj=(x.Addresses||[]).find((p:Obj)=>p?.AddressType==='STREET'&&(p.City||p.Country||p.AddressLine1))||(x.Addresses||[]).find((p:Obj)=>p?.City||p?.Country||p?.AddressLine1)||{};
    return {id:String(x.ContactID),name:txt(x.Name),first_name:txt(x.FirstName),last_name:txt(x.LastName),email:txt(x.EmailAddress),phone:[ph.PhoneCountryCode,ph.PhoneAreaCode,ph.PhoneNumber].filter(Boolean).join(' ')||null,status:txt(x.ContactStatus),is_customer:flag(x.IsCustomer),is_supplier:flag(x.IsSupplier),
     address:txt(ad.AddressLine1),city:txt(ad.City),region:txt(ad.Region),postal_code:txt(ad.PostalCode),country:txt(ad.Country),currency:txt(x.DefaultCurrency),account_number:txt(x.AccountNumber),tax_number:txt(x.TaxNumber),updated_at:moment(x.UpdatedDateUTC)};}));}),
 tool('payments','Payments on invoices and bills, the latest first: amount, the invoice paid, who it was with, the account it went through.',{from,to,count},
  async(a,c)=>{const r=await list(c,'Payments',a.count||1000,{where:between(a).join(' and ')||undefined,order:'Date DESC'});
   return out('Xero payments',r.tenant,r.rows.map(x=>({id:String(x.PaymentID),date:dayOf(x.Date,x.DateString),amount:num(x.Amount),currency:txt(x.Invoice?.CurrencyCode),type:txt(x.PaymentType),status:txt(x.Status),reference:txt(x.Reference),reconciled:flag(x.IsReconciled),
    invoice_id:txt(x.Invoice?.InvoiceID),invoice_number:txt(x.Invoice?.InvoiceNumber),contact_id:txt(x.Invoice?.Contact?.ContactID),contact:txt(x.Invoice?.Contact?.Name),account_id:txt(x.Account?.AccountID),account_code:txt(x.Account?.Code),updated_at:moment(x.UpdatedDateUTC,x.UpdatedDateUTCString)})));}),
 tool('bank_transactions','Money spent and received on the bank accounts outside invoices, the latest first: amount, who it was with, the bank account.',{from,to,count},
  async(a,c)=>{const r=await list(c,'BankTransactions',a.count||1000,{where:between(a).join(' and ')||undefined,order:'Date DESC'});
   return out('Xero bank transactions',r.tenant,r.rows.map(x=>({id:String(x.BankTransactionID),type:txt(x.Type),status:txt(x.Status),date:dayOf(x.Date,x.DateString),total:num(x.Total),amount:num(x.Total)===null?null:/^SPEND/.test(String(x.Type))?-(num(x.Total) as number):num(x.Total),subtotal:num(x.SubTotal),tax:num(x.TotalTax),currency:txt(x.CurrencyCode),contact_id:txt(x.Contact?.ContactID),contact:txt(x.Contact?.Name),
    account_id:txt(x.BankAccount?.AccountID),account:txt(x.BankAccount?.Name),account_code:txt(x.BankAccount?.Code),reference:txt(x.Reference),reconciled:flag(x.IsReconciled),updated_at:moment(x.UpdatedDateUTC,x.UpdatedDateUTCString)})));}),
 tool('profit_and_loss','The profit and loss report as rows: one for each line (an account, or a total) and column (the period, and any earlier periods asked to compare with).',
  {from:opt(str('First day of the period, "2026-01-01" (default: the first of this month).',10,DAY)),to:opt(str('Last day of the period (default: the last of this month).',10,DAY)),
   timeframe:opt(oneOf(['MONTH','QUARTER','YEAR'],'With periods: how long each compared period is.')),periods:opt(int('How many earlier periods to compare with, 1 to 11: each is one more column.',1,11))},
  async(a,c)=>{const o=await open(c);if(a.from&&a.to&&a.from>a.to)throw Error('from is not after to.');
   const p=new URLSearchParams();if(a.from)p.set('fromDate',a.from);if(a.to)p.set('toDate',a.to);if(a.timeframe)p.set('timeframe',a.timeframe);if(a.periods)p.set('periods',String(a.periods));
   const r=await c.http.json(API+'Reports/ProfitAndLoss'+(String(p)?'?'+p:''),{headers:o.headers,noCache:true}).catch(refused('the profit and loss report')) as Obj;
   const rep:Obj=r?.Reports?.[0]||{},all:Obj[]=rep.Rows||[],cols:string[]=((all.find(x=>x.RowType==='Header')?.Cells||[]) as Obj[]).map(x=>String(x?.Value??'')),rows:Obj[]=[];
   const period=txt((rep.ReportTitles||[])[2]);
   const emit=(row:Obj,section:string|null)=>{const cells:Obj[]=row.Cells||[],line=txt(cells[0]?.Value);
    const account=((cells[0]?.Attributes||[]) as Obj[]).find(t=>t?.Id==='account')?.Value;
    for(let i=1;i<cells.length;i++){const amount=num(cells[i]?.Value);if(amount===null)continue;
     rows.push({section,line,kind:row.RowType==='SummaryRow'?'total':'account',account_id:txt(account),column:cols[i]||String(i),amount,period});}};
   for(const s of all){if(s.RowType==='Section')for(const row of s.Rows||[])emit(row,txt(String(s.Title||'').trim()));else if(s.RowType==='Row'||s.RowType==='SummaryRow')emit(s,null);}
   return {title:'Xero profit and loss',source:'Xero Accounting API 2.0 (the connected account): organisation '+o.tenant+(period?', '+period:''),rows};}),
]};
})();
