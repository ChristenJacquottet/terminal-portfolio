// Register the measured expedition deck to the live Apple II, whose desktop is y = 0.
import {
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  SpotLight,
  Vector3,
  type Scene,
  type Texture,
} from 'three';
import { northTexasSky } from './north-texas-sky';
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

// Reserve the light slots before the opening shader warm-up. Changing their range
// does not rebuild every material program the first time the operator turns around.
function practicals(deck: Group) {
  for (const [name, xyz, color, power, range] of [
    ['Mess clamp lamp', [.97,1.14,1.48], 0xffce8a, .46, 1.65],
    ['Grow strips', [-.56,1.42,1.46], 0xffdfac, .56, 1.48],
    ['Aft threshold pilot', [3.18,1.65,.62], 0xc3d5ea, .25, 2.7],
  ] as const) {
    const light = new PointLight(color, power, .001);
    light.name = name;
    light.position.fromArray(xyz);
    light.userData.practicalRange = range;
    if (name === 'Aft threshold pilot') light.userData.standbyIntensity = .14;
    deck.add(light);
  }
  const bench = new SpotLight(0xffd8af,.18,.001,.98,.72);
  bench.name = 'Bench task lamp';
  bench.position.set(-.010,1.148,.568);
  bench.target.position.set(.004,1.012,.567);
  deck.add(bench, bench.target);
}

export function buildCabin(scene: Scene, floorY: number, wallZ: number, horizon: Texture | null, liner: Group, radioCard: Texture) {
  const deck = new Group();
  deck.name = 'Solo winter cabin';
  deck.position.copy(deckOrigin(floorY, wallZ));
  scene.add(deck);
  practicals(deck);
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
  const sky = northTexasSky(horizon);
  scene.add(sky.mesh);
  return {
    deck,
    frame,
    x: deskDatumX + hull.ports[0],
    y: floorY + y,
    radius: hull.portRadius,
    blend(k: number) {
      sky.blend(k);
    },
  };
}
