import type {ProviderDef,ToolDef,Arg,ToolCtx} from '../base';
import {A} from '../base';
import {PublicHttpError} from '../http';
// Trello, studied 2026-12-22 from the documentation only (developer.atlassian.com/cloud/trello: API introduction,
// authorization, rate limits, nested resources, object definitions, the Boards reference): there was no account to
// ask, so it was never asked live. A user's own boards, asked at https://api.trello.com/1/ with their API key and
// token in the header Authorization: OAuth oauth_consumer_key="<key>", oauth_token="<token>" — never in the address.
// The boards of the token's user are GET members/me/boards, the lists of one GET boards/<id>/lists, its cards GET
// boards/<id>/cards/<filter> (open, closed, all …), a bare list of 1,000 at most (limit); the cards made before one
// are asked with before=<its id>. A card names its list and members by id: the lists are read once, and the members
// asked for with the cards (members=true). A card has no field for when it was made: its id begins with that moment
// (the documentation says it can be derived from the id, a standard Mongo id).
export const trello:ProviderDef=(()=>{
const {str,int,oneOf,opt}=A;
const tool=(name:string,description:string,args:Record<string,Arg>,run:ToolDef['run']):ToolDef=>({name,description,args,run});
const KEY='TRELLO_KEY_AND_TOKEN',BASE='https://api.trello.com/1/',PAGE=1000;
type Obj=Record<string,any>;
const txt=(v:unknown):string|null=>v===null||v===undefined||v===''?null:String(v);
const ID=/^[0-9a-fA-F]{24}$|^[A-Za-z0-9]{8}$/;
const made=(id:unknown):string|null=>{const s=String(id||'');if(!/^[0-9a-f]{24}$/i.test(s))return null;const t=parseInt(s.slice(0,8),16)*1000;return t>0&&t<4102444800000?new Date(t).toISOString():null;};
function headersOf(c:ToolCtx):Record<string,string>{
 const secret=c.env(KEY);
 if(!secret)throw Error('Trello is asked with a user\'s own key: ask through a connection (connection.connect({source: "trello", secret: "<API key>:<token>"})).');
 const cut=secret.indexOf(':'),key=cut>0?secret.slice(0,cut).trim():'',token=cut>0?secret.slice(cut+1).trim():'';
 if(!/^[A-Za-z0-9]{16,80}$/.test(key)||!/^[A-Za-z0-9]{16,200}$/.test(token))throw Error('The secret of this connection is not "<API key>:<token>" — the key of a Trello Power-Up, a colon, and a token its user allowed for it. Its user connects again.');
 return {Authorization:'OAuth oauth_consumer_key="'+key+'", oauth_token="'+token+'"'};
}
async function ask(c:ToolCtx,path:string,q:Record<string,string>,what:string):Promise<Obj[]>{
 const headers=headersOf(c);
 // noCache: the answer is this user's alone and is not to be remembered for the next one who asks the same address
 const r=await c.http.json(BASE+path+'?'+new URLSearchParams(q),{headers,noCache:true}).catch((e:unknown)=>{
  if(e instanceof PublicHttpError&&e.status===401)throw Error('Trello did not accept the key and token of this connection (HTTP 401): the token was revoked or has run out, or may not see '+what+'. Its user connects again with a current token.');
  if(e instanceof PublicHttpError&&e.status===404)throw Error('Trello has no '+what+' that this token reaches (HTTP 404): check its id.');
  if(e instanceof PublicHttpError&&e.status===429)throw Error('Trello is asked too fast (HTTP 429): 100 requests in 10 seconds for a token. '+e.message);
  throw e;}) as unknown;
 return Array.isArray(r)?r as Obj[]:[];
}
const boardsOf=(c:ToolCtx,filter:string)=>ask(c,'members/me/boards',{filter,fields:'name,desc,closed,url,shortUrl,idOrganization,dateLastActivity,starred'},'the list of boards');
const out=(title:string,rows:Obj[])=>({title,source:'Trello REST API (the connected account)',rows});
return {id:'trello',name:'Trello',description:'A user\'s own Trello boards, read-only: the boards, and the cards of each with the list they are in, their members, labels and due day, asked with that user\'s API key and token through a connection.',available:env=>!!env(KEY),tools:[
 tool('boards','The boards of the account: name, whether it is closed, when it was last used.',{state:opt(oneOf(['open','closed','all'],'Open boards (the default), closed ones, or both.'))},
  async(a,c)=>out('Trello boards',(await boardsOf(c,a.state||'open')).map(b=>({id:String(b.id),name:txt(b.name),description:txt(b.desc),closed:b.closed??null,starred:b.starred??null,workspace_id:txt(b.idOrganization),last_activity_at:txt(b.dateLastActivity),created_at:made(b.id),url:txt(b.shortUrl||b.url)})))),
 tool('cards','Cards, board by board: what each is, the list it is in, who is on it, its labels, when it is due and whether that is done.',
  {board:opt(str('Only the cards of this board, by its id (boards lists them). Default: every open board.',24,ID)),state:opt(oneOf(['open','closed','all'],'Cards not archived (the default), archived ones, or both.')),count:opt(int('How many (default 1,000, up to 50,000).',1,50000))},
  async(a,c)=>{const want=a.count||1000,rows:Obj[]=[];
   const boards:Obj[]=a.board?[{id:a.board,name:null}]:await boardsOf(c,'open');
   for(const b of boards){if(rows.length>=want)break;
    const lists=new Map((await ask(c,'boards/'+b.id+'/lists',{filter:'all',fields:'name,closed'},'the board '+b.id)).map(l=>[String(l.id),l]));
    const seen=new Set<string>();let before='';
    while(rows.length<want){
     const got=await ask(c,'boards/'+b.id+'/cards/'+(a.state||'open'),{fields:'name,desc,closed,idList,idMembers,labels,due,dueComplete,start,dateLastActivity,shortUrl,idShort',members:'true',member_fields:'fullName,username',limit:String(PAGE),...(before?{before}:{})},'the board '+b.id);
     const fresh=got.filter(x=>!seen.has(String(x.id)));
     for(const x of fresh){seen.add(String(x.id));const l=lists.get(String(x.idList)),ms:Obj[]=Array.isArray(x.members)?x.members:[],ls:Obj[]=Array.isArray(x.labels)?x.labels:[];
      rows.push({id:String(x.id),name:txt(x.name),description:txt(x.desc),list:txt(l?.name),list_id:txt(x.idList),board:txt(b.name),board_id:String(b.id),members:ms.map(m=>m?.fullName||m?.username).filter(Boolean).join(', ')||null,
       labels:ls.map(t=>t?.name||t?.color).filter(Boolean).join(', ')||null,archived:x.closed??null,start_at:txt(x.start),due_at:txt(x.due),due_done:x.dueComplete??null,state:x.dueComplete===true?'Done':null,number:x.idShort??null,created_at:made(x.id),updated_at:txt(x.dateLastActivity),url:txt(x.shortUrl)});}
     // a full page: the cards made before the oldest of it are asked next
     if(got.length<PAGE||!fresh.length)break;before=fresh.map(x=>String(x.id)).sort()[0];}}
   return out('Trello cards',rows.slice(0,want));}),
]};
})();
