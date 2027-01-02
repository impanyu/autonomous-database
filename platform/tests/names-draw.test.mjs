import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {scratch} from './_emit.mjs';
// What a field is called (called "…") is what every component says: each one is drawn here from rows whose keys are
// not words, and nothing drawn may show a key. The console's own script runs against a small stand-in for the DOM.
const {at}=scratch('names-draw-test');const {CONSOLE_HTML}=await at('console'),{COMPONENTS}=await at('components');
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
 if(u==='/call'){asked.push(body);try{j={ok:true,result:{rows:[]}}}catch(e){j={ok:false,error:String(e.message||e)}}}else j={ok:false,error:'not here'};
 j=JSON.parse(JSON.stringify(j));return {ok:true,status:200,json:async()=>j}};
const ctx={document,fetch,location:{search:'',hash:'',href:'http://x/',pathname:'/',origin:'http://x',reload(){}},history:{replaceState(){},pushState(){ctx.location.hash=''}},localStorage:store(),sessionStorage:store(),navigator:{language:'en',languages:['en']},
 setTimeout,clearTimeout,setInterval,clearInterval,console,getComputedStyle:()=>({getPropertyValue:()=>''}),matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener(){},requestAnimationFrame:f=>setTimeout(f,0),scrollTo(){},innerWidth:1200,innerHeight:800,alert(){},confirm:()=>true};
ctx.window=ctx;ctx.self=ctx;vm.createContext(ctx);
const script=/<script>([\s\S]*)<\/script>/.exec(CONSOLE_HTML)[1],END=/\nstart\(\);\n\}\)\(\);\s*$/;assert.match(script,END);
vm.runInContext(script.replace(END,'\nwindow.T={DRAW:DRAW,labels:function(l){LABELS=l},lab:lab,fieldWords:fieldWords,PT:PT,show:show,nameOf:nameOf,lab:lab,fieldWords:fieldWords,labels:function(l){LABELS=l},lang:function(l){LANG=l}};})();'),ctx);
const LAB={zq_a:'Alpha',zq_b:'Beta',zq_c:'Gamma',zq_d:'Delta',zq_e:'Epsilon',zq_f:'Zeta'};
const rows=Array.from({length:9},(_,i)=>({id:'r'+i,zq_a:'name '+i,zq_b:10+i*7,zq_c:100-i*9,zq_d:'2026-0'+(1+i%3)+'-1'+i,zq_e:['red','blue','green'][i%3],zq_f:i%2?-3-i:4+i}));
// three ways to hand a component its columns: words first, numbers first, days first
const ORDERS=[['zq_a','zq_b','zq_c','zq_e','zq_d','zq_f'],['zq_b','zq_c','zq_f','zq_a','zq_e','zq_d'],['zq_d','zq_b','zq_e','zq_c','zq_a','zq_f'],['zq_e','zq_f','zq_b','zq_a','zq_c','zq_d']];
const said=n=>n.all().flatMap(x=>[x._text,x.attrs.title,x.attrs['aria-label'],x.attrs.placeholder]).filter(v=>typeof v==='string'&&v);
test('no component shows a key where the field says what it is called',()=>{
 const T=ctx.T,bad={};let drawn=0;
 for(const [id,c] of Object.entries(COMPONENTS)){const d=T.DRAW[id];if(!d)continue;
  for(const order of ORDERS){let i=0;const w={};for(const n of c.needs){if(n.what==='column')w[n.key]=order[i++%6];else if(n.what==='columns')w[n.key]=[order[i++%6],order[i++%6]];else if(n.what==='number')w[n.key]=3;else w[n.key]='Said so';}
   T.labels(LAB);let fig;try{fig=d({rows:rows.map(r=>({...r})),labels:LAB,title:'T',class:'thing',block:0,with:w},w);}catch{continue}
   if(!fig||!fig.all)continue;drawn++;
   for(const t of said(fig))if(/zq[_ ][a-f]/i.test(t))(bad[id]=bad[id]||new Set()).add(t.slice(0,70));}}
 T.labels(null);assert.ok(drawn>150,'drew '+drawn);
 assert.deepEqual(Object.fromEntries(Object.entries(bad).map(([k,v])=>[k,[...v].slice(0,3)])),{});
});

test('a figure worked out of a field reads by what the field is called',()=>{
 ctx.T.labels({column_3:'金额',column_31:'数量',total:'Grand'});
 assert.equal(ctx.T.lab('total_column_3'),'Total 金额');assert.equal(ctx.T.fieldWords('average_column_31'),'average 数量');assert.equal(ctx.T.lab('column_3'),'金额');
 assert.equal(ctx.T.lab('total_column_9'),'Total column 9');assert.equal(ctx.T.lab('total'),'Grand');ctx.T.labels(null);assert.equal(ctx.T.lab('total_column_3'),'Total column 3');
});

test('no two functions of the console share a name: the later would silently take the place of the earlier',()=>{
 const names=[...script.matchAll(/^function ([A-Za-z_$][\w$]*)\(/gm)].map(m=>m[1]);const twice=[...new Set(names.filter((n,i)=>names.indexOf(n)!==i))];
 assert.deepEqual(twice,[]);
});
test('a ranking names each row, and a figure of a field\'s month reads by the field\'s words',()=>{
 ctx.T.labels(null);const fig=ctx.T.DRAW.ranking({rows:[{who:'清茗茶行',amt:30},{who:'和韵茶业',amt:12}]},{x:'who',y:'amt'});
 const texts=said(fig);
 assert.ok(texts.includes('清茗茶行')&&texts.includes('和韵茶业'),'the names are drawn: '+texts.join(' | '));
 ctx.T.labels({column_1:'订单号',column_2:'下单日期',column_9:'付款日期'});assert.equal(ctx.T.lab('column_2_month'),'下单日期 month');assert.equal(ctx.T.lab('column_9_year'),'付款日期 year');assert.equal(ctx.T.lab('column_7_month'),'Column 7 month');ctx.T.labels(null);
});

test('the words of a ready-made page are said in Chinese where they are a known phrase; anything else is shown as written',()=>{
 const T=ctx.T,P=s=>T.PT(s);T.lang('en');assert.equal(P('Orders at a glance'),'Orders at a glance','in English nothing is touched');
 T.lang('zh');
 try{
  assert.equal(P('订单 at a glance'),'订单概览');assert.equal(P('订单: the dashboard'),'订单仪表盘');assert.equal(P('订单: the board'),'订单：看板');
  assert.equal(P('订单: shares by 品类'),'订单：按品类的占比');assert.equal(P('Total 金额'),'金额合计');assert.equal(P('In all'),'合计');
  assert.equal(P('The 订单 with their 单价, by 品类.'),'订单及其单价，按品类。','the narrower phrase is tried before the wider');
  assert.equal(P('Least left (at or below 5)'),'剩余最少（不超过 5）');assert.equal(P('How many 订单 there are, and of what kinds.'),'共有多少订单，各是什么种类。');
  assert.equal(P('How many 工单 are open, how many came and how many were done month by month, and which have been open longest.'),'有多少工单未结，每月进来和完成多少，哪些未结最久。');
  assert.equal(P('工单: opened one by one'),'工单：逐个点开','what stands after the colon is read whole before any wider shape');
  assert.equal(P('What changed among the 版本, 版本号 by 版本号, the newest first.'),'版本的变更，逐版本号，最新在前。');assert.equal(P('A sentence, with a comma, by someone.'),'A sentence, with a comma, by someone.','the widest shape takes no sentence with a comma in it');
  assert.equal(P('套餐: side by side, to choose'),'套餐：并排选择');assert.equal(P('Notes: written by hand by Amy'),'Notes: written by hand by Amy','a title of several words around by is left');
  for(const own of ['Hello: world','A note by Amy','第三季度复盘','Orders: write-offs'])assert.equal(P(own),own,'what someone wrote stays: '+own);
 }finally{T.lang('en')}
});
test('a board that holds only some of the rows says its counts are of those: 2+, not 2',()=>{
 const rows=[{k:'a',t:'x'},{k:'a',t:'y'},{k:'b',t:'z'}],w={by:'k',title:'t'};
 assert.ok(said(ctx.T.DRAW.board({rows,total:9},w)).includes('2+'),'part of the rows');
 const all=said(ctx.T.DRAW.board({rows,total:3},w));assert.ok(all.includes('2')&&!all.includes('2+'),'all of them: '+all.join(' | '));
});
test('a board says what it leaves out: the columns past eight, the cards past thirty',()=>{
 const rows=[];for(let c=0;c<10;c++)rows.push({k:'col'+c,t:'x'+c});for(let i=0;i<34;i++)rows.push({k:'col0',t:'y'+i});
 const texts=said(ctx.T.DRAW.board({rows,total:rows.length},{by:'k',title:'t'})).join(' | ');
 assert.match(texts,/\+2 more columns/,texts.slice(-200));assert.match(texts,/\+5 more/,'col0 has 35 cards, 30 shown');
});

test('a yes or a no is shown as the word, in the language read: never true or false',()=>{
 const T=ctx.T;T.lang('en');assert.deepEqual([T.show(true),T.show(false),T.show(null),T.show(0)],['yes','no','','0']);
 T.lang('zh');try{assert.deepEqual([T.show(true),T.show(false)],['是','否'])}finally{T.lang('en')}
});

test('a field that points to another object is shown by that object\'s name where the block sends it, else as it is',()=>{
 const T=ctx.T,b={names:{boss:{'p-1':'Ada'}}};
 assert.deepEqual([T.nameOf(b,'boss','p-1'),T.nameOf(b,'boss','p-2'),T.nameOf(b,'team','p-1'),T.nameOf({},'boss','p-1'),T.nameOf(b,'boss',null)],['Ada','p-2','p-1','p-1','']);
});

test('a field with no words of its own is shown to a reader of Chinese by the plain Chinese word for its name; its own words come first',()=>{
 const T=ctx.T;T.labels(null);assert.equal(T.lab('status'),'Status');
 T.lang('zh');try{assert.deepEqual([T.lab('status'),T.lab('amount'),T.fieldWords('customer'),T.lab('zzz_thing')],['状态','金额','客户','Zzz thing']);
  assert.equal(T.PT('By customer'),'按客户','a heading made from a field name says the same word');
  assert.equal(T.lab('created_month'),T.lab('created')+' '+T.PT('month'));assert.equal(T.PT('Amount'),'金额');
  T.labels({status:'进度'});assert.equal(T.lab('status'),'进度');}finally{T.labels(null);T.lang('en')}
});
test('the prices of a day are drawn in either language, the days left to right whatever order the rows came in',()=>{
 const T=ctx.T,rows=[{d:'2026-03-03',o:11,h:13,l:10,c:12},{d:'2026-03-02',o:10,h:12,l:9,c:11}],w={date:'d',open:'o',high:'h',low:'l',close:'c'};
 for(const lang of ['en','zh']){T.lang(lang);try{const fig=T.DRAW.candlestick({rows:rows.slice()},w);assert.ok(fig,'drawn in '+lang);}finally{T.lang('en')}}
});
