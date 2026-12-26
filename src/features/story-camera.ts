// The cameras really take a picture. Click the 35mm camera or the Kiev: the shutter, the flash,
// and the view you're looking at is drawn once more to keep (DeskApi.snapshot). A polaroid of it
// prints out, slides onto the desk (or the shelf, by the Kiev) and develops from grey to full
// colour over a few seconds, while the same photo slides up as a postcard to save (postcard.ts).
// Three at most: the oldest goes. Click one to see its postcard again.
import {
  Box3,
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
import { easeInOut, easeOut, refreshChip, trackPointer, wobble } from "./story-kit";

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
type Print = { root: Group; exposure: number; card: Promise<string>; develop: { value: number }; material: MeshStandardMaterial; slot: number };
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

/**
 * Where prints come to rest, by camera, in the room: offsets from the camera on the desk (x, z),
 * the desk top's height, and which way the print lies. Picked from a top-down look at the desk so
 * they land on bare wood (between the camera, the Super 8 and the papers), not under anything.
 */
const SPOTS: Record<string, { x: number; z: number; y?: number; turn: number }[]> = {
  camera: [
    { x: 0.1, z: 0.064, turn: 0.25 },
    { x: -0.126, z: 0.118, turn: -0.35 },
    { x: 0.236, z: 0.238, turn: 0.5 },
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
  const world = new Vector3(at.x + spot.x, (spot.y ?? at.y) + 0.0004 + n * 0.0006, at.z + spot.z);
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
  root.userData.hotspot = { kind: "polaroid", label: "Polaroid", hint: "view postcard" };
  return { root, exposure, card, develop, material, slot: 0 };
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
      old.material.map?.dispose();
      old.material.dispose();
      void old.card.then(URL.revokeObjectURL, () => {});
    });
  }
  // The first free place by this camera.
  const taken = new Set(prints.filter((p) => p.root.parent === object).map((p) => p.slot));
  print.slot = [0, 1, 2].find((i) => !taken.has(i)) ?? 0;
  const rest = restOf(object, print.slot);
  const holderScale = object.getWorldScale(new Vector3()).x || 1;
  print.root.scale.setScalar(1 / holderScale);
  object.add(print.root);
  prints.push(print);
  // Out of the camera's side, a breath of motor, then down onto the desk with a little skid.
  // the slot: the middle of the camera's body (the model, not the prints), in the holder's space
  const body = object.children.find((c) => c.name !== "polaroid" && (c as Mesh).geometry === undefined) ?? object;
  body.updateMatrixWorld(true);
  const inside = object.worldToLocal(new Box3().setFromObject(body).getCenter(new Vector3()));
  const out = inside.clone().add(new Vector3(0.05 / holderScale, 0.012 / holderScale, 0.03 / holderScale));
  const end = rest.position.clone();
  print.root.position.copy(inside);
  print.root.rotation.set(0, rest.turn - 0.6, 0);
  print.root.scale.setScalar(0.2 / holderScale);
  sfx("polaroidOut", object);
  await animate(560, (t) => {
    const e = easeOut(t);
    print.root.position.lerpVectors(inside, out, e);
    print.root.scale.setScalar(((0.2 + 0.8 * e) / holderScale));
    print.root.rotation.z = 0.25 * (1 - e);
  });
  void view(print); // it comes up to you as the print drops to the desk
  // from a shelf it drops, fluttering side to side like paper does
  const drop = Math.max(0, (out.y - end.y) * holderScale);
  const flutter = Math.min(1, drop / 0.3);
  await animate(620 + 900 * flutter, (t) => {
    const e = flutter ? t * t * (3 - 2 * t) : easeInOut(t);
    print.root.position.lerpVectors(out, end, e);
    print.root.position.y += (0.035 / holderScale) * Math.sin(t * Math.PI) * (1 - t * 0.4);
    print.root.position.x += (0.05 / holderScale) * flutter * Math.sin(t * Math.PI * 3) * (1 - t);
    print.root.rotation.y = rest.turn - 0.6 + 0.6 * e + 0.05 * wobble(t, 1.2, 3);
    print.root.rotation.z = (0.08 + 0.5 * flutter) * Math.sin(t * Math.PI * (1 + 2 * flutter)) * (1 - t);
    print.root.rotation.x = (0.06 + 0.25 * flutter) * Math.sin(t * Math.PI * 2) * (1 - t);
  });
  print.root.position.copy(end);
  print.root.rotation.set(0, rest.turn, 0);
  sfx("cardFlick", object, 0.35);
  d.relight();
  void develop(print, animate);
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

/** Holds the print's postcard up to look at (postcard.ts). */
async function view(print: Print) {
  try {
    showPostcard(await print.card, print.exposure);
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
      await once(object, () => shoot(object, sfx, animate, leave));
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
