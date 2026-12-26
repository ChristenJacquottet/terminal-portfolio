import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shortwaveReceiver } from './radio-switchgear';
import {fitLiveDesk} from './forward-desk-layout';
// Things on the desk and the wall. Loaded after the computer so `exit` never waits on them.
// The bench and fittings packs use named glTF scenes: Poly Haven (CC0) and Sketchfab (CC BY, see credit.ts). The rest is made here in code.
//
// What's here is true to Christen: tennis (college team), Réunion and French Guiana (the globe and
// the print), photography and filmmaking (the cameras, the slate, the studio light), computer
// science (the notebook), and the rest of the timeline: the moves from Réunion
// to French Guiana, Normandy, Indiana, the UK and Dallas (the cork board, the suitcase, the plane),
// rugby, skateboards built for friends, the first bitcoin, the baccalauréat and
// graduating from Taylor, and collecting digital art (the pixel portrait).
//
// Every prop has a name; src/layout.json can move, turn, scale or hide it (see layout.ts).
import { cassette, walkman } from "./mixtapes";
import {
  Box3,
  BoxGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PlaneGeometry,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TextureLoader,
  PointLight,
  Raycaster,
  SpotLight,
  TubeGeometry,
  Vector3,
  type Object3D,
  type Scene,
} from "three";
import type { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  addMapPostcards,
  addSwitchLeds,
  dallas,
  demoTwinCue,
  dyeDropProof,
  fitCrtScreen,
  gapFinderListing,
  island,
  printTexture,
  punditTicket,
  splatRollPrint,
} from "./alive";
import { applyPose, currentLayout, editing, poseOf } from "./layout";
import { features } from "./features";
import type { PropCtx } from "./features/types";
import { headphones } from "./headphones";
import { mug } from "./mug";
import { labServer, patchHook, cableColour, cableLoop, cableSpool, ethernetRun, partsDrawers, piCluster, powerCords, powerStrip, solderingStation, spareDrives, spot, steelRule, tapeRoll, ups, widthOf } from "./lab";
import type { Room } from "./room";

export const BENCH_URL = "/models/bench.glb";
export const handsetLift = .06;

/** Lift just the flexible strain relief and the first turns of the helix.
 * Work in metres in the holder's frame, then take the delta back into
 * cable space (the imported kit has both rotated and scaled parents). */
function rigPhoneLead(holder: Group) {
  const lead = holder.getObjectByName("cable_low002")?.children[0];
  if (!(lead instanceof Mesh)) return;
  lead.updateWorldMatrix(true, false);
  const local = holder.matrixWorld.clone().invert().multiply(lead.matrixWorld);
  const inverse = local.clone().invert();
  const up = new Vector3(0, handsetLift, 0).applyMatrix4(inverse)
    .sub(new Vector3().applyMatrix4(inverse));
  const plug = new Vector3(-.105, .067, .098), v = new Vector3();
  const p = lead.geometry.attributes.position;
  const delta = new Float32BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) {
    const distance = v.fromBufferAttribute(p, i).applyMatrix4(local).distanceTo(plug);
    const t = Math.min(1, Math.max(0, (.07 - distance) / .05));
    const k = t * t * (3 - 2 * t);
    delta.setXYZ(i, up.x * k, up.y * k, up.z * k);
  }
  lead.name = "handset-lead";
  lead.geometry.morphTargetsRelative = true;
  lead.geometry.morphAttributes.position = [delta];
  lead.updateMorphTargets();
}

/** Decals (shadows, labels, paper) sit a hair above what they're on and win the depth test. */
const decal = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, flipY = true) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  t.flipY = flipY;
  return t;
}

/** Soft blob shadow under a prop (no realtime shadows anywhere). */
function blobMaterial() {
  const map = canvas(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, "rgba(0,0,0,0.42)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  return new MeshBasicMaterial({ map, transparent: true, depthWrite: false, ...decal });
}
let contactMaterial: MeshBasicMaterial | undefined;
function blob(width: number, depth: number): Mesh {
  const m = new Mesh(new PlaneGeometry(width, depth), contactMaterial ??= blobMaterial());
  m.rotation.x = -Math.PI / 2;
  m.raycast = () => {};
  m.position.y = 0.0006;
  return m;
}

type PlaceOpts = { height?: number; width?: number; rotY?: number; y?: number; shadow?: boolean };

/** Sits `object` on the desk at (x, z), scaled so its height (or largest footprint side) is `size` metres. */
export function place(object: Object3D, x: number, z: number, opts: PlaceOpts = {}) {
  const holder = new Group();
  holder.add(object);
  const box = new Box3().setFromObject(object);
  const size = box.getSize(new Vector3());
  const scale = opts.height ? opts.height / size.y : opts.width ? opts.width / Math.max(size.x, size.z) : 1;
  object.scale.multiplyScalar(scale);
  box.setFromObject(object);
  const c = box.getCenter(new Vector3());
  object.position.sub(new Vector3(c.x, box.min.y, c.z));
  holder.position.set(x, opts.y ?? 0, z);
  holder.rotation.y = opts.rotY ?? 0;
  const footprint = new Box3().setFromObject(object).getSize(new Vector3());
  if (opts.shadow ?? !opts.y) holder.add(blob(footprint.x * 1.3, footprint.z * 1.3));
  return holder;
}

/** Hangs `object` flat on the wall, centred at (x, y), facing the room. */
export function hang(object: Object3D, x: number, y: number, wallZ: number, height: number, turn = 0) {
  const holder = new Group();
  holder.add(object);
  object.rotation.y += turn;
  const box = new Box3().setFromObject(object);
  const size = box.getSize(new Vector3());
  object.scale.multiplyScalar(height / size.y);
  box.setFromObject(object);
  const c = box.getCenter(new Vector3());
  object.position.sub(new Vector3(c.x, c.y, box.min.z));
  holder.position.set(x, y, wallZ + 0.002);
  return holder;
}

/**
 * Pulls the named pieces out of a model, baked into its own space. Poly Haven's kits are laid out
 * like a product shot (pens floating in a row, the tape standing beside the player), so the desk
 * re-arranges them as things would really lie. Returns null when a piece is missing.
 */
function piece(root: Object3D, name: string, center = false): Group | null {
  const node = root.getObjectByName(name);
  if (!node) return null;
  root.updateMatrixWorld(true);
  const g = new Group();
  node.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) g.add(new Mesh(m.geometry.clone().applyMatrix4(m.matrixWorld), m.material));
  });
  if (center) {
    const c = new Box3().setFromObject(g).getCenter(new Vector3());
    g.children.forEach((m) => (m as Mesh).geometry.translate(-c.x, -c.y, -c.z));
  }
  return g;
}

/** The pencil cup with its pens and pencils standing in it, leaning on the rim, points up. */
function penCup(kit: Object3D): Group | null {
  const cup = piece(kit, "stationery_supplies_pencilcup", true);
  if (!cup) return null;
  const g = new Group();
  const cupBox = new Box3().setFromObject(cup);
  cup.position.y = -cupBox.min.y;
  g.add(cup);
  const inside = ["pen_red", "pencil_new_a", "pen_blue", "pencil_used", "pen_fancy"];
  inside.forEach((name, i) => {
    const pen = piece(kit, `stationery_supplies_${name}`, true);
    if (!pen) return;
    const length = new Box3().setFromObject(pen).getSize(new Vector3()).x;
    const a = (i / inside.length) * Math.PI * 2 + 0.4;
    const pivot = new Group(); // at the pen's foot, on the cup floor
    pivot.position.set(-Math.cos(a) * 0.018, 0.006, -Math.sin(a) * 0.018);
    pen.rotation.set(i * 1.7, 0, -Math.PI / 2, "ZYX"); // spun about its own length, then stood up, sharpened end up
    pen.position.y = length / 2;
    pivot.add(pen);
    // lean outwards, towards the far side of the rim
    pivot.rotation.set(Math.sin(a) * 0.38, 0, -Math.cos(a) * 0.38);
    g.add(pivot);
  });
  return g;
}

// ── made in code ──────────────────────────────────────────────────────────────────────────

/** One floppy per featured project: what the label says, what the hover says, what loading it runs. */
export type Disk = { label: string; title: string; command: string };

/** A 5¼" jacket. Reserve the first 30 points for the title so it clears the next disk. */
function diskFace(disk: Disk, i: number) {
  const inks = ["#ae2513", "#07585c", "#1e457e", "#aa4211", "#852338", "#105a47", "#3e3165"];
  const ink = inks[i % inks.length];
  const number = String(i + 1).padStart(2, "0");
  return printTexture(320, 320, (c) => {
    const jacket = c.createLinearGradient(0, 0, 320, 292);
    jacket.addColorStop(0, "#17171b");
    jacket.addColorStop(0.43, "#393738");
    jacket.addColorStop(0.55, "#252424");
    jacket.addColorStop(1, "#111418");
    c.fillStyle = jacket;
    c.fillRect(0, 0, 320, 320);
    c.strokeStyle = "#111014";
    c.strokeRect(4, 4, 312, 312);
    c.strokeStyle = "#54504b";
    c.strokeRect(6, 6, 308, 308);
    for (let j = 0; j < 4; j++) {
      c.fillStyle = "#111215";
      c.fillRect(13, 257 + j * 9, 60, 4);
      c.fillRect(247, 257 + j * 9, 60, 4);
    }
    const circle = (x: number, y: number, radius: number, color: string | CanvasGradient) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, radius, 0, Math.PI * 2);
      c.fill();
    };
    const ring = c.createLinearGradient(118, 120, 194, 188);
    for (const [stop, col] of ["#524947", "#e2dbbe", "#706a60", "#eee4c7", "#726159"].entries())
      ring.addColorStop(stop / 4, col);
    circle(160, 164, 49, "#121315");
    circle(160, 164, 47, "#4c4540");
    circle(160, 164, 44, "#151314");
    circle(160, 164, 39, ring);
    circle(160, 164, 34, "#2a2724");
    circle(160, 164, 33, ring);
    circle(160, 164, 28, "#070609");
    circle(211, 186, 6, "#726559");
    circle(211, 186, 5, "#06070a");
    c.beginPath();
    c.roundRect(145, 224, 30, 81, 15);
    c.fill();
    c.save();
    c.clip();
    c.strokeStyle = "#423535";
    for (let r = 63; r < 142; r += 2.5) {
      c.beginPath();
      c.arc(160, 164, r, 0, Math.PI);
      c.stroke();
    }
    c.restore();
    c.fillStyle = "#0f1214";
    c.fillRect(311, 86, 9, 22);
    // Cream stock with a printed tab, ruled metadata and an inked catalogue number.
    c.fillStyle = "#fcf1d7";
    c.beginPath();
    c.roundRect(10, 5, 300, 81, 4);
    c.fill();
    c.fillStyle = ink;
    c.fillRect(14, 8, 37, 26);
    c.font = "bold 20px Consolas, monospace";
    c.fillStyle = "#fff7de";
    c.fillText(number, 20, 28);
    c.fillStyle = "#111b22";
    c.font = "900 26px Arial, sans-serif";
    c.fillText(disk.label, 58, 29, 246);
    c.fillStyle = ink;
    c.fillRect(15, 37, 290, 3);
    c.font = "bold 11px Consolas, monospace";
    c.fillText("C. JACQUOTTET   /   DALLAS, TX", 17, 55, 225);
    c.fillText("SIDE A", 262, 55, 43);
    for (const [j, stripe] of ["#c53e28", "#e78625", "#ecbb3b", "#208474", "#215282"].entries()) {
      c.fillStyle = stripe;
      c.fillRect(15 + 23 * j, 63, 23, 16);
    }
    c.fillStyle = "#202325";
    c.font = "bold 12px Consolas, monospace";
    c.fillText("5¼   •   2026", 145, 76);
    for (let j = 0; j < 18; j++) c.fillRect(248 + j * 3.2, 63, (j % 3) + 0.6, 16);
  });
}

/** Staggered dividers carry the disks. Each holder keeps its own slot and drive animation. */
function diskBox(disks: Disk[]): Group {
  const g = new Group();
  const W = 0.152, D = 0.06 + disks.length * 0.016;
  const plastic = new MeshStandardMaterial({ color: "#cb6a29", roughness: 0.51 });
  const tray: BoxGeometry[] = [];
  const wall = (w: number, h: number, d: number, x: number, z: number) =>
    tray.push(new BoxGeometry(w, h, d).translate(x, h / 2, z));
  wall(W, 0.004, D, 0, 0);
  wall(W, 0.028, 0.004, 0, D / 2);
  wall(W, 0.079, 0.004, 0, -D / 2);
  for (const x of [-W / 2, W / 2]) wall(0.004, 0.055, D, x, 0);

  const badge = printTexture(400, 64, (c) => {
    c.fillStyle = "#fff3d5";
    c.font = "bold 42px Consolas, monospace";
    c.textAlign = "center";
    c.fillText("CJ  /  2026", 200, 47);
  }, "#17191a");
  const label = new Mesh(new PlaneGeometry(0.103, 0.0165), new MeshStandardMaterial({ map: badge, roughness: 0.55 }));
  label.position.set(0, 0.015, D / 2 + 0.0022);
  g.add(label);

  // The front uses the whole print. The remaining faces sample a dark patch of
  // the jacket, keeping the animated disk to a single draw call.
  const jacket = new BoxGeometry(0.133, 0.133, 0.0018);
  const uv = jacket.attributes.uv;
  for (const face of jacket.groups) {
    if (face.materialIndex === 4) continue;
    for (let j = face.start; j < face.start + face.count; j++) uv.setXY(jacket.index!.getX(j), 0.17, 0.5);
  }
  jacket.clearGroups();
  disks.forEach((disk, i) => {
    const holder = new Group();
    holder.add(new Mesh(jacket, new MeshStandardMaterial({ map: diskFace(disk, i), roughness: 0.67 })));
    const z = D / 2 - 0.023 - i * 0.016;
    const tilt = -0.24;
    const seat = 0.004 + i * 0.011;
    if (i) wall(0.138, seat, 0.012, 0, z - Math.sin(tilt) * 0.0665);
    holder.position.set(0, seat + Math.cos(tilt) * 0.0665, z);
    holder.rotation.x = tilt;
    holder.userData.slot = { position: holder.position.clone(), rotation: holder.rotation.clone() };
    holder.userData.hotspot = { kind: "disk", label: disk.title, hint: "load project", nav: true, command: disk.command };
    holder.name = `disk:${disk.label.toLowerCase()}`;
    g.add(holder);
  });
  g.add(new Mesh(mergeGeometries(tray), plastic));
  return g;
}

/**
 * A Rubik's cube in the palette's colours: 27 cubies under "cubies", one draw each (the stickers are
 * vertex colours through one shared sticker texture), so interact.ts can turn real faces.
 */
function rubik(): Group {
  const step = 0.019;
  const sticker = canvas(64, 64, (c) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#fff";
    c.beginPath();
    c.roundRect(6, 6, 52, 52, 9);
    c.fill();
  });
  sticker.colorSpace = SRGBColorSpace;
  const material = new MeshStandardMaterial({ map: sticker, vertexColors: true, roughness: 0.42 });
  // +x, -x, +y, -y, +z, -z: the classic scheme, aged towards the palette
  const faces = ["#c46a2b", "#b8412c", "#ece2cc", "#d39b32", "#2f6f6b", "#3f5f8c"].map((h) => new Color(h).convertSRGBToLinear());
  const inside = new Color("#1f1d1b").convertSRGBToLinear();
  const cubies = new Group();
  cubies.name = "cubies";
  cubies.userData.step = step;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      for (let k = -1; k <= 1; k++) {
        const geo = new BoxGeometry(step * 0.97, step * 0.97, step * 0.97);
        const colours: number[] = [];
        const outer = [i === 1, i === -1, j === 1, j === -1, k === 1, k === -1];
        outer.forEach((out, f) => {
          const c = out ? faces[f] : inside;
          for (let v = 0; v < 4; v++) colours.push(c.r, c.g, c.b);
        });
        geo.setAttribute("color", new Float32BufferAttribute(colours, 3));
        const cubie = new Mesh(geo, material);
        cubie.position.set(i * step, j * step, k * step);
        cubies.add(cubie);
      }
    }
  }
  cubies.position.y = 1.5 * step;
  const g = new Group();
  // Keep the puzzle transforms for real face turns, and draw the settled cube in one call.
  const resting = new Mesh(undefined, material);
  resting.position.copy(cubies.position);
  g.add(cubies, resting);
  cubies.userData.turning = (moving: boolean) => {
    if (!moving) {
      const faces = cubies.children.map(child => {
        child.updateMatrix();
        return (child as Mesh).geometry.clone().applyMatrix4(child.matrix);
      });
      resting.geometry.dispose();
      resting.geometry = mergeGeometries(faces)!;
      faces.forEach(face => face.dispose());
    }
    cubies.visible = moving;
    resting.visible = !moving;
  };
  cubies.userData.turning(false);
  return g;
}

/** A floating walnut shelf on two black steel brackets, its top at y, its back on the wall. */
function shelf(x: number, y: number, wallZ: number, w: number, d: number): Group {
  const g = new Group();
  const wood = new MeshStandardMaterial({ color: "#5a3a28", roughness: 0.6 });
  const steel = new MeshStandardMaterial({ color: "#1f1d1b", roughness: 0.45, metalness: 0.6 });
  const plank = new Mesh(new BoxGeometry(w, 0.025, d), wood);
  plank.position.set(0, -0.0125, d / 2);
  g.add(plank);
  for (const bx of [-w / 2 + 0.1, w / 2 - 0.1]) {
    const arm = new Mesh(new BoxGeometry(0.012, 0.01, d * 0.85), steel);
    arm.position.set(bx, -0.03, d * 0.43);
    const post = new Mesh(new BoxGeometry(0.012, 0.12, 0.01), steel);
    post.position.set(bx, -0.085, 0.005);
    g.add(arm, post);
  }
  g.position.set(x, y, wallZ);
  return g;
}

/** A row of books, spines out, in the palette's cloth colours, a couple leaning. */
export function books(n: number): Group {
  const g = new Group();
  const cloth = ["#5a3a28", "#2f6f6b", "#b8412c", "#d39b32", "#1f1d1b", "#ece2cc", "#3f5f8c", "#7a4a35", "#9d968a"];
  // One atlas for the travel journals and technical volumes. Leave an unprinted
  // margin on each spine for the boards and a strip of page edges at the bottom.
  const titles = ["RÉUNION", "GUYANE", "NORMANDIE", "INDIANA", "LONDON", "DALLAS", "BASIC", "OPTICS", "35 MM"];
  const map = printTexture(48 * n, 336, (c) => {
    for (let i = 0; i < n; i++) {
      c.save();
      c.translate(48 * i, 0);
      c.fillStyle = cloth[i % cloth.length];
      c.fillRect(0, 0, 48, 320);
      c.fillStyle = [3, 5, 8].includes(i) ? "#2d2a26" : "#fce5ac";
      for (const y of [15, 21, 253, 293, 299]) c.fillRect(5, y, 38, 2);
      c.textAlign = "center";
      c.font = "bold 19px Consolas, monospace";
      c.fillText(String(i + 1).padStart(2, "0"), 24, 280);
      c.translate(16, 137);
      c.rotate(-Math.PI / 2);
      c.font = "bold 25px Georgia, serif";
      c.fillText(titles[i % titles.length], 0, 16, 199);
      c.restore();
    }
  });
  const binding = new MeshStandardMaterial({ map, roughness: 0.83 });
  let x = 0;
  for (let i = 0; i < n; i++) {
    const h = 0.17 + ((i * 37) % 7) * 0.008;
    const t = 0.018 + ((i * 13) % 5) * 0.004;
    const geo = new BoxGeometry(t, h, 0.13);
    const { uv, normal } = geo.attributes;
    for (let j = 0; j < uv.count; j++) {
      const spine = normal.getZ(j) > 0;
      const paper = normal.getY(j) > 0 || normal.getZ(j) < 0;
      const x = spine ? 2 + uv.getX(j) * 44 : 2;
      const v = paper ? 8 : 20 + uv.getY(j) * 312;
      uv.setXY(j, (i + x / 48) / n, v / 336);
    }
    geo.clearGroups();
    const book = new Mesh(geo, binding);
    book.position.set(x + t / 2, h / 2, 0);
    if (i === n - 1) {
      book.rotation.z = -0.32; // the last one leans on the rest
      book.position.x += 0.03;
    }
    g.add(book);
    x += t + 0.001;
  }
  return g;
}

/** A teal self-healing cutting mat: a 1 cm grid, inch rules on two edges, 45° guides. */
function cuttingMat(x0: number, x1: number, z0: number, z1: number): Mesh {
  const w = x1 - x0;
  const d = z1 - z0;
  const px = 1600;
  const art = canvas(px, Math.round((px * d) / w), (c) => {
    const W = c.canvas.width;
    const H = c.canvas.height;
    const cm = W / (w * 100);
    c.fillStyle = "#2f6f6b";
    c.fillRect(0, 0, W, H);
    for (let i = 0; i * cm <= W; i++) {
      c.fillStyle = i % 5 ? "rgba(225,240,230,0.22)" : "rgba(225,240,230,0.45)";
      c.fillRect(i * cm, 0, i % 5 ? 1 : 2, H);
    }
    for (let i = 0; i * cm <= H; i++) {
      c.fillStyle = i % 5 ? "rgba(225,240,230,0.22)" : "rgba(225,240,230,0.45)";
      c.fillRect(0, i * cm, W, i % 5 ? 1 : 2);
    }
    c.strokeStyle = "rgba(225,240,230,0.3)";
    c.lineWidth = 2;
    for (const k of [-1, 1]) {
      c.beginPath();
      c.moveTo(W / 2 - (k * H) / 2, 0);
      c.lineTo(W / 2 + (k * H) / 2, H);
      c.stroke();
    }
    c.fillStyle = "rgba(240,248,240,0.75)";
    c.font = `${Math.round(cm * 0.9)}px Helvetica, Arial, sans-serif`;
    for (let i = 1; i * cm * 2.54 < W - cm; i++) c.fillText(String(i), i * cm * 2.54 - cm * 0.25, cm * 1.1);
    for (let i = 1; i * cm * 2.54 < H - cm; i++) c.fillText(String(i), cm * 0.25, i * cm * 2.54 + cm * 0.3);
  });
  const mat = new Mesh(new PlaneGeometry(w, d), new MeshStandardMaterial({ map: art, roughness: 0.85, ...decal }));
  mat.name = "Cutting mat";
  mat.rotation.x = -Math.PI / 2;
  mat.position.set((x0 + x1) / 2, 0.0012, (z0 + z1) / 2);
  mat.receiveShadow = true;
  return mat;
}

/**
 * The big laminated world map from my room: drawn from public-domain Natural Earth data into
 * public/textures/world-map.webp (scripts/world-map.mjs). Pinned at the corners, a little sheen.
 */
function wallMap(onReady: () => void): Group {
  const g = new Group();
  const W = 1.12;
  const H = 0.56;
  const material = new MeshStandardMaterial({ color: "#a9c6d6", roughness: 0.32 });
  new TextureLoader().load(
    "/textures/world-map.webp",
    (t) => {
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = 8;
      material.map = t;
      material.color.set("#ffffff");
      material.needsUpdate = true;
      onReady();
    },
    undefined,
    () => {}, // no map yet: a plain sheet
  );
  const sheet = new Mesh(new PlaneGeometry(W, H), material);
  sheet.position.z = 0.002;
  const pin = new MeshStandardMaterial({ color: "#b8412c", roughness: 0.4 });
  for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const p = new Mesh(new SphereGeometry(0.006, 12, 8), pin);
    p.position.set(x * (W / 2 - 0.015), y * (H / 2 - 0.015), 0.008);
    g.add(p);
  }
  g.add(sheet);
  return g;
}

export function personalMap(onReady: () => void) {
  const map = hang(wallMap(onReady), 0, 0, 0, 0.56);
  addMapPostcards(map);
  map.scale.setScalar(0.81);
  return map;
}

/** The two leaves share a single graph-paper spread with a taped Dallas print. */
function notebook(): Group {
  const g = new Group();
  const page = printTexture(720, 492, (c) => {
    c.fillStyle = "#5b91b547";
    for (let x = 0; x < 720; x += 16) c.fillRect(x, 0, 1, 492);
    for (let y = 0; y < 492; y += 16) c.fillRect(0, y, 720, 1);
    const blue = "#183969";
    const pen = "bold 25px 'Segoe Print', 'Bradley Hand', cursive";
    c.fillStyle = blue;
    c.font = pen;
    c.fillText("Christen Jacquottet", 22, 47, 310);
    c.fillStyle = "#b02e22";
    c.fillRect(21, 55, 271, 2);
    c.save();
    c.translate(44, 92);
    c.rotate(-0.09);
    c.fillStyle = "#3b2f1e49";
    c.fillRect(3, 6, 244, 264);
    c.fillStyle = "#fffcf3";
    c.fillRect(0, 0, 244, 264);
    dallas(c, 13, 14, 218, 190);
    c.fillStyle = blue;
    c.fillText("Dallas, TX", 51, 243, 165);
    c.fillStyle = "#d3ab6399";
    c.rotate(0.04);
    c.fillRect(68, -21, 111, 39);
    c.restore();
    // The pencil crosses the lower left and the spectacles sit over the gutter.
    c.fillStyle = "#a2422a";
    c.font = "bold 16px Consolas, monospace";
    c.fillText("FR   →   IN   →   TX", 30, 461);
    c.fillStyle = blue;
    c.font = "bold 32px 'Segoe Print', 'Bradley Hand', cursive";
    c.fillText("What if...?", 463, 59, 230);
    c.font = "bold 20px Consolas, monospace";
    const lines = ["10 REM IMAGINATION", "20 REM IMPLEMENTATION", '30 PRINT "HELLO, WORLD"', "40 GOTO 30"];
    lines.forEach((line, i) => c.fillText(line, 405, 139 + i * 32, 284));
    c.save();
    c.translate(515, 283);
    c.rotate(0.058);
    c.strokeStyle = blue;
    c.lineWidth = 3;
    c.lineJoin = "round";
    c.stroke(new Path2D("M0 1L137 0L134 89L1 91Z M9 9L128 11L126 79L10 81Z M1 91L-13 127L156 128L134 89 M-13 127L-12 134L154 135L156 128 M11 100H128 M6 108H134 M21 116H113"));
    c.fillStyle = blue;
    c.font = pen;
    c.fillText("] RUN", 22, 56, 95);
    c.strokeStyle = "#ad3c28";
    c.stroke(new Path2D("M-31 -51Q-19 -15 -64 -2M-57 -13L-64 -2L-51 3"));
    c.restore();
    c.font = "bold 15px Consolas, monospace";
    c.fillText("BASIC   /   APPLE II", 493, 467);
    const crease = c.createLinearGradient(310, 0, 413, 0);
    crease.addColorStop(0, "#58391c00");
    crease.addColorStop(0.49, "#43382752");
    crease.addColorStop(0.5, "#35291f91");
    crease.addColorStop(0.51, "#43382752");
    crease.addColorStop(1, "#58391c00");
    c.fillStyle = crease;
    c.fillRect(310, 0, 103, 492);
  }, "#f8f2de");

  const cover = new MeshStandardMaterial({ color: "#2f4a3a", roughness: 0.8 });
  const base = new Mesh(new BoxGeometry(0.31, 0.006, 0.21), cover);
  base.position.y = 0.003;
  const blocks = mergeGeometries([
    new BoxGeometry(0.15, 0.004, 0.205).translate(-0.077, 0.008, 0),
    new BoxGeometry(0.15, 0.0005, 0.205).translate(0.077, 0.0059, 0),
  ]);
  const spread = new PlaneGeometry(0.304, 0.205, 76, 1).rotateX(-Math.PI / 2);
  const pos = spread.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setY(i, x < 0 ? 0.0102 : x === 0 ? 0.0061 : 0.0064);
  }
  spread.computeVertexNormals();
  g.add(base, new Mesh(blocks, new MeshStandardMaterial({ color: "#ead8b3", roughness: 0.94 })),
    new Mesh(spread, new MeshStandardMaterial({ map: page, roughness: 0.92, ...decal })));
  return g;
}

/** A 1980s wooden tennis racquet, lying on the desk. */
export function racquet(): Group {
  const g = new Group();
  const wood = new MeshStandardMaterial({ color: "#a8743f", roughness: 0.45 });
  const headA = 0.115; // half-length of the oval head
  const headB = 0.0875; // half-width
  const pts = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    return new Vector3(Math.sin(a) * headB, 0, -Math.cos(a) * headA - headA);
  });
  g.add(new Mesh(new TubeGeometry(new CatmullRomCurve3(pts, true), 96, 0.007, 8, true), wood));
  // strings
  const strings = canvas(256, 320, (ctx) => {
    ctx.strokeStyle = "rgba(236,230,210,0.95)";
    ctx.lineWidth = 2;
    for (let x = 8; x < 256; x += 14) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 320); ctx.stroke(); }
    for (let y = 8; y < 320; y += 14) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  });
  const bed = new Mesh(
    new ShapeGeometry(new Shape().absellipse(0, 0, headB - 0.004, headA - 0.004, 0, Math.PI * 2, false, 0)),
    new MeshBasicMaterial({ map: strings, transparent: true, alphaTest: 0.3, side: DoubleSide, color: "#bdb6a2" }),
  );
  // ShapeGeometry UVs are in metres; stretch them to 0..1 across the bed.
  const uv = bed.geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (headB * 2) + 0.5, uv.getY(i) / (headA * 2) + 0.5);
  bed.rotation.x = -Math.PI / 2;
  bed.position.z = -headA;
  g.add(bed);
  // throat and handle
  for (const side of [-1, 1]) {
    const throat = new CatmullRomCurve3([new Vector3(side * headB * 0.55, 0, -0.012), new Vector3(side * 0.02, 0, 0.05), new Vector3(side * 0.012, 0, 0.09)]);
    g.add(new Mesh(new TubeGeometry(throat, 12, 0.006, 6), wood));
  }
  const shaft = new Mesh(new CylinderGeometry(0.014, 0.014, 0.06, 8), wood);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.1;
  const grip = new Mesh(new CylinderGeometry(0.016, 0.017, 0.17, 8), new MeshStandardMaterial({ color: "#5a3a22", roughness: 0.7 }));
  grip.rotation.x = Math.PI / 2;
  grip.position.z = 0.215;
  g.add(shaft, grip);
  return g;
}

function tennisBall(): Mesh {
  const map = canvas(256, 128, (ctx) => {
    ctx.fillStyle = "#cfdc48";
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,200" : "120,130,30"},0.12)`;
      ctx.fillRect(Math.random() * 256, Math.random() * 128, 2, 2);
    }
    ctx.strokeStyle = "#f3f1e6";
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 4) {
      const y = 64 + Math.sin((x / 256) * Math.PI * 4) * 30;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
  return new Mesh(new SphereGeometry(0.0335, 24, 16), new MeshStandardMaterial({ map, roughness: 0.95 }));
}

/** A felt pennant from college tennis. */
function pennant(): Mesh {
  const map = canvas(512, 192, (ctx) => {
    ctx.fillStyle = "#4b2a6e";
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = "#f0f0f0";
    ctx.fillRect(0, 0, 44, 192);
    ctx.fillStyle = "#e9b84a";
    ctx.font = "bold 54px Georgia, 'Times New Roman', serif";
    ctx.fillText("TAYLOR", 70, 92);
    ctx.font = "bold 30px Georgia, serif";
    ctx.fillText("TENNIS", 74, 136);
  });
  const shape = new Shape().moveTo(0, 0.07).lineTo(0.42, 0).lineTo(0, -0.07).closePath();
  const geo = new ShapeGeometry(shape);
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.42, uv.getY(i) / 0.14 + 0.5);
  const m = new Mesh(geo, new MeshStandardMaterial({ map, roughness: 1, side: DoubleSide }));
  m.rotation.z = -0.08;
  return m;
}

/** Signed travel print, in the same inks as the SplatRoll contact print. */
function reunionPrint() {
  const print = printTexture(420, 560, (g) => {
    island(g, 19, 19, 382, 411);
    g.fillStyle = "#143f42";
    g.textAlign = "center";
    g.font = "900 59px Arial, sans-serif";
    g.fillText("LA RÉUNION", 210, 493, 379);
    g.font = "bold 17px Consolas, monospace";
    g.fillText("OCÉAN INDIEN     •     C. JACQUOTTET", 210, 531, 365);
  });
  print.flipY = false; // glTF UVs
  return print;
}

/** A brass physical bitcoin, the kind people bought in 2016. */
function bitcoin(): Group {
  const face = canvas(256, 256, (g) => {
    const grad = g.createRadialGradient(110, 100, 10, 128, 128, 128);
    grad.addColorStop(0, "#f6d77a");
    grad.addColorStop(1, "#b8862e");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(90,60,10,0.55)";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(128, 128, 112, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "rgba(90,60,10,0.75)";
    g.font = "bold 120px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("₿", 128, 132);
    g.font = "bold 20px Georgia, serif";
    g.fillText("BITCOIN", 128, 46);
    g.fillText("1 BTC", 128, 214);
  });
  const edge = new MeshStandardMaterial({ color: "#c89a3c", metalness: 0.9, roughness: 0.35 });
  const top = new MeshStandardMaterial({ map: face, metalness: 0.85, roughness: 0.35 });
  const coin = new Mesh(new CylinderGeometry(0.02, 0.02, 0.0032, 40), [edge, top, top]);
  coin.position.y = 0.0016;
  const g = new Group();
  g.add(coin);
  return g;
}

/** A graduation cap with a purple-and-gold tassel (Taylor's colours). */
function mortarboard(): Group {
  const g = new Group();
  const cloth = new MeshStandardMaterial({ color: "#151417", roughness: 0.9 });
  const skull = new Mesh(new CylinderGeometry(0.085, 0.09, 0.07, 28, 1, true), new MeshStandardMaterial({ color: "#151417", roughness: 0.9, side: DoubleSide }));
  skull.position.y = 0.035;
  const board = new Mesh(new BoxGeometry(0.25, 0.006, 0.25), cloth);
  board.position.y = 0.073;
  board.rotation.y = Math.PI / 4;
  const button = new Mesh(new CylinderGeometry(0.008, 0.008, 0.006, 12), new MeshStandardMaterial({ color: "#e0b44a", roughness: 0.5 }));
  button.position.y = 0.079;
  const gold = new MeshStandardMaterial({ color: "#e0b44a", roughness: 0.7 });
  const cord = new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0.08, 0), new Vector3(0.09, 0.078, 0.02), new Vector3(0.155, 0.074, 0.04), new Vector3(0.16, 0.03, 0.045)]), 16, 0.0018, 5), gold);
  const tassel = new Mesh(new CylinderGeometry(0.004, 0.008, 0.045, 10), new MeshStandardMaterial({ color: "#5b2d86", roughness: 0.85 }));
  tassel.position.set(0.16, 0.023, 0.045);
  g.add(skull, board, button, cord, tassel);
  return g;
}

export function prepareReunionFrame(frame: Object3D) {
  frame.updateWorldMatrix(true,true);
  frame.traverse((o) => {
    const mesh = o as Mesh;
    const mat = mesh.material as MeshStandardMaterial | undefined;
    if (!mesh.isMesh || !mat) return;
    if (mat.name.includes("artwork")) {
      // The packed backing sheet has normals but no UVs. Register the print
      // to its upright rectangle before posing the frame on the shelf or wall.
      if(!mesh.geometry.hasAttribute('uv')){
        const geometry=mesh.geometry.clone(), pos=geometry.getAttribute('position');
        const corners=Array.from({length:pos.count},(_,i)=>
          new Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld));
        const area=new Box3().setFromPoints(corners);
        const size=area.getSize(new Vector3());
        geometry.setAttribute('uv',new Float32BufferAttribute(corners.flatMap(p=>[
          (p.x-area.min.x)/size.x,(area.max.y-p.y)/size.y
        ]),2));
        mesh.geometry=geometry;
      }
      mat.map = reunionPrint();
      mat.color.set("#ffffff");
      mat.needsUpdate = true;
    }
    if (mat.name.includes("glass")) mesh.visible = false; // its tint hid the print
  });
}

/** A picture frame around `art`: dark wood, a cream mat, the art. Faces +z, back at z = 0. */
function framed(art: CanvasTexture, w: number, h: number, wood = "#3a2a1e", mat = 0.025): Group {
  const g = new Group();
  const border = 0.018;
  const woodMat = new MeshStandardMaterial({ color: wood, roughness: 0.55 });
  const W = w + 2 * (mat + border);
  const H = h + 2 * (mat + border);
  for (const [bw, bh, x, y] of [[W, border, 0, (H - border) / 2], [W, border, 0, -(H - border) / 2], [border, H, -(W - border) / 2, 0], [border, H, (W - border) / 2, 0]]) {
    const b = new Mesh(new BoxGeometry(bw, bh, 0.02), woodMat);
    b.position.set(x, y, 0.01);
    g.add(b);
  }
  const back = new Mesh(new PlaneGeometry(W - border, H - border), new MeshStandardMaterial({ color: "#efe8d6", roughness: 0.9 }));
  back.position.z = 0.006;
  const pic = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map: art, roughness: 0.8, ...decal }));
  pic.position.z = 0.007;
  g.add(back, pic);
  return g;
}

/** The baccalauréat, framed. No name, just the document's look. */
function diploma(): Group {
  const art = canvas(420, 300, (g) => {
    g.fillStyle = "#efe3c4";
    g.fillRect(0, 0, 420, 300);
    g.strokeStyle = "#9a7b4a";
    g.lineWidth = 3;
    g.strokeRect(12, 12, 396, 276);
    g.lineWidth = 1;
    g.strokeRect(18, 18, 384, 264);
    g.fillStyle = "#3a3024";
    g.textAlign = "center";
    g.font = "11px Georgia, serif";
    g.fillText("RÉPUBLIQUE FRANÇAISE", 210, 44);
    g.font = "bold 26px Georgia, serif";
    g.fillText("DIPLÔME", 210, 86);
    g.font = "bold 17px Georgia, serif";
    g.fillText("DU BACCALAURÉAT GÉNÉRAL", 210, 112);
    g.fillStyle = "rgba(58,48,36,0.35)";
    for (let i = 0; i < 6; i++) g.fillRect(60, 140 + i * 16, i % 3 === 2 ? 180 : 300, 4);
    g.strokeStyle = "rgba(120,60,40,0.6)";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(90, 245, 26, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(270, 252);
    g.bezierCurveTo(290, 230, 310, 262, 340, 240);
    g.stroke();
  });
  return framed(art, 0.3, 0.214, "#2d2219", 0.02);
}

/** Pixel art from the digital-art-collector years: a small portrait in a hoodie and shades. */
function pixelPortrait(): Group {
  const rows = [
    "................",
    ".....hhhhhh.....",
    "....hhhhhhhh....",
    "...hhssssssh....",
    "...hssssssssh...",
    "...hkkkkskkkh...",
    "...hkkkkskkkh...",
    "...hssssssssh...",
    "...hsssmmsssh...",
    "....hssssssh....",
    "...ooosssssooo..",
    "..oooooooooooo..",
    "..oooo3ooooooo..",
    "..oooooooooooo..",
    "..oooooooooooo..",
    "................",
  ];
  const colors: Record<string, string> = { ".": "#7cc6b8", h: "#3a2618", s: "#e6b48c", k: "#101014", m: "#a8564a", o: "#e5533d", "3": "#f4f0e6" };
  const art = canvas(16, 16, (g) => {
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      g.fillStyle = colors[c];
      g.fillRect(x, y, 1, 1);
    }));
  });
  art.magFilter = NearestFilter;
  art.minFilter = NearestFilter;
  art.generateMipmaps = false;
  return framed(art, 0.15, 0.15, "#111", 0.02);
}

/** The workbench cork board under the right shelf: cork grain, old pinholes and a ruled reference card. */
function corkboard(redraw: () => void): Group {
  const W = 512;
  const H = 360;
  const art = printTexture(W, H, (g) => {
    g.fillStyle = "#a87a4f";
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4200; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? "82,48,22" : "232,196,148"},${0.11 + Math.random() * 0.16})`;
      g.fillRect(Math.random() * W, Math.random() * H, 1.5 + Math.random() * 2.5, 1.5 + Math.random() * 2.5);
    }
    // Inner frame shadow along the cork edges
    const inner = g.createLinearGradient(0, 0, 0, 26);
    inner.addColorStop(0, "rgba(35,20,10,0.28)");
    inner.addColorStop(1, "rgba(35,20,10,0)");
    g.fillStyle = inner;
    g.fillRect(0, 0, W, 26);

    // Faint old pinholes scattered where earlier notes were tacked
    g.fillStyle = "rgba(45,26,12,0.45)";
    for (const [px, py] of [[76, 52], [218, 48], [94, 286], [268, 304], [430, 268]]) {
      g.beginPath();
      g.arc(px, py, 2.2, 0, Math.PI * 2);
      g.fill();
    }

  });
  const board = framed(art, 0.6, 0.42, "#5a3a28", 0);
  const map = new TextureLoader().load("/textures/notes/bench-slip.webp", redraw);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const slip = new Mesh(new PlaneGeometry(.196,.127), new MeshStandardMaterial({map, alphaTest: .44, roughness: .94}));
  slip.position.set(.178,.108,.008);
  slip.rotation.z = -.045;
  board.add(slip);
  // Battens space the cork clear of the raised horizontal door rib.
  const wood = new MeshStandardMaterial({ color: "#544132", roughness: .82 });
  for (const y of [-.195, .195]) {
    const batten = new Mesh(new BoxGeometry(.58, .024, .044), wood);
    batten.position.set(0, y, -.022);
    board.add(batten);
  }
  return board;
}

/**
 * Puts `light` where the lamp's bulb is, shining out of the shade, and keeps it there when the lamp
 * is moved (`light.userData.sync`, called on every relight). The bulb is the lamp's "light"
 * material; the shade is the lamp body around it, so the opening is away from the shade's middle.
 */
function fitBulb(lamp: Object3D, light: SpotLight): boolean {
  lamp.updateMatrixWorld(true);
  let bulb: Mesh | undefined;
  let body: Mesh | undefined;
  lamp.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || (m.material as MeshStandardMaterial).transparent) return;
    if ((m.material as MeshStandardMaterial).name.endsWith("_light")) bulb = m;
    else body ??= m;
  });
  if (!bulb || !body) return false;
  // The bulb is screwed in along the shade's axis, so its long axis is the way the light goes;
  // of the two ends, the one away from the shade's middle is the opening.
  const world = (mesh: Mesh) => {
    const pos = mesh.geometry.getAttribute("position");
    return Array.from({ length: pos.count }, (_, i) => new Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
  };
  const glassPts = world(bulb);
  const center = glassPts.reduce((sum, v) => sum.add(v), new Vector3()).divideScalar(glassPts.length);
  const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const v of glassPts) {
    const d = v.clone().sub(center).toArray();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i * 3 + j] += d[i] * d[j];
  }
  let axis = new Vector3(0.3, 0.5, 0.8);
  for (let i = 0; i < 60; i++) {
    const [x, y, z] = axis.toArray();
    axis = new Vector3(cov[0] * x + cov[1] * y + cov[2] * z, cov[3] * x + cov[4] * y + cov[5] * z, cov[6] * x + cov[7] * y + cov[8] * z).normalize();
  }
  const near = world(body).filter((v) => v.distanceTo(center) < 0.08);
  const shadeMiddle = near.reduce((sum, v) => sum.add(v), new Vector3()).divideScalar(Math.max(1, near.length));
  if (axis.dot(shadeMiddle.sub(center)) > 0) axis.negate();
  const at = lamp.worldToLocal(center.clone());
  const aim = lamp.worldToLocal(center.clone().addScaledVector(axis, 0.5));
  const glass = bulb.material as MeshStandardMaterial;
  glass.emissive.set("#ffd9a0");
  glass.emissiveIntensity = 2.5;
  // The cone lights the desk; the spill light (made in desk.ts, so the light count never changes)
  // sits just inside the shade and lights it and the wall around it, the way a real bulb does.
  const inShade = lamp.worldToLocal(center.clone().addScaledVector(axis, -0.03));
  light.userData.bulb = glass;
  const sync = () => {
    lamp.updateMatrixWorld(true);
    light.position.copy(lamp.localToWorld(at.clone()));
    light.target.position.copy(lamp.localToWorld(aim.clone()));
    light.target.updateMatrixWorld();
    (light.userData.spill as PointLight | undefined)?.position.copy(lamp.localToWorld(inShade.clone()));
  };
  light.userData.sync = sync; // starts once the lamp is in the scene (see addProps)
  return true;
}

/**
 * Loads and arranges the desk props around the computer. `bounds` is the computer's world box;
 * the lamp's light is moved onto the lamp's bulb. Every prop is registered in `props` by name and
 * then posed from the layout. The loaded models are built off-scene and handed to `prepare`
 * (shaders compiled, textures uploaded, after any camera move) before they appear, so they never
 * stall a frame. Calls `onChange` whenever the scene needs a frame.
 */
export async function addProps(
  scene: Scene,
  loader: GLTFLoader,
  bounds: Box3,
  room: Room | Pick<Room, "desk" | "floorY" | "wallZ" | "window">,
  light: SpotLight,
  props: Map<string, Object3D>,
  prepare: (arrivals: Object3D) => Promise<void>,
  onChange: () => void,
  disks: Disk[],
  reveal?: (batch: Object3D) => void,
) {
  const { min, max } = bounds;
  const back = room.desk.backZ;
  const front = room.desk.frontZ;
  const floor = room.floorY;
  const wall = room.wallZ;
  const layout = currentLayout();
  let into: Object3D = scene;
  let rackCtx: PropCtx["rack"] = null;
  const put = (name: string, o: Object3D) => {
    // The editor picks by layout key. In the cabin use the project's caption
    // instead of the HUD's old per-layout names ("Ripeness sheet", etc.).
    const hotspot = o.userData.hotspot;
    o.name = !editing && hotspot?.kind === "paper" ? `paper:${hotspot.label}` : name;
    o.userData.home = poseOf(o); // where the code put it, for the editor's reset
    o.traverse((m) => {
      const mesh = m as Mesh;
      if (!mesh.isMesh) return;
      const soft = (mesh.material as MeshStandardMaterial).transparent;
      // The lamp's shade casts (so its light only leaves through the opening), its bulb doesn't.
      const bulb = (mesh.material as MeshStandardMaterial).name?.endsWith("_light");
      mesh.castShadow = !soft && !bulb;
      mesh.receiveShadow = !soft;
    });
    applyPose(o, layout[name]);
    props.set(name, o);
    into.add(o);
    return o;
  };
  const onWall = (o: Object3D, x: number, y: number, height: number) => hang(o, x, y, wall, height);
  // The window sill: things stand on it inside the reveal, against the glass.
  const sill = room.window;
  const onSill = (o: Object3D, x: number, opts: PlaceOpts) => place(o, x, wall + 0.09, { ...opts, y: 0.201, shadow: true });

  // The code-made props first: they cost nothing to load.
  // The ceramic is already 9.5 cm tall. Invisible steam billboards extend below its origin.
  const cup = new Group();
  cup.add(mug(), blob(0.12, 0.11));
  cup.position.set(max.x + 0.06, 0, max.z - 0.06);
  put("mug", cup);
  put("floppies", place(diskBox(disks), min.x - 0.14, max.z - 0.02, { width: Math.max(0.152, 0.06 + disks.length * 0.016), rotY: 0.25 }));
  put("notebook", place(notebook(), min.x + 0.02, max.z + 0.17, { width: 0.31, rotY: 0.12 }));
  // Hang the racquet from the two pegs on the surviving galley partition.
  if ("windowFrame" in room) {
    const bat = racquet();
    bat.rotation.x = Math.PI / 2;
    const holder = put("racquet", hang(bat, 0, 0, 0, 0.66));
    holder.rotation.set(0, -Math.PI / 2, 0);
    holder.scale.setScalar(1);
    holder.position.copy(room.deck.position).add(new Vector3(.266, 1.26, -.99));
  }
  put("ball", place(tennisBall(), room.desk.maxX - 0.3, back + 0.12, { height: 0.067 }));
  // The cutting mat under the computer, and the big world map behind it, like the one in my room.
  scene.add(cuttingMat(min.x - 0.12, max.x + 0.16, back + 0.03, max.z + 0.05));
  // Size the paper, postcards and threads together to clear the flange and the bookshelf.
  if ("windowFrame" in room) {
    const map = personalMap(onChange);
    map.position.set(0.005, 0.58, wall + 0.002);
    put("worldmap", map);
  }
  put("cube", place(rubik(), min.x - 0.25, max.z + 0.2, { height: 0.057, rotY: 0.5 }));
  put("bitcoin", place(bitcoin(), max.x + 0.16, max.z + 0.03, { width: 0.04 }));
  // The right wall: a floating shelf (books, the framed things leaning on it, the grad cap), the cork
  // board of places under it and the pennant beside.
  const shelfY = 0.71;
  const shelfX = 1.58;
  const onShelf = (o: Object3D, x: number, opts: PlaceOpts) => place(o, shelfX + x, wall + 0.085, { ...opts, y: shelfY, shadow: true });
  if ("windowFrame" in room) {
    put("shelf", shelf(shelfX, shelfY, wall, 0.42, 0.208));
    put("shortwave-receiver", shortwaveReceiver());
    put("books", onShelf(books(9), -0.22, { width: 0.24 }));
    put("pennant", hang(pennant(), 1.3, 0.42, wall, 0.14));
    const diplomaFrame = diploma();
    diplomaFrame.rotation.x = -0.1; // leaning on the wall
    put("diploma", onShelf(diplomaFrame, 0.08, { height: 0.15, rotY: -0.05 }));
    const portrait = pixelPortrait();
    portrait.rotation.x = -0.12; // leaning back against the glass
    put("pixelart", onSill(portrait, sill.x0 - 0.32, { height: 0.15 }));
    put("corkboard", onWall(corkboard(onChange), shelfX, 0.32, 0.3));
    put("mortarboard", onSill(mortarboard(), sill.x0 - 0.09, { width: 0.18, rotY: 0.3 }));

    // Keep the original placement IDs for saved layouts and physical support audits.
    // Each printed project uses a single material and a hotspot on the holder.
    const hoistSpot = (sheet: Mesh, holder: Group) => {
      if (sheet.userData.hotspot) {
        holder.userData.hotspot = sheet.userData.hotspot;
        delete sheet.userData.hotspot;
      }
      return holder;
    };
    const paperOnDesk = (sheet: Mesh, x: number, z: number, opts: PlaceOpts) =>
      hoistSpot(sheet, place(sheet, x, z, { shadow: false, ...opts }));
    const paperOnWall = (sheet: Mesh, x: number, y: number, z: number, height: number) =>
      hoistSpot(sheet, hang(sheet, x, y, z, height));

    put("crawler", paperOnDesk(splatRollPrint(), 0.026, 0.341, { width: 0.178, rotY: -0.14, y: 0.0018 }));
    put("converter", paperOnWall(demoTwinCue(), shelfX - 0.065, 0.315, wall + 0.006, 0.205));
    put("avocados", paperOnDesk(dyeDropProof(), -0.462, 0.095, { width: 0.138, rotY: 0.18, y: 0.0014 }));
    put("voicestrip", paperOnDesk(punditTicket(), 0.695, 0.242, { width: 0.164, rotY: -0.45, y: 0.0014 }));
    put("pantrymap", paperOnDesk(gapFinderListing(), -0.635, 0.478, { width: 0.182, rotY: 0.22, y: 0.0014 }));
  }
  if ('deck' in room) fitLiveDesk(props, room, 'fixtures');
  onChange();

  let gltf: GLTF;
  try {
    gltf = await loader.loadAsync(BENCH_URL);
  } catch {
    return; // the scene is complete without them
  }
  const byName = Object.fromEntries(gltf.scenes.map(o => [o.name, o])) as Record<string, Group | undefined>;
  const arrivals = new Group(); // off-scene until `prepare` is done
  into = arrivals;
  const add = (name: string, fn: (o: Group) => Object3D) => {
    const o = byName[name];
    if (o) put(name, fn(o));
  };

  if (byName.lamp) {
    // A clamp lamp, clamped to the back edge, reaching over the keyboard.
    const lamp = put("lamp", place(byName.lamp, min.x - 0.16, back + 0.025, { height: 0.5, rotY: 0.85, y: -0.045 }));
    if (fitBulb(lamp, light)) {
      light.angle = 0.62;
      light.penumbra = 0.55;
      light.distance = 3;
      light.userData.on = 2.6; // a 60 W bulb a hand's width from the desk
    }
  }
  add("globe", (o) => place(o, min.x - 0.42, back + 0.2, { height: 0.32, rotY: 2.4 }));
  add("super8", (o) => place(o, min.x - 0.42, max.z + 0.06, { height: 0.17, rotY: 0.9 }));
  add("spectacles", (o) => place(o, min.x + 0.1, max.z + 0.14, { width: 0.13, rotY: 0.35, y: 0.0115 }));
  add("duck", (o) => place(o, min.x - 0.08, max.z - 0.17, { height: 0.065, rotY: 0.6 }));
  const player = walkman();
  player.position.set(max.x + 0.30, 0, front - 0.14);
  player.rotation.y = -0.32;
  put("cassette", player);
  for (const volume of [1, 2] as const) {
    const tape = cassette(volume);
    tape.position.set(max.x + (volume === 1 ? 0.44 : 0.56), 0.001, front - (volume === 1 ? 0.12 : 0.09));
    tape.rotation.y = volume === 1 ? 0.16 : -0.14;
    put(`mix-${volume}`, tape);
  }
  if (byName.phone) {
    // The handset is its own part, so a click can lift it out of the cradle.
    const kit = byName.phone;
    const handset = piece(kit, "sellphone_low.002_phone.001_0");
    // The loader drops the dots from node names: in props.glb the handset is "sellphone_low002". It
    // lifts where it is (a clone of its packed geometry comes out garbled).
    const inPlace = handset ? null : kit.getObjectByName("sellphone_low002");
    if (inPlace) inPlace.name = "handset";
    const phone = new Group();
    for (const o of [...kit.children]) if (o.name !== "sellphone_low.002_phone.001_0") phone.add(o);
    if (handset) {
      handset.name = "handset";
      phone.add(handset);
    }
    const holder = place(phone, max.x + 0.36, back + 0.22, { height: 0.12, rotY: -0.35, shadow: false });
    // The trailing cord doubles the footprint. Keep the contact shadow under the base.
    const contact = blob(.23, .25);
    contact.position.set(.025, .0006, .157);
    holder.add(contact);
    rigPhoneLead(holder);
    put("phone", holder);
  }
  add("answering", (o) => place(o, max.x + 0.14, back + 0.08, { width: 0.14, rotY: -0.2 })); // behind the drives, with the phone
  if (byName.pens) {
    const kit = byName.pens;
    const cup = penCup(kit);
    put("pens", cup ? place(cup, max.x + 0.24, back + 0.08, { height: 0.17, rotY: 0.9 }) : place(kit, max.x + 0.08, back + 0.36, { width: 0.15, rotY: 0.9 }));
    const eraser = piece(kit, "stationery_supplies_eraser", true);
    if (eraser) put("eraser", place(eraser, max.x + 0.32, back + 0.2, { width: 0.044, rotY: 0.4 }));
    const pencil = piece(kit, "stationery_supplies_pencil_old", true);
    if (pencil) put("pencil", place(pencil, min.x - 0.08, max.z + 0.33, { width: 0.094, rotY: -0.3 }));
  }
  add("camera", (o) => place(o, max.x + 0.2, max.z + 0.1, { width: 0.15, rotY: -0.7 }));
  if ("windowFrame" in room) {
    add("plant", (o) => onSill(o, sill.x1 - 0.42, { height: 0.2 }));
    add("clock", (o) => hang(o, shelfX + 0.1, 0.88, wall, 0.17));
  }
  add("clapper", (o) => place(o, min.x - 0.14, back + 0.1, { width: 0.22, rotY: 1.35 })); // imagination side, by the globe
  add("breadboard", (o) => place(o, max.x + 0.58, back + 0.36, { width: 0.15, rotY: -0.3 }));
  add("multimeter", (o) => place(o, max.x + 0.60, back + 0.21, { height: 0.12, rotY: -0.48 }));
  add("joystick", (o) => place(o, max.x + 0.12, max.z + 0.18, { height: 0.11, rotY: -0.3 }));
  put("headphones", place(headphones(), max.x + 0.62, front - 0.28, { rotY: -0.35 }));
  // The active lab occupies the three shelves visible above the desktop.
  if (byName.rack) {
    const labX = room.desk.maxX + 0.5;
    const labZ = wall + 0.22;
    const turn = -0.55; // turned towards the chair
    const rack = put("rack", place(byName.rack, labX, labZ, { height: 1.3, rotY: turn, y: floor, shadow: true }));
    rack.updateMatrixWorld(true);
    const down = new Raycaster(new Vector3(labX, floor + 3, labZ), new Vector3(0, -1, 0));
    const tops = [...new Set(down.intersectObject(rack, true).filter((h) => h.face && h.face.normal.y > 0.5).map((h) => Math.round(h.point.y * 1000) / 1000))].sort((a, b) => a - b);
    const along = new Vector3(Math.cos(turn), 0, -Math.sin(turn)); // the rack's width, in the room
    const onRack = (name: string, level: number, dx: number, opts: PlaceOpts, lift = 0) => {
      const o = byName[name];
      const y = tops[tops.length - 1 - level];
      if (!o || y === undefined) return null;
      return put(name, place(o, labX + along.x * dx, labZ + along.z * dx, { ...opts, rotY: turn + (opts.rotY ?? 0), y: y + lift, shadow: opts.shadow ?? true }));
    };
    const crt = onRack("crt", 0, -0.135, { height: 0.255 });
    if (crt) fitCrtScreen(crt, onChange);
    const sw = onRack("switch", 1, -0.13, { width: 0.24 });
    const ports = sw ? addSwitchLeds(sw) : null;
    const nas = onRack("nas", 1, 0.18, { height: 0.19, shadow: false });
    onRack("c64", 2, -0.165, { width: 0.29, rotY: -0.04 });
    const top = tops[tops.length - 1];
    const dockX = 0.178;
    if (top !== undefined) {
      const hook = patchHook();
      hook.position.set(labX, top - 0.026, labZ).addScaledVector(along, 0.333)
        .addScaledVector(new Vector3(Math.sin(turn), 0, Math.cos(turn)), 0.152);
      hook.rotation.y = turn;
      hook.userData.hotspot = spot("spare patch leads", "ready for the next node");
      put("patchleads", hook);
      const server = labServer();
      server.position.set(labX + along.x * dockX, top, labZ + along.z * dockX);
      server.rotation.y = turn;
      put("server", server);
      for (const [name, offset, height] of [["thinkpad", -0.052, 0.205], ["macbook", 0.048, 0.186]] as const) {
        const laptop = byName[name];
        if (!laptop) continue;
        laptop.rotation.z = Math.PI / 2;
        onRack(name, 0, dockX + offset, { height, shadow: false }, 0.067);
      }
    }

    // ── the rest of the lab, made in code (lab.ts): fitted to the rack's width ─────────────────
    const half = widthOf(rack.children[0]) / 2;
    const fit = (dx: number, w: number) => Math.max(-(half - 0.03) + w / 2, Math.min(half - 0.03 - w / 2, dx));
    const onLevel = (name: string, o: Object3D, level: number, dx: number, w: number, opts: PlaceOpts, hotspot: ReturnType<typeof spot>) => {
      const y = tops[tops.length - 1 - level];
      if (y === undefined) return null;
      const d = fit(dx, w);
      const holder = put(name, place(o, labX + along.x * d, labZ + along.z * d, { ...opts, rotY: turn + (opts.rotY ?? 0), y, shadow: opts.shadow ?? true }));
      holder.userData.hotspot = hotspot;
      return holder;
    };
    rackCtx = { x: labX, z: labZ, turn, along, tops, half, onLevel };
    const nasTop = nas ? nas.position.y + 0.19 : tops[tops.length - 2];
    const pis = nasTop === undefined ? null : put("picluster", place(piCluster(), labX + along.x * 0.18, labZ + along.z * 0.18, {
      width: 0.086, rotY: turn + 0.08, y: nasTop, shadow: false,
    }));
    const drawers = onLevel("drawers", partsDrawers(), 2, 0.052, 0.12, { width: 0.12 }, spot("parts drawers", "resistors, mostly"));
    if (drawers) {
      drawers.updateWorldMatrix(true, true);
      const top = new Box3().setFromObject(drawers.children[0], true).max.y;
      const spool = put("spool", place(cableSpool(), drawers.position.x, drawers.position.z, { height: 0.077, y: top, rotY: turn + 0.4, shadow: false }));
      spool.userData.hotspot = spot("a spool of cat6", "for the next run");
    }
    const iron = onLevel("soldering", solderingStation(), 2, 0.272, 0.15, { width: 0.15, rotY: -0.14 }, spot("soldering station", "the tip's cold"));
    const upsBox = onLevel("ups", ups(), 1, -0.302, 0.08, { height: 0.145 }, spot("the UPS", "relay backup power"));
    onLevel("drives", spareDrives(), 2, 0.158, 0.08, { width: 0.088, rotY: 0.12 }, spot("spare drives", "backups of the backups"));

    // Ethernet from the lit ports: the uplink down the back, one to the NAS, one to the Pis, one up
    // to the PVM, one off towards the desk. Drawn in world space, parented to the rack so the
    // editor can move it as one thing.
    if (sw && ports) {
      sw.updateMatrixWorld(true);
      const out = ports.out.clone().transformDirection(sw.matrixWorld);
      const shelf = tops[tops.length - 2];
      const point = (x: number, y: number, z: number) =>
        new Vector3(labX, y, labZ).addScaledVector(along, x).addScaledVector(out, z);
      const rearPort = (device: Object3D, height: number) => {
        // Use the case itself: a contact shadow overhangs the back of the enclosure.
        device.updateWorldMatrix(true, true);
        const box = new Box3().setFromObject(device.children[0], true);
        const centre = device.getWorldPosition(new Vector3());
        const ray = new Raycaster(centre.clone().setY(box.min.y + height).addScaledVector(out, -1), out);
        return ray.intersectObject(device.children[0], true)[0]?.point ?? centre.setY(box.min.y + height);
      };
      const piJack = pis?.children[0].localToWorld(new Vector3(0.0425, 0.0115, -0.014));
      const ends = [
        [point(0.048, floor + 0.006, -0.15), point(0.19, floor + 0.004, -0.16)],
        nas && [rearPort(nas, 0.045)],
        piJack && [point(0.32, piJack.y, -0.15), piJack.clone().addScaledVector(along, 0.025), piJack],
        crt && [rearPort(crt, 0.055)],
        [point(0.024, floor + 0.012, -0.174), point(-0.32, floor + 0.006, -0.15)],
      ];
      const cables = new Group();
      ports.ports.forEach((port, i) => {
        const end = ends[i];
        if (!end) return;
        const from = sw.localToWorld(port.clone());
        const lane = i * 0.006;
        // Parallel leads clear the plug boots, lie on the shelf, then turn into the gap
        // between the switch and NAS. Branch only behind the equipment.
        const front = from.clone().addScaledVector(out, 0.079 - lane);
        const frontDepth = front.clone().sub(point(0, shelf, 0)).dot(out);
        const railX = 0.048 - lane;
        const via = [
          front.clone().addScaledVector(out, -0.012).setY(shelf + 0.008),
          front.clone().addScaledVector(along, 0.025).setY(shelf + 0.004),
          point(railX - 0.018, shelf + 0.004, frontDepth),
          point(railX, shelf + 0.004, 0.09 - lane),
          point(railX, shelf + 0.004, -0.12),
          point(railX, shelf + 0.004, -0.15 - lane),
          point(railX, end[0].y, -0.15 - lane),
          ...end,
        ];
        cables.add(ethernetRun(from, out, via, cableColour(i)));
      });
      scene.attach(cables); // world space; keep it that way
      rack.attach(cables);
      cables.name = "cables";
    }

    const shelf = tops[tops.length - 2];
    if (shelf !== undefined) {
      const strip = powerStrip();
      const front = new Vector3(Math.sin(turn), 0, Math.cos(turn));
      strip.position.set(labX, shelf - 0.047, labZ).addScaledVector(along, 0.128).addScaledVector(front, 0.147);
      strip.rotation.set(Math.PI / 2, turn, 0, "YXZ");
      strip.userData.hotspot = spot("power strip", "everything on one switch");
      put("powerstrip", strip);
      const feeds = [upsBox, iron, props.get("server")].flatMap((o) =>
        o ? [o.position.clone().addScaledVector(front, -0.09).add(new Vector3(0, 0.024, 0))] : []);
      powerCords(strip, feeds);
    }
  }
  if ("windowFrame" in room && byName.frame) {
    prepareReunionFrame(byName.frame);
    put("frame", onWall(byName.frame, shelfX - 0.05, shelfY, 0.24));
  }
  // Features (src/features) add or re-dress their props here, so they're prepared with the rest.
  if ("windowFrame" in room) {
    const featureCtx: PropCtx = { scene, room, bounds, floor, wall, back, front, put, place, hang, byName, props, rack: rackCtx, lamp: light, onChange };
    for (const f of features) {
      try {
        await f.props?.(featureCtx);
      } catch (e) {
        console.warn(`feature ${f.name}: props failed`, e);
      }
    }
  }
  if ('deck' in room) fitLiveDesk(props, room, 'bench');
  // The Super 8 rests on its side. Bake that pose into its body so the
  // holder that catches the prints has its origin flat on the desk.
  const movieCamera = props.get("super8");
  if (movieCamera && !editing) {
    for (const part of movieCamera.children) {
      if (part.name === "super8") part.name = "super8-body"; // pick the holder
      part.position.applyQuaternion(movieCamera.quaternion);
      part.position.y += movieCamera.position.y / movieCamera.scale.y;
      part.applyQuaternion(movieCamera.quaternion);
    }
    movieCamera.position.y = 0;
    movieCamera.quaternion.identity();
  }
  await prepare(arrivals);
  for (const o of [...arrivals.children]) scene.add(o);
  // The lamp switches on once it's on the desk, at its bulb (desk.ts keeps it off until then).
  (light.userData.sync as (() => void) | undefined)?.();
  if (light.userData.on) {
    light.intensity = light.userData.on as number;
    const spill = light.userData.spill as PointLight | undefined;
    if (spill) spill.intensity = 0.35;
  }
  onChange();
  return async (studyAssets?: (models: typeof byName) => void) => {
    const fittings = await loader.loadAsync("/models/fittings.glb");
    for (const item of fittings.scenes) byName[item.name] = item;
    const batch = new Group();
    into = batch;
    if (!("windowFrame" in room)) {
      const chair = byName.chair;
      if (!chair) throw new Error("Missing workstation chair");
      scene.add(put("chair", place(chair, 0, front+.32, {height:.85, y:floor})));
      studyAssets?.(byName);
      return;
    }
    add("biplane", (o) => onSill(o, sill.x0 + 0.18, { width: 0.24, rotY: 0.5 }));
    add("rugby", (o) => place(o, room.desk.minX - 0.45, wall + 0.75, { width: 0.28, rotY: -0.4, y: floor, shadow: true }));
    add("chair", (o) => place(o, min.x - 0.62, front + 0.32, { height: 0.85, rotY: 0.9, y: floor, shadow: true }));
    add("suitcase", (o) => place(o, room.desk.minX - 0.3, wall + 0.3, { width: 0.6, rotY: 0.15, y: floor, shadow: true }));
    add("skateboard", (o) => place(o, room.desk.minX - 0.12, wall + 0.2, { height: 0.7, y: floor, shadow: true }));
    // The implementation side: a breadboard mid-build, the meter behind it, the joystick by the keys.
    if (byName.pegboard) {
      const board = byName.pegboard;
      board.rotation.y = Math.PI / 2;
      put("pegboard", hang(board, room.desk.maxX + 0.62, 0.8, wall, 0.42));
      // The workshop across the passage carries the pliers, cutters and drivers.
      // This smaller collection stays with the lab for measuring and cable work.
      const pegX = room.desk.maxX + 0.62;
      const onPeg = (name: string, o: Object3D, x: number, y: number, h: number, hotspot: ReturnType<typeof spot>) => {
        const holder = put(name, hang(o, pegX + x, y, wall + 0.012, h));
        holder.userData.hotspot = { ...hotspot, kind: "rattle" };
        return holder;
      };
      // (the lower board is behind the PVM and the Mac from the chair, so these go along the top)
      onPeg("tape", tapeRoll(), -0.125, 0.95, 0.058, spot("electrical tape", "black, always black"));
      onPeg("cableloop", cableLoop("#1f1d1b"), 0.245, 0.985, 0.09, spot("a hank of cable", "coiled, for once"));
      onPeg("rule", steelRule(), 0.06, 0.985, 0.028, spot("steel rule", "twelve inches"));
    }
    // A trailing ivy on the end of the wall shelf, the vines hanging over its edge; the Kiev next to it.
    if (byName.ivy) {
      const ivy = byName.ivy;
      const s = 1.7;
      ivy.scale.setScalar(s);
      const holder = new Group();
      holder.add(ivy);
      holder.position.set(shelfX + 0.33, shelfY + 0.01 * s, wall + 0.1);
      put("ivy", holder);
    }
    add("kiev", (o) => onShelf(o, 0.21, { width: 0.13, rotY: -0.4 }));
    add("monstera", (o) => place(o, room.desk.minX - 0.3, wall + 0.35, { height: 0.95, y: floor, shadow: true }));
    fitLiveDesk(props, room, 'fittings');
    await prepare(batch);
    reveal?.(batch);
    scene.add(...[...batch.children]);
    onChange();

    // The recorder already has a folded steel tray under the expedition bookshelf.
    // Load its existing deck-space asset with the personal fittings, including at the seated desk.
    const tier = matchMedia("(max-width: 650px), (pointer: coarse)").matches ? "salvage/half" : "salvage";
    try {
      const recording = await loader.loadAsync('/models/' + tier + '/recorder.glb');
      const recorderBatch = new Group();
      into = recorderBatch;
      const recorder = put("watch-recorder", recording.scene);
      recorder.position.copy(room.deck.position);
      await prepare(recorderBatch);
      reveal?.(recorderBatch);
      scene.add(recorder);
      onChange();
    } catch (error) {
      console.warn("Radio shelf recorder unavailable", error);
    }
  };
}
