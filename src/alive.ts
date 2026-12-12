// Living details on the desk and in the lab corner: the PVM's green-phosphor status tube,
// place postcards pinned around the world map, printed project notes, and small status LEDs on the rack switch.
import {
  AdditiveBlending,
  Box3,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  Float32BufferAttribute,
  Group,
  LinearMipmapLinearFilter,
  Matrix3,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
  type Object3D,
} from "three";
import { HOST } from "./content";
import { compactTouch } from "./device";
import { display, findFile } from "./fs";
import { PLACES, type Hotspot } from "./interact";
import type { PvmScreen, PvmState } from "./features/types";

/** What the PVM's status page shows. Features change it and call `repaint` (see PvmScreen). */
export const pvmState: PvmState = {
  services: [
    ["terminal", "up", true],
    ["desk", "up", true],
    ["coffee", "low", false],
  ],
  meters: [
    ["cpu", 0.34],
    ["mem", 0.58],
    ["nas", 0.72],
  ],
  footer: null,
};

/**
 * Small life on the desk's heartbeat (desk.ts ticks these about once a second while the desk is
 * in view): activity LEDs re-roll, nothing else. Each is cheap; together they cost one frame.
 */
export const pulses = new Set<() => void>();

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { ctx, texture };
}

const two = (n: number) => String(n).padStart(2, "0");

function formatClock(now: Date) {
  return `${two(now.getHours())}:${two(now.getMinutes())}`;
}

function formatUptime(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${two(m)}m` : `${m}m`;
}

function drawPvmStatus(g: CanvasRenderingContext2D, now: Date, upMins: number, state: PvmState) {
  const W = g.canvas.width;
  const H = g.canvas.height;

  // Deep P1 phosphor glass base with a soft centre bloom.
  g.fillStyle = "#040b06";
  g.fillRect(0, 0, W, H);
  const bloom = g.createRadialGradient(W * 0.5, H * 0.48, 24, W * 0.5, H * 0.5, W * 0.62);
  bloom.addColorStop(0, "#0c2413");
  bloom.addColorStop(0.7, "#06140a");
  bloom.addColorStop(1, "#020703");
  g.fillStyle = bloom;
  g.fillRect(0, 0, W, H);

  const bright = "#72f592";
  const mid = "#46b965";
  const dim = "#236236";
  const mono = "'IBM Plex Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";

  g.save();
  g.textBaseline = "alphabetic";

  // Top bar: hostname + wall-clock time.
  g.shadowColor = "rgba(100, 245, 140, 0.45)";
  g.shadowBlur = 7;
  g.fillStyle = bright;
  g.font = `bold 27px ${mono}`;
  g.textAlign = "left";
  g.fillText(HOST, 36, 52);

  g.textAlign = "right";
  g.font = `bold 26px ${mono}`;
  g.fillText(formatClock(now), W - 36, 52);

  // Uptime line + phosphor rule.
  g.shadowBlur = 0;
  g.textAlign = "left";
  g.fillStyle = mid;
  g.font = `20px ${mono}`;
  g.fillText(`up ${formatUptime(upMins)}`, 36, 82);

  g.fillStyle = dim;
  g.fillRect(36, 98, W - 72, 2);

  // Service lines.
  state.services.slice(0, 3).forEach(([name, state, ok], i) => {
    const y = 138 + i * 38;
    g.shadowBlur = ok ? 5 : 0;
    g.fillStyle = ok ? bright : mid;
    g.beginPath();
    g.arc(46, y - 7, 4.5, 0, Math.PI * 2);
    g.fill();

    g.shadowBlur = 4;
    g.fillStyle = bright;
    g.font = `23px ${mono}`;
    const prefix = name.padEnd(10, " ");
    g.fillText(prefix + state, 66, y);

    if (!ok) {
      // Subtle monochrome phosphor bracket box around "low".
      const sx = 66 + g.measureText(prefix).width;
      const sw = g.measureText(state).width;
      g.shadowBlur = 0;
      g.strokeStyle = mid;
      g.lineWidth = 1.5;
      g.strokeRect(Math.round(sx - 7), y - 21, Math.round(sw + 14), 27);
    }
  });

  g.shadowBlur = 0;
  g.fillStyle = dim;
  g.fillRect(36, 236, W - 72, 2);

  // Small bar meters across the bottom of the status page.
  const meters = state.meters.slice(0, 3);
  const barX = 112;
  const barW = 278;
  const cells = 16;
  const step = barW / cells;
  meters.forEach(([label, fill], i) => {
    const y = 274 + i * 34;
    g.fillStyle = mid;
    g.font = `20px ${mono}`;
    g.textAlign = "left";
    g.fillText(label, 36, y);

    const lit = Math.round(fill * cells);
    for (let c = 0; c < cells; c++) {
      g.fillStyle = c < lit ? bright : "#13361e";
      g.fillRect(barX + c * step, y - 15, step - 3, 16);
    }

    g.fillStyle = mid;
    g.textAlign = "right";
    g.fillText(`${Math.round(fill * 100)}%`, W - 36, y);
  });
  if (state.footer) {
    g.fillStyle = bright;
    g.font = `20px ${mono}`;
    g.textAlign = "left";
    g.shadowBlur = 4;
    g.fillText(state.footer.slice(0, 30), 36, 374);
  }
  g.restore();


}

/**
 * Measures the recessed Trinitron glass on the Sony PVM (`crt`), fits a gently bulged phosphor
 * plane to the tube, and redraws its status page at most once a minute while the desk is visible.
 */
export function fitCrtScreen(crt: Object3D, onChange: () => void) {
  crt.updateMatrixWorld(true);
  let front: Mesh | undefined;
  crt.traverse((o) => {
    const m = o as Mesh;
    const tag = `${m.name} ${(m.material as MeshStandardMaterial | undefined)?.name ?? ""}`;
    if (!front && m.isMesh && /crt_front/i.test(tag)) front = m;
  });
  if (!front) return;

  const pos = front.geometry.getAttribute("position");
  const nrm = front.geometry.getAttribute("normal");
  if (!pos || !nrm) return;

  const toLocal = crt.matrixWorld.clone().invert().multiply(front.matrixWorld);
  const normalMat = new Matrix3().getNormalMatrix(toLocal);

  let fMinX = Infinity, fMaxX = -Infinity, fMinY = Infinity, fMaxY = -Infinity, fMaxZ = -Infinity;
  const all: { p: Vector3; nz: number }[] = [];
  for (let i = 0; i < pos.count; i++) {
    const p = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(toLocal);
    const n = new Vector3().fromBufferAttribute(nrm, i).applyMatrix3(normalMat).normalize();
    fMinX = Math.min(fMinX, p.x); fMaxX = Math.max(fMaxX, p.x);
    fMinY = Math.min(fMinY, p.y); fMaxY = Math.max(fMaxY, p.y);
    fMaxZ = Math.max(fMaxZ, p.z);
    all.push({ p, nz: n.z });
  }

  const fw = fMaxX - fMinX;
  const fh = fMaxY - fMinY;
  const fcx = (fMinX + fMaxX) / 2;

  // Forward-facing vertices recessed inside the upper bezel window are the CRT tube glass.
  const glass = all
    .filter(({ p, nz }) =>
      nz > 0.85 &&
      p.y > fMinY + fh * 0.24 &&
      p.y < fMinY + fh * 0.9 &&
      Math.abs(p.x - fcx) < fw * 0.41 &&
      p.z < fMaxZ - 0.004 &&
      p.z > fMaxZ - 0.025,
    )
    .map(({ p }) => p);
  if (glass.length < 8) return;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const p of glass) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    maxZ = Math.max(maxZ, p.z);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = (maxX - minX) / 2;
  const halfH = (maxY - minY) / 2;
  if (halfW <= 0 || halfH <= 0) return;

  // Fit cylindrical/biquadratic tube bulge from the measured crown and edge vertices.
  const xEdges = glass.filter((p) => Math.abs(p.x - cx) > halfW * 0.72 && Math.abs(p.y - cy) < halfH * 0.55);
  const yEdges = glass.filter((p) => Math.abs(p.y - cy) > halfH * 0.72 && Math.abs(p.x - cx) < halfW * 0.35);
  const fitDrop = (pts: Vector3[], axis: "x" | "y") => {
    if (!pts.length) return axis === "x" ? 0.011 : 0.001;
    let sum = 0;
    for (const p of pts) {
      const u = axis === "x" ? (p.x - cx) / halfW : (p.y - cy) / halfH;
      sum += (maxZ - p.z) / Math.max(0.25, u * u);
    }
    return Math.max(0, sum / pts.length);
  };
  const bulgeX = fitDrop(xEdges, "x");
  const bulgeY = fitDrop(yEdges, "y");
  const zCurve = (u: number, v: number) => maxZ - bulgeX * u * u - bulgeY * v * v;

  let residual = 0;
  for (const p of glass) {
    residual = Math.max(residual, p.z - zCurve((p.x - cx) / halfW, (p.y - cy) / halfH));
  }
  const clearance = residual + 0.0011;

  const w = halfW * 2 * 0.99;
  const h = halfH * 2 * 0.99;
  const geo = new PlaneGeometry(w, h, 16, 12);
  const gPos = geo.getAttribute("position");
  for (let i = 0; i < gPos.count; i++) {
    const lx = gPos.getX(i);
    const ly = gPos.getY(i);
    const u = lx / halfW;
    const v = ly / halfH;
    gPos.setXYZ(i, cx + lx, cy + ly, zCurve(u, v) + clearance);
  }
  geo.computeVertexNormals();

  const { ctx, texture } = makeCanvas(512, 384);
  const started = performance.now();
  const stateNow = () => {
    const now = new Date();
    const upMins = Math.floor((performance.now() - started) / 60_000);
    return { now, upMins, key: `${formatClock(now)}|${upMins}` };
  };

  let lastDraw = performance.now();
  let lastKey = "";
  const paint = () => {
    const { now, upMins, key } = stateNow();
    if (pvm.override) pvm.override(ctx, performance.now());
    else drawPvmStatus(ctx, now, upMins, pvmState);
    texture.needsUpdate = true;
    lastDraw = performance.now();
    lastKey = key;
  };
  // The tube, for features: change `state` and `repaint`, or take it over with `override`.
  const pvm: PvmScreen = { ctx, repaint: () => { paint(); onChange(); }, state: pvmState, override: null };
  crt.userData.pvm = pvm;
  paint();

  const material = new MeshStandardMaterial({
    name: "pvm_light",
    color: "#061108",
    map: texture,
    emissive: "#ffffff",
    emissiveMap: texture,
    emissiveIntensity: 0.92,
    roughness: 0.24,
    metalness: 0.04,
  });
  const screen = new Mesh(geo, material);
  screen.name = "crt-screen";
  screen.castShadow = false;
  screen.receiveShadow = false;
  crt.add(screen);

  const deskEl = document.getElementById("desk");
  const deskShowing = () => !document.hidden && Boolean(deskEl && !deskEl.hidden);
  const maybeUpdate = () => {
    if (!deskShowing() || pvm.override) return;
    if (performance.now() - lastDraw < 60_000) return;
    if (stateNow().key === lastKey) return;
    paint();
    onChange();
  };

  window.setInterval(maybeUpdate, 60_000);
  document.addEventListener("visibilitychange", maybeUpdate);
  if (deskEl) new MutationObserver(maybeUpdate).observe(deskEl, { attributes: true, attributeFilter: ["hidden"] });
}

// ── geometry merge helper (keeps strings, pins and LED quads in single draw calls) ─────────

export function mergeGeos(geos: BufferGeometry[]): BufferGeometry {
  const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new BufferGeometry();
  for (const attr of ["position", "normal", "uv", "color"] as const) {
    if (!flat.every((g) => Boolean(g.getAttribute(attr)))) continue;
    const itemSize = flat[0].getAttribute(attr).itemSize;
    const total = flat.reduce((n, g) => n + g.getAttribute(attr).count * itemSize, 0);
    const data = new Float32Array(total);
    let offset = 0;
    for (const g of flat) {
      const a = g.getAttribute(attr);
      for (let i = 0; i < a.count; i++) {
        for (let k = 0; k < itemSize; k++) data[offset++] = a.array[i * itemSize + k];
      }
    }
    out.setAttribute(attr, new Float32BufferAttribute(data, itemSize));
  }
  return out;
}

// ── postcards around the world map (Miller projection from scripts/world-map.mjs) ──────────

const MAP_W_PX = 4096;
const MAP_H_PX = 2048;
const MAP_TITLE_H = 114;
const MAP_BODY_H = MAP_H_PX - MAP_TITLE_H;
const LAT_NORTH = 84;
const LAT_SOUTH = -80;
const WALL_MAP_W = 1.12;
const WALL_MAP_H = 0.56;

const millerY = (phi: number) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * phi));
const MILLER_NORTH = millerY((LAT_NORTH * Math.PI) / 180);
const MILLER_SOUTH = millerY((LAT_SOUTH * Math.PI) / 180);

/** Projects `(lon, lat)` in degrees onto the `1.12 × 0.56 m` wall map's local `(x, y)`. */
export function projectMillerMap(lon: number, lat: number): [number, number] {
  const px = ((lon + 180) / 360) * MAP_W_PX;
  const clamped = Math.max(-89.9, Math.min(89.9, lat));
  const py = MAP_TITLE_H + ((MILLER_NORTH - millerY((clamped * Math.PI) / 180)) / (MILLER_NORTH - MILLER_SOUTH)) * MAP_BODY_H;
  const x = (px / MAP_W_PX - 0.5) * WALL_MAP_W;
  const y = (0.5 - py / MAP_H_PX) * WALL_MAP_H;
  return [x, y];
}

type PlaceCard = {
  place: string;
  lon: number;
  lat: number;
  cx: number;
  cy: number;
  rot: number;
  paint: (c: CanvasRenderingContext2D) => void;
};

const PLACE_CARDS: PlaceCard[] = [
  {
    place: "LA RÉUNION",
    lon: 55.53,
    lat: -21.11,
    cx: 0.395,
    cy: -0.246,
    rot: -0.05,
    paint: (c) => island(c, 0, 0, 220, 140),
  },
  {
    place: "GUYANE",
    lon: -53.2,
    lat: 3.95,
    cx: -0.373,
    cy: -0.246,
    rot: 0.05,
    paint: (g) => {
      g.fillStyle = "#a0d5bd";
      g.fillRect(0, 0, 220, 140);
      disk(g, 154, 41, 27, "#f6c45b");
      path(g, "M0 70Q40 30 96 74Q178 44 220 54V140H0", "#3e8b6c");
      path(g, "M0 83L45 60L97 79L135 74L188 84L220 55V140H0", "#005954");
      path(g, "M105 81Q185 86 116 99T143 140H44Q14 121 88 103T105 81", "#77c9cc");
      for (const x of [16, 40, 189, 210]) {
        g.save();
        g.translate(x, 136);
        g.rotate(x < 90 ? 0.14 : -0.15);
        path(g, "M-4 6V-70L-17 -85L-2 -77L12 -93L3 -68L5 6", charcoal);
        for (const [a, b] of [[-14, -90], [11, -95], [20, -82], [-3, -101]]) disk(g, a, b, 19, charcoal);
        g.restore();
      }
    },
  },
  {
    place: "NORMANDIE",
    lon: -0.85,
    lat: 49.15,
    cx: 0.195,
    cy: 0.262,
    rot: -0.04,
    paint: (g) => {
      g.fillStyle = "#f4ba89";
      g.fillRect(0, 0, 220, 140);
      disk(g, 175, 65, 27, cream);
      g.fillStyle = "#127683";
      g.fillRect(0, 86, 220, 54);
      path(g, "M0 28L62 32L85 47Q123 50 128 106H107Q96 58 74 110L0 120Z M144 97L149 53L158 102Z", cream);
      path(g, "M0 35L43 39L22 115L0 120Z M62 64L52 112L69 110Z M82 86Q100 60 107 106L100 105Q92 77 82 86 M142 101L149 57L146 101Z", "#6f8a93");
      path(g, "M0 24Q65 25 83 44L0 34Z", teal);
      path(g, "M38 118L96 112M115 108H175M91 128H159M169 122H210", cream, 2);
      path(g, "M99 22Q108 20 111 27Q115 21 124 22 M137 39Q143 38 145 43Q149 38 154 39", charcoal, 2);
    },
  },
  {
    place: "INDIANA",
    lon: -85.5,
    lat: 40.48,
    cx: -0.335,
    cy: 0.258,
    rot: -0.04,
    paint: (g) => {
      g.fillStyle = "#75bbce";
      g.fillRect(0, 0, 220, 140);
      disk(g, 47, 43, 23, cream);
      path(g, "M0 78Q40 67 86 76T220 70V140H0", teal);
      path(g, "M0 91L102 80L220 90V140H0", "#f6b32c");
      for (let i = 0; i < 14; i++) path(g, `M105 83L${-240 + i * 53} 155`, "#be6417", 4);
      path(g, "M96 56L122 30H164L190 56V86H96Z", vermilion);
      path(g, "M122 30H164L193 56H149Z M111 85V63H131V85", charcoal);
      path(g, "M92 57L122 28L150 57 M109 63L133 84M109 84L132 63", cream, 2);
    },
  },
  {
    place: "LONDON",
    lon: -0.13,
    lat: 51.51,
    cx: -0.16,
    cy: 0.262,
    rot: 0.04,
    paint: (g) => {
      g.fillStyle = "#a4bfcc";
      g.fillRect(0, 0, 220, 140);
      disk(g, 66, 48, 27, "#fbdf9e");
      path(g, "M0 69H84L93 54L100 69H152V55L163 34L176 55V69H220V140H0Z", "#766456");
      path(g, "M107 101V34H133V101M102 34L114 23L120 0L126 23L138 34 M0 87H220V140H0", charcoal);
      disk(g, 120, 48, 10, cream);
      path(g, "M120 40V48L126 51", charcoal, 2);
      for (let i = 0; i < 16; i++) {
        g.fillStyle = "#f4b45d";
        g.fillRect(6 + i * 13, 75, 4, 7);
      }
      g.fillStyle = vermilion;
      g.fillRect(34, 93, 87, 39);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = cream;
        g.fillRect(39 + 13 * i, 98, 9, 9);
        g.fillRect(39 + 13 * i, 113, 9, 9);
      }
      for (const x of [52, 103]) disk(g, x, 131, 7, charcoal);
    },
  },
  {
    place: "DALLAS",
    lon: -96.8,
    lat: 32.78,
    cx: -0.45,
    cy: 0.035,
    rot: -0.05,
    paint: (g) => dallas(g, 0, 0, 220, 140),
  },
];

function postcardTexture(card: PlaceCard) {
  return printTexture(240, 180, (g) => {
    g.save();
    g.translate(9, 9);
    g.beginPath();
    g.rect(0, 0, 222, 140);
    g.clip();
    card.paint(g);
    g.restore();
    g.textAlign = "center";
    type(g, card.place, 120, 171, 20, charcoal, grotesk);
  });
}

/** Reunion Tower, the green outline of Bank of America Plaza and the evening commute. */
export function dallas(g: Ink, x: number, y: number, w: number, h: number) {
  g.save();
  g.translate(x, y);
  g.scale(w / 220, h / 140);
  g.fillStyle = "#f2a151";
  g.fillRect(0, 0, 220, 140);
  disk(g, 66, 67, 38, "#ffeab2");
  path(g, "M0 78L20 72H100V60H124V48H146V68H195V53H208V64H220V140H0Z", "#ae4d32");
  path(g, "M0 80H17V66H33V87H51V79H80V68H91V55H103V83H113V30L126 13V73H132V44H145V67H156V19H179V69H191V43L211 64V86H220V140H0Z", charcoal);
  path(g, "M158 68V20H177V76", "#54cc9d", 2);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = "#ffda82";
    g.fillRect(163, 27 + i * 5, i % 3 ? 6 : 11, 1);
    if (i % 2) g.fillRect(136, 45 + i * 4, 6, 1);
  }
  path(g, "M56 100L60 41L64 100Z", charcoal);
  disk(g, 60, 39, 13, charcoal);
  for (let i = -2; i < 3; i++) {
    for (let j = -2; j < 3; j++) {
      if (i * i + j * j < 6) disk(g, 60 + i * 4.6, 39 + j * 4.5, 1.2, cream);
    }
  }
  path(g, "M0 106Q218 90 143 140 M0 111Q191 97 119 140", "#ef6828", 4);
  path(g, "M0 115Q176 102 103 140 M9 136Q194 84 220 94", "#ffcf70", 2);
  g.restore();
}

/**
 * Pins the six place postcards around the world map's edges (attached after `hang()` so the
 * `1.12 × 0.56 m` map keeps its exact scale), connecting each postcard pin to its place on the map.
 */
export function addMapPostcards(mapHolder: Object3D) {
  const cardW = 0.116;
  const cardH = 0.087;
  const pinOffsetY = 0.035;
  const cardGeo = new PlaneGeometry(cardW, cardH);
  const cardPinGeo = new SphereGeometry(0.0038, 10, 8);
  const pinMat = new MeshStandardMaterial({ color: "#b8412c", roughness: 0.42 });
  const stringMat = new MeshStandardMaterial({ color: "#b8412c", roughness: 0.85 });

  const mapPins: BufferGeometry[] = [];
  const strings: BufferGeometry[] = [];

  for (const card of PLACE_CARDS) {
    const pinX = card.cx;
    const pinY = card.cy + pinOffsetY;
    const [mapX, mapY] = projectMillerMap(card.lon, card.lat);

    // Pivot at the push-pin so clicking a postcard swings it gently on its pin.
    const group = new Group();
    group.name = `postcard:${card.place.toLowerCase()}`;
    group.position.set(pinX, pinY, 0.0048);
    group.rotation.z = card.rot;
    group.userData.hotspot = {
      kind: "swing",
      label: card.place,
      hint: PLACES[card.place] ?? "home, once",
    };

    const sheet = new Mesh(cardGeo, new MeshStandardMaterial({ map: postcardTexture(card), roughness: 0.9 }));
    sheet.position.set(0, -pinOffsetY, 0);
    const cardPin = new Mesh(cardPinGeo, pinMat);
    cardPin.position.set(0, 0, 0.0028);
    group.add(sheet, cardPin);
    mapHolder.add(group);

    // Pin on the map at the Miller-projected coordinates.
    const placePin = new SphereGeometry(0.0033, 10, 8);
    placePin.translate(mapX, mapY, 0.0038);
    mapPins.push(placePin);

    // Red twine with a gentle gravity sag between the two pins.
    const dist = Math.hypot(mapX - pinX, mapY - pinY);
    const sag = Math.min(0.016, dist * 0.06);
    const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const k = 4 * t * (1 - t);
      return new Vector3(
        pinX + (mapX - pinX) * t,
        pinY + (mapY - pinY) * t - sag * k,
        0.0056 + (0.0038 - 0.0056) * t + 0.001 * k,
      );
    });
    strings.push(new TubeGeometry(new CatmullRomCurve3(pts), 14, 0.00095, 5, false));
  }

  const pinsMesh = new Mesh(mergeGeos(mapPins), pinMat);
  pinsMesh.raycast = () => {};
  const stringsMesh = new Mesh(mergeGeos(strings), stringMat);
  stringsMesh.raycast = () => {};
  mapHolder.add(pinsMesh, stringsMesh);
}

// ── printed project notes ────────────────────────────────────────────────────────────────

const PAPER_DECAL = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } as const;

function storySpot(slug: string): Hotspot {
  const found = findFile(slug);
  return {
    kind: "paper",
    label: found?.node.project?.title ?? slug,
    hint: "read project",
    nav: true,
    command: found ? `cat ${display(found.path)}` : "projects",
  };
}

/** Gently bowed desk sheet (horizontal in X/Z, resting at y = 0 with subtle curl/crease). */
function deskSheetGeo(w: number, d: number, segX: number, segZ: number, heightAt: (u: number, v: number) => number) {
  const geo = new PlaneGeometry(w, d, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (w / 2); // -1..1
    const v = pos.getZ(i) / (d / 2); // -1..1
    pos.setY(i, Math.max(0, heightAt(u, v)));
  }
  geo.computeVertexNormals();
  return geo;
}

// The studio's stationery. Layout in logical points, rasterize once when entering
// the room. One shared tooth pattern, no full-page pixel reads or network assets.
type Ink = CanvasRenderingContext2D;
const charcoal = "#142932", vermilion = "#c6381e", cream = "#fff3d6", teal = "#00635e";
const grotesk = "Arial, Helvetica, sans-serif";
const mono = "Consolas, 'Courier New', monospace";
const pencil = "'Segoe Print', 'Bradley Hand', cursive";
let tooth: HTMLCanvasElement | undefined;

function randomSequence(seed: number) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
}

export function printTexture(w: number, h: number, paint: (g: Ink) => void, stock = cream) {
  const scale = compactTouch() ? 1.25 : 2;
  const { ctx: g, texture } = makeCanvas(Math.round(w * scale), Math.round(h * scale));
  g.scale(g.canvas.width / w, g.canvas.height / h);
  g.fillStyle = stock;
  g.fillRect(0, 0, w, h);
  g.save();
  paint(g);
  g.restore();
  if (!tooth) {
    tooth = document.createElement("canvas");
    tooth.width = tooth.height = 128;
    const tile = tooth.getContext("2d")!;
    const pixels = tile.createImageData(128, 128);
    const rnd = randomSequence(26);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const light = rnd() > 0.5;
      pixels.data.set(light ? [255, 247, 218, rnd() * 19] : [43, 24, 11, rnd() * 21], i);
    }
    tile.putImageData(pixels, 0, 0);
  }
  g.fillStyle = g.createPattern(tooth, "repeat")!;
  g.fillRect(0, 0, w, h);
  const edge = g.createLinearGradient(0, 0, w, h);
  edge.addColorStop(0, "#64391626");
  edge.addColorStop(0.22, "#f6cb7108");
  edge.addColorStop(0.68, "#fffefa00");
  edge.addColorStop(1, "#6a341020");
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "#49352060";
  g.strokeRect(0.5, 0.5, w - 1, h - 1);
  texture.anisotropy = 8;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}

function type(g: Ink, text: string, x: number, y: number, size: number, color = charcoal, font = mono, width = 1000) {
  g.fillStyle = color;
  g.font = `bold ${size}px ${font}`;
  g.fillText(text, x, y, width);
}

function disk(g: Ink, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 2 * Math.PI);
  g.fill();
}

function path(g: Ink, d: string, color: string, weight = 0) {
  if (weight) {
    g.lineWidth = weight;
    g.strokeStyle = color;
    g.stroke(new Path2D(d));
  } else {
    g.fillStyle = color;
    g.fill(new Path2D(d));
  }
}

/** Réunion in four ink layers. Reused as a tiny travel print and a test scene on the roll. */
export function island(g: Ink, x: number, y: number, w: number, h: number) {
  g.save();
  g.translate(x, y);
  g.scale(w / 400, h / 360);
  g.beginPath();
  g.rect(0, 0, 400, 360);
  g.clip();
  g.fillStyle = "#ffce88";
  g.fillRect(0, 0, 400, 360);
  disk(g, 276, 104, 69, "#f24c21");
  path(g, "M-6 85h95l-28 6H-6 M208 119h140l-24 4H215 M221 134h213v7H210 M30 55h120l-45 4H52", cream);
  path(g, "M0 184L39 155L62 159L113 112L138 142L173 169L206 128L228 138L279 170L347 135L408 189V254H0", "#b4402c");
  path(g, "M0 180L35 143L78 123L91 104L109 90L124 66L152 84L173 119L180 115L216 162L252 170L311 207L416 191V257H0", "#215658");
  path(g, "M124 66L152 84L173 119L180 115L216 162L251 170L300 207L224 181L193 163L195 174L142 104L155 136L125 101Z M120 82L100 136L43 175L88 133Z", "#ef9961");
  path(g, "M0 220L94 180L134 193L188 169L257 202L284 204L347 174L393 159L401 138V269H0", charcoal);
  g.fillStyle = "#14888b";
  g.fillRect(0, 231, 400, 130);
  const rnd = randomSequence(9);
  for (let i = 0; i < 130; i++) {
    g.fillStyle = i % 4 ? "#f7d581bb" : "#174f57";
    g.fillRect(rnd() * 400, 233 + rnd() * 125, 5 + rnd() * 55, 1 + rnd() * 2);
  }
  path(g, "M0 251Q48 282 106 275L163 314L225 343L430 380H0Z M340 347L375 313L402 309V360H306Z", charcoal);
  path(g, "M30 329Q66 240 67 174Q60 244 14 325", charcoal);
  for (const a of [-1, 1]) {
    g.save();
    g.translate(67, 177);
    g.scale(a, 1);
    for (let i = 0; i < 5; i++) {
      g.rotate(i ? 0.48 : -1.04);
      path(g, "M0 0Q45 -36 72 17L54 5L50 -3L51 4L31 -2L27 -7L28 -2Z", charcoal);
    }
    g.restore();
  }
  g.restore();
}

function deskPrint(slug: string, texture: CanvasTexture, w: number, d: number) {
  const geo = deskSheetGeo(w, d, 12, 10, (u, v) =>
    0.0006 * u ** 2 + 0.0026 * Math.max(0, u + v - 1) ** 2 + 0.0013 * Math.max(0, -v - 0.6));
  const mesh = new Mesh(geo, new MeshStandardMaterial({ map: texture, roughness: 0.93, ...PAPER_DECAL }));
  mesh.userData.hotspot = storySpot(slug);
  return mesh;
}

/** A contact print with film rebates and splats spilling out of the portal. */
export function splatRollPrint() {
  const texture = printTexture(480, 600, (g) => {
    type(g, "CJ   /   SPATIAL PHOTOGRAPHY", 25, 34, 17);
    type(g, "2026", 405, 34, 18, vermilion);
    type(g, "SplatRoll", 18, 119, 101, charcoal, grotesk, 437);
    g.fillStyle = charcoal;
    g.fillRect(22, 148, 436, 352);
    for (const x of [31, 437]) for (let i = 0; i < 11; i++) {
      g.fillStyle = cream;
      g.fillRect(x, 160 + i * 31, 12, 17);
    }
    island(g, 54, 162, 372, 323);
    g.save();
    g.beginPath();
    g.rect(54, 162, 372, 323);
    g.clip();
    const rnd = randomSequence(74);
    for (let i = 0; i < 830; i++) {
      const y = 160 + rnd() * 330;
      const x = 425 - rnd() ** 2 * (125 + 46 * Math.sin(y / 32));
      disk(g, x, y, 0.6 + 4 * rnd(), [charcoal, cream, "#f2632a", "#067775"][i % 4]);
    }
    path(g, "M172 434V301A68 68 0 0 1 308 301V434M154 434H326", charcoal, 10);
    path(g, "M172 434V301A68 68 0 0 1 308 301V434M154 434H326", cream, 6);
    g.restore();
    type(g, "01   /   LA RÉUNION", 24, 537, 23);
    type(g, "VIDEO  →  3D", 300, 537, 20, teal, mono, 150);
    g.translate(68, 585);
    g.rotate(-0.045);
    type(g, "Step back into the frame.", 0, 0, 25, "#213e86", pencil, 352);
  });
  return deskPrint("splatroll", texture, 0.156, 0.195);
}

/** Dye tests for the same sneaker, with the heel badge protected in every pass. */
export function dyeDropProof() {
  const texture = printTexture(448, 560, (g) => {
    type(g, "DyeDrop", 18, 86, 100, charcoal, grotesk, 404);
    type(g, "COLOR PROOF  /  OKLab   •   CJ 2026", 22, 122, 18, teal, mono, 407);
    for (const [i, ink] of ["#df4020", "#037870", "#373c89"].entries()) {
      g.save();
      g.translate(22, 140 + i * 125);
      g.fillStyle = ink;
      g.fillRect(0, 0, 404, 116);
      type(g, "0" + (i + 1), 12, 35, 28, cream);
      g.translate(77, 3);
      g.lineJoin = "round";
      const shoe = new Path2D("M10 73L21 18Q26 5 38 17Q67 42 92 10L105 6L162 53Q177 63 213 64Q247 68 247 84L238 94L17 98Z");
      g.fillStyle = cream;
      g.fill(shoe);
      g.lineWidth = 4;
      g.strokeStyle = charcoal;
      g.stroke(shoe);
      path(g, "M19 70L27 25Q51 47 76 34L96 20L144 56L177 68L188 78L54 71Z", ink);
      path(g, "M18 69L39 45L75 51L100 33L150 67L116 57L91 70L78 62L58 72Z", charcoal);
      path(g, "M13 75C97 63 145 94 245 80L248 92Q195 108 135 98H18L9 89Z", cream);
      path(g, "M13 75C97 63 145 94 245 80L248 92Q195 108 135 98H18L9 89Z", charcoal, 4);
      for (let j = 0; j < 5; j++) {
        path(g, `M${94 + j * 10} ${29 + j * 7}l15 -11`, charcoal, 4);
        path(g, `M${34 + j * 16} 90l-4 8`, charcoal, 3);
      }
      disk(g, 41, 53, 9, "#ffbe2b");
      disk(g, 41, 53, 4, charcoal);
      g.restore();
    }
    type(g, "LOCK     HEEL BADGE", 22, 541, 18);
    type(g, "3DGS   /   SPZ", 270, 541, 18, teal);
  });
  return deskPrint("dyedrop", texture, 0.12, 0.15);
}

/** A perforated match ticket. The overturned goal is crossed off in red pencil. */
export function punditTicket() {
  const texture = printTexture(576, 218, (g) => {
    g.fillStyle = teal;
    g.fillRect(0, 0, 576, 43);
    type(g, "LIVE COMMENTARY     /     EN  +  ES", 17, 29, 21, cream, mono, 387);
    type(g, "PUNDIT", 12, 138, 106, charcoal, grotesk, 395);
    type(g, "GOAL  67'", 18, 189, 28);
    path(g, "M14 190L179 162M30 169L169 192", vermilion, 4);
    type(g, "VAR  /  REVERSED", 184, 189, 23, vermilion, mono, 220);
    g.fillStyle = "#f4b543";
    g.fillRect(428, 0, 148, 218);
    g.setLineDash([7, 5]);
    path(g, "M428 0V218", charcoal, 2);
    g.setLineDash([]);
    type(g, "CJ  026", 449, 34, 25);
    disk(g, 502, 107, 53, charcoal);
    disk(g, 502, 107, 49, cream);
    g.translate(502, 107);
    for (let i = 0; i < 5; i++) {
      path(g, "M0 0L-16 -10L0 -19L16 -10ZM-15 -47L0 -33L15 -47Q0 -55 -15 -47", charcoal);
      path(g, "M0 -15V-45", charcoal, 3);
      g.rotate(2 * Math.PI / 5);
    }
    g.fillStyle = charcoal;
    for (let i = -50; i <= 50; i += 5) g.fillRect(i, 72, i % 3 === 0 ? 4 : 2, 22);
  });
  return deskPrint("pundit", texture, 0.164, 0.062);
}

/** Green-bar fanfold, with a reviewer's example search and a missing answer. */
export function gapFinderListing() {
  const texture = printTexture(600, 448, (g) => {
    for (let i = 0; i < 12; i++) {
      g.fillStyle = "#b1cfb4";
      g.fillRect(42, 11 + 36 * i, 516, 18);
      for (const x of [20, 580]) {
        disk(g, x, 24 + 36 * i, 8, "#c8ac81");
        disk(g, x, 23 + 36 * i, 7, "#523925");
      }
    }
    g.setLineDash([5, 4]);
    path(g, "M40 0V448M560 0V448M0 224H600", "#917f63", 1.4);
    g.setLineDash([]);
    type(g, "CJ  /  DOCS INDEX         SAMPLE QUERY", 56, 51, 20, teal);
    type(g, "Content Gap", 52, 134, 85, charcoal, grotesk, 488);
    type(g, "Finder", 52, 209, 85, charcoal, grotesk, 360);
    type(g, "Q    Can I pause my plan?", 56, 273, 29);
    type(g, "HIT  Cancel a subscription", 56, 314, 29);
    type(g, "GAP  Pause vs. cancel", 56, 360, 30, vermilion);
    type(g, "EMBED  >  RERANK  >  REVIEW", 56, 413, 22, teal);
    g.translate(418, 183);
    g.rotate(-0.16);
    g.strokeStyle = vermilion;
    g.lineWidth = 4;
    g.strokeRect(-82, -29, 171, 60);
    type(g, "CHECK", -71, 16, 46, vermilion);
  }, "#f3f1da");
  return deskPrint("content-gap-finder", texture, 0.182, 0.136);
}

/** Rehearsal cue, evidence sheet and pin share one texture atlas and draw call. */
export function demoTwinCue() {
  const texture = printTexture(720, 600, (g) => {
    g.fillStyle = "#143e67";
    g.fillRect(0, 0, 360, 600);
    type(g, "Demo", 18, 103, 97, cream, grotesk, 280);
    type(g, "Twin", 18, 186, 98, cream, grotesk, 280);
    type(g, "REHEARSAL   /   CJ 26", 24, 228, 21, "#f8b646", mono, 292);
    for (let i = 0; i < 3; i++) {
      const y = 267 + 105 * i;
      g.strokeStyle = "#f7edd4";
      g.lineWidth = 2;
      g.strokeRect(23, y, 220, 80);
      for (let j = 0; j < 3; j++) disk(g, 34 + 10 * j, y + 10, 3, cream);
      path(g, `M23 ${y + 19}H243`, cream, 2);
      type(g, ["01  SPEAK", "02  CLICK", "03  VERIFY"][i], 35, y + 60, 24, cream);
    }
    disk(g, 670, 47, 38, vermilion);
    g.translate(366, 91);
    for (let i = 0; i < 15; i++) {
      g.fillStyle = "#a1b8b3";
      g.fillRect(0, 35 + i * 33, 350, 1);
    }
    type(g, "TEST  01", 54, 62, 47, charcoal);
    type(g, "“Show evidence”", 21, 123, 27, "#203e80", pencil, 302);
    type(g, "Click received", 23, 188, 29);
    type(g, "Dialog missing", 23, 222, 29);
    g.strokeStyle = vermilion;
    g.lineWidth = 5;
    g.strokeRect(24, 263, 302, 103);
    type(g, "HOLD", 42, 341, 83, vermilion, grotesk, 260);
    type(g, "Wait for proof.", 25, 448, 29, "#203e80", pencil, 293);
  });
  const tile = (geo: BufferGeometry, x: number, y: number, w: number, h: number) => {
    const uv = geo.getAttribute("uv");
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (x + uv.getX(i) * w) / 720, 1 - (y + (1 - uv.getY(i)) * h) / 600);
    return geo;
  };
  const cues = tile(new PlaneGeometry(0.115, 0.195), 2, 2, 355, 596);
  cues.rotateZ(0.055).translate(-0.04, 0, 0);
  const check = tile(new PlaneGeometry(0.108, 0.157), 368, 94, 350, 504);
  check.rotateZ(-0.065).translate(0.044, -0.018, 0.0022);
  const pin = tile(new SphereGeometry(0.0048, 12, 8), 651, 28, 38, 38);
  pin.translate(0, 0.052, 0.005);
  const mesh = new Mesh(mergeGeos([cues, check, pin]), new MeshStandardMaterial({ map: texture, roughness: 0.92 }));
  mesh.userData.hotspot = storySpot("demo-twin");
  return mesh;
}

// ── small life: tiny link/power LEDs on the home-lab rack switch ───────────────────────────

/**
 * Fits a single merged vertex-coloured LED mesh onto the front panel of the 8-port rack switch:
 * power on the left bezel plus a handful of active RJ45 link/activity tabs (static, zero idle draws).
 */
export type SwitchPorts = { ports: Vector3[]; out: Vector3 };

export function addSwitchLeds(sw: Object3D): SwitchPorts | null {
  sw.updateMatrixWorld(true);
  const invSw = sw.matrixWorld.clone().invert();
  const localBox = new Box3();
  const v = new Vector3();

  sw.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const mat = m.material as MeshStandardMaterial;
    if (mat?.transparent) return;
    const pos = m.geometry.getAttribute("position");
    if (!pos) return;
    const toSw = invSw.clone().multiply(m.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      localBox.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(toSw));
    }
  });
  if (localBox.isEmpty()) return null;

  const w = localBox.max.x - localBox.min.x; // 0.24 m across the 8-port bezel
  const h = localBox.max.y - localBox.min.y; // 0.0373 m tall
  const frontZ = localBox.max.z;

  // Soft 64×64 diode glow sprite: crisp pill core with a subtle optical halo on the dark bezel.
  const { ctx: g, texture } = makeCanvas(64, 64);
  g.fillStyle = "#000000";
  g.fillRect(0, 0, 64, 64);
  const halo = g.createRadialGradient(32, 32, 3, 32, 32, 30);
  halo.addColorStop(0, "rgba(255, 255, 255, 1)");
  halo.addColorStop(0.32, "rgba(255, 255, 255, 0.88)");
  halo.addColorStop(0.62, "rgba(255, 255, 255, 0.22)");
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  g.fillStyle = halo;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.roundRect(21, 23, 22, 18, 5);
  g.fill();

  // Port pitch and RJ45 shield LED lenses on the TP-Link TL-SG108E front bezel.
  const port8Center = localBox.min.x + w * 0.8495;
  const portPitch = w * 0.10225;
  const portCenter = (port1To8: number) => port8Center - (8 - port1To8) * portPitch;
  const leftTab = -w * 0.029;
  const rightTab = w * 0.029;
  const tabY = localBox.min.y + h * 0.715;

  const leds: { x: number; y: number; hex: string; sx?: number; sy?: number; act?: boolean }[] = [
    // Left-bezel power LED inside its recessed window above "Power"
    { x: localBox.min.x + w * 0.05, y: localBox.min.y + h * 0.375, hex: "#5ce87e", sx: 0.0036, sy: 0.003 },
    // Port 1 (uplink): link + act
    { x: portCenter(1) + leftTab, y: tabY, hex: "#72f592" },
    { x: portCenter(1) + rightTab, y: tabY, hex: "#52d974", act: true },
    // Port 2 (NAS): link + act
    { x: portCenter(2) + leftTab, y: tabY, hex: "#72f592" },
    { x: portCenter(2) + rightTab, y: tabY, hex: "#52d974", act: true },
    // Port 4 (the Pis): link + act
    { x: portCenter(4) + leftTab, y: tabY, hex: "#72f592" },
    { x: portCenter(4) + rightTab, y: tabY, hex: "#52d974", act: true },
    // Port 5 (lab monitor / 100M): amber link
    { x: portCenter(5) + leftTab, y: tabY, hex: "#ffb845" },
    // Port 7 (desk): link + act
    { x: portCenter(7) + leftTab, y: tabY, hex: "#72f592" },
    { x: portCenter(7) + rightTab, y: tabY, hex: "#52d974", act: true },
  ];

  const quads: BufferGeometry[] = leds.map((led) => {
    const q = new PlaneGeometry(led.sx ?? 0.0042, led.sy ?? 0.0033);
    q.translate(led.x, led.y, frontZ + 0.00045);
    const c = new Color(led.hex);
    const count = q.getAttribute("position").count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    q.setAttribute("color", new Float32BufferAttribute(cols, 3));
    return q;
  });

  const merged = mergeGeos(quads);

  const mat = new MeshBasicMaterial({
    map: texture,
    vertexColors: true,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(merged, mat);
  mesh.name = "switch_leds";
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.raycast = () => {};
  sw.add(mesh);

  // The activity lights flicker on the heartbeat: each quad's four vertices get the same brightness.
  const colour = merged.getAttribute("color") as Float32BufferAttribute;
  const base = (colour.array as Float32Array).slice();
  const perLed = colour.count / leds.length;
  const acts = leds.map((l, i) => (l.act ? i : -1)).filter((i) => i >= 0);
  pulses.add(() => {
    for (const i of acts) {
      const k = Math.random() < 0.55 ? 1 : 0.1 + Math.random() * 0.25;
      for (let v = 0; v < perLed; v++) {
        const o = (i * perLed + v) * 3;
        colour.setXYZ(i * perLed + v, base[o] * k, base[o + 1] * k, base[o + 2] * k);
      }
    }
    colour.needsUpdate = true;
  });

  // Where a cable plugs in: the lit ports, just below their lights, in the switch's own space.
  const portY = localBox.min.y + h * 0.42;
  return { ports: [1, 2, 4, 5, 7].map((p) => new Vector3(portCenter(p), portY, frontZ)), out: new Vector3(0, 0, 1) };
}
