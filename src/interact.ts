// Everything on the desk you can touch. Hovering shows a label and a soft rim of light; clicking
// does what the thing would do: the lamp switches, the globe spins, the camera flashes, a floppy
// goes into the Disk II and opens its project, the phone gets you in touch, the tape plays.
// Props carry their hotspot in userData.hotspot (props.ts) or get one here by name. Everything you
// can do here can also be done from the terminal; the desk is a shortcut, never the only door.
import { BAY_Y, type Volume } from "./mixtapes";
import { createMixPlayer } from "./mix-player";
import { firstSurface } from "./picking";
import { handsetLift } from "./props";
import type { Liquid } from "./mug";
import { bus } from "./bus";
import { featureActions, featureHotspots, features } from "./features";
import type { ActionCtx, DeskApi } from "./features/types";
import type { povHands } from "./features/pov-hands";
import type { CabinHotspot } from "./cabin-interactions";
import {
  AdditiveBlending,
  Group,
  Box3,
  BufferGeometry,
  Color,
  Matrix4,
  Mesh,
  Quaternion,
  Raycaster,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Camera,
  type Intersection,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  type PointLight,
  type Scene,
  type SpotLight,
} from "three";

export type Hotspot = {
  kind: string;
  label: string;
  hint?: string;
  /** Leads somewhere (a project, contact): a stronger cue than the toys. */
  nav?: boolean;
  /** Whether hovering shows the floating instrument tooltip (defaults by kind/nav). */
  tooltip?: boolean;
  command?: string;
};

/** Kinds that do more than a simple animation + sound + flavor caption. */
const TOOLTIP_KINDS = new Set([
  "computer", "disk", "paper", "phone", "answering", "crt", "rack",
  "radioLog", "routeChart", "cabinPlate", "exterior",
  "headphones", "walkman", "mixtape", "lamp", "time", "powerstrip",
  "games-arcade", "ups", "polaroid",
]);

function showsTooltip(spot: Hotspot): boolean {
  if (spot.tooltip !== undefined) return spot.tooltip;
  return Boolean(spot.nav) || TOOLTIP_KINDS.has(spot.kind);
}

/** The props that don't bring their own hotspot. Labels in my words; the hint says what a click does. */
const BY_NAME: Record<string, Hotspot> = {
  lamp: { kind: "lamp", label: "Desk lamp" },
  phone: { kind: "phone", label: "The phone", hint: "get in touch", nav: true },
  globe: { kind: "spin", label: "the globe", hint: "give it a spin" },
  super8: { kind: "photo", label: "Super 8", hint: "take photo" },
  camera: { kind: "flash", label: "35mm camera", hint: "photography" },
  clapper: { kind: "hop", label: "the slate", hint: "directing" },
  notebook: { kind: "wiggle", label: "graph-paper notebook", hint: "computer science" },
  racquet: { kind: "wiggle", label: "a wooden racquet", hint: "tennis at Taylor" },
  ball: { kind: "bounce", label: "tennis ball" },
  pennant: { kind: "swing", label: "Taylor tennis" },
  frame: { kind: "swing", label: "Réunion's peaks", hint: "where I was born" },
  diploma: { kind: "swing", label: "the baccalauréat" },
  mortarboard: { kind: "hop", label: "grad cap", hint: "Taylor University" },
  answering: { kind: "answering", label: "Answering machine", hint: "leave a message", nav: true },
  headphones: { kind: "headphones", label: "Headphones" },
  breadboard: { kind: "wiggle", label: "breadboard", hint: "something half wired" },
  multimeter: { kind: "wiggle", label: "multimeter" },
  joystick: { kind: "wiggle", label: "joystick" },
  rugby: { kind: "bounce", label: "rugby ball" },
  skateboard: { kind: "wiggle", label: "a skateboard I built", hint: "I built them for friends" },
  bitcoin: { kind: "flip", label: "my first bitcoin", hint: "flip it" },
  biplane: { kind: "wiggle", label: "toy plane" },
  suitcase: { kind: "hop", label: "the suitcase", hint: "always moving" },
  pixelart: { kind: "rattle", label: "pixel portrait", hint: "collecting digital art" },
  mug: { kind: "mug", label: "the mug", hint: "still warm" },
  cube: { kind: "twist", label: "Rubik's cube", hint: "give it a turn" },
  duck: { kind: "hop", label: "rubber duck", hint: "for debugging" },
  spectacles: { kind: "wiggle", label: "reading glasses" },
  pens: { kind: "wiggle", label: "pen cup" },
  clock: { kind: "swing", label: "the clock", hint: "it's late" },
  worldmap: { kind: "swing", label: "the world map", hint: "the one from my room" },
  corkboard: { kind: "swing", label: "the pinboard", hint: "workbench notes" },
  books: { kind: "wiggle", label: "books" },
  computer: { kind: "computer", label: "Apple II", nav: true },
  rack: { kind: "rack", label: "Home lab", hint: "ask Relay 23", nav: true },
  "shortwave-receiver": { kind: "receiver", label: "7.18 MHz", hint: "ask Relay 23", nav: true },
  crt: { kind: "crt", label: "Sony PVM", hint: "run neofetch", nav: true, command: "neofetch" },
  c64: { kind: "wiggle", label: "Commodore 64", hint: "1982 · 64 kilobytes" },
  switch: { kind: "wiggle", label: "8-port switch", hint: "link lights on" },
  nas: { kind: "wiggle", label: "the NAS", hint: "backups" },
  server: { kind: "server", label: "Build server", hint: "ask Relay 23", nav: true },
  thinkpad: { kind: "wiggle", label: "ThinkPad", hint: "docked on the build server" },
  macbook: { kind: "wiggle", label: "MacBook", hint: "the second build machine" },
  pegboard: { kind: "rattle", label: "the pegboard" },
  pliers: { kind: "swing", label: "pliers" },
  screwdrivers: { kind: "swing", label: "screwdrivers" },
  cutters: { kind: "swing", label: "wire cutters" },
  ivy: { kind: "wiggle", label: "ivy" },
  monstera: { kind: "wiggle", label: "monstera" },
  kiev: { kind: "flash", label: "Kiev rangefinder", hint: "photography" },
  plant: { kind: "wiggle", label: "the plant" },
  chair: { kind: "wiggle", label: "my chair" },
};

const MATERIAL_CUES: Record<string, string> = {
  thinkpad: "caseTap", macbook: "rackTap", switch: "rackTap", drives: "toolClink",
  c64: "key", pegboard: "woodKnock", spool: "spoolRoll", drawers: "partsRattle",
  patchleads: "cableBrush", cableloop: "cableBrush", tape: "caseTap",
  pliers: "toolClink", screwdrivers: "toolClink", cutters: "toolClink", rule: "toolClink",
  pens: "partsRattle", biplane: "woodKnock", skateboard: "woodKnock", chair: "woodKnock",
  corkboard: "woodKnock", frame: "frameKnock", pixelart: "frameKnock", diploma: "frameKnock",
  clock: "glassTick", suitcase: "lidClose",
  pennant: "fabric", mortarboard: "fabric", rugby: "ballBounce",
  ivy: "foliage", monstera: "foliage", plant: "foliage",
  notebook: "paper", books: "paper", worldmap: "cardFlick",
};

// These actions require the room's mains or would navigate to the unpowered Apple II.
const POWERED = new Set(["computer", "lamp", "time", "server", "ups", "nas", "picluster", "soldering",
  "games-arcade", "breadboard", "slate"]);

/** The defaults, with every feature's labels over them (src/features). */
const HOTSPOTS: Record<string, Hotspot> = { ...BY_NAME, ...featureHotspots };

/** Where each postcard's place sits in my story; the rest just say "home, once". */
export const PLACES: Record<string, string> = { "LA RÉUNION": "where I was born", INDIANA: "college", DALLAS: "home now" };

/** The Disk II: the middle of its slot, the way out of it, a disk's pose inside it, and its IN USE light. */
export type Drive = { slot: Vector3; out: Vector3; quaternion: Quaternion; led: Mesh };

export type Target = { object: Object3D; spot: Hotspot; hit: Intersection };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** A damped wobble: starts at 0, rings `freq` times a second-ish, dies away. */
const wobble = (t: number, freq: number, decay: number) => Math.sin(t * Math.PI * 2 * freq) * Math.exp(-decay * t);
/** A toss: up fast, down under gravity, with one small bounce at the end (0 → 1 → 0, then a blip). */
const toss = (t: number) => (t < 0.8 ? Math.sin((t / 0.8) * Math.PI) ** 0.9 : 0.14 * Math.sin(((t - 0.8) / 0.2) * Math.PI));
/** Where a spring settles after a kick: overshoots once, then rests. */
const settle = (t: number) => 1 - Math.exp(-6 * t) * Math.cos(t * Math.PI * 2 * 1.4);

export function propHover(host: HTMLElement, camera: PerspectiveCamera) {
  const chip = document.createElement("div");
  chip.className = "prop-label";
  chip.hidden = true;
  const chipName = document.createElement("b");
  const chipHint = document.createElement("span");
  chip.append(chipName, chipHint);
  host.append(chip);
  /** What the tag points at: sampled surface vertices of the hovered prop, or the pointer. */
  let anchor: Object3D | null = null;
  type SilhouettePart = { mesh: Mesh; pts: Float32Array };
  let anchorParts: SilhouettePart[] = [];
  const anchorAt = { x: 0, y: 0 };
  let chipW = 0;
  let chipH = 0;
  let lastStyleKey = "";
  const vpMatrix = new Matrix4();
  const mvpMatrix = new Matrix4();
  let projX = new Float32Array(512);
  let projY = new Float32Array(512);

  /** Samples tight local-space surface vertices once per hover-enter for fast 2D silhouette bounds. */
  function sampleSilhouette(root: Object3D): SilhouettePart[] {
    const solidBody: Mesh[] = [];
    const solidTube: Mesh[] = [];
    const fallback: Mesh[] = [];
    root.traverseVisible((o) => {
      const m = o as Mesh;
      if (!m.isMesh || m.material === rim || m.userData.pickBlocker) return;
      for (let p: Object3D | null = m.parent; p && p !== root; p = p.parent) {
        if (p.userData.pickBlocker) return;
      }
      const geo = m.geometry as BufferGeometry | undefined;
      if (!geo?.getAttribute("position")) return;
      if (m.raycast !== Mesh.prototype.raycast) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const transparent = mats.every((mat) => (mat as MeshStandardMaterial).transparent && !m.userData.solidRim);
      if (!transparent) {
        if (geo.type === "TubeGeometry") solidTube.push(m);
        else solidBody.push(m);
      } else {
        fallback.push(m);
      }
    });
    const meshes = solidBody.length ? solidBody : solidTube.length ? solidTube : fallback;
    if (!meshes.length) return [];
    let totalVerts = 0;
    for (const m of meshes) {
      const geo = m.geometry as BufferGeometry;
      totalVerts += geo.index ? geo.index.count : geo.getAttribute("position").count;
    }
    const step = Math.max(1, Math.floor(totalVerts / 240));
    const parts: SilhouettePart[] = [];
    for (const mesh of meshes) {
      const geo = mesh.geometry as BufferGeometry;
      const pos = geo.getAttribute("position");
      const idx = geo.index;
      const refCount = idx ? idx.count : pos.count;
      const at = (k: number) => (idx ? idx.getX(k) : k);
      const out: number[] = [];
      if (refCount <= 72) {
        const seen = new Set<number>();
        for (let k = 0; k < refCount; k++) {
          const i = at(k);
          if (seen.has(i)) continue;
          seen.add(i);
          out.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        }
        // Subdivide edges on low-poly flat shapes (papers, notes, floppies, boxes) so top/side edges are dense.
        const triCount = Math.min(24, Math.floor(refCount / 3));
        for (let t = 0; t < triCount; t++) {
          const i0 = at(t * 3), i1 = at(t * 3 + 1), i2 = at(t * 3 + 2);
          const pairs = [[i0, i1], [i1, i2], [i2, i0]] as const;
          for (const [a, b] of pairs) {
            const ax = pos.getX(a), ay = pos.getY(a), az = pos.getZ(a);
            const bx = pos.getX(b), by = pos.getY(b), bz = pos.getZ(b);
            for (const f of [0.25, 0.5, 0.75]) {
              out.push(ax + (bx - ax) * f, ay + (by - ay) * f, az + (bz - az) * f);
            }
          }
        }
      } else if (refCount > 0) {
        // Always include the 6 surface extremes plus evenly strided indexed vertices (never unreferenced bay vertices).
        let minXi = at(0), maxXi = minXi, minYi = minXi, maxYi = minXi, minZi = minXi, maxZi = minXi;
        for (let k = 1; k < refCount; k++) {
          const i = at(k);
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          if (x < pos.getX(minXi)) minXi = i;
          if (x > pos.getX(maxXi)) maxXi = i;
          if (y < pos.getY(minYi)) minYi = i;
          if (y > pos.getY(maxYi)) maxYi = i;
          if (z < pos.getZ(minZi)) minZi = i;
          if (z > pos.getZ(maxZi)) maxZi = i;
        }
        const picked = new Set([minXi, maxXi, minYi, maxYi, minZi, maxZi]);
        for (let k = 0; k < refCount; k += step) picked.add(at(k));
        for (const i of picked) out.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      }
      if (out.length) parts.push({ mesh, pts: new Float32Array(out) });
    }
    return parts;
  }

  /** Puts the tag outside its anchor's tight 2D silhouette, diamond touching the object edge. */
  function placeChip() {
    if (chip.hidden) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const edge = 12;
    const topEdge = 50; // clear of the sound switch and the info button
    const lowEdge = vh - 62; // clear of the bottom HUD rail
    const baseStem = 12;
    const maxStem = 36;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

    let n = 0;
    let sMinX = Infinity, sMaxX = -Infinity, sMinY = Infinity, sMaxY = -Infinity;
    if (anchor && anchorParts.length) {
      camera.updateMatrixWorld();
      vpMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      for (const part of anchorParts) {
        mvpMatrix.multiplyMatrices(vpMatrix, part.mesh.matrixWorld);
        const m = mvpMatrix.elements;
        const pts = part.pts;
        const needed = n + pts.length / 3;
        if (needed > projX.length) {
          const cap = Math.max(needed, projX.length * 2);
          const nx = new Float32Array(cap);
          const ny = new Float32Array(cap);
          nx.set(projX.subarray(0, n));
          ny.set(projY.subarray(0, n));
          projX = nx;
          projY = ny;
        }
        for (let i = 0; i < pts.length; i += 3) {
          const x = pts[i], y = pts[i + 1], z = pts[i + 2];
          const w = m[3] * x + m[7] * y + m[11] * z + m[15];
          if (w <= 0.01) continue;
          const cz = m[2] * x + m[6] * y + m[10] * z + m[14];
          if (cz < -w || cz > w) continue;
          const sx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) * 0.5 * vw;
          const sy = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5 * vh;
          projX[n] = sx;
          projY[n] = sy;
          n++;
          if (sx >= -vw * 0.2 && sx <= vw * 1.2 && sy >= -vh * 0.2 && sy <= vh * 1.2) {
            if (sx < sMinX) sMinX = sx;
            if (sx > sMaxX) sMaxX = sx;
            if (sy < sMinY) sMinY = sy;
            if (sy > sMaxY) sMaxY = sy;
          }
        }
      }
    }

    let mode: "above" | "below" | "side-left" | "side-right" | "adrift" = "above";
    let chipX = 0;
    let chipY = 0;
    let tail = chipW * 0.5;
    let stem = baseStem;

    if (n > 0 && Number.isFinite(sMinX)) {
      const visMinX = Math.max(edge, sMinX);
      const visMaxX = Math.min(vw - edge, sMaxX);
      const visMinY = Math.max(topEdge, sMinY);
      const visMaxY = Math.min(lowEdge, sMaxY);
      const visW = Math.max(0, visMaxX - visMinX);
      const visH = Math.max(0, visMaxY - visMinY);

      const bandEdge = (target: number, band: number, axis: "x" | "y", pickMin: boolean) => {
        let best = pickMin ? Infinity : -Infinity;
        for (let i = 0; i < n; i++) {
          const coord = axis === "x" ? projX[i] : projY[i];
          if (Math.abs(coord - target) > band) continue;
          const val = axis === "x" ? projY[i] : projX[i];
          if (pickMin ? val < best : val > best) best = val;
        }
        return best;
      };
      const spanClear = (lo: number, hi: number, axis: "x" | "y", pickMin: boolean) => {
        let best = pickMin ? Infinity : -Infinity;
        for (let i = 0; i < n; i++) {
          const coord = axis === "x" ? projX[i] : projY[i];
          if (coord < lo || coord > hi) continue;
          const val = axis === "x" ? projY[i] : projX[i];
          if (pickMin ? val < best : val > best) best = val;
        }
        return best;
      };

      const axBase = visW > 260 ? clamp(anchorAt.x, visMinX + 24, visMaxX - 24) : (visMinX + visMaxX) * 0.5;
      const xBand = Math.max(12, Math.min(28, visW * 0.16));

      // 1. Try ABOVE: chip sits completely clear of the object's top contour; diamond touches top edge at ax.
      let placed = false;
      {
        let ax = axBase;
        let touchY = bandEdge(ax, xBand, "x", true);
        if (!Number.isFinite(touchY)) touchY = sMinY;
        let x = clamp(ax - chipW / 2, edge, Math.max(edge, vw - chipW - edge));
        let clearY = Math.min(touchY, spanClear(x - 3, x + chipW + 3, "x", true));
        // If a slanted/arched object peaks higher elsewhere under the chip, pull ax toward that peak so the stem stays short.
        if (touchY - clearY > 18) {
          let peakX = ax;
          let peakY = Infinity;
          for (let i = 0; i < n; i++) {
            if (projX[i] >= x - 3 && projX[i] <= x + chipW + 3 && projY[i] < peakY) {
              peakY = projY[i];
              peakX = projX[i];
            }
          }
          if (Number.isFinite(peakY)) {
            ax = clamp(peakX, visMinX + 8, visMaxX - 8);
            touchY = bandEdge(ax, xBand, "x", true);
            if (!Number.isFinite(touchY)) touchY = peakY;
            x = clamp(ax - chipW / 2, edge, Math.max(edge, vw - chipW - edge));
            clearY = Math.min(touchY, spanClear(x - 3, x + chipW + 3, "x", true));
          }
        }
        const y = Math.min(clearY - baseStem - chipH, lowEdge - chipH);
        const t = ax - x;
        const s = touchY - (y + chipH);
        if (y >= topEdge && y + chipH <= lowEdge && touchY >= topEdge && touchY <= vh - 4 && t >= 8 && t <= chipW - 8 && s >= 6 && s <= maxStem) {
          mode = "above";
          chipX = x;
          chipY = y;
          tail = t;
          stem = Math.max(8, s);
          placed = true;
        }
      }

      // 2. Try BELOW: chip sits completely clear below the object's bottom contour; diamond touches bottom edge.
      if (!placed) {
        const ax = axBase;
        let touchY = bandEdge(ax, xBand, "x", false);
        if (!Number.isFinite(touchY)) touchY = sMaxY;
        const x = clamp(ax - chipW / 2, edge, Math.max(edge, vw - chipW - edge));
        const clearY = Math.max(touchY, spanClear(x - 3, x + chipW + 3, "x", false));
        const y = Math.max(clearY + baseStem, topEdge);
        const t = ax - x;
        const s = y - touchY;
        if (y >= topEdge && y + chipH <= lowEdge && touchY >= 4 && touchY <= lowEdge && t >= 8 && t <= chipW - 8 && s >= 6 && s <= maxStem) {
          mode = "below";
          chipX = x;
          chipY = y;
          tail = t;
          stem = Math.max(8, s);
          placed = true;
        }
      }

      // 3. Try SIDE-LEFT / SIDE-RIGHT (tall props like the Home Lab rack, Apple II, porthole, boarding wheel).
      if (!placed) {
        const ay = visH > 240 ? clamp(anchorAt.y, visMinY + 24, visMaxY - 24) : (visMinY + visMaxY) * 0.5;
        const yBand = Math.max(12, Math.min(28, visH * 0.16));
        const y = clamp(ay - chipH / 2, topEdge, Math.max(topEdge, lowEdge - chipH));
        const t = ay - y;
        const leftTouch = bandEdge(ay, yBand, "y", true);
        const rightTouch = bandEdge(ay, yBand, "y", false);
        const leftClear = Math.min(Number.isFinite(leftTouch) ? leftTouch : sMinX, spanClear(y - 3, y + chipH + 3, "y", true));
        const rightClear = Math.max(Number.isFinite(rightTouch) ? rightTouch : sMaxX, spanClear(y - 3, y + chipH + 3, "y", false));
        const lx = leftClear - baseStem - chipW;
        const rx = rightClear + baseStem;
        const leftOk = lx >= edge && Number.isFinite(leftTouch) && leftTouch - (lx + chipW) <= maxStem;
        const rightOk = rx + chipW <= vw - edge && Number.isFinite(rightTouch) && rx - rightTouch <= maxStem;
        const preferLeft = (sMinX + sMaxX) * 0.5 > vw * 0.5;
        if ((preferLeft && leftOk) || (leftOk && !rightOk)) {
          mode = "side-left";
          chipX = lx;
          chipY = y;
          tail = clamp(t, 8, chipH - 8);
          stem = Math.max(8, leftTouch - (lx + chipW));
          placed = true;
        } else if (rightOk) {
          mode = "side-right";
          chipX = rx;
          chipY = y;
          tail = clamp(t, 8, chipH - 8);
          stem = Math.max(8, rx - rightTouch);
          placed = true;
        }
      }

      // 4. Fallback: hold cleanly on screen near the pointer with no floating leader.
      if (!placed) {
        mode = "adrift";
        chipX = clamp(anchorAt.x - chipW / 2, edge, Math.max(edge, vw - chipW - edge));
        chipY = clamp(anchorAt.y - chipH - 16, topEdge, Math.max(topEdge, lowEdge - chipH));
      }
    } else {
      const ax = anchorAt.x;
      const ay = anchorAt.y;
      chipX = clamp(ax - chipW / 2, edge, Math.max(edge, vw - chipW - edge));
      let y = ay - chipH - baseStem;
      const below = y < topEdge && ay + baseStem + chipH <= lowEdge;
      if (below) y = ay + baseStem;
      const held = clamp(y, topEdge, Math.max(topEdge, lowEdge - chipH));
      mode = Math.abs(held - y) > 2 || ax < chipX + 6 || ax > chipX + chipW - 6 ? "adrift" : below ? "below" : "above";
      chipY = held;
      tail = clamp(ax - chipX, 10, chipW - 10);
      stem = baseStem;
    }

    const rx = Math.round(chipX);
    const ry = Math.round(chipY);
    const rt = Math.round(tail);
    const rs = Math.round(stem);
    const key = `${mode}|${rx}|${ry}|${rt}|${rs}`;
    if (key === lastStyleKey) return;
    lastStyleKey = key;
    chip.classList.toggle("below", mode === "below");
    chip.classList.toggle("side-left", mode === "side-left");
    chip.classList.toggle("side-right", mode === "side-right");
    chip.classList.toggle("adrift", mode === "adrift");
    chip.style.translate = `${rx}px ${ry}px`;
    chip.style.setProperty("--tail", `${rt}px`);
    chip.style.setProperty("--stem", `${rs}px`);
  }
  const showChip = (spot: Hotspot, label: string, hint: string | undefined, e: PointerEvent, object: Object3D | null) => {
    const changed = chip.hidden || object !== anchor || chipName.textContent !== label || chipHint.textContent !== (hint ?? "");
    if (object !== anchor || chip.hidden) {
      anchor = object;
      anchorParts = object ? sampleSilhouette(object) : [];
    }
    anchorAt.x = e.clientX;
    // Without a silhouette the pointer is already the verified first surface.
    anchorAt.y = object ? e.clientY - 8 : e.clientY;
    if (changed) {
      lastStyleKey = "";
      chip.classList.toggle("nav", Boolean(spot.nav));
      chipName.textContent = label;
      chipHint.textContent = hint ?? "";
      chipHint.hidden = !hint;
      chip.hidden = false;
      // a new tag fades up; the same one just moves
      chip.classList.remove("pop");
      void chip.offsetWidth;
      chip.classList.add("pop");
      chipW = chip.offsetWidth;
      chipH = chip.offsetHeight;
    }
    placeChip();
  };

  // ── the rim: an additive fresnel shell over whatever is hovered ────────────────────
  const rim = new ShaderMaterial({
    uniforms: { uColor: { value: new Color("#ffe8c2") }, uStrength: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        // Linear light, added before tone mapping (post.ts): a whisper across the face, the
        // light on the edges. The old 0.12 base read as a milky overlay once the frame went HDR.
        gl_FragColor = vec4(uColor * (0.012 + 0.42 * f) * uStrength, 1.0);
      }`,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  // A degenerate mesh so the rim's shader is compiled with everything else, not on first hover.
  const warm = new Mesh(new BufferGeometry().setFromPoints([new Vector3(), new Vector3(), new Vector3()]), rim);
  warm.frustumCulled = false;


  let lit: Object3D | null = null;
  const shells: Mesh[] = [];
  /** Returns whether anything changed (so the caller only redraws when it did). */
  const highlight = (object: Object3D | null, strength: number) => {
    const changed = object !== lit || rim.uniforms.uStrength.value !== (object ? strength : 0);
    if (object !== lit) {
      for (const s of shells.splice(0)) s.removeFromParent();
      lit = object;
      object?.traverseVisible((m) => {
        const mesh = m as Mesh;
        // not the rim itself, nor decals and shadows (transparent): those would light up as squares
        if (!mesh.isMesh || mesh.material === rim || ((mesh.material as MeshStandardMaterial).transparent && !mesh.userData.solidRim) || !(mesh.geometry as BufferGeometry).getAttribute("normal")) return;
        const shell = new Mesh(mesh.geometry, rim);
        shell.raycast = () => {};
        shell.renderOrder = 2;
        mesh.add(shell);
        shells.push(shell);
      });
    }
    rim.uniforms.uStrength.value = object ? strength : 0;
    return changed;
  };

  function hideChip() {
    if (chip.hidden) return;
    chip.hidden = true;
    anchor = null;
    anchorParts = [];
    lastStyleKey = "";
  }
  return { showChip, hideChip, placeChip, highlight, warm };
}

export function createInteractions(o: {
  hands: ReturnType<typeof povHands>;
  scene: Scene;
  camera: PerspectiveCamera;
  host: HTMLElement;
  /** Runs `step(t)` (0 → 1) each frame for `ms`, redrawing (and re-shadowing) as it goes. */
  animate: (ms: number, step: (t: number) => void) => Promise<void>;
  relight: () => void;
  /** Frame the Apple II and type a command on its screen. */
  sitDownAndRun: (command: string) => Promise<void>;
  openExterior: () => Promise<void>;
  readMessChart: () => Promise<void>;
  lamp: SpotLight;
  flash: PointLight;
  drive: Drive | null;
  /** A cue, panned to where the prop is on screen. */
  sfx: (cue: string, opts?: { pan?: number; volume?: number }) => void;
  music: (on: boolean) => void;
  /** The sound switch, for the headphones (null when there's no sound layer). */
  muted: () => boolean | null;
  setMuted: (m: boolean) => void;
  time: () => "dusk" | "night";
  setTime: (time: "dusk" | "night") => void;
  /** The desk's API for features, once it exists. */
  desk: () => DeskApi | null;
}) {
  const { scene, camera } = o;
  const source = new Vector3();
  const sfx = (cue: string, object?: Object3D, volume = 1) => {
    if (!object) return o.sfx(cue, { volume });
    camera.worldToLocal(object.getWorldPosition(source));
    const distance = Math.max(0.01, source.length());
    const pan = 0.85 * source.x / distance;
    o.sfx(cue, { pan, volume: volume * Math.min(1, 1.6 / (0.3 + distance)) });
  };
  const ray = new Raycaster();
  const pointer = new Vector2();

  // ── the label: an instrument tag over the hovered prop, a hairline leader down to it (style.css) ──
  const { showChip, hideChip, placeChip, highlight, warm } = propHover(o.host, camera);
  scene.add(warm);
  const prevAfterRender = scene.onAfterRender;
  scene.onAfterRender = function (renderer, ...args) {
    prevAfterRender.call(this, renderer, ...args);
    if (!renderer?.getRenderTarget?.()) placeChip();
  };
  // ── finding what's under the pointer ──────────────────────────────────────────────
  const spotOf = (object: Object3D): Hotspot | undefined => object.name === "shortwave-receiver" ? HOTSPOTS[object.name] :
    (object.name && featureHotspots[object.name]) || (object.userData.hotspot as Hotspot | undefined) || (object.name ? HOTSPOTS[object.name] : undefined);
  function pick(e: Pick<PointerEvent, "clientX" | "clientY">, width: number, height: number): Target | null {
    pointer.set((e.clientX / width) * 2 - 1, -(e.clientY / height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = firstSurface(ray, scene);
    if (!hit) return null;
    for (let p: Object3D | null = hit.object; p; p = p.parent) {
      if (p.userData.pickBlocker) return null;
      const spot = spotOf(p);
      if (spot) return { object: p, spot, hit };
    }
    return null;
  }

  // ── state that changes labels ──────────────────────────────────────────────────────
  let lampOn = true;
  let busy = false;
  let inDrive: Object3D | null = null;
  let loadedTape: Object3D | null = null;
  let changingTape = false;

  const unpowered = (spot: Hotspot) => o.desk()?.stripOff() && ((spot.nav && spot.kind !== "exterior") || POWERED.has(spot.kind));
  const labelFor = (t: Target): [string, string | undefined] => {
    const { spot } = t;
    if (spot.kind === "cabin") return (spot as CabinHotspot).read(); // the bays keep their own state
    if (unpowered(spot)) return [spot.label, "power is off"];
    for (const f of features) {
      const custom = f.label?.(t.object, spot);
      if (custom) return custom;
    }
    if (spot.kind === "lamp") return [spot.label, lampOn ? "switch off" : "switch on"];
    if (spot.kind === "headphones") return [spot.label, o.muted() ? "unmute sound" : "mute sound"];
    if (spot.kind === "time") return [spot.label, o.time() === "dusk" ? "switch to night" : "back to dusk"];
    if (spot.kind === "walkman") return [spot.label, loadedTape ? "eject tape" : "load mixtape"];
    if (spot.kind === "mixtape") return [spot.label, t.object === loadedTape ? "eject tape" : spot.hint];
    if (spot.kind === "disk" && t.object === inDrive) return [spot.label, "in drive · open"];
    return [spot.label, spot.hint];
  };

  /** Shows what's under the pointer; true when the scene needs a redraw. */
  function hover(t: Target | null, e: PointerEvent): boolean {
    if (!t || busy) {
      hideChip();
      return highlight(null, 0);
    }
    if (showsTooltip(t.spot)) {
      const [label, hint] = labelFor(t);
      // Portholes share one hull group; anchor the tag to the specific porthole disc under the pointer.
      const anchorObj = t.spot.kind === "time" ? t.hit.object :
        t.spot.kind === "phone" ? t.object.getObjectByName("handset") ?? t.object : t.object;
      showChip(t.spot, label, hint, e, anchorObj);
    } else {
      hideChip();
    }
    return highlight(t.object, t.spot.nav ? 1 : 0.65);
  }

  /** Desk-controlled labels can highlight a whole prop but pin to the actual hit. */
  function say(label: string, hint: string, e: PointerEvent, anchor: Object3D | null, lit: Object3D | null = null): boolean {
    showChip({ kind: "screen", label, nav: true }, label, hint, e, anchor);
    return highlight(lit, lit ? 1 : 0);
  }

  function leave(): boolean {
    hideChip();
    return highlight(null, 0);
  }

  // ── motions ────────────────────────────────────────────────────────────────────────
  const moving = new WeakSet<Object3D>();
  async function once(object: Object3D, run: () => Promise<void>) {
    if (moving.has(object)) return;
    moving.add(object);
    try {
      await run();
    } finally {
      moving.delete(object);
    }
  }
  const hop = (x: Object3D, height = 0.03, ms = 560) => {
    const y = x.position.y;
    const turn = x.rotation.y;
    const tilt = x.rotation.z;
    return o.animate(ms, (t) => {
      x.position.y = y + height * toss(t);
      x.rotation.y = turn + 0.22 * wobble(t, 1.1, 2.6);
      // lands a touch off-square, then rights itself
      x.rotation.z = tilt + (t > 0.8 ? 0.05 * Math.sin(((t - 0.8) / 0.2) * Math.PI) : 0);
    }).then(() => {
      x.position.y = y;
      x.rotation.y = turn;
      x.rotation.z = tilt;
    });
  };
  const bounce = (x: Object3D) => {
    const y = x.position.y;
    const turn = x.rotation.y;
    return o.animate(1150, (t) => {
      // three bounces, each lower and shorter, and it rolls a little as it goes
      const k = t < 0.45 ? t / 0.45 : t < 0.76 ? (t - 0.45) / 0.31 : (t - 0.76) / 0.24;
      const h = t < 0.45 ? 0.06 : t < 0.76 ? 0.024 : 0.007;
      x.position.y = y + h * Math.sin(k * Math.PI);
      x.rotation.y = turn + 0.5 * easeOut(t);
    }).then(() => {
      x.position.y = y;
      x.rotation.y = turn;
    });
  };
  const spin = (x: Object3D) => {
    const turn = x.rotation.y;
    const tilt = x.rotation.z;
    return o.animate(1900, (t) => {
      x.rotation.y = turn + easeOut(t) * Math.PI * 2;
      // the axis nods as it spins up, and settles as it slows
      x.rotation.z = tilt + 0.018 * wobble(t, 2.2, 2.4);
    }).then(() => {
      x.rotation.y = turn;
      x.rotation.z = tilt;
    });
  };
  /** A nudge: it turns a little, rocks on its base and lifts a hair, then comes to rest. */
  const wiggle = (x: Object3D, amount = 0.08) => {
    const turn = x.rotation.y;
    const tilt = x.rotation.z;
    const y = x.position.y;
    return o.animate(760, (t) => {
      x.rotation.y = turn + amount * wobble(t, 2.5, 4);
      x.rotation.z = tilt + amount * 0.35 * wobble(t + 0.04, 3.1, 5);
      x.position.y = y + 0.004 * Math.max(0, Math.sin(t * Math.PI * 1.6)) * (1 - t);
    }).then(() => {
      x.rotation.y = turn;
      x.rotation.z = tilt;
      x.position.y = y;
    });
  };
  // The board and pegs are bolted down. Only their loads have play,
  // parallel to the partition (+Z), including when the board is tapped.
  const rattle = async (object: Object3D) => {
    const slide = async (item: Object3D) => {
      const z = item.position.z;
      const travel = item.name === "rule" ? .003 : .0018;
      await o.animate(350, t => { item.position.z = z + travel * wobble(t, 3, 4); });
      item.position.z = z;
    };
    if (object.name !== "pegboard") return slide(object);
    await Promise.all(["rule", "tape", "cableloop"].map(name => {
      const tool = o.desk()?.props.get(name);
      if (tool) return once(tool, () => slide(tool));
    }));
  };
  /** Something hung on a nail swings from the nail, not its middle. */
  const swing = (x: Object3D) => {
    const tilt = x.rotation.z;
    const px = x.position.x;
    const py = x.position.y;
    // how far the top edge is above the holder's origin (the pin, for postcards: 0)
    x.updateMatrixWorld(true);
    const top = new Box3().setFromObject(x).max.y - x.getWorldPosition(new Vector3()).y;
    const reach = Math.max(0, top) / Math.max(1e-6, x.getWorldScale(new Vector3()).y) * (x.parent ? 1 / Math.max(1e-6, x.parent.getWorldScale(new Vector3()).y) : 1);
    return o.animate(1500, (t) => {
      const a = 0.055 * wobble(t, 1.5, 2.6);
      x.rotation.z = tilt + a;
      x.position.x = px + reach * Math.sin(a);
      x.position.y = py + reach * (1 - Math.cos(a));
    }).then(() => {
      x.rotation.z = tilt;
      x.position.x = px;
      x.position.y = py;
    });
  };
  const flip = async (x: Object3D) => {
    const y = x.position.y;
    const roll = x.rotation.x;
    const tilt = x.rotation.z;
    await o.animate(820, (t) => {
      x.position.y = y + 0.09 * Math.sin(t * Math.PI) ** 0.8;
      x.rotation.x = roll + easeOut(t) * Math.PI * 4;
    });
    x.position.y = y;
    x.rotation.x = roll;
    // it lands on its edge and rocks flat
    await o.animate(420, (t) => (x.rotation.z = tilt + 0.11 * wobble(t, 3.4, 4.5)));
    x.rotation.z = tilt;
  };
  /** The coffee: knock the cup, the coffee sloshes and rings, steam rises while it's warm. */
  const liquidOf = (x: Object3D): Liquid | null => {
    let found: Liquid | null = null;
    x.traverse((c) => {
      if (!found && c.userData.liquid) found = c.userData.liquid as Liquid;
    });
    return found;
  };
  // One loop drives the coffee, however it was started (a knock, or stepping back from the screen),
  // so a knock during the steam never runs the liquid twice.
  const mugTilt = { x: 0, z: 0 };
  let liquidRunning = false;
  async function runLiquid(liquid: Liquid) {
    if (liquidRunning) return;
    liquidRunning = true;
    try {
      let last = performance.now();
      let alive = true;
      while (alive) {
        await o.animate(400, () => {
          const now = performance.now();
          alive = liquid.step(Math.min(0.05, (now - last) / 1000), now, camera as Camera, mugTilt);
          last = now;
        });
      }
    } finally {
      liquidRunning = false;
    }
  }
  /** Knock the cup: it rocks on its base for a second, and the coffee answers. */
  const nudgeMug = async (x: Object3D) => {
    const liquid = liquidOf(x);
    const rx = x.rotation.x;
    const rz = x.rotation.z;
    const y = x.position.y;
    if (liquid) {
      liquid.knock(0.9);
      void runLiquid(liquid);
    }
    await o.animate(1000, (t) => {
      mugTilt.z = 0.085 * wobble(t, 2.1, 4.2);
      mugTilt.x = 0.03 * wobble(t + 0.05, 2.7, 5);
      x.rotation.z = rz + mugTilt.z;
      x.rotation.x = rx + mugTilt.x;
      x.position.y = y + 0.003 * Math.max(0, Math.sin(t * Math.PI * 2.2)) * (1 - t);
    });
    mugTilt.x = mugTilt.z = 0;
    x.rotation.x = rx;
    x.rotation.z = rz;
    x.position.y = y;
  };
  /** Steam off the coffee for a while (stepping back from the screen), without touching the cup. */
  function steamMug(ms: number) {
    const mug = scene.getObjectByName("mug");
    const liquid = mug ? liquidOf(mug) : null;
    if (!liquid) return Promise.resolve();
    liquid.steam(ms);
    return runLiquid(liquid);
  }

  /** The lamp at `k` of full: the cone, the spill inside the shade and the bulb's glow together. */
  function lampLevel(k: number) {
    const { lamp } = o;
    lamp.intensity = ((lamp.userData.on as number | undefined) ?? 2.6) * k;
    const spill = lamp.userData.spill as PointLight | undefined;
    if (spill) spill.intensity = 0.35 * k;
    const bulb = lamp.userData.bulb as MeshStandardMaterial | undefined;
    if (bulb) bulb.emissiveIntensity = 2.5 * k;
  }
  function setLamp(on: boolean) {
    lampOn = on;
    void once(o.lamp, async () => {
      if (on) {
        // a filament: a flicker as it catches, an overshoot, then steady
        await o.animate(260, (t) => {
          const catching = t < 0.35 ? 0.45 + 0.55 * Math.abs(Math.sin(t * 52)) : 1;
          lampLevel(Math.min(1.08, settle(t) * 1.08) * catching);
        });
        lampLevel(1);
      } else {
        // off: the filament cools over a few frames
        await o.animate(140, (t) => lampLevel((1 - t) ** 2));
        lampLevel(0);
      }
      o.relight();
    });
  }

  async function camera35(x: Object3D) {
    sfx("shutter", x);
    x.updateMatrixWorld();
    o.flash.position.copy(x.getWorldPosition(new Vector3())).add(new Vector3(0, 0.08, 0.06));
    await o.animate(320, (t) => (o.flash.intensity = 6 * (1 - t) ** 2));
    o.flash.intensity = 0;
  }

  /** Moves `x` (re-parented to the scene, world pose kept) to a world pose along an arc. */
  function flyTo(x: Object3D, to: { position: Vector3; quaternion: Quaternion; scale?: Vector3 }, ms: number, lift: number | Vector3 = 0.12) {
    scene.attach(x);
    const p0 = x.position.clone();
    const q0 = x.quaternion.clone();
    const s0 = x.scale.clone();
    return o.animate(ms, (t) => {
      const e = ease(t);
      x.position.lerpVectors(p0, to.position, e);
      const arc = 4 * e * (1 - e);
      if (typeof lift === "number") x.position.y += lift * arc;
      else x.position.addScaledVector(lift, arc);
      x.quaternion.slerpQuaternions(q0, to.quaternion, e);
      if (to.scale) x.scale.lerpVectors(s0, to.scale, e);
    });
  }

  const worldPose = (x: Object3D) => ({
    position: x.getWorldPosition(new Vector3()),
    quaternion: x.getWorldQuaternion(new Quaternion()),
    scale: x.getWorldScale(new Vector3()),
  });

  // ── floppies ───────────────────────────────────────────────────────────────────────
  /** Puts a disk back in its slot in the box. */
  async function shelve(disk: Object3D) {
    const box = disk.userData.box as Object3D;
    const slot = disk.userData.slot as { position: Vector3; rotation: { x: number; y: number; z: number } };
    const home = new Mesh();
    box.add(home);
    home.position.copy(slot.position);
    home.rotation.set(slot.rotation.x, slot.rotation.y, slot.rotation.z);
    const to = worldPose(home);
    home.removeFromParent();
    sfx("diskEject", disk);
    if (o.drive) await slide(disk, o.drive, 0, 1);
    await flyTo(disk, to, 650);
    box.attach(disk);
    disk.position.copy(slot.position);
    disk.rotation.set(slot.rotation.x, slot.rotation.y, slot.rotation.z);
  }

  /** In and out of the drive, along its slot: 0 is all the way in, 1 is just outside. */
  function slide(disk: Object3D, drive: Drive, from: number, to: number) {
    const insert = from > to;
    let clicked = false;
    return o.animate(insert ? 1280 : 320, (t) => {
      // Close the grip first, then feed the disk at a steady pace and let
      // the fingertips finish the stroke before pulling away (pov-hands).
      const feed = Math.min(1, Math.max(0, (t - .26) / .44));
      const k = from + (to - from) * (insert ? feed * feed * (3 - 2 * feed) : ease(t));
      disk.position.copy(drive.slot).addScaledVector(drive.out, k * 0.15);
      if (insert) {
        if (!clicked && t >= .3) {
          clicked = true;
          sfx("diskInsert", disk);
        }
        o.hands.disk(disk, drive.out, t);
      }
    });
  }

  /**
   * A navigation prop, clicked: the camera frames it up close and the caption names it, a beat,
   * then it acts (c-na.dev re-frames its scene the same way). `also` widens the shot (the drive).
   */
  async function closeUp(object: Object3D, also?: Vector3, part?: Object3D) {
    const desk = o.desk();
    if (!desk || desk.seated()) return;
    const box = new Box3().setFromObject(part ?? object, !!part);
    if (part) {
      // Include the cradle below the handset and its full travel above.
      box.min.y = object.getWorldPosition(new Vector3()).y;
      box.max.y += handsetLift;
    }
    if (also) box.expandByPoint(also.clone().add(new Vector3(-.075, .075, 0)));
    const flight = desk.frame(box, {
      dir: also ? new Vector3(-.4, .53, 1) : part ? new Vector3(-.38, .68, 1) : undefined,
      fill: also ? Math.min(.86, camera.aspect * 1.32) : part ? Math.min(.71, camera.aspect * .92) : .72, ms: 460,
    });
    bus.emit("desk:focus", { name: object.name || null }); // framed from here: the caption names it
    await flight;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) await new Promise((r) => setTimeout(r, 130));
  }

  let seeking = 0;
  /** The drive reading: its IN USE light stutters as the head steps from track to track. */
  function seek(drive: Drive, disk: Object3D, ms: number) {
    const run = ++seeking;
    const lamp = drive.led.material as MeshBasicMaterial;
    const halo = (drive.led.children[0] as Mesh).material as MeshBasicMaterial;
    drive.led.visible = true;
    sfx("diskRead", disk);
    let again = false;
    return o.animate(ms, (t) => {
      if (run !== seeking) return;
      const at = t * ms;
      if (!again && at > 470) {
        again = true;
        sfx("diskRead", disk, 0.8);
      }
      // two bursts of steps, a breath between them
      const dip = at % 470 < 330 && at % 62 < 26 && t < 1;
      lamp.color.set(dip ? "#5e1410" : "#ff3b2a");
      halo.opacity = dip ? 0.18 : 1;
    });
  }

  /** Into the drive; then sit down and open it, unless the terminal asked (`stay`: it's already open). */
  async function load(disk: Object3D, command: string, stay = false) {
    if (busy) return;
    busy = true;
    leave();
    try {
      if (!stay && inDrive !== disk) await closeUp(disk, o.drive?.slot);
      if (inDrive && inDrive !== disk) {
        const old = inDrive;
        inDrive = null;
        await shelve(old);
      }
      if (inDrive !== disk && o.drive) {
        const { drive } = o;
        disk.userData.box ??= disk.parent;
        sfx("click", disk);
        const lifted = worldPose(disk);
        lifted.position.y += 0.1;
        await flyTo(disk, lifted, 260, 0);
        const outside = drive.slot.clone().addScaledVector(drive.out, 0.15);
        await flyTo(disk, { position: outside, quaternion: drive.quaternion, scale: lifted.scale }, 750, 0.06);
        await slide(disk, drive, 1, 0);
        inDrive = disk;
      }
      if (o.drive) {
        const read = seek(o.drive, disk, 1180);
        await (stay ? read : o.animate(420, () => {}));
      }
      if (!stay) await o.sitDownAndRun(command);
    } finally {
      seeking++;
      if (o.drive) o.drive.led.visible = false;
      busy = false;
    }
  }

  // ── the Walkman ───────────────────────────────────────────────────────────────────
  const player = createMixPlayer(o.host, {
    stop: () => {
      if (loadedTape) void changeTape(loadedTape);
    },
    next: () => {
      const tape = o.desk()?.props.get(loadedTape?.userData.volume === 1 ? "mix-2" : "mix-1");
      if (tape) void changeTape(tape);
    },
  });
  /** The play key, a couple of millimetres into the end of the deck: it stays there until the tape's out. */
  const pressPlay = (deck: Object3D, down: boolean) => {
    const key = deck.getObjectByName("walkman-play");
    if (!key) return Promise.resolve();
    const from = key.position.x, to = down ? -0.0028 : 0;
    return o.animate(down ? 90 : 130, (t) => { key.position.x = from + (to - from) * (down ? t * t : settle(t)); });
  };
  /** A small body on oak: whatever snaps shut in it rocks it. */
  const knock = async (deck: Object3D, amount: number) => {
    const { x, z } = deck.rotation, { y } = deck.position;
    await o.animate(300, (t) => {
      const pitch = amount * wobble(t, 3.2, 6), roll = -amount * 0.6 * wobble(t, 2.6, 6);
      deck.rotation.x = x + pitch;
      deck.rotation.z = z + roll;
      deck.position.y = y + .043 * Math.abs(pitch) + .067 * Math.abs(roll);
    });
    deck.rotation.x = x;
    deck.rotation.z = z;
    deck.position.y = y;
  };
  let tapeHome: { parent: Object3D; position: Vector3; quaternion: Quaternion; scale: Vector3 } | null = null;
  async function changeTape(selected: Object3D) {
    const desk = o.desk();
    const deck = desk?.props.get("cassette");
    const lid = deck?.getObjectByName("walkman-lid");
    if (changingTape || !deck || !lid || !desk || !selected.parent) return;
    changingTape = true;
    const ejectOnly = selected === loadedTape;
    try {
      leave();
      if (ejectOnly) player.stop();
      else player.load(selected.userData.volume as Volume);
      const open = -1.78;
      if (loadedTape) {
        sfx("tapeButton", deck, 0.6);
        await pressPlay(deck, false);
      }
      sfx(loadedTape ? "tapeEject" : "lidOpen", deck, 0.74);
      // Sprung: it flies past its stop and shivers back to it.
      await o.animate(340, (t) => { lid.rotation.x = open * settle(t); });
      lid.rotation.x = open;
      const seat = {position: deck.localToWorld(new Vector3(0, BAY_Y, 0)), quaternion: deck.getWorldQuaternion(new Quaternion()), scale: deck.getWorldScale(new Vector3())};
      const above = { ...seat, position: deck.localToWorld(new Vector3(0, BAY_Y + 0.035, 0)) };
      // The tapes lie behind the hinge line in deck space. Swing their back
      // corners towards the operator on the way past the raised door.
      const lift = new Vector3(0, .042, .022).applyQuaternion(seat.quaternion);
      if (loadedTape && tapeHome) {
        const tape = loadedTape;
        const home = tapeHome;
        await flyTo(tape, above, 240, 0);
        const rest = new Group();
        rest.position.copy(home.position); rest.quaternion.copy(home.quaternion); rest.scale.copy(home.scale);
        home.parent.add(rest);
        await flyTo(tape, worldPose(rest), 420, lift);
        rest.removeFromParent();
        home.parent.add(tape);
        tape.position.copy(home.position); tape.quaternion.copy(home.quaternion); tape.scale.copy(home.scale);
        loadedTape = null;
        tapeHome = null;
      }
      if (!ejectOnly) {
        tapeHome = {parent: selected.parent!, position: selected.position.clone(), quaternion: selected.quaternion.clone(), scale: selected.scale.clone()};
        await flyTo(selected, above, 460, lift);
        sfx("tapeInsert", deck, 0.82);
        await flyTo(selected, seat, 190, 0);
        deck.add(selected);
        selected.position.set(0, BAY_Y, 0);
        selected.quaternion.identity();
        selected.scale.setScalar(1);
        loadedTape = selected;
        await knock(deck, 0.012);
      }
      await o.animate(210, (t) => { lid.rotation.x = open * (1 - t * t); }); // pushed over, then it falls
      sfx("lidClose", deck, 0.38);
      await knock(deck, 0.02);
      if (loadedTape) {
        await pressPlay(deck, true);
        sfx("tapeButton", deck, 0.72);
        sfx("tapeMotor", deck, 0.52);
        if (!o.muted()) await new Promise(resolve => window.setTimeout(resolve, 230));
        player.seated();
      }
      o.relight();
    } finally {
      changingTape = false;
    }
  }

  // ── the Rubik's cube: real face turns, and it solves itself when you leave it alone ──
  const turns: { axis: "x" | "y" | "z"; layer: number; dir: number }[] = [];
  let solveTimer = 0;
  async function turn(cubies: Object3D, move: { axis: "x" | "y" | "z"; layer: number; dir: number }, ms: number) {
    cubies.userData.turning(true);
    const step = cubies.userData.step as number;
    const layer = cubies.children.filter((c) => Math.round(c.position[move.axis] / step) === move.layer);
    const pivot = new Mesh();
    cubies.add(pivot);
    for (const c of layer) pivot.attach(c);
    await o.animate(ms, (t) => (pivot.rotation[move.axis] = (move.dir * Math.PI * ease(t)) / 2));
    for (const c of layer) {
      cubies.attach(c);
      // back onto the grid, square to it
      c.position.set(Math.round(c.position.x / step) * step, Math.round(c.position.y / step) * step, Math.round(c.position.z / step) * step);
      c.updateMatrix();
      const m = new Matrix4().extractRotation(c.matrix);
      m.elements.forEach((v, i) => (m.elements[i] = Math.round(v)));
      c.quaternion.setFromRotationMatrix(m);
    }
    pivot.removeFromParent();
    cubies.userData.turning(false);
    o.relight();
  }
  async function twist(cube: Object3D) {
    const cubies = cube.getObjectByName("cubies");
    if (!cubies) return hop(cube);
    const axes = ["x", "y", "z"] as const;
    const move = { axis: axes[Math.floor(Math.random() * 3)], layer: Math.floor(Math.random() * 3) - 1, dir: Math.random() < 0.5 ? 1 : -1 };
    await turn(cubies, move, 260);
    turns.push(move);
    clearTimeout(solveTimer);
    solveTimer = window.setTimeout(() => {
      void once(cube, async () => {
        while (turns.length) {
          const m = turns.pop()!;
          sfx("click", cube, 0.7);
          await turn(cubies, { ...m, dir: -m.dir }, 170);
        }
      });
    }, 4000);
  }

  // ── clicks ─────────────────────────────────────────────────────────────────────────
  /** What a feature's click handler gets (src/features/types.ts). */
  const ctxFor = (t: Target, stay = false): ActionCtx => ({
    object: t.object,
    spot: t.spot,
    hit: t.hit,
    scene,
    camera,
    animate: o.animate,
    relight: o.relight,
    sfx: (cue, at, volume) => sfx(cue, at, volume),
    music: o.music,
    sitDownAndRun: stay ? async () => {} : o.sitDownAndRun,
    motions: { hop: (x, h, ms) => hop(x, h, ms), bounce, spin, wiggle: (x, a) => wiggle(x, a), swing, flip },
    once,
    lamp: { on: () => lampOn, set: setLamp },
    time: o.time,
    setTime: o.setTime,
    desk: o.desk,
    leave: () => void leave(),
  });

  /** `stay`: the terminal did it while you're stepped back: the prop answers, you stay where you are. */
  function click(t: Target, stay = false) {
    const { object, spot } = t;
    if (busy || unpowered(spot)) return;
    if (spot.kind === "cabin") {
      (spot as CabinHotspot).act(ctxFor(t, stay));
      return;
    }
    const action = featureActions[spot.kind];
    if (action) {
      void action(ctxFor(t, stay));
      return;
    }
    switch (spot.kind) {
      case "disk":
        void load(object, spot.command ?? "projects", stay);
        return;
      case "phone":
        void once(object, async () => {
          leave();
          const handset = object.getObjectByName("handset");
          if (!stay) await closeUp(object, undefined, handset); // its long coiled cord would widen the shot
          sfx("phoneUp", object);
          if (handset) {
            // 6 cm straight up in the room, whatever frame the handset's parent has (props.glb's is turned)
            const from = handset.position.clone();
            const up = handset.parent!.worldToLocal(handset.getWorldPosition(new Vector3()).add(new Vector3(0, handsetLift, 0))).sub(from);
            const lead = object.getObjectByName("handset-lead");
            const at = (k: number) => {
              handset.position.copy(from).addScaledVector(up, k);
              if (lead instanceof Mesh && lead.morphTargetInfluences) lead.morphTargetInfluences[0] = k;
            };
            await o.animate(420, (t) => at(easeOut(t)));
            if (stay) {
              // the terminal dialled: hold it up a moment, then hang up
              await new Promise((r) => setTimeout(r, 1600));
              await o.animate(380, (t) => at(1 - ease(t)));
              sfx("phoneDown", object);
              return;
            }
            // back in the cradle while you're in the screen
            void o.sitDownAndRun("contact").then(() => {
              at(0);
              sfx("phoneDown", object);
            });
            return;
          }
          await wiggle(object, 0.06);
          if (!stay) await o.sitDownAndRun("contact");
        });
        return;
      case "exterior":
        leave();
        if (!stay) void o.openExterior();
        return;
      case "routeChart":
        leave();
        if (stay) return;
        if (object.name === "route-sheet__mess") void o.readMessChart();
        else void o.desk()?.frame(object, { dir: new Vector3(-.18, 1, .12).normalize(), fill: .84 * Math.min(1, camera.aspect), ms: 480 });
        return;
      case "cabinPlate":
        leave();
        if (!stay) void o.desk()?.frame(object, { dir: object.userData.plateDirection ?? object.getWorldDirection(new Vector3()), fill: .84 * Math.min(1, camera.aspect), ms: 480 });
        return;
      case "radioLog":
        sfx("shortwave-carrier", object);
        if (!stay) void o.sitDownAndRun("cat ~/watch.log");
        return;
      case "time":
        sfx("tap", object, 0.4);
        o.setTime(o.time() === "dusk" ? "night" : "dusk");
        return;
      case "mug":
        sfx("slosh", object);
        void once(object, () => nudgeMug(object));
        return;
      case "paper":
        void once(object, async () => {
          leave();
          if (!stay) await closeUp(object);
          sfx("cardFlick", object);
          if (object.getWorldPosition(new Vector3()).y > 0.1) {
            const z0 = object.rotation.z;
            await o.animate(260, (t) => (object.rotation.z = z0 + 0.04 * wobble(t, 2, 3.5)));
            object.rotation.z = z0;
          } else {
            await hop(object, 0.012, 260);
          }
          if (!stay) await o.sitDownAndRun(spot.command ?? "projects");
        });
        return;
      case "crt":
        void once(object, async () => {
          leave();
          if (!stay) await closeUp(object);
          sfx("switch", object);
          await wiggle(object, 0.03);
          if (!stay) await o.sitDownAndRun(spot.command ?? "neofetch");
        });
        return;
      case "answering":
        sfx("click", object);
        void once(object, async () => {
          leave();
          await hop(object, 0.01, 260);
          await o.sitDownAndRun("email");
        });
        return;
      case "rack":
      case "receiver":
      case "server":
        leave();
        sfx(spot.kind === "receiver" ? "shortwave-carrier" : spot.kind === "server" ? "fanTest" : "rackTap", object);
        if (!stay) void o.sitDownAndRun("ask");
        return;
      case "headphones": {
        const now = o.muted();
        if (now === null) return;
        o.setMuted(!now);
        if (now) sfx("tapeButton", object, 0.58);
        return;
      }
      case "lamp":
        sfx(lampOn ? "switch" : "lampOn", object);
        setLamp(!lampOn);
        return;
      case "mixtape":
        void changeTape(object);
        return;
      case "walkman": {
        const tape = loadedTape ?? o.desk()?.props.get("mix-1");
        if (tape) void changeTape(tape);
        return;
      }
      case "flash":
        void once(object, () => camera35(object));
        return;
      case "twist":
        sfx("click", object);
        void once(object, () => twist(object));
        return;
    }
    const motions: Record<string, (x: Object3D) => Promise<unknown>> = { spin, hop: (x) => hop(x), bounce, wiggle: (x) => wiggle(x), swing, flip, rattle };
    const motion = motions[spot.kind];
    if (!motion) return;
    const cue = MATERIAL_CUES[object.name] ?? (object.name.startsWith("postcard:") ? "cardFlick" : "tap");
    void once(object, async () => {
      sfx(cue, object);
      await motion(object);
    });
  }

  /** A click on `object` as if the visitor had made it (the terminal driving the desk; `stay`: see click). */
  function activate(object: Object3D, opts: { stay?: boolean } = {}): boolean {
    let p: Object3D | null = object;
    while (p) {
      const spot = spotOf(p);
      if (!spot) {
        p = p.parent;
        continue;
      }
      const target: Object3D = p;
      const point = target.getWorldPosition(new Vector3());
      click({ object: target, spot, hit: { distance: point.distanceTo(camera.position), point, object: target } as Intersection }, opts.stay);
      return true;
    }
    return false;
  }

  return { pick, hover, say, leave, click, activate, warm: steamMug, get busy() {
    return busy;
  } };
}
