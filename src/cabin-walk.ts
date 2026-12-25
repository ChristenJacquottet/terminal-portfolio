import { audio } from "./audio";
import type { Vector3 } from 'three';
import { deskDatumX, starboardDatum } from './cabin';
import grid from './playable-walk-grid.json';

// Keep eye height and lens continuous across the aft sill.
export const STANDING_EYE = 1.64;
export const walkingFov = (aspect: number) => aspect < 1 ? 72 : 61;
/** The lowest a walker looks, in radians. There is no body to see, so the frame ends ahead of the feet. */
export const LOOK_DOWN = .83;

// This mask already includes the body radius and is available before bay meshes stream.
const blocked=Uint8Array.from(atob(grid.bits),byte=>byte.charCodeAt(0));
export function clearToStand(x:number,z:number){
  const col=Math.floor((x-deskDatumX-grid.xmin)/grid.step);
  const row=Math.floor((z-starboardDatum-grid.zmin)/grid.step);
  if(col<0||row<0||col>=grid.cols||row>=grid.rows)return false;
  const index=row*grid.cols+col;
  return !(blocked[index>>3]&(1<<(index%8)));
}

type Motion = "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight";
const keys: Record<string, Motion> = {
  KeyW: "forward", KeyS: "back", KeyA: "left", KeyD: "right",
  ArrowUp: "forward", ArrowDown: "back", ArrowLeft: "turnLeft", ArrowRight: "turnRight",
};

export function cabinWalk(enabled: () => boolean, request: () => void, canStand = clearToStand, dialog?: HTMLElement, surface: "deck-step" | "snow-step" = "deck-step") {
  const held = new Map<string, Motion>();
  let previous = 0, toNextFoot = .32, foot = 1;
  const clear = () => { held.clear(); previous = 0; toNextFoot = .32; };
  const hold = (id: string, motion: Motion) => {
    if (!held.size) previous = performance.now();
    held.set(id, motion);
    request();
  };
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", clear);
  window.addEventListener("keydown", e => {
    if (!enabled() || !keys[e.code] || e.altKey || e.ctrlKey || e.metaKey ||
        (e.target instanceof Element && (e.target.closest("input, textarea, select, [contenteditable=true]") || e.target.closest("dialog, [role=dialog]") && !dialog?.contains(e.target)))) return;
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
      const startX = head.x, startZ = head.z;
      for (let i = 0; i < steps; i++) {
        if (canStand(head.x + dx, head.z - wall)) head.x += dx;
        if (canStand(head.x, head.z + dz - wall)) head.z += dz;
      }
      toNextFoot -= Math.hypot(head.x - startX, head.z - startZ);
      if (toNextFoot <= 0) {
        foot *= -1;
        audio.play(surface, {pan: foot * .12});
        toNextFoot += .68;
      }
      return true;
    },
  };
}
