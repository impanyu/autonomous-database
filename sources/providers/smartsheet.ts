import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Smartsheet, studied 2026-12-23 from its API documentation (developers.smartsheet.com/api/smartsheet/):
// introduction (the addresses: api.smartsheet.com/2.0, api.smartsheet.eu/2.0, api.smartsheet.au/2.0 and
// api.smartsheetgov.com/2.0), guides/basics/authentication (an access token made in the product, sent as
// "Authorization: Bearer <token>"; each region has its own tokens), guides/basics/pagination (page from 1 and
// pageSize, 100 unless said; some lists page by lastKey instead), guides/advanced-topics/scalability-options (300
// requests a minute for a token; 429 with errorCode 4003) and the reference pages List sheets (GET /sheets:
// modifiedSince; {pageNumber, pageSize, totalPages, totalCount, data}) and Get sheet (GET /sheets/{sheetId}: page,
// pageSize, rowsModifiedSince; columns, rows and their cells, totalRowCount). There was no account to ask, so it was
// never asked live. A user's own Smartsheet. Not read: how many rows a page of a sheet may hold at most (the 100 it
// holds by default are asked for). Only GET requests are made.
export const smartsheet:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='SMARTSHEET_ACCESS_TOKEN',PAGE=100,HOSTS:Record<string,string>={us:'api.smartsheet.com',eu:'api.smartsheet.eu',au:'api.smartsheet.au',gov:'api.smartsheetgov.com'};
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const DATE=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/,ID=/^\d{1,20}$/;
const moment=(d:string)=>d.length===10?d+'T00:00:00Z':d;
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Smartsheet is asked with a user\'s own key: ask through a connection (connection.connect({source: "smartsheet", secret: "<access token>"}); for an account kept in Europe, Australia or Smartsheet Gov add settings: {region: "eu"}, "au" or "gov").');
 const region=String(c.settings?.region||'us').trim().toLowerCase(),host=HOSTS[region];
 if(!host)throw Error('The setting "region" of a Smartsheet connection is "eu", "au" or "gov", or is left out (Smartsheet.com).');
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json('https://'+host+'/2.0/'+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Smartsheet did not accept the token of this connection (HTTP 401): it is wrong, was revoked, or is of another region (each has its own tokens: settings {region: "eu"}). Its user connects again with a current access token (Account > Personal Settings > API Access).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403). '+e.message);
  if(e.status===404)throw Error('Smartsheet has no '+what+' that this token reaches (HTTP 404): check the sheet id (sheets lists them).');
  if(e.status===429)throw Error('Smartsheet is asked too fast (HTTP 429): a token is allowed 300 requests a minute. '+e.message);
  throw e;}
}
const out=(title:string,rows:Obj[],note?:string)=>({title,source:'Smartsheet API 2.0 (the connected account)',...(note?{note}:{}),rows});
return {id:'smartsheet',name:'Smartsheet',description:'A user\'s own Smartsheet, read-only: the sheets they can open, and the cells of one sheet — one row for each filled cell, with its row, its column and its value — asked with an access token of the user through a connection.',available:env=>!!env(KEY),tools:[
 tool('sheets','The sheets the user can open: name, their access to it, when made and last changed, and its address.',
  {modified_since:opt(str('Only sheets changed on or after this day or moment (UTC), "2026-11-01".',20,DATE)),count:opt(int('How many (default 1,000, up to 50,000). Each 100 are one request.',1,50000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];
   for(let page=1;page<=2000&&rows.length<want;page++){const p=new URLSearchParams({page:String(page),pageSize:String(PAGE)});if(a.modified_since)p.set('modifiedSince',moment(a.modified_since));
    const r=await ask(c,'sheets?'+p,'sheets');if(!Array.isArray(r?.data))throw Error('Smartsheet did not answer with a list of sheets.');
    rows.push(...r.data as Obj[]);if(!r.data.length||!(Number(r.totalPages)>page))break;}
   return out('Smartsheet sheets',rows.slice(0,want).map(v=>({id:String(v.id),name:txt(v.name),access_level:txt(v.accessLevel),created_at:txt(v.createdAt),modified_at:txt(v.modifiedAt),url:txt(v.permalink)})));}),
 tool('cells','The filled cells of one sheet, row by row from the top: the row\'s number, the column\'s title and type, the value and how the sheet shows it. One row here for each cell that holds something.',
  {sheet:str('The sheet, by its id (sheets lists them).',20,ID),modified_since:opt(str('Only rows changed since this day or moment (UTC).',20,DATE)),rows:opt(int('How many rows of the sheet to read, from the top (default 1,000, up to 100,000). Each 100 rows are one request.',1,100000))},
  async(a,c)=>{const want=a.rows||1000,cells:Obj[]=[];let read=0,name:string|null=null,total:number|null=null;
   for(let page=1;page<=2000&&read<want;page++){const p=new URLSearchParams({page:String(page),pageSize:String(PAGE)});if(a.modified_since)p.set('rowsModifiedSince',moment(a.modified_since));
    const r=await ask(c,'sheets/'+a.sheet+'?'+p,'sheet '+a.sheet),got:Obj[]=Array.isArray(r?.rows)?r.rows:[];if(!Array.isArray(r?.columns))throw Error('Smartsheet did not answer with sheet '+a.sheet+'.');
    name=txt(r.name);total=num(r.totalRowCount);const cols=new Map<string,Obj>((r.columns as Obj[]).map(x=>[String(x.id),x]));
    for(const row of got.slice(0,want-read))for(const cell of Array.isArray(row.cells)?row.cells as Obj[]:[]){if(cell?.value===undefined||cell.value===null||cell.value==='')continue;const col=cols.get(String(cell.columnId));
     cells.push({sheet_id:String(a.sheet),row_id:txt(row.id),row_number:num(row.rowNumber),parent_row_id:txt(row.parentId),column_id:txt(cell.columnId),column:txt(col?.title),column_type:txt(col?.type),column_index:num(col?.index),value:String(cell.value),number:num(cell.value),display_value:txt(cell.displayValue),
      row_created_at:txt(row.createdAt),row_modified_at:txt(row.modifiedAt)});}
    read+=got.length;if(got.length<PAGE||(total!==null&&read>=total))break;}
   return out('Smartsheet cells'+(name?': '+name:''),cells,total!==null&&!a.modified_since&&total>read?'The sheet has '+total+' rows; '+Math.min(read,want)+' were read (rows asks for more).':undefined);}),
]};
})();
