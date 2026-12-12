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

// Copy only the last rendered sill frame, before WebGL discards its
// drawing buffer. Hold that view through loading, then dissolve into the
// matching camera. The snapshot can move in and out of the modal top layer.
let sheet: HTMLCanvasElement | undefined;
export const veil = {
  hold(source: HTMLCanvasElement) {
    sheet?.remove();
    const frame = document.createElement("canvas");
    frame.className = "threshold-veil";
    frame.setAttribute("aria-hidden", "true");
    frame.width = source.width;
    frame.height = source.height;
    frame.getContext("2d")?.drawImage(source, 0, 0);
    sheet = frame;
    document.body.append(frame);
  },
  mount(parent: HTMLElement) {
    if (sheet) parent.append(sheet);
  },
  async lower(ms: number) {
    const frame = sheet;
    if (!frame) return;
    sheet = undefined;
    if (!reduced()) await frame.animate({ opacity: [1, 0] }, { duration: ms, easing: "ease-in-out" }).finished;
    frame.remove();
  },
};
