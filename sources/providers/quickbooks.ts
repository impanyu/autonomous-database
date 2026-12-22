import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// QuickBooks Online, studied 2026-12-21 from developer.intuit.com (no account: never asked live). A user's own company
// books, read through the Accounting API with the token of a sign-in (OAuth 2, scope com.intuit.quickbooks.accounting)
// sent as a Bearer token. Every address is under https://quickbooks.api.intuit.com/v3/company/<realmId>/ — the
// company's id, which Intuit shows when the user signs in and which the connection keeps as its setting realm.
// Lists are questions in Intuit's own query language, sent in the address: GET …/query?query=select * from Invoice
// where TxnDate >= '2026-01-01' orderby TxnDate desc startposition 1 maxresults 1000&minorversion=75, answered
// {QueryResponse:{Invoice:[…], startPosition, maxResults}} — a thousand at most a page, the next from startposition
// raised by what came, an empty answer having no list at all. The questions are written here from fixed patterns.
// A report is GET …/reports/ProfitAndLoss?start_date=…&end_date=…, answered as a tree: {Header, Columns:{Column:[…]},
// Rows:{Row:[…]}} where a row is a line ({ColData:[{value,id},{value}]}) or a section ({group, Header, Rows, Summary}).
export const quickbooks:ProviderDef=(()=>{
const {str,int,bool,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='QUICKBOOKS_ACCESS_TOKEN',MINOR='75',HOST='https://quickbooks.api.intuit.com/v3/company/',PAGE=1000;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const DAY=/^\d{4}-\d{2}-\d{2}$/;
type Company={root:string;headers:Record<string,string>;realm:string};
function open(c:ToolCtx):Company{
 const key=c.env(KEY);
 if(!key)throw Error('QuickBooks is asked with a user\'s own account: ask through a connection (connection.begin({source: "quickbooks"}) gives the address where its user signs in and picks the company).');
 const realm=String(c.settings?.realm||'').trim();
 if(!/^\d{6,24}$/.test(realm))throw Error('The connection does not say which company: its user signs in again (connection.begin({source: "quickbooks"})) and picks the company — or gives settings {realm: "<company id>"}, the number QuickBooks shows as Company ID under Settings > Billing & subscription.');
 return {root:HOST+realm+'/',headers:{Authorization:'Bearer '+key,Accept:'application/json'},realm};
}
const refused=(what:string)=>(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('QuickBooks did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===403)throw Error('This connection may not read '+what+' (HTTP 403): the company id (realm) is not the company its user signed in to, or the user may not see these there. '+e.message);
 if(e instanceof PublicHttpError&&e.status===429)throw Error('QuickBooks is asked too fast or too much (HTTP 429): 500 requests a minute for a company, and a monthly number of reads for the platform\'s app. Wait a minute. '+e.message);
 throw e;};
// One entity, page after page. where and order are written by the operations below, from checked values only.
async function query(c:ToolCtx,entity:string,where:string[],order:string,want:number):Promise<Obj[]>{
 const q=open(c),rows:Obj[]=[];
 while(rows.length<want){
  const size=Math.min(PAGE,want-rows.length);
  const text='select * from '+entity+(where.length?' where '+where.join(' and '):'')+' orderby '+order+' startposition '+(rows.length+1)+' maxresults '+size;
  // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
  const r=await c.http.json(q.root+'query?'+new URLSearchParams({query:text,minorversion:MINOR}),{headers:q.headers,noCache:true}).catch(refused(entity.toLowerCase()+'s')) as Obj;
  const got:Obj[]=Array.isArray(r?.QueryResponse?.[entity])?r.QueryResponse[entity]:[];rows.push(...got);
  if(got.length<size)break;}
 return rows.slice(0,want);
}
const between=(a:Obj):string[]=>{if(a.from&&a.to&&a.from>a.to)throw Error('from is not after to.');return [...(a.from?['TxnDate >= \''+a.from+'\'']:[]),...(a.to?['TxnDate <= \''+a.to+'\'']:[])];};
const out=(title:string,c:ToolCtx,rows:Obj[])=>({title,source:'QuickBooks Online Accounting API v3, minor version '+MINOR+' (the connected account): company '+open(c).realm,rows});
const stamps=(x:Obj)=>({created_at:txt(x.MetaData?.CreateTime),updated_at:txt(x.MetaData?.LastUpdatedTime)});
// QuickBooks keeps no status on an invoice or a bill: it is paid when nothing is owed on it, overdue when its day has passed.
const standing=(x:Obj,today:string):string|null=>{const b=num(x.Balance);if(b===null)return null;if(b===0)return 'paid';return x.DueDate&&String(x.DueDate)<today?'overdue':'open';};
const from=opt(str('Dated on or after this day, "2026-01-01".',10,DAY)),to=opt(str('Dated on or before this day.',10,DAY));
const count=opt(int('How many, the latest first (default 1000, up to 50,000). Each 1,000 is one request.',1,50000));
return {id:'quickbooks',name:'QuickBooks Online',description:'A user\'s own QuickBooks Online company, read-only: invoices, customers, payments received, bills, products and services, and the profit and loss report as rows.',available:env=>!!env(KEY),tools:[
 tool('invoices','Invoices sent to customers, the latest first: number, customer, dates, total, what is still owed.',{from,to,count},
  async(a,c)=>{const today=new Date().toISOString().slice(0,10);return out('QuickBooks invoices',c,(await query(c,'Invoice',between(a),'TxnDate desc',a.count||1000)).map(x=>({id:String(x.Id),number:txt(x.DocNumber),date:txt(x.TxnDate),due_date:txt(x.DueDate),total:num(x.TotalAmt),balance:num(x.Balance),tax:num(x.TxnTaxDetail?.TotalTax),status:standing(x,today),currency:txt(x.CurrencyRef?.value),
   customer_id:txt(x.CustomerRef?.value),customer:txt(x.CustomerRef?.name),email:txt(x.BillEmail?.Address),email_status:txt(x.EmailStatus),note:txt(x.PrivateNote),...stamps(x)})));}),
 tool('customers','Customers of the company, by name: how to reach them, where they are, what they owe.',{inactive:opt(bool('true: those made inactive too.')),count:opt(int('How many, by name (default 1000, up to 50,000).',1,50000))},
  async(a,c)=>out('QuickBooks customers',c,(await query(c,'Customer',a.inactive?['Active IN (true,false)']:[],'DisplayName',a.count||1000)).map(x=>{const b:Obj=x.BillAddr||{};
   return {id:String(x.Id),name:txt(x.DisplayName),company:txt(x.CompanyName),first_name:txt(x.GivenName),last_name:txt(x.FamilyName),email:txt(x.PrimaryEmailAddr?.Address),phone:txt(x.PrimaryPhone?.FreeFormNumber),address:txt(b.Line1),city:txt(b.City),state:txt(b.CountrySubDivisionCode),zip:txt(b.PostalCode),country:txt(b.Country),
    balance:num(x.Balance),currency:txt(x.CurrencyRef?.value),active:x.Active??null,...stamps(x)};}))),
 tool('payments','Payments received from customers, the latest first: amount, who paid, how.',{from,to,count},
  async(a,c)=>out('QuickBooks payments',c,(await query(c,'Payment',between(a),'TxnDate desc',a.count||1000)).map(x=>({id:String(x.Id),date:txt(x.TxnDate),amount:num(x.TotalAmt),unapplied:num(x.UnappliedAmt),currency:txt(x.CurrencyRef?.value),customer_id:txt(x.CustomerRef?.value),customer:txt(x.CustomerRef?.name),
   method_id:txt(x.PaymentMethodRef?.value),reference:txt(x.PaymentRefNum),deposit_account_id:txt(x.DepositToAccountRef?.value),...stamps(x)})))),
 tool('bills','Bills from suppliers, the latest first: number, supplier, dates, total, what is still owed.',{from,to,count},
  async(a,c)=>{const today=new Date().toISOString().slice(0,10);return out('QuickBooks bills',c,(await query(c,'Bill',between(a),'TxnDate desc',a.count||1000)).map(x=>({id:String(x.Id),number:txt(x.DocNumber),date:txt(x.TxnDate),due_date:txt(x.DueDate),total:num(x.TotalAmt),balance:num(x.Balance),status:standing(x,today),currency:txt(x.CurrencyRef?.value),
   vendor_id:txt(x.VendorRef?.value),vendor:txt(x.VendorRef?.name),payable_account_id:txt(x.APAccountRef?.value),...stamps(x)})));}),
 tool('items','Products and services the company sells or buys, by name: price, cost, stock.',{count:opt(int('How many, by name (default 1000, up to 50,000).',1,50000))},
  async(a,c)=>out('QuickBooks items',c,(await query(c,'Item',[],'Name',a.count||1000)).map(x=>({id:String(x.Id),name:txt(x.Name),sku:txt(x.Sku),type:txt(x.Type),description:txt(x.Description),price:num(x.UnitPrice),cost:num(x.PurchaseCost),quantity_on_hand:num(x.QtyOnHand),active:x.Active??null,taxable:x.Taxable??null,
   income_account_id:txt(x.IncomeAccountRef?.value),income_account:txt(x.IncomeAccountRef?.name),...stamps(x)})))),
 tool('profit_and_loss','The profit and loss report as rows: one for each line (an account, or a total) and column (the whole period, or each month, quarter or year of it).',
  {from:opt(str('First day of the period, "2026-01-01" (default with to left out too: this fiscal year to date).',10,DAY)),to:opt(str('Last day of the period.',10,DAY)),
   by:opt(oneOf(['Total','Month','Quarter','Year'],'The columns: Total (one for the whole period, default), or one a Month, Quarter or Year.')),method:opt(oneOf(['Accrual','Cash'],'Accrual (when billed) or Cash (when paid). Default: the company\'s own setting.'))},
  async(a,c)=>{const q=open(c);if(a.from&&a.to&&a.from>a.to)throw Error('from is not after to.');
   const p=new URLSearchParams({summarize_column_by:a.by||'Total',minorversion:MINOR});if(a.from)p.set('start_date',a.from);if(a.to)p.set('end_date',a.to);if(a.method)p.set('accounting_method',a.method);
   const r=await c.http.json(q.root+'reports/ProfitAndLoss?'+p,{headers:q.headers,noCache:true}).catch(refused('the profit and loss report')) as Obj;
   const h:Obj=r?.Header||{},cols:string[]=(r?.Columns?.Column||[]).map((x:Obj)=>String(x.ColTitle||'')),rows:Obj[]=[];
   const about={from:txt(h.StartPeriod),to:txt(h.EndPeriod),basis:txt(h.ReportBasis),currency:txt(h.Currency)};
   const emit=(cd:Obj[],kind:string,section:string|null,path:string[])=>{const line=txt(cd?.[0]?.value);
    for(let i=1;i<(cd||[]).length;i++){const amount=num(cd[i]?.value);if(amount===null)continue;
     rows.push({section,line,kind,parent:path.join(' > ')||null,account_id:txt(cd[0]?.id),column:cols[i]||(cols.length<=2?'Total':String(i)),amount,...about});}};
   const walk=(list:Obj[],section:string|null,path:string[])=>{for(const row of list||[]){const s=txt(row.group)||section;
    if(!row.Rows&&!row.Summary&&!row.Header){emit(row.ColData,'account',s,path);continue;}
    const head:Obj[]|undefined=row.Header?.ColData,name=txt(head?.[0]?.value);
    if(head)emit(head,'account',s,path);                         // an account with accounts under it may carry an amount of its own
    walk(row.Rows?.Row||[],s,name?[...path,name]:path);
    if(row.Summary?.ColData)emit(row.Summary.ColData,'total',s,path);}};
   walk(r?.Rows?.Row||[],null,[]);
   return {title:'QuickBooks profit and loss',source:'QuickBooks Online Accounting API v3 (the connected account): company '+q.realm+(about.from?', '+about.from+' to '+about.to:''),rows};}),
]};
})();
