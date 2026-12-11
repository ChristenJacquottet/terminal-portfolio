// Build an editor-friendly copy of the approved fit. Run from the repository root.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, mergeDocuments, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { zipSync, strToU8 } from 'three/examples/jsm/libs/fflate.module.js';
import sharp from 'sharp';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const model = await io.read('public/models/expedition-period.glb');
const skin = await io.read('public/models/kharkovchanka.glb');
for (const doc of [model, skin]) {
  doc.disposeExtension('EXT_meshopt_compression');
  await doc.transform(dequantize());
}
for (const texture of skin.getRoot().listTextures()) {
  texture.setImage(await sharp(texture.getImage()).png().toBuffer()).setMimeType('image/png');
}
skin.disposeExtension('EXT_texture_webp');

// The viewer cuts four swatches out of this atlas. Embed the same tile size and
// repetition in UV0 for editors; UV1 continues to carry local ambient occlusion.
const atlas = 'public/textures/half/cabin-surfaces.webp';
const half = (await sharp(atlas).metadata()).width / 2;
const tiles = {paint:[0,0], timber:[0,1], textile:[1,0], coverlet:[1,0], hide:[1,1]};
for (const mat of model.getRoot().listMaterials()) {
  const name = mat.getName();
  if (!tiles[name]) continue;
  const [col,row] = tiles[name];
  let tile = sharp(atlas).extract({left:col*half+4,top:row*half+4,width:half-8,height:half-8}).resize(256,256);
  if (name === 'coverlet') {
    const paths = [];
    for (let y=-32; y<=256; y+=32) for (let x=-32; x<=256; x+=32) {
      const left = x + ((y/32)%2)*16;
      paths.push('M'+left+' '+(y+12)+'h8v-8h16v16h-8v-8');
    }
    const motif = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path d="'+paths.join(' ')+'" fill="none" stroke="#513b2d" stroke-opacity=".77" stroke-width="2.3"/></svg>';
    tile = tile.composite([{input:Buffer.from(motif)}]);
  }
  mat.setBaseColorTexture(model.createTexture(name).setImage(await tile.png().toBuffer()).setMimeType('image/png'));
}
const scaledUVs = new Set();
for (const mesh of model.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
  const uv = primitive.getAttribute('TEXCOORD_0');
  if (!primitive.getMaterial().getBaseColorTexture() || !uv || scaledUVs.has(uv)) continue;
  const data = uv.getArray();
  for (let i=0; i<data.length; i+=2) {
    data[i] = (data[i]*10-5)/.42;
    // CanvasTexture is flipped vertically in the viewer; embedded glTF images are top-down.
    data[i+1] = 1-(data[i+1]*10-5)/.42;
  }
  scaledUVs.add(uv);
}
const scene = model.getRoot().listScenes()[0].setName('Kharkovchanka | expedition fit');
const interior = model.createNode('Expedition interior').setTranslation([0,2.04,0]);
for (const node of scene.listChildren()) interior.addChild(node);
scene.addChild(interior);
const imported = mergeDocuments(model, skin).get(skin.getRoot().listScenes()[0]);
const exterior = model.createNode('Exterior | Snupp').setRotation([0,-Math.SQRT1_2,0,Math.SQRT1_2]);
for (const node of imported.listChildren()) exterior.addChild(node);
imported.dispose();
scene.addChild(exterior);
const bounds = getBounds(exterior);
const scale = 8.5/(bounds.max[0]-bounds.min[0]);
exterior.setScale([scale,scale,scale]);
const {min,max} = getBounds(exterior);
exterior.setTranslation([-(min[0]+max[0])/2,-min[1],-(min[2]+max[2])/2]);
const credit = await readFile('public/models/kharkovchanka.LICENSE.txt','utf8');
exterior.setExtras({attribution:credit});
model.getRoot().setDefaultScene(scene);
await model.transform(unpartition());
const archive = zipSync({
  'Kharkovchanka.glb': await io.writeBinary(model),
  'Repository-license.txt': new Uint8Array(await readFile('LICENSE')),
  'Exterior-credit.txt': strToU8(credit),
  'Readme.txt': strToU8('First-generation Kharkovchanka, expedition reconstruction\n\nImport the GLB in metres. Hide the Exterior group, then the roof meshes under Expedition interior to see inside. The cab berths are fitted. The cutaway planes and studio lights belong to the web viewer.\n\nBlender sources, references and historical baseline:\nhttps://github.com/ChristenJacquottet/terminal-portfolio/tree/4cac46b8d3fb740bd7f2234cddbe25996a7872c0\n'),
}, {level:6,mtime:new Date(2000,0,1)});
await mkdir('public/downloads',{recursive:true});
await writeFile('public/downloads/kharkovchanka-expedition.zip',archive);
console.log('Wrote expedition archive ('+archive.length+' bytes).');
