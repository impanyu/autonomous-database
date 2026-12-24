import type {SourceSpec,FieldSpec} from '../spec';
// Confluence Cloud, studied 2026-12-23 from its REST API v2 documentation (developer.atlassian.com/cloud/confluence/
// rest/v2/intro/, /cloud/confluence/basic-auth-for-rest-apis/, and the specification the reference is drawn from).
// There was no site to ask, so the live check has never run. A per-user source: a user connects their own site with
// an API token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const PAGING='250 a request (limit); the next is the cursor of _links.next, until that is absent';
export const confluenceSpec:SourceSpec={
 id:'confluence',name:'Confluence',publisher:'Atlassian',firstHand:true,
 homepage:'https://www.atlassian.com/software/confluence',docs:'https://developer.atlassian.com/cloud/confluence/rest/v2/intro/',base:'https://{site}.atlassian.net/wiki/api/v2',
 terms:{licence:'The user\'s own site data, under the Atlassian customer agreement and developer terms',use:'The spaces and pages are those the token\'s user may see, and are seen here by the user who connected alone. Read-only: only GET requests are made; nothing is written, moved or deleted. The text of pages is not read.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'CONFLUENCE_API_TOKEN',perUser:true,settings:['site'],paceMs:300,
  rateLimit:'Not read: the pages read give no figures. Over the limit is HTTP 429 with Retry-After. Requests are spaced 0.3 seconds apart.',
  notes:'The secret of a connection is "<email>:<API token>" — the address of the Atlassian account, a colon, and an API token made at id.atlassian.com — sent as HTTP Basic. Setting: {site} — the first part of <site>.atlassian.net. The next page comes as a relative address; only its cursor is taken, and asked for at the same site. People are named by account id only: the v2 lists do not give names.'},
 updates:'Live: each request reads the site as it is at that moment.',
 coverage:'The spaces and pages of one Confluence Cloud site that the user may see: what each is, where it sits and when it changed. Page text, comments, attachments, blog posts and whiteboards are not read. Confluence Data Center is another product and is not read.',
 operations:{
  spaces:{means:'The spaces the user may see, by id from the lowest: key, name, type, status, who made and owns it, its home page, when made.',
   params:{type:{type:'string',means:'Only spaces of this type.',values:['global','collaboration','knowledge_base','personal']},status:{type:'string',means:'Only spaces in this status.',values:['current','archived']},keys:{type:'string',means:'Only spaces with these keys, comma-separated.',example:'ENG,HR'},count:{type:'integer',means:'How many (default 1,000, up to 50,000). Each 250 are one request.'}},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The space\'s id'),s('key','Its key, the short code in its addresses'),s('name','Its name'),s('type','global, collaboration, knowledge_base, personal, system, onboarding …'),s('status','current, archived or trashed'),id('author_id','The account that made it'),id('owner_id','The account or group that owns it'),id('homepage_id','Its home page'),
    time('created_at','When it was made'),{name:'url',means:'Its page on the site',type:'url'}]},
   examples:[{args:{},finds:'Every space the user may see.'},{args:{type:'personal'},finds:'People\'s own spaces.'}]},
  pages:{means:'Pages the user may see: title, status, the space it is in and the page it sits under, who made and owns it, its version number and when and by whom that version was written. Their text is not read.',
   params:{space:{type:'string',means:'Only pages of this space, by its id (spaces lists them).',example:'98306'},title:{type:'string',means:'Only pages with exactly this title.',example:'Onboarding'},status:{type:'string',means:'Only pages in this status. Left out: current and archived.',values:['current','archived','trashed','deleted']},
    sort:{type:'string',means:'The order (default -modified-date: the latest changed first).',values:['-modified-date','modified-date','-created-date','created-date','title','id']},count:{type:'integer',means:'How many (default 1,000, up to 100,000). Each 250 are one request.'}},
   returns:{shape:'records',paging:PAGING,fields:[id('id','The page\'s id'),s('title','Its title'),s('status','current, draft, archived, historical, trashed or deleted'),s('subtype','The page\'s subtype, in Confluence\'s own word; none for most pages'),id('space_id','The space it is in'),id('parent_id','What it sits under'),s('parent_type','What that is: page, whiteboard, database, embed or folder'),
    {name:'position',means:'Its place among the pages under the same parent',type:'number'},id('author_id','The account that made it'),id('owner_id','The account that owns it'),{name:'version',means:'Its version number: how many times it was saved',type:'number'},time('version_at','When that version was written — the page\'s last change'),id('version_author_id','The account that wrote it'),
    s('version_message','What was noted on that version'),time('created_at','When the page was made'),{name:'url',means:'Its page on the site',type:'url'}]},
   examples:[{args:{},finds:'The 1,000 pages changed latest, across the site.'},{args:{space:'98306',sort:'title'},finds:'The pages of one space, by title.'}],
   pitfalls:['People come as account ids, not names.','version_at is the last change; there is no other "updated" time.','A page under a folder or a whiteboard has a parent that is not a page: read parent_type before joining pages to pages.','A large site has many pages at 250 a request: narrow with space.']},
 },
 check:{operation:'spaces',args:{count:1},expect:{minRows:0,fields:['id','key']}},
};
