// Shared pieces of the cabin's instrument HUD (style.css, `.hud-*`): the credits popover behind the
// quiet info button, and the veil that covers the cut between the warm cabin and the frozen prairie.

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const INFO_ICON = `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 7.3v4"/><path d="M8 4.7v.2"/></svg>`;

/**
 * Fills `root` with an info button and the popover it opens. `html` is the attribution, shown in
 * full when asked for: a click outside or Escape closes it again.
 */
export function infoPopover(root: HTMLElement, label: string, html: string) {
  const id = `${root.id || "hud-info"}-panel`;
  root.classList.add("hud-info");
  root.innerHTML = `<button type="button" class="hud-btn hud-icon" aria-expanded="false" aria-controls="${id}" aria-label="${label}">${INFO_ICON}</button>
    <div class="hud-pop" id="${id}" role="region" aria-label="${label}" hidden><p class="hud-pop-title"><i class="hud-led"></i>${label}</p>${html}</div>`;
  const button = root.querySelector("button")!;
  const panel = root.querySelector<HTMLElement>(".hud-pop")!;
  const set = (open: boolean) => {
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", (e) => {
    e.stopPropagation();
    set(panel.hidden);
  });
  for (const type of ["pointerdown", "pointerup"] as const) root.addEventListener(type, (e) => e.stopPropagation());
  window.addEventListener("pointerdown", (e) => {
    if (!panel.hidden && !root.contains(e.target as Node)) set(false);
  }, true);
  // Escape closes the popover first; whatever else it would do (sit down, step inside) waits a press.
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || panel.hidden) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    set(false);
    button.focus({ preventScroll: true });
  }, true);
  return { panel, close: () => set(false) };
}

let sheet: HTMLDivElement | undefined;
function node() {
  if (!sheet) {
    sheet = document.createElement("div");
    sheet.className = "threshold-veil";
    sheet.setAttribute("aria-hidden", "true");
    sheet.hidden = true;
    document.body.append(sheet);
  }
  return sheet;
}
let fading = 0;
function fade(to: number, ms: number) {
  const el = node();
  const id = ++fading;
  const duration = reduced() ? Math.min(ms, 90) : ms;
  return new Promise<void>((resolve) => {
    el.hidden = false;
    el.style.transition = `opacity ${duration}ms ${to ? "cubic-bezier(.45,0,.75,1)" : "cubic-bezier(.2,.1,.3,1)"}`;
    void el.offsetWidth;
    el.style.opacity = String(to);
    window.setTimeout(() => {
      if (id === fading && !to) el.hidden = true;
      resolve();
    }, duration + 34);
  });
}

/**
 * The hatch threshold: a breath of cold air over the whole view while the scene behind it changes
 * between the cabin and the prairie. Pale frost at dusk, dark steel at night.
 */
export const veil = {
  raise(night: boolean, ms: number) {
    node().dataset.night = String(night);
    return fade(1, ms);
  },
  lower(ms: number) {
    return fade(0, ms);
  },
  /** Carries the veil, as it is, into another layer (the exterior's modal dialog, and back). */
  mount(parent: HTMLElement) {
    if (node().parentElement !== parent) parent.append(node());
  },
};
