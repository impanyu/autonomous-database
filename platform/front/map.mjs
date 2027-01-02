// The map components, drawn with MapLibre GL (BSD-3-Clause). Loaded by the console only when a page has a map.
// With no tile address set, the map shows the outlines of the countries (Natural Earth, public domain) and fetches nothing
// from elsewhere; an administrator may name a tile address (PLATFORM_MAP_TILES), which then lies under the data.
import * as ml from 'maplibre-gl';
import css from 'maplibre-gl/dist/maplibre-gl.css';
import land110 from 'world-atlas/countries-110m.json';
import {feature} from 'topojson-client';
const LAND=feature(land110,land110.objects.countries);
// An outline that crosses the 180th meridian (Russia, Fiji, the Aleutians) would be drawn as a band across the whole
// map: it is laid out unbroken past 180°, and once more a turn to the west, so each edge of the map shows its part.
function mend(g){if(!g||(g.type!=='Polygon'&&g.type!=='MultiPolygon'))return g;const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates,out=[];let changed=false;
 for(const poly of polys){const ring=poly[0];let jumps=0;for(let i=1;i<ring.length;i++)if(Math.abs(ring[i][0]-ring[i-1][0])>180)jumps++;
  if(jumps<2){out.push(poly);continue;}changed=true;const east=poly.map(r=>r.map(([x,y])=>[x<0?x+360:x,y]));out.push(east,east.map(r=>r.map(([x,y])=>[x-360,y])));}
 return changed?{type:'MultiPolygon',coordinates:out}:g;}
for(const f of LAND.features)f.geometry=mend(f.geometry);
import CODES from 'i18n-iso-countries/codes.json';
import EN from 'i18n-iso-countries/langs/en.json';
import ZH from 'i18n-iso-countries/langs/zh.json';
let ready=false;
function setUp(){if(ready)return;ready=true;const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);ml.setWorkerUrl('/lib/map-worker.js');}
const tone=(n,fallback)=>{const v=getComputedStyle(document.documentElement).getPropertyValue(n).trim();return /^#[0-9a-f]{3,8}$/i.test(v)?v:fallback;};
const num=v=>{const n=typeof v==='number'?v:Number(v);return isFinite(n)?n:null;};
function pointOf(r,w){
 if(w.place){let p=r[w.place];if(typeof p==='string'){try{p=JSON.parse(p);}catch{return null;}}if(!p||typeof p!=='object')return null;
  const lat=num(p.lat??p.latitude),lon=num(p.lon??p.lng??p.longitude);return lat===null||lon===null?null:[lon,lat];}
 const lat=num(r[w.lat]),lon=num(r[w.lon]);return lat===null||lon===null||r[w.lat]===null||r[w.lon]===null?null:[lon,lat];
}
function shapeOf(v){if(typeof v==='string'){try{v=JSON.parse(v);}catch{return null;}}if(!v||typeof v!=='object')return null;
 if(v.type==='Feature')return v.geometry||null;if(v.type==='FeatureCollection')return {type:'GeometryCollection',geometries:(v.features||[]).map(f=>f.geometry).filter(Boolean)};
 return typeof v.type==='string'&&(v.coordinates||v.geometries)?v:null;}
function walk(g,fn){if(!g)return;if(g.type==='GeometryCollection'){(g.geometries||[]).forEach(x=>walk(x,fn));return;}
 const go=c=>{if(typeof c[0]==='number')fn(c);else c.forEach(go);};if(Array.isArray(g.coordinates))go(g.coordinates);}
function base(opts){const bg=tone('--soft','#eef1f5'),ln=tone('--line','#d5dae3'),paper=tone('--bg','#ffffff');
 const style={version:8,sources:{land:{type:'geojson',data:LAND}},layers:[{id:'sea',type:'background',paint:{'background-color':paper}},{id:'land',type:'fill',source:'land',paint:{'fill-color':bg}},{id:'coast',type:'line',source:'land',paint:{'line-color':ln,'line-width':1}}]};
 if(opts.tiles){style.sources.tiles={type:'raster',tiles:[opts.tiles],tileSize:256,attribution:opts.credit||''};style.layers=[{id:'tiles',type:'raster',source:'tiles'}];}
 return style;}
function open(holder,opts){setUp();const box=document.createElement('div');box.className='mapbox';holder.appendChild(box);
 const map=new ml.Map({container:box,style:base(opts),center:[0,20],zoom:1,attributionControl:opts.tiles?{compact:true}:false,dragRotate:false,pitchWithRotate:false,renderWorldCopies:false,maxZoom:18});
 map.addControl(new ml.NavigationControl({showCompass:false}),'top-right');map.scrollZoom.disable();box.addEventListener('click',()=>map.scrollZoom.enable());box.addEventListener('mouseleave',()=>map.scrollZoom.disable());
 return map;}
function fit(map,pts){if(!pts.length)return;let w=180,s=90,e=-180,n=-90;for(const [x,y] of pts){if(x<w)w=x;if(x>e)e=x;if(y<s)s=y;if(y>n)n=y;}
 if(w===e&&s===n){map.jumpTo({center:[w,s],zoom:9});return;}map.fitBounds([[w,Math.max(-85,s)],[e,Math.min(85,n)]],{padding:40,duration:0,maxZoom:12});}
function tipFor(map,layer,h,linkField,b,rows){const pop=new ml.Popup({closeButton:false,closeOnClick:false,offset:10});
 map.on('mousemove',layer,ev=>{const f=ev.features&&ev.features[0];if(!f)return;map.getCanvas().style.cursor=f.properties.go?'pointer':'default';const d=document.createElement('div');d.className='maptip';
  const b=document.createElement('b');b.textContent=f.properties.title||'';d.appendChild(b);if(f.properties.note){const s=document.createElement('div');s.textContent=f.properties.note;d.appendChild(s);}
  pop.setLngLat(ev.lngLat).setDOMContent(d).addTo(map);});
 map.on('mouseleave',layer,()=>{map.getCanvas().style.cursor='';pop.remove();});
 map.on('click',layer,ev=>{const f=ev.features&&ev.features[0];if(!f)return;if(b&&rows&&f.properties.i!==undefined&&h.rowGo){const go=h.rowGo(b,rows[f.properties.i]);if(go)return go();}if(f.properties.go&&linkField){const go=h.leadOn(linkField,JSON.parse(f.properties.raw));if(go)go();}});}
const say=(holder,t)=>{const p=document.createElement('p');p.className='muted';p.textContent=t;holder.appendChild(p);};
// Places as dots; a value, where one is named, sets the size of each, and a kind (by) its colour: the four kinds with
// most places each get a colour of their own, in the order of their names, and the rest are grey.
export function map(holder,b,w,h){const rows=b.rows||[],feats=[],pts=[];let top=0;const link=w.title?(b.links||{})[w.title]:null;
 const tally=new Map();if(w.by)for(const r of rows){if(!pointOf(r,w))continue;const g=h.show(r[w.by])||'—';tally.set(g,(tally.get(g)||0)+1);}
 const kinds=[...tally].sort((x,y)=>y[1]-x[1]).slice(0,4).map(x=>x[0]).sort(),rest=tally.size-kinds.length;
 const cs=['--s1','--s2','--s3','--s4'].map((n,i)=>tone(n,['#257de0','#f47230','#00b894','#f2a600'][i])),grey=tone('--muted','#8a8f98');
 for(const [i,r] of rows.entries()){const p=pointOf(r,w);if(!p)continue;const v=w.value?num(r[w.value]):null;if(v!==null&&v>top)top=v;pts.push(p);
  feats.push({type:'Feature',geometry:{type:'Point',coordinates:p},properties:{i,title:w.title?h.show(r[w.title]):'',note:[w.note?h.show(r[w.note]):'',w.value?h.words(w.value)+': '+h.full(r[w.value]):''].filter(Boolean).join(' · '),v:v===null?0:v,k:w.by?kinds.indexOf(h.show(r[w.by])||'—'):0,go:link||b.open?1:0,raw:JSON.stringify(w.title?r[w.title]??null:null)}});}
 if(!feats.length)return say(holder,'Nothing here has a place.');
 // (the kinds with fewer places are drawn last, on top: the few stand out among the many)
 if(w.by){const size=f=>f.properties.k<0?Infinity:tally.get(kinds[f.properties.k]);feats.sort((x,y)=>size(y)-size(x));}
 if(w.by)for(const f of feats){const g=f.properties.k<0?'':kinds[f.properties.k];if(!w.note||w.note!==w.by)f.properties.note=[w.by+': '+(g||h.show(rows[f.properties.i][w.by])||'—'),f.properties.note].filter(Boolean).join(' · ');}
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('d',{type:'geojson',data:{type:'FeatureCollection',features:feats}});
  m.addLayer({id:'dots',type:'circle',source:'d',paint:{'circle-color':w.by?['match',['get','k'],0,cs[0],1,cs[1],2,cs[2],3,cs[3],grey]:cs[0],'circle-opacity':.8,'circle-stroke-color':tone('--bg','#fff'),'circle-stroke-width':1.5,
   'circle-radius':w.value&&top>0?['interpolate',['linear'],['sqrt',['/',['max',['get','v'],0],top]],0,3,1,18]:5}});
  fit(m,pts);tipFor(m,'dots',h,link,b,rows);});
 if(w.by&&tally.size){const k=document.createElement('div');k.className='legend';k.style.marginTop='8px';const add=(c,t)=>{const sp=document.createElement('span'),d=document.createElement('i');d.style.background=c;sp.append(d,t);k.appendChild(sp);};
  kinds.forEach((g,i)=>add(cs[i],g+' ('+tally.get(g)+')'));if(rest>0)add(grey,rest+' other'+(rest>1?' kinds':' kind'));holder.appendChild(k);}
 if(feats.length<rows.length)say(holder,(rows.length-feats.length)+' of '+rows.length+' have no place and are not on the map.');}
// Where things are dense: the more (or the more of a value) in one spot, the stronger the colour.
export function density(holder,b,w,h){const rows=b.rows||[],feats=[],pts=[];let top=0;
 for(const r of rows){const p=pointOf(r,w);if(!p)continue;const v=w.value?Math.max(0,num(r[w.value])||0):1;if(v>top)top=v;pts.push(p);feats.push({type:'Feature',geometry:{type:'Point',coordinates:p},properties:{v}});}
 if(!feats.length)return say(holder,'Nothing here has a place.');const c=tone('--s1','#257de0');
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('d',{type:'geojson',data:{type:'FeatureCollection',features:feats}});
  m.addLayer({id:'heat',type:'heatmap',source:'d',paint:{'heatmap-weight':top>0?['/',['get','v'],top]:1,'heatmap-radius':['interpolate',['linear'],['zoom'],0,10,6,26,12,40],'heatmap-opacity':.85,
   'heatmap-color':['interpolate',['linear'],['heatmap-density'],0,'rgba(0,0,0,0)',.15,c+'33',.5,c+'99',1,c]}});fit(m,pts);});}
// Shapes — lines and areas kept as GeoJSON — shaded by a value where one is named (one hue, light to dark).
export function shapes(holder,b,w,h){const rows=b.rows||[],feats=[],pts=[];let lo=Infinity,hi=-Infinity;const link=w.title?(b.links||{})[w.title]:null;
 for(const r of rows){const g=shapeOf(r[w.shape]);if(!g)continue;const v=w.value?num(r[w.value]):null;if(v!==null){if(v<lo)lo=v;if(v>hi)hi=v;}walk(g,c=>pts.push(c));
  feats.push({type:'Feature',geometry:g,properties:{title:w.title?h.show(r[w.title]):'',note:w.value?h.words(w.value)+': '+h.full(r[w.value]):'',v:v===null?0:v,has:v===null?0:1,go:link?1:0,raw:JSON.stringify(w.title?r[w.title]??null:null)}});}
 if(!feats.length)return say(holder,'Nothing here has a shape.');const c=tone('--s1','#257de0'),paper=tone('--bg','#fff');if(!(hi>lo)){hi=lo+1;}
 const shade=w.value&&isFinite(lo)?['case',['==',['get','has'],1],['interpolate',['linear'],['get','v'],lo,c+'26',hi,c],tone('--soft','#eee')]:c+'66';
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('d',{type:'geojson',data:{type:'FeatureCollection',features:feats}});
  m.addLayer({id:'area',type:'fill',source:'d',filter:['in',['geometry-type'],['literal',['Polygon','MultiPolygon']]],paint:{'fill-color':shade,'fill-outline-color':paper}});
  m.addLayer({id:'edge',type:'line',source:'d',paint:{'line-color':['case',['in',['geometry-type'],['literal',['LineString','MultiLineString']]],c,paper],'line-width':['case',['in',['geometry-type'],['literal',['LineString','MultiLineString']]],2.5,1]}});
  m.addLayer({id:'spot',type:'circle',source:'d',filter:['in',['geometry-type'],['literal',['Point','MultiPoint']]],paint:{'circle-color':c,'circle-radius':5,'circle-stroke-color':paper,'circle-stroke-width':1.5}});
  fit(m,pts);tipFor(m,'area',h,link);tipFor(m,'spot',h,link);});
 if(w.value&&isFinite(lo)){const k=document.createElement('div');k.className='legend';k.style.marginTop='8px';const s=document.createElement('span');const bar=document.createElement('i');bar.style.cssText='width:90px;border-radius:3px;background:linear-gradient(90deg,'+c+'26,'+c+')';
  s.append(h.fmt(lo)+' ',bar,' '+h.fmt(hi)+' · '+h.words(w.value));k.appendChild(s);holder.appendChild(k);}}
// Many places gathered into circles that say how many; they come apart as the map is brought closer.
export function clusters(holder,b,w,h){const rows=b.rows||[],feats=[],pts=[];const link=w.title?(b.links||{})[w.title]:null;
 for(const [i,r] of rows.entries()){const p=pointOf(r,w);if(!p)continue;pts.push(p);feats.push({type:'Feature',geometry:{type:'Point',coordinates:p},properties:{i,title:w.title?h.show(r[w.title]):'',note:w.note?h.show(r[w.note]):'',go:link||b.open?1:0,raw:JSON.stringify(w.title?r[w.title]??null:null)}});}
 if(!feats.length)return say(holder,'Nothing here has a place.');const c=tone('--s1','#257de0'),paper=tone('--bg','#fff');
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('d',{type:'geojson',data:{type:'FeatureCollection',features:feats},cluster:true,clusterRadius:44,clusterMaxZoom:13});
  m.addLayer({id:'groups',type:'circle',source:'d',filter:['has','point_count'],paint:{'circle-color':c,'circle-opacity':.85,'circle-stroke-color':paper,'circle-stroke-width':2,'circle-radius':['step',['get','point_count'],13,10,17,50,22,250,28]}});
  m.addLayer({id:'ones',type:'circle',source:'d',filter:['!',['has','point_count']],paint:{'circle-color':c,'circle-radius':5,'circle-stroke-color':paper,'circle-stroke-width':1.5}});
  // how many are in each circle, written over it (drawn as markers: the map carries no lettering of its own)
  const marks=new Map();const count=()=>{const seen=new Set();for(const f of m.querySourceFeatures('d',{filter:['has','point_count']})){const id=f.properties.cluster_id;seen.add(id);if(marks.has(id))continue;
    const d=document.createElement('div');d.className='mapcount';d.textContent=h.fmt(f.properties.point_count);marks.set(id,new ml.Marker({element:d}).setLngLat(f.geometry.coordinates).addTo(m));}
   for(const [id,mk] of marks)if(!seen.has(id)){mk.remove();marks.delete(id);}};
  m.on('render',()=>{if(m.isSourceLoaded('d'))count();});
  m.on('click','groups',ev=>{const f=ev.features[0];m.getSource('d').getClusterExpansionZoom(f.properties.cluster_id).then(z=>m.easeTo({center:f.geometry.coordinates,zoom:z}));});
  m.on('mouseenter','groups',()=>{m.getCanvas().style.cursor='pointer';});m.on('mouseleave','groups',()=>{m.getCanvas().style.cursor='';});
  fit(m,pts);tipFor(m,'ones',h,link,b,rows);});
 if(feats.length<rows.length)say(holder,(rows.length-feats.length)+' of '+rows.length+' have no place and are not on the map.');}
// Places joined in the order they are read; one line a group where a field to group by is named.
export function track(holder,b,w,h){const rows=b.rows||[],pts=[],lines=new Map(),stops=[];const link=w.title?(b.links||{})[w.title]:null;
 for(const r of rows){const p=pointOf(r,w);if(!p)continue;const g=w.by?h.show(r[w.by]):'';if(!lines.has(g)){if(lines.size>=4)continue;lines.set(g,[]);}lines.get(g).push(p);pts.push(p);
  stops.push({type:'Feature',geometry:{type:'Point',coordinates:p},properties:{title:w.title?h.show(r[w.title]):'',note:g,k:[...lines.keys()].indexOf(g),go:link?1:0,raw:JSON.stringify(w.title?r[w.title]??null:null)}});}
 if(!pts.length)return say(holder,'Nothing here has a place.');const cs=['--s1','--s2','--s3','--s4'].map((n,i)=>tone(n,['#257de0','#f47230','#00b894','#f2a600'][i])),paper=tone('--bg','#fff');
 const col=['match',['get','k'],0,cs[0],1,cs[1],2,cs[2],3,cs[3],cs[0]];
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('l',{type:'geojson',data:{type:'FeatureCollection',features:[...lines.values()].map((c,k)=>({type:'Feature',geometry:{type:'LineString',coordinates:c},properties:{k}})).filter(f=>f.geometry.coordinates.length>1)}});
  m.addSource('p',{type:'geojson',data:{type:'FeatureCollection',features:stops}});
  m.addLayer({id:'line',type:'line',source:'l',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':col,'line-width':2.5}});
  m.addLayer({id:'stops',type:'circle',source:'p',paint:{'circle-color':col,'circle-radius':4,'circle-stroke-color':paper,'circle-stroke-width':1.5}});fit(m,pts);tipFor(m,'stops',h,link);});
 if(w.by&&lines.size>1){const k=document.createElement('div');k.className='legend';k.style.marginTop='8px';[...lines.keys()].forEach((g,i)=>{const s=document.createElement('span'),d=document.createElement('i');d.style.background=cs[i];s.append(d,g||'—');k.appendChild(s);});holder.appendChild(k);}}

// Flows: a curved line from one place to another for each row, thicker for a larger value.
const placeOf=v=>{if(!v||typeof v!=='object')return null;const la=Number(v.lat),lo=Number(v.lon);return Number.isFinite(la)&&Number.isFinite(lo)&&Math.abs(la)<=90&&Math.abs(lo)<=180?[lo,la]:null;};
const arc=(a,c)=>{const n=24,dx=c[0]-a[0],dy=c[1]-a[1],len=Math.hypot(dx,dy)||1,bend=Math.min(len*0.18,18),nx=-dy/len,ny=dx/len,out=[];for(let i=0;i<=n;i++){const t=i/n,k=Math.sin(Math.PI*t)*bend;out.push([a[0]+dx*t+nx*k,Math.max(-85,Math.min(85,a[1]+dy*t+ny*k))]);}return out;};
export function flows(holder,b,w,h){const rows=b.rows||[],feats=[],ends=[],pts=[];let top=0;
 for(const [i,r] of rows.entries()){const a=placeOf(r[w.from]),c=placeOf(r[w.to]);if(!a||!c||Math.abs(c[0]-a[0])>180)continue;const v=w.value?Math.max(0,num(r[w.value])||0):1;if(v>top)top=v;const line=arc(a,c);pts.push(...line);
  feats.push({type:'Feature',geometry:{type:'LineString',coordinates:line},properties:{i,v,title:w.title?h.show(r[w.title]):'',note:w.value?h.words(w.value)+': '+h.full(r[w.value]):'',go:b.open?1:0}});
  ends.push({type:'Feature',geometry:{type:'Point',coordinates:c},properties:{}});}
 if(!feats.length)return say(holder,'Nothing here has both places.');const c1=tone('--s1','#257de0'),paper=tone('--bg','#fff');top=top||1;
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('f',{type:'geojson',data:{type:'FeatureCollection',features:feats}});m.addSource('e',{type:'geojson',data:{type:'FeatureCollection',features:ends}});
  m.addLayer({id:'flow',type:'line',source:'f',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':c1,'line-opacity':feats.length>200?0.35:0.6,'line-width':['+',1,['*',5,['sqrt',['/',['get','v'],top]]]]}});
  m.addLayer({id:'ends',type:'circle',source:'e',paint:{'circle-color':c1,'circle-radius':3,'circle-stroke-color':paper,'circle-stroke-width':1}});fit(m,pts);tipFor(m,'flow',h,null,b,rows);});}

// Countries shaded by a number: each row names a country — by its name in English or its ISO code (two letters, three
// letters or the number) — and the outline of that country is shaded, light to dark. The outlines are the map's own
// (Natural Earth, 1:110m: the smallest countries are not on it), so nothing but the name and the number is needed.
const plain=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
let KNOWN=null;
function known(){if(KNOWN)return KNOWN;KNOWN=new Map();const onMap=new Map();LAND.features.forEach((f,i)=>{f.properties.k=i;if(f.id!==undefined&&f.id!==null)onMap.set(String(f.id).padStart(3,'0'),i);KNOWN.set(plain(f.properties.name),i);});
 for(const [a2,a3,n] of CODES){const i=onMap.get(String(n).padStart(3,'0'));if(i===undefined)continue;KNOWN.set(a2.toLowerCase(),i);KNOWN.set(a3.toLowerCase(),i);KNOWN.set(String(n),i);KNOWN.set(String(Number(n)),i);
  const names=EN.countries[a2];for(const nm of Array.isArray(names)?names:[names])if(nm)KNOWN.set(plain(nm),i);
  // a country named in Chinese is known as it is written (the short names people write are added below)
  const zh=ZH.countries[a2];for(const nm of Array.isArray(zh)?zh:[zh])if(nm)KNOWN.set(String(nm).trim().toLowerCase(),i);}
 const a3=new Map();for(const [,c3,n] of CODES){const i=onMap.get(String(n).padStart(3,'0'));if(i!==undefined)a3.set(c3,i);}
 for(const [nm,c] of [['united states','USA'],['america','USA'],['uk','GBR'],['great britain','GBR'],['britain','GBR'],['russia','RUS'],['south korea','KOR'],['korea','KOR'],['north korea','PRK'],['iran','IRN'],['syria','SYR'],['vietnam','VNM'],['laos','LAO'],['tanzania','TZA'],['bolivia','BOL'],['venezuela','VEN'],['moldova','MDA'],['czech republic','CZE'],['czechia','CZE'],['ivory coast','CIV'],['cote d ivoire','CIV'],['dr congo','COD'],['drc','COD'],['democratic republic of the congo','COD'],['congo kinshasa','COD'],['republic of the congo','COG'],['congo brazzaville','COG'],['turkey','TUR'],['turkiye','TUR'],['burma','MMR'],['swaziland','SWZ'],['macedonia','MKD'],['cape verde','CPV'],['east timor','TLS'],['brunei','BRN'],['palestine','PSE'],['taiwan','TWN'],['the bahamas','BHS'],['the gambia','GMB'],['uae','ARE'],['holland','NLD'],['the netherlands','NLD'],['micronesia','FSM'],['st lucia','LCA']])if(a3.has(c))KNOWN.set(nm,a3.get(c));
 for(const [nm,c] of [['美国','USA'],['英国','GBR'],['韩国','KOR'],['朝鲜','PRK'],['俄罗斯','RUS'],['中国大陆','CHN'],['台湾','TWN'],['中国台湾','TWN'],['越南','VNM'],['老挝','LAO'],['伊朗','IRN'],['叙利亚','SYR'],['玻利维亚','BOL'],['委内瑞拉','VEN'],['坦桑尼亚','TZA'],['摩尔多瓦','MDA'],['捷克','CZE'],['阿联酋','ARE'],['沙特','SAU'],['刚果（金）','COD'],['刚果（布）','COG'],['文莱','BRN'],['荷兰','NLD'],['新西兰','NZL'],['南非','ZAF']])if(a3.has(c))KNOWN.set(nm,a3.get(c));
 return KNOWN;}
export function countries(holder,b,w,h){const rows=b.rows||[],K=known(),got=new Map(),lost=[];const link=(b.links||{})[w.country];
 for(const [i,r] of rows.entries()){const raw=r[w.country];if(raw===null||raw===undefined||raw==='')continue;const k=K.get(plain(raw))??K.get(String(raw).trim().toLowerCase());if(k===undefined){if(lost.length<200&&!lost.includes(h.show(raw)))lost.push(h.show(raw));continue;}
  const v=w.value?num(r[w.value]):1;const cur=got.get(k)||{i,raw,v:0,n:0,has:false};if(v!==null){cur.v+=v;cur.has=true;}cur.n++;got.set(k,cur);}
 if(!got.size)return say(holder,rows.length?'None of these names a country the map knows (a name in English, or an ISO code).':'Nothing here.');
 let lo=Infinity,hi=-Infinity;for(const g of got.values())if(g.has){if(g.v<lo)lo=g.v;if(g.v>hi)hi=g.v;}if(!(hi>lo))hi=lo+1;const what=w.value?h.words(w.value):'rows';
 const feats=[...got].map(([k,g])=>({type:'Feature',geometry:LAND.features[k].geometry,properties:{i:g.i,title:LAND.features[k].properties.name,note:g.has?what+': '+h.full(Math.round(g.v*100)/100)+(g.n>1&&w.value?' ('+g.n+' rows)':''):'',v:g.has?g.v:0,has:g.has?1:0,go:link||b.open?1:0,raw:JSON.stringify(g.raw??null)}}));
 const c=tone('--s1','#257de0'),paper=tone('--bg','#fff');
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('d',{type:'geojson',data:{type:'FeatureCollection',features:feats}});
  m.addLayer({id:'area',type:'fill',source:'d',paint:{'fill-color':['case',['==',['get','has'],1],['interpolate',['linear'],['get','v'],lo,c+'26',hi,c],tone('--soft','#eee')],'fill-outline-color':paper}});
  const pts=[];feats.forEach(f=>walk(f.geometry,p=>pts.push(p)));if(got.size<40)fit(m,pts);tipFor(m,'area',h,link,b,rows);});
 const k=document.createElement('div');k.className='legend';k.style.marginTop='8px';const s=document.createElement('span');const bar=document.createElement('i');bar.style.cssText='width:90px;border-radius:3px;background:linear-gradient(90deg,'+c+'26,'+c+')';
 s.append(h.fmt(lo)+' ',bar,' '+h.fmt(hi)+' · '+what);k.appendChild(s);holder.appendChild(k);
 if(lost.length)say(holder,lost.length+(lost.length===200?'+':'')+' named here are not on the map (too small for it, or not a country it knows): '+lost.slice(0,12).join(', ')+(lost.length>12?' …':''));}
// Places counted in squares: the area the places cover is cut into equal cells, each shaded by how many fall in it (or by
// the sum of a value). Unlike the density map, every cell says its exact figure.
export function gridmap(holder,b,w,h){const rows=b.rows||[],pts=[];const vals=[];
 for(const r of rows){const p=pointOf(r,w);if(!p)continue;pts.push(p);vals.push(w.value?Math.max(0,num(r[w.value])||0):1);}
 if(!pts.length)return say(holder,'Nothing here has a place.');let x0=180,x1=-180,y0=90,y1=-90;for(const [x,y] of pts){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
 const across=Math.max(4,Math.min(120,Math.round(typeof w.cells==='number'?w.cells:36))),size=Math.max(0.002,Math.max(x1-x0,(y1-y0)*1.4,0.02)/across),cells=new Map();
 pts.forEach(([x,y],i)=>{const cx=Math.floor((x-x0)/size),cy=Math.floor((y-y0)/size),k=cx+':'+cy;const c=cells.get(k)||{cx,cy,n:0,v:0};c.n++;c.v+=vals[i];cells.set(k,c);});
 let top=0;for(const c of cells.values())if(c.v>top)top=c.v;const col=tone('--s1','#257de0'),paper=tone('--bg','#fff'),what=w.value?h.words(w.value):'places';
 const feats=[...cells.values()].map(c=>{const a=x0+c.cx*size,d=y0+c.cy*size;return {type:'Feature',geometry:{type:'Polygon',coordinates:[[[a,d],[a+size,d],[a+size,d+size],[a,d+size],[a,d]]]},properties:{title:(w.value?what+': '+h.full(Math.round(c.v*100)/100):h.full(c.n)+' '+(c.n===1?'place':'places')),note:w.value?h.full(c.n)+' '+(c.n===1?'place':'places'):'',v:c.v}};});
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('d',{type:'geojson',data:{type:'FeatureCollection',features:feats}});
  m.addLayer({id:'cell',type:'fill',source:'d',paint:{'fill-color':['interpolate',['linear'],['sqrt',['/',['get','v'],top||1]],0,col+'22',1,col],'fill-opacity':.86,'fill-outline-color':paper}});fit(m,pts);tipFor(m,'cell',h,null);});
 const k=document.createElement('div');k.className='legend';k.style.marginTop='8px';const s=document.createElement('span');const bar=document.createElement('i');bar.style.cssText='width:90px;border-radius:3px;background:linear-gradient(90deg,'+col+'22,'+col+')';
 const told=(w.value?what:'places')+' in a square of about '+h.fmt(Math.round(size*111))+' km';s.append('0 ',bar,' '+h.fmt(top)+' · '+(h.say?h.say(told):told));k.appendChild(s);holder.appendChild(k);
 if(pts.length<rows.length)say(holder,(rows.length-pts.length)+' of '+rows.length+' have no place and are not on the map.');}
// One point the reader chooses: a click on the map sets it and a drag of the pin moves it (each said back through h.pick);
// set() puts it there from outside (a position typed, or the reader's own), clear() takes it away.
export function pin(holder,h){const map=open(holder,h.opts||{}),mark=new ml.Marker({color:tone('--accent','#2457d6'),draggable:true});let on=false;
 const six=v=>Math.round(v*1e6)/1e6,set=(lat,lon,go)=>{mark.setLngLat([lon,lat]);if(!on){mark.addTo(map);on=true;}if(go)map.easeTo({center:[lon,lat],zoom:Math.max(map.getZoom(),(h.opts||{}).tiles?12:4)});};
 map.getCanvas().style.cursor='crosshair';
 map.on('click',ev=>{const p=ev.lngLat.wrap();set(six(p.lat),six(p.lng));h.pick(six(p.lat),six(p.lng));});
 mark.on('dragend',()=>{const p=mark.getLngLat().wrap();h.pick(six(p.lat),six(p.lng));});
 return {set,clear:()=>{if(on){mark.remove();on=false;}}};}
