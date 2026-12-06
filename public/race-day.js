import * as THREE from 'three';

// The fairground is procedural and bundled with the game. Static details are
// merged by track.js; the whole crowd uses six instanced draw calls.
export function createRaceDay(count,length,material){
  const root=new THREE.Group(),scenery=new THREE.Group(),crowd=new THREE.Group();root.add(scenery,crowd);
  const edge=(count*2.9+3)/2,people=[],ownedMaterials=new Set();
  const stats={stalls:0,stands:0,trees:0,flowerBeds:0,people:0,walkers:0};
  const shirts=[0xdd5c45,0x467fc3,0xf2bd47,0x7e62a5,0x3e9975,0xe987a5,0xf2e2bd];
  const skins=[0xf1c397,0xd9a276,0xb97b53,0x8b573d],greens=[0x397638,0x4c913b,0x63a449,0x77b753];
  const random=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
  function box(w,h,d,color,x,y,z,parent=scenery){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material(color));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  function sphere(radius,color,x,y,z,parent=scenery){
    const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(radius,1),material(color));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  function wire(a,b,parent=scenery){
    const delta=new THREE.Vector3().subVectors(b,a),mesh=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,delta.length(),4),material(0x665948));
    mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());parent.add(mesh);
  }
  const flags=shirts.slice(0,6).map(color=>{const m=material(color).clone();m.side=THREE.DoubleSide;ownedMaterials.add(m);return m;});
  function bunting(side,z){
    const x=side*(edge+8.5),span=13;
    for(const dz of [0,span])box(.1,3.8,.1,0x7d634b,x,1.9,z+dz);
    wire(new THREE.Vector3(x,3.7,z),new THREE.Vector3(x,3.7,z+span));
    for(let i=0;i<15;i++){
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,0,0,.6,0,-.65,.3],3));geometry.computeVertexNormals();
      const flag=new THREE.Mesh(geometry,flags[i%flags.length]);flag.position.set(x,3.65-Math.sin(i/14*Math.PI)*.18,z+.4+i*.82);scenery.add(flag);
    }
  }
  function tree(x,z,seed){
    const scale=.85+random(seed)*.55,tree=new THREE.Group();tree.position.set(x,0,z);tree.scale.setScalar(scale);scenery.add(tree);stats.trees++;
    box(.36,2.5,.36,0x76523a,0,1.25,0,tree);
    const crown=sphere(1.65,greens[seed%greens.length],0,3.3,0,tree);crown.scale.set(1.1,1.15,1);
    sphere(1.2,greens[(seed+1)%greens.length],-.95,2.9,.3,tree);sphere(1.3,greens[(seed+2)%greens.length],.85,3.1,-.35,tree);
  }
  function flowerBed(side,z,seed){
    const x=side*(edge+1.05),bed=box(.95,.14,3.8,0x6b4933,x,.05,z);bed.receiveShadow=true;stats.flowerBeds++;
    for(let i=0;i<6;i++){
      const fx=x+(random(seed+i)-.5)*.55,fz=z-1.4+i*.52;
      box(.035,.3,.035,0x346a36,fx,.22,fz);
      const bloom=sphere(.14,[0xe9c74f,0xe9a0b3,0xe67549,0xb9b1e3][(seed+i)%4],fx,.39,fz);bloom.scale.y=.55;
    }
  }
  function stall(side,z,seed){
    const x=side*(edge+14),color=shirts[seed%shirts.length],shop=new THREE.Group();shop.position.set(x,0,z);scenery.add(shop);stats.stalls++;
    box(5,.18,4.5,0xb38759,0,.12,0,shop);
    for(const sx of [-2.3,2.3])for(const sz of [-1.9,1.9])box(.13,3,.13,0x735239,sx,1.6,sz,shop);
    box(.12,2.5,4,0xcda36b,side*2.3,1.4,0,shop);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(3.65,1.25,4),material(color));roof.rotation.y=Math.PI/4;roof.scale.z=.85;roof.position.y=3.65;roof.castShadow=true;shop.add(roof);
    for(let i=0;i<7;i++)box(.3,.42,.55,i%2?0xffedc5:color,-side*2.5,2.93,-1.65+i*.55,shop);
    box(.7,1.05,3.9,0x9c6b3e,-side*2, .7,0,shop);box(.95,.11,4.15,0xd8b584,-side*2,1.28,0,shop);
    for(let i=0;i<4;i++){
      box(.56,.45,.62,0xb78b51,-side*2,1.55,-1.25+i*.82,shop);
      for(let k=0;k<3;k++)sphere(.13,[0xde5b3c,0xe2b73e,0x709e3b][i%3],-side*2+(k-1)*.14,1.83,-1.25+i*.82,shop);
    }
    box(.8,.7,.8,0x9d713f,-side*3.1,.35,2,shop);box(.85,.1,.85,0xd1ac71,-side*3.1,.73,2,shop);
    // A vendor behind the counter faces the track with the spectators.
    people.push({x:x-side*.7,z,y:.2,side,seed:seed+501,walking:false,vendor:true});
  }
  function stand(side,z,seed){
    const x=side*(edge+12),stand=new THREE.Group();stand.position.set(x,0,z);scenery.add(stand);stats.stands++;
    for(let tier=0;tier<3;tier++){
      const sx=side*(tier-1)*1.15;
      box(1.2,.16,9.8,0xb58d58,sx,.3+tier*.45,0,stand);
      box(.22,.95+tier*.45,.22,0x795839,sx,(.95+tier*.45)/2,4.5,stand);box(.22,.95+tier*.45,.22,0x795839,sx,(.95+tier*.45)/2,-4.5,stand);
      for(let n=0;n<3;n++)people.push({x:x+sx,z:z-3+n*3,y:.35+tier*.45,side,seed:seed+tier*3+n+700,walking:false});
    }
    for(const dz of [-5.1,5.1])box(.16,4.7,.16,0x755b43,side*2.1,2.35,dz,stand);
    box(5,.17,11.2,shirts[seed%shirts.length],0,4.45,0,stand);
    for(let i=0;i<12;i++)box(.22,.4,.7,i%2?0xf9eacb:shirts[seed%shirts.length],-side*2.35,4.18,-4.9+i*.88,stand);
  }
  // A planted verge and a walking path run along both sides, outside the lanes.
  for(const side of [-1,1]){
    box(2.2,.055,length,0x4d913f,side*(edge+1.4),-.015,length/2-40);
    box(2,.025,length,0xc5b78a,side*(edge+5.7),-.015,length/2-40);
  }
  for(let zone=0,z=15;z<length-45;zone++,z+=70){
    for(const side of [-1,1]){
      for(let n=0;n<3;n++)people.push({x:side*(edge+2.5+random(zone+n)*.6),z:z-7+n*5,y:0,side,seed:zone*17+n+(side>0?5:0),walking:false});
      if(zone%2===0)people.push({x:side*(edge+5.5),z:z+14,y:0,side,seed:zone*23+(side>0?9:0),walking:true});
      if(zone%4===0)stand(side,z+3,zone+3);else if(zone%4===2)stall(side,z+3,zone+2);
      if(zone%2===0)bunting(side,z+23);
      flowerBed(side,z-17,zone+4);flowerBed(side,z+17,zone+7);
      for(let n=0;n<5;n++){
        const shrub=sphere(.55+random(zone+n)*.25,greens[(zone+n)%4],side*(edge+9+random(zone*5+n)*3),.45,z-24+n*10);shrub.scale.y=.7;
      }
      for(let n=0;n<3;n++)tree(side*(35+random(zone*7+n)*13),z-23+n*18,zone*3+n);
    }
  }
  // Low grass clumps and varied green patches break up the plain ground.
  for(let n=0;n<700;n++){
    const side=n%2?1:-1,z=-30+random(n+200)*length,x=side*(edge+.6+random(n+400)*3.2);
    for(let k=0;k<3;k++){const blade=box(.035,.2+random(n+k)*.2,.05,greens[(n+k)%4],x+(k-1)*.12,.12,z+(k%2)*.15);blade.rotation.z=(k-1)*.25;}
  }
  const n=people.length,white=material(0xffffff),dummy=new THREE.Object3D(),parent=new THREE.Matrix4(),local=new THREE.Matrix4(),position=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3(1,1,1);
  const parts={
    body:new THREE.InstancedMesh(new THREE.BoxGeometry(.44,.65,.3),white,n),
    head:new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.19,1),white,n),
    hair:new THREE.InstancedMesh(new THREE.BoxGeometry(.36,.1,.32),white,n),
    arms:new THREE.InstancedMesh(new THREE.BoxGeometry(.12,.56,.13),white,n*2),
    legs:new THREE.InstancedMesh(new THREE.BoxGeometry(.15,.62,.17),white,n*2),
    shoes:new THREE.InstancedMesh(new THREE.BoxGeometry(.18,.12,.29),white,n*2)
  };
  for(const mesh of Object.values(parts)){mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);crowd.add(mesh);}
  function part(mesh,index,x,y,z,rx=0,rz=0){
    dummy.position.set(x,y,z);dummy.rotation.set(rx,0,rz);dummy.updateMatrix();local.multiplyMatrices(parent,dummy.matrix);mesh.setMatrixAt(index,local);
  }
  function pose(person,i,time){
    const phase=person.seed*.81,walking=person.walking;
    const z=person.z+(walking?Math.sin(time*.16+phase)*5:0),stride=walking?Math.sin(time*4.5+phase)*.35:0;
    const bob=walking?Math.abs(Math.sin(time*4.5+phase))*.025:person.vendor?0:Math.max(0,Math.sin(time*3+phase))*.055;
    position.set(person.x,person.y+bob,z);rotation.setFromAxisAngle(new THREE.Vector3(0,1,0),walking?(Math.cos(time*.16+phase)>0?0:Math.PI):person.side>0?-Math.PI/2:Math.PI/2);parent.compose(position,rotation,scale);
    part(parts.body,i,0,1.04,0);part(parts.head,i,0,1.57,0);part(parts.hair,i,0,1.74,-.015);
    for(let side=0;side<2;side++){
      const s=side?1:-1,index=i*2+side,arm=walking?s*stride:person.vendor?s*.2:s*(2.2+Math.sin(time*3.5+phase+side*.5)*.5);
      const armRotation=new THREE.Matrix4().makeRotationZ(arm),armOffset=new THREE.Vector3(0,-.28,0).applyMatrix4(armRotation);
      part(parts.arms,index,s*.27+armOffset.x,1.3+armOffset.y,0,walking?-s*stride:0,arm);
      part(parts.legs,index,s*.12,.37,walking?Math.sin(s*stride)*.2:0,s*stride);part(parts.shoes,index,s*.12,.065,walking?Math.sin(s*stride)*.45:.06);
    }
  }
  for(let i=0;i<n;i++){
    const p=people[i],shirt=new THREE.Color(shirts[p.seed%shirts.length]),skin=new THREE.Color(skins[p.seed%skins.length]);
    parts.body.setColorAt(i,shirt);parts.head.setColorAt(i,skin);parts.hair.setColorAt(i,new THREE.Color(p.seed%3?0x49392d:0xd9a65c));
    for(let side=0;side<2;side++){parts.arms.setColorAt(i*2+side,skin);parts.legs.setColorAt(i*2+side,new THREE.Color(p.seed%2?0x35495e:0x64554a));parts.shoes.setColorAt(i*2+side,new THREE.Color(0x322d2b));}
    pose(p,i,0);
  }
  stats.people=n;stats.walkers=people.filter(p=>p.walking).length;
  function update(time,focusZ=0,reducedMotion=false){
    if(reducedMotion)return;
    for(let i=0;i<n;i++)if(Math.abs(people[i].z-focusZ)<140)pose(people[i],i,time);
    for(const mesh of Object.values(parts))mesh.instanceMatrix.needsUpdate=true;
  }
  function dispose(){
    const geometries=new Set();root.traverse(o=>{if(o.isMesh)geometries.add(o.geometry);});for(const geometry of geometries)geometry.dispose();for(const m of ownedMaterials)m.dispose();
  }
  return {root,scenery,crowd,update,dispose,stats};
}
