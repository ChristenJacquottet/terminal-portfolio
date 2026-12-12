"""Capture the opening desk's filtered HDR reflections from the live Three renderer.

Run a dev server, install Python Playwright and its Chromium, then run
    python scripts/bake-desk-reflections.py http://localhost:5173
"""
import array
import argparse
import base64
import gzip
import struct
from pathlib import Path

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("origin")
parser.add_argument("--time", choices=("dusk", "night", "studio"), default="dusk")
parser.add_argument("--chromium", help="Use an existing Chromium executable")
args = parser.parse_args()

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=args.chromium)
    mobile = args.time == "studio"
    page = browser.new_page(viewport={"width": 390 if mobile else 1440, "height": 844 if mobile else 900},
                            has_touch=mobile, is_mobile=mobile, reduced_motion="reduce")
    page.add_init_script("""window.__THREE_DEVTOOLS__ = new EventTarget();
      __THREE_DEVTOOLS__.addEventListener('observe', ({detail: renderer}) => {
        if (!renderer.isWebGLRenderer) return;
        const targets = new WeakMap();
        const setTarget = renderer.setRenderTarget.bind(renderer);
        renderer.setRenderTarget = (rt, ...args) => {
          if (rt) targets.set(rt.texture, rt);
          return setTarget(rt, ...args);
        };
        const render = renderer.render.bind(renderer);
        renderer.render = (scene, camera) => {
          if (camera.isPerspectiveCamera && !renderer.getRenderTarget()) {
            const target = targets.get(scene.environment);
            if (target) window.readProbe = () => {
              const {width, height} = target;
              const data = new Uint16Array(width * height * 4);
              renderer.readRenderTargetPixels(target, 0, 0, width, height, data);
              const bytes = new Uint8Array(data.buffer);
              let raw = '';
              for (let i=0; i<bytes.length; i+=8192) raw += String.fromCharCode(...bytes.subarray(i,i+8192));
              return [width, height, btoa(raw)];
            };
          }
          return render(scene, camera);
        };
      });""")
    page.goto(args.origin.rstrip("/") + "/?bake-room#exit")
    page.locator(".hud-rail:not([hidden]) .hud-seg button:not(:disabled)").first.wait_for(timeout=90000)
    if args.time == "night":
        page.evaluate("window.duskProbe = __desk.scene.environment; __desk.api().setTime('night')")
        page.wait_for_function("__desk.scene.environment !== window.duskProbe")
        page.evaluate("__desk.draw()")
    width, height, encoded = page.evaluate("window.readProbe()")
    browser.close()

pixels = base64.b64decode(encoded)
if not any(pixels) or len(pixels) != width * height * 8:
    raise ValueError("Renderer did not return a half-float RGBA environment")
output = Path(__file__).resolve().parents[1] / f"public/textures/desk-{args.time}.bin"
if args.time == "studio":
    # RoomEnvironment is exactly neutral. Delta-code its one half-float channel
    # across each row and bit-pack the two possible half-float alpha values.
    values = array.array("H")
    values.frombytes(pixels)
    if values[::4] != values[1::4] or values[::4] != values[2::4]:
        raise ValueError("Studio reflection contains colour")
    luminance = values[::4]
    alpha = bytearray((len(luminance)+7)//8)
    delta = array.array("H")
    for i, v in enumerate(luminance):
        delta.append((v - (luminance[i-1] if i % width else 0)) & 65535)
        a = values[4*i+3]
        if a not in (0,15360):
            raise ValueError("Unexpected studio alpha")
        if a:
            alpha[i//8] |= 1 << (i%8)
    pixels = delta.tobytes() + alpha
output.write_bytes(gzip.compress(struct.pack("<II", width, height) + pixels, mtime=0))
print(f"{output.name}: {width} x {height}, {output.stat().st_size:,} bytes")
