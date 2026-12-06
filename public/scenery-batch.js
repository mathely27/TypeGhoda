import * as THREE from 'three';
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js';

// A shared colour does not guarantee compatible geometry: boxes have indices,
// while tree crowns do not, and flags do not have UVs. Keep those layouts apart.
export function bakeStatic(group){
  group.updateMatrixWorld(true);
  const inverse=new THREE.Matrix4().copy(group.matrixWorld).invert(),buckets=new Map(),originals=new Set(),meshes=[];
  group.traverse(o=>{
    if(!o.isMesh)return;
    const geometry=o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
    const attributes=Object.keys(geometry.attributes).sort().map(name=>{
      const a=geometry.attributes[name];return [name,a.array.constructor.name,a.itemSize,a.normalized,a.gpuType];
    });
    const layout=JSON.stringify([Boolean(geometry.index),attributes]);
    if(!buckets.has(o.material))buckets.set(o.material,new Map());
    const layouts=buckets.get(o.material);
    if(!layouts.has(layout))layouts.set(layout,[]);
    layouts.get(layout).push(geometry);originals.add(o.geometry);
  });
  for(const [material,layouts] of buckets)for(const geometries of layouts.values()){
    const combined=geometries.length===1?geometries[0]:mergeGeometries(geometries);
    // If a future asset cannot be merged, render its original pieces instead
    // of passing null to Mesh and preventing the entire race from loading.
    for(const geometry of combined?[combined]:geometries){
      const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;mesh.receiveShadow=true;meshes.push(mesh);
    }
    if(combined&&geometries.length>1)for(const geometry of geometries)geometry.dispose();
  }
  group.clear();group.add(...meshes);for(const geometry of originals)geometry.dispose();
}
