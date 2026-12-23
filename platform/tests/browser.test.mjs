import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {spawn} from 'node:child_process';import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {scratch} from './_emit.mjs';
// A browser as a resource (browser.ts), and more than one way to the same rows (sources.ts: render, otherwise).
// Run against a real Chromium when this machine has one (CHROME names it); without one, the part that needs it is skipped.
process.env.PLATFORM_LOCAL_SOURCES='on';
const {at}=scratch('browser-test');
const {openDb}=await at('open'),o=await at('objects'),layers=await at('layers');
const db=await openDb({memory:true});
const boss=layers.callerFor('work','user:admin'),ina=layers.callerFor('io_in','user:ina');
const call=(c,tool,args)=>o.callTool(db,c,tool,args);
const seen=[];let apiDown=true;
const server=createServer((req,res)=>{const u=new URL(req.url,'http://x');seen.push({path:u.pathname,agent:req.headers['user-agent']});
 const send=(code,type,body)=>{res.writeHead(code,{'content-type':type});res.end(body);};
 if(u.pathname==='/robots.txt')return send(200,'text/plain','User-agent: *\nDisallow: /private/\n');
 if(u.pathname==='/v1/items')return apiDown?send(503,'text/plain','down'):send(200,'application/json',JSON.stringify([{name:'Bolt',price:'2.50'}]));
 if(u.pathname==='/data.json')return send(200,'application/json',JSON.stringify([{name:'Bolt',price:2.5},{name:'Nut',price:0.4},{name:'Washer',price:0.1}]));
 // a page that shows nothing until its script has run; it also asks for a picture and for an address on a private network
 if(u.pathname==='/shop')return send(200,'text/html','<html><body><h1>Shop</h1><img src="/logo.png"><div id="t">Loading…</div><script>fetch("http://192.168.77.1/inside").catch(()=>{});fetch("/data.json").then(r=>r.json()).then(rows=>{document.getElementById("t").innerHTML="<table><tr><th>name</th><th>price</th></tr>"+rows.map(r=>"<tr><td>"+r.name+"</td><td>"+r.price+"</td></tr>").join("")+"</table>";});</script></body></html>');
 if(u.pathname==='/story')return send(200,'text/html','<html><head><title>The story</title></head><body><main id="m">Loading…</main><script>document.getElementById("m").innerHTML="<h1>The story</h1><p>"+"The river rose in the night and by morning the lower road was under water. ".repeat(6)+"</p>"</script></body></html>');
 if(u.pathname==='/plain')return send(200,'text/html','<html><head><title>Plain</title></head><body><main><p>'+'Nothing here needs a script to be read, and so no browser is asked. '.repeat(6)+'</p></main></body></html>');
 if(u.pathname==='/private/page')return send(200,'text/html','<html><body><table><tr><th>a</th></tr><tr><td>1</td></tr></table></body></html>');
 if(u.pathname==='/logo.png')return send(200,'image/png','x');
 send(404,'text/plain','no');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const chromePath=[process.env.CHROME,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome'].find(p=>p&&existsSync(p));
let chrome,dir,debugAt='';
if(chromePath){dir=mkdtempSync(join(tmpdir(),'adb-browser-'));chrome=spawn(chromePath,['--headless=new','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','--disable-gpu','about:blank'],{stdio:'ignore'});
 for(let i=0;i<100&&!debugAt;i++){await new Promise(r=>setTimeout(r,100));try{debugAt='http://127.0.0.1:'+readFileSync(join(dir,'DevToolsActivePort'),'utf8').split('\n')[0].trim();}catch{/* not up yet */}}}
test.after(async()=>{server.close();await db.close();if(chrome){chrome.kill();await new Promise(r=>setTimeout(r,300));try{rmSync(dir,{recursive:true,force:true});}catch{/* still held */}}});
const OPS={items:{path:'/v1/items',means:'What is sold',otherwise:['page']},page:{path:'/shop',format:'html',read:'table',render:true,means:'The same, read off the shop page'},hidden:{path:'/private/page',format:'html',read:'table',render:true}};

test('what may be said of a browser, of a rendered page, and of other ways to the same rows',async()=>{
 const bad=(data,re)=>assert.rejects(()=>call(boss,'resource.create',{id:'b0',data:{kind:'browser',status:'on',...data},reason:'a browser'}),re);
 await bad({where:'nowhere'},/address its remote debugging listens at/);await bad({where:'http://chrome.example.org:9222'},/https \(http only on this machine\)/);await bad({where:'https://u:p@chrome.example.org'},/must not carry a name and password/);
 await bad({where:'http://127.0.0.1:9222',settings:{settle_ms:999999}},/settle_ms is a number of milliseconds/);
 const src=(ops,re)=>assert.rejects(()=>call(ina,'source.create',{id:'bad',data:{base,licence:'ours',operations:ops},reason:'a source'}),re);
 await src({a:{path:'/a',render:'yes'}},/render is true when the page shows nothing until its scripts have run/);await assert.rejects(()=>call(boss,'source.create',{id:'bad',data:{base,licence:'ours',operations:{a:{path:'/a',render:true,post:{}}}},reason:'a source'}),/asked for, not posted to/);
 await src({a:{path:'/a',otherwise:['b']}},/otherwise names up to 4 other operations of this source/);await src({a:{path:'/a',otherwise:['a']}},/otherwise names/);
 await call(ina,'source.create',{id:'shop',data:{base,licence:'ours',status:'on',pace_ms:0,fresh_s:0,operations:OPS},reason:'a shop'});
 // with no browser set up, the page says what it needs; the other way then fails too, and both are named
 await assert.rejects(()=>call(ina,'source.ask',{id:'shop',operation:'page'}),/needs a browser to show, and none is set up/);
 await assert.rejects(()=>call(ina,'source.ask',{id:'shop',operation:'items'}),/No way to "items" of "shop" worked: items — .*503.*; page — .*none is set up/);
 // the first way working, nothing else is tried and nothing is said of ways
 apiDown=false;const r=await call(ina,'source.ask',{id:'shop',operation:'items'});assert.equal(r.total,1);assert.equal(r.way,undefined);apiDown=true;
});

test('a page that shows nothing until its scripts have run is opened in the browser, under the same rules',{skip:!debugAt&&'no Chromium on this machine'},async()=>{
 await call(boss,'resource.create',{id:'chromium',data:{kind:'browser',status:'on',where:debugAt,settings:{settle_ms:400}},reason:'for pages that need scripts'});
 seen.length=0;const r=await call(ina,'source.ask',{id:'shop',operation:'page'});
 assert.deepEqual(r.rows.map(x=>x.name),['Bolt','Nut','Washer']);assert.equal(Number(r.rows[1].price),0.4);
 // it went under the platform's own name, the picture was not fetched
 const agents=[...new Set(seen.filter(s=>s.path!=='/robots.txt').map(s=>s.agent))];assert.equal(agents.length,1);assert.match(agents[0],/^autonomous-data-platform\/.*obeys robots\.txt.*HeadlessChrome$/);
 assert.ok(seen.some(s=>s.path==='/data.json'));assert.ok(!seen.some(s=>s.path==='/logo.png'));
 // what robots.txt closes stays closed, opened in a browser or not
 seen.length=0;await assert.rejects(()=>call(ina,'source.ask',{id:'shop',operation:'hidden'}),/robots\.txt does not allow fetching \/private\/page/);assert.ok(!seen.some(s=>s.path==='/private/page'));
 // the official way failing, the page is the other way: the answer says which way gave it and what was tried
 const w=await call(ina,'source.ask',{id:'shop',operation:'items'});assert.equal(w.way,'page');assert.equal(w.total,3);assert.equal(w.tried[0].operation,'items');assert.match(w.tried[0].problem,/503/);
 // one page read (web.read): next to nothing in the plain answer, so it is opened in the browser; a page that reads plainly is not
 const story=await call(boss,'web.read',{url:base+'/story'});assert.equal(story.opened_in,'browser');assert.match(story.text,/the lower road was under water/);assert.equal(story.title,'The story');
 const plain=await call(boss,'web.read',{url:base+'/plain'});assert.equal(plain.opened_in,undefined);assert.match(plain.text,/no browser is asked/);
 // a browser turned off is no browser
 await call(boss,'resource.update',{id:'chromium',data:{status:'off'},reason:'not now'});await assert.rejects(()=>call(ina,'source.ask',{id:'shop',operation:'page'}),/none is set up/);
});
