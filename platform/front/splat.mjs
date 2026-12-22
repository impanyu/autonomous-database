// A scene in three dimensions made of soft dots (Gaussian splats — what a world model, or a scan of a real place,
// gives): drawn with Spark (MIT) on three.js. Loaded by the console only when a page has one.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {SparkRenderer,SplatMesh} from '@sparkjsdev/spark';
const say=(holder,t)=>{const p=document.createElement('p');p.className='muted';p.textContent=t;holder.appendChild(p);};
// What kind of file the bytes are: a .ply says so in its first letters; a .spz is gzip.
const kindOf=u8=>u8[0]===0x70&&u8[1]===0x6c&&u8[2]===0x79?'ply':u8[0]===0x1f&&u8[1]===0x8b?'spz':'splat';
export function world(holder,b,w,h){const rows=(b.rows||[]).filter(r=>r[w.src]!==null&&r[w.src]!==undefined&&h.show(r[w.src])!=='').slice(0,2);if(!rows.length)return say(holder,'Nothing here.');
 for(const r of rows){const wrap=document.createElement('div');wrap.className='docwrap';holder.appendChild(wrap);if(w.title){const t=document.createElement('b');t.textContent=h.show(r[w.title]);wrap.appendChild(t);}
  const box=document.createElement('div');box.className='spacebox';wrap.appendChild(box);const W=box.clientWidth||720,H=box.clientHeight||440;
  const renderer=new THREE.WebGLRenderer({antialias:false,alpha:true});renderer.setPixelRatio(Math.min(1.5,window.devicePixelRatio||1));renderer.setSize(W,H);box.appendChild(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(55,W/H,.01,1000);camera.position.set(0,.2,2.2);scene.add(new SparkRenderer({renderer}));
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.enableZoom=false;box.addEventListener('click',()=>{controls.enableZoom=true;});box.addEventListener('mouseleave',()=>{controls.enableZoom=false;});
  let away=0;const tick=()=>{if(!box.isConnected){if(++away>120){renderer.dispose();return;}setTimeout(tick,500);return;}away=0;controls.update();renderer.render(scene,camera);requestAnimationFrame(tick);};
  new ResizeObserver(()=>{const cw=box.clientWidth,ch=box.clientHeight;if(!cw||!ch)return;renderer.setSize(cw,ch);camera.aspect=cw/ch;camera.updateProjectionMatrix();}).observe(box);
  const note=document.createElement('p');note.className='muted';note.textContent='Loading the scene…';wrap.appendChild(note);
  const bytes=h.isUrl(r[w.src])?fetch(h.show(r[w.src])).then(x=>{if(!x.ok)throw new Error('not there');return x.arrayBuffer();}):h.bytesOf(b,r[w.src]).then(f=>f.blob.arrayBuffer());
  bytes.then(async buf=>{const u8=new Uint8Array(buf),mesh=new SplatMesh({fileBytes:u8,fileType:kindOf(u8)});await mesh.initialized;
   // scenes from cameras come with y down and z forward: turned to stand upright (unless the page says it already does)
   const up=w.upright===true||w.upright==='yes';if(!up)mesh.quaternion.set(1,0,0,0);scene.add(mesh);
   // looked at from outside its middle, at a distance that takes it in
   let bx=null;try{bx=mesh.getBoundingBox?mesh.getBoundingBox(true):null;}catch{bx=null;}
   if(bx&&isFinite(bx.min.x)&&isFinite(bx.max.x)){const mid=bx.getCenter(new THREE.Vector3()),size=bx.getSize(new THREE.Vector3()),far=Math.max(size.x,size.y,size.z)||1;if(!up){mid.y=-mid.y;mid.z=-mid.z;}
    controls.target.copy(mid);camera.position.set(mid.x+far*.15,mid.y+far*.2,mid.z+far*1.1);camera.near=far/500;camera.far=far*50;camera.updateProjectionMatrix();}
   const n=mesh.packedSplats&&mesh.packedSplats.numSplats||mesh.numSplats||0;note.textContent=(n?Number(n).toLocaleString('en-US')+' points · ':'')+'drag to turn, click then scroll to zoom';requestAnimationFrame(tick);})
   .catch(()=>{box.remove();note.textContent='This scene cannot be shown (a .spz or .ply file of Gaussian splats is shown).';});}}
