import type {SourceSpec,FieldSpec} from '../spec';
// Webflow, studied 2026-12-23 from its Data API v2 documentation (developers.webflow.com/data/v2.0.0/reference/:
// site tokens, rate limits, and the reference pages List Sites, List Collections and List Collection Items). There
// was no site to ask, so the live check has never run. A per-user source: a site owner connects with a site token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601',type:'date'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
export const webflowSpec:SourceSpec={
 id:'webflow',name:'Webflow',publisher:'Webflow, Inc.',firstHand:true,
 homepage:'https://webflow.com',docs:'https://developers.webflow.com/data/reference/rest-introduction',base:'https://api.webflow.com/v2',
 terms:{licence:'The site owner\'s own content, under the Webflow terms of service and API terms',use:'The sites, collections and items are those the token reaches, and are seen here by the user who connected alone. Read-only: only GET requests are made; nothing is published, changed or deleted. A token with the read scopes alone (sites:read, cms:read) is enough and is the one to give.',attribution:'Not required for one\'s own content.'},
 access:{auth:'key',keyEnv:'WEBFLOW_API_TOKEN',perUser:true,paceMs:1100,
  rateLimit:'60 requests a minute on the Starter and Basic site plans, 120 on CMS, eCommerce and Business. Over the limit is HTTP 429 with Retry-After; X-RateLimit-Limit and X-RateLimit-Remaining tell the count. Requests are spaced 1.1 seconds apart, the pace of the smaller plans.',
  notes:'The secret of a connection is a site token made by an administrator of the site (Site settings > Apps & integrations > API access) with the scopes sites:read and cms:read, sent as a Bearer token. A token is of one site and expires after 365 days without use. Items are read as they stand in the editor (staged), published or not. Not read: the eCommerce lists, left out here.'},
 updates:'Live: each request reads the site as it is at that moment.',
 coverage:'The sites one Webflow token reaches, the CMS collections of a site and the items of a collection. Pages, forms, assets, users and eCommerce orders are not read.',
 operations:{
  sites:{means:'The sites the token reaches: name, short name, workspace, time zone, its own domains, when made and last published.',params:{},
   returns:{shape:'records',fields:[id('id','The site\'s id'),s('name','Its name'),s('short_name','Its short name, the first part of its webflow.io address'),id('workspace_id','The workspace it is in'),s('time_zone','Its time zone'),s('domains','Its own domains, comma-separated'),{name:'preview_url',means:'A picture of the site',type:'url'},time('created_at','When it was made'),time('last_published_at','When it was last published')]},
   examples:[{args:{},finds:'The site of the token, with the id collections asks for.'}]},
  collections:{means:'The CMS collections of one site: name, the name of one item, slug, when made and last changed.',
   params:{site:{type:'string',means:'The site, by its id (sites lists them).',example:'580e63e98c9a982ac9b8b741',required:true}},
   returns:{shape:'records',fields:[id('id','The collection\'s id'),id('site_id','The site it is of'),s('name','Its name: Blog Posts'),s('singular_name','The name of one item: Blog Post'),s('slug','Its part of an item\'s address'),time('created_at','When it was made'),time('updated_at','When it last changed')]},
   examples:[{args:{site:'580e63e98c9a982ac9b8b741'},finds:'The collections of one site, with the ids items asks for.'}]},
  items:{means:'The items of one CMS collection, as they stand in the editor: name, slug, whether a draft or archived, when made, last changed and last published, and the item\'s own fields as one JSON text.',
   params:{collection:{type:'string',means:'The collection, by its id (collections lists them).',example:'580e63fc8c9a982ac9b8b745',required:true},name:{type:'string',means:'Only items with exactly this name.',example:'Pan Galactic Gargle Blaster Recipe'},slug:{type:'string',means:'Only the item with exactly this slug.',example:'pan-galactic-gargle-blaster'},
    sort:{type:'string',means:'What to order by: the dates the latest first, name and slug from A (default lastUpdated).',values:['lastUpdated','createdOn','lastPublished','name','slug']},count:{type:'integer',means:'How many (default 1,000, up to 100,000). Each 100 are one request.'}},
   returns:{shape:'records',paging:'100 a request (limit), the next by offset, until pagination.total is reached',fields:[id('id','The item\'s id'),id('collection_id','The collection it is of'),s('name','Its name'),s('slug','Its part of its address'),{name:'draft',means:'Whether it is a draft (true or false)'},{name:'archived',means:'Whether it is archived (true or false)'},id('locale_id','The locale it is written in'),
    s('fields','Its own fields — the ones the collection defines — as one JSON text, name and slug among them'),time('created_at','When it was made'),time('updated_at','When it last changed'),time('last_published_at','When it was last published; none where never')]},
   examples:[{args:{collection:'580e63fc8c9a982ac9b8b745'},finds:'The 1,000 items changed latest in one collection.'},{args:{collection:'580e63fc8c9a982ac9b8b745',sort:'name',count:5000},finds:'Up to 5,000 items, by name.'}],
   pitfalls:['Each collection has its own fields, so they come as one JSON text: read a field out of it by its slug (text.json or the like).','These are the staged items: one never published, or changed since, is among them — last_published_at tells.','References to other items come as ids inside fields.']},
 },
 check:{operation:'sites',args:{},expect:{minRows:0,fields:['id','name']}},
};
