import type {Db,Row} from './db';import type {Caller} from './layers';import type {Operation} from './application';
// What people say about an object: a comment names the object it is about ("<class>:<id>") and holds the words and
// who said them. Whoever may read the object reads what is said about it and may add to it; a comment is taken back
// by the one who said it or by an administrator. The comments are objects of the class "comment", so each has its
// history like anything else; they are read and written only through these calls, which is what keeps them to those
// who may read the object.
const NOBODY:Caller={writes:[],sees:[],by:'?'} as never;
export const COMMENT_MOST=4000,COMMENTS_GIVEN=500;
const personOf=(c:Caller):string=>c.user||(c.by.startsWith('user:')?c.by.slice(5):'');
const admin=(c:Caller):boolean=>c.writes.includes('work');
const hand=(c:Caller):Caller=>({writes:['data'],sees:['data'],by:c.by,...(c.task?{task:c.task}:{})});
const iso=(v:unknown):string=>v instanceof Date?v.toISOString():String(v??'');
// The object a comment is about, as the caller may read it — or the refusal the object's own class gives.
async function about(db:Db,c:Caller,v:unknown):Promise<{key:string;cls:string;id:string}>{
 if(typeof v!=='string'||!/^[a-z][a-z0-9_]*:.+$/s.test(v)||v.length>400)throw new Error('about names the object: "<class>:<id>", as "order:o1030".');
 const at=v.indexOf(':'),cls=v.slice(0,at),id=v.slice(at+1);if(cls==='comment')throw new Error('A comment is about an object, not about another comment.');
 if(cls==='file'){await (await import('./drive')).mayOpen(db,c,id);return {key:cls+':'+id,cls,id};}
 const {get}=await import('./objects');const o=await get(db as never,c,{class:cls,id});if(!o)throw new Error('There is no '+cls+' "'+id+'" to say something about (or it is not yours to read).');
 return {key:cls+':'+id,cls,id};}
const told=(r:{id:string;data:Row;created_at:unknown},me:string,boss:boolean):Row=>({id:r.id,text:String(r.data.text??''),by:String(r.data.by??''),at:iso(r.created_at),...(boss||r.data.by===me?{mine:true}:{})});
export async function commentsOf(db:Db,c:Caller,a:Row):Promise<Row>{
 const o=await about(db,c,a.about);const me=personOf(c);
 const rows=(await db.query<{id:string;data:Row;created_at:unknown}>(`select id, data, created_at from objects where kind='comment' and data->>'about'=$1 order by created_at, id limit ${COMMENTS_GIVEN+1}`,[o.key])).rows;
 return {about:o.key,rows:rows.slice(0,COMMENTS_GIVEN).map(r=>told(r,me,admin(c))),total:Math.min(rows.length,COMMENTS_GIVEN),...(rows.length>COMMENTS_GIVEN?{more:true}:{})};}
export async function addComment(db:Db,c:Caller,a:Row):Promise<Row>{
 if(c.readonly)throw new Error('This key only reads: it says nothing. Use a key of the same user that is not read-only.');
 const me=personOf(c);if(!me)throw new Error('A comment is said by a person who signed in.');
 const o=await about(db,c,a.about);const text=typeof a.text==='string'?a.text.trim():'';
 if(!text)throw new Error('text is what is said: comment.add({about: "'+o.key+'", text: "…"}).');if(text.length>COMMENT_MOST)throw new Error('A comment is '+COMMENT_MOST.toLocaleString('en')+' characters at most.');
 const {create}=await import('./objects'),{idOf}=await import('./import');const id=idOf(o.id.slice(0,40)+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6));
 await create(db as never,hand(c),{class:'comment',id,data:{about:o.key,text,by:me},reason:'said by '+me+' about '+o.key,readers:[me],writers:[me]});
 const r=(await db.query<{id:string;data:Row;created_at:unknown}>(`select id, data, created_at from objects where kind='comment' and id=$1`,[id])).rows[0];return told(r,me,admin(c));}
export async function removeComment(db:Db,c:Caller,a:Row):Promise<Row>{
 if(c.readonly)throw new Error('This key only reads: it takes nothing back.');const me=personOf(c);
 if(typeof a.id!=='string'||!a.id)throw new Error('Name the comment: comment.remove({id}) (comment.of({about}) lists them with their ids).');
 const r=(await db.query<{id:string;data:Row}>(`select id, data from objects where kind='comment' and id=$1`,[a.id])).rows[0];
 if(!r)throw new Error('There is no comment "'+a.id+'".');await about(db,c,r.data.about);
 if(r.data.by!==me&&!admin(c))throw new Error('A comment is taken back by the one who said it, or by an administrator.');
 const {remove}=await import('./objects');await remove(db as never,{writes:['data'],sees:['data'],by:c.by,...(admin(c)?{}:{})} as Caller,{class:'comment',id:r.id,reason:r.data.by===me?'taken back by the one who said it':'taken back by an administrator'});
 return {id:r.id,removed:true};}
const op=(title:string,args:string,run:(db:Db,c:Caller,a:Row)=>Promise<unknown>,more:Partial<Operation>={}):Operation=>({layer:'data',open:true,personal:true,title,args,run:(db,a,by)=>run(db,(by||NOBODY) as Caller,a as Row),...more});
export const NOTE_OPERATIONS:Record<string,Operation>={
 'comment.of':op('What has been said about an object ({about: "<class>:<id>"}), oldest first: {rows: [{id, text, by, at, mine?}], total}. Whoever may read the object reads its comments','{about}',commentsOf,{reads:true}),
 'comment.add':op('Say something about an object ({about: "<class>:<id>", text}): whoever may read the object may. The comment, with who said it and when','{about, text}',addComment),
 'comment.remove':op('Take a comment back ({id}): the one who said it, or an administrator','{id}',removeComment,{id:'required'}),
};
