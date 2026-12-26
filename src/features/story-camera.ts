// The cameras really take a picture. Click the 35 mm, Super 8 or Kiev: the shutter, the flash,
// and the view you're looking at is drawn once more to keep (DeskApi.snapshot). A polaroid of it
// prints out, lands on the desk and develops from grey to full colour over a few seconds,
// while the same photo lifts into view as a postcard to save (postcard.ts).
// Three at most: the oldest goes. Click one to see its postcard again.
import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  Vector3,
  type Object3D,
} from "three";
import type { DeskApi, Feature } from "./types";
import { developFilm, loadFaces, postcardOpen, printPostcard, showPostcard } from "./postcard";
import { easeOut, refreshChip, trackPointer } from "./story-kit";

export { postcardOpen as photoOpen };

// A polaroid, scaled to the desk: white card, the picture near its top, the wide strip below.
const CARD_W = 0.078;
const CARD_H = 0.064;
const PIC_W = 0.069;
const PIC_H = 0.044;
const PIC_TOP = 0.0045;
/** Pixels of the picture (the picture's own aspect). */
const SHOT_W = 552;
const SHOT_H = Math.round((SHOT_W * PIC_H) / PIC_W);
const KEEP = 3;
const DEVELOP_MS = 4200;

/** Which frame of the roll it is, and its postcard's address once that's printed. */
type Print = {
  root: Group;
  paper: Mesh;
  pic: Mesh<PlaneGeometry, MeshStandardMaterial>;
  exposure: number;
  card: Promise<string>;
  develop: { value: number };
  slot: number;
};
const prints: Print[] = [];
let exposures = 0;
let desk: DeskApi | null = null;
let flash: PointLight | null = null;

const cardStock = new MeshStandardMaterial({ color: "#f2eee4", roughness: 0.88 });
const cardGeo = new BoxGeometry(CARD_W, 0.0007, CARD_H);
const picGeo = new PlaneGeometry(PIC_W, PIC_H).rotateX(-Math.PI / 2);

/** A picture's material: the photo, with a uniform that runs from milky grey (0) to full colour (1). */
function developing(map: CanvasTexture) {
  const develop = { value: 0 };
  const m = new MeshStandardMaterial({ map, roughness: 0.42 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uDevelop = develop;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uDevelop;").replace(
      "#include <map_fragment>",
      /* glsl */ `#include <map_fragment>
      {
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 milk = vec3(0.34, 0.35, 0.33);
        float shape = smoothstep(0.0, 0.55, uDevelop);
        float colour = smoothstep(0.3, 1.0, uDevelop);
        vec3 mono = mix(milk, vec3(lum) * vec3(1.02, 1.0, 0.94), shape);
        diffuseColor.rgb = mix(mono, diffuseColor.rgb, colour);
      }`,
    );
  };
  m.customProgramCacheKey = () => "story-polaroid";
  return { material: m, develop };
}

/** The print's own small picture, out of the middle of the photo. */
function thumbnail(photo: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = SHOT_W;
  out.height = SHOT_H;
  const k = Math.max(SHOT_W / photo.width, SHOT_H / photo.height);
  const w = photo.width * k, h = photo.height * k;
  const g = out.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(photo, (SHOT_W - w) / 2, (SHOT_H - h) / 2, w, h);
  return out;
}

// The lip in metres along each camera's feed axis, measured on the actual
// meshes. The 35 mm strap ends at 79 mm. The Super 8 is on its side, so
// feed from the back panel alongside the eyecup, clear of its raised rim.
const LIPS: Record<string, { x: number; y: number; z: number; yaw: number; roll?: number }> = {
  camera: { x: .081, y: .031, z: -.052, yaw: 0, roll: .9 },
  super8: { x: .085, y: .025, z: -.068, yaw: -.496 },
  kiev: { x: -.067, y: .04, z: 0, yaw: 0 },
};

// Landing spots in desk axes, offset from each holder. The two cameras
// use separate stretches of wood so the cards never sweep back over them.
const SPOTS: Record<string, { x: number; z: number; y?: number; turn: number }[]> = {
  camera: [
    { x: .123, z: .078, turn: -.22 },
    { x: .17, z: .148, turn: -.15 },
    { x: .239, z: .164, turn: .07 },
  ],
  super8: [
    { x: .191, z: .029, turn: -.21 },
    { x: .19, z: .10, turn: .04 },
    { x: .225, z: -.03, turn: .17 },
  ],
  // the Kiev is on the shelf, with no room beside it: its prints drop to the bare desk under the shelf
  kiev: [
    { x: -0.11, z: 0.046, y: 0, turn: 0.3 },
    { x: -0.19, z: 0.076, y: 0, turn: -0.25 },
    { x: -0.03, z: 0.026, y: 0, turn: 0.75 },
  ],
};

/** A resting place in the camera holder's own space (position, and turn about its up). */
function restOf(camera: Object3D, n: number): { position: Vector3; turn: number } {
  const spot = (SPOTS[camera.name] ?? SPOTS.camera)[n % 3];
  camera.updateMatrixWorld(true);
  const at = camera.getWorldPosition(new Vector3());
  const world = new Vector3(at.x + spot.x, (spot.y ?? at.y) + .00085 + n * .0009, at.z + spot.z);
  return { position: camera.worldToLocal(world), turn: spot.turn - camera.rotation.y };
}

function printOf(photo: HTMLCanvasElement): Print {
  const exposure = ++exposures;
  const card = loadFaces().then(() => printPostcard(photo, exposure)).then((png) => URL.createObjectURL(png));
  card.catch(() => {}); // reported when it's asked for
  const tex = new CanvasTexture(thumbnail(photo));
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  const { material, develop } = developing(tex);
  const root = new Group();
  root.name = "polaroid";
  const paper = new Mesh(cardGeo, cardStock);
  paper.position.y = 0.00035;
  const pic = new Mesh(picGeo, material);
  pic.position.set(0, 0.0008, -CARD_H / 2 + PIC_TOP + PIC_H / 2);
  root.add(paper, pic);
  root.traverse((o) => {
    (o as Mesh).castShadow = true;
    (o as Mesh).receiveShadow = true;
  });
  return { root, paper, pic, exposure, card, develop, slot: 0 };
}

/** Reveal only the stock outside the rollers. Crop the photo at the same
 * moving edge so it travels with the paper, at its real size throughout. */
function feed(print: Print, length: number, sign: number) {
  const { paper, pic } = print;
  const border = (CARD_W - PIC_W) / 2;
  const exposed = Math.max(0, Math.min(PIC_W, length - border));
  paper.scale.x = length / CARD_W;
  pic.visible = exposed > 0;
  pic.scale.x = exposed / PIC_W;
  pic.position.x = sign * ((length - exposed) / 2 - border);
  const map = pic.material.map!;
  map.repeat.x = pic.scale.x;
  map.offset.x = sign > 0 ? 1 - pic.scale.x : 0;
}

async function eject(print: Print, camera: Object3D, animate: DeskApi["animate"]) {
  const { root } = print;
  const { x, y, z, yaw, roll = 0 } = LIPS[camera.name] ?? LIPS.camera;
  const sign = Math.sign(x);
  const scale = root.scale.x;
  const lip = new Vector3(x, y, z).multiplyScalar(scale).applyAxisAngle(new Vector3(0, 1, 0), yaw);
  const out = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(sign * scale);
  const rest = restOf(camera, print.slot);
  // The 35 mm body is tall and narrow, so the paper comes out on the
  // diagonal and rolls flat only once the trailing edge clears the strap.
  root.rotation.set(roll, yaw, 0, "YXZ");
  root.visible = false;
  const feedMs = 480;
  await animate(feedMs, (t) => {
    const length = CARD_W * t * t * (2 - t);
    root.visible = length > 0;
    root.position.copy(lip).addScaledVector(out, length / 2);
    feed(print, length, sign);
  });

  // Carry the roller velocity past the housing before the card can turn.
  // Only the shelf camera has enough height for the paper to flutter.
  const start = root.position.clone();
  const shelf = camera.name === "kiev";
  const duration = shelf ? 1480 : 420;
  await animate(duration, (t) => {
    const e = t * t * (3 - 2 * t);
    const glide = CARD_W * duration / feedMs * t * (1 - t) ** 2;
    root.position.lerpVectors(start, rest.position, e).addScaledVector(out, glide);
    // Keep the low corner off the wood while the paper levels out.
    root.position.y += roll * .018 * scale * t * (1 - t) ** 2;
    const flutter = shelf ? Math.sin(t * Math.PI * 3) * (1 - t) : 0;
    root.position.x += .035 * scale * flutter;
    root.rotation.set(roll * (1 - e) + .19 * flutter, yaw + (rest.turn - yaw) * e,
      -.09 * sign * Math.sin(t * Math.PI) * (1 - t) + .42 * flutter);
  });
  root.rotation.set(0, rest.turn, 0);
  root.userData.hotspot = { kind: "polaroid", label: "Polaroid", hint: "view postcard" };
}

async function shoot(object: Object3D, sfx: (cue: string, at?: Object3D, volume?: number) => void, animate: DeskApi["animate"], leave: () => void) {
  const d = desk;
  if (!d) return;
  leave(); // no rim light in the picture
  sfx("shutter", object);
  // the picture is the moment the shutter opens, before the flash lights the room
  const photo = developFilm(d.snapshot(1600));
  object.updateMatrixWorld();
  if (flash) {
    flash.position.copy(object.getWorldPosition(new Vector3())).add(new Vector3(0, 0.08, 0.06));
    void animate(320, (t) => (flash!.intensity = 6 * (1 - t) ** 2)).then(() => (flash!.intensity = 0));
  }
  const print = printOf(photo);
  // The oldest goes: it slides off and is gone.
  if (prints.length >= KEEP) {
    const old = prints.shift()!;
    const from = old.root.position.clone();
    const s0 = old.root.scale.x;
    void animate(380, (t) => {
      old.root.position.y = from.y + 0.01 * Math.sin(t * Math.PI);
      old.root.scale.setScalar(s0 * (1 - easeOut(t)));
    }).then(() => {
      old.root.removeFromParent();
      old.pic.material.map?.dispose();
      old.pic.material.dispose();
      void old.card.then(URL.revokeObjectURL, () => {});
    });
  }
  // The first free place by this camera.
  const taken = new Set(prints.filter((p) => p.root.parent === object).map((p) => p.slot));
  print.slot = [0, 1, 2].find((i) => !taken.has(i)) ?? 0;
  const holderScale = object.getWorldScale(new Vector3()).x || 1;
  print.root.scale.setScalar(1 / holderScale);
  object.add(print.root);
  prints.push(print);
  sfx("polaroidOut", object);
  await eject(print, object, animate);
  sfx("cardFlick", object, 0.35);
  d.relight();
  void develop(print, animate);
  void view(print);
}

/** From milky grey, the shapes come up, then the colour. */
async function develop(print: Print, animate: DeskApi["animate"]) {
  const t0 = performance.now();
  await animate(DEVELOP_MS, () => {
    const t = Math.min(1, (performance.now() - t0) / DEVELOP_MS);
    print.develop.value = 1 - (1 - t) ** 1.6;
  });
  print.develop.value = 1;
  desk?.request();
}

/** Project the actual paper, including its turn and foreshortening, just
 * before the viewer takes over. The desk can be viewed from any angle. */
async function view(print: Print) {
  const d = desk;
  if (!d) return;
  const { root } = print;
  const project = (x: number, z: number) => {
    const p = root.localToWorld(new Vector3(x, .0008, z)).project(d.camera);
    return { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
  };
  try {
    await showPostcard(await print.card, print.exposure, () => ({
      center: project(0, 0),
      left: project(-CARD_W / 2, 0), right: project(CARD_W / 2, 0),
      top: project(0, -CARD_H / 2), bottom: project(0, CARD_H / 2),
    }), (lifted) => {
      root.visible = !lifted;
      d.relight();
    });
  } catch (err) {
    console.warn("Postcard unavailable", err);
  }
}

const cameras: Feature = {
  name: "story-camera",
  hotspots: {
    camera: { kind: "photo", tooltip: false, label: "35mm camera", hint: "take photo" },
    kiev: { kind: "photo", tooltip: false, label: "Kiev rangefinder", hint: "take photo" },
  },
  label(object, spot) {
    if (spot.kind === "polaroid") {
      const p = prints.find((x) => x.root === object);
      if (!p) return null;
      return ["Polaroid", p.develop.value < 0.98 ? "developing · view" : "view postcard"];
    }
    if (spot.kind === "photo") {
      const n = prints.length;
      return [spot.label, n ? `take photo · ${n} on desk` : "take photo"];
    }
    return null;
  },
  onDesk(d) {
    desk = d;
    // the camera flash desk.ts made at load (a cold PointLight at 0)
    d.scene.traverse((o) => {
      const l = o as PointLight;
      if (!flash && l.isPointLight && l.distance === 1.2 && l.color.getHexString() === "f4f6ff") flash = l;
    });
    trackPointer();
  },
  actions: {
    async photo({ object, sfx, once, animate, leave }) {
      // The imported 35 mm body shares its holder's name. A ray can hit
      // either, but the exit and landing marks are in the holder's space.
      const holder = desk?.props.get(object.name) ?? object;
      await once(holder, () => shoot(holder, sfx, animate, leave));
      refreshChip();
    },
    polaroid({ object, sfx, leave }) {
      const p = prints.find((x) => x.root === object);
      if (!p) return;
      leave();
      sfx("cardFlick", object, 0.4);
      void view(p);
    },
  },
};

export default cameras;
