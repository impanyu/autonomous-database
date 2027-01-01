import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Docusign eSignature, studied 2027-01-01 from the documentation only (see specs/esign.ts) — never asked live.
// First GET account.docusign.com/oauth/userinfo says which account is the user's default and at which address it is
// served (base_uri); then GET {base_uri}/restapi/v2.1/accounts/{account_id}/envelopes, pages by start_position.
// The token is sent to base_uri only when it is an https address at docusign.net.
type Obj=Record<string,any>;
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const WHEN=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
const STATUS=/^(created|sent|delivered|signed|completed|declined|voided|timedout|processing|deleted)(,(created|sent|delivered|signed|completed|declined|voided|timedout|processing|deleted))*$/;

export const docusign:ProviderDef=(()=>{
const KEY='DOCUSIGN_ACCESS_TOKEN';
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Docusign is asked with a user\'s own account: ask through a connection (connection.begin({source: "docusign"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Docusign did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 throw e;};
return {id:'docusign',name:'Docusign',description:'A user\'s own Docusign account: its envelopes — what each is about, how far it has got, and when.',tools:[
 tool('envelopes','The envelopes whose status changed since a day, the most recently changed first: what each is about, how far it has got, and when each step happened.',
  {since:opt(str('Envelopes that changed from this day (2027-01-01) or moment on. Default: 30 days ago.',40,WHEN)),status:opt(str('Only those at this point: created, sent, delivered, signed, completed, declined, voided, timedout, processing or deleted — several with commas.',120,STATUS)),
   words:opt(str('Only envelopes with these words.',200)),count:opt(int('How many envelopes (default 1000, up to 20,000).',1,20000))},
  async(a,c)=>{const who=await c.http.json('https://account.docusign.com/oauth/userinfo',{headers:auth(c),noCache:true}).catch(refused) as Obj;
   const accounts:Obj[]=Array.isArray(who?.accounts)?who.accounts:[],acct=accounts.find(x=>x?.is_default===true)||accounts[0];
   if(!acct?.account_id||typeof acct.base_uri!=='string')throw Error('Docusign named no account for this user.');
   let base:URL;try{base=new URL(acct.base_uri);}catch{throw Error('Docusign gave an address for the account that cannot be read.');}
   if(base.protocol!=='https:'||!/(^|\.)docusign\.net$/.test(base.hostname))throw Error('Docusign gave an address for the account that is not its own ('+base.hostname+'): nothing was sent there.');
   const since=a.since?(a.since.length===10?a.since+'T00:00:00Z':a.since):new Date(Date.now()-30*86400000).toISOString(),want=a.count||1000,rows:Obj[]=[];
   for(let at=0;rows.length<want;){const p=new URLSearchParams({from_date:since,count:String(Math.min(1000,want-rows.length)),start_position:String(at),order_by:'status_changed',order:'desc'});if(a.status)p.set('status',a.status);if(a.words)p.set('search_text',a.words);
    const r=await c.http.json(base.origin+'/restapi/v2.1/accounts/'+encodeURIComponent(String(acct.account_id))+'/envelopes?'+p,{headers:auth(c),noCache:true}).catch(refused) as Obj;const got:Obj[]=r?.envelopes||[];rows.push(...got);
    at+=got.length;if(!got.length||!r?.nextUri)break;}
   const days=(x:Obj):number|null=>{const s=Date.parse(x.sentDateTime||''),e=Date.parse(x.completedDateTime||'');return Number.isFinite(s)&&Number.isFinite(e)&&e>=s?Math.round((e-s)/864000)/100:null;};
   return {title:'Docusign envelopes',source:'Docusign eSignature API v2.1 (the connected account'+(acct.account_name?': '+acct.account_name:'')+'), changed since '+since,rows:rows.slice(0,want).map(x=>({id:x.envelopeId??null,subject:x.emailSubject??null,status:x.status??null,
    sender:x.sender?.email??null,sender_name:x.sender?.userName??null,created:x.createdDateTime??null,sent:x.sentDateTime??null,delivered:x.deliveredDateTime??null,completed:x.completedDateTime??null,declined:x.declinedDateTime??null,voided:x.voidedDateTime??null,
    voided_reason:x.voidedReason??null,changed:x.statusChangedDateTime??null,expires:x.expireDateTime??null,days_to_complete:days(x)}))};}),
]};
})();
