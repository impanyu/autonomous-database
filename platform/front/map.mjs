// The map components, drawn with MapLibre GL (BSD-3-Clause). Loaded by the console only when a page has a map.
// With no tile address set, the map shows the outlines of the countries (Natural Earth, public domain) and fetches nothing
// from elsewhere; an administrator may name a tile address (PLATFORM_MAP_TILES), which then lies under the data.
import * as ml from 'maplibre-gl';
import css from 'maplibre-gl/dist/maplibre-gl.css';
import land110 from 'world-atlas/countries-110m.json';
import {feature} from 'topojson-client';
const LAND=feature(land110,land110.objects.countries);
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
// Places as dots; a value, where one is named, sets the size of each.
export function map(holder,b,w,h){const rows=b.rows||[],feats=[],pts=[];let top=0;const link=w.title?(b.links||{})[w.title]:null;
 for(const [i,r] of rows.entries()){const p=pointOf(r,w);if(!p)continue;const v=w.value?num(r[w.value]):null;if(v!==null&&v>top)top=v;pts.push(p);
  feats.push({type:'Feature',geometry:{type:'Point',coordinates:p},properties:{i,title:w.title?h.show(r[w.title]):'',note:[w.note?h.show(r[w.note]):'',w.value?w.value+': '+h.full(r[w.value]):''].filter(Boolean).join(' · '),v:v===null?0:v,go:link||b.open?1:0,raw:JSON.stringify(w.title?r[w.title]??null:null)}});}
 if(!feats.length)return say(holder,'Nothing here has a place.');
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('d',{type:'geojson',data:{type:'FeatureCollection',features:feats}});
  m.addLayer({id:'dots',type:'circle',source:'d',paint:{'circle-color':tone('--s1','#257de0'),'circle-opacity':.8,'circle-stroke-color':tone('--bg','#fff'),'circle-stroke-width':1.5,
   'circle-radius':w.value&&top>0?['interpolate',['linear'],['sqrt',['/',['max',['get','v'],0],top]],0,3,1,18]:5}});
  fit(m,pts);tipFor(m,'dots',h,link,b,rows);});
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
  feats.push({type:'Feature',geometry:g,properties:{title:w.title?h.show(r[w.title]):'',note:w.value?w.value+': '+h.full(r[w.value]):'',v:v===null?0:v,has:v===null?0:1,go:link?1:0,raw:JSON.stringify(w.title?r[w.title]??null:null)}});}
 if(!feats.length)return say(holder,'Nothing here has a shape.');const c=tone('--s1','#257de0'),paper=tone('--bg','#fff');if(!(hi>lo)){hi=lo+1;}
 const shade=w.value&&isFinite(lo)?['case',['==',['get','has'],1],['interpolate',['linear'],['get','v'],lo,c+'26',hi,c],tone('--soft','#eee')]:c+'66';
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('d',{type:'geojson',data:{type:'FeatureCollection',features:feats}});
  m.addLayer({id:'area',type:'fill',source:'d',filter:['in',['geometry-type'],['literal',['Polygon','MultiPolygon']]],paint:{'fill-color':shade,'fill-outline-color':paper}});
  m.addLayer({id:'edge',type:'line',source:'d',paint:{'line-color':['case',['in',['geometry-type'],['literal',['LineString','MultiLineString']]],c,paper],'line-width':['case',['in',['geometry-type'],['literal',['LineString','MultiLineString']]],2.5,1]}});
  m.addLayer({id:'spot',type:'circle',source:'d',filter:['in',['geometry-type'],['literal',['Point','MultiPoint']]],paint:{'circle-color':c,'circle-radius':5,'circle-stroke-color':paper,'circle-stroke-width':1.5}});
  fit(m,pts);tipFor(m,'area',h,link);tipFor(m,'spot',h,link);});
 if(w.value&&isFinite(lo)){const k=document.createElement('div');k.className='legend';k.style.marginTop='8px';const s=document.createElement('span');const bar=document.createElement('i');bar.style.cssText='width:90px;border-radius:3px;background:linear-gradient(90deg,'+c+'26,'+c+')';
  s.append(h.fmt(lo)+' ',bar,' '+h.fmt(hi)+' · '+w.value);k.appendChild(s);holder.appendChild(k);}}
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
  feats.push({type:'Feature',geometry:{type:'LineString',coordinates:line},properties:{i,v,title:w.title?h.show(r[w.title]):'',note:w.value?w.value+': '+h.full(r[w.value]):'',go:b.open?1:0}});
  ends.push({type:'Feature',geometry:{type:'Point',coordinates:c},properties:{}});}
 if(!feats.length)return say(holder,'Nothing here has both places.');const c1=tone('--s1','#257de0'),paper=tone('--bg','#fff');top=top||1;
 const m=open(holder,h.opts);m.on('load',()=>{m.addSource('f',{type:'geojson',data:{type:'FeatureCollection',features:feats}});m.addSource('e',{type:'geojson',data:{type:'FeatureCollection',features:ends}});
  m.addLayer({id:'flow',type:'line',source:'f',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':c1,'line-opacity':feats.length>200?0.35:0.6,'line-width':['+',1,['*',5,['sqrt',['/',['get','v'],top]]]]}});
  m.addLayer({id:'ends',type:'circle',source:'e',paint:{'circle-color':c1,'circle-radius':3,'circle-stroke-color':paper,'circle-stroke-width':1}});fit(m,pts);tipFor(m,'flow',h,null,b,rows);});}
