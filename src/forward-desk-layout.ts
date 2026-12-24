import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Room } from './room';

// Deck-space center of the caster footprint in working position. With the chair
// facing the Apple II, the cushion center is 25 mm forward and the back pad 17 cm aft.
export const workingChair = { x: -1.69, z: -.69 };

export const rackNames =
  'rack crt switch nas c64 patchleads server thinkpad macbook picluster drawers spool soldering ups drives powerstrip'.split(
    ' ',
  );

export function physicalBounds(object: Object3D) {
  object.updateWorldMatrix(true, true);
  const box = new Box3();
  object.traverseVisible((part) => {
    if (part instanceof Mesh && !(part.geometry.type === 'PlaneGeometry' && part.material.transparent))
      box.expandByObject(part, true);
  });
  return box;
}

/** Move the existing named objects, including their interactive children, onto the study datums. */
export function fitLiveDesk(objects: Map<string, Object3D>, room: Room, stage: 'fixtures' | 'bench' | 'fittings') {
  const origin = room.deck.position;
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z).add(origin);
  const rest = (name: string, x: number, y: number, z: number) => {
    const obj = objects.get(name);
    if (!obj) return;
    const box = physicalBounds(obj);
    if (box.isEmpty()) return;
    const center = box.getCenter(new Vector3());
    center.y = box.min.y;
    obj.position.add(at(x, y, z).sub(center));
  };
  // Mount by the back face, or stand on an actual support by the lowest solid vertex.
  // Blob shadows must never lift a prop off its shelf.
  const mount = (name: string, x: number, y: number, z: number, turn = 0) => {
    const obj = objects.get(name);
    if (!obj) return;
    obj.rotation.y = turn;
    const box = physicalBounds(obj);
    const anchor = box.getCenter(new Vector3());
    if (turn === 0) anchor.z = box.min.z;
    else anchor.x = box.max.x;
    obj.position.add(at(x, y, z).sub(anchor));
  };
  const shelfTop = 1.3705;
  const endWall = 0.2775;
  if (stage === 'fittings') {
    const chair = objects.get('chair');
    if (chair) {
      chair.rotation.y = Math.PI;
      rest('chair', workingChair.x, 0, workingChair.z);
    }
    rest('kiev', -0.619, shelfTop, -1.792);
    // The source ivy is a trailing vine. Its pot base is 17 mm below its local
    // origin; the lowest leaf hangs over the front lip.
    const ivy = objects.get('ivy');
    if (ivy) ivy.position.copy(at(-0.400, shelfTop + .017, -1.728));
    rest('suitcase', -1.58, 0, -1.54);
    const suitcase = objects.get('suitcase');
    if (suitcase) rest('rugby', -1.72, physicalBounds(suitcase).max.y - origin.y - .0038, -1.54);
    const plant = objects.get('monstera');
    if (plant) {
      plant.scale.multiplyScalar(.32);
      rest('monstera', -.304, -.00115, -1.66);
    }
    const board = objects.get('skateboard');
    if (board) {
      board.rotation.set(0, -Math.PI / 2, 0);
      // The tail sits on the deck and the nose leans against the oak pedestal.
      rest('skateboard', -.4431, -.00115, -1.275);
    }
    // Keep cable-working supplies on the radio face of the galley partition.
    mount('pegboard', endWall, 1.836, -1.446, -Math.PI / 2);
    // The portrait reaches 1.768 m. Even the underside of the rule clips
    // clears it by 56 mm. Register each pair of hooks to its load.
    const tape = 1.93, loop = 1.945, rule = 1.844;
    mount('tape', endWall - .011, tape, -1.62, -Math.PI / 2);
    mount('cableloop', endWall - .011, loop, -1.31, -Math.PI / 2);
    mount('rule', endWall - .011, rule, -1.495, -Math.PI / 2);
    const hooks: BoxGeometry[] = [];
    for (const [z, y, tip] of [
      [-1.62, tape + .007, .243], [-1.31, loop + .0315, .236],
      [-1.60, rule - .017, .262], [-1.39, rule - .017, .262],
    ]) {
      hooks.push(new BoxGeometry(endWall - tip, .006, .007).translate((endWall + tip) / 2, y, z));
      hooks.push(new BoxGeometry(.004, .014, .007).translate(tip, y + .004, z));
    }
    const clips = new Mesh(mergeGeometries(hooks), new MeshStandardMaterial({ color: 0x706d5d, metalness: .55, roughness: .49 }));
    clips.name = 'Cable board hooks';
    room.deck.add(clips);
    objects.get('pegboard')?.attach(clips);
    return;
  }
  if (stage === 'bench') {
    mount('clock', -2.367, 1.882, -1.8961);
    const rack = new Group();
    const children = rackNames.map((name) => objects.get(name)).filter((o): o is Object3D => !!o);
    const parent = objects.get('rack')?.parent;
    if (parent) {
      parent.add(rack);
      for (const child of children) rack.attach(child);
      rack.rotation.y = -Math.PI / 2 - objects.get('rack')!.rotation.y;
      const box = physicalBounds(rack);
      rack.position.x = origin.x + 0.247 - box.max.x;
      rack.position.z = origin.z - 1.86 - box.min.z;
      rack.position.y = at(0, -.00115, 0).y - box.min.y;
      rack.updateMatrixWorld(true);
      for (const child of children) parent.attach(child);
      rack.removeFromParent();
    }
    // Keep the PVM clear of the conduit and the coiled iron cord clear of the drive stack.
    const monitor = objects.get('crt');
    if (monitor) monitor.position.z += .034;
    const drives = objects.get('drives');
    if (drives) drives.position.x -= .042;
    const lamp = objects.get('lamp');
    if (lamp) lamp.position.z += .17;
    // The telephone origin includes the long lead. The cradle sits 10 cm
    // towards the operator from that origin. Give the coil a clear run to
    // the back edge, and put the meter and breadboard in the vacated bay.
    const top = -origin.y;
    objects.get('phone')?.position.copy(at(-.889, top, -1.612));
    const answering = objects.get('answering');
    if (answering) answering.rotation.y = -Math.PI / 2 - .55;
    rest('answering', -.721, top, -1.396);
    rest('pens', -.56, top, -1.8);
    rest('ball', -.68, top, -1.815);
    rest('breadboard', -1.211, top, -1.55);
    rest('multimeter', -1.211, top, -1.716);
    rest('eraser', -1.206, top, -1.81);
    mount('frame', -.745, 1.15, -1.9195);
    // The left leaf is thicker. Keep the pencil on it and the right temple
    // alongside the BASIC listing so the little program stays legible.
    const page = physicalBounds(objects.get('notebook')!).max.y;
    rest('spectacles', -1.898, page - origin.y, -1.175);
    rest('pencil', -1.955, page - origin.y, -1.073);
    // The saved rotation lays the Super 8 on its side. Keep each horizontal pose
    // and bring its actual points of contact onto the oak.
    for (const name of ['super8', 'camera', 'clapper', 'plant', 'cassette', 'mix-1', 'mix-2']) {
      const obj = objects.get(name);
      if (obj) obj.position.y -= physicalBounds(obj).min.y;
    }
    return;
  }
  mount('worldmap', -1.005, 1.788, -1.9198);
  mount('pennant', -2.19, 1.164, -1.9198);
  mount('corkboard', -2.05, 1.894, -1.9198);
  // Pin the paper onto the front of the cork instead of sinking it into the backing.
  const cork = physicalBounds(objects.get('corkboard')!);
  mount('converter', -2.126, 1.886, cork.max.z - origin.z - .0084);

  const shelf = objects.get('shelf')!;
  shelf.rotation.y = -Math.PI / 2;
  shelf.position.copy(at(endWall, 1.618, -1.62));
  rest('mortarboard', .17, 1.618, -1.72);
  objects.get('pixelart')!.rotation.y = -Math.PI / 2;
  rest('pixelart', .247, 1.6181, -1.507);
  objects.get('books')!.scale.multiplyScalar(.8);
  rest('books', -1.288, shelfTop, -1.803);
  rest('shortwave-receiver', -1.022, shelfTop, -1.804);
  objects.get('diploma')!.scale.multiplyScalar(.8);
  rest('diploma', -.775, shelfTop, -1.874);
  // Face the index toward the operator, clear of the rotary phone and mug.
  const tray = objects.get('floppies')!;
  tray.rotation.y = -.32;
  const notebook = objects.get('notebook')!;
  notebook.position.y -= physicalBounds(notebook).min.y;
  // Leave a fraction of a millimetre between printed faces and their support
  // so the depth buffer can resolve both the paper and the timber or cutting mat.
  for (const name of ['avocados', 'voicestrip', 'pantrymap', 'crawler']) {
    const paper = objects.get(name)!;
    const surface = name === 'crawler' ? .0012 : 0;
    paper.position.y += surface + .00018 - physicalBounds(paper).min.y;
  }
}
