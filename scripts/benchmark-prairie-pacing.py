"""Display-paced production render intervals during real desk, cabin and exterior inputs."""

import argparse
import itertools
import json
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

PROBE = """
() => {
  const r = probe.renderer, render = r.render.bind(r);
  const rows = {};
  let active = null;
  r.render = (s,c) => {
    if (s.children.length>2 && c.isPerspectiveCamera && !r.getRenderTarget()) window.lastWorld=s;
    if (active && c.isPerspectiveCamera && !r.getRenderTarget()) {
      const list=rows[active], tick=document.timeline.currentTime;
      const row=[performance.now(), ...c.position.toArray(), ...c.quaternion.toArray(), r.getPixelRatio(),tick];
      const value=render(s,c);
      row.push(r.info.render.calls);
      if (list.length && list.at(-1)[9]===tick) list.at(-1)[10]+=row[10];
      else list.push(row);
      return value;
    }
    return render(s,c);
  };
  window.sample = key => { rows[key]=[]; active=key; };
  window.finish = () => {const data=rows[active]; active=null;return data;};
}
"""

# Compare the displayed composite against the full cabin at the same pose and storm time.
# Readback happens once, outside the timed windows. Include the alpha channel for the CRT.
CACHE_COMPARE = """
() => new Promise(resolve=>{
  const r=probe.renderer, render=r.render, gl=r.getContext();
  const timeout=setTimeout(()=>{r.render=render;resolve(null)},3500);
  r.render=function(s,c){
    const v=render.call(this,s,c);
    if(s.children.length!==2 || !s.children[0].material?.uniforms?.depthFrame) return v;
    r.render=render; clearTimeout(timeout);
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight, pixels=()=> {
      const p=new Uint8Array(w*h*4); gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;
    };
    const cached=pixels();render.call(this,window.lastWorld,c);const direct=pixels();
    let delta=0,matched=0,transparent=0;
    for(let i=0;i<cached.length;i++){
      delta+=Math.abs(cached[i]-direct[i]); matched+=Number(cached[i]===direct[i]);
      if(i%4===3 && direct[i]<250)transparent++;
    }
    resolve({meanCodeError:delta/cached.length, exact:matched/cached.length, translucentPixels:transparent});
    return v;
  };
})
"""


def report(rows, duration):
    gaps = sorted(b[0] - a[0] for a, b in itertools.pairwise(rows))

    def percentile(p):
        return round(gaps[math.ceil(len(gaps) * p) - 1], 1) if gaps else None

    return {
        "draws": len(rows),
        "fps": round(len(rows) * 1000 / duration, 1),
        "p50": percentile(0.50),
        "p95": percentile(0.95),
        "pathMetres": round(
            sum(math.dist(a[1:4], b[1:4]) for a, b in itertools.pairwise(rows)), 2
        ),
        "turn": round(
            sum(math.dist(a[4:8], b[4:8]) for a, b in itertools.pairwise(rows)), 2
        ),
        "medianDrawCalls": sorted(r[10] for r in rows)[len(rows) // 2] if rows else 0,
        "worstGap": round(max(gaps), 1) if gaps else None,
        "ratios": sorted({r[8] for r in rows}),
    }


def check(browser, args, device):
    touch = device == "touch"
    width, height = (390, 844) if touch else (1440, 900)
    pg = browser.new_page(
        viewport={"width": width, "height": height},
        device_scale_factor=1.5 if device == "desktop" else 3,
        has_touch=touch,
        is_mobile=touch,
    )
    try:
        pg.set_default_timeout(60000)
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on(
            "console",
            lambda msg: errors.append(msg.text) if msg.type == "error" else None,
        )
        pg.add_init_script(path=Path(__file__).with_name("benchmark-cabin-init.js"))
        cdp = pg.context.new_cdp_session(pg)
        if device == "stress":
            cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        pg.goto(args.url.rstrip("/") + "/#exit", wait_until="domcontentloaded")
        pg.keyboard.press("Space")
        menu = pg.get_by_label("Explore cabin")
        menu.wait_for()
        pg.evaluate(PROBE)
        pg.wait_for_timeout(5500)
        results = {}

        def measure(key, action):
            start = pg.evaluate("(key)=>{sample(key);return performance.now()}", key)
            action()
            end, rows = pg.evaluate("()=>[performance.now(),finish()]")
            results[key] = report(rows, end - start)
            print(device, key, results[key], flush=True)

        def finger(kind, x=0, y=0):
            cdp.send(
                "Input.dispatchTouchEvent",
                {
                    "type": kind,
                    "touchPoints": [] if kind == "touchEnd" else [{"x": x, "y": y}],
                },
            )

        def drag():
            x, y = width * 0.48, height * 0.48
            if touch:
                finger("touchStart", x, y)
            else:
                pg.mouse.move(x, y)
                pg.mouse.down()
            for i in range(100):
                xx = x + width * 0.17 * math.sin(i * 0.12)
                if touch:
                    finger("touchMove", xx, y)
                else:
                    pg.mouse.move(xx, y)
                pg.wait_for_timeout(35)
            if touch:
                finger("touchEnd")
            else:
                pg.mouse.up()

        def stride():
            for i in range(6):
                forward = i % 2 == 0
                if touch:
                    pad = pg.locator(
                        'button[aria-label="Move '
                        + ("forward" if forward else "back")
                        + '"]:visible'
                    )
                    box = pad.bounding_box()
                    finger(
                        "touchStart",
                        box["x"] + box["width"] / 2,
                        box["y"] + box["height"] / 2,
                    )
                else:
                    key = "w" if forward else "s"
                    pg.keyboard.down(key)
                pg.wait_for_timeout(800)
                if touch:
                    finger("touchEnd")
                else:
                    pg.keyboard.up(key)

        measure("desk idle", lambda: pg.wait_for_timeout(5000))
        if args.guard:
            counts = pg.evaluate("""()=>{const world=window.lastWorld;
              return [world.getObjectByName('Flurries and blowing snow').geometry.instanceCount,
                      world.getObjectByName('Ground spindrift').visible]}""")
            assert counts == [500, False], counts
        if args.guard and device == "desktop":
            comparison = pg.evaluate(CACHE_COMPARE)
            print("idle composite RGBA", comparison, flush=True)
            assert (
                comparison
                and comparison["meanCodeError"] < 1.0
                and comparison["exact"] > 0.95
            ), comparison
            results["idle composite"] = comparison
        measure("first desk drag", drag)
        measure("desk drag", drag)
        pg.get_by_role("button", name="Walk", exact=True).click()
        pg.wait_for_timeout(2200)
        measure("cabin walk", stride)
        pg.get_by_role("button", name="Back to desk", exact=True).click()
        menu.select_option("exterior")
        pg.wait_for_function(
            "probe.scene.getObjectByName('Packed_track') && probe.scene.environment"
        )
        if args.guard:
            counts = pg.evaluate("""()=>['Flurries and blowing snow','Ground spindrift'].map(n=>
              probe.scene.getObjectByName(n).geometry.instanceCount)""")
            assert counts == ([600, 25] if touch else [1500, 60]), counts
        pg.wait_for_timeout(900)
        measure("orbit drag", drag)
        pg.get_by_role("button", name="Walk outside").click()
        pg.wait_for_timeout(300)
        measure("prairie walk", stride)
        pg.get_by_role("button", name="Back inside").click()
        if args.guard and device == "stress":
            # Deterministic saturation control, reported separately from normal 4x CPU.
            pg.evaluate("""()=>{const r=probe.renderer, render=r.render.bind(r);
              window.saturate=true;
              r.render=(...a)=>{let t=performance.now(); if(saturate)while(performance.now()-t<25){}
                return render(...a);};}""")
            measure("forced slow drag", drag)
            pg.evaluate("window.saturate=false")
            pg.wait_for_timeout(1000)
            measure("post-pressure idle", lambda: pg.wait_for_timeout(3000))
            assert (
                min(results["forced slow drag"]["ratios"]) < 1.5
                and results["post-pressure idle"]["draws"] == 0
            )
        assert not errors, errors
        for key in ["cabin walk", "prairie walk"]:
            assert results[key]["pathMetres"] > 0.3, results[key]
        for key in ["orbit drag", "desk drag"]:
            assert results[key]["turn"] > 0.1, results[key]
        gpu = pg.evaluate("""()=>{const gl=probe.renderer.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
          return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}""")
        pg.goto("about:blank")
        hz = pg.evaluate("""()=>new Promise(done=>{let start, frames=0;
          function tick(t){start??=t; if(t-start>=1500)done(frames*1000/(t-start));
            else {frames++;requestAnimationFrame(tick)}}requestAnimationFrame(tick)})""")
        results["host"] = {"renderer": gpu, "emptyPageHz": round(hz, 1)}
        (args.output / (device + ".json")).write_text(json.dumps(results, indent=2))
    finally:
        pg.context.close()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("url")
    cli.add_argument("output", type=Path)
    cli.add_argument(
        "--uncapped",
        action="store_true",
        help="Remove host vsync to measure render headroom against the application cap.",
    )
    cli.add_argument("--chromium")
    cli.add_argument("--guard", action="store_true")
    cli.add_argument("devices", nargs="*")
    args = cli.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=args.chromium,
            args=["--use-angle=d3d11", "--ignore-gpu-blocklist"]
            + (
                ["--disable-frame-rate-limit", "--disable-gpu-vsync"]
                if args.uncapped
                else []
            ),
        )
        for device in args.devices or ["desktop", "touch", "stress"]:
            check(browser, args, device)
        browser.close()
