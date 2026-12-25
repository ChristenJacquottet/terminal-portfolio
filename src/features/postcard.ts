// A postcard from 2032: a frame of the cabin, graded like old film, contact-printed with its rebate
// onto a card and slid up over the desk to keep. Everything here is drawn once, on a click, with a
// 2D canvas; nothing runs before a photo is taken or after its card is closed.
const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
const CAPTION = "RELAY 23 · NORTH TEXAS · DEC 2032";
const SITE = "christenjacquottet.com";
const PAPER = "#efe7d6";
const INK = "#2b2620";
const EDGE = "#eba53c";

/** Where a pixel of the page under the glass lands on the photo. */
type Project = (x: number, y: number) => [number, number];

/**
 * The terminal is a web page behind a hole in the WebGL canvas, so a copy of the canvas alone has an
 * empty screen. This sets the page's visible text again on `g`, each run in its own perspective.
 */
export function paintPage(g: CanvasRenderingContext2D, page: HTMLElement, project: Project) {
  // Measured flat: the 3D transforms come off and go back on within this task, so it never shows.
  const lifted: [HTMLElement, string][] = [];
  for (let el: HTMLElement | null = page; el && !el.classList.contains("desk-css"); el = el.parentElement) {
    lifted.push([el, el.style.transform]);
    el.style.transform = "none";
  }
  const range = document.createRange();
  g.save();
  try {
    const frame = page.getBoundingClientRect();
    /** Draws in a rectangle's own pixels, laid where the glass puts them. */
    const lay = (box: DOMRect, draw: (w: number, h: number) => void) => {
      const { width: w, height: h } = box;
      if (!w || !h) return;
      const x = box.left - frame.left, y = box.top - frame.top;
      const a = project(x, y), b = project(x + w, y), c = project(x, y + h);
      g.setTransform((b[0] - a[0]) / w, (b[1] - a[1]) / w, (c[0] - a[0]) / h, (c[1] - a[1]) / h, a[0], a[1]);
      draw(w, h);
    };
    const set = (text: string, box: DOMRect) => {
      if (!text.trim()) return;
      lay(box, (w, h) => {
        const m = g.measureText(text);
        const ascent = m.fontBoundingBoxAscent, descent = m.fontBoundingBoxDescent;
        g.fillText(text, 0, (h * ascent) / (ascent + descent), w);
      });
    };
    /** One line of a text node, split where the page wrapped it. */
    const line = (node: Text, from: number, to: number) => {
      range.setStart(node, from);
      range.setEnd(node, to);
      const boxes = range.getClientRects();
      if (boxes.length < 2) {
        if (boxes.length) set(node.data.slice(from, to), boxes[0]);
        return;
      }
      let start = from;
      let row: DOMRect | null = null;
      for (let i = from; i < to; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect();
        if (row && box.top > row.top + row.height / 2) {
          set(node.data.slice(start, i), row);
          start = i;
          row = null;
        }
        row = row ? new DOMRect(row.left, row.top, Math.max(row.width, box.right - row.left), row.height) : box;
      }
      if (row) set(node.data.slice(start, to), row);
    };
    const visit = (el: Element, alpha: number) => {
      const box = el.getBoundingClientRect();
      if (box.bottom < frame.top || box.top > frame.bottom || el instanceof HTMLInputElement) return;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") return;
      const seen = alpha * Number(style.opacity);
      const dress = () => {
        g.globalAlpha = seen;
        g.fillStyle = g.strokeStyle = style.color;
        g.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        // The tube's bloom, when the scheme has one.
        g.shadowColor = style.color;
        g.shadowBlur = style.textShadow === "none" ? 0 : 5;
      };
      dress();
      if (parseFloat(style.borderTopWidth)) lay(box, (w, h) => g.strokeRect(0.5, 0.5, w - 1, h - 1));
      for (const child of el.childNodes) {
        if (child instanceof Element) {
          visit(child, seen);
          dress();
        } else if (child instanceof Text) {
          let from = 0;
          for (const part of child.data.split("\n")) {
            if (part) line(child, from, from + part.length);
            from += part.length + 1;
          }
        }
      }
    };
    visit(page, 1);
  } finally {
    for (const [el, transform] of lifted) el.style.transform = transform;
    g.restore();
  }
}

function sheet(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")!];
}

/** Fills with a blend mode, and puts the brush back. */
function wash(g: CanvasRenderingContext2D, mode: GlobalCompositeOperation, fill: string | CanvasGradient | CanvasPattern, alpha = 1) {
  g.save();
  g.globalCompositeOperation = mode;
  g.globalAlpha = alpha;
  g.fillStyle = fill;
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}

function grain(g: CanvasRenderingContext2D, alpha: number, size: number) {
  const [tile, t] = sheet(256, 256);
  const noise = t.createImageData(256, 256);
  for (let i = 0; i < noise.data.length; i += 4) {
    // two throws make most grains faint and a few dark, like silver
    noise.data.fill(128 + (Math.random() + Math.random() - 1) * 127, i, i + 3);
    noise.data[i + 3] = 255;
  }
  t.putImageData(noise, 0, 0);
  const pattern = g.createPattern(tile, "repeat")!;
  pattern.setTransform(new DOMMatrix().scale(size));
  wash(g, "overlay", pattern, alpha);
}

/** Crops the frame to the print (3:2, or 4:5 from an upright screen) and grades it like warm old film. */
export function developFilm(frame: HTMLCanvasElement): HTMLCanvasElement {
  const upright = frame.width < frame.height;
  const [photo, g] = sheet(upright ? 1080 : 1500, upright ? 1350 : 1000);
  const { width: w, height: h } = photo;
  const k = Math.max(w / frame.width, h / frame.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(frame, (w - frame.width * k) / 2, (h - frame.height * k) / 2, frame.width * k, frame.height * k);
  wash(g, "soft-light", "#ffb163", 0.24);
  wash(g, "multiply", "#fff0d9", 0.8);
  wash(g, "screen", "#17100d"); // no true black in a print this old
  const corners = g.createRadialGradient(w / 2, h * 0.48, h * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
  corners.addColorStop(0, "#fff");
  corners.addColorStop(1, "#6d5f58");
  wash(g, "multiply", corners);
  // The back of the camera has never quite closed.
  const leak = g.createRadialGradient(w * 1.02, h * 0.18, 0, w * 1.02, h * 0.18, w * 0.42);
  leak.addColorStop(0, "rgba(255,122,38,.62)");
  leak.addColorStop(0.45, "rgba(255,84,30,.2)");
  leak.addColorStop(1, "rgba(255,60,20,0)");
  wash(g, "screen", leak);
  grain(g, 0.13, 1.5);
  return photo;
}

/** Text around a circle, reading clockwise over the top or anticlockwise under the bottom. */
function around(g: CanvasRenderingContext2D, text: string, radius: number, spread: number, under = false) {
  const side = under ? -1 : 1;
  [...text].forEach((ch, i) => {
    g.save();
    g.rotate(side * ((i / (text.length - 1) - 0.5) * spread));
    g.fillText(ch, 0, -side * radius);
    g.restore();
  });
}

function postmark(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.2);
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 0.74;
  g.strokeStyle = g.fillStyle = "#a8361f";
  g.lineWidth = r * 0.035;
  for (const k of [1, 0.66]) {
    g.beginPath();
    g.arc(0, 0, r * k, 0, Math.PI * 2);
    g.stroke();
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `600 ${r * 0.2}px ${MONO}`;
  around(g, "NORTH TEXAS", r * 0.83, 2.15);
  around(g, "RELAY 23", r * 0.83, 1.4, true);
  g.font = `600 ${r * 0.3}px ${MONO}`;
  g.fillText("DEC", 0, -r * 0.2);
  g.fillText("2032", 0, r * 0.17);
  // the cancelling bars run off to the left, over the stamp that isn't there
  g.lineWidth = r * 0.045;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    for (let s = 0; s <= 40; s++) g.lineTo(-r * (1.12 + s * 0.045), i * r * 0.26 + Math.sin(s * 0.42) * r * 0.07);
    g.stroke();
  }
  g.restore();
}

/** Prints the photo, film edges and all, on a card; resolves to the finished PNG. */
export async function printPostcard(photo: HTMLCanvasElement, exposure: number): Promise<Blob> {
  const { width: pw, height: ph } = photo;
  const pad = 64, side = 40, rebate = 100, foot = 206;
  const [card, g] = sheet(pw + 2 * (pad + side), ph + pad + 2 * rebate + foot);
  const { width: w, height: h } = card;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, w, h);

  // The strip of film the print was made from: perforations, and the maker's marks along its edge.
  const right = w - pad, bottom = pad + 2 * rebate + ph;
  g.fillStyle = "#15110e";
  g.fillRect(pad, pad, right - pad, bottom - pad);
  g.fillStyle = PAPER;
  const holes = Math.round((right - pad) / 76), pitch = (right - pad) / holes;
  for (const y of [pad + 15, bottom - 15 - 34]) {
    for (let i = 0; i < holes; i++) {
      g.beginPath();
      g.roundRect(pad + (i + 0.5) * pitch - 23, y, 46, 34, 8);
      g.fill();
    }
  }
  g.fillStyle = EDGE;
  g.font = `600 21px ${MONO}`;
  g.textBaseline = "middle";
  for (const [y, marks] of [
    [pad + rebate - 23, ["RELAY 23", "SAFETY FILM", `▸ ${exposure}`]],
    [bottom - rebate + 23, [`${exposure}A ▸`, "KEEP FROM FROST", "5219"]],
  ] as const) {
    marks.forEach((mark, i) => {
      g.textAlign = (["left", "center", "right"] as const)[i];
      g.fillText(mark, [pad + side, w / 2, right - side][i], y);
    });
  }
  g.drawImage(photo, pad + side, pad + rebate);

  // The date back, burnt into the corner of the frame.
  g.save();
  g.textAlign = "right";
  g.font = `52px VT323, ${MONO}`;
  g.fillStyle = "#ffb45e";
  g.shadowColor = "#ff5a1f";
  g.shadowBlur = 14;
  g.fillText("'32 12", right - side - 38, bottom - rebate - 44);
  g.restore();

  g.fillStyle = INK;
  g.textAlign = "left";
  g.font = `600 34px ${MONO}`;
  g.fillText(CAPTION, pad, bottom + 74);
  g.globalAlpha = 0.72;
  g.font = `400 27px ${MONO}`;
  g.fillText(SITE, pad, bottom + 126);
  g.globalAlpha = 1;
  postmark(g, right - 92, bottom + 106, 86);

  // Handled for a while: the paper's tooth, and a brown edge.
  grain(g, 0.08, 2.2);
  const age = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.52);
  age.addColorStop(0, "#fff");
  age.addColorStop(1, "#dfc9a6");
  wash(g, "multiply", age);
  return new Promise((resolve, reject) => card.toBlob((png) => (png ? resolve(png) : reject(new Error("The postcard could not be printed"))), "image/png"));
}

/** The faces the card is set in; a slow font never holds up the shutter. */
export function loadFaces() {
  const faces = Promise.all([document.fonts.load(`600 34px ${MONO}`), document.fonts.load("52px VT323")]).catch(() => {});
  return Promise.race([faces, new Promise((done) => setTimeout(done, 700))]);
}

let shown: HTMLDialogElement | null = null;
export const postcardOpen = () => shown !== null;

/** Slides the card up over the desk, to save or put away. */
export function showPostcard(url: string, exposure: number) {
  if (shown) return;
  const dialog = (shown = document.createElement("dialog"));
  dialog.className = "postcard";
  dialog.setAttribute("aria-label", "Postcard from 2032");
  dialog.innerHTML = `
    <figure class="postcard-card"><img alt="Your photo of the cabin, printed as a postcard: ${CAPTION}" /></figure>
    <div class="postcard-bar">
      <p><i class="hud-led"></i>Postcard from 2032</p>
      <a class="hud-btn hud-go" download="postcard-from-2032-no-${exposure}.png">Save PNG</a>
      <button type="button" class="hud-btn">Close</button>
    </div>`;
  const card = dialog.querySelector<HTMLElement>("figure")!;
  dialog.querySelector("img")!.src = url;
  dialog.querySelector("a")!.href = url;
  let leaving = false;
  const dismiss = async () => {
    if (leaving) return;
    leaving = true;
    dialog.classList.add("leaving");
    await Promise.allSettled(dialog.getAnimations({ subtree: true }).map((a) => a.finished));
    dialog.close();
  };
  dialog.querySelector("button")!.onclick = () => void dismiss();
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    void dismiss();
  });
  // However it closes: the browser may insist on a second Escape.
  dialog.addEventListener("close", () => {
    shown = null;
    dialog.remove();
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) void dismiss();
  });
  dialog.addEventListener("keydown", (e) => e.stopPropagation()); // the terminal and the desk listen too
  // It tips towards the pointer, like something held.
  dialog.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    card.style.setProperty("--tip-x", `${(0.5 - e.clientY / innerHeight) * 7}deg`);
    card.style.setProperty("--tip-y", `${(e.clientX / innerWidth - 0.5) * 9}deg`);
  });
  document.body.append(dialog);
  dialog.showModal();
}
