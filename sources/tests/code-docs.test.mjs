import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// Bitbucket and Confluence, asked per user: a user's own repositories, pull requests, spaces and pages as plain rows.
// No account is ever asked here: each operation runs against a stand-in for what the platform hands a source's code,
// answering in the shapes Atlassian documents, second page and refusals included. All tokens, addresses and ids
// below are made up, and put together as the test runs.
const {at}=scratch('code-docs-test',['sources']);
const {PublicHttpError}=await at('sources/http'),{parseToolArgs}=await at('sources/base'),{specProblems}=await at('sources/spec');
const {bitbucket}=await at('sources/providers/bitbucket'),{bitbucketSpec}=await at('sources/specs/bitbucket'),{confluence}=await at('sources/providers/confluence'),{confluenceSpec}=await at('sources/specs/confluence');
const exitsOf=({key,keyName,settings={},json})=>{const calls=[];const no=name=>async()=>{throw new Error('the code asked for '+name+', which this stand-in does not answer');};
 return {calls,settings,env:name=>name===keyName?key:undefined,http:{json:async(url,o)=>{calls.push({how:'json',url,o});return (json||no('json'))(url,o,calls.length);}}};};
// As the library's index runs an operation: the parameters checked against the tool's own, then its code with the exits.
const run=async(provider,operation,params,x)=>{const tool=provider.tools.find(t=>t.name===operation);if(!tool)throw new Error('no code for '+operation);
 return tool.run(parseToolArgs(provider.id,tool,params),{http:x.http,env:x.env,settings:x.settings||{}});};
const refusal=status=>new PublicHttpError(status,'the.source.example');
const q=url=>new URL(url).searchParams;const path=url=>new URL(url).pathname;
const described=(provider,spec,operation,rows)=>{assert.ok(rows.length,operation+' gave rows');
 for(const r of rows)assert.deepEqual(Object.keys(r).sort(),spec.operations[operation].returns.fields.map(f=>f.name).sort(),operation+': the fields returned are those described');};
const plain=rows=>{for(const r of rows)for(const [k,v] of Object.entries(r)){assert.match(k,/^[a-z][a-z0-9_]*$/);assert.ok(v===null||['string','number','boolean'].includes(typeof v),k+' is a plain value');}};
const sameShape=(provider,spec)=>{assert.deepEqual(specProblems(spec),[]);assert.equal(spec.id,provider.id);assert.equal(spec.access.perUser,true);assert.deepEqual(provider.tools.map(t=>t.name).sort(),Object.keys(spec.operations).sort());
 for(const t of provider.tools){const o=spec.operations[t.name];assert.deepEqual(Object.keys(t.args).sort(),Object.keys(o.params).sort(),t.name+': the parameters taken are the parameters described');
  assert.deepEqual(Object.keys(t.args).filter(k=>!t.args[k].optional).sort(),Object.keys(o.params).filter(k=>o.params[k].required).sort(),t.name+': the parameters required are those said to be');}
 for(const [name,o] of Object.entries(spec.operations))for(const e of o.examples)parseToolArgs(provider.id,provider.tools.find(t=>t.name===name),e.args);
 parseToolArgs(provider.id,provider.tools.find(t=>t.name===spec.check.operation),spec.check.args);};
const made=(lead,part)=>lead+part.repeat(4);                    // a made-up key, put together here

test('bitbucket: an email and API token go as HTTP Basic, an access token alone as Bearer; repositories and pull requests follow the next link as given while it stays at Bitbucket; days to close are worked out',async()=>{
 sameShape(bitbucket,bitbucketSpec);assert.equal(bitbucketSpec.access.keyEnv,'BITBUCKET_API_TOKEN');assert.deepEqual(bitbucketSpec.access.settings,['workspace']);
 const TOKEN=made('bbt','6d5c'),KEY='ann@acme.example:'+TOKEN,bb=o=>exitsOf({key:KEY,keyName:'BITBUCKET_API_TOKEN',settings:{workspace:'acme'},...o}),B='https://api.bitbucket.org/2.0/';
 const repo=(i,more)=>({type:'repository',uuid:'{uuid-'+i+'}',full_name:'acme/site-'+i,name:'site-'+i,slug:'site-'+i,description:'The website',is_private:true,language:'typescript',size:1048576,project:{type:'project',key:'WEB',name:'Web'},mainbranch:{type:'branch',name:'main'},has_issues:false,has_wiki:false,fork_policy:'no_public_forks',
  created_on:'2025-03-01T10:00:00.000000+00:00',updated_on:'2026-12-20T10:00:00.000000+00:00',links:{html:{href:'https://bitbucket.org/acme/site-'+i},self:{href:B+'repositories/acme/site-'+i}},owner:{display_name:'Acme'},...more});
 const NEXT=B+'repositories/acme?after=2026-01-01T00%3A00%3A00&pagelen=100&sort=-updated_on';
 let x=bb({json:async url=>url===NEXT?{pagelen:100,values:[repo(101,{description:'',language:'',project:null,mainbranch:null})]}:{pagelen:100,next:NEXT,values:Array.from({length:100},(_,i)=>repo(i+1))}});
 let r=await run(bitbucket,'repositories',{role:'member'},x);assert.equal(r.rows.length,101);described(bitbucket,bitbucketSpec,'repositories',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'repositories/acme?sort=-updated_on&role=member&pagelen=100',NEXT]);
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Basic '+Buffer.from(KEY).toString('base64')&&c.o.noCache===true&&!c.url.includes(TOKEN)&&!c.url.includes('ann@')));
 assert.deepEqual(r.rows[0],{id:'{uuid-1}',name:'site-1',full_name:'acme/site-1',description:'The website',private:true,language:'typescript',size_bytes:1048576,project:'Web',project_key:'WEB',main_branch:'main',has_issues:false,fork_policy:'no_public_forks',
  created_at:'2025-03-01T10:00:00.000000+00:00',updated_at:'2026-12-20T10:00:00.000000+00:00',url:'https://bitbucket.org/acme/site-1'});
 assert.deepEqual([r.rows[100].description,r.rows[100].language,r.rows[100].project,r.rows[100].main_branch],[null,null,null,null]);
 // pull requests: an access token alone goes as Bearer; ALL names every state; left to itself no state is named
 const pr=(id,more)=>({type:'pullrequest',id,title:'Fix the footer',state:'MERGED',draft:false,author:{display_name:'Ann Lee',uuid:'{u1}'},source:{branch:{name:'fix/footer'},repository:{full_name:'acme/website'}},destination:{branch:{name:'main'}},comment_count:4,task_count:1,close_source_branch:true,reason:'',closed_by:{display_name:'Bo Diaz'},
  created_on:'2026-12-01T00:00:00.000000+00:00',updated_on:'2026-12-02T12:00:00.000000+00:00',closed_on:'2026-12-02T12:00:00.000000+00:00',links:{html:{href:'https://bitbucket.org/acme/website/pull-requests/'+id}},reviewers:[],participants:[],...more});
 x=exitsOf({key:TOKEN,keyName:'BITBUCKET_API_TOKEN',settings:{workspace:'acme'},json:async()=>({pagelen:50,values:[pr(12),pr(13,{state:'OPEN',closed_on:null,closed_by:null,draft:true}),pr(14,{state:'DECLINED',reason:'Not needed',closed_on:'2026-12-01T06:00:00.000000+00:00'})]})});
 r=await run(bitbucket,'pull_requests',{repository:'website',state:'ALL'},x);described(bitbucket,bitbucketSpec,'pull_requests',r.rows);plain(r.rows);
 assert.equal(x.calls[0].url,B+'repositories/acme/website/pullrequests?state=OPEN&state=MERGED&state=DECLINED&state=SUPERSEDED&pagelen=50');assert.equal(x.calls[0].o.headers.Authorization,'Bearer '+TOKEN);
 assert.deepEqual(r.rows[0],{id:'acme/website#12',number:12,repository:'acme/website',title:'Fix the footer',state:'MERGED',draft:false,author:'Ann Lee',source_branch:'fix/footer',target_branch:'main',comments:4,open_tasks:1,closed_by:'Bo Diaz',reason:null,
  created_at:'2026-12-01T00:00:00.000000+00:00',updated_at:'2026-12-02T12:00:00.000000+00:00',closed_at:'2026-12-02T12:00:00.000000+00:00',days_to_close:1.5,url:'https://bitbucket.org/acme/website/pull-requests/12'});
 assert.deepEqual([r.rows[1].state,r.rows[1].draft,r.rows[1].closed_at,r.rows[1].days_to_close,r.rows[1].closed_by],['OPEN',true,null,null,null]);assert.deepEqual([r.rows[2].reason,r.rows[2].days_to_close],['Not needed',0.25]);
 x=bb({json:async()=>({values:[]})});await run(bitbucket,'pull_requests',{repository:'website'},x);assert.equal(x.calls[0].url,B+'repositories/acme/website/pullrequests?pagelen=50');
 x=bb({json:async()=>({values:[pr(1)]})});await run(bitbucket,'pull_requests',{repository:'website',state:'MERGED',count:3},x);assert.equal(x.calls[0].url,B+'repositories/acme/website/pullrequests?state=MERGED&pagelen=10');   // a page is never asked smaller than 10
 // a next page somewhere else is not followed; a workspace that is no slug, or none, asks nothing
 x=bb({json:async()=>({next:'https://elsewhere.example/2.0/repositories/acme?page=2',values:[repo(1)]})});await assert.rejects(run(bitbucket,'repositories',{},x),/outside its own address/);assert.equal(x.calls.length,1);
 for(const workspace of [undefined,'acme/other','../x','a b']){x=bb({settings:{workspace}});await assert.rejects(run(bitbucket,'repositories',{},x),/says which workspace/);assert.equal(x.calls.length,0);}
 x=exitsOf({key:'not an address:'+TOKEN,keyName:'BITBUCKET_API_TOKEN',settings:{workspace:'acme'}});await assert.rejects(run(bitbucket,'repositories',{},x),/not "<email>:<API token>"/);assert.equal(x.calls.length,0);
 // refusals
 await assert.rejects(run(bitbucket,'repositories',{},bb({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(bitbucket,'repositories',{},bb({json:async()=>{throw refusal(403);}})),/may not read repositories of workspace acme/);
 await assert.rejects(run(bitbucket,'pull_requests',{repository:'nope'},bb({json:async()=>{throw refusal(404);}})),/no pull requests of acme\/nope/);
 await assert.rejects(run(bitbucket,'repositories',{},bb({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(bitbucket,'repositories',{},bb({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(bitbucket,'repositories',{},bb({json:async()=>({type:'error'})})),/did not answer with a list/);
 await assert.rejects(run(bitbucket,'repositories',{},exitsOf({settings:{workspace:'acme'}})),/own key: ask through a connection/);
 await assert.rejects(run(bitbucket,'pull_requests',{},bb({})),/Invalid arguments/);
 await assert.rejects(run(bitbucket,'pull_requests',{repository:'a/b'},bb({})),/Invalid arguments/);
 await assert.rejects(run(bitbucket,'pull_requests',{repository:'website',state:'open'},bb({})),/Invalid arguments/);
});

test('confluence: the email and API token go as HTTP Basic to the user\'s own site; spaces and pages come 250 at a time by the cursor of _links.next, asked for at that same site; the text of pages is never asked for',async()=>{
 sameShape(confluence,confluenceSpec);assert.equal(confluenceSpec.access.keyEnv,'CONFLUENCE_API_TOKEN');assert.deepEqual(confluenceSpec.access.settings,['site']);
 const TOKEN=made('cft','4b3a'),KEY='ann@acme.example:'+TOKEN,cf=o=>exitsOf({key:KEY,keyName:'CONFLUENCE_API_TOKEN',settings:{site:'acme'},...o}),B='https://acme.atlassian.net/wiki/api/v2/';
 const space=(id,more)=>({id:String(id),key:'ENG'+id,name:'Engineering '+id,type:'global',status:'current',authorId:'5b10a2844c20165700ede21g',spaceOwnerId:'5b10a2844c20165700ede21h',homepageId:'163841',createdAt:'2025-02-01T10:00:00.000Z',currentActiveAlias:'ENG'+id,description:null,icon:null,_links:{webui:'/spaces/ENG'+id},...more});
 let x=cf({json:async url=>q(url).get('cursor')?{results:[space(251,{type:'personal',homepageId:null,_links:{}})],_links:{base:'https://acme.atlassian.net/wiki'}}
  :{results:Array.from({length:250},(_,i)=>space(i+1)),_links:{next:'/wiki/api/v2/spaces?limit=250&cursor=eyJpZCI6IjI1MCJ9',base:'https://acme.atlassian.net/wiki'}}});
 let r=await run(confluence,'spaces',{type:'global',status:'current',keys:'ENG1,HR'},x);assert.equal(r.rows.length,251);described(confluence,confluenceSpec,'spaces',r.rows);plain(r.rows);
 assert.deepEqual(x.calls.map(c=>c.url),[B+'spaces?type=global&status=current&keys=ENG1%2CHR&limit=250',B+'spaces?type=global&status=current&keys=ENG1%2CHR&limit=250&cursor=eyJpZCI6IjI1MCJ9']);
 assert.ok(x.calls.every(c=>c.o.headers.Authorization==='Basic '+Buffer.from(KEY).toString('base64')&&c.o.noCache===true&&!c.url.includes(TOKEN)&&!c.url.includes('ann@')));
 assert.deepEqual(r.rows[0],{id:'1',key:'ENG1',name:'Engineering 1',type:'global',status:'current',author_id:'5b10a2844c20165700ede21g',owner_id:'5b10a2844c20165700ede21h',homepage_id:'163841',created_at:'2025-02-01T10:00:00.000Z',url:'https://acme.atlassian.net/wiki/spaces/ENG1'});
 assert.deepEqual([r.rows[250].type,r.rows[250].homepage_id,r.rows[250].url],['personal',null,null]);
 // pages: the latest changed first unless said; no body-format is ever sent
 const page=(id,more)=>({id:String(id),status:'current',title:'Onboarding',spaceId:'98306',parentId:'163841',parentType:'page',position:3,authorId:'5b10a2844c20165700ede21g',ownerId:'5b10a2844c20165700ede21h',lastOwnerId:null,subtype:null,createdAt:'2026-03-01T10:00:00.000Z',
  version:{createdAt:'2026-12-10T08:30:00.000Z',message:'Added the laptop steps',number:7,minorEdit:false,authorId:'5b10a2844c20165700ede21i'},body:{},_links:{webui:'/spaces/ENG/pages/'+id+'/Onboarding',editui:'/pages/resumedraft.action?draftId='+id,tinyui:'/x/AQAC'},...more});
 x=cf({json:async()=>({results:[page(131073),page(131074,{parentId:null,parentType:null,version:undefined,status:'archived'})],_links:{base:'https://acme.atlassian.net/wiki'}})});
 r=await run(confluence,'pages',{space:'98306',title:'Onboarding',status:'current'},x);described(confluence,confluenceSpec,'pages',r.rows);plain(r.rows);
 assert.equal(x.calls[0].url,B+'pages?sort=-modified-date&space-id=98306&title=Onboarding&status=current&limit=250');assert.equal(q(x.calls[0].url).get('body-format'),null);
 assert.deepEqual(r.rows[0],{id:'131073',title:'Onboarding',status:'current',subtype:null,space_id:'98306',parent_id:'163841',parent_type:'page',position:3,author_id:'5b10a2844c20165700ede21g',owner_id:'5b10a2844c20165700ede21h',version:7,version_at:'2026-12-10T08:30:00.000Z',version_author_id:'5b10a2844c20165700ede21i',
  version_message:'Added the laptop steps',created_at:'2026-03-01T10:00:00.000Z',url:'https://acme.atlassian.net/wiki/spaces/ENG/pages/131073/Onboarding'});
 assert.deepEqual([r.rows[1].status,r.rows[1].parent_id,r.rows[1].version,r.rows[1].version_at],['archived',null,null,null]);
 // a next address that names another host gives only its cursor, asked for at the user's own site; a base elsewhere is not used for links
 x=cf({json:async(url,o,n)=>n===1?{results:[space(1)],_links:{next:'https://elsewhere.example/wiki/api/v2/spaces?cursor=c2',base:'https://elsewhere.example/wiki'}}:{results:[space(2)],_links:{}}});
 r=await run(confluence,'spaces',{count:5},x);assert.deepEqual(x.calls.map(c=>c.url),[B+'spaces?limit=5',B+'spaces?limit=5&cursor=c2']);assert.equal(r.rows[1].url,'https://acme.atlassian.net/wiki/spaces/ENG2');
 // the site: a whole address is taken down to its first part; what is no site asks nothing; a secret without an email asks nothing
 x=cf({settings:{site:'https://Acme.atlassian.net/wiki/home'},json:async()=>({results:[],_links:{}})});await run(confluence,'spaces',{},x);assert.ok(x.calls[0].url.startsWith(B));
 for(const site of [undefined,'acme.example','a/b','evil.example/x.atlassian.net']){x=cf({settings:{site}});await assert.rejects(run(confluence,'spaces',{},x),/says which site/);assert.equal(x.calls.length,0);}
 x=exitsOf({key:TOKEN,keyName:'CONFLUENCE_API_TOKEN',settings:{site:'acme'}});await assert.rejects(run(confluence,'spaces',{},x),/not "<email>:<API token>"/);assert.equal(x.calls.length,0);
 // refusals
 await assert.rejects(run(confluence,'spaces',{},cf({json:async()=>{throw refusal(401);}})),/did not accept the token/);
 await assert.rejects(run(confluence,'pages',{},cf({json:async()=>{throw refusal(403);}})),/may not read pages at acme\.atlassian\.net/);
 await assert.rejects(run(confluence,'pages',{},cf({json:async()=>{throw refusal(404);}})),/no Confluence at acme\.atlassian\.net/);
 await assert.rejects(run(confluence,'pages',{},cf({json:async()=>{throw refusal(429);}})),/too fast/);
 await assert.rejects(run(confluence,'pages',{},cf({json:async()=>{throw refusal(500);}})),e=>e instanceof PublicHttpError&&e.status===500);
 await assert.rejects(run(confluence,'pages',{},cf({json:async()=>({errors:[]})})),/did not answer with a list of pages/);
 await assert.rejects(run(confluence,'pages',{},exitsOf({settings:{site:'acme'}})),/own token: ask through a connection/);
 await assert.rejects(run(confluence,'pages',{space:'ENG'},cf({})),/Invalid arguments/);
 await assert.rejects(run(confluence,'pages',{status:'draft'},cf({})),/Invalid arguments/);
});
