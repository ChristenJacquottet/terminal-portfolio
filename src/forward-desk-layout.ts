import { Box3, Group, Mesh, Vector3, type Object3D } from 'three';
import type { Room } from './room';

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
export function fitLiveDesk(objects: Map<string, Object3D>, room: Room, secondary: boolean) {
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
  if (secondary) {
    const chair = objects.get('chair');
    if (chair) {
      chair.rotation.y = Math.PI;
      rest('chair', -1.58, 0, -0.94);
    }
    rest('longhorn', -0.14, 1.79, -1.86);
    return;
  }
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
    rack.updateMatrixWorld(true);
    for (const child of children) parent.attach(child);
    rack.removeFromParent();
  }
  objects.get('worldmap')?.position.copy(at(-1.004, 1.754, -1.916));
  // These items belong on the old radio shelf. The Apple II and all movable
  // objects on its oak surface retain their original live transforms.
  rest('books', -1.238, 1.3705, -1.8);
  rest('super8', -1.025 + 0.045, 1.3705, -1.8);
  rest('camera', -0.774 + 0.045, 1.3705, -1.8);
  rest('clapper', -0.544 + 0.045, 1.3705, -1.82);
  rest('frame', -0.745, 0.96, -1.885);
}
