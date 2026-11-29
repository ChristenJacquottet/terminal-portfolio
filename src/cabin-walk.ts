// Fixed equipment footprints in metres from the starboard wall. They apply before a bay streams in.
import type { Vector3 } from "three";

import { noseX, rearX, width } from "./hull-layout";

type Footprint = readonly [number, number, number, number]; // minX, maxX, minZ, maxZ
const equipment: Footprint[] = [
  [-2.77,-2.09,.17,3.48],       // engine enclosure and dashboard
  [-1.97,-1.13,1.32,1.94],      // driver
  [-1.97,-1.13,2.34,2.97],      // navigator
  [-1.89,-1.81,0,1.13],         // radio room jamb
  [-1.40,-1.32,2.94,3.84],      // sleeping compartment bulkhead
  [-1.25,.56,2.84,3.84],        // berths, boots and ladder
  [-1.82,-1.07,0,1.05],         // desk chair and cases
  [-.92,1.18,0,1.00],           // radio bench
  [1.15,2.10,0,.68],            // compute rack
  [2.06,4.08,0,.74],            // galley counter
  [.67,2.58,3.13,3.84],         // nursery
  [2.67,3.50,2.78,3.84],        // mess table and stool
  [4.06,4.24,0,1.26],           // wet entrance frame
  [3.56,3.64,2.64,3.84],
  [4.14,5.17,.10,1.18],         // heat and water
  [3.63,4.55,2.70,3.74],        // wash closet
  [4.61,5.13,2.61,3.79],        // restrained cargo and wet gear
];
const radius = .18;
export function clearToStand(x: number, z: number) {
  if (x < noseX(3.70) + radius || x > rearX - radius || z < radius || z > width - radius) return false;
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
