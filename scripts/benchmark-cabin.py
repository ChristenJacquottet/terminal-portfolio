"""Benchmark a served production build. Requires Playwright for Python and Chromium."""
import argparse
import json
from pathlib import Path
from time import monotonic

from playwright.sync_api import sync_playwright

STOPS = ("desk", "garden", "galley", "service", "wheelhouse", "berths", "mess", "utility", "washroom", "exterior")


def motion(page, width, height, touch):
    x, y = width * .5, height * .55
    cdp = page.context.new_cdp_session(page) if touch else None
    def finger(kind, position):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints":
            [] if kind == "touchEnd" else [{"x": position, "y": y}]})
    page.evaluate("beginMotion()")
    if cdp:
        finger("touchStart", x)
    else:
        page.mouse.move(x, y)
        page.mouse.down()
    for n in range(36):
        position = x + width * .0025 * min(n, 35-n)
        if cdp:
            finger("touchMove", position)
        else:
            page.mouse.move(position, y)
        page.wait_for_timeout(14)
    if cdp:
        finger("touchEnd", x)
        cdp.detach()
    else:
        page.mouse.up()
    return page.evaluate("endMotion()")


def run(browser, args, touch):
    width, height = (390, 844) if touch else (1152, 720)
    device = "touch" if touch else "desktop"
    context = browser.new_context(viewport={"width": width, "height": height}, has_touch=touch,
                                  is_mobile=touch, device_scale_factor=1, reduced_motion="reduce")
    page = context.new_page()
    page.set_default_timeout(60000)
    errors, pending = [], set()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type=="error" or "Using original" in msg.text else None)
    page.on("request", lambda req: pending.add(req) if req.url.startswith("http") else None)
    page.on("requestfinished", lambda req: pending.discard(req))
    page.on("requestfailed", lambda req: pending.discard(req))
    page.add_init_script(path=Path(__file__).with_name("benchmark-cabin-init.js"))
    # The hash invokes exit before the terminal starts its idle 3D prefetch.
    page.goto(args.url.rstrip("/")+"/#exit", wait_until="domcontentloaded")
    page.keyboard.press("Space")
    menu = page.get_by_label("Explore cabin")
    menu.wait_for()
    page.wait_for_function("!!window.probe?.scene?.getObjectByName('worldmap') && !!probe.scene.getObjectByName('frame')")
    timing = page.evaluate(r"""()=>{const entries=performance.getEntriesByType('resource');
        const first=entries.find(r=>/\/desk-[^/]*\.js(?:$|\?)/.test(r.name));
        const opening=entries.filter(r=>/\/(desk-[^/]*\.js|apple-ii\.glb|bench\.glb|basis_transcoder\.(js|wasm))$/.test(r.name));
        const start=Math.min(...opening.map(r=>r.startTime));
        return {exitMs: first ? performance.now()-first.startTime : null,
                interactiveMs:window.deskInteractiveAt-start, navigationMs:performance.now()}}""")
    report = {"device":device, "viewport":[width,height], **timing, "stations":{}, "errors":errors}
    if args.check_audio_gate:
        page.wait_for_function("performance.getEntriesByType('resource').some(e => e.name.endsWith('/audio/hull-wind.mp3'))")
        first = page.evaluate(r"""()=>Math.min(...performance.getEntriesByType('resource')
          .filter(e=>/\/audio\/(hull-wind|prairie-wind|utility-pump|grow-ballast|deck-step|snow-step|hatch-open|hatch-seal|rack-breaker|shortwave-carrier)\.mp3$/.test(e.name))
          .map(e=>e.startTime)) - window.deskInteractiveAt""")
        assert first >= 0, first
        report["firstFieldRequestAfterControlsMs"] = round(first, 1)
    if args.cold_only:
        print(device, timing, flush=True)
        (args.out/f"{device}-cold.json").write_text(json.dumps(report,indent=2))
        context.close()
        return
    report["packedModels"] = page.evaluate("""performance.getEntriesByType('resource')
        .map(r=>new URL(r.name,location.href).pathname).filter(path=>path.includes('/cabin-gpu/')&&path.endsWith('.glb'))""")
    for key in STOPS:
        if key != "desk":
            page.evaluate("beginTransition()")
        start = monotonic()
        if key != "desk":
            menu.select_option(key)
            page.wait_for_function("""!document.querySelector('select[aria-label="Explore cabin"]').disabled""")
            if key == "exterior":
                page.wait_for_function("!!document.querySelector('dialog[open]')")
        transition = monotonic()-start
        quiet = monotonic()
        while monotonic()-quiet < 2.4:
            page.wait_for_timeout(100)
            if pending:
                quiet = monotonic()
            if monotonic()-start>60:
                raise RuntimeError([req.url for req in pending])
        pacing = page.evaluate("endTransition()") if key != "desk" else None
        row = page.evaluate("snapshot()")
        if pacing:
            row["transitionPacing"] = pacing
        row["transitionMs"] = transition*1000
        page.screenshot(path=args.out/f"{device}-{key}.jpg", quality=92)
        if key in ("desk","galley","garden","service","exterior"):
            row["motion"] = motion(page,width,height,touch)
        report["stations"][key] = row
        print(device, key, row["calls"], round(row["textureMiB"],1), flush=True)
        (args.out/f"{device}.json").write_text(json.dumps(report,indent=2))
    context.close()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("url")
    cli.add_argument("out", type=Path)
    cli.add_argument("--cold-only", action="store_true", help="Measure a fresh exit without touring the cabin")
    cli.add_argument("--check-audio-gate", action="store_true", help="Verify that field audio starts after the opening desk is usable")
    cli.add_argument("--chromium", help="Use an installed Chrome or Chromium executable")
    cli.add_argument("--device", choices=("desktop","touch","both"), default="both")
    args = cli.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as runner:
        for device in ("desktop","touch") if args.device=="both" else (args.device,):
            browser = runner.chromium.launch(executable_path=args.chromium, args=["--ignore-gpu-blocklist"])
            try:
                run(browser,args,device=="touch")
            finally:
                browser.close()
