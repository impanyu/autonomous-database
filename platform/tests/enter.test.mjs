// Pages take input: a class says it takes entries from the people who use the platform; a page says which fields;
// a person gives the values, and what they add is theirs.
import {test} from 'node:test';import assert from 'node:assert/strict';
import {scratch} from '../../sources/tests/_emit.mjs';
const {at}=scratch('enter',['platform','sources','classes']);
const cls=await at('classes/index'),app=await at('platform/application');app.install({packs:cls.classLibrary()});
const {openDb}=await at('platform/open'),o=await at('platform/objects'),layers=await at('platform/layers'),access=await at('platform/access');
const db=await openDb({memory:true});
const boss=layers.callerFor('work','user:admin'),out=layers.callerFor('io_out','agent:io_out'),data=layers.callerFor('data','agent:data');
const call=(c,t,a)=>o.callTool(db,c,t,a);
const amy=access.callerOfUser({id:'amy',role:'member'}),bob=access.callerOfUser({id:'bob',role:'member'}),sue=access.callerOfUser({id:'sue',role:'io_out'});
const define=src=>call(boss,'class.define',{reason:'for a test',source:src});
test('a class of the data layer may take entries from members; no other class does',async()=>{
 await define('class jot {\n  @layer data\n  @entries members\n  text: text, required, searchable\n  kind: text, indexed\n  done: flag\n  stars: number\n}');
 await define('class ledger_row {\n  @layer data\n  text: text\n}');
 assert.equal((await call(data,'class.get',{id:'jot'})).entries,'members');assert.equal((await call(data,'class.get',{id:'ledger_row'})).entries,undefined);
 await assert.rejects(define('class wrong {\n  @layer data\n  @entries anyone\n  text: text\n}'),/entries is "members"/);
 await assert.rejects(define('class wrong {\n  @layer refine\n  @entries members\n  text: text\n}'),/Only a class of the data layer/);
});
test('a page says what may be entered; what it is told is checked when it is kept',async()=>{
 const page=(id,blocks,more={})=>call(out,'page.create',{id,reason:'a page',data:{title:id,audience:'members',blocks,...more}});
 await assert.rejects(page('p0',[{title:'Add',class:'ledger_row',show:'form',fields:['text']}]),/takes no entries from the people who use the platform.*@entries members/);
 await assert.rejects(page('p0',[{title:'Add',class:'jot',show:'form',fields:['kind']}]),/requires text: name it in fields, or give it in set/);
 await assert.rejects(page('p0',[{title:'Add',class:'jot',show:'form',fields:['text','nope']}]),/fields is what the reader fills in/);
 await assert.rejects(page('p0',[{title:'Add',class:'jot',show:'form',fields:['text'],sort:'text'}]),/takes input and reads nothing: it has no sort/);
 await assert.rejects(page('p0',[{title:'Add',class:'jot',show:'form',fields:['text'],set:{text:'x'}}]),/set is/);
 await assert.rejects(page('p0',[{title:'All',class:'jot',fields:['text'],set:{kind:'x'}}]),/set is for a component that takes input/);
 await assert.rejects(page('p0',[{title:'All',class:'jot',group:['kind'],agg:{n:'count'},edit:['kind']}]),/counts by group are not changed by hand/);
 await assert.rejects(page('p0',[{title:'All',class:'jot',fields:['text','done'],show:'check',with:{title:'text',done:'done'}}]),/a checklist changes its yes\/no field: name it in edit/);
 await page('jots',[{title:'A new one',class:'jot',show:'quick',fields:['text','kind'],set:{done:false},choices:{kind:['idea','todo']},with:{placeholder:'Write…'},done:'Kept.'},
  {title:'How was it',class:'jot',show:'rate',fields:['stars','text'],with:{most:5}},
  {title:'Mine',class:'jot',fields:['text','kind','done'],sort:'text',edit:['text','kind'],remove:true},
  {title:'To do',class:'jot',where:{kind:'todo'},fields:['text','done'],show:'check',with:{title:'text',done:'done'},edit:['done']}]);
});
test('a member enters through the page: the object is theirs, others do not see it, and only what the block names is taken',async()=>{
 const shown=await call(amy,'page.show',{id:'jots'});
 assert.deepEqual(shown.blocks[0],{block:0,title:'A new one',class:'jot',show:'quick',with:{placeholder:'Write…'},inputs:[{key:'text',type:'text',required:true,long:true},{key:'kind',type:'text',choices:['idea','todo']}],can:true,done:'Kept.'});
 const a1=await call(amy,'page.enter',{id:'jots',block:0,data:{text:'Call the printer',kind:'todo'}});assert.equal(a1.entered,true);assert.equal(a1.done,'Kept.');
 await call(amy,'page.enter',{id:'jots',block:0,data:{text:'A thought'}});await call(bob,'page.enter',{id:'jots',block:0,data:{text:'Bob\'s own',kind:'todo'}});
 const kept=await call(data,'jot.get',{id:a1.object});assert.deepEqual([kept.text,kept.kind,kept.done,kept.readers,kept.writers],['Call the printer','todo',false,['amy'],['amy']]);
 await assert.rejects(call(amy,'page.enter',{id:'jots',block:0,data:{text:'x',done:true}}),/takes text, kind — not done/);
 await assert.rejects(call(amy,'page.enter',{id:'jots',block:0,data:{}}),/Nothing was filled in/);
 await assert.rejects(call(amy,'page.enter',{id:'jots',block:0,data:{kind:'idea'}}),/text/);
 await assert.rejects(call(amy,'page.enter',{id:'jots',block:2,data:{text:'x'}}),/object says which row/);
 // each sees their own, with the keys to change them by
 const mine=(await call(amy,'page.show',{id:'jots'})).blocks[2];assert.deepEqual(mine.rows.map(r=>r.text),['A thought','Call the printer']);assert.deepEqual(mine.yours,[true,true]);assert.equal(mine.keys[1],a1.object);
 assert.deepEqual([mine.edit,mine.remove],[[{key:'text',type:'text',long:true},{key:'kind',type:'text'}],true]);
 assert.deepEqual((await call(bob,'page.show',{id:'jots'})).blocks[2].rows.map(r=>r.text),['Bob\'s own']);
 // a member does not reach the class itself: only the page
 await assert.rejects(call(amy,'jot.list',{}),/./);
});
test('a row is changed or deleted by its owner, through a block that lets it, and only a row that block shows them',async()=>{
 const mine=(await call(amy,'page.show',{id:'jots'})).blocks[2],todo=mine.keys[1],thought=mine.keys[0];
 assert.deepEqual(await call(amy,'page.enter',{id:'jots',block:2,object:todo,data:{text:'Call the printer today'}}),{changed:true,object:todo});
 await assert.rejects(call(amy,'page.enter',{id:'jots',block:2,object:todo,data:{done:true}}),/takes text, kind — not done/);
 await call(amy,'page.enter',{id:'jots',block:3,object:todo,data:{done:true}});assert.equal((await call(data,'jot.get',{id:todo})).done,true);
 await assert.rejects(call(amy,'page.enter',{id:'jots',block:3,object:thought,data:{done:true}}),/shows you no such row/,'the checklist shows only what is to do');
 const bobs=(await call(bob,'page.show',{id:'jots'})).blocks[2].keys[0];
 await assert.rejects(call(amy,'page.enter',{id:'jots',block:2,object:bobs,data:{text:'mine now'}}),/shows you no such row/);
 await assert.rejects(call(amy,'page.enter',{id:'jots',block:3,object:todo,remove:true}),/deletes nothing/);
 assert.deepEqual(await call(amy,'page.enter',{id:'jots',block:2,object:thought,remove:true}),{removed:true,object:thought});assert.equal(await call(data,'jot.get',{id:thought}),null);
 const h=await call(data,'jot.history',{id:todo});assert.match(h.versions[0].reason,/changed on page "jots"/);assert.equal(h.versions[0].by,'user:amy');
});
test('one who works in another layer enters as a person too; a key that only reads enters nothing; one who works in the data layer changes any row',async()=>{
 const s1=await call(sue,'page.enter',{id:'jots',block:1,data:{stars:4,text:'Good'}});const kept=await call(data,'jot.get',{id:s1.object});assert.deepEqual([kept.stars,kept.readers,kept.writers],[4,['sue'],['sue']]);
 await call(sue,'page.enter',{id:'jots',block:2,object:s1.object,data:{kind:'idea'}});
 const ro={...amy,readonly:access.KEY_READS};const b0=(await call(ro,'page.show',{id:'jots'})).blocks[0];assert.equal(b0.can,false);await assert.rejects(call(ro,'page.enter',{id:'jots',block:0,data:{text:'x'}}),/only reads/);
 const dana=access.callerOfUser({id:'dana',role:'data'});const all=(await call(dana,'page.show',{id:'jots'})).blocks[2];assert.ok(all.rows.length>=3&&all.yours.every(Boolean));
 await assert.rejects(call(layers.callerFor('refine','agent:refine'),'page.enter',{id:'jots',block:0,data:{text:'x'}}),/person who signed in|person/);
});

test('the library brings whole things to keep: notes, a reading record that reads each address kept, things to do, feedback — each with its page',async()=>{
 const got=await call(boss,'class.install',{ids:['note','reading','todo','feedback','idea','expense_claim'],pages:'members',reason:'to keep'});
 const by=Object.fromEntries(got.installed.map(r=>[r.class,r]));
 assert.deepEqual(by.reading.jobs,['data.read_links_reading']);assert.ok(by.reading.pages.includes('reading_clip'));assert.ok(by.note.pages.includes('note_capture')&&by.note.pages.includes('note_desk'));
 assert.ok(by.todo.pages.includes('todo_checklist'));assert.ok(by.feedback.pages.includes('feedback_rate'));assert.ok(by.idea.pages.includes('idea_wall'));assert.ok(by.expense_claim.pages.includes('expense_claim_entry'));
 const job=await call(data,'job.get',{id:'data.read_links_reading'});assert.deepEqual(job.triggers,[{on:'reading.changed',action:'create'},{on:'reading.changed',action:'update',field:'url'}]);
 // a to-do added, ticked off
 const t=await call(amy,'page.enter',{id:'todo_checklist',block:0,data:{title:'Renew the licence'}});
 let p=await call(amy,'page.show',{id:'todo_checklist'});assert.deepEqual(p.blocks[1].rows.map(r=>r.title),['Renew the licence']);assert.deepEqual(p.blocks[2].rows,[]);
 await call(amy,'page.enter',{id:'todo_checklist',block:1,object:t.object,data:{done:true}});
 p=await call(amy,'page.show',{id:'todo_checklist'});assert.deepEqual([p.blocks[1].rows.length,p.blocks[2].rows.map(r=>r.title)],[0,['Renew the licence']]);
 // what is written on a board is read by everyone, and changed by the one who wrote it
 const i=await call(amy,'page.enter',{id:'idea_wall',block:0,data:{title:'A shorter stand-up'}});
 const seen=(await call(bob,'page.show',{id:'idea_wall'})).blocks[1];assert.deepEqual(seen.rows.map(r=>r.title),['A shorter stand-up']);assert.deepEqual(seen.yours,[false]);
 await assert.rejects(call(bob,'page.enter',{id:'idea_wall',block:1,object:i.object,data:{title:'Mine'}}),/not yours to change|only the objects that name you/);
 // a mark, a note, an expense: each kept as its owner's
 await call(bob,'page.enter',{id:'feedback_rate',block:0,data:{rating:4,comment:'Quick and kind'}});await call(bob,'page.enter',{id:'note_capture',block:0,data:{title:'Ask about the invoice',tags:['money']}});
 await call(bob,'page.enter',{id:'expense_claim_entry',block:0,data:{merchant:'Rail',spent_on:'2026-12-01',amount:42.5}});
 assert.equal((await call(amy,'page.show',{id:'note_capture'})).blocks[1].rows.length,0);assert.equal((await call(bob,'page.show',{id:'note_capture'})).blocks[1].rows[0].title,'Ask about the invoice');
 // the pages are found by what people call them
 for(const [q,id] of [['稍后读','clip'],['待办','checklist'],['笔记','capture'],['form','entry'],['留言板','wall']])assert.ok((await call(out,'page.library',{q})).rows.some(r=>r.id===id),q);
 assert.match((await call(out,'page.library',{class:'ledger_row'})).rows.find(r=>r.id==='entry').note,/takes no entries/);
});
test('an address kept is read by the platform: its title, what it says in short, pages to read on, and its words to find it by',async()=>{
 const http=await import('node:http');
 const html='<html lang="en"><head><title>Ignored</title><meta property="og:title" content="Why rivers bend"><meta name="description" content="Rivers bend because fast water cuts the outer bank."><meta name="author" content="Ada Brook"><meta property="article:published_time" content="2026-11-02T08:00:00Z"></head><body><nav><a href="/home">Home page of the site</a></nav><article><h1>Why rivers bend</h1><p>Fast water on the outside of a curve cuts the bank, and slow water inside drops sand.</p><p>'+'Over years the curve grows into a meander. '.repeat(20)+'</p><p>See <a href="https://example.org/meanders-explained">Meanders explained in full</a> and <a href="/more/oxbow-lakes-and-how-they-form">Oxbow lakes and how they form</a>.</p></article><footer>Footer words</footer></body></html>';
 const srv=http.createServer((q,r)=>{if(q.url==='/robots.txt'){r.writeHead(200,{'content-type':'text/plain'});return r.end('User-agent: *\nDisallow: /private/\n');}if(q.url.startsWith('/a')){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});return r.end(html);}r.writeHead(404);r.end('no');});
 await new Promise(d=>srv.listen(0,'127.0.0.1',d));const base='http://127.0.0.1:'+srv.address().port;
 try{
  // the tool itself: a private address is refused unless the platform is told this one is a test's
  await assert.rejects(call(data,'web.read',{url:'ftp://example.org/x'}),/Only a page of the web/);await assert.rejects(call(data,'web.read',{url:''}),/url is the address/);
  process.env.PLATFORM_LOCAL_SOURCES='on';
  const page=await call(data,'web.read',{url:base+'/a'});
  assert.equal(page.title,'Why rivers bend');assert.equal(page.author,'Ada Brook');assert.equal(page.published,'2026-11-02');assert.match(page.text,/Fast water on the outside/);assert.doesNotMatch(page.text,/Footer words|Home page of the site/);
  assert.deepEqual(page.links.map(l=>l.text),['Meanders explained in full','Oxbow lakes and how they form']);assert.equal(page.links[1].same_site,true);
  await assert.rejects(call(data,'web.read',{url:base+'/private/x'}),/robots\.txt does not allow/);
  // kept through the page, then read by the job that came with the class
  const k=await call(amy,'page.enter',{id:'reading_clip',block:0,data:{url:base+'/a',my_note:'for the river talk'}});assert.equal(k.done,'Kept. It is read in a moment.');
  const jobs=await at('platform/jobs');const ran=async()=>{for(let n=0;n<40;n++){await jobs.dispatch(db);await new Promise(d=>setTimeout(d,150));const w=(await db.query("select count(*)::int n from work_tasks where pool='data.read_links_reading' and status in ('queued','running')")).rows[0].n;if(!w&&n>1)break;}};await ran();
  const r=await call(data,'reading.get',{id:k.object});
  assert.deepEqual([r.title,r.site,r.author,String(r.published).slice(0,10),r.state,r.summary],['Why rivers bend','127.0.0.1','Ada Brook','2026-11-02','read','Rivers bend because fast water cuts the outer bank.']);
  assert.deepEqual(r.further.map(f=>f.title),['Meanders explained in full','Oxbow lakes and how they form']);assert.deepEqual(r.readers,['amy']);assert.equal(r.url,base+'/a');
  // found again by a word of the article, by the one who kept it and nobody else
  const mine=await call(amy,'page.show',{id:'reading_clip',block:1,q:'meander'});assert.deepEqual(mine.blocks[0].rows.map(x=>x.title),['Why rivers bend']);
  assert.deepEqual((await call(bob,'page.show',{id:'reading_clip',block:1,q:'meander'})).blocks[0].rows,[]);
  // an address that cannot be read is kept all the same, and says why
  const bad=await call(amy,'page.enter',{id:'reading_clip',block:0,data:{url:base+'/nothing-here'}});await ran();
  const b=await call(data,'reading.get',{id:bad.object});assert.equal(b.state,'not read');assert.match(b.problem,/404|answered/);
 }finally{delete process.env.PLATFORM_LOCAL_SOURCES;srv.close();}
});

test('a file is handed in through a page: kept as the sender\'s own, shown to them from the page, and nobody names another\'s file',async()=>{
 await call(boss,'class.install',{ids:['handed_file','note'],pages:'members',reason:'files'});
 const bytes=new TextEncoder().encode('The lease runs to 2028.');
 const f=await o.enterFile(db,amy,{page:'handed_file_files',block:0,name:'lease.txt',bytes});assert.match(f.id,/^lease-/);
 const kept=await call(data,'file.get',{id:f.id});assert.deepEqual([kept.readers,kept.name],[['amy'],'lease.txt']);
 const e=await call(amy,'page.enter',{id:'handed_file_files',block:0,data:{file:f.id,title:'The lease',kind:'contract'}});assert.equal(e.done,'Received.');
 const mine=(await call(amy,'page.show',{id:'handed_file_files'})).blocks[1];assert.deepEqual(mine.rows.map(r=>r.title),['The lease']);
 assert.equal(new TextDecoder().decode((await o.openFile(db,amy,{id:f.id,page:'handed_file_files',block:1})).bytes),'The lease runs to 2028.');
 // another person neither opens it nor shows it to themselves by naming it; the same bytes sent by them are their own file
 await assert.rejects(o.openFile(db,bob,{id:f.id,page:'handed_file_files',block:1}),/no file/);
 await assert.rejects(call(bob,'page.enter',{id:'handed_file_files',block:0,data:{file:f.id,title:'Mine'}}),/is not a file of yours/);
 const g=await o.enterFile(db,bob,{page:'handed_file_files',block:0,name:'lease.txt',bytes});assert.notEqual(g.id,f.id);
 // only where the page takes files, and not by a key that only reads
 await assert.rejects(o.enterFile(db,amy,{page:'handed_file_files',block:1,name:'x.txt',bytes}),/takes no file/);await assert.rejects(o.enterFile(db,amy,{page:'jots',block:0,name:'x.txt',bytes}),/takes no file/);
 await assert.rejects(o.enterFile(db,{...amy,readonly:access.KEY_READS},{page:'handed_file_files',block:0,name:'x.txt',bytes}),/only reads/);
 // a text worked on at the writing desk: started with a line, written, saved
 const n=await call(amy,'page.enter',{id:'note_write',block:0,data:{title:'Plan for spring'}});
 const desk=(await call(amy,'page.show',{id:'note_write'})).blocks[1];assert.equal(desk.show,'write');assert.deepEqual(desk.with,{title:'title',body:'body'});
 await call(amy,'page.enter',{id:'note_write',block:1,object:n.object,data:{body:'# Spring\n\nSow in March.'}});assert.equal((await call(data,'note.get',{id:n.object})).body,'# Spring\n\nSow in March.');
});

test('a drawing or a voice note is a file handed in like any other; a block that only takes fields takes no file',async()=>{
 await call(out,'page.create',{id:'by_hand',reason:'to draw and to say',data:{title:'By hand',audience:'members',blocks:[
  {title:'Sign here',class:'handed_file',show:'sketch',fields:['file','title'],with:{height:180}},
  {title:'Say it',class:'handed_file',show:'voice',fields:['file','title'],with:{most_s:60}},
  {title:'Type it',class:'note',show:'quick',fields:['title']}]}});
 const shown=(await call(amy,'page.show',{id:'by_hand'})).blocks;assert.deepEqual(shown.map(b=>[b.show,b.can]),[['sketch',true],['voice',true],['quick',true]]);
 const png=new Uint8Array([137,80,78,71,13,10,26,10]),snd=new TextEncoder().encode('not really sound');
 const d=await o.enterFile(db,amy,{page:'by_hand',block:0,name:'Drawing 2026-12-23 1010.png',bytes:png}),v=await o.enterFile(db,amy,{page:'by_hand',block:1,name:'Voice note.webm',bytes:snd});
 const made=await call(amy,'page.enter',{id:'by_hand',block:0,data:{file:d.id,title:'Signed'}});assert.equal((await call(data,'handed_file.get',{id:made.object})).file,d.id);
 await call(amy,'page.enter',{id:'by_hand',block:1,data:{file:v.id,title:'Said'}});
 await assert.rejects(o.enterFile(db,amy,{page:'by_hand',block:2,name:'x.png',bytes:png}),/takes no file/);
 // the first field of a block that takes a file is the text field that names it
 await assert.rejects(call(out,'page.create',{id:'by_hand_wrong',reason:'wrong',data:{title:'Wrong',audience:'members',blocks:[{title:'Sign',class:'handed_file',show:'sketch',fields:['handed_on','file']}]}}),/names the file: a text field/);
});

test('what is entered on a page is one person\'s, everyone\'s to read, or the team\'s to read and change — as the block says',async()=>{
 await call(data,'class.define',{reason:'a shared queue',source:'class fault {\n  @layer data\n  @entries members\n  what: text, required\n  state: text\n}'});
 const page=(id,share)=>call(out,'page.create',{id,reason:'to enter',data:{title:id,audience:'members',blocks:[{title:'New',class:'fault',show:'quick',fields:['what'],...(share===undefined?{}:{share})},{title:'All',class:'fault',fields:['what','state'],edit:['state'],remove:true}]}});
 await page('faults_mine');await page('faults_board',true);await page('faults_team','team');
 await assert.rejects(page('faults_wrong','all'),/share is "team"/);
 const mine=await call(amy,'page.enter',{id:'faults_mine',block:0,data:{what:'Lift stuck'}}),board=await call(amy,'page.enter',{id:'faults_board',block:0,data:{what:'Light out'}}),team=await call(amy,'page.enter',{id:'faults_team',block:0,data:{what:'Door jammed'}});
 // bob is shown the board's and the team's, not amy's own; he may change only the team's
 const seen=(await call(bob,'page.show',{id:'faults_team'})).blocks[1];assert.deepEqual(seen.rows.map(r=>r.what).sort(),['Door jammed','Light out']);
 const hand=Object.fromEntries(seen.rows.map((r,i)=>[r.what,seen.yours[i]]));assert.deepEqual(hand,{'Door jammed':true,'Light out':false});
 await call(bob,'page.enter',{id:'faults_team',block:1,object:team.object,data:{state:'fixed'}});assert.equal((await call(data,'fault.get',{id:team.object})).state,'fixed');
 await assert.rejects(call(bob,'page.enter',{id:'faults_team',block:1,object:board.object,data:{state:'fixed'}}),/name you among their writers/);
 await assert.rejects(call(bob,'page.enter',{id:'faults_team',block:1,object:mine.object,data:{state:'fixed'}}),/no such row/);
 // amy still changes what bob changed, and either may take it away where the page lets them
 await call(amy,'page.enter',{id:'faults_team',block:1,object:team.object,data:{state:'checked'}});
 await call(bob,'page.enter',{id:'faults_team',block:1,object:team.object,remove:true});assert.equal(await call(data,'fault.get',{id:team.object}),null);
 // a pattern of the library is made the same way: the team's wiki
 await call(boss,'class.install',{ids:['wiki_page'],reason:'a wiki'});
 const made=await call(out,'page.install',{id:'wiki',params:{class:'wiki_page'},name:'handbook',audience:'members',share:'team',reason:'the team\'s wiki'});assert.ok(made.made.length>=2);
 const top=(await call(amy,'page.show',{id:'handbook_wiki'})).blocks.findIndex(b=>b.inputs);const w=await call(amy,'page.enter',{id:'handbook_wiki',block:top,data:{title:'Elm Row'}});
 const one=(await call(bob,'page.show',{id:'handbook_wiki_one',params:{id:w.object}})).blocks,desk=one.findIndex(b=>b.show==='write');assert.ok(desk>=0);
 await call(bob,'page.enter',{id:'handbook_wiki_one',params:{id:w.object},block:desk,object:w.object,data:{body:'Boiler room key is with the caretaker.'}});
 assert.match((await call(data,'wiki_page.get',{id:w.object})).body,/caretaker/);
 await assert.rejects(call(boss,'user.create',{id:'everyone',data:{name:'All',role:'member'},reason:'not a person'}),/not a user/);
});

// A register a layer filled and the team keeps up by hand: the layer hands its own rows to everyone; what a person
// owns stays theirs to hand on.
test('rows a layer made are locked to members until the layer hands them to everyone',async()=>{
 await define('class rig {\n  @layer data\n  @entries members\n  name: text, required\n  status: text, indexed\n}');
 await call(data,'rig.create',{reason:'read out of a file',items:[{id:'r1',data:{name:'Digger'}},{id:'r2',data:{name:'Lift'}}]});
 await assert.rejects(call(amy,'rig.update',{id:'r1',data:{status:'in repair'},reason:'saw it'}),/not yours|name you among/);
 await call(data,'rig.update',{id:'r1',data:{},writers:'everyone',reason:'the team keeps the status'});
 await call(amy,'rig.update',{id:'r1',data:{status:'in repair'},reason:'saw it'});await call(bob,'rig.update',{id:'r1',data:{status:'in service'},reason:'mended'});
 assert.equal((await call(data,'rig.get',{id:'r1'})).status,'in service');
 await assert.rejects(call(bob,'rig.update',{id:'r2',data:{status:'x'},reason:'not handed over'}),/not yours|name you among/);
 await call(data,'rig.create',{reason:'made for all',writers:'everyone',items:[{id:'r3',data:{name:'Saw'}}]});await call(bob,'rig.update',{id:'r3',data:{status:'in service'},reason:'checked'});
});

test('those who build and check a page are told how it stands for the people it is made for: how many rows any of them may change',async()=>{
 await define('class bill {\n  @layer data\n  @entries members\n  who: text\n  paid: date\n}');
 await call(data,'bill.create',{id:'b1',data:{who:'Acme'},reason:'a bill'});await call(data,'bill.create',{id:'b2',data:{who:'Bolt'},writers:'everyone',reason:'a bill open to the team'});
 await call(out,'page.create',{id:'bills',reason:'to mark bills paid',data:{title:'Bills',audience:'members',blocks:[{title:'Paid on',class:'bill',fields:['who','paid'],sort:'who',edit:['paid']}]}});
 const audit=layers.callerFor('audit','agent:audit');const seen=(await call(audit,'page.show',{id:'bills'})).blocks[0];
 assert.deepEqual([seen.for_members.may_change,seen.for_members.of],[1,2]);assert.match(seen.for_members.note,/1 of the 2 rows shown may be changed here by any person signed in.*writers: "everyone"/);
 assert.equal((await call(amy,'page.show',{id:'bills'})).blocks[0].for_members,undefined,'a member is told what is theirs, not this');
 await call(data,'bill.update',{id:'b1',data:{},writers:'everyone',reason:'open to the team'});
 assert.match((await call(audit,'page.show',{id:'bills'})).blocks[0].for_members.note,/Any person signed in may change these rows here/);
 assert.equal((await call(amy,'page.enter',{id:'bills',block:0,object:'b1',data:{paid:'2026-12-30'}})).changed,true);
});
