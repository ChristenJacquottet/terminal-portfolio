"""Bake the two shipped prairie HDRs with the project's Three.js version.

Run from the repository root after npm install. Requires Python Playwright and Chromium.
"""
import argparse
import base64
import gzip
import struct
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


def bake(browser, directory):
    modules = Path("node_modules/three")
    files = {
        "/three.module.js": modules / "build/three.module.js",
        "/three.core.js": modules / "build/three.core.js",
        "/HDRLoader.js": modules / "examples/jsm/loaders/HDRLoader.js",
        "/environment.hdr": directory / "traverse-light.hdr",
    }
    page = browser.new_page()

    def serve(route):
        path = urlparse(route.request.url).path
        if path == "/":
            route.fulfill(content_type="text/html", body=
                '<script type="importmap">{"imports":{"three":"/three.module.js"}}</script>')
        elif path in files:
            route.fulfill(path=files[path], content_type=(
                "text/javascript" if path.endswith(".js") else "application/octet-stream"))
        else:
            route.abort()

    page.route("http://bake.test/**", serve)
    page.goto("http://bake.test/")
    width, height, encoded = page.evaluate("""async () => {
        const { WebGLRenderer, PMREMGenerator } = await import('three');
        const { HDRLoader } = await import('/HDRLoader.js');
        const renderer = new WebGLRenderer();
        const hdr = await new HDRLoader().loadAsync('/environment.hdr');
        const generator = new PMREMGenerator(renderer);
        const target = generator.fromEquirectangular(hdr);
        const { width, height } = target;
        const data = new Uint16Array(width * height * 4);
        renderer.readRenderTargetPixels(target, 0, 0, width, height, data);
        const bytes = new Uint8Array(data.buffer);
        let raw = '';
        for (let i = 0; i < bytes.length; i += 8192)
            raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
        target.dispose(); generator.dispose(); hdr.dispose(); renderer.dispose();
        return [width, height, btoa(raw)];
    }""")
    page.close()
    pixels = base64.b64decode(encoded)
    if not any(pixels) or len(pixels) != width * height * 8:
        raise ValueError("Invalid half-float reflection map")
    dest = directory / "prairie-reflections.bin"
    dest.write_bytes(gzip.compress(struct.pack("<II", width, height) + pixels, mtime=0))
    print(dest, width, height, dest.stat().st_size)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="Use an existing Chromium executable")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        for directory in (Path("public/textures"), Path("public/textures/half")):
            bake(browser, directory)
        browser.close()
