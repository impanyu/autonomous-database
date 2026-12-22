import type {SourceSpec,FieldSpec} from '../spec';
// Typeform, studied 2026-12-22 from the documentation only (www.typeform.com/developers: get-started,
// get-started/personal-access-token, get-started/scopes, create/reference/retrieve-forms, retrieve-form, create-form,
// responses/reference/retrieve-responses, responses/JSON-response-explanation, troubleshooting): there was no account
// to ask, so the live check has never run. The page of rate limits is gone (HTTP 404); the limit is from get-started.
// A per-user source: each user connects their own Typeform account with a personal access token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string):FieldSpec=>({name,means,type:'number'});
export const typeformSpec:SourceSpec={
 id:'typeform',name:'Typeform',publisher:'Typeform S.L.',firstHand:true,
 homepage:'https://www.typeform.com',docs:'https://www.typeform.com/developers/responses/reference/retrieve-responses/',base:'https://{host}.typeform.com',
 terms:{licence:'The user\'s own account data, under the Typeform Terms of Service and its API terms',use:'The forms and their answers belong to the account that connected them and are read with a token its user made; they are that user\'s alone to see. Answers hold whatever the people who filled a form wrote — often personal data: the account holder is its controller. Read-only: nothing here creates or changes a form or an answer.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'TYPEFORM_ACCESS_TOKEN',perUser:true,paceMs:600,
  rateLimit:'Two requests a second for an account.',
  notes:'Settings: {host} — where the account is kept: "api" (api.typeform.com) or "api.eu" (api.eu.typeform.com, accounts kept in Europe; an account on Typeform\'s newer European address api.typeform.eu is not reached). The secret of a connection is a personal access token (Account > Personal tokens) with the scopes forms:read and responses:read, sent as "Authorization: Bearer <token>". Everything here is read; nothing is written. The documentation names cursors for the pages of answers without saying what they are: the older answers are asked by time instead.'},
 updates:'Live, but an answer may take half an hour to show after it was submitted.',
 coverage:'The forms of one Typeform account and the completed answers to them. Answers begun and not submitted are not read; files uploaded are given by address only.',
 operations:{
  forms:{means:'The forms of the account, last changed first.',params:{search:{type:'string',means:'Only forms whose title has these words.'},count:{type:'integer',means:'How many (default 200, up to 10,000). Each 200 is one request.'}},
   returns:{shape:'records',paging:'200 a request (page_size), the next is page=<n+1> up to page_count',fields:[id('id','Id of the form'),s('title','Its title'),{name:'public',means:'true when anyone with the address may fill it'},time('created_at','When it was made'),time('updated_at','Last change'),{name:'url',means:'Where it is filled',type:'url'}]},
   examples:[{args:{},finds:'The 200 forms changed last.'}]},
  responses:{means:'What people answered, the last submitted first: every answer beside its question, the email given, the score, and when.',
   params:{form:{type:'string',means:'Only the answers to this form, by its id. Default: every form, the last changed first.',example:'u6nXL7'},since:{type:'string',means:'Only those submitted since this day or moment (UTC).',example:'2026-11-01'},count:{type:'integer',means:'How many (default 1,000, up to 50,000). Each 100 of a form is one request, and each form one more for its questions.'}},
   returns:{shape:'records',paging:'100 a request (page_size), the last submitted first; the older ones with until=<when the oldest read was submitted>',fields:[id('id','Token of the answer'),s('name','The email given — or "Response" — and the form\'s title'),s('form','The form\'s title'),id('form_id','Id of the form'),s('email','The first email given among the answers'),
    s('answers','Every answer, a line each: the question, a colon, what was answered (choices comma-separated, yes or no for a tick)'),n('answered','How many questions were answered'),n('score','The score the form worked out, where it keeps one'),s('hidden','The hidden fields the form was opened with, "name: value; …"'),s('platform','mobile, tablet, desktop or other'),s('browser','default, or the app it was filled in'),{name:'referrer',means:'The address the form was opened from',type:'url'},
    time('landed_at','When the form was opened'),time('submitted_at','When it was submitted')]},
   examples:[{args:{},finds:'The last 1,000 answers across the forms.'},{args:{form:'u6nXL7',since:'2026-12-01',count:5000},finds:'The answers to one form since the first of December.'}],
   pitfalls:['Answers of the last half hour may not be there yet.','More than 100 answers submitted in the same second would not all be read.','A question whose words changed since is given its present words.','An account with many forms takes two requests a form at least, at two a second.']},
 },
 check:{operation:'forms',args:{count:1},expect:{minRows:0,fields:['id','title']}},
};
