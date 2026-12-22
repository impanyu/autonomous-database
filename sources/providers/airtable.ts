import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Airtable, studied 2026-12-21 from airtable.com/developers/web/api (no account: never asked live). A user's own
// bases, asked with a personal access token of theirs sent as a Bearer token. The bases the token reaches are
// GET /v0/meta/bases (1,000 a page), the tables of one GET /v0/meta/bases/<base>/tables, and the records of a table
// GET /v0/<base>/<table id or name>?pageSize=100, answered {records:[{id, createdTime, fields:{…}}], offset}; the
// next page is offset=<offset> while the answer carries one. A record's fields are under the names of the table's
// columns, and an empty cell is left out altogether. Five requests a second per base at most, and a refusal
// (HTTP 429) lasts thirty seconds.
export const airtable:ProviderDef=(()=>{
const {str,int,list,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='AIRTABLE_ACCESS_TOKEN',BASE='https://api.airtable.com/v0/';
type Obj=Record<string,any>;
async function ask(c:ToolCtx,path:string,p:URLSearchParams,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Airtable is asked with a user\'s own key: ask through a connection (connection.connect({source: "airtable", secret: "<personal access token>"})).');
 const q=p.toString();
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 return await c.http.json(BASE+path+(q?'?'+q:''),{headers:{Authorization:'Bearer '+key},noCache:true}).catch((e:unknown)=>{
  if(e instanceof PublicHttpError&&e.status===401)throw Error('Airtable did not accept the token of this connection (HTTP 401): it is wrong or was revoked. Its user connects again with a current token.');
  if(e instanceof PublicHttpError&&e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): it needs the scopes data.records:read and schema.bases:read, and access to that base. '+e.message);
  if(e instanceof PublicHttpError&&e.status===404)throw Error('Airtable has no '+what+' that this token reaches (HTTP 404): check the base and the table, and that the token was given access to the base.');
  throw e;}) as Obj;
}
// A cell as one plain value: text, a number or a flag as they are; a list joined by commas; an attachment as its
// address, a collaborator as their name, a barcode as its text, a generated text as its value.
const one=(v:unknown):unknown=>{
 if(v===null||v===undefined)return null;if(typeof v!=='object')return v;const o=v as Obj;
 for(const k of ['url','name','email','text','value','label','error','specialValue'])if(o[k]!==undefined&&o[k]!==null&&typeof o[k]!=='object')return o[k];
 return JSON.stringify(o);};
const plain=(v:unknown):unknown=>{
 if(!Array.isArray(v))return one(v);
 const parts=v.map(one).filter(x=>x!==null&&x!=='');return parts.length?parts.join(', '):null;};
const baseId=str('The base, by its id (app…): bases lists them.',40,/^app[A-Za-z0-9]{6,30}$/);
const out=(title:string,rows:Obj[])=>({title,source:'Airtable Web API (the connected account)',rows});
return {id:'airtable',name:'Airtable',description:'A user\'s own Airtable bases, read-only: the bases, the tables of a base and the records of a table as plain rows, asked with that user\'s personal access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('bases','The bases the token reaches.',{count:opt(int('How many (default 1,000, up to 10,000).',1,10000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];let offset='';
   while(rows.length<want){const p=new URLSearchParams();if(offset)p.set('offset',offset);
    const r=await ask(c,'meta/bases',p,'the list of bases');const got:Obj[]=r?.bases||[];rows.push(...got);
    if(!r?.offset||!got.length)break;offset=String(r.offset);}
   return out('Airtable bases',rows.slice(0,want).map(b=>({id:b.id,name:b.name??null,permission:b.permissionLevel??null})));}),
 tool('tables','The tables of one base: their columns and views.',{base:baseId},
  async(a,c)=>{const r=await ask(c,'meta/bases/'+a.base+'/tables',new URLSearchParams(),'the base '+a.base);
   return out('Airtable tables of '+a.base,((r?.tables||[]) as Obj[]).map(t=>{const fields:Obj[]=t.fields||[];
    return {id:t.id,name:t.name??null,description:t.description||null,primary_field:fields.find(f=>f.id===t.primaryFieldId)?.name||null,fields:fields.length,
     columns:fields.map(f=>String(f.name)+' ('+String(f.type)+')').join(', ')||null,views:((t.views||[]) as Obj[]).map(v=>String(v.name)).join(', ')||null};}));}),
 tool('records','The records of one table as rows: one column per column of the table.',
  {base:baseId,table:str('The table, by its id (tbl…) or its name.',200),view:opt(str('Only the records of this view, in its order: its id (viw…) or name.',200)),fields:opt(list('Only these columns, by name.',100,200)),
   formula:opt(str('Only the records for which this Airtable formula is true, e.g. "{Status} = \'Done\'".',2000)),count:opt(int('How many (default 100, up to 50,000).',1,50000))},
  async(a,c)=>{const want=a.count||100,rows:Obj[]=[];let offset='';
   while(rows.length<want){
    const p=new URLSearchParams({pageSize:String(Math.min(100,want-rows.length))});
    if(a.view)p.set('view',a.view);if(a.formula)p.set('filterByFormula',a.formula);for(const f of a.fields||[])p.append('fields[]',f);if(offset)p.set('offset',offset);
    const r=await ask(c,a.base+'/'+encodeURIComponent(a.table),p,'the table "'+a.table+'" of the base '+a.base);
    const got:Obj[]=r?.records||[];rows.push(...got);
    if(!r?.offset||!got.length)break;offset=String(r.offset);}
   // a cell left empty is not sent at all: every row is given every column seen, so that the rows are alike
   const taken=rows.slice(0,want),names=[...new Set(taken.flatMap(r=>Object.keys(r.fields||{})))];
   return out('Airtable records of '+a.table,taken.map(r=>({record_id:r.id,created_time:r.createdTime??null,...Object.fromEntries(names.map(n=>[n,plain(r.fields?.[n])]))})));}),
]};
})();
