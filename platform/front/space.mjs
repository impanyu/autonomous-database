// The three-dimensional components, drawn with three.js (MIT). Loaded by the console only when a page has one.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {PLYLoader} from 'three/addons/loaders/PLYLoader.js';
// A model is told by how its bytes begin, not by its name: glTF binary, PLY, OBJ (lines of text that begin with v), else STL.
function modelOf(buf){const head=new TextDecoder().decode(new Uint8Array(buf,0,Math.min(buf.byteLength,4096)));const solid=g=>new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:!!g.attributes.color}));
 if(head.startsWith('glTF')||head.trimStart().startsWith('{'))return new Promise((ok,no)=>new GLTFLoader().parse(buf,'',g=>ok(g.scene),no));
 if(head.startsWith('ply'))return Promise.resolve(solid(new PLYLoader().parse(buf)));
 if(!/^\s*solid\b/.test(head)&&/^v\s+-?[\d.]/m.test(head)&&!/[\x00-\x08]/.test(head))return Promise.resolve(new OBJLoader().parse(new TextDecoder().decode(buf)));
 return Promise.resolve(solid(new STLLoader().parse(buf)));}
const tone=(n,fallback)=>{const v=getComputedStyle(document.documentElement).getPropertyValue(n).trim();return /^#[0-9a-f]{6}$/i.test(v)?v:fallback;};
const num=v=>{const n=typeof v==='number'?v:Number(v);return isFinite(n)?n:0;};
function stage(holder){const box=document.createElement('div');box.className='spacebox';holder.appendChild(box);const W=box.clientWidth||720,H=box.clientHeight||440;
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));renderer.setSize(W,H);box.appendChild(renderer.domElement);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,W/H,.01,1000);camera.position.set(1.4,1.05,1.75);
 const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.enableZoom=false;box.addEventListener('click',()=>{controls.enableZoom=true;});box.addEventListener('mouseleave',()=>{controls.enableZoom=false;});
 scene.add(new THREE.AmbientLight(0xffffff,1.1));const sun=new THREE.DirectionalLight(0xffffff,1.6);sun.position.set(3,5,4);scene.add(sun);
 // off the page (a tab or a slide not in front) it rests and looks again; gone for a minute, it lets go
 let away=0;const tick=()=>{if(!box.isConnected){if(++away>120){renderer.dispose();return;}setTimeout(tick,500);return;}away=0;controls.update();renderer.render(scene,camera);requestAnimationFrame(tick);};requestAnimationFrame(()=>requestAnimationFrame(tick));
 new ResizeObserver(()=>{const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}).observe(box);
 return {box,scene,camera,controls,renderer};}
function label(text,color){const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');g.font='28px system-ui,sans-serif';g.fillStyle=color;g.textAlign='center';g.fillText(String(text).slice(0,18),128,40);
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthTest:false}));s.scale.set(.62,.155,1);return s;}
// What is under the mouse among some meshes: says(index) gives the lines to show.
function hover(st,targets,says){const tip=document.createElement('div');tip.className='tip';tip.hidden=true;st.box.appendChild(tip);const ray=new THREE.Raycaster(),m=new THREE.Vector2();
 st.renderer.domElement.addEventListener('mousemove',ev=>{const bx=st.renderer.domElement.getBoundingClientRect();m.set((ev.clientX-bx.left)/bx.width*2-1,-((ev.clientY-bx.top)/bx.height)*2+1);ray.setFromCamera(m,st.camera);const hit=ray.intersectObjects(targets)[0];
  const lines=hit?says(hit):null;if(!lines){tip.hidden=true;return;}tip.textContent='';lines.forEach((t,i)=>{const d=document.createElement(i?'div':'b');d.textContent=t;tip.appendChild(d);});tip.hidden=false;tip.style.left=(ev.clientX-bx.left)+'px';tip.style.top=(ev.clientY-bx.top)+'px';});
 st.renderer.domElement.addEventListener('mouseleave',()=>{tip.hidden=true;});}
const say=(holder,t)=>{const p=document.createElement('p');p.className='muted';p.textContent=t;holder.appendChild(p);};
// A dot a row, placed by three numbers; turn it with the mouse.
export function scatter3d(holder,b,w,h){const rows=(b.rows||[]).slice(0,20000);if(!rows.length)return say(holder,'Nothing here.');
 const keys=[w.x,w.y,w.z],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const r of rows)keys.forEach((k,i)=>{const n=num(r[k]);if(n<lo[i])lo[i]=n;if(n>hi[i])hi[i]=n;});
 keys.forEach((k,i)=>{if(hi[i]===lo[i])hi[i]=lo[i]+1;});const st=stage(holder),muted=tone('--muted','#6b7280'),line=tone('--line','#d5dae3');
 // data x → across, data y → depth, data z → up
 const at=r=>[(num(r[w.x])-lo[0])/(hi[0]-lo[0])-.5,(num(r[w.z])-lo[2])/(hi[2]-lo[2])-.5,-((num(r[w.y])-lo[1])/(hi[1]-lo[1])-.5)];
 const pos=new Float32Array(rows.length*3);rows.forEach((r,i)=>{const p=at(r);pos[i*3]=p[0];pos[i*3+1]=p[1];pos[i*3+2]=p[2];});
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 const dot=document.createElement('canvas');dot.width=dot.height=64;const g=dot.getContext('2d');g.beginPath();g.arc(32,32,28,0,Math.PI*2);g.fillStyle='#fff';g.fill();
 const cloud=new THREE.Points(geo,new THREE.PointsMaterial({color:new THREE.Color(tone('--s1','#257de0')),size:rows.length>2000?.014:.05,map:new THREE.CanvasTexture(dot),transparent:true,alphaTest:.4,sizeAttenuation:true}));st.scene.add(cloud);
 st.scene.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),new THREE.LineBasicMaterial({color:new THREE.Color(line)})));
 const grid=new THREE.GridHelper(1,4,new THREE.Color(line),new THREE.Color(line));grid.position.y=-.5;st.scene.add(grid);
 const put=(t,x,y,z)=>{const s=label(t,muted);s.position.set(x,y,z);st.scene.add(s);};
 put(h.words(w.x)+' →',0,-.6,.62);put(h.words(w.y)+' →',.72,-.6,0);put('↑ '+h.words(w.z),-.72,.05,.5);
 put(h.fmt(lo[0]),-.5,-.56,.56);put(h.fmt(hi[0]),.5,-.56,.56);put(h.fmt(lo[2]),-.62,-.5,.5);put(h.fmt(hi[2]),-.62,.5,.5);
 // what is under the mouse
 const tip=document.createElement('div');tip.className='tip';tip.hidden=true;st.box.appendChild(tip);const ray=new THREE.Raycaster();ray.params.Points.threshold=.03;const m=new THREE.Vector2();
 st.renderer.domElement.addEventListener('mousemove',ev=>{const bx=st.renderer.domElement.getBoundingClientRect();m.set((ev.clientX-bx.left)/bx.width*2-1,-((ev.clientY-bx.top)/bx.height)*2+1);ray.setFromCamera(m,st.camera);const hit=ray.intersectObject(cloud)[0];
  if(!hit){tip.hidden=true;return;}const r=rows[hit.index];tip.textContent='';if(w.name){const bb=document.createElement('b');bb.textContent=h.show(r[w.name]);tip.appendChild(bb);}
  keys.forEach(k=>{const d=document.createElement('div');d.textContent=h.words(k)+': '+h.full(r[k]);tip.appendChild(d);});tip.hidden=false;tip.style.left=(ev.clientX-bx.left)+'px';tip.style.top=(ev.clientY-bx.top)+'px';});
 st.renderer.domElement.addEventListener('mouseleave',()=>{tip.hidden=true;});
 say(holder,rows.length+' points · drag to turn, click then scroll to zoom');}
// A three-dimensional model (a .glb file kept here, or at an https address); turn it with the mouse.
export function model(holder,b,w,h){const rows=(b.rows||[]).filter(r=>r[w.src]!==null&&r[w.src]!==undefined&&h.show(r[w.src])!=='').slice(0,4);if(!rows.length)return say(holder,'Nothing here.');
 for(const r of rows){const wrap=document.createElement('div');wrap.className='docwrap';holder.appendChild(wrap);if(w.title){const t=document.createElement('b');t.textContent=h.show(r[w.title]);wrap.appendChild(t);}
  const st=stage(wrap);const src=h.isUrl(r[w.src])?Promise.resolve(h.show(r[w.src])):h.bytesOf(b,r[w.src]).then(f=>f.url);
  src.then(url=>fetch(url)).then(r=>{if(!r.ok)throw new Error('not there');return r.arrayBuffer();}).then(modelOf).then(obj=>{const box=new THREE.Box3().setFromObject(obj),size=box.getSize(new THREE.Vector3()),mid=box.getCenter(new THREE.Vector3()),s=1.6/(Math.max(size.x,size.y,size.z)||1);
   // a model that names no colour is white, and one without normals is flat: give it shading, and a tone that shows on the page
   obj.traverse(o=>{if(!o.isMesh)return;if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();for(const m of [].concat(o.material)){m.side=THREE.DoubleSide;if(m.flatShading!==undefined&&!o.geometry.index)m.flatShading=true;if(!m.map&&m.color&&m.color.getHex()===0xffffff&&!o.geometry.attributes.color)m.color.set(0x8fa3b8);m.needsUpdate=true;}});
   obj.position.sub(mid);const hold=new THREE.Group();hold.add(obj);hold.scale.setScalar(s);st.scene.add(hold);})
   .catch(()=>{st.box.remove();say(wrap,'This model cannot be shown (.glb, .stl, .obj and .ply files are shown).');});}}

// Columns standing on a floor: one for each pair of two kinds, as tall as its number.
export function bars3d(holder,b,w,h){const rows=b.rows||[];if(!rows.length)return say(holder,'Nothing here.');
 const xs=[],ys=[],cell=new Map();for(const r of rows){const x=h.show(r[w.x]),y=h.show(r[w.y]);if(!xs.includes(x))xs.push(x);if(!ys.includes(y))ys.push(y);const k=x+'\u0000'+y;cell.set(k,(cell.get(k)||0)+num(r[w.value]));}
 const X=xs.slice(0,24),Y=ys.slice(0,24);let top=0;for(const x of X)for(const y of Y){const v=cell.get(x+'\u0000'+y)||0;if(v>top)top=v;}if(!(top>0))return say(holder,'Nothing here is above zero.');
 const st=stage(holder),muted=tone('--muted','#6b7280'),line=tone('--line','#d5dae3'),c=new THREE.Color(tone('--s1','#257de0')),pale=new THREE.Color(tone('--soft','#eef1f5'));
 const sx=1/X.length,sy=1/Y.length,geo=new THREE.BoxGeometry(1,1,1),mesh=new THREE.InstancedMesh(geo,new THREE.MeshLambertMaterial(),X.length*Y.length),m4=new THREE.Matrix4(),info=[];let i=0;
 X.forEach((x,ix)=>Y.forEach((y,iy)=>{const v=Math.max(0,cell.get(x+'\u0000'+y)||0),t=v/top,hgt=Math.max(.002,t*.9);m4.compose(new THREE.Vector3((ix+.5)*sx-.5,hgt/2-.5,(iy+.5)*sy-.5),new THREE.Quaternion(),new THREE.Vector3(sx*.72,hgt,sy*.72));
  mesh.setMatrixAt(i,m4);mesh.setColorAt(i,pale.clone().lerp(c,.25+.75*t));info.push([x+' · '+y,h.words(w.value)+': '+h.full(Math.round(v*100)/100)]);i++;}));
 mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;st.scene.add(mesh);
 const grid=new THREE.GridHelper(1,Math.min(12,Math.max(X.length,Y.length)),new THREE.Color(line),new THREE.Color(line));grid.position.y=-.5;st.scene.add(grid);
 const put=(t,x,y,z)=>{const sp=label(t,muted);sp.position.set(x,y,z);st.scene.add(sp);};
 const some=(arr,n)=>arr.length<=n?arr.map((v,k)=>[v,k]):arr.map((v,k)=>[v,k]).filter(([,k])=>k%Math.ceil(arr.length/n)===0);
 some(X,8).forEach(([x,k])=>put(x,(k+.5)*sx-.5,-.58,.62));some(Y,8).forEach(([y,k])=>put(y,.78,-.58,(k+.5)*sy-.5));put('↑ '+h.words(w.value),-.8,.5,-.5);put('to '+h.fmt(top),-.8,.4,-.5);
 hover(st,[mesh],hit=>info[hit.instanceId]);
 say(holder,X.length+' by '+Y.length+(xs.length>24||ys.length>24?' (the first 24 of each)':'')+' · drag to turn, click then scroll to zoom');}
// A surface over a floor: the height at each spot is the number there (rows give x, y and the height; they are laid on a grid).
export function surface(holder,b,w,h){const rows=(b.rows||[]).slice(0,50000);if(!rows.length)return say(holder,'Nothing here.');
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const r of rows){const x=num(r[w.x]),y=num(r[w.y]);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}if(x1===x0)x1=x0+1;if(y1===y0)y1=y0+1;
 const ux=new Set(rows.map(r=>num(r[w.x]))).size,uy=new Set(rows.map(r=>num(r[w.y]))).size,N=Math.max(2,Math.min(80,ux)),M=Math.max(2,Math.min(80,uy)),sum=new Float64Array(N*M),cnt=new Uint32Array(N*M);
 for(const r of rows){const i=Math.min(N-1,Math.round((num(r[w.x])-x0)/(x1-x0)*(N-1))),j=Math.min(M-1,Math.round((num(r[w.y])-y0)/(y1-y0)*(M-1)));sum[j*N+i]+=num(r[w.z]);cnt[j*N+i]++;}
 let lo=Infinity,hi=-Infinity;const z=new Float64Array(N*M);for(let k=0;k<N*M;k++)if(cnt[k]){z[k]=sum[k]/cnt[k];if(z[k]<lo)lo=z[k];if(z[k]>hi)hi=z[k];}if(!(hi>lo))hi=lo+1;
 // a spot no row fell on takes the mean of the filled spots around it (looked for ever wider), so the surface has no holes
 for(let j=0;j<M;j++)for(let i=0;i<N;i++){if(cnt[j*N+i])continue;let got=0,tot=0;for(let rad=1;rad<Math.max(N,M)&&!got;rad++)for(let dj=-rad;dj<=rad;dj++)for(let di=-rad;di<=rad;di++){const a=i+di,c=j+dj;if(a<0||c<0||a>=N||c>=M||!cnt[c*N+a])continue;tot+=sum[c*N+a]/cnt[c*N+a];got++;}z[j*N+i]=got?tot/got:lo;}
 const st=stage(holder),muted=tone('--muted','#6b7280'),line=tone('--line','#d5dae3'),c=new THREE.Color(tone('--s1','#257de0')),pale=new THREE.Color(tone('--soft','#eef1f5'));
 const geo=new THREE.PlaneGeometry(1,1,N-1,M-1),pos=geo.attributes.position,col=new Float32Array(N*M*3);
 for(let j=0;j<M;j++)for(let i=0;i<N;i++){const k=j*N+i,t=(z[k]-lo)/(hi-lo);pos.setXYZ(k,i/(N-1)-.5,t*.8-.4,-(j/(M-1)-.5));const cc=pale.clone().lerp(c,.15+.85*t);col[k*3]=cc.r;col[k*3+1]=cc.g;col[k*3+2]=cc.b;}
 geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));st.scene.add(mesh);
 if(N*M<=1600)st.scene.add(new THREE.LineSegments(new THREE.WireframeGeometry(geo),new THREE.LineBasicMaterial({color:new THREE.Color(line),transparent:true,opacity:.5})));
 st.scene.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,.8,1)),new THREE.LineBasicMaterial({color:new THREE.Color(line)})));
 const put=(t,x,y,zz)=>{const sp=label(t,muted);sp.position.set(x,y,zz);st.scene.add(sp);};
 put(h.words(w.x)+' →',0,-.5,.62);put(h.words(w.y)+' →',.72,-.5,0);put('↑ '+h.words(w.z),-.72,.05,.5);put(h.fmt(x0),-.5,-.46,.56);put(h.fmt(x1),.5,-.46,.56);put(h.fmt(lo),-.62,-.4,.5);put(h.fmt(hi),-.62,.4,.5);
 hover(st,[mesh],hit=>{const p=hit.point,i=Math.max(0,Math.min(N-1,Math.round((p.x+.5)*(N-1)))),j=Math.max(0,Math.min(M-1,Math.round((-p.z+.5)*(M-1))));
  return [w.z+': '+h.full(Math.round(z[j*N+i]*1000)/1000),h.words(w.x)+': '+h.full(Math.round((x0+i/(N-1)*(x1-x0))*1000)/1000),h.words(w.y)+': '+h.full(Math.round((y0+j/(M-1)*(y1-y0))*1000)/1000)];});
 say(holder,N+' by '+M+' spots from '+rows.length+' rows · drag to turn, click then scroll to zoom');}
// Places on a globe to turn: the outlines of the countries, a dot a place, sized by a value where one is named.
import land110 from 'world-atlas/countries-110m.json';
import {mesh as borders} from 'topojson-client';
export function globe(holder,b,w,h){const rows=(b.rows||[]).slice(0,20000),pts=[];let top=0;
 for(const r of rows){let la=null,lo=null;if(w.place&&r[w.place]&&typeof r[w.place]==='object'){la=Number(r[w.place].lat);lo=Number(r[w.place].lon);}else if(w.lat&&w.lon&&r[w.lat]!==null&&r[w.lon]!==null&&r[w.lat]!==undefined&&r[w.lon]!==undefined){la=Number(r[w.lat]);lo=Number(r[w.lon]);}
  if(la===null||!isFinite(la)||!isFinite(lo)||Math.abs(la)>90||Math.abs(lo)>180)continue;const v=w.value?Math.max(0,num(r[w.value])):1;if(v>top)top=v;pts.push({la,lo,v,r});}
 if(!pts.length)return say(holder,'Nothing here has a place.');
 const st=stage(holder),line=tone('--line','#d5dae3'),R=.8;st.camera.position.set(0,.6,2.3);
 const xyz=(la,lo,rad)=>{const a=la*Math.PI/180,o=lo*Math.PI/180;return [rad*Math.cos(a)*Math.sin(o),rad*Math.sin(a),rad*Math.cos(a)*Math.cos(o)];};
 st.scene.add(new THREE.Mesh(new THREE.SphereGeometry(R,48,32),new THREE.MeshLambertMaterial({color:new THREE.Color(tone('--soft','#eef1f5'))})));
 const seg=[];for(const ln of borders(land110,land110.objects.countries).coordinates)for(let i=1;i<ln.length;i++){seg.push(...xyz(ln[i-1][1],ln[i-1][0],R*1.002),...xyz(ln[i][1],ln[i][0],R*1.002));}
 const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(seg),3));st.scene.add(new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:new THREE.Color(tone('--muted','#6b7280')),transparent:true,opacity:.55})));
 const dots=new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,8),new THREE.MeshBasicMaterial({color:new THREE.Color(tone('--s1','#257de0')),transparent:true,opacity:.85}),pts.length),m4=new THREE.Matrix4(),base=pts.length>3000?.006:pts.length>300?.011:.018;
 pts.forEach((p,i)=>{const s=w.value&&top>0?base*(.6+2.4*Math.sqrt(p.v/top)):base,[x,y,z]=xyz(p.la,p.lo,R*1.004);m4.compose(new THREE.Vector3(x,y,z),new THREE.Quaternion(),new THREE.Vector3(s,s,s));dots.setMatrixAt(i,m4);});dots.instanceMatrix.needsUpdate=true;st.scene.add(dots);
 // the globe is turned to face the middle of its places
 let mx=0,my=0,mz=0;for(const p of pts){const [x,y,z]=xyz(p.la,p.lo,1);mx+=x;my+=y;mz+=z;}const len=Math.hypot(mx,my,mz);if(len>pts.length*.2)st.camera.position.set(mx/len*2.4,my/len*2.4+.2,mz/len*2.4);
 hover(st,[dots],hit=>{const p=pts[hit.instanceId];if(!p)return null;return [w.title?h.show(p.r[w.title]):p.la.toFixed(2)+', '+p.lo.toFixed(2),...(w.value?[w.value+': '+h.full(p.r[w.value])]:[])];});
 say(holder,pts.length+' places'+(pts.length<rows.length?' ('+(rows.length-pts.length)+' have no place)':'')+' · drag to turn, click then scroll to zoom');}
