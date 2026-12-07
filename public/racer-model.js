import * as THREE from 'three';
import {clone as cloneSkeleton} from './vendor/utils/SkeletonUtils.js';

export async function loadRacerAssets(loader,timeoutMs=30000){
  let timer;
  try{
    return await Promise.race([
      Promise.all(['/assets/horse.glb','/assets/rider.glb','/assets/saddle.glb'].map(path=>loader.loadAsync(path))),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('3D models took too long to load. Please reload.')),timeoutMs);})
    ]);
  }finally{clearTimeout(timer);}
}

// All three meshes are downloaded artist-made assets. Poses, attachments and
// animation blending are controlled by the game.
export function createMountedRacer(assets,offset=0){
  const [horseAsset,riderAsset,saddleAsset]=assets,root=new THREE.Group();
  const horse=cloneSkeleton(horseAsset.scene),rider=cloneSkeleton(riderAsset.scene),saddle=saddleAsset.scene.clone(true);
  // Both artist assets are in metres. Keeping their real scale lets the rider
  // straddle the horse without stretching their legs or sinking into the coat.
  root.add(horse);root.updateMatrixWorld(true);
  const seat=new THREE.Group();seat.position.set(0,1.77,0);seat.add(rider);root.add(seat);
  const back=horse.getObjectByName('spine_2');
  if(!back)throw new Error('Horse model is missing its riding attachment.');
  root.updateMatrixWorld(true);back.attach(seat);
  // Fit the imported saddle under the rider's hips, keeping the sculpt intact.
  const bounds=new THREE.Box3().setFromObject(saddle),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  if(!(size.x>0))throw new Error('Saddle model is empty.');
  const scale=.75/size.x;saddle.scale.setScalar(scale);saddle.position.set(-center.x*scale,-bounds.max.y*scale,-center.z*scale);seat.add(saddle);
  const privateMaterials=new Map();
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    // Skeleton clones share immutable geometry and textures, but not fade state.
    mesh.userData.sharedHorse=true;mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
    const clone=material=>{if(!privateMaterials.has(material))privateMaterials.set(material,material.clone());return privateMaterials.get(material);};
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(clone):clone(mesh.material);
  });
  saddle.traverse(mesh=>{if(mesh.isMesh)for(const material of (Array.isArray(mesh.material)?mesh.material:[mesh.material])){material.color.setHex(0x76543a);material.roughness=.85;}});
  const mixer=new THREE.AnimationMixer(horse);
  const action=name=>{
    const clip=horseAsset.animations.find(clip=>clip.name===name);
    if(!clip)throw new Error('Horse model is missing '+name+' animation.');
    return mixer.clipAction(clip);
  };
  const idle=action('Idle'),walk=action('Walk'),gallop=action('Gallop');
  idle.play();for(const a of [walk,gallop]){a.play();a.setEffectiveWeight(0);a.setEffectiveTimeScale(0);}mixer.setTime(offset*.081);
  const hands=['rider_hand_l','rider_hand_r'].map(name=>rider.getObjectByName(name)),mouth=horse.getObjectByName('mouth'),spine=rider.getObjectByName('rider_spine');
  if(hands.some(hand=>!hand)||!mouth||!spine)throw new Error('Rider attachment points are missing.');
  const baseSpine=spine.quaternion.clone(),lean=new THREE.Quaternion(),axis=new THREE.Vector3(1,0,0);
  const points=new Float32Array(2*12*3),geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(points,3));
  const reins=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0x38291e}));root.add(reins);
  const a=new THREE.Vector3(),b=new THREE.Vector3(),p=new THREE.Vector3();
  function updateRider(stride,motion,gait,reducedMotion=false){
    spine.quaternion.copy(baseSpine).multiply(lean.setFromAxisAngle(axis,reducedMotion?0:Math.sin(stride*Math.PI*4)*.018*motion*(.5+gait)));
    root.updateMatrixWorld(true);
    for(let side=0;side<2;side++){
      root.worldToLocal(hands[side].getWorldPosition(a));root.worldToLocal(mouth.getWorldPosition(b));b.x+=(side?-.1:.1);
      for(let i=0;i<6;i++)for(let end=0;end<2;end++){
        const t=(i+end)/6;p.lerpVectors(a,b,t);p.y-=Math.sin(t*Math.PI)*.12;p.toArray(points,(side*12+i*2+end)*3);
      }
    }
    geometry.attributes.position.needsUpdate=true;geometry.computeBoundingSphere();
  }
  updateRider(0,0,0);
  return {root,horse,rider,mixer,gallop,walk,idle,saddle,seat,reins,updateRider};
}
