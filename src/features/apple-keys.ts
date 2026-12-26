// The Apple II's keys go down: under your own typing, when the desk types a command, and where you
// click on them. The keyboard is one mesh with a separate shell for every cap, so each vertex is told
// once which key it belongs to and the vertex shader sinks it. That adds no draw calls, and between
// keystrokes nothing runs.
import { Box3, Float32BufferAttribute, Vector3, type Intersection, type Mesh, type MeshStandardMaterial } from "three";
import type { DeskApi, Feature } from "./types";

// The caps as they sit on an Apple II, back row first.
const ROWS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", ":", "-", "reset"],
  ["escape", "q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "rept", "enter"],
  ["control", "a", "s", "d", "f", "g", "h", "j", "k", "l", ";", "arrowleft", "arrowright"],
  ["shift", "z", "x", "c", "v", "b", "n", "m", ",", ".", "/", "shiftright"],
  ["power", " "],
];
const KEYS = ROWS.flat();
/** What today's keyboards say, on the cap that says it here (^ is over the N, @ over the P). */
const SHIFTED: Record<string, string> = {
  1: "!", 2: '"', 3: "#", 4: "$", 5: "%", 6: "&", 7: "'", 8: "(", 9: ")", ":": "*", "-": "=",
  ";": "+", ",": "<", ".": ">", "/": "?", p: "@", n: "^",
};
const LEGENDS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(SHIFTED).map(([cap, symbol]) => [symbol, cap])),
  _: "-", "~": "n", backspace: "arrowleft", tab: "arrowright",
};
const keyOf = (name: string) => KEYS.indexOf(LEGENDS[name.toLowerCase()] ?? name.toLowerCase());
const TRAVEL = 0.0036; // metres
const keyWell = new Box3();
const centre = new Vector3();
const cue = (cap: string) => cap === "enter" ? "keyReturn" : cap === " " ? "keySpace" : "key";

let desk: DeskApi | null = null;
let keyboard: Mesh | null = null;
const depth = new Float32Array(KEYS.length);
const held = new Map<string, number>();
let taps: { key: number; from: number; to: number; loud: boolean }[] = [];
let running = false;
let settling = false;
let last = 0;
let lastClick = 0;

/** Finds the shells (triangles that share a corner) and numbers them by row, then left to right. */
function numberKeys(mesh: Mesh) {
  const position = mesh.geometry.getAttribute("position");
  const index = mesh.geometry.index!;
  const parent = new Uint32Array(position.count);
  const corners = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const at = `${position.getX(i)},${position.getY(i)},${position.getZ(i)}`;
    if (!corners.has(at)) corners.set(at, i);
    parent[i] = corners.get(at)!;
  }
  const find = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let t = 0; t < index.count; t += 3) {
    const a = find(index.getX(t));
    parent[find(index.getX(t + 1))] = a;
    parent[find(index.getX(t + 2))] = a;
  }
  const shells = new Map<number, { x: number[]; z: number[] }>();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const shell = shells.get(find(i));
    if (!shell) shells.set(find(i), { x: [x, x], z: [z, z] });
    else {
      shell.x = [Math.min(shell.x[0], x), Math.max(shell.x[1], x)];
      shell.z = [Math.min(shell.z[0], z), Math.max(shell.z[1], z)];
    }
  }
  if (shells.size !== KEYS.length) return false;
  const middle = ([lo, hi]: number[]) => (lo + hi) / 2;
  const order = [...shells].sort(([, a], [, b]) => middle(a.z) - middle(b.z));
  const number = new Map<number, number>();
  for (const row of ROWS) {
    const caps = order.splice(0, row.length).sort(([, a], [, b]) => middle(a.x) - middle(b.x));
    for (const [shell] of caps) number.set(shell, number.size);
  }
  mesh.geometry.setAttribute("aKey", new Float32BufferAttribute(Float32Array.from(parent, (_, i) => number.get(find(i))!), 1));
  return true;
}

function rig(mesh: Mesh) {
  if (!numberKeys(mesh)) return false;
  keyWell.setFromObject(mesh, true).expandByScalar(.004);
  keyWell.min.y -= .02;
  // Straight into the board, which rises towards the back.
  const travel = new Vector3(0, -0.98, -0.2).multiplyScalar(TRAVEL / mesh.getWorldScale(new Vector3()).y);
  const material = mesh.material as MeshStandardMaterial;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDepth = { value: depth };
    shader.uniforms.uTravel = { value: travel };
    shader.vertexShader = `attribute float aKey;\nuniform float uDepth[${KEYS.length}];\nuniform vec3 uTravel;\n${shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n  transformed += uTravel * uDepth[int(aKey + 0.5)];",
    )}`;
  };
  material.customProgramCacheKey = () => "apple-keys";
  material.needsUpdate = true;
  return true;
}

function step() {
  const now = performance.now();
  const dt = Math.min(50, now - last);
  last = now;
  const down = new Set(held.values());
  taps = taps.filter((tap) => now < tap.to);
  settling = taps.length > 0;
  for (const tap of taps) {
    if (now < tap.from) continue;
    down.add(tap.key);
    if (tap.loud && now - lastClick > 42) desk?.sound?.play(cue(KEYS[tap.key]), { volume: 0.4 });
    if (tap.loud) lastClick = now;
    tap.loud = false;
  }
  for (let i = 0; i < depth.length; i++) {
    const to = down.has(i) ? 1 : 0;
    if (Math.abs(to - depth[i]) < 0.01) depth[i] = to;
    else {
      depth[i] += (to - depth[i]) * (1 - Math.exp(-dt / (to ? 13 : 40))); // struck fast, sprung back slower
      settling = true;
    }
  }
}

/** Draws until every key has come to rest, then stops. */
async function run() {
  if (running || !desk) return;
  running = true;
  last = performance.now();
  try {
    do await desk.animate(120, step);
    while (settling);
  } finally {
    running = false;
  }
}

/** The keyboard's mesh origin can be well outside the actual keycaps. */
function inView() {
  if (!desk || !keyboard || desk.seated() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  keyWell.getCenter(centre).project(desk.camera);
  return centre.z < 1 && Math.abs(centre.x) < 1.2 && Math.abs(centre.y) < 1.15;
}

/** Types `text` and RETURN on the keys, over about `ms`. */
export function typeKeys(text: string, ms: number) {
  if (!inView()) return;
  const start = performance.now();
  const keys = [...text].map(keyOf).filter((key) => key >= 0);
  const gap = ms / Math.max(1, keys.length);
  keys.push(KEYS.indexOf("enter"));
  keys.forEach((key, i) => taps.push({ key, from: start + i * gap, to: start + i * gap + Math.max(70, gap), loud: true }));
  void run();
}

/** A cap, a gap in the key well (null), or elsewhere on the machine (undefined). */
export function keyAt(hit: Intersection) {
  if (!keyboard) return;
  if (hit.object === keyboard && hit.face) return KEYS[keyboard.geometry.getAttribute("aKey").getX(hit.face.a)];
  if (keyWell.containsPoint(hit.point)) return null;
}

let shift = false, control = false, previous = "";

/** A synthetic keydown lets the terminal handle Return, completion and shortcuts.
 * Browsers don't make default edits for it, so replace the selection ourselves. */
export function tapKey(cap: string, input: HTMLInputElement, touch: boolean) {
  if (inView()) {
    const now = performance.now();
    taps.push({ key: KEYS.indexOf(cap), from: now, to: now + 110, loud: false });
    void run();
  }
  desk?.sound?.play(cue(cap));
  if (!touch) input.focus({ preventScroll: true });
  if (cap === "shift" || cap === "shiftright") { shift = !shift; return; }
  if (cap === "control") { control = !control; return; }
  if (cap === "power") return; // indicator
  const key = cap === "enter" ? "Enter" : cap === "arrowleft" ? "Backspace" : cap === "arrowright" ? "ArrowRight"
    : cap === "escape" || cap === "reset" ? "u" : cap === "rept" ? previous
    : shift ? SHIFTED[cap] ?? cap.toUpperCase() : cap;
  const ctrlKey = control || cap === "escape" || cap === "reset";
  const init = { key, ctrlKey, shiftKey: shift, cancelable: true };
  shift = control = false;
  if (!key) return;
  if (!ctrlKey) previous = key;
  // Keep focus off the hidden input on touch screens, so the system keyboard
  // doesn't open over the keycaps. Only the input itself needs these events.
  if (input.dispatchEvent(new KeyboardEvent("keydown", init)) && !ctrlKey) {
    const start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? start;
    if (key === "ArrowRight") {
      const next = start === end ? end + 1 : end;
      input.setSelectionRange(next, next);
    } else {
      const erase = key === "Backspace";
      const from = erase && start === end ? start - ([...input.value.slice(0, start)].pop()?.length ?? 0) : start;
      input.setRangeText(erase ? "" : key, from, end, "end");
      input.dispatchEvent(new InputEvent("input", {
        bubbles: true, data: erase ? null : key, inputType: erase ? "deleteContentBackward" : "insertText",
      }));
    }
  }
  input.dispatchEvent(new KeyboardEvent("keyup", init));
}

const keys: Feature = {
  name: "apple-keys",
  onDesk(d) {
    let found: Mesh | null = null;
    d.scene.getObjectByName("computer")?.traverse((o) => {
      if (/keyboard/i.test(((o as Mesh).material as MeshStandardMaterial | undefined)?.name ?? "")) found = o as Mesh;
    });
    if (!found || !rig(found)) return;
    desk = d;
    keyboard = found;
    // After the terminal has had the key (it takes the focus on the first one), so this only follows typing.
    window.addEventListener("keydown", (e) => {
      if (e.repeat || document.activeElement?.id !== "input" || !inView()) return;
      const key = keyOf(e.code === "ShiftRight" ? "shiftright" : e.key);
      if (key < 0) return;
      held.set(e.code, key);
      const now = performance.now();
      taps.push({ key, from: now, to: now + 80, loud: false }); // even a tap shorter than a frame lands
      void run();
    });
    window.addEventListener("keyup", (e) => {
      if (held.delete(e.code)) void run();
    }, true);
    window.addEventListener("blur", () => {
      if (held.size) void run();
      held.clear();
    });
    // A command tapped on the monitor is typed out by the terminal.
    document.addEventListener("click", (e) => {
      const command = (e.target as Element).closest?.<HTMLElement>("#screen button.run")?.dataset.run;
      if (command) typeKeys(command, command.length * 21);
    });
  },
};

export default keys;
