// Pages the library offers ready-made. A page is a template of components (objects.ts: page, components.ts); these
// are templates of pages: named for what a reader does — browse, read one, see where, see how many — and told a class.
// What a pattern shows is worked out from the class itself: which field names a thing, which fields are narrowed by,
// which is a date, a number, a place. So any class — one of the class library, one an agent defined a minute ago —
// gets its pages in one call, and they lead to one another. A page made this way is an ordinary page: it is changed
// with page.update like any other.
import type {Db,Row} from './db';import type {Caller} from './layers';
type F={key:string;type:string;means?:string;required?:boolean;unique?:boolean;indexed?:boolean;searchable?:boolean;by?:string};
type Shape={cls:string;title:string;means:string;fields:F[];name:string;listed:string[];narrow:string[];search:boolean;dates:string[];numbers:string[];kinds:string[];where:Row|null;long:string[];links:string[];pictures:string[]};
// The field of a class that points to the class itself, when there is exactly one: what sits above an object.
const above=(s:Shape):string|null=>{const own=s.fields.filter(f=>f.type==='ref'&&String((f as F&{ref?:string}).ref||'')===s.cls);return own.length===1?own[0].key:null;};
type Param={key:string;type:'class'|'field'|'number';means:string;required?:boolean;of?:'date'|'number'|'text'|'any'};
type Made={id:string;title:string;means:string;params?:string[];example?:Row;layout?:string;blocks:Row[]};
type Ctx={s:Shape;p:Row;detail:string|null;ids:Record<string,string>};
type Pattern={id:string;title:string;means:string;params:Param[];needs?:(s:Shape,p:Row)=>string|null;makes:(c:Ctx)=>Made[]};
const LONG=/^(body|text|content|description|summary|abstract|notes?|comment|details?|bio|markdown|html|transcript|report)$/;
const NAMES=['name','title','label','headline','subject','full_name','display_name'];
const PICS=/^(image|photo|picture|thumbnail|logo|poster|cover|avatar|icon|image_url|photo_url)$/;
const LINKS=/^(url|link|website|homepage|wikipedia|source_url|doi)$/;
const cap=(s:string)=>s.replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
const plural=(s:string)=>/(s|x|ch|sh)$/.test(s)?s+'es':/[^aeiou]y$/.test(s)?s.slice(0,-1)+'ies':s+'s';
// What a class is like, for laying pages out.
export function shapeOf(cls:string,d:{is?:string;means?:string;fields?:F[]}):Shape{
 const fields=(d.fields||[]).filter(f=>f.key!=='id'&&!f.by);const plain=fields.filter(f=>['text','number','date','flag','ref'].includes(f.type));
 const name=NAMES.find(n=>fields.some(f=>f.key===n&&f.type==='text'))||fields.find(f=>f.type==='text'&&f.required&&!LONG.test(f.key))?.key||fields.find(f=>f.type==='text'&&!LONG.test(f.key)&&!LINKS.test(f.key)&&!PICS.test(f.key))?.key||'id';
 const long=fields.filter(f=>f.type==='text'&&LONG.test(f.key)).map(f=>f.key),links=fields.filter(f=>f.type==='text'&&LINKS.test(f.key)).map(f=>f.key),pictures=fields.filter(f=>f.type==='text'&&PICS.test(f.key)).map(f=>f.key);
 const place=fields.find(f=>f.type==='place')?.key;const lat=fields.find(f=>f.type==='number'&&/^(lat|latitude)$/.test(f.key))?.key,lon=fields.find(f=>f.type==='number'&&/^(lon|lng|long|longitude)$/.test(f.key))?.key;
 const where=place?{place}:lat&&lon?{lat,lon}:null;const coords=where?Object.values(where) as string[]:[];
 const listed=[name,...plain.filter(f=>f.key!==name&&!long.includes(f.key)&&!pictures.includes(f.key)&&!coords.includes(f.key)&&!links.includes(f.key)).map(f=>f.key)].filter(k=>k!=='id').slice(0,7);
 const narrow=fields.filter(f=>f.indexed&&!f.unique&&(f.type==='text'||f.type==='flag'||f.type==='ref')&&f.key!==name).map(f=>f.key).slice(0,3);
 return {cls,title:d.is&&String(d.is)!==cls?String(d.is):cap(cls),means:String(d.means||''),fields,name,listed:listed.length?listed:['id'],narrow,search:fields.some(f=>f.searchable),dates:fields.filter(f=>f.type==='date').map(f=>f.key),
  numbers:fields.filter(f=>f.type==='number'&&!coords.includes(f.key)).map(f=>f.key),kinds:fields.filter(f=>f.indexed&&!f.unique&&(f.type==='text'||f.type==='flag')&&f.key!==name).map(f=>f.key),where,long,links,pictures};}
const withId=(fs:string[])=>fs.includes('id')?fs:['id',...fs];
// A block whose rows lead on to the page of one object, when there is one.
const leading=(c:Ctx,b:Row):Row=>c.detail&&Array.isArray(b.fields)?{...b,fields:withId(b.fields as string[]),open:{page:c.detail,param:'id'}}:b;
const things=(s:Shape)=>plural(s.title.toLowerCase());
// The field of a class that holds a sentence to read.
const SAID=['sentence','says','finding','statement','conclusion','text','summary','message','note'];
const said=(s:Shape):string|null=>SAID.find(n=>s.fields.some(f=>f.key===n&&f.type==='text'))||null;
const CLASS:Param={key:'class',type:'class',means:'The class the page shows.',required:true};
const no=(what:string)=>(s:Shape)=>'"'+s.cls+'" has '+what;
const listBlock=(c:Ctx,title:string):Row=>leading(c,{title,class:c.s.cls,fields:c.s.listed,sort:c.s.name==='id'?'id':c.s.name,limit:50,...(c.s.search?{search:true}:{}),...(c.s.narrow.length?{filters:c.s.narrow}:{})});
const mapWith=(s:Shape,extra:Row={}):Row=>({...(s.where as Row),...(s.name!=='id'?{title:s.name}:{}),...extra});
const mapFields=(s:Shape,more:string[]=[])=>[...new Set([...(s.name!=='id'?[s.name]:[]),...(Object.values(s.where||{}) as string[]),...more])];
const countryOf=(s:Shape,p:Row):string|null=>{if(typeof p.country==='string'&&p.country)return s.fields.some(f=>f.key===p.country)?p.country:null;const f=s.fields.find(f=>f.type==='text'&&!f.unique&&f.key!==s.name&&/^(country|country_code|country_name|country_iso|nation|nationality)$/.test(f.key));return f?f.key:null;};
const pick=(s:Shape,p:Row,key:string,from:string[]):string=>typeof p[key]==='string'&&p[key]?p[key] as string:from[0];

export const PATTERNS:Record<string,Pattern>=Object.fromEntries(([
 {id:'browse',title:'A list to search, sort and narrow',means:'Every object of a class in a table: searched by words where the class is searchable, narrowed by the fields it is indexed by, sorted by a click on a column, and counted by each of those fields. A row opens the page of its object when the class has one (the pattern "detail").',params:[CLASS],
  makes:c=>[{id:c.ids.browse,title:cap(things(c.s)),means:c.s.means,blocks:[listBlock(c,'Find '+(/^[aeiou]/i.test(c.s.title)?'an ':'a ')+c.s.title.toLowerCase()),
   ...c.s.kinds.slice(0,2).map(k=>({title:'By '+k.replace(/_/g,' '),class:c.s.cls,group:[k],agg:{n:'count'},sort:'-n',limit:12,show:'bar',with:{x:k,y:'n'},links:{[k]:{page:c.ids.browse,block:0,filter:k}}})).filter(b=>c.s.narrow.includes(Object.keys(b.links)[0]))]}]},
 {id:'detail',title:'The page of one object',means:'One page that serves every object of a class: opened with the id of one (from a list, a map, an address), it is named after that object and shows everything kept about it — its fields, its long text as words, its picture, where it is on a map.',params:[CLASS],
  makes:c=>{const s=c.s;const rec=[...new Set([...(s.name!=='id'?[s.name]:[]),...s.fields.filter(f=>!s.long.includes(f.key)&&!s.pictures.includes(f.key)&&f.type!=='json'&&f.type!=='place').map(f=>f.key)])].slice(0,30);
   return [{id:c.ids.detail,title:s.name!=='id'?'{'+s.name+'}':s.title+' $id',means:'Everything kept about one '+s.title.toLowerCase()+'.',params:['id'],example:{id:String(c.p.example||'')},blocks:[
    {title:'What is known',class:s.cls,where:{id:'$id'},fields:rec.length?rec:['id'],show:'record'},
    ...s.pictures.slice(0,1).map(f=>({title:'Picture',class:s.cls,where:{id:'$id'},fields:[f,...(s.name!=='id'?[s.name]:[])],show:'image',with:{src:f,...(s.name!=='id'?{title:s.name}:{})}})),
    ...s.long.slice(0,2).map(f=>({title:cap(f),class:s.cls,where:{id:'$id'},fields:[f],show:'text'})),
    ...(s.where?[{title:'Where it is',class:s.cls,where:{id:'$id'},fields:mapFields(s),show:'map',with:mapWith(s)}]:[])]}];}},
 {id:'map',title:'Where they are',means:'Every object of a class on a map, gathered into numbered circles that come apart as the reader zooms in, then where they are densest, then the list. A dot opens the page of its object when the class has one.',params:[CLASS],needs:s=>s.where?null:no('no field of type place and no lat and lon: nothing says where its objects are.')(s),
  makes:c=>[{id:c.ids.map,title:cap(things(c.s))+' on the map',means:'Where the '+things(c.s)+' are.',blocks:[
   leading(c,{title:'All of them',class:c.s.cls,fields:mapFields(c.s),limit:5000,show:'clusters',with:mapWith(c.s),...(c.s.narrow.length?{filters:c.s.narrow}:{})}),
   {title:'Where they are densest',class:c.s.cls,fields:Object.values(c.s.where as Row) as string[],limit:5000,show:'density',with:c.s.where as Row},listBlock(c,'The list')]}]},
 {id:'world',title:'How many in each country',means:'The world with each country shaded by how many objects of a class name it (and by the sum of its first number, when it has one), then the countries with the most as bars. A bar leads to the list narrowed to that country when the class is indexed by it.',params:[CLASS,{key:'country',type:'field',of:'text',means:'The field that names the country — in English or by its ISO code (the field called country, country_code or the like when left out).'}],
  needs:(s,p)=>countryOf(s,p||{})?null:no('no field that names a country (country, country_code, country_name, nation): say which with "country".')(s),
  makes:c=>{const s=c.s,f=countryOf(s,c.p) as string,n=s.numbers[0],to=c.ids.browse_made&&s.narrow.includes(f)?{links:{[f]:{page:c.ids.browse,block:0,filter:f}}}:{};return [{id:c.ids.world,title:cap(things(s))+' by country',means:'How many '+things(s)+' each country has.',blocks:[
   {title:'How many in each country',class:s.cls,group:[f],agg:{n:'count'},sort:'-n',limit:300,show:'countries',with:{country:f,value:'n'},...to},
   {title:'The countries with the most',class:s.cls,group:[f],agg:{n:'count'},sort:'-n',limit:20,show:'bar',with:{x:f,y:'n'},...to},
   ...(n?[{title:cap(n.replace(/_/g,' '))+' in each country',class:s.cls,group:[f],agg:{[n]:'sum:'+n},sort:'-'+n,limit:300,show:'countries',with:{country:f,value:n},...to}]:[])]}];}},
 {id:'overview',title:'How many, and of what kinds',means:'The class at a glance: how many objects it holds, their counts by each field it is indexed by (the largest groups, as bars and as shares), the top few by its first number, and what changed last.',params:[CLASS],
  makes:c=>{const s=c.s;const agg:Row={[things(s).replace(/[^a-z0-9]+/g,'_').slice(0,30)||'objects']:'count'};for(const n of s.numbers.slice(0,2)){agg['total_'+n]='sum:'+n;}
   return [{id:c.ids.overview,title:cap(things(s))+' at a glance',means:'How many '+things(s)+' there are, and of what kinds.',blocks:[{title:'In all',class:s.cls,group:[],agg,show:'numbers'},
    ...s.kinds.slice(0,3).map((k,i)=>({title:'By '+k.replace(/_/g,' '),class:s.cls,group:[k],agg:{n:'count'},sort:'-n',limit:i===0?12:6,show:i===1?'pie':'bar',with:{x:k,y:'n'},...(c.ids.browse_made&&s.narrow.includes(k)?{links:{[k]:{page:c.ids.browse,block:0,filter:k}}}:{})})),
    ...(s.numbers.length&&s.name!=='id'?[leading(c,{title:'The top by '+s.numbers[0].replace(/_/g,' '),class:s.cls,fields:[s.name,s.numbers[0]],where:{[s.numbers[0]]:{gt:0}},sort:'-'+s.numbers[0],limit:10,show:'ranking',with:{x:s.name,y:s.numbers[0]}})]:[]),
    leading(c,{title:'Changed last',class:s.cls,fields:['updated_at',...s.listed.slice(0,3)],sort:'-updated_at',limit:8})]}];}},
 {id:'cards',title:'A directory of cards',means:'The objects of a class as cards — its name, a line under it, a few facts — for things people recognise by name: people, organisations, products, places. Narrowed by the fields the class is indexed by.',params:[CLASS],needs:s=>s.name==='id'?no('no field that names its objects.')(s):null,
  makes:c=>{const s=c.s;const rest=s.listed.filter(k=>k!==s.name);return [{id:c.ids.cards,title:cap(things(s))+' as cards',means:s.means,blocks:[leading(c,{title:cap(things(s)),class:s.cls,fields:s.listed,sort:s.name,limit:60,show:'cards',with:{title:s.name,...(rest[0]?{note:rest[0]}:{}),...(rest.length>1?{fields:rest.slice(1,5)}:{})},...(s.narrow.length?{filters:s.narrow}:{})})]}];}},
 {id:'gallery',title:'A gallery of pictures',means:'The pictures of a class in a grid, each with its name; a picture opens the page of its object when the class has one.',params:[CLASS,{key:'image',type:'field',of:'text',means:'The field that holds the picture: an https address, or the id of a file kept here (the first field named image, photo, picture … when left out).'}],
  needs:(s,p)=>p.image||s.pictures.length?null:no('no field named image, photo, picture, thumbnail, logo, poster or cover: say which holds the picture ({image: "…"}).')(s),
  makes:c=>{const s=c.s,f=pick(s,c.p,'image',s.pictures);return [{id:c.ids.gallery,title:cap(things(s))+' in pictures',means:'The '+things(s)+', by their pictures.',blocks:[leading(c,{title:'Pictures',class:s.cls,where:{[f]:{ne:''}},fields:[f,...(s.name!=='id'?[s.name]:[])],limit:60,show:'gallery',with:{image:f,...(s.name!=='id'?{title:s.name}:{})}})]}];}},
 {id:'timeline',title:'What happened when',means:'The objects of a class down a line of time, newest first, by one of its dates; and how many there are day by day, as a calendar.',params:[CLASS,{key:'date',type:'field',of:'date',means:'The date to order by (the first date field when left out).'}],
  needs:(s,p)=>p.date||s.dates.length?null:no('no field of type date.')(s),
  makes:c=>{const s=c.s,d=pick(s,c.p,'date',s.dates);const note=s.listed.find(k=>k!==s.name&&k!==d);return [{id:c.ids.timeline,title:cap(things(s))+' over time',means:'The '+things(s)+' by '+d.replace(/_/g,' ')+'.',blocks:[
   leading(c,{title:'Newest first',class:s.cls,fields:[d,s.name,...(note?[note]:[])].filter(k=>k!=='id'),sort:'-'+d,limit:60,show:'timeline',with:{date:d,title:s.name==='id'?d:s.name,...(note?{note}:{})},...(s.narrow.length?{filters:s.narrow}:{})}),
   {title:'Day by day',class:s.cls,fields:[d],sort:'-'+d,limit:5000,show:'calendar',with:{date:d}}]}];}},
 {id:'board',title:'A board of columns',means:'The objects of a class as cards in columns, a column for each value of one field — a status, a stage, a kind — to see what stands where.',params:[CLASS,{key:'by',type:'field',of:'text',means:'The field whose values are the columns (the first field the class is indexed by when left out).'}],
  needs:(s,p)=>p.by||s.kinds.length?null:no('no indexed field of words to make columns of: say which ({by: "status"}).')(s),
  makes:c=>{const s=c.s,by=pick(s,c.p,'by',s.kinds);const note=s.listed.find(k=>k!==s.name&&k!==by);return [{id:c.ids.board,title:cap(things(s))+' by '+by.replace(/_/g,' '),means:'The '+things(s)+', a column for each '+by.replace(/_/g,' ')+'.',blocks:[
   leading(c,{title:'By '+by.replace(/_/g,' '),class:s.cls,fields:[by,s.name==='id'?by:s.name,...(note?[note]:[])].filter((k,i,a)=>a.indexOf(k)===i),sort:s.name==='id'?'id':s.name,limit:200,show:'board',with:{by,title:s.name==='id'?by:s.name,...(note?{note}:{})}}),
   {title:'How many in each',class:s.cls,group:[by],agg:{n:'count'},sort:'-n',limit:20,show:'bar',with:{x:by,y:'n'}}]}];}},
 {id:'trend',title:'A number over time',means:'One number of a class followed along one of its dates: as a line, as columns, the largest values, and the days it was highest — for measurements, prices, counts taken again and again.',params:[CLASS,{key:'date',type:'field',of:'date',means:'The date (the first date field when left out).'},{key:'value',type:'field',of:'number',means:'The number followed (the first number when left out).'}],
  needs:(s,p)=>(p.date||s.dates.length)&&(p.value||s.numbers.length)?null:no('no '+(!(p.date||s.dates.length)?'field of type date':'number')+' to follow.')(s),
  makes:c=>{const s=c.s,d=pick(s,c.p,'date',s.dates),v=pick(s,c.p,'value',s.numbers);return [{id:c.ids.trend,title:cap(v.replace(/_/g,' '))+' of '+things(s)+' over time',means:cap(v.replace(/_/g,' '))+' by '+d.replace(/_/g,' ')+'.',blocks:[
   {title:'Over time',class:s.cls,group:[d],agg:{[v]:'sum:'+v},sort:d,limit:200,show:'line',with:{x:d,y:v}},{title:'In all',class:s.cls,group:[],agg:{total:'sum:'+v,average:'avg:'+v,highest:'max:'+v,lowest:'min:'+v},show:'numbers'},
   {title:'Day by day',class:s.cls,fields:[d,v],sort:'-'+d,limit:5000,show:'calendar',with:{date:d,value:v}},leading(c,{title:'The highest',class:s.cls,fields:[...(s.name!=='id'?[s.name]:[]),d,v],sort:'-'+v,limit:10})]}];}},
 {id:'steady',title:'Whether a number stays within its usual range',means:'A number of a class watched along one of its dates: as a control chart — what is usual, limits three typical swings off, what falls outside marked — its figures, the rows furthest out, and, when the class tells kinds apart, which kinds make most of the whole (a Pareto chart). For a defect rate, a temperature, a waiting time: is the process steady, and what is behind it when not.',params:[CLASS,{key:'date',type:'field',of:'date',means:'The date (the first date field when left out).'},{key:'value',type:'field',of:'number',means:'The number watched (the first number when left out).'},{key:'kind',type:'field',of:'text',means:'A field of kinds to count for the Pareto chart (the first indexed one when left out).'},{key:'base',type:'number',means:'How many of the first dates say what is usual, so that a later change shows (all of them when left out).'}],
  needs:(s,p)=>(p.date||s.dates.length)&&(p.value||s.numbers.length)?null:no('no '+(!(p.date||s.dates.length)?'field of type date':'number')+' to watch.')(s),
  makes:c=>{const s=c.s,d=pick(s,c.p,'date',s.dates),v=pick(s,c.p,'value',s.numbers),k=typeof c.p.kind==='string'&&c.p.kind?c.p.kind as string:s.kinds[0];return [{id:c.ids.steady,title:cap(v.replace(/_/g,' '))+' of '+things(s)+': steady or not',means:'Whether '+v.replace(/_/g,' ')+' stays within its usual range.',blocks:[
   {title:'Against its usual range',class:s.cls,group:[d],agg:{[v]:'avg:'+v},sort:d,limit:400,show:'control',with:{x:d,y:v,...(c.p.base?{base:c.p.base}:{})},...(s.narrow.length?{filters:s.narrow}:{})},{title:'In all',class:s.cls,group:[],agg:{average:'avg:'+v,highest:'max:'+v,lowest:'min:'+v,rows:'count'},show:'numbers'},
   ...(k?[{title:'Which '+plural(k.replace(/_/g,' '))+' make most of it',class:s.cls,group:[k],agg:{n:'count'},sort:'-n',limit:30,show:'pareto',with:{x:k,y:'n'}}]:[]),
   leading(c,{title:'The furthest out',class:s.cls,fields:[...(s.name!=='id'?[s.name]:[]),d,v,...(k?[k]:[])],sort:'-'+v,limit:10})]}];}},
 {id:'reader',title:'Documents to read',means:'For a class whose objects are writings — reports, articles, notes: a list to search, and the page of one, named after it, with its text laid out as words (headings, lists, tables, links).',params:[CLASS,{key:'text',type:'field',of:'text',means:'The field that holds the writing (the first field named body, text, content, summary … when left out).'}],
  needs:(s,p)=>p.text||s.long.length?null:no('no field named body, text, content, summary, description or report: say which holds the writing ({text: "…"}).')(s),
  makes:c=>{const s=c.s,t=pick(s,c.p,'text',s.long);const facts=s.listed.filter(k=>k!==t).slice(0,6);const one=c.ids.reader+'_one';
   return [{id:one,title:s.name!=='id'?'{'+s.name+'}':s.title+' $id',means:'One '+s.title.toLowerCase()+', to read.',params:['id'],example:{id:String(c.p.example||'')},blocks:[{title:'Text',class:s.cls,where:{id:'$id'},fields:[t,...(s.name!=='id'&&s.name!==t?[s.name]:[])],show:'text'},{title:'About it',class:s.cls,where:{id:'$id'},fields:facts.length?facts:['id'],show:'record'}]},
    {id:c.ids.reader,title:cap(things(s))+' to read',means:s.means,blocks:[{title:'Find one',class:s.cls,fields:withId(facts.length?facts:['id']),sort:'-updated_at',limit:50,...(s.search?{search:true}:{}),...(s.narrow.length?{filters:s.narrow}:{}),open:{page:one,param:'id'}}]}];}},
 {id:'network',title:'What is tied to what',means:'For a class whose objects are ties between two things — who cites, supplies, follows or pays whom: the web drawn as dots and lines, the amounts passing from one side to the other, and the list.',params:[CLASS,{key:'from',type:'field',of:'any',means:'The field that holds one end of each tie.',required:true},{key:'to',type:'field',of:'any',means:'The field that holds the other end.',required:true},{key:'value',type:'field',of:'number',means:'How strong each tie is (a number), when there is one.'}],
  makes:c=>{const s=c.s,f=String(c.p.from),t=String(c.p.to),v=c.p.value?String(c.p.value):null;return [{id:c.ids.network,title:cap(things(s))+' as a web',means:'What is tied to what among the '+things(s)+'.',blocks:[
   {title:'The web',class:s.cls,fields:[f,t,...(v?[v]:[])],limit:1500,show:'network',with:{from:f,to:t,...(v?{value:v}:{})}},
   {title:'From where to where',class:s.cls,group:[f,t],agg:v?{[v]:'sum:'+v}:{n:'count'},sort:'-'+(v||'n'),limit:40,show:'flow',with:{from:f,to:t,value:v||'n'}},
   {title:'Most ties out',class:s.cls,group:[f],agg:{n:'count'},sort:'-n',limit:10,show:'ranking',with:{x:f,y:'n'}},listBlock(c,'The list')]}];}},
 {id:'findings',title:'What was found, in plain sentences',means:'For a class whose objects are sentences — findings, conclusions, things to do: each shown as a line to read, in the order the class gives them (a field named position, order or rank), with the part it belongs to under it and a count of each part. What the refinery found reaches a page this way once the data layer keeps it (the class insight).',params:[CLASS,{key:'text',type:'field',of:'text',means:'The field that holds the sentence (the first named sentence, says, finding, statement, conclusion, text, summary … when left out).'},{key:'part',type:'field',of:'text',means:'The field that says which part a sentence belongs to (section, kind, topic, about …), when there is one.'}],
  needs:(s,p)=>p.text||said(s)?null:no('no field named sentence, says, finding, statement, conclusion, text or summary: say which holds the sentence ({text: "…"}).')(s),
  makes:c=>{const s=c.s,t=pick(s,c.p,'text',[said(s) as string]);const part=typeof c.p.part==='string'&&c.p.part?c.p.part as string:s.fields.find(f=>f.type==='text'&&/^(section|part|kind|topic|theme|about|group|category)$/.test(f.key)&&f.key!==t)?.key;
   const order=s.fields.find(f=>f.type==='number'&&/^(position|order|rank|sort|n|seq|sequence)$/.test(f.key))?.key;const when=s.fields.find(f=>f.type==='date'&&/^(asof|as_of|at|date|found|updated)$/.test(f.key))?.key;
   return [{id:c.ids.findings,title:cap(things(s))+' in sentences',means:'What was found, to read.',blocks:[
    {title:'In plain sentences',class:s.cls,fields:[t,...(part?[part]:[]),...(when?[when]:[])],sort:order||(part?part:'id'),limit:100,show:'list',with:{title:t,...(part?{note:part}:{}),...(when?{value:when}:{})},...(part&&s.narrow.includes(part)?{filters:[part]}:{})},
    ...(part?[{title:'By '+part.replace(/_/g,' '),class:s.cls,group:[part],agg:{n:'count'},sort:'-n',limit:20,show:'bar',with:{x:part,y:'n'}}]:[])]}];}},
 {id:'tree',title:'What sits under what',means:'For a class whose objects each name the one above them — an organisation, a classification, parts of parts: the whole as a tree to open and close, and the list.',params:[CLASS,{key:'parent',type:'field',of:'any',means:'The field that holds the id of the object above (empty at the top); found by itself when one field of the class points to the class.'}],needs:(s,p)=>s.name==='id'?no('no field that names its objects.')(s):(p&&p.parent)||above(s)?null:no('no field that points to its own class: say which holds the id of the object above with "parent".')(s),
  makes:c=>{const s=c.s,par=String(c.p.parent||above(s));return [{id:c.ids.tree,title:cap(things(s))+' as a tree',means:'Which '+s.title.toLowerCase()+' sits under which.',blocks:[leading(c,{title:'The tree',class:s.cls,fields:withId([s.name,par,...s.numbers.slice(0,1)]),limit:5000,show:'tree',with:{title:s.name,parent:par,...(s.numbers.length?{value:s.numbers[0]}:{})}}),listBlock(c,'The list')]}];}},
 {id:'spread',title:'How a number is spread',means:'One number of a class across all its objects: where most lie and how wide (a histogram), how it differs from kind to kind (a box for each), the figures, and the objects at the two ends — for prices, waits, sizes, scores.',params:[CLASS,{key:'value',type:'field',of:'number',means:'The number looked at (the first number when left out).'},{key:'by',type:'field',of:'text',means:'The kind the boxes are for (the first field the class is indexed by when left out; one box when it has none).'}],
  needs:(s,p)=>p.value||s.numbers.length?null:no('no number to look at.')(s),
  makes:c=>{const s=c.s,v=pick(s,c.p,'value',s.numbers),by=typeof c.p.by==='string'&&c.p.by?c.p.by:s.kinds[0],w=v.replace(/_/g,' '),nm=s.name==='id'?[]:[s.name];return [{id:c.ids.spread,title:cap(w)+' of '+things(s)+': how it is spread',means:'How '+w+' is spread across the '+things(s)+'.',blocks:[
   {title:'Where most lie',class:s.cls,fields:[v],limit:5000,show:'histogram',with:{x:v}},{title:'In all',class:s.cls,group:[],agg:{counted:'count',average:'avg:'+v,lowest:'min:'+v,highest:'max:'+v},show:'numbers'},
   {title:by?'By '+by.replace(/_/g,' '):'The middle and the reach',class:s.cls,fields:by?[by,v]:[v],limit:5000,show:'boxplot',with:{...(by?{x:by}:{}),y:v}},
   leading(c,{title:'The highest',class:s.cls,fields:[...nm,v,...(by?[by]:[])],sort:'-'+v,limit:10}),leading(c,{title:'The lowest',class:s.cls,fields:[...nm,v,...(by?[by]:[])],sort:v,limit:10})]}];}},
 {id:'top',title:'The top, and which few make most',means:'The objects of a class ranked by one number, largest first; then which kinds make most of the whole (bars from the largest down with the running share, a mark at 80%) — for sales by product, spend by supplier, defects by cause.',params:[CLASS,{key:'value',type:'field',of:'number',means:'The number ranked by (the first number when left out).'},{key:'by',type:'field',of:'text',means:'The kind whose shares are shown (the first field the class is indexed by when left out).'}],
  needs:(s,p)=>!(p.value||s.numbers.length)?no('no number to rank by.')(s):s.name==='id'&&!(p.by||s.kinds.length)?no('no field that names its objects, and none it is indexed by: there is nothing to rank.')(s):null,
  makes:c=>{const s=c.s,v=pick(s,c.p,'value',s.numbers),by=typeof c.p.by==='string'&&c.p.by?c.p.by:s.kinds[0],w=v.replace(/_/g,' ');return [{id:c.ids.top,title:cap(things(s))+' by '+w+': the top',means:'The '+things(s)+' with the most '+w+', and which '+(by?by.replace(/_/g,' ')+'s':'few')+' make most of it.',blocks:[
   ...(s.name!=='id'?[leading(c,{title:'The top 20',class:s.cls,fields:[s.name,v],sort:'-'+v,limit:20,show:'ranking',with:{x:s.name,y:v}})]:[]),
   {title:'In all',class:s.cls,group:[],agg:{counted:'count',total:'sum:'+v,average:'avg:'+v},show:'numbers'},
   ...(by?[{title:'Which '+by.replace(/_/g,' ')+' makes most',class:s.cls,group:[by],agg:{[v]:'sum:'+v},sort:'-'+v,limit:30,show:'pareto',with:{x:by,y:v}},{title:'By '+by.replace(/_/g,' '),class:s.cls,group:[by],agg:{counted:'count',total:'sum:'+v,average:'avg:'+v},sort:'-total',limit:30}]:[])]}];}},
 {id:'cross',title:'Two kinds against each other',means:'A class counted, or one of its numbers summed, by two of its fields at once: the pattern as a grid of shaded cells, the exact figures as a table with totals — for sales by region and month, cases by clinic and cause.',params:[CLASS,{key:'across',type:'field',of:'any',means:'The kind across the top (the first date, else the second field the class is indexed by, when left out).'},{key:'down',type:'field',of:'text',means:'The kind down the side (the first field the class is indexed by when left out).'},{key:'value',type:'field',of:'number',means:'The number summed where they meet (how many there are, when left out).'}],
  needs:(s,p)=>{const d=p.down||s.kinds[0],a=p.across||s.kinds.find(k=>k!==d)||s.dates[0];return d&&a&&d!==a?null:no('not two fields to set against each other (it is indexed by '+(s.kinds.join(', ')||'none')+'): say them with "across" and "down".')(s);},
  makes:c=>{const s=c.s,d=String(c.p.down||s.kinds[0]),a=String(c.p.across||s.kinds.find(k=>k!==d)||s.dates[0]),v=typeof c.p.value==='string'&&c.p.value?c.p.value:null,n=v||'counted',agg={[n]:v?'sum:'+v:'count'},say=(k:string)=>k.replace(/_/g,' ');return [{id:c.ids.cross,title:cap(things(s))+': '+say(d)+' by '+say(a),means:(v?cap(say(v))+' of ':'How many ')+things(s)+' by '+say(d)+' and '+say(a)+'.',blocks:[
   {title:'The pattern',class:s.cls,group:[d,a],agg,limit:2000,show:'heatmap',with:{x:a,y:d,value:n}},{title:'The figures',class:s.cls,group:[d,a],agg,limit:2000,show:'crosstab',with:{x:a,y:d,value:n}},
   {title:'By '+say(d),class:s.cls,group:[d],agg,sort:'-'+n,limit:30,show:'bar',with:{x:d,y:n}},{title:'By '+say(a),class:s.cls,group:[a],agg,sort:a,limit:60,show:'column',with:{x:a,y:n}}]}];}},
 {id:'site',title:'A whole set of pages for a class',means:'Everything a reader needs of one class, in one call: the page of one object (detail), the list to search, sort and narrow whose rows open it (browse), the class at a glance (overview) — and, when its objects have a place, the map; when they name a country, the world by country; when they have a date, the timeline. The pages lead to one another.',params:[CLASS],
  makes:c=>{const run=(id:string,x:Ctx=c)=>PATTERNS[id].makes(x);const withDetail:Ctx={...c,detail:c.ids.detail,ids:{...c.ids,browse_made:'yes'}};
   return [...run('detail'),...run('browse',withDetail),...run('overview',withDetail),...(c.s.where?run('map',withDetail):[]),...(countryOf(c.s,{})?run('world',withDetail):[]),...(c.s.dates.length?run('timeline',withDetail):[])];}},
] as Pattern[]).map(p=>[p.id,p]));

const NAME=/^[a-z][a-z0-9_]{1,39}$/;
const SUFFIX:Record<string,string>={browse:'_list',detail:'_page',map:'_map',world:'_world',overview:'_overview',cards:'_cards',gallery:'_gallery',timeline:'_timeline',board:'_board',trend:'_trend',reader:'_reader',network:'_web',tree:'_tree',findings:'_findings',steady:'_steady',spread:'_spread',top:'_top',cross:'_cross'};
export async function library(db:Db,c:Caller,a:{q?:unknown;id?:unknown;class?:unknown}={}):Promise<Row>{
 const o=await import('./objects');
 if(a.id!==undefined&&a.id!==null&&a.id!==''){const p=PATTERNS[String(a.id)];if(!p)throw new Error('The library has no page "'+String(a.id)+'". page.library({}) lists them.');
  return {id:p.id,title:p.title,means:p.means,params:p.params.map(x=>({key:x.key,means:x.means,...(x.required?{required:true}:{})})),next:'page.install({id: "'+p.id+'", params: {class: "…"}, audience: "members", reason}) makes it.'};}
 const words=String(a.q||'').toLowerCase().split(/\s+/).filter(Boolean);
 // Told a class: which of the patterns fit it, and why the others do not.
 let shape:Shape|null=null;if(a.class!==undefined&&a.class!==null&&a.class!==''){const d=await o.describe(db as never,{writes:[],sees:[...c.sees],by:c.by},{name:String(a.class)}).catch(()=>null) as Row|null;if(!d||!NAME.test(String(a.class)))throw new Error('There is no class "'+String(a.class)+'" that you read.');shape=shapeOf(String(a.class),d as never);}
 const rows=Object.values(PATTERNS).filter(p=>!words.length||words.every(w=>(p.id+' '+p.title+' '+p.means).toLowerCase().includes(w)))
  .map(p=>{const lacks=shape?(p.needs?.(shape,{})||(p.params.some(x=>x.required&&x.key!=='class')?'It is told '+p.params.filter(x=>x.required&&x.key!=='class').map(x=>x.key).join(' and ')+'.':null)):undefined;
   return {id:p.id,title:p.title,means:p.means,params:p.params.map(x=>x.key+(x.required?'':'?')),...(shape?{fits:!lacks||lacks.startsWith('It is told'),...(lacks?{note:lacks}:{})}:{})};});
 return {total:rows.length,rows,next:'page.library({id: "…"}) shows one; page.library({class: "…"}) says which fit a class; page.install({id: "site", params: {class: "…"}, audience: "members", reason}) makes the pages.'};
}
export async function install(db:Db,c:Caller,a:{id?:unknown;params?:unknown;name?:unknown;audience?:unknown;renew?:unknown;reason?:unknown}):Promise<Row>{
 const o=await import('./objects');const p=PATTERNS[String(a.id||'')];if(!p)throw new Error('The library has no page "'+String(a.id||'')+'". page.library({}) lists them.');
 if(!c.writes.includes('io_out')&&!c.writes.includes('work'))throw new Error('Pages are kept by the way out; you write '+(c.writes.join(' and ')||'no layer')+'. Ask it with a request (emit request({to: "io_out", …})).');
 const given=(a.params&&typeof a.params==='object'&&!Array.isArray(a.params)?a.params:{}) as Row;
 const unknown=Object.keys(given).filter(k=>k!=='example'&&!p.params.some(x=>x.key===k));if(unknown.length)throw new Error('"'+p.id+'" is not told '+unknown.join(', ')+'. It is told: '+p.params.map(x=>x.key+(x.required?'':'?')+' ('+x.means+')').join(' ')+'.');
 const cls=String(given.class||'');if(!NAME.test(cls))throw new Error('"'+p.id+'" needs class: '+CLASS.means);
 const d=await o.describe(db as never,{writes:[],sees:['io_in','data','refine','io_out','audit','work'],by:c.by},{name:cls}).catch(()=>null) as Row|null;if(!d)throw new Error('There is no class "'+cls+'". class.list({}) lists the classes.');
 const s=shapeOf(cls,d as never);const have=['id',...s.fields.map(f=>f.key)];
 for(const x of p.params){if(x.key==='class')continue;const v=given[x.key];if(v===undefined||v===null||v===''){if(x.required)throw new Error('"'+p.id+'" needs '+x.key+': '+x.means);continue;}
  if(x.type==='number'){if(typeof v!=='number'||!(v>0))throw new Error(x.key+' is a number above zero (got '+JSON.stringify(v).slice(0,40)+'): '+x.means);continue;}
  if(typeof v!=='string'||!have.includes(v))throw new Error(x.key+': "'+cls+'" has no field "'+String(v)+'". It has: '+have.join(', ')+'.');
  const f=s.fields.find(y=>y.key===v);if(x.of&&x.of!=='any'&&f&&f.type!==x.of)throw new Error(x.key+': "'+v+'" is a field of type '+f.type+'; this is a field of type '+x.of+'.');}
 const lacks=p.needs?.(s,given);if(lacks)throw new Error('The page "'+p.id+'" does not fit: '+lacks+' page.library({class: "'+cls+'"}) says which pages fit it.');
 const audience=a.audience===undefined?'administrators':String(a.audience);
 const base=a.name===undefined?cls:String(a.name);if(!NAME.test(base)||base.length>30)throw new Error('name is a lowercase word (letters, digits, _), up to 30 letters: the pages are named after it.');
 const ids:Record<string,string>=Object.fromEntries(Object.entries(SUFFIX).map(([k,suf])=>[k,base+suf]));
 // One object to try the page of one object with: any the class holds.
 const any=((await o.list(db as never,{writes:[],sees:['io_in','data','refine','io_out','audit','work'],by:c.by},{class:cls,limit:1,fields:['id']} as never)) as {rows:Row[]}).rows[0];
 const example=String(given.example??any?.id??'example');
 // The page of one object of this class, if there is one already: lists and maps lead to it.
 const pages=(await db.query<{id:string;data:Row}>(`select id, data from objects where kind='page'`)).rows;const W:Record<string,number>={administrators:0,staff:1,members:2};
 const detail=pages.find(pg=>Array.isArray(pg.data.params)&&(pg.data.params as string[]).length===1&&(W[String(pg.data.audience||'administrators')]??0)>=(W[audience]??0)&&((pg.data.blocks||[]) as Row[]).some(b=>b&&b.class===cls&&b.where&&(b.where as Row).id==='$'+(pg.data.params as string[])[0]));
 // A bar leads on to the list of its class only when that list is there (made earlier, or made with it).
 const made=p.makes({s,p:{...given,example},detail:detail&&p.id!=='site'?detail.id:null,ids:pages.some(pg=>pg.id===ids.browse)?{...ids,browse_made:'yes'}:ids});
 const reason=String(a.reason||'').trim()||'from the page library: '+p.id;const out:Row[]=[];const exists=new Set(pages.map(pg=>pg.id));
 const clash=made.filter(m=>exists.has(m.id)).map(m=>m.id);if(clash.length&&a.renew!==true)throw new Error('There '+(clash.length>1?'are pages':'is a page')+' "'+clash.join('", "')+'" already. Name these otherwise ({name: "…"}), or lay '+(clash.length>1?'them':'it')+' out again as the library has '+(clash.length>1?'them':'it')+' ({renew: true}).');
 for(const m of made){const {id,...rest}=m;const data:Row={...rest,audience};
  if(exists.has(id)){await o.callTool(db as never,c,'page.update',{id,data,reason});out.push({id,title:rest.title,renewed:true});}
  else{await o.callTool(db as never,c,'page.create',{id,data,reason});out.push({id,title:rest.title,...(rest.params?{params:rest.params}:{})});}}
 // A page of one object made after the lists of its class: those lists do not lead to it yet, and their maker is told how they will.
 const one=made.find(m=>m.params?.length===1);const apart=one&&!detail?pages.filter(pg=>!made.some(m=>m.id===pg.id)&&((pg.data.blocks||[]) as Row[]).some(b=>b&&b.class===cls&&Array.isArray(b.fields)&&!b.open&&!b.where)).map(pg=>pg.id):[];
 return {made:out,audience,...(apart.length?{apart,note:'The pages '+apart.join(', ')+' list '+things(s)+' and were made before this one: their rows do not lead to it. Laid out again from the library ({renew: true}), or given {open: {page: "'+one!.id+'", param: "id"}} on their block, they do.'}:{}),next:'Each is an ordinary page: page.show({id}) shows it, page.update({id, data, reason}) changes it.'+(audience==='administrators'?' They are for administrators until given an audience: {audience: "staff"} or "members".':'')};
}
