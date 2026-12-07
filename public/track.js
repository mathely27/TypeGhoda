import * as THREE from 'three';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js';
import {createMountedRacer,loadRacerAssets} from './racer-model.js';
import {bakeStatic} from './scenery-batch.js';
import {OrbitControls} from './vendor/controls/OrbitControls.js';
import {PlayerMotion} from './horse-motion.js';
import {COURSE_LENGTH,courseLayout} from './race-rules.js';
import {createRaceDay} from './race-day.js';
import {applySceneTheme} from './scene-theme.js';
const canvas=document.querySelector('#track');
const colors=[0x9bea50,0x4de1ff,0xff6b73,0xffd354,0xc599ff,0xff9c58,0x6e93ff,0xf58cd3];
let state=null,myId='',previewSize=4,riders=[],template,racerAssets,lastTime=0,phase=0,lastRoom='';
let renderer,scene,camera,trackGroup,dust,finish,environment,orbit,sun,skyLight,raceDay;
let courseLength=COURSE_LENGTH,finishZ=courseLayout().finish;
let fieldView=false,manualCamera=false,followPoint=new THREE.Vector3(0,1.65,.7);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const materials=new Map();
function mat(c){if(!materials.has(c))materials.set(c,new THREE.MeshStandardMaterial({color:c,roughness:.88,flatShading:true}));return materials.get(c);}
function box(w,h,d,c,x=0,y=0,z=0,parent=scene){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(c));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function buildHorse(n,count){
  const visual=createMountedRacer(racerAssets,n),{root}=visual;
  const labelCanvas=document.createElement('canvas');labelCanvas.width=192;labelCanvas.height=48;const labelTexture=new THREE.CanvasTexture(labelCanvas);const label=new THREE.Sprite(new THREE.SpriteMaterial({map:labelTexture,transparent:true,depthTest:false}));label.position.set(0,3.05,-.2);label.scale.set(1.7,.43,1);root.add(label);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.55,.64,32),new THREE.MeshBasicMaterial({color:colors[n],transparent:true,opacity:.75,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.025;root.add(ring);
  const fadeMeshes=[];root.traverse(o=>{if(o.isMesh&&o!==ring){
    o.userData.fadeMaterials=(Array.isArray(o.material)?o.material:[o.material]).map(material=>({material,opacity:material.opacity,transparent:material.transparent,depthWrite:material.depthWrite}));fadeMeshes.push(o);
  }});
  root.position.set((n-(count-1)/2)*2.9,0,0);scene.add(root);
  return {...visual,ring,label,labelCanvas,labelText:'',z:0,motion:0,gait:0,stride:n*.17,travel:new PlayerMotion(),pace:0,fadeMeshes,opacity:1};
}
function rebuild(count){
  const course=courseLayout(state?.finishDistance),changed=course.length!==courseLength;
  courseLength=course.length;finishZ=course.finish;
  if(changed){buildEnvironment();camera.far=courseLength*2;camera.updateProjectionMatrix();orbit.maxDistance=courseLength*1.2;}
  for(const r of riders){scene.remove(r.root);r.mixer.stopAllAction();r.root.traverse(o=>{if(o.isSprite){o.material.map?.dispose();o.material.dispose();}else if(o.isMesh){o.skeleton?.dispose();if(!o.userData.sharedHorse)o.geometry?.dispose();if(o.userData.sharedHorse||o.userData.privateMaterial)for(const material of (Array.isArray(o.material)?o.material:[o.material]))material.dispose();}else if(o.isLine){o.geometry.dispose();o.material.dispose();}});}
  riders=Array.from({length:count},(_,i)=>buildHorse(i,count));
  buildTrack(count);resetCamera();
}
function buildTrack(count){
  if(raceDay){scene.remove(raceDay.root);raceDay.dispose();}
  if(trackGroup){scene.remove(trackGroup);trackGroup.traverse(o=>{if(o.isMesh)o.geometry.dispose();});}
  trackGroup=new THREE.Group();scene.add(trackGroup);const width=count*2.9+3;
  box(width,.18,courseLength,0xb6864d,0,-.13,courseLength/2-40,trackGroup);box(width+.5,.1,courseLength,0xe0b980,0,-.1,courseLength/2-40,trackGroup);
  box(width,.19,courseLength,0xb98a53,0,-.09,courseLength/2-40,trackGroup);
  for(let lane=1;lane<count;lane++){const x=(lane-count/2)*2.9;for(let z=-40;z<courseLength-40;z+=8)box(.07,.015,2.6,0xe8c992,x,.02,z,trackGroup);}
  for(const side of [-1,1]){const x=side*(width/2+.5);for(let z=-40;z<courseLength-40;z+=8){box(.18,1.35,.18,0xffedcb,x,.65,z,trackGroup);box(.13,.16,8,0xf6e5bd,x,.65,z+4,trackGroup);box(.13,.16,8,0xf6e5bd,x,1.17,z+4,trackGroup);}box(.3,.1,courseLength,0x6b9f48,x,0,courseLength/2-40,trackGroup);}
  for(let x=-width/2;x<width/2;x+=.65)for(let z=0;z<3;z++){box(.65,.025,.55,(Math.round(x/.65)+z)%2?0xfff1d4:0x293b3a,x,.035,finishZ+z*.55,trackGroup);}
  finish=new THREE.Group();trackGroup.add(finish);for(const x of [-width/2,width/2])box(.32,6,.32,0xf4e5cb,x,3,finishZ+1,finish);box(width+.4,1,.35,0x1d3e3b,0,5.8,finishZ+1,finish);
  for(let i=0;i<count*4;i++)box(.6,.35,.37,i%2?0xffe398:0x3c6454,-width/2+.5+i*.65,5.8,finishZ+1,finish);
  for(const z of [-4,-2])box(width,.02,.16,0xf8e8c9,0,.03,z,trackGroup);
  const lamp=box(width+1,.4,.25,0x263b44,0,5.7,-3,trackGroup);for(const x of [-width/2,width/2])box(.2,5.8,.2,0xf4e1b6,x,2.9,-3,trackGroup);
  for(let i=0;i<4;i++){const sphere=new THREE.Mesh(new THREE.SphereGeometry(.16,8,6),mat(i<2?0xf5ae53:0x9fe66b));sphere.position.set((i-1.5)*.8,5.7,-3.2);trackGroup.add(sphere);}
  bakeStatic(trackGroup);
  raceDay=createRaceDay(count,courseLength,mat);bakeStatic(raceDay.scenery);scene.add(raceDay.root);
}
function tree(x,z,n){const group=new THREE.Group();environment.add(group);group.position.set(x,0,z);box(.4,2,.4,0x80583a,0,1,0,group);for(let i=0;i<3;i++){const mesh=new THREE.Mesh(new THREE.ConeGeometry(1.9-i*.35,2.5,5),mat([0x4d8851,0x58994c,0x6eae54][i]));mesh.position.y=2.1+i*.8;mesh.castShadow=true;group.add(mesh);}group.scale.setScalar(.85+(n%4)*.18);}
function buildEnvironment(){
  if(environment){scene.remove(environment);environment.traverse(o=>{if(o.isMesh)o.geometry.dispose();});}
  environment=new THREE.Group();scene.add(environment);
  box(700,.3,courseLength+400,0x65a44a,0,-.4,courseLength/2,environment);
  // Leave a clear corridor for the close camera beside the widest race field.
  for(let n=0;n<Math.ceil(courseLength/9)*2;n++){const side=n%2?1:-1;tree(side*(40+n%6*3),-35+Math.floor(n/2)*9,n);}
  for(let i=0;i<56;i++){const hill=new THREE.Mesh(new THREE.ConeGeometry(18+i%3*8,20+i%4*8,5),mat(i%2?0x6c9865:0x81ad79));hill.position.set((i%2?-1:1)*(55+i%4*15),7,20+Math.floor(i/2)*50);environment.add(hill);}
  for(let i=0;i<44;i++){const cloud=new THREE.Group();for(let k=0;k<3;k++)box(5+k,1.6,3,0xf1f5df,k*3,0,k%2,cloud);cloud.position.set((i%2?-1:1)*(26+i*3),19+i%3*4,-10+i*32);environment.add(cloud);}
  bakeStatic(environment);
}
function init(){
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  scene=new THREE.Scene();scene.background=new THREE.Color(0x9ed8e8);scene.fog=new THREE.Fog(0xafdce4,120,440);camera=new THREE.PerspectiveCamera(43,1,.1,courseLength*2);
  skyLight=new THREE.HemisphereLight(0xf0faff,0x52713b,2.5);scene.add(skyLight);sun=new THREE.DirectionalLight(0xffefd2,3.2);sun.position.set(-30,55,-20);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-35,right:35,top:100,bottom:-25,near:1,far:180});sun.shadow.bias=-.001;scene.add(sun);
  const theme=()=>applySceneTheme({scene,renderer,skyLight,sun},document.documentElement.dataset.theme==='dark');theme();window.addEventListener('themechange',theme);
  buildEnvironment();
  const dustGeo=new THREE.BufferGeometry(),dustPositions=new Float32Array(180*3);dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xf3d9a8,size:.13,transparent:true,opacity:.65}));scene.add(dust);
  orbit=new OrbitControls(camera,canvas);orbit.enableDamping=true;orbit.dampingFactor=.09;orbit.minDistance=7;orbit.maxDistance=courseLength*1.2;orbit.minPolarAngle=.12;orbit.maxPolarAngle=Math.PI*.47;orbit.rotateSpeed=.65;orbit.zoomSpeed=.8;orbit.enablePan=true;orbit.target.copy(followPoint);
  orbit.addEventListener('start',()=>{manualCamera=true;});
  document.getElementById('viewBtn').addEventListener('click',()=>{fieldView=false;document.getElementById('fieldBtn').setAttribute('aria-pressed','false');resetCamera();});
  document.getElementById('fieldBtn').addEventListener('click',()=>{fieldView=!fieldView;document.getElementById('fieldBtn').setAttribute('aria-pressed',String(fieldView));resetCamera();});
  new ResizeObserver(()=>resize()).observe(canvas.parentElement);resize();
}
function resize(){if(!renderer)return;const {width,height}=canvas.parentElement.getBoundingClientRect();renderer.setSize(width,height,false);camera.aspect=width/Math.max(height,1);camera.updateProjectionMatrix();if(orbit&&!manualCamera)resetCamera();}
export function setTrackState(next,id){state=next;myId=id;const signature=next?next.room+':'+next.finishDistance+':'+next.riders.map(r=>r.id).join(','):'';if(template&&((next&&signature!==lastRoom)||(!next&&lastRoom))){lastRoom=signature;rebuild(next?.riders.length||previewSize);}if(next){const now=performance.now();riders.forEach((r,n)=>{if(next.riders[n])r.travel.push(next.riders[n],next.serverNow,now);});}}
export function setPreviewSize(count){previewSize=count;if(template&&!state)rebuild(count);}
export function noteTrackInput(correct){focusedRider()?.travel.input(performance.now(),correct);}
export const trackReady=(async()=>{try{init();racerAssets=await loadRacerAssets(new GLTFLoader());template=racerAssets[0].scene;rebuild(state?.riders.length||previewSize);requestAnimationFrame(render);return true;}catch(error){console.error('3D scene failed',error);canvas.setAttribute('aria-label','3D renderer unavailable. WebGL is required.');throw error;}})();
function resetCamera(){
  if(!camera||!orbit)return;manualCamera=false;const n=riders.length||4,me=focusedRider(),zs=riders.map(r=>r.z),min=zs.length?Math.min(...zs):0,max=zs.length?Math.max(...zs):0;
  if(fieldView){
    followPoint.set(0,1.65,(min+max)/2);orbit.target.copy(followPoint);
    const fit=Math.max(n*2.1,(max-min)*.85,20);camera.position.copy(orbit.target).add(new THREE.Vector3(.65,.85,-1).normalize().multiplyScalar(fit));
  }else{
    // A close, low side view follows this player's lane, even in an eight-rider race.
    const x=me?.root.position.x||0,z=me?.z||0,side=x>0?1:-1,narrow=Math.max(1,.75/camera.aspect);
    followPoint.set(x,1.65,z+.7);orbit.target.copy(followPoint);
    camera.position.copy(followPoint).add(new THREE.Vector3(side*7.2,2.5,-3.6).multiplyScalar(narrow));
  }
  orbit.update();
}
function focusedRider(){return riders.find((r,i)=>state?.riders[i]?.id===myId)||riders[0];}
function keepPlayerVisible(me,dt){
  if(!me)return;const focus=me.root.position.clone().add(new THREE.Vector3(0,1.7,.4)),ray=focus.clone().sub(camera.position),distance=ray.length();ray.normalize();
  for(const r of riders){
    const offset=r.root.position.clone().add(new THREE.Vector3(0,1.7,.4)).sub(camera.position),along=offset.dot(ray);
    const obscures=!fieldView&&r!==me&&along>0&&along<distance-1&&offset.addScaledVector(ray,-along).length()<2.1;
    r.opacity+=((obscures ? .18 : 1)-r.opacity)*(1-Math.exp(-dt*12));if(r.opacity>.995)r.opacity=1;
    for(const mesh of r.fadeMeshes)for(const base of mesh.userData.fadeMaterials){const m=base.material,faded=r.opacity<1,transparent=base.transparent||faded;m.opacity=base.opacity*r.opacity;if(m.transparent!==transparent){m.transparent=transparent;m.needsUpdate=true;}m.depthWrite=base.depthWrite&&!faded;}
  }
}
function updateLabel(r,data,n){
  const label=data?.id===myId||!state&&n===0?'YOU':data?.bot?data.name:state?data?.name||'Rider':'CPU '+(n+1);if(r.labelText===label)return;r.labelText=label;const c=r.labelCanvas.getContext('2d');c.clearRect(0,0,192,48);c.fillStyle=data?.id===myId?'#84c64fee':'#162e3be6';c.fillRect(0,0,192,48);c.strokeStyle='#f1f5d1';c.lineWidth=3;c.strokeRect(2,2,188,44);c.font='bold 25px monospace';c.textAlign='center';c.fillStyle=data?.id===myId?'#112418':'#fff6d2';c.fillText(label.slice(0,12).toUpperCase(),96,33);r.label.material.map.needsUpdate=true;
}
function render(ms){
  const dt=Math.min(.05,(ms-lastTime)/1000||.016);lastTime=ms;phase+=dt;
  riders.forEach((r,n)=>{
    const data=state?.riders[n];r.travel.update(ms,dt,state?.status==='racing');r.z=r.travel.position;r.root.position.z=r.z;
    // Leg cycles follow visible travel, including the final braking steps.
    const blend=1-Math.exp(-dt*(r.travel.speed===0?24:10));r.pace+=(r.travel.speed-r.pace)*blend;
    const active=Math.min(1,r.travel.speed/1.5),gait=THREE.MathUtils.smoothstep(r.pace,6,17);
    r.motion+=(active-r.motion)*blend;r.gait+=(gait-r.gait)*blend;
    r.walk.setEffectiveWeight(r.motion*(1-r.gait));r.gallop.setEffectiveWeight(r.motion*r.gait);r.idle.setEffectiveWeight(1-r.motion);
    r.stride+=dt*Math.min(3.6,.9+r.pace*.075)*r.motion;
    r.walk.time=(r.stride%1)*r.walk.getClip().duration;r.gallop.time=(r.stride%1)*r.gallop.getClip().duration;r.mixer.update(dt);
    r.updateRider(r.stride,r.motion,r.gait,reduce);
    const own=r===focusedRider();r.ring.material.opacity=own ? .95 : .4;r.ring.visible=own||fieldView;r.label.visible=own||fieldView;updateLabel(r,data,n);
  });
  const me=focusedRider(),myZ=me?.z||0,zs=riders.map(r=>r.z),min=Math.min(...zs),max=Math.max(...zs);
  const targetFollow=new THREE.Vector3(fieldView?0:me?.root.position.x||0,1.65,fieldView?(min+max)/2:myZ+.7);
  const nextFollow=followPoint.clone().lerp(targetFollow,1-Math.exp(-dt*(camera.aspect<1.25?18:10)));
  // Keep a little forward movement visible, but never let it leave a narrow screen.
  if(!fieldView)nextFollow.z=Math.max(nextFollow.z,targetFollow.z-(camera.aspect<1.25?.8:2));
  const delta=nextFollow.clone().sub(followPoint);camera.position.add(delta);orbit.target.add(delta);followPoint.copy(nextFollow);
  if(fieldView){const fit=Math.max(riders.length*2.1,(max-min)*.85,20),offset=camera.position.clone().sub(orbit.target);if(offset.length()<fit)camera.position.copy(orbit.target).add(offset.setLength(THREE.MathUtils.lerp(offset.length(),fit,dt*3)));}
  const viewDistance=camera.position.distanceTo(orbit.target);scene.fog.near=Math.max(120,viewDistance*.75);scene.fog.far=Math.max(440,viewDistance*2.5);
  orbit.update();keepPlayerVisible(me,dt);raceDay?.update(phase,myZ,reduce);sun.position.set(-30,55,myZ-20);sun.target.position.set(0,0,myZ+10);sun.target.updateMatrixWorld();
  const positions=dust.geometry.attributes.position.array;for(let i=0;i<180;i++){const n=i%Math.max(riders.length,1),r=riders[n],moving=(r?.pace||0)>1&&(r?.motion||0)>.1;const life=(phase*(moving?2:.05)+i*.037)%1;positions[i*3]=(r?.root.position.x||0)+Math.sin(i*12.3)*.7;positions[i*3+1]=moving?life*.6:-2;positions[i*3+2]=(r?.z||0)-1-life*4;}dust.geometry.attributes.position.needsUpdate=true;
  renderer.render(scene,camera);requestAnimationFrame(render);
}
