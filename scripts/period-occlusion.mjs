// Index a common ramp with the per-corner accessibility Blender baked in TEXCOORD_1.
// This produces standard glTF occlusion without changing the painted or textile albedo.
import { NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
const io = new NodeIO(), path = process.argv[2];
const doc = await io.read(path);
const pixels = Buffer.from(Array.from({length:256}, (_,i)=>i));
const image = await sharp(pixels,{raw:{width:256,height:1,channels:1}}).png().toBuffer();
const texture = doc.createTexture('Local occlusion').setImage(image).setMimeType('image/png');
for (const mesh of doc.getRoot().listMeshes()) {
  for (const primitive of mesh.listPrimitives()) {
    if (!primitive.getAttribute('TEXCOORD_1')) throw new Error('Missing baked occlusion UVs on '+mesh.getName());
    const mat=primitive.getMaterial();
    mat.setOcclusionTexture(texture);
    mat.getOcclusionTextureInfo().setTexCoord(1).setWrapS(33071).setWrapT(33071);
  }
}
await io.write(path,doc);
