import { writeWalkGrid } from './playable-walk-grid.mjs';
import { boardingAperture, buildBoardingHull } from './boarding-aperture.mjs';
// Partition the approved cutaway meshes by sightline, retaining the source geometry and UVs.
import fs from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { copyToDocument, dedup, unpartition, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Matrix4 } from 'three';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});
function zone(file, room, name) {
  if (file === 'expedition-period') {
    if (
      [
        'radio',
        'berths',
        'cab-berths',
        'partitions',
        'survey-chart',
        'utility',
        'vestibule',
        'wash-pipes',
        'mess-tea',
      ].includes(room)
    )
      return;
    if (room.startsWith('galley')) return 'galley';
    return { cab: 'wheelhouse', wash: 'washroom', mess: 'mess' }[room] || 'liner';
  }
  if (file === 'forward-radio') {
    if (room === 'galley-infill') return;
    return room === 'galley-folded' ? 'galley' : 'liner';
  }
  if (room.startsWith('before-') || room === 'repair-flat-oil') return;
  if (room.startsWith('core-')) return 'utility';
  if (
    room.startsWith('airlock-') ||
    /^(six-proxy-(boots|diesel|mask|parka|rifle)|proxy-(crate|crowbar|cutters|ruck|tin))$/.test(room)
  )
    return 'service';
  if (room.includes('galley') || /proxy-(skillet|ration)$/.test(room)) return 'galley';
  if (room === 'route-sheet') return name.endsWith('__cab') ? 'wheelhouse' : 'mess';
  if (room === 'cab-kit') return 'wheelhouse';
  if (
    room.startsWith('cab-') ||
    room.startsWith('solo-') ||
    room === 'repair-cot' ||
    /proxy-(holster|sleeping-bag|bedroll)$/.test(room)
  )
    return 'berths';
  if (room.startsWith('wash-')) return 'washroom';
  if (/^(mess-|pantry-|reading-|provisions|repair-log|reserve-pantry)/.test(room)) return 'mess';
  if (/^(workbench|berth-scars|repair-bench|proxy-robotics|proxy-vise|repair-proxy-radio)$/.test(room))
    return 'garden';
  if (['six-mounts', 'repair-port', 'repair-starboard', 'repair-wiring'].includes(room)) return 'liner';
  throw Error('Unassigned fitting ' + name);
}
const packs = new Map();
for (const file of ['expedition-period', 'forward-radio', 'port-bay']) {
  const input = await io.read('public/models/' + file + '.glb');
  const groups = Map.groupBy(input.getRoot().listNodes(), (node) =>
    zone(file, node.getName().split('__')[0], node.getName()),
  );
  for (const [key, nodes] of groups) {
    if (!key) continue;
    if (!packs.has(key)) packs.set(key, new Document());
    const doc = packs.get(key),
      scene = doc.getRoot().listScenes()[0] || doc.createScene(key);
    const copies = copyToDocument(doc, input, nodes);
    for (const source of nodes) {
      const node = copies.get(source);
      scene.addChild(node);
      const name = node.getName(),
        room = name.split('__')[0];
      if (['wet-door', 'wash-door'].includes(room)) {
        const wet = room === 'wet-door',
          pivot = wet ? [2.78, 0, 0.71] : [3.59, 0, -0.82];
        const [x, y, z] = pivot;
        const transform = new Matrix4()
          .makeTranslation(x, y, z)
          .multiply(new Matrix4().makeRotationY(wet ? Math.PI : (-155 * Math.PI) / 180))
          .multiply(new Matrix4().makeTranslation(-x, -y, -z))
          .multiply(new Matrix4().fromArray(node.getMatrix()));
        node.setMatrix(transform.toArray());
      }
    }
  }
}
await fs.mkdir('public/models/playable', { recursive: true });
for (const [key, doc] of packs) {
  if (key === 'liner') boardingAperture(doc);
  // TEXCOORD_0 drives the weather and swatches installed at runtime. The only
  // texture referenced by most source materials is their separate AO atlas.
  await doc.transform(
    unpartition(),
    prune({ keepAttributes: true }),
    dedup(),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  await io.write('public/models/playable/' + key + '.glb', doc);
}
await writeWalkGrid(packs);
await buildBoardingHull();
