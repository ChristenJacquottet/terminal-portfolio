// Fixed equipment footprints in metres from the starboard wall. They apply before a bay streams in.
import type { Vector3 } from "three";

import { noseX, rearX, width } from "./hull-layout";

type Footprint = readonly [number, number, number, number]; // minX, maxX, minZ, maxZ
const equipment: Footprint[] = [
  [-2.77,-2.09,.17,3.48],       // engine enclosure and dashboard
  [-1.97,-1.13,1.32,1.94],      // driver
  [-1.97,-1.13,2.34,2.97],      // navigator
  [-1.89,-1.81,0,1.13],         // radio room jamb
  [-.50,-.42,3.00,3.84],        // salvaged bunk jamb, abaft the port cab door
  [-.44,1.37,2.86,3.84],        // two-person bunk frame, foot lockers and ladder
  [-1.82,-1.07,0,1.05],         // operator's cases
  [-.92,1.18,0,1.00],           // full-size radio desk
  [1.15,2.10,0,.68],            // electronics rack
  [2.06,4.08,0,.74],            // galley counter
  [2.08,2.16,.72,1.03],         // low serving hatch and its splayed return
  [2.49,3.14,1.39,1.45],
  [1.34,1.90,2.48,3.84],        // transverse grow screen with case storage
  [2.00,3.57,3.31,3.84],        // L-banquette, including short return
  [3.08,3.57,2.54,3.31],
  [2.17,3.13,2.77,3.28],        // fixed mess table
  [4.06,4.24,0,1.26],           // pocket door, left jamb
  [3.56,3.64,2.62,3.84],        // vestibule, right jamb
  [4.21,4.66,.08,.84],          // WC and cistern; the open part of the pan takes a standing shower
  [5.04,5.17,.07,.65],          // gathered curtain
  [4.06,4.23,1.20,1.26], [5.07,5.17,1.20,1.26], // washroom jambs
  [3.60,3.84,2.57,2.63], [4.76,5.17,2.57,2.63], // wet lobby doorway
  [4.66,5.17,1.28,2.59],        // aft workbench, vise and water header tanks
  [4.60,5.16,2.61,3.73],        // return cargo and drying locker against stern
  [3.62,4.06,3.46,3.79],        // wet entry seat
  [-1.84,-1.51,3.37,3.81],      // re-used cab berth pantry
];
const radius = .18;
export function clearToStand(x: number, z: number) {
  if (x < noseX(3.70) + radius || x > rearX - radius || z < radius || z > width - radius) return false;
  // Capsule against the actual diagonal, so a corner cut on the counter
  // is also a corner the player can walk beside.
  const along = Math.max(0,Math.min(.40,((x-2.12)+(z-1.02))/2));
  if (Math.hypot(x-2.12-along,z-1.02-along) < radius+.023) return false;
  return !equipment.some(([left, right, near, far]) => {
    const dx = Math.max(left - x, 0, x - right);
    const dz = Math.max(near - z, 0, z - far);
    return dx * dx + dz * dz < radius * radius;
  });
}

type Motion = "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight";
const keys: Record<string, Motion> = {
  KeyW: "forward", KeyS: "back", KeyA: "left", KeyD: "right",
  ArrowUp: "forward", ArrowDown: "back", ArrowLeft: "turnLeft", ArrowRight: "turnRight",
};

export function cabinWalk(enabled: () => boolean, request: () => void) {
  const held = new Map<string, Motion>();
  let previous = 0;
  const clear = () => { held.clear(); previous = 0; };
  const hold = (id: string, motion: Motion) => {
    if (!held.size) previous = performance.now();
    held.set(id, motion);
    request();
  };
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", clear);
  window.addEventListener("keydown", e => {
    if (!enabled() || !keys[e.code] || e.altKey || e.ctrlKey || e.metaKey ||
        (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable=true], dialog, [role=dialog]"))) return;
    e.preventDefault();
    e.stopPropagation(); // the terminal also handles printable keys
    hold(e.code, keys[e.code]);
  }, true);
  window.addEventListener("keyup", e => held.delete(e.code), true);

  const pad = document.createElement("div");
  pad.className = "walk-pad";
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", "Movement controls");
  pad.hidden = true;
  for (const [motion, icon] of [["forward", "↑"], ["left", "←"], ["back", "↓"], ["right", "→"]] as const) {
    const button = document.createElement("button");
    button.textContent = icon;
    button.setAttribute("aria-label", "Move " + motion);
    button.addEventListener("pointerdown", e => {
      if (!enabled()) return;
      e.preventDefault();
      if (e.isTrusted) button.setPointerCapture(e.pointerId);
      hold("pointer" + e.pointerId, motion);
    });
    const release = (e: PointerEvent) => held.delete("pointer" + e.pointerId);
    button.addEventListener("lostpointercapture", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("pointerup", release);
    pad.append(button);
  }
  return {
    pad, clear,
    step(now: number, head: Vector3, wall: number, yaw: number, turn: (angle: number) => void) {
      if (!enabled()) { if (held.size) clear(); return false; }
      if (!held.size) return false;
      const dt = Math.max(0, Math.min(.25, (now - previous) / 1000));
      previous = now;
      const active = new Set(held.values());
      turn((Number(active.has("turnLeft")) - Number(active.has("turnRight"))) * 1.65 * dt);
      const forward = Number(active.has("forward")) - Number(active.has("back"));
      const side = Number(active.has("right")) - Number(active.has("left"));
      // Preserve walking speed on long frames and still test collision at short intervals.
      const steps = Math.max(1, Math.ceil(dt / .08));
      const stride = dt * 1.35 / (steps * Math.max(1, Math.hypot(forward, side)));
      const dx = (side * Math.cos(yaw) - forward * Math.sin(yaw)) * stride;
      const dz = (-forward * Math.cos(yaw) - side * Math.sin(yaw)) * stride;
      // Resolve each axis independently to slide along a bulkhead when moving diagonally.
      for (let i = 0; i < steps; i++) {
        if (clearToStand(head.x + dx, head.z - wall)) head.x += dx;
        if (clearToStand(head.x, head.z + dz - wall)) head.z += dz;
      }
      return true;
    },
  };
}
