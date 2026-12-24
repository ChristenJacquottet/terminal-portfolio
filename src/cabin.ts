// Register the measured expedition deck to the live Apple II, whose desktop is y = 0.
import {
  Box3, Camera, CircleGeometry, Frustum, Matrix4,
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
import { behindPanel, type Envelope } from "./period-sightlines";
import type { texasPrairie } from "./texas-prairie";
import { northTexasSky } from './north-texas-sky';
import { radioSwitchgear } from './radio-switchgear';
import { boardingHatch, SWING } from "./boarding-hatch";
import { hatchAir, portholeAir } from "./cold-air";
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

export function buildCabin(scene: Scene, floorY: number, wallZ: number, horizon: Texture | null, liner: Group, radioCard: Texture, prairie:ReturnType<typeof texasPrairie>, hatchModel: Group) {
  const deck = new Group();
  deck.name = 'Solo winter cabin';
  deck.position.copy(deckOrigin(floorY, wallZ));
  scene.add(deck);
  practicals(deck);
  deck.add(liner, radioSwitchgear(radioCard));
  const hatch = boardingHatch(hatchModel);
  hatchModel.position.y = -hull.deck;
  deck.add(hatchModel);
  const y = hull.portHeight - hull.deck;
  const frame = new Group();
  frame.name = 'window';
  frame.userData.hotspot = { kind: 'time', label: 'The porthole' };
  const pane = new CircleGeometry(hull.portRadius - 0.007, 48);
  const glass = new MeshBasicMaterial({color:0xd9e5ed, transparent:true, opacity:.32, depthWrite:false, side:DoubleSide});
  glass.onBeforeCompile = shader => {
    shader.vertexShader='varying vec2 paneUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n paneUV=uv;');
    shader.fragmentShader='varying vec2 paneUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=paneUV-.5;
      float angle=atan(p.y,p.x);
      float edge=.45+.012*sin(angle*15.)+.008*cos(angle*27.);
      diffuseColor.a*=smoothstep(edge,.502,length(p))*(.64+.22*cos(angle*53.));
    `);
  };
  for (const x of hull.ports)
    for (const sign of [-1, 1]) {
      if (x === hull.ports[3] && sign === 1) continue;
      const disc = new Mesh(pane, glass);
      disc.position.set(x, y, sign * (hull.innerHalfWidth - 0.009));
      frame.add(disc);
    }
  deck.add(frame);
  const spill = hatchAir(prairie.air);
  deck.add(portholeAir(prairie.air), spill.mesh);
  const sky = northTexasSky(horizon,prairie);
  sky.mesh.position.copy(deck.position);
  sky.mesh.position.y -= hull.deck;
  scene.add(sky.mesh);
  const apertures:Envelope[]=[];
  const rad=hull.portRadius;
  for(const x of hull.ports)for(const z of [-hull.innerHalfWidth,hull.innerHalfWidth])
    apertures.push([x-rad,y-rad,z-.02,x+rad,y+rad,z+.02]);
  apertures.push([-4.12,1.12,-1.91,-3.60,1.94,1.91]);
  const boxes=apertures.map(([x,y,z,X,Y,Z])=>new Box3(new Vector3(x,y,z),new Vector3(X,Y,Z)).translate(deck.position));
  const visibility=new Frustum(),projection=new Matrix4(),localEye=new Vector3();
  function seesWeather(cam:Camera){
    cam.updateMatrixWorld();
    visibility.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    localEye.copy(cam.position).sub(deck.position);
    spill.open(hatch.hinge.rotation.y / SWING);
    sky.mesh.visible=hatch.hinge.rotation.y > .001 || boxes.some((box,i)=>visibility.intersectsBox(box) && !behindPanel(apertures[i],localEye,true));
    if (sky.mesh.visible) sky.tick();
    return sky.mesh.visible;
  }

  return {
    deck,
    frame, hatch, seesWeather,
    x: deskDatumX + hull.ports[0],
    y: floorY + y,
    radius: hull.portRadius,
    blend(k: number) {
      sky.blend(k);
    },
  };
}
