import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import * as THREE from 'three';
import {applySceneTheme} from '../public/scene-theme.js';

const source=await readFile(new URL('../public/theme.js',import.meta.url),'utf8');
function page(saved,blocked=false){
  const window=new EventTarget(),document=new EventTarget(),button=new EventTarget(),attributes=new Map(),root={dataset:{}},writes=[];
  document.documentElement=root;
  document.querySelectorAll=()=>[button];document.querySelector=()=>null;
  button.setAttribute=(key,value)=>attributes.set(key,value);
  const localStorage={getItem(){if(blocked)throw Error('Storage blocked');return saved;},setItem(key,value){if(blocked)throw Error('Storage blocked');saved=value;writes.push([key,value]);}};
  class CustomEvent extends Event{constructor(type,options){super(type);this.detail=options.detail;}}
  runInNewContext(source,{document,window,localStorage,CustomEvent});
  return {window,document,button,attributes,root,writes};
}
test('theme loads before page content, toggles, persists across pages and follows another tab',()=>{
  const p=page('dark');assert.equal(p.root.dataset.theme,'dark');assert.equal(p.writes.length,0);
  p.document.dispatchEvent(new Event('DOMContentLoaded'));
  assert.equal(p.attributes.get('aria-pressed'),'true');
  let next;p.window.addEventListener('themechange',event=>{next=event.detail.theme;});
  p.button.dispatchEvent(new Event('click'));
  assert.equal(next,'light');assert.equal(p.attributes.get('aria-pressed'),'false');
  assert.deepEqual(p.writes,[['typegoda-theme','light']]);
  assert.equal(page(p.writes[0][1]).root.dataset.theme,'light');
  p.window.dispatchEvent(Object.assign(new Event('storage'),{key:'typegoda-theme',newValue:'dark'}));
  assert.equal(next,'dark');assert.equal(p.attributes.get('aria-pressed'),'true');assert.equal(p.writes.length,1);
});
test('blocked browser storage still allows day/night switching',()=>{
  const p=page(null,true);p.document.dispatchEvent(new Event('DOMContentLoaded'));
  assert.equal(p.root.dataset.theme,'light');p.button.dispatchEvent(new Event('click'));
  assert.equal(p.root.dataset.theme,'dark');assert.equal(p.attributes.get('aria-pressed'),'true');
});
test('night lighting restores daylight without replacing the scene or moving racers',()=>{
  const scene=new THREE.Scene();scene.background=new THREE.Color();scene.fog=new THREE.Fog(0xffffff,120,440);
  const skyLight=new THREE.HemisphereLight(),sun=new THREE.DirectionalLight(),renderer={toneMappingExposure:1};
  const horse=new THREE.Object3D();horse.position.set(2,0,145);scene.add(horse,skyLight,sun);
  const context={scene,renderer,skyLight,sun},children=[...scene.children],position=horse.position.clone();
  applySceneTheme(context,false);const daylight=scene.background.clone(),brightness=skyLight.intensity+sun.intensity;
  applySceneTheme(context,true);
  assert.notEqual(scene.background.getHex(),daylight.getHex());assert.ok(skyLight.intensity+sun.intensity<brightness);
  assert.ok(skyLight.intensity+sun.intensity>3,'Horses and the track remain lit at night');
  applySceneTheme(context,false);
  assert.equal(scene.background.getHex(),daylight.getHex());assert.equal(skyLight.intensity+sun.intensity,brightness);
  assert.deepEqual(scene.children,children);assert.deepEqual(horse.position,position);assert.equal(scene.fog.near,120);assert.equal(scene.fog.far,440);
});
