"""Walk the cabin bays in headless Chromium and touch everything cabin-interactions.ts registers.

For every hotspot: turn to it while walking, hover a point on its own mesh with the real pointer,
read the bubble and the rim, click, and read the caption. Then the switches, a detail-tier swap,
the air-gap breaker, the sightline previews and the idle frame.

  python scripts/check-cabin-interactions.py http://localhost:4173 out/ [--chromium chrome.exe]
"""
import argparse
import json
import math
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

STATIONS = ["wheelhouse", "berths", "garden", "mess", "galley", "utility", "washroom", "service"]
# Deck-space standing spots in each bay and corridor waypoints between rooms.
BAY_EYES = {
    "wheelhouse": (-2.64, -0.27),
    "berths": (-2.30, -0.22),
    "garden": (-0.85, 0.30),
    "mess": (1.52, -0.13),
    "galley": (1.47, -0.81),
    "utility": (2.85, -0.30),
    "washroom": (3.06, -1.12),
    "service": (3.18, 0.98),
}
BAY_ROUTES = {
    "wheelhouse": [(-2.64, -0.27)],
    "berths": [(-2.30, -0.22)],
    "garden": [(-0.85, -0.15), (-0.85, 0.30)],
    "mess": [(1.52, -0.13)],
    "galley": [(1.47, -0.13), (1.47, -0.81)],
    "utility": [(2.05, -0.15), (2.85, -0.30)],
    "washroom": [(2.05, -0.15), (2.85, -0.30), (2.95, -0.90), (3.06, -1.12)],
    "service": [(2.05, -0.15), (2.85, -0.15), (2.85, 0.65), (3.18, 0.98)],
}
SOURCE = (Path(__file__).parent.parent / "src" / "cabin-interactions.ts").read_text(encoding="utf-8")
IDS = sorted(set(re.findall(r"\bid: '([a-z-]+)',", SOURCE)) | {"lever-left", "lever-right"})  # the levers are built per side
FITTINGS = sorted(set(re.findall(r"fitting: '([a-z-]+)'", SOURCE)))
# How a caption may begin: the text before the first " · " of every line the registry can say.
HEADS = {line.split(" · ")[0] for line in re.findall(r"['`]([^'`\n]* · [^'`\n]*)['`]", SOURCE)}

# What "on" means for each switch, read from the scene and not from the registry.
SWITCHES = {
    "grow-tubes": "light('Grow strips') > .3 && emissive('grow-tubes') > .5",
    "bench-lamp": "light('Bench task lamp') > .05 && emissive('bench-lamp') > .5",
    "mess-lamp": "light('Mess clamp lamp') > .2",
    "stove": "glow('stove')",
    "cab-torch": "glow('cab-torch')",
    "cot-torch": "glow('cot-torch')",
    "headlamp": "glow('headlamp')",
    "water-pump": "hint('water-pump') === 'shut it down'",
    "gas-bottle": "hint('gas-bottle') === 'shut the valve'",
}
POWERED = ["grow-tubes", "bench-lamp", "mess-lamp", "water-pump", "hf-scanner", "bench-radio"]

HELPERS = r"""
window.cabin = (() => {
  // Standing still, the renderer draws a cached view through a scene of its own (port-weather-cache.ts):
  // hold on to the cabin's scene and camera from a frame that drew the cabin itself.
  let scene, camera;
  const live = () => { if (window.probe?.scene?.getObjectByName('Aft threshold pilot')) ({ scene, camera } = probe); return !!scene; };
  const S = () => (live(), scene), C = () => (live(), camera);
  const v = () => C().position.clone();
  const all = () => { const out = []; S().traverse(o => o.userData.hotspot?.kind === 'cabin' && out.push(o)); return out; };
  const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const solid = m => m.isMesh && !m.isInstancedMesh && m.material.type !== 'ShaderMaterial' && m.material.colorWrite && m.material.blending !== 2;
  function points(o) {
    const out = [];
    o.updateWorldMatrix(true, true);
    o.traverse(m => {
      if (!solid(m)) return;
      const p = m.geometry.attributes.position, index = m.geometry.index, n = (index ? index.count : p.count) / 3;
      for (let k = 0; k < 10; k++) {
        const t = Math.floor((k + .5) / 10 * n) * 3, c = v().set(0, 0, 0);
        for (let j = 0; j < 3; j++) c.add(v().fromBufferAttribute(p, index ? index.getX(t + j) : t + j));
        out.push(c.multiplyScalar(1 / 3).applyMatrix4(m.matrixWorld).toArray());
      }
    });
    return out;
  }
  const of = id => all().filter(o => o.userData.hotspot.id === id);
  return {
    list() {
      this.objects = all();
      return this.objects.map((o, i) => {
        const pts = shown(o) ? points(o) : [], c = v().set(0, 0, 0);
        pts.forEach(p => c.add(v().fromArray(p)));
        if (pts.length) c.multiplyScalar(1 / pts.length); else o.getWorldPosition(c);
        let top = o.parent; while (top.parent && !top.name) top = top.parent;
        const [label, hint] = o.userData.hotspot.read();
        return { i, id: o.userData.hotspot.id, label, hint, in: top.name, vis: shown(o), points: pts,
          centre: c.toArray(), dist: c.distanceTo(C().position) };
      });
    },
    ready: live,
    at(name) {
      const found = S().getObjectByName(name);
      return found ? this.screen(found.getWorldPosition(v()).toArray()) : null;
    },
    count: () => all().length,
    aim(p) {
      C().updateMatrixWorld();
      const c = v().fromArray(p).applyMatrix4(C().matrixWorldInverse);
      return { yaw: Math.atan2(c.x, -c.z), pitch: Math.atan2(c.y, Math.hypot(c.x, c.z)), dist: c.length() };
    },
    screen(p) {
      C().updateMatrixWorld();
      const c = v().fromArray(p).applyMatrix4(C().matrixWorldInverse);
      if (c.z > -.05) return null;
      c.applyMatrix4(C().projectionMatrix);
      return [(c.x + 1) / 2 * innerWidth, (1 - c.y) / 2 * innerHeight];
    },
    deck: () => S().getObjectByName('Aft threshold pilot').parent.getWorldPosition(v()).toArray(),
    ahead: () => v().set(0, 0, -2).applyMatrix4(C().matrixWorld).toArray(),
    pose: () => C().quaternion.toArray().concat(C().position.toArray()),
    bubble() {
      const chip = document.querySelector('.prop-label');
      return !chip || chip.hidden ? null : [chip.querySelector('b').textContent, chip.querySelector('span').textContent];
    },
    caption() {
      const b = document.querySelector('.hud-readout b');
      const s = document.querySelector('.hud-readout span');
      if (!b) return '';
      return s && !s.hidden && s.textContent ? `${b.textContent} · ${s.textContent}` : b.textContent;
    },
    rim(i) {
      let shells = 0;
      this.objects[i].traverse(m => { if (m.isMesh && m.material.type === 'ShaderMaterial' && m.material.uniforms.uStrength?.value > 0) shells++; });
      return shells;
    },
    frame: () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))),
    light: name => S().getObjectByName(name)?.intensity ?? -1,
    hint: id => of(id)[0]?.userData.hotspot.read()[1],
    glow: id => of(id).some(o => { let lit = false; o.traverse(c => { if (c.userData.glow?.visible) lit = true; }); return lit; }),
    emissive: id => Math.max(0, ...of(id).flatMap(o => { const e = []; o.traverse(m => m.isMesh && m.material.emissiveIntensity !== undefined
      && m.material.emissive?.getHex() && e.push(m.material.emissiveIntensity)); return e; })),
    tiers(keys) {
      const bare = [];
      S().traverse(o => {
        const match = /^(Salvaged|Refit) (.+)$/.exec(o.name);
        if (!match || !keys.includes(match[2])) return;
        let tagged = false;
        o.traverse(c => { if (c.userData.hotspot?.kind === 'cabin') tagged = true; });
        if (!tagged) bare.push(o.name);
      });
      return bare;
    },
    previews() {
      const out = { count: 0, raycast: 0, tagged: 0 };
      S().traverse(o => {
        if (!o.name.startsWith('lod-')) return;
        o.traverse(m => {
          if (!m.isMesh) return;
          out.count++;
          if (!Object.prototype.hasOwnProperty.call(m, 'raycast')) out.raycast++;
          for (let p = m; p; p = p.parent) if (p.userData.hotspot) out.tagged++;
        });
      });
      return out;
    },
    lights() {
      const out = { count: 0, casting: 0 };
      S().traverse(o => { if (o.isLight) { out.count++; if (o.castShadow && o.visible) out.casting++; } });
      return out;
    },
    async idle(ms) {
      const info = probe.renderer.info.render;
      probe.draws = []; probe.recording = true;
      await new Promise(done => setTimeout(done, ms));
      probe.recording = false;
      return { frames: probe.draws.length, calls: info.calls };
    },
  };
})();
"""


class Walker:
    def __init__(self, page, out):
        self.page, self.out = page, out
        self.gain = None
        self.verbose = False
        self.why = ""
        self.done = {}      # id -> record
        self.nearest = {}   # id -> {station: metres from its eye}
        self.seen = set()

    def js(self, expression, arg=None):
        return self.page.evaluate(expression, arg)

    def settle(self):
        """Wait until the camera has stopped."""
        last = None
        for _ in range(40):
            pose = self.js("cabin.pose()")
            if last and max(abs(a - b) for a, b in zip(pose, last)) < 2e-4:
                return
            last = pose
            self.page.wait_for_timeout(70)

    def drag(self, dx, dy):
        cx, cy = 640, 380
        self.page.mouse.move(cx, cy)
        self.page.mouse.down()
        self.page.mouse.move(cx + dx, cy + dy, steps=6)
        self.page.mouse.up()
        self.settle()

    def calibrate(self):
        """How far a drag turns the head, measured on a point straight ahead where the angles are small."""
        point = self.js("cabin.ahead()")
        before = self.js("p => cabin.aim(p)", point)
        self.drag(120, 0)
        mid = self.js("p => cabin.aim(p)", point)
        self.drag(0, 60)
        after = self.js("p => cabin.aim(p)", point)
        self.gain = ((before["yaw"] - mid["yaw"]) / 120, (mid["pitch"] - after["pitch"]) / 60)
        assert abs(self.gain[0]) > 1e-4 and abs(self.gain[1]) > 1e-4, self.gain

    def turn_to(self, point):
        if not self.gain:
            self.calibrate()
        for _ in range(7):
            err = self.js("p => cabin.aim(p)", point)
            if abs(err["yaw"]) < .05 and abs(err["pitch"]) < .05:
                return True
            dx = max(-600, min(600, err["yaw"] / self.gain[0]))
            dy = max(-330, min(330, err["pitch"] / self.gain[1]))
            if math.hypot(dx, dy) < 9:
                return True
            self.drag(dx, dy)
        return False

    def hovers(self, spot, x, y):
        self.page.mouse.move(x, y)
        self.js("cabin.frame()")
        bubble = self.js("cabin.bubble()")
        return bubble if bubble and bubble[0] == spot["label"] and self.js("i => cabin.rim(i)", spot["i"]) else None

    def find(self, spot):
        """Hover points of the hotspot's own mesh until the bubble names it, well inside its outline."""
        seen = [at for at in (self.js("p => cabin.screen(p)", point) for point in spot["points"])
                if at and 24 < at[0] < 1256 and 76 < at[1] < 690]
        if not seen:
            return None, None
        middle = [sum(at[0] for at in seen) / len(seen), sum(at[1] for at in seen) / len(seen)]
        seen.sort(key=lambda at: math.dist(at, middle))
        # A point on the silhouette can belong to whatever is behind it a frame later: ask for some
        # margin around it, and for a thin part (a lever, a chain) at least the same answer three times.
        for margin in (2, .5):
            for at in seen:
                if all(self.hovers(spot, at[0] + dx, at[1] + dy) for dx, dy in ((0, 0), (margin, margin), (-margin, -margin))):
                    return at, self.hovers(spot, at[0], at[1])
        return None, None

    def touch(self, spot, station):
        if not self.turn_to(spot["centre"]):
            self.why = "could not face it"
            return False
        at, bubble = self.find(spot)
        if not at:
            self.why = "nothing of it under the pointer"
            return False
        rim = self.js("i => cabin.rim(i)", spot["i"])
        if station not in self.seen:
            self.seen.add(station)
            self.page.screenshot(path=self.out / f"hover-{station}.png")
        ambient = self.js("cabin.caption()")
        record = {"station": station, "in": spot["in"], "bubble": bubble, "rim": rim, "captions": []}
        switch = SWITCHES.get(spot["id"])
        for press in range(2 if switch else 1):
            was = self.js(f"(({{light, hint, glow, emissive}}) => {switch})(cabin)") if switch else None
            self.page.mouse.click(at[0], at[1])
            self.page.wait_for_function("was => cabin.caption() !== was", arg=ambient, timeout=3000)
            caption = self.js("cabin.caption()")
            if self.page.get_by_role("button", name="Resume walk").count():
                # The pointer slid onto the chart or a note behind it, and the view flew in to read it.
                self.page.get_by_role("button", name="Resume walk").click()
                self.page.wait_for_function("document.querySelector('.walk-pad')?.hidden === false && !document.querySelector('.hud-rail button:disabled')")
                self.settle()
                return False
            assert caption.split(" · ")[0] in HEADS, (spot["id"], "unexpected caption", caption)
            record["captions"].append(caption)
            if switch:
                self.page.wait_for_timeout(1250)
                now = self.js(f"(({{light, hint, glow, emissive}}) => {switch})(cabin)")
                assert now != was, (spot["id"], "did not switch", was, now)
                record.setdefault("states", []).append(now)
                if spot["id"] in ("stove", "grow-tubes") and press == 0:
                    self.page.screenshot(path=self.out / f"switch-{spot['id']}-{'on' if now else 'off'}.png")
                self.page.mouse.move(at[0], at[1] + 1)
                self.js("cabin.frame()")
                ambient = "-"
            else:
                self.page.wait_for_timeout(260)
        self.done[spot["id"]] = record
        return True

    def streamed(self, calm=7):
        """Wait until no new fitting has mounted for a while."""
        count, quiet = -1, 0
        for _ in range(60):
            now = self.js("cabin.count()")
            quiet = quiet + 1 if now == count else 0
            count = now
            if quiet >= calm:
                return
            self.page.wait_for_timeout(350)

    def step_to(self, tx, tz):
        deck = self.js("cabin.deck()")
        wx, wz = deck[0] + tx, deck[2] + tz
        for _ in range(36):
            pose = self.js("cabin.pose()")
            dx, dz = wx - pose[4], wz - pose[6]
            dist = math.hypot(dx, dz)
            if dist < 0.16:
                return
            self.turn_to([wx, pose[5], wz])
            hold_ms = max(80, min(650, int(dist / 1.3 * 1000)))
            self.page.keyboard.down("KeyW")
            self.page.wait_for_timeout(hold_ms)
            self.page.keyboard.up("KeyW")
            self.settle()

    def go(self, station):
        self.walk()
        # Return to the spine if currently inside an aft side bay before crossing rooms.
        deck = self.js("cabin.deck()")
        pose = self.js("cabin.pose()")
        cx, cz = pose[4] - deck[0], pose[6] - deck[2]
        if cx > 2.35 and cz < -0.55:
            self.step_to(2.85, -0.30)
        elif cx > 2.35 and cz > 0.55:
            self.step_to(2.85, -0.15)
        if cx > 2.35 and BAY_EYES[station][0] < 2.35:
            self.step_to(2.05, -0.15)
        elif cz < -0.55 and BAY_EYES[station][1] > -0.55:
            self.step_to(1.47, -0.13)
        for wx, wz in BAY_ROUTES[station]:
            self.step_to(wx, wz)
        self.page.wait_for_function(f"window.probe?.scene?.getObjectByName('Solo {station}')")
        self.streamed()

    def walk(self):
        if self.js("document.querySelector('.walk-pad')?.hidden === false"):
            return
        self.page.get_by_role("button", name=re.compile(r"^Walk")).click()
        self.page.wait_for_function("document.querySelector('.walk-pad')?.hidden === false && !document.querySelector('.hud-rail button:disabled')")
        self.settle()

    def look_around(self):
        """Fittings stream in when they come into view from nearby: turn a full circle, level and looking down."""
        here = self.js("cabin.pose()")[4:]
        for drop in (.2, 1.5):
            for k in range(6):
                a = k * math.pi / 3
                self.turn_to([here[0] + 2 * math.cos(a), here[1] - drop, here[2] + 2 * math.sin(a)])
                self.page.wait_for_timeout(250)
        self.streamed()

    def copies(self, id):
        return sorted((s for s in self.js("cabin.list()") if s["id"] == id), key=lambda s: s["dist"])

    def reach(self, id, station):
        """Face a hotspot, let its fitting stream back into view, and touch whichever copy is showing."""
        copies = self.copies(id)
        if not copies:
            return False
        self.why = "its fitting is not in the cabin from here"
        self.turn_to(copies[0]["centre"])
        self.page.wait_for_timeout(200)
        self.streamed(3)
        return any(self.touch(spot, station) for spot in self.copies(id) if spot["vis"])

    def walk_up(self, id, station, within=.9):
        """Step toward a hotspot, trying it from each place on the way: what hides it changes with the eye."""
        last = 1e9
        for _ in range(12):
            if self.reach(id, station):
                return True
            copies = self.copies(id)
            if not copies:
                return False
            centre = copies[0]["centre"]
            dist = copies[0]["dist"]
            if dist < within or dist > last - .04:
                return False
            last = dist
            self.turn_to([centre[0], self.js("cabin.pose()")[5] - .25, centre[2]])
            self.page.keyboard.down("KeyW")
            self.page.wait_for_timeout(220)
            self.page.keyboard.up("KeyW")
            self.settle()
        return False

    def sweep(self, station, reach=2.6):
        near = {}
        for spot in self.js("cabin.list()"):
            ranges = self.nearest.setdefault(spot["id"], {})
            ranges[station] = min(spot["dist"], ranges.get(station, 1e9))
            if spot["dist"] <= reach:
                near[spot["id"]] = min(spot["dist"], near.get(spot["id"], 1e9))
        for id in sorted(near, key=near.get):
            if id in self.done:
                continue
            ok = self.reach(id, station)
            if self.verbose:
                print(" ", id, round(near[id], 2), "ok" if ok else "- " + self.why, flush=True)


def check(browser, args):
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    page.set_default_timeout(90000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: message.type == "error" and errors.append(message.text))
    page.add_init_script(path=Path(__file__).with_name("benchmark-cabin-init.js"))
    page.goto(args.url.rstrip("/") + "/#exit", wait_until="domcontentloaded")
    page.keyboard.press("Space")
    page.locator(".hud-rail:not([hidden]) .hud-seg button:not(:disabled)").first.wait_for(state="visible")
    page.evaluate(HELPERS)
    page.wait_for_function("cabin.ready()")
    walker = Walker(page, args.output)
    walker.verbose = args.verbose
    js = walker.js

    # The frame at rest before anything is touched, for the comparison at the end.
    walker.go("mess")
    page.wait_for_timeout(4200)
    rest = js("cabin.idle(2000)")
    lights = js("cabin.lights()")

    # 1. Every bay on foot.
    for station in STATIONS:
        walker.go(station)
        walker.walk()
        walker.look_around()
        walker.sweep(station)
        print(station, len(walker.done), "touched so far", flush=True)

    # 2. Whatever was out of reach or behind something from the station's eye: walk up to it.
    for missing in [i for i in IDS if i not in walker.done]:
        for station in sorted(walker.nearest.get(missing, {}), key=walker.nearest.get(missing, {}).get)[:3]:
            walker.go(station)
            walker.walk()
            if walker.walk_up(missing, station):
                break
        print("walked to", missing, "ok" if missing in walker.done else "NOT REACHED", flush=True)

    mounted = {s["id"] for s in js("cabin.list()")}
    report = {"registered": len(IDS), "mounted": len(mounted), "touched": len(walker.done),
              "neverMounted": [i for i in IDS if i not in mounted],
              "notReached": [i for i in IDS if i in mounted and i not in walker.done]}

    # 3. A detail-tier swap: light the headlamp, leave until its preview stands in, come back.
    walker.go("wheelhouse")
    walker.walk()
    lamp = next(s for s in js("cabin.list()") if s["id"] == "headlamp" and s["vis"])
    walker.turn_to(lamp["centre"])
    at, _ = walker.find(lamp)
    assert at, "headlamp not found for the tier check"
    page.mouse.click(at[0], at[1])
    page.wait_for_function("cabin.glow('headlamp')")
    walker.go("service")
    away = [s for s in js("cabin.list()") if s["id"] == "headlamp"]
    assert away and not any(s["vis"] for s in away), "the headlamp fitting should be swapped for its preview from the airlock"
    walker.go("wheelhouse")
    walker.walk()
    lamp = next(s for s in js("cabin.list()") if s["id"] == "headlamp" and s["vis"])
    assert js("cabin.glow('headlamp')") and lamp["hint"] == "switch it off", lamp
    walker.turn_to(lamp["centre"])
    at, bubble = walker.find(lamp)
    assert at and bubble == ["Headlamp", "switch it off"], bubble
    page.screenshot(path=args.output / "headlamp-on-after-swap.png")
    page.mouse.click(at[0], at[1])
    page.wait_for_function("!cabin.glow('headlamp')")
    report["tierSwap"] = "headlamp kept its state and its hotspot"
    report["untaggedTiers"] = js("keys => cabin.tiers(keys)", FITTINGS)
    report["previews"] = js("cabin.previews()")

    # 4. The air-gap breaker: powered things refuse, and come back as they were.
    walker.go("garden")
    walker.walk()
    tubes = next(s for s in js("cabin.list()") if s["id"] == "grow-tubes")
    walker.turn_to(tubes["centre"])
    at, bubble = walker.find(tubes)
    assert at and bubble[1] == "switch it off", bubble
    before = js("cabin.light('Grow strips')")
    page.get_by_role("button", name=re.compile(r"^Sit")).click()
    page.wait_for_function("document.querySelector('.walk-pad')?.hidden === true && !document.querySelector('.hud-rail button:disabled')")
    walker.settle()
    plug = js("cabin.at('powerstrip')")
    assert plug, "power strip is not in view from the desk"
    page.mouse.move(plug[0], plug[1])
    js("cabin.frame()")
    assert (js("cabin.bubble()") or [""])[0] == "power strip", js("cabin.bubble()")
    page.mouse.click(plug[0], plug[1])
    restore = page.get_by_role("button", name="Switch power on")
    restore.wait_for(state="visible")
    page.wait_for_timeout(900)
    walker.walk()
    tubes = next(s for s in js("cabin.list()") if s["id"] == "grow-tubes")
    for _ in range(8):
        tubes = next(s for s in js("cabin.list()") if s["id"] == "grow-tubes")
        walker.turn_to(tubes["centre"])
        at, bubble = walker.find(tubes)
        if at:
            break
        page.keyboard.down("KeyW")
        page.wait_for_timeout(220)
        page.keyboard.up("KeyW")
        walker.settle()
    assert at and bubble == ["Grow-rack tubes", "power is off"], bubble
    page.mouse.click(at[0], at[1])
    page.wait_for_function("cabin.caption().includes('ballast is on the breaker')", timeout=3000)
    page.screenshot(path=args.output / "breaker-open.png")
    report["breakerOpen"] = {id: js("id => cabin.hint(id)", id) for id in POWERED}
    assert all(hint == "power is off" for hint in report["breakerOpen"].values()), report["breakerOpen"]
    restore.click()
    page.wait_for_function("was => Math.abs(cabin.light('Grow strips') - was) < 1e-3", arg=before)
    assert js("cabin.hint('grow-tubes')") == "switch it off"

    # 5. Nothing left running: the caption hands back, and the idle frame is what it was.
    walker.go("mess")
    page.mouse.move(640, 60)
    page.wait_for_timeout(4200)
    report["idle"] = {"before": rest, "after": js("cabin.idle(2000)")}
    report["lights"] = {"before": lights, "after": js("cabin.lights()")}
    report["errors"] = errors
    report["hotspots"] = walker.done
    (args.output / "cabin-interactions.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    summary = {k: v for k, v in report.items() if k != "hotspots"}
    print(json.dumps(summary, indent=2), flush=True)
    bays = {}
    for record in walker.done.values():
        bays[record["station"]] = bays.get(record["station"], 0) + 1
    print("touched per station:", bays, flush=True)

    assert not errors, errors
    assert not report["neverMounted"], report["neverMounted"]
    assert not report["notReached"], report["notReached"]
    assert not report["untaggedTiers"], report["untaggedTiers"]
    assert report["previews"]["count"] and not report["previews"]["raycast"] and not report["previews"]["tagged"], report["previews"]
    assert report["lights"]["after"] == report["lights"]["before"], report["lights"]
    assert report["idle"]["after"]["calls"] <= report["idle"]["before"]["calls"], report["idle"]
    assert report["idle"]["after"]["frames"] <= report["idle"]["before"]["frames"] + 3, report["idle"]
    ctx.close()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("url")
    cli.add_argument("output", type=Path)
    cli.add_argument("--chromium")
    cli.add_argument("--verbose", action="store_true", help="print every hotspot as it is tried")
    args = cli.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as runner:
        browser = runner.chromium.launch(executable_path=args.chromium, args=["--ignore-gpu-blocklist"])
        check(browser, args)
        browser.close()
