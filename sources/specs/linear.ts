import type {SourceSpec,FieldSpec} from '../spec';
// Linear, studied 2026-12-22 from the documentation (linear.app/developers: graphql, pagination, filtering,
// rate-limiting, oauth-2-0-authentication) and the schema published with its SDK (github.com/linear/linear,
// packages/sdk/src/schema.graphql): there was no account to ask, so the live check has never run. A per-user source:
// each user connects their own workspace with a personal API key.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string):FieldSpec=>({name,means,type:'number'});
export const linearSpec:SourceSpec={
 id:'linear',name:'Linear',publisher:'Linear Orbit, Inc.',firstHand:true,
 homepage:'https://linear.app',docs:'https://linear.app/developers/graphql',base:'https://api.linear.app/graphql',
 terms:{licence:'The user\'s own workspace data, under the Linear Terms of Service and its API terms',use:'The data belongs to the workspace of the user who connected it and is read with a key they made; it is theirs alone to see. Issues name people (who has one, who made it): the account holder answers for how that is used. Read-only: only questions are sent, nothing is changed.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'LINEAR_API_KEY',perUser:true,paceMs:1500,
  rateLimit:'For a key: 2,500 requests and 3,000,000 points of complexity an hour (twice that on Business, five times on Enterprise), 10,000 points a question at most. Over it is HTTP 429 with Retry-After.',
  notes:'GraphQL: every question is a POST to https://api.linear.app/graphql. The secret of a connection is a personal API key (Settings > Security & access > Personal API keys), sent in the header Authorization as it is, without "Bearer"; it sees what its user sees. No settings. Only questions are sent (query), never changes. Comments, attachments and custom views are not read; of an issue\'s labels the first ten.'},
 updates:'Live: each request reads the workspace as it is at that moment.',
 coverage:'The issues of one Linear workspace that its user can see, with their state, team, project, cycle, labels and dates. Archived issues only when asked for.',
 operations:{
  issues:{means:'Issues, last changed first: what each is, its state and priority, the team and project, who has it, its labels, and when it was started, completed or canceled.',
   params:{since:{type:'string',means:'Only issues changed since this day or moment (UTC).',example:'2026-11-01'},archived:{type:'boolean',means:'true: archived issues too. Default: only those not archived.'},count:{type:'integer',means:'How many (default 500, up to 50,000). Each 100 is one request.'}},
   returns:{shape:'records',paging:'100 a request (first), the next is after:<pageInfo.endCursor> while pageInfo.hasNextPage',fields:[{name:'id',means:'The issue\'s identifier, as people say it: ENG-123',type:'id'},s('name','Its title'),s('state','The state it is in, by the team\'s own name'),s('state_type','triage, backlog, unstarted, started, completed or canceled'),s('state_category','To Do, In Progress or Done'),
    s('priority','Urgent, High, Medium or Low; empty when none was set'),n('priority_number','1 urgent, 2 high, 3 medium, 4 low; 0 when none'),s('resolution','Done or Canceled, once it ended'),s('team','The key of its team: ENG'),s('team_name','The name of its team'),s('project','The project it belongs to'),s('assignee','Who has it'),s('assignee_email','Their email'),s('creator','Who made it'),
    s('parent','The identifier of the issue above it'),s('labels','Its labels, comma-separated (ten at most)'),s('cycle','The cycle it is in, by name or number'),n('estimate','Its estimate, in the team\'s own points'),{name:'due',means:'The day it is due',unit:'YYYY-MM-DD',type:'date'},time('created_at','When it was made'),time('updated_at','Last change'),time('started_at','When work on it began'),
    time('completed_at','When it was completed'),time('canceled_at','When it was canceled'),time('ended_at','When it was completed or canceled'),time('archived_at','When it was archived'),{name:'url',means:'Its page in Linear',type:'url'}]},
   examples:[{args:{},finds:'The 500 issues changed last.'},{args:{since:'2026-12-01',count:5000},finds:'Issues changed since the first of December.'}],
   pitfalls:['estimate is in points of the team\'s choosing, not hours.','An issue completed long ago is archived by Linear after a while: ask with {archived: true} for the whole history.','A canceled issue counts as Done in state_category: resolution tells the two apart.']},
 },
 check:{operation:'issues',args:{count:1},expect:{minRows:0,fields:['id','name','state']}},
};
