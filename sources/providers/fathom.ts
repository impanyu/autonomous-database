import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Fathom Analytics, studied 2026-12-25 from its API pages (usefathom.com/api — the base https://api.usefathom.com/v1 —
// api/v1/sites (Authorization: Bearer; List sites: limit 1 to 100, starting_after, has_more, sorted by created_at),
// api/v1/reports (Aggregation: entity, entity_id, aggregates, field_grouping, sort_by, date_from, date_to, limit up
// to 1,000, "All numeric values are returned as strings"; Current visitors: site_id, detailed) and api/v1/rate-limits
// (per account: 600 requests an hour and 5 at once on the included tier; 429 with Retry-After)). There was no
// account to ask, so it was never asked live. An account's own sites. Not written in the pages read: the name of
// the key that holds the date when an aggregation is grouped by hour, day, month or year — so no grouping by date is
// offered here; the units of avg_duration and bounce_rate (given as they come); the time zone of a site's created_at
// (given as it comes); the status codes of refusals other than 429. Only GET requests are made.
export const fathom:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='FATHOM_API_TOKEN',BASE='https://api.usefathom.com/v1/',PAGE=100;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
// "All numeric values are returned as strings"
const num=(v:unknown):number|null=>{if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string'||!v.trim())return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const SITE=/^[A-Za-z0-9]{1,40}$/,DATE=/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/;
const BY=['hostname','pathname','entry_page','exit_page','referrer_hostname','referrer_source','browser','country_code','city','region','device_type','operating_system','utm_campaign','utm_medium','utm_source'] as const;
const moment=(d:string,end:boolean):string=>d.length===10?d+(end?' 23:59:59':' 00:00:00'):d;
async function ask(c:ToolCtx,path:string,what:string):Promise<any>{
 const key=c.env(KEY);
 if(!key)throw Error('Fathom is asked with an account\'s own key: ask through a connection (connection.connect({source: "fathom", secret: "<API token>"})).');
 // noCache: the answer is this account's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true});}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Fathom did not accept the token of this connection (HTTP 401): it is wrong or was deleted. Its user connects again with a current API token.');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===404)throw Error('Fathom has no '+what+' (HTTP 404): the site id is not one of this account (sites lists them).');
  if(e.status===400)throw Error('Fathom did not take the question about '+what+' (HTTP 400): a date not written "2026-12-01 00:00:00", or more than 1,000 rows asked for. '+e.message);
  if(e.status===429)throw Error('Fathom is asked too fast (HTTP 429): 600 requests an hour and five at once for an account on the included tier; its answer says how long to wait (Retry-After). '+e.message);
  throw e;}
}
const out=(title:string,rows:Obj[])=>({title,source:'Fathom Analytics API (the connected account)',rows});
const SITEARG=str('The site, by its id (sites lists them): "CDBUGS".',40,SITE);
return {id:'fathom',name:'Fathom Analytics',description:'An account\'s own Fathom Analytics, read-only: its sites, a site\'s pageviews, visits, time on page and bounce rate — in all or by page, referrer, country, browser or campaign, over a span of days — and the pages being looked at right now, asked with an API token through a connection.',available:env=>!!env(KEY),tools:[
 tool('sites','The sites of the account, the oldest first: id, name, whether its dashboard is shared, and when it was added.',{},
  async(_a,c)=>{const rows:Obj[]=[];let after='';
   for(let i=0;i<1000;i++){const p=new URLSearchParams({limit:String(PAGE)});if(after)p.set('starting_after',after);
    const r=await ask(c,'sites?'+p,'sites');if(!Array.isArray(r?.data))throw Error('Fathom did not answer with a list of sites.');
    rows.push(...r.data as Obj[]);const last=txt(r.data[r.data.length-1]?.id);if(r.has_more!==true||!last||last===after)break;after=last;}
   return out('Fathom sites',rows.map(v=>({id:String(v.id),name:txt(v.name),sharing:txt(v.sharing),time_zone:txt(v.timezone),created_at:txt(v.created_at)})));}),
 tool('pageviews','The traffic of one site over a span: pageviews, visits, unique visitors, average time and bounce rate — as one total, or one row for each page, referrer, country, browser, device or campaign, the most viewed first.',
  {site:SITEARG,by:opt(oneOf(BY,'One row for each value of this; left out, one row for the whole span.')),since:opt(str('From this day or moment, in the site\'s own time zone: "2026-12-01" or "2026-12-01 00:00:00". Left out: from the site\'s first data.',19,DATE)),until:opt(str('To the end of this day, or to this moment. Left out: to now.',19,DATE)),count:opt(int('How many rows when grouped (default 500, up to 1,000 — Fathom gives no more for one question).',1,1000))},
  async(a,c)=>{const p=new URLSearchParams({entity:'pageview',entity_id:a.site,aggregates:'pageviews,visits,uniques,avg_duration,bounce_rate'});
   if(a.by){p.set('field_grouping',a.by);p.set('sort_by','pageviews:desc');p.set('limit',String(a.count||500));}
   if(a.since)p.set('date_from',moment(a.since,false));if(a.until)p.set('date_to',moment(a.until,true));
   const r=await ask(c,'aggregations?'+p,'pageviews of site '+a.site);if(!Array.isArray(r))throw Error('Fathom did not answer with a list of pageviews.');
   return out('Fathom pageviews of '+a.site+(a.by?' by '+a.by:''),(r as Obj[]).map(v=>({site_id:String(a.site),grouped_by:a.by||null,value:a.by?txt(v[a.by]):null,pageviews:num(v.pageviews),visits:num(v.visits),uniques:num(v.uniques),avg_duration:num(v.avg_duration),bounce_rate:num(v.bounce_rate)})));}),
 tool('current_visitors','The pages of one site being looked at right now, the busiest first (150 at most): host, path, and how many people are on each, with the site\'s total beside.',{site:SITEARG},
  async(a,c)=>{const r=await ask(c,'current_visitors?'+new URLSearchParams({site_id:a.site,detailed:'true'}),'current visitors of site '+a.site);if(!r||typeof r!=='object'||!Array.isArray(r.content))throw Error('Fathom did not answer with a list of current visitors.');
   return out('Fathom current visitors of '+a.site,(r.content as Obj[]).map(v=>({site_id:String(a.site),hostname:txt(v.hostname),pathname:txt(v.pathname),visitors:num(v.total),site_total:num(r.total)})));}),
]};
})();
