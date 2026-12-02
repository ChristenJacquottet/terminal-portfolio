// Register the measured expedition deck to the live Apple II, whose desktop is y = 0.
import {
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
  type Scene,
  type Texture,
} from 'three';
import { radioSwitchgear } from './radio-switchgear';
import { hull } from './hull-layout';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const cabinLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Forward oak trial: the desk starts at hull x = -2.52 and the oak lip sits
// 34 mm inboard of the liner. Its corresponding playable x is -0.90.
export const deskDatumX = 1.62;
export const starboardDatum = 1.901;
export function deckOrigin(floorY: number, wallZ: number) {
  return new Vector3(deskDatumX, floorY, wallZ + starboardDatum);
}

export function buildCabin(scene: Scene, floorY: number, wallZ: number, polarView: Texture | null, liner: Group, radioCard: Texture) {
  const deck = new Group();
  deck.name = 'Solo winter cabin';
  deck.position.copy(deckOrigin(floorY, wallZ));
  scene.add(deck);
  deck.add(liner, radioSwitchgear(radioCard));
  const y = hull.portHeight - hull.deck;
  const frame = new Group();
  frame.name = 'window';
  frame.userData.hotspot = { kind: 'time', label: 'the porthole' };
  const pane = new CircleGeometry(hull.portRadius - 0.007, 48);
  const glass = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide });
  for (const x of hull.ports)
    for (const sign of [-1, 1]) {
      const disc = new Mesh(pane, glass);
      disc.position.set(x, y, sign * (hull.innerHalfWidth - 0.009));
      frame.add(disc);
    }
  deck.add(frame);
  const sky = new MeshBasicMaterial({
    map: polarView,
    color: polarView ? '#ffffff' : '#a9c4d1',
    toneMapped: false,
    side: DoubleSide,
  });
  function landscape(x: number, z: number, turn: number, w: number) {
    const view = new Mesh(new PlaneGeometry(w, 4.5), sky);
    view.userData.backdrop = true;
    view.rotation.y = turn;
    view.position.set(x, 1.45, z);
    deck.add(view);
  }
  landscape(0, -3.2, 0, 14);
  landscape(0, 3.2, Math.PI, 14);
  landscape(-4.6, 0, Math.PI / 2, 8);
  const dusk = sky.color.clone(),
    night = new Color('#435d87');
  return {
    deck,
    frame,
    x: deskDatumX + hull.ports[0],
    y: floorY + y,
    radius: hull.portRadius,
    blend(k: number) {
      sky.color.copy(dusk).lerp(night, k);
    },
  };
}
