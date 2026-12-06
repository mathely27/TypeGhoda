// Change lighting in place so switching themes never reloads a race or its horses.
export function applySceneTheme({scene,renderer,skyLight,sun},dark){
  scene.background.set(dark?0x101e36:0x9ed8e8);
  scene.fog.color.set(dark?0x192c43:0xafdce4);
  skyLight.color.set(dark?0xb4cfff:0xf0faff);
  skyLight.groundColor.set(dark?0x345441:0x52713b);
  skyLight.intensity=dark?1.65:2.5;
  sun.color.set(dark?0xb8cbff:0xffefd2);
  sun.intensity=dark?1.9:3.2;
  renderer.toneMappingExposure=dark?1:1.1;
}
