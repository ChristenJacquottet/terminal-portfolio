import { workingChair } from './forward-desk-layout';
import { openingSurfaces, readBootResponse, readOpeningFile, releaseOpeningFile, bootWork } from "./cabin-boot";
import { deskResidency, deskShadowLayer } from './desk-residency';
import { packedModel } from "./cabin-packs";
import { prefetchTranscoder, prepareCabinGPU, usePackedModels } from './cabin-compression';
import { cabinLoader } from './cabin';
import { headphoneConnection } from "./headphones";
import { portWeatherCache } from "./port-weather-cache";
import { compactTouch } from "./device";
// The desk scene: the computer on a desk in a room, with the live terminal mounted on the monitor.
// Loaded on demand by `exit`, so the terminal itself never pays for three.js.
//
// Performance rules: render only while something moves (camera tween or orbit damping), at most
// 60 fps, cap the pixel ratio (and drop it while the camera moves), shadow maps redrawn only when a
// shadow caster or light really moved, baked reflections for dusk and night, and a DOM terminal
// (CSS3D) so typing never re-uploads text as a texture.
//
// The CSS3D layer sits *under* the WebGL canvas. The tube is drawn as a transparent hole, so the
// terminal shows through exactly where the curved glass is: the bezel crops it, and the glass
// shader darkens the edges and reflects the window on top, which makes the flat page read as curved.
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Cache,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Frustum,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshPhysicalMaterial,
  NoBlending,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Raycaster,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SpotLight,
  Vector2,
  Euler,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Texture,
  Box3,
  CircleGeometry,
  Quaternion,
  Matrix3,
  Matrix4,
  PCFShadowMap,
  type Object3D,
} from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { CSS3DObject, CSS3DRenderer } from "three/examples/jsm/renderers/CSS3DRenderer.js";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { locateMachine, setFieldOutside } from "./cabin-acoustics";
import { SILL } from "./boarding-hatch";
import { cabinWalk, clearToStand, LOOK_DOWN, STANDING_EYE, walkingFov } from "./cabin-walk";
import { cabinRoute } from "./cabin-route";
import { cabinStations } from "./cabin-stations";
import { infoPopover, veil } from "./hud";
import { bus } from "./bus";
import { MODEL_CREDIT } from "./credit";
import { editing } from "./layout";
import { fileName, projects } from "./content";
import { display, findFile } from "./fs";
import type { Cue } from "./audio";
import { createInteractions, type Drive } from "./interact";
import { addProps, BENCH_URL, type Disk } from "./props";
import { ROOM_TEXTURES, buildRoom, loadRoom, type Time } from "./room";
import { pulses } from "./alive";
import { features } from "./features";
import { cabinTour } from "./features/cabin-tour";
import { povHands } from "./features/pov-hands";
import { takeTour, tourControls } from "./features/tour-request";
import { keyAt, tapKey, typeKeys } from "./features/apple-keys";
import { paintPage } from "./features/postcard";
import "./features/desk-magic.css";
import type { DeskApi, PvmScreen } from "./features/types";
import { createRoomProbe, loadDeskReflections, postSupported, settleMaterials } from "./post";

/** The tube's shape (4:3). In the monitor the terminal keeps the window's text size, see `fitTube`. */
const SCREEN_W = 800;
const SCREEN_H = 600;
const FOV = 35;
/** Initial close-up fill while warming the monitor. */
const FILL = 0.94;
/** The frame budget: the render loop never draws faster than 60 fps, whatever the display's refresh rate. */
const FRAME_MS = 1000 / 60;

/**
 * The real model, once it is in public/models. Credit is required (CC BY 4.0).
 * `screen` is in model space after normalisation; null means "find it by mesh name".
 */
export const MODEL = {
  url: "/models/apple-ii.glb",
  /** The tube's width in metres sets the scale: a 12" monitor shows about 24 cm. */
  screenWidth: 0.24,
  screenMaterial: /monitor_screen/i,
  /** Fraction of the glass the terminal covers; the rest is theme background under the glass. */
  inset: 0.93,
};

// Shared in-flight prefetches populate THREE.Cache so an `exit` mid-prefetch reuses the download.
Cache.enabled = true;
const imageFlights = new Map<string, Promise<HTMLImageElement | null>>();
const blobUrls: string[] = [];

function fetchBinaryCached(url: string, lowPriority: boolean): Promise<ArrayBuffer | null> {
  Cache.enabled = true;
  const cached = Cache.get(`file:${url}`) as ArrayBuffer | undefined;
  if (cached) return Promise.resolve(cached);
  return readOpeningFile(url === MODEL.url ? "apple" : "bench",url,lowPriority)
    .then(buf => {
      Cache.add(`file:${url}`,buf);
      releaseOpeningFile(url);
      return buf;
    }).catch(() => null);
}

function fetchImageCached(url: string, lowPriority: boolean): Promise<HTMLImageElement | null> {
  Cache.enabled = true;
  const cached = Cache.get(`image:${url}`) as HTMLImageElement | undefined;
  if (cached?.complete) return Promise.resolve(cached);
  const existing = imageFlights.get(url);
  if (existing) return existing;
  const job = fetch(url, (lowPriority ? { priority: "low" } : {}) as RequestInit)
    .then(async (res) => {
      if (!res.ok || res.headers.get("content-type")?.includes("text/html")) return null;
      const blob = await readBootResponse(res,"surfaces",url).blob();
      const objUrl = URL.createObjectURL(blob);
      blobUrls.push(objUrl);
      const img = new Image();
      img.src = objUrl;
      await img.decode();
      Cache.add(`image:${url}`, img);
      return img;
    })
    .catch(() => null)
    .finally(() => imageFlights.delete(url));
  imageFlights.set(url, job);
  return job;
}

let modelClaimed = false;
let parsedModelJob: Promise<GLTF | null> | null = null;


function parseGltfCached(url: string, lowPriority: boolean): Promise<GLTF | null> {
  return fetchBinaryCached(url, lowPriority).then(async (buf) => {
    if (!buf) return null;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    try {
      return await loader.parseAsync(buf, "/models/");
    } catch {
      return null;
    }
  });
}

let duskReflections: ReturnType<typeof loadDeskReflections> | undefined;
function loadDusk(priority: "auto" | "low" = "auto") {
  return duskReflections ??= loadDeskReflections("dusk", priority).catch(err => {
    duskReflections = undefined;
    throw err;
  });
}

/** `?view=prairie`: the first step back goes on through the hatch (the rest of the links: deep-links.ts). */
let toPrairie = new URLSearchParams(location.search).get("view") === "prairie";

let warmJob: Promise<void> | null = null;

/** Quietly warms THREE.Cache, decodes textures, and pre-parses GLBs at low priority once the terminal is idle. */
export function prefetchDesk(): Promise<void> {
  if (warmJob) return warmJob;
  MeshoptDecoder.useWorkers?.(2);
  openingSurfaces(ROOM_TEXTURES);
  const appleBytes = fetchBinaryCached(MODEL.url, true);
  // Network completion can land mid-keystroke. Let exit claim the cached bytes
  // immediately; background parsing gets its own idle turn.
  void appleBytes.then(buf => {
    if (!buf) return;
    const idle = window.requestIdleCallback ?? window.setTimeout;
    idle(() => {
      if (!modelClaimed) parsedModelJob ??= parseGltfCached(MODEL.url, true);
    });
  });

  warmJob = Promise.all([
    MeshoptDecoder.ready,
    prefetchTranscoder().catch(() => null),
    loadDusk("low").catch(() => null),
    appleBytes,
    fetchBinaryCached(packedModel(BENCH_URL), true),
    ...ROOM_TEXTURES.map((url) => fetchImageCached(url, true)),
  ]).then(() => {});
  return warmJob;
}

type Screen = { center: Vector3; normal: Vector3; up: Vector3; width: number; height: number };

export type Desk = {
  stepBack(): Promise<void>;
  sitDown(): Promise<void>;
  setGlow(fg: string): void;
  hasModel: boolean;
  /** The opening view is ready to show. */
  ready: Promise<void>;
};

/** One floppy per featured project, in the portfolio's order; loading one cats its file. */
export function featuredDisks(): Disk[] {
  return projects
    .filter((p) => p.featured && !p.archived)
    .slice(0, 8)
    .flatMap((p) => {
      const file = findFile(fileName(p));
      return file ? [{ label: fileName(p).replace(/-/g, " ").toUpperCase(), title: p.title, command: `cat ${display(file.path)}` }] : [];
    });
}

/** Every texture on the materials under `root`, to upload before they are first drawn. */
function textures(root: Object3D, view?: Frustum) {
  const found = new Set<Texture>();
  root.traverseVisible((o) => {
    if (view && (o as Mesh).isMesh && !view.intersectsObject(o)) return;
    const material = (o as Mesh).material;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) {
      for (const value of Object.values(m)) if ((value as Texture | null)?.isTexture) found.add(value as Texture);
    }
  });
  return found;
}

const PROTECTED_SUBNODES = new Set([
  "cubies",
  "handset",
  "Empty.001_4",
  "walkman-lid",
  "headphone-plug",
  "headphone-lead",
  "walkman-play", // mixtapes.ts: the key that stays down while a tape plays
  "joystick-stick", // games-arcade.ts: the stick leans with the arrow keys
]);

/** Coalesces multi-material geometry groups that point to the same Material (e.g. 6-face floppy sleeves -> 2 groups). */
function coalesceMaterialGroups(mesh: Mesh) {
  if (!Array.isArray(mesh.material) || mesh.geometry.groups.length <= 1) return;
  const mats = mesh.material;
  const unique: Material[] = [];
  const remap: number[] = [];
  for (const m of mats) {
    let idx = unique.indexOf(m);
    if (idx === -1) {
      idx = unique.length;
      unique.push(m);
    }
    remap.push(idx);
  }
  if (unique.length === mats.length && mesh.geometry.groups.length <= unique.length) return;
  const geo = mesh.geometry;
  const index = geo.index;
  if (!index) return;
  const buckets: number[][] = unique.map(() => []);
  for (const g of geo.groups) {
    const u = remap[g.materialIndex ?? 0] ?? 0;
    const dst = buckets[u];
    const end = Math.min(index.count, g.start + g.count);
    for (let i = g.start; i < end; i++) dst.push(index.getX(i));
  }
  const total = buckets.reduce((s, b) => s + b.length, 0);
  const out = geo.attributes.position.count > 65535 ? new Uint32Array(total) : new Uint16Array(total);
  geo.clearGroups();
  let offset = 0;
  for (let u = 0; u < buckets.length; u++) {
    const b = buckets[u];
    if (!b.length) continue;
    out.set(b, offset);
    geo.addGroup(offset, b.length, u);
    offset += b.length;
  }
  geo.setIndex(new BufferAttribute(out, 1));
  mesh.material = unique.length === 1 ? unique[0] : unique;
}

function toFloatClone(src: BufferGeometry): BufferGeometry {
  const dst = new BufferGeometry();
  if (src.index) {
    const idx = src.index;
    const arr = new Uint32Array(idx.count);
    for (let i = 0; i < idx.count; i++) arr[i] = idx.getX(i);
    dst.setIndex(new BufferAttribute(arr, 1));
  }
  for (const name of Object.keys(src.attributes).sort()) {
    const attr = src.attributes[name];
    const itemSize = attr.itemSize;
    const out = new Float32Array(attr.count * itemSize);
    for (let i = 0; i < attr.count; i++) {
      const o = i * itemSize;
      out[o] = attr.getX(i);
      if (itemSize > 1) out[o + 1] = attr.getY(i);
      if (itemSize > 2) out[o + 2] = attr.getZ(i);
      if (itemSize > 3) out[o + 3] = attr.getW(i);
    }
    dst.setAttribute(name, new Float32BufferAttribute(out, itemSize));
  }
  return dst;
}

const batchedRoots = new WeakSet<Object3D>();

/** Batches static same-material leaf meshes under `root` without touching named/interactive sub-parts. */
export function mergeStaticLeaves(propName: string, root: Object3D, skipNode?: (o: Object3D) => boolean) {
  if (batchedRoots.has(root)) return;
  batchedRoots.add(root);
  root.traverse((o) => {
    if ((o as Mesh).isMesh) coalesceMaterialGroups(o as Mesh);
  });
  if (propName === "cube" || propName === "clock" || propName === "globe") return;

  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const rootDet = rootInv.determinant();

  if (propName === "books") {
    let sharedBooksMat: MeshStandardMaterial | null = null;
    for (const child of root.children) {
      const m = child as Mesh;
      const mat = m.material as MeshStandardMaterial | undefined;
      if (!m.isMesh || Array.isArray(m.material) || !mat?.isMeshStandardMaterial || mat.transparent || mat.map) continue;
      sharedBooksMat ??= new MeshStandardMaterial({ vertexColors: true, roughness: mat.roughness, metalness: mat.metalness });
      const count = m.geometry.attributes.position.count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = mat.color.r;
        colors[i * 3 + 1] = mat.color.g;
        colors[i * 3 + 2] = mat.color.b;
      }
      const nextGeo = m.geometry.clone();
      nextGeo.setAttribute("color", new Float32BufferAttribute(colors, 3));
      m.geometry = nextGeo;
      m.material = sharedBooksMat;
    }
  }

  const tintBuckets = new Map<string, MeshStandardMaterial>();
  const staticTints = ["rack", "patchleads", "drawers", "soldering", "spool", "clapper",
    "shelf", "worldmap", "diploma", "pens", "mortarboard", "breadboard", "picluster"].includes(propName);
  function batchTint(mesh: Mesh) {
    const source = mesh.material as MeshStandardMaterial;
    if (!staticTints || !source.isMeshStandardMaterial || source.transparent || source.vertexColors ||
        source.emissive.getHex() !== 0 || Object.values(source).some(value => value?.isTexture) || mesh.geometry.hasAttribute("color") || source.onBeforeCompile !== MeshStandardMaterial.prototype.onBeforeCompile) return;
    const {uuid, name, color, metadata, ...settings} = source.toJSON();
    const signature = JSON.stringify(settings);
    let tinted = tintBuckets.get(signature);
    if (!tinted) {
      tinted = source.clone();
      tinted.color.setRGB(1, 1, 1);
      tinted.vertexColors = true;
      tintBuckets.set(signature, tinted);
    }
    const geometry = mesh.geometry.clone();
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) source.color.toArray(colors, i);
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    mesh.geometry = geometry;
    mesh.material = tinted;
  }

  const buckets = new Map<Material, Map<string, Mesh[]>>();
  const rel = new Matrix4();

  const collect = (node: Object3D) => {
    if (node !== root) {
      if (!node.visible || node.userData?.hotspot || node.userData.pickBlocker || PROTECTED_SUBNODES.has(node.name) || skipNode?.(node)) return;
    }
    const mesh = node as Mesh;
    if (
      mesh.isMesh &&
      node !== root &&
      mesh.children.length === 0 &&
      !Array.isArray(mesh.material) &&
      !(mesh as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh &&
      !(mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh &&
      Object.keys(mesh.geometry.morphAttributes).length === 0 &&
      mesh.matrixWorld.determinant() * rootDet > 0
    ) {
      batchTint(mesh);
      const geo = mesh.geometry;
      const sig = `${mesh.castShadow ? 1 : 0}:${mesh.receiveShadow ? 1 : 0}:${mesh.renderOrder}:${geo.index ? 1 : 0}:${Object.keys(geo.attributes)
        .sort()
        .map((k) => `${k}${geo.attributes[k].itemSize}`)
        .join(",")}`;
      let bySig = buckets.get(mesh.material);
      if (!bySig) {
        bySig = new Map();
        buckets.set(mesh.material, bySig);
      }
      const list = bySig.get(sig) ?? [];
      list.push(mesh);
      bySig.set(sig, list);
      return;
    }
    for (const c of node.children) collect(c);
  };
  collect(root);

  for (const [material, bySig] of buckets) {
    for (const meshes of bySig.values()) {
      if (meshes.length < 2) continue;
      const geos: BufferGeometry[] = [];
      for (const m of meshes) {
        const g = toFloatClone(m.geometry);
        rel.multiplyMatrices(rootInv, m.matrixWorld);
        g.applyMatrix4(rel);
        geos.push(g);
      }
      const mergedGeo = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!mergedGeo) continue;
      const first = meshes[0];
      const batch = new Mesh(mergedGeo, material);
      batch.castShadow = first.castShadow;
      batch.receiveShadow = first.receiveShadow;
      batch.renderOrder = first.renderOrder;
      root.add(batch);
      for (const m of meshes) m.removeFromParent();
    }
  }
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/**
 * Leaning back from the screen: from rest, quickly under way, then a long settle into the chair.
 * One curve for the whole move, so the shrinking terminal and the camera that carries it on never
 * change speed where one hands over to the other. `leanIn` is its mirror, for the way back in.
 */
const leanOut = (t: number) => 1 - (1 - t) ** 3 * (1 + 3 * t);
const leanIn = (t: number) => t ** 3 * (4 - 3 * t);
/** Rest to rest with no jolt at either end: a body getting up, walking, sitting. */
const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
/** A smooth phase of a larger gesture, with overlapping starts and stops. */
const phase = (t: number, start: number, end: number) => smooth(Math.max(0, Math.min(1, (t - start) / (end - start))));
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

function contactShadow(): Mesh {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,0.75)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.35)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const mesh = new Mesh(
    new PlaneGeometry(0.75, 0.65),
    new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  mesh.raycast = () => {};
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.0005;
  return mesh;
}

/** A plain beige stand-in until the real model is in public/models. */
function standIn(): { root: Group; screen: Screen; tube: Mesh } {
  const root = new Group();
  const beige = new MeshStandardMaterial({ color: "#d9cdb0", roughness: 0.6 });
  const dark = new MeshStandardMaterial({ color: "#2b2620", roughness: 0.8 });
  const base = new Mesh(new BoxGeometry(0.42, 0.09, 0.4), beige);
  base.position.set(0, 0.045, 0.02);
  const keys = new Mesh(new BoxGeometry(0.34, 0.012, 0.12), dark);
  keys.position.set(0, 0.096, 0.14);
  const monitor = new Mesh(new BoxGeometry(0.38, 0.31, 0.32), beige);
  monitor.position.set(0, 0.09 + 0.155, -0.06);
  const bezel = new Mesh(new BoxGeometry(0.32, 0.24, 0.01), dark);
  bezel.position.set(0, 0.25, 0.102);
  root.add(base, keys, monitor, bezel);
  return { root, tube: bezel, screen: { center: new Vector3(0, 0.25, 0.108), normal: new Vector3(0, 0, 1), up: new Vector3(0, 1, 0), width: 0.29, height: 0.2175 } };
}

export async function loadModel(): Promise<{ root: Group; screen: Screen; tube: Mesh } | null> {
  Cache.enabled = true;
  modelClaimed = true;
  const gltf = await (parsedModelJob ?? parseGltfCached(MODEL.url, false));
  parsedModelJob = null;
  Cache.remove(`file:${MODEL.url}`);
  if (!gltf) return null;
  const model = gltf.scene;
  const root = new Group();
  root.add(model);
  root.updateMatrixWorld(true);

  let tube: Mesh | null = null;
  model.traverse((o) => {
    const mesh = o as Mesh;
    const name = (mesh.material as { name?: string } | undefined)?.name ?? "";
    if (!tube && mesh.isMesh && MODEL.screenMaterial.test(name)) tube = mesh;
  });
  if (!tube) return null;

  // Turn the model so the tube faces +z, scale it so the tube is MODEL.screenWidth wide, and stand it on y = 0.
  const measure = () => measureTube(tube!);
  const facing = measure().normal;
  model.rotation.y = -Math.atan2(facing.x, facing.z);
  root.updateMatrixWorld(true);
  model.scale.multiplyScalar(MODEL.screenWidth / measure().width);
  root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(model);
  const centre = box.getCenter(new Vector3());
  model.position.sub(new Vector3(centre.x, box.min.y, centre.z));
  root.updateMatrixWorld(true);

  const tubeShape = measure();
  return {
    tube: tube as Mesh,
    root,
    screen: {
      center: tubeShape.center,
      normal: tubeShape.normal,
      up: tubeShape.up,
      width: tubeShape.width * MODEL.inset,
      height: tubeShape.height * MODEL.inset,
    },
  };
}

/** Centre, outward normal and extents of the curved tube, from its vertices in world space. */
function measureTube(mesh: Mesh): Screen {
  const geo = mesh.geometry;
  const pos = geo.getAttribute("position");
  const nrm = geo.getAttribute("normal");
  const m = mesh.matrixWorld;
  const normalMatrix = new Matrix3().getNormalMatrix(m);
  const normal = new Vector3();
  const points: Vector3[] = [];
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    points.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(m));
    if (nrm) normal.add(v.fromBufferAttribute(nrm, i).applyMatrix3(normalMatrix));
  }
  normal.normalize();
  // A basis on the glass: "up" is world up with the normal removed.
  const up = new Vector3(0, 1, 0).addScaledVector(normal, -normal.y).normalize();
  const right = new Vector3().crossVectors(up, normal).normalize();
  let minR = Infinity, maxR = -Infinity, minU = Infinity, maxU = -Infinity, maxN = -Infinity;
  const origin = points[0].clone();
  for (const p of points) {
    const d = v.subVectors(p, origin);
    const r = d.dot(right), u = d.dot(up), n = d.dot(normal);
    minR = Math.min(minR, r); maxR = Math.max(maxR, r);
    minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    maxN = Math.max(maxN, n);
  }
  // Sit just in front of the bulge's crown so the flat terminal clears the curved glass.
  const center = origin
    .clone()
    .addScaledVector(right, (minR + maxR) / 2)
    .addScaledVector(up, (minU + maxU) / 2)
    .addScaledVector(normal, maxN + 0.001);
  return { center, normal, up, width: maxR - minR, height: maxU - minU };
}

/**
 * The tube: a hole in the canvas (so the terminal underneath shows through), darkened towards its
 * rounded edges like a real CRT, with a soft reflection of the window. Written premultiplied with
 * no blending, so its alpha is how much of the terminal it covers.
 */
function glassMaterial(screen: Screen, windowDir: Vector3) {
  const right = new Vector3().crossVectors(screen.up, screen.normal);
  return new ShaderMaterial({
    blending: NoBlending,
    uniforms: {
      uCenter: { value: screen.center },
      uRight: { value: right },
      uUp: { value: screen.up },
      uHalf: { value: new Vector2(screen.width / 2 / MODEL.inset, screen.height / 2 / MODEL.inset) },
      uWindow: { value: windowDir },
      uStrength: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormal;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCenter, uRight, uUp, uWindow;
      uniform vec2 uHalf;
      uniform float uStrength;
      varying vec3 vWorld;
      varying vec3 vNormal;
      void main() {
        vec3 p = vWorld - uCenter;
        vec2 uv = vec2(dot(p, uRight), dot(p, uUp)) / uHalf;
        // Rounded-rectangle distance: 0 in the middle, 1 at the glass edge.
        vec2 q = max(abs(uv) - 0.72, 0.0) / 0.28;
        float edge = clamp(length(q), 0.0, 1.0);
        float shade = 0.62 * pow(edge, 1.6);
        vec3 n = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.25;
        vec3 r = reflect(-v, n);
        float window = smoothstep(0.86, 0.99, dot(r, uWindow)) * 0.16;
        float sheen = 0.035 + fresnel + window;
        float a = clamp(shade + sheen, 0.0, 1.0) * uStrength;
        gl_FragColor = vec4(vec3(1.0, 0.97, 0.92) * sheen * uStrength, a);
      }`,
  });
}

export async function createDesk(opts: {
  host: HTMLElement;
  screenEl: HTMLElement;
  glow: string;
  onSitDown: () => void;
  /** Types a command into the terminal (a floppy opens its project, the phone runs contact). */
  run: (command: string) => void;
  /** Clears the terminal and boots it again (the power strip). */
  reboot?: () => Promise<void>;
  /** The sound layer (audio.ts); the desk works silently without it. */
  sound?: {
    play(cue: Cue, opts?: { pan?: number; volume?: number }): void;
    music(on: boolean): Promise<void>;
    loop(name: "room" | "hum", on: boolean): void;
    setInside(t: number): void;
    setRackMix(pan: number, presence: number): void;
    mount(parent: HTMLElement): void;
    muted(): boolean;
    setMuted(m: boolean): void;
    onChange(fn: (muted: boolean) => void): void;
  };
}): Promise<Desk> {
  const { host, screenEl } = opts;
  if (toPrairie) void import("./crawler-exterior").then(m => m.prefetchExterior()).catch(() => {});
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  const isPhone = compactTouch();
  const benchURL = packedModel(BENCH_URL);
  const download = fetchBinaryCached(benchURL, false);
  void prefetchTranscoder().catch(() => {});
  MeshoptDecoder.useWorkers?.(2);
  const modelJob = loadModel();

  // Render the cabin directly to the antialiased canvas, with the live terminal behind the glass.
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  // Start at crisp native detail when stationary; adapt gently during active movement on laptops.
  const sharpRatio = () => Math.min(window.devicePixelRatio || 1, isPhone ? 1.5 : 2);
  const motionCap = () => Math.min(sharpRatio(), isPhone ? 1.25 : 1.5);
  let motionRatio = motionCap();
  renderer.setPixelRatio(sharpRatio());
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  // Real shadows from the window and the lamp, but drawn only when something moves (see `relight`):
  // between those, orbiting and idling cost the same as without them.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const css = new CSS3DRenderer();
  css.domElement.className = "desk-css";
  host.append(css.domElement, renderer.domElement);

  const scene = new Scene();

  scene.background = new Color("#05060a");
  // The environment is this room, filtered ahead of time at dusk and at night. Phones and
  // desktops read the same two files; only a desktop may capture the room live (see `captureRoom`).
  const liveCapture = !isPhone && postSupported(renderer);
  const baking = import.meta.env.DEV && new URLSearchParams(location.search).has("bake-room");
  const duskJob = !editing && !baking ? loadDusk().catch(() => null) : null;
  // The last resort for a device with neither the baked room nor a capture of its own.
  const loadStudio = () => (baking ? Promise.resolve(null) : loadDeskReflections("studio").catch(() => null))
    .then(texture => {
      if (texture) { scene.environment = texture; return; }
      const pmrem = new PMREMGenerator(renderer);
      const studio = new RoomEnvironment();
      scene.environment = pmrem.fromScene(studio, .04).texture;
      studio.dispose();
      pmrem.dispose();
    });

  // Just enough fill that the shadowed faces still read: cool from above (the night), warm from the desk.
  const fill = new HemisphereLight("#6a7aa6", "#1a120b", 0.06);
  scene.add(fill);
  // The desk lamp's light. Off until the lamp model arrives and puts it on its bulb (props.ts);
  // without the model, it comes on here, over the desk.
  const lamp = new SpotLight("#ffb36b", 0, 6, 0.55, 0.6, 2);
  lamp.castShadow = true;
  const lampMapSize = isPhone ? 512 : 1024;
  lamp.shadow.mapSize.set(lampMapSize, lampMapSize);
  lamp.shadow.camera.near = 0.05;
  lamp.shadow.bias = -0.0006;
  lamp.shadow.normalBias = 0.01;
  lamp.shadow.radius = 4;
  lamp.position.set(-0.9, 1.5, 0.7);
  lamp.target.position.set(0, 0.15, 0);
  // The bulb's glow inside the shade, and a camera flash: made now, at 0, so the number of lights
  // (and with it every shader) never changes later.
  const spill = new PointLight("#ffb36b", 0, 0.16, 2); // reaches the inside of the shade, not the wall
  lamp.userData.spill = spill;
  const flash = new PointLight("#f4f6ff", 0, 1.2, 2);
  scene.add(lamp, lamp.target, spill, flash, contactShadow());

  // The computer and the room load together, so the first wide shot is never an empty void.
  const roomLoader = new GLTFLoader();
  roomLoader.setMeshoptDecoder(MeshoptDecoder);
  const gpuReady = prepareCabinGPU(renderer).then(() => usePackedModels(cabinLoader));
  // Unpack desk textures while the shell and reflections load. addProps
  // joins this promise when the support surfaces are ready.
  const bench = Promise.all([gpuReady,download]).then(() => cabinLoader.loadAsync(BENCH_URL));
  void bench.catch(() => {}); // addProps handles this optional pack's failure.
  roomLoader.loadAsync = async (url, onProgress) => {
    await gpuReady;
    const gltf = url === BENCH_URL ? await bench : await cabinLoader.loadAsync(url, onProgress);
    if (url === BENCH_URL) bootWork("decode",1);
    if (url === BENCH_URL || url === "/models/fittings.glb") {
      for (const prop of gltf.scenes) for (const map of textures(prop)) map.userData.deskOwned = true;
    }
    Cache.remove(`file:${packedModel(url)}`);
    return gltf;
  };
  Cache.enabled = true;
  openingSurfaces(ROOM_TEXTURES);
  const surfaceImages = Promise.all(ROOM_TEXTURES.map(url => fetchImageCached(url,false)));
  const roomAssets = loadRoom(gpuReady, surfaceImages);
  // Leave room in the progress bar for scene assembly and GPU preparation.
  const loaded = await modelJob;
  const { root, screen, tube } = loaded ?? standIn();
  root.name = "computer"; // the Apple II, for features (the caption names it)
  scene.add(root);
  bootWork("assembly",0);
  const assets = await roomAssets;
  const room = buildRoom(scene, assets, new Box3().setFromObject(root), {
    sunMapSize: isPhone ? 1024 : 2048,
  });
  // The home-lab corner, past the right end of the desk, sits in the wall's shadow from the low
  // left sun; place a soft room fill out in front of the angled rack so every shelf and tool reads.
  // Start the small wall finish alongside the bench. Cold exit can reveal
  // the base swatch immediately if the PBR triplet is still in transit.
  const linerFinish=gpuReady.then(() => import('./period-weathering'))
    .then(({finishRadioLiner})=>finishRadioLiner(assets.liner,room.deck.position))
    .catch(error=>console.warn("Radio liner finish unavailable",error));
  const labLight = new PointLight("#ffd19c", 1.65, 4.2, 1.45);
  labLight.position.set(room.desk.maxX + 0.36, 0.62, room.wallZ + 1.05);
  scene.add(labLight);
  // The shipped lighting uses filtered room captures. The editor can capture changed geometry.
  let probe: ReturnType<typeof createRoomProbe> | undefined;
  const liveProbe = () => probe ??= createRoomProbe(renderer, scene, new Vector3(0.1, 0.32, screen.center.z + 0.3), 64);
  const bakedDusk = await duskJob;
  const roomReflections = liveCapture || !!bakedDusk;
  if (!roomReflections) await loadStudio();
  const authoredLighting = editing || baking;
  let bakedNight: Texture | null = null;
  let nightJob: Promise<void> | undefined;
  function loadNight() {
    return nightJob ??= loadDeskReflections("night").then(texture => { bakedNight = texture; }).catch(() => {
      nightJob = undefined; // the next visit can retry
    });
  }
  const envs: Record<Time, WebGLRenderTarget | null> = {
    dusk: roomReflections && !bakedDusk ? liveProbe().blank() : null, night: null,
  };
  const duskTexture = () => envs.dusk?.texture ?? bakedDusk;
  if (roomReflections) scene.environment = duskTexture();
  /** Dusk (the default: warm, everything reads) or the middle of the night (the window toggles it). */
  let time: Time = "dusk";
  let darken: (() => void) | null = null;
  let registerBlackoutFittings: ((root: Object3D) => void) | null = null;
  let restoreStrip: (() => void) | null = null;
  let timeK = 0; // 0 dusk … 1 night, where the light is right now
  let screenGlow: PointLight | null = null; // made below, with the screen
  const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
  const fillDusk = new Color("#cee1e1"), fillNight = new Color("#4d6fb8");
  const groundDusk = new Color("#2e1d12"), groundNight = new Color("#101524");
  const labDusk = new Color("#e9dece"), labNight = new Color("#5f83cc");
  function applyReflections(k: number) {
    const nightEnv = envs.night?.texture ?? bakedNight;
    const env = (k >= 0.5 ? nightEnv : null) ?? duskTexture();
    if (env) scene.environment = env;
    scene.environmentIntensity = roomReflections ? lerp(0.75, nightEnv || authoredLighting ? 1 : 0.22, k) : lerp(0.11, 0.08, k);
    if (bakedDusk && !lamp.intensity) scene.environmentIntensity *= 0.66;
  }
  /** Puts every light at `k` of the way from dusk to night. */
  const applyTime = (k: number) => {
    if (darken) return;
    timeK = k;
    room.blend(k);
    fill.color.copy(fillDusk).lerp(fillNight, k);
    fill.groundColor.copy(groundDusk).lerp(groundNight, k);
    // The captured room is its own bounce light (so the flat fill can drop); the swap happens half
    // way, when the sky dips.
    fill.intensity = roomReflections ? lerp(0.12, 0.2, k) : lerp(0.21, 0.2, k);
    applyReflections(k);
    renderer.toneMappingExposure = lerp(0.94, 0.88, k);
    labLight.color.copy(labDusk).lerp(labNight, k);
    labLight.intensity = lerp(1.65, 0.62, k);
    if (screenGlow) screenGlow.intensity = lerp(0.25, 0.55, k);
  };
  /**
   * Captures the room into the environment for `which` time of day, as lit right now (twice: the
   * second sees the first bounce). Startup uses one pass. Subsequent light changes use two.
   */
  let capturedKey = "";
  const stale: Record<Time, boolean> = { dusk: true, night: true };
  const lightKey = () => `${lamp.intensity.toFixed(2)}|${spill.intensity.toFixed(2)}`;
  const captureRoom = (which: Time, passes = 2) => {
    if (!liveCapture || darken) return;
    const was = timeK;
    applyTime(which === "night" ? 1 : 0);
    for (let i = 0; i < passes; i++) {
      envs[which] = liveProbe().capture(envs[which]);
      scene.environment = envs[which]!.texture;
    }
    stale[which] = false;
    capturedKey = lightKey();
    applyTime(was); // and back to wherever the light is
  };
  /** The lamp went on or off: the room it lights is a different room. Recaptured once it settles. */
  let recaptureTimer = 0;
  const lightChanged = () => {
    if (!authoredLighting) {
      if (!darken) applyReflections(timeK);
      return;
    }
    if (!capturedKey || lightKey() === capturedKey) return;
    clearTimeout(recaptureTimer);
    recaptureTimer = window.setTimeout(() => {
      if (darken || lightKey() === capturedKey) return;
      stale[time === "dusk" ? "night" : "dusk"] = true; // captured again when the time turns
      captureRoom(time);
      request();
    }, 400);
  };
  const setTime = (next: Time) => {
    time = next;
    applyTime(next === "night" ? 1 : 0);
  };
  /** The window clicked: the sky turns and the light slides over, a second or so, not a cut. */
  const fadeTime = async (next: Time) => {
    time = next;
    if (roomReflections && !authoredLighting && next === "night" && !bakedNight) {
      await loadNight();
      if (time !== next) return;
    }
    const from = timeK;
    const to = next === "night" ? 1 : 0;
    return animate(1100, (t) => applyTime(lerp(from, to, ease(t)))).then(() => {
      if (authoredLighting && time === next && stale[next]) captureRoom(next);
    });
  };
  setTime(time);

  const glass = glassMaterial(screen, room.windowCenter.clone().sub(screen.center).normalize());
  tube.material = glass;
  tube.renderOrder = 1;
  if (loaded) {
    // The model's plastics are near white. Keep them that way (a clean machine, not a yellowed
    // one): only a whisper of warmth, so the warm lamp and sun do the tinting, and a satin finish.
    loaded.root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || mesh === loaded.tube) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const mat = m as MeshStandardMaterial;
        if (!mat.color || /screen/i.test(mat.name)) continue;
        mat.color.multiply(new Color("#f4f1ec"));
        mat.roughness = Math.min(Math.max(mat.roughness, 0.5), 0.6);
        mat.envMapIntensity = roomReflections ? 1.15 : 1.6; // a little of the room (captured, see captureRoom) in the plastic's sheen
      }
    });
  }

  // The screen lights the room in the theme's colour: the keys, the desk in front, the drives.
  // Low at dusk (the sun and the lamp do the work), stronger at night (see setTime).
  const glow = new PointLight(opts.glow, 0.25, 1.7, 2);
  // out in front, so it washes the keys and the desk instead of blowing out the bezel around it
  glow.position.copy(screen.center).addScaledVector(screen.normal, 0.32);
  scene.add(glow);
  screenGlow = glow;

  // The terminal, as DOM, on the tube.
  const scale = Math.min(screen.width / SCREEN_W, screen.height / SCREEN_H);
  const holder = document.createElement("div");
  holder.style.width = `${SCREEN_W}px`;
  holder.style.height = `${SCREEN_H}px`;
  const screenObject = new CSS3DObject(holder);
  screenObject.position.copy(screen.center);
  const right = new Vector3().crossVectors(screen.up, screen.normal);
  screenObject.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, screen.up, screen.normal));
  screenObject.scale.setScalar(scale);
  const terminalScene = new Scene();
  terminalScene.add(screenObject);
  const worldW = SCREEN_W * scale;
  const worldH = SCREEN_H * scale;

  // A near plane of 5 cm (the close-up is ~30 cm away) keeps depth precision for the flat props.
  const deskBays = deskResidency(room.deck.position);
  const quarters = cabinStations(room.deck, assets.liner, assets.tiles, () => {
    registerBlackoutFittings?.(room.deck);
    request();
  }, async group => { await renderer.compileAsync(group, camera, scene); }, revealFittings);
  let openingExterior = false;
  let walking = false;
  let atMess = false;
  let atSill = false;
  let tourLabel = "";
  let walkReturn: { position: Vector3; target: Vector3 } | null = null;
  const canWalkOnSupply = () => !darken || !!restoreStrip;
  const walk = cabinWalk(() => !outside?.active && walking && look.active && !seated && !transitioning && canWalkOnSupply() && !document.hidden, request);
  host.append(walk.pad);
  let outside: ReturnType<typeof import("./crawler-exterior").crawlerExterior> | undefined;
  const camera = new PerspectiveCamera(FOV, 1, 0.05, 14000);
  const hands = povHands(scene, camera);
  function turnWheel(t: number) {
    const turn = phase(t, .25, 1);
    room.hatch.unlock(turn);
    hands.wheel(room.hatch.wheel, t, turn);
  }
  const bounds = new Box3().setFromObject(root);
  const size = bounds.getSize(new Vector3());
  // Props flank the computer and the wall has things on it, so the wide shot frames the desk, not just the machine.
  size.x += 0.62;
  size.y += 0.12;
  const camTarget = new Vector3();
  let controls: OrbitControls | null = null;

  let vw = 0;
  let vh = 0;
  let seated = true;
  let transitioning = false;
  let monitorFocused = false;
  /** Leaned back in the chair with your hands on the keys: the terminal takes them from there too. */
  let typing = false;
  // Tall screens need more height to hold the Apple II and its drives.
  const deskFov = () => camera.aspect < 1 ? 80 : 60;
  // Keep the near corners of the folded paper inside the horizontal field on a phone.
  const messFov = () => Math.max(42, Math.atan(.594 / camera.aspect) * 360 / Math.PI);
  const walkFov = () => walkingFov(camera.aspect);
  const resize = () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    camera.aspect = vw / vh;
    if (!transitioning && !seated && !monitorFocused) camera.fov = walking || atSill ? walkFov() : atMess ? messFov() : framedNow ? FOV : deskFov();
    camera.updateProjectionMatrix();
    motionRatio = Math.min(motionRatio, motionCap());
    applyPixelRatio(sharpRatio());
    renderer.setSize(vw, vh);
    css.setSize(vw, vh);
    fitTube();
    // A little closer or further than the wide shot, never into the keys or out of the room.
    // (The layout editor frees the camera and sets its own limits.)
    // At the desk, keep where you're looking but sit where the new window shape puts you.
    if (monitorFocused && !transitioning) place(monitorPose());
    if (!seated && !transitioning && !editing && look.active && !walking && !atSill) {
      sitAt(atMess ? messPose() : widePose());
      const [minYaw, maxYaw] = yawBounds();
      look.toYaw = clamp(look.toYaw, minYaw, maxYaw);
      updateLook(true);
    }
    request();
  };

  // Keep viewport line breaks during the flight to fullscreen. At the keys,
  // give the live prompt its own 4:3 page so the text fills the smaller CRT.
  const term = screenEl.querySelector<HTMLElement>(".term")!;
  const prompt = screenEl.querySelector<HTMLElement>(".prompt-line")!;
  const input = screenEl.querySelector<HTMLInputElement>("#input")!;
  let textHeight = 0;
  let glassProgress = 0;
  function fitTube() {
    holder.style.width = `${vw}px`;
    holder.style.height = `${vh}px`;
    if (monitorFocused) {
      const w = clamp(vw, 360, 584), h = w * worldH / worldW;
      screenEl.style.width = `${w}px`;
      screenEl.style.height = `${h}px`;
      screenEl.style.transform = `translate(${(vw - w) / 2}px, ${(vh - h) / 2}px)`;
      screenObject.scale.setScalar(worldW / w);
      term.scrollTop = term.scrollHeight;
      return;
    }
    screenEl.style.width = screenEl.style.height = "";
    textHeight = prompt.hidden ? vh : Math.min(vh, prompt.offsetTop + prompt.offsetHeight + 22);
    projectTerminal(glassProgress);
  }
  function projectTerminal(p: number) {
    glassProgress = p;
    const k = phase(p, 0, .91);
    const cover = coverHeight();
    const fit = Math.max(textHeight, vw * worldH / worldW);
    screenObject.scale.setScalar(worldH / (cover * (fit / cover) ** k));
    screenEl.style.transform = `translateY(${(vh - textHeight) * .5 * k}px)`;
  }
  new ResizeObserver(() => {
    if ((monitorFocused || typing) && !transitioning) { fitTube(); request(); }
  }).observe(term.querySelector(".output")!);

  /** Camera distance at which the tube fills a fraction of the limiting dimension. */
  const closeUp = (fill = FILL) => {
    const tan = Math.tan((FOV * Math.PI) / 360);
    const k = Math.min(fill, (fill * camera.aspect * worldH) / worldW);
    const distance = worldH / (2 * tan * k);
    return {
      position: screen.center.clone().addScaledVector(screen.normal, distance),
      target: screen.center.clone(),
    };
  };

  // The space bar sits 20 cm nearer than the glass. Frame that plane for
  // narrow windows and leave a little space under the caps for the HUD.
  const monitorPose = () => {
    const halfWidth = .128 / Math.tan(FOV * Math.PI / 360);
    const distance = Math.max(.674, .174 + halfWidth / camera.aspect);
    const centre = screen.center.clone().addScaledVector(right, .018);
    return {
      position: centre.clone().add(new Vector3(0, .089, distance)),
      target: centre.add(new Vector3(0, -.098, 0)),
    };
  };

  /** Far enough back to frame the room around the desk (about 2.4 m of it). */
  function wideDistance() {
    const tan = Math.tan((FOV * Math.PI) / 360);
    // On tall screens let the outer props crop rather than shrinking the computer to a speck.
    const fit = Math.max(size.y, (2.25 * (camera.aspect < 1 ? 0.5 : 1)) / camera.aspect);
    return fit / (2 * tan);
  }
  // ── where a body is in the cabin (deck coordinates, as in forward-desk-layout.ts and quarters.ts) ──
  const onDeck = (x: number, y: number, z: number) => new Vector3(x, y, z).add(room.deck.position);
  // Sit square to the keyboard. Keep the tube centred in portrait, where
  // even a few centimetres of lateral gaze shift are conspicuous.
  const widePose = () => ({
    position: onDeck(workingChair.x, 1.20, workingChair.z + .035),
    target: camera.aspect < 1 ? screen.center.clone() : screen.center.clone().add(new Vector3(.045, -.082, 0)),
  });
  // The chart reads toward -X, with east to the reader's right (-Z). Lean off
  // the middle cushion, leaving the stowed bag on the window seat behind us.
  const messPose = () => ({
    position: onDeck(1.74, 1.31, 1.19),
    target: onDeck(1.155, .782, 1.19),
  });
  /** Space for the sidestep beside the chair. */
  const besideChair = () => {
    const spot = [[-0.95, -0.42], [-1.15, -0.42], [-2.1, -0.42], [-1.62, -0.15]]
      .find(([x, z]) => clearToStand(x + room.deck.position.x, z + room.deck.position.z - room.wallZ)) ?? [-0.95, -0.42];
    return onDeck(spot[0], STANDING_EYE, spot[1]);
  };
  /** Standing, working the wheel, and crossing the port sill in deck coordinates. */
  const HATCH = {
    stand: () => onDeck(3.37, STANDING_EYE, 1.0), // square to the wheel, an arm's length off it
    wheel: () => onDeck(3.395, 1.06, 1.85),
    threshold: (out: boolean) => ({
      position: onDeck(SILL.x, STANDING_EYE, SILL.z),
      target: onDeck(SILL.x, STANDING_EYE + Math.tan(out ? SILL.pitchOut : SILL.pitchIn), SILL.z + (out ? 1 : -1)),
    }),
  };

  // ── looking around: the head stays put, the eyes turn ─────────────────────────────────────
  // Drag turns your head (grab the room and pull it), the wheel leans you in or back a little.
  const LIMITS = { yaw: 0.62, up: 0.32, down: 0.75, lean: [-0.08, 0.32] as const };
  const look = { active: false, yaw: 0, pitch: 0, lean: 0, toYaw: 0, toPitch: 0, toLean: 0, baseYaw: 0, basePitch: 0, head: new Vector3() };
  const lookEuler = new Euler(0, 0, 0, "YXZ");
  const forward = new Vector3();
  /** Sits you at a pose: the head goes there, and straight ahead is where it looks. */
  function sitAt(pose: { position: Vector3; target: Vector3 }) {
    const dir = pose.target.clone().sub(pose.position).normalize();
    look.head.copy(pose.position);
    look.baseYaw = Math.atan2(-dir.x, -dir.z);
    look.basePitch = Math.asin(dir.y);
  }
  /** Eases the head towards where you're pulling it; true while it's still moving. */
  function updateLook(snap = false, elapsed = FRAME_MS) {
    if (!look.active) return false;
    look.toPitch = Math.max(look.toPitch, lowestPitch()); // the lens may have widened since the drag
    const k = snap ? 1 : 1 - Math.pow(0.84, elapsed / FRAME_MS);
    look.yaw += (look.toYaw - look.yaw) * k;
    look.pitch += (look.toPitch - look.pitch) * k;
    look.lean += (look.toLean - look.lean) * k;
    // Lift the sightline from the keyboard to the equipment as the chair turns right.
    const rackTurn = walking || atMess || atSill ? 0 : clamp(-look.yaw / 0.9, 0, 1);
    lookEuler.set(look.basePitch + look.pitch + 0.15 * rackTurn * rackTurn, look.baseYaw + look.yaw, 0);
    camera.quaternion.setFromEuler(lookEuler);
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    camera.position.copy(look.head).addScaledVector(forward, look.lean);
    if (atMess) {
      // A portrait overview fits the whole spread. Pinching in narrows the
      // field too, so even small annotations can be read without leaving the seat.
      const zoom = 1 + (camera.aspect < 1 ? 3.7 : .8) * Math.max(0, look.lean);
      setFov(Math.atan(Math.tan(messFov() * Math.PI / 360) / zoom) * 360 / Math.PI);
    }
    return Math.abs(look.toYaw - look.yaw) + Math.abs(look.toPitch - look.pitch) + Math.abs(look.toLean - look.lean) > 1e-4;
  }
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  // Portrait screens crop horizontally, so let the head turn a bit further left to the window and right to the rack.
  const yawBounds = () => {
    if (atMess || atSill) return [-.94, .94] as const;
    const yawToRack = Math.atan2(room.desk.maxX + 0.5 - look.head.x, look.head.z - (room.wallZ + 0.22));
    return [-Math.max(LIMITS.yaw, yawToRack + look.baseYaw), camera.aspect < 1 ? 0.72 : LIMITS.yaw] as const;
  };
  /** As far down as the eyes go, from straight ahead. The frame stops short of your own empty seat. */
  function lowestPitch() {
    const down = walking || atSill ? LOOK_DOWN
      // The chart lens is very wide on a phone until you lean in to read.
      : atMess ? Math.max(-look.basePitch, Math.min(.9, 1.46 - camera.fov * Math.PI / 360))
      : LIMITS.down;
    return Math.min(0, -down - look.basePitch);
  }
  function turnHead(dx: number, dy: number) {
    // a full drag across the window turns the head about as far as it goes
    if (walking) {
      look.toYaw += dx / vw * Math.PI;
      look.toPitch = clamp(look.toPitch + dy / vh * 2.1, lowestPitch(), 1.4 - look.basePitch);
      request();
      return;
    }
    const [minYaw, maxYaw] = yawBounds();
    look.toYaw = clamp(look.toYaw + (dx / vw) * 1.6, minYaw, maxYaw);
    look.toPitch = clamp(look.toPitch + (dy / vh) * 1.2, lowestPitch(), atMess ? .74 : LIMITS.up);
    request();
  }
  function leanBy(amount: number) {
    if (walking || atSill) return;
    look.toLean = clamp(look.toLean + amount, LIMITS.lean[0], atMess ? .27 : LIMITS.lean[1]);
    request();
  }
  /** Whatever you're looking at becomes the target the flight back into the screen starts from. */
  function lookTarget() {
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    return camera.position.clone().addScaledVector(forward, 1);
  }

  // Render on demand only.
  const fanPosition = new Vector3();
  const utilityMotor = room.deck.position.clone().add(new Vector3(3.89, .70, -.15));
  const growBallast = room.deck.position.clone().add(new Vector3(-.56, 1.42, 1.46));
  const activePointers = new Map<number, { x: number; y: number }>();
  let running = false, pendingDraw = false;
  let tween: ((now: number) => boolean) | null = null;
  /** Props in motion (interact.ts): each returns false when it's done. */
  let inspectCasters = true;
  let updateLens: (() => void) | undefined;
  let warmLens: (() => void) | undefined;
  const dissolves = new Set<(now: number) => boolean>();
  const motions = new Set<(now: number) => boolean>();
  let frameMs = 0; // how long the last frame took: the heartbeat stays away from a slow machine
  let nextDraw = 0; // when the next frame is due (rAF time)
  let lastMotionFrame = 0;
  const weatherCache = portWeatherCache(renderer, assets.prairie.flakes);
  let weatherOnly = false;
  let weatherTimer = 0, weatherFrame = 0, weatherDue = 0;
  let settleSharpTimer = 0, sharpPending = false;
  let slowFrames = 0, severeFrames = 0, fastFrames = 0, weatherPaused = false;
  function applyPixelRatio(next: number) {
    if (Math.abs(renderer.getPixelRatio() - next) <= 0.005) return false;
    weatherCache.release();
    renderer.setPixelRatio(next);
    return true;
  }
  function clearSettleSharp() {
    if (settleSharpTimer) {
      clearTimeout(settleSharpTimer);
      settleSharpTimer = 0;
    }
  }
  function scheduleSharpRestore() {
    if (editing || settleSharpTimer || sharpPending || seated || host.hidden || document.hidden) return;
    if (Math.abs(renderer.getPixelRatio() - sharpRatio()) <= 0.005) return;
    settleSharpTimer = window.setTimeout(() => {
      settleSharpTimer = 0;
      if (editing || seated || host.hidden || document.hidden || activePointers.size) return;
      if (Math.abs(renderer.getPixelRatio() - sharpRatio()) <= 0.005) return;
      sharpPending = true;
      request();
    }, 180);
  }
  function sampleBudget(drawMs: number, interval = 0) {
    if (editing) return;
    // Submission time catches a busy main thread. Consecutive missed refreshes
    // also catch a saturated GPU without a synchronous readback.
    const slow = drawMs >= 22 || interval > 34;
    const severe = drawMs >= 38 || interval > 52;
    slowFrames = slow ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    severeFrames = severe ? severeFrames + 1 : Math.max(0, severeFrames - 1);
    if (slowFrames >= 3) {
      weatherPaused = true;
      weatherCache.release();
      fastFrames = slowFrames = 0;
      const floor = isPhone || severeFrames >= 2 ? 0.85 : 1.0;
      if (severeFrames >= 2) severeFrames = 0;
      if (motionRatio > floor) {
        motionRatio = Math.max(floor, Math.round((motionRatio - 0.25) * 100) / 100);
        if (renderer.getPixelRatio() > motionRatio + 0.005) pendingDraw = true;
      }
    } else if (interval > 0) {
      fastFrames = !slow && interval < 24 && drawMs < 13 ? fastFrames + 1 : 0;
      if (fastFrames >= 60) {
        fastFrames = 0;
        weatherPaused = false;
        weatherGpuMs = 0;
        const cap = motionCap();
        if (motionRatio < cap) {
          motionRatio = Math.min(cap, Math.round((motionRatio + 0.25) * 100) / 100);
          if (renderer.getPixelRatio() < motionRatio - 0.005) pendingDraw = true;
        }
      }
    }
  }
  function idleAllowed() {
    return !weatherPaused && !settleSharpTimer && !sharpPending && !outside?.active && !document.hidden && !host.hidden && !seated && !reduced();
  }
  const weatherGL = renderer.getContext() as WebGL2RenderingContext;
  let gpuTimer = weatherGL.getExtension("EXT_disjoint_timer_query_webgl2");
  let weatherQuery: WebGLQuery | null = null, weatherGpuMs = 0;
  function beginWeatherSample() {
    if (!gpuTimer) return false;
    if (weatherQuery && weatherGL.getQueryParameter(weatherQuery, weatherGL.QUERY_RESULT_AVAILABLE)) {
      weatherGpuMs = weatherGL.getParameter(gpuTimer.GPU_DISJOINT_EXT) ? 0 :
        weatherGL.getQueryParameter(weatherQuery, weatherGL.QUERY_RESULT) / 1e6;
      weatherGL.deleteQuery(weatherQuery);
      weatherQuery = null;
    }
    // Sample steady draws. Allocating a cache after a move is a one-frame cost.
    if (weatherQuery || (weatherCache.supported && !weatherCache.valid) || stats.weatherFrames % 6 !== 0) return false;
    weatherQuery = weatherGL.createQuery();
    if (!weatherQuery) return false;
    weatherGL.beginQuery(gpuTimer.TIME_ELAPSED_EXT, weatherQuery);
    return true;
  }
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    gpuTimer = weatherGL.getExtension("EXT_disjoint_timer_query_webgl2");
    weatherQuery = null; weatherGpuMs = 0;
  });
  function scheduleWeather(now: number) {
    if (!idleAllowed() || running || weatherTimer || weatherFrame) return;
    weatherDue = Math.max(now + 20, weatherDue + 50);
    weatherTimer = window.setTimeout(() => {
      weatherTimer = 0;
      weatherFrame = requestAnimationFrame(t => {
        weatherFrame = 0;
        if (!idleAllowed() || running) return;
        const start = performance.now();
        assets.prairie.air.update(assets.prairie.root.position.y, t);
        const timing = beginWeatherSample();
        weatherOnly = true;
        try {
          if (weatherCache.supported && !weatherCache.valid) {
            assets.prairie.flakes.visible = false;
            try {
              renderer.render(scene, camera);
              weatherCache.capture();
            } finally { assets.prairie.flakes.visible = true; }
          }
          if (weatherCache.valid) weatherCache.draw(camera);
          else renderer.render(scene, camera);
        } finally {
          weatherOnly = false;
          if (timing) weatherGL.endQuery(gpuTimer.TIME_ELAPSED_EXT);
        }
        sampleBudget(Math.max(performance.now() - start, weatherGpuMs));
        stats.weatherFrames++;
        scheduleWeather(t);
      });
    }, Math.max(0, weatherDue - performance.now() - FRAME_MS / 2));
  }
  /** Counters for devtools (`__desk.stats`): frames drawn, frames that redrew the shadow maps, frames skipped by the cap. */
  const stats = { frames: 0, shadowFrames: 0, capped: 0, weatherFrames: 0 };

  const frame = (now: number) => {
    // At most ~60 frames a second. ProMotion and other 120/144 Hz displays call rAF twice as often,
    // and every additional frame redraws the whole cabin.
    // Every tween and motion is timed by the clock, not by frames, so skipping one changes nothing.
    // Frames are due every 1/60 s (with 2 ms of slack for jitter), so 90, 100, 120 and 144 Hz all
    // average 60; after a pause the schedule restarts from now.
    if (now < nextDraw - 2) {
      stats.capped++;
      requestAnimationFrame(frame);
      return;
    }
    nextDraw = Math.max(nextDraw + FRAME_MS, now + FRAME_MS / 2);
    const started = performance.now();
    const tweening = tween ? tween(now) : false;
    if (!tweening) tween = null;
    if (motions.size || editing) inspectCasters = true;
    for (const fade of dissolves) if (!fade(now)) dissolves.delete(fade);
    for (const m of motions) if (!m(now)) motions.delete(m);
    // An in-flight animation can change a lamp after the strip was switched off.
    darken?.();
    const striding = walk.step(now, look.head, room.wallZ, look.baseYaw + look.yaw, angle => {
      look.toYaw += angle;
    });
    if (striding && !lastMotionFrame) touch.leave();
    const elapsed = lastMotionFrame ? Math.min(250, now - lastMotionFrame) : FRAME_MS;
    const moving = controls?.enabled ? controls.update() : updateLook(false, elapsed);
    const lookDelta = look.active
      ? Math.abs(look.toYaw - look.yaw) + Math.abs(look.toPitch - look.pitch) + Math.abs(look.toLean - look.lean)
      : 0;
    const inMotion = !editing && !seated && !host.hidden && !document.hidden &&
      ((transitioning && !outside?.active && (openingExterior || room.hatch.hinge.rotation.y > 0)) || striding || (moving && (!look.active || lookDelta > 0.004)) || tweening || activePointers.size > 0 || Boolean(outside?.active && outside.moving));
    if (inMotion) {
      clearSettleSharp();
      sharpPending = false;
      applyPixelRatio(motionRatio);
    } else if (sharpPending) {
      sharpPending = false;
      applyPixelRatio(sharpRatio());
    }
    weatherCache.invalidate();
    // Seated, the canvas is hidden: motions still finish, but nothing is drawn that nobody sees.
    let weatherVisible=!!outside?.active;
    const outsideMoving = outside?.active && outside.draw(now);
    if (!outside?.active && !host.hidden) {
      const t0 = performance.now();
      weatherVisible=room.seesWeather(camera);
      // At the radio bench the galley bounds can graze the camera even though
      // the worktop is behind the chair. Fetch bay fittings once we look away.
      const exploring = walking || editing || Math.abs(look.yaw) + Math.abs(look.pitch) > .02;
      if (!editing) {
        const lookingAway = Math.abs(look.yaw) > .24 || Math.abs(look.pitch) > .24;
        deskBays.update(camera, walking || !!tourLabel || (lookingAway && !motions.size));
      }
      // Sightline previews already cover a seated turn. Start expensive bay uploads
      // when the head settles, or on entry to the walking/station view.
      const streamBays = exploring && (walking || (!moving && !activePointers.size));
      quarters.visible(camera, streamBays && !transitioning && !seated && canWalkOnSupply());
      updateLens?.();
      renderer.render(scene, camera);
      if (!restoreStrip) css.render(terminalScene, camera);
      const server = props.get("server");
      if (server && opts.sound) {
        camera.worldToLocal(server.getWorldPosition(fanPosition));
        const distance = Math.max(0.01, fanPosition.length());
        const facing = Math.max(0, -fanPosition.z / distance);
        opts.sound.setRackMix(0.9 * fanPosition.x / distance, facing * Math.min(1, 1.15 / distance));
      }
      if (opts.sound && !opts.sound.muted()) {
        fanPosition.copy(utilityMotor).applyMatrix4(camera.matrixWorldInverse);
        locateMachine("utility-pump", fanPosition.x, fanPosition.lengthSq());
        fanPosition.copy(growBallast).applyMatrix4(camera.matrixWorldInverse);
        locateMachine("grow-ballast", fanPosition.x, fanPosition.lengthSq());
      }
      frameMs = performance.now() - t0;
      stats.frames++;
    }
    const navigating = (!transitioning || outside?.active || !!tourLabel) && !seated && !host.hidden && !document.hidden &&
      (striding || moving || !!tourLabel || Boolean(outside?.active && (outsideMoving || outside.moving)));
    if (navigating) sampleBudget(performance.now() - started, lastMotionFrame ? elapsed : 0);
    lastMotionFrame = navigating ? now : 0;
    const stillMotion = inMotion || Boolean(outsideMoving);
    if (!stillMotion) scheduleSharpRestore();
    const outsideWeather = outside?.active && !reduced() && !document.hidden;
    if (tweening || moving || striding || outsideMoving || motions.size || dissolves.size || outsideWeather || pendingDraw) {
      pendingDraw = false;
      requestAnimationFrame(frame);
    } else {
      running = false;
      if (weatherVisible && idleAllowed()) {
        weatherDue = now;
        scheduleWeather(now);
      } else weatherCache.release();
    }
  };

  /**
   * Whether anything the shadow maps draw has changed since the last check: every visible
   * shadow-casting mesh (where it is, its geometry's version, whether it's shown) and every
   * shadow-casting light (where it is, where it points, its cone). Casters marked
   * `userData.lazyShadow` (the clock's hands) don't count. A few thousand numbers compared,
   * against redrawing a 2048² and a 1024² depth map of the whole room (~300 draw calls).
   */
  let shadowSig = new Float64Array(4096);
  let nextSig = new Float64Array(4096);
  let shadowLen = -1;
  function shadowsMoved() {
    let n = 0;
    const put = (v: number) => {
      if (n === nextSig.length) {
        const grown = new Float64Array(n * 2);
        grown.set(nextSig);
        nextSig = grown;
      }
      nextSig[n++] = v;
    };
    const putMatrix = (m: Matrix4) => {
      for (let i = 0; i < 16; i++) put(m.elements[i]);
    };
    scene.traverseVisible((o) => {
      const light = o as SpotLight;
      if (light.isLight) {
        if (!light.castShadow) return;
        put(o.id);
        putMatrix(o.matrixWorld);
        if (light.target) putMatrix(light.target.matrixWorld);
        put(light.angle ?? 0);
        put(light.distance ?? 0);
        return;
      }
      const mesh = o as Mesh;
      if (!mesh.isMesh || !mesh.castShadow || o.userData.lazyShadow) return;
      put(o.id);
      putMatrix(o.matrixWorld);
      const geometry = mesh.geometry;
      put(geometry.id);
      put((geometry.getAttribute("position") as BufferAttribute | undefined)?.version ?? 0);
      put(Array.isArray(mesh.material) ? 1 : mesh.material.visible ? 1 : 0);
      const instanced = mesh as unknown as { isInstancedMesh?: boolean; count: number; instanceMatrix: BufferAttribute };
      if (instanced.isInstancedMesh) {
        put(instanced.count);
        put(instanced.instanceMatrix.version);
      }
      if (mesh.morphTargetInfluences) for (const v of mesh.morphTargetInfluences) put(v);
      const skinned = mesh as unknown as { isSkinnedMesh?: boolean; skeleton: { bones: Object3D[] } };
      if (skinned.isSkinnedMesh) for (const bone of skinned.skeleton.bones) putMatrix(bone.matrixWorld);
    });
    let changed = n !== shadowLen;
    for (let i = 0; !changed && i < n; i++) changed = nextSig[i] !== shadowSig[i];
    [shadowSig, nextSig] = [nextSig, shadowSig];
    shadowLen = n;
    return changed;
  }

  // Three has already updated world transforms at this point, and has yet
  // to draw shadows. Orbiting outside never needs a walk through cabin props.
  scene.onBeforeRender = () => {
    if (renderer.getRenderTarget() || weatherOnly) return;
    if (inspectCasters || renderer.shadowMap.needsUpdate) {
      if (shadowsMoved()) renderer.shadowMap.needsUpdate = true;
      inspectCasters = false;
    }
    if (renderer.shadowMap.needsUpdate) stats.shadowFrames++;
  };

  // A light that's off (the lamp switched off, the blackout) lights nothing, so its shadow map
  // isn't redrawn while it's off; it's redrawn the moment it comes back on if anything moved
  // meanwhile. (The light itself stays in the scene: removing it would recompile every shader.)
  const unlitShadows = new Set<object>();
  const renderShadows = renderer.shadowMap.render;
  renderer.shadowMap.render = function (this: typeof renderer.shadowMap, lights, s, c) {
    if (weatherOnly) return;
    let any = this.needsUpdate;
    for (const light of lights as SpotLight[]) {
      light.shadow.autoUpdate = false;
      const lit = light.intensity > 0;
      if (this.needsUpdate) {
        light.shadow.needsUpdate = lit;
        if (lit) unlitShadows.delete(light);
        else unlitShadows.add(light);
      } else if (lit && unlitShadows.has(light)) {
        light.shadow.needsUpdate = true;
        unlitShadows.delete(light);
        any = true;
      }
    }
    if (!any) return;
    this.needsUpdate = true;
    const originalMask = c.layers.mask;
    c.layers.enable(deskShadowLayer);
    try { renderShadows.call(this, lights, s, c); }
    finally { c.layers.mask = originalMask; }
  };
  const animate = (ms: number, step: (t: number) => void) =>
    new Promise<void>((done) => {
      const start = performance.now();
      const duration = reduced() ? Math.min(ms, 1) : ms;
      motions.add((now) => {
        const t = Math.min(1, (now - start) / duration);
        step(t);
        if (t < 1) return true;
        done();
        return false;
      });
      request();
    });
  function request() {
    if (weatherTimer) { clearTimeout(weatherTimer); weatherTimer = 0; }
    if (weatherFrame) { cancelAnimationFrame(weatherFrame); weatherFrame = 0; }
    if (running) { pendingDraw = true; return; }
    running = true;
    requestAnimationFrame(frame);
  }
  /** Something in the scene moved or arrived: redraw the shadow maps on the next frame. */
  function relight() {
    (lamp.userData.sync as (() => void) | undefined)?.(); // the light rides on the lamp's bulb
    renderer.shadowMap.needsUpdate = true;
    lightChanged();
    request();
  }
  /**
   * The view as the visitor sees it, copied in the same task that draws it: the drawing buffer is
   * gone by the next one, and keeping it (`preserveDrawingBuffer`) would cost every other frame.
   */
  function snapshot(longest: number) {
    const live = renderer.domElement, ratio = renderer.getPixelRatio();
    const finer = applyPixelRatio(Math.max(ratio, Math.min(longest / Math.max(vw, vh), isPhone ? 2.25 : 3)));
    const photo = document.createElement("canvas");
    photo.width = live.width;
    photo.height = live.height;
    const g = photo.getContext("2d")!;
    const lit = css.domElement.style.visibility !== "hidden";
    g.fillStyle = lit ? getComputedStyle(css.domElement).backgroundColor : "#000";
    g.fillRect(0, 0, photo.width, photo.height);
    renderer.render(scene, camera);
    const toEye = fanPosition.subVectors(camera.position, screen.center);
    if (lit && toEye.dot(screen.normal) > 0 && toEye.length() < 4) {
      terminalScene.updateMatrixWorld();
      const at = new Vector3();
      paintPage(g, holder, (x, y) => {
        at.set(x - vw / 2, vh / 2 - y, 0).applyMatrix4(screenObject.matrixWorld).project(camera);
        return [(at.x + 1) / 2 * photo.width, (1 - at.y) / 2 * photo.height];
      });
    }
    g.drawImage(live, 0, 0);
    // A finer frame resized the canvas, which blanks it. Put the view back before anyone sees that.
    if (finer) {
      applyPixelRatio(ratio);
      renderer.render(scene, camera);
    }
    request();
    return photo;
  }
  relight();
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change",request);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !host.hidden && !seated) request();
  });
  window.addEventListener("resize", () => {
    if (!host.hidden) resize();
  });
  // The heartbeat: about once a second while the desk is in view, the lab's activity lights
  // re-roll and one frame is drawn. Nothing else runs between frames.
  window.setInterval(() => {
    if (outside?.active || host.hidden || seated || transitioning || darken || document.hidden || reduced() || weatherPaused || !pulses.size || running || frameMs > 40) return;
    for (const pulse of pulses) pulse();
    request();
  }, 1100);

  // ── framing a prop up close (DeskApi.frame), and coming back to the seat ─────────────────────
  let framedNow = false;
  function leaveWalk(remember = false) {
    if (remember && walking) walkReturn = { position: camera.position.clone(), target: lookTarget() };
    if (!remember) walkReturn = null;
    walking = false;
    walk.clear();
    walk.pad.hidden = true;
  }

  function stand(pose: { position: Vector3; target: Vector3 }) {
    sitAt(pose);
    Object.assign(look, { active: true, yaw: 0, pitch: 0, lean: 0, toYaw: 0, toPitch: 0, toLean: 0 });
    updateLook(true);
  }

  // The neutral pose is occupied; negative travel parks it under the oak.
  const CHAIR = { occupied: .145, back: .21, aside: .035, swivel: -.38, tucked: -1.28 };
  const chairRig = { out: 0, home: null as { position: Vector3; turn: number } | null, run: 0, lazy: false };
  /** Travel runs from tucked through seated (0) to open (1). */
  function poseChair(k: number) {
    chairRig.out = k;
    const chair = props.get("chair");
    if (!chair) return; // it arrives with the fittings, and takes this pose then
    chairRig.home ??= { position: chair.position.clone(), turn: chair.rotation.y };
    const { position, turn } = chairRig.home;
    // The empty chair retains a slight angle under the desk.
    const swing = k >= 0 ? smooth(k) : -k * .32;
    // Leave room for the parka against the back pad. The parked and
    // aisle positions are unchanged, as is the eye over the keyboard.
    const travel = CHAIR.back * k + CHAIR.occupied * (1 - k / (k < 0 ? CHAIR.tucked : 1));
    chair.position.set(position.x + CHAIR.aside * swing, position.y, position.z + travel);
    chair.rotation.y = turn + CHAIR.swivel * swing;
  }
  function setChairLazyShadow(lazy: boolean) {
    chairRig.lazy = lazy;
    props.get("chair")?.traverse((o) => {
      if ((o as Mesh).isMesh) o.userData.lazyShadow = lazy;
    });
  }
  /** Roll on the casters, panning the sound from the chair. */
  function moveChair(to: number, ms: number) {
    const from = chairRig.out;
    if (from === to && !chairRig.lazy) return Promise.resolve();
    const id = ++chairRig.run;
    const chair = props.get("chair");
    if (chair && opts.sound) {
      camera.worldToLocal(chair.getWorldPosition(fanPosition));
      const distance = Math.max(0.01, fanPosition.length());
      opts.sound.play("chairRoll", { pan: 0.7 * fanPosition.x / distance, volume: Math.min(to < 0 ? .43 : .75, 1.3 / (0.4 + distance)) });
    }
    // Defer the full-room shadow redraw until the chair comes to rest.
    setChairLazyShadow(true);
    return animate(ms, (t) => {
      if (id === chairRig.run) poseChair(from + (to - from) * smooth(t));
    }).then(() => {
      if (id === chairRig.run) {
        poseChair(to);
        setChairLazyShadow(false);
        relight();
      }
    });
  }

  type CameraPose = { position: Vector3; target: Vector3 };
  const lookRotation = (pose: CameraPose) => new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(pose.position, pose.target, camera.up));
  /** Runs `step(t)` (0 → 1) as the camera's move for `ms`: one at a time, timed by the clock. */
  const moveCamera = (ms: number, step: (t: number, elapsed: number) => void, signal?: AbortSignal) =>
    new Promise<void>((done) => {
      const start = performance.now();
      const duration = reduced() ? 0 : ms;
      tween = (now) => {
        const elapsed = Math.max(0, now - start);
        const t = duration && !signal?.aborted ? Math.min(1, elapsed / duration) : 1;
        step(t, elapsed);
        if (t < 1) return true;
        done();
        return false;
      };
      request();
    });
  const setFov = (fov: number) => {
    if (camera.fov === fov) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  };
  /** A quadratic arc from `a` to `b` bent towards `via`, as points to walk. */
  const arc = (a: Vector3, via: Vector3, b: Vector3, n = 12) =>
    Array.from({ length: n }, (_, i) => {
      const k = (i + 1) / n;
      return a.clone().multiplyScalar((1 - k) ** 2).addScaledVector(via, 2 * k * (1 - k)).addScaledVector(b, k * k);
    });
  /**
   * Carries the camera along `points` (the first is where it is now) and brings it to rest with
   * `end`'s gaze and lens. A short move turns as it goes; a long one looks where it's walking and
   * only turns to the closing gaze over the last strides.
   */
  function glideAlong(points: Vector3[], end: { rotation: Quaternion; fov: number }, ms: number) {
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
    const total = lengths[lengths.length - 1];
    const at = (d: number, out: Vector3) => {
      let i = 1;
      while (i < points.length - 1 && lengths[i] < d) i++;
      const span = lengths[i] - lengths[i - 1];
      return out.lerpVectors(points[i - 1], points[i], span > 1e-6 ? clamp((d - lengths[i - 1]) / span, 0, 1) : 1);
    };
    const fromRotation = camera.quaternion.clone();
    const fromFov = camera.fov;
    const ahead = new Vector3();
    const heading = fromRotation.clone();
    const facing = new Matrix4();
    const long = total > 1.7;
    return moveCamera(ms, (t, elapsed) => {
      const k = smooth(t);
      const d = k * total;
      at(d, camera.position);
      if (long) {
        at(Math.min(total, d + 0.9), ahead);
        ahead.y = camera.position.y - 0.07; // eyes a little down the aisle, as you walk
        if (ahead.distanceToSquared(camera.position) > 0.04) heading.setFromRotationMatrix(facing.lookAt(camera.position, ahead, camera.up));
        camera.quaternion.copy(fromRotation)
          .slerp(heading, smooth(clamp(elapsed / 720, 0, 1)))
          .slerp(end.rotation, smooth(clamp(1 - (total - d) / 1.35, 0, 1)));
      } else camera.quaternion.slerpQuaternions(fromRotation, end.rotation, k);
      setFov(lerp(fromFov, end.fov, k));
      if (t === 1) camera.quaternion.copy(end.rotation);
    });
  }
  /** The walkable way from the camera to `to` (world), at standing height; a straight line if the deck mask has none. */
  function aisleTo(to: Vector3) {
    const from = camera.position;
    const route = cabinRoute({ x: from.x, z: from.z - room.wallZ }, { x: to.x, z: to.z - room.wallZ });
    const points = [from.clone()];
    const y = room.floorY + STANDING_EYE;
    if (route) for (const p of route.slice(1, -1)) points.push(new Vector3(p.x, y, p.z + room.wallZ));
    points.push(to.clone());
    // Come up (or down) to walking height over the first stride, not in a step.
    if (points.length > 2) points[1].y = lerp(from.y, y, 0.6);
    return points;
  }
  const pathLength = (points: Vector3[]) => points.reduce((sum, p, i) => sum + (i ? p.distanceTo(points[i - 1]) : 0), 0);
  /** How long a body takes over `metres`: brisk, never a dash, never a crawl. */
  const strideMs = (metres: number, floor = 900) => clamp(floor + 470 * metres, floor, 3400);

  /** Crosses the cabin on foot to `to`, coming to rest with `rotation`. */
  function walkOver(to: Vector3, rotation: Quaternion, floor = 700) {
    const points = aisleTo(to);
    return glideAlong(points, { rotation, fov: walkFov() }, strideMs(pathLength(points), floor));
  }

  /** Where a scripted move is taking you: the HUD shows that from the first frame, not the last. */
  let moving: "walk" | "sit" | null = null;
  /** Takes the camera off the visitor's hands for a scripted move that ends on foot or in the chair. */
  function beginMove(to: "walk" | "sit") {
    notice = null;
    moving = to;
    if (look.active) camTarget.copy(lookTarget());
    look.active = false;
    walking = false;
    walk.clear();
    walk.pad.hidden = true;
    setMonitorFocus(false);
    setTransitioning(true);
    framedNow = true;
    if (touch.leave()) request();
  }
  /** Hands it back, on foot, at `pose`. */
  function endMoveWalking(pose: CameraPose) {
    moving = null;
    walkReturn = null;
    walking = true;
    stand(pose);
    setFov(walkFov());
    setTransitioning(false);
    updateHint();
    renderer.domElement.focus({ preventScroll: true });
    request();
  }

  /**
   * On your feet. From the chair: it rolls back and swings aside as you rise and step into the
   * aisle, turning to face down the cabin. With `pose` (coming back from a close-up), straight to it.
   */
  async function startWalk(pose?: CameraPose) {
    if (seated || transitioning || !canWalkOnSupply()) return;
    beginMove("walk");
    if (pose) {
      if (camera.position.distanceTo(pose.position) > 1.8) await walkOver(pose.position, lookRotation(pose));
      else await fly(pose, 460, 1, ease, walkFov, true);
      endMoveWalking(pose);
      return;
    }
    endMoveWalking(await leaveChair());
  }

  async function leaveChair() {
    const from = camera.position.clone(), fov = camera.fov;
    const start = new Euler().setFromQuaternion(camera.quaternion, "YXZ");
    const position = besideChair();
    const pitch = clamp(start.x - .14, -.46, .04);
    // The feet move sideways, the eyes keep their heading. Transfer weight
    // over the toes before extending the legs, then clear the open seat.
    const target = position.clone().add(new Vector3(-Math.sin(start.y), Math.tan(pitch), -Math.cos(start.y)));
    const toes = onDeck(workingChair.x, STANDING_EYE, workingChair.z - .055);
    await Promise.all([
      moveChair(1, 810),
      moveCamera(1620, (t) => {
        const push = phase(t, 0, .24), rise = phase(t, .21, .68), step = phase(t, .5, 1);
        camera.position.lerpVectors(from, toes, phase(t, .16, .5));
        camera.position.z += .065 * push * (1 - phase(t, .17, .47));
        camera.position.y = lerp(from.y, toes.y, rise) - .034 * Math.sin(Math.PI * phase(t, .1, .39));
        camera.position.lerp(position, step);
        camera.position.y -= .016 * Math.sin(Math.PI * step);
        camera.rotation.set(lerp(start.x, pitch, rise), start.y, 0, "YXZ");
        setFov(lerp(fov, walkFov(), rise));
      }),
    ]);
    return { position, target };
  }

  async function sitAtDesk() {
    if (seated || transitioning || (!walking && !walkReturn && !framedNow)) return;
    beginMove("sit");
    walkReturn = null;
    const seat = widePose();
    const beside = besideChair();
    // Approach looking across the desk, keeping the chair in peripheral view.
    if (camera.position.distanceTo(beside) > .13) {
      await walkOver(beside, lookRotation({ position: beside, target: seat.target }), 380);
    }
    const from = camera.position.clone(), gaze = camera.quaternion.clone();
    const over = onDeck(workingChair.x, STANDING_EYE, workingChair.z - .07);
    const turn = lookRotation(seat);
    const pull = chairRig.out < .99;
    await Promise.all([
      moveChair(1, 530),
      moveCamera(pull ? 990 : 800, (t) => {
        camera.position.lerpVectors(from, over, phase(t, pull ? .19 : 0, 1));
        camera.quaternion.slerpQuaternions(gaze, turn, smooth(t));
      }),
    ]);
    const open = seat.position.clone().add(new Vector3(CHAIR.aside, 0, CHAIR.back));
    let roll: Promise<void> | undefined;
    await moveCamera(960, (t) => {
      const lower = phase(t, 0, .66), scoot = phase(t, .43, 1);
      camera.position.lerpVectors(over, open, lower).lerp(seat.position, scoot);
      camera.position.z -= .045 * Math.sin(Math.PI * lower);
      if (!roll && t >= .43) roll = moveChair(0, 547);
      setFov(lerp(walkFov(), deskFov(), smooth(t)));
    });
    await roll;
    stand(widePose());
    setFov(deskFov());
    framedNow = false;
    moving = null;
    setTransitioning(false);
    updateHint();
    request();
  }

  const messAisle = () => ({
    position: onDeck(1.64, STANDING_EYE, -.115), target: onDeck(1.1, 1.01, 1.19),
  });

  /** Slide past the near cushion, sit back on the middle pad, then lean
   * over the paper. On the way out bring the head over the feet before
   * rising. Yaw and pitch turn independently so the horizon stays level. */
  async function crossBench(sitting: boolean) {
    const aisle = messAisle(), seat = messPose();
    const from = camera.position.clone(), fov = camera.fov;
    const gaze = new Euler().setFromQuaternion(camera.quaternion, "YXZ");
    const end = new Euler().setFromQuaternion(lookRotation(sitting ? seat : aisle), "YXZ");
    const yaw = Math.atan2(Math.sin(end.y - gaze.y), Math.cos(end.y - gaze.y));
    const feet = onDeck(1.625, STANDING_EYE, 1.145);
    const upright = onDeck(1.86, 1.335, 1.145);
    const aislePitch = sitting ? gaze.x : end.x, readingPitch = sitting ? end.x : gaze.x;
    await moveCamera(sitting ? 2130 : 1960, (t) => {
      const u = sitting ? t : 1 - t;
      const slide = phase(u, 0, .59), lower = phase(u, .5, .83), lean = phase(u, .75, 1);
      camera.position.lerpVectors(sitting ? from : aisle.position, feet, slide)
        .lerp(upright, lower).lerp(sitting ? seat.position : from, lean);
      camera.position.y -= .014 * Math.sin(2 * Math.PI * slide) ** 2;
      const turn = sitting ? phase(t, .03, .64) : phase(t, .41, .99);
      // The sightline is steepest while standing at the table edge.
      const edgePitch = lerp(aislePitch, -.88, phase(u, .08, .56));
      const pitch = lerp(edgePitch, readingPitch, phase(u, .5, .91));
      camera.rotation.set(pitch, gaze.y + yaw * turn, 0, "YXZ");
      setFov(lerp(fov, sitting ? messFov() : walkFov(), sitting ? phase(t, .47, 1) : phase(t, 0, .53)));
    });
    if (!sitting) {
      atMess = false;
      endMoveWalking(aisle);
      return;
    }
    atMess = true;
    stand(seat);
    moving = null;
    setTransitioning(false);
    updateHint();
    request();
  }

  async function readMessChart() {
    if (transitioning || seated || atMess) return;
    const fromDesk = !walking && !framedNow;
    beginMove("sit");
    walkReturn = null;
    if (fromDesk) await leaveChair();
    const aisle = messAisle();
    if (camera.position.distanceTo(aisle.position) > .15) await walkOver(aisle.position, lookRotation(aisle), 350);
    await crossBench(true);
  }

  const frameOn = async (target: Object3D | Box3, o: { dir?: Vector3; fill?: number; ms?: number } = {}) => {
    if (seated || transitioning) return;
    leaveWalk(true);
    setMonitorFocus(false);
    const box = target instanceof Box3 ? target.clone() : new Box3().setFromObject(target);
    const centre = box.getCenter(new Vector3());
    const radius = Math.max(0.03, box.getSize(new Vector3()).length() / 2);
    if (look.active) {
      camTarget.copy(lookTarget()); // the flight starts from where you're looking
      look.active = false;
    }
    const dir = (o.dir?.clone() ?? camera.position.clone().sub(centre)).normalize();
    const distance = radius / Math.tan(((FOV * Math.PI) / 360) * (o.fill ?? 0.6));
    framedNow = true;
    setTransitioning(true);
    if (touch.leave()) request();
    await fly({ position: centre.clone().addScaledVector(dir, distance), target: centre }, o.ms ?? 900, glass.uniforms.uStrength.value as number, ease, FOV, true);
    setTransitioning(false);
    updateHint();
  };
  const unframe = async (ms = 900) => {
    if (!framedNow || seated || transitioning) return;
    if (atSill) {
      atSill = false;
      beginMove("walk");
      return comeAboard(true);
    }
    if (atMess) {
      beginMove("walk");
      return crossBench(false);
    }
    if (walking) return sitAtDesk(); // on your feet, "back" is the chair
    if (walkReturn) { setMonitorFocus(false); return startWalk(walkReturn); }
    leaveWalk();
    if (look.active) camTarget.copy(lookTarget());
    look.active = false;
    setMonitorFocus(false);
    setTransitioning(true);
    await fly(widePose, ms, glass.uniforms.uStrength.value as number, ease, deskFov, true);
    stand(widePose());
    framedNow = false;
    updateHint();
    setTransitioning(false);
    request();
  };
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !outside?.active && framedNow && !seated && !transitioning) void unframe();
  });

  // A letter typed at the desk wakes the prompt, ahead of the terminal's own listener, which then
  // takes the focus and the key. On foot the same keys walk.
  window.addEventListener("keydown", (e) => {
    if (seated || transitioning || walking || framedNow || atMess || atSill || tourLabel || editing || restoreStrip || outside?.active) return;
    if (e.key.length !== 1 || e.key === " " || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (!typing) {
      typing = true;
      updateHint();
    }
    // The terminal leaves a focused button its keys, but a letter means nothing to the last one clicked.
    if ((e.target as Element).closest?.("button")) document.getElementById("input")?.focus({ preventScroll: true });
  }, true);

  const fly = (destination: CameraPose | (() => CameraPose), ms: number, glassTo = glass.uniforms.uStrength.value as number, curve = ease, fov: number | (() => number) = FOV, alongAisle = false) =>
    new Promise<void>((done) => {
      const glassFrom = glass.uniforms.uStrength.value as number;
      const startFov = camera.fov;
      const fromPos = camera.position.clone();
      const fromTarget = (controls ? controls.target : camTarget).clone();
      const fromOffset = fromPos.clone().sub(fromTarget);
      let to = typeof destination === "function" ? destination() : destination;
      let aspect = camera.aspect;
      const toOffset = to.position.clone().sub(to.target);
      const fromRotation = camera.quaternion.clone();
      const endRotation = () => new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(to.position, to.target, camera.up));
      let toRotation = endRotation();
      const fromDistance = fromOffset.length();
      let toDistance = toOffset.length();
      const direction = new Vector3();
      const start = performance.now();
      const duration = reduced() ? 0 : ms;
      tween = (now) => {
        // An rAF timestamp can precede a tween started by another callback in this frame.
        const t = duration ? clamp((now - start) / duration, 0, 1) : 1;
        const e = curve(t);
        if (typeof destination === "function" && aspect !== camera.aspect) {
          to = destination();
          toOffset.subVectors(to.position, to.target);
          toDistance = toOffset.length();
          toRotation = endRotation();
          aspect = camera.aspect;
        }
        // Distance changes by the same ratio each moment (not the same metres), so the screen
        // shrinks or grows at an even rate instead of lurching while the camera is close to it.
        camTarget.lerpVectors(fromTarget, to.target, e);
        controls?.target.copy(camTarget);
        if (alongAisle) {
          camera.position.lerpVectors(fromPos, to.position, e);
          camera.quaternion.slerpQuaternions(fromRotation, toRotation, e);
        } else {
          direction.lerpVectors(fromOffset, toOffset, e).normalize();
          camera.position.copy(camTarget).addScaledVector(direction, fromDistance * (toDistance / fromDistance) ** e);
          camera.lookAt(camTarget);
        }
        const currentFov = lerp(startFov, typeof fov === "function" ? fov() : fov, e);
        if (camera.fov !== currentFov) {
          camera.fov = currentFov;
          camera.updateProjectionMatrix();
        }
        // The glass comes in over the first third of the flight out, and goes in the last third back.
        const g = glassTo > glassFrom ? Math.min(1, t * 3) : Math.max(0, (t - 2 / 3) * 3);
        glass.uniforms.uStrength.value = glassFrom + (glassTo - glassFrom) * g;
        if (t >= 1) {
          done();
          return false;
        }
        return true;
      };
      request();
    });

  const place = (pose: { position: Vector3; target: Vector3 }) => {
    camera.position.copy(pose.position);
    camTarget.copy(pose.target);
    controls?.target.copy(pose.target);
    camera.lookAt(pose.target);
  };

  type Away = { position: Vector3; rotation: Quaternion; fov: number; offset?: Quaternion };
  // Start inside the rounded aperture. Both the room and the terminal now
  // travel on the same camera from the first frame, in either direction.
  const coverHeight = () => 1.16 * Math.max(vh, vw * worldH / worldW);
  const glassPose = () => ({
    position: screen.center.clone().addScaledVector(screen.normal,
      worldH * vh / (2 * coverHeight() * Math.tan(FOV * Math.PI / 360))),
    target: screen.center,
  });

  const leanFrom = new Vector3();
  const leanTo = new Vector3();
  const leanGaze = new Quaternion();
  const leanFacing = new Matrix4();
  /**
   * The camera `p` of the way from the close-up (0) to `away` (1). Its distance from the glass
   * grows by the same ratio each moment and the lens opens the same way, so the screen shrinks at
   * an even rate; the eyes stay on the screen as the head leaves it and come round to the room as
   * it settles, so nothing slides sideways at the hand-off.
   */
  function leanCamera(p: number, close: CameraPose, away: Away) {
    const d0 = leanFrom.subVectors(close.position, screen.center).length();
    const d1 = leanTo.subVectors(away.position, screen.center).length();
    leanFrom.divideScalar(d0).lerp(leanTo.divideScalar(d1), p).normalize();
    camera.position.copy(screen.center).addScaledVector(leanFrom, d0 * (d1 / d0) ** p);
    leanGaze.setFromRotationMatrix(leanFacing.lookAt(camera.position, screen.center, camera.up));
    camera.quaternion.copy(leanGaze);
    if (camera.aspect < 1) {
      // Interpolate only the visitor's head turn relative to the glass.
      // Blending absolute orientations here displaced the tube mid-flight
      // even when both endpoint cameras looked directly at its centre.
      away.offset ??= lookRotation({ position: away.position, target: screen.center }).invert().multiply(away.rotation);
      camera.quaternion.multiply(leanGaze.identity().slerp(away.offset, smooth(p)));
    } else camera.quaternion.slerp(away.rotation, smooth(p));
    const t0 = Math.tan((FOV * Math.PI) / 360);
    const t1 = Math.tan((away.fov * Math.PI) / 360);
    setFov((Math.atan(t0 * (t1 / t0) ** p) * 360) / Math.PI);
  }
  /**
   * One live DOM surface behind the actual WebGL bezel. Centre the viewport
   * layout on the overscanned tube at exactly one CSS pixel per screen pixel.
   * Only transforms change during motion. The live text never switches layout
   * or carrier mid-flight and the curved aperture clips it at every angle.
   */
  async function travelScreen(out: boolean, tour?: AbortSignal) {
    const top = term.scrollTop;
    const origin = { position: camera.position.clone(), rotation: camera.quaternion.clone(), fov: camera.fov };
    const destination = (): Away => {
      if (!out) return origin;
      const pose = widePose();
      return { position: pose.position, rotation: lookRotation(pose), fov: deskFov() };
    };
    let width = vw, height = vh, close = glassPose(), away = destination();
    if (out) {
      holder.append(screenEl);
      term.scrollTop = top;
      opts.sound?.setInside(0);
    }
    await moveCamera(out ? 1570 : 1210, (t) => {
      const p = out ? leanOut(t) : 1 - leanIn(t);
      const resized = width !== vw || height !== vh;
      if (resized) {
        width = vw;
        height = vh;
        close = glassPose();
        away = destination();
      }
      leanCamera(p, close, away);
      glass.uniforms.uStrength.value = phase(p, 0, .54);
      projectTerminal(p);
    }, tour);
    if (out) {
      camTarget.copy(widePose().target);
      controls?.target.copy(camTarget);
    } else {
      document.body.append(screenEl);
      screenEl.style.transform = "";
      term.scrollTop = top;
    }
  }

  opts.sound?.mount(host); // the mute button, shown with the desk once stepped back
  const soundToggle = host.querySelector<HTMLElement>(".sound-toggle");
  if (soundToggle) soundToggle.hidden = true;
  // ── the cabin's HUD: one rail along the bottom edge (style.css `.hud-rail`) ─────────────────
  // On the left, a readout of what you're looking at; on the right, the console: a line of help
  // and the only two ways to be in the cabin, seated at the desk or walking around it. Getting
  // outside is not on it: that takes the aft boarding hatch.
  const hud = document.getElementById("desk-hud") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "desk-hud" }));
  hud.className = "hud-rail";
  hud.hidden = true;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, html = "") => {
    const node = document.createElement(tag);
    node.className = className;
    node.innerHTML = html;
    return node;
  };
  const button = (className: string, html: string, action: () => void) => {
    const node = el("button", className, html);
    node.type = "button";
    node.onclick = action;
    return node;
  };
  // The readout: what the view is centred on, named (features set it; see DeskApi.caption).
  const readout = el("p", "hud-readout", `<i class="hud-led"></i><b></b><span></span>`);
  readout.hidden = true;
  const [readoutName, readoutState] = [readout.querySelector("b")!, readout.querySelector("span")!];
  // Two layers: the ambient caption (what the view is centred on, rewritten all the time) and a
  // held one (a game, a take on the slate) that wins until it's released with null.
  let ambientCaption: string | null = null;
  let heldCaption: string | null = null;
  let captionText: string | null = null;
  let captionShown: string | null = null;
  const showCaption = () => {
    captionText = tourLabel || (atSill ? "Dallas prairie" : heldCaption ?? ambientCaption);
    if (captionShown !== captionText) {
      // "Floppy box · 6 disks": the thing, then its count or state
      captionShown = captionText;
      const [thing, ...rest] = (captionText ?? "").split(" · ");
      readoutName.textContent = thing;
      readoutState.textContent = rest.join(" · ");
      readoutState.hidden = !rest.length;
    }
    readout.classList.toggle("held", heldCaption !== null);
    readout.hidden = !captionText || seated || (transitioning && !framedNow) || editing; // a close-up keeps it
  };
  new ResizeObserver(([entry]) => {
    walk.pad.style.setProperty("--rail-height", `${Math.ceil(entry.contentRect.height)}px`);
  }).observe(hud);
  const tip = el("p", "hud-tip");
  const sitButton = button("", `Sit<span class="hud-wide"> at desk</span>`, () => void (walking && sitAtDesk()));
  const walkButton = button("", `Walk<span class="hud-wide"> around</span>`, () => void (!walking && startWalk()));
  const modes = el("div", "hud-seg");
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "In the cabin");
  modes.append(sitButton, walkButton);
  const backButton = button("hud-btn", "Back to desk", () => void unframe());
  const enterButton = button("hud-btn hud-go", "Enter terminal", () => void api.sitDown());
  const tourButton = button("hud-btn", "▶ Tour<span class='hud-wide'> 20s</span>", () => {
    if (!transitioning && !touch.busy) startTour(tourControls());
  });
  const stopButton = el("button", "hud-btn", "Stop tour");
  const outsideButton = button("hud-btn hud-go", "Step outside", () => void openExterior());
  const deck = el("div", "hud-console");
  const controlRow = el("div", "hud-controls");
  deck.append(tip, controlRow);
  hud.append(readout, deck);
  /** A line that outranks the usual help for a few seconds (the hatch wouldn't open). */
  let notice: string | null = null;
  let noticeTimer = 0;
  function say(text: string) {
    notice = text;
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => {
      notice = null;
      updateHint();
    }, 6000);
    updateHint();
  }

  // Reuse the cabin's single, budgeted camera tween. Cancelling it is synchronous:
  // the very same pointerdown can start a drag, but won't click a prop on release.
  let stoppedBy: PointerEvent | undefined;
  function startTour(tour: AbortController) {
    if (tour.signal.aborted || editing || restoreStrip || transitioning || seated) return tour.abort();
    const direct = cabinTour(camera, room.deck.position, besideChair(), setFov);
    const still = reduced();
    let shot = direct(0, still);
    let start = 0;
    tourLabel = shot.label;
    beginMove("walk");
    walkReturn = null;
    bus.emit("desk:focus", { name: null });
    showCaption();
    canvas.focus({ preventScroll: true });
    void moveChair(1, 1100);
    // Stagger the uploads. The opening still has to bring in the desk fittings.
    const load = (bay: "galley" | "mess" | "service") =>
      void quarters.load(bay).catch(err => console.warn("Tour fittings unavailable", bay, err));
    load("galley");

    function finish() {
      tour.signal.removeEventListener("abort", finish);
      if (tour.signal.reason instanceof PointerEvent) stoppedBy = tour.signal.reason;
      tour.abort();
      tween = null;
      tourLabel = "";
      hands.hide();
      atSill = shot.swing === 1;
      atMess = shot.bench;
      if (!atSill) {
        room.hatch.swing(0);
        room.hatch.unlock(0);
        setFieldOutside(false);
      }
      const pose = { position: camera.position.clone(), target: lookTarget() };
      if (shot.chair || atSill || atMess) {
        if (shot.chair) void moveChair(0, 460);
        moving = null;
        framedNow = !shot.chair;
        stand(pose);
        setTransitioning(false);
        updateHint();
      } else endMoveWalking(pose);
      showCaption();
      request();
    }
    tour.signal.addEventListener("abort", finish);
    tween = now => {
      start ||= now;
      const seconds = (now - start) / 1000;
      const previous = shot;
      shot = direct(seconds, still);
      if (shot.label !== tourLabel) {
        tourLabel = shot.label;
        if (shot.nextBay) load(shot.nextBay);
        showCaption();
      }
      if (shot.turn >= .25 && previous.turn < .25) opts.sound?.play("hatch-open", { pan: .08 });
      if (shot.swing > 0 && !previous.swing) {
        opts.sound?.play("leverCreak", { pan: -.28, volume: .58 });
        setFieldOutside(true);
      }
      if (shot.turn !== previous.turn) turnWheel(shot.turn);
      room.hatch.swing(shot.swing);
      if (seconds < 20.5) return true;
      finish();
      return false;
    };
    request();
  }

  async function openExterior() {
    if (openingExterior || outside?.active || transitioning || seated || !canWalkOnSupply()) return;
    openingExterior = true;
    const night = time === "night";
    const fromSill = atSill;
    atSill = false;
    const fromChair = !walking && !walkReturn && !framedNow;
    beginMove("walk");
    walkReturn = null;
    const hatch = HATCH.stand();
    try {
      const module = import("./crawler-exterior");
      void module.then((m) => m.prefetchExterior()).catch(() => {});
      if (fromChair) await leaveChair();
      if (!fromSill) {
        const facing = lookRotation({ position: hatch, target: HATCH.wheel().add(new Vector3(0, 0.17, 0)) });
        await Promise.all([walkOver(hatch, facing, 620), quarters.load("service")]);
        let latched = true;
        await animate(1320, t => {
          if (latched && t >= .25) {
            latched = false;
            opts.sound?.play("hatch-open", { pan: .08 });
          }
          turnWheel(t);
        });
        opts.sound?.play("leverCreak", { pan: -0.28, volume: 0.58 });
        setFieldOutside(true);
        await animate(1020, (t) => room.hatch.swing(smooth(t)));
      }
      const through = HATCH.threshold(true);
      const from = camera.position.clone();
      const turned = lookRotation(through),
        fromRotation = camera.quaternion.clone();
      opts.sound?.play("deck-step", { pan: -0.1 });
      await moveCamera(800, (t) => {
        const k = smooth(t);
        camera.position.lerpVectors(from, through.position, k);
        camera.position.y += 0.053 * Math.sin(Math.PI * k);
        camera.quaternion.slerpQuaternions(fromRotation, turned, k);
      });
      // Still in the final render tick, before awaiting the exterior bundle.
      veil.hold(renderer.domElement);
      const { crawlerExterior } = await module;
      outside ??= crawlerExterior(renderer, assets.prairie, request, comeAboard, room.deck);
      touch.leave();
      deskBays.update(camera, false, true);
      quarters.park();
      weatherCache.release();
      outside.open(night);
    } catch (err) {
      console.warn("Exterior unavailable", err);
      room.hatch.swing(0);
      room.hatch.unlock(0);
      setFieldOutside(false);
      void veil.lower(180);
      endMoveWalking({ position: hatch, target: HATCH.wheel() });
      say("the hatch won't cycle · try the wheel again");
    } finally {
      openingExterior = false;
      request();
    }
  }

  /** From the desk straight to the open hatch, the way the tour leaves it, and out. */
  function arriveOutside() {
    renderer.render(scene, camera); // the drawing buffer has to be fresh to copy
    veil.hold(renderer.domElement);
    poseChair(1);
    room.hatch.unlock(1);
    room.hatch.swing(1);
    void quarters.load("service").catch(err => console.warn("Service bay unavailable", err));
    atSill = framedNow = true;
    stand(HATCH.threshold(true));
    setFov(walkFov());
    relight();
    void veil.lower(420);
    return openExterior();
  }

  async function comeAboard(fromSill = false) {
    const hatch = HATCH.stand();
    const into = HATCH.threshold(false);
    const sill = fromSill ? camera.position.clone() : into.position;
    const atWheel = { position: hatch, target: HATCH.wheel().add(new Vector3(0, 0.16, 0)) };
    if (!fromSill) place(into);
    request();
    await veil.lower(150);
    opts.sound?.play("deck-step", { pan: 0.12 });
    await glideAlong(
      [
        sill,
        ...arc(
          sill,
          sill
            .clone()
            .lerp(hatch, 0.5)
            .add(new Vector3(0, 0.085, 0)),
          hatch,
        ),
      ],
      { rotation: lookRotation(atWheel), fov: walkFov() },
      950,
    );
    opts.sound?.play("leverCreak", { pan: -0.24, volume: 0.45 });
    await animate(910, (t) => room.hatch.swing(1 - smooth(t)));
    setFieldOutside(false);
    opts.sound?.play("hatch-seal", { pan: 0.12 });
    await animate(660, (t) => room.hatch.unlock(1 - smooth(t)));
    const inside = { position: onDeck(3.19, STANDING_EYE, 0.99), target: onDeck(3.15, 1.39, -0.72) };
    await glideAlong([hatch, inside.position], { rotation: lookRotation(inside), fov: walkFov() }, 720);
    endMoveWalking(inside);
    relight();
  }
  function setTransitioning(active: boolean) {
    transitioning = active;
    for (const control of [backButton, sitButton, walkButton, enterButton, restoreButton, tourButton, outsideButton]) control.disabled = active;
  }
  function setMonitorFocus(focused: boolean) {
    const changed = monitorFocused !== focused;
    monitorFocused = focused;
    if (changed) opts.sound?.setInside(seated ? 1 : focused ? .75 : 0);
    updateHint();
    if (changed) {
      screenEl.classList.toggle("at-keys", focused);
      fitTube();
      if (focused && !coarsePointer) input.focus({ preventScroll: true });
    }
  }
  let hudState = "";
  function updateHint() {
    typing &&= !transitioning && !walking && !framedNow && !restoreStrip;
    screenEl.inert = !!restoreStrip || (!seated && !monitorFocused && !typing);
    walk.pad.hidden = !walking;
    const onFoot = moving ? moving === "walk" : walking; // on the way there counts
    const upClose = framedNow && !moving;
    const atDesk = !onFoot && !upClose; // leaned back in the chair
    bus.emit("desk:mode", { walking: onFoot, atDesk });
    backButton.textContent = atSill ? "Step inside" : atMess ? "Stand up" : walkReturn ? "Resume walk" : monitorFocused ? "Lean back" : "Back to desk";
    sitButton.setAttribute("aria-pressed", String(!onFoot));
    walkButton.setAttribute("aria-pressed", String(onFoot));
    // The help: short phrases; those marked wide are dropped where there's no room (style.css).
    let help: [text: string, wide?: boolean][];
    let controls: HTMLElement[];
    if (tourLabel) {
      help = [[coarsePointer ? "touch to take over" : "drag or press any key to take over"]];
      controls = [stopButton];
    } else if (atSill) {
      help = [["drag to look"]];
      controls = [backButton, outsideButton];
    } else if (restoreStrip) {
      help = [["the rack strip is off"]];
      controls = [restoreButton, onFoot || atDesk ? modes : backButton];
    } else if (monitorFocused) {
      help = [[coarsePointer ? "tap keys · tap screen for fullscreen" : "click keys to type · screen for fullscreen"]];
      controls = [backButton, enterButton];
    } else if (atMess && !moving) {
      help = [["drag to look"], [coarsePointer ? "pinch to lean" : "scroll to lean"]];
      controls = [backButton];
    } else if (onFoot) {
      help = [[coarsePointer ? "pad to walk" : "WASD to walk"], ["drag to look"], ["touch anything", true], ["chair back to roll · seat to sit", true]];
      controls = [modes];
    } else if (upClose) {
      help = [];
      controls = [backButton];
    } else {
      help = coarsePointer
        ? [["drag to look"], ["pinch to lean", true], ["tap the Apple II to zoom in"]]
        : [["touch anything", true], ["the floppies are my work", true], ["type, or click the Apple II to zoom in"]];
      controls = [tourButton, modes];
    }
    if (notice) help = [[notice]];
    const state = JSON.stringify([help, controls.map((c) => c.className || c.textContent)]);
    if (state === hudState) return; // only rebuilt when it says something else: focus and hover survive
    hudState = state;
    tip.replaceChildren(...help.map(([text, wide]) => {
      const part = el("span", wide ? "hud-wide" : "");
      part.textContent = text;
      return part;
    }));
    tip.hidden = !help.length;
    controlRow.replaceChildren(...controls);
  }

  async function focusMonitor() {
    if (restoreStrip || monitorFocused || seated || transitioning) return;
    if (atMess || atSill) await unframe();
    if (look.active) {
      camTarget.copy(lookTarget());
      look.active = false;
    }
    leaveWalk(true);
    setTransitioning(true);
    framedNow = true;
    touch.leave();
    bus.emit("desk:focus", { name: "computer" });
    // From the far end of the cabin, walk back to the desk first: the camera never cuts a bulkhead.
    const beside = besideChair();
    if (camera.position.distanceTo(beside) > 2.2) await walkOver(beside, lookRotation({ position: beside, target: screen.center }));
    await fly(monitorPose, 650, 1, ease, FOV, true);
    place(monitorPose()); // account for a resize during the flight
    setTransitioning(false);
    setMonitorFocus(true);
    request();
  }
  // The models' attribution (CC BY 4.0 asks for it wherever they're shown): behind a quiet info
  // button in the corner, in full the moment it's asked for.
  const credit = document.getElementById("credit");
  if (credit && loaded) {
    const c = MODEL_CREDIT;
    const a = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    const info = infoPopover(credit, "Credits", `
      <p>${a(c.url, `“${c.title}”`)} by ${c.author} · ${a(c.licenseUrl, c.license)}</p>
      <p>${a("https://sketchfab.com/3d-models/kharkovchanka-dc183abfd28048f5839d1edb43f660e3", "“Kharkovchanka”")} by Snupp · ${a(c.licenseUrl, c.license)}</p>
      <p class="hud-pop-note">Every other model, texture and sound: run <button type="button" class="hud-link">credits</button> at the terminal.</p>`);
    info.panel.querySelector<HTMLButtonElement>(".hud-link")!.onclick = () => {
      info.close();
      void focusMonitor().then(() => {
        if (monitorFocused && !restoreStrip) opts.run("credits");
      });
    };
  }

  // The canvas is on top, so clicks on the glass are found by ray: a click (not a drag) sits you down.
  const canvas = renderer.domElement;
  canvas.tabIndex = -1;
  let down: { id: number; x: number; y: number } | null = null;
  let gestureMoved = false;
  let pinchDist = 0;
  let touchChipTimer = 0;
  const clearTouchChip = () => {
    if (touchChipTimer) {
      clearTimeout(touchChipTimer);
      touchChipTimer = 0;
      if (touch.leave()) request();
    }
  };
  const pairDistance = () => {
    const [a, b] = [...activePointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  canvas.addEventListener("pointerdown", (e) => {
    clearTouchChip();
    hoverEvent = null; // a queued hover must not put the old action back after a click
    if (e.pointerType === "touch" && e.isPrimary) activePointers.clear();
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (look.active) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic or uncapturable pointer */
      }
    }
    if (activePointers.size === 1) {
      down = { id: e.pointerId, x: e.clientX, y: e.clientY };
      gestureMoved = e === stoppedBy;
      stoppedBy = undefined;
    } else {
      down = null;
      gestureMoved = true;
      pinchDist = pairDistance();
    }
  });
  canvas.addEventListener("wheel", (e) => {
    if (look.active) leanBy(-e.deltaY * 0.0006);
  }, { passive: true });
  canvas.addEventListener("pointercancel", (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) pinchDist = 0;
    if (down?.id === e.pointerId) down = null;
  });
  // Backrest and cushion share a single mesh. The seat is below the back pad.
  const chairAction = (y: number) => chairRig.out < 0 ? "pull out" : y - room.floorY > .56 ? "push in" : "sit down";
  canvas.addEventListener("pointerup", (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) pinchDist = 0;
    const tol = e.pointerType === "touch" ? 10 : 6;
    const click = down?.id === e.pointerId && !gestureMoved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < tol;
    down = null;
    if (!click) {
      if (gestureMoved && !activePointers.size && !seated) request();
      return;
    }
    if (seated || transitioning || editing || atSill) return;
    const target = touch.pick(e, vw, vh);
    if (atMess && target && target.spot.kind !== "cabin") return;
    if (target?.object === root) {
      if (restoreStrip) return;
      const cap = keyAt(target.hit);
      if (cap !== undefined && !walking && (!framedNow || monitorFocused)) {
        if (!cap) return; // the gap between two caps
        if (!monitorFocused && !typing) {
          typing = true;
          updateHint();
        }
        tapKey(cap, input, coarsePointer);
        return;
      }
      void (monitorFocused ? api.sitDown() : focusMonitor());
    } else if (target && walking && target.object.name === "chair") {
      touch.leave();
      if (chairRig.lazy) return;
      const action = chairAction(target.hit.point.y);
      if (action === "sit down") void sitAtDesk();
      else {
        void moveChair(action === "pull out" ? 1 : CHAIR.tucked, 610);
        say(action === "pull out" ? "seat to sit · backrest to push in" : "chair tucked · pull out by the backrest");
      }
    } else if (target?.spot.kind === "exterior") {
      touch.leave();
      void openExterior(); // the aft boarding wheel: the whole way out is staged here
    } else if (target) {
      touch.click(target);
      // The leaf moves out from under the pointer. Its held caption carries
      // the state until the visitor points at the new surface.
      if (target.object.name === "cabin:galley-bar") { touch.leave(); return; }
      if (e.pointerType === "touch" && !target.spot.nav && target.spot.kind !== "routeChart" && target.spot.kind !== "cabinPlate" && target.spot.kind !== "exterior") {
        if (touch.hover(target, e)) request(); // the bubble sits over the prop itself
        touchChipTimer = window.setTimeout(() => {
          touchChipTimer = 0;
          if (touch.leave()) request();
        }, 1800);
      }
    } else if (framedNow && !walking) void unframe(); // a click on nothing comes back from a close-up
  });
  // Hover: one raycast per frame at most, however fast the pointer moves.
  let hoverEvent: PointerEvent | null = null;
  canvas.addEventListener("pointermove", (e) => {
    if (seated || editing) return;
    const prev = activePointers.get(e.pointerId);
    if (prev) {
      if (activePointers.size >= 2) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const dist = pairDistance();
        if (look.active && pinchDist > 0 && dist > 0) leanBy((dist - pinchDist) * 0.0028);
        pinchDist = dist;
        if (touch.leave()) request();
        return;
      }
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= (e.pointerType === "touch" ? 10 : 6)) {
        gestureMoved = true;
      }
      if (touch.leave()) request();
      if (look.active && (dx !== 0 || dy !== 0)) {
        turnHead(dx, dy);
        canvas.style.cursor = "grabbing";
      }
      return;
    }
    if (e.pointerType === "touch") return;
    if (!hoverEvent) {
      requestAnimationFrame(() => {
        const ev = hoverEvent;
        if (!ev) return;
        hoverEvent = null;
        if (seated || transitioning || atSill) return touch.leave();
        const hit = touch.pick(ev, vw, vh);
        const target = atMess && hit?.spot.kind !== "cabin" ? null : hit;
        const apple = target?.object === root && !restoreStrip;
        const cap = apple && !walking && (!framedNow || monitorFocused) ? keyAt(target.hit) : undefined;
        const glassy = apple && cap === undefined;
        const emptyChair = walking && !chairRig.lazy && target?.object.name === "chair";
        if (cap !== undefined ? touch.leave()
          : glassy ? touch.say("Apple II", monitorFocused ? "enter terminal" : "zoom in", ev, tube)
          : emptyChair ? touch.say("My chair", chairAction(target.hit.point.y), ev, null, target.object)
          : touch.hover(target, ev)) request();
        canvas.style.cursor = glassy ? "zoom-in" : target && cap !== null ? "pointer" : "grab";
      });
    }
    hoverEvent = e;
  });
  canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "touch") return;
    if (touch.leave()) request();
  });

  // The Disk II: its slot from the drive's own mesh. Two drives are stacked; disks go in the top one.
  root.updateMatrixWorld(true);
  const drive = ((): Drive | null => {
    // The face lamps share the Disk II material. The last mesh alone can
    // be a lamp rather than a drive, so measure the complete stack.
    const b = new Box3();
    root.traverse((x) => {
      const m = x as Mesh;
      if (m.isMesh && /diskII/i.test((m.material as MeshStandardMaterial).name ?? "")) b.expandByObject(m, true);
    });
    if (b.isEmpty()) return null;
    const out = new Vector3(0, 0, 1).transformDirection(root.matrixWorld);
    // Leave the jacket's trailing lip just proud of the face for the last push.
    const slot = new Vector3((b.min.x + b.max.x) / 2, b.min.y + (b.max.y - b.min.y) * 0.8, b.max.z - .063);
    // A disk lies flat in it, label up, label end towards you (see the disk's face in props.ts).
    const quaternion = root.getWorldQuaternion(new Quaternion()).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 1).normalize(), Math.PI));
    const led = new Mesh(new CircleGeometry(0.0025, 16), new MeshBasicMaterial({ color: "#ff3b2a", toneMapped: false }));
    led.position.set(b.min.x + (b.max.x - b.min.x) * .206, b.min.y + (b.max.y - b.min.y) * .65, b.max.z + .0008);
    led.lookAt(led.position.clone().add(out));
    // Its light on the drive's black face. Hidden with the lamp, so neither is drawn while it's off.
    const glare = document.createElement("canvas");
    glare.width = glare.height = 64;
    const g = glare.getContext("2d")!;
    const fall = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fall.addColorStop(0, "rgba(255,70,45,.85)");
    fall.addColorStop(0.3, "rgba(255,45,25,.26)");
    fall.addColorStop(1, "rgba(255,40,20,0)");
    g.fillStyle = fall;
    g.fillRect(0, 0, 64, 64);
    const halo = new Mesh(new PlaneGeometry(0.03, 0.03), new MeshBasicMaterial({ map: new CanvasTexture(glare), transparent: true, depthWrite: false, toneMapped: false }));
    halo.position.z = 0.0004;
    halo.raycast = () => {};
    led.add(halo);
    led.visible = false;
    scene.add(led);
    return { slot, out, quaternion, led };
  })();
  mergeStaticLeaves("computer", root, (o) => o === tube);

  if (editing) {
    const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.zoomSpeed = 0.6;
    controls.enabled = false;
    controls.target.copy(camTarget);
    controls.addEventListener("change", request);
  }

  // for poking at it from devtools; `draw()` is one full frame (scene, post, terminal), `api()` the DeskApi
  if (import.meta.env.DEV) Object.assign(window, { __desk: { scene, renderer, camera, look, stats, idle: () => !running, mode: () => ({ walking, framedNow, transitioning, seated, chair: chairRig.out }), three: { Raycaster, Vector2, Vector3, Box3 }, draw: () => { renderer.render(scene, camera); css.render(terminalScene, camera); }, api: () => deskApi, captureRoom } });
  let deskApi: DeskApi | null = null;
  const touch = createInteractions({
    desk: () => deskApi,
    hands,
    openExterior,
    readMessChart,
    scene,
    camera,
    host,
    animate,
    relight,
    lamp,
    flash,
    drive,
    sfx: (cue, o) => opts.sound?.play(cue as Cue, o),
    music: (on) => void opts.sound?.music(on),
    muted: () => opts.sound?.muted() ?? null,
    time: () => time,
    setTime: (next) => {
      void fadeTime(next).then(relight);
    },
    setMuted: (m) => opts.sound?.setMuted(m),
    sitDownAndRun: async (command) => {
      if (restoreStrip) return;
      await focusMonitor();
      if (command === "ask" && monitorFocused) await api.sitDown();
      if (restoreStrip) return;
      typeKeys(command, command.length * 18);
      opts.run(command);
    },
  });

  const api: Desk = {
    hasModel: Boolean(loaded),
    get ready() {
      return ready;
    },
    setGlow(fg) {
      glow.color.set(fg);
      request();
    },

    async stepBack() {
      const tour = takeTour();
      if (monitorFocused) {
        if (tour) walkReturn = null;
        await unframe();
        if (tour) startTour(tour);
        return;
      }
      if (transitioning) return;
      if (!seated) {
        if (tour) startTour(tour); // typed from the chair
        return;
      }
      await ready;
      if (!seated || transitioning) return;
      setTransitioning(true);
      seated = false;
      screenEl.inert = true;
      host.hidden = false;
      resize();
      poseChair(0); // you're in it
      relight(); // the shadow maps must be current before the first frame anyone sees

      // Fullscreen → the glass → leaned back in the chair, as one move.
      await travelScreen(true, tour?.signal);
      if (editing && controls) controls.enabled = true; // the layout editor's free camera
      else stand(widePose());
      hud.hidden = editing; // the editor panel has its own help
      if (credit && loaded) credit.hidden = false;
      if (soundToggle) soundToggle.hidden = false;
      setTransitioning(false);
      // The first wind and equipment decodes may run together. Start them after
      // the opening gate, when the camera has landed and the controls are usable.
      requestAnimationFrame(() => {
        opts.sound?.loop("room", true);
        opts.sound?.loop("hum", !darken);
      });
      showCaption();
      if (warmLens) { (window.requestIdleCallback ?? window.setTimeout)(warmLens); warmLens = undefined; }
      void quarters.loadPreviews().catch(err => console.warn("Sightline preview unavailable", err));
      if (!reduced()) void touch.warm(6000); // the coffee's still warm
      (window.requestIdleCallback ?? window.setTimeout)(() => void loadFittings());
      if (tour) startTour(tour);
      else if (toPrairie) void arriveOutside();
      toPrairie = false;
    },

    async sitDown() {
      if (restoreStrip || seated || transitioning) return;
      setTransitioning(true);
      leaveWalk();
      framedNow = false;
      screenEl.inert = true;
      touch.leave();
      clearTouchChip();
      activePointers.clear();
      down = null;
      if (controls) controls.enabled = false;
      if (look.active) {
        const at = lookTarget(); // the flight starts from where you're looking
        camTarget.copy(at);
        controls?.target.copy(at);
        look.active = false;
      }
      hud.hidden = true;
      if (credit) credit.hidden = true;
      if (soundToggle) soundToggle.hidden = true;
      if (monitorFocused) setMonitorFocus(false);
      opts.sound?.setInside(1);
      await travelScreen(false);
      host.hidden = true;
      seated = true;
      poseChair(0);
      setMonitorFocus(false);
      screenEl.inert = false;
      setTransitioning(false);
      opts.onSitDown();
    },
  };

  // ── the desk, for features (src/features): built once the props map exists, below ──────────
  const lookingAt = () => touch.pick({ clientX: vw / 2, clientY: vh / 2 }, vw, vh)?.object ?? null;
  const beginBlackout = (keep: Object3D[], terminal: boolean, standby: boolean) => {
    const kept = new Set<Object3D>();
    for (const k of keep) k.traverse((o) => kept.add(o));
    const lights: { light: { intensity: number }; was: number; off: number }[] = [];
    const emissives = new Map<MeshStandardMaterial, number>();
    const hidden: Object3D[] = [];
    const seen = new WeakSet<Object3D>();
    registerBlackoutFittings = (root) => root.traverse((o) => {
      const l = o as unknown as { isLight?: boolean; intensity: number };
      if (l.isLight && !kept.has(o) && !seen.has(o)) lights.push({
        light: l, was: l.intensity, off: standby ? o.userData.standbyIntensity ?? 0 : 0,
      });
      const mesh = o as Mesh;
      if (!mesh.isMesh || kept.has(o)) {
        seen.add(o);
        return;
      }
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const std = m as MeshStandardMaterial;
        if (std.isMeshStandardMaterial && !emissives.has(std) && (std.emissiveMap || std.emissive.getHex() !== 0)) {
          emissives.set(std, std.emissiveIntensity);
        }
      }
      // LEDs and the like: additive, unlit, not tone mapped
      const basic = mesh.material as MeshBasicMaterial;
      if (!seen.has(o) && basic.isMeshBasicMaterial && basic.transparent && !basic.toneMapped && mesh.visible) {
        hidden.push(mesh);
      }
      seen.add(o);
    });
    registerBlackoutFittings(scene);
    darken = () => {
      for (const l of lights) l.light.intensity = l.off;
      for (const material of emissives.keys()) material.emissiveIntensity = standby ? material.userData.standbyIntensity ?? 0 : 0;
      for (const h of hidden) h.visible = false;
    };
    darken();
    const exposure = renderer.toneMappingExposure;
    const env = scene.environmentIntensity;
    renderer.toneMappingExposure = standby ? 0.72 : 0.35;
    scene.environmentIntensity = standby ? env * 0.045 : 0;
    if (!terminal) css.domElement.style.visibility = "hidden"; // the terminal under the glass goes dark (unless a UPS keeps it up)
    opts.sound?.loop("hum", false);
    relight();
    return () => {
      darken = null;
      registerBlackoutFittings = null;
      for (const l of lights) l.light.intensity = l.was;
      for (const [material, intensity] of emissives) material.emissiveIntensity = intensity;
      for (const h of hidden) h.visible = true;
      renderer.toneMappingExposure = exposure;
      scene.environmentIntensity = env;
      css.domElement.style.visibility = "";
      opts.sound?.loop("hum", true);
      if (timeK !== (time === "night" ? 1 : 0)) setTime(time);
      relight();
    };
  };
  const blackout = async (ms: number, keep: Object3D[] = [], o: { terminal?: boolean } = {}) => {
    if (darken) return;
    const restore = beginBlackout(keep, !!o.terminal, false);
    try {
      await animate(ms, () => {});
    } finally {
      restore();
    }
  };
  const restoreButton = button("hud-btn hud-go", "Switch power on", () => {
    const strip = props.get("powerstrip");
    if (strip) touch.activate(strip);
  });
  setMonitorFocus(false); // the HUD's first state, now that every control exists
  const setStripPower = (on: boolean) => {

    const isolator = room.deck.getObjectByName("isolation-handle");
    if (isolator) isolator.rotation.x = on ? -.28 : .52;
    const bulb = props.get("powerstrip")?.getObjectByName("standby-bulb");
    const pilot = bulb?.children.find((o) => (o as PointLight).isPointLight) as PointLight | undefined;
    if (!on) {
      if (darken) return;
      restoreStrip = beginBlackout(bulb ? [bulb] : [], false, true);
      if (pilot) pilot.intensity = 0.26;
      screenEl.inert = true;
      touch.leave();
      updateHint();
      restoreButton.focus({ preventScroll: true });
    } else {
      if (!restoreStrip) return;
      restoreStrip();
      restoreStrip = null;
      if (pilot) pilot.intensity = 0;
      screenEl.inert = false;
      updateHint();
    }
    request();
  };

  /** Uploads textures to WebGL in <= 6 ms slices so the fullscreen terminal stays responsive without burning 140 frames. */
  const uploadTextures = async (set: Set<Texture>, reportProgress = true) => {
    let uploaded = 0;
    let slice = performance.now();
    for (const t of set) {
      renderer.initTexture(t);
      uploaded++;
      if (reportProgress) bootWork("upload",uploaded / set.size);
      if (performance.now() - slice > 6) {
        await nextFrame();
        slice = performance.now();
      }
    }
  };

  // The rest of the desk streams in after the computer; everything prepares behind the fullscreen terminal.
  const props = new Map<string, Object3D>();
  resize();
  place(closeUp());
  let fittingsStarted = false;
  function tuneTextures(maps: Set<Texture>) {
    for (const t of maps) {
      if (t.anisotropy < maxAniso && (t.generateMipmaps || (t.mipmaps?.length ?? 0) > 1)) {
        t.anisotropy = maxAniso;
        t.needsUpdate = true;
      }
    }
  }
  // Only late arrivals need a dissolve. A turned head or a wider screen can bring
  // any fitting into view, so check the live camera when the pack actually mounts.
  function revealFittings(arrivals: Object3D) {
    if (host.hidden || outside?.active) return;
    camera.updateMatrixWorld();
    const view = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    arrivals.updateWorldMatrix(true, true);
    const fading = new Map<Material, Material>();
    const restore: (() => void)[] = [];
    function temporary(original: Material) {
      let mat = fading.get(original);
      if (!mat) {
        mat = original.clone();
        mat.transparent = true;
        mat.depthWrite = false;
        mat.opacity = 0;
        fading.set(original, mat);
      }
      return mat;
    }
    arrivals.traverseVisible(mesh => {
      if (!(mesh instanceof Mesh) || !mesh.layers.test(camera.layers) || !view.intersectsObject(mesh)) return;
      const original = mesh.material;
      const shadow = mesh.castShadow;
      mesh.castShadow = false;
      mesh.material = Array.isArray(original) ? original.map(temporary) : temporary(original);
      restore.push(() => { mesh.material = original; mesh.castShadow = shadow; });
    });
    if (!restore.length) return;
    let previous: number | undefined, elapsed = 0;
    dissolves.add(now => {
      // A slow upload may consume a whole frame. Advance only on frames the
      // renderer actually draws and keep one stall from skipping the dissolve.
      if (previous !== undefined) elapsed += Math.min(now - previous, 50);
      previous = now;
      const t = Math.min(1, elapsed / 420);
      if (t < 1 && !host.hidden && !outside?.active) {
        for (const [original, mat] of fading) mat.opacity = original.opacity * t;
        return true;
      }
      for (const finish of restore) finish();
      for (const mat of fading.values()) mat.dispose();
      relight();
      return false;
    });
    request();
  }

  const prepare = async (arrivals: Object3D) => {
    let count = 0;
    let slice = performance.now();
    for (const prop of arrivals.children) {
      mergeStaticLeaves(prop.name, prop);
      count++;
      if (performance.now() - slice > 8) {
        if (!fittingsStarted) bootWork("assembly",count / arrivals.children.length);
        await nextFrame();
        slice = performance.now();
      }
    }
    if (fittingsStarted) {
      settleMaterials(arrivals);
      const maps = textures(arrivals);
      tuneTextures(maps);
      // Link late arrivals off the main thread too. Otherwise the first glance at one stalls on it.
      await Promise.all([uploadTextures(maps, false), renderer.compileAsync(arrivals, camera, scene)]);
    }
  };
  void linerFinish.then(relight);
  const propsReady = loaded ? addProps(scene, roomLoader, bounds, room, lamp, props, prepare, relight, featuredDisks(), revealFittings) : Promise.resolve();
  let fittingsJob: Promise<void> | undefined;
  function loadFittings() {
    fittingsStarted = true;
    return fittingsJob ??= propsReady.then(load => load?.()).then(() => {
      poseChair(chairRig.out);
      setChairLazyShadow(chairRig.lazy);
      for (const prop of props.values()) deskBays.register(prop);
    }).catch(err => {
      fittingsJob = undefined;
      console.warn("Cabin fittings could not load", err);
    });
  }
  // `?edit`: the layout editor, for arranging the props (never loaded otherwise).
  if (editing && loaded && controls) {
    const editorControls = controls;
    void Promise.all([import("./editor"), loadFittings()]).then(([{ startEditor }]) =>
      startEditor({ scene, camera, canvas, controls: editorControls, props, request: relight, sitDown: () => api.sitDown(), wideDistance }),
    );
  }

  const ready = propsReady.then(async () => {
    bootWork("assembly",1);
    for (const [name, prop] of props) mergeStaticLeaves(name, prop);
    const headset = props.get("headphones"), tapeDeck = props.get("cassette");
    if (opts.sound && headset && tapeDeck) {
      const pose = headphoneConnection(headset, tapeDeck);
      let amount = opts.sound.muted() ? 0 : 1;
      let revision = 0;
      pose(amount);
      opts.sound.onChange(muted => {
        const id = ++revision, start = amount, end = muted ? 0 : 1;
        void animate(410, t => {
          if (id !== revision) return;
          amount = start + (end - start) * t * t * (3 - 2 * t);
          pose(amount);
        }).then(relight);
      });
    }
    deskApi = {
      scene,
      camera,
      props,
      request: () => { inspectCasters = true; request(); },
      relight,
      animate,
      lights: { lamp, glow, fill, lab: labLight },
      time: () => time,
      setTime: (next) => void fadeTime(next).then(relight),
      blackout,
      setStripPower,
      stripOff: () => !!restoreStrip,
      caption: (text) => {
        ambientCaption = text;
        showCaption();
      },
      holdCaption: (text, expected) => {
        if (text === null && expected !== undefined && heldCaption !== expected) return;
        heldCaption = text;
        showCaption();
      },
      lookingAt,
      pulses,
      sound: opts.sound
        ? { play: (cue, o) => opts.sound!.play(cue as Cue, o), music: (on) => opts.sound!.music(on), loop: (name, on) => opts.sound!.loop(name, on), muted: () => opts.sound!.muted() }
        : null,
      terminal: { run: opts.run, reboot: opts.reboot ?? (async () => {}) },
      sitDown: focusMonitor,
      snapshot,
      pvm: () => (props.get("crt")?.userData.pvm as PvmScreen | undefined) ?? null,
      activate: (object, o) => touch.activate(object, o),
      frame: frameOn,
      unframe,
      framed: () => framedNow,
      seated: () => seated,
      stepBack: () => api.stepBack(),
    };
    for (const f of features) {
      try {
        f.onDesk?.(deskApi);
      } catch (e) {
        console.warn(`feature ${f.name}: onDesk failed`, e);
      }
    }
    if (!lamp.intensity) {
      lamp.intensity = 14;
      relight();
    }
    if (baking) await linerFinish;
    // Let any cached TextureLoader callbacks (world-map.webp) attach their maps before final shader compile.
    await new Promise((r) => setTimeout(r, 0));
    // Anisotropic filtering on everything seen at a grazing angle (the mat, the desk, the map, labels):
    // the one cheap setting that separates a blurry render from a sharp one.
    props.get("camera")?.traverse(object => {
      if (!(object instanceof Mesh) || !(object.material instanceof MeshPhysicalMaterial) ||
          object.material.name !== "Camera_01_lens") return;
      const glass = object.material;
      const distant = glass.clone();
      distant.transmission = 0;
      distant.transparent = true;
      distant.opacity = .24;
      distant.depthWrite = false;
      distant.color.setHex(0x33414a);
      object.material = distant;
      warmLens = () => {
        const optic = new Mesh(object.geometry, glass);
        void renderer.compileAsync(optic, camera, scene).catch(() => {});
      };
      const center = new Vector3(), lensView = new Frustum(), projection = new Matrix4();
      object.geometry.computeBoundingSphere();
      const lens = object.geometry.boundingSphere!;
      updateLens = () => {
        center.copy(lens.center).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        const focalPixels = canvas.height * camera.projectionMatrix.elements[5] * .5;
        const diameter = 2 * lens.radius * object.matrixWorld.getMaxScaleOnAxis() * focalPixels / Math.max(.01, -center.z);
        lensView.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        // Transmission draws the entire opaque cabin again. Reserve refraction
        // for the actual close inspection; the seated optic uses its coated reflection.
        const close = center.lengthSq() < .40 * .40 && diameter > canvas.height * .14;
        object.material = close && center.z < 0 && object.layers.test(camera.layers) &&
          lensView.intersectsObject(object) ? glass : distant;
      };
    });
    deskBays.register(root, true);
    for (const prop of props.values()) deskBays.register(prop);
    tuneTextures(textures(scene));
    settleMaterials(scene);
    bootWork("shaders",0);
    await nextFrame();
    const gl = renderer.getContext();
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    const compiling = Promise.all([renderer.compileAsync(scene, camera), hands.prepare(renderer)]);
    let sample = 0;
    const shaderProgress = () => {
      const programs = renderer.info.programs ?? [];
      if (!parallel || !programs.length) return;
      const linked = programs.filter(p => gl.getProgramParameter(p.program as WebGLProgram, parallel.COMPLETION_STATUS_KHR)).length;
      bootWork("shaders", linked / programs.length);
      sample = requestAnimationFrame(shaderProgress);
    };
    shaderProgress();
    const linked = compiling.then(() => bootWork("shaders",1))
      .finally(() => cancelAnimationFrame(sample));
    bootWork("upload",0);
    const firstView = camera.clone();
    firstView.fov = deskFov();
    firstView.updateProjectionMatrix();
    const wide = widePose();
    firstView.position.copy(wide.position);
    firstView.lookAt(wide.target);
    firstView.updateMatrixWorld();
    const firstFrustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(firstView.projectionMatrix, firstView.matrixWorldInverse),
    );
    scene.updateMatrixWorld();
    // GPU linking and the sliced texture uploads are independent opening work.
    await Promise.all([linked, uploadTextures(textures(scene, firstFrustum))]);
    bootWork("light",0);
    await nextFrame();
    renderer.shadowMap.needsUpdate = true;
    if (bakedDusk && time === "dusk") {
      capturedKey = lightKey();
      stale.dusk = false;
    } else captureRoom(time, 1);
    while (blobUrls.length) URL.revokeObjectURL(blobUrls.pop()!);
    bootWork("light",1);
  });

  return api;
}
