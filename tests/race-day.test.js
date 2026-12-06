import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createRaceDay} from '../public/race-day.js';

function world(t,count=8){
  const materials=new Map(),day=createRaceDay(count,2200,color=>{if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color}));return materials.get(color);});
  t.after(()=>{day.dispose();for(const m of materials.values())m.dispose();});return day;
}
test('the race-day scene has greenery, stalls, stands and a batched animated crowd',t=>{
  const day=world(t);assert.ok(day.stats.stalls>=8);assert.ok(day.stats.stands>=8);assert.ok(day.stats.trees>100);assert.ok(day.stats.flowerBeds>60);assert.ok(day.stats.people>200);assert.ok(day.stats.walkers>10);
  assert.equal(day.crowd.children.length,6);assert.ok(day.crowd.children.every(mesh=>mesh.isInstancedMesh));
  day.root.updateMatrixWorld(true);
  const before=day.crowd.children.map(mesh=>mesh.instanceMatrix.array.slice());day.update(1,15);
  assert.ok(day.crowd.children.some((mesh,i)=>mesh.instanceMatrix.array.some((value,j)=>value!==before[i][j])));
  for(const mesh of day.crowd.children)assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  const held=day.crowd.children[0].instanceMatrix.array.slice();day.update(2,15,true);assert.deepEqual(day.crowd.children[0].instanceMatrix.array,held);
});
test('greenery and fairground props keep the close camera view clear',t=>{
  const day=world(t),lane=-(8-1)/2*2.9;day.root.updateMatrixWorld(true);
  for(const z of [0,50,140,280,700])for(const height of [.08,1.7,3.2]){
    const camera=new THREE.Vector3(lane-9,4.45,z-3.5),target=new THREE.Vector3(lane,height,z),direction=target.clone().sub(camera),distance=direction.length();
    const ray=new THREE.Raycaster(camera,direction.normalize(),0,distance-.1);
    assert.equal(ray.intersectObjects(day.root.children,true).length,0,`Camera obstructed at z=${z}, height=${height}`);
  }
});
