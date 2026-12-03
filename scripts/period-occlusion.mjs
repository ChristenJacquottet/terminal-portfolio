// Index a common ramp with the per-corner accessibility Blender baked in TEXCOORD_1.
// This produces standard glTF occlusion without changing the painted or textile albedo.
import { NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
const io = new NodeIO().registerExtensions([EXTTextureWebP]), path = process.argv[2];
const doc = await io.read(path);
const pixels = Buffer.from(Array.from({length:256}, (_,i)=>i));
const image = await sharp(pixels,{raw:{width:256,height:1,channels:1}}).png().toBuffer();
const texture = doc.createTexture('Local occlusion').setImage(image).setMimeType('image/png');
for (const mesh of doc.getRoot().listMeshes()) {
  for (const primitive of mesh.listPrimitives()) {
    if (!primitive.getAttribute('TEXCOORD_1')) throw new Error('Missing baked occlusion UVs on '+mesh.getName());
    const room = mesh.getName().split('__')[0];
    let mat = primitive.getMaterial();
    if (['airlock-checklist','repair-galley-note','repair-log','core-charge-note'].includes(room)) {
      doc.createExtension(EXTTextureWebP).setRequired(true);
      const raster = await readFile(new URL('../art/field-notes/' + room + '.webp', import.meta.url));
      const page = doc.createTexture(room).setImage(raster).setMimeType('image/webp');
      mat = doc.createMaterial('Marker on paper').setBaseColorTexture(page)
        .setMetallicFactor(0).setRoughnessFactor(.91).setAlphaMode('MASK').setAlphaCutoff(.44);
      primitive.setMaterial(mat).setAttribute('COLOR_0',null);
    }
    mat.setOcclusionTexture(texture);
    mat.getOcclusionTextureInfo().setTexCoord(1).setWrapS(33071).setWrapT(33071);
  }
}
await io.write(path,doc);
