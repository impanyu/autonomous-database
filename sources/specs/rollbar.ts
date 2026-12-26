import type {SourceSpec,FieldSpec} from '../spec';
// Rollbar, studied 2026-12-25 from its API reference (docs.rollbar.com/reference: getting started, List all items
// and List all deploys) and its terms of service (docs.rollbar.com/docs/terms-of-service). There was no account to
// ask, so the live check has never run. A per-user source: a team connects one Rollbar project with a project
// access token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string):FieldSpec=>({name,means,type:'number'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const rollbarSpec:SourceSpec={
 id:'rollbar',name:'Rollbar',publisher:'Rollbar',firstHand:true,
 homepage:'https://rollbar.com',docs:'https://docs.rollbar.com/reference/getting-started-1',base:'https://api.rollbar.com/api/1',
 terms:{licence:'The project\'s own error records, under the Rollbar terms of service',use:'The items and deploys are the project\'s own, seen here by the user who connected alone. An item\'s title may quote what a program said when it failed, and a deploy names who deployed. Rollbar\'s terms forbid sharing tokens to pass its rate limits and let it suspend excessive use of the API; they say nothing of keeping what the API returns. Read-only: only GET requests are made; no item is resolved, muted or assigned. A token with the scope "read" alone is enough and is the one to give — never one that posts items.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'ROLLBAR_ACCESS_TOKEN',perUser:true,paceMs:300,
  rateLimit:'No figure is published: a limit is set on each access token by the project itself. Over it is HTTP 429, with X-Rate-Limit headers. Requests are spaced 0.3 seconds apart.',
  notes:'The secret of a connection is a project access token with the scope "read" (made in the project\'s settings), sent in the header X-Rollbar-Access-Token. It reads that one project; an account token would need a project named and is not what is asked for. Times come as "GMT unix timestamps": the unit is not said, the examples have ten digits and are read as seconds, given here as ISO 8601. Not written in the pages read: how a list ends (it is read until a page is not full), the order of items, and what an item\'s counter means beyond being its number in the project.'},
 updates:'Live: each request reads the project as it is at that moment.',
 coverage:'The items and the deploys of one Rollbar project. Occurrences one by one, with their stack traces and the people affected, are not read; nor are other projects of the account.',
 operations:{
  items:{means:'Items — each a group of like errors — as Rollbar lists them: title, level, status, environment, framework, how many times it occurred and for how many people, when first and last, when last reopened and resolved, and who it is assigned to.',
   params:{status:{type:'string',means:'Only items in this status.',values:['active','resolved','muted','archived']},level:{type:'string',means:'Only items of this level.',values:['debug','info','warning','error','critical']},environment:{type:'string',means:'Only items of this environment.',example:'production'},query:{type:'string',means:'A search, written as in the search box of Rollbar\'s Items page.',example:'TypeError'},count:{type:'integer',means:'How many (default 500, up to 10,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request, page by page from 1 until a page is not full',fields:[id('id','The item\'s id'),n('counter','Its number within the project, as people see it'),s('title','What failed, in a line'),s('level','debug, info, warning, error or critical'),s('status','active, resolved or muted'),s('environment','The environment it occurred in'),s('framework','The framework, as Rollbar names it'),s('platform','The platform'),id('project_id','The project'),
    n('total_occurrences','How many times it occurred'),n('unique_occurrences','For how many different people, where Rollbar counts them'),time('first_occurrence_at','When it first occurred'),time('last_occurrence_at','When it last occurred'),time('last_activated_at','When it was last opened again'),time('last_resolved_at','When it was last resolved'),id('assigned_user_id','The user it is assigned to'),s('resolved_in_version','The version it was resolved in')]},
   examples:[{args:{status:'active',level:'error'},finds:'Errors still open.'},{args:{environment:'production',count:1000},finds:'1,000 items of production, in ten requests.'}],
   pitfalls:['An item is a group: total_occurrences says how often, not the rows.','The order of the rows is Rollbar\'s own and is not documented: sort by last_occurrence_at.','Times are read as seconds since 1970, as the examples show; the reference does not say the unit.']},
  deploys:{means:'Deploys reported to the project, the newest first: environment, revision, who deployed, the comment, whether it started, succeeded, failed or timed out, and when it began and ended.',params:{count:{type:'integer',means:'How many (default 100, up to 2,000). Each 20 are one request.'}},
   returns:{shape:'records',paging:'20 a request, page by page from 1 until a page is not full',fields:[id('id','The deploy\'s id'),id('project_id','The project'),s('environment','Where it was deployed'),s('revision','The revision deployed: a commit'),s('local_username','Who deployed, by the name on their machine'),s('comment','The comment'),s('status','started, succeeded, failed or timed_out'),id('user_id','The Rollbar user, where one matched'),time('started_at','When it began'),time('finished_at','When it ended')]},
   examples:[{args:{},finds:'The last 100 deploys.'}],pitfalls:['Only deploys the team reports to Rollbar are here.']},
 },
 check:{operation:'deploys',args:{count:1},expect:{minRows:0,fields:['id','environment']}},
};
