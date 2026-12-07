import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createRaceDay} from '../public/race-day.js';
import {bakeStatic} from '../public/scenery-batch.js';
import {COURSE_LENGTH} from '../public/race-rules.js';

function world(t,count=8){
  const materials=new Map(),day=createRaceDay(count,COURSE_LENGTH,color=>{if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color}));return materials.get(color);});
  t.after(()=>{day.dispose();for(const m of materials.values())m.dispose();});return day;
}
test('the race-day scene has greenery, stalls, stands and a batched animated crowd',t=>{
  const day=world(t);assert.ok(day.stats.stalls>=2);assert.ok(day.stats.stands>=2);assert.ok(day.stats.trees>30);assert.ok(day.stats.flowerBeds>16);assert.ok(day.stats.people>50);assert.ok(day.stats.walkers>5);
  assert.equal(day.crowd.children.length,6);assert.ok(day.crowd.children.every(mesh=>mesh.isInstancedMesh));
  day.root.updateMatrixWorld(true);
  const before=day.crowd.children.map(mesh=>mesh.instanceMatrix.array.slice());day.update(1,15);
  assert.ok(day.crowd.children.some((mesh,i)=>mesh.instanceMatrix.array.some((value,j)=>value!==before[i][j])));
  for(const mesh of day.crowd.children)assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  const held=day.crowd.children[0].instanceMatrix.array.slice();day.update(2,15,true);assert.deepEqual(day.crowd.children[0].instanceMatrix.array,held);
});
test('greenery and fairground props keep the close camera view clear',t=>{
  const day=world(t),lane=-(8-1)/2*2.9;day.root.updateMatrixWorld(true);
  for(const z of [0,50,140,280,COURSE_LENGTH-100])for(const height of [.08,1.7,3.2]){
    const camera=new THREE.Vector3(lane-9,4.45,z-3.5),target=new THREE.Vector3(lane,height,z),direction=target.clone().sub(camera),distance=direction.length();
    const ray=new THREE.Raycaster(camera,direction.normalize(),0,distance-.1);
    assert.equal(ray.intersectObjects(day.root.children,true).length,0,`Camera obstructed at z=${z}, height=${height}`);
  }
});

test('race-day startup batches the real scenery without breaking geometry or animated spectators',t=>{
  for(const size of [2,4,8]){
    const day=world(t,size),crowd=day.crowd.children.map(mesh=>mesh.instanceMatrix.array.slice());
    let triangles=0;
    day.scenery.traverse(mesh=>{if(mesh.isMesh)triangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3;});
    bakeStatic(day.scenery);
    let batchedTriangles=0;
    for(const mesh of day.scenery.children){
      assert.ok(mesh.geometry?.attributes.position,`Missing geometry after batching ${size} racers`);
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      mesh.geometry.computeBoundingSphere();assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius));
      batchedTriangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3;
    }
    assert.equal(batchedTriangles,triangles,'All scenery must survive batching');
    assert.ok(day.scenery.children.length<60,'Static scenery stays batched for rendering');
    day.update(1,15);
    assert.ok(day.crowd.children.some((mesh,i)=>mesh.instanceMatrix.array.some((value,j)=>value!==crowd[i][j])));
  }
});
