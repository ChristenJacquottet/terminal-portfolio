import fs from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [key, input, config, variant] = process.argv.slice(2);
const sourcePBR = variant === 'realism';
const budget = config ? JSON.parse(await fs.readFile(config,'utf8')).props[key].budget ?? {} : {};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.encoder': MeshoptEncoder});
const ratio = budget.ratio ?? {vise:.53, radio:.54, bedroll:.60, tin:.36, cutters:.38, crate:.72}[key] ?? 1;
const color = sourcePBR ? 1024 : budget.color ?? {radio:768, crowbar:256, trowel:256, ration:256, 'service-tin':384}[key] ?? 512;
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
for (const half of [false,true]) {
  const doc = await io.read(input);
  const width = half ? color/(sourcePBR ? 4 : 2) : color;
  // The vise sits directly under both grow lamps. Tone down its pale enamel
  // while preserving the worn steel and rust in the painted source texture.
  if (!sourcePBR && key === 'vise') for (const mat of doc.getRoot().listMaterials())
    mat.setBaseColorFactor([.51,.65,.58,1]);
  const compress = (slots, size) => textureCompress({
    encoder:sharp, targetFormat:'webp', slots, resize:[size,size], quality:budget.quality ?? (sourcePBR ? 74 : 78),
  });
  await doc.transform(flatten(), join(), weld());
  if (ratio < 1) await doc.transform(simplify({simplifier:MeshoptSimplifier,ratio,error:budget.error ?? .003}));
  await doc.transform(dedup(), prune(),
    compress(/baseColorTexture|emissiveTexture/,width),
    compress(/normalTexture|metallicRoughnessTexture|occlusionTexture/,width/2),
    meshopt({encoder:MeshoptEncoder,level:'high'}));
  const dir = 'public/models/'+(sourcePBR?'realism':'salvage') + (half?'/half':'');
  await fs.mkdir(dir,{recursive:true});
  await io.write(dir+'/'+key+'.glb', doc);
}
