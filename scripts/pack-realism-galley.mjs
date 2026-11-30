import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, flatten, join, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [input, output] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

for (const phone of [false, true]) {
  const doc = await io.read(input);
  const root = doc.getRoot();
  const pot = root.listMaterials().find(m => m.getName() === 'camping_pot_1');
  const wood = root.listMaterials().find(m => m.getName() === 'timber');
  const size = phone ? 256 : 1024;
  const strip = size / 4;
  const color = pot.getBaseColorTexture();
  const potPixels = await sharp(color.getImage()).resize(size, size - strip, {fit:'fill'}).png().toBuffer();
  const grain = sharp(wood.getBaseColorTexture().getImage());
  const {width, height} = await grain.metadata();
  const woodPixels = await grain.extract({left:0,top:Math.floor(height*.36),width,height:Math.floor(height/4)})
    .resize(size,strip,{fit:'fill'}).png().toBuffer();
  const atlas = await sharp({create:{width:size,height:size,channels:3,background:'#886e53'}})
    .composite([{input:potPixels,left:0,top:0},{input:woodPixels,left:0,top:size-strip}])
    .webp({quality:phone ? 66 : 61, effort:6}).toBuffer();
  color.setImage(atlas).setMimeType('image/webp').setName('Cookpot and salvaged oak');
  wood.setBaseColorTexture(color);
  doc.createExtension(EXTTextureWebP).setRequired(true);

  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial();
    if (!mat.getNormalTexture()) prim.setAttribute('TANGENT',null);
    const ao = prim.getAttribute('TEXCOORD_1');
    // The second authored UV encodes a single accessibility sample per corner.
    // Bake this into the vertex tint before welding coplanar sketch geometry.
    const tint = prim.getAttribute('COLOR_0');
    if (ao && tint) {
      const value = [];
      for (let i=0; i<tint.getCount(); i++) {
        tint.getElement(i,value);
        const shade = .57 + .43 * ao.getElement(i,[])[0];
        for (let ch=0; ch<3; ch++) value[ch] *= shade;
        tint.setElement(i,value);
      }
    }
    prim.setAttribute('TEXCOORD_1',null);
    const uv = prim.getAttribute('TEXCOORD_0');
    if (mat === pot) {
      const remapped = uv.clone();
      for (let i=0; i<uv.getCount(); i++) {
        const [u,v] = uv.getElement(i,[]);
        remapped.setElement(i,[u, Math.max(.0005,Math.min(.9995,v))*.75]);
      }
      prim.setAttribute('TEXCOORD_1',remapped);
      pot.getBaseColorTextureInfo().setTexCoord(1);
    } else if (mat === wood) {
      // Fit each connected plank into a single grain strip without wrapping
      // across the pot texture. Source coordinates and axis projection are metres.
      for (let i=0; i<uv.getCount(); i++) {
        const [u,v] = uv.getElement(i,[]);
        uv.setElement(i,[u,.76+.22*(.5+.5*Math.sin(v*3.2))]);
      }
    } else {
      prim.setAttribute('TEXCOORD_0',null);
    }
  }
  for (const tex of new Set([pot.getNormalTexture(),pot.getMetallicRoughnessTexture(),pot.getOcclusionTexture()])) {
    if (!tex) continue;
    tex.setImage(await sharp(tex.getImage()).resize(phone ? 128 : 320).webp({quality:73,effort:6}).toBuffer());
    tex.setMimeType('image/webp');
  }
  await doc.transform(flatten(),join(),weld(),simplify({simplifier:MeshoptSimplifier,
    ratio:phone ? .66 : .87,error:.0006}),dedup(),prune(),meshopt({encoder:MeshoptEncoder,level:'high'}));
  await io.write(output + (phone ? '/galley-phone.glb' : '/galley.glb'),doc);
}
