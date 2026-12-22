import type {SourceSpec,FieldSpec,ParamSpec} from '../spec';
// Asana, studied 2026-12-22 from the documentation only (developers.asana.com/docs: personal-access-token, pagination,
// rate-limits, inputoutput-options, errors; developers.asana.com/reference: getworkspaces, getprojects,
// gettasksforproject, gettasks, tasks): there was no account to ask, so the live check has never run. A per-user
// source: each user connects their own Asana with a personal access token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const day=(name:string,means:string):FieldSpec=>({name,means,unit:'YYYY-MM-DD',type:'date'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const workspace:ParamSpec={type:'string',means:'The workspace, by its id. Default: the connection\'s own setting, else every workspace of the account.',example:'1200000000000001'};
const paging='100 a request (limit); the next page is offset=<next_page.offset> until next_page is null';
export const asanaSpec:SourceSpec={
 id:'asana',name:'Asana',publisher:'Asana, Inc.',firstHand:true,
 homepage:'https://asana.com',docs:'https://developers.asana.com/reference/rest-api-reference',base:'https://app.asana.com/api/1.0',
 terms:{licence:'The user\'s own account data, under the Asana API Terms and the customer\'s own agreement with Asana',use:'The data belongs to the workspace of the user who connected it and is read with a token they made; it is theirs alone to see. Tasks name people (who has a task, who made it): the account holder answers for how that is used. Read-only: nothing here creates or changes a task.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'ASANA_ACCESS_TOKEN',perUser:true,settings:['workspace?'],paceMs:450,
  rateLimit:'By token: 150 requests a minute in a free workspace, 1,500 in a paid one; 50 reads at once. One more is HTTP 429 with Retry-After (seconds). Heavy questions (many objects, many fields) also use up a cost quota of the minute.',
  notes:'API 1.0. The secret of a connection is a personal access token of the user (made at app.asana.com/0/my-apps), sent as "Authorization: Bearer <token>"; it can do whatever that user can. Settings: {workspace} — optional, the id of the one workspace this connection is for; left out, every workspace of the account is read. Everything here is read; nothing is written. Custom fields are not read.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The workspaces the token\'s user belongs to: their projects and the tasks in those projects, with Asana\'s standard fields. Tasks that are in no project (a user\'s private "My tasks") are not read.',
 operations:{
  workspaces:{means:'The workspaces and organizations the account belongs to.',params:{},
   returns:{shape:'records',paging,fields:[id('id','Id of the workspace (gid)'),s('name','Its name'),{name:'organization',means:'true for an organization (a company with teams), false for a plain workspace'}]},
   examples:[{args:{},finds:'Every workspace of the account.'}]},
  projects:{means:'Projects: name, owner, team, when it starts and is due, whether it is archived or completed.',
   params:{workspace,archived:{type:'boolean',means:'true: only archived projects; false: only those that are not. Default: both.'},count:{type:'integer',means:'How many (default 1,000, up to 10,000). Each 100 is one request.'}},
   returns:{shape:'records',paging,fields:[id('id','Id of the project (gid)'),s('name','Its name'),s('workspace','The name of its workspace'),id('workspace_id','Id of its workspace'),s('team','The team it belongs to'),s('owner','Who owns it'),{name:'archived',means:'true for an archived project'},{name:'completed',means:'true for a project marked complete'},time('completed_at','When it was marked complete'),
    day('start_on','The day it starts'),day('due_on','The day it is due'),s('status','The title of its latest status update'),s('kind','default_project, or custom'),s('color','Its colour'),{name:'url',means:'Its page in Asana',type:'url'},time('created_at','When it was made'),time('updated_at','Last change')]},
   examples:[{args:{archived:false},finds:'The projects in use.'}],
   pitfalls:['Only the projects the token\'s user can see are listed.']},
  tasks:{means:'Tasks, project by project: what each is, who has it, the section it is in, when it is due and whether it is done. A task in several projects is given once.',
   params:{project:{type:'string',means:'Only the tasks of this project, by its id. Default: every project that is not archived.',example:'1200000000000002'},workspace,open:{type:'boolean',means:'true: only tasks not yet completed. Default: completed ones too.'},
    since:{type:'string',means:'Leave out tasks completed before this day or moment (UTC); open tasks stay.',example:'2026-11-01'},count:{type:'integer',means:'How many (default 1,000, up to 50,000). Each 100 is one request.'}},
   returns:{shape:'records',paging,limits:'Asana gives about 1,000 objects of one list: a longer project is cut short, and the answer says so.',fields:[id('id','Id of the task (gid)'),s('name','What it is, in a line'),s('kind','default_task, milestone, approval or custom'),{name:'completed',means:'true once it is done'},s('state','Done when completed, else To Do'),s('section','The section (column) of the project it is in'),
    s('project','The project it was read from'),id('project_id','Id of that project'),s('projects','Every project it is in, comma-separated'),s('assignee','Who has it'),s('created_by','Who made it'),s('parent','The task above it, for a subtask'),id('parent_id','Id of that task'),s('tags','Its tags, comma-separated'),n('subtasks','How many subtasks it has'),n('hours_spent','Time logged on it (actual_time_minutes)','hours'),
    day('start_on','The day it starts'),day('due_on','The day it is due'),time('completed_at','When it was completed'),time('created_at','When it was made'),time('updated_at','Last change'),{name:'url',means:'Its page in Asana',type:'url'}]},
   examples:[{args:{},finds:'The first 1,000 tasks of the projects in use.'},{args:{open:true,count:20000},finds:'Up to 20,000 tasks still to do.'},{args:{project:'1200000000000002',since:'2026-12-01'},finds:'One project: its open tasks and those completed since the first of December.'}],
   pitfalls:['Subtasks are not listed on their own: a project lists its top tasks, with how many subtasks each has.','Tasks in no project are not read.','One request is made per project and per 100 tasks: an account with many projects takes many requests, within the limit of the minute.','hours_spent is there only where the workspace tracks time.']},
 },
 check:{operation:'workspaces',args:{},expect:{minRows:1,fields:['id','name']}},
};
