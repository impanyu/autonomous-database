import type {Db,Row} from './db';import type {Caller} from './layers';import type {Operation} from './application';
// One search across the classes: the words are looked for in every class the caller may read that has a text to be
// searched, with the same list each class answers by itself (so what is found is exactly what that person
// may read), and the hits come back gathered by class — a few of each, with how many there are in all — for a page
// that finds a thing without knowing which class holds it. Nothing is kept for it, and no model is asked.
const NOBODY:Caller={writes:[],sees:[],by:'?'} as never;
export const SEEK_CLASSES=80,SEEK_EACH=20;
type Described={class:string;layer:string;is?:string;means?:string;objects?:number;fields?:{key:string;type:string;label?:string;searchable?:boolean}[]};
// a class with no word index is read through: above this many objects it is left out, and said
export const SEEK_READ_MOST=100_000;
export async function findAcross(db:Db,c:Caller,a:Row):Promise<unknown>{
 const o=await import('./objects');const q=String(a.q??'').trim();
 if(q.length<2)throw new Error('q is the words to look for, two letters at least: class.find({q: "harbour cafe"}).');
 if(q.length>200)throw new Error('q is a few words (200 letters at most).');
 const each=a.limit===undefined?5:Number(a.limit);if(!Number.isInteger(each)||each<1||each>SEEK_EACH)throw new Error('limit is how many of each class are given, 1 to '+SEEK_EACH+'.');
 const only=a.classes===undefined?null:a.classes;if(only!==null&&(!Array.isArray(only)||only.some(n=>typeof n!=='string')))throw new Error('classes is a list of class names: ["city", "order"].');
 const layers=a.layers===undefined?['data']:a.layers;if(!Array.isArray(layers)||layers.some(n=>typeof n!=='string'))throw new Error('layers is a list of layers: ["data"] (the default), or ["data", "io_in", "io_out", "work"].');
 const all=((await o.describe(db as never,c,{})) as {classes:Described[]}).classes.filter(k=>k.class&&(only?(only as string[]).includes(k.class):(layers as string[]).includes(k.layer)));
 const groups:Row[]=[];let searched=0,total=0;const skipped:string[]=[],large:string[]=[];
 for(const k of all.slice(0,SEEK_CLASSES)){
  let d:Described;try{d=await o.describe(db as never,c,{name:k.class}) as Described;}catch{continue;}
  // a class that marks fields searchable is asked through its word index; any other by looking inside its text fields
  const fields=d.fields||[],marked=fields.filter(f=>f.searchable),texts=marked.length?marked:fields.filter(f=>f.type==='text'&&f.key!=='id');if(!texts.length)continue;
  if(!marked.length&&Number(d.objects||0)>SEEK_READ_MOST){large.push(k.class);continue;}searched++;
  let r:{rows?:Row[];total?:number};try{r=await o.callTool(db as never,c,k.class+'.list',{q,limit:each,count:true}) as never;}catch{skipped.push(k.class);continue;}
  const rows=r.rows||[];if(!rows.length)continue;const n=typeof r.total==='number'?r.total:rows.length;total+=n;
  const title=(fields.find(f=>/^(name|title|label|subject)$/.test(f.key))||fields.find(f=>f.searchable)||fields.find(f=>f.type==='text'&&f.key!=='id'))?.key||'id';
  groups.push({class:k.class,is:d.is||k.class,layer:d.layer,total:n,title,searched_in:texts.map(f=>f.key),...(fields.some(f=>f.label)?{labels:Object.fromEntries(fields.filter(f=>f.label).map(f=>[f.key,f.label]))}:{}),rows});}
 groups.sort((x,y)=>Number(y.total)-Number(x.total)||String(x.class).localeCompare(String(y.class)));
 return {q,groups,total,searched,...(all.length>SEEK_CLASSES?{note:'Only the first '+SEEK_CLASSES+' classes were searched; name the ones meant with classes: [ … ].'}:{}),...(skipped.length?{skipped}:{}),...(large.length?{left_out:large,left_out_note:'These classes hold more than '+SEEK_READ_MOST.toLocaleString('en')+' objects and mark no field searchable: they were not read through. Mark a field searchable to find in them.'}:{})};}
export const SEEK_OPERATIONS:Record<string,Operation>={
 'class.find':{reads:true,layer:'data',open:true,personal:true,args:'{q, limit?, classes?, layers?}',title:'Find objects by words in every class you may read at once ({q: "harbour cafe"}): the hits gathered by class — a few of each (limit, 5 unless said, 20 at most) with how many there are in all — from the fields each class marks searchable, or from its text fields where it marks none. Classes of the data layer unless {layers: [ … ]} or {classes: [ … ]} say otherwise; <class>.list({q}) reads on in one class',
  run:(db,a,by)=>findAcross(db,(by||NOBODY) as Caller,a as Row)},
};
