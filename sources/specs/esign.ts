import type {SourceSpec} from '../spec';
// Docusign eSignature REST API v2.1, studied 2027-01-01 from the documentation only (developers.docusign.com:
// esign-rest-api/reference/envelopes/envelopes/liststatuschanges, platform/auth/authcode/authcode-get-token,
// platform/auth/reference/user-info, …/scopes, …/obtain-access-token, esign101/rules-and-limits) — no account: the
// live check has never run. Production accounts only (account.docusign.com); developer accounts sign in elsewhere.
// Not said on the pages read: the fields inside an envelope's sender (userName and email are taken where they come).
// Docusign has no scope that only reads: "signature" is the one its eSignature API takes. The platform only reads.
export const docusignSpec:SourceSpec={
 id:'docusign',name:'Docusign',publisher:'Docusign, Inc.',firstHand:true,
 homepage:'https://www.docusign.com',docs:'https://developers.docusign.com/docs/esign-rest-api/reference/envelopes/envelopes/liststatuschanges/',base:'https://account.docusign.com',
 terms:{licence:'The user\'s own Docusign account, under the Docusign terms of use and its API terms',use:'The envelopes belong to the account that connected them and name the people who sign: what is read is theirs alone to see among the platform\'s users. Docusign offers no permission that only reads — the one its API takes ("signature") would also allow sending; the platform asks nothing but the list of envelopes and writes nothing there. The user may withdraw the platform\'s access at any time in their Docusign account, and connection.disconnect forgets the token here.'},
 access:{auth:'key',keyEnv:'DOCUSIGN_ACCESS_TOKEN',perUser:true,
  signIn:{authorize:'https://account.docusign.com/oauth/auth',token:'https://account.docusign.com/oauth/token',scopes:['signature','extended'],clientIdEnv:'DOCUSIGN_CLIENT_ID',clientSecretEnv:'DOCUSIGN_CLIENT_SECRET',secretIn:'header'},
  rateLimit:'3,000 calls an hour per account by default, and at most 500 in any 30 seconds; the list of envelopes is not to be asked for more often than every 15 minutes — Docusign recommends every 20, with spans that overlap.',
  notes:'Connected by signing in (connection.begin). The operator first creates an app (an integration key with a secret, Authorization Code Grant) in Docusign\'s Apps and Keys with the redirect address <PLATFORM_URL>/connect/back, takes it through Docusign\'s go-live review for production, and sets DOCUSIGN_CLIENT_ID (the integration key) and DOCUSIGN_CLIENT_SECRET where the platform is started. Access tokens last eight hours and are renewed by the platform; the refresh token lasts about 30 days, renewed in full each time because "extended" is asked for.'},
 updates:'Live: each request reads the account as it is at that moment. A feed should run no more often than every 20 minutes.',
 coverage:'One Docusign account (the default account of the user who signed in): the envelopes sent from it or to it — what each is, how far it has got and when — not the documents themselves.',
 operations:{
  envelopes:{means:'The envelopes whose status changed since a day, the most recently changed first: what each is about, how far it has got, and when each step happened.',
   params:{since:{type:'string',means:'Envelopes that changed from this day or moment on. Default: 30 days ago.',example:'2027-01-01'},status:{type:'string',means:'Only those at this point: created, sent, delivered, signed, completed, declined, voided, timedout, processing or deleted — several with commas.',example:'sent,delivered'},
    words:{type:'string',means:'Only envelopes with these words (in the subject, the names, the addresses).',example:'lease'},count:{type:'integer',means:'How many envelopes (default 1000, up to 20,000).'}},
   returns:{shape:'records',paging:'up to 1,000 a request (count); the next page is start_position',fields:[{name:'id',means:'The envelope\'s id',type:'id'},{name:'subject',means:'The subject of the email it was sent with',type:'string'},
    {name:'status',means:'How far it has got: created (a draft), sent, delivered (opened), signed, completed, declined, voided, timedout…',type:'string'},{name:'sender',means:'Email of who sent it, where given',type:'string'},{name:'sender_name',means:'Their name, where given',type:'string'},
    {name:'created',means:'When it was made',unit:'ISO 8601, UTC',type:'date'},{name:'sent',means:'When it was sent',unit:'ISO 8601, UTC',type:'date'},{name:'delivered',means:'When every recipient had opened it',unit:'ISO 8601, UTC',type:'date'},
    {name:'completed',means:'When everyone had signed',unit:'ISO 8601, UTC',type:'date'},{name:'declined',means:'When a recipient declined',unit:'ISO 8601, UTC',type:'date'},{name:'voided',means:'When the sender called it off',unit:'ISO 8601, UTC',type:'date'},
    {name:'voided_reason',means:'Why it was called off (up to 200 characters)',type:'string'},{name:'changed',means:'When its status last changed',unit:'ISO 8601, UTC',type:'date'},{name:'expires',means:'When it runs out unsigned',unit:'ISO 8601, UTC',type:'date'},
    {name:'days_to_complete',means:'From sent to completed, for those completed',unit:'days',type:'number'}]},
   examples:[{args:{},finds:'What changed in the last 30 days.'},{args:{since:'2026-01-01',status:'sent,delivered'},finds:'Everything still waiting for a signature since 2026.'},{args:{words:'lease',count:200},finds:'Envelopes that mention "lease".'}],
   pitfalls:['since is about when the status last changed, not when the envelope was made.','Docusign asks that the list not be read more often than every 15 minutes.','Who is to sign, and the documents, are not read here.','Only the account\'s default account is read when the user belongs to several.']},
 },
 check:{operation:'envelopes',args:{count:1},expect:{minRows:0,fields:['id','status']}},
};
