import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Sentry, studied 2026-12-23 from its API documentation: docs.sentry.io/api/ (the hosts), /api/auth/ (the Bearer
// token, where a user makes one), /api/pagination/ (the Link header and its cursors), /api/ratelimits/ (the headers;
// the page does not say which status is answered over the limit: 429 is assumed), /api/organizations/
// list-an-organizations-projects/, /api/events/list-an-organizations-issues/, /api/releases/
// list-an-organizations-releases/ and /concepts/search/searchable-properties/issues/ (what is: takes). Not read or not
// said there: what a filled latestRelease, owner, authors, lastCommit or lastDeploy looks like (left out of the rows),
// and whether an issue's count is of its whole life or of the period asked. There was no account to ask, so it was
// never asked live. A user's own Sentry organisation, named by the setting "organization" (its slug), asked at
// https://sentry.io/api/0 with an auth token of theirs sent as a Bearer token. A list is an array, 100 a page at most;
// the next page is the cursor of the Link header's rel="next" part, there while it says results="true". The headers
// are read only where the platform hands them over (http.raw): without them the first page is all. Only GET requests.
export const sentry:ProviderDef=(()=>{
const {str,int,oneOf,list:many,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SENTRY_AUTH_TOKEN',HOST='sentry.io',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const flag=(v:unknown):boolean|null=>typeof v==='boolean'?v:null;
const join=(list:unknown,key?:string):string|null=>Array.isArray(list)?list.map(x=>String((key?(x as Obj)?.[key]:x)??'')).filter(Boolean).join(', ')||null:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
// The cursor of the next page, when the Link header says there is one: <…?cursor=0:100:0>; rel="next"; results="true"
const nextOf=(headers:Record<string,string|string[]|undefined>):string=>{const v=Object.entries(headers||{}).find(([k])=>k.toLowerCase()==='link')?.[1];
 for(const part of String(Array.isArray(v)?v.join(','):v||'').split(/,(?=\s*<)/)){const m=/<([^>]+)>/.exec(part);
  if(m&&/rel="?next"?/.test(part)&&/results="?true"?/.test(part)){try{return new URL(m[1]).searchParams.get('cursor')||'';}catch{return '';}}}
 return '';};
async function page(c:ToolCtx,path:string,what:string):Promise<{data:unknown;next:string}>{
 const key=c.env(KEY);
 if(!key)throw Error('Sentry is asked with a user\'s own key: ask through a connection (connection.connect({source: "sentry", secret: "<auth token>", settings: {organization: "<slug>"}})).');
 const org=String(c.settings?.organization||'').trim();
 if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(org))throw Error('The connection does not say which organisation: settings {organization: "<slug>"}, the name in its address (sentry.io/organizations/<slug>/ or <slug>.sentry.io).');
 const url='https://'+HOST+'/api/0/organizations/'+encodeURIComponent(org)+'/'+path,o={headers:{Authorization:'Bearer '+key},noCache:true};
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{
  if(!c.http.raw)return {data:await c.http.json(url,o),next:''};
  const r=await c.http.raw(url,o);if(r.status>=400)throw new PublicHttpError(r.status,HOST);
  try{return {data:JSON.parse(new TextDecoder().decode(r.bytes)),next:nextOf(r.headers)};}catch{throw Error('Sentry did not answer in JSON for '+what+'.');}}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Sentry did not accept the token of this connection (HTTP 401): it is wrong or was revoked. Its user connects again with a current token (Account Settings > Developer Settings > Personal Tokens).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' of "'+org+'" (HTTP 403): it needs the scopes org:read, project:read and event:read, and a user who is a member of the organisation. '+e.message);
  if(e.status===404)throw Error('Sentry has no '+what+' of an organisation "'+org+'" that this token reaches (HTTP 404): check the setting "organization" (its slug) and any project named.');
  if(e.status===429)throw Error('Sentry is asked too fast (HTTP 429): wait until its X-Sentry-Rate-Limit-Reset says, then ask again. '+e.message);
  throw e;}
}
async function list(c:ToolCtx,path:string,want:number,q:[string,string][],size:string,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];let cursor='';
 while(rows.length<want){const p=new URLSearchParams(q);p.set(size,String(Math.min(PAGE,want-rows.length)));if(cursor)p.set('cursor',cursor);
  const r=await page(c,path+'?'+p,what);if(!Array.isArray(r.data))throw Error('Sentry did not answer with a list of '+what+'.');
  rows.push(...r.data as Obj[]);cursor=r.next;if(!cursor||!r.data.length)break;}
 return rows.slice(0,want);
}
// What narrows issues and releases alike: projects, an environment, and a span of time (a period back from now, or
// from a moment to another — Sentry wants both ends, so "until" left out is now).
const narrowed=(a:Obj):[string,string][]=>{const q:[string,string][]=[];
 if(a.period&&(a.since||a.until))throw Error('Give period ("14d") or since and until, not both.');if(a.until&&!a.since)throw Error('until needs since: Sentry takes a span by both its ends.');
 for(const p of (a.projects||[]) as string[])q.push(['project',p]);if(a.environment)q.push(['environment',a.environment]);
 if(a.period)q.push(['statsPeriod',a.period]);if(a.since){q.push(['start',moment(a.since)]);q.push(['end',a.until?moment(a.until):new Date().toISOString().slice(0,19)+'Z']);}
 return q;};
const out=(title:string,rows:Obj[])=>({title,source:'Sentry API v0 (the connected organisation)',rows});
const NARROW={projects:opt(many('Only these projects, by slug or id: ["backend","web"]. Left out: every project the token reaches.',50,100)),environment:opt(str('Only this environment: "production".',100)),
 period:opt(str('Only this far back from now: a number and s, m, h, d or w — "24h", "14d".',8,/^\d{1,5}[smhdw]$/)),since:opt(str('From this day or moment (UTC), "2026-12-01"; not with period.',20,DATE)),until:opt(str('To this day or moment (UTC); needs since. Left out: now.',20,DATE))};
return {id:'sentry',name:'Sentry',description:'A user\'s own Sentry organisation, read-only: its projects, the issues (grouped errors) found in them — what, where, how grave, how often seen, how many users met it, first and last seen, who it is assigned to — and its releases with the new issues each brought, asked with that user\'s auth token through a connection.',available:env=>!!env(KEY),tools:[
 tool('projects','The projects of the organisation: slug, name, platform, the teams that own it, its environments, when it was created and when it first received an event.',
  {query:opt(str('Only projects whose name or slug holds this.',200)),count:opt(int('How many (default 500, up to 5,000). Each 100 is one request.',1,5000))},
  async(a,c)=>out('Sentry projects',(await list(c,'projects/',a.count||500,a.query?[['query',a.query]]:[],'per_page','projects')).map(p=>({id:String(p.id),slug:txt(p.slug),name:txt(p.name),platform:txt(p.platform),teams:join(p.teams,'name')||txt(p.team?.name),environments:join(p.environments),
   created_at:txt(p.dateCreated),first_event:txt(p.firstEvent),has_access:flag(p.hasAccess),is_member:flag(p.isMember)})))),
 tool('issues','The issues (errors and other problems, each grouped from its events) of the organisation or of some of its projects: title, where it comes from, level, status, how many times seen, how many users met it, first and last seen, who it is assigned to. Unresolved ones unless status says otherwise.',
  {status:opt(oneOf(['unresolved','resolved','archived','all'],'Only issues in this status (default unresolved).')),query:opt(str('More of Sentry\'s own search, added to the status: "level:fatal", "assigned:me", "is:unassigned", "release:latest", "lastSeen:-2d".',600)),
   ...NARROW,sort:opt(oneOf(['date','freq','new','recommended','trends','user'],'One of Sentry\'s own orders. Left out: Sentry\'s choice.')),count:opt(int('How many (default 500, up to 10,000). Each 100 is one request.',1,10000))},
  async(a,c)=>{const status=a.status||'unresolved',query=[status==='all'?'':'is:'+status,a.query||''].filter(Boolean).join(' ');
   return out('Sentry issues',(await list(c,'issues/',a.count||500,[['query',query],...narrowed(a),...(a.sort?[['sort',a.sort] as [string,string]]:[])],'limit','issues')).map(i=>({id:String(i.id),short_id:txt(i.shortId),title:txt(i.title),culprit:txt(i.culprit),level:txt(i.level),status:txt(i.status),substatus:txt(i.substatus),priority:txt(i.priority),
    category:txt(i.issueCategory),kind:txt(i.issueType),unhandled:flag(i.isUnhandled),platform:txt(i.platform),project:txt(i.project?.slug),project_name:txt(i.project?.name),times_seen:num(i.count),users_affected:num(i.userCount),first_seen:txt(i.firstSeen),last_seen:txt(i.lastSeen),
    assigned_to:txt(i.assignedTo?.name||i.assignedTo?.email),assigned_kind:txt(i.assignedTo?.type),comments:num(i.numComments),url:txt(i.permalink)})));}),
 tool('releases','The releases of the organisation, the newest first: version, when created and released, how many new issues it brought, how many commits and deploys it has, and the projects it belongs to.',
  {query:opt(str('Only releases whose version holds this.',200)),status:opt(oneOf(['open','archived'],'Only releases in this status. Left out: Sentry\'s own choice.')),...NARROW,count:opt(int('How many (default 200, up to 5,000). Each 100 is one request.',1,5000))},
  async(a,c)=>out('Sentry releases',(await list(c,'releases/',a.count||200,[...(a.query?[['query',a.query] as [string,string]]:[]),...(a.status?[['status',a.status] as [string,string]]:[]),...narrowed(a),['sort','date']],'per_page','releases')).map(r=>({id:String(r.id),version:txt(r.version),short_version:txt(r.shortVersion),package:txt(r.versionInfo?.package),status:txt(r.status),
   created_at:txt(r.dateCreated),released_at:txt(r.dateReleased),new_issues:num(r.newGroups),commits:num(r.commitCount),deploys:num(r.deployCount),projects:join(r.projects,'slug'),first_event:txt(r.firstEvent),last_event:txt(r.lastEvent),ref:txt(r.ref),url:txt(r.url)})))),
]};
})();
