"""Record real input against a production build. Run npm run build, then npm run playtest."""
import argparse
import base64
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from time import monotonic

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.getenv("PLAYWRIGHT_BROWSERS_PATH") or
             Path(os.getenv("LOCALAPPDATA", Path.home() / ".cache")) / "ms-playwright")
FPS = 30

# Tee only the app's final mix, never the desktop or microphone. The first keypress
# unlocks Web Audio during boot. This node lives only in the Playwright page.
AUDIO = """
(() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(target, ...args) {
    if (target === this.context.destination && !window.mix) {
      window.mix = this.context.createMediaStreamDestination();
      connect.call(this, mix);
    }
    return connect.call(this, target, ...args);
  };
  window.startMix = () => {
    const recorder = new MediaRecorder(mix.stream, {mimeType: 'audio/webm;codecs=opus'});
    const ready = new Promise(resolve => {
      recorder.ondataavailable = event => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(event.data);
      };
    });
    window.stopMix = () => { recorder.stop(); return ready; };
    recorder.start();
  };
})();
"""


def installed(component, *names):
    def build(path):
        return int(re.search(r"\d+$", path.name)[0])
    for folder in sorted(CACHE.glob(component + "-[0-9]*"), key=build, reverse=True):
        for candidate in folder.rglob("*"):
            if candidate.name in names and candidate.is_file():
                yield str(candidate)


def binaries(args):
    chrome = args.chromium or next(installed("chromium_headless_shell", "chrome-headless-shell.exe",
                                             "chrome-headless-shell"), None)
    chrome = chrome or next(installed("chromium", "chrome.exe", "chrome"), None)
    if not chrome:
        raise SystemExit("Install Playwright Chromium or pass --chromium PATH.")
    # Some Playwright builds ship a VP8-only muxer. Prefer the cache if it has x264.
    encoders = [args.ffmpeg] if args.ffmpeg else [
        *installed("ffmpeg", "ffmpeg-win64.exe", "ffmpeg-linux", "ffmpeg-mac"), shutil.which("ffmpeg")]
    for exe in filter(None, encoders):
        check = subprocess.run([exe, "-hide_banner", "-encoders"], capture_output=True)
        if b"libx264 " in check.stdout:
            return chrome, exe
    raise SystemExit("Install ffmpeg with libx264 on PATH or pass --ffmpeg PATH.")


@contextmanager
def preview(url):
    if url:
        yield url.rstrip("/") + "/"
        return
    proc = subprocess.Popen(["node", "scripts/serve-review.mjs", "--host", "127.0.0.1", "--port", "0"],
                            cwd=ROOT, stdout=subprocess.PIPE, text=True)
    try:
        address = proc.stdout.readline().strip()
        if not address.endswith("/review/"):
            raise RuntimeError("Production preview failed. Run npm run build first.")
        yield address.removesuffix("review/")
    finally:
        proc.terminate()
        proc.wait()


class Capture:
    """Keep compositor timestamps. A static HUD may not submit another frame for seconds."""
    def __init__(self, page):
        self.page = page
        self.cdp = page.context.new_cdp_session(page)
        self.frames = []
        self.cues = {}
        self.cdp.on("Page.screencastFrame", self.frame)

    def frame(self, event):
        self.frames.append((event["metadata"]["timestamp"], base64.b64decode(event["data"])))
        self.cdp.send("Page.screencastFrameAck", {"sessionId": event["sessionId"]})

    def start(self):
        self.page.wait_for_function("window.mix?.context.state === 'running'", timeout=5000)
        self.page.evaluate("startMix()")
        self.cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92})
        self.start_time = monotonic()
        self.page.wait_for_timeout(400)

    def poster(self):
        self.poster_time = monotonic() - self.start_time

    def cue(self, name):
        self.cues[name] = round(monotonic() - self.start_time, 2)

    def stop(self):
        self.duration = monotonic() - self.start_time
        # Stop accepting late frames before the context closes. Otherwise a
        # final acknowledgement can race teardown after a successful take.
        self.cdp.remove_listener("Page.screencastFrame", self.frame)
        self.cdp.send("Page.stopScreencast")
        self.audio = base64.b64decode(self.page.evaluate("stopMix()"))
        if len(self.frames) < 2:
            raise RuntimeError("Chromium sent no usable frames")

    def encode(self, exe, directory, name):
        # Fill stills and resample the original presentation times at constant 30 fps.
        frames = sorted(self.frames, key=lambda item: item[0])
        count = round(self.duration * FPS)
        file = directory / (name + ".mp4")
        command = [exe, "-hide_banner", "-loglevel", "error", "-y"]
        audio = directory / "mix.webm"
        audio.write_bytes(self.audio)
        limit = min(3000, int(21500 / self.duration) - 96)
        with subprocess.Popen(command + [
                "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", str(FPS), "-i", "-",
                "-i", audio, "-c:a", "aac", "-b:a", "96k", "-t", str(count / FPS),
                "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-g", "60",
                "-pix_fmt", "yuv420p", "-maxrate", f"{limit}k", "-bufsize", "1800k",
                "-movflags", "+faststart", file], stdin=subprocess.PIPE) as encoder:
            current = 0
            for n in range(count):
                while current + 1 < len(frames) and frames[current + 1][0] - frames[0][0] <= n / FPS:
                    current += 1
                encoder.stdin.write(frames[current][1])
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError(f"Encoding {file} failed")
        subprocess.run(command + ["-ss", str(self.poster_time), "-i", file, "-frames:v", "1",
                                  "-q:v", "2", directory / (name + ".jpg")], check=True)
        return {"id": name, "duration": round(count / FPS, 3), "bytes": file.stat().st_size,
                "videoFps": FPS, "posterTime": round(self.poster_time, 2), "cues": self.cues}


# Observe the same production renderer as benchmark-cabin.py. Convert deck coordinates to
# pointer targets using the live camera. All changes of pose, light and state go through input.
GUIDE = """
() => {
  window.cabinScene = probe.scene;
  const origin = probe.scene.getObjectByName('Aft threshold pilot').parent
    .getWorldPosition(probe.camera.position.clone());
  window.eye = () => probe.camera.position.clone().sub(origin).toArray();
  window.project = (at, outside) => {
    const v = probe.camera.position.clone().fromArray(at);
    if (!outside) v.add(origin);
    v.project(probe.camera);
    return [(1+v.x)*innerWidth/2, (1-v.y)*innerHeight/2];
  };
  window.direction = () => probe.camera.getWorldDirection(probe.camera.position.clone()).toArray();
}
"""


class Tour:
    def __init__(self, page, mobile):
        self.page, self.mobile = page, mobile
        self.wait, self.js = page.wait_for_timeout, page.evaluate
        self.until = page.wait_for_function
        self.movie = Capture(page)
        self.width, self.height = page.viewport_size["width"], page.viewport_size["height"]

    def command(self, command):
        self.page.locator("#prompt-line:not([hidden])").wait_for(state="attached")
        self.page.keyboard.type(command, delay=68)
        self.page.keyboard.press("Enter")

    def enter(self, show=False):
        if show or self.mobile:
            self.movie.start()
        if show:
            self.command("theme amber")
            self.wait(500)
        self.command("exit")
        if show or self.mobile:
            self.movie.cue("Exit")
        self.until("window.deskInteractiveAt && probe.scene?.getObjectByName('Aft threshold pilot')")
        self.js(GUIDE)
        self.wait(1050)
        if not (show or self.mobile):
            self.movie.start()
        else:
            self.movie.cue("Desk")

    def stand(self, measure=False):
        heading = "(() => {const [x,,z] = direction(); return Math.atan2(-x, -z)})()"
        yaw = self.js(heading)
        self.movie.cue("Rise")
        button = self.page.locator("#desk-hud .hud-seg button").last
        (button.tap if self.mobile else button.click)()
        self.until("document.querySelector('#desk .walk-pad:not([hidden])') && !document.querySelector('#desk-hud button:disabled')")
        if abs(math.remainder(self.js(heading) - yaw, 2 * math.pi)) > .02 or not 1.63 <= self.js("eye()[1]") <= 1.65:
            raise RuntimeError("Standing changed heading or missed eye height")
        if not measure:
            self.wait(360)

    @contextmanager
    def sample(self, label):
        self.js("probe.draws = []; probe.recording = true")
        yield
        times = self.js("probe.recording = false; probe.draws")
        if len(times) < 2:
            raise RuntimeError("No render samples for " + label)
        self.sample_name = label
        self.fps = round(1000 * (len(times) - 1) / (times[-1] - times[0]), 1)

    def touch(self, kind, *xy):
        points = [{"x": xy[0], "y": xy[1]}] if xy else []
        self.movie.cdp.send("Input.dispatchTouchEvent", {"type": "touch" + kind, "touchPoints": points})

    def drag(self, dx, dy):
        if max(abs(dx), abs(dy)) < 6:
            return
        x, y = (self.width - dx) / 2, (self.height - dy) / 2
        if self.mobile:
            self.touch("Start", x, y)
        else:
            self.page.mouse.move(x, y)
            self.page.mouse.down()
        steps = round(11 + abs(dx / self.width) * 40)
        for i in range(1, steps + 1):
            k = (1 - math.cos(math.pi * i / steps)) / 2
            at = x + dx * k, y + dy * k
            if self.mobile:
                self.touch("Move", *at)
            else:
                self.page.mouse.move(*at)
        if self.mobile:
            self.touch("End")
        else:
            self.page.mouse.up()
        self.wait(470)

    def face(self, x, y, z):
        # The walking lens turns pi radians across the viewport (desk.ts turnHead).
        px, py, pz = self.js("eye()")
        vx, vy, vz = self.js("direction()")
        yaw = math.atan2(px - x, pz - z) - math.atan2(-vx, -vz)
        dx = math.remainder(yaw, 2 * math.pi) * self.width / math.pi
        dy = (math.atan2(y - py, math.hypot(px - x, pz - z)) - math.asin(vy)) * self.height / 2.1
        parts = math.ceil(max(abs(dx) / self.width, abs(dy) / self.height) / .88)
        for _ in range(parts):
            self.drag(dx / parts, dy / parts)

    def walk(self, x, z, sample=None):
        self.face(x, 1.46, z)
        if sample:
            with self.sample(sample):
                self.forward(x, z)
        else:
            self.forward(x, z)
        self.wait(240)

    def forward(self, x, z):
        # The aisle runs along +X, then turns towards +Z at the aft airlock.
        if self.mobile:
            box = self.page.get_by_role("button", name="Move forward").bounding_box()
            self.touch("Start", box["x"] + box["width"]/2, box["y"] + box["height"]/2)
        else:
            self.page.keyboard.down("w")
        try:
            self.until("([x,z]) => z>0 ? eye()[2]>=z-.05 : eye()[0]>=x-.05",
                       arg=[x, z], timeout=5200)
        finally:
            if self.mobile:
                self.touch("End")
            else:
                self.page.keyboard.up("w")

    def hover(self, label, x, y):
        # Search a small area around thin switchgear, checking the actual DOM label.
        for r in [0, 6, 15, 30, 48]:
            for a, b in ([(0, 0)] if not r else [(0, -r), (0, r), (r, 0), (-r, 0), (r, -r), (-r, -r)]):
                self.page.mouse.move(x + a, y + b)
                self.js("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))")
                shown = self.js("document.querySelector('.prop-label:not([hidden]) b')?.textContent")
                if shown == label:
                    self.wait(450)
                    if label:
                        self.movie.cue(label)
                    return x + a, y + b
        raise RuntimeError(f"Could not find {label} at {x}, {y}")

    def use(self, label, at, caption=None, outside=False):
        point = self.js("p => project(...p)", [at, outside])
        if self.mobile:
            self.page.touchscreen.tap(*point)
        else:
            if label:
                point = self.hover(label, *point)
            self.page.mouse.click(*point)
            self.page.mouse.move(8, 90)
        if caption:
            self.until("s => document.querySelector('#desk-hud .hud-readout.held')?.textContent.includes(s)",
                       arg=caption, timeout=1800)
            self.wait(880)
            self.movie.cue(caption)
            if self.mobile:
                gap, hint = self.js("""() => {
                    const pad = document.querySelector('#desk .walk-pad').getBoundingClientRect();
                    const rail = document.querySelector('#desk-hud').getBoundingClientRect();
                    return [rail.top - pad.bottom, document.querySelector('#desk-hud .hud-tip').offsetHeight];
                }""")
                if gap < 10 or hint:
                    raise RuntimeError(f"Caption overlaps movement controls: gap {gap}, hint {hint}")

    def seated(self):
        self.enter(show=True)
        self.movie.poster()
        self.drag(405, 175)  # left porthole
        self.drag(-405, -175)
        splat_xy = self.js("""() => {
            let obj = null;
            cabinScene.traverse(o => { if (o.userData?.hotspot?.label === 'SplatRoll') obj = o; });
            const v = obj.getWorldPosition(probe.camera.position.clone()).project(probe.camera);
            return [(1 + v.x) * innerWidth / 2, (1 - v.y) * innerHeight / 2];
        }""")
        for label, x, y in [(None, 316, 397), (None, 447, 584),
                            ("SplatRoll", *splat_xy), ("The phone", *self.js("project([-.935,.846,-1.425])"))]:
            self.hover(label, x, y)
            if not label:
                self.until("document.querySelector('#desk canvas').style.cursor === 'pointer'", timeout=800)
            self.wait(370)
        with self.sample("Seated pan"):
            self.drag(-830, 33)
        self.hover("Desk lamp", *self.js("project([-.51,1.19,-1.405])"))
        self.wait(600)

    def chair(self):
        self.enter()
        with self.sample("Stand"):
            self.stand(measure=True)
        self.wait(360)
        self.face(-1.69, .64, -.57)
        for action, at in [
            ("push in", [-1.72, .78, -.306]),
            ("pull out", [-1.71, .78, -.788]),
            ("sit down", [-1.655, .483, -.53]),
        ]:
            point = self.hover("My chair", *self.js("p => project(p)", at))
            hint = self.js("document.querySelector('.prop-label span').textContent")
            if hint != action:
                raise RuntimeError(f"Chair offered {hint} instead of {action}")
            if action == "pull out":
                self.movie.poster()
            self.movie.cue(action)
            self.wait(490)
            self.page.mouse.click(*point)
            self.page.mouse.move(8, 90)
            if action != "sit down":
                self.wait(1050)
        self.until("document.querySelector('#desk .walk-pad').hidden && !document.querySelector('#desk-hud button:disabled')")
        self.wait(950)

    def cabin(self):
        self.enter()
        self.stand()
        self.face(-.46, 1.22, 1.47)
        self.wait(440)
        tube = [-.76, 1.68, 1.51]
        self.use("Grow-rack tubes", tube, "tubes off")
        self.use("Grow-rack tubes", tube, "tubes on")
        self.use(None, [-.99, 1.30, 1.47], "Chard")
        self.use("Bench task lamp", [.06, 1.18, .56], "Bench task lamp")
        self.walk(.64, -.08, "Aisle walk")
        self.face(1.33, .8, -.326)
        self.until("probe.scene?.getObjectByName('cabin:galley-bar')")
        self.use("Galley bar", [1.33, .909, -.31], "folded down")
        self.use("Galley bar", [1.33, .75, -.34], "latched up")
        self.walk(1.4, -.16)
        self.face(.89, 1.06, 1.45)
        self.use("Mess clamp lamp", [.788, 1.244, 1.49], "the map keeps")
        self.use("Mess clamp lamp", [.788, 1.244, 1.49], "7 W over the atlas")
        self.use("DFW route chart", [1.1, .782, 1.19])
        stand = self.page.get_by_role("button", name="Stand up")
        stand.wait_for()
        self.until("!document.querySelector('#desk-hud button:disabled')")
        if not 1.28 <= self.js("eye()[1]") <= 1.34:
            raise RuntimeError("Missed the mess bench")
        self.wait(440)
        self.movie.cue("Bench")
        self.movie.poster()
        self.wait(1050)
        self.page.mouse.wheel(0, -190)
        self.wait(850)
        self.drag(-155, 20)
        self.wait(550)
        self.movie.cue("Stand up")
        stand.click()
        self.until("document.querySelector('#desk .walk-pad:not([hidden])') && !document.querySelector('#desk-hud button:disabled')")
        self.wait(420)
        self.face(.84, .89, -1.56)
        self.use("Stove burner", [.82, .87, -1.46], "middle ring lit")
        self.walk(2.06, -.165)
        self.walk(3.09, -.38)
        self.pump()

    def pump(self):
        pump = [4.01, 1.01, .07]
        self.face(*pump)
        self.wait(300)
        self.use("Water pump", pump, "Water pump")
        if self.mobile:
            self.movie.poster()
        self.wait(850)

    def ladder(self):
        self.enter()
        self.stand()
        self.walk(2.06, -.165)
        self.walk(3.15, -.38)
        self.walk(3.19, .95)
        self.face(3.395, 1.23, 1.85)
        self.use("Aft boarding wheel", [3.395, 1.06, 1.85])
        self.wait(2200)
        self.movie.cue("Opening")
        dialog = self.page.locator("dialog[open]")
        orbit = dialog.get_by_role("button", name=re.compile("^Orbit"))
        orbit.wait_for()
        self.until("document.querySelector('dialog[open] .hud-seg button:enabled')")
        self.movie.cue("Sill")
        with self.sample("Descent"):
            self.wait(4800)
        self.wait(750)
        self.movie.cue("Landing")
        orbit.click()
        self.until("document.querySelector('dialog[open] .hud-seg button:last-child[aria-pressed=true]')")
        self.wait(720)
        self.movie.poster()
        self.use("Aft boarding hatch", [3.38, 2.93, 2.15], outside=True)
        dialog.wait_for(state="hidden")
        self.until("document.querySelector('#desk .walk-pad:not([hidden])') && !document.querySelector('#desk-hud button:disabled')")
        self.wait(650)

    def portrait(self):
        self.enter()
        self.stand()
        self.walk(2.06, -.165, "Walk pad")
        self.walk(3.09, -.38)
        self.pump()

ROUTES = {
    "01-exit-seated-tooltips": Tour.seated,
    "02-chair-choreography": Tour.chair,
    "03-cabin-interactivity": Tour.cabin,
    "04-aft-hatch-ladder-roundtrip": Tour.ladder,
    "05-mobile-portrait": Tour.portrait,
}


def record(browser, url, name, route, exe, directory):
    mobile = route == Tour.portrait
    width, height = (390, 844) if mobile else (1440, 900)
    context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile)
    page = context.new_page()
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.add_init_script(path=ROOT / "scripts/benchmark-cabin-init.js")
    page.add_init_script(AUDIO)
    try:
        page.goto(url, wait_until="domcontentloaded")
        page.keyboard.press("Space")
        page.locator("#prompt-line:not([hidden])").wait_for(state="attached")
        page.locator("#input").focus()
        tour = Tour(page, mobile)
        route(tour)
        tour.movie.stop()
        if errors:
            raise RuntimeError(f"Browser errors during {name}: {errors}")
    except Exception:
        print("Capture failed:", name, errors, flush=True)
        raise
    finally:
        context.close()
    clip = tour.movie.encode(exe, directory, name)
    clip.update(width=width, height=height, fps=tour.fps, sample=tour.sample_name, errors=errors)
    print(json.dumps(clip), flush=True)
    return clip


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", help="Existing production preview (defaults to temporary loopback server)")
    parser.add_argument("--chromium")
    parser.add_argument("--ffmpeg")
    parser.add_argument("--out", type=Path, default=ROOT / "review/media")
    args = parser.parse_args()
    chrome, exe = binaries(args)
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    args.out.mkdir(parents=True, exist_ok=True)
    flags = ["--ignore-gpu-blocklist", "--enable-gpu"]
    if sys.platform == "win32":
        flags.append("--use-angle=d3d11")
    print("Chromium:", chrome, "\nffmpeg:", exe, "\nRevision:", sha, flush=True)
    with tempfile.TemporaryDirectory(dir=args.out) as scratch:
        directory = Path(scratch)
        with preview(args.url) as url, sync_playwright() as runner:
            browser = runner.chromium.launch(executable_path=chrome, args=flags)
            try:
                clips = [record(browser, url, name, route, exe, directory) for name, route in ROUTES.items()]
            finally:
                browser.close()
        data = {"commit": sha, "recorded": datetime.now(timezone.utc).isoformat(), "clips": clips}
        manifest = directory / "manifest.json"
        manifest.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        for path in directory.iterdir():
            if path.suffix in {".mp4", ".jpg"}:
                path.replace(args.out / path.name)
        manifest.replace(args.out / manifest.name)


if __name__ == "__main__":
    main()
