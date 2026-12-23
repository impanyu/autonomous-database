// One page of the web, read for someone who gave its address: what it says (its words, without the menus round them),
// what it is called, who published it and when where the page says so, and the pages it points to. Fetched as the
// platform fetches anything from outside: only a public address, as the site's robots.txt allows, under the
// platform's own name, never signed in as anyone. Nothing is stored by reading; the caller keeps what it wants.
import type {Db,Row} from './db';
const meta=(html:string,names:string[]):string=>{
 for(const n of names){const q=n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const m=new RegExp('<meta\\b[^>]*\\b(?:name|property|itemprop)\\s*=\\s*["\']'+q+'["\'][^>]*>','i').exec(html);const c=m&&/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[0]);
  const v=c?(c[1]??c[2]??'').trim():'';if(v)return v;}
 return '';};
// The part of a page that is the piece itself: its <article> or <main> when it has one; menus, headers and forms left out.
function piece(html:string):string{
 let s=html.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|noscript|template|svg|nav|aside|form|footer|iframe|button|select)\b[\s\S]*?<\/\1>/gi,' ');
 for(const tag of ['article','main']){const a=new RegExp('<'+tag+'\\b[^>]*>','i').exec(s);if(!a)continue;const end=s.toLowerCase().lastIndexOf('</'+tag);
  if(end>a.index){const inner=s.slice(a.index,end);if(inner.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').length>600){s=inner;break;}}}
 return s.replace(/<header\b[\s\S]*?<\/header>/gi,m=>/<h1\b/i.test(m)?m:' ');}
const THIN=200;      // fewer letters than this is a page that has not been drawn yet
const bare=(html:string):number=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().length;
export async function readWeb(_db:Db,a:{url?:unknown;most?:unknown}):Promise<Row>{
 const given=String(a.url??'').trim();if(!given||given.length>2000)throw new Error('url is the address of the page to read: "https://…".');
 let u:URL;try{u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(given)?given:'https://'+given);}catch{throw new Error('"'+given.slice(0,80)+'" is not an address. Give it whole: "https://example.org/a-page".');}
 if(u.protocol!=='http:'&&u.protocol!=='https:')throw new Error('Only a page of the web is read (http or https), not '+u.protocol.replace(':','')+'.');
 if(u.username||u.password)throw new Error('An address with a name and password in it is not read.');
 const most=a.most===undefined||a.most===null?20000:Number(a.most);if(!Number.isFinite(most)||most<200||most>60000)throw new Error('most is how many letters of the text to give, from 200 to 60000 (20000 when left out).');
 const {fetchFrom}=await import('./sources'),readers=await import('./readers'),h=await import('./html');
 let got=await fetchFrom({url:u.toString(),headers:{accept:'text/html, application/xhtml+xml, application/pdf;q=0.9, text/plain;q=0.8, */*;q=0.5'},maxBytes:12*1024*1024,timeoutMs:30_000,retries:1,freshS:300});
 if(got.status>=400)throw new Error('The site answered '+got.status+' for that address.');
 // A page that says next to nothing until its scripts have run is opened once more in the browser an administrator
 // set up, when there is one: the same door and the same rules (sources.ts, fetchFrom), held for every request it makes.
 let opened=false;
 if(readers.kindOf(got.bytes,new URL(got.url||u.toString()).pathname,got.type)==='html'&&bare(piece(new TextDecoder('utf-8',{fatal:false}).decode(got.bytes)))<THIN){
  const {list}=await import('./objects');
  const all=((await list(_db,{writes:['work'],sees:['io_in','data','refine','io_out','audit','work'],by:'platform'} as never,{class:'resource',where:{kind:'browser'},limit:20} as never)) as {rows:Row[]}).rows;
  const browser=all.find(b=>String(b.status||'on')==='on');
  if(browser){try{const again=await fetchFrom({url:u.toString(),maxBytes:12*1024*1024,timeoutMs:45_000,freshS:0,render:browser as never});if(again.status<400&&bare(piece(new TextDecoder('utf-8',{fatal:false}).decode(again.bytes)))>=THIN){got=again;opened=true;}}catch{/* the plain answer stands */}}}
 const at=new URL(got.url||u.toString()),kind=readers.kindOf(got.bytes,at.pathname,got.type);
 const out:Row={url:at.toString(),site:at.hostname.replace(/^www\./,''),kind,fetched_at:got.fetched_at,...(opened?{opened_in:'browser'}:{})};
 let text='',links:Row[]=[];
 if(kind==='html'){const src=new TextDecoder('utf-8',{fatal:false}).decode(got.bytes);
  out.title=(meta(src,['og:title','twitter:title'])||h.htmlTitle(src)).slice(0,300);
  const d=meta(src,['description','og:description','twitter:description']);if(d)out.description=h.decodeHtml(d).slice(0,600);
  const who=meta(src,['author','article:author','parsely-author','citation_author']);if(who&&!/^https?:/i.test(who))out.author=h.decodeHtml(who).slice(0,160);
  const when=meta(src,['article:published_time','datePublished','date','citation_publication_date','parsely-pub-date','og:updated_time'])||(/<time\b[^>]*\bdatetime\s*=\s*["']([^"']+)["']/i.exec(src)?.[1]||'');
  const day=/^\d{4}-\d\d-\d\d/.exec(when.trim().replace(/\//g,'-'))?.[0];if(day&&!Number.isNaN(Date.parse(day)))out.published=day;
  const pic=meta(src,['og:image','twitter:image']);if(pic){try{const p=new URL(h.decodeHtml(pic),at);if(p.protocol==='https:'||p.protocol==='http:')out.image=p.toString();}catch{/* no picture */}}
  const name=meta(src,['og:site_name','application-name']);if(name)out.publisher=h.decodeHtml(name).slice(0,120);
  const lang=/<html\b[^>]*\blang\s*=\s*["']([a-zA-Z-]{2,12})["']/i.exec(src)?.[1];if(lang)out.language=lang.toLowerCase();
  if(typeof out.title==='string')out.title=h.decodeHtml(out.title);
  const body=piece(src);
  text=((await readers.read(new TextEncoder().encode(body),'page.html',{read:'text',format:'html'})).rows as Row[]).map(r=>String(r.text||'')).filter(Boolean).join('\n');
  const seen=new Set<string>();
  // the pages it points to from its own sentences and lists (not from its menus); "same site" is the same owner's addresses
  const base=(host:string)=>host.replace(/^www\./,'').split('.').slice(-2).join('.');
  const said=(body.match(/<(p|li|blockquote|dd|cite|figcaption)\b[\s\S]*?<\/\1>/gi)||[]).join('\n');
  const first=(text.split('\n').find(x=>x.length>=80&&/[.!?。！？]/.test(x))||'').trim();if(first)out.opening=first.length>400?first.slice(0,400).replace(/\s+\S*$/,'')+'…':first;
  for(const l of (await readers.read(new TextEncoder().encode(said),'page.html',{read:'links',format:'html',url:at.toString()})).rows as Row[]){
   let to:URL;try{to=new URL(String(l.href));}catch{continue;}if(to.protocol!=='http:'&&to.protocol!=='https:')continue;to.hash='';
   const key=to.toString(),words=String(l.text||'').trim();if(seen.has(key)||key===at.toString().replace(/#.*$/,'')||words.length<3)continue;seen.add(key);
   links.push({text:words.slice(0,160),url:key,...(base(to.hostname)===base(at.hostname)?{same_site:true}:{})});if(links.length>=60)break;}
 }else if(kind==='pdf'||kind==='docx'||kind==='text'){
  const t=await readers.read(got.bytes,at.pathname.split('/').pop()||'page',{read:'text'},got.type).catch(()=>readers.read(got.bytes,at.pathname.split('/').pop()||'page',{},got.type));
  text=(t.rows as Row[]).map(r=>String(r.text??Object.values(r).filter(v=>typeof v==='string').join(' '))).filter(Boolean).join('\n');
  out.title=decodeURIComponent(at.pathname.split('/').pop()||at.hostname).slice(0,300);
 }else throw new Error('That address gives '+kind+', not a page to read. A file of data is brought in as a file or a source.');
 text=text.replace(/\n{3,}/g,'\n\n').trim();if(!text)throw new Error('Nothing to read was found at that address (the page may be drawn by a program in the browser, or ask for a sign-in).');
 out.letters=text.length;out.words=(text.match(/\S+/g)||[]).length;out.text=text.slice(0,most);if(text.length>most)out.cut=true;out.links=links;
 return out;
}
