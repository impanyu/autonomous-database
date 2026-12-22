import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// monday.com, studied 2026-12-22 from the documentation only (developer.monday.com/api-reference: authentication,
// introduction to GraphQL, API versioning, rate limits, errors; boards, items_page, next_items_page, items, column
// values, the status, people and date columns; groups, users, columns, workspaces): there was no account to ask, so it
// was never asked live. A user's own account, asked with one POST to https://api.monday.com/v2 whose body is
// {"query": "…"}, a personal token of theirs in the header Authorization as it is — without "Bearer" — and the header
// API-Version, which every request must carry: 2026-10, the current one when studied. Items are read a board at a
// time: boards(ids){items_page(limit){cursor items}}, then next_items_page(cursor) while a cursor comes back (a cursor
// lasts 60 minutes). A board's columns are its user's own: of each item come the first status, people and date
// column, and every column as words. Only active items are given. An answer may be HTTP 200 and still carry errors.
export const monday:ProviderDef=(()=>{
const {str,int,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='MONDAY_API_TOKEN',URL_='https://api.monday.com/v2',VERSION='2026-10',PAGE=100,BOARDS=25;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
const ID=/^[0-9]{1,30}$/;
// A status is the team's own word: these, at its start, are taken as not begun.
const WAITING=/^(to[ -]?do|todo|not started|backlog|new|open|pending|waiting|planned|upcoming|stuck|on hold|待办|未开始|待处理|计划中)/i;
async function ask(c:ToolCtx,query:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('monday.com is asked with a user\'s own key: ask through a connection (connection.connect({source: "monday", secret: "<personal API token>"})).');
 const door=(await import('../door')).door();
 if(!door)throw Error('monday.com answers only questions sent as a body: its code runs through a platform\'s door.');
 const r=await door.post(URL_,{query},{headers:{Authorization:key,'API-Version':VERSION,'content-type':'application/json'}}).catch((e:unknown)=>{
  if(e instanceof PublicHttpError&&e.status===401)throw Error('monday.com did not accept the token of this connection (HTTP 401): it is wrong or was regenerated, or the account lets only some addresses in. Its user connects again with a current token (profile picture > Developers > My access tokens).');
  if(e instanceof PublicHttpError&&e.status===403)throw Error('The token\'s user may not see what was asked (HTTP 403). '+e.message);
  if(e instanceof PublicHttpError&&e.status===429)throw Error('monday.com is asked too much for now (HTTP 429): a minute\'s or a day\'s allowance is used up (200 calls a day on a free account, 1,000 on Basic and Standard, 10,000 on Pro). '+e.message);
  if(e instanceof PublicHttpError&&e.status===400)throw Error('monday.com did not take the question (HTTP 400): the API version '+VERSION+' may have been retired, or the question is not as its schema has it now. '+e.message);
  throw e;}) as Obj;
 const errs:Obj[]=Array.isArray(r?.errors)?r.errors:[];
 if(errs.length){const code=String(errs[0]?.extensions?.code||'');
  if(/COMPLEXITY|RATE_LIMIT|DAILY_LIMIT|Concurrency/i.test(code))throw Error('monday.com is asked too much for now ('+code+')'+(errs[0]?.extensions?.retry_in_seconds?': it says to wait '+errs[0].extensions.retry_in_seconds+' seconds':'')+'.');
  if(/Unauthorized|ACCESS_DENIED/i.test(code))throw Error('The token\'s user may not see what was asked ('+code+').');
  if(/API_VERSION/i.test(code))throw Error('monday.com no longer takes the API version '+VERSION+' ('+code+').');
  throw Error('monday.com answered with an error: '+String(errs[0]?.message||code||'unknown').slice(0,300));}
 return (r?.data||{}) as Obj;
}
const BOARD='id name state board_kind description items_count updated_at url type workspace { id name }';
const ITEM='id name state created_at updated_at url group { title } creator { name } parent_item { id } column_values { id type text column { title } ... on StatusValue { label is_done } ... on DateValue { date } }';
const boardsOf=async(c:ToolCtx,want:number):Promise<Obj[]>=>{const rows:Obj[]=[];
 for(let page=1;rows.length<want;page++){const lim=Math.min(PAGE,want-rows.length),d=await ask(c,'query { boards(limit: '+lim+', page: '+page+', order_by: used_at) { '+BOARD+' } }');const got:Obj[]=Array.isArray(d?.boards)?d.boards:[];rows.push(...got);if(got.length<lim)break;}
 return rows.filter(b=>!b.type||b.type==='board');};
return {id:'monday',name:'monday.com',description:'A user\'s own monday.com, read-only: its boards and the items on them — what each is, its group, its status, who has it, when it is due, and every column as words — asked with that user\'s personal token through a connection.',available:env=>!!env(KEY),tools:[
 tool('boards','The boards the token reaches, last used first: each one\'s name, workspace, kind and how many items it holds.',
  {count:opt(int('How many (default 100, up to 2,000). Each 100 is one request.',1,2000))},
  async(a,c)=>({title:'monday.com boards',source:'monday.com API (the connected account)',rows:(await boardsOf(c,a.count||100)).map(b=>({id:String(b.id),name:txt(b.name),workspace:txt(b.workspace?.name)||'Main workspace',kind:txt(b.board_kind),state:txt(b.state),description:txt(b.description),items:num(b.items_count),updated_at:txt(b.updated_at),url:txt(b.url)}))})),
 tool('items','The items of a board — tasks, deals, requests, whatever the board holds: what each is, its group, its status and whether that counts as done, who has it, when it is due, and every column as words. Of one board (board, or the one the connection names), else of the 25 boards used last.',
  {board:opt(str('The id of one board (boards lists them).',30,ID)),count:opt(int('How many (default 500, up to 50,000). Each 100 is one request.',1,50000))},
  async(a,c)=>{const want=a.count||500,one=a.board||txt(c.settings?.board);
   if(one&&!ID.test(one))throw Error('The board of this connection is its id, digits alone; "'+one+'" is not one (the operation boards lists them).');
   const of:Obj[]=one?[{id:one,name:null}]:(await boardsOf(c,BOARDS)).filter(b=>b.items_count!==0);const rows:Obj[]=[];
   for(const b of of){if(rows.length>=want)break;
    const first=await ask(c,'query { boards(ids: ['+b.id+']) { id name items_page(limit: '+Math.min(PAGE,want-rows.length)+') { cursor items { '+ITEM+' } } } }'),bd:Obj=(Array.isArray(first?.boards)?first.boards:[])[0];
    if(!bd){if(one)throw Error('monday.com has no board '+one+' that this token reaches.');continue;}
    let pg:Obj=bd.items_page||{};
    for(;;){for(const i of (Array.isArray(pg.items)?pg.items:[]) as Obj[])rows.push({...i,_board:txt(bd.name)||txt(b.name),_board_id:String(bd.id)});
     if(!pg.cursor||rows.length>=want)break;
     pg=(await ask(c,'query { next_items_page(cursor: '+JSON.stringify(String(pg.cursor))+', limit: '+Math.min(PAGE,want-rows.length)+') { cursor items { '+ITEM+' } } }'))?.next_items_page||{};}}
   return {title:'monday.com items',source:'monday.com API (the connected account)',...(one?{}:{note:'Of the '+of.length+' boards used last; name one with board for another.'}),rows:rows.slice(0,want).map(i=>{const cv:Obj[]=Array.isArray(i.column_values)?i.column_values:[],firstOf=(t:string)=>cv.find(x=>x?.type===t&&txt(x.text)!==null)||cv.find(x=>x?.type===t);
    const st=firstOf('status'),who=firstOf('people'),due=firstOf('date'),label=txt(st?.label)||txt(st?.text),done=st?.is_done===true;
    return {id:String(i.id),name:txt(i.name),board:i._board,board_id:i._board_id,group:txt(i.group?.title),status:label,done,status_category:done?'Done':!label||WAITING.test(label)?'To Do':'In Progress',assignee:txt(who?.text),due:txt(due?.date)||null,creator:txt(i.creator?.name),parent:txt(i.parent_item?.id),
     columns:cv.filter(x=>txt(x?.text)!==null).map(x=>String(x.column?.title||x.id)+': '+String(x.text)).join('\n')||null,created_at:txt(i.created_at),updated_at:txt(i.updated_at),url:txt(i.url)};})};}),
]};
})();
