import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {scratch} from './_emit.mjs';
// The console draws a page as the tree it is answered as (console.ts: layOut, cellOf, block). The console's own script
// is run here against a small stand-in for the DOM, and its calls are answered by the platform itself, in memory.
const {at}=scratch('tree-draw-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers'),access=await at('access'),{CONSOLE_HTML}=await at('console'),comps=await at('components');
const db=await openDb({memory:true});test.after(()=>db.close());
const boss=layers.callerFor('work','user:admin'),out={...layers.callerFor('io_out','user:otto')},member=access.callerOfUser({id:'mona',role:'member'});
const call=(t,a,c=boss)=>o.callTool(db,c,t,a);
await call('class.define',{reason:'to try',source:'class sale {\n  @layer data\n  name: text, searchable\n  region: text, indexed\n  amount: number\n  day: date\n}\nclass wish {\n  @layer data\n  @entries members\n  text: text, required\n}'});
await call('sale.create',{items:[{id:'s1',data:{name:'Anvil',region:'north',amount:10,day:'2026-01-05'}},{id:'s2',data:{name:'Bellows',region:'south',amount:20,day:'2026-01-06'}},{id:'s3',data:{name:'Chisel',region:'north',amount:30,day:'2026-02-01'}},{id:'s4',data:{name:'Drill',region:'east',amount:40,day:'2026-02-02'}}],reason:'four sales'});
const leaf=(t,x={})=>({title:t,class:'sale',fields:['name','amount'],sort:'name',...x});
const count=(t,x={})=>({title:t,class:'sale',group:[],agg:{n:'count'},show:'numbers',...x});
const page=(id,data)=>call('page.create',{id,data:{audience:'members',...data},reason:'a page to try'},out);
// three levels: the page a grid › a grid › a card › tabs › leaves
await page('deep',{title:'Sales, laid out',layout:'grid',blocks:[
 count('All sales'),
 {show:'grid',span:8,blocks:[
  {show:'card',title:'North',span:6,blocks:[
   {show:'tabs',blocks:[leaf('North list',{where:{day:{lte:'2026-02-01'}},search:true,filters:['region']}),{title:'By day',class:'sale',where:{region:'north'},group:['day:month'],agg:{total:'sum:amount'},show:'line',with:{x:'day:month',y:'total'},span:12}]},
   {title:'About',text:'The north sells **anvils**.'}]},
  leaf('Every sale',{limit:2,span:6}),
  {title:'A wish',class:'wish',fields:['text'],show:'form',span:5}]}]});
await page('mixed',{title:'Mixed',blocks:[leaf('Top'),{show:'fold',title:'More',blocks:[count('Count'),leaf('Bars',{show:'bar',with:{x:'name',y:'amount'}})]},
 {show:'side',blocks:[leaf('Side list',{span:3}),leaf('Main one'),{show:'slides',title:'Shown in turn',blocks:[leaf('First slide'),leaf('Second slide')]}]}]});
await page('flat',{title:'Flat',layout:'tabs',blocks:[leaf('One'),leaf('Two')]});

// ── a stand-in for the DOM: elements that keep their children, attributes and listeners, and nothing else ──
class El{constructor(tag){this.tagName=String(tag).toUpperCase();this.children=[];this.attrs={};this.on={};this.style={};this._text='';this.value='';this.disabled=false;this.hidden=false;this.parentNode=null}
 get className(){return this.attrs.class||''}set className(v){this.attrs.class=String(v)}
 setAttribute(k,v){this.attrs[k]=String(v)}getAttribute(k){return this.attrs[k]??null}removeAttribute(k){delete this.attrs[k]}
 addEventListener(n,f){(this.on[n]=this.on[n]||[]).push(f)}
 fire(n,e={}){e.preventDefault=e.preventDefault||(()=>{});e.target=e.target||this;(this.on[n]||[]).slice().forEach(f=>f.call(this,e))}click(){this.fire('click')}
 appendChild(c){if(c.parentNode)c.parentNode.removeChild(c);c.parentNode=this;this.children.push(c);return c}
 insertBefore(c,ref){if(c.parentNode)c.parentNode.removeChild(c);c.parentNode=this;const i=ref?this.children.indexOf(ref):-1;if(i<0)this.children.push(c);else this.children.splice(i,0,c);return c}
 replaceChild(n,old){const i=this.children.indexOf(old);n.parentNode=this;old.parentNode=null;this.children[i]=n;return old}
 removeChild(c){this.children=this.children.filter(x=>x!==c);c.parentNode=null;return c}remove(){if(this.parentNode)this.parentNode.removeChild(this)}
 get firstChild(){return this.children[0]||null}get lastChild(){return this.children[this.children.length-1]||null}
 set textContent(v){this.children=[];this._text=String(v)}get textContent(){return this._text+this.children.map(c=>c.textContent).join('')}
 all(){return [this,...this.children.flatMap(c=>c.all())]}find(f){return this.all().filter(f)}has(c){return this.className.split(' ').includes(c)}
 focus(){El.focused=this}blur(){}reset(){}scrollIntoView(){}querySelector(){return null}querySelectorAll(){return []}contains(x){return this.all().includes(x)}
 getBoundingClientRect(){return {left:0,top:0,width:0,height:0}}}
const byId={},document={createElement:t=>new El(t),createElementNS:(_n,t)=>new El(t),createTextNode:t=>{const e=new El('#text');e._text=String(t);return e},getElementById:id=>byId[id]||(byId[id]=new El('div')),body:new El('body'),head:new El('head'),documentElement:new El('html'),addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],cookie:'',title:''};
const asked=[];const store=()=>({getItem:()=>null,setItem(){},removeItem(){}});
const fetch=async(u,q)=>{const body=q&&q.body?JSON.parse(q.body):null;let j;
 if(u==='/call'){asked.push(body);try{j={ok:true,result:await call(body.method,body.args,member)}}catch(e){j={ok:false,error:String(e.message||e)}}}else j={ok:false,error:'not here'};
 j=JSON.parse(JSON.stringify(j));return {ok:true,status:200,json:async()=>j}};
const ctx={document,fetch,location:{search:'',hash:'',href:'http://x/',pathname:'/',origin:'http://x',reload(){}},history:{replaceState(){},pushState(){ctx.location.hash=''}},localStorage:store(),sessionStorage:store(),navigator:{language:'en',languages:['en']},
 setTimeout,clearTimeout,setInterval,clearInterval,console,getComputedStyle:()=>({getPropertyValue:()=>''}),matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener(){},requestAnimationFrame:f=>setTimeout(f,0),scrollTo(){},innerWidth:1200,innerHeight:800,alert(){},confirm:()=>true};
ctx.window=ctx;ctx.self=ctx;vm.createContext(ctx);
// the page's script, as it is served — its last line (start: sign in) changed for a way to reach what draws
const script=/<script>([\s\S]*)<\/script>/.exec(CONSOLE_HTML)[1],END=/\nstart\(\);\n\}\)\(\);\s*$/;assert.match(script,END);
vm.runInContext(script.replace(END,'\nwindow.T={pageInto:pageInto,home:home,chat:chat,go:go,me:function(m){ME=m},view:function(){return VIEW},open:function(id){GO_PAGE(id)}};})();'),ctx);
const T=ctx.T,tick=(ms=60)=>new Promise(r=>setTimeout(r,ms));
const draw=async id=>{const right=new El('div');T.pageInto(id,right);await tick(120);return right};
const cls=(n,c)=>n.find(x=>x.has&&x.has(c)),titles=n=>n.find(x=>x.tagName==='H3').map(x=>x.textContent.trim());
const spans=n=>n.find(x=>x.attrs['data-span']).map(x=>[x.tagName==='SECTION'?'card':x.has('leaf')?titles(x)[0]:x.has('gr')?'grid':x.className,Number(x.attrs['data-span']),x.attrs.style]);

test('the three-level page is drawn as its tree: every leaf once, in its cell, as wide as its span',async()=>{
 const r=await draw('deep'),pg=cls(r,'pg')[0];assert.ok(pg);
 // the tab that is not open is kept, not on the page: five leaves stand there, the sixth behind its tab
 const on=cls(r,'leaf');assert.deepEqual(on.map(h=>titles(h)[0]),['All sales','North list','About','Every sale','A wish']);
 assert.deepEqual(titles(r).filter(t=>['All sales','North list','About','Every sale','A wish','North'].includes(t)).sort(),['A wish','About','All sales','Every sale','North','North list']);
 // the page is a grid; in it a grid of 8, in that a card of 6 (a section with its title, a grid inside) holding tabs and words
 const top=pg.children[0];assert.ok(top.has('gr'));assert.equal(top.children.length,2);
 assert.deepEqual(spans(r).map(x=>x.slice(0,2)),[['All sales',3],['grid',8],['card',6],['pgr cell',12],['About',12],['Every sale',6],['A wish',5]]);
 assert.ok(spans(r).every(x=>x[2].includes('--sp:'+x[1])));
 // under 6 is marked to become half a row on a middling page; the frame goes round a leaf in a grid and round the card, never twice
 assert.deepEqual(cls(r,'half').map(h=>h.attrs['data-span']),['3','5']);
 const card=r.find(x=>x.tagName==='SECTION')[0];assert.ok(card.has('fr')&&card.has('cell'));assert.equal(card.children[0].textContent,'North');assert.equal(cls(card,'fr').length,1);
 assert.deepEqual(cls(r,'fr').map(h=>h.tagName==='SECTION'?'card':titles(h)[0]),['All sales','card','Every sale','A wish']);
 // what each leaf shows is what its own number reads
 assert.match(on[0].textContent,/4/);assert.match(on[1].textContent,/Anvil.*Chisel/);assert.match(on[2].textContent,/The north sells anvils/);assert.match(on[3].textContent,/4 in all/);assert.equal(on[4].find(x=>x.tagName==='FORM').length,1);
 assert.equal(on[1].find(x=>x.has&&x.has('tw')).length,1,'a table stands in its own scroller');
});

test('tabs inside the tree switch by title; a search in one leaf reads that leaf again by its own number and replaces it alone',async()=>{
 const r=await draw('deep'),bar=cls(r,'ptabs')[0];assert.deepEqual(bar.children.map(b=>[b.textContent,b.className]),[['North list','on'],['By day','']]);
 const before=cls(r,'leaf'),kids=before.map(h=>h.children.slice()),list=before[1];
 bar.children[1].click();let now=cls(r,'leaf');assert.deepEqual(now.map(h=>titles(h)[0]),['All sales','By day','About','Every sale','A wish']);assert.ok(!now.includes(list));
 assert.deepEqual(cls(r,'ptabs')[0].children.map(b=>b.className),['','on']);
 cls(r,'ptabs')[0].children[0].click();assert.ok(cls(r,'leaf').includes(list),'the same leaf comes back, as it was left');
 // typed words are sent with the leaf's number (1), not its place on the page
 const q=list.find(x=>x.tagName==='INPUT'&&x.attrs.placeholder==='Words to find')[0];q.value='chisel';asked.length=0;q.fire('keydown',{key:'Enter'});await tick(120);
 const sent=asked.filter(a=>a.method==='page.show'&&!a.args.options);assert.deepEqual(sent.map(a=>a.args),[{id:'deep',block:1,q:'chisel'}]);
 assert.match(list.textContent,/Chisel/);assert.doesNotMatch(list.textContent,/Anvil/);assert.equal(list.find(x=>x.tagName==='INPUT'&&x.attrs.placeholder==='Words to find')[0].value,'chisel');
 now=cls(r,'leaf');assert.equal(now[1],list,'the leaf stays where it sits');assert.ok(list.parentNode.has('ptab'));
 [0,2,3,4].forEach(i=>{assert.equal(now[i],before[i]);assert.deepEqual(now[i].children,kids[i],'leaf '+i+' is untouched')});
 // More, on another leaf: its own number again (4)
 asked.length=0;now[3].find(x=>x.tagName==='BUTTON'&&x.textContent==='More')[0].click();await tick(120);assert.deepEqual(asked.map(a=>a.args),[{id:'deep',block:4,offset:2}]);assert.match(now[3].textContent,/Chisel.*Drill/);
});

test('a fold is closed until opened; a side has its first block beside the rest; slides go in order; a flat page is as it was',async()=>{
 const r=await draw('mixed'),pg=cls(r,'pg')[0];assert.deepEqual(pg.children.map(c=>c.tagName+'.'+c.className),['DIV.leaf','DETAILS.fd fr','DIV.sd']);
 const fold=pg.children[1];assert.equal(fold.getAttribute('open'),null);assert.equal(fold.children[0].tagName,'SUMMARY');assert.equal(fold.children[0].textContent,'More');
 assert.deepEqual(cls(fold,'leaf').map(h=>[titles(h)[0],h.attrs['data-span'],h.has('fr')]),[['Count','3',false],['Bars','6',false]]);assert.match(fold.textContent,/Anvil/);
 fold.setAttribute('open','');assert.equal(cls(fold,'leaf').length,2,'opened, it shows what was drawn in it');
 const side=pg.children[2];assert.equal(side.attrs.style,'--side:3;--main:9');assert.deepEqual(side.children.map(c=>c.className),['sa','gr']);
 assert.deepEqual(cls(side.children[0],'leaf').map(h=>[titles(h)[0],h.has('fr')]),[['Side list',true]]);
 const main=side.children[1];assert.deepEqual(main.children.map(c=>c.className),['leaf cell fr','sec cell']);assert.equal(main.children[1].children[0].textContent,'Shown in turn');
 const stage=cls(main,'stage')[0],nav=cls(main,'pslide')[0];assert.deepEqual(titles(stage),['First slide']);assert.equal(nav.children[1].textContent,'1 / 2');
 stage.fire('keydown',{key:'ArrowRight'});assert.deepEqual(titles(stage),['Second slide']);cls(main,'pslide')[0].children[0].click();assert.deepEqual(titles(stage),['First slide']);
 // a page without containers: its two blocks one at a time by title, no cell, no frame, no span
 const f=await draw('flat');assert.deepEqual(cls(f,'ptabs')[0].children.map(b=>b.textContent),['One','Two']);assert.equal(cls(f,'leaf').length,1);assert.equal(cls(f,'fr').length+cls(f,'cell').length+cls(f,'gr').length,0);
});

test('the box that finds a page stands on the landing page only; the name at the top left leads home from a page, the conversation and the account',async()=>{
 const main=byId.main||document.getElementById('main'),brand=document.getElementById('brand');
 const box=()=>main.find(x=>x.has&&x.has('ask'))[0],shown=()=>{const b=box();return !!b&&!b.hidden&&main.all().includes(b)};
 T.me({id:'mona',writes:[],reads:[],admin:false});T.home();await tick(120);assert.ok(shown(),'the landing page has the box');assert.equal(box().find(x=>x.tagName==='INPUT')[0].attrs.placeholder,'Say what you want to see, and press Enter');
 T.open('deep');await tick(120);assert.ok(!shown(),'a page shows itself, without the box');assert.match(main.textContent,/Sales, laid out/);
 const back=main.find(x=>x.tagName==='A'&&x.has('back'))[0];assert.equal(back.attrs.tabindex,'0');back.fire('keydown',{key:'Enter'});await tick(40);assert.ok(shown(),'← Everything, by the keyboard too');
 T.open('deep');await tick(120);assert.ok(!shown());brand.fire('keydown',{key:'Enter'});await tick(120);assert.ok(shown(),'home from a page');assert.equal(T.view(),'home');
 T.chat();await tick(60);assert.equal(T.view(),'chat');assert.ok(!shown(),'the conversation has its own box only');assert.equal(main.find(x=>x.tagName==='TEXTAREA').length,1);brand.click();await tick(120);assert.ok(shown(),'home from the conversation');
 T.me({id:'admin',writes:['data'],reads:['data'],admin:true});try{T.go('accounts')}catch{}await tick(60);assert.equal(T.view(),'account');assert.ok(!shown());brand.click();await tick(120);assert.ok(shown(),'home from the account');assert.equal(T.view(),'home');
 assert.match(CONSOLE_HTML,/<b id="brand" class="brand" role="link" tabindex="0"/);
});

test('grid is a layout a page may name, with the others',()=>{assert.deepEqual(comps.LAYOUTS,['scroll','tabs','slides','grid']);});
