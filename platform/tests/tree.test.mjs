import test from 'node:test';import assert from 'node:assert/strict';import {scratch} from './_emit.mjs';
// A page is a tree (layout.ts, objects.ts): a block with "blocks" is a container that holds other blocks and shows
// nothing of its own; the blocks that show something are read as they always were, wherever they sit.
const {at}=scratch('tree-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),access=await at('access'),lay=await at('layout'),comps=await at('components');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin');const call=(t,a,c=boss)=>o.callTool(db,c,t,a);
const out={...layers.callerFor('io_out','user:otto')},member=access.callerOfUser({id:'mona',role:'member'});
await call('class.define',{reason:'to try',source:'class sale {\n  @layer data\n  name: text, searchable\n  region: text, indexed\n  amount: number\n  day: date\n}\nclass wish {\n  @layer data\n  @entries members\n  text: text, required\n}\nclass note {\n  @layer refine\n  text: text\n}'});
await call('sale.create',{items:[{id:'s1',data:{name:'Anvil',region:'north',amount:10,day:'2026-01-05'}},{id:'s2',data:{name:'Bellows',region:'south',amount:20,day:'2026-01-06'}},{id:'s3',data:{name:'Chisel',region:'north',amount:30,day:'2026-02-01'}},{id:'s4',data:{name:'Drill',region:'east',amount:40,day:'2026-02-02'}}],reason:'four sales'});
const page=(id,data,c=out)=>call('page.create',{id,data,reason:'a page to try'},c);
const FLAT={title:'Sales, flat',means:'As pages were',audience:'members',blocks:[{title:'Find a sale',class:'sale',fields:['name','region','amount'],search:true,filters:['region'],sort:'name',limit:3},{title:'By region',class:'sale',group:['region'],agg:{total:'sum:amount',n:'count'},sort:'region',show:'bar',with:{x:'region',y:'total'}},{title:'Notes',text:'# Read me\nFour sales.'},{title:'In all',class:'sale',group:[],agg:{n:'count'},show:'numbers'},{title:'A wish',class:'wish',fields:['text'],show:'form'}]};
await page('flat',FLAT);
// What page.show answered for this page, whole and for one block searched, before a page could hold containers.
const WAS={"id":"flat","title":"Sales, flat","means":"As pages were","audience":"members","blocks":[{"block":0,"title":"Find a sale","class":"sale","rows":[{"name":"Anvil","region":"north","amount":10},{"name":"Bellows","region":"south","amount":20},{"name":"Chisel","region":"north","amount":30}],"total":4,"more":"offset: 3","search":true,"filters":["region"]},{"block":1,"title":"By region","class":"sale","rows":[{"region":"east","total":40,"n":1},{"region":"north","total":40,"n":2},{"region":"south","total":20,"n":1}],"show":"bar","with":{"x":"region","y":"total"}},{"block":2,"title":"Notes","text":"# Read me\nFour sales."},{"block":3,"title":"In all","class":"sale","rows":[{"n":4}],"show":"numbers"},{"block":4,"title":"A wish","class":"wish","show":"form","inputs":[{"key":"text","type":"text","required":true,"long":true}],"can":true}]};
const WAS0={"id":"flat","title":"Sales, flat","means":"As pages were","audience":"members","blocks":[{"block":0,"title":"Find a sale","class":"sale","rows":[{"name":"Anvil","region":"north","amount":10}],"total":1,"search":true,"filters":["region"]}]};
const leaf=(t,x={})=>({title:t,class:'sale',fields:['name','amount'],sort:'name',...x});
const count=(t,x={})=>({title:t,class:'sale',group:[],agg:{n:'count'},show:'numbers',...x});

test('a page without containers is answered as it always was: the same text, no span',async()=>{
 const p=await call('page.show',{id:'flat'},member);assert.equal(JSON.stringify(p),JSON.stringify(WAS));
 assert.equal(JSON.stringify(await call('page.show',{id:'flat',block:0,q:'anvil'},member)),JSON.stringify(WAS0));
 assert.ok(p.blocks.every(b=>!('span' in b)&&!('blocks' in b)));
 assert.deepEqual((await call('page.get',{id:'flat'})).blocks.map(b=>Object.keys(b).sort().join()),['class,fields,filters,limit,search,sort,title','agg,class,columns,group,show,sort,title,with','text,title','agg,class,group,show,title','class,fields,show,title']);
});

test('three levels — grid, card, tabs, leaves — are kept as a tree and opened for a member with the rows of every leaf',async()=>{
 await page('deep',{title:'Sales, laid out',audience:'members',layout:'grid',blocks:[
  count('In all'),
  {show:'grid',span:8,blocks:[
   {show:'card',title:'North',span:6,blocks:[
    {show:'tabs',blocks:[leaf('North list',{where:{day:{lte:'2026-02-01'}},search:true,filters:['region']}),{title:'By day',class:'sale',where:{region:'north'},group:['day:month'],agg:{total:'sum:amount'},show:'line',with:{x:'day:month',y:'total'},span:12}]},
    {title:'About',text:'The north sells **anvils**.'}]},
   leaf('Everything',{limit:2}),
   {title:'A wish',class:'wish',fields:['text'],show:'form',span:5}]}]});
 // kept as it was given: containers hold show, title, span and blocks, nothing else
 const kept=(await call('page.get',{id:'deep'})).blocks;assert.equal(kept.length,2);assert.deepEqual(Object.keys(kept[1]).sort(),['blocks','show','span']);assert.equal(kept[1].blocks[0].blocks[0].blocks[1].span,12);assert.equal(kept[1].blocks[0].title,'North');
 const p=await call('page.show',{id:'deep'},member);assert.equal(p.layout,'grid');
 const [all,grid]=p.blocks;assert.deepEqual([all.block,all.rows,all.span],[0,[{n:4}],3]);
 assert.deepEqual(Object.keys(grid),['show','span','blocks']);assert.deepEqual([grid.show,grid.span],['grid',8]);
 const [card,every,wish]=grid.blocks;assert.deepEqual(Object.keys(card),['show','title','span','blocks']);assert.deepEqual([card.show,card.title,card.span],['card','North',6]);
 const [tabs,about]=card.blocks;assert.deepEqual([tabs.show,tabs.span,tabs.title],['tabs',12,undefined]);
 const [list,line]=tabs.blocks;
 assert.deepEqual([list.block,list.title,list.class,list.total,list.search,list.filters,list.span],[1,'North list','sale',3,true,['region'],12]);assert.deepEqual(list.rows,[{name:'Anvil',amount:10},{name:'Bellows',amount:20},{name:'Chisel',amount:30}]);
 assert.deepEqual([line.block,line.show,line.with,line.span],[2,'line',{x:'day_month',y:'total'},12]);assert.deepEqual(line.rows.map(r=>r.total),[10,30]);
 assert.deepEqual(about,{block:3,title:'About',text:'The north sells **anvils**.',span:12});
 assert.deepEqual([every.block,every.rows.length,every.total,every.more,every.span],[4,2,4,'offset: 2',12]);
 assert.deepEqual([wish.block,wish.show,wish.can,wish.span,wish.inputs[0].key],[5,'form',true,5,'text']);
 // each leaf carries what a block of a flat page carries (and its width)
 assert.deepEqual(Object.keys(list),[...Object.keys(WAS.blocks[0]).filter(k=>k!=='more'),'span']);
 // one block is asked for by its number among the leaves, searched and narrowed as ever, and answered alone
 const one=await call('page.show',{id:'deep',block:1,q:'chisel',filters:{region:'north'}},member);assert.equal(one.blocks.length,1);assert.deepEqual([one.blocks[0].block,one.blocks[0].rows,one.blocks[0].span],[1,[{name:'Chisel',amount:30}],12]);
 assert.deepEqual((await call('page.show',{id:'deep',block:4,offset:2},member)).blocks[0].rows.map(r=>r.name),['Chisel','Drill']);
 await assert.rejects(call('page.show',{id:'deep',block:6},member),/from 0 to 5/);await assert.rejects(call('page.show',{id:'deep',block:3,q:'x'},member),/is words/);
 // what a reader enters goes to the leaf by the same number
 const made=await call('page.enter',{id:'deep',block:5,data:{text:'More anvils'}},member);assert.equal(made.entered,true);await assert.rejects(call('page.enter',{id:'deep',block:1,data:{name:'x'}},member),/takes nothing in/);
 // the classes a page is about are those of its leaves, at any depth: the other pages of a class find it
 assert.ok((await call('page.show',{id:'flat'},member)).related.some(r=>r.id==='deep'));assert.equal((await call('page.show',{},member)).pages.find(x=>x.id==='deep').about,'sale');
});

test('a block is as wide as its span, else as wide as suits what draws it; widths are answered only where they are drawn',async()=>{
 assert.deepEqual(lay.CONTAINERS,['grid','tabs','slides','card','side','fold']);
 for(const [id,n] of Object.entries(lay.SPAN)){assert.ok(id in comps.COMPONENTS,id+' is a component');assert.ok(Number.isInteger(n)&&n>=1&&n<=12);}
 const s=lay.spanOf;assert.deepEqual([s({class:'x',show:'gauge'}),s({class:'x',show:'pie'}),s({class:'x',show:'bar'}),s({class:'x',show:'line'}),s({class:'x'}),s({class:'x',show:'map'}),s({class:'x',show:'form'}),s({class:'x',show:'something new'}),s({text:'words'}),s({show:'card',blocks:[]})],[4,4,6,6,12,12,12,12,12,12]);
 // numbers: one figure alone is 3, a row of figures 12
 assert.deepEqual([s({class:'x',show:'numbers',group:[],agg:{n:'count'}}),s({class:'x',show:'numbers',agg:{n:'count',t:'sum:a'}}),s({class:'x',show:'numbers',group:['k'],agg:{n:'count'}}),s({class:'x',show:'numbers',fields:['a']}),s({class:'x',show:'numbers',fields:['a','b']})],[3,12,12,3,12]);
 assert.deepEqual([s({class:'x',show:'bar',span:9}),s({class:'x',show:'bar',span:13}),s({class:'x',show:'bar',span:'6'}),s({show:'grid',span:4,blocks:[]})],[9,6,6,4]);
 // a page that scrolls: top-level blocks say no width; those inside a container do
 await page('mixed',{title:'Mixed',audience:'members',blocks:[leaf('Top',{span:6}),{show:'fold',title:'More',blocks:[count('Count'),leaf('Bars',{show:'bar',with:{x:'name',y:'amount'}})]}]});
 const m=await call('page.show',{id:'mixed'},member);assert.equal(m.layout,undefined);assert.ok(!('span' in m.blocks[0]));assert.ok(!('span' in m.blocks[1]));assert.deepEqual(m.blocks[1].blocks.map(b=>[b.block,b.span]),[[1,3],[2,6]]);assert.equal(m.blocks[1].title,'More');
 assert.ok(!('span' in (await call('page.show',{id:'mixed',block:0},member)).blocks[0]));assert.equal((await call('page.show',{id:'mixed',block:2},member)).blocks[0].span,6);
 // a page laid out as a grid: every block says its width
 await page('tiles',{title:'Tiles',audience:'members',layout:'grid',blocks:[count('One'),leaf('Bars',{show:'bar',with:{x:'name',y:'amount'}}),leaf('Rows',{span:7}),{title:'Words',text:'Hello'}]});
 assert.deepEqual((await call('page.show',{id:'tiles'},member)).blocks.map(b=>b.span),[3,6,7,12]);
 const bad=(blocks,re,more={})=>assert.rejects(page('no',{title:'No',audience:'members',blocks,...more}),re);
 await bad([leaf('a',{span:0})],/blocks\[0\]: span is how wide the block is.*1 to 12/);await bad([leaf('a',{span:13})],/1 to 12/);await bad([leaf('a',{span:2.5})],/whole number/);await bad([{show:'grid',span:'wide',blocks:[leaf('a')]}],/blocks\[0\]: span is how wide/);
 await bad([leaf('a')],/layout is how the blocks are laid out: scroll, tabs, slides, grid/,{layout:'mosaic'});
});

test('a container holds blocks and nothing else; five deep and forty-one blocks are refused, each saying what to give',async()=>{
 const bad=(blocks,re)=>assert.rejects(page('no',{title:'No',audience:'members',blocks}),e=>{assert.match(e.message,re);assert.doesNotMatch(e.message,/undefined|NaN|Cannot read|\[object/);return true;});
 const nest=(n,inner)=>n?[{show:'grid',blocks:nest(n-1,inner)}]:inner;
 await page('four',{title:'Four deep',audience:'members',blocks:nest(4,[leaf('a')])});assert.equal((await call('page.show',{id:'four'},member)).blocks[0].blocks[0].blocks[0].blocks[0].blocks[0].rows.length,4);
 await bad(nest(5,[leaf('a')]),/blocks\[0\]\.blocks\[0\]\.blocks\[0\]\.blocks\[0\]\.blocks\[0\]: blocks are held inside one another up to 4 deep; this would be 5/);
 const many=n=>Array.from({length:Math.ceil(n/10)},(_,g)=>({show:'grid',blocks:Array.from({length:Math.min(10,n-g*10)},(_,i)=>({title:'Words '+g+i,text:'x'}))}));
 await page('forty',{title:'Forty',audience:'members',blocks:many(40)});assert.equal((await call('page.show',{id:'forty',block:39},member)).blocks[0].title,'Words 39');
 await bad(many(41),/up to 40 blocks in all.*this one has 41/);
 await bad([{show:'grid',blocks:Array.from({length:13},(_,i)=>({title:'w'+i,text:'x'}))}],/blocks\[0\]: blocks is the 1 to 12 blocks "grid" holds/);await bad([{show:'card',title:'Empty',blocks:[]}],/1 to 12 blocks "card" holds/);
 await bad([{show:'side',blocks:[leaf('a')]}],/2 to 12 blocks "side" holds \(the first to one side/);
 await bad([{show:'carousel',blocks:[leaf('a')]}],/blocks\[0\]: a block that holds other blocks says how it lays them out with show: grid, tabs, slides, card, side, fold/);await bad([{blocks:[leaf('a')]}],/with show: grid, tabs/);
 await bad([{show:'grid',blocks:'all'}],/blocks is the 1 to 12 blocks/);
 // what is shown is apart from where it is put: a container reads nothing
 await bad([{show:'card',title:'c',class:'sale',fields:['name'],blocks:[leaf('a')]}],/"card" holds other blocks and shows nothing of its own.*not class, fields/);await bad([{show:'tabs',text:'hello',blocks:[leaf('a')]}],/not text/);
 // a leaf is checked where it sits, and named by its path
 await bad([{show:'grid',blocks:[leaf('a'),{show:'tabs',blocks:[leaf('b',{fields:['nothing']})]}]}],/blocks\[0\]\.blocks\[1\]\.blocks\[0\] \("b"\) cannot be read/);
 // "grid" with no blocks is still the grid of rows to edit
 await bad([{title:'g',class:'sale',fields:['name'],show:'grid',with:{nope:1}}],/unknown nope in "with"/);
});

test('a component is only a way of drawing: a page that tries "use" and a component made of blocks are refused, each saying to put the blocks in the page',async()=>{
 const plain=e=>{assert.doesNotMatch(e.message,/undefined|NaN|Cannot read|\[object/);return true;};
 const no=(blocks,re,more={})=>assert.rejects(page('no',{title:'No',audience:'members',blocks,...more}),e=>{assert.match(e.message,re);return plain(e);});
 await no([{use:'region_card',with:{region:'north'}}],/blocks\[0\]: a page holds its own blocks — there is no component made of blocks to use\. Put the blocks in the page where "use" stands/);
 await no([{title:'Intro',text:'By region.'},{show:'grid',blocks:[{show:'tabs',blocks:[{use:'bar',with:{x:'name'}}]}]}],/blocks\[1\]\.blocks\[0\]\.blocks\[0\]: a page holds its own blocks/);
 await no([{show:'side',blocks:[{title:'About',text:'Region $r'},{use:'region_card',with:{region:'$r'}}]}],/blocks\[0\]\.blocks\[1\]: a page holds its own blocks/,{params:['r'],example:{r:'north'}});
 const made=(id,data,re,c=out)=>assert.rejects(call('component.create',{id,data,reason:'to use'},c),e=>{assert.match(e.message,re);return plain(e);});
 await made('region_card',{title:'A region',means:'One region in a card',params:['region'],example:{region:'north'},blocks:[{show:'card',title:'$region',blocks:[leaf('Sales',{where:{region:'$region'}})]}]},/A component is a way of drawing one block.*none is made here\. Put the blocks in the page — page\.create/);
 await made('region_card',{title:'A region',means:'One region in a card',blocks:[leaf('Sales')]},/Put the blocks in the page/,boss);
 await made('mine',{title:'Mine',means:'A drawing of my own'},/none is made here\. Blocks put together go in a page/);
 assert.equal((await call('component.list',{where:{id:{in:['region_card','mine']}}},out)).rows.length,0);
 await (await at('jobs')).syncBuiltins(db);await db.query(`update jobs set status='paused' where owner in ('platform','project')`);
 // every component there is is a drawn one: the platform's, listed by kind as before, and holding no blocks
 const all=(await call('component.list',{limit:500},out)).rows;assert.equal(all.length,Object.keys(comps.COMPONENTS).length);assert.ok(all.every(c=>c.kind==='drawn'&&c.blocks===undefined&&c.params===undefined));
 assert.equal((await call('component.list',{where:{kind:'drawn'},limit:500},out)).rows.length,all.length);
 const d=await call('class.get',{id:'component'});assert.deepEqual(d.fields.map(f=>f.key).filter(k=>['params','blocks','kind'].includes(k)),['kind']);assert.doesNotMatch(JSON.stringify(d),/"use"|kind: made|made component/);
 assert.doesNotMatch(JSON.stringify(await call('class.get',{id:'page'})),/"use"/);
 // what a made component gave is written in the page: the same blocks, in a container, with the page's own params
 await page('region',{title:'Region $r',audience:'members',params:['r'],example:{r:'north'},blocks:[{show:'side',blocks:[{title:'About',text:'Region $r'},{show:'card',title:'Sales of $r',span:6,blocks:[leaf('Sales of $r',{where:{region:'$r'}}),count('$r in all',{where:{region:'$r',day:{lte:'$today'}},agg:{total:'sum:amount'}})]}]}]});
 const e=await call('page.show',{id:'region',params:{r:'east'}},member);assert.equal(e.title,'Region east');assert.equal(e.blocks[0].blocks[1].title,'Sales of east');assert.deepEqual(e.blocks[0].blocks[1].blocks.map(b=>[b.block,b.title,b.rows]),[[1,'Sales of east',[{name:'Drill',amount:40}]],[2,'east in all',[{total:40}]]]);
});

test('a page for members shows nothing administrative, however deep it sits; links and open lead on from any depth',async()=>{
 await assert.rejects(page('hidden',{title:'Hidden',audience:'members',blocks:[{show:'grid',blocks:[leaf('Fine'),{show:'card',title:'c',blocks:[{show:'fold',title:'f',blocks:[{title:'Notes',class:'note',fields:['text']}]}]}]}]}),
  /blocks\[0\]\.blocks\[1\]\.blocks\[0\]\.blocks\[0\]: "note" is of the refine layer\. A page for members shows classes of the data layer and of the presentation layer/);
 await page('hidden',{title:'Hidden',blocks:[{show:'grid',blocks:[{show:'card',title:'c',blocks:[{show:'fold',title:'f',blocks:[{title:'Notes',class:'note',fields:['text']}]}]}]}]});
 await assert.rejects(call('page.show',{id:'hidden'},member),/no page "hidden" for you/);assert.equal((await call('page.show',{id:'hidden'})).blocks[0].blocks[0].blocks[0].blocks[0].class,'note');
 // a link names the block it narrows by its number among the leaves of the page it leads to
 await page('one',{title:'{name}',audience:'members',params:['id'],example:{id:'s1'},blocks:[{show:'card',title:'The sale',blocks:[{title:'Sale',class:'sale',where:{id:'$id'},fields:['name','region','amount'],show:'record'}]}]});
 await page('lead',{title:'Leads on',audience:'members',blocks:[{show:'tabs',blocks:[{show:'grid',title:'Regions',blocks:[{title:'By region',class:'sale',group:['region'],agg:{n:'count'},links:{region:{page:'deep',block:1,filter:'region'}}}]},leaf('Open one',{fields:['id','name'],open:{page:'one',param:'id'}})]}]});
 const l=await call('page.show',{id:'lead'},member);assert.deepEqual(l.blocks[0].blocks[0].blocks[0].links,{region:{page:'deep',block:1,filter:'region'}});assert.deepEqual(l.blocks[0].blocks[1].open,{page:'one',param:'id'});
 await assert.rejects(page('lead2',{title:'x',audience:'members',blocks:[{show:'grid',blocks:[{title:'By region',class:'sale',group:['region'],agg:{n:'count'},links:{region:{page:'deep',block:4,filter:'region'}}}]}]}),/page "deep" is not narrowed by "region" in its block 4/);
 await assert.rejects(page('lead3',{title:'x',audience:'members',blocks:[{show:'grid',blocks:[{title:'Notes',text:'See [the notes](page:hidden).'}]}]}),/page "hidden" is for administrators, and this page is for members/);
 // {name} in a title is the first row of the first leaf that reads a class
 assert.equal((await call('page.show',{id:'one',params:{id:'s3'}},member)).title,'Chisel');
 await assert.rejects(page('one2',{title:'{amount}',audience:'members',blocks:[{show:'card',blocks:[leaf('a',{fields:['name']})]}]}),/The title holds \{amount\}/);
});

test('the job that checks a page looks at every block, through its containers',async()=>{
 await page('watched',{title:'Watched',audience:'members',blocks:[leaf('Top'),{show:'grid',blocks:[{show:'card',title:'c',blocks:[leaf('Deep',{where:{region:'north'}})]}]}]});
 await call('job.install',{id:'io_out.page_check',params:{page:'watched'}},out);const ok=await call('job.run',{id:'io_out.page_check_watched'},out);assert.equal(ok.error,undefined,JSON.stringify(ok).slice(0,500));assert.deepEqual(ok.returned,{page:'watched',rows:{Top:4,Deep:2}});
 await call('page.update',{id:'watched',data:{blocks:[leaf('Top'),{show:'grid',blocks:[{show:'card',title:'c',blocks:[leaf('Deep',{where:{region:'west'}})]}]}]},reason:'a block that shows nothing'},out);
 assert.match(JSON.stringify(await call('job.run',{id:'io_out.page_check_watched'},out)),/shows nothing in: Deep/);
});
