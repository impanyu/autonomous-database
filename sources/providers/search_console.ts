import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
import {door} from '../door';
import {createHash} from 'node:crypto';
// Google Search Console, studied 2026-12-21 from developers.google.com/webmaster-tools (no account: never asked live).
// A user's own sites, read with the token of a sign-in (OAuth 2, scope webmasters.readonly) sent as a Bearer token.
// GET https://www.googleapis.com/webmasters/v3/sites answers {siteEntry:[{siteUrl, permissionLevel}]}: a site is
// "https://example.com/" (a URL-prefix property) or "sc-domain:example.com" (a domain property). How it did in
// Google Search is a read sent as a POST to …/sites/<siteUrl, encoded>/searchAnalytics/query with a JSON body
// {startDate, endDate, dimensions, type, rowLimit (25,000 at most), startRow}, answered {rows:[{keys:[…], clicks,
// impressions, ctr, position}]}: keys are the dimensions' values in the order asked. The next page is startRow raised
// by rowLimit, until a page is not full. Days are Pacific Time; the last two or three are not there yet.
export const searchConsole:ProviderDef=(()=>{
const {str,int,oneOf,list,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SEARCH_CONSOLE_ACCESS_TOKEN',API='https://www.googleapis.com/webmasters/v3/sites',PAGE=25000;
type Obj=Record<string,any>;
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const DAY=/^\d{4}-\d{2}-\d{2}$/,DIMS=['date','query','page','country','device'];
const dayAgo=(n:number)=>new Date(Date.now()-n*86_400_000).toISOString().slice(0,10);
const auth=(c:ToolCtx):Record<string,string>=>{const key=c.env(KEY);
 if(!key)throw Error('Google Search Console is asked with a user\'s own account: ask through a connection (connection.begin({source: "search_console"}) gives the address where its user signs in).');
 return {Authorization:'Bearer '+key};};
const refused=(what:string)=>(e:unknown):never=>{
 if(e instanceof PublicHttpError&&e.status===401)throw Error('Google did not accept this connection (HTTP 401): access was withdrawn or ran out. Its user signs in again.');
 if(e instanceof PublicHttpError&&e.status===403)throw Error('This account may not read '+what+' (HTTP 403): it is not a verified user of it, the Search Console API is not enabled in the platform\'s Google Cloud project, or its quota is used up. '+e.message);
 if(e instanceof PublicHttpError&&e.status===429)throw Error('Google Search Console is asked too fast (HTTP 429): wait a quarter of an hour. '+e.message);
 throw e;};
async function sitesOf(c:ToolCtx):Promise<Obj[]>{
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 const r=await c.http.json(API,{headers:auth(c),noCache:true}).catch(refused('the list of its sites')) as Obj;
 return (r?.siteEntry||[]).map((x:Obj)=>({site:String(x.siteUrl||''),kind:String(x.siteUrl||'').startsWith('sc-domain:')?'domain':'url_prefix',permission:x.permissionLevel??null}));
}
// Which site: as Search Console writes it, a bare domain found among the account's sites, the connection's own, or the only one.
async function siteOf(c:ToolCtx,given:unknown):Promise<string>{
 const said=String(given||c.settings?.site||'').trim();
 if(/^sc-domain:[a-z0-9.-]+$/i.test(said)||/^https?:\/\/[^\s?#]+\/$/i.test(said))return said;
 const all=(await sitesOf(c)).filter(s=>s.permission!=='siteUnverifiedUser');
 if(said){const d=said.toLowerCase().replace(/^https?:\/\//,'').replace(/\/+$/,'');
  const hit=all.find(s=>s.site.toLowerCase()==='sc-domain:'+d)||all.find(s=>s.site.toLowerCase()==='https://'+d+'/')||all.find(s=>s.site.toLowerCase()==='http://'+d+'/')||all.find(s=>s.site.toLowerCase()==='https://www.'+d+'/');
  if(hit)return hit.site;
  throw Error('This Google account has no Search Console site "'+said+'". It has: '+(all.map(s=>s.site).slice(0,30).join(', ')||'none')+'.');}
 if(all.length===1)return all[0].site;
 if(!all.length)throw Error('This Google account has no verified site in Search Console.');
 throw Error('This Google account has '+all.length+' sites in Search Console: say which with {site: "…"}, or connect with settings {"site": "<domain>"}. '+all.slice(0,30).map(s=>s.site).join(', ')+'.');
}
return {id:'search_console',name:'Google Search Console',description:'A user\'s own sites in Google Search Console, read-only: the sites, and how each did in Google Search — clicks, impressions, click-through rate and position by day, query, page, country or device.',available:env=>!!env(KEY),tools:[
 tool('sites','The sites (properties) of the account in Search Console, and what the account may do with each.',{},
  async(_a,c)=>({title:'Search Console sites',source:'Google Search Console API v3 (the connected account)',rows:await sitesOf(c)})),
 tool('performance','How a site did in Google Search: clicks, impressions, click-through rate and average position, a row for each combination of the dimensions asked (by default a day and a query).',
  {site:opt(str('The site: as Search Console writes it ("sc-domain:example.com", "https://example.com/") or its bare domain. Default: the connection\'s own, or the only one the account has.',300)),
   by:opt(list('What a row is of, one or more of date, query, page, country, device (default date, query).',5,20)),
   type:opt(oneOf(['web','image','video','news','discover','googleNews'],'Where in Google the results were shown (default web).')),
   from:opt(str('First day, "2026-11-01", Pacific Time (default: 28 days before to).',10,DAY)),to:opt(str('Last day, included (default: three days ago, the last day whose numbers are settled).',10,DAY)),
   count:opt(int('How many rows, the most clicked first — by day, the days in order (default 1000, up to 50,000).',1,50000))},
  async(a,c)=>{const headers=auth(c);const d=door();if(!d)throw Error('Google Search Console is asked through the platform.');
   const by:string[]=[...new Set<string>(a.by||['date','query'])];for(const x of by)if(!DIMS.includes(x))throw Error('by is one or more of '+DIMS.join(', ')+'; "'+x+'" is not.');
   const to=a.to||dayAgo(3),from=a.from||new Date(Date.parse(to+'T00:00:00Z')-27*86_400_000).toISOString().slice(0,10);if(from>to)throw Error('from is not after to.');
   const site=await siteOf(c,a.site),want=a.count||1000,type=a.type||'web',rows:Obj[]=[];
   for(;;){const size=Math.min(PAGE,want-rows.length);
    const r=await d.post(API+'/'+encodeURIComponent(site)+'/searchAnalytics/query',{startDate:from,endDate:to,dimensions:by,type,rowLimit:size,startRow:rows.length},{headers:{...headers,'content-type':'application/json'}}).catch(refused('the site '+site)) as Obj;
    const got:Obj[]=r?.rows||[];
    for(const x of got){const k:Obj={};by.forEach((n,i)=>{k[n]=x.keys?.[i]??null;});
     const name=[site,type,from===to||k.date?'':from+'..'+to,...by.map(n=>String(k[n]??''))].filter(Boolean).join('|');
     rows.push({id:name.length<=100?name:site.replace(/^sc-domain:|^https?:\/\//,'').replace(/\/$/,'').slice(0,60)+'|'+(k.date||from)+'|'+createHash('sha1').update(name).digest('hex').slice(0,20),site,date:k.date??null,query:k.query??null,page:k.page??null,country:k.country?String(k.country).toUpperCase():null,device:k.device??null,
      clicks:num(x.clicks),impressions:num(x.impressions),ctr:num(x.ctr),position:num(x.position)});}
    if(got.length<size||rows.length>=want)break;}
   return {title:'Search Console performance by '+by.join(', '),source:'Google Search Console API v3 (the connected account): '+site+', '+from+' to '+to,rows:rows.slice(0,want)};}),
]};
})();
