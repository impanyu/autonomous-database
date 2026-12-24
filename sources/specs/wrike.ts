import type {SourceSpec,FieldSpec} from '../spec';
// Wrike, studied 2026-12-23 from its developer documentation (developers.wrike.com: OAuth 2.0 authorization and
// permanent tokens, the FAQ, the error reference, and the reference pages Query tasks, Get folder tree and Query
// contacts, with their OpenAPI definitions). There was no account to ask, so the live check has never run. A
// per-user source: an account connects its own Wrike with a permanent access token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const COUNT={type:'integer' as const,means:'How many (default 1,000, up to 100,000). Each 1,000 are one request.'};
const PAGING='1,000 a request (pageSize); the next by nextPageToken, while the answer carries one';
export const wrikeSpec:SourceSpec={
 id:'wrike',name:'Wrike',publisher:'Wrike, Inc.',firstHand:true,
 homepage:'https://www.wrike.com',docs:'https://developers.wrike.com',base:'https://www.wrike.com/api/v4',
 terms:{licence:'The account\'s own data, under the Wrike terms of service',use:'The tasks, projects and contacts are those the token\'s user may see, and are seen here by the user who connected alone. Contacts name colleagues and guests: the account answers for how that is used. Read-only: only GET requests are made; nothing is created, changed or deleted — though a permanent token itself can do all its user can, so it is kept as a secret.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'WRIKE_ACCESS_TOKEN',perUser:true,settings:['host?'],paceMs:200,
  rateLimit:'About 400 requests a minute for a token or an address, worked out second by second; overload protection may refuse sooner. Over the limit is HTTP 429. Requests are spaced 0.2 seconds apart.',
  notes:'The secret of a connection is a permanent access token (Apps & Integrations > API > an app > Permanent access token; shown once, never expires), sent as "Authorization: bearer <token>". The setting host is the account\'s own data centre, the one in the browser\'s address when working in Wrike: www.wrike.com (left out), app-us2.wrike.com, app-eu.wrike.com or app-ap.wrike.com. Not shown in the reference: an example answer (fields are read by the schemas), the answer\'s nextPageToken (written only in a post of Wrike\'s help centre), and an example of a date filter (declared as JSON in the query, and sent so: updatedDate={"start":"…"}). Only fields given without asking are read: a task\'s assignees, parents and description are among those to be asked for by name, and are not. The terms of service do not speak of the API.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The tasks, the projects and the contacts of one Wrike account that the token\'s user may see. Who a task is assigned to, folders that are not projects, comments, time logs, custom fields and attachments are not read.',
 operations:{
  tasks:{means:'Tasks the token\'s user may see: title, status, importance, how it is scheduled with its start and due, how long it is planned to take, and when made, last changed and completed.',
   params:{updated_since:{type:'string',means:'Only tasks changed at or after this day or moment (UTC).',example:'2026-12-01'},created_since:{type:'string',means:'Only tasks made at or after this day or moment (UTC).',example:'2026-11-01'},count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The task\'s id'),s('title','Its title'),s('status','Active, Completed, Deferred or Cancelled'),id('custom_status_id','The account\'s own status it is in'),s('importance','High, Normal or Low'),s('schedule','Backlog (no dates), Milestone (a due date) or Planned (start and due)'),
    {name:'start',means:'When it is to start, in the account\'s local time — Planned tasks',unit:'YYYY-MM-DDThh:mm:ss',type:'date'},{name:'due',means:'When it is due, in local time — Planned tasks and Milestones',unit:'YYYY-MM-DDThh:mm:ss',type:'date'},n('duration_minutes','How long it is planned to take; a working day is 480','minutes'),s('scope','Its scope, in Wrike\'s own word: WsTask, RbTask …'),
    time('created_at','When it was made'),time('updated_at','When it last changed'),time('completed_at','When it was completed'),{name:'url',means:'Its page in Wrike',type:'url'}]},
   examples:[{args:{updated_since:'2026-12-01'},finds:'Tasks changed since the first of December.'},{args:{count:5000},finds:'5,000 tasks, in five requests.'}],
   pitfalls:['Who a task is assigned to is not among the rows.','start and due carry no time zone: they are local times of the account, unlike created_at and the like.','The account\'s own names for its statuses are behind custom_status_id and are not read here.']},
  projects:{means:'Projects — the folders marked as projects: title, status, owners, start and end dates, when made and completed.',params:{count:COUNT},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The project\'s id (a folder\'s)'),s('title','Its title'),s('scope','Its scope, in Wrike\'s own word: WsFolder, RbFolder …'),s('status','Green, Yellow, Red, Completed, OnHold, Cancelled or Custom'),id('custom_status_id','The account\'s own status it is in'),s('owner_ids','Its owners, by contact id, comma-separated (contacts names them)'),id('author_id','Who made it, by contact id'),
    {name:'start_date',means:'The day it starts',unit:'YYYY-MM-DD',type:'date'},{name:'end_date',means:'The day it ends',unit:'YYYY-MM-DD',type:'date'},time('created_at','When it was made'),time('completed_at','When it was completed'),n('children','How many folders or projects are directly under it')]},
   examples:[{args:{},finds:'Every project the token\'s user may see.'}],pitfalls:['Owners come as ids: join contacts.']},
  contacts:{means:'Contacts of the account — users, groups and the like: name, kind, email, role, whether an admin, the owner, active, from outside, and job title.',params:{},
   returns:{shape:'records',fields:[id('id','The contact\'s id'),s('name','First and last name'),s('first_name','First name'),s('last_name','Last name'),s('kind','Person, Group, Robot, ServiceAccount, Asset or Workmate'),s('email','Their email in this account'),s('role','User or Collaborator'),b('admin','Whether an admin of the account'),b('owner','Whether the account\'s owner'),b('active','Whether active'),b('external','Whether from outside the account'),
    s('title','Job title'),s('company','Company'),s('time_zone','Time zone'),b('deleted','Whether deleted')]},
   examples:[{args:{},finds:'Everyone and every group of the account.'}],pitfalls:['Groups and robots are among the rows: keep kind "Person" for people.']},
 },
 check:{operation:'contacts',args:{},expect:{minRows:0,fields:['id','name']}},
};
