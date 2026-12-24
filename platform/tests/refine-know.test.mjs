import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// The refinery's tools for notes, pages and lists (refine-know.ts) — called as they are, each a plain function.
const {at}=scratch('refine-know-test');
const {KNOW}=await at('refine-know'),t=(tool,a)=>KNOW[tool].run(a);

test('the words that mark a text out, the notes nearest a note, the terms texts keep using',()=>{
 assert.equal(Object.keys(KNOW).length,20);for(const [name,k] of Object.entries(KNOW))assert.ok(/^(text|calc|date|graph)\.[a-z]+$/.test(name)&&k.title.length>40&&k.args.startsWith('{')&&typeof k.run==='function',name);
 // tf-idf by hand: "cat" is 1 of 3 words and in 1 of 3 texts: 1/3 × ln 3 = 0.366204; "sat" is in 2 of 3: 1/3 × ln 1.5 = 0.135155
 const d=t('text.distinctive',{texts:['the cat sat on the mat','the dog sat on the log','cats and dogs']});
 assert.deepEqual(d.texts[0],{text:1,words:[{word:'cat',n:1,in_texts:1,score:0.366204},{word:'mat',n:1,in_texts:1,score:0.366204},{word:'sat',n:1,in_texts:2,score:0.135155}]});assert.deepEqual(d.texts[2].words.map(w=>w.word),['cats','dogs']);
 // Chinese by pairs of characters: 学习 is in both texts and marks out neither; pairs with 的 in them are left out
 const z=t('text.distinctive',{rows:[{id:'a',body:'机器学习的方法'},{id:'b',body:'深度学习的应用'}],field:'body',id:'id'});
 assert.deepEqual([z.texts[0].text,z.rows[0].keywords,z.rows[1].keywords,z.texts[0].words[0].score],['a',['器学','方法','机器'],['应用','度学','深度'],0.173287]);
 assert.throws(()=>t('text.distinctive',{texts:['only one']}),/at least two texts/);
 // cosine by hand: apple weighs 1 + ln(3/2) = 1.405465 in both, banana and cherry 1 + ln 3 = 2.098612: 1.975332 / 6.379506 = 0.3096
 const r=t('text.related',{texts:['apple banana','apple cherry','durian']});
 assert.deepEqual([r.texts[0],r.texts[2],r.alone],[{text:1,related:[{text:2,score:0.3096,shared:['apple']}]},{text:3,related:[]},1]);
 const rz=t('text.related',{rows:[{id:'a',body:'知识图谱的构建'},{id:'b',body:'知识图谱的应用'},{id:'c',body:'weather today'}],field:'body',id:'id'});
 assert.deepEqual([rz.texts[0].related,rz.texts[2].related],[[{text:'b',score:0.5737,shared:['图谱','知识','识图']}],[]]);
 assert.equal(t('text.related',{texts:['same words here','same words here']}).texts[0].related[0].score,1);
 const g=t('text.terms',{texts:['We signed a Service Level Agreement (SLA) with the Bank of England. The SLA covers the APIs. Later Postgres was moved. Postgres is fast, and later Postgres was tuned.','我读了《三体》和《三体》的续集，用 API 查。']});
 assert.deepEqual(g.terms,[{term:'Postgres',n:2,in_texts:1},{term:'三体',n:2,in_texts:1},{term:'Bank of England',n:1,in_texts:1},{term:'Service Level Agreement',n:1,in_texts:1}]);
 assert.deepEqual(g.acronyms,[{acronym:'API',n:2,in_texts:2},{acronym:'SLA',n:2,in_texts:1,means:'Service Level Agreement'}]);
 assert.equal(t('text.terms',{texts:['Use GDPR (General Data Protection Regulation) here.']}).acronyms[0].means,'General Data Protection Regulation');
 assert.deepEqual(t('text.terms',{texts:['SLA and SLA.','x'],least:3}).acronyms,[]);
});

test('the links between pages, who points to whom, titles named but not linked, what a reader marked',()=>{
 const l=t('text.links',{texts:['See [[Home]] and [[Pricing Plans|plans]] and [[Missing#part]]. Docs at https://example.com/a. Also [site](https://x.io/p "t"), page:abc1, ![pic](img/a.png), `[[Code]]`.','见[[首页]]，网址 https://a.cn/x。'],known:['home','pricing plans','首页','abc1']});
 assert.deepEqual(l.links,[{from:1,to:'Home',kind:'wiki'},{from:1,to:'Pricing Plans',kind:'wiki',label:'plans'},{from:1,to:'Missing',kind:'wiki',part:'part'},{from:1,to:'https://example.com/a',kind:'url'},{from:1,to:'https://x.io/p',kind:'url',label:'site'},{from:1,to:'abc1',kind:'page'},{from:1,to:'img/a.png',kind:'image',label:'pic'},{from:2,to:'首页',kind:'wiki'},{from:2,to:'https://a.cn/x',kind:'url'}]);
 assert.deepEqual([l.n,l.kinds,l.to_nothing],[9,{wiki:4,url:3,page:1,image:1},[{from:1,to:'Missing'}]]);
 const lr=t('text.links',{rows:[{name:'Home',md:'to [[pricing]] and [[Nowhere]]'},{name:'Pricing',md:'back [home](page:Home)'}],field:'md',id:'name'});
 assert.deepEqual([lr.links.map(x=>[x.from,x.to,x.kind]),lr.to_nothing],[[['Home','pricing','wiki'],['Home','Nowhere','wiki'],['Pricing','Home','page']],[{from:'Home',to:'Nowhere'}]]);assert.equal(t('text.links',{text:'none'}).to_nothing,undefined);
 const b=t('text.backlinks',{rows:[{from:'A',to:'B'},{from:'C',to:'B'},{from:'A',to:'B'},{from:'A',to:'C'},{from:'B',to:'B'},{from:'A',to:'Z'}],pages:['A','B','C','D']});
 assert.deepEqual(b,{rows:[{to:'B',from:['A','C'],n:2},{to:'C',from:['A'],n:1},{to:'Z',from:['A'],n:1}],to_itself:1,orphans:['A','D'],dead_ends:['B','D'],missing:['Z']});
 assert.deepEqual(t('text.backlinks',{rows:[{s:1,d:2}],from:'s',to:'d'}).rows,[{to:'2',from:['1'],n:1}]);
 assert.throws(()=>t('text.backlinks',{rows:[{a:1}]}),/No row has both from and to/);
 const u=t('text.unlinked',{rows:[{title:'Art',body:'Article about art and [[Graph Theory]].'},{title:'Graph Theory',body:'Graph theory is fun; graph theory rocks. See Art.'},{title:'知识图谱',body:'nothing'},{title:'Notes',body:'今天读了知识图谱的论文, art',aka:'GT'},{title:'Log',body:'graph theory twice: Graph Theory. Also notes.',aka:null}],field:'body',title:'title',aliases:'aka'});
 assert.deepEqual(u.mentions.map(m=>[m.from,m.to,m.n]),[['Graph Theory','Art',1],['Notes','Art',1],['Notes','知识图谱',1],['Log','Graph Theory',2],['Log','Notes',1]]);
 assert.deepEqual([u.mentions[0].near,u.mentions[0].as],['fun; graph theory rocks. See Art.','Art']);
 assert.throws(()=>t('text.unlinked',{rows:[{title:'A'}],title:'title'}),/field is the name of a field/);
 const md='# Ch 1\nSome ==key idea== here and <mark>second</mark>.\n\n## Part\n**bold bit** and ==第三个== but `==code==`';
 assert.deepEqual(t('text.highlights',{text:md}).highlights,[{text:1,highlight:'key idea',line:2,under:'Ch 1'},{text:1,highlight:'second',line:2,under:'Ch 1'},{text:1,highlight:'第三个',line:5,under:'Part'}]);
 assert.deepEqual(t('text.highlights',{text:md,bold:true}).highlights.map(h=>[h.highlight,h.kind]),[['key idea','mark'],['second','mark'],['bold bit','bold'],['第三个','mark']]);
});

const PAGE=['---','title: x','---','# Guide','intro','## Install','```','# not a heading','```','### On Mac','## Install','','Usage','-----','# 附录 A: 说明!','这是说明。ok'].join('\n');
test('a page\'s contents, its sections, its head, its tasks',()=>{
 const o=t('text.outline',{text:PAGE});
 assert.deepEqual(o.headings,[{level:1,title:'Guide',number:'1',anchor:'guide',line:4,inside:null},{level:2,title:'Install',number:'1.1',anchor:'install',line:6,inside:'guide'},{level:3,title:'On Mac',number:'1.1.1',anchor:'on-mac',line:10,inside:'install'},
  {level:2,title:'Install',number:'1.2',anchor:'install-1',line:11,inside:'guide'},{level:2,title:'Usage',number:'1.3',anchor:'usage',line:13,inside:'guide'},{level:1,title:'附录 A: 说明!',number:'2',anchor:'附录-a-说明',line:15,inside:null}]);
 assert.deepEqual(o.contents[0].parts.map(p=>[p.number,p.anchor,p.parts.map(q=>q.title)]),[['1.1','install',['On Mac']],['1.2','install-1',[]],['1.3','usage',[]]]);assert.equal(o.contents.length,2);
 assert.deepEqual(t('text.outline',{text:PAGE,depth:1}).headings.map(h=>h.number+' '+h.title),['1 Guide','2 附录 A: 说明!']);
 assert.deepEqual(t('text.outline',{text:'### Deep first\n# Top **bold** [link](http://x) ##'}).headings.map(h=>[h.title,h.number,h.inside]),[['Deep first','1',null],['Top bold link','2',null]]);
 assert.throws(()=>t('text.outline',{}),/markdown text/);
 const s=t('text.sections',{text:PAGE});
 assert.deepEqual(s.sections.map(x=>[x.title,x.path.join(' > '),x.words]),[['Guide','Guide',1],['Install','Guide > Install',3],['On Mac','Guide > Install > On Mac',0],['Install','Guide > Install',0],['Usage','Guide > Usage',0],['附录 A: 说明!','附录 A: 说明!',5]]);
 assert.deepEqual([s.sections[1].text,s.sections[5].anchor,s.words],['```\n# not a heading\n```','附录-a-说明',9]);
 assert.deepEqual(t('text.sections',{text:PAGE,least:1}).sections.map(x=>x.title),['Guide','Install','附录 A: 说明!']);
 const one=t('text.sections',{text:'before\n\n# A\none two\n## B\nthree',level:1});assert.deepEqual(one.sections.map(x=>[x.title,x.text,x.words]),[[null,'before',1],['A','one two\n## B\nthree',4]]);
 const f=t('text.frontmatter',{text:'---\ntitle: "Pricing: 2026"\ntags: [plan, 2026]\ndraft: true\nauthors:\n  - Ann\n  - 李雷\nrating: 4.5\nnested:\n  deep: 1\n---\nBody here'});
 assert.deepEqual(f,{has:true,fields:{title:'Pricing: 2026',tags:['plan',2026],draft:true,authors:['Ann','李雷'],rating:4.5,nested:null},body:'Body here',not_read:['deep: 1']});
 assert.deepEqual(t('text.frontmatter',{text:'no head\n---\n'}),{has:false,fields:{},body:'no head\n---\n'});
 const fr=t('text.frontmatter',{rows:[{id:1,md:'---\nstatus: open\n---\nx'},{id:2,md:'plain'}],field:'md'});assert.deepEqual([fr.rows[0].front,fr.rows[0].body,fr.rows[1].front,fr.with_a_head,fr.keys],[{status:'open'},'x',{},1,{status:1}]);
 const k=t('text.tasks',{text:'## Sprint\n- [ ] Call the bank @ann due 2026-12-20 #money\n  - [x] Find the number\n- [X] 发邮件 截止 2026-12-25 @李雷\n\n```\n- [ ] in code\n```\n1. [ ] Plain one',today:'2026-12-23'});
 assert.deepEqual(k.tasks,[{text:1,line:2,task:'Call the bank',done:false,depth:1,under:'Sprint',due:'2026-12-20',who:['ann'],tags:['money']},{text:1,line:3,task:'Find the number',done:true,depth:2,under:'Sprint',due:null,who:[],tags:[]},
  {text:1,line:4,task:'发邮件',done:true,depth:1,under:'Sprint',due:'2026-12-25',who:['李雷'],tags:[]},{text:1,line:9,task:'Plain one',done:false,depth:1,under:'Sprint',due:null,who:[],tags:[]}]);
 assert.deepEqual([k.n,k.done,k.open,k.share_done,k.overdue],[4,2,2,0.5,1]);assert.equal(t('text.tasks',{text:'- [ ] a @due(2027-01-02)'}).tasks[0].due,'2027-01-02');
 assert.throws(()=>t('text.tasks',{text:'- [ ] a',today:'tomorrow'}),/YYYY-MM-DD/);
});

test('what a text quotes, a table written in it',()=>{
 const q=t('text.quotes',{text:'“The best way to predict the future is to invent it.” — Alan Kay\n\nHe said "ok" and left.\n\n> Simplicity is prerequisite\n> for reliability.\n> — *Edsger Dijkstra*\n\n孔子说：「学而时习之」。'});
 assert.deepEqual(q,{quotes:[{text:1,quote:'The best way to predict the future is to invent it.',who:'Alan Kay',kind:'inline'},{text:1,quote:'Simplicity is prerequisite for reliability.',who:'Edsger Dijkstra',kind:'block'},{text:1,quote:'学而时习之',who:null,kind:'inline'}],n:3,with_a_name:2});
 assert.equal(t('text.quotes',{text:'He said "ok" and left.',least:2}).quotes[0].quote,'ok');
 assert.throws(()=>t('text.quotes',{text:'x',least:0}),/least is a whole number/);
 const m=t('text.table',{text:'Prices:\n\n| Item | Price | Code |\n|:--|--:|---|\n| Tea | 3.5 | 007 |\n| 咖啡 | 1,200 | |\n\nand\n\n| a | b |\n|---|---|\n| 1 | x \\| y |'});
 assert.deepEqual(m,{rows:[{Item:'Tea',Price:3.5,Code:'007'},{Item:'咖啡',Price:1200,Code:null}],fields:['Item','Price','Code'],kind:'markdown',tables:2});
 assert.deepEqual(t('text.table',{text:'| a | b |\n|---|---|\n| 1 | x \\| y |'}).rows,[{a:1,b:'x | y'}]);
 assert.deepEqual(t('text.table',{text:'name\tqty\nA\t2\nB\t'}),{rows:[{name:'A',qty:2},{name:'B',qty:null}],fields:['name','qty'],kind:'tabs'});
 assert.deepEqual(t('text.table',{text:'"Smith, J",10\nLee,20',header:false}).rows,[{c1:'Smith, J',c2:10},{c1:'Lee',c2:20}]);
 assert.deepEqual(t('text.table',{text:'City    Pop\nNew York    8\n',numbers:false}),{rows:[{City:'New York',Pop:'8'}],fields:['City','Pop'],kind:'spaces'});
 assert.deepEqual(t('text.table',{text:'x,x\n1,2',header:['p','p']}).rows,[{p:'x','p 2':'x'},{p:1,'p 2':2}]);
 assert.throws(()=>t('text.table',{text:'just some words'}),/No table found/);
});

test('tags counted, streaks, what is due, when to review next',()=>{
 const g=t('calc.tags',{rows:[{t:['AI','notes']},{t:'ai, Reading'},{t:'#ai #notes'},{t:null},{t:[]}],field:'t',together:true});
 assert.deepEqual(g,{tags:[{tag:'ai',n:3,share:0.6},{tag:'notes',n:2,share:0.4},{tag:'reading',n:1,share:0.2}],kinds:3,rows:5,untagged:2,together:[{tags:['ai','notes'],n:2,together:0.6667},{tags:['ai','reading'],n:1,together:0.3333}]});
 const days=['2026-12-01','2026-12-02','2026-12-03','2026-12-03T18:00:00Z','2026-12-10','2026-12-21','2026-12-22',null].map(d=>({d}));
 assert.deepEqual(t('calc.streak',{rows:days,date:'d',today:'2026-12-23'}),{entries:7,days:6,longest:3,longest_from:'2026-12-01',longest_to:'2026-12-03',current:2,last:'2026-12-22',left_out:1});
 assert.deepEqual([t('calc.streak',{rows:days,date:'d',today:'2026-12-25'}).current,t('calc.streak',{rows:days,date:'d'}).current,t('calc.streak',{rows:days,date:'d',today:'2026-12-22'}).current],[0,2,2]);
 assert.deepEqual(t('calc.streak',{rows:[{who:'b',d:'2026-12-01'},{who:'a',d:'2026-12-22'},{who:'a',d:'2026-12-23'}],date:'d',by:'who',today:'2026-12-23'}).rows.map(r=>[r.who,r.current,r.longest]),[['a',2,2],['b',0,1]]);
 // weeks run Monday to Sunday: 7 Dec (a Monday), 20 Dec (the Sunday of the week of the 14th), 21 Dec (a Monday) are three weeks in a row
 assert.deepEqual(t('calc.streak',{rows:[{d:'2026-12-07'},{d:'2026-12-20'},{d:'2026-12-21'}],date:'d',every:'week'}),{entries:3,weeks:3,longest:3,longest_from:'2026-12-07',longest_to:'2026-12-21',current:3,last:'2026-12-21'});
 assert.throws(()=>t('calc.streak',{rows:[],date:'d',every:'month'}),/"day" or "week"/);
 // 23 Dec 2026 is a Wednesday: its week ends on Sunday the 27th
 const d=t('calc.due',{rows:['2026-12-20','2026-12-23','2026-12-24','2026-12-27','2026-12-28','2027-01-04',null].map(due=>({due})).concat([{due:'2026-12-01',fin:true}]),due:'due',done:'fin',today:'2026-12-23'});
 assert.deepEqual(d.rows.map(r=>[r.due_in,r.when]),[[-3,'overdue'],[0,'today'],[1,'tomorrow'],[4,'this week'],[5,'next week'],[12,'later'],[null,'no date'],[-22,'done']]);
 assert.deepEqual([d.rows[0].overdue_by,d.rows[7].overdue_by,d.longest_overdue,d.counts.overdue,d.counts.done,Object.keys(d.counts).length],[3,0,3,1,1,8]);
 assert.throws(()=>t('calc.due',{rows:[],due:'due'}),/no clock is read/);
 // SM-2 by hand: 5 → 1 day, ease 2.5 + 0.1 = 2.6; 4 → 6 days, ease unchanged; 3 → 6 × 2.6 = 15.6 → 16 days, ease 2.6 + 0.1 − 2 × (0.08 + 0.04) = 2.46
 const s1=t('calc.spaced',{grade:5});assert.deepEqual(s1,{reps:1,interval:1,ease:2.6,again:false});
 const s2=t('calc.spaced',{...s1,grade:4});assert.deepEqual(s2,{reps:2,interval:6,ease:2.6,again:false});
 const s3=t('calc.spaced',{...s2,grade:3,today:'2026-12-23'});assert.deepEqual(s3,{reps:3,interval:16,ease:2.46,again:false,due:'2027-01-08'});
 assert.deepEqual(t('calc.spaced',{...s3,grade:1,today:'2026-12-23'}),{reps:0,interval:1,ease:2.46,again:true,due:'2026-12-24'});
 assert.deepEqual(t('calc.spaced',{grade:3,reps:5,interval:10,ease:1.3}),{reps:6,interval:13,ease:1.3,again:false});
 assert.deepEqual(t('calc.spaced',{rows:[{g:5},{g:9},{g:2,reps:4,interval:30,ease:2}],grade:'g',today:'2026-12-23'}),{rows:[{g:5,reps:1,interval:1,ease:2.6,due:'2026-12-24'},{g:9},{g:2,reps:0,interval:1,ease:2,due:'2026-12-24'}],reviewed:2,again:1,left_out:1});
 assert.throws(()=>t('calc.spaced',{grade:7}),/0 to 5/);
});

test('a day\'s agenda, a date that comes round, the order work can be done in',()=>{
 const a=t('calc.agenda',{rows:[{s:'2026-03-02T10:00',e:'2026-03-02T11:00',t:'Standup'},{s:'2026-03-02T10:30',e:'2026-03-02T12:00',t:'Review'},{s:'2026-03-02T16:45',e:'2026-03-02T18:00',t:'Late'},{s:'2026-03-03',t:'Offsite'},{s:null}],start:'s',end:'e',title:'t'});
 assert.deepEqual(a.days[0],{day:'2026-03-02',weekday:'Monday',entries:[{row:1,title:'Standup',from:'10:00',to:'11:00'},{row:2,title:'Review',from:'10:30',to:'12:00'},{row:3,title:'Late',from:'16:45',to:'18:00'}],busy_minutes:135,free_minutes:345,free:[{from:'09:00',to:'10:00',minutes:60},{from:'12:00',to:'16:45',minutes:285}]});
 assert.deepEqual(a.days[1],{day:'2026-03-03',weekday:'Tuesday',entries:[{row:4,title:'Offsite',all_day:true}],busy_minutes:480,free_minutes:0,free:[]});
 assert.deepEqual([a.days.length,a.clashes,a.hours,a.left_out],[2,[{rows:[1,2],day:'2026-03-02'}],['09:00','17:00'],1]);
 const e=t('calc.agenda',{rows:[{s:'2026-03-02T23:00',e:'2026-03-03T08:30'}],start:'s',end:'e',from:'2026-03-03',to:'2026-03-04',hours:['08:00','10:00'],least:45});
 assert.deepEqual(e.days.map(x=>[x.entries.length,x.busy_minutes,x.free]),[[1,30,[{from:'08:30',to:'10:00',minutes:90}]],[0,0,[{from:'08:00',to:'10:00',minutes:120}]]]);assert.deepEqual(e.days[0].entries[0],{row:1,from:'00:00',to:'08:30'});
 assert.throws(()=>t('calc.agenda',{rows:[],start:'s',hours:['17:00','09:00']}),/working day begins and ends/);
 const r=(x)=>t('date.repeat',x).dates;
 assert.deepEqual(r({from:'2026-12-23',every:'week',times:3}),['2026-12-23','2026-12-30','2027-01-06']);
 assert.deepEqual(r({from:'2026-12-21',every:'2 weeks',on:['Thu','Mon'],times:4}),['2026-12-21','2026-12-24','2027-01-04','2027-01-07']);
 assert.deepEqual(r({from:'2026-01-31',every:'month',times:3}),['2026-01-31','2026-02-28','2026-03-31']);
 // December 2026 ends on a Thursday, so its last Friday is the 25th; 1 January 2027 is a Friday, so that month's last is the 29th
 assert.deepEqual(r({from:'2026-01-01',every:'month',on:'last Fri',times:2,after:'2026-12-23'}),['2026-12-25','2027-01-29']);
 assert.deepEqual(r({from:'2026-12-01',every:'month',on:'2nd Tue',times:2}),['2026-12-08','2027-01-12']);
 assert.deepEqual(r({from:'2026-12-10',every:'month',on:[1,'last'],times:3}),['2026-12-31','2027-01-01','2027-01-31']);
 assert.deepEqual(t('date.repeat',{from:'2026-12-23',every:'day',until:'2026-12-25'}),{dates:['2026-12-23','2026-12-24','2026-12-25'],n:3,every:'day'});
 assert.deepEqual(r({from:'2024-02-29',every:'year',times:3}),['2024-02-29','2025-02-28','2026-02-28']);assert.equal(t('date.repeat',{from:'2026-01-01',every:'3 days',times:2}).more,true);
 assert.throws(()=>t('date.repeat',{from:'2026-01-01',every:'fortnight'}),/how often/);assert.throws(()=>t('date.repeat',{from:'2026-01-01',every:'week',on:['Someday']}),/weekdays/);
 // design 0–2, build 2–7, docs 2–3, ship 7–8: the whole takes 8; docs could slip 4 (it must end by 7), the rest none
 const g=t('graph.order',{rows:[{id:'design',after:null,d:2},{id:'build',after:'design',d:5},{id:'docs',after:'design',d:1},{id:'ship',after:['build','docs'],d:1},{id:'x',after:'y'},{id:'y',after:'x'},{id:'z',after:'ghost'}],id:'id',after:'after',length:'d'});
 assert.deepEqual(g.rows.map(x=>[x.id,x.step,x.begins,x.ends,x.slack]),[['design',1,0,2,0],['z',1,0,0,8],['build',2,2,7,0],['docs',2,2,3,4],['ship',3,7,8,0]]);
 assert.deepEqual([g.steps,g.total,g.longest_chain,g.in_a_circle,g.not_among_the_rows],[3,8,['design','build','ship'],['x','y'],['ghost']]);
 const w=t('graph.order',{rows:[{id:'c',after:'b'},{id:'b',after:'a'},{id:'a',ok:true}],id:'id',after:'after',done:'ok'});
 assert.deepEqual([w.rows.map(x=>[x.id,x.step,x.state]),w.ready,w.rows[2].waits_for],[[['a',1,'done'],['b',2,'ready'],['c',3,'waiting']],['b'],['b']]);
 assert.throws(()=>t('graph.order',{rows:[{id:1}],after:'after'}),/id is the name of a field/);
});

// Every call may carry the platform's own true-or-false arguments (dry, read_only, count, renew): a tool that
// used one of those names for something else would be refused before it ran.
test('no tool here takes one of the platform\'s own arguments for its own use',()=>{
 for(const [id,tool] of Object.entries(KNOW))assert.ok(!/[{ ,](dry|read_only|count|renew)\??[,}]/.test(tool.args),id+' takes '+tool.args);
});
