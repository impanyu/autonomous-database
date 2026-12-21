// The console: the platform's page for people. One self-contained page (no build step, nothing fetched from
// elsewhere). It has no power of its own: everything it does is one of the platform's calls — POST /run (the shell),
// POST /call (one method), GET /classes, GET /me — made as the user whose key was entered, so what a person can do
// here is exactly what that user may do. With no agent, this page (or the same calls from a program) is how the
// platform is run: classes, objects, jobs, queues, change records, users.
// The page's script is written without template texts, so it can be kept here as one text.
export const CONSOLE_HTML=String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Autonomous Database</title>
<style>
:root{--s1:#257de0;--s2:#f47230;--s3:#00b894;--s4:#f2a600;--bg:#fff;--fg:#16191d;--muted:#667080;--line:#e2e6ec;--soft:#f5f7fa;--accent:#2457d6;--accent2:#12a594;--glow:rgba(36,87,214,.14);--shade:0 1px 2px rgba(16,24,40,.05),0 8px 24px rgba(16,24,40,.06);--bad:#b3261e;--good:#1b7f3b;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root{--s1:#338ced;--s2:#e76624;--s3:#00a888;--s4:#d28e05;--bg:#111316;--fg:#e8eaed;--muted:#98a2ae;--line:#272c33;--soft:#191c20;--accent:#86adff;--accent2:#4fd1c0;--glow:rgba(134,173,255,.16);--shade:0 1px 2px rgba(0,0,0,.4),0 10px 28px rgba(0,0,0,.35);--bad:#ff8a80;--good:#6fd08c}}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;background:var(--bg);color:var(--fg);-webkit-font-smoothing:antialiased}
header{display:flex;gap:12px;align-items:center;padding:10px 20px;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 82%,transparent);backdrop-filter:saturate(1.4) blur(10px)}
.mark{width:22px;height:22px;flex:none;color:var(--accent)}header .brand{display:flex;gap:9px;align-items:center;cursor:pointer;letter-spacing:-.01em}
header b{font-size:15px}header .who{margin-left:auto;color:var(--muted);font-size:13px}
nav{display:flex;gap:2px;padding:0 14px;background:var(--bg);border-bottom:1px solid var(--line);flex-wrap:wrap}
nav button{border:0;background:none;color:var(--muted);padding:10px 12px;font:inherit;cursor:pointer;border-bottom:2px solid transparent;transition:color .15s}nav button:hover{color:var(--fg)}
nav button.on{color:var(--fg);border-bottom-color:var(--accent);font-weight:600}
main{padding:22px 20px 60px;max-width:1200px;margin:0 auto}.hero[hidden]{display:none}main.home>.ask:first-child,.hero[hidden]+.ask{margin-top:26px}main.home h2{font-size:22px;letter-spacing:-.02em;margin:8px 0 4px}
h2{font-size:18px;letter-spacing:-.01em;margin:0 0 10px}h3{font-size:14px;margin:18px 0 6px}
p.note{color:var(--muted);margin:0 0 12px;max-width:80ch}
button.act,input,select,textarea{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:6px 9px}
button.act{cursor:pointer;background:var(--soft);transition:background .15s,border-color .15s,box-shadow .15s}button.act:hover:not(:disabled){border-color:var(--muted)}button.act.primary{background:var(--accent);border-color:var(--accent);color:#fff}button.act.primary:hover:not(:disabled){filter:brightness(1.08)}
input:focus,select:focus,textarea:focus{outline:0;border-color:var(--accent);box-shadow:0 0 0 3px var(--glow)}
button.act.danger{color:var(--bad)}button.act:disabled{opacity:.5;cursor:default}
textarea{width:100%;font-family:var(--mono);font-size:13px;tab-size:2}
pre{font-family:var(--mono);font-size:12.5px;background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:10px;overflow:auto;white-space:pre-wrap;word-break:break-word;margin:8px 0;max-height:420px}
pre.err{color:var(--bad)}
table{border-collapse:separate;border-spacing:0;width:100%;font-size:13px;border:1px solid var(--line);border-radius:10px;overflow:hidden}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;white-space:nowrap;font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;background:var(--soft);position:sticky;top:0}tbody tr:hover{background:var(--soft)}tbody tr:last-child td{border-bottom:0}th:first-child,td:first-child{padding-left:12px}td{max-width:340px;overflow:hidden;text-overflow:ellipsis}
tr.pick{cursor:pointer}tr.pick:hover{background:var(--soft)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}.grow{flex:1;min-width:160px}
.cols{display:grid;grid-template-columns:260px 1fr;gap:20px}@media (max-width:800px){.cols{grid-template-columns:1fr}}
.list{border:1px solid var(--line);border-radius:10px;max-height:70vh;overflow:auto}
.list div.h{padding:6px 10px;font-size:12px;color:var(--muted);background:var(--soft);border-bottom:1px solid var(--line);position:sticky;top:0}
.list a{display:block;padding:6px 10px;color:inherit;text-decoration:none;border-bottom:1px solid var(--line);cursor:pointer}
.list a.on{background:var(--soft);font-weight:600}.list a small{color:var(--muted);font-weight:400}
.tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:9px;border:1px solid var(--line);color:var(--muted);margin-left:6px}
label{display:block;font-size:12px;color:var(--muted);margin:8px 0 3px}
.card{border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0}
.ok{color:var(--good)}.bad{color:var(--bad)}.muted{color:var(--muted)}
.said{font-size:12px;color:var(--muted);font-family:var(--mono);margin:6px 0}
#signin{min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(60vw 50vh at 18% 12%,var(--glow),transparent 70%),radial-gradient(50vw 45vh at 88% 92%,color-mix(in srgb,var(--accent2) 14%,transparent),transparent 70%),var(--soft)}#signin[hidden]{display:none}
.door{width:100%;max-width:400px;background:var(--bg);border:1px solid var(--line);border-radius:18px;padding:36px 32px 28px;box-shadow:var(--shade);text-align:center}
.door .mark{width:44px;height:44px;margin:0 auto 14px;display:block}.door h1{font-size:22px;margin:0 0 6px;letter-spacing:-.02em}.door p.note{margin:0 auto 24px;max-width:32ch}
.door .go{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:11px 16px;border-radius:10px;background:var(--accent);color:#fff;font-weight:600;text-decoration:none;transition:filter .15s,transform .15s,box-shadow .15s;box-shadow:0 1px 2px rgba(16,24,40,.2)}.door .go:hover{filter:brightness(1.08);transform:translateY(-1px);box-shadow:0 6px 16px var(--glow)}.door .go svg{width:16px;height:16px}
.door .row input{padding:10px 12px;border-radius:10px}.door .row .act{padding:10px 16px;border-radius:10px}.door small{display:block;margin-top:20px;color:var(--muted);font-size:12px}#signerr:not(:empty){margin-top:14px;font-size:13px}
header .who{cursor:pointer;border:1px solid var(--line);border-radius:16px;padding:4px 12px;background:none;font:inherit;font-size:13px;transition:border-color .15s}header .who:hover{border-color:var(--muted)}header .who.on{border-color:var(--accent);color:var(--fg)}
main.home{max-width:880px}.hero{text-align:center;margin:7vh 0 0}.hero h1{font-size:30px;letter-spacing:-.025em;margin:0 0 6px;background:linear-gradient(100deg,var(--fg) 30%,var(--accent) 75%,var(--accent2));-webkit-background-clip:text;background-clip:text;color:transparent}.hero p{color:var(--muted);margin:0}
.ask{margin:22px 0 26px}.ask input{width:100%;font-size:17px;padding:14px 22px;border-radius:28px;box-shadow:var(--shade);transition:box-shadow .2s,border-color .2s}.ask input:focus{box-shadow:var(--shade),0 0 0 4px var(--glow)}
main.home h3{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:26px 0 10px}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}.tile{border:1px solid var(--line);border-radius:12px;padding:14px 16px;cursor:pointer;background:var(--bg);transition:transform .15s,box-shadow .15s,border-color .15s}.tile:hover{transform:translateY(-2px);box-shadow:var(--shade);border-color:color-mix(in srgb,var(--accent) 45%,var(--line))}
.tile b{display:block;margin-bottom:3px}.tile small{color:var(--muted);line-height:1.4;display:block}.answer{font-size:15px;line-height:1.55}.answer div{white-space:pre-wrap}.answer table{margin:8px 0;font-size:14px}a.back{color:var(--accent);cursor:pointer;font-size:13px}
.fig{margin:6px 0 4px}.bars{display:grid;grid-template-columns:minmax(80px,max-content) 1fr max-content;gap:5px 10px;align-items:center;font-size:13px}.bars .nm{color:var(--fg);max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bars .nm.go{cursor:pointer;color:var(--accent)}.bars .tr{height:14px;display:flex;gap:2px}.bars .tr i{display:block;height:100%;border-radius:0 4px 4px 0;min-width:2px}.bars .vl{color:var(--muted);font-variant-numeric:tabular-nums;text-align:right}.bars .row2{display:contents}.bars .row2:hover .nm{font-weight:600}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin:0 0 8px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.line{position:relative}.line svg{display:block;width:100%;height:auto;overflow:visible}.line .tip{position:absolute;pointer-events:none;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px 9px;font-size:12px;box-shadow:var(--shade);white-space:nowrap;transform:translate(-50%,-110%)}.line .tip[hidden]{display:none}
.nums{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.nums div{border:1px solid var(--line);border-radius:12px;padding:12px 14px}.nums b{display:block;font-size:24px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.nums small{color:var(--muted)}
.prose{font-size:15px;line-height:1.6;max-width:76ch}.prose h4{font-size:17px;margin:16px 0 6px;letter-spacing:-.01em}.prose h5{font-size:14px;margin:14px 0 4px}.prose p{margin:0 0 10px}.prose ul{margin:0 0 10px;padding-left:20px}.prose a,td a{color:var(--accent);cursor:pointer;text-decoration:none}.prose a:hover,td a:hover{text-decoration:underline}.prose table{margin:8px 0;font-size:14px}details.asdata{margin-top:6px;font-size:12px}details.asdata summary{color:var(--muted);cursor:pointer}label.mk{display:inline-flex;gap:3px;align-items:center;margin:0 10px 0 0;font-size:12px;white-space:nowrap}label.mk input{padding:0;margin:0}h3 a.back{text-transform:none;letter-spacing:0;font-weight:400;margin-left:6px}
.trail{display:flex;gap:6px;flex-wrap:wrap;margin:-12px 0 18px;justify-content:center}.trail a{max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12.5px;color:var(--muted);border:1px solid var(--line);border-radius:14px;padding:3px 11px;cursor:pointer;transition:border-color .15s,color .15s}.trail a:hover{color:var(--fg);border-color:var(--muted)}.trail a.on{color:var(--fg);border-color:var(--accent);background:var(--glow)}
.made{animation:rise .25s ease-out}.made>.answer{margin:6px 0 4px}.made p.lead{font-size:15px;margin:4px 0 14px;padding:10px 14px;border-left:3px solid var(--accent);background:var(--soft);border-radius:0 8px 8px 0}.made .part{margin-top:6px}.made details{margin-top:22px}@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.making{display:flex;gap:10px;align-items:center;color:var(--muted);margin:26px 0}.making i{width:14px;height:14px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--accent);animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
</style></head><body>
<div id="signin" hidden><div class="door">
 <svg class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6"/><path d="M4.5 12v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-6"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>
 <h1>Autonomous Database</h1>
 <div id="bykey"><p class="note">Enter your key. It stays in this tab only and is sent with each call to this server.</p>
 <div class="row"><input id="key" class="grow" type="password" placeholder="adp_…" autocomplete="off"><button class="act primary" id="enter">Enter</button></div></div>
 <div id="bysso" hidden><p class="note">The agent-native data platform. Search it, read it, ask it.</p><a class="go" id="sso" href="/signin"><span id="ssoname">Sign in</span><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg></a><small>You are sent to your sign-in provider and come straight back. No password is kept here.</small></div>
 <div id="signerr" class="bad"></div>
</div></div>
<div id="app" hidden>
 <header><b id="brand" class="brand"><svg class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6"/><path d="M4.5 12v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-6"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>Autonomous Database</b><button class="who" id="who" title="Your account: what you may see and do here"></button><button class="act" id="leave">Leave</button></header>
 <nav id="nav"></nav>
 <main id="main"></main>
</div>
<script>
(function(){
'use strict';
var KEY=sessionStorage.getItem('adp_key')||'',ME=null,TAB='accounts',VIEW='home',CLASSES=[];
var $=function(id){return document.getElementById(id)};
// Building elements: text always goes in as text, never as markup.
function el(tag,attrs,kids){var e=document.createElement(tag);attrs=attrs||{};Object.keys(attrs).forEach(function(k){var v=attrs[k];if(v==null||v===false)return;if(k==='on')Object.keys(v).forEach(function(n){e.addEventListener(n,v[n])});else if(k==='text')e.textContent=v;else if(k==='value')e.value=v;else if(k==='checked'||k==='disabled'||k==='hidden')e[k]=!!v;else e.setAttribute(k,v)});
 (kids||[]).forEach(function(c){if(c==null)return;e.appendChild(typeof c==='string'?document.createTextNode(c):c)});return e}
function show(v){if(v===null||v===undefined)return '';if(typeof v==='string')return v;
 // a number with a long tail is shown shorter (the object itself keeps every digit)
 if(typeof v==='number'&&!Number.isInteger(v))return String(Number(v.toFixed(Math.abs(v)>=100?2:4)));return JSON.stringify(v)}
function pretty(v){return typeof v==='string'?v:JSON.stringify(v,null,2)}
function ask(path,body){return fetch(path,{method:body?'POST':'GET',headers:{'authorization':'Bearer '+KEY,'content-type':'application/json'},body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().then(function(j){j.status=r.status;return j})})}
// One method of one class. Fails with the platform's own words.
function call(method,args){return ask('/call',{method:method,args:args||{}}).then(function(j){if(!j.ok)throw new Error(j.error||'failed');return j.result})}
function run(source,args){return ask('/run',{source:source,args:args||null})}
function said(text){return el('div',{class:'said',text:'→ '+text})}
function fail(box,e){box.appendChild(el('pre',{class:'err',text:String(e&&e.message||e)}))}
function clear(n){while(n.firstChild)n.removeChild(n.firstChild);return n}
function table(rows,cols,pick,links){var t=el('table');if(!rows.length){return el('p',{class:'muted',text:'Nothing here.'})}
 cols=cols||Object.keys(rows.reduce(function(a,r){Object.keys(r).forEach(function(k){a[k]=1});return a},{})).slice(0,9);
 t.appendChild(el('tr',{},cols.map(function(c){return el('th',{text:c})})));
 rows.forEach(function(r){t.appendChild(el('tr',{class:pick?'pick':null,on:pick?{click:function(){pick(r)}}:null},cols.map(function(c){var s=show(r[c]);var go=links&&links[c]&&s!==''?leadOn(links[c],r[c]):null;if(go)return el('td',{},[el('a',{text:s,on:{click:function(e){e.stopPropagation();go()}}})]);
   if(/^https?:\/\/\S+$/.test(s))return el('td',{},[el('a',{text:s.length>60?s.slice(0,60)+'…':s,href:s,target:'_blank',rel:'noopener noreferrer',title:s})]);
   return el('td',{text:s.length>160?s.slice(0,160)+'…':s,title:s.length>160?s.slice(0,2000):null})})))});return t}
function reasonBox(){return el('input',{class:'grow',placeholder:'Why (every change names its reason)'})}
function needReason(inp){var v=inp.value.trim();if(v.length<3){inp.focus();throw new Error('Say why: every change names its reason.')}return v}

// ── signing in ──
function start(){if(!KEY){$('signin').hidden=false;$('app').hidden=true;
  // where the organization's sign-in is set up, it is the one way in for people (programs keep their keys)
  fetch('/signin/how').then(function(r){return r.json()}).then(function(j){if(j&&j.sign_in){$('bykey').hidden=true;$('bysso').hidden=false;$('ssoname').textContent='Sign in with '+j.sign_in.name}}).catch(function(){});return}
 ask('/me').then(function(j){if(!j.ok){KEY='';sessionStorage.removeItem('adp_key');$('signerr').textContent=j.error||'That key is not accepted.';return start()}
  ME=j;$('signin').hidden=true;$('app').hidden=false;$('who').textContent=String(j.who).replace(/^user:/,'')+' · '+(j.admin?'administrator':j.writes.length?'works in '+j.writes.join(', '):'member');
  // sent back from a source after signing in there: complete it as the one who is signed in here
  if(location.pathname==='/connect/back'){var p=new URLSearchParams(location.search);history.replaceState(null,'','/');go('accounts');var box=el('div',{class:'card'});$('main').insertBefore(box,$('main').firstChild);
   if(!p.get('code')||!p.get('state')){box.appendChild(el('pre',{class:'err',text:'The source did not complete the sign-in'+(p.get('error')?': '+p.get('error'):'')+'.'}));return}
   box.appendChild(said('connection.finish({state, code})'));call('connection.finish',{state:p.get('state'),code:p.get('code')}).then(function(r){box.appendChild(el('div',{text:'Connected: '+r.connected.id+'.'}));}).catch(function(e){fail(box,e)});return}
  home()})
 .catch(function(e){$('signerr').textContent=String(e.message||e)})}
$('enter').addEventListener('click',function(){KEY=$('key').value.trim();sessionStorage.setItem('adp_key',KEY);$('key').value='';$('signerr').textContent='';start()});
$('key').addEventListener('keydown',function(e){if(e.key==='Enter')$('enter').click()});
$('leave').addEventListener('click',function(){KEY='';sessionStorage.removeItem('adp_key');ME=null;start()});
$('brand').addEventListener('click',function(){if(ME)home()});$('who').addEventListener('click',function(){if(ME){if(VIEW==='account')home();else go(TAB)}});
// ── the account: everything a person may see and do here, by what they are (a member, one who works in a layer, an administrator) ──
var TABS=[['accounts','My accounts'],['classes','Classes and objects'],['files','Files'],['sources','Sources'],['jobs','Jobs'],['agents','Agents and models'],['activity','Activity'],['users','Users'],['shell','Shell']];
function nav(){var n=clear($('nav'));TABS.forEach(function(t){if((t[0]==='users'||t[0]==='agents')&&!ME.admin)return;if((t[0]==='shell'||t[0]==='files'||t[0]==='sources'||t[0]==='jobs')&&!ME.writes.length)return;n.appendChild(el('button',{text:t[1],class:TAB===t[0]?'on':null,on:{click:function(){go(t[0])}}}))})}
function go(tab){VIEW='account';TAB=tab;if((tab==='shell'||tab==='files'||tab==='sources'||tab==='jobs')&&!ME.writes.length)TAB='accounts';$('nav').hidden=false;$('who').className='who on';nav();var m=clear($('main'));m.className='';({shell:shellTab,files:filesTab,sources:sourcesTab,accounts:accountsTab,classes:classesTab,jobs:jobsTab,agents:agentsTab,activity:activityTab,users:usersTab})[TAB](m)}

// ── the shell ──
var HIST=[];try{HIST=JSON.parse(localStorage.getItem('adp_hist')||'[]')}catch(e){}
function shellTab(m){
 m.appendChild(el('h2',{text:'Shell'}));
 m.appendChild(el('p',{class:'note',text:'Write in the platform\'s language and run it as yourself. Everything the other tabs do can be written here: every form shows the line it runs. Ctrl/⌘ + Enter runs.'}));
 var ta=el('textarea',{rows:'12',spellcheck:'false',placeholder:'return item.list({where: {count: {lt: 5}}}).rows'});ta.value=HIST[0]||'';
 var out=el('div');var go=el('button',{class:'act primary',text:'Run'});
 var hist=el('select',{},[el('option',{value:'',text:'Earlier…'})].concat(HIST.map(function(h,i){return el('option',{value:String(i),text:h.replace(/\s+/g,' ').slice(0,90)})})));
 hist.addEventListener('change',function(){if(hist.value!=='')ta.value=HIST[Number(hist.value)]});
 function doRun(){var src=ta.value;if(!src.trim())return;go.disabled=true;clear(out);
  HIST=[src].concat(HIST.filter(function(h){return h!==src})).slice(0,30);try{localStorage.setItem('adp_hist',JSON.stringify(HIST))}catch(e){}
  run(src).then(function(j){go.disabled=false;
   out.appendChild(el('div',{class:'said',text:(j.ok?'done':'not done')+' · '+(j.calls||0)+' calls · '+(j.steps||0)+' steps · '+(j.ms||0)+' ms'+(j.run&&j.calls?' · '+j.run+' (task.undo takes it back)':'')}));
   (j.prints||[]).forEach(function(p){out.appendChild(el('pre',{text:p}))});
   out.appendChild(el('pre',{class:j.ok?null:'err',text:j.ok?pretty(j.result):j.error}))}).catch(function(e){go.disabled=false;fail(out,e)})}
 go.addEventListener('click',doRun);ta.addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();doRun()}
  if(e.key==='Tab'){e.preventDefault();var s=ta.selectionStart;ta.value=ta.value.slice(0,s)+'  '+ta.value.slice(ta.selectionEnd);ta.selectionStart=ta.selectionEnd=s+2}});
 m.appendChild(ta);m.appendChild(el('div',{class:'row'},[go,hist]));m.appendChild(out);
 var help=el('details',{},[el('summary',{text:'The language in a few lines'}),el('pre',{text:
  'class item {                      // a class: fields, then methods\n  @layer data\n  name: text, required, searchable "What it is called"   // marks: required, unique, indexed, searchable, semantic\n  supplier: ref supplier                                  // a relation every item has\n  count: number\n  method take(n) "Take some" {\n    if (n > this.count) { throw "only " + str(this.count) + " left" }\n    return self.update({id: args.id, data: {count: this.count - n}, reason: "taken"})\n  }\n  static method low(under) { return self.list({where: {count: {lt: under}}}).rows }\n}\njob data.restock every 1d { return item.low(5) }      // or: on item.changed\n\nDefine:   class.define({source: "<the text above>", reason: "why"})\nObjects:  new item({id: "bolt", name: "Bolt", count: 40}, "counted")\n          item.get({id: "bolt"}).take(3)      item.list({where: {...}, sort: "-count", limit: 20})\n          item.update({id, data: {...}, reason})   item.delete({id, reason})   item.history({id})\nFind:     item.list({q: "hex bolt"})   item.list({near: "something to hold wood"})   item.related({id: "bolt", depth: 2})\n          new link({from: "item:bolt", to: "item:nut", rel: "fits"}, "they go together")\nThe past: item.list({at: "-1d"})   item.restore({id, version: 2, reason})   task.undo({id, reason})\nMessages: message.send({topic: "item.low", target: "bolt", body: {...}})\nJobs:     job.list({})   job.run({id: "data.restock"})'})]);
 m.appendChild(help)}

// ── classes and objects ──
function loadClasses(){return ask('/classes').then(function(j){if(!j.ok)throw new Error(j.error);CLASSES=j.classes;return j})}
var TYPES=['text','number','date','flag','list','json','ref','place'];
function classesTab(m){
 m.appendChild(el('h2',{text:'Classes and objects'}));
 var left=el('div'),right=el('div');m.appendChild(el('div',{class:'cols'},[left,right]));
 // classes that come ready-made, with the feeds that fill them
 var lib=el('div');m.appendChild(lib);
 call('class.library',{}).then(function(r){if(!r.total)return;lib.appendChild(el('h3',{text:'Ready-made classes'}));var out=el('div');
   lib.appendChild(el('div',{class:'muted',text:'Each comes with the sources it needs and the feeds that fill it. '+(ME.admin?'Click one that is not here yet to bring it in; its feeds then run by themselves.':'An administrator brings one in.')}));
   lib.appendChild(table(r.rows.map(function(x){return {id:x.id,title:x.title,means:x.means,sources:(x.sources||[]).join(', '),feeds:x.feeds,here:x.installed?'yes':''}}),['id','title','means','sources','feeds','here'],function(row){
     if(row.here||!ME.admin)return;out.appendChild(said('class.install({ids: ["'+row.id+'"]})'));call('class.install',{ids:[row.id]}).then(function(){CLASSES=[];go('classes')}).catch(function(e){fail(out,e)})}));lib.appendChild(out)}).catch(function(){});
 function draw(sel){loadClasses().then(function(){clear(left);
  if(ME.writes.length)left.appendChild(el('div',{class:'row'},[el('button',{class:'act primary',text:'New class',on:{click:function(){newClass(right,draw)}}})]));
  var box=el('div',{class:'list'});var by={};CLASSES.forEach(function(c){(by[c.layer]=by[c.layer]||[]).push(c)});
  Object.keys(by).sort().forEach(function(l){box.appendChild(el('div',{class:'h',text:l}));by[l].forEach(function(c){
   box.appendChild(el('a',{class:c.class===sel?'on':null,on:{click:function(){draw(c.class);oneClass(right,c.class,draw)}}},[c.class+' ',el('small',{text:c.by==='agent'?'':'· '+c.by})]))})});
  left.appendChild(box)}).catch(function(e){fail(left,e)})}
 draw(null);right.appendChild(el('p',{class:'note',text:'Pick a class to see its fields, its methods and its objects, or make a new one.'}))}
function newClass(box,done){clear(box);box.appendChild(el('h3',{text:'New class'}));
 var name=el('input',{placeholder:'name (lowercase, underscores)'}),layer=el('select',{},ME.writes.map(function(l){return el('option',{value:l,text:l,selected:l==='data'?'':null})}));
 var title=el('input',{class:'grow',placeholder:'Its name for people'}),means=el('input',{class:'grow',placeholder:'What its objects are'}),parent=el('select',{},[el('option',{value:'',text:'(extends nothing)'})].concat(CLASSES.filter(function(c){return c.by==='agent'}).map(function(c){return el('option',{value:c.class,text:'extends '+c.class})})));
 var fields=el('div'),src=el('textarea',{rows:'9',spellcheck:'false'}),reason=reasonBox(),out=el('div');
 function addField(){var k=el('input',{placeholder:'field'}),t=el('select',{},TYPES.map(function(x){return el('option',{value:x,text:x})})),r=el('input',{type:'checkbox'}),sr=el('input',{type:'checkbox'}),ix=el('input',{type:'checkbox'}),sm=el('input',{type:'checkbox'}),mn=el('input',{class:'grow',placeholder:'what it means'});
  var row=el('div',{class:'row'},[k,t,el('label',{style:'margin:0'},[r,' required']),el('label',{style:'margin:0'},[sr,' searchable']),el('label',{style:'margin:0'},[sm,' semantic']),el('label',{style:'margin:0'},[ix,' indexed']),mn,el('button',{class:'act',text:'×',on:{click:function(){fields.removeChild(row);text()}}})]);row._v=function(){return {k:k.value.trim(),t:t.value,r:r.checked,s:sr.checked,x:ix.checked,e:sm.checked,m:mn.value.trim()}};
  [k,t,r,sr,ix,sm,mn].forEach(function(i){i.addEventListener('input',text)});fields.appendChild(row)}
 function q(s){return JSON.stringify(s)}
 function text(){var lines=['class '+(name.value.trim()||'name')+(parent.value?' extends '+parent.value:'')+' {','  @layer '+layer.value];
  if(title.value.trim())lines.push('  @title '+q(title.value.trim()));if(means.value.trim())lines.push('  @means '+q(means.value.trim()));
  Array.prototype.forEach.call(fields.children,function(row){var f=row._v();if(f.k)lines.push('  '+f.k+': '+f.t+(f.r?', required':'')+(f.x&&f.t!=='json'&&f.t!=='list'?', indexed':'')+(f.s&&f.t==='text'?', searchable':'')+(f.e&&f.t==='text'?', semantic':'')+(f.m?' '+q(f.m):''))});lines.push('}');src.value=lines.join('\n')}
 [name,layer,title,means,parent].forEach(function(i){i.addEventListener('input',text)});
 box.appendChild(el('div',{class:'row'},[name,layer,parent]));box.appendChild(el('div',{class:'row'},[title,means]));
 box.appendChild(el('label',{text:'Fields'}));box.appendChild(fields);box.appendChild(el('div',{class:'row'},[el('button',{class:'act',text:'Add a field',on:{click:addField}})]));
 box.appendChild(el('label',{text:'The definition, in the platform\'s language (edit it freely: add methods here)'}));box.appendChild(src);
 box.appendChild(el('div',{class:'row'},[reason,el('button',{class:'act primary',text:'Define',on:{click:function(){clear(out);var why;try{why=needReason(reason)}catch(e){return fail(out,e)}
  out.appendChild(said('class.define({source, reason})'));
  call('class.define',{source:src.value,reason:why}).then(function(r){out.appendChild(el('pre',{text:pretty(r)}));if(r&&r.defined&&r.defined.length)done(r.defined[0].class||null)}).catch(function(e){fail(out,e)})}}})]));
 box.appendChild(out);addField();text()}
function oneClass(box,name,redraw){clear(box);ask('/classes?name='+encodeURIComponent(name)).then(function(c){if(!c.ok)throw new Error(c.error);
 box.appendChild(el('h3',{},[c.class,el('span',{class:'tag',text:c.layer}),el('span',{class:'tag',text:c.by==='agent'?'defined here':'the platform\'s'}),el('span',{class:'tag',text:(c.objects==null?'?':c.objects)+' objects'})]));
 if(c.means)box.appendChild(el('p',{class:'note',text:c.means}));
 var canMark=c.by==='agent'&&(ME.writes.indexOf(c.layer)>=0||ME.admin),mo=el('div');
 box.appendChild(el('h3',{text:'Fields'}));
 // How each field is kept and found: read by all who see the class; changed (class.mark) by those who work in its layer.
 var ft=el('table');ft.appendChild(el('tr',{},['field','type','kept and found','means'].map(function(h){return el('th',{text:h})})));
 c.fields.forEach(function(f){var own=canMark&&f.key!=='id'&&!f.by&&!f.from,texty=f.type==='text'||f.type==='list',flat=f.type!=='json'&&f.type!=='list'&&f.type!=='place';
  var marks=[['required',true],['unique',flat],['indexed',flat],['searchable',texty],['semantic',texty]].filter(function(m){return m[1]&&(own||f[m[0]])});
  var cell=el('td',{},marks.map(function(m){var i=el('input',{type:'checkbox',disabled:own?null:''});i.checked=!!f[m[0]];
    i.addEventListener('change',function(){clear(mo);var a={id:c.class,field:f.key,reason:'changed in the console'};a[m[0]]=i.checked;mo.appendChild(said('class.mark('+JSON.stringify(a)+')'));
     call('class.mark',a).then(function(){oneClass(box,name,redraw)}).catch(function(e){i.checked=!i.checked;fail(mo,e)})});
    return el('label',{class:'mk'},[i,' '+m[0]])}));
  ft.appendChild(el('tr',{},[el('td',{text:f.key}),el('td',{text:f.type+(f.ref?' → '+f.ref:'')}),cell,el('td',{text:f.means||''})]))});
 box.appendChild(ft);if(canMark)box.appendChild(el('div',{class:'muted',text:'indexed: filtered and sorted by fast · searchable: found by whole words, best match first · semantic: found by meaning, when a model serves embed. Any text is found by the words inside it without a mark.'}));box.appendChild(mo);
 if(c.actions&&c.actions.length){box.appendChild(el('h3',{text:'Methods'}));box.appendChild(table(c.actions.map(function(a){return {method:c.class+'.'+a.action,on:a.on,does:a.does||'',by:a.by}}),['method','on','does','by']))}
 var canWrite=ME.writes.indexOf(c.layer)>=0||ME.admin;
 if(c.by==='agent'&&canWrite){var why=reasonBox(),o2=el('div');box.appendChild(el('div',{class:'row'},[why,el('button',{class:'act danger',text:'Delete this class',on:{click:function(){clear(o2);try{var w=needReason(why);o2.appendChild(said('class.delete({id: "'+c.class+'", reason})'));call('class.delete',{id:c.class,reason:w}).then(function(){redraw(null);clear(box)}).catch(function(e){fail(o2,e)})}catch(e){fail(o2,e)}}}})]));box.appendChild(o2)}
 objects(box,c,canWrite)}).catch(function(e){fail(box,e)})}
function objects(box,c,canWrite){box.appendChild(el('h3',{text:'Objects'}));
 var semantic=c.fields.some(function(f){return f.semantic});
 var q=el('input',{placeholder:semantic?'words, or a meaning':'words',style:'width:170px'}),how=el('select',{},[el('option',{value:'q',text:'by words'})].concat(semantic?[el('option',{value:'near',text:'by meaning'})]:[]));
 var where=el('input',{class:'grow',placeholder:'where, as JSON: {"count": {"lt": 5}}'}),sort=el('input',{placeholder:'sort: -updated_at',style:'width:150px'}),at=el('input',{placeholder:'as of: -1d or a date',style:'width:150px'}),lst=el('div'),one=el('div');
 function load(){clear(lst);clear(one);var a={limit:50};try{if(where.value.trim())a.where=JSON.parse(where.value)}catch(e){return fail(lst,'where is not JSON: '+e.message)}
  if(q.value.trim())a[how.value]=q.value.trim();
  if(sort.value.trim())a.sort=sort.value.trim();if(at.value.trim())a.at=at.value.trim();
  lst.appendChild(said(c.class+'.list('+JSON.stringify(a)+')'));
  call(c.class+'.list',a).then(function(r){if(r.note)lst.appendChild(el('div',{class:'muted',text:r.note}));lst.appendChild(table(r.rows||[],null,function(row){edit(row)}));if(r.more)lst.appendChild(el('div',{class:'muted',text:'More: '+r.more}))}).catch(function(e){fail(lst,e)})}
 function form(row){var inputs={},wrap=el('div');c.fields.forEach(function(f){if(f.key==='id'&&row)return;if(f.by)return;
   var v=row?row[f.key]:undefined,i;
   if(f.type==='flag'){i=el('select',{},[['','(not set)'],['true','yes'],['false','no']].map(function(o){return el('option',{value:o[0],text:o[1]})}));i.value=v===true?'true':v===false?'false':''}
   else if(f.type==='json'||f.type==='list'){i=el('textarea',{rows:'2'});i.value=v===undefined||v===null?'':JSON.stringify(v)}
   else{i=el('input',{type:f.type==='number'?'number':'text',step:'any'});i.value=v===undefined||v===null?'':String(v)}
   i.style.width='100%';inputs[f.key]=[f,i];wrap.appendChild(el('label',{text:f.key+' · '+f.type+(f.required?' · required':'')+(f.means?' — '+f.means:'')}));wrap.appendChild(i)});
  wrap._data=function(){var d={},id;Object.keys(inputs).forEach(function(k){var f=inputs[k][0],s=inputs[k][1].value;if(k==='id'){id=s.trim()||undefined;return}
    if(s===''){if(row&&row[k]!==undefined&&row[k]!==null)d[k]=null;return}
    d[k]=f.type==='number'?Number(s):f.type==='flag'?s==='true':(f.type==='json'||f.type==='list')?JSON.parse(s):s});return {id:id,data:d}};return wrap}
 function edit(row){clear(one);var card=el('div',{class:'card'});one.appendChild(card);var f=form(row),why=reasonBox(),out=el('div');
  card.appendChild(el('h3',{text:row?c.class+' '+row.id+(row.version?' · version '+row.version:''):'New '+c.class}));card.appendChild(f);
  var acts=[why];
  if(canWrite){acts.push(el('button',{class:'act primary',text:row?'Save':'Create',on:{click:function(){clear(out);try{var w=needReason(why),v=f._data();
     var a=row?{id:row.id,data:v.data,reason:w}:{id:v.id,data:v.data,reason:w};out.appendChild(said(c.class+(row?'.update(':'.create(')+JSON.stringify(a)+')'));
     call(c.class+(row?'.update':'.create'),a).then(function(r){out.appendChild(el('pre',{text:pretty(r)}));load()}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}}));
   if(row)acts.push(el('button',{class:'act danger',text:'Delete',on:{click:function(){clear(out);try{var w=needReason(why);out.appendChild(said(c.class+'.delete({id: "'+row.id+'", reason})'));call(c.class+'.delete',{id:row.id,reason:w}).then(function(){load()}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}}))}
  if(row)acts.push(el('button',{class:'act',text:'History',on:{click:function(){clear(out);out.appendChild(said(c.class+'.history({id: "'+row.id+'"})'));call(c.class+'.history',{id:row.id}).then(function(h){
     out.appendChild(table((h.versions||[]).map(function(v){return {version:v.version,action:v.action,by:v.by,reason:v.reason,at:v.at,changes:v.changes}}),['version','action','by','reason','at','changes'],canWrite?function(v){try{var w=needReason(why);out.appendChild(said(c.class+'.restore({id, version: '+v.version+', reason})'));call(c.class+'.restore',{id:row.id,version:v.version,reason:w}).then(function(){load()}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}:null));
     if(canWrite)out.appendChild(el('div',{class:'muted',text:'Click a version to put the object back to it (give a reason first).'}))}).catch(function(e){fail(out,e)})}}}));
  if(row)acts.push(el('button',{class:'act',text:'Related',on:{click:function(){clear(out);out.appendChild(said(c.class+'.related({id: "'+row.id+'", depth: 2})'));call(c.class+'.related',{id:row.id,depth:2}).then(function(r){
     out.appendChild(table((r.rows||[]).map(function(x){return {object:x['class']+':'+x.id,how:x.direction==='out'?'this → '+x.rel:x.rel+' → this',steps:x.depth,through:x.depth>1?x.via:''}}),['object','how','steps','through']))}).catch(function(e){fail(out,e)})}}}));
  card.appendChild(el('div',{class:'row'},acts));card.appendChild(out)}
 q.addEventListener('keydown',function(e){if(e.key==='Enter')load()});
 var bar=[q,how,where,sort,at,el('button',{class:'act',text:'List',on:{click:load}})];if(canWrite&&c.general&&c.general.write)bar.push(el('button',{class:'act primary',text:'New object',on:{click:function(){edit(null)}}}));
 box.appendChild(el('div',{class:'row'},bar));box.appendChild(lst);box.appendChild(one);load()}

// ── files ──
function filesTab(m){m.appendChild(el('h2',{text:'Files'}));
 m.appendChild(el('p',{class:'note',text:'Bring a table in from a file (CSV, JSON, JSON lines). The way in keeps the file; the platform reads its columns and writes a class from them; the data layer defines the class and takes the rows in. No model is used.'}));
 var pick=el('input',{type:'file',accept:'.csv,.tsv,.txt,.json,.jsonl,.ndjson'}),out=el('div'),lst=el('div');
 function list(){clear(lst);call('file.list',{sort:'-updated_at',limit:50}).then(function(r){lst.appendChild(el('h3',{text:'Files kept'}));lst.appendChild(table((r.rows||[]).map(function(x){return {id:x.id,name:x.name,format:x.format||'',rows:x.rows,size:x.size,updated_at:x.updated_at}}),['id','name','format','rows','size','updated_at'],function(x){inspect(x.id)}))}).catch(function(e){fail(lst,e)})}
 function inspect(id){clear(out);var cls=el('input',{placeholder:'class name (optional)'}),box=el('div');out.appendChild(el('div',{class:'row'},[el('b',{text:id}),cls,el('button',{class:'act',text:'Read it',on:{click:go}})]));out.appendChild(box);
  function go(){clear(box);var a={id:id};if(cls.value.trim())a['class']=cls.value.trim();box.appendChild(said('file.inspect('+JSON.stringify(a)+')'));
   call('file.inspect',a).then(function(r){
    box.appendChild(el('div',{class:'muted',text:r.rows+' rows · '+r.format+(r.separator?' · separated by '+r.separator:'')+' · '+r.key_note}));
    box.appendChild(table(r.columns.map(function(c){return {column:c.key,type:c.type,filled:c.filled+' of '+r.rows,different:c.distinct,sample:c.sample}}),['column','type','filled','different','sample']));
    var src=el('textarea',{rows:String(Math.min(18,r.columns.length+5)),spellcheck:'false'});src.value=r.definition;var why=reasonBox(),res=el('div');
    box.appendChild(el('label',{text:'The class written from the columns — read it and change what is not right'}));box.appendChild(src);
    function name(){var mm=/class\s+([a-z][a-z0-9_]*)/.exec(src.value);return mm?mm[1]:''}
    box.appendChild(el('div',{class:'row'},[why,
     el('button',{class:'act primary',text:'Define the class',on:{click:function(){clear(res);try{var w=needReason(why);res.appendChild(said('class.define({source, reason})'));call('class.define',{source:src.value,reason:w}).then(function(x){res.appendChild(el('pre',{text:pretty(x)}))}).catch(function(e){fail(res,e)})}catch(e){fail(res,e)}}}}),
     el('button',{class:'act',text:'Try the import',on:{click:function(){imp(true)}}}),el('button',{class:'act primary',text:'Import the rows',on:{click:function(){imp(false)}}})]));box.appendChild(res);
    function imp(dry){clear(res);try{var w=needReason(why),n=name();if(!n)throw new Error('The definition names no class.');var a2={file:id,reason:w};if(dry)a2.dry=true;res.appendChild(said(n+'.import('+JSON.stringify(a2)+')'));call(n+'.import',a2).then(function(x){res.appendChild(el('pre',{text:pretty(x)}))}).catch(function(e){fail(res,e)})}catch(e){fail(res,e)}}
   }).catch(function(e){fail(box,e)})}
  go()}
 var send=el('button',{class:'act primary',text:'Send the file',on:{click:function(){var fl=pick.files&&pick.files[0];if(!fl)return;clear(out);out.appendChild(said('POST /files?name='+fl.name));
  fetch('/files?name='+encodeURIComponent(fl.name),{method:'POST',headers:{authorization:'Bearer '+KEY},body:fl}).then(function(r){return r.json()}).then(function(j){if(!j.ok)throw new Error(j.error);list();inspect(j.file.id)}).catch(function(e){fail(out,e)})}}});
 m.appendChild(el('div',{class:'row'},[pick,send]));m.appendChild(out);m.appendChild(lst);list()}

// ── sources and feeds ──
function sourcesTab(m){m.appendChild(el('h2',{text:'Sources'}));
 m.appendChild(el('p',{class:'note',text:'A source is a place outside that data is asked from; it only knows how to be asked. A feed, written by the data layer, says which class the rows become. Both are objects: make and change them under Classes and objects (source, feed).'}));
 var left=el('div'),right=el('div');m.appendChild(el('div',{class:'cols'},[left,right]));
 function feeds(box,src){call('feed.list',src?{where:{source:src},limit:200}:{limit:200}).then(function(r){return call('feed.state',{}).then(function(st){var by={};(st.rows||[]).forEach(function(x){by[x.feed]=x});
   box.appendChild(el('h3',{text:src?'Feeds from this source':'Feeds'}));var out=el('div');
   box.appendChild(table((r.rows||[]).map(function(x){var l=by[x.id];return {id:x.id,'class':x['class'],from:x.source+'.'+x.operation,every:x.every||'by hand',status:x.status||'on',last:l?String(l.at).slice(0,16).replace('T',' ')+(l.ok?'':' · failed'):'never'}}),['id','class','from','every','status','last'],
    function(row){clear(out);var why=reasonBox();out.appendChild(el('div',{class:'row'},[el('b',{text:row.id}),why,
     el('button',{class:'act',text:'Try',on:{click:function(){run(true)}}}),el('button',{class:'act primary',text:'Run now',on:{click:function(){run(false)}}})]));var res=el('div');out.appendChild(res);
     function run(dry){clear(res);var a={id:row.id};if(dry)a.dry=true;if(why.value.trim())a.reason=why.value.trim();res.appendChild(said('feed.run('+JSON.stringify(a)+')'));call('feed.run',a).then(function(x){res.appendChild(el('pre',{text:pretty(x)}))}).catch(function(e){fail(res,e)})}
     if(by[row.id])out.appendChild(el('pre',{text:'last run: '+pretty(by[row.id].result)}))}));
   box.appendChild(out)})}).catch(function(e){fail(box,e)})}
 function show(sid){clear(right);call('source.get',{id:sid}).then(function(x){
   right.appendChild(el('h3',{text:(x.title||x.id)+' · '+(x.status||'trial')}));
   right.appendChild(el('div',{class:'muted',text:x.base+(x.licence?' · licence: '+x.licence:' · no licence said yet')+(x.per_user?' · asked with a user\'s own account':x.key_name?' · key: '+x.key_name:'')}));
   var conn=x.per_user?el('input',{placeholder:'connection, e.g. '+sid+'.<user>'}):null;
   var ops=x.operations||{},names=Object.keys(ops).sort();
   right.appendChild(table(names.map(function(n){var o=ops[n];return {operation:n,path:o.path,parameters:(o.params||[]).map(function(p){return p.name+(p.required?'*':'')}).join(', '),means:o.means||''}}),['operation','path','parameters','means']));
   if(names.length){var op=el('select',{},names.map(function(n){return el('option',{value:n,text:n})})),ps=el('input',{class:'grow',placeholder:'parameters, as JSON: {"year": 2026}'}),res=el('div');
    right.appendChild(el('div',{class:'row'},[op,ps].concat(conn?[conn]:[]).concat([el('button',{class:'act primary',text:'Ask',on:{click:function(){clear(res);try{var a={id:sid,operation:op.value,limit:20};if(ps.value.trim())a.params=JSON.parse(ps.value);if(conn&&conn.value.trim())a.connection=conn.value.trim();
      res.appendChild(said('source.ask('+JSON.stringify(a)+')'));call('source.ask',a).then(function(r){res.appendChild(el('div',{class:'muted',text:r.total+' rows · '+r.url+(r.cached?' · from a moment ago':'')}));
       res.appendChild(table(r.columns.map(function(c){return {column:c.key,type:c.type,filled:c.filled}}),['column','type','filled']));res.appendChild(table(r.rows.map(function(w){var o={};Object.keys(w).slice(0,8).forEach(function(k){o[k]=typeof w[k]==='object'&&w[k]!==null?JSON.stringify(w[k]):w[k]});return o})))}).catch(function(e){fail(res,e)})}catch(e){fail(res,e)}}}}),
     el('button',{class:'act',text:'Check all',on:{click:function(){clear(res);res.appendChild(said('source.check({id: "'+sid+'"})'));call('source.check',{id:sid}).then(function(r){res.appendChild(table(r.operations.map(function(o){return {operation:o.operation,asked:o.asked?'yes':'no',ok:o.asked?(o.ok?'yes':'no'):'',rows:o.rows==null?'':o.rows,note:o.problem||o.why||''}}),['operation','asked','ok','rows','note']))}).catch(function(e){fail(res,e)})}}})])));
    right.appendChild(res)}
   var fb=el('div');right.appendChild(fb);feeds(fb,sid)}).catch(function(e){fail(right,e)})}
 // what the installed library offers, found by words and brought in with a click
 var lib=el('div');m.appendChild(lib);
 (function(){lib.appendChild(el('h3',{text:'The source library'}));var q=el('input',{class:'grow',placeholder:'Find sources by words: weather, companies, films …'}),out=el('div');
  function find(){clear(out);call('source.library',{q:q.value.trim(),limit:40}).then(function(r){if(!r.total){out.appendChild(el('p',{class:'muted',text:q.value.trim()?'Nothing in the library matches.':'No source library is installed with this platform.'}));return}
    out.appendChild(el('div',{class:'muted',text:r.total+' in the library'+(r.more?', the first 40 shown':'')+'. Click one that is not here yet to bring it in (on trial).'}));
    out.appendChild(table(r.rows.map(function(x){return {id:x.id,title:x.title,licence:x.licence||'',key:x.key||'',operations:(x.operations||[]).length,here:x.installed?'yes':''}}),['id','title','licence','key','operations','here'],function(row){
      if(row.here)return;out.appendChild(said('source.install({ids: ["'+row.id+'"]})'));call('source.install',{ids:[row.id]}).then(function(){go('sources')}).catch(function(e){fail(out,e)})}))}).catch(function(e){fail(out,e)})}
  q.addEventListener('keydown',function(e){if(e.key==='Enter')find()});lib.appendChild(el('div',{class:'row'},[q,el('button',{class:'act',text:'Find',on:{click:find}})]));lib.appendChild(out);find()})();
 call('source.list',{limit:500,sort:'id'}).then(function(r){
   if(!(r.rows||[]).length){left.appendChild(el('p',{class:'muted',text:'No source yet.'}));feeds(right,'');return}
   left.appendChild(table(r.rows.map(function(x){return {id:x.id,status:x.status||'trial',operations:Object.keys(x.operations||{}).length}}),['id','status','operations'],function(row){show(row.id)}));feeds(right,'')}).catch(function(e){fail(left,e)})}

// ── a person's own accounts at sources asked per user ──
function accountsTab(m){m.appendChild(el('h2',{text:'My accounts'}));
 m.appendChild(el('p',{class:'note',text:'Some sources hold what is yours — your shop, your drive. Connect your account by signing in there, or with the key or token that source gave you. What is kept of it is sealed and is never shown again; among the users of this platform, what is brought in through it is yours alone to read (those who run the platform can read what is kept in it).'}));
 var list=el('div'),form=el('div');m.appendChild(list);m.appendChild(form);
 function load(){clear(list);clear(form);call('connection.mine',{}).then(function(r){
   list.appendChild(table((r.rows||[]).map(function(x){return {id:x.id,source:x.source,user:x.user,settings:JSON.stringify(x.settings||{}),status:x.status,since:String(x.connected_at||'').slice(0,10)}}),['id','source','user','settings','status','since'],function(row){
     if(row.status!=='on')return;if(!confirm('End the connection '+row.id+'? Its key is thrown away; what was brought in stays.'))return;call('connection.disconnect',{id:row.id}).then(load).catch(function(e){fail(list,e)})}));
   if((r.rows||[]).some(function(x){return x.status==='on'}))list.appendChild(el('p',{class:'muted',text:'Click a connection to end it.'}));
   var off=r.offered||[];form.appendChild(el('h3',{text:'Connect an account'}));
   if(!off.length){form.appendChild(el('p',{class:'muted',text:'No source here is asked with a user\'s own account yet.'}));return}
   var src=el('select',{},off.map(function(s){return el('option',{value:s.id,text:s.title+' ('+s.id+')'})})),sets=el('span'),key=el('input',{type:'password',class:'grow',placeholder:'The key or token the source gave you',autocomplete:'off'}),res=el('div');
   function needs(){clear(sets);var s=off.filter(function(x){return x.id===src.value})[0];key.style.display=s&&s.sign_in?'none':'';(s?s.needs:[]).forEach(function(n){sets.appendChild(el('input',{placeholder:n,'data-name':n}))})}
   src.addEventListener('change',needs);needs();
   form.appendChild(el('div',{class:'row'},[src,sets,key,el('button',{class:'act primary',text:'Connect',on:{click:function(){clear(res);var st={};Array.prototype.forEach.call(sets.querySelectorAll('input'),function(i){if(i.value.trim())st[i.getAttribute('data-name')]=i.value.trim()});
     var chosen=off.filter(function(x){return x.id===src.value})[0];if(chosen&&chosen.sign_in){res.appendChild(said('connection.begin({source: "'+src.value+'"})'));call('connection.begin',{source:src.value,settings:st}).then(function(r){res.appendChild(el('p',{},[el('a',{href:r.visit,target:'_self',rel:'noopener',text:'Sign in at '+chosen.title}),el('span',{class:'muted',text:' — then come back and open this tab again.'})]))}).catch(function(e){fail(res,e)});return}
     var secret=key.value;key.value='';res.appendChild(said('connection.connect({source: "'+src.value+'", settings: '+JSON.stringify(st)+', secret: …})'));
     call('connection.connect',{source:src.value,settings:st,secret:secret}).then(load).catch(function(e){fail(res,e)})}}})]));form.appendChild(res)}).catch(function(e){fail(list,e)})}
 load()}

// ── jobs ──
// Pages: what the way out shows people. A block is drawn as a table; where it allows, the reader searches and narrows it.
// ── the front: one box, and under it what there is to read ──
// A page, drawn into a box: its blocks, each one searched and narrowed where the page lets it be.

// ── what a page's blocks are drawn as: words, numbers that stand alone, a chart, a table ──
var GO_PAGE=null;   // set by the front page: opens a page, narrowed
function fmt(v){if(typeof v!=='number')return show(v);var a=Math.abs(v);return a>=1e9?(v/1e9).toFixed(a>=1e10?0:1)+'B':a>=1e6?(v/1e6).toFixed(a>=1e7?0:1)+'M':a>=1e4?(v/1e3).toFixed(0)+'K':String(Math.round(v*100)/100)}
function full(v){return typeof v==='number'?v.toLocaleString('en'):show(v)}
function sv(tag,attrs,kids){var e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.keys(attrs||{}).forEach(function(k){if(attrs[k]!=null)e.setAttribute(k,attrs[k])});(kids||[]).forEach(function(k){if(k)e.appendChild(k)});return e}
function leadOn(link,v){if(!GO_PAGE||!link)return null;return function(){var pre={page:link.page};if(link.filter){pre.block=Number(link.block)||0;pre.filters={};pre.filters[link.filter]=v}else if(link.q){pre.block=Number(link.block)||0;pre.q=String(v)}GO_PAGE(link.page,pre)}}
// Words: paragraphs, # headings, - lists, | tables |, and links [words](page:<id>) or [words](https://…) — always text, never markup.
function inline(text,into){var re=/\[([^\]]+)\]\((page:[a-z0-9_\-]+|https?:\/\/[^\s)]+)\)/g,last=0,m;text=String(text).replace(/\*\*/g,'').replace(/\x60/g,'');
 while((m=re.exec(text))){if(m.index>last)into.appendChild(document.createTextNode(text.slice(last,m.index)));
  (function(label,to){if(to.indexOf('page:')===0)into.appendChild(el('a',{text:label,on:{click:function(){if(GO_PAGE)GO_PAGE(to.slice(5))}}}));else into.appendChild(el('a',{text:label,href:to,target:'_blank',rel:'noopener noreferrer'}))})(m[1],m[2]);last=m.index+m[0].length}
 if(last<text.length)into.appendChild(document.createTextNode(text.slice(last)));return into}
function words(text){var box=el('div',{class:'answer prose'}),lines=String(text).split('\n'),para=[],rows=[],items=[];
 function flush(){if(para.length){box.appendChild(inline(para.join(' '),el('p')));para=[]}
  if(items.length){box.appendChild(el('ul',{},items.map(function(t){return inline(t,el('li'))})));items=[]}
  if(rows.length){var t=el('table');rows.forEach(function(r,i){t.appendChild(el('tr',{},r.map(function(c){return inline(c,el(i?'td':'th'))})))});box.appendChild(t);rows=[]}}
 lines.forEach(function(l){var m=/^\s*\|(.*)\|\s*$/.exec(l),h=/^\s*(#{1,3})\s+(.*)$/.exec(l),li=/^\s*[-*•]\s+(.*)$/.exec(l);
  if(m){if(para.length||items.length)flush();if(!/^[\s|:-]+$/.test(m[1]))rows.push(m[1].split('|').map(function(c){return c.trim()}))}
  else if(h){flush();box.appendChild(inline(h[2],el(h[1].length===1?'h4':'h5')))}
  else if(li){if(para.length||rows.length)flush();items.push(li[1])}
  else if(!l.trim())flush();else{if(rows.length||items.length)flush();para.push(l.trim())}});flush();return box}
function numbersOf(b){var rows=b.rows||[],out=[];if(!rows.length)return el('p',{class:'muted',text:'Nothing here.'});var keys=Object.keys(rows[0]);var nk=keys.filter(function(k){return typeof rows[0][k]==='number'}),lk=keys.filter(function(k){return nk.indexOf(k)<0})[0];
 rows.slice(0,rows.length===1?1:12).forEach(function(r){nk.forEach(function(k){out.push(el('div',{title:full(r[k])},[el('b',{text:fmt(r[k])}),el('small',{text:rows.length===1||!lk?k:show(r[lk])+(nk.length>1?' · '+k:'')})]))})});
 if(!out.length)return table(rows);return el('div',{class:'nums'},out)}
function chartOf(b){var rows=(b.rows||[]).slice(0,60),ch=b.chart||{},ys=Array.isArray(ch.y)?ch.y:[ch.y],x=ch.x,C=['var(--s1)','var(--s2)','var(--s3)','var(--s4)'],fig=el('div',{class:'fig'});
 if(!rows.length)return el('p',{class:'muted',text:'Nothing here.'});
 var num=function(v){var n=typeof v==='number'?v:Number(v);return isFinite(n)?n:0};var max=0,min=0;rows.forEach(function(r){ys.forEach(function(y){var n=num(r[y]);if(n>max)max=n;if(n<min)min=n})});if(max===min)max=min+1;
 if(ys.length>1)fig.appendChild(el('div',{class:'legend'},ys.map(function(y,i){return el('span',{},[el('i',{style:'background:'+C[i]}),y])})));
 var link=(b.links||{})[x];
 if(ch.type==='line'&&rows.length>1){var W=720,H=240,L=46,R=12,T=10,B=26,pw=W-L-R,ph=H-T-B,px=function(i){return L+(rows.length===1?pw/2:i*pw/(rows.length-1))},py=function(v){return T+ph-(v-min)/(max-min)*ph};
  var svg=sv('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':b.title||'chart'}),g=[];
  [0,.25,.5,.75,1].forEach(function(t){var v=min+(max-min)*t,yy=py(v);g.push(sv('line',{x1:L,x2:W-R,y1:yy,y2:yy,stroke:'var(--line)','stroke-width':1}));var tx=sv('text',{x:L-8,y:yy+4,'text-anchor':'end','font-size':11,fill:'var(--muted)'});tx.textContent=fmt(v);g.push(tx)});
  var step=Math.max(1,Math.ceil(rows.length/7));rows.forEach(function(r,i){var end=rows.length-1;if(i!==end&&(i%step||end-i<step*0.7))return;var tx=sv('text',{x:px(i),y:H-8,'text-anchor':i===0?'start':i===rows.length-1?'end':'middle','font-size':11,fill:'var(--muted)'});tx.textContent=show(r[x]).slice(0,14);g.push(tx)});
  ys.forEach(function(y,k){g.push(sv('polyline',{points:rows.map(function(r,i){return px(i)+','+py(num(r[y]))}).join(' '),fill:'none',stroke:C[k],'stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round'}))});
  var cross=sv('line',{y1:T,y2:T+ph,stroke:'var(--muted)','stroke-width':1,'stroke-dasharray':'3 3',visibility:'hidden'}),dots=ys.map(function(y,k){return sv('circle',{r:4,fill:C[k],stroke:'var(--bg)','stroke-width':2,visibility:'hidden'})});
  g.push(cross);dots.forEach(function(d){g.push(d)});g.forEach(function(n){svg.appendChild(n)});var tip=el('div',{class:'tip',hidden:true}),wrap=el('div',{class:'line'},[svg,tip]);
  svg.addEventListener('mousemove',function(e){var bx=svg.getBoundingClientRect(),sx=(e.clientX-bx.left)/bx.width*W,i=Math.max(0,Math.min(rows.length-1,Math.round((sx-L)/pw*(rows.length-1)))),r=rows[i];
   cross.setAttribute('x1',px(i));cross.setAttribute('x2',px(i));cross.setAttribute('visibility','visible');ys.forEach(function(y,k){dots[k].setAttribute('cx',px(i));dots[k].setAttribute('cy',py(num(r[y])));dots[k].setAttribute('visibility','visible')});
   clear(tip);tip.appendChild(el('b',{text:show(r[x])}));ys.forEach(function(y){tip.appendChild(el('div',{text:(ys.length>1?y+': ':'')+full(r[y])}))});tip.hidden=false;tip.style.left=(px(i)/W*100)+'%';tip.style.top=(py(num(r[ys[0]]))/H*100)+'%'});
  svg.addEventListener('mouseleave',function(){tip.hidden=true;cross.setAttribute('visibility','hidden');dots.forEach(function(d){d.setAttribute('visibility','hidden')})});fig.appendChild(wrap)}
 else{var top=Math.max(max,0)||1,bars=el('div',{class:'bars'});rows.forEach(function(r){var go=leadOn(link,r[x]);
   bars.appendChild(el('div',{class:'row2',title:show(r[x])+' — '+ys.map(function(y){return (ys.length>1?y+': ':'')+full(r[y])}).join(', ')},[el('span',{class:'nm'+(go?' go':''),text:show(r[x]),on:go?{click:go}:null}),
    el('span',{class:'tr'},ys.map(function(y,k){return el('i',{style:'background:'+C[k]+';width:'+Math.max(0,num(r[y]))/top*100/ys.length+'%'})})),el('span',{class:'vl',text:ys.map(function(y){return fmt(r[y])}).join(' · ')})]))});fig.appendChild(bars)}
 fig.appendChild(el('details',{class:'asdata'},[el('summary',{text:'As a table'}),table(b.rows||[])]));return fig}
function pageInto(id,right,pre){clear(right);call('page.show',{id:id}).then(function(p){right.appendChild(el('h2',{text:p.title}));if(p.means)right.appendChild(el('p',{class:'note',text:p.means}));
   p.blocks.forEach(function(b){var holder=el('div');right.appendChild(holder);
    if(pre&&pre.block===b.block){var st={q:pre.q||'',filters:pre.filters||{}},a={id:id,block:b.block};if(pre.q)a.q=pre.q;if(pre.filters)a.filters=pre.filters;
     call('page.show',a).then(function(n){block(id,n.blocks[0],holder,st)}).catch(function(){block(id,b,holder,{})})}
    else block(id,b,holder,{})})}).catch(function(e){fail(right,e)})}
function block(id,b,holder,st,open){clear(holder);if(b.title)holder.appendChild(el('h3',{},[b.title+' '].concat(open&&b.of?[el('a',{class:'back',text:'in '+b.of,on:{click:open}})]:[])));
  if(b.text!==undefined){holder.appendChild(words(b.text));return}
  var q=null,inputs={};var again=function(offset){var f={};Object.keys(inputs).forEach(function(k){if(inputs[k].value.trim()!=='')f[k]=inputs[k].value.trim()});var next={q:q?q.value:'',filters:f};
   var args={id:id,block:b.block};if(next.q)args.q=next.q;if(Object.keys(f).length)args.filters=f;if(offset)args.offset=offset;
   call('page.show',args).then(function(p){var nb=p.blocks[0];nb.of=b.of;if(open&&b.title)nb.title=b.title;block(id,nb,holder,next,open)}).catch(function(e){fail(holder,e)})};
  if(b.search||b.filters){var row=[];
   if(b.search){q=el('input',{class:'grow',placeholder:'Words to find',value:st.q||''});q.addEventListener('keydown',function(e){if(e.key==='Enter')again(0)});row.push(q)}
   (b.filters||[]).forEach(function(f){var i=el('input',{placeholder:f,value:(st.filters||{})[f]||''});i.addEventListener('keydown',function(e){if(e.key==='Enter')again(0)});inputs[f]=i;row.push(i)});
   row.push(el('button',{class:'act primary',text:'Find',on:{click:function(){again(0)}}}));holder.appendChild(el('div',{class:'row'},row))}
  if(b.show==='chart')holder.appendChild(chartOf(b));else if(b.show==='numbers')holder.appendChild(numbersOf(b));
  else if(b.show==='text'){var rs=b.rows||[];if(!rs.length)holder.appendChild(el('p',{class:'muted',text:'Nothing here.'}));rs.forEach(function(r){var k=Object.keys(r)[0];holder.appendChild(words(show(r[k])))})}
  else holder.appendChild(table(b.rows||[],null,null,b.links));
  var foot=[];if(b.total!==undefined&&b.show!=='numbers'&&b.show!=='text')foot.push(el('span',{class:'muted',text:b.total+' in all '}));
  if(b.more){var off=Number(String(b.more).replace(/\D+/g,''))||0;foot.push(el('button',{class:'act',text:'More',on:{click:function(){again(off)}}}))}
  if(foot.length)holder.appendChild(el('div',{class:'row'},foot))}
function plain(rows){return (rows||[]).map(function(r){var o={};Object.keys(r).forEach(function(k){if(k!=='version'&&k!=='updated_at'&&k!=='updated_by')o[k]=r[k]});return o})}
var MADE=[];
function home(){VIEW='home';$('nav').hidden=true;$('who').className='who';var m=clear($('main'));m.className='home';
 var box=el('input',{placeholder:ME.conversation?'Ask a question and press Enter — or type to search':'Search',autocomplete:'off',spellcheck:'false'});
 var said2=el('div'),out=el('div');var hero=el('div',{class:'hero'},[el('h1',{text:'What would you like to know?'}),el('p',{text:ME.conversation?'Ask in your own words: the page that answers is opened, and when there is none it is answered from the data you may read.':'Search the data, or open a page.'})]);m.appendChild(hero);m.appendChild(el('div',{class:'ask'},[box]));m.appendChild(said2);m.appendChild(out);
 var pages=[],shown={},seq=0,timer=null;
 function tile(title,small,click){return el('div',{class:'tile',on:{click:click}},[el('b',{text:title}),el('small',{text:small||''})])}
 function back(){return el('a',{class:'back',text:'← Everything',on:{click:function(){box.value='';front()}}})}
 function openPage(id,pre){seq++;hero.hidden=true;clear(out);out.appendChild(back());var h=el('div');out.appendChild(h);pageInto(id,h,pre);window.scrollTo(0,0)}
 GO_PAGE=openPage;
 function front(){seq++;hero.hidden=false;trail(null);clear(out);
  if(pages.length){out.appendChild(el('h3',{text:'Pages'}));out.appendChild(el('div',{class:'tiles'},pages.map(function(p){return tile(p.title||p.id,p.means||'',function(){openPage(p.id)})})))}
  if(!pages.length)out.appendChild(el('p',{class:'muted',text:ME.writes.length?'No pages yet. The classes and their objects are under your account (top right); the way out makes pages from them.':'Nothing is open to you here yet.'}))}
 // Words typed: the pages named so, and what their searchable blocks find. (The classes themselves are under the account.)
 function find(q,keep){var my=keep?seq:++seq;hero.hidden=true;if(!keep)clear(out);var none=el('p',{class:'muted',text:'Looking…'});out.appendChild(none);var found=0;
  function got(node){if(my!==seq)return;found++;none.hidden=true;out.appendChild(node)}
  var words=q.toLowerCase();var named=pages.filter(function(p){return ((p.title||'')+' '+(p.means||'')+' '+p.id).toLowerCase().indexOf(words)>=0});
  if(named.length)got(el('div',{},[el('h3',{text:'Pages'}),el('div',{class:'tiles'},named.map(function(p){return tile(p.title||p.id,p.means||'',function(){openPage(p.id)})}))]));
  var waits=[];
  pages.slice(0,12).forEach(function(p){waits.push((shown[p.id]?Promise.resolve(shown[p.id]):call('page.show',{id:p.id}).then(function(r){shown[p.id]=r;return r})).then(function(r){
    return Promise.all((r.blocks||[]).filter(function(b){return b.search}).slice(0,3).map(function(b){return call('page.show',{id:p.id,block:b.block,q:q}).then(function(x){var bl=x.blocks[0];if(!(bl.rows||[]).length)return;
      got(el('div',{},[el('h3',{},[b.title+' ',el('a',{class:'back',text:'in '+(p.title||p.id),on:{click:function(){openPage(p.id)}}})]),table(bl.rows.slice(0,6))]))})}))}).catch(function(){}))});
  Promise.all(waits).then(function(){if(my===seq&&!found)none.textContent='Nothing found for these words.'})}
 // A question (POST /ask): a page that is kept and answers is opened — as it is, or narrowed; when none does, the answer
 // is given in words, and the way out may be asked for a page, which appears here when it has made it.
 function trail(now){clear(said2);if(!MADE.length)return;said2.appendChild(el('div',{class:'trail'},MADE.slice(-8).map(function(x){return el('a',{class:x===now?'on':null,text:x.q,title:x.q,on:{click:function(){showMade(x)}}})})))}
 function showMade(x){var my=++seq;hero.hidden=true;box.value=x.q;trail(x);clear(out);out.appendChild(back());var pg=el('div',{class:'made'});out.appendChild(pg);
  if(x.open){if(x.a)pg.appendChild(el('p',{class:'lead',text:x.a}));var h=el('div');pg.appendChild(h);pageInto(x.open.page,h,x.open)}
  else{pg.appendChild(words(x.a));
   if(x.wanted&&x.wanted.asked){var note=el('div',{class:'making'},[el('i'),el('span',{text:'A page for this is being made: '+x.wanted.wanted})]);pg.appendChild(note);watch(x,note,my)}}
  if((x.steps||[]).length)pg.appendChild(el('details',{},[el('summary',{class:'muted',text:'How this was found ('+x.steps.length+' read'+(x.steps.length>1?'s':'')+')'})].concat(x.steps.map(function(st){return el('pre',{class:st.ok?null:'err',text:st.script+(st.ok?'':'\n— '+st.problem)})}))))}
 // The page asked for is made in the way out's own time: the pages are looked at again now and then, and a new one is offered.
 function watch(x,note,my){var had={};pages.forEach(function(p){had[p.id]=1});var tries=0;
  function look(){if(my!==seq||x.page)return;if(++tries>40){clear(note);note.className='muted';note.textContent='The page is not there yet; it will be among the pages when it is made.';return}
   call('page.show',{}).then(function(r){var fresh=(r.pages||[]).filter(function(p){return !had[p.id]});pages=r.pages||pages;
    if(fresh.length&&my===seq){x.page=fresh[0];clear(note);note.className='tiles';fresh.forEach(function(p){note.appendChild(tile('New page · '+(p.title||p.id),p.means||'',function(){openPage(p.id)}))})}
    else setTimeout(look,15000)}).catch(function(){setTimeout(look,15000)})}
  if(x.page){clear(note);note.className='tiles';note.appendChild(tile('New page · '+(x.page.title||x.page.id),x.page.means||'',function(){openPage(x.page.id)}))}else setTimeout(look,15000)}
 function askIt(q){var my=++seq;hero.hidden=true;trail(null);clear(out);out.appendChild(back());var wait=el('div',{class:'making'},[el('i'),el('span',{text:'Looking for the page that answers this…'})]);out.appendChild(wait);
  ask('/ask',{question:q,history:MADE.slice(-6).map(function(x){return {q:x.q,a:x.a}})}).then(function(j){if(!j.ok){if(my===seq){clear(wait);wait.className='muted';wait.textContent=j.error||'No answer.';find(q,true)}return}
   var x={q:q,a:j.answer,open:j.open||null,wanted:j.page_wanted||null,steps:j.steps||[]};MADE.push(x);if(my===seq)showMade(x);else trail(null)})
  .catch(function(e){if(my===seq){clear(wait);fail(wait,e)}})}
 box.addEventListener('input',function(){clearTimeout(timer);var q=box.value.trim();timer=setTimeout(function(){if(q.length>1)find(q);else front()},300)});
 box.addEventListener('keydown',function(e){if(e.key!=='Enter')return;var q=box.value.trim();if(!q)return;clearTimeout(timer);var same=pages.filter(function(p){return (p.title||'').toLowerCase()===q.toLowerCase()||p.id===q.toLowerCase()});if(same.length===1){openPage(same[0].id);return}if(ME.conversation)askIt(q);else find(q)});
 call('page.show',{}).then(function(r){pages=r.pages||[]}).catch(function(){}).then(front);
 box.focus()}
function jobsTab(m){m.appendChild(el('h2',{text:'Jobs'}));
 m.appendChild(el('p',{class:'note',text:'A job is a stored script of a layer, started by a timer, by a message or by hand. Each run leaves a report.'}));
 var left=el('div'),right=el('div');m.appendChild(el('div',{class:'cols'},[left,right]));
 function draw(sel){clear(left);call('job.list',{limit:500,sort:'id'}).then(function(r){
  if(ME.writes.length)left.appendChild(el('div',{class:'row'},[el('button',{class:'act primary',text:'New job',on:{click:function(){oneJob(null)}}})]));
  var box=el('div',{class:'list'});(r.rows||[]).forEach(function(j){box.appendChild(el('a',{class:j.id===sel?'on':null,on:{click:function(){draw(j.id);oneJob(j)}}},[j.id+' ',el('small',{text:(j.status==='paused'?'paused':'')+(j.last_status?' · last: '+j.last_status:'')})]))});
  if(!(r.rows||[]).length)box.appendChild(el('div',{class:'h',text:'No jobs yet.'}));left.appendChild(box)}).catch(function(e){fail(left,e)})}
 function oneJob(j){clear(right);var isNew=!j;j=j||{id:'',title:'',script:'return 1',triggers:[],status:'active'};
  var id=el('input',{placeholder:'<layer>.<name>, for example data.restock',class:'grow',value:j.id,disabled:!isNew}),title=el('input',{class:'grow',placeholder:'What it does',value:j.title||''});
  var script=el('textarea',{rows:'12',spellcheck:'false'});script.value=j.script||'';var trig=el('input',{class:'grow',value:JSON.stringify(j.triggers||[])}),why=reasonBox(),out=el('div');
  right.appendChild(el('h3',{},[isNew?'New job':j.id,isNew?null:el('span',{class:'tag',text:j.status}),j.owner?el('span',{class:'tag',text:'by '+j.owner}):null]));
  right.appendChild(el('div',{class:'row'},[id,title]));right.appendChild(el('label',{text:'When it runs: [{"every": "1h"}], [{"on": "item.changed"}], or [] for by hand'}));right.appendChild(trig);
  right.appendChild(el('label',{text:'Script'}));right.appendChild(script);
  var acts=[why,el('button',{class:'act primary',text:isNew?'Create':'Save',on:{click:function(){clear(out);try{var w=needReason(why),t=JSON.parse(trig.value||'[]');var jid=id.value.trim();
     var data={title:title.value,script:script.value,triggers:t};if(isNew)data.layer=jid.split('.')[0];
     out.appendChild(said('job.'+(isNew?'create':'update')+'({id: "'+jid+'", data: {title, script, triggers}, reason})'));
     call('job.'+(isNew?'create':'update'),{id:jid,data:data,reason:w}).then(function(r){out.appendChild(el('pre',{text:pretty(r)}));draw(jid)}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}})];
  if(!isNew){acts.push(el('button',{class:'act',text:'Run now',on:{click:function(){clear(out);out.appendChild(said('job.run({id: "'+j.id+'"})'));call('job.run',{id:j.id}).then(function(r){out.appendChild(el('pre',{class:r&&r.ok===false?'err':null,text:pretty(r)}));runs()}).catch(function(e){fail(out,e)})}}}));
   acts.push(el('button',{class:'act',text:j.status==='paused'?'Resume':'Pause',on:{click:function(){clear(out);try{var w=needReason(why),s=j.status==='paused'?'active':'paused';out.appendChild(said('job.update({id, data: {status: "'+s+'"}, reason})'));call('job.update',{id:j.id,data:{status:s},reason:w}).then(function(){j.status=s;draw(j.id);oneJob(j)}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}}));
   acts.push(el('button',{class:'act danger',text:'Delete',on:{click:function(){clear(out);try{var w=needReason(why);out.appendChild(said('job.delete({id, reason})'));call('job.delete',{id:j.id,reason:w}).then(function(){draw(null);clear(right)}).catch(function(e){fail(out,e)})}catch(e){fail(out,e)}}}}))}
  right.appendChild(el('div',{class:'row'},acts));right.appendChild(out);
  var rb=el('div');right.appendChild(rb);
  function runs(){if(isNew)return;clear(rb);rb.appendChild(el('h3',{text:'Recent runs'}));call('task.list',{where:{pool:j.id},sort:'-created_at',limit:15}).then(function(r){
   rb.appendChild(table((r.rows||[]).map(function(t){var res=t.result||{};return {started:t.started_at||t.created_at,how:t.kind,status:t.status,by:t.requested_by,calls:res.calls,ms:res.ms,result:res.ok===false?(res.error&&res.error.message||res.stopped&&res.stopped.reason):res.returned}}),['started','how','status','by','calls','ms','result']))}).catch(function(e){fail(rb,e)})}
  runs()}
 draw(null);right.appendChild(el('p',{class:'note',text:'Pick a job to see its script and its runs, or make a new one.'}))}

// ── activity ──
function activityTab(m){m.appendChild(el('h2',{text:'Activity'}));
 m.appendChild(el('p',{class:'note',text:'What is waiting, what happened and what went wrong: the queues, how each feed and job last ran, the messages sent, and every change with who made it and why.'}));
 var views=[['Queues: waiting and running','task.list',{where:{status:{in:['queued','running']}},sort:'-created_at',limit:100},['created_at','status','pool','kind','target','requested_by']],
  ['Work finished lately','task.list',{where:{status:{in:['done','failed','returned','cancelled']}},sort:'-created_at',limit:100},['finished_at','status','pool','kind','target','requested_by','id']],
  ['What went wrong lately','task.list',{where:{status:'failed'},sort:'-created_at',limit:100},['finished_at','pool','kind','target','requested_by','result']],
  ['Feeds: how each last ran','feed.state',{},['feed','at','ok','failures','result']],
  ['Jobs: how each last ran','job.list',{sort:'-last_run_at',limit:500},['id','status','triggers','last_run_at','last_status']],
  ['Messages','message.list',{sort:'-id',limit:100},['at','topic','about','from','body']],
  ['Changes','change.list',{sort:'-n',limit:100},['at','kind','object_id','version','action','by','reason']]];
 function UNDO(v){return v===views[1]&&ME.writes.length>0}
 var sel=el('select',{},views.map(function(v,i){return el('option',{value:String(i),text:v[0]})})),out=el('div'),why=reasonBox();
 function load(){clear(out);var v=views[Number(sel.value)];out.appendChild(said(v[1]+'('+JSON.stringify(v[2])+')'));
  call(v[1],v[2]).then(function(r){out.appendChild(table(r.rows||[],v[3],UNDO(v)?function(row){try{var w=needReason(why);var b=el('div');out.insertBefore(b,out.firstChild);b.appendChild(said('task.undo({id: "'+row.id+'", reason})'));call('task.undo',{id:row.id,reason:w}).then(function(x){b.appendChild(el('pre',{text:pretty(x)}))}).catch(function(e){fail(b,e)})}catch(e){fail(out,e)}}:null));
   if(UNDO(v))out.appendChild(el('div',{class:'muted',text:'Click a piece of work to undo everything it changed (give a reason first).'}))}).catch(function(e){fail(out,e)})}
 sel.addEventListener('change',load);m.appendChild(el('div',{class:'row'},[sel,el('button',{class:'act',text:'Refresh',on:{click:load}}),why]));m.appendChild(out);load()}

// ── users ──
// ── agents and the models they think with ──
function agentsTab(m){m.appendChild(el('h2',{text:'Agents and models'}));
 m.appendChild(el('p',{class:'note',text:'Each layer has an agent that takes the requests sent to it and answers by writing scripts in the platform\'s language, run under its own name. An agent works only when a model serves "think" and the platform was started with agents on; without them the requests wait. A model\'s key is never kept here: only the name of the key, whose value is set where the platform is started.'}));
 var models=el('div'),use=el('div'),work=el('div'),out=el('div');
 function loadModels(){clear(models);call('resource.list',{where:{kind:'model'},limit:100,sort:'id'}).then(function(r){
   models.appendChild(table((r.rows||[]).map(function(x){return {id:x.id,status:x.status,where:x.where,model:(x.settings||{}).model||'',serves:(x.serves||[]).join(', '),key:x.key_name||'',limit:show(x.limit)}}),['id','status','model','serves','where','key','limit'],function(x){
     var on=x.status==='on'?'off':'on';clear(out);out.appendChild(said('resource.update({id: "'+x.id+'", data: {status: "'+on+'"}, reason})'));call('resource.update',{id:x.id,data:{status:on},reason:'turned '+on+' in the console'}).then(loadModels).catch(function(e){fail(out,e)})}));
   models.appendChild(el('div',{class:'muted',text:'Click a model to turn it on or off.'}))}).catch(function(e){fail(models,e)});
  clear(use);call('model.usage',{}).then(function(r){if((r.rows||[]).length){use.appendChild(el('h3',{text:'Use'}));use.appendChild(table(r.rows,['day','resource','purpose','by','calls','tokens_in','tokens_out']))}}).catch(function(){})}
 var mid=el('input',{placeholder:'id (thinker)'}),mwhere=el('input',{class:'grow',placeholder:'address (https://api.openai.com/v1)'}),mmodel=el('input',{placeholder:'model name'}),mkey=el('input',{placeholder:'name of its key (OPENAI_API_KEY)'}),mcap=el('input',{placeholder:'calls a day',size:8}),
  mserves=el('select',{},['think','extract','see','embed'].map(function(p){return el('option',{value:p,text:'serves '+p})}));
 m.appendChild(el('h3',{text:'Models'}));m.appendChild(models);
 m.appendChild(el('div',{class:'row'},[mid,mmodel,mwhere,mkey,mserves,mcap,el('button',{class:'act primary',text:'Add model',on:{click:function(){clear(out);
   var d={kind:'model',status:'on',where:mwhere.value.trim(),key_name:mkey.value.trim(),settings:{model:mmodel.value.trim()},serves:[mserves.value]};var cap=Number(mcap.value);if(cap>0)d.limit={calls_per_day:cap};
   out.appendChild(said('resource.create({id: "'+mid.value.trim()+'", data: …, reason})'));call('resource.create',{id:mid.value.trim(),data:d,reason:'model added in the console'}).then(function(){mid.value='';loadModels()}).catch(function(e){fail(out,e)})}}})]));
 m.appendChild(use);
 // a request to a layer's agent
 var to=el('select',{},['data','io_in','refine','io_out','audit','work'].map(function(l){return el('option',{value:l,text:'to '+l})})),what=el('textarea',{rows:3,placeholder:'What you want done, in plain words. The agent of that layer takes it up.'});
 m.appendChild(el('h3',{text:'Ask an agent'}));m.appendChild(what);
 m.appendChild(el('div',{class:'row'},[to,el('button',{class:'act primary',text:'Send',on:{click:function(){clear(out);var w=what.value.trim();if(w.length<5){what.focus();return}
   out.appendChild(said('message.send({to: "'+to.value+'", topic: "request", body: {what: …}})'));call('message.send',{to:to.value,topic:'request',body:{what:w}}).then(function(){what.value='';loadWork()}).catch(function(e){fail(out,e)})}}}),
   el('button',{class:'act',text:'Refresh',on:{click:function(){loadWork();loadModels()}}})]));m.appendChild(out);
 function loadWork(){clear(work);call('task.list',{limit:40,sort:'-created_at',fields:['pool','kind','status','payload','result','created_at']}).then(function(r){
   var rows=(r.rows||[]).filter(function(t){return String(t.pool).indexOf('.')<0});
   work.appendChild(table(rows.map(function(t){var p=t.payload||{},b=p.body||p,res=t.result||{};return {at:String(t.created_at||'').slice(0,19).replace('T',' '),agent:t.pool,status:t.status,asked:show(b.what||b.topic||t.kind),answer:show(res.summary||''),turns:res.turns==null?'':res.turns}}),['at','agent','status','asked','answer','turns'],function(row){clear(out);out.appendChild(el('pre',{text:row.asked+'\n\n'+row.answer}))}))}).catch(function(e){fail(work,e)})}
 m.appendChild(el('h3',{text:'Work'}));m.appendChild(work);loadModels();loadWork()}
function usersTab(m){m.appendChild(el('h2',{text:'Users'}));
 m.appendChild(el('p',{class:'note',text:'Who may use the platform. admin: every layer. A layer\'s name: works in that layer. member: comes in from outside and gets what it may read. A key is shown once, when it is made.'}));
 var out=el('div'),lst=el('div');var id=el('input',{placeholder:'id'}),name=el('input',{class:'grow',placeholder:'name'}),role=el('select',{},['member','admin','io_in','data','refine','io_out','audit'].map(function(r){return el('option',{value:r,text:r})}));
 function load(){clear(lst);call('user.list',{limit:500,sort:'id'}).then(function(r){lst.appendChild(table((r.rows||[]).map(function(u){return {id:u.id,name:u.name,role:u.role,status:u.status||'active',updated_at:u.updated_at}}),['id','name','role','status','updated_at'],function(u){one(u)}))}).catch(function(e){fail(lst,e)})}
 function one(u){clear(out);var card=el('div',{class:'card'});out.appendChild(card);var o2=el('div');card.appendChild(el('h3',{text:u.id+' · '+u.role}));
  var note=el('input',{placeholder:'what the key is for'}),ends=el('input',{placeholder:'lasts: 30d, 12h or a date (empty: until taken back)'}),ro=el('input',{type:'checkbox',title:'A key that reads what the user reads and changes nothing'}),kl=el('div');
  function keys(){clear(kl);call('user.keys',{id:u.id}).then(function(r){kl.appendChild(table((r.rows||[]).map(function(k){return {key:k.key,for:k.note,status:k.status+(k.read_only?' · only reads':''),made:k.made_at,last_used:k.last_used_at,ends:k.expires_at}}),['key','for','status','made','last_used','ends'],function(k){if(k.status.indexOf('in use')!==0)return;clear(o2);o2.appendChild(said('user.revoke_key({id: "'+u.id+'", key: "'+k.key+'"})'));o2.appendChild(el('button',{class:'act danger',text:'Take back '+k.key,on:{click:function(){call('user.revoke_key',{id:u.id,key:k.key}).then(function(){clear(o2);keys()}).catch(function(e){fail(o2,e)})}}}))}))}).catch(function(e){fail(kl,e)})}
  card.appendChild(el('div',{class:'row'},[
   note,ends,ro,el('span',{class:'note',text:'only reads'}),el('button',{class:'act primary',text:'New key',on:{click:function(){clear(o2);var args={id:u.id};if(note.value.trim())args.note=note.value.trim();if(ends.value.trim())args.expires=ends.value.trim();if(ro.checked)args.read_only=true;o2.appendChild(said('user.issue_key('+JSON.stringify(args)+')'));call('user.issue_key',args).then(function(r){o2.appendChild(el('div',{text:'The key, shown this once — copy it now:'}));o2.appendChild(el('pre',{text:r.key}));keys()}).catch(function(e){fail(o2,e)})}}}),
   el('button',{class:'act',text:'Take back all keys',on:{click:function(){clear(o2);o2.appendChild(said('user.revoke_keys({id: "'+u.id+'"})'));call('user.revoke_keys',{id:u.id}).then(function(r){o2.appendChild(el('pre',{text:pretty(r)}));keys()}).catch(function(e){fail(o2,e)})}}}),
   el('button',{class:'act danger',text:u.status==='suspended'?'Reinstate':'Suspend',on:{click:function(){clear(o2);var s=u.status==='suspended'?'active':'suspended';o2.appendChild(said('user.update({id, data: {status: "'+s+'"}, reason})'));call('user.update',{id:u.id,data:{status:s},reason:s==='active'?'reinstated':'suspended'}).then(function(){load();clear(out)}).catch(function(e){fail(o2,e)})}}})]));card.appendChild(o2);card.appendChild(el('p',{class:'note',text:'Its keys, by name (the key itself is shown only when made). Choose one in use to take it back.'}));card.appendChild(kl);keys()}
 m.appendChild(el('div',{class:'row'},[id,name,role,el('button',{class:'act primary',text:'Add user',on:{click:function(){clear(out);var a={id:id.value.trim(),data:{name:name.value.trim(),role:role.value,status:'active'},reason:'user added'};out.appendChild(said('user.create('+JSON.stringify(a)+')'));
  call('user.create',a).then(function(){id.value='';name.value='';load()}).catch(function(e){fail(out,e)})}}})]));m.appendChild(lst);m.appendChild(out);load()}
start();
})();
</script></body></html>`;
