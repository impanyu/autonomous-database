// The three-dimensional components, drawn with three.js (MIT). Loaded by the console only when a page has one.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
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
 put(w.x+' →',0,-.6,.62);put(w.y+' →',.72,-.6,0);put('↑ '+w.z,-.72,.05,.5);
 put(h.fmt(lo[0]),-.5,-.56,.56);put(h.fmt(hi[0]),.5,-.56,.56);put(h.fmt(lo[2]),-.62,-.5,.5);put(h.fmt(hi[2]),-.62,.5,.5);
 // what is under the mouse
 const tip=document.createElement('div');tip.className='tip';tip.hidden=true;st.box.appendChild(tip);const ray=new THREE.Raycaster();ray.params.Points.threshold=.03;const m=new THREE.Vector2();
 st.renderer.domElement.addEventListener('mousemove',ev=>{const bx=st.renderer.domElement.getBoundingClientRect();m.set((ev.clientX-bx.left)/bx.width*2-1,-((ev.clientY-bx.top)/bx.height)*2+1);ray.setFromCamera(m,st.camera);const hit=ray.intersectObject(cloud)[0];
  if(!hit){tip.hidden=true;return;}const r=rows[hit.index];tip.textContent='';if(w.name){const bb=document.createElement('b');bb.textContent=h.show(r[w.name]);tip.appendChild(bb);}
  keys.forEach(k=>{const d=document.createElement('div');d.textContent=k+': '+h.full(r[k]);tip.appendChild(d);});tip.hidden=false;tip.style.left=(ev.clientX-bx.left)+'px';tip.style.top=(ev.clientY-bx.top)+'px';});
 st.renderer.domElement.addEventListener('mouseleave',()=>{tip.hidden=true;});
 say(holder,rows.length+' points · drag to turn, click then scroll to zoom');}
// A three-dimensional model (a .glb file kept here, or at an https address); turn it with the mouse.
export function model(holder,b,w,h){const rows=(b.rows||[]).filter(r=>r[w.src]!==null&&r[w.src]!==undefined&&h.show(r[w.src])!=='').slice(0,4);if(!rows.length)return say(holder,'Nothing here.');
 for(const r of rows){const wrap=document.createElement('div');wrap.className='docwrap';holder.appendChild(wrap);if(w.title){const t=document.createElement('b');t.textContent=h.show(r[w.title]);wrap.appendChild(t);}
  const st=stage(wrap);const src=h.isUrl(r[w.src])?Promise.resolve(h.show(r[w.src])):h.bytesOf(b,r[w.src]).then(f=>f.url);
  src.then(url=>new GLTFLoader().loadAsync(url)).then(g=>{const obj=g.scene,box=new THREE.Box3().setFromObject(obj),size=box.getSize(new THREE.Vector3()),mid=box.getCenter(new THREE.Vector3()),s=1.6/(Math.max(size.x,size.y,size.z)||1);
   // a model that names no colour is white, and one without normals is flat: give it shading, and a tone that shows on the page
   obj.traverse(o=>{if(!o.isMesh)return;if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();for(const m of [].concat(o.material)){m.side=THREE.DoubleSide;if(m.flatShading!==undefined&&!o.geometry.index)m.flatShading=true;if(!m.map&&m.color&&m.color.getHex()===0xffffff&&!o.geometry.attributes.color)m.color.set(0x8fa3b8);m.needsUpdate=true;}});
   obj.position.sub(mid);const hold=new THREE.Group();hold.add(obj);hold.scale.setScalar(s);st.scene.add(hold);})
   .catch(()=>{st.box.remove();say(wrap,'This model cannot be shown (a .glb file is shown).');});}}
