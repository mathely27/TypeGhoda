import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from '../public/vendor/loaders/GLTFLoader.js';
import {createMountedRacer,loadRacerAssets} from '../public/racer-model.js';

// Decode the real embedded GLBs. Image pixels need a browser; Node substitutes
// bitmap allocation while retaining their material/texture links and real rigs.
const savedSelf=globalThis.self,savedBitmap=globalThis.createImageBitmap;
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1024,height:1024,close(){}});
let assets;
try{
  const loader=new GLTFLoader();assets=await Promise.all(['horse','rider','saddle'].map(async name=>{
    const b=await readFile(new URL('../public/assets/'+name+'.glb',import.meta.url));
    return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  }));
}finally{if(savedSelf===undefined)delete globalThis.self;else globalThis.self=savedSelf;if(savedBitmap===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=savedBitmap;}

test('downloaded racers have embedded textures, finite skin weights and complete gait animations',()=>{
  assert.deepEqual(assets[0].animations.map(clip=>clip.name).sort(),['Gallop','Idle','Walk']);
  for(const asset of assets){
    let textured=0;
    asset.scene.traverse(mesh=>{
      if(!mesh.isMesh)return;
      for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(material.map)textured++;
      for(const name of ['position','normal','skinWeight'])if(mesh.geometry.attributes[name])assert.ok(mesh.geometry.attributes[name].array.every(Number.isFinite));
      if(mesh.isSkinnedMesh){const weights=mesh.geometry.attributes.skinWeight;for(let i=0;i<weights.count;i++)assert.ok(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)<.001);}
    });
    assert.ok(textured>0,'The original coat, clothing and skin textures must load');
  }
});
test('riders stay mounted during every gait and eight racers have independent rigs',()=>{
  const racers=Array.from({length:8},(_,i)=>createMountedRacer(assets,i)),first=racers[0];
  assert.notEqual(first.horse.getObjectByName('spine_2'),racers[1].horse.getObjectByName('spine_2'));
  const localSeat=first.seat.position.clone();
  for(const gait of ['idle','walk','gallop']){
    for(const name of ['idle','walk','gallop'])first[name].setEffectiveWeight(name===gait?1:0);
    const action=first[gait];
    for(let n=0;n<=8;n++){
      action.time=action.getClip().duration*n/8;first.mixer.update(0);first.updateRider(n/8,1,gait==='gallop'?1:0);
      assert.equal(first.seat.parent,first.horse.getObjectByName('spine_2'));assert.deepEqual(first.seat.position,localSeat);
      first.root.traverse(mesh=>{
        if(!mesh.isSkinnedMesh)return;mesh.skeleton.update();
        const p=new THREE.Vector3();for(let i=0;i<mesh.geometry.attributes.position.count;i+=37){mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);assert.ok(p.toArray().every(Number.isFinite));assert.ok(p.length()<6,'A posed limb must not stretch away from its racer');}
      });
      assert.ok(first.reins.geometry.attributes.position.array.every(Number.isFinite));
    }
  }
  const feet=['rider_foot_l','rider_foot_r'].map(name=>first.rider.getObjectByName(name).getWorldPosition(new THREE.Vector3()));
  assert.ok(feet[0].x>.3&&feet[1].x<-.3,'Feet must straddle the horse');
});
test('missing or stalled model downloads fail clearly instead of loading forever',async()=>{
  await assert.rejects(loadRacerAssets({loadAsync:()=>new Promise(()=>{})},15),/took too long/);
  await assert.rejects(loadRacerAssets({loadAsync:async()=>{throw new Error('Model not found');}},100),/Model not found/);
});
