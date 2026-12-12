// Everything you can touch in the seven bays around the radio desk: the wheelhouse, the cot, the
// grow rack and bench, the mess, the galley, the life-support locker, the washroom and the airlock.
//
// The bay files are merged by room and finish ("cab__alloy" is every steel part of the cab), and the
// salvage arrives later as separate files in several detail tiers. So a hotspot here is a recipe:
// which meshes, and which box of them in deck metres. `bay()` and `fitting()` cut those triangles
// into their own meshes as each file mounts, hang them from a pivot at the hinge or the base, and
// tag the result. A tier swap runs the same recipe on the new file; state lives here, not on a mesh.
//
// interact.ts only sees `kind: "cabin"` and calls `read()` for the hover label and `act()` on a
// click. Powered things read the cabin supply, so the air-gap breaker and a blackout hold them off.
import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Sphere,
  Sprite,
  SpriteMaterial,
  Vector3,
  type InstancedMesh,
  type MeshStandardMaterial,
  type Object3D,
  type PointLight,
  type SpotLight,
} from 'three';
import { setMachineTrim } from './cabin-acoustics';
import type { CabinStation } from './cabin-stations';
import type { ActionCtx } from './features/types';
import type { Hotspot } from './interact';
import { growLights, type GrowLights } from './port-grow';

/** What interact.ts finds in `userData.hotspot` on a cabin part. */
export type CabinHotspot = Hotspot & {
  kind: 'cabin';
  id: string;
  /** The live hover label and what a click will do. */
  read(): [string, string | undefined];
  act(ctx: ActionCtx): void;
};

type Box6 = [number, number, number, number, number, number];
type Axis = 'x' | 'y' | 'z';
type Move =
  | { kind: 'nudge'; amount?: number }
  | { kind: 'hop'; height?: number }
  | { kind: 'rock'; axis: Axis; amount?: number }
  | { kind: 'swing'; axis: Axis; amount?: number }
  | { kind: 'pat' }
  | { kind: 'tap'; axis: Axis }
  | { kind: 'pull'; axis: Axis; angle: number }
  | { kind: 'turn'; axis: Axis; angle: number };

/** One mounted copy of a hotspot: a bay has one, a fitting has one per detail tier. */
type Part = { spec: Spec; holder: Group; pivot: Group; from: Group };

type Source = {
  /** A bay file, or a streamed fitting (period-salvage.ts slot key). */
  bay?: CabinStation;
  fitting?: string;
  /** Bay meshes by the room before "__"; fitting meshes by node name. Omitted: the whole file. */
  from?: string[];
  /** Only the triangles inside these boxes (deck metres). Omitted: the whole meshes. */
  boxes?: Box6[];
  /** Different cuts per finish where two parts share a boundary. */
  cut?: (mesh: Mesh, root: Group) => Mesh | null;
  /** Part of the hotspot that stays put while the rest moves (a lever's pedestal). */
  still?: Box6[];
  /** Where it turns or rests: the bottom or top of its box, or a point in deck metres. */
  pivot?: 'base' | 'top' | [number, number, number];
};

type Spec = {
  id: string;
  label: string;
  hint: string | (() => string);
  at: Source[];
  cue?: string;
  volume?: number;
  move?: Move;
  /** Captions, one per click in turn: "Thing · state". */
  say?: string[] | (() => string);
  /** Needs the cabin supply; the string is the caption while it is dead. */
  powered?: string;
  /** Show the floating hover tooltip (stateful switches, utilities, and live instruments only). */
  tooltip?: boolean;
  /** Replaces the default cue, caption and motion. */
  act?: (ctx: ActionCtx, part: Part) => void | Promise<void>;
  /**
   * A copy just mounted (a bay loaded, a detail tier streamed in): bring it to the current state.
   * It arrives as authored, lit; leave that alone, since a blackout may be holding the lights down.
   */
  mounted?: (part: Part) => void;
};

const wobble = (t: number, freq: number, decay: number) => Math.sin(t * Math.PI * 2 * freq) * Math.exp(-decay * t);
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const pause = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** GLTFLoader writes a node name without its spaces and dots, and numbers the parts of a split mesh. */
const nodeName = (name: string) => name.replace(/\s/g, '_').replace(/[[\].:/]/g, '');
const isNode = (object: Object3D, names: string[]) =>
  names.some((name) => object.name === nodeName(name) || object.name.startsWith(nodeName(name) + '_'));

const point = new Vector3();
const toFrame = new Matrix4();
const fromFrame = new Matrix4();

/**
 * Cuts the triangles of `mesh` whose corners all sit inside `boxes` (metres in `frame`) into a mesh
 * of their own. Both meshes keep the same vertex buffers, material and name; only the index is new.
 * Returns the mesh itself when every triangle is inside.
 */
function carve(mesh: Mesh, frame: Object3D, boxes: Box6[] | undefined): Mesh | null {
  if (!boxes) return mesh;
  const geometry = mesh.geometry as BufferGeometry;
  const position = geometry.getAttribute('position');
  if (!position) return null;
  toFrame.multiplyMatrices(fromFrame.copy(frame.matrixWorld).invert(), mesh.matrixWorld);
  const inside = new Uint8Array(position.count);
  let any = false;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(toFrame);
    for (const b of boxes) {
      if (point.x < b[0] || point.y < b[1] || point.z < b[2] || point.x > b[3] || point.y > b[4] || point.z > b[5]) continue;
      inside[i] = 1;
      any = true;
      break;
    }
  }
  if (!any) return null;
  const index = geometry.index;
  const corners = index ? index.count : position.count;
  const at = (i: number) => (index ? index.getX(i) : i);
  const take: number[] = [];
  const keep: number[] = [];
  for (let i = 0; i < corners; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    (inside[a] && inside[b] && inside[c] ? take : keep).push(a, b, c);
  }
  if (!take.length) return null;
  if (!keep.length) return mesh;
  const Index = position.count > 65535 ? Uint32Array : Uint16Array;
  const cut = new BufferGeometry();
  for (const name of Object.keys(geometry.attributes)) cut.setAttribute(name, geometry.attributes[name]);
  // The shared vertices still span the whole room: give each side its own tight bounds, so the
  // label, the frustum test and the bulkhead occlusion all see the part and not the bay.
  for (const [side, corners] of [[cut, take], [geometry, keep]] as const) {
    side.setIndex(new BufferAttribute(new Index(corners), 1));
    const bounds = new Box3();
    for (const i of corners) bounds.expandByPoint(point.fromBufferAttribute(position, i));
    side.boundingBox = bounds;
    side.boundingSphere = bounds.getBoundingSphere(new Sphere());
  }
  const piece = new Mesh(cut, mesh.material);
  piece.name = mesh.name;
  piece.position.copy(mesh.position);
  piece.quaternion.copy(mesh.quaternion);
  piece.scale.copy(mesh.scale);
  piece.castShadow = mesh.castShadow;
  piece.receiveShadow = mesh.receiveShadow;
  piece.layers.mask = mesh.layers.mask;
  mesh.parent!.add(piece);
  piece.updateWorldMatrix(true, false);
  return piece;
}

/**
 * A few salvage files are authored alpha-blended, and the hover rim (interact.ts) skips blended
 * meshes because decals would light up as squares. Flag solid blended salvage shapes so the rim
 * includes them without adding permanent unseen draw calls.
 */
function markSolidRim(mesh: Mesh) {
  const material = mesh.material as MeshStandardMaterial;
  if (!material.transparent || mesh.name === 'Robotics glass' || !(mesh.geometry as BufferGeometry).getAttribute('normal')) return;
  mesh.userData.solidRim = true;
}

let halo: CanvasTexture | undefined;
/** A lit lens: a bright disc and a soft bloom around it, facing +z of the group. Never raycast. */
function lens(radius: number, color: number, gain: number, spill = false) {
  if (!halo) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d')!;
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.25, 'rgba(255,255,255,.42)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    halo = new CanvasTexture(canvas);
  }
  const glow = new Group();
  // Tone mapped, unlike the rack's LEDs: a blackout (desk.ts) hides those and leaves these alone.
  // A battery torch and a gas flame are not on the cabin supply.
  const material = (map?: CanvasTexture) => new MeshBasicMaterial({
    color: new Color(color).multiplyScalar(gain), ...(map && { map }), transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const disc = new Mesh(new CircleGeometry(radius, 20), material());
  const bloom = new Mesh(new PlaneGeometry(radius * 7, radius * 7), material(halo));
  bloom.position.z = 0.002;
  for (const mesh of [disc, bloom]) {
    mesh.raycast = () => {};
    mesh.renderOrder = 3;
    glow.add(mesh);
  }
  if (spill) {
    // A lens that points along a wall is edge-on from the aisle: this much of it turns to face you.
    const around = new Sprite(new SpriteMaterial({
      color: new Color(color).multiplyScalar(gain * 0.6), map: halo, transparent: true, depthWrite: false, blending: AdditiveBlending,
    }));
    around.scale.setScalar(radius * 5);
    around.position.z = 0.004;
    around.raycast = () => {};
    around.renderOrder = 3;
    glow.add(around);
  }
  glow.visible = false;
  return glow;
}

/** A gas ring burning: a blue crown with a little yellow in the tips, seen from above. */
function flame(radius: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const ring = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  ring.addColorStop(0, 'rgba(60,110,255,0)');
  ring.addColorStop(0.5, 'rgba(60,110,255,0)');
  ring.addColorStop(0.66, 'rgba(70,130,255,.95)');
  ring.addColorStop(0.8, 'rgba(120,170,255,.55)');
  ring.addColorStop(0.9, 'rgba(255,190,110,.3)');
  ring.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = ring;
  g.fillRect(0, 0, 128, 128);
  // the ports: the crown is beads of flame, not a neon tube
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    g.beginPath();
    g.moveTo(64, 64);
    g.arc(64, 64, 66, a - 0.035, a + 0.035);
    g.fill();
  }
  const mesh = new Mesh(
    new PlaneGeometry(radius * 2, radius * 2),
    new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: new Color(0xffffff).multiplyScalar(3),
      transparent: true, depthWrite: false, blending: AdditiveBlending }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.raycast = () => {};
  mesh.renderOrder = 3;
  mesh.visible = false;
  return mesh;
}

export function cabinInteractions(deck: Group, request: () => void) {
  // ── the supply, and what is switched on ────────────────────────────────────────────
  const light = <T extends PointLight | SpotLight>(name: string, nominal: number) => {
    const found = deck.getObjectByName(name) as T | undefined;
    // The level it was built with. It reads 0 if this starts during a blackout.
    if (found) found.userData.cabinLevel ??= found.intensity || nominal;
    return found;
  };
  const pilot = light<PointLight>('Aft threshold pilot', 0.25);
  const messLight = light<PointLight>('Mess clamp lamp', 0.46);
  const growLight = light<PointLight>('Grow strips', 0.56);
  const benchLight = light<SpotLight>('Bench task lamp', 0.18);
  /** The breaker is closed and no blackout is running: desk.ts dims the threshold pilot in both. */
  const supply = () => !pilot || pilot.intensity > 0.2;

  const on = { grow: true, bench: true, mess: true, pump: true, burner: false, gas: true, torch: false, cot: false, headlamp: false };
  let rack: GrowLights | undefined;
  /** Watts on the inverter, for the readouts. With the breaker open only the pilot and heater pad draw. */
  const load = () => (supply() ? 184 + (on.grow ? 96 : 0) + (on.pump ? 38 : 0) + (on.mess ? 7 : 0) + (on.bench ? 9 : 0) : 9);

  // ── captions: one line on the strip under the view, handed back after a moment ─────
  let captionTimer = 0;
  function caption(ctx: ActionCtx, text: string) {
    const desk = ctx.desk();
    if (!desk) return;
    desk.holdCaption(text);
    window.clearTimeout(captionTimer);
    captionTimer = window.setTimeout(() => desk.holdCaption(null, text), 3600);
  }
  const turn = new Map<string, number>();
  function line(spec: Spec) {
    if (!spec.say) return spec.label;
    if (typeof spec.say === 'function') return spec.say();
    const i = turn.get(spec.id) ?? 0;
    turn.set(spec.id, i + 1);
    return spec.say[i % spec.say.length];
  }

  // ── motions: each one leaves the part exactly where it found it ────────────────────
  function move(ctx: ActionCtx, part: Part, how: Move): Promise<void> {
    const x = part.pivot;
    const rest = { p: x.position.clone(), r: x.rotation.clone(), s: x.scale.clone() };
    const done = () => {
      x.position.copy(rest.p);
      x.rotation.copy(rest.r);
      x.scale.copy(rest.s);
    };
    switch (how.kind) {
      case 'nudge':
        return ctx.motions.wiggle(x, how.amount ?? 0.06);
      case 'hop':
        return ctx.motions.hop(x, how.height ?? 0.018, 480);
      case 'rock': {
        const a = how.amount ?? 0.07;
        return ctx.animate(900, (t) => {
          x.rotation[how.axis] = rest.r[how.axis] + a * wobble(t, 2.2, 4.2);
          x.position.y = rest.p.y + 0.003 * Math.max(0, Math.sin(t * Math.PI * 2.2)) * (1 - t);
        }).then(done);
      }
      case 'swing': {
        const a = how.amount ?? 0.07;
        return ctx.animate(1500, (t) => (x.rotation[how.axis] = rest.r[how.axis] + a * wobble(t, 1.5, 2.6))).then(done);
      }
      case 'pat':
        // soft things give under a hand and come back slowly
        return ctx.animate(620, (t) => {
          const k = Math.sin(Math.min(1, t * 1.6) * Math.PI) * (1 - t) ** 0.5;
          x.scale.set(rest.s.x * (1 + 0.012 * k), rest.s.y * (1 - 0.045 * k), rest.s.z * (1 + 0.012 * k));
        }).then(done);
      case 'tap':
        return ctx.animate(420, (t) => (x.position[how.axis] = rest.p[how.axis] + 0.0025 * wobble(t, 3.5, 5))).then(done);
      case 'pull':
        // hauled over against the linkage, held, then let back onto its stop
        return ctx.animate(1050, (t) => {
          const k = t < 0.36 ? ease(t / 0.36) : t < 0.58 ? 1 : 1 - ease((t - 0.58) / 0.42) + 0.06 * wobble((t - 0.58) / 0.42, 3, 5);
          x.rotation[how.axis] = rest.r[how.axis] + how.angle * k;
        }).then(done);
      case 'turn':
        return ctx.animate(760, (t) => {
          const k = t < 0.45 ? ease(t / 0.45) : 1 - ease((t - 0.45) / 0.55);
          x.rotation[how.axis] = rest.r[how.axis] + how.angle * k;
        }).then(done);
    }
  }

  /** A filament or a tube coming up to `level` (0 or 1) through `apply`. */
  async function fade(ctx: ActionCtx, to: number, apply: (k: number) => void, strike = false) {
    const from = 1 - to;
    if (to && strike) {
      // a fluorescent start: two false strikes before the arc holds
      await ctx.animate(520, (t) => apply(t < 0.2 ? 0.5 : t < 0.32 ? 0.05 : t < 0.48 ? 0.7 : t < 0.6 ? 0.12 : 0.6 + 0.4 * ((t - 0.6) / 0.4)));
    } else {
      await ctx.animate(to ? 200 : 150, (t) => apply(from + (to - from) * (to ? 1 - (1 - t) ** 2 : t * t)));
    }
    apply(to);
    ctx.relight();
  }

  const parts = new Map<string, Set<Part>>();
  const each = (id: string, fn: (part: Part) => void) => parts.get(id)?.forEach(fn);
  const named = (part: Part, name: string) => {
    let found: Mesh | undefined;
    part.holder.traverse((o) => {
      if (!found && (o as Mesh).isMesh && (o.name === name || isNode(o, [name]))) found = o as Mesh;
    });
    return found;
  };
  const glowOf = (part: Part) => part.pivot.userData.glow as Object3D | undefined;
  /** Sets the bulb material of every mounted copy; each tier of a fitting has its own. */
  const emit = (id: string, name: string, level: number, full: number) =>
    each(id, (part) => {
      const bulb = named(part, name)?.material as MeshStandardMaterial | undefined;
      if (bulb?.emissive) bulb.emissiveIntensity = full * level;
    });

  function growLevel(k: number) {
    rack?.set(k);
    // In the playable cabin the rack's own pools are parked: one reserved deck light carries them.
    if (growLight) growLight.intensity = growLight.userData.cabinLevel * k;
  }
  function benchLevel(k: number) {
    if (benchLight) benchLight.intensity = benchLight.userData.cabinLevel * k;
    emit('bench-lamp', 'Robotics diffuser', k, 1.35);
  }
  function messLevel(k: number) {
    if (messLight) messLight.intensity = messLight.userData.cabinLevel * k;
    emit('mess-lamp', 'reading-bulb__paint', k, 1.1);
  }

  /** A switch on the cabin supply: what it reads, and what happens when it's thrown. */
  const toggle = (key: 'grow' | 'bench' | 'mess', level: (k: number) => void, o: {
    on: string; off: string; cueOn: string; cueOff: string; strike?: boolean; then?: (lit: boolean) => void;
  }) => async (ctx: ActionCtx, part: Part) => {
    const lit = (on[key] = !on[key]);
    ctx.sfx(lit ? o.cueOn : o.cueOff, part.holder);
    caption(ctx, lit ? o.on : o.off);
    o.then?.(lit);
    await fade(ctx, lit ? 1 : 0, level, o.strike);
  };

  /** A battery lamp: a lens that glows, with no light of its own to recompile the cabin for. */
  const battery = (key: 'torch' | 'cot' | 'headlamp', lit: string, dark: string) => (ctx: ActionCtx, part: Part) => {
    on[key] = !on[key];
    ctx.sfx(on[key] ? 'lampOn' : 'switch', part.holder, 0.8);
    caption(ctx, on[key] ? lit : dark);
    each(part.spec.id, (copy) => {
      const glow = glowOf(copy);
      if (glow) glow.visible = on[key];
    });
    void move(ctx, part, { kind: 'tap', axis: 'y' });
    request();
  };
  /** Fixes a glow to a part. `place` works in the file's own metres; the glow then rides the pivot. */
  function fix(part: Part, glow: Object3D, lit: boolean) {
    part.from.add(glow);
    glow.updateWorldMatrix(true, false);
    part.pivot.attach(glow);
    glow.visible = lit;
    part.pivot.userData.glow = glow;
  }
  const glowing = (key: 'torch' | 'cot' | 'headlamp', place: (part: Part, glow: Group) => void, radius: number, spill = false) => (part: Part) => {
    const glow = lens(radius, 0xfff0d2, 2.6, spill);
    place(part, glow);
    fix(part, glow, on[key]);
  };
  const switched = (key: keyof typeof on) => () => (on[key] ? 'switch off' : 'switch on');

  // ── the grow trays: the crops are instanced, so a rustle moves instances, not a mesh ──
  const leaf = new Matrix4();
  const sway = new Matrix4();
  const lean = new Quaternion();
  const axisOf = new Vector3();
  const one = new Vector3(1, 1, 1);
  async function rustle(ctx: ActionCtx, part: Part) {
    const crops = rack?.crops ?? [];
    const frame = crops[0]?.parent;
    if (!frame) return;
    // which tray was touched, in the rack's own metres: the outer two are chard, the middle is cress
    const at = frame.worldToLocal(ctx.hit.point.clone());
    const cress = at.x > 0.79 && at.x < 1.33;
    const upper = at.y > 1.0;
    const centre = cress ? 1.06 : at.x <= 0.79 ? 0.52 : 1.6;
    const crop = crops[cress ? 1 : 0]; // grow-trays.ts plants the chard first
    ctx.sfx('foliage', part.holder);
    caption(ctx, cress
      ? (upper ? 'Cress · upper tray · bolting — leave it, save the seed' : 'Cress · lower tray · nine days from seed · cut Thursday')
      : (upper ? 'Chard · upper tray · second cut in 14 days' : 'Chard · lower tray · outer leaves only, the crown keeps giving'));
    if (!crop || reduced()) return;
    const touched: { i: number; home: Matrix4; phase: number }[] = [];
    for (let i = 0; i < crop.count; i++) {
      crop.getMatrixAt(i, leaf);
      point.setFromMatrixPosition(leaf);
      if (Math.abs(point.x - centre) < 0.28 && point.y > 1.0 === upper) touched.push({ i, home: leaf.clone(), phase: i * 1.7 });
    }
    await ctx.animate(1100, (t) => {
      for (const { i, home, phase } of touched) {
        // each plant leans from its own crown, a little out of step with its neighbours
        point.setFromMatrixPosition(home);
        point.y -= 0.09;
        lean.setFromAxisAngle(axisOf.set(Math.cos(phase), 0, Math.sin(phase)), 0.11 * wobble(t + 0.03 * Math.sin(phase), 2.6, 3.4));
        sway.compose(point, lean, one).multiply(leaf.makeTranslation(-point.x, -point.y, -point.z)).multiply(home);
        crop.setMatrixAt(i, sway);
      }
      crop.instanceMatrix.needsUpdate = true;
    });
    for (const { i, home } of touched) crop.setMatrixAt(i, home);
    crop.instanceMatrix.needsUpdate = true;
    request();
  }

  // Both galley tiers keep the same ends on the two diagonal stays. Cut the
  // rings first, before taking the shelf angles touching their upper ends.
  const hinge: [number, number, number] = [1.33, .861, -.442];
  const stays = new WeakMap<Group, Group>();
  function servingLeaf(mesh: Mesh, root: Group) {
    const xs = [1.06, 1.60];
    if (mesh.name === 'prep__timber') return carve(mesh, root, [[.999, .874, -.453, 1.661, .91, -.199]]);
    if (mesh.name === 'prep__paint') return carve(mesh, root, [[1, .88, -.202, 1.66, .896, -.198]]);
    if (mesh.name !== 'prep__alloy') return null;
    const rods = carve(mesh, root, xs.flatMap((x): Box6[] => [
      [x - .01, .7291, -.445, x + .01, .7435, -.433],
      [x - .01, .7435, -.445, x + .01, .7455, -.441],
      [x - .01, .853, -.241, x + .01, .871, -.229],
    ]));
    if (rods) {
      // A common pivot along X lets both telescopic stays share one draw.
      const pins = new Group();
      pins.name = 'Serving leaf stays';
      pins.position.set(hinge[0], .737, -.439);
      pins.rotation.x = -Math.atan2(.125, .204);
      root.add(pins);
      pins.attach(rods);
      stays.set(root, pins);
    }
    return carve(mesh, root, [
      [1.038, .907, -.233, 1.622, .939, -.219],
      ...xs.map((x): Box6 => [x - .0145, .861, -.451, x + .0145, .875, -.215]),
    ]);
  }

  let fold = 0, folded = false;
  const end = new Vector3();
  function setLeaf({ pivot, from }: Part) {
    // Stop 18 degrees shy of vertical. Even at the highest hook (689 mm)
    // the underside is at z=-.371, 24 mm clear of the hook's front face.
    pivot.rotation.x = fold * 72 * Math.PI / 180;
    const pins = stays.get(from);
    if (!pins) return;
    // The lower clevis rides up the wall angle to clear the offcut at y=.727.
    pins.position.y = .737 + .066 * fold;
    end.set(hinge[0], .862, -.235).sub(pivot.position).applyQuaternion(pivot.quaternion)
      .add(pivot.position).sub(pins.position);
    // Align the local Z axis to the authored rod once, then aim and shorten
    // along that axis alone. The radius stays constant.
    pins.rotation.x = -Math.atan2(end.y, end.z);
    pins.scale.z = end.length() / Math.hypot(.125, .204);
  }

  // ── the registry ───────────────────────────────────────────────────────────────────
  const specs: Spec[] = [
    // Wheelhouse
    ...([['left', 1.14, 'Left track lever'], ['right', 1.70, 'Right track lever']] as const).map(([side, z, label]): Spec => ({
      id: 'lever-' + side, label, hint: 'haul it back',
      // The driver sits to port: his left hand is outboard, at the higher z.
      at: [{ bay: 'wheelhouse', from: ['cab'], pivot: [-3.24, 0.17, z],
        boxes: [[-3.3, 0.14, z - 0.022, -3.04, 0.78, z + 0.022]], still: [[-3.34, 0, z - 0.05, -3.1, 0.23, z + 0.05]] }],
      cue: 'leverCreak', move: { kind: 'pull', axis: 'z', angle: -0.17 },
      say: side === 'left'
        ? ['Left track lever · band brake bites · linkage stiff with the cold', 'Left track lever · pawl drops back · tracks stay locked']
        : ['Right track lever · full travel · grease like wax at this temperature', 'Right track lever · no chips in this · rods, bands and a pawl'],
    })),
    { id: 'gauges', label: 'Dash gauges', hint: 'tap the glass',
      at: [{ bay: 'wheelhouse', from: ['cab'], boxes: [[-3.435, 0.72, 1.17, -3.38, 0.975, 1.67]] }],
      cue: 'gaugeTap', move: { kind: 'tap', axis: 'x' },
      say: ['Dash gauges · oil 0 psi · coolant 14 °F · cold since Sunday', 'Block heater · 600 W off the bank · three hours to a safe crank',
        'Fuel · main tank 61 % · two cans in the airlock', 'Engine hours · 1,412 · mechanical injection, nothing to query'] },
    { id: 'hf-scanner', label: 'HF scanner', hint: 'listen · passive', tooltip: false,
      at: [{ bay: 'wheelhouse', from: ['cab-kit'], boxes: [[-3.67, 0.78, -1.91, -3.4, 0.95, -1.62]] }],
      cue: 'hfSweep', volume: 0.8, move: { kind: 'tap', axis: 'y' }, powered: 'HF scanner · dark · it rides the same 24 V bus',
      say: ['HF scanner · 7.180 MHz · squelch closed · nothing tonight', 'HF scanner · voice only · the transmit lead is cut and taped',
        'HF scanner · 4.6 MHz · one long tone on the hour, then gone'] },
    { id: 'cab-torch', label: 'Cab torch', hint: switched('torch'), tooltip: false,
      at: [{ bay: 'wheelhouse', from: ['cab-kit'], boxes: [[-3.22, 0.84, 1.81, -2.985, 0.905, 1.89]] }],
      act: battery('torch', 'Cab torch · on · two D cells, the last good pair', 'Cab torch · off · back in its cradle'),
      mounted: glowing('torch', (_, glow) => { glow.position.set(-3.2055, 0.873, 1.846); glow.rotation.y = -Math.PI / 2; }, 0.021, true) },
    { id: 'headlamp', label: 'Headlamp', hint: switched('headlamp'), tooltip: false,
      at: [{ fitting: 'headlamp' }],
      act: battery('headlamp', 'Headlamp · on · red filter first, white only inside', 'Headlamp · off · hung back by the door'),
      mounted: glowing('headlamp', (part, glow) => {
        // It hangs by its strap from a hook, so the lamp is the weight at the bottom of the loop,
        // facing inboard.
        const loop = new Box3().setFromObject(part.holder);
        const low = part.from.worldToLocal(new Vector3((loop.min.x + loop.max.x) / 2, loop.min.y + 0.02, loop.min.z - 0.004));
        glow.position.copy(low);
        glow.rotation.y = Math.PI;
      }, 0.014) },
    { id: 'quilts', label: 'Windscreen quilts', hint: 'check the ties',
      at: [{ bay: 'wheelhouse', from: ['cab-kit'], boxes: [[-3.53, 1.93, -1.93, -3.37, 2.1, 1.93]], pivot: 'top' }],
      cue: 'fabric', move: { kind: 'swing', axis: 'z', amount: 0.035 },
      say: ['Windscreen quilts · rolled for the day · down at dusk, foil side out', 'Windscreen quilts · four panes · no light leaves the cab after dark'] },
    { id: 'engine-lids', label: 'Engine hatches', hint: 'knock on the lid',
      at: [{ bay: 'wheelhouse', from: ['cab'], boxes: [[-3.78, 0.84, -0.95, -3.06, 0.96, 0.95]] }],
      cue: 'rackTap', move: { kind: 'hop', height: 0.004 },
      say: ['Engine hatches · centre lid warm to the hand · the heater is holding', 'Engine hatches · gasket weeping at the forward corner · on the list'] },
    { id: 'nav-seat', label: 'Navigator seat', hint: 'empty since the start',
      at: [{ bay: 'wheelhouse', from: ['cab'], boxes: [[-3.2, 0, -1.69, -2.5, 1.25, -1.16]] }],
      cue: 'fabric', move: { kind: 'pat' },
      say: ['Navigator seat · nobody rides it · the atlas and the scanner do'] },
    { id: 'driver-seat', label: 'Driver seat', hint: 'cold vinyl',
      at: [{ bay: 'wheelhouse', from: ['cab'], boxes: [[-3.2, 0, 1.19, -2.5, 1.25, 1.645]] }],
      cue: 'fabric', move: { kind: 'pat' },
      say: ['Driver seat · cracked vinyl · a folded blanket in the small of the back'] },

    // Solo cot and forward stores
    { id: 'sleeping-bag', label: 'Sleeping bag', hint: 'shake it out',
      at: [{ fitting: 'cot-sleeping-bag' }], cue: 'fabric', move: { kind: 'pat' },
      say: ['Sleeping bag · rated to 0 °F · it is colder than that by four', 'Sleeping bag · still holds the shape of last night',
        'Sleeping bag · month six · the zip sticks at the knee'] },
    { id: 'bedroll', label: 'Bedroll', hint: 'press the roll',
      at: [{ fitting: 'bedroll' }], cue: 'fabric', move: { kind: 'pat' },
      say: ['Bedroll · spare wool · goes under the bag below zero', 'Bedroll · strapped since Sanger · never needed two'] },
    { id: 'bunk-stores', label: 'Upper bunk stores', hint: 'check the lashing',
      at: [{ fitting: 'stores-bunk' }, { fitting: 'case' }, { fitting: 'cardboard' }],
      cue: 'caseTap', move: { kind: 'tap', axis: 'z' },
      say: ['Upper bunk · crates lashed where a second sleeper would go', 'Upper bunk · cable, fuses, filters · counted on the first of the month',
        'Hard case · latched · cleaning kit and what it is for'] },
    { id: 'holster', label: 'Holster', hint: 'check the snap',
      at: [{ fitting: 'holster', pivot: 'top' }], cue: 'fabric', volume: 0.8, move: { kind: 'swing', axis: 'x', amount: 0.04 },
      say: ['Holster · flap snapped · within reach of the pillow', 'Holster · oiled Sunday · not drawn since Gainesville'] },
    { id: 'cot-torch', label: 'Cot torch', hint: switched('cot'), tooltip: false,
      at: [{ bay: 'berths', from: ['repair-cot'], boxes: [[-1.67, 0.79, 1.24, -1.58, 1.085, 1.33]] }],
      act: battery('cot', 'Cot torch · on · enough to read the page by', 'Cot torch · off · clipped where a hand finds it'),
      mounted: glowing('cot', (_, glow) => { glow.position.set(-1.626, 1.0725, 1.285); glow.rotation.x = -Math.PI / 2; }, 0.024, true) },
    { id: 'cot-spares', label: 'Under-cot spares', hint: 'slide the tray',
      at: [{ bay: 'berths', from: ['cab-spares', 'cab-reserve'] }], cue: 'partsRattle', move: { kind: 'tap', axis: 'x' },
      say: ['Under-cot spares · fuel filters, belts, one injector · all of it Soviet thread', 'Under-cot tray · sheet steel · slides out an inch and binds'] },

    // Grow rack and bench
    { id: 'grow-tubes', label: 'Grow-rack tubes', hint: switched('grow'), tooltip: true,
      // the tubes and the two reflector hoods they hang in
      at: [{ bay: 'garden', from: ['Tube glass', 'Enamel and rubber', 'Galvanized sheet and ferrules'],
        boxes: [[-1.32, 0.985, 1.42, 0.2, 1.11, 1.66], [-1.32, 1.6, 1.42, 0.2, 1.73, 1.66]] }],
      powered: 'Grow rack · dark · ballast is on the breaker',
      act: toggle('grow', growLevel, {
        on: 'Grow rack · tubes on · 96 W · off again at 22:00', off: 'Grow rack · tubes off · battery save',
        cueOn: 'tubeStrike', cueOff: 'tubeDrop', strike: true, then: (lit) => setMachineTrim('grow-ballast', lit ? 1 : 0),
      }),
      mounted: () => void (on.grow || growLevel(0)) },
    { id: 'grow-trays', label: 'Grow trays', hint: 'brush the leaves',
      at: [{ bay: 'garden', from: ['Port grow rack'] }], act: rustle },
    { id: 'bench-lamp', label: 'Bench task lamp', hint: switched('bench'), tooltip: true,
      at: [{ fitting: 'robotics', from: ['Robotics diffuser', 'Robotics glass', 'Robotics metal', 'Robotics paint'],
        boxes: [[0.125, 0.878, 0.525, 0.225, 0.955, 0.61], [0.15, 0.93, 0.53, 0.22, 1.25, 0.64], [-0.1, 1.06, 0.48, 0.2, 1.26, 0.66]] }],
      powered: 'Bench task lamp · dark · same circuit as the rack',
      act: toggle('bench', benchLevel, {
        on: 'Bench task lamp · on · 9 W over the driver board', off: 'Bench task lamp · off · lens still warm',
        cueOn: 'lampOn', cueOff: 'switch',
      }),
      mounted: () => void (on.bench || benchLevel(0)) },
    { id: 'bench-radio', label: 'Bench radio', hint: 'sweep band', tooltip: false,
      at: [{ fitting: 'radio' }], powered: 'Bench radio · dead · breaker is open',
      act: async (ctx, part) => {
        ctx.sfx('hfSweep', part.holder);
        ctx.sfx('shortwave-carrier', part.holder, 0.55);
        caption(ctx, line(part.spec));
        await move(ctx, part, { kind: 'tap', axis: 'y' });
      },
      say: ['Bench radio · 10.000 MHz · no time signal since month one', 'Bench radio · 7.180 MHz · static, same hour as last night',
        'Bench radio · 142 to 168 MHz · the Carrier sweep, wider than last week · off it', 'Bench radio · 3.885 MHz · a man reading well depths · receive only'] },
    { id: 'vise', label: 'Bench vise', hint: 'lean on the handle',
      at: [{ fitting: 'vise' }], cue: 'toolClink', move: { kind: 'nudge', amount: 0.025 },
      say: ['Bench vise · swivel base, bolted through the plank', 'Bench vise · jaws faced with copper pipe · nothing gets marked'] },
    { id: 'outrunner', label: 'Motor test rig', hint: 'step the servo',
      at: [{ fitting: 'robotics', from: ['Robotics metal', 'Robotics paint'], boxes: [[-0.235, 0.878, 0.225, -0.025, 0.965, 0.4]] }],
      cue: 'servoStep', move: { kind: 'nudge', amount: 0.03 },
      say: ['Motor test rig · outrunner off a crop drone · rewound by hand', 'Motor test rig · encoder reads true · the bearing does not',
        'Motor test rig · one day a pan head for the mast camera'] },
    { id: 'driver-board', label: 'Driver board', hint: 'check the joints',
      at: [{ fitting: 'robotics', from: ['Robotics metal', 'Robotics paint'], boxes: [[-0.03, 0.878, 0.49, 0.118, 1.045, 0.645]] }],
      cue: 'glassTick', move: { kind: 'nudge', amount: 0.02 },
      say: ['Driver board · six FETs, two reflowed · held in the bench hands', 'Driver board · no radio on it · checked twice before power'] },
    { id: 'bench-toolbox', label: 'Cantilever toolbox', hint: 'rattle the trays',
      at: [{ fitting: 'robotics', from: ['Robotics toolbox'] }], cue: 'lidClose', move: { kind: 'hop', height: 0.008 },
      say: ['Cantilever toolbox · metric on the left, the wrong ones on the right', 'Cantilever toolbox · sockets from a Krum farm sale'] },
    { id: 'hand-tools', label: 'Pliers and drivers', hint: 'set them swinging',
      at: [{ fitting: 'robotics', from: ['Desk pliers', 'Desk screwdrivers'], pivot: 'top' }],
      cue: 'toolClink', move: { kind: 'swing', axis: 'x', amount: 0.06 },
      say: ['Pliers and drivers · back on their pegs · the only tidy thing here'] },
    { id: 'service-tin', label: 'Oil tin', hint: 'shake it',
      at: [{ fitting: 'service-tin' }], cue: 'tinRing', move: { kind: 'hop', height: 0.014 },
      say: ['Oil tin · 15W-40 · a third left · the tracks get it first', 'Oil tin · label gone soft · topped up in Decatur'] },
    { id: 'trowel', label: 'Trowel', hint: 'knock it on its clip',
      at: [{ fitting: 'trowel', pivot: 'top' }], cue: 'toolClink', volume: 0.8, move: { kind: 'swing', axis: 'x', amount: 0.09 },
      say: ['Trowel · for the trays · and for the steps when they ice'] },

    // Mess and route table
    { id: 'mess-lamp', label: 'Mess clamp lamp', hint: switched('mess'), tooltip: true,
      at: [{ bay: 'mess', from: ['mess-kit', 'reading-bulb'], boxes: [[0.72, 0.68, 1.44, 1.04, 1.26, 1.56]] }],
      powered: 'Mess clamp lamp · dark · breaker is open',
      act: toggle('mess', messLevel, {
        on: 'Mess clamp lamp · on · 7 W over the atlas', off: 'Mess clamp lamp · off · the map keeps for morning',
        cueOn: 'lampOn', cueOff: 'switch',
      }),
      mounted: () => void (on.mess || messLevel(0)) },
    { id: 'camp-cup', label: 'Enamel cup', hint: 'still half full',
      at: [{ bay: 'mess', from: ['mess-kit'], boxes: [[1.185, 0.775, 1.43, 1.34, 0.885, 1.55]] }],
      cue: 'tinRing', move: { kind: 'rock', axis: 'z', amount: 0.06 },
      say: ['Enamel cup · cold coffee · one scoop a day until it runs out', 'Enamel cup · chipped at the lip · the only one in use'] },
    { id: 'field-log', label: 'Field log', hint: 'thumb the pages',
      at: [{ bay: 'mess', from: ['mess-kit'], boxes: [[1.01, 0.77, 0.52, 1.26, 0.815, 0.72]] }],
      cue: 'paper', move: { kind: 'hop', height: 0.008 },
      say: ['Field log · day 183 · bank 71 % at dusk · chard cut twice', 'Field log · fuel 61 % · north by 380 while the wind holds',
        'Field log · 7.18 at dusk, underlined · nothing written after it'] },
    { id: 'kit-bag', label: 'Seat kit bag', hint: 'press the blankets',
      at: [{ bay: 'mess', from: ['mess-kit'], boxes: [[1.72, 0.38, 1.38, 2.1, 0.78, 1.83]] }],
      cue: 'fabric', move: { kind: 'pat' },
      say: ['Seat kit bag · wool layers strapped to the window seat', 'Seat kit bag · packed to leave in one trip, if it comes to that'] },
    { id: 'thermos', label: 'Thermos', hint: 'check the weight',
      at: [{ fitting: 'thermos' }], cue: 'tinRing', volume: 0.8, move: { kind: 'rock', axis: 'x', amount: 0.05 },
      say: ['Thermos · filled at six · warm, not hot, by noon', 'Thermos · the cup that screws on went missing in Lewisville'] },
    { id: 'mess-stores', label: 'Under-table stores', hint: 'pull the crate',
      at: [{ fitting: 'stores-mess' }, { fitting: 'milk-crate' }, { fitting: 'toolbox' }],
      cue: 'cartonShift', move: { kind: 'tap', axis: 'x' },
      say: ['Under-table stores · flour, rice, lamp oil · a month at this pace', 'Milk crate · jars packed in rag · nothing rattles on the move',
        'Toolbox · the heavy one · belted so it stays under the table'] },
    { id: 'tossed-layer', label: 'Mid-layer', hint: 'still damp',
      at: [{ fitting: 'tossed-layer' }], cue: 'fabric', move: { kind: 'pat' },
      say: ['Mid-layer · thrown on the seat to dry · still damp at the cuffs'] },
    { id: 'pantry', label: 'Reserve cartons', hint: 'count them again',
      at: [{ bay: 'mess', from: ['pantry-cartons', 'pantry-tape', 'reserve-pantry', 'provisions'] }],
      cue: 'cartonShift', move: { kind: 'tap', axis: 'z' },
      say: ['Reserve cartons · Irving warehouse stock · taped and dated', 'Reserve cartons · 41 days at one hot meal · counted Sunday',
        'Floor provisions · the tins go last · they keep'] },
    { id: 'clock', label: 'Bulkhead clock', hint: 'tap the glass',
      at: [{ bay: 'mess', from: ['mess'], boxes: [[2.27, 1.63, 0.32, 2.37, 1.83, 0.52]] }],
      cue: 'glassTick', move: { kind: 'tap', axis: 'x' },
      say: ['Bulkhead clock · wound at dawn · loses four minutes a week', 'Bulkhead clock · 1958 movement · the only time signal left'] },

    // Galley
    { id: 'skillet', label: 'Cast-iron skillet', hint: 'lift the handle',
      at: [{ fitting: 'skillet' }], cue: 'ironClink', move: { kind: 'rock', axis: 'x', amount: 0.045 },
      say: ['Skillet · cold iron · seasoned with the last of the bacon fat', 'Skillet · wiped, never washed · water is for drinking'] },
    { id: 'kettle', label: 'Kettle', hint: 'check the level',
      at: [{ fitting: 'galley-kit', from: ['kettle_camping_kettle_1_0'] }],
      cue: 'tinRing', move: { kind: 'rock', axis: 'x', amount: 0.06 },
      say: () => (on.burner ? 'Kettle · meltwater coming up · four minutes to a boil' : 'Kettle · half a litre of meltwater · cold') },
    { id: 'melt-pot', label: 'Melt pot', hint: 'rock it',
      at: [{ fitting: 'galley-kit', from: ['pot_2_camping_pot_1_0'] }],
      cue: 'jugSlosh', volume: 0.7, move: { kind: 'rock', axis: 'x', amount: 0.05 },
      say: ['Melt pot · snow in, a third of it water out', 'Melt pot · skim it, boil it, then the filters'] },
    { id: 'galley-bar', label: 'Galley bar', hint: () => folded ? 'unfold' : 'fold down', tooltip: true,
      at: [{ fitting: 'galley-kit', from: ['prep__alloy', 'prep__paint', 'prep__timber'], cut: servingLeaf, pivot: hinge }],
      mounted: setLeaf,
      act: async (ctx, part) => {
        const down = folded = !folded;
        ctx.sfx('leverCreak', part.holder, .58);
        caption(ctx, down ? 'Galley bar · folded down · clears the aisle' : 'Galley bar · latched up · ready for plating');
        await ctx.animate(450, t => {
          fold = down ? ease(t) : 1 - ease(t);
          each('galley-bar', setLeaf);
        });
        ctx.sfx(down ? 'woodKnock' : 'lidClose', part.holder, .65);
        ctx.relight();
      } },
    { id: 'stove', label: 'Stove burner', hint: () => (on.burner ? 'shut ring off' : !supply() ? 'breaker open' : !on.gas ? 'valve shut' : 'light ring'), tooltip: true,
      at: [{ bay: 'galley', from: ['galley'], boxes: [[0.35, 0.84, -1.885, 1.24, 0.915, -1.355], [0.49, 0.71, -1.38, 1.11, 0.78, -1.325]] }],
      act: async (ctx, part) => {
        const ring = glowOf(part);
        if (on.burner) {
          on.burner = false;
          ctx.sfx('burnerOut', part.holder);
          caption(ctx, 'Stove · ring off · the iron ticks as it cools');
        } else if (!supply()) {
          ctx.sfx('click', part.holder);
          caption(ctx, 'Stove · left cold · no extractor without the bus');
          return;
        } else if (!on.gas) {
          ctx.sfx('igniter', part.holder);
          caption(ctx, 'Stove · sparks, no gas · the bottle valve is shut');
          return;
        } else {
          on.burner = true;
          ctx.sfx('igniter', part.holder);
          await pause(reduced() ? 0 : 260);
          ctx.sfx('burnerLight', part.holder);
          caption(ctx, 'Stove · middle ring lit · low, under the kettle');
        }
        if (ring) {
          const material = (ring as Mesh).material as MeshBasicMaterial;
          ring.visible = true;
          const lit = on.burner;
          await ctx.animate(lit ? 320 : 180, (t) => (material.opacity = lit ? Math.min(1, t * 1.25) * (0.86 + 0.14 * Math.sin(t * 40)) : 1 - t));
          material.opacity = 1;
          ring.visible = on.burner;
        }
        request();
      },
      mounted: (part) => {
        const ring = flame(0.092);
        ring.position.set(0.8, 0.8835, -1.62);
        fix(part, ring, on.burner);
      } },
    { id: 'gas-bottle', label: 'Gas bottle', hint: () => (on.gas ? 'shut valve' : 'open valve'), tooltip: false,
      at: [{ bay: 'galley', from: ['galley'], boxes: [[0.32, 0, -1.215, 0.635, 0.63, -0.955]] }],
      act: async (ctx, part) => {
        on.gas = !on.gas;
        ctx.sfx('dryPipe', part.holder, 0.7);
        if (!on.gas && on.burner) {
          on.burner = false;
          ctx.sfx('burnerOut', part.holder);
          each('stove', (stove) => {
            const ring = glowOf(stove);
            if (ring) ring.visible = false;
          });
          request();
        }
        caption(ctx, on.gas ? 'Gas bottle · valve open · about 2 kg, cooking only' : 'Gas bottle · valve shut · shut every night');
        await move(ctx, part, { kind: 'nudge', amount: 0.02 });
      } },
    { id: 'sink-pump', label: 'Galley hand pump', hint: 'work the lever',
      at: [{ bay: 'galley', from: ['galley'], pivot: [2.16, 0.95, -1.79],
        boxes: [[2.14, 0.93, -1.81, 2.29, 1.03, -1.77]], still: [[2.12, 0.7, -1.83, 2.2, 1.085, -1.75], [2.03, 1, -1.805, 2.175, 1.085, -1.66]] }],
      cue: 'pumpStroke', move: { kind: 'turn', axis: 'z', angle: -0.5 },
      say: ['Galley hand pump · dry stroke · lines drained against the freeze', 'Galley hand pump · leather needs oil · water comes in by the pot'] },
    { id: 'rations', label: 'Ration tins', hint: 'rattle the rack',
      at: [{ fitting: 'ration' }, { bay: 'galley', from: ['repair-galley-rack'] }],
      cue: 'partsRattle', move: { kind: 'tap', axis: 'x' },
      say: ['Ration tins · Irving pantry run · beans, peaches, one of coffee', 'Ration tins · bungee over the rail · labels going soft',
        'Ration tins · Denton food bank stock · best before a year that came'] },
    { id: 'dish-brush', label: 'Brush and scrubber', hint: 'set them swinging',
      at: [{ bay: 'galley', from: ['repair-galley'], pivot: 'top' }],
      cue: 'woodKnock', volume: 0.6, move: { kind: 'swing', axis: 'z', amount: 0.09 },
      say: ['Brush and scrubber · sand and a cup of water does the pan'] },

    // Life-support locker
    { id: 'batteries', label: 'Battery bank', hint: 'read monitor', tooltip: false,
      at: [{ fitting: 'utility-batteries' }],
      act: async (ctx, part) => {
        ctx.sfx('relay', part.holder, 0.8);
        const i = turn.get('batteries') ?? 0;
        turn.set('batteries', i + 1);
        // Isolated, the bank rests and only the standby loads show.
        caption(ctx, !supply()
          ? ['Battery bank · 26.4 V resting · rack isolated at the breaker', 'Battery bank · 9 W standby · pilot and heater pad only'][i % 2]
          : [`Battery bank · 25.9 V · 71 % · ${load()} W out`, 'Cells · 27 °F · charge held off below 32 · heater pad on',
            'LiFePO4 8S · 24 V · 200 Ah · pulled from a Lewisville solar shed'][i % 3]);
        await move(ctx, part, { kind: 'tap', axis: 'x' });
      } },
    { id: 'main-dc', label: 'Main DC panel', hint: 'read load', tooltip: false,
      at: [{ bay: 'utility', from: ['core-power'], boxes: [[3.76, 0.6, 0.27, 4.2, 1.02, 0.56]] }],
      cue: 'relay', volume: 0.7, move: { kind: 'tap', axis: 'x' },
      say: () => (supply() ? `Main DC · 24 V bus · ${load()} W out · fuse cool` : 'Main DC · breaker open · 9 W standby on pilot and pad') },
    { id: 'water-pump', label: 'Water pump', hint: () => (on.pump ? 'shut down' : 'run pump'), tooltip: true,
      at: [{ bay: 'utility', from: ['core-water'], boxes: [[3.915, 0.92, 0.005, 4.13, 1.105, 0.135]] }],
      powered: 'Water pump · stopped · no 24 V with the breaker open',
      act: async (ctx, part) => {
        on.pump = !on.pump;
        ctx.sfx(on.pump ? 'pumpStart' : 'pumpStop', part.holder);
        setMachineTrim('utility-pump', on.pump ? 1 : 0);
        caption(ctx, on.pump ? 'Water pump · running · 2.1 bar · heater loop warm to the washroom'
          : 'Water pump · off · the loop cools · pipes have about an hour');
        // the motor twists against its mount as it takes or drops the load
        await ctx.animate(520, (t) => (part.pivot.rotation.y = 0.012 * wobble(t, 9, 5)));
        part.pivot.rotation.y = 0;
      } },
    { id: 'filters', label: 'Water filters', hint: 'tap the housings',
      at: [{ bay: 'utility', from: ['core-water'], boxes: [[3.9, 1.22, -0.255, 4.14, 1.55, 0.08]] }],
      cue: 'caseTap', move: { kind: 'tap', axis: 'x' },
      say: ['Stage 1 · sediment · brown already · swap at the next thaw', 'Stage 2 · carbon · forty days in, two spares left'] },
    { id: 'water-jugs', label: 'Meltwater jugs', hint: 'rock one',
      at: [{ bay: 'utility', from: ['core-water'], boxes: [[3.74, 0.84, -0.57, 4.07, 1.2, -0.005]] }],
      cue: 'jugSlosh', move: { kind: 'rock', axis: 'x', amount: 0.025 },
      say: ['Meltwater jugs · 19 L filtered · 6 L raw · two days of margin', 'Meltwater jugs · kept by the batteries · the warmest place aboard'] },
    { id: 'gloves', label: 'Insulated gloves', hint: 'feel if they dried',
      at: [{ fitting: 'utility-gloves', pivot: 'top' }], cue: 'fabric', move: { kind: 'swing', axis: 'x', amount: 0.06 },
      say: ['Insulated gloves · dry · bare skin on the hull costs you the skin', 'Insulated gloves · left thumb patched with tyre tube'] },

    // Washroom
    { id: 'basin-tap', label: 'Basin tap', hint: 'try it',
      at: [{ bay: 'washroom', from: ['wash', 'wash-kit'], boxes: [[2.69, 0.8, -1.845, 2.75, 0.97, -1.7]] }],
      cue: 'dryPipe', move: { kind: 'tap', axis: 'y' },
      say: ['Basin tap · dry · the gravity tank is valved off below freezing', 'Basin tap · a cough of air · the trap is full of antifreeze'] },
    { id: 'shower-mixer', label: 'Shower mixer', hint: 'turn the cock',
      at: [{ bay: 'washroom', from: ['wash', 'wash-kit'], pivot: [3.07, 0.95, -1.8],
        boxes: [[3.02, 0.92, -1.812, 3.12, 0.98, -1.78]], still: [[3.02, 0.91, -1.89, 3.32, 0.99, -1.77]] }],
      cue: 'dryPipe', move: { kind: 'turn', axis: 'z', angle: 0.9 },
      say: ['Shower mixer · handle turns, nothing follows · riser drained and sleeved', 'Gravity tank · 14 L thawing by the heater loop · Friday, maybe'] },
    { id: 'cistern-chain', label: 'Cistern chain', hint: 'pull it',
      at: [{ bay: 'washroom', from: ['wash'], boxes: [[3.915, 0.78, -1.205, 3.985, 1.37, -1.135]], pivot: 'top' }],
      cue: 'dryPipe', volume: 0.7, move: { kind: 'swing', axis: 'x', amount: 0.11 },
      say: ['High cistern · empty · it is a bucket of meltwater now'] },
    { id: 'first-aid', label: 'First-aid tin', hint: 'check the latch',
      at: [{ bay: 'washroom', from: ['wash-kit'], boxes: [[2.47, 1.21, -1.925, 2.96, 1.63, -1.74]] }],
      cue: 'lidClose', move: { kind: 'tap', axis: 'z' },
      say: ['First-aid tin · gauze, iodine, six amoxicillin · count is on the lid', 'First-aid tin · sutures unopened · keep it that way',
        'First-aid tin · lye soap and bleach behind it · a capful to the jug'] },
    { id: 'towel', label: 'Waffle towel', hint: 'feel it',
      at: [{ bay: 'washroom', from: ['wash-kit'], boxes: [[3.66, 1, -1.87, 3.99, 1.475, -1.775]], pivot: [3.822, 1.445, -1.82] }],
      cue: 'fabric', move: { kind: 'swing', axis: 'z', amount: 0.07 },
      say: ['Waffle towel · dry by the heater loop · stiff as a board otherwise'] },
    { id: 'bladder', label: 'Shower bladder', hint: 'heft it',
      at: [{ bay: 'washroom', from: ['wash-kit'], boxes: [[3.37, 0, -1.925, 3.73, 0.34, -1.63]] }],
      cue: 'jugSlosh', volume: 0.8, move: { kind: 'pat' },
      say: ['Shower bladder · 9 L · one warm rinse a week, Sundays', 'Shower bladder · half slush · it goes by the batteries tonight'] },

    // Aft airlock
    { id: 'crowbar', label: 'Wrecking bar', hint: 'lift it off the clip',
      at: [{ fitting: 'crowbar', pivot: 'top' }], cue: 'toolClink', move: { kind: 'swing', axis: 'x', amount: 0.05 },
      say: ['Wrecking bar · opens most doors in Denton County', 'Wrecking bar · and the hatch, mornings it has iced shut'] },
    { id: 'cutters', label: 'Bolt cutters', hint: 'work the jaws',
      at: [{ fitting: 'cutters', pivot: 'top' }], cue: 'toolClink', move: { kind: 'swing', axis: 'x', amount: 0.05 },
      say: ['Bolt cutters · 24 inch · chain, hasps, fence wire', 'Bolt cutters · jaws nicked on a Sanger feed-store padlock'] },
    { id: 'hatchet', label: 'Hatchet', hint: 'test the edge',
      at: [{ fitting: 'hatchet', pivot: 'top' }], cue: 'toolClink', volume: 0.8, move: { kind: 'swing', axis: 'x', amount: 0.05 },
      say: ['Hatchet · kindling and ice · stropped on the boot seat'] },
    { id: 'ruck', label: 'Canvas ruck', hint: 'check the straps',
      at: [{ fitting: 'ruck', pivot: 'top' }], cue: 'fabric', move: { kind: 'swing', axis: 'x', amount: 0.035 },
      say: ['Canvas ruck · packed for a day on foot · it stays packed', 'Canvas ruck · water, tarp, the small radio · nine kilos'] },
    { id: 'signal-kit', label: 'Signal kit', hint: 'check the seal',
      at: [{ fitting: 'signal-kit' }], cue: 'caseTap', move: { kind: 'tap', axis: 'x' },
      say: ['Signal kit · three flares, a mirror · nobody to signal yet', 'Signal kit · sealed · a flare is also a way to be found'] },
    { id: 'ammo-tin', label: 'Ammunition can', hint: 'lift the latch',
      at: [{ fitting: 'tin' }], cue: 'lidClose', move: { kind: 'hop', height: 0.008 },
      say: ['Ammunition can · fuses, primers, dry matches · not what the stencil says', 'Ammunition can · gasket good · the driest box aboard'] },
    { id: 'diesel', label: 'Diesel cans', hint: 'rock one',
      at: [{ fitting: 'diesel' }], cue: 'jugSlosh', move: { kind: 'rock', axis: 'x', amount: 0.03 },
      say: ['Diesel cans · two of two full · treated against gelling', 'Diesel cans · 40 L · about 26 miles of this machine'] },
    { id: 'boots', label: 'Winter boots', hint: 'knock the ice off',
      at: [{ fitting: 'boots' }], cue: 'fabric', move: { kind: 'hop', height: 0.012 },
      say: ['Winter boots · liners out to dry · never put them on cold', 'Winter boots · resoled with a truck mud flap'] },
    { id: 'parka', label: 'Parka', hint: 'shake the frost out',
      at: [{ fitting: 'jacket', pivot: 'top' }], cue: 'fabric', move: { kind: 'swing', axis: 'x', amount: 0.04 },
      say: ['Parka · frost in the ruff · it thaws, then it drips', 'Parka · left pocket: lighter, compass, the hatch key'] },
    { id: 'airlock-crates', label: 'Airlock crates', hint: 'shove one',
      at: [{ fitting: 'crate' }, { fitting: 'stores-airlock' }], cue: 'woodKnock', move: { kind: 'tap', axis: 'z' },
      say: ['Airlock crates · rope, tarps, snow stakes · what stays cold', 'Airlock crates · stock cards clipped · the pencil is frozen to one'] },
    { id: 'rifle', label: 'Rifle', hint: 'check the keeper',
      at: [{ fitting: 'rifle', pivot: 'top' }], cue: 'toolClink', volume: 0.6, move: { kind: 'swing', axis: 'x', amount: 0.02 },
      say: ['Rifle · unloaded, strapped · the bolt lives in the parka', 'Rifle · bore oiled · fired twice, both at a lock'] },
    { id: 'half-mask', label: 'Half mask', hint: 'check the filters',
      at: [{ fitting: 'mask', pivot: 'top' }, { bay: 'service', from: ['airlock-gear'], boxes: [[2.4, 1.6, 0.98, 2.56, 1.845, 1.16]], pivot: 'top' }],
      cue: 'fabric', volume: 0.8, move: { kind: 'swing', axis: 'x', amount: 0.05 },
      say: ['Half mask · for ash days, when the wind comes off Dallas', 'Goggles and mask · one pair of filters left in the wrap'] },
    { id: 'charge-controller', label: 'Charge controller', hint: 'read the panel',
      at: [{ bay: 'service', from: ['airlock-power'] }], cue: 'relay', volume: 0.7, move: { kind: 'tap', axis: 'x' },
      say: () => (supply() ? 'Charge controller · 0.0 A in · panels iced over, and it is dusk' : 'Charge controller · float · bank isolated from the rack') },
  ];

  // ── mounting ───────────────────────────────────────────────────────────────────────
  const box = new Box3();
  const piece = new Box3();
  function mount(spec: Spec, source: Source, root: Group, meshes: Mesh[]) {
    root.updateWorldMatrix(true, true);
    const moving: Mesh[] = [];
    const still: Mesh[] = [];
    for (const mesh of meshes) {
      const part = source.cut ? source.cut(mesh, root) : carve(mesh, root, source.boxes);
      if (part) moving.push(part);
      if (!source.still || part === mesh) continue;
      const rest = carve(mesh, root, source.still);
      if (rest) still.push(rest);
    }
    if (!moving.length) return;
    // in the root's own metres, which are deck metres: every file is authored in place
    fromFrame.copy(root.matrixWorld).invert();
    box.makeEmpty();
    for (const mesh of moving) {
      mesh.updateWorldMatrix(true, false);
      const geometry = mesh.geometry as BufferGeometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      box.union(piece.copy(geometry.boundingBox!).applyMatrix4(mesh.matrixWorld));
    }
    box.applyMatrix4(fromFrame);
    const pivot = new Group();
    if (Array.isArray(source.pivot)) pivot.position.fromArray(source.pivot);
    else pivot.position.set((box.min.x + box.max.x) / 2, source.pivot === 'top' ? box.max.y : box.min.y, (box.min.z + box.max.z) / 2);
    const holder = still.length ? new Group() : pivot;
    holder.name = 'cabin:' + spec.id;
    root.add(holder);
    if (holder !== pivot) holder.add(pivot);
    for (const mesh of moving) pivot.attach(mesh);
    for (const mesh of still) holder.attach(mesh);
    const part: Part = { spec, holder, pivot, from: root };
    const spot: CabinHotspot = {
      kind: 'cabin',
      id: spec.id,
      label: spec.label,
      tooltip: Boolean(spec.tooltip),
      // chrome-caption.ts reads `hint` for the ambient strip: keep it live as well
      get hint() {
        return spot.read()[1];
      },
      read: () => [spec.label, spec.powered && !supply() ? 'power is off' : typeof spec.hint === 'function' ? spec.hint() : spec.hint],
      act: (ctx) => void ctx.once(pivot, async () => {
        if (spec.powered && !supply()) {
          ctx.sfx('click', holder, 0.7);
          caption(ctx, spec.powered);
          return;
        }
        if (spec.act) return spec.act(ctx, part);
        if (spec.cue) ctx.sfx(spec.cue, holder, spec.volume ?? 1);
        caption(ctx, line(spec));
        if (spec.move) await move(ctx, part, spec.move);
      }),
    };
    holder.userData.hotspot = spot;
    let copies = parts.get(spec.id);
    if (!copies) parts.set(spec.id, (copies = new Set()));
    copies.add(part);
    spec.mounted?.(part);
  }

  const bySource = (test: (source: Source) => boolean) =>
    specs.flatMap((spec) => spec.at.filter(test).map((source) => [spec, source] as const));

  return {
    /** A bay file, before its finishes are assigned: cut and tag its parts. */
    bay(key: CabinStation, root: Group) {
      root.updateWorldMatrix(true, true);
      for (const [spec, source] of bySource((s) => s.bay === key)) {
        if (source.from?.[0] === 'Port grow rack') {
          // The whole rack is one hotspot. Its instanced crops move out to a twin of the frame:
          // the hover rim clones meshes, and a clone of an instanced crop is one giant plant.
          const frame = root.getObjectByName('Port grow rack') as Group | undefined;
          if (!frame) continue;
          const leaves = new Group();
          leaves.name = 'Grow rack crops';
          leaves.position.copy(frame.position);
          leaves.scale.copy(frame.scale);
          root.add(leaves);
          for (const crop of [...frame.children]) {
            if (!(crop as InstancedMesh).isInstancedMesh) continue;
            crop.raycast = () => {};
            leaves.add(crop);
          }
          const part: Part = { spec, holder: frame, pivot: frame, from: root };
          frame.userData.hotspot = {
            kind: 'cabin', id: spec.id, label: spec.label, hint: spec.hint as string,
            tooltip: Boolean(spec.tooltip),
            read: () => [spec.label, spec.hint as string],
            act: (ctx) => void ctx.once(frame, async () => spec.act!(ctx, part)),
          } satisfies CabinHotspot;
          parts.set(spec.id, new Set([part]));
          continue;
        }
        const meshes: Mesh[] = [];
        root.traverse((o) => {
          const mesh = o as Mesh;
          if (!mesh.isMesh || (mesh as InstancedMesh).isInstancedMesh) return;
          // Bay meshes are named "room__finish"; the nursery's are told apart by material.
          if (source.from!.includes(o.name.split('__')[0]) || source.from!.includes((mesh.material as MeshStandardMaterial).name)) meshes.push(mesh);
        });
        if (meshes.length) mount(spec, source, root, meshes);
      }
    },
    /** The grow rack's lamp circuit, once the nursery file is in the bay. */
    growRack(frame: Group) {
      rack = growLights(frame);
      if (!on.grow) growLevel(0);
    },
    /** One detail tier of a streamed fitting has joined the cabin. */
    fitting(key: string, model: Group) {
      for (const [spec, source] of bySource((s) => s.fitting === key)) {
        const meshes: Mesh[] = [];
        model.traverse((o) => {
          if ((o as Mesh).isMesh && (!source.from || isNode(o, source.from))) meshes.push(o as Mesh);
        });
        if (!meshes.length) continue;
        mount(spec, source, model, meshes);
        meshes.forEach(markSolidRim);
      }
    },
    /** The ids with at least one mounted copy, for the checks. */
    mounted: () => [...parts.keys()],
  };
}
