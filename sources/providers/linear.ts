import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Linear, studied 2026-12-22 from linear.app/developers (graphql, pagination, filtering, rate-limiting, OAuth) and
// from the schema Linear publishes with its SDK (the types Issue, WorkflowState, Project, Team, User, Cycle,
// IssueLabel, the arguments of issues, the enum PaginationOrderBy): there was no account to ask, so it was never
// asked live. A user's own workspace, asked with one POST to https://api.linear.app/graphql whose body is
// {"query": "…"}, a personal API key of theirs in the header Authorization as it is — without "Bearer". issues
// answers {data:{issues:{nodes:[…], pageInfo:{hasNextPage, endCursor}}}}: 250 a page at most (first), the next page
// is after:<endCursor>. An answer may be HTTP 200 and still carry errors. A question costs points by what it asks
// for (10,000 at most a question, 3,000,000 an hour for a key): 100 issues a page with ten labels each stays well under.
export const linear:ProviderDef=(()=>{
const {str,int,bool,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='LINEAR_API_KEY',URL_='https://api.linear.app/graphql',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
// Where an issue stands, in three words, from the type of its state.
const CATEGORY:Record<string,string>={triage:'To Do',backlog:'To Do',unstarted:'To Do',started:'In Progress',completed:'Done',canceled:'Done'};
async function ask(c:ToolCtx,query:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Linear is asked with a user\'s own key: ask through a connection (connection.connect({source: "linear", secret: "<personal API key>"})).');
 const door=(await import('../door')).door();
 if(!door)throw Error('Linear answers only questions sent as a body: its code runs through a platform\'s door.');
 const r=await door.post(URL_,{query},{headers:{Authorization:key,'content-type':'application/json'}}).catch((e:unknown)=>{
  if(e instanceof PublicHttpError&&(e.status===401||e.status===403))throw Error('Linear did not accept the key of this connection (HTTP '+e.status+'): it is wrong or was revoked. Its user connects again with a current key (Settings > Security & access > Personal API keys).');
  if(e instanceof PublicHttpError&&e.status===429)throw Error('Linear is asked too much for now (HTTP 429): 2,500 requests an hour for a key. '+e.message);
  if(e instanceof PublicHttpError&&e.status===400)throw Error('Linear did not take the question (HTTP 400): the key may be wrong, or the question is not as its schema has it now. '+e.message);
  throw e;}) as Obj;
 const errs:Obj[]=Array.isArray(r?.errors)?r.errors:[];
 if(errs.length){const code=String(errs[0]?.extensions?.code||'');
  if(code==='RATELIMITED')throw Error('Linear is asked too much for now: 2,500 requests and 3,000,000 points an hour for a key.');
  if(/AUTH/i.test(code))throw Error('Linear did not accept the key of this connection: it is wrong or was revoked. Its user connects again with a current key.');
  throw Error('Linear answered with an error: '+String(errs[0]?.message||code||'unknown').slice(0,300));}
 return (r?.data||{}) as Obj;
}
const ISSUE='id identifier number title priority priorityLabel estimate url createdAt updatedAt startedAt completedAt canceledAt archivedAt dueDate state { name type } team { key name } project { name } assignee { name displayName email } creator { name displayName } parent { identifier } cycle { number name } labels(first: 10) { nodes { name } }';
return {id:'linear',name:'Linear',description:'A user\'s own Linear workspace, read-only: its issues — what each is, its state, priority, team and project, who has it, its labels and cycle, when it was started and completed — asked with that user\'s personal API key through a connection.',available:env=>!!env(KEY),tools:[
 tool('issues','Issues, last changed first: what each is, its state and priority, the team and project, who has it, its labels, and when it was started, completed or canceled.',
  {since:opt(str('Only issues changed since this day or moment (UTC), "2026-11-01".',20,DATE)),archived:opt(bool('true: archived issues too. Default: only those not archived.')),count:opt(int('How many (default 500, up to 50,000). Each 100 is one request.',1,50000))},
  async(a,c)=>{const want=a.count||500,rows:Obj[]=[];let after='';
   const since=a.since?(a.since.length===10?a.since+'T00:00:00Z':a.since):'';
   while(rows.length<want){
    const args=['first: '+Math.min(PAGE,want-rows.length),'orderBy: updatedAt',...(after?['after: '+JSON.stringify(after)]:[]),...(since?['filter: { updatedAt: { gte: '+JSON.stringify(since)+' } }']:[]),...(a.archived?['includeArchived: true']:[])];
    const d=await ask(c,'query { issues('+args.join(', ')+') { nodes { '+ISSUE+' } pageInfo { hasNextPage endCursor } } }');
    const got:Obj[]=Array.isArray(d?.issues?.nodes)?d.issues.nodes:[];rows.push(...got);
    const pi:Obj=d?.issues?.pageInfo||{};if(!pi.hasNextPage||!pi.endCursor||!got.length)break;after=String(pi.endCursor);}
   return {title:'Linear issues',source:'Linear GraphQL API (the connected workspace)',rows:rows.slice(0,want).map(x=>{const type=txt(x.state?.type),p=num(x.priority),labels:Obj[]=x.labels?.nodes||[];
    return {id:txt(x.identifier)||String(x.id),name:txt(x.title),state:txt(x.state?.name),state_type:type,state_category:type?CATEGORY[type]||null:null,priority:p?txt(x.priorityLabel):null,priority_number:p,resolution:type==='completed'?'Done':type==='canceled'?'Canceled':null,
     team:txt(x.team?.key),team_name:txt(x.team?.name),project:txt(x.project?.name),assignee:txt(x.assignee?.displayName||x.assignee?.name),assignee_email:txt(x.assignee?.email),creator:txt(x.creator?.displayName||x.creator?.name),parent:txt(x.parent?.identifier),
     labels:labels.map(l=>l?.name).filter(Boolean).join(', ')||null,cycle:x.cycle?txt(x.cycle.name)||'Cycle '+x.cycle.number:null,estimate:num(x.estimate),due:txt(x.dueDate),created_at:txt(x.createdAt),updated_at:txt(x.updatedAt),started_at:txt(x.startedAt),completed_at:txt(x.completedAt),canceled_at:txt(x.canceledAt),
     ended_at:txt(x.completedAt||x.canceledAt),archived_at:txt(x.archivedAt),url:txt(x.url)};})};}),
]};
})();
