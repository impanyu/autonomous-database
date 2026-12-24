import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Miro (whiteboards), studied 2026-12-23 from its developer documentation (developers.miro.com, read as the pages'
// markdown with their OpenAPI definitions): docs/rest-api-build-your-first-hello-world-app (an app made under
// Settings > Your apps, installed on a team, shows an access token; without "Expire user authorization token" the
// token does not expire until the app is uninstalled), reference/scopes (boards:read), reference/rate-limiting
// (100,000 credits a minute for a user and app; Get boards and Get all board members cost 50, Get items 100; 429),
// and the reference pages Get boards (limit up to 50, offset; total, size), Get all board members and Get items on
// board (limit 10 to 50, cursor). There was no account to ask, so it was never asked live. A team's own Miro, asked
// at https://api.miro.com/v2 with the token as Bearer. The reference pages give schemas and no whole example answer.
// Not written there: which characters a board's id may hold (its examples: letters, digits, "_" and a closing "=";
// "-" is taken too), and whether times end in Z as described or come as "2022-03-30 17:26:50+00:00" as in one
// example — they are given as they come. Only GET requests are made.
export const miro:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='MIRO_ACCESS_TOKEN',BASE='https://api.miro.com/v2/',PAGE=50;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;
const BOARD=/^[A-Za-z0-9_-]{1,64}={0,2}$/,NUM=/^\d{1,30}$/;
const TYPES=['text','shape','sticky_note','image','document','card','app_card','preview','frame','embed','doc_format','data_table_format'];
async function ask(c:ToolCtx,path:string,what:string):Promise<Obj>{
 const key=c.env(KEY);
 if(!key)throw Error('Miro is asked with a team\'s own key: ask through a connection (connection.connect({source: "miro", secret: "<access token>"})).');
 // noCache: the answer is this team's alone and is not to be remembered for the next one who asks the same address
 try{return await c.http.json(BASE+path,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},noCache:true}) as Obj;}
 catch(e){
  if(!(e instanceof PublicHttpError))throw e;
  if(e.status===401)throw Error('Miro did not accept the token of this connection (HTTP 401): it is wrong, has expired (a token made to expire lasts an hour), or the app was uninstalled. Its user connects again with the token of an app installed on the team (Settings > Your apps).');
  if(e.status===403)throw Error('The token of this connection may not read '+what+' (HTTP 403): its app needs the scope boards:read. '+e.message);
  if(e.status===404)throw Error('Miro has no '+what+' (HTTP 404): the board\'s id is wrong, or the token\'s user may not see the board.');
  if(e.status===429)throw Error('Miro is asked too fast (HTTP 429): its answer says when the count starts again (X-RateLimit-Reset). '+e.message);
  throw e;}
}
// limit and offset, until total is reached or a page is not full
async function byOffset(c:ToolCtx,path:string,q:[string,string][],want:number,what:string):Promise<Obj[]>{
 const rows:Obj[]=[];
 for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams(q);p.set('limit',String(PAGE));p.set('offset',String(rows.length));
  const r=await ask(c,path+'?'+p,what);if(!Array.isArray(r?.data))throw Error('Miro did not answer with a list of '+what+'.');
  rows.push(...r.data as Obj[]);const total=num(r.total);if(r.data.length<PAGE||(total!==null&&rows.length>=total))break;}
 return rows.slice(0,want);
}
const out=(title:string,rows:Obj[])=>({title,source:'Miro REST API v2 (the connected team)',rows});
const BOARD_ID=str('The board, by its id (boards lists them; it is the part after /board/ in the board\'s address): "uXjVOD6LSME=".',70,BOARD);
return {id:'miro',name:'Miro',description:'A team\'s own Miro, read-only: its boards — name, description, owner, who made and last changed it and when, how it is shared — the members of a board with their roles, and the items on a board (sticky notes, cards, shapes, text, frames …) with their text and place, asked with an access token through a connection.',available:env=>!!env(KEY),tools:[
 tool('boards','Boards the token\'s user may see: name, description, the team and project it is in, the owner, who made and last changed it and when, how it is shared, and its address.',
  {team:opt(str('Only boards of this team, by its id.',30,NUM)),search:opt(str('Only boards whose name or description holds this text (ignored when a team is named).',500)),sort:opt(oneOf(['default','last_modified','last_opened','last_created','alphabetically'],'The order — taken only together with a team.')),count:opt(int('How many (default 500, up to 10,000). Each 50 are one request.',1,10000))},
  async(a,c)=>{const q:[string,string][]=[];if(a.team)q.push(['team_id',a.team]);if(a.search)q.push(['query',a.search]);if(a.sort)q.push(['sort',a.sort]);
   return out('Miro boards',(await byOffset(c,'boards',q,a.count||500,'boards')).map(v=>({id:String(v.id),name:txt(v.name),description:txt(v.description),team_id:txt(v.team?.id),team:txt(v.team?.name),project_id:txt(v.project?.id),owner:txt(v.owner?.name),owner_id:txt(v.owner?.id),created_by:txt(v.createdBy?.name),modified_by:txt(v.modifiedBy?.name),
    created_at:txt(v.createdAt),modified_at:txt(v.modifiedAt),last_opened_at:txt(v.lastOpenedAt),sharing_access:txt(v.policy?.sharingPolicy?.access),team_access:txt(v.policy?.sharingPolicy?.teamAccess),url:txt(v.viewLink)})));}),
 tool('members','The members of one board: name and role (viewer, commenter, editor, coowner or owner).',{board:BOARD_ID},
  async(a,c)=>out('Miro members of board '+a.board,(await byOffset(c,'boards/'+encodeURIComponent(a.board)+'/members',[],100000,'members of board '+a.board)).map(v=>({board_id:String(a.board),id:String(v.id),name:txt(v.name),role:txt(v.role)})))),
 tool('items','The items on one board: its kind (sticky note, card, shape, text, frame, image …), its text and title, where it is and how large, the item it sits in, and who made and last changed it and when.',
  {board:BOARD_ID,type:opt(oneOf(TYPES,'Only items of this kind.')),count:opt(int('How many (default 1,000, up to 50,000). Each 50 are one request.',1,50000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[],what='items of board '+a.board;let cursor='';
   for(let i=0;i<5000&&rows.length<want;i++){const p=new URLSearchParams({limit:String(PAGE)});if(a.type)p.set('type',a.type);if(cursor)p.set('cursor',cursor);
    const r=await ask(c,'boards/'+encodeURIComponent(a.board)+'/items?'+p,what);if(!Array.isArray(r?.data))throw Error('Miro did not answer with a list of items.');
    rows.push(...r.data as Obj[]);const next=txt(r.cursor);if(!next||next===cursor||!r.data.length)break;cursor=next;}
   return out('Miro items of board '+a.board,rows.slice(0,want).map(v=>{const d:Obj=v.data&&typeof v.data==='object'?v.data:{};
    return {board_id:String(a.board),id:String(v.id),type:txt(v.type),content:txt(d.content),title:txt(d.title),description:txt(d.description),shape:txt(d.shape),x:num(v.position?.x),y:num(v.position?.y),width:num(v.geometry?.width),height:num(v.geometry?.height),parent_id:txt(v.parent?.id),created_by:txt(v.createdBy?.id),modified_by:txt(v.modifiedBy?.id),created_at:txt(v.createdAt),modified_at:txt(v.modifiedAt)};}));}),
]};
})();
