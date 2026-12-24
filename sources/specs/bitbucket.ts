import type {SourceSpec,FieldSpec} from '../spec';
// Bitbucket Cloud, studied 2026-12-23 from its REST API documentation (developer.atlassian.com/cloud/bitbucket/rest/
// intro/ and the specification at /cloud/bitbucket/swagger.json). There was no workspace to ask, so the live check
// has never run. A per-user source: a user connects their own workspace with an API token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const n=(name:string,means:string,unit?:string):FieldSpec=>({name,means,type:'number',...(unit?{unit}:{})});
const b=(name:string,means:string):FieldSpec=>({name,means:means+' (true or false)'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const bitbucketSpec:SourceSpec={
 id:'bitbucket',name:'Bitbucket',publisher:'Atlassian',firstHand:true,
 homepage:'https://bitbucket.org',docs:'https://developer.atlassian.com/cloud/bitbucket/rest/intro/',base:'https://api.bitbucket.org/2.0',
 terms:{licence:'The user\'s own account data, under the Atlassian customer agreement and developer terms',use:'The repositories and pull requests are those the token reaches, and are seen here by the user who connected alone. Pull requests name colleagues: the workspace answers for how that is used. Read-only: only GET requests are made; no code is read, and nothing is merged, commented or changed. A token with read scopes alone is enough and is the one to give.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'BITBUCKET_API_TOKEN',perUser:true,settings:['workspace'],paceMs:300,
  rateLimit:'Not read: the introduction gives no figures. Over the limit is HTTP 429. Requests are spaced 0.3 seconds apart.',
  notes:'The secret of a connection is "<email>:<API token>" — the address of the Atlassian account and an API token of it with scopes (sent as HTTP Basic) — or a workspace, project or repository access token alone (sent as a Bearer token). App passwords are deprecated and are not asked for. Setting: {workspace} — the workspace\'s id, the first part of the address of its repositories. The next page is the address Bitbucket gives, followed as it is and only while it stays at api.bitbucket.org/2.0. Not read: the most a page of pull requests may hold (50 are asked for).'},
 updates:'Live: each request reads the workspace as it is at that moment.',
 coverage:'The repositories of one Bitbucket Cloud workspace and the pull requests of one repository at a time. Commits, pipelines, issues and file contents are not read. Bitbucket Data Center is another product and is not read.',
 operations:{
  repositories:{means:'The repositories of the workspace, the most recently changed first: name, project, whether private, language, size, main branch, when made and last changed.',
   params:{role:{type:'string',means:'Only repositories on which the token\'s user has this role.',values:['admin','contributor','member','owner']},count:{type:'integer',means:'How many (default 500, up to 20,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (pagelen); the next is the address in next, until it is absent',fields:[id('id','The repository\'s UUID'),s('name','Its name'),s('full_name','Workspace and repository: acme/website'),s('description','What it says of itself'),b('private','Whether it is private'),s('language','Its main language, as set'),n('size_bytes','Its size','bytes'),s('project','The project it is in'),s('project_key','That project\'s key'),
    s('main_branch','Its main branch'),b('has_issues','Whether its issue tracker is on'),s('fork_policy','allow_forks, no_public_forks or no_forks'),time('created_at','When it was made'),time('updated_at','When it last changed'),{name:'url',means:'Its page at bitbucket.org',type:'url'}]},
   examples:[{args:{},finds:'The 500 repositories changed most recently.'},{args:{role:'admin'},finds:'The repositories the token\'s user administers.'}]},
  pull_requests:{means:'The pull requests of one repository: title, state, whether a draft, who wrote it, source and destination branch, how many comments and open tasks, when created, last updated and closed, and how many days that took.',
   params:{repository:{type:'string',means:'The repository, by its slug — the last part of its address.',example:'website',required:true},state:{type:'string',means:'Only pull requests in this state (default OPEN, as Bitbucket lists them; ALL: every state).',values:['OPEN','MERGED','DECLINED','SUPERSEDED','ALL']},count:{type:'integer',means:'How many (default 500, up to 20,000). Each 50 are one request.'}},
   returns:{shape:'records',paging:'50 a request (pagelen); the next is the address in next, until it is absent',fields:[id('id','Repository and number: acme/website#12'),n('number','Its number within the repository'),s('repository','Workspace and repository'),s('title','Its title'),s('state','OPEN, MERGED, DECLINED or SUPERSEDED'),b('draft','Whether it is a draft'),s('author','Who wrote it'),
    s('source_branch','The branch it comes from'),s('target_branch','The branch it goes to'),n('comments','How many comments it has'),n('open_tasks','How many tasks on it are open'),s('closed_by','Who merged or declined it'),s('reason','Why it was declined, where a reason was given'),time('created_at','When it was opened'),time('updated_at','When it last changed'),
    time('closed_at','When it was merged, declined or superseded'),n('days_to_close','From opened to closed; none while open','days'),{name:'url',means:'Its page at bitbucket.org',type:'url'}]},
   examples:[{args:{repository:'website'},finds:'The open pull requests of one repository.'},{args:{repository:'website',state:'MERGED'},finds:'What was merged, with how long each took.'}],
   pitfalls:['Left to itself Bitbucket lists open pull requests only: name a state, or ALL, for the rest.','A number is unique within its repository only; id carries the repository.','days_to_close counts declined and superseded pull requests too: keep state MERGED for time to merge.','One repository at a time: for a whole workspace, ask for each of repositories in turn.']},
 },
 check:{operation:'repositories',args:{count:1},expect:{minRows:0,fields:['id','name']}},
};
