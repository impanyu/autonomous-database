import type {SourceSpec,FieldSpec} from '../spec';
// ClickUp, studied 2026-12-22 from the documentation only (developer.clickup.com: authentication, Get Authorized
// Workspaces, Get Filtered Team Tasks, Get Tasks, rate limits, common errors): there was no account to ask, so the
// live check has never run. A per-user source: each user connects their own ClickUp with a personal token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,...(unit?{unit}:{}),type:'number'});
export const clickupSpec:SourceSpec={
 id:'clickup',name:'ClickUp',publisher:'Mango Technologies, Inc. (ClickUp)',firstHand:true,
 homepage:'https://clickup.com',docs:'https://developer.clickup.com/docs',base:'https://api.clickup.com/api/v2',
 terms:{licence:'The user\'s own workspace data, under the ClickUp Terms of Use and its API terms',use:'The data belongs to the Workspace of the user who connected it and is read with a token they made; it is theirs alone to see. Tasks name people (who has one, who made it): the account holder answers for how that is used. Read-only: nothing is changed.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'CLICKUP_API_TOKEN',perUser:true,settings:['workspace?'],paceMs:700,
  rateLimit:'For a token: 100 requests a minute on the Free Forever, Unlimited and Business plans, 1,000 on Business Plus, 10,000 on Enterprise. Over it is HTTP 429.',
  notes:'The secret of a connection is a personal API token (Settings > Apps > API Token; it begins pk_ and does not expire), sent in the header Authorization as it is, without "Bearer"; it sees what its user sees. Setting, optional: workspace, the id of one Workspace (what the API calls a team) — without it every Workspace the token reaches is read. The documentation does not say how the last page of tasks is told: reading stops at a page of fewer than 100. It shows the status types open, custom and closed; done is taken as ended too. time_estimate is taken as milliseconds, like time_spent. Comments, custom fields and time entries are not read.'},
 updates:'Live: each request reads the Workspace as it is at that moment.',
 coverage:'The tasks of the ClickUp Workspaces its user can see, closed ones and subtasks too, with their status, list, folder, people, tags and dates.',
 operations:{
  workspaces:{means:'The Workspaces the token reaches, with how many members each has.',params:{},
   returns:{shape:'records',fields:[{name:'id',means:'The Workspace\'s id',type:'id'},s('name','Its name'),n('members','How many members it has')]},
   examples:[{args:{},finds:'The Workspaces of the connected account.'}]},
  tasks:{means:'Tasks, last changed first, closed ones and subtasks too: what each is, its status and priority, the list and folder it is in, who has it, its tags, and when it was made, due and closed.',
   params:{workspace:{type:'string',means:'The id of one Workspace (workspaces lists them). Left out: the one the connection names, else every one.',example:'9012345678'},since:{type:'string',means:'Only tasks changed since this day or moment (UTC).',example:'2026-11-01'},open:{type:'boolean',means:'true: only tasks not closed.'},count:{type:'integer',means:'How many (default 500, up to 50,000). Each 100 is one request.'}},
   returns:{shape:'records',paging:'100 a request (page, from 0), until a page of fewer than 100',fields:[{name:'id',means:'The task\'s id',type:'id'},s('custom_id','Its id as the Workspace writes it, when it has one'),s('name','What it is'),s('status','The status it is in, by the list\'s own name'),s('status_type','open, custom, closed or done'),s('status_category','To Do, In Progress or Done'),
    s('priority','urgent, high, normal or low; empty when none was set'),s('list','The list it is in'),s('folder','The folder of that list, when it is in one'),s('workspace','The Workspace, when every one was read'),s('assignee','Who has it, comma-separated'),s('creator','Who made it'),s('tags','Its tags, comma-separated'),s('parent','The id of the task above it'),
    n('points','Its sprint points'),n('estimate_hours','The time estimated for it','hours'),n('spent_hours','The time tracked on it','hours'),time('start','When it starts'),time('due','When it is due'),time('created_at','When it was made'),time('updated_at','Last change'),time('closed_at','When it was closed'),time('done_at','When it was marked done'),time('ended_at','When it was closed or done'),
    {name:'archived',means:'Whether it is archived (true or false)'},{name:'url',means:'Its page in ClickUp',type:'url'}]},
   examples:[{args:{},finds:'The 500 tasks changed last, in every Workspace.'},{args:{since:'2026-12-01',open:true},finds:'Open tasks changed since the first of December.'}],
   pitfalls:['A status of type custom is any state between open and closed: it is told as In Progress.','Archived tasks are not listed.','points and estimate_hours are in the team\'s own measure: do not add them across teams.']},
 },
 check:{operation:'workspaces',args:{},expect:{minRows:0,fields:['id','name']}},
};
