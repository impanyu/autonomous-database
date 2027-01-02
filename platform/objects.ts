import type {Db as EntityDb} from './db';
import {installed,operationsFor,queuesOf} from './application';import {callerFor} from './layers';
// The object model. Everything the platform holds is an object of a class; a class is its fields (data), its actions
// (what can be done to its objects) and the messages its changes send. One set of general actions serves every class:
//   get · list · create · update · delete · history · restore
// Message-driven: the message queue is what holds the parts together. A message ("<class>.<event>", about an object)
// is sent by the platform on every write ("<class>.changed") or by hand (message.send); jobs — objects too — listen
// with their triggers. An approval is a yes/no field of the object that another layer fills in.
// A class's own actions are the platform's operations (operations.ts and what an application installs, each named "<class>.<action>") and the
// methods written in the class (its methods: scripts in the platform's language). A method is synchronous: it runs
// at once inside the caller's run and returns its value; it acts on one object ({id}) or, static, on the whole class.
// A job is a different thing: an asynchronous program of a layer, started by a timer, a message or by hand.
// A job script calls every one of them the same way: <class>.<action>({…}) — city.list({where: …}), resource.check({}),
// class.create({data: …}), message.send({topic: …}).
// Classes are objects too, of the class "class": an agent adds a class by creating one, and gets the general actions
// on it at once. Each class belongs to a layer: that layer writes it, the layers above read it.
// Every write names a reason and leaves a change record (object_changes: which fields, from what to what, who, why),
// kept for good unless the class says none. A record holds what each changed field was before; the task that made the
// change; when. From these: an object's history, a class as it was at any moment (get and list with at), and going
// back — one object to a version or a moment, a whole class to a moment, everything one task changed.
export {LAYERS,type Layer,type Caller} from './layers';export type {FieldType,Field,History,Kind} from './classes';
import {LAYERS,seenFrom,type Layer,type Caller} from './layers';import {KEY_READS} from './access';import type {FieldType,Field,History,Kind} from './classes';
const TYPES:FieldType[]=['text','number','date','flag','list','json','ref','place'];
// Who is acting: the layers it writes, the layers it reads, and its name for the change record.
// user: the call is made for an outside user, at the platform's exit: it reads what that user may read and changes
// what that user may write. seen: what this run has read so far — whatever it writes is readable by no more than that.
// readonly: the layer that called a method of another layer's class — inside it nothing is written.
type Row=Record<string,unknown>;
// Who may read an object: a list of users, or null for everyone. What comes of several objects is readable by those
// who may read all of them.
type Names=string[]|null;
const namesOf=(v:unknown):Names=>Array.isArray(v)?v.map(String):null;
const meet=(a:Names,b:Names):Names=>a===null?b:b===null?a:a.filter(x=>b.includes(x));
const within=(want:Names,have:Names)=>have===null||(want!==null&&want.every(x=>have.includes(x)));
const saw=(c:Caller,rows:(Row|null)[])=>{if(c.seen)for(const r of rows)if(r&&Array.isArray(r.readers))c.seen.readers=meet(c.seen.readers,namesOf(r.readers));};
// The classes a caller's layers reach, by name (change records and relations are of those classes only).
// The work of a layer is that layer's: one of io_in, refine and io_out reads its own queue (its agents' and its jobs')
// and the messages that caused it, and no other layer's — so what one of them does, or asks of the data layer, is not
// read by the others through the work layer. data, audit and work read every queue. (pool: a job's id, <layer>.<name>, or an agent's id.)
const unseen=(c:Caller):string[]=>LAYERS.filter(l=>!c.sees.includes(l));
async function queueSeen(x:{params:unknown[]},c:Caller,pool:string):Promise<string>{
 const others=LAYERS.filter(l=>!c.writes.includes(l)),q=queuesOf(await installed());
 x.params.push(others);const h=x.params.length;x.params.push(c.writes);const w=x.params.length;
 x.params.push([...new Set(others.map(l=>q[l]))].filter(p=>!c.writes.some(l=>q[l]===p)));const n=x.params.length;
 return `(not ${pool} = any($${n}::text[]) and not (position('.' in ${pool}) > 0 and split_part(${pool},'.',1) = any($${h}::text[]))
  and not exists (select 1 from objects ag where ag.kind='agent' and ag.id=${pool} and ag.data->'works_in' ?| $${h}::text[] and not ag.data->'works_in' ?| $${w}::text[]))`;
}
const kindsSeen=async(db:EntityDb,c:Caller):Promise<string[]>=>(await db.query<{name:string;layer:string;layer_field:string|null}>('select name, layer, layer_field from object_kinds')).rows.filter(k=>k.layer_field||c.sees.includes(k.layer as never)).map(k=>k.name);
// A write is the object and its change record — both or neither. (The message about it follows once they are kept.
// A class or a job changes more than its own row, by its own steps, and is not wrapped here.)
const atomic=<T>(db:EntityDb,k:Kind,fn:(q:EntityDb)=>Promise<T>):Promise<T>=>!k.table&&k.name!=='class'&&k.name!=='job'&&typeof (db as {tx?:unknown}).tx==='function'?(db as unknown as {tx:(f:(q:unknown)=>Promise<T>)=>Promise<T>}).tx(q=>fn(q as EntityDb)):fn(db);
// Who may change an object from outside its layer: those it names — or, when it names "everyone", any person signed in.
const namedTo=(writers:unknown,who:string|null|undefined):boolean=>!!who&&Array.isArray(writers)&&((writers as unknown[]).map(String).includes(who)||(writers as unknown[]).includes('everyone'));
const mayUserRead=(c:Caller,r:Row)=>!c.user||!Array.isArray(r.readers)||r.readers.map(String).includes(c.user);
function listOf(v:unknown,what:string):Names{
 if(v===null||v==='everyone')return null;
 if(!Array.isArray(v)||v.length>1000||v.some(x=>typeof x!=='string'||!x||x.length>120))throw new Error(what+' is a list of user ids'+(what==='readers'?', or "everyone"':'')+'.');
 return [...new Set(v as string[])];
}
const NAME=/^[a-z][a-z0-9_]{0,39}$/,ID=/^[A-Za-z0-9][A-Za-z0-9_.:\-]{0,119}$/;

// ───────────── the platform's own classes ─────────────
const fl=(key:string,type:FieldType,means:string,more:Partial<Field>={}):Field=>({key,type,means,...more});
// The classes the platform itself is made of. An application's own classes are installed (platform/application.ts).
const PLATFORM:Record<string,Kind>={
 // The agents: who works in which layer and which messages wake them. An administrative class, kept by the manager.
 layer:{name:'layer',layer:'work',title:'Layer',means:'A layer of the platform: what it is for, what it writes, the agent that works in it. The source layer, the analysis and the presentation layer (io_in, refine, io_out) read themselves, the data layer, and the audit and work layers — never each other; data, audit and work read every layer. Kept by the platform.',origin:'platform',history:'none',writable:false,
  fields:[fl('does','text','What the layer is for.'),fl('writes','text','What it may write: its own layer, or every layer.'),fl('agent','text','The agent that works in it.')]},
 agent:{name:'agent',layer:'work',title:'Agent',means:'An agent of the platform: the layers it works in, what it is there for, and the messages it listens to. A message it listens to is put in its queue when it is sent; a burst of changes of one class is one piece of work, its objects listed in payload.objects (200 at most, then another begins). An agent has no timer: a program with one sends it a request. Kept by the work (manager) layer.',origin:'platform',history:'full',writable:true,
  fields:[fl('works_in','list','The layers it works in: it writes these, and reads what they reach.',{required:true}),fl('does','text','What it is there for.'),
   fl('listens','list','The messages it listens to, for example ["city.changed", "page.reviewed"]: named messages of classes its layers can read.'),fl('status','text','active or paused: a paused agent takes no work and gets no messages.'),fl('workers','number','How many pieces of work it does at the same time (1 to 4; default 1).')]},
 // The people and programs that use the platform from outside. Kept by the manager; a user's keys are not objects
 // (platform/access.ts keeps them, hashed).
 user:{name:'user',layer:'work',title:'User',means:'A person or program that uses the platform: its name and its role. admin: works in every layer, like the manager. A layer\'s name (io_in, data, refine, io_out, audit): works in that layer. member: comes in from outside and gets what it may read. Kept by the work (manager) layer.',origin:'platform',history:'full',writable:true,
  fields:[fl('name','text','Who it is.',{required:true}),fl('role','text','admin, member, or the layer it works in.',{required:true}),fl('status','text','active or suspended: a suspended user is refused.')]},
 // Where data comes from outside (platform/sources.ts), and how a class is filled from it (platform/feeds.ts).
 source:{name:'source',layer:'io_in',title:'Source',means:'A place outside that data is asked from: its address, the licence its data may be used under, and its operations — each a described way of asking it for a table. A source only knows how to be asked (source.ask); which class its rows become is said by a feed, in the data layer. trial: asked freely, feeds take 200 rows at a time; on: needs its licence said; off: not asked.',origin:'platform',history:'full',writable:true,
  fields:[fl('title','text','What it is, a few words.',{searchable:true}),fl('base','text','The address its operations start from, https://… — an address only, no key in it.',{required:true}),fl('licence','text','Under what terms its data may be used; needed to turn it on.'),fl('terms','text','What its terms allow, in a sentence.'),fl('publisher','text','Who publishes it.',{searchable:true}),fl('docs','text','Where it is documented (a link).'),fl('coverage','text','What it covers.',{searchable:true}),fl('updates','text','How often it changes.'),fl('first_hand','flag','The publisher\'s own data (not a copy of another source).'),fl('copy_of','text','The source it copies, when it is a copy.'),fl('check','json','A small real call and what it must give: {"operation": "…", "args": {…}, "expect": {"minRows": 1, "fields": ["…"]}}.'),
   fl('status','text','trial, on or off.'),fl('per_user','flag','Yes: it holds what belongs to a user and is asked with that user\'s own key, through a connection (connection.connect); the address may name a setting of the account, https://{shop}.example.com.'),fl('account_settings','list','For a source asked per user: what else a user says of their account when connecting, beside what the address names — ["database", "user", "port?"]; a "?" marks what may be left out.'),fl('sign_in','json','For a source asked per user that is connected by signing in there (OAuth 2): {"authorize": "https://…", "token": "https://…", "scopes": ["…"], "write_scopes": ["…"] (leave to write there, asked for with the rest), "client_id": "NAME_OF_THE_KEY", "client_secret": "NAME_OF_THE_KEY"} — the names of keys kept where the platform is started. Also "secret_in": "header" where the source wants the id and secret as HTTP Basic ("json" where it wants the request as a JSON object), and "takes": {"realm": "realmId"} for settings of the account the source itself gives when it sends the user back.'),fl('key_name','text','The name of the key it needs; the value is kept where the process is started.'),fl('key_in','text','Where the key goes: "header:Authorization Bearer", "header:X-Api-Key", "query:api_key".'),
   fl('pace_ms','number','The least time between two requests to it, in milliseconds (default 1000).'),fl('fresh_s','number','How long an answer is used again before asking anew, in seconds (default 300).'),
   fl('operations','json','{"<name>": {"path": "/things/{id}", "params": [{"name": "id", "required": true, "means": "…"}], "rows": "data.items", "means": "What it gives"}} — what is answered is read as it is (JSON, CSV, XML, a page, a workbook, a PDF, a Word file, a zip); say which part with "table", "sheet", "entry", "read": "text"|"links", and how the next page is asked with "pages"'),fl('note','text','What to know about it.')]},
 connection:{name:'connection',layer:'io_in',title:'Connection',means:'A user\'s own account at a source that is asked per user (their shop, their drive): whose it is and since when. Its key is kept sealed and never shown. Made by connection.connect({source, secret}), ended by connection.disconnect({id}); what is asked through it is that user\'s alone to read.',origin:'platform',history:'full',writable:true,
  fields:[fl('shared_with','list','Who else reads what comes through it: user ids, or ["everyone"] (a business\'s own shop or database). Said by its user alone (connection.share).'),fl('source','ref','The source the account is at.',{required:true,ref:'source'}),fl('user','text','Whose account it is.',{required:true}),fl('writers','list','The programs that may write through it (send its user\'s files to that drive): program ids. Said by its user alone (connection.let_write).'),fl('settings','json','Plain names of the account the address needs: {"shop": "my-shop"}.'),fl('status','text','on, or off: ended.'),fl('origin','text','The address the key was given for: it is sent nowhere else.'),fl('connected_at','date','When the key was last given.'),fl('note','text','What to know about it.')]},
 feed:{name:'feed',layer:'data',title:'Feed',means:'How a class gets data: from a source — which operation is asked, with what parameters — or from what the refinery worked out (from: a class of the refine layer); which column is which field (map: field ← column), which column names the object (key), and how often. What comes in from outside and what is worked out both enter the data layer this one way, and only from the data layer is anything shown. A class may have several feeds; running one makes the objects not there, changes those that differ and leaves the rest (feed.run), and every change says the source it came from.',origin:'platform',history:'full',writable:true,
  fields:[fl('class','text','The class it fills.',{required:true}),fl('source','ref','The source it asks.',{ref:'source'}),fl('operation','text','Which of the source\'s operations.'),fl('from','text','Instead of a source: the class of the refinery whose objects it takes (their fields are the columns; a part of a json field is named "detail.slope").'),fl('where','json','With from: which of its objects, as list takes it: {"kind": "trend"}.'),fl('removes','flag','With from: yes — objects of the class that are no longer among what it takes are deleted (for a class this feed alone fills).'),fl('params','json','The parameters it asks with: {"year": 2026}.'),
   fl('map','json','Field ← column, where the names differ: {"name": "title"}.'),fl('key','text','The column that names each object; found by itself when one column is filled and different in every row.'),fl('match','text','When the source names things otherwise: the field the key column is matched against (the objects must be there).'),fl('create','flag','No: it only adds to objects that are there (another feed makes them).'),fl('connection','ref','For a source asked per user: whose account is asked. What it takes in is that user\'s alone to read, and each object is named after them. Left out, the feed is a pattern: every account connected at the source gets a feed of its own ("<feed>.<user>"), when it connects and whenever the pattern runs.',{ref:'connection'}),fl('refs','json','A ref the source gives by a code: {"country": {"by": "iso2"}} finds the country whose iso2 is the value.'),fl('every','text','How often it runs: "30m", "6h", "1d"; left out, it runs by hand.'),fl('status','text','on, or off: it does not run by itself (feed.run still runs it by hand).'),fl('note','text','What to know about it.')]},
 // A relation said in so many words (platform/find.ts): two objects of any classes and how they are related. A ref
 // field says a relation a class always has; a link says one nobody foresaw. Both are found the same way (related).
 link:{name:'link',layer:'data',title:'Link',means:'A relation between two objects, said in so many words: from "<class>:<id>" to "<class>:<id>", and how they are related (rel). Use a ref field for a relation every object of a class has; a link for one nobody foresaw. <class>.related({id}) finds both.',origin:'platform',history:'full',writable:true,
  fields:[fl('from','text','The object it starts from, "<class>:<id>".',{required:true}),fl('to','text','The object it points to, "<class>:<id>".',{required:true}),fl('rel','text','How they are related, a lowercase word: fits, supplied_by, same_as …'),fl('note','text','Why, or where it is said.')]},
 // What people say about an object (platform/notes.ts): read and written through comment.of / comment.add / comment.remove.
 comment:{name:'comment',layer:'data',title:'Comment',means:'What someone said about an object: which object (about: "<class>:<id>"), the words, and who said them. Whoever may read the object reads and adds its comments (comment.of({about}), comment.add({about, text})); a comment is taken back by the one who said it or an administrator (comment.remove({id})).',origin:'platform',history:'full',writable:true,
  fields:[fl('about','text','The object it is about, "<class>:<id>".',{required:true}),fl('text','text','What is said.',{required:true,long:true}),fl('by','text','Who said it (a user id).')]},
 // A file someone sent (platform/import.ts): its bytes are in the file store, this object names them.
 file:{name:'file',layer:'io_in',title:'File',means:'A file that came in: its name, the key of its bytes in the file store, its size, and what kind of table it holds if any. The source layer keeps it; the data layer decides what it becomes (file.inspect, then <class>.import). A person\'s own files have an owner and sit in folders (file.browse, file.find): a folder is a file with no bytes, and where a file sits is said by its parent.',origin:'platform',history:'full',writable:true,
  fields:[fl('name','text','The file\'s name as it was sent.',{required:true,searchable:true}),fl('key','text','The key of its bytes in the file store (the hash of its content): every file has one, a folder none.'),fl('size','number','Its size in bytes.'),fl('format','text','csv, json or jsonl when it holds a table.'),fl('rows','number','How many rows it holds, when it holds a table.'),fl('note','text','What it is, in a few words.',{searchable:true}),
   fl('words','text','The different words of its content, when it is a text (txt, md, csv, json, html, xml…; the first 20,000): what file.list({q: "…"}) finds it by. Left out of list unless named in fields.',{searchable:true,long:true}),
   fl('owner','text','Whose it is (a user id), when it is a person\'s own; left out for what the source layer took in.'),fl('parent','text','The folder it sits in (the id of a file that is a folder); left out at the top.'),fl('folder','flag','Yes: it is a folder — it holds files and has no bytes.'),
   fl('trashed','date','When it was put in the bin; left out while it is in use.'),fl('shared','list','Who else reads it: user ids, or ["members"] for everyone signed in. A shared folder shares what is in it.'),fl('from','text','How it came: upload, page, source or made.'),
   fl('out','json','Where it was sent to be worked on, when it was: {drive, id, rev, url, at, version} — the drive, the file there, and which version went (file.send, file.fetch).'),fl('stays','flag','Yes: it is not sent out of the platform, nor is anything in it when it is a folder (file.stay).')]},
 // What the platform runs on (platform/resources.ts): the database, the file store, the models, the connections to outside.
 resource:{name:'resource',layer:'work',title:'Resource',means:'Something the platform runs on: a database, a file store, a model, a connection to outside — what it is, where it is, what it can do, how full it is, and whether it is used. The platform writes down what it actually runs on and reads it again on a timer; an administrator decides status, limit and note. A resource never holds a secret: it names the key it needs. Kept by the work (manager) layer.',origin:'platform',history:'full',writable:true,
  fields:[fl('kind','text','database, files, model, connection, browser (a Chromium run for this machine with remote debugging on, where: its address — for pages that show nothing until their scripts have run), outlet (where word is sent out, to a fixed place: provider slack, discord or webhook with key_name naming the address to post to; or provider email with where the mail server, key_name its password, settings {"from": "…", "to": ["…"]}; limit {"per_day": 50}), or tools (a server of tools outside, spoken to in MCP: where is its https address, key_name its key if it needs one, settings {"allow": ["tool", …]} the tools that may be called, when not all).',{required:true}),fl('provider','text','What provides it, for example PostgreSQL or a folder on a disk.'),fl('where','text','Where it is — the place only, never a name and password.'),
   fl('can','list','What it can do, for example relational, keyword search, vector search.'),fl('status','text','on or off. One that holds what is in use cannot be turned off: its content is moved first.'),fl('limit','json','The most it may hold or spend, for example {"bytes": 50000000000} or {"per_day_usd": 10}.'),
   fl('sign_in','json','For a source asked per user that is connected by signing in there (OAuth 2): {"authorize": "https://…", "token": "https://…", "scopes": ["…"], "client_id": "NAME_OF_THE_KEY", "client_secret": "NAME_OF_THE_KEY"} — the names of keys kept where the platform is started.'),fl('key_name','text','The name of the key it needs; the value is kept where the process is started.'),fl('serves','list','For a model: what it is used for — extract, see, embed, think. The models serving a purpose are tried in their order.'),fl('settings','json','For a model: {"model": "<its name at that address>", "order": 1}.'),fl('reading','json','The last reading: reachable, used, a problem if there was one.'),fl('checked_at','date','When it was last read.'),fl('note','text','An administrator\'s note.')]},
 // The administrators' pages the manager keeps: each is a tab of the admin page, drawn by the platform from its blocks.
 component:{name:'component',layer:'io_out',title:'Component',means:'A way of drawing one block of a page — a table, a chart, cards, a timeline, a map, a form…: each says what it suits (fits) and what it must be told (needs); a block names one with show and tells it with "with". A component holds no content and no other component: what is shown, and how several are laid out together, is the page\'s. They are the platform\'s own: listed and searched here, not made or changed.',origin:'platform',history:'full',writable:true,
  fields:[fl('title','text','Its name, a few words.',{required:true}),fl('means','text','What it shows, one sentence.'),fl('fits','text','What it suits: the kind of data and the question it answers.'),fl('also','text','What it is also called, in other words and languages: what a search for it may say.'),fl('kind','text','drawn: every component is a way of drawing (kept so that a list narrowed by it answers as before).'),
   fl('needs','json','What "with" must say — [{"key": "x", "what": "column", "required": true, "means": "…"}].'),fl('example','json','One block that works.')]},
 page:{name:'page',layer:'io_out',title:'Page',means:'What people are shown: a title and blocks, each block one read of a class (a list, or counts by group) drawn as a table, which the reader may search and narrow where the block allows. The presentation layer keeps it; the platform draws it (the console\'s Pages) and reads for whoever opens it. audience says who may open it: administrators, staff (everyone who works in a layer) or members (everyone signed in); a page for staff or members shows classes of the data layer and of the presentation layer, never what is administrative.',origin:'platform',history:'full',writable:true,
  fields:[fl('title','text','The page\'s name, a few words.',{required:true}),fl('means','text','What a reader learns here, one sentence shown under the title.'),fl('audience','text','Who may open it: administrators (when left out), staff, or members.'),fl('order','number','Where it sits among the pages (smaller first).'),fl('params','list','Names a visit fills in (from the address, or from the link that led here): "$name" stands wherever the value goes — in where, in a title, even as the class. One page then serves every object of a kind.'),fl('example','json','For a page with params: one visit that works, {"id": "d1"} — the page is checked with it.'),fl('layout','text','How its blocks are laid out: scroll (one under the other; the default), tabs (one at a time, by title), slides (one at a time, in order — a presentation) or grid (side by side on 12 columns, each block as wide as its span, wrapping).'),
   fl('blocks','json','The page\'s parts, 1 to 12 (more inside containers): [{"title":"Find a drug","class":"drug","fields":["name","ingredient","maker"],"search":true,"filters":["form"],"sort":"name","limit":50}] or with counts: {"title":"Drugs by form","class":"drug","group":["form"],"agg":{"n":"count"}}. In where, "$today" is the day the page is opened ({"due":{"gte":"$today"}}). where, fields, sort, limit, group and agg are those of list; a date may be given as "-1d", "-6h", "-30m" (that long ago). A block is drawn as a table unless show names another component — numbers, bar, column, stacked, line, area, pie, scatter, heatmap, ranking, progress, list, cards, record, compare, tags, timeline, calendar, board, gallery, image, video, audio, document, files, map, density, clusters, track, shapes, scatter3d, model, text — told which columns to draw with "with": {"show": "bar", "with": {"x": "<field>", "y": "<field>"}}; component.list({}) says what each suits and needs. A page is a tree: a block may be a container, which holds other blocks and shows nothing of its own — {"show": "grid", "title": …, "span": …, "blocks": [ …blocks… ]}, with show one of grid (its blocks side by side on 12 columns, wrapping), tabs (one at a time, by title), slides (one at a time, in order), card (a titled frame, its blocks on a grid), side (the first block to one side, the rest beside it) or fold (closed until opened). A container holds 1 to 12 blocks — reads, words, or containers again, up to 4 deep; a page shows up to 40 blocks in all. Any block may say its width, "span": 1 to 12 (twelfths of what holds it; drawn inside a container, or when the layout of the page is grid); left out, it takes what suits its component — a figure alone 3, a gauge or a pie 4, a chart 6, a table, a map or a form 12. Blocks are numbered in the order they are read, through the containers: that number is what page.show({block}), page.enter and the "block" of a link name. A page is a template: with params (names a visit fills in) and "$name" where a value goes, one page serves every object of a kind — a link leads to it with {"page": …, "param": "id"}, and open: {"page": …, "param": "id"} makes each whole row lead there. Its title may hold {name}: that field of the first row of its first block. A block may be words alone, written into the page: {"title": "Summary", "text": "…"} — paragraphs, "# headings", "- lists", "| tables |", and links [words](page:<page id>) or [words](https://…). "links": {"<field>": {"page": "<page id>", "filter": "<field that page is narrowed by>"}} makes a value lead on to another page. search: true lets the reader type words (the class has a text field; one marked searchable is found by whole words, best match first); filters are fields the reader may narrow by. Each block is tried when the page is saved.',{required:true})]},
 job:{name:'job',layer:'work',layerField:'layer',title:'Program',means:'An asynchronous program of a layer (its class is named job): a stored script started by a timer, a message or by hand; each run leaves a report. (What a class\'s objects can do is a method, written in the class.)',origin:'platform',history:'full',writable:true,
  table:{name:'jobs',key:['id']},fields:[fl('id','text','"<layer>.<name>".',{required:true}),fl('layer','text','The layer it belongs to.'),fl('title','text','What it does.'),fl('description','text','More about it.'),
   fl('script','text','The job script.',{required:true}),fl('triggers','json','When it runs: [{"every":"1h"}], [{"on":"topic"}], [] = by hand or as an action.'),fl('status','text','active or paused.'),
   fl('owner','text','platform, project, or the agent that wrote it.'),
   fl('last_run_at','date','Last run.'),fl('last_status','text','How the last run ended.')]},
 task:{name:'task',layer:'work',title:'Reply',means:'The reply to one message, for one recipient. A message is a request; delivered, it makes one reply per recipient — open at first (queued, running, waiting), then filled with the result, or failed, or cancelled (a promise kept or not). Whoever sent the message waits for the reply or cancels it by its id. In a queue: what it is, about which object, who asked, how it ended. Every recipient has one queue: an agent, a job (pool is the job\'s id; each of its runs is one piece of work, its result the run\'s report) or the administrators ("admin"). Only a message makes one: a request, a message listened to, and also a timer that came due (the platform\'s clock sends it, topic "timer") and a run by hand (whoever ran it sends it, topic "manual") — each is written as a message, named in messages. Written by the platform.',origin:'platform',history:'none',writable:false,
  table:{name:'work_tasks',key:['id']},fields:[fl('id','text','The piece of work.'),fl('kind','text','What kind of work (message: a request or a message listened to; timer and manual: a job started by its timer or by hand).'),fl('pool','text','Whose queue it is in: an agent, a job (layer.name) or admin.'),fl('target','text','The object it is about.'),fl('priority','number','0 to 100.'),
   fl('status','text','queued, running, done, failed, returned or cancelled (also: a run cut off by a restart, a message that expired).'),fl('payload','json','What was asked.'),fl('messages','json','The numbers of the messages that caused it (message.get); several when they were merged while it waited.'),fl('requested_by','text','Who asked.'),fl('result','json','What the agent returned; for a job, the run\'s report (ok, returned, error, stopped, log).'),fl('created_at','date','Asked.'),fl('started_at','date','Started.'),fl('finished_at','date','Ended.')]},
 message:{name:'message',layer:'work',title:'Message',means:'What was sent, once per sending: who sent it, its topic, the object it is about, its content. The router turns it into a task in the queue of each recipient (none when nobody listens); a task names the messages that caused it. Written by the platform when something is sent (message.send, a request, a timer, a change, a result).',origin:'platform',history:'none',writable:false,
  table:{name:'messages',key:['id']},fields:[fl('id','number','Its number.'),fl('topic','text','Its topic.'),fl('about','text','The object it is about.'),{...fl('from','text','Who sent it.'),column:'sender'},fl('body','json','Its content.'),fl('priority','number','0 to 100.'),fl('at','date','When.')]},
 change:{name:'change',layer:'work',title:'Change record',means:'One change to one object: which fields, from what to what, who, why. Written by the platform only.',origin:'platform',history:'none',writable:false,
  table:{name:'object_changes',key:['n']},fields:[fl('n','number','Its number.'),fl('kind','text','The class.'),fl('object_id','text','The object.'),fl('version','number','The version this change made.'),
   fl('action','text','create, update, delete or restore.'),fl('changes','json','Per field: from, to.'),fl('by','text','Who.'),fl('reason','text','Why.'),fl('at','date','When.')]},
};
// The class of classes.
const META:Kind={name:'class',layer:'work',layerField:'layer',title:'Class',means:'A class of objects: its layer, its fields, how much history it keeps. Create one to add a class; its objects get the general actions at once.',origin:'platform',history:'full',writable:true,
 fields:[fl('name','text','The class name (lowercase, underscores).',{required:true}),fl('layer','text','The layer that owns it: '+LAYERS.join(', ')+'.',{required:true}),fl('title','text','Its name for people.'),
  fl('means','text','What its objects are and what belongs in it (its scope).'),fl('fields','json','[{key, type: text|number|date|flag|list|json|ref, means, label (the words shown for it), required, unique, ref: "<class>" for type ref}]. A yes/no field another layer fills in (an approval, say): {key: "approved", type: "flag", by: "<the layer that writes it>", means, needed_for: ["<action>", …]} — only that layer sets it (<class>.update), it is cleared when the object changes, and the platform refuses an action in needed_for on an object where it is not true. A layer may add such a field of its own to any class it reads; only that layer changes or removes it.',{required:true}),
  fl('history','text','full (every change is kept; default) or none.'),
  fl('entries','text','members: the people who use the platform may add objects of their own to it (a note, a request, an answer to a form) — each is theirs to read and change. Left out: only its layer adds to it.'),
  fl('extends','text','The class it extends, if any: it has that class\'s fields and methods too, and adds its own (a method of the same name replaces the inherited one). Set when the class is made.'),
  fl('methods','json','Its methods: [{name: "scale", means: "…", script: "<script>", static: false}]. Called as <class>.scale({id, …}): the script runs at once and its return value is the result. It gets args.id, args.this (the object\'s fields; null when there is no such object) and the other arguments; static: true is a method of the whole class (no id). A method runs with the rights of its class\'s layer, and every layer that can read the class may call it — it is how a class lets others act on its objects.')]};

const ownKind=(r:Row):Kind=>({name:String(r.name),layer:r.layer as Layer,title:String(r.title),means:String(r.means),origin:r.origin==='platform'?'platform':'agent',fields:(r.fields as Field[])||[],history:r.history as History,
 ...(r.storage?{table:r.storage as Kind['table']}:{}),...(r.layer_field?{layerField:String(r.layer_field)}:{}),writable:r.writable!==false,...(r.parent?{parent:String(r.parent)}:{}),...(r.entries==='members'?{entries:'members' as const}:{})});
const KIND_COLS='name, layer, title, means, fields, history, parent, origin, storage, writable, layer_field, entries';
// Every class is a row of the class table. The platform's own are written there when a process first reads a class
// (from the definitions beside their native methods, above), and only when they differ from what is there.
let seeded:Promise<void>|null=null;
const seed=(db:EntityDb):Promise<void>=>seeded??=(async()=>{let seq=0;const own=[META,...Object.values(PLATFORM),...Object.values((await installed()).classes)];
 for(const k of own)await db.query(`insert into object_kinds(name,layer,title,means,fields,history,owner,updated_by,origin,storage,writable,layer_field,seq)
   values ($1,$2,$3,$4,$5::jsonb,$6,'platform','platform','platform',$7::jsonb,$8,$9,$10)
   on conflict (name) do update set layer=excluded.layer, title=excluded.title, means=excluded.means, fields=excluded.fields, history=excluded.history, origin='platform', storage=excluded.storage, writable=excluded.writable, layer_field=excluded.layer_field, seq=excluded.seq, parent=null, updated_at=now()
   where (object_kinds.layer, object_kinds.title, object_kinds.means, object_kinds.fields, object_kinds.history, object_kinds.origin, object_kinds.storage, object_kinds.writable, object_kinds.layer_field, object_kinds.seq)
    is distinct from (excluded.layer, excluded.title, excluded.means, excluded.fields, excluded.history, 'platform', excluded.storage, excluded.writable, excluded.layer_field, excluded.seq)`,
  [k.name,k.layer,k.title,k.means,JSON.stringify(k.fields),k.history,k.table?JSON.stringify(k.table):null,k.writable,k.layerField||null,++seq]);
 // A platform class the code no longer has is no longer a class.
 await db.query(`delete from object_kinds where origin='platform' and not (name = any($1::text[]))`,[own.map(k=>k.name)]);
})().catch(e=>{seeded=null;throw e;});
// One of the platform's own classes, or null.
const platformKind=async(db:EntityDb,name:string):Promise<Kind|null>=>{const k=await kindOf(db,name);return k&&k.origin==='platform'?k:null;};
// A class that extends another has the other's fields too (its own come after; a class extends one class).
const withParent=(k:Kind,p:Kind|null|undefined):Kind=>p?{...k,fields:[...p.fields.filter(f=>!k.fields.some(x=>x.key===f.key)),...k.fields]}:k;
export async function kindOf(db:EntityDb,name:string,depth=0):Promise<Kind|null>{
 await seed(db);
 const r=(await db.query<Row>('select '+KIND_COLS+' from object_kinds where name=$1',[name])).rows[0];if(!r)return null;
 const k=ownKind(r);return k.parent&&depth<5?withParent(k,await kindOf(db,k.parent,depth+1)):k;
}
export async function allKinds(db:EntityDb):Promise<Kind[]>{
 await seed(db);
 const rows=(await db.query<Row>('select '+KIND_COLS+" from object_kinds order by (origin<>'platform'), seq, name")).rows.map(ownKind);
 const own=rows.filter(k=>k.origin==='agent');
 const by=new Map<string,Kind>(rows.map(k=>[k.name,k]));
 const full=(k:Kind,d=0):Kind=>k.parent&&d<5&&by.get(k.parent)?withParent(k,full(by.get(k.parent)!,d+1)):k;
 return [...rows.filter(k=>k.origin==='platform'),...own.map(k=>full(k))];
}
const classOf=(tool:string)=>tool.split('.')[0],actionOf=(tool:string)=>tool.split('.').slice(1).join('.');
async function need(db:EntityDb,name:unknown):Promise<Kind>{
 const k=await kindOf(db,String(name||''));if(!k)throw new Error('No class "'+String(name||'')+'". class.list({}) lists the classes.');return k;
}
// A layer reads what it reaches: itself and the data layer (layers.ts seenFrom).
const sees=(c:Caller,layer:string)=>c.sees.includes(layer);
const noReach=(layer:string,c:Caller)=>!c.writes.length?'the '+layer+' layer is not open to members: a member reads what the presentation layer (the io_out layer) offers.':'The '+layer+' layer is not reached from '+c.writes.join(' and ')+': layers meet only in the data layer. Read what you need from the data layer, or ask that layer with a message.'; // the same words as app/jobs/programs.ts noReach
function mayRead(c:Caller,k:Kind){if(!k.layerField&&!sees(c,k.layer))throw new Error('Class "'+k.name+'": '+noReach(k.layer,c));}
// Another layer's things are read, not written: a method called from another layer runs without writing.
function noWrite(c:Caller){if(c.readonly===KEY_READS)throw new Error('This key only reads: it changes nothing. Use a key of the same user that is not read-only.');if(c.readonly)throw new Error('This was called from the '+c.readonly+' layer, which reads this layer and does not write it: a method that writes is not called from another layer. Send a message and let this layer act on it.');}
function mayWrite(c:Caller,k:Kind,layer:string){
 noWrite(c);
 if(!k.writable)throw new Error('Objects of class "'+k.name+'" are written by the platform\'s own programs'+(k.name==='change'?'':' and that class\'s own actions (class.get({id: "'+k.name+'"}) lists them)')+', not by create, update or delete.');
 if(k.layerField&&!LAYERS.includes(layer as Layer))throw new Error('A '+k.name+' is named "<layer>.<name>", for example "data.restock": "'+layer+'" is not a layer ('+LAYERS.join(', ')+').');
 if(!c.writes.length)throw new Error('Class "'+k.name+'" is written by the '+layer+' layer. From outside you change only the objects that name you among their writers.');
 if(!c.writes.includes(layer))throw new Error('Class "'+k.name+'"'+(k.layerField?' object':'')+' belongs to the '+layer+' layer; you write '+c.writes.join(' and ')+'. Ask that layer with a request (emit request({to: "'+layer+'", …})).');
}

// ───────────── reading ─────────────
const qi=(s:string)=>'"'+s.replace(/"/g,'')+'"';
const colTypes=new Map<string,Map<string,string>>();
async function columns(db:EntityDb,table:string){
 let m=colTypes.get(table);
 if(!m){m=new Map((await db.query<{c:string;t:string}>(`select column_name c, udt_name t from information_schema.columns where table_schema='public' and table_name=$1`,[table])).rows.map(r=>[r.c,r.t]));if(m.size)colTypes.set(table,m);}
 return m;
}
const CASTS=new Set(['text','uuid','int2','int4','int8','float4','float8','numeric','bool','timestamptz','timestamp','date']);
// The fields of a generic object that are columns of their own.
// Who reads and who changes an object is said beside its data, not in it: a field of that name would look like the
// setting and be none (a page that lets people change a row would then refuse them).
const ACL_FIELD=(key:string):string=>'"'+key+'" is not a field: every object already says who '+(key==='readers'?'reads':'may change')+' it, beside its data — <class>.create({id, data: {…}, '+key+': '+(key==='readers'?'["amy"] or "everyone"':'["amy"] or "everyone" (any person signed in)')+', reason}), and the same in update. Leave the field out.';
const OWN:Field[]=[fl('id','text','The object id.'),fl('version','number','Its version.'),fl('created_at','date','When created.'),fl('updated_at','date','Last change.'),fl('updated_by','text','Who changed it last.')];
type Ctx={k:Kind;cols:Map<string,string>|null;params:unknown[];checked?:Mark[];nearest?:string};
function fieldOf(x:Ctx,key:string):{f:Field;sql:string;cast:string}{
 const k=x.k;
 // A yes/no field another layer fills in: true while it was set on the object as it is now.
 const m=x.checked?.find(m=>m.name===key);
 if(m){const t=k.table?qi(k.table.name):'objects';
  const id=k.table?(k.table.key.length>1?`concat_ws('|', ${k.table.key.map(c=>t+'.'+qi(c)+'::text').join(', ')})`:`${t}.${qi(k.table.key[0])}::text`):'objects.id';
  const fresh=k.table?(x.cols?.has('updated_at')?` and m.at >= ${t}."updated_at"`:''):' and m.version = objects.version';
  return {f:asField(m),sql:`exists(select 1 from object_marks m where m.kind = '${k.name}' and m.object_id = ${id} and m.mark = '${key}'${fresh})`,cast:'bool'};}
 if(k.table){
  const f=k.fields.find(f=>f.key===key);const col=f&&(f.column||f.key);const t=col&&x.cols?.get(col);
  if(!f||!t)throw new Error('Class "'+k.name+'" has no field "'+key+'". Its fields: '+k.fields.filter(f=>x.cols?.has(f.column||f.key)).map(f=>f.key).join(', ')+'.');
  return {f,sql:qi(col!),cast:CASTS.has(t)?t:''};
 }
 const own=OWN.find(f=>f.key===key);if(own)return {f:own,sql:qi(key),cast:own.type==='number'?'int4':own.type==='date'?'timestamptz':'text'};
 const f=k.fields.find(f=>f.key===key);if(!f)throw new Error('Class "'+k.name+'" has no field "'+key+'". Its fields: id, '+k.fields.map(f=>f.key).join(', ')+'.');
 const j=`data->'${key}'`,t=`data->>'${key}'`;
 return f.type==='number'?{f,sql:`(case when jsonb_typeof(${j})='number' then (${t})::float8 end)`,cast:'float8'}:f.type==='flag'?{f,sql:`(case when jsonb_typeof(${j})='boolean' then (${t})::boolean end)`,cast:'bool'}
  :f.type==='list'||f.type==='json'||f.type==='place'?{f,sql:j,cast:''}:{f,sql:t,cast:'text'};
}
export const GENERAL=['get','list','create','update','delete','history','restore','import','related'];
const OPS_=['eq','ne','gt','gte','lt','lte','in','contains','prefix','empty'];
// A place: {lat, lon} in degrees (or "lat,lon", as a file or a source gives it).
function placeOf(v:unknown):{lat:number;lon:number}|null{
 const m=typeof v==='string'?/^\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(v):null;const o=(m?{lat:Number(m[1]),lon:Number(m[2])}:v&&typeof v==='object'&&!Array.isArray(v)?v:{}) as Row;
 const lat=o.lat,lon=o.lon??o.lng;if(typeof lat!=='number'||typeof lon!=='number'||!(lat>=-90&&lat<=90&&lon>=-180&&lon<=180))return null;return {lat,lon};
}
function cond(x:Ctx,where:unknown):string{
 if(where===undefined||where===null)return 'true';
 if(typeof where!=='object'||Array.isArray(where))throw new Error('where is an object: {field: value} or {field: {gt: 5}}; operators: '+OPS_.join(', ')+'; {or: [{…}, {…}]} for alternatives.');
 const parts:string[]=[];const p=(v:unknown)=>{x.params.push(v);return '$'+x.params.length;};
 for(const [key,raw] of Object.entries(where as Row)){
  if(key==='or'){if(!Array.isArray(raw)||!raw.length)throw new Error('or is a list of conditions.');parts.push('('+raw.map(w=>cond(x,w)).join(' or ')+')');continue;}
  const {f,sql,cast}=fieldOf(x,key);
  const ops:Row=raw!==null&&typeof raw==='object'&&!Array.isArray(raw)?raw as Row:{eq:raw};
  for(const [op,v] of Object.entries(ops)){
   const complex=f.type==='json'||f.type==='list'||f.type==='place';
   if(op==='empty'){const e=complex&&!x.k.table?`(${sql} is null or ${sql} in ('null'::jsonb,'[]'::jsonb,'{}'::jsonb))`:cast==='text'||!cast?`(${sql} is null or ${sql}::text = '')`:`${sql} is null`;parts.push(v?e:'not '+e);continue;}
   if(op==='contains'&&f.type==='list'&&!x.k.table){parts.push(`${sql} @> ${p(JSON.stringify([v]))}::jsonb`);continue;}
   // A place is found by how far it is: within {lat, lon, km} of a point (the great-circle distance); nearest first.
   if(op==='within'&&f.type==='place'&&!x.k.table){const w=(v&&typeof v==='object'?v:{}) as Row;const at=placeOf(w),km=Number(w.km);
    if(!at||!(km>0&&km<=20038))throw new Error('within is a point and a distance: {'+key+': {within: {lat: 48.85, lon: 2.35, km: 10}}} (km above 0, up to 20,038 — half way round).');
    const la=p(at.lat),lo=p(at.lon),d=`(12742*asin(sqrt(power(sin(radians(((${sql}->>'lat')::float8-${la}::float8)/2)),2)+cos(radians(${la}::float8))*cos(radians((${sql}->>'lat')::float8))*power(sin(radians(((${sql}->>'lon')::float8-${lo}::float8)/2)),2))))`;
    parts.push(`(jsonb_typeof(${sql})='object' and ${d} <= ${p(km)}::float8)`);x.nearest??=d;continue;}
   if(complex)throw new Error('Field "'+key+'" is a '+f.type+': it can be tested with empty'+(f.type==='list'&&!x.k.table?' and contains':f.type==='place'?' and within ({lat, lon, km})':'')+' only.');
   const val=(v:unknown)=>{
    if(v!==null&&typeof v==='object')throw new Error('"'+key+'" is compared with one value (a text, a number, true or false), not a list or an object.');
    if((cast==='float8'||cast==='int4'||cast==='int8'||cast==='numeric')&&(typeof v!=='number'||!Number.isFinite(v))&&!(typeof v==='string'&&/^-?\d+(\.\d+)?$/.test(v)))throw new Error('"'+key+'" is a number: compare it with a number (got '+JSON.stringify(v).slice(0,40)+').');
    if(cast==='bool'&&typeof v!=='boolean')throw new Error('"'+key+'" is true or false.');
    return cast?`${p(f.type==='date'?ago(v)??(x.k.table?v:isoDate(v,key)):v)}::${cast}`:`${p(String(v))}::text`;};const lhs=cast?sql:sql+'::text';
   if(op==='eq'||op==='ne'){parts.push(v===null?`${sql} is ${op==='eq'?'':'not '}null`:op==='eq'?`${lhs} = ${val(v)}`:`${lhs} is distinct from ${val(v)}`);continue;}
   if(op==='in'){if(!Array.isArray(v)||!v.length||v.length>500)throw new Error('in takes a list of 1 to 500 values.');parts.push(`${lhs} in (${v.map(val).join(', ')})`);continue;}
   if(op==='gt'||op==='gte'||op==='lt'||op==='lte'){parts.push(`${lhs} ${({gt:'>',gte:'>=',lt:'<',lte:'<='})[op]} ${val(v)}`);continue;}
   if(op==='contains'||op==='prefix'){parts.push(`${sql}::text ilike ${p((op==='contains'?'%':'')+String(v).replace(/[\\%_]/g,m=>'\\'+m)+'%')}`);continue;}
   throw new Error('Unknown operator "'+op+'" on "'+key+'". Operators: '+OPS_.join(', ')+'.');
  }
 }
 return parts.length?parts.join(' and '):'true';
}
// A date may be said as a time ago: "-1d", "-6h", "-30m".
function ago(v:unknown):string|null{const m=/^-(\d{1,4})(m|h|d)$/.exec(String(v??''));return m?new Date(Date.now()-Number(m[1])*({m:60_000,h:3600_000,d:86400_000})[m[2] as 'm'|'h'|'d']).toISOString():null;}
const ISO=/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
function isoDate(v:unknown,key:string):string{
 const s=v instanceof Date?v.toISOString():String(v??'').trim();const m=ISO.exec(s);
 const d=m?new Date(s.length===10?s+'T00:00:00Z':m[1]?s.replace(' ','T'):s.replace(' ','T')+'Z'):new Date(NaN);
 if(m){const day=s.slice(0,10),probe=new Date(day+'T00:00:00Z');if(Number.isNaN(probe.getTime())||probe.toISOString().slice(0,10)!==day)throw new Error('"'+key+'": there is no such day as '+day+'.');}
 if(Number.isNaN(d.getTime()))throw new Error('"'+key+'" is a date written year first: 2026-01-31 or 2026-01-31T12:00:00Z (without a zone it is read as UTC)'+(key==='at'?', or how long ago: -30m, -2h, -7d':'')+'.');
 return d.toISOString();}
async function ctxOf(db:EntityDb,k:Kind):Promise<Ctx&{from:string;base:string}>{
 const checked=await checkedFields(db,k);
 if(k.table){const cols=await columns(db,k.table.name);const params:unknown[]=[];
  const base=Object.entries(k.table.filter||{}).map(([c,v])=>{params.push(v);return `${qi(c)} = $${params.length}`;}).join(' and ')||'true';
  return {k,cols,params,checked,from:qi(k.table.name),base};}
 return {k,cols:null,params:[k.name],checked,from:'objects',base:'kind = $1'};
}
const idOf=(k:Kind,r:Row)=>k.table?k.table.key.map(c=>String(r[c]??'')).join('|'):String(r.id);
const iso=(v:unknown)=>v instanceof Date?v.toISOString():v;
// brief: a list leaves out the fields that are long by nature (the words of a file) unless they are asked for by name.
function shape(k:Kind,r:Row,only?:string[],brief=false):Row{
 if(k.table){const o:Row={id:idOf(k,r)};for(const f of k.fields){const c=f.column||f.key;if(c in r&&(!only||only.includes(f.key)))o[f.key]=iso(r[c]);}return o;}
 const data=(r.data as Row)||{};const o:Row={id:r.id,version:r.version,updated_at:iso(r.updated_at),updated_by:r.updated_by,...(Array.isArray(r.readers)?{readers:r.readers}:{}),...(Array.isArray(r.writers)&&r.writers.length?{writers:r.writers}:{})};
 for(const f of k.fields)if(f.key in data&&(only?only.includes(f.key):!(f.long&&brief)))o[f.key]=data[f.key];
 // when it was created is told when asked for by name: it is one of an object's own columns, like updated_at
 if(only?.includes('created_at')&&r.created_at!==undefined&&r.created_at!==null)o.created_at=iso(r.created_at);
 return o;
}
function keyCond(x:Ctx,id:string):string{
 const k=x.k;if(!k.table){x.params.push(id);return 'id = $'+x.params.length;}
 const parts=k.table.key.length>1?id.split('|'):[id];if(parts.length!==k.table.key.length)throw new Error('An id of class "'+k.name+'" is '+k.table.key.join('|')+'.');
 return k.table.key.map((c,i)=>{const t=x.cols?.get(c)||'text';x.params.push(parts[i]);return CASTS.has(t)?`${qi(c)} = $${x.params.length}::${t}`:`${qi(c)}::text = $${x.params.length}`;}).join(' and ');
}
async function readOne(db:EntityDb,k:Kind,id:string):Promise<Row|null>{
 const x=await ctxOf(db,k);const where=keyCond(x,id);
 try{return (await db.query<Row>(`select * from ${x.from} where ${x.base} and ${where} limit 1`,x.params)).rows[0]||null;}
 catch(e){if(/invalid input syntax/.test(String((e as Error).message)))return null;throw e;}
}

// A class as its users see it: fields, what may be done, its own actions.
export async function describe(db:EntityDb,c:Caller,a:{name?:string}):Promise<unknown>{
 const {operations:OPS}=await installed();
 const methods=await allMethods(db);const ownMethods=new Map((await db.query<{name:string;methods:Method[]}>(`select name, methods from class_wiring where methods <> '[]'::jsonb`)).rows.map(r=>[r.name,r.methods]));
 const actions=(name:string)=>[
  ...Object.entries(OPS).filter(([op])=>classOf(op)===name).map(([op,o])=>({action:actionOf(op),does:o.title,on:o.id==='required'?'one object ({id})':o.id==='optional'?'one object ({id}) or the whole class':'the whole class',by:'platform',layer:o.layer})),
  ...(methods.get(name)||[]).map(m=>({action:m.name,does:m.means,on:m.static?'the whole class':'one object ({id})',by:'method',params:m.params||[],script:bodyOf(m),...(m.static?{static:true}:{}),...(ownMethods.get(name)?.some(x=>x.name===m.name)?{}:{inherited:true})}))];
 if(!a.name){
  const kinds=(await allKinds(db)).filter(k=>k.layerField||sees(c,k.layer));
  return {messages:MESSAGE_KINDS,
   classes:kinds.map(k=>({class:k.name,layer:k.layerField?'(each object names its layer)':k.layer,is:k.title,means:k.means.slice(0,160),by:k.origin,actions:actions(k.name).map(x=>x.action)})),
   general:'On every class: get, list, history; on classes you write: create, update, delete, restore; plus each class\'s own actions. The past: get and list take at ("-1d" or a date) and give the class as it was then; restore({id, version}) or restore({id, at}) puts one object back, restore({at}) without id the whole class, task.undo({id}) everything one task changed. In a job script: <class>.<action>({…}), for example city.list({where: {…}}) or source.check({}). class.get({id: "<class>"}) gives a class\'s fields and actions.',
   you:{write:c.writes,read:c.sees}};
 }
 const k=await need(db,a.name);mayRead(c,k);
 const n=k.table?null:k.name==='class'?null:Number((await db.query<{n:number}>('select count(*)::int n from objects where kind=$1',[k.name])).rows[0]?.n||0);
 const shownOn=k.name==='page'?[]:await pagesOf(db,c,[k.name]);
 return {class:k.name,layer:k.layerField?'each object names its layer ('+k.layerField+')':k.layer,is:k.title,means:k.means,by:k.origin,...(shownOn.length?{pages:shownOn}:{}),
  fields:[...(k.table||k.name==='class'?[]:[{key:'id',type:'text',means:'The object id (given at create, or assigned).'}]),...k.fields.map(f=>({key:f.key,type:f.type,...(f.label?{label:f.label}:{}),...(f.ref?{ref:f.ref}:{}),...(f.required?{required:true}:{}),...(f.unique?{unique:true}:{}),...(f.indexed?{indexed:true}:{}),...(f.searchable?{searchable:true}:{}),...(f.semantic?{semantic:true}:{}),means:f.means||''})),...(await checkedFields(db,k)).map(asField)],
  general:{read:['get','list','history','related'],write:k.writable?(k.layerField||c.writes.includes(k.layer)?['create','update','delete','restore','import']:[]):[]},
  history:k.history,...(k.entries?{entries:k.entries}:{}),...(n===null?{}:{objects:n}),...(await listeners(db,k)),actions:actions(k.name).map(x=>({...x,call:k.name+'.'+x.action+'({…})'})),
  call:'In a job script: '+k.name+'.list({where: {…}}), '+k.name+'.get({id: "…"})'+(k.writable?', '+k.name+'.create({id: "…", data: {…}, reason: "…"}), '+k.name+'.update({id, data, reason}), '+k.name+'.delete({id, reason}) (many at once: {where: {…}} in place of id; {dry: true} only counts), '+k.name+'.restore({id, version, reason})':'')+', '+k.name+'.history({id}).'};
}
export async function get(db:EntityDb,c:Caller,a:{class?:string;id?:string;at?:unknown}):Promise<unknown>{
 const k=await need(db,a.class);mayRead(c,k);const id=String(a.id??'');
 if(a.at!==undefined&&a.at!==null){const x=await ctxOf(db,k);const t=asOf(x,k,c,a.at);x.params.push(id);
  const r=(await db.query<Row>(`select * from ${x.from} where id = $${x.params.length}`,x.params)).rows[0];if(!r)return null;
  const o=shape(k,r);delete o.version;delete o.updated_at;delete o.updated_by;return {...o,as_at:t};}
 if(k.name==='class')return describe(db,c,{name:id});
 if((k.name==='task'||k.name==='message')&&unseen(c).length)return ((await list(db,c,{class:k.name,where:{id:k.name==='message'?Number(id):id},limit:1})) as {rows:Row[]}).rows[0]??null;
 const r=await readOne(db,k,id);if(!r||(k.layerField&&!sees(c,String((k.table?r:(r.data as Row)||{})[k.layerField]))))return null;
 if(k.name==='change'){if(!(await kindsSeen(db,c)).includes(String(r.kind)))return null;
  if(c.seen)saw(c,(await db.query<Row>('select readers from objects where kind=$1 and id=$2 and readers is not null',[String(r.kind),String(r.object_id)])).rows);}
 if(!mayUserRead(c,r))return null;saw(c,[r]);
 return {...shape(k,r),...((await checkedOf(db,k,[r])).get(idOf(k,r))||{})};
}
// Every change to an object of a class is announced as "<class>.changed"; the jobs that listen to it.
const onOf=async(db:EntityDb)=>(await db.query<{id:string;triggers:{on?:string}[]}>(`select id, triggers from jobs where status='active' and triggers::text like '%"on"%'`)).rows;
async function listeners(db:EntityDb,k:Kind){
 const on=await onOf(db);const who=(t:string)=>on.filter(j=>j.triggers.some(x=>x.on===t)).map(j=>j.id);
 return {messages:[{message:k.name+'.changed',means:'An object was created, updated or deleted.',sent:'by the platform, on every write that someone listens to',listened_to_by:who(k.name+'.changed')},
   ],
  listening:'A job listens with triggers [{"on": "<message>"}]: it runs once for a burst and gets the objects in args.message.targets.'};
}
// The whole wiring: every message, who sends it, which jobs listen — and what does not connect.
export async function messageMap(db:EntityDb):Promise<unknown>{
 const topics=new Map<string,{sent_by:string;means:string;listeners:string[]}>();
 const at=(t:string)=>{if(!topics.has(t))topics.set(t,{sent_by:'',means:'',listeners:[]});return topics.get(t)!;};
 const FIXED=await fixedMessages();for(const [t,m] of Object.entries(FIXED))Object.assign(at(t),{sent_by:m.class+' (platform)',means:m.means});
 for(const j of await onOf(db))for(const t of j.triggers)if(t.on)at(t.on).listeners.push(j.id);
 const {workKinds:KINDS}=await installed();const problems:string[]=[],unheard:string[]=[];
 for(const [t,v] of topics){
  if(!v.sent_by){
   if(t.endsWith('.changed')&&await kindOf(db,t.slice(0,-8)))Object.assign(v,{sent_by:t.slice(0,-8)+' (every write that someone listens to)',means:'An object was created, updated or deleted.'});
   else if(KINDS[t])Object.assign(v,{sent_by:'whoever asks for this work',means:'A kind of work.'});
   else if(!t.endsWith('.*'))problems.push('"'+t+'" is listened to but cannot be sent: there is no such kind of message.');}
  if(v.sent_by&&!v.listeners.length&&!FIXED[t])unheard.push(t);}
 return {messages:[...topics.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([topic,v])=>({topic,...v})),problems,unheard};
}
const AGG=['count','sum','avg','min','max'];
export type ListArgs={class?:string;at?:unknown;where?:unknown;q?:string;near?:string;sort?:unknown;limit?:number;offset?:number;fields?:unknown;count?:boolean;group?:unknown;agg?:unknown};
export async function list(db:EntityDb,c:Caller,a:ListArgs):Promise<unknown>{
 const k=await need(db,a.class);mayRead(c,k);
 if(k.name==='class'){const w=(a.where||{}) as Row;const all=((await describe(db,c,{})) as {classes:Row[]}).classes;
  const rows=all.filter(r=>(!w.layer||r.layer===w.layer)&&(!w.by||r.by===w.by)&&(!a.q||(String(r.class)+' '+String(r.is)+' '+String(r.means)).toLowerCase().includes(String(a.q).toLowerCase())));return {rows,total:rows.length};}
 const x=await ctxOf(db,k);const asAt=a.at!==undefined&&a.at!==null?asOf(x,k,c,a.at):null;const conds=[x.base,cond(x,a.where)];
 if(c.user&&!k.table){x.params.push(c.user);conds.push(`(readers is null or readers ? $${x.params.length})`);}
 if(k.layerField){x.params.push(c.sees);conds.push(`${fieldOf(x,k.layerField).sql} = any($${x.params.length}::text[])`);}
 // Found by words: a class with fields marked searchable is asked through its word index (every word, the last by its
 // start), best match first; any other class by looking for the text inside its text fields.
 let rank='';const find=await import('./find');const words=a.q&&!asAt&&!k.table&&k.name!=='class'&&find.isSearchable(k.fields)?find.wordsOf(String(a.q)):null;   // (the word index is of now: the past is searched as text)
 if(words){x.params.push(words);const n=x.params.length;conds.push(`exists (select 1 from object_search s where s.kind = objects.kind and s.id = objects.id and s.tsv @@ to_tsquery('simple', $${n}))`);
  rank=`(select ts_rank(s.tsv, to_tsquery('simple', $${n})) from object_search s where s.kind = objects.kind and s.id = objects.id) desc`;}
 // Found by meaning: nearest first, among the objects that have a vector; with no model to read the question, by its words.
 let nearNote='';
 if(a.near&&String(a.near).trim()&&!k.table&&k.name!=='class'){
  if(!k.fields.some(f=>f.semantic))throw new Error('Class "'+k.name+'" has no field marked semantic to be found by meaning.');
  const vec=await find.queryVector(db,c,String(a.near));
  if(vec){x.params.push(vec);const n=x.params.length;conds.push('exists (select 1 from object_vectors v where v.kind = objects.kind and v.id = objects.id)');
   rank=`(select ${find.NEAR_SQL('$'+n)} from object_vectors v where v.kind = objects.kind and v.id = objects.id) desc nulls last`;}
  else{nearNote='No model serves "embed": found by the words instead.';const w=find.wordsOf(String(a.near));
   if(w&&find.isSearchable(k.fields)){x.params.push(w.replace(/ & /g,' | '));const n=x.params.length;conds.push(`exists (select 1 from object_search s where s.kind = objects.kind and s.id = objects.id and s.tsv @@ to_tsquery('simple', $${n}))`);
    rank=`(select ts_rank(s.tsv, to_tsquery('simple', $${n})) from object_search s where s.kind = objects.kind and s.id = objects.id) desc`;}
   else if(!a.q)(a as ListArgs).q=String(a.near);}
 }
 if(!words&&a.q&&String(a.q).trim()){const texts=k.fields.filter(f=>f.type==='text'&&(!k.table||x.cols?.has(f.column||f.key)));
  if(!texts.length)throw new Error('Class "'+k.name+'" has no text field to search with q.');
  x.params.push('%'+String(a.q).trim().replace(/[\\%_]/g,m=>'\\'+m)+'%');const n=x.params.length;
  conds.push('('+[...(k.table?[]:['id']),...texts.map(f=>fieldOf(x,f.key).sql)].map(s=>`${s}::text ilike $${n}`).join(' or ')+')');}
 // change records are of the classes the caller's layers reach, and of no others
 if(k.name==='change'){x.params.push(await kindsSeen(db,c));conds.push(`kind = any($${x.params.length}::text[])`);}
 // (and what one asked for oneself is one's own to read, wherever it waits)
 if(k.name==='task'&&unseen(c).length){x.params.push(c.by);const me=x.params.length;conds.push('('+await queueSeen(x,c,'work_tasks.pool')+' or requested_by = $'+me+')');}
 if(k.name==='message'&&unseen(c).length){x.params.push(c.by);const me=x.params.length;conds.push('(sender = $'+me+` or exists (select 1 from work_tasks t where t.messages @> to_jsonb(messages.id) and ${await queueSeen(x,c,'t.pool')}))`);}
 const where=conds.join(' and ');
 const names=(v:unknown,what:string):string[]=>{if(v===undefined||v===null)return [];if(!Array.isArray(v)||v.some(s=>typeof s!=='string'))throw new Error(what+' is a list of field names.');return v as string[];};
 // A group is a field, or a date field by its week, month or year: "placed:month" gives the column placed_month ("2026-03").
 const asked=names(a.group,'group');const group=asked.map(g=>g.replace(/:(week|month|year)$/,'_$1'));
 if(group.length||a.agg){
  const sel:string[]=[];const gs=asked.map((g,i)=>{const m=/^(.+):(week|month|year)$/.exec(g);if(!m){const s=fieldOf(x,g).sql;sel.push(`${s} as ${qi(g)}`);return s;}
   const f=fieldOf(x,m[1]);if(f.f.type!=='date')throw new Error('"'+g+'": only a date field is grouped by its '+m[2]+'; "'+m[1]+'" is '+f.f.type+'.');
   // a week is named by its Monday ("2026-11-02"), so weeks sort and read as dates
   const s=m[2]==='week'?`(case when (${f.sql})::text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then to_char(date_trunc('week', left((${f.sql})::text, 10)::date), 'YYYY-MM-DD') end)`:`left((${f.sql})::text, ${m[2]==='month'?7:4})`;sel.push(`${s} as ${qi(group[i])}`);return s;});
  const agg=(a.agg&&typeof a.agg==='object'&&!Array.isArray(a.agg)?a.agg:{n:'count'}) as Record<string,unknown>;
  for(const [as,spec] of Object.entries(agg)){
   if(!NAME.test(as))throw new Error('agg names are lowercase words: {total: "sum:population"}.');
   if(group.includes(as))throw new Error('"'+as+'" is a column of the group already: give the aggregate another name, {n: "count"}.');
   const [fn,field]=String(spec).split(':');
   // one sum over another, for the whole group: a rate taken of the totals (clicks over impressions), not an average of each row's rate; empty where the lower sum is zero
   if(fn==='ratio'||fn==='percent'){const m=/^([^/]+)\/([^/]+)$/.exec(field||'');if(!m)throw new Error('A '+fn+' is one number field over another: {rate: "'+fn+':clicks/impressions"}.');
    const [t,u]=[fieldOf(x,m[1]),fieldOf(x,m[2])];for(const f of [t,u])if(f.f.type!=='number')throw new Error(fn+' needs number fields; "'+f.f.key+'" is '+f.f.type+'.');
    const both=`filter (where (${t.sql}) is not null and (${u.sql}) is not null)`;   // only rows that hold both: a row with one of them missing would bend the rate
    sel.push(`round((${fn==='percent'?'100*':''}sum(${t.sql}) ${both}/nullif(sum(${u.sql}) ${both},0))::numeric, ${fn==='percent'?4:6})::float8 as ${qi(as)}`);continue;}
   if(!AGG.includes(fn))throw new Error('agg is {name: "count"}, {name: "sum:field"} or {name: "ratio:field/field"}; functions: '+AGG.join(', ')+', ratio, percent (a ratio times 100).');
   if(fn==='count'&&!field){sel.push(`count(*)::int as ${qi(as)}`);continue;}
   const f=fieldOf(x,field||'');if((fn==='sum'||fn==='avg')&&f.f.type!=='number')throw new Error(fn+' needs a number field; "'+field+'" is '+f.f.type+'.');
   if((fn==='min'||fn==='max')&&(f.f.type==='json'||f.f.type==='list'||f.f.type==='place'))throw new Error(fn+' is of a text, a number or a date; "'+field+'" is a '+f.f.type+'.');
   sel.push(fn==='count'?`count(${f.sql})::int as ${qi(as)}`:fn==='sum'||fn==='avg'?`round(${fn}(${f.sql})::numeric, 9)::float8 as ${qi(as)}`:`${fn}(${f.sql}) as ${qi(as)}`);
  }
  const lim=Math.min(500,Math.max(1,Number(a.limit)||100)),off=Math.min(2_000_000_000,Math.max(0,Math.floor(Number(a.offset)||0)));
  // sorted by what the rows have: a group or one of the aggregates ("-n": most first); by the groups otherwise
  const cols=[...group,...Object.keys(agg)];const order=(Array.isArray(a.sort)?a.sort:a.sort?[a.sort]:[]).map(s=>{const t=String(s),desc=t.startsWith('-'),name=desc?t.slice(1):t;
   if(!cols.includes(name))throw new Error('A grouped list is sorted by its own columns ('+cols.join(', ')+'); "'+name+'" is not one.');return qi(name)+(desc?' desc nulls last':'');});
  for(const g of group)if(!order.some(o=>o.startsWith(qi(g))))order.push(qi(g));
  if(c.seen&&!k.table)saw(c,(await db.query<Row>(`select distinct readers from objects where ${where} and readers is not null limit 500`,x.params)).rows);
  const rows=(await db.query<Row>(`select ${sel.join(', ')} from ${x.from} where ${where}${gs.length?' group by '+gs.join(', '):''}${order.length?' order by '+order.join(', '):''} limit ${lim+1} offset ${off}`,x.params)).rows;
  return {rows:rows.slice(0,lim).map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,iso(v)]))),...(rows.length>lim?{more:true}:{})};
 }
 const sort=names(typeof a.sort==='string'?[a.sort]:a.sort,'sort').map(s=>{const desc=s.startsWith('-');const f=fieldOf(x,desc?s.slice(1):s);
  if(f.f.type==='json'||f.f.type==='list'||f.f.type==='place')throw new Error('Cannot sort by "'+s+'" (a '+f.f.type+')'+(f.f.type==='place'?': a list with within is nearest first.':'.'));return f.sql+(desc?' desc nulls last':' asc nulls last');});
 // Whatever the order asked for, the object's own id settles ties: pages of a listing (offset) then never repeat or drop a row.
 const tie=k.table?k.table.key.map(qi).join(', '):'id';
 const order=sort.length?sort.join(', ')+', '+tie:x.nearest?x.nearest+', '+tie:rank?rank+', updated_at desc, '+tie:k.table?tie:'updated_at desc, '+tie;
 const only=names(a.fields,'fields');for(const f of only)if(f!=='id')fieldOf(x,f);
 const lim=Math.min(500,Math.max(1,Number(a.limit)||50)),offs=Math.min(2_000_000_000,Math.max(0,Math.floor(Number(a.offset)||0)));
 const raw=(await db.query<Row>(`select * from ${x.from} where ${where} order by ${order} limit ${lim+1} offset ${offs}`,x.params)).rows;const full=raw.length>lim;if(full)raw.length=lim;const set=await checkedOf(db,k,raw);saw(c,raw);
 if(k.name==='change'&&c.seen&&raw.length)saw(c,(await db.query<Row>(`select distinct o.readers from objects o join unnest($1::text[],$2::text[]) as t(kind,id) on o.kind=t.kind and o.id=t.id where o.readers is not null`,[raw.map(r=>String(r.kind)),raw.map(r=>String(r.object_id))])).rows);
 const rows=raw.map(r=>({...shape(k,r,only.length?only:undefined,true),...Object.fromEntries(Object.entries(set.get(idOf(k,r))||{}).filter(([f])=>!only.length||only.includes(f)))}));
 const out:Row={rows};if(nearNote)out.note=nearNote;if(asAt){out.as_at=asAt;for(const r of rows){delete r.version;delete r.updated_at;delete r.updated_by;}}if(full)out.more='offset: '+(offs+lim);
 if(a.count)out.total=Number((await db.query<{n:number}>(`select count(*)::int n from ${x.from} where ${where}`,x.params)).rows[0]?.n||0);
 return out;
}

// ───────────── writing ─────────────
// How each writable class is stored: read the current state, save a new one, remove it.
type Acl={readers:Names;writers:string[]};
type Store={read(db:EntityDb,id:string):Promise<Row|null>;save(db:EntityDb,id:string,data:Row,cur:Row|null,by:string,version:number,acl?:Acl):Promise<void>;remove(db:EntityDb,id:string):Promise<void>;layer?(data:Row):string};
const genericStore=(k:Kind):Store=>({
 ...(k.layerField?{layer:(d:Row)=>String(d[k.layerField!]||'')}:{}),
 read:async(db,id)=>{const r=(await db.query<Row>('select data, version, readers, writers from objects where kind=$1 and id=$2',[k.name,id])).rows[0];return r?{...(r.data as Row),__version:r.version,__readers:r.readers,__writers:r.writers}:null;},
 save:async(db,id,data,cur,by,version,acl)=>{
  const rd=acl&&acl.readers!==null?JSON.stringify(acl.readers):null,wr=JSON.stringify(acl?.writers||[]);
  if(!cur){await db.query(`insert into objects(kind,id,data,version,created_by,updated_by,readers,writers) values ($1,$2,$3::jsonb,$4,$5,$5,$6::jsonb,$7::jsonb)`,[k.name,id,JSON.stringify(data),version,by,rd,wr]);return;}
  const r=await db.query(`update objects set data=$3::jsonb, version=$4, updated_by=$5, updated_at=now(), readers=$7::jsonb, writers=$8::jsonb where kind=$1 and id=$2 and version=$6 returning id`,[k.name,id,JSON.stringify(data),version,by,cur.__version,rd,wr]);
  if(!r.rows.length)throw new Error('"'+id+'" was changed by someone else at the same moment; read it again and retry.');},
 remove:async(db,id)=>{await db.query('delete from objects where kind=$1 and id=$2',[k.name,id]);},
});
const classStore:Store={
 read:async(db,id)=>{const ms=await readMethods(db,id);const wiring={...(ms.length?{methods:ms}:{})};const extra=(await readChecked(db,id)).map(asField);
  const p=await platformKind(db,id);if(p)return {name:id,layer:p.layerField?'work':p.layer,title:p.title,means:p.means,fields:[...p.fields,...extra],history:p.history,...wiring};
  const r=(await db.query<Row>('select layer, title, means, fields, history, entries, parent as "extends" from object_kinds where name=$1',[id])).rows[0];if(r&&!r.extends)delete r.extends;if(r&&!r.entries)delete r.entries;return r?{name:id,...r,fields:[...((r.fields as Field[])||[]),...extra],...wiring}:null;},
 layer:d=>String(d.layer||''),
 save:async(db,id,data,cur,by)=>{
  if(!NAME.test(id))throw new Error('A class name is 2 to 40 lowercase letters, digits or underscores, starting with a letter.');
  const own=await platformKind(db,id);
  if(own){ // One of the platform's own classes: only what it listens to and sends can be changed.
   const marks=checkedIn(data.fields,id,own.fields.map(f=>f.key));void by;
   for(const f of ['layer','title','means','history'])if(!same(data[f],cur?.[f]))throw new Error('"'+id+'" is one of the platform\'s own classes: only its methods and the yes/no fields another layer fills in (by) can be added or changed.');
   if(!same(plain(data.fields),plain(cur?.fields)))throw new Error('"'+id+'" is one of the platform\'s own classes: its own fields stay as they are; send them unchanged and add only fields with by.');
   await saveChecked(db,id,marks,await methodsIn(db,own,data.methods));return;}
  if(!LAYERS.includes(data.layer as Layer))throw new Error('layer is one of '+LAYERS.join(', ')+'.');
  if(cur&&cur.layer!==data.layer)throw new Error('A class does not move to another layer.');
  const history=String(data.history||'full')==='none'?'none':'full';if(data.history&&!['full','limited','none'].includes(String(data.history)))throw new Error('history is full or none.');
  if(data.entries!==undefined&&data.entries!==null&&data.entries!==''&&data.entries!=='members')throw new Error('entries is "members" (the people who use the platform may add objects of their own to this class), or left out.');
  const entries=data.entries==='members'?'members':null;
  if(entries&&data.layer!=='data')throw new Error('Only a class of the data layer takes entries from members.');
  const parent=data.extends?String(data.extends):null;
  if(cur&&String(cur.extends||'')!==String(parent||''))throw new Error('What a class extends is set when it is made and does not change.');
  const pk=parent?await kindOf(db,parent):null;
  if(parent){
   if(!pk||pk.layerField||parent===id)throw new Error('extends: no class "'+parent+'" to extend.');
   if(pk.origin==='platform')throw new Error('"'+parent+'" is one of the platform\'s own classes and is not extended.'+(parent==='message'?' The kinds of message are fixed: class.list({}) lists them.':''));
   if(!callerFor(data.layer as Layer,'').sees.includes(pk.layer))throw new Error('Class "'+parent+'" belongs to the '+pk.layer+' layer, which the '+String(data.layer)+' layer cannot read: it cannot be extended from there.');}
  const all=data.fields;if(!Array.isArray(all))throw new Error('fields is a list of 1 to 150 fields: [{key, type, means}].');
  const fields=(all as Row[]).filter(f=>!isChecked(f));if((!fields.length&&!pk)||fields.length>150)throw new Error('fields is a list of 1 to 150 fields: [{key, type, means}].');
  const seen=new Set<string>();const clean:Field[]=[];
  for(const raw of fields as Row[]){
   if(raw?.needed_for!==undefined&&raw?.needed_for!==null)throw new Error('Field "'+String(raw?.key||'')+'": needed_for belongs to a yes/no field that names who fills it in (by: "<layer>").');
   const key=String(raw?.key||''),type=String(raw?.type||'text') as FieldType;
   if(key==='readers'||key==='writers')throw new Error(ACL_FIELD(key));
   if(!NAME.test(key)||OWN.some(o=>o.key===key))throw new Error('Field key "'+key+'": 2 to 40 lowercase letters, digits or underscores, and not one of id, version, created_at, updated_at, updated_by.');
   if(seen.has(key))throw new Error('Field "'+key+'" is named twice.');seen.add(key);
   if(pk?.fields.some(f=>f.key===key))throw new Error('Field "'+key+'" comes from "'+parent+'", the class this one extends; leave it out.');
   if(!TYPES.includes(type))throw new Error('Field "'+key+'": type is one of '+TYPES.join(', ')+'.');
   if(type==='ref'){const to=String(raw.ref||'');if(to!==id&&!await kindOf(db,to))throw new Error('Field "'+key+'" is a ref: name the class it points to with ref (no class "'+to+'").');}
   if(raw.unique&&(type==='json'||type==='list'||type==='place'))throw new Error('Field "'+key+'": a '+type+' cannot be unique.');
   if(raw.indexed&&(type==='json'||type==='list'||type==='place'))throw new Error('Field "'+key+'": a '+type+' cannot be indexed (indexed is for what is filtered and sorted by).');
   if((raw.searchable||raw.semantic)&&type!=='text'&&type!=='list')throw new Error('Field "'+key+'": searchable and semantic are for texts (and lists of words).');
   if(raw.label!==undefined&&raw.label!==null&&(typeof raw.label!=='string'||!raw.label.trim()||raw.label.length>60||/[\n\r]/.test(raw.label)))throw new Error('Field "'+key+'": label is the words shown for the field, 1 to 60 characters on one line.');
   clean.push({key,type,means:String(raw.means||'').slice(0,500),...(raw.label?{label:String(raw.label).trim()}:{}),...(raw.required?{required:true}:{}),...(raw.unique?{unique:true}:{}),...(raw.indexed?{indexed:true}:{}),...(raw.searchable?{searchable:true}:{}),...(raw.semantic?{semantic:true}:{}),...(type==='ref'?{ref:String(raw.ref)}:{})});
  }
  // A class with objects changes where its objects allow it: a field is removed, or changes its type, once no object
  // (of the class or of one that extends it) holds a value in it; it becomes required once every object has one.
  if(cur){const filled=async(key:string,has:boolean)=>Number((await db.query<{n:number}>(`with recursive k(name) as (select $1::text union select o.name from object_kinds o join k on o.parent=k.name)
     select count(*)::int n from objects where kind in (select name from k) and ${has?"coalesce(data->>$2,'')<>''":"coalesce(data->>$2,'')=''"}`,[id,key])).rows[0]?.n||0);
   const empty=(key:string)=>id+'.update({where: {'+key+': {empty: false}}, data: {'+key+': null}, reason: "…"})';
   for(const old of ((cur.fields as Field[])||[]).filter(f=>!f.by)){const now=clean.find(f=>f.key===old.key);if(now&&now.type===old.type)continue;
    const n=await filled(old.key,true);if(!n)continue;
    throw new Error('Field "'+old.key+'" '+(now?'changes its type':'is removed')+' once no object holds a value in it; '+n+' do. '+(now?'Move the values to a new field of the new type, then empty this one':'Empty it first')+': '+empty(old.key)+'.');}
   for(const f of clean)if(f.unique&&!((cur.fields as Field[])||[]).some(o=>o.key===f.key&&o.unique)){
    const twice=(await db.query<{v:string;n:number}>(`select data->>$2 v, count(*)::int n from objects where kind=$1 and coalesce(data->>$2,'')<>'' group by 1 having count(*)>1 order by 2 desc limit 1`,[id,f.key])).rows[0];
    if(twice)throw new Error('Field "'+f.key+'" becomes unique once no two objects share a value; '+twice.n+' hold "'+String(twice.v).slice(0,60)+'" ('+id+'.list({where: {'+f.key+': "…"}}) finds them).');}
   for(const f of clean)if(f.required&&!((cur.fields as Field[])||[]).some(o=>o.key===f.key&&o.required)){const n=await filled(f.key,false);
    if(n)throw new Error('Field "'+f.key+'" becomes required once every object has a value in it; '+n+' have none. Fill them first: '+id+'.update({where: {'+f.key+': {empty: true}}, data: {'+f.key+': …}, reason: "…"}).');}}
  await db.query(`insert into object_kinds(name,layer,title,means,fields,history,owner,updated_by,parent,entries) values ($1,$2,$3,$4,$5::jsonb,$6,$7,$7,$8,$9)
   on conflict (name) do update set title=excluded.title, means=excluded.means, fields=excluded.fields, history=excluded.history, entries=excluded.entries, updated_by=excluded.updated_by, updated_at=now()`,
   [id,data.layer,String(data.title||id).slice(0,120),String(data.means||'').slice(0,4000),JSON.stringify(clean),history,by,parent,entries]);
  await (await import('./find')).fieldsChanged(db,id,((cur?.fields as Field[])||[]),clean);
  // A new class whose methods are refused is not left behind half-made.
  try{await saveChecked(db,id,checkedIn(all,id,clean.map(f=>f.key)),await methodsIn(db,{name:id,layer:data.layer as Layer,title:'',means:'',origin:'agent',fields:clean,history:history as History,writable:true,...(parent?{parent}:{})},data.methods));}
  catch(e){if(!cur)await db.query('delete from object_kinds where name=$1',[id]);throw e;}void by;},
 remove:async(db,id)=>{if(await platformKind(db,id))throw new Error('"'+id+'" is one of the platform\'s own classes.');
  const kids=(await db.query<{name:string}>('select name from object_kinds where parent=$1',[id])).rows;if(kids.length)throw new Error('Class "'+id+'" is extended by '+kids.map(k=>k.name).join(', ')+'; delete those first.');const n=Number((await db.query<{n:number}>('select count(*)::int n from objects where kind=$1',[id])).rows[0]?.n||0);
  if(n)throw new Error('Class "'+id+'" still has '+n+' objects; delete them first.');
  const heard=[...(await db.query<{id:string}>(`select id from jobs where exists (select 1 from jsonb_array_elements(triggers) t where t->>'on' in ($1,$2))`,[id,id+'.changed'])).rows.map(r=>'job '+r.id),
   ...(await db.query<{id:string}>(`select id from objects where kind='agent' and (data->'listens' ? $1 or data->'listens' ? $2)`,[id,id+'.changed'])).rows.map(r=>'agent '+r.id)];
  if(heard.length)throw new Error('Class "'+id+'" is listened to by '+heard.join(', ')+'; take it out of what they listen to first.');
  {const find=await import('./find');await find.fieldsChanged(db,id,await find.fieldsOf(db,id),[]);}
  await db.query('delete from object_marks where kind=$1',[id]);await db.query('delete from class_wiring where name=$1',[id]);await db.query('delete from object_kinds where name=$1',[id]);},
};
const JOB_FIELDS=['layer','title','description','script','triggers','status'];
const jobStore:Store={
 read:async(db,id)=>{const r=(await db.query<Row>('select layer, title, description, script, triggers, status, owner from jobs where id=$1',[id])).rows[0];return r||null;},
 layer:d=>String(d.layer||''),
 save:async(db,id,data,cur,by)=>{
  for(const t of (Array.isArray(data.triggers)?data.triggers:[]) as {on?:string}[])if(t?.on)await mayListen(db,String(data.layer||''),String(t.on));
  const {setJob}=await import('./jobs');
  const r=await setJob(db,{id,layer:String(data.layer||''),title:String(data.title||''),description:String(data.description||''),script:String(data.script||''),triggers:data.triggers??[],status:String(data.status||'active'),by});
  if(!r.ok)throw new Error('The job was not saved. '+(r.problems||[]).join(' '));
  void cur;},
 remove:async(db,id)=>{const r=await db.query(`delete from jobs where id=$1 and owner not in ('platform','project') returning id`,[id]);
  if(!r.rows.length)throw new Error('"'+id+'" is one of the platform\'s own jobs: pause it (status: "paused") instead of deleting it.');},
};
// The messages the platform itself sends; an application's own programs may send more (installed).
const fixedMessages=async():Promise<Record<string,{class:string;means:string}>>=>({...PLATFORM_MESSAGES,...(await installed()).messages});
export const PLATFORM_MESSAGES:Record<string,{class:string;means:string}>={
 'job.failed':{class:'job',means:'A job run failed or stopped itself.'},
 'task.failed':{class:'task',means:'An agent\'s task failed.'}};
const TOPIC=/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/;
export async function topicKnown(db:EntityDb,topic:string):Promise<boolean>{
 if((await fixedMessages())[topic])return true;
 if(!TOPIC.test(topic))return false;const [cls,ev]=topic.split('.');return ev==='changed'&&!!await kindOf(db,cls);
}
// A yes/no field another layer fills in (kept as a "mark" on the object's version): its name, the layer that writes it,
// the actions that need it to be true.
export type Mark={name:string;by:string;means:string;needed_for:string[]};
const isChecked=(f:Row|Field|null|undefined)=>!!f&&(f as Row).by!==undefined&&(f as Row).by!==null&&(f as Row).by!=='';
const asField=(m:Mark):Field=>({key:m.name,type:'flag',means:m.means,by:m.by,...(m.needed_for?.length?{needed_for:m.needed_for}:{})});
// The fields of a class that are its own, as comparable text.
const plain=(v:unknown)=>Array.isArray(v)?(v as Row[]).filter(f=>!isChecked(f)).map(f=>[f?.key,f?.type||'text',f?.means||'',!!f?.required,!!f?.unique,!!f?.indexed,!!f?.searchable,!!f?.semantic,f?.ref||''].join('|')):[];
function checkedIn(fields:unknown,cls:string,taken:string[]=[]):Mark[]{
 if(!Array.isArray(fields))return [];const out:Mark[]=[];
 for(const m of (fields as Row[]).filter(isChecked)){const name=String(m.key||''),by=String(m.by);
  if(name==='readers'||name==='writers')throw new Error(ACL_FIELD(name));
  if(!NAME.test(name)||OWN.some(o=>o.key===name))throw new Error('Field key "'+name+'": 2 to 40 lowercase letters, digits or underscores, for example approved.');
  if(!LAYERS.includes(by as Layer))throw new Error('Field "'+name+'": by is the layer that fills it in ('+LAYERS.join(', ')+').');
  if(String(m.type||'flag')!=='flag')throw new Error('Field "'+name+'" is filled in by another layer (by): it is a yes/no field (type: "flag").');
  if(out.some(x=>x.name===name)||taken.includes(name))throw new Error('Field "'+name+'" is named twice.');
  const nf=m.needed_for===undefined||m.needed_for===null?[]:m.needed_for;if(!Array.isArray(nf)||nf.some(a=>typeof a!=='string'||!NAME.test(a)))throw new Error('Field "'+name+'": needed_for is a list of action names of class "'+cls+'".');
  out.push({name,by,means:String(m.means||'').slice(0,500),needed_for:nf as string[]});}
 if(out.length>20)throw new Error('A class has at most 20 fields filled in by other layers.');
 return out;
}
// A class's checked fields: its own, and those of the class it extends (a tower is a building: what gates a building
// gates a tower). Its own definition of a name wins.
async function checkedFields(db:EntityDb,k:Kind,depth=0):Promise<Mark[]>{
 if(k.name==='class')return [];const own=await readChecked(db,k.name);const p=k.parent&&depth<5?await kindOf(db,k.parent):null;if(!p)return own;
 return [...(await checkedFields(db,p,depth+1)).filter(m=>!own.some(o=>o.name===m.name)),...own];
}
async function saveChecked(db:EntityDb,name:string,marks:Mark[],methods:Method[]):Promise<void>{
 const k=await kindOf(db,name);const kept=[...marks.map(m=>m.name),...(k?.parent?(await checkedFields(db,k)).map(m=>m.name):[])];
 await db.query('delete from object_marks where kind=$1 and not (mark = any($2::text[]))',[name,kept]);
 await db.query(`insert into class_wiring(name,marks,methods) values ($1,$2::jsonb,$3::jsonb) on conflict (name) do update set marks=excluded.marks, methods=excluded.methods`,[name,JSON.stringify(marks),JSON.stringify(methods)]);
}
// A class's methods: scripts in the platform's language, checked like a job's script against what the class's layer may call.
type Method={name:string;means:string;script:string;static?:boolean;params?:string[]};
// A method's parameters in order: as declared, or read from the first line of a method saved before they were kept.
const paramsOf=(m:Method):string[]=>m.params||[...((/^((?:let \w+ = args\.\w+; )*)let this = args\.this; /.exec(m.script)||[])[1]||'').matchAll(/let (\w+) = /g)].map(x=>x[1]);
// The parameters of "<class>.<method>", for a script that gives its arguments by position.
export async function methodParams(db:EntityDb,tool:string):Promise<string[]|null>{
 const k=await kindOf(db,classOf(tool));if(!k)return null;const m=(await methodsOf(db,k)).find(x=>x.name===actionOf(tool));const p=m?paramsOf(m):[];return p.length?p:null;
}
async function methodsIn(db:EntityDb,k:Kind,v:unknown):Promise<Method[]>{
 if(v===undefined||v===null)return [];if(!Array.isArray(v)||v.length>50)throw new Error('methods is a list of up to 50: [{name, means, script, static}].');
 if((v as unknown[]).length&&k.layerField)throw new Error('Class "'+k.name+'" takes no methods.');
 const {operations:OPS}=await installed();const {check}=await import('./language/interpreter');const out:Method[]=[];
 for(const m of v as Row[]){const name=String(m?.name||''),script=String(m?.script||'');
  if(!NAME.test(name))throw new Error('A method name is a lowercase word, for example scale.');
  if(GENERAL.includes(name)||OPS[k.name+'.'+name])throw new Error('Class "'+k.name+'" already has "'+name+'" from the platform.');
  if(out.some(x=>x.name===name))throw new Error('Method "'+name+'" is named twice.');
  if(!script.trim()||script.length>20000)throw new Error('Method "'+name+'": script is its program (up to 20,000 characters).');
  const params=Array.isArray(m.params)?(m.params as unknown[]).map(String).filter(p=>NAME.test(p)||/^[a-z]$/.test(p)).slice(0,20):[];
  out.push({name,means:String(m.means||'').slice(0,500),script,...(m.static===true?{static:true}:{}),...(params.length?{params}:{})});}
 if(out.length){const pk=k.parent?await kindOf(db,k.parent):null;
  const tools=[...await scriptTools(db,k.layer),...GENERAL.map(g=>k.name+'.'+g),...out.map(m=>k.name+'.'+m.name),...(pk?(await methodsOf(db,pk)).map(m=>k.name+'.'+m.name):[])];
  for(const m of out){const c=check(selfIs(m.script,k.name),tools);if(!c.ok)throw new Error('Method "'+m.name+'" of class "'+k.name+'": '+c.problems.join(' '));}}
 return out;
}
async function readMethods(db:EntityDb,name:string):Promise<Method[]>{return (await db.query<{methods:Method[]}>('select methods from class_wiring where name=$1',[name])).rows[0]?.methods||[];}
// In a method, self is the class it was called on (so an inherited method acts on the inheriting class).
const selfIs=(script:string,cls:string)=>script.replace(/\bself\./g,cls+'.');
// A class's methods: its own, then those of the class it extends that it does not replace.
async function methodsOf(db:EntityDb,k:Kind,depth=0):Promise<Method[]>{
 const own=await readMethods(db,k.name);const p=k.parent&&depth<5?await kindOf(db,k.parent):null;
 return p?[...own,...(await methodsOf(db,p,depth+1)).filter(m=>!own.some(x=>x.name===m.name))]:own;
}
async function allMethods(db:EntityDb):Promise<Map<string,Method[]>>{
 const own=new Map((await db.query<{name:string;methods:Method[]}>(`select name, methods from class_wiring where methods <> '[]'::jsonb`)).rows.map(r=>[r.name,r.methods]));
 const kinds=await allKinds(db);const by=new Map(kinds.map(k=>[k.name,k]));const out=new Map<string,Method[]>();
 const of=(name:string,d=0):Method[]=>{const mine=own.get(name)||[];const p=by.get(name)?.parent;return p&&d<5?[...mine,...of(p,d+1).filter(m=>!mine.some(x=>x.name===m.name))]:mine;};
 for(const k of kinds){const ms=of(k.name);if(ms.length)out.set(k.name,ms);}
 return out;
}

// The messages a class names: what its objects can send besides "<class>.changed".
// The kinds of message are fixed; nobody defines new ones. Three are sent by the platform (inside its own methods):
// changed, failed, and the timers. One is sent by hand: a request to another layer. Whatever else should be
// announced is a change: set a field, or create an object that records it — its "changed" is the message.
export const MESSAGE_KINDS=[
 {message:'changed',sent:'by the platform, on every write of an object that someone listens to',listen:'triggers [{"on": "<class>.changed", "action": "create|update|delete" (optional), "field": "<a field that changed>" (optional)}]; in the language: on changed where class = city and action = create and field = population',carries:'target (the object), action, fields (the ones that changed), from'},
 {message:'failed',sent:'by the platform, when a job run or an agent\'s work fails (work that ends well sends nothing: what follows it is written where it was asked — send, wait, the next step)',listen:'triggers [{"on": "job.failed"}], "task.failed"',carries:'job or task, and its result'},
 {message:'timer',sent:'by the platform\'s clock',listen:'triggers [{"every": "15m"}]; in the language: every 15m',carries:'nothing'},
 {message:'request',sent:'by hand, from a method or a job: emit request({to: "<layer>", kind: "<a kind of work, optional>", about: "<an object, optional>", body: {…}}) — the same as message.send',listen:'it goes into the queue of the agents of the layer it is sent to. to: "admin" is the queue of the people who administer the platform, shown on the admin page; only the manager (work layer) may write to it, and what an administrator answers comes back to the manager as a request',carries:'kind, about, body'}];
async function messageOf(db:EntityDb,t:string):Promise<Kind|null>{
 const {workKinds:KINDS}=await installed();if(KINDS[t]||(await fixedMessages())[t]||t==='request')return null;
 const [cls,ev]=t.split('.');const k=TOPIC.test(t)?await kindOf(db,cls):null;
 const fixed='The kinds of message are fixed: "<class>.changed" (every write of a class), job.failed, task.failed, the timers, and a request to another layer (emit request({to, …})).';
 if(!k)throw new Error('There is no message "'+t+'"'+(TOPIC.test(t)?' (there is no class "'+cls+'")':'')+'. '+fixed);
 if(ev!=='changed')throw new Error('There is no message "'+t+'". '+fixed+' To announce something else, change a field or create an object that records it, and listen to that class\'s "changed".');
 return k;
}
// emit request({to, kind, about, body}): ask another layer (its agents) for something.
async function sendRequest(db:EntityDb,c:Caller,a:Row):Promise<unknown>{
 noWrite(c);if(c.user)throw new Error('Requests are sent by the layers of the platform, not by an outside user.');
 const {operations:OPS,workKinds:KINDS}=await installed();const kind=a.kind?String(a.kind):'';
 if(kind&&!KINDS[kind])throw new Error('kind: a kind of work the agents know ('+Object.keys(KINDS).slice(0,12).join(', ')+', …), or leave it out and say what you ask in body.');
 if(!a.to&&!kind)throw new Error('A request names the layer it goes to: emit request({to: "data", about: "<an object>", body: {…}}).');
 const m:Row={topic:kind||'request',target:a.about===undefined?'':String(a.about),body:a.body??{},from:c.by};if(a.to)m.to=String(a.to);if(a.priority!==undefined)m.priority=a.priority;
 return OPS['message.send'].run(db,m as never,c);
}
// An agent object: one per agent the platform runs; what it listens to must be something its layers can hear.
// An administrators' page: its blocks are reads of classes, each tried once before the page is kept.
const BLOCK_KEYS=['title','class','where','fields','sort','limit','group','agg','search','filters','show','with','chart','links','open','text','columns','set','choices','edit','remove','done','share','span'];
// A text field whose meaning is the list of its values ("high, normal or low"; "What kind: access, repair or other") is
// chosen from them when it is filled in by hand.
const listed=(d:Field|undefined):string[]|null=>{if(!d||d.type!=='text'||!d.means)return null;const m=/^(?:[^:]{0,40}: )?([a-z][a-z ]{0,24}(?:, [a-z][a-z ]{0,24}){1,10},? or [a-z][a-z ]{0,24})\.?$/.exec(d.means.trim());if(!m)return null;
 const v=m[1].split(/, or | or |, /).map(x=>x.trim()).filter(Boolean);return v.length>=3&&v.length<=12?v:null;};
// A person who came in from outside: the user an object may name among its readers and writers.
const personOf=(c:Caller):string=>c.user||(c.by.startsWith('user:')?c.by.slice(5):'');
// What is kept forgets the order an object's keys were written in: a block remembers the order of its aggregates in columns,
// set when the page is made, and its rows come out in it.
const inOrder=(agg:unknown,columns:unknown):unknown=>{if(!agg||typeof agg!=='object'||Array.isArray(agg)||!Array.isArray(columns))return agg;const o=agg as Row,first=(columns as unknown[]).map(String).filter(k=>k in o);return Object.fromEntries([...first,...Object.keys(o).filter(k=>!first.includes(k))].map(k=>[k,o[k]]));};
// How a block is drawn (the reads are the same; the presentation layer chooses what the reader sees): a table, a chart, numbers
// that stand alone, or words — a report written into the page, or the text of a field of the objects read.

const AUDIENCES=['administrators','staff','members'];
export type AdminBlock={title:string;class:string;where?:unknown;fields?:string[];sort?:unknown;limit?:number;group?:string[];agg?:unknown};
// A page leads only to pages its own readers may open: a page for members does not lead to one for staff alone.
const WIDTH:Record<string,number>={administrators:0,staff:1,members:2};
const reaches=(at:string,from:string,to:Row,pid:string)=>{const a=String(to.audience||'administrators');if((WIDTH[a]??0)<(WIDTH[from]??0))throw new Error(at+': page "'+pid+'" is for '+a+', and this page is for '+from+': its readers could not open it. Give "'+pid+'" the audience '+from+' first (page.update), or lead elsewhere.');};
const scalar=(v:unknown)=>(typeof v==='string'&&v.length>0&&v.length<=400)||(typeof v==='number'&&isFinite(v));
async function checkPage(db:EntityDb,a:Row):Promise<void>{
 const audience=String(a.audience||'administrators');if(!AUDIENCES.includes(audience))throw new Error('audience is who may open the page: '+AUDIENCES.join(', ')+'.');
 const comps=await import('./components');
 const lay=await import('./layout'),LAYOUTS=[...comps.LAYOUTS,...(comps.LAYOUTS.includes('grid')?[]:['grid'])];
 if(a.layout!==undefined&&a.layout!==null&&!LAYOUTS.includes(String(a.layout)))throw new Error('layout is how the blocks are laid out: '+LAYOUTS.join(', ')+' (scroll: one under the other; tabs: one at a time, by title; slides: one at a time, in order; grid: side by side on 12 columns, each as wide as its span).');
 if(!Array.isArray(a.blocks))throw new Error('blocks is a list of 1 to 12 parts: [{"title": …, "class": …, "where": …, "fields": […], "sort": …, "limit": …}].');
 // A page is a template: what it shows is read when it is opened. It may take parameters — names a visit fills in, from
 // the address or from the link that led there — written as "$name" wherever a value goes: one page then serves every
 // object, or every class, of a kind. It is checked once with its example, so that what is kept can be opened.
 for(const b of lay.leaves(a.blocks))if(b&&typeof b==='object'&&b.show==='chart'&&b.chart&&typeof b.chart==='object'){const ch=b.chart as Row;b.show=String(ch.type||'bar');b.with={x:ch.x,y:ch.y};delete b.chart;}
 const params=(a.params===undefined||a.params===null?[]:a.params) as string[];
 if(!Array.isArray(params)||params.length>12||params.some(n=>typeof n!=='string'||!/^[a-z][a-z0-9_]{0,30}$/.test(n)))throw new Error('params is the names a visit fills in, up to 12: ["id"] — then "$id" stands wherever its value goes.');
 const usedNames=new Set([...JSON.stringify([a.title,a.means,a.blocks]).matchAll(/\$([a-z][a-z0-9_]*)/g)].map(m=>m[1]));const unnamed=[...usedNames].filter(n=>!params.includes(n)&&n!=='today');if(params.includes('today'))throw new Error('"today" is not a name for a parameter: "$today" stands for the day the page is opened.');
 if(unnamed.length)throw new Error('The page uses $'+unnamed.join(', $')+', which params does not name: "params": ['+[...usedNames].map(n=>'"'+n+'"').join(', ')+'].');
 if(params.length){const ex=a.example as Row;if(!ex||typeof ex!=='object'||Array.isArray(ex)||params.some(n=>!scalar(ex[n])))throw new Error('A page with params gives an example — one visit that works: "example": {'+params.map(n=>'"'+n+'": …').join(', ')+'} (each a text or a number).');a.params=params;}
 else{delete a.params;delete a.example;}
 // A title may carry what the page shows: {name} is that field of the first row of its first block that reads a class.
 {const held=[...String(a.title||'').matchAll(/\{([a-z][a-z0-9_]*)\}/g)].map(m=>m[1]);if(held.length){const fb=lay.leaves(a.blocks).find(b=>b&&typeof b==='object'&&b.class!==undefined);
  const shown=fb&&!fb.group&&Array.isArray(fb.fields)?fb.fields as string[]:[];const lost=held.filter(h=>!shown.includes(h));
  if(lost.length)throw new Error('The title holds {'+lost.join('}, {')+'}: that is a field of the first row of the first block that reads a class, so name it in that block\'s fields'+(shown.length?' (it shows: '+shown.join(', ')+')':'')+'.');}}
 const bs=(params.length?comps.fill(a.blocks,a.example as Row):a.blocks) as Row[];if(!Array.isArray(bs)||!bs.length||bs.length>12)throw new Error('blocks is a list of 1 to 12 parts: [{"title": …, "class": …, "where": …, "fields": […], "sort": …, "limit": …}].');
 // A page is a tree: a block with "blocks" is a container — it holds other blocks and shows nothing of its own. Each
 // container is checked here; the blocks that show something are gathered, in the order they are read, and checked below.
 const spots:[string,Row][]=[];const wide=(at:string,v:unknown)=>{if(v!==undefined&&!(typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=12))throw new Error(at+': span is how wide the block is, in twelfths of what holds it: a whole number from 1 to 12 (left out, it takes the width that suits what it shows).');};
 const gather=(list:Row[],path:string,depth:number)=>{for(const [i,b] of list.entries()){const at=path+'['+i+']';
  if(!b||typeof b!=='object'||Array.isArray(b))throw new Error(at+' is an object.');
  // A component is a way of drawing one block; none is made of blocks. What a page shows is written in the page.
  if('use' in b)throw new Error(at+': a page holds its own blocks — there is no component made of blocks to use. Put the blocks in the page where "use" stands: {"title": …, "class": …, "show": "<component>", "with": {…}}, laid out with span and containers (a component is a way of drawing one block, named with show).');
  if(!('blocks' in b)){spots.push([at,b]);continue;}
  const SAY='{"show": "'+(lay.CONTAINERS.includes(String(b.show))?String(b.show):'grid')+'", "title": …, "span": …, "blocks": [ … ]}';
  if(!lay.CONTAINERS.includes(String(b.show??'')))throw new Error(at+': a block that holds other blocks says how it lays them out with show: '+lay.CONTAINERS.join(', ')+' (grid: side by side on 12 columns; tabs: one at a time, by title; slides: one at a time, in order; card: a titled frame; side: the first to one side, the rest beside it; fold: closed until opened) — '+SAY+'.');
  const more=Object.keys(b).filter(k=>!['show','title','span','blocks'].includes(k));if(more.length)throw new Error(at+': "'+String(b.show)+'" holds other blocks and shows nothing of its own: it has show, title, span and blocks only (not '+more.join(', ')+'). What is read goes in a block inside it.');
  if(b.title!==undefined&&(typeof b.title!=='string'||b.title.length>200))throw new Error(at+': title is a few words.');
  if(depth>=lay.DEPTH)throw new Error(at+': blocks are held inside one another up to '+lay.DEPTH+' deep; this would be '+(depth+1)+'. Lay it out flatter.');
  const least=b.show==='side'?2:1;if(!Array.isArray(b.blocks)||b.blocks.length<least||b.blocks.length>12)throw new Error(at+': blocks is the '+least+' to 12 blocks "'+String(b.show)+'" holds'+(b.show==='side'?' (the first to one side, the rest beside it)':'')+' — '+SAY+'.');
  wide(at,b.span);gather(b.blocks as Row[],at+'.blocks',depth+1);}};
 gather(bs,'blocks',0);
 if(spots.length>lay.LEAVES)throw new Error('A page shows up to '+lay.LEAVES+' blocks in all, inside its containers and out; this one has '+spots.length+'. Make two pages, and lead from one to the other.');
 for(const [at,b] of spots){
  wide(at,b.span);
  const bad=Object.keys(b).filter(k=>!BLOCK_KEYS.includes(k));if(bad.length)throw new Error(at+': unknown '+bad.join(', ')+'. A block has: '+BLOCK_KEYS.join(', ')+'.');
  const r=b as Row;
  if(r.columns!==undefined&&!(Array.isArray(r.columns)&&r.agg&&(r.columns as unknown[]).every(k=>typeof k==='string'&&k in (r.agg as Row))))throw new Error(at+': columns is the order of the aggregates, each a name in agg: ["total", "counted"].');
  if(r.agg&&typeof r.agg==='object'&&!Array.isArray(r.agg)){r.agg=inOrder(r.agg,r.columns);if(Object.keys(r.agg as Row).length>1)r.columns=Object.keys(r.agg as Row);else delete r.columns;}
  // Words written into the page: a report, an introduction, links to other pages — no class is read.
  if(r.class===undefined&&r.text!==undefined){if(typeof r.text!=='string'||!r.text.trim()||r.text.length>20000)throw new Error(at+': text is the words to show, up to 20,000 characters.');
   const more=Object.keys(r).filter(k=>k!=='text'&&k!=='title'&&k!=='span');if(more.length)throw new Error(at+': a block of words has a title and text only (not '+more.join(', ')+').');
   for(const m of r.text.matchAll(/\]\(page:([^)\s]*)\)/g)){const pid=m[1].split('?')[0];if(pid===String(a.id||''))continue;const to=(await db.query<{data:Row}>(`select data from objects where kind='page' and id=$1`,[pid])).rows[0]?.data;if(!to)throw new Error(at+': the words link to a page "'+pid+'" that is not there.');reaches(at,audience,to,pid);}
   continue;}
  if(r.text!==undefined)throw new Error(at+': text is for a block of words alone; to show the text of a field of the objects read, say show: "text" and name the field first in fields.');
  if(!String(r.title||'').trim()||!String(r.class||'').trim())throw new Error(at+' needs a title and a class (or is words alone: {"title": …, "text": "…"}).');
  if(r.chart!==undefined)throw new Error(at+': say the component with show and tell it with "with": {"show": "bar", "with": {"x": …, "y": …}}.');
  const show=r.show===undefined?'table':String(r.show);const comp=comps.COMPONENTS[show];
  // What a reader may put in: a component that takes input adds an object of the block's class (its fields are the
  // inputs, in order; set gives the rest); a block that shows rows may let their owner change some fields or delete.
  {const ins=!!comp?.input,k=await kindOf(db,String(r.class));
   for(const key of ['set','choices','done','share'] as const)if(r[key]!==undefined&&!ins)throw new Error(at+': '+key+' is for a component that takes input ('+Object.keys(comps.COMPONENTS).filter(x=>comps.COMPONENTS[x].input).join(', ')+').');
   if(ins||r.edit!==undefined||r.remove!==undefined){
    if(!k)throw new Error(at+': there is no class "'+String(r.class)+'".');const own=k.fields.filter(f=>!f.by),has=(f:unknown)=>own.some(x=>x.key===f);
    if(ins){
     if(k.entries!=='members')throw new Error(at+': class "'+k.name+'" takes no entries from the people who use the platform. Its layer says so in the class: @entries members.');
     for(const x of ['where','sort','limit','group','agg','search','filters','links','open','columns','edit','remove'])if(r[x]!==undefined)throw new Error(at+': "'+show+'" takes input and reads nothing: it has no '+x+'.');
     if(!Array.isArray(r.fields)||!r.fields.length||r.fields.length>24||r.fields.some(f=>!has(f)))throw new Error(at+': fields is what the reader fills in, in order — fields of "'+k.name+'": '+own.map(f=>f.key).join(', ')+'.');
     if((r.fields as string[]).some(f=>own.find(x=>x.key===f)!.type==='json'))throw new Error(at+': a field of type json is not filled in by hand.');
     const set=r.set===undefined?{}:r.set as Row;if(!set||typeof set!=='object'||Array.isArray(set)||Object.keys(set).some(f=>!has(f)||(r.fields as string[]).includes(f)))throw new Error(at+': set is {<field>: <value>} for fields of "'+k.name+'" the reader does not fill in.');
     const lacks=own.filter(f=>f.required&&!(r.fields as string[]).includes(f.key)&&!(f.key in set)).map(f=>f.key);if(lacks.length)throw new Error(at+': "'+k.name+'" requires '+lacks.join(', ')+': name '+(lacks.length>1?'them':'it')+' in fields, or give '+(lacks.length>1?'them':'it')+' in set.');
     if(r.choices!==undefined){const ch=r.choices as Row;if(!ch||typeof ch!=='object'||Array.isArray(ch)||Object.entries(ch).some(([f,v])=>!(r.fields as string[]).includes(f)||!Array.isArray(v)||!v.length||v.length>60||v.some(x=>typeof x!=='string'&&typeof x!=='number')))throw new Error(at+': choices is {<a field of fields>: [the values to choose from]}.');}
     if(r.done!==undefined&&(typeof r.done!=='string'||r.done.length>300))throw new Error(at+': done is the words shown once it is entered.');
     if(r.share!==undefined&&r.share!==true&&r.share!=='team')throw new Error(at+': share is "team" (what is entered here is read and changed by everyone who may read the class — a shared list, a team\'s wiki), true (read by everyone, changed by the one who entered it), or left out (read and changed by that person only).');
    }else{
     if(r.group)throw new Error(at+': counts by group are not changed by hand: edit and remove are for a block that shows rows.');
     if(r.edit!==undefined&&(!Array.isArray(r.edit)||!r.edit.length||r.edit.length>24||r.edit.some(f=>!has(f)||own.find(x=>x.key===f)!.type==='json')))throw new Error(at+': edit is the fields a row\'s owner may change here — fields of "'+k.name+'": '+own.filter(f=>f.type!=='json').map(f=>f.key).join(', ')+'.');
     if(r.remove!==undefined&&r.remove!==true)throw new Error(at+': remove is true (a row\'s owner may delete it here), or left out.');}}}

  if(!comp)throw new Error(at+': show names a component: '+Object.keys(comps.COMPONENTS).join(', ')+' (component.list({}) says what each suits and needs).');
  // A group by a date's month or year gives the column placed_month: a component may be told either way of writing it.
  const cols=r.group?[...new Set([...(r.group as string[]).map(colOf),...(r.group as string[])]),...Object.keys((r.agg||{}) as Row)]:Array.isArray(r.fields)?r.fields as string[]:null;
  try{comps.checkWith(show,comp,r.with,cols);}catch(e){throw new Error(at+': '+(e as Error).message);}
  if(['map','density','clusters','track','gridmap','globe'].includes(show)){const w=(r.with||{}) as Row;if(!(w.place||(w.lat&&w.lon)))throw new Error(at+': "'+show+'" is told where each row is: "with": {"place": "<a field of type place>"}, or {"lat": "<field>", "lon": "<field>"}.');}
  if(show==='write'&&!(Array.isArray(r.edit)&&(r.edit as string[]).includes(String(((r.with||{}) as Row).body))))throw new Error(at+': a writing desk changes its text: name it in edit — "edit": ["'+String(((r.with||{}) as Row).body)+'"].');
  if(comp?.file){const f0=(await kindOf(db,String(r.class)))?.fields.find(f=>f.key===(Array.isArray(r.fields)?r.fields[0]:''));if(f0&&f0.type!=='text')throw new Error(at+': the first field of a block that takes a file names the file: a text field ("'+f0.key+'" is '+f0.type+').');}
  if(show==='check'&&!(Array.isArray(r.edit)&&(r.edit as string[]).includes(String(((r.with||{}) as Row).done))))throw new Error(at+': a checklist changes its yes/no field: name it in edit — "edit": ["'+String(((r.with||{}) as Row).done)+'"].');
  if(show!=='table'&&r.search)throw new Error(at+': only a table is searched by words (another component may be narrowed: filters).');
  if(show==='text'&&(r.group||!Array.isArray(r.fields)||!r.fields.length))throw new Error(at+': show: "text" shows the first of fields as words (a report kept as an object): name it in fields, without group.');
  if(['numbers','record','compare'].includes(show)&&!cols)throw new Error(at+': "'+show+'" shows named columns: give fields, or group with agg.');
  // A value that leads on: clicking it opens another page, narrowed by that value where the page allows.
  if(r.links!==undefined){if(!r.links||typeof r.links!=='object'||Array.isArray(r.links))throw new Error(at+': links is {"<field>": {"page": "<page id>", "filter": "<a field that page is narrowed by>"}}.');
   for(const [f,l0] of Object.entries(r.links as Row)){const l=(l0&&typeof l0==='object'?l0:{}) as Row;if(cols&&!cols.includes(f)&&f!=='id')throw new Error(at+': links names "'+f+'", which the block does not show.');
    const pid=String(l.page||'');const to=pid===String(a.id||'')?a:(await db.query<{data:Row}>(`select data from objects where kind='page' and id=$1`,[pid])).rows[0]?.data;
    if(!to)throw new Error(at+': links leads to a page "'+pid+'" that is not there (make that page first).');
    if(to!==a)reaches(at,audience,to,pid);
    if(l.param!==undefined){if(!(Array.isArray(to.params)&&(to.params as string[]).includes(String(l.param))))throw new Error(at+': page "'+pid+'" takes no "'+String(l.param)+'"'+(Array.isArray(to.params)&&to.params.length?'. It takes: '+(to.params as string[]).join(', ')+'.':' (it has no params).'));
     const rest=(to.params as string[]).filter(n=>n!==String(l.param)),w=(l.with&&typeof l.with==='object'&&!Array.isArray(l.with)?l.with:{}) as Row;const lacks=rest.filter(n=>!scalar(w[n]));
     if(lacks.length)throw new Error(at+': page "'+pid+'" also takes '+lacks.join(', ')+': give them in the link — "with": {'+lacks.map(n=>'"'+n+'": …').join(', ')+'}.');continue;}
    if(Array.isArray(to.params)&&to.params.length)throw new Error(at+': page "'+pid+'" takes '+(to.params as string[]).join(', ')+': the link says which the value fills — {"page": "'+pid+'", "param": "'+String((to.params as string[])[0])+'"}.');
    const tb=lay.leaves(to.blocks)[Number(l.block)||0];if(l.filter!==undefined&&!(tb&&Array.isArray(tb.filters)&&(tb.filters as string[]).includes(String(l.filter))))throw new Error(at+': page "'+pid+'" is not narrowed by "'+String(l.filter)+'" in its block '+(Number(l.block)||0)+'.');
    if(l.filter===undefined&&l.q!==undefined&&!(tb&&tb.search))throw new Error(at+': page "'+pid+'" is not searched by words in its block '+(Number(l.block)||0)+'.');}}
  // A row that leads on: clicking the row (a card, a line, a dot on a map) opens another page, one of its values filling a param.
  if(r.open!==undefined){const l=(r.open&&typeof r.open==='object'&&!Array.isArray(r.open)?r.open:{}) as Row;const pid=String(l.page||''),fld=String(l.field||'id');
   const extra=Object.keys(l).filter(x=>!['page','param','field','with'].includes(x));if(extra.length||!pid||!l.param)throw new Error(at+': open is {"page": "<page id>", "param": "<a param of that page>", "field": "<the field whose value fills it>"} (field: id when left out).');
   if(r.group||!cols||!cols.includes(fld))throw new Error(at+': open fills "'+String(l.param)+'" from "'+fld+'", which the block does not show: name it in fields.');
   const to=pid===String(a.id||'')?a:(await db.query<{data:Row}>(`select data from objects where kind='page' and id=$1`,[pid])).rows[0]?.data;
   if(!to)throw new Error(at+': open leads to a page "'+pid+'" that is not there (make that page first).');
   if(to!==a)reaches(at,audience,to,pid);
   if(!(Array.isArray(to.params)&&(to.params as string[]).includes(String(l.param))))throw new Error(at+': page "'+pid+'" takes no "'+String(l.param)+'"'+(Array.isArray(to.params)&&to.params.length?'. It takes: '+(to.params as string[]).join(', ')+'.':' (it has no params).'));
   const w=(l.with&&typeof l.with==='object'&&!Array.isArray(l.with)?l.with:{}) as Row;const lacks=(to.params as string[]).filter(n=>n!==String(l.param)&&!scalar(w[n]));
   if(lacks.length)throw new Error(at+': page "'+pid+'" also takes '+lacks.join(', ')+': give them — "with": {'+lacks.map(n=>'"'+n+'": …').join(', ')+'}.');}
  const k=await kindOf(db,String(r.class)).catch(()=>null);if(!k)throw new Error(at+': there is no class "'+String(r.class)+'".');
  if(audience!=='administrators'&&!PAGE_REACH.includes(k.layer))throw new Error(at+': "'+k.name+'" is of the '+k.layer+' layer. A page for '+audience+' shows classes of the data layer and of the presentation layer; what is administrative is shown on a page for administrators.');
  if(r.search!==undefined&&typeof r.search!=='boolean')throw new Error(at+': search is true or false.');
  if(r.search&&(r.group||!k.fields.some(f=>f.type==='text')))throw new Error(at+': search needs a list (no group) of a class with a text field; "'+k.name+'" has '+(r.group?'a group here':'none')+'.');
  if(r.filters!==undefined){if(!Array.isArray(r.filters)||r.filters.length>8||r.filters.some(f=>typeof f!=='string'))throw new Error(at+': filters is a list of up to 8 fields the reader may narrow by.');
   for(const f of r.filters as string[]){if(f!=='id'&&!k.fields.some(x=>x.key===f))throw new Error(at+': "'+k.name+'" has no field "'+f+'" to narrow by.');if(r.where&&typeof r.where==='object'&&f in (r.where as Row))throw new Error(at+': "'+f+'" is fixed by the block\'s where already; the reader does not narrow by it.');}}
  const {search:_s,filters:_f,title:_t,show:_w,with:_c,links:_l,open:_o,columns:_k,span:_n,...read}=r;void _k;void _n;void _s;void _f;void _t;void _w;void _c;void _l;void _o;
  try{await list(db,{writes:[],sees:LAYERS,by:'check'},{...((await import('./components')).dated(read) as ListArgs),limit:1});}catch(e){throw new Error(at+' ("'+String(r.title)+'") cannot be read: '+(e as Error).message);}
 }
}
// The bytes of a file kept here. They are opened by whoever may read the class "file" — and by whoever is shown the
// file on a page they may open: the page's block reads an object, as that reader, whose column names this file.
// And by whoever the file itself lets in (drive.ts): its owner, those it is shared with, an administrator. version: its
// content as it was at an earlier version (file.versions lists them).
export async function openFile(db:EntityDb,c:Caller,a:{id:string;page?:string;block?:number;params?:unknown;version?:unknown}):Promise<{name:string;type:string;bytes:Uint8Array}>{
 const comps=await import('./components');const sys:Caller={writes:[],sees:[...LAYERS],by:'page'};const no=()=>new Error('There is no file "'+a.id+'" for you.');
 if(a.page!==undefined){
  const admin=c.writes.includes('work'),staff=c.writes.length>0;const p=await get(db,sys,{class:'page',id:a.page}) as Row|null;
  const au=String(p?.audience||'administrators');if(!p||!(admin||(au==='staff'&&staff)||au==='members'))throw no();
  let given:Row|null;try{given=await pageParams(p,a.params);}catch{throw no();}
  const b=(await import('./layout')).leaves(comps.dated(given?comps.fill(p.blocks,given):p.blocks))[Number(a.block)];if(!b||b.class===undefined||b.group)throw no();
  const told=(b.with||{}) as Row;const cols=b.class==='file'?['id']:comps.mediaKeys(String(b.show||'table')).map(k=>told[k]).filter(x=>typeof x==='string') as string[];
  const reach:Caller={writes:[],sees:au==='administrators'?[...LAYERS]:PAGE_REACH,by:c.by,...(c.user?{user:c.user}:{}),...(c.seen?{seen:c.seen}:{})};
  let shown=false;for(const col of cols){const r=await list(db,reach,{class:String(b.class),where:{...((b.where as Row)||{}),[col]:a.id},limit:1} as ListArgs) as {rows:Row[]};if(r.rows.length){shown=true;break;}}
  if(!shown)throw no();
 }else{const k=await kindOf(db,'file');if(!k)throw no();let layer=true;try{mayRead(c,k);}catch{layer=false;}if(!layer&&!await (await import('./drive')).reads(db as never,c,a.id))throw no();}
 const f=await get(db,sys,{class:'file',id:a.id}) as Row|null;if(!f||f.folder===true)throw no();
 const key=a.version===undefined||a.version===null?String(f.key):await (await import('./drive')).keyAt(db as never,a.id,a.version);
 const bytes=await (await (await import('./files')).fileStore()).get(key);if(!bytes)throw no();
 return {name:String(f.name||a.id),type:comps.kindOf(String(f.name||'')),bytes};
}
// A component is a way of drawing one block: the platform's own code, kept as objects so that they are listed and
// searched. It holds no content and no other component — what is shown, and how blocks are laid out, is the page's — so
// none is made or changed here.
async function checkComponent(db:EntityDb,id:string,a:Row,c:Caller):Promise<void>{
 void db;if(c.by==='platform')return;const comps=await import('./components');
 if(id in comps.COMPONENTS||(a.kind==='drawn'&&a.blocks===undefined))throw new Error('"'+id+'" is one of the platform\'s components (how a block is drawn): it is used, not changed.');
 throw new Error('A component is a way of drawing one block, and the platform draws them (component.list({}) lists them): none is made here.'+(a.blocks!==undefined?' Put the blocks in the page':' Blocks put together go in a page')+' — page.create({id, reason, data: {title, blocks: [ … ]}}) — where they are laid out with layout, span and containers; a page with params serves every object of a kind.');
}
// The pages that show a class, for whoever asks and may open them: so that a page and the class it shows — and the
// other pages of the same class — lead to one another.
const mayOpen=(c:Caller,p:Row)=>{const au=String(p.audience||'administrators');return c.writes.includes('work')||(au==='staff'&&c.writes.length>0)||au==='members';};
async function pagesOf(db:EntityDb,c:Caller,classes:string[],except?:string):Promise<Row[]>{if(!classes.length)return [];const {leaves}=await import('./layout');
 const all=(await list(db,{writes:[],sees:[...LAYERS],by:'page'},{class:'page',limit:500} as ListArgs) as {rows:Row[]}).rows;
 return all.filter(p=>p.id!==except&&mayOpen(c,p)&&leaves(p.blocks).some(b=>b&&classes.includes(String(b.class))))
  .sort((x,y)=>(Number(x.order)||0)-(Number(y.order)||0)||String(x.title).localeCompare(String(y.title))).slice(0,40)
  .map(p=>{const ps=Array.isArray(p.params)?p.params as string[]:[];
   // the page of one object: it takes one param, and a block of this class reads the object whose id it is
   const one=ps.length===1&&leaves(p.blocks).find(b=>b&&classes.includes(String(b.class))&&b.where&&(b.where as Row).id==='$'+ps[0]);
   return {id:p.id,title:String(p.title).replace(/\{[a-z][a-z0-9_]*\}|\$[a-z][a-z0-9_]*/g,'…').replace(/\s+/g,' ').trim(),...(ps.length?{params:ps}:{}),...(one?{of:ps[0]}:{})};});}
// What a visit fills in: every name the page takes, each a text or a number — nothing else is taken from a visit.
async function pageParams(p:Row,v:unknown):Promise<Row|null>{const names=(Array.isArray(p.params)?p.params:[]) as string[];if(!names.length){if(v&&typeof v==='object'&&Object.keys(v as Row).length)throw new Error('Page "'+String(p.id)+'" takes no params.');return null;}
 const g=(v&&typeof v==='object'&&!Array.isArray(v)?v:{}) as Row;const lacks=names.filter(n=>!scalar(g[n])),extra=Object.keys(g).filter(n=>!names.includes(n));
 if(lacks.length||extra.length)throw new Error('Page "'+String(p.id)+'" is opened with params: {'+names.map(n=>'"'+n+'": …').join(', ')+'} (each a text or a number)'+(lacks.length?' — it lacks '+lacks.join(', '):'')+(extra.length?' — it takes no '+extra.join(', '):'')+'. For example '+JSON.stringify(p.example||{})+'.');
 return Object.fromEntries(names.map(n=>[n,g[n]]));}
// A page is opened by a person. It is read for them: a page for administrators reads every layer; one for staff or
// members reads the data layer and the presentation layer, and an object that names its readers is shown to those only. The reader
// gives words to search and values to narrow by, where a block allows it — never the class, the fields or the rule.
const PAGE_REACH=['io_out','data'];
// The column a group gives: "placed:month" is the column placed_month in the rows. What a block tells its component
// (with) and what its columns lead to (links) may be written either way; the reader is given the rows' own names.
const colOf=(g:string):string=>g.replace(/:(week|month|year)$/,'_$1');
function colsOf<T>(v:T):T{
 if(typeof v==='string')return colOf(v) as unknown as T;if(Array.isArray(v))return v.map(x=>typeof x==='string'?colOf(x):x) as unknown as T;
 if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v as Row).map(([k,x])=>[colOf(k),typeof x==='string'||Array.isArray(x)?colsOf(x):x])) as unknown as T;return v;
}
// What a reader writes to narrow by a number or a date: one value, or a range — ">= 6", "> 6", "<= 10", "< 10",
// "6..7" (both ends counted), with numbers or dates (2026-12-01). Anything else is the value as written.
function rangeOf(v:unknown):unknown{
 if(typeof v!=='string')return v;const t=v.trim();const side=(x:string):number|string|null=>{const y=x.trim();return /^-?\d+(\.\d+)?$/.test(y)?Number(y):/^\d{4}-\d\d(-\d\d)?([T ][\d:.]+Z?)?$/.test(y)?y:null;};
 const one=t.match(/^(>=|<=|>|<|≥|≤)\s*(.+)$/);if(one){const x=side(one[2]);if(x!==null)return {[({'>=':'gte','≥':'gte','<=':'lte','≤':'lte','>':'gt','<':'lt'} as Record<string,string>)[one[1]]]:x};}
 const two=t.match(/^(.+?)\s*\.\.\s*(.+)$/);if(two){const lo=side(two[1]),hi=side(two[2]);if(lo!==null&&hi!==null)return {gte:lo,lte:hi};}
 return v;
}
export async function showPage(db:EntityDb,c:Caller,a:{id?:unknown;block?:unknown;q?:unknown;filters?:unknown;offset?:unknown;params?:unknown;sort?:unknown;options?:unknown}):Promise<Row>{
 // A page is opened by a person — or tried by those who make and check pages (the presentation layer, the auditor, the manager),
 // who see it as its readers would: the same blocks, the same reach.
 if(!c.by.startsWith('user:')&&!['io_out','audit','work'].some(l=>c.writes.includes(l)))throw new Error('A page is opened by a person, or tried by the presentation layer, the auditor or the manager; another program reads the classes themselves.');
 const admin=c.writes.includes('work'),staff=c.writes.length>0,sys:Caller={writes:[],sees:[...LAYERS],by:'page'},lay=await import('./layout');
 const may=(p:Row)=>{const au=String(p.audience||'administrators');return admin||(au==='staff'&&staff)||au==='members';};
 if(a.id===undefined||a.id===null||a.id===''){const all=(await list(db,sys,{class:'page',limit:500} as ListArgs) as {rows:Row[]}).rows.filter(may);
  // what each page is about: the class its first block reads, by its title — so that a front page can gather the pages of one subject
  const first=(p:Row)=>{const b=lay.leaves(p.blocks).find((x:Row)=>x&&typeof x.class==='string');return b?String((b as Row).class):'';},titles=new Map<string,string>();
  for(const n of new Set(all.map(first).filter(Boolean))){const k=await kindOf(db,n);titles.set(n,String(k?.title&&k.title!==n?k.title:n.replace(/_/g,' ')));}
  const listed=all.sort((x,y)=>(Number(x.order)||0)-(Number(y.order)||0)||String(x.title).localeCompare(String(y.title))).map(p=>({id:p.id,title:p.title,means:p.means||'',audience:p.audience||'administrators',...(first(p)?{about:titles.get(first(p))}:{}),...(Array.isArray(p.params)&&p.params.length?{params:p.params,example:p.example}:{})}));
  return {pages:listed};}
 const p=await get(db,sys,{class:'page',id:String(a.id)}) as Row|null;if(!p||!may(p))throw new Error('There is no page "'+String(a.id)+'" for you. page.show({}) lists the pages you may open.');
 const audience=String(p.audience||'administrators');const reach:Caller={writes:[],sees:audience==='administrators'?[...LAYERS]:PAGE_REACH,by:c.by,...(c.user?{user:c.user}:{}),...(c.seen?{seen:c.seen}:{})};
 const given=await pageParams(p,a.params);
 // The page is a tree; what is read is its leaves, in order: a block's number is its place among them.
 const tree=(await import('./components')).dated(given?(await import('./components')).fill(p.blocks,given):p.blocks) as Row[],spots=lay.placed(tree),blocks=spots.map(x=>x.block),grid=p.layout==='grid';if(given){p.title=(await import('./components')).fill(p.title,given);p.means=(await import('./components')).fill(p.means||'',given);}
 const only=a.block===undefined||a.block===null?null:Number(a.block);
 if(only!==null&&!(Number.isInteger(only)&&only>=0&&only<blocks.length))throw new Error('block is the number of a part of the page, from 0 to '+(blocks.length-1)+'.');
 if(only===null&&(a.q!==undefined||a.filters!==undefined||a.offset!==undefined||a.sort!==undefined||a.options!==undefined))throw new Error('Words, values to narrow by and an offset are for one part of the page: name it with block.');
 const out:Row[]=[];
 for(const [i,b] of blocks.entries()){if(only!==null&&i!==only)continue;
  if(b.class===undefined&&b.text!==undefined){if(only===i&&(a.q!==undefined||a.filters!==undefined||a.offset!==undefined))throw new Error('"'+String(b.title||'These words')+'" is words: it is not searched or narrowed.');out.push({block:i,title:b.title||'',text:b.text});continue;}
  if((await import('./components')).COMPONENTS[String(b.show||'table')]?.input){if(only===i&&(a.q!==undefined||a.filters!==undefined||a.offset!==undefined||a.sort!==undefined||a.options!==undefined))throw new Error('"'+String(b.title)+'" takes input: it is not searched or narrowed.');
   const k=await kindOf(db,String(b.class)),who=personOf(c),ok=!!k&&k.entries==='members'&&!!who&&!c.readonly,ch=(b.choices||{}) as Row;
   out.push({block:i,title:b.title,class:b.class,show:b.show,...(b.with?{with:b.with}:{}),...(k?.fields.some(x=>x.label)?{labels:Object.fromEntries(k.fields.filter(x=>x.label).map(x=>[x.key,x.label as string]))}:{}),inputs:((b.fields||[]) as string[]).map(f=>{const d=k?.fields.find(x=>x.key===f);return {key:f,type:d?.type||'text',...(d?.means?{means:d.means}:{}),...(d?.required?{required:true}:{}),...(d?.long||/^(body|text|notes?|content|description|comment|message|details|summary|why|decisions|next_steps|answer|my_note|instead_of)$/.test(f)?{long:true}:{}),...(d?.ref?{ref:d.ref}:{}),...(Array.isArray(ch[f])?{choices:ch[f]}:listed(d)?{choices:listed(d)}:{})};}),
    ...(b.share?{share:b.share}:{}),can:ok,...(ok?{}:{why:!who?'Entered by a person who signed in.':c.readonly?'This key only reads.':'This class takes no entries.'}),...(b.done?{done:b.done}:{})});continue;}
  const {search,filters,title,show,with:told,links,open:leads,columns,edit:editable,remove:removable,set:_s,choices:_c,done:_d,share:_h,span:_n,...read}=b;void _s;void _c;void _d;void _h;void _n;if(read.agg)read.agg=inOrder(read.agg,columns);const args:Row={...read};const allowed=(Array.isArray(filters)?filters:[]) as string[];
  // The values one of its filters may take, most frequent first — for a reader to choose from rather than type.
  if(only===i&&a.options!==undefined&&a.options!==null){const f=String(a.options);if(!allowed.includes(f))throw new Error('"'+String(title)+'" is not narrowed by "'+f+'"'+(allowed.length?'. It is narrowed by: '+allowed.join(', ')+'.':'.'));
   const g=await list(db,reach,{class:String(read.class),...(read.where?{where:read.where}:{}),group:[f],agg:{n:'count'},sort:'-n',limit:200} as never as ListArgs) as {rows:Row[]};
   return {id:p.id,block:i,field:f,options:g.rows.filter(x=>x[f]!==null&&x[f]!==undefined&&x[f]!=='').map(x=>({value:x[f],n:x.n}))};}
  if(only===i){
   // A reader may put the rows in another order, by a column the block shows.
   if(a.sort!==undefined&&a.sort!==null&&a.sort!==''){const by=String(a.sort),col=by.replace(/^-/,'');const shown=read.group?[...(read.group as string[]).map(colOf),...Object.keys((read.agg||{}) as Row)]:Array.isArray(read.fields)?read.fields as string[]:null;
    if(!shown||!shown.includes(col))throw new Error('"'+String(title)+'" is put in order by a column it shows'+(shown?': '+shown.join(', '):'')+'.');args.sort=by;}
   if(a.q!==undefined&&a.q!==null&&String(a.q).trim()!==''){if(!search)throw new Error('"'+String(title)+'" is not searched by words.');args.q=String(a.q).slice(0,200);delete args.sort;}
   if(a.filters!==undefined&&a.filters!==null){if(typeof a.filters!=='object'||Array.isArray(a.filters))throw new Error('filters is an object: {<field>: <value>}.');const where:Row={...((read.where as Row)||{})};
    for(const [f,v] of Object.entries(a.filters as Row)){if(!allowed.includes(f))throw new Error('"'+String(title)+'" is not narrowed by "'+f+'"'+(allowed.length?'. It is narrowed by: '+allowed.join(', ')+'.':'.'));
     if(v===null||v===undefined||v==='')continue;if(typeof v==='object')throw new Error('"'+f+'" is narrowed by one value, or a range written ">= 6", "< 10" or "6..7".');where[f]=rangeOf(v);}
    args.where=where;}
   if(a.offset!==undefined)args.offset=a.offset;}      // counts by group go on from an offset as a list does
  // A component that draws every row as a mark (a map, a cloud of points) may read far more rows than a list shows.
  const many=!read.group&&(await import('./components')).COMPONENTS[String(show||'table')]?.many===true;
  const want=many?Math.min(5000,Number(read.limit)||1000):Math.min(200,Number(read.limit)||50);
  const r=await list(db,reach,{...(args as ListArgs),limit:Math.min(500,want),...(read.group?{}:{count:true})}) as Row;
  for(let got=(r.rows as Row[]).length;many&&got<want&&got%500===0&&got>0;){const start=Math.max(0,Math.floor(Number((args as Row).offset)||0))+got;
   const nx=await list(db,reach,{...(args as ListArgs),limit:Math.min(500,want-got),offset:start}) as Row;if(!(nx.rows as Row[]).length)break;(r.rows as Row[]).push(...(nx.rows as Row[]));got+=(nx.rows as Row[]).length;if((nx.rows as Row[]).length<500)break;}
  // more: where the next rows start ("offset: 100"), when there are more — for a list and for counts by group alike
  const at=Math.max(0,Math.floor(Number((args as Row).offset)||0)),had=(r.rows as Row[]).length;const next=r.more||(r.total!==undefined&&Number(r.total)>at+had)?'offset: '+(at+had):null;
  // A reader is shown the fields the block names, in that order — not the bookkeeping of the objects.
  const named=Array.isArray(read.fields)&&!read.group?(read.fields as string[]):null;
  const rows=named?(r.rows as Row[]).map(x=>Object.fromEntries(named.map(f=>[f,x[f]??null]))):r.rows;
  // What a row points to is shown by its name, where it has one: a reader is not shown the ids objects are kept by.
  // Only through what the reader may read; the value itself stays the id, for what leads on from it.
  let names:Record<string,Record<string,string>>|undefined;
  if(named){const d=await describe(db,reach,{name:String(read.class)}).catch(()=>null) as {fields?:{key:string;type:string;ref?:string}[]}|null;
   for(const f of (d?.fields||[]).filter(x=>x.type==='ref'&&x.ref&&named.includes(x.key))){const ids=[...new Set((rows as Row[]).map(x=>x[f.key]).filter(v=>typeof v==='string'&&v))].slice(0,500) as string[];if(!ids.length)continue;
    const td=await describe(db,reach,{name:f.ref!}).catch(()=>null) as {fields?:{key:string;type:string}[]}|null;const nf=['name','title','label'].find(k=>td?.fields?.some(x=>x.key===k&&x.type==='text'));if(!nf)continue;
    const got=await list(db,reach,{class:f.ref!,where:{id:{in:ids}},fields:['id',nf],limit:500} as never as ListArgs).catch(()=>null) as {rows?:Row[]}|null;
    const m:Record<string,string>={};for(const x of got?.rows||[])if(typeof x[nf]==='string'&&x[nf])m[String(x.id)]=x[nf] as string;if(Object.keys(m).length)(names??={})[f.key]=m;}}
  // A block that lets rows be changed says which row is which (keys) and which of them this reader may change (yours).
  let hands:Row={};
  if(editable||removable){const k=await kindOf(db,String(read.class)),who=personOf(c),inLayer=!c.user&&!!k&&c.writes.includes(k.layer),raw=r.rows as Row[];
   hands={keys:raw.map(x=>x.id),yours:raw.map(x=>!c.readonly&&(inLayer||namedTo(x.writers,who))),
    ...(editable?{edit:(editable as string[]).map(f=>{const d=k?.fields.find(x=>x.key===f);return {key:f,type:d?.type||'text',...(listed(d)?{choices:listed(d)}:{}),...(d?.long||/^(body|text|notes?|content|description|comment|message|details|summary|why|decisions|next_steps|answer|my_note|instead_of)$/.test(f)?{long:true}:{}),...(d?.ref?{ref:d.ref}:{})};})}:{}),...(removable?{remove:true}:{})};
   // Those who make and check a page are not the people it is made for: they are told how it stands for those people
   // — how many of the rows shown any person signed in may change — so that a page nobody can use is seen at once.
   if(c.writes.length&&raw.length){const open=raw.filter(x=>Array.isArray(x.writers)&&(x.writers as unknown[]).includes('everyone')).length,some=raw.filter(x=>Array.isArray(x.writers)&&(x.writers as unknown[]).length>0).length;
    hands.for_members={may_change:open,named_only:some-open,of:raw.length,note:open===raw.length?'Any person signed in may change these rows here.':open+' of the '+raw.length+' rows shown may be changed here by any person signed in'+(some-open?', '+(some-open)+' more only by the people they name':'')+'; the rest by nobody outside the layer. A row is opened to people with writers: "everyone" (or their ids) beside its data — '+String(read.class)+'.update({id, data: {}, writers: "everyone", reason}).'};}}
  // the words a field is shown under, where its class gives it some: a key is plain letters, a heading need not be
  const lk=await kindOf(db,String(read.class)),labels=Object.fromEntries((lk?.fields||[]).filter(f=>f.label).map(f=>[f.key,f.label as string]));
  out.push({block:i,title,class:read.class,rows,...hands,...(names?{names}:{}),...(Object.keys(labels).length?{labels}:{}),...(r.total!==undefined?{total:r.total}:{}),...(next!==null?{more:next}:{}),...(search?{search:true}:{}),...(allowed.length?{filters:allowed}:{}),...(show&&show!=='table'?{show}:{}),...(told?{with:colsOf(told)}:{}),...(links?{links:colsOf(links)}:{}),...(leads?{open:leads}:{})});}
 // Where each block sits: a page without containers answers its blocks as a list, as it always has; one with containers
 // answers the tree — each container {show, title?, span?, blocks}, each leaf what it reads. A block says its width
 // (span) where widths are drawn: inside a container, or on a page laid out as a grid. One block asked for is answered alone.
 const laid=only!==null?out.map(x=>spots[only].inside||grid?{...x,span:lay.spanOf(blocks[only])}:x):spots.some(x=>x.inside)||grid?lay.shaped(tree,n=>out[n],grid):out;
 // What else there is about the same things: the classes this page shows (with the layer of each), and the other pages that show them.
 const shows=[...new Set(blocks.map(b=>b&&b.class).filter(x=>typeof x==='string') as string[])];const about:Row[]=[];
 if(only===null){for(const n of shows){const k=await kindOf(db,n).catch(()=>null);if(k&&sees(c,k.layer))about.push({class:n,layer:k.layer});}}
 const related=only===null?(await pagesOf(db,c,shows,String(p.id))).filter(x=>!x.params).slice(0,12):[];
 // {field} in a title is filled from the row the page was opened with (the one whose id a param gives), else from the first row shown
 const shownRows=out.filter(b=>b['class']!==undefined&&Array.isArray(b.rows)).map(b=>b.rows as Row[]),asked=given?Object.values(given).map(String):[];
 const lead=shownRows.flat().find(r=>r&&r.id!==undefined&&asked.includes(String(r.id)))||shownRows[0]?.[0];
 const named=only===null&&/\{[a-z][a-z0-9_]*\}/.test(String(p.title))?String(p.title).replace(/\{([a-z][a-z0-9_]*)\}/g,(_m,f:string)=>lead&&lead[f]!==undefined&&lead[f]!==null?String(lead[f]):'').replace(/\s+/g,' ').trim()||'—':p.title;
 return {id:p.id,title:named,means:p.means||'',audience,...(given?{params:given}:{}),...(about.length?{classes:about}:{}),...(related.length?{related}:{}),...(p.layout&&p.layout!=='scroll'?{layout:p.layout}:{}),blocks:laid};
}
// What a reader puts in through a page. The page says what may be entered — which block, which of the class's fields —
// and the reader gives only the values: never the class, the fields or the rule. It is done as that person: a new
// object is theirs (the class must take entries from members); a row is changed or deleted by one it names among its
// writers, or by one who works in its layer — and only a row the block itself shows them.
export async function enterPage(db:EntityDb,c:Caller,a:{id?:unknown;block?:unknown;params?:unknown;data?:unknown;object?:unknown;remove?:unknown}):Promise<Row>{
 const who=personOf(c);if(!who)throw new Error('What a page takes in is entered by a person who signed in.');
 const admin=c.writes.includes('work'),staff=c.writes.length>0,sys:Caller={writes:[],sees:[...LAYERS],by:'page'};
 const p=await get(db,sys,{class:'page',id:String(a.id||'')}) as Row|null;const au=String(p?.audience||'administrators');
 if(!p||!(admin||(au==='staff'&&staff)||au==='members'))throw new Error('There is no page "'+String(a.id||'')+'" for you. page.show({}) lists the pages you may open.');
 const given=await pageParams(p,a.params),comps=await import('./components');const blocks=(await import('./layout')).leaves(comps.dated(given?comps.fill(p.blocks,given):p.blocks));
 const i=Number(a.block);if(!(Number.isInteger(i)&&i>=0&&i<blocks.length))throw new Error('block is the number of the part of the page that takes it, from 0 to '+(blocks.length-1)+'.');
 const b=blocks[i],k=b.class===undefined?null:await kindOf(db,String(b.class));if(!k)throw new Error('"'+String(b.title||'This part')+'" takes nothing in.');
 const data=(a.data===undefined||a.data===null?{}:a.data) as Row;if(typeof data!=='object'||Array.isArray(data))throw new Error('data is {<field>: <value>}.');
 const reason='entered on page "'+String(p.id)+'"';
 const only=(allowed:string[])=>{const no=Object.keys(data).filter(f=>!allowed.includes(f));if(no.length)throw new Error('"'+String(b.title)+'" takes '+(allowed.join(', ')||'nothing')+' — not '+no.join(', ')+'.');};
 // A file named in what is entered is one of this person's own (or they work here): nobody shows themselves another's file.
 for(const v of Object.values(data))if(typeof v==='string'&&v.length<=200&&!staff){const f=/^[A-Za-z0-9][\w.\- ()]*$/.test(v)?await get(db,sys,{class:'file',id:v}).catch(()=>null) as Row|null:null;
  if(f&&!(Array.isArray(f.readers)&&(f.readers as unknown[]).map(String).includes(who)))throw new Error('"'+v+'" is not a file of yours.');}
 if(comps.COMPONENTS[String(b.show||'table')]?.input){
  if(a.object!==undefined||a.remove!==undefined)throw new Error('"'+String(b.title)+'" adds a new '+k.name+': it changes none.');
  only((b.fields||[]) as string[]);
  const filled=Object.fromEntries(Object.entries(data).filter(([,v])=>v!==''&&v!==null&&v!==undefined));if(!Object.keys(filled).length)throw new Error('Nothing was filled in.');
  const made=await create(db,c,{class:k.name,id:newId(),data:{...filled,...((b.set||{}) as Row)},reason,readers:b.share?'everyone':[who],writers:b.share==='team'?'everyone':[who]}) as Row;
  return {entered:true,object:made.id,...(b.done?{done:b.done}:{})};}
 if(!b.edit&&!b.remove)throw new Error('"'+String(b.title)+'" takes nothing in.');
 const id=String(a.object??'');if(!id)throw new Error('object says which row: one of the keys this part of the page gave.');
 // Only a row this part of the page shows this reader.
 const reach:Caller={writes:[],sees:au==='administrators'?[...LAYERS]:PAGE_REACH,by:c.by,...(c.user?{user:c.user}:{})};
 const seen=await list(db,reach,{class:k.name,where:{...((b.where||{}) as Row),id},limit:1} as never as ListArgs) as {rows:Row[]};
 if(!seen.rows.length)throw new Error('"'+String(b.title)+'" shows you no such row.');
 if(a.remove===true){if(!b.remove)throw new Error('"'+String(b.title)+'" deletes nothing.');if(Object.keys(data).length)throw new Error('A row is changed (data) or deleted (remove), not both.');
  await remove(db,c,{class:k.name,id,reason:'deleted on page "'+String(p.id)+'"'});return {removed:true,object:id};}
 if(!b.edit)throw new Error('"'+String(b.title)+'" changes nothing.');only(b.edit as string[]);if(!Object.keys(data).length)throw new Error('Say what changes: data: {field: value}.');
 await update(db,c,{class:k.name,id,data,reason:'changed on page "'+String(p.id)+'"'});return {changed:true,object:id};
}
// A file a reader sends through a page: taken where a block of the page takes files (the component "upload"), kept as
// that person's own. What it becomes — which object names it — is said by page.enter, like anything else entered.
export async function enterFile(db:EntityDb,c:Caller,a:{page?:unknown;block?:unknown;params?:unknown;name?:unknown;bytes:Uint8Array}):Promise<Row>{
 const who=personOf(c);if(!who)throw new Error('A file is sent through a page by a person who signed in.');if(c.readonly)noWrite(c);
 const admin=c.writes.includes('work'),staff=c.writes.length>0,sys:Caller={writes:[],sees:[...LAYERS],by:'page'};
 const p=await get(db,sys,{class:'page',id:String(a.page||'')}) as Row|null;const au=String(p?.audience||'administrators');
 if(!p||!(admin||(au==='staff'&&staff)||au==='members'))throw new Error('There is no page "'+String(a.page||'')+'" for you.');
 const given=await pageParams(p,a.params),comps=await import('./components');const b=(await import('./layout')).leaves(comps.dated(given?comps.fill(p.blocks,given):p.blocks))[Number(a.block)];
 if(!b||!comps.COMPONENTS[String(b.show)]?.file)throw new Error('That part of the page takes no file.');
 const k=await kindOf(db,String(b.class));if(!k||k.entries!=='members')throw new Error('That part of the page takes no file.');
 const told=(b.with||{}) as Row,most=Math.min(64,Math.max(1,Number(told.most_mb)||25));if(a.bytes.byteLength>most*1024*1024)throw new Error('The file is larger than the '+most+' MB this page takes.');
 const f=await (await import('./import')).keep(db,{writes:['io_in'],sees:['io_in','data'],by:c.by},{name:String(a.name||'file'),bytes:a.bytes,owner:who,note:'sent through page "'+String(p.id)+'"'});
 return {id:f.id,name:f.name,size:f.size};
}
async function checkAgent(db:EntityDb,id:string,a:Row,isNew:boolean):Promise<void>{
 void isNew;if(!NAME.test(id))throw new Error('An agent\'s id is a lowercase word, for example translator.');
 if(a.workers!==undefined&&a.workers!==null&&!(Number.isInteger(a.workers)&&Number(a.workers)>=1&&Number(a.workers)<=4))throw new Error('workers is 1 to 4.');
 const layers=(a.works_in as unknown[]||[]).map(String);if(!layers.length||layers.some(l=>!LAYERS.includes(l as Layer)))throw new Error('works_in is a list of layers: '+LAYERS.join(', ')+'.');
 if(a.status!==undefined&&!['active','paused'].includes(String(a.status)))throw new Error('status is active or paused.');
 for(const t of ((a.listens as unknown[])||[]).map(String)){let last:unknown=null,ok=false;
  for(const l of layers){try{await mayListen(db,l,t);ok=true;break;}catch(e){last=e;}}
  if(!ok)throw last;}
}
async function maySend(db:EntityDb,c:Caller,t:string):Promise<void>{
 void c;const k=await messageOf(db,t);
 if(k)throw new Error('"'+t+'" is sent by the platform when an object of class "'+k.name+'" is written.');
 if((await fixedMessages())[t])throw new Error('"'+t+'" is sent by the platform.');
}
// A layer listens to the messages of what it reaches.
async function mayListen(db:EntityDb,layer:string,t:string):Promise<void>{if(t.endsWith('.*'))return;await messageOf(db,t);
 const k=t.endsWith('.changed')?await kindOf(db,t.slice(0,-8)):null;
 if(k&&!k.layerField&&LAYERS.includes(layer as Layer)&&!seenFrom([layer]).includes(k.layer as Layer))throw new Error('A job of the '+layer+' layer does not listen to "'+t+'": class "'+k.name+'" is in the '+k.layer+' layer, which '+layer+' does not reach (layers meet only in the data layer).');}
async function readChecked(db:EntityDb,name:string):Promise<Mark[]>{
 return (await db.query<{marks:Mark[]}>('select marks from class_wiring where name=$1',[name])).rows[0]?.marks||[];
}
const storeOf=(k:Kind):Store=>k.name==='class'?classStore:k.name==='job'?jobStore:genericStore(k);
const writableFields=(k:Kind)=>k.name==='job'?k.fields.filter(f=>JOB_FIELDS.includes(f.key)):k.fields;

// One value of one field, checked and normalized.
async function value(db:EntityDb,k:Kind,f:Field,v:unknown):Promise<unknown>{
 const bad=(what:string)=>new Error('"'+f.key+'" of class "'+k.name+'" is '+what+'.');
 switch(f.type){
  case 'text':if(typeof v!=='string')throw bad('text');if(v.length>(f.long?250_000:20000))throw bad('text of at most 20,000 characters');return v;
  case 'number':if(typeof v!=='number'||!Number.isFinite(v))throw bad('a number');return v;
  case 'place':{const at=placeOf(v);if(!at)throw bad('a place: {lat: 48.85, lon: 2.35} (degrees; lat −90 to 90, lon −180 to 180)');return at;}
  case 'flag':if(typeof v!=='boolean')throw bad('true or false');return v;
  case 'date':return isoDate(v,f.key);
  case 'list':if(!Array.isArray(v)||v.length>1000||v.some(x=>x!==null&&typeof x==='object'))throw bad('a list of up to 1,000 texts or numbers');return v;
  case 'json':if(v===null||typeof v!=='object')throw bad('an object or a list');if(JSON.stringify(v).length>100_000)throw bad('at most 100 KB');return v;
  case 'ref':{if(typeof v!=='string'||!v)throw bad('the id of a "'+f.ref+'" object');const to=await kindOf(db,f.ref||'');
   if(!to||!(to.name==='class'?await kindOf(db,v):await readOne(db,to,v)))throw new Error('"'+f.key+'": no '+f.ref+' "'+v+'".');return v;}
 }
}
// Equal whatever the order of the keys (stored values come back with their keys in another order).
const canon=(v:unknown):unknown=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'&&!(v instanceof Date)?Object.fromEntries(Object.keys(v as Row).sort().map(k=>[k,canon((v as Row)[k])])):v;
const same=(a:unknown,b:unknown)=>JSON.stringify(canon(a??null))===JSON.stringify(canon(b??null));
async function record(db:EntityDb,k:Kind,id:string,version:number,action:string,changes:Row,by:string,reason:string,task?:string){
 if(k.history==='none')return;
 await db.query(`insert into object_changes(kind,object_id,version,action,changes,by,reason,task) values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)`,[k.name,id,version,action,JSON.stringify(changes),by,reason.slice(0,1000),task||null]);
}
async function nextVersion(db:EntityDb,k:Kind,id:string,cur:Row|null):Promise<number>{
 if(cur&&typeof cur.__version==='number')return cur.__version+1;
 return Number((await db.query<{v:number}>('select coalesce(max(version),0)::int v from object_changes where kind=$1 and object_id=$2',[k.name,id])).rows[0]?.v||0)+1;
}
async function announce(db:EntityDb,k:Kind,id:string,action:string,by:string,fields?:string[]){
 try{const {emit}=await import('./jobs');await emit(db,k.name+'.changed',{target:id,action,from:by,...(fields?{fields}:{})},40);}catch(e){console.error('[objects] message not sent',(e as Error).message);}
}
const reasonOf=(r:unknown)=>{const s=String(r||'').trim();if(s.length<3)throw new Error(s?'A reason says why, in at least three letters: reason: "why this change".':'Every change names its reason: reason: "why this change".');return s;};
// The full new state of an object from a patch (null removes a field), checked against the class.
async function merged(db:EntityDb,k:Kind,id:string,cur:Row|null,patch:Row):Promise<Row>{
 const fields=writableFields(k);const out:Row={};
 for(const f of fields)if(cur&&cur[f.key]!==undefined&&cur[f.key]!==null)out[f.key]=cur[f.key];
 for(const [key,v] of Object.entries(patch)){
  if(key==='id'||(k.name==='class'&&key==='name'))continue;
  const f=fields.find(f=>f.key===key);if(!f)throw new Error('Class "'+k.name+'" has no field "'+key+'" to write. Its fields: '+fields.map(f=>f.key).join(', ')+'.');
  if(v===null||v===undefined){delete out[key];continue;}
  out[key]=k.table||k.name==='class'?v:await value(db,k,f,v);
 }
 if(k.name==='class')out.name=id;
 for(const f of fields)if(f.required&&f.key!=='id'&&(out[f.key]===undefined||out[f.key]===''))throw new Error('"'+f.key+'" is required for class "'+k.name+'"'+(f.means?' ('+f.means+')':'')+'.');
 if(!k.table&&k.name!=='class')for(const f of fields)if(f.unique&&out[f.key]!==undefined&&!same(out[f.key],cur?.[f.key])){
  const hit=(await db.query<{id:string}>(`select id from objects where kind=$1 and data->$2 = $3::jsonb and id<>$4 limit 1`,[k.name,f.key,JSON.stringify(out[f.key]),id])).rows[0];
  if(hit)throw new Error('"'+f.key+'" must be unique in class "'+k.name+'": "'+hit.id+'" already has this value.');}
 return out;
}
// Who may read and write the object after this write. An outside user changes only what they may write, and only they
// widen who may read it; the platform's own programs and agents can only narrow it, and what a run has read narrows
// what it writes.
function aclFor(c:Caller,k:Kind,cur:Row|null,want:{readers?:unknown;writers?:unknown}):Acl{
 const had:Acl=cur?{readers:namesOf(cur.__readers),writers:(namesOf(cur.__writers)||[])}:{readers:c.user?[c.user]:null,writers:c.user?[c.user]:[]};
 if(c.user&&cur&&!namedTo(had.writers,c.user))throw new Error('This '+k.name+' is not yours to change: you are not among those who may write it.');
 let readers=had.readers,writers=had.writers;
 if(want.readers!==undefined){const r=listOf(want.readers,'readers');
  if(!within(r,had.readers)&&!c.user)throw new Error('Only the owner of this '+k.name+' lets more users read it; a program or an agent can only narrow who may read.');readers=r;}
 if(want.writers!==undefined){const w=want.writers==='everyone'?['everyone']:listOf(want.writers,'writers')||[];
  // what a layer made and no person owns, a layer may hand to the team (a register the team keeps up by hand)
  if(cur&&!c.user&&had.writers.length&&!within(w,had.writers))throw new Error('Only the owner of this '+k.name+' lets more users write it.');writers=w;}
 return {readers:meet(readers,c.seen?.readers??null),writers};
}
async function put(db:EntityDb,c:Caller,k:Kind,id:string,patch:Row,reason:string,mode:'create'|'update'|'save'|'restore',want:{readers?:unknown;writers?:unknown}={}):Promise<Row>{
 noWrite(c);
 if(c.user&&(k.table||k.name==='class'||k.name==='job'))throw new Error('An outside user writes data objects only, not '+k.name+'.');
 if(!k.writable)mayWrite(c,k,k.layer);
 const st=storeOf(k);const cur=await st.read(db,id);
 if(mode==='create'&&cur)throw new Error('Class "'+k.name+'" already has "'+id+'"; use update to change it.');
 if(mode==='update'&&!cur)throw new Error('No '+k.name+' "'+id+'"; use create to add it.');
 if(k.name==='job'&&!cur&&!patch.layer)patch={...patch,layer:id.split('.')[0]};
 if(k.name==='job'&&!cur&&String(patch.layer)!==id.split('.')[0])throw new Error('A job is named after its layer: "'+id+'" would be a job of the '+id.split('.')[0]+' layer, and its layer is given as '+String(patch.layer)+'. Name it "'+String(patch.layer)+'.'+id.split('.').slice(1).join('.')+'".');
 const layer=st.layer?String((cur?st.layer(cur):'')||st.layer(patch)):k.layer;
 // A layer may add its own yes/no field to any class it reads, and only that layer changes or removes it.
 let own=true;
 if(k.name==='class'&&cur&&'fields' in patch){const old=checkedIn(cur.fields,id),now=checkedIn(patch.fields,id);
  const gone=old.filter(o=>!now.some(n=>same(n,o))),added=now.filter(n=>!old.some(o=>same(n,o)));
  for(const m of gone)if(!c.writes.includes(m.by))throw new Error('Field "'+m.name+'" of class "'+id+'" belongs to the '+m.by+' layer: only that layer changes or removes it.');
  if(Object.keys(patch).every(x=>x==='fields')&&same(plain(patch.fields),plain(cur.fields))&&[...gone,...added].every(m=>c.writes.includes(m.by))&&sees(c,layer))own=false;}
// (an outside user changes an object that names them among its writers: that, not a layer, is their right to it)
 const who=personOf(c);
 const named=!!who&&!!cur&&!k.table&&k.name!=='class'&&namedTo(namesOf(cur.__writers)||[],who);
 // (and adds an object of their own to a class that takes entries from members: it is theirs to read and change)
 const enters=!!who&&!cur&&k.entries==='members'&&!k.table&&mode!=='restore';
 if(enters)noWrite(c);else if(own&&!named)mayWrite(c,k,layer);
 if(k.name==='component')await checkComponent(db,id,patch,c);
 const next=await merged(db,k,id,cur,patch);
 if(k.name==='agent')await checkAgent(db,id,next,!cur);
 if(k.name==='page'){const seen:Row={...next,id};await checkPage(db,seen);delete seen.id;Object.assign(next,seen);}
 if(k.name==='component')await checkComponent(db,id,next,c);
 if(k.name==='resource')await (await import('./resources')).checkResource(id,next,cur);
 if(k.name==='user')await (await import('./access')).checkUser(db,id,next,cur);
 if(k.name==='link')await (await import('./find')).checkLink(db,next);
 if(k.name==='file')(await import('./drive')).checkFile(next);
 if(k.name==='source')await (await import('./sources')).checkSource(id,next,cur,c);
 if(k.name==='connection')(await import('./connections')).checkConnection(c);
 if(k.name==='feed')await (await import('./feeds')).checkFeed(db,c,next);
 const changes:Row={};for(const f of writableFields(k))if(!same(cur?.[f.key],next[f.key]))changes[f.key]=cur?{from:cur[f.key]??null}:{};
 const generic=!k.table&&k.name!=='class';const acl=generic?aclFor(c,k,cur,want):undefined;
 if(acl){const was={readers:cur?namesOf(cur.__readers):null,writers:cur?(namesOf(cur.__writers)||[]):[]};
  if(!same(was.readers,acl.readers))changes['(readers)']={from:was.readers??'everyone',to:acl.readers??'everyone'};
  if(!same(was.writers,acl.writers))changes['(writers)']={from:was.writers,to:acl.writers};}
 if(cur&&!Object.keys(changes).length)return {id,unchanged:true};
 const version=await nextVersion(db,k,id,cur);
 const action=mode==='restore'?'restore':cur?'update':'create';
 await atomic(db,k,async q=>{await st.save(q,id,next,cur,c.by,version,acl);await record(q,k,id,version,action,changes,c.by,reason,c.task);});await announce(db,k,id,action,c.by,Object.keys(changes).filter(x=>!x.startsWith('(')));
 return {id,version,[cur?'changed':'created']:cur?Object.keys(changes):true,...(acl&&acl.readers!==null?{readers:acl.readers}:{})};
}
// One write: the object's own fields go through put (its layer writes them); a yes/no field of another layer is set by that layer.
async function write(db:EntityDb,c:Caller,k:Kind,id:string,d:Row,reason:string,mode:'create'|'update'|'save',want:{readers?:unknown;writers?:unknown}={}):Promise<Row>{
 const defs=await checkedFields(db,k);const mine=Object.keys(d).filter(x=>defs.some(m=>m.name===x));
 if(!mine.length){if(mode==='update')await gate(db,k,'update',id);return put(db,c,k,id,d,reason,mode,want);}
 mayRead(c,k);
 for(const x of mine){const def=defs.find(m=>m.name===x)!;if(typeof d[x]!=='boolean'&&d[x]!==null)throw new Error('"'+x+'" of class "'+k.name+'" is true or false.');
  if(!c.writes.includes(def.by))throw new Error('"'+x+'" of class "'+k.name+'" is filled in by the '+def.by+' layer; you write '+c.writes.join(' and ')+'.');}
 const rest=Object.fromEntries(Object.entries(d).filter(([x])=>!mine.includes(x)));let out:Row={id};
 if(c.user)throw new Error('"'+mine[0]+'" is filled in by a layer of the platform, not by an outside user.');
 if(Object.keys(rest).length||mode==='create'||want.readers!==undefined||want.writers!==undefined){if(mode==='update')await gate(db,k,'update',id);out=await put(db,c,k,id,rest,reason,mode,want);}
 return {...out,...await setChecked(db,c,k,id,Object.fromEntries(mine.map(x=>[x,d[x]===true])),reason)};
}
const dataOf=(v:unknown,what='data'):Row=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new Error(what+' is an object of field values: {name: "…", population: 5}.');return v as Row;};
const newId=()=>globalThis.crypto.randomUUID();
const checkId=(k:Kind,id:string)=>{if(k.name!=='class'&&k.name!=='job'&&!ID.test(id))throw new Error('An id is up to 120 letters, digits, and . _ : - characters.');return id;};
const wantOf=(a:{readers?:unknown;writers?:unknown})=>({...(a.readers!==undefined?{readers:a.readers}:{}),...(a.writers!==undefined?{writers:a.writers}:{})});
export async function create(db:EntityDb,c:Caller,a:{class?:string;id?:string;data?:unknown;items?:unknown;reason?:string;readers?:unknown;writers?:unknown}):Promise<unknown>{
 const k=await need(db,a.class);const reason=reasonOf(a.reason);const want=wantOf(a);
 if(a.items!==undefined&&a.items!==null&&(a.id!==undefined||a.data!==undefined))throw new Error('Make one object ({id, data}) or several ({items: [{id, data}, …]}), not both.');
 if(Array.isArray(a.items)){
  if(a.items.length>500)throw new Error('At most 500 items in one call.');const done:Row[]=[],failed:Row[]=[];
  for(const [i,it] of (a.items as Row[]).entries()){try{const d=dataOf(it?.data??it,'each item');const id=checkId(k,String(it?.id||d.id||d.name||newId()));const own=it&&it.data!==undefined&&(it.readers!==undefined||it.writers!==undefined)?wantOf(it as {readers?:unknown;writers?:unknown}):want;done.push(await write(db,c,k,id,d,reason,'create',own));}
   catch(e){failed.push({item:i,error:String((e as Error).message)});}}
  return {created:done.length,ids:done.map(d=>d.id).slice(0,100),failed};
 }
 const d=dataOf(a.data);const id=checkId(k,String(a.id||d.id||(k.name==='class'?d.name:'')||(k.table?'':newId())));
 if(!id)throw new Error('Name the id of the new '+k.name+'.');
 return write(db,c,k,id,d,reason,'create',want);
}
// All the objects a condition matches, for an update or a delete of many: named first, then written one by one (each
// its own version, so history, restore and task.undo see them like any other change).
const MANY=5000;
async function matching(db:EntityDb,c:Caller,k:Kind,a:{id?:string;where?:unknown}):Promise<string[]>{
 if(a.id)throw new Error('Name one object ({id}) or all that match ({where}), not both.');
 if(k.table||k.name==='class')throw new Error('"where" changes many objects of a class of objects; a '+k.name+' is changed one at a time ({id}).');
 if(c.user)throw new Error('Many objects at once are changed by those who work in the layer.');
 if(a.where===null||typeof a.where!=='object'||Array.isArray(a.where))throw new Error('where is a condition, as in list: {country: "FR"}; {} is every object of the class.');
 const ids:string[]=[];
 for(let offset=0;;offset+=500){const page=await list(db,c,{class:k.name,where:a.where,fields:['id'],sort:'id',limit:500,offset}) as {rows:Row[]};
  for(const r of page.rows)ids.push(String(r.id));if(page.rows.length<500)break;
  if(ids.length>MANY)throw new Error('More than '+MANY.toLocaleString('en')+' objects match: narrow where and do it in parts.');}
 return ids;
}
async function many(ids:string[],dry:unknown,word:string,one:(id:string)=>Promise<unknown>):Promise<Row>{
 if(dry===true)return {dry:true,matched:ids.length,ids:ids.slice(0,100)};
 let done=0;const failed:Row[]=[];
 for(const id of ids){try{await one(id);done++;}catch(e){if(failed.length<50)failed.push({id,error:String((e as Error).message)});}}
 return {matched:ids.length,[word]:done,failed};
}
export async function update(db:EntityDb,c:Caller,a:{class?:string;id?:string;where?:unknown;dry?:unknown;data?:unknown;reason?:string;readers?:unknown;writers?:unknown}):Promise<unknown>{
 const k=await need(db,a.class);const want=wantOf(a);
 if(a.where!==undefined){const data=dataOf(a.data),reason=reasonOf(a.reason);noWrite(c);if(!Object.keys(data).length)throw new Error('Say what changes: data: {field: value}.');
  return many(await matching(db,c,k,a),a.dry,'updated',id=>write(db,c,k,id,data,reason,'update',want));}
 if(a.dry===true){const cur=await storeOf(k).read(db,String(a.id||''));if(!cur)throw new Error('No '+k.name+' "'+String(a.id||'')+'".');reasonOf(a.reason);return {dry:true,matched:1,ids:[String(a.id)]};}
 return write(db,c,k,String(a.id||''),a.data===undefined&&Object.keys(want).length?{}:dataOf(a.data),reasonOf(a.reason),'update',want);
}
// Create or change, whichever applies.
export async function save(db:EntityDb,c:Caller,a:{class?:string;id?:string;data?:unknown;reason?:string}):Promise<Row>{
 const k=await need(db,a.class);return write(db,c,k,checkId(k,String(a.id||'')),dataOf(a.data),reasonOf(a.reason),'save');
}
export async function remove(db:EntityDb,c:Caller,a:{class?:string;id?:string;where?:unknown;dry?:unknown;reason?:string}):Promise<unknown>{
 const k=await need(db,a.class);const reason=reasonOf(a.reason);const id=String(a.id||'');const st=storeOf(k);
 if(a.where!==undefined){mayWrite(c,k,k.layer);return many(await matching(db,c,k,a),a.dry,'deleted',one=>remove(db,c,{class:k.name,id:one,reason}));}
 if(!k.writable)mayWrite(c,k,k.layer);
 if(!id)throw new Error('Name the '+k.name+' to delete: {id: "…"}.');
 const cur=await st.read(db,id);if(!cur)throw new Error('No '+k.name+' "'+id+'".');
 if(a.dry===true){if(c.user?!(namesOf(cur.__writers)||[]).includes(c.user):true)mayWrite(c,k,st.layer?st.layer(cur):k.layer);return {dry:true,matched:1,ids:[id]};}
 if(k.name==='user')await (await import('./access')).checkUser(db,id,null,cur);
 if(k.name==='component'&&c.by!=='platform'&&(id in (await import('./components')).COMPONENTS||cur.kind==='drawn'))throw new Error('"'+id+'" is one of the platform\'s components (how a block is drawn): it is used, not deleted.');
 if(c.user&&(k.table||k.name==='class'||!namedTo(namesOf(cur.__writers)||[],c.user)))throw new Error('This '+k.name+' is not yours to delete.');
 if(!c.user&&!(personOf(c)&&!k.table&&k.name!=='class'&&(namesOf(cur.__writers)||[]).includes(personOf(c))))mayWrite(c,k,st.layer?st.layer(cur):k.layer);await gate(db,k,'delete',id);
 // An object that others of its own layer point to (a ref field of theirs names it) stays until they point elsewhere:
 // a layer leaves nothing of its own pointing at what is not there. What another layer made from it does not hold
 // it back — that layer hears of the delete (<class>.changed) and follows.
 if(!k.table&&k.name!=='class'){const by=(await db.query<{by_kind:string;by_id:string;rel:string}>(`with recursive up(name,parent,n) as (select name,parent,0 from object_kinds where name=$1
    union all select o.name,o.parent,up.n+1 from object_kinds o join up on o.name=up.parent where up.n<8)
   select by_kind, by_id, rel from object_links where to_id=$2 and to_kind in (select name from up) and by_kind<>'link' and not (by_kind=$1 and by_id=$2) and by_kind in (select name from object_kinds where layer=$3) order by by_kind, by_id limit 4`,[k.name,id,k.layer])).rows;
  if(by.length)throw new Error('This '+k.name+' is pointed to by '+by.slice(0,3).map(r=>r.by_kind+' "'+r.by_id+'" ('+r.rel+')').join(', ')+(by.length>3?' and more':'')+': change or delete '+(by.length>1?'them':'it')+' first ('+by[0].by_kind+'.list({where: {'+by[0].rel+': "'+id+'"}}) finds them).');}
 const version=await nextVersion(db,k,id,cur);
 const changes:Row={};for(const f of writableFields(k))if(cur[f.key]!==undefined&&cur[f.key]!==null)changes[f.key]={from:cur[f.key]};
 await atomic(db,k,async q=>{await st.remove(q,id);if(k.name==='user')await q.query('update platform_keys set revoked_at=now() where user_id=$1 and revoked_at is null',[id]);await record(q,k,id,version,'delete',changes,c.by,reason,c.task);});await announce(db,k,id,'delete',c.by);
 return {id,deleted:true};
}

// ───────────── history ─────────────
export async function history(db:EntityDb,c:Caller,a:{class?:string;id?:string;limit?:number}):Promise<unknown>{
 const k=await need(db,a.class);mayRead(c,k);
 if(k.history==='none')return {history:'none',note:'Class "'+k.name+'" keeps no history.'};
 // The past of an object is read by those who may read the object: a member who may not gets what a member gets for
 // an object that is not there; a run that reads it writes for no more people than may read it.
 if(!k.table){const now=await readOne(db,k,String(a.id||''));
  if(c.user&&(!now||!mayUserRead(c,now)))return {class:k.name,id:a.id,kept:'every version',versions:[]};if(now)saw(c,[now]);}
 const rows=(await db.query<Row>(`select version, action, changes, by, reason, task, at from object_changes where kind=$1 and object_id=$2 order by version desc limit $3`,[k.name,String(a.id||''),Math.min(200,Math.max(1,Number(a.limit)||20))])).rows;
 const cut=(v:unknown)=>{const s=JSON.stringify(v??null);return s.length>600?s.slice(0,600)+'… ('+s.length+' characters)':v;};
 // A record holds what each field was before; what it became is the next record's "before", or what it is now.
 const cur=await storeOf(k).read(db,String(a.id||'')).catch(()=>null);const after=new Map<string,unknown>();
 return {class:k.name,id:a.id,kept:'every version',
  versions:rows.map(r=>({version:r.version,action:r.action,by:r.by,reason:r.reason,...(r.task?{task:r.task}:{}),at:iso(r.at),changes:Object.fromEntries(Object.entries((r.changes as Record<string,{from?:unknown;to?:unknown}>)||{}).map(([f,x])=>{
   const to='to' in x?x.to:r.action==='delete'?null:after.has(f)?after.get(f):(cur?.[f]??null);after.set(f,'from' in x?x.from:null);
   return [f,{...('from' in x?{from:cut(x.from)}:{}),to:cut(to)}];}))}))};
}
// Put an object back to how it was at a version: undo every later change, as one new change.
const wholeVersion=(v:unknown):number=>{const n=Number(v);if(typeof v==='boolean'||v===''||!Number.isInteger(n)||n<1||n>2_000_000_000)throw new Error('version is a whole number, 1 or more (history({id}) lists the versions).');return n;};
export async function restore(db:EntityDb,c:Caller,a:{class?:string;id?:string;version?:number;at?:unknown;dry?:boolean;reason?:string}):Promise<unknown>{
 const k=await need(db,a.class);const reason=reasonOf(a.reason);
 if(a.at!==undefined&&a.at!==null&&a.version!==undefined&&a.version!==null)throw new Error('Go back to a version ({version}) or to a moment ({at}), not both.');
 if(c.user&&!k.table&&k.name!=='class'){const seen=await readOne(db,k,String(a.id||''));if(!seen||!mayUserRead(c,seen))throw new Error('No '+k.name+' "'+String(a.id||'')+'".');}
 if(a.at!==undefined&&a.at!==null)return restoreTo(db,c,k,a.id===undefined||a.id===null||a.id===''?null:String(a.id),a.at,reason,a.dry===true);
 const id=String(a.id||''),to=wholeVersion(a.version);
 if(k.history==='none')throw new Error('Class "'+k.name+'" keeps no history to restore from.');
 if(!(to>=1))throw new Error('version: the version to go back to (history lists them).');
 const st=storeOf(k);if(!k.writable)mayWrite(c,k,k.layer);const cur=await st.read(db,id);
 const later=(await db.query<Row>(`select version, changes from object_changes where kind=$1 and object_id=$2 and version > $3 and action <> 'mark' order by version desc`,[k.name,id,to])).rows;
 const at=(await db.query<{action:string}>('select action from object_changes where kind=$1 and object_id=$2 and version=$3',[k.name,id,to])).rows[0];
 if(at?.action==='delete'&&later.length)return cur?remove(db,c,{class:k.name,id,reason:reason+' (back to version '+to+', when it was deleted)'}):{id,unchanged:true};
 if(!at)throw new Error('Version '+to+' of '+k.name+' "'+id+'" is not kept (history lists the versions kept).');
 if(!later.length)return {id,unchanged:true,note:'Version '+to+' is the current one.'};
 const state:Row={};for(const f of writableFields(k))if(cur&&cur[f.key]!==undefined)state[f.key]=cur[f.key];
 for(const r of later)for(const [f,x] of Object.entries((r.changes as Record<string,{from?:unknown}>)||{}))if(!f.startsWith('('))state[f]=x.from??null;
 return put(db,c,k,id,state,reason+' (back to version '+to+')','restore');
}
// A class as it was at a moment: every later change undone, in the database, so where, sort and counts work as on the
// present. An object made since is not there; one deleted since is.
function asOf(x:Ctx&{from:string;base:string},k:Kind,c:Caller,at:unknown):string{
 if(k.table||k.name==='class')throw new Error('"at" reads a class of objects as it was at a moment; "'+k.name+'" is read as it is now (history shows the changes of one).');
 if(k.history==='none')throw new Error('Class "'+k.name+'" keeps no history.');
 if(c.user)throw new Error('The past of a class is read by the platform\'s agents.');
 const t=ago(at)??isoDate(at,'at');x.params.push(t);const n=x.params.length;
 x.from=`(with ch as (select object_id, version, action, changes from object_changes where kind=$1 and at > $${n}::timestamptz and action<>'mark'),
   first as (select distinct on (object_id) object_id, action from ch order by object_id, version),
   f as (select distinct on (ch.object_id, e.key) ch.object_id, e.key, e.value->'from' v from ch, jsonb_each(ch.changes) e where left(e.key,1)<>'(' order by ch.object_id, e.key, ch.version),
   undo as (select object_id, coalesce(jsonb_object_agg(key,v) filter (where v is not null and v<>'null'::jsonb),'{}'::jsonb) put, coalesce(array_agg(key) filter (where v is null or v='null'::jsonb),'{}'::text[]) gone from f group by object_id)
  select $1::text kind, coalesce(o.id,first.object_id) id, (coalesce(o.data,'{}'::jsonb) - coalesce(undo.gone,'{}'::text[])) || coalesce(undo.put,'{}'::jsonb) data, o.version, o.created_by, o.updated_by, o.created_at, o.updated_at, o.readers, o.writers
  from (select * from objects where kind=$1) o full join first on first.object_id=o.id left join undo on undo.object_id=coalesce(o.id,first.object_id)
  where first.action is null or first.action<>'create') objects`;
 return t;
}
// Back to a moment: one object, or (no id) every object of the class changed since. Each is one new change.
async function restoreTo(db:EntityDb,c:Caller,k:Kind,id:string|null,at:unknown,reason:string,dry:boolean):Promise<Row>{
 const x=await ctxOf(db,k);const t=asOf(x,k,c,at);mayWrite(c,k,k.layer);
 const ids=id?[id]:(await db.query<{object_id:string}>(`select distinct object_id from object_changes where kind=$1 and at > $2::timestamptz and action<>'mark' limit 5001`,[k.name,t])).rows.map(r=>r.object_id);
 if(ids.length>5000)throw new Error('More than 5,000 objects of "'+k.name+'" changed since then: go back in steps, to a later moment first.');
 x.params.push(ids);const then=new Map((await db.query<Row>(`select * from ${x.from} where id = any($${x.params.length}::text[])`,x.params)).rows.map(r=>[String(r.id),r]));
 const restored:string[]=[],removed:string[]=[],failed:Row[]=[];let unchanged=0;const st=storeOf(k),fields=writableFields(k);
 for(const oid of ids){try{
  const was=then.get(oid),cur=await st.read(db,oid);
  if(!was){if(!cur){unchanged++;continue;}if(!dry)await remove(db,c,{class:k.name,id:oid,reason:reason+' (it was not there at '+t+')'});removed.push(oid);continue;}
  const state:Row={};for(const f of fields)state[f.key]=(was.data as Row)?.[f.key]??null;
  if(cur&&fields.every(f=>same(cur[f.key],state[f.key]))){unchanged++;continue;}
  if(!dry)await put(db,c,k,oid,state,reason+' (as at '+t+')','restore');restored.push(oid);
 }catch(e){failed.push({id:oid,error:String((e as Error).message)});}}
 return {class:k.name,as_at:t,...(dry?{dry:true}:{}),restored:restored.length,removed:removed.length,unchanged,ids:[...restored,...removed].slice(0,100),failed:failed.slice(0,50)};
}
// All the stored data back to a moment: the data tables (their history is recorded by the database) and every class
// agents made. The platform's own records (tasks, messages, jobs, agents, the classes themselves) stay as they are.
export async function backTo(db:EntityDb,c:Caller,a:{at?:unknown;reason?:string;dry?:boolean}):Promise<Row>{
 noWrite(c);const reason=reasonOf(a.reason);const t=ago(a.at)??isoDate(a.at,'at');
 const {dataBackTo}=(await installed()).hooks;const tables=dataBackTo?await dataBackTo(db,{at:t,dry:a.dry===true}):{};
 const classes:Row[]=[];
 for(const k of await allKinds(db)){if(k.origin!=='agent'||k.table||k.history==='none')continue;
  try{const r=await restoreTo(db,c,k,null,t,reason,a.dry===true);if(Number(r.restored)||Number(r.removed)||(r.failed as unknown[]).length)classes.push(r);}catch(e){classes.push({class:k.name,error:String((e as Error).message)});}}
 return {as_at:t,...(a.dry?{dry:true}:{}),tables,classes};
}
// Undo everything one task changed: each object goes back to how it was before the task's first change to it. An
// object someone changed again afterwards is left alone and reported.
export async function undoTask(db:EntityDb,c:Caller,a:{id?:string;reason?:string;dry?:boolean}):Promise<Row>{
 const task=String(a.id||'');const reason=reasonOf(a.reason);
 const rows=(await db.query<{kind:string;object_id:string;v:number;mv:number;latest:number;first:string}>(`select c.kind, c.object_id, min(c.version)::int v, max(c.version)::int mv,
   (select max(l.version)::int from object_changes l where l.kind=c.kind and l.object_id=c.object_id and l.action<>'mark') latest, (array_agg(c.action order by c.version))[1] first
  from object_changes c where c.task=$1 and c.action<>'mark' and not exists (select 1 from object_changes u where u.kind=c.kind and u.object_id=c.object_id and u.version>c.version and u.reason like '%(undo of task '||$1||')')
  group by 1,2 order by 1,2 limit 5001`,[task])).rows;
 if(!task)throw new Error('Name the piece of work to undo: {id: "run_…"} (a /run answer names its run; task.list({}) shows the work of jobs and agents).');
 if(!rows.length&&!(await db.query('select 1 from object_changes where task=$1 limit 1',[task])).rows.length)throw new Error('Nothing that was changed carries the name "'+task+'".');
 const more=rows.length>5000;if(more)rows.length=5000;
 const mine=await kindsSeen(db,c);
 const undone:Row[]=[],conflicts:Row[]=[];let failed:Row[]=[];
 for(const round of [1,2]){const todo=round===1?rows:rows.filter(r=>failed.some(f=>f.class===r.kind&&f.id===r.object_id));if(round===2&&(!todo.length||a.dry))break;failed=[];
 for(const r of todo){try{
  if(!mine.includes(r.kind))continue;
  if(r.latest>r.mv){conflicts.push({class:r.kind,id:r.object_id,note:'changed again since (version '+r.latest+')'});continue;}
  const k=await need(db,r.kind);if(!c.writes.includes('work')&&!c.writes.includes(k.layerField?String(((await storeOf(k).read(db,r.object_id))||{})[k.layerField]??k.layer):k.layer))throw new Error('Class "'+k.name+'" belongs to the '+k.layer+' layer.');
  if(!a.dry){const why=reason+' (undo of task '+task+')';
   if(r.first==='create'){if(await storeOf(k).read(db,r.object_id))await remove(db,c,{class:r.kind,id:r.object_id,reason:why});}
   else await restore(db,c,{class:r.kind,id:r.object_id,version:r.v-1,reason:why});}
  undone.push({class:r.kind,id:r.object_id});
 }catch(e){failed.push({class:r.kind,id:r.object_id,error:String((e as Error).message)});}}}
 return {task,...(a.dry?{dry:true}:{}),undone:undone.length,objects:undone.slice(0,100),conflicts:conflicts.slice(0,50),failed:failed.slice(0,50),...(more?{more:true,note:'5,000 objects at a time: call again for the rest.'}:{})};
}

// ───────────── what an action needs before it may run ─────────────
// A class may have yes/no fields that another layer fills in (an approval by the audit layer, say). Such a field is
// set on the object as it is at that moment: when the object changes it is no longer true. An action the field lists
// in needed_for is refused by the platform on an object where it is not true — there is no way round it short of
// changing the class, which only the field's own layer may do.
async function checkedOf(db:EntityDb,k:Kind,rows:Row[]):Promise<Map<string,Record<string,boolean>>>{
 const out=new Map<string,Record<string,boolean>>();const defs=await checkedFields(db,k);if(!defs.length||!rows.length)return out;
 const by=new Map(rows.map(r=>[idOf(k,r),r]));for(const id of by.keys())out.set(id,Object.fromEntries(defs.map(m=>[m.name,false])));
 const set=(await db.query<Row>('select object_id, mark, version, at from object_marks where kind=$1 and object_id = any($2::text[])',[k.name,[...by.keys()]])).rows;
 for(const m of set){const r=by.get(String(m.object_id))!;const o=out.get(String(m.object_id))!;if(!(String(m.mark) in o))continue;
  o[String(m.mark)]=k.table?!(r.updated_at instanceof Date)||r.updated_at.getTime()<=new Date(String(m.at)).getTime():Number(r.version)===Number(m.version);}
 return out;
}
async function gate(db:EntityDb,k:Kind,action:string,id?:string):Promise<void>{
 const needed=(await checkedFields(db,k)).filter(m=>m.needed_for.includes(action));if(!needed.length)return;
 if(!id)throw new Error(k.name+'.'+action+' needs "'+needed[0].name+'" to be true on the object it acts on: name its id.');
 const r=await readOne(db,k,id);const has=r?(await checkedOf(db,k,[r])).get(idOf(k,r))||{}:{};
 for(const m of needed)if(!has[m.name])throw new Error(k.name+'.'+action+' is refused: "'+m.name+'" is not true on '+k.name+' "'+id+'"'+(m.means?' ('+m.means+')':'')+' — it is cleared whenever the object changes. The '+m.by+' layer sets it: '+k.name+'.update({id, data: {'+m.name+': true}, reason}).');
}
async function setChecked(db:EntityDb,c:Caller,k:Kind,id:string,values:Record<string,boolean>,reason:string):Promise<Row>{
 const r=await readOne(db,k,id);if(!r)throw new Error('No '+k.name+' "'+id+'".');const oid=idOf(k,r);const version=k.table?0:Number(r.version)||0;
 const before=(await checkedOf(db,k,[r])).get(oid)||{};const changes:Row={};
 await atomic(db,k,async q=>{
 for(const [name,v] of Object.entries(values)){
  if(v)await q.query(`insert into object_marks(kind,object_id,mark,version,by,reason) values ($1,$2,$3,$4,$5,$6) on conflict (kind,object_id,mark) do update set version=excluded.version, by=excluded.by, reason=excluded.reason, at=now()`,[k.name,oid,name,version,c.by,reason.slice(0,1000)]);
  else await q.query('delete from object_marks where kind=$1 and object_id=$2 and mark=$3',[k.name,oid,name]);
  changes[name]={from:!!before[name],to:v};
 }
 await record(q,k,oid,version,'mark',changes,c.by,reason,c.task);});
 await announce(db,k,oid,'set',c.by,Object.keys(values));
 return {id:oid,set:Object.keys(values)};
}

// An action given a list of objects (a message's): it gets the ones it may act on; with none, it is refused.
async function gated(db:EntityDb,k:Kind,action:string,args:Row,id?:string):Promise<Row>{
 if(id||!Array.isArray(args.ids)){await gate(db,k,action,id);return args;}
 const needed=(await checkedFields(db,k)).filter(m=>m.needed_for.includes(action));if(!needed.length)return args;
 const ok:string[]=[],no:string[]=[];
 for(const x of (args.ids as unknown[]).map(String)){try{await gate(db,k,action,x);ok.push(x);}catch{no.push(x);}}
 if(!ok.length)throw new Error(k.name+'.'+action+' is refused: "'+needed.map(m=>m.name).join('", "')+'" is not true on any of the '+no.length+' objects named.');
 return {...args,ids:ok,...(no.length?{refused:no}:{})};
}

// ───────────── a class's own actions ─────────────
export async function act(db:EntityDb,c:Caller,a:{class?:string;action?:string;id?:string;args?:unknown}):Promise<unknown>{
 const k=await need(db,a.class);mayRead(c,k);const action=String(a.action||'');let args=(a.args&&typeof a.args==='object'&&!Array.isArray(a.args)?a.args:{}) as Row;
 const app=await installed(),OPS=app.operations,toolsFor=(l:Layer)=>operationsFor(app,l);
 const opName=k.name+'.'+action;const op=OPS[opName]?[opName,OPS[opName]] as const:null;
 if(op){
  if(op[1].id==='required'&&!a.id)throw new Error(opName+' acts on one object: name its id.');
  args=await gated(db,k,action,args,a.id);
  if(!c.writes.some(l=>toolsFor(l as Layer).includes(op[0])))throw new Error('Action "'+action+'" of class "'+k.name+'" belongs to the '+op[1].layer+' layer, above yours; ask that layer with a message (message.send).');
  return op[1].run(db,{...args,...(a.id?{id:String(a.id)}:{})} as never,c);
 }
// A method: its script runs at once, inside the caller's run. Called by its own layer (or the manager) it has the
// rights of the class's layer; called from another layer it reads only.
 const m=(await methodsOf(db,k)).find(x=>x.name===action);
 if(!m)throw new Error('Class "'+k.name+'" has no action "'+action+'". class.get({id: "'+k.name+'"}) lists its actions.');
 if(c.user)throw new Error('Methods are not open to outside users yet.');
 if(!m.static&&a.id&&!(await readOne(db,k,String(a.id))))throw new Error('No '+k.name+' "'+String(a.id)+'".');
 args=await gated(db,k,action,args,a.id);
 if(!m.static&&!a.id&&!Array.isArray(args.ids))throw new Error(k.name+'.'+action+' acts on one object: name its id.');
 const {run}=await import('./language/interpreter');
 const from=c.readonly||(c.writes.includes(k.layer)?'':c.writes.join(' and '));const json=(v:unknown)=>JSON.parse(JSON.stringify(v??null));
 const tools=[...await scriptTools(db,k.layer),...GENERAL.map(g=>k.name+'.'+g)];
 // The class that wrote a method (the class itself, or one it extends): super starts above it.
 const writerOf=async(name:string,start:Kind|null):Promise<Kind|null>=>{for(let cur=start,d=0;cur&&d<6;d++){if((await readMethods(db,cur.name)).some(y=>y.name===name))return cur;cur=cur.parent?await kindOf(db,cur.parent):null;}return null;};
 const above=async(name:string,writer:Kind|null)=>{const w=await writerOf(name,writer?.parent?await kindOf(db,writer.parent):null);return w?{writer:w,method:(await readMethods(db,w.name)).find(y=>y.name===name)!}:null;};
 const runMethod=async(m:Method,writer:Kind|null,args:Row,depth:number):Promise<unknown>=>{
  if(depth>8)throw new Error('Methods call each other more than 8 deep.');
  const inner:Caller={...callerFor(k.layer,c.by+' → '+k.name+'.'+m.name),seen:c.seen,depth,...(c.task?{task:c.task}:{}),...(from?{readonly:from}:{})};
  const object=a.id?await get(db,inner,{class:k.name,id:String(a.id)}):null;
  const r=await run(selfIs(m.script,k.name),{tools,
   params:async tool=>{if(!tool.startsWith('super.'))return methodParams(db,tool);const up=await above(tool.slice(6),writer);const p=up?paramsOf(up.method):[];return p.length?p:null;},
   call:async(tool,x)=>{const xa=(x&&typeof x==='object'&&!Array.isArray(x)?x:{}) as Row;
    // super.<method>(…): the method as the class this one extends has it, on the same object.
    if(tool.startsWith('super.')){const up=await above(tool.slice(6),writer);if(!up)throw new Error('no class that "'+(writer?.name||k.name)+'" extends has a method "'+tool.slice(6)+'"');return json(await runMethod(up.method,up.writer,xa,depth+1));}
    return json(await callTool(db,inner,tool,xa));}},
   {args:json({class:k.name,id:a.id?String(a.id):null,this:object,...args}),budget:{maxMs:5*60_000}});
  if(!r.ok)throw new Error(k.name+'.'+m.name+' '+(r.stopped?'stopped: '+r.stopped.reason:'failed at line '+(r.error?.line??'?')+': '+(r.error?.message??'')));
  return r.returned??null;};
 return runMethod(m,await writerOf(m.name,k),args,(c.depth||0)+1);
}

// ───────────── one way to call everything ─────────────
// A job script (and anything else) calls "<class>.<action>": a platform operation, a general action, or a job attached
// to the class.
// What each general method takes. An argument it does not have is refused, not passed over: a filter spelt wrongly
// would otherwise read everything.
const TAKES:Record<string,string[]>={get:['id','at'],list:['where','q','near','sort','limit','offset','fields','count','group','agg','at'],create:['id','data','items','reason','readers','writers'],
 update:['id','where','data','reason','readers','writers','dry'],delete:['id','where','reason','dry'],history:['id','limit'],restore:['id','version','at','dry','reason'],import:['file','rows','key','map','reason','dry','how','gone'],related:['id','rel','direction','depth','to','limit']};
const MEANT:Record<string,string>={filter:'where',filters:'where',query:'q',search:'q',order:'sort',order_by:'sort',orderBy:'sort',select:'fields',columns:'fields',page:'offset',skip:'offset',top:'limit',max:'limit',version:'at',group_by:'group',groupBy:'group',aggregate:'agg',values:'data',fields_values:'data',why:'reason'};
// Yes/no arguments: anything but true or false is refused, so that a dry run asked for with "yes" is never a real one.
const FLAGS=['dry','read_only','count','all','renew'];
function takes(tool:string,action:string,args:Row):void{
 const ok=TAKES[action];if(!ok)return;
 for(const key of Object.keys(args)){if(ok.includes(key)||key==='class')continue;const meant=MEANT[key];
  throw new Error('"'+tool+'" takes '+ok.join(', ')+'; "'+key+'" is not one of them'+(meant&&ok.includes(meant)?' (did you mean "'+meant+'"?)':'')+'.');}
 if(action==='list'||action==='history'||action==='related'){
  for(const n of ['limit','offset'])if(args[n]!==undefined&&args[n]!==null&&!(Number.isInteger(Number(args[n]))&&Number(args[n])>=(n==='limit'?1:0)&&typeof args[n]!=='boolean'&&args[n]!==''))throw new Error(n+' is a whole number'+(n==='limit'?', 1 or more (500 at most a call; offset gives the next page)':', 0 or more')+'.');}
}
// What is sent is looked at before anything is done with it: a text the database cannot keep (the character U+0000,
// half of a surrogate pair) and a value nested without end are refused in the platform's words.
const LONE=/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
function sound(v:unknown,depth=0):void{
 if(typeof v==='string'){if(v.includes('\u0000')||LONE.test(v))throw new Error('A text holds a character that cannot be kept (U+0000, or half of a pair): send plain Unicode text.');return;}
 if(v===null||typeof v!=='object')return;
 if(depth>=40)throw new Error('What was sent is nested more than 40 deep.');
 if(Array.isArray(v)){for(const x of v)sound(x,depth+1);return;}
 for(const [key,x] of Object.entries(v)){sound(key);sound(x,depth+1);}
}
export async function callTool(db:EntityDb,c:Caller,tool:string,args:Row):Promise<unknown>{
 sound(args);
 const {operations:OPS}=await installed();const op=OPS[tool];
 const cls=classOf(tool),action=actionOf(tool);
 if(c.readonly&&((op&&!(c.readonly===KEY_READS&&op.reads))||action==='emit'))noWrite(c);
 // Rights are checked when the call is made, whoever makes it: an operation belongs to a layer.
 // (one that is a person's own business — their own accounts — is reached by whoever they are)
 if(op&&!op.personal&&!op.tool&&!sees(c,op.layer))throw new Error('"'+tool+'": '+noReach(op.layer,c));
 if(op&&!op.open&&!c.writes.includes('work')&&!c.writes.includes(op.layer))throw new Error('"'+tool+'" is an operation of the '+op.layer+' layer; you write '+c.writes.join(' and ')+'. Ask that layer with a request (emit request({to: "'+op.layer+'", …})).');
 if(tool==='message.send')await maySend(db,c,String(args.topic||''));
 if(tool==='request.emit')return sendRequest(db,c,args);
 if(action==='emit'&&!op)throw new Error('emit sends a request to another layer: emit request({to, kind, about, body}). The other kinds of message are sent by the platform.');
 // What names one thing is a word or a number: a list or an object given there is said so, not read as its letters.
 if(args.id!==undefined&&args.id!==null&&typeof args.id==='object')throw new Error('id names one thing: a word (got '+(Array.isArray(args.id)?'a list':'an object')+': '+JSON.stringify(args.id).slice(0,40)+'). Nothing was done.');
 for(const f of FLAGS)if(args[f]!==undefined&&args[f]!==null&&typeof args[f]!=='boolean')throw new Error(f+' is true or false (got '+JSON.stringify(args[f]).slice(0,40)+'): nothing was done.');
 if(op?.args){const names=[...op.args.replace(/\[[^\]]*\]/g,'').matchAll(/([a-z_]+)\??\s*(?=[,}:])/g)].map(m=>m[1]);
  for(const key of Object.keys(args))if(!names.includes(key)&&key!=='class')throw new Error('"'+tool+'" takes '+names.join(', ')+'; "'+key+'" is not one of them.');}
 if(op){const k=await kindOf(db,cls);if(k)args=await gated(db,k,action,args,args.id===undefined||args.id===null?undefined:String(args.id));return op.run(db,args as never,c);}
 takes(tool,action,args);
 switch(action){
  case 'get':return get(db,c,{...args,class:cls});
  case 'list':return list(db,c,{...args,class:cls});
  case 'create':return create(db,c,{...args,class:cls});
  case 'update':return update(db,c,{...args,class:cls});
  case 'delete':return remove(db,c,{...args,class:cls});
  case 'history':return history(db,c,{...args,class:cls});
  case 'restore':return restore(db,c,{...args,class:cls});
  case 'import':return (await import('./import')).importRows(db,c,{...args,class:cls});
  case 'related':{const k=await need(db,cls);mayRead(c,k);return (await import('./find')).related(db,c,{...args,class:cls});}
 }
 const {id,...rest}=args;return act(db,c,{class:cls,action,id:id===undefined||id===null?undefined:String(id),args:rest});
}
// Every name a job script of a layer may call: the platform's operations open to the layer, the general actions on
// the classes it reads (the writing ones on those it writes), and the jobs attached to classes as actions.
export async function scriptTools(db:EntityDb,layer:Layer):Promise<string[]>{
 const c=callerFor(layer,'');const out=new Set([...operationsFor(await installed(),layer),'request.emit']);
 for(const k of await allKinds(db)){
  if(!k.layerField&&!sees(c,k.layer))continue;
  for(const v of ['get','list','history','related'])out.add(k.name+'.'+v);
  if((await checkedFields(db,k)).some(m=>c.writes.includes(m.by)))out.add(k.name+'.update');
  if(k.writable&&(k.layerField||c.writes.includes(k.layer)))for(const v of ['create','update','delete','restore','import'])out.add(k.name+'.'+v);
 }
 // The methods of the classes it can read.
 const kinds=new Map((await allKinds(db)).map(k=>[k.name,k]));
 for(const [name,ms] of await allMethods(db)){const k=kinds.get(name);if(k&&sees(c,k.layer))for(const m of ms)out.add(name+'.'+m.name);}
 return [...out];
}

// ───────────── definitions written in the platform's language ─────────────
// class <name> [extends <class>] { fields, methods } and job <layer>.<name> [on <message>] [every <period>] { script }
// (platform/language/define.ts): each is made or brought up to what the text says, through the same writes as everything else.
// How one field of a class is kept and found, changed by itself: the marks a definition gives a field (required,
// unique, indexed, searchable, semantic), each set to yes or no. The same change as writing the class again with the
// mark added or left out — by the same rights, with the same checks — said in one line.
const MARKS=['required','unique','indexed','searchable','semantic'] as const;
export async function markField(db:EntityDb,c:Caller,a:Row):Promise<unknown>{
 const id=String(a.id||''),key=String(a.field||'');const k=await kindOf(db,id);if(!k||k.origin==='platform'||!sees(c,k.layer))throw new Error('There is no class "'+id+'" of yours to mark: class.mark({id: "<class>", field: "<field>", searchable: true, reason}).');
 const fields=((await db.query<{fields:Row[]}>('select fields from object_kinds where name=$1',[id])).rows[0]?.fields||[]).map(f=>({...f}));
 const f=fields.find(x=>x.key===key);if(!f||isChecked(f))throw new Error('Class "'+id+'" has no field "'+key+'" of its own'+(k.parent?' (a field that comes from "'+k.parent+'" is marked there)':'')+'. Its fields: '+fields.filter(x=>!isChecked(x)).map(x=>x.key).join(', ')+'.');
 const given=MARKS.filter(m=>a[m]!==undefined&&a[m]!==null);if(!given.length)throw new Error('Say which mark, yes or no: '+MARKS.join(', ')+' — for example {searchable: true}.');
 for(const m of given){if(typeof a[m]!=='boolean')throw new Error(m+' is true or false.');if(a[m])f[m]=true;else delete f[m];}
 const r=await callTool(db,c,'class.update',{id,data:{fields},reason:a.reason}) as Row;
 return {class:id,field:key,...Object.fromEntries(MARKS.map(m=>[m,!!f[m]])),version:r.version};
}
// A method is kept with its opening lines (each parameter and `this` set from what it is called with); what a person
// reads and writes is the body alone.
const openingOf=(params:string[])=>params.map(p=>'let '+p+' = args.'+p+'; ').join('')+'let this = args.this; ';
const bodyOf=(m:Method)=>{const o=openingOf(m.params||[]);return m.script.startsWith(o)?m.script.slice(o.length):m.script;};
// One method of a class is written, changed or taken away in a line: the rest of the class stays as it is. The script
// is checked as any method's is (class.update does it), so what is kept can run.
export async function setMethod(db:EntityDb,c:Caller,a:Row):Promise<unknown>{
 const id=String(a.id||''),name=String(a.name||'');const k=await kindOf(db,id);if(!k||k.origin==='platform'||!sees(c,k.layer))throw new Error('There is no class "'+id+'" of yours: class.method({id: "<class>", name: "<method>", script: "…", means: "…", reason}).');
 if(!/^[a-z][a-z0-9_]{0,39}$/.test(name))throw new Error('name is the method\'s name: lowercase letters, digits and _.');
 const own=((await db.query<{methods:Method[]}>('select methods from class_wiring where name=$1',[id])).rows[0]?.methods||[]).map(m=>({...m}));const at=own.findIndex(m=>m.name===name);
 if(a.remove===true){if(at<0)throw new Error('Class "'+id+'" has no method "'+name+'" of its own'+(own.length?'. Its own: '+own.map(m=>m.name).join(', ')+'.':'.'));own.splice(at,1);}
 else{const cur=at>=0?own[at]:null;const script=a.script===undefined||a.script===null?(cur?bodyOf(cur):undefined):String(a.script);
  if(!script||!script.trim())throw new Error('script is what the method does, in the platform\'s language: "return self.list({sort: \\"-height\\", limit: n}).rows".');
  const params=a.params===undefined||a.params===null?cur?.params||[]:a.params;if(!Array.isArray(params)||params.some(x=>typeof x!=='string'||!/^[a-z][a-z0-9_]*$/.test(x)||['args','this','self'].includes(x)))throw new Error('params is the names the method takes: ["by_m"] — lowercase, other than args, this and self.');
  const st=a.static===undefined||a.static===null?!!cur?.static:a.static===true;
  const m:Method={name,means:a.means===undefined||a.means===null?cur?.means||'':String(a.means).slice(0,400),script:openingOf(params as string[])+script,...(params.length?{params:params as string[]}:{}),...(st?{static:true}:{})};
  if(at>=0)own[at]=m;else own.push(m);}
 const r=await callTool(db,c,'class.update',{id,data:{methods:own.length?own:null},reason:a.reason}) as Row;
 return {class:id,method:name,...(a.remove===true?{removed:true}:{}),version:r.version};
}
export async function define(db:EntityDb,c:Caller,a:{source?:unknown;reason?:unknown}):Promise<unknown>{
 const {parseDefs}=await import('./language/define');const defs=parseDefs(String(a.source||''));const reason=reasonOf(a.reason);
 // Each class and each job of the text stands on its own: what is right is defined, what is not is left out and
 // reported with why (problems). When nothing of the text can be defined, that is an error.
 return await db.tx(async t=>defineAll({...db,query:t.query} as EntityDb,c,defs as never,reason));
}
async function defineAll(db:EntityDb,c:Caller,defs:{classes:Row[];jobs:Row[];problems?:string[]},reason:string):Promise<unknown>{const done:Row[]=[];const problems=[...(defs.problems||[])];
 // One part of the text: its writes are kept, or undone together when it fails.
 let n=0;const part=async(what:string,fn:()=>Promise<void>):Promise<boolean>=>{const sp='def_'+(++n);await db.query('savepoint '+sp);
  try{await fn();await db.query('release savepoint '+sp);return true;}catch(e){await db.query('rollback to savepoint '+sp);problems.push(what+': '+String((e as Error).message));return false;}};
 // The order things are written in does not matter: a class comes after the class it extends, and a new class exists
 // (without its methods) before any method is checked, so methods may call classes written further down.
 const all=defs.classes as never[] as import('./language/define').Defs['classes'];const sorted:typeof all=[];
 const place=(k:typeof all[number],seen:string[]=[])=>{if(sorted.includes(k)||seen.includes(k.name))return;const up=all.find(x=>x.name===k.extends);if(up)place(up,[...seen,k.name]);sorted.push(k);};
 for(const k of all)place(k);
 const made=new Set<string>();
 for(const k of sorted)await part('class '+k.name+' is not defined',async()=>{const cur=await kindOf(db,k.name);
  // A class with no layer named belongs where it is already, else where the class it extends is (if the caller works there), else to the caller's layer.
  const up=k.extends?await kindOf(db,k.extends):null;const home=cur?cur.layer:up&&c.writes.includes(up.layer)?up.layer:c.writes.includes('data')?'data':c.writes[0];
  // In the shape the class is kept in, so that the same text again is no change.
  const fields=[...k.fields.filter(f=>!f.by).map(f=>({key:f.key,type:f.type,means:f.means||'',...(f.label?{label:f.label}:{}),...(f.required?{required:true}:{}),...(f.unique?{unique:true}:{}),...(f.indexed?{indexed:true}:{}),...(f.searchable?{searchable:true}:{}),...(f.semantic?{semantic:true}:{}),...(f.type==='ref'?{ref:f.ref}:{})})),
   ...k.fields.filter(f=>f.by).map(f=>({key:f.key,type:f.type,means:f.means||'',by:f.by,...(f.needed_for?.length?{needed_for:f.needed_for}:{})}))];
  const data:Row={name:k.name,layer:k.layer||home,fields,methods:k.methods.length?k.methods:null,
   ...(k.title?{title:k.title}:{}),...(k.means?{means:k.means}:{}),...(k.history?{history:k.history}:{}),...(k.entries?{entries:k.entries}:{}),extends:k.extends||null};
  if(!cur&&k.methods.length&&sorted.length>1){await put(db,c,META,k.name,{...data,methods:null},reason,'save');made.add(k.name);}
  else done.push({class:k.name,...await put(db,c,META,k.name,data,reason,'save'),data});
  if(made.has(k.name))done.push({class:k.name,created:true,data});});
 for(const d of done)if(made.has(String(d.class)))await part('class '+String(d.class)+' is defined without its methods',()=>put(db,c,META,String(d.class),d.data as Row,reason,'save').then(()=>{}));
 const jobKind=await need(db,'job');
 for(const j of defs.jobs as never[] as import('./language/define').Defs['jobs'])await part('job '+j.id+' is not defined',async()=>{done.push({job:j.id,...await put(db,c,jobKind,j.id,{script:j.script,triggers:j.triggers,...(j.title?{title:j.title}:{})},reason,'save')});});
 if(!done.length)throw new Error(problems.join(' '));
 return {...(problems.length?{problems,note:'The rest of the text is defined. Correct what is listed in problems and define it again (what is already defined is not changed by the same text).'}:{}),defined:done.map(d=>({...(d.class?{class:d.class}:{job:d.job}),...(d.unchanged?{unchanged:true}:d.created?{created:true}:{changed:d.changed})}))};
}
