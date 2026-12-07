# Third-party 3D assets

The runtime GLBs are stored with this game; players do not depend on an external model service. Retrieved December 7, 2026. File sizes and SHA-256 hashes are in [MODEL-SOURCES.json](MODEL-SOURCES.json).

## Horse: horse.glb

Original horse mesh, UVs and coat/mane textures: **Lyndon Daniels, Realtime Rancher's 3D Model Pack**, CC0 1.0 Universal.

- Artist listing and license: https://opengameart.org/content/realtime-ranchers-3d-model-pack
- Original source: https://opengameart.org/sites/default/files/LD_HorseRtime02.blend
- CC0: https://creativecommons.org/publicdomain/zero/1.0/

Adaptations: units and origin normalized, smooth shading, original colour/normal maps converted to glTF PBR and reduced to 1024px. The Mesh2Motion rig was fitted to this horse with anatomy-specific skin weights, retaining the artist's horse anatomy and UVs and keeping the sculpted muzzle rigid.

Rig and Idle/Walk/Gallop animations: **Scott Petrovic / Mesh2Motion**, CC0 1.0. Gallop is the source Run clip renamed.

- Project and art license: https://github.com/Mesh2Motion/mesh2motion-app#licenses
- Source animation file: https://github.com/Mesh2Motion/mesh2motion-app/blob/653a9698f5f315523072f1c3ff3496100401317b/static/animations/horse-animations.glb

## Human rider: rider.glb

**Microsoft Rocketbox, Male Adult 01**. Copyright (c) 2020 Microsoft. MIT License; the full required notice is included in [MICROSOFT-LICENSE.txt](MICROSOFT-LICENSE.txt).

- Project: https://github.com/microsoft/Microsoft-Rocketbox
- Original model and textures: https://github.com/microsoft/Microsoft-Rocketbox/tree/master/Assets/Avatars/Adults/Male_Adult_01
- License: https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md

Adaptations: original skeleton posed for riding with hands near the reins, bent knees and feet beside the horse. Textured skin/clothing converted from FBX/TGA to a self-contained GLB, with 1024px maps. Attachment bones renamed. The game attaches this model to the animated horse's spine.

## Saddle: saddle.glb

**Saddle Simple, Scott Petrovic / Mesh2Motion**, CC0 1.0. Original mesh and texture retained; fitted to the horse at runtime.

- Source: https://github.com/Mesh2Motion/mesh2motion-assets/blob/main/3d-models/mounts/Saddle_Simple.glb
- License: https://github.com/Mesh2Motion/mesh2motion-assets/blob/main/LICENSE

Track/scenery, attachments, rein curves and synthesized music/SFX are project code. Three.js and its addons are MIT licensed; see /vendor/THREE-LICENSE.txt.
