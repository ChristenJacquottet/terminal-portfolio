"""Compare the exterior under identical camera, motion, network and viewport conditions."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

# GPU elapsed queries surround only the ribbon submission, never the whole renderer.
TIMER = """
() => {
  const mesh = probe.scene.getObjectByName('Ground spindrift');
  if (!mesh) return;
  const gl = probe.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return;
  window.ribbonMs = [];
  const pending = [];
  const before = mesh.onBeforeRender;
  mesh.onBeforeRender = function(...args) {
    before.apply(this,args);
    if (pending.length && gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)) {
      const q = pending.shift();
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) ribbonMs.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
      gl.deleteQuery(q);
    }
    const q = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
    pending.push(q);
  };
  mesh.onAfterRender = () => gl.endQuery(ext.TIME_ELAPSED_EXT);
}
"""

def check(browser, url, out, touch):
    device = "touch" if touch else "desktop"
    ctx = browser.new_context(viewport={"width":390 if touch else 1152,"height":844 if touch else 720},
                              has_touch=touch, is_mobile=touch, reduced_motion="reduce")
    page = ctx.new_page()
    page.set_default_timeout(60000)
    errors, requests = [], []
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m: errors.append(m.text) if m.type=="error" else None)
    page.on("request",lambda r: requests.append(urlparse(r.url).path) if r.url.startswith(url) else None)
    page.add_init_script(path=Path(__file__).with_name("benchmark-cabin-init.js"))
    page.goto(url.rstrip("/")+"/#exit",wait_until="domcontentloaded")
    page.keyboard.press("Space")
    menu = page.get_by_label("Explore cabin")
    menu.wait_for()
    menu.select_option("exterior")
    page.wait_for_function("probe.scene.getObjectByName('Packed_track') && probe.scene.environment")
    page.wait_for_timeout(500)
    row = page.evaluate("snapshot()")
    page.evaluate("beginMotion()")
    page.wait_for_timeout(600)
    row["reducedIdleDraws"] = page.evaluate("probe.draws.length")
    page.evaluate("endMotion()")
    page.screenshot(path=out/f"{device}-orbit.jpg")
    page.emulate_media(reduced_motion="no-preference")
    page.wait_for_timeout(800)
    page.evaluate("beginMotion()")
    page.wait_for_timeout(3000)
    row["motion"] = page.evaluate("""()=>{const d=(probe.draws.at(-1)-probe.draws[0])/(probe.draws.length-1);
      return {fps:1000/d,...endMotion()}}""")
    # Drain the full GPU frame with a one-pixel readback. This measures render
    # headroom separately from Chromium's display-paced requestAnimationFrame.
    row["renderReadbackMs"] = page.evaluate("""()=> {
      const {scene,camera,renderer}=probe, gl=renderer.getContext(), pixel=new Uint8Array(4), ms=[];
      for(let i=0;i<65;i++){
        const t=performance.now();
        renderer.render(scene,camera);
        gl.readPixels(gl.drawingBufferWidth>>1,gl.drawingBufferHeight>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(i>=5) ms.push(performance.now()-t);
      }
      ms.sort((a,b)=>a-b);
      return {p50:ms[30],p95:ms[57]};
    }""")
    page.evaluate(TIMER)
    page.wait_for_timeout(1000)
    row["ribbonGpuMs"] = page.evaluate("window.ribbonMs?.sort((a,b)=>a-b) ?? []")
    row["resources"] = sorted(set(requests))
    page.goto("about:blank")
    row["emptyPageRafHz"] = page.evaluate("""() => new Promise(resolve => {
      let start, frames=0;
      function tick(t) {start ??= t;
        if(t-start>=1000) resolve(frames*1000/(t-start));
        else {frames++; requestAnimationFrame(tick)}
      }
      requestAnimationFrame(tick);
    })""")
    row["errors"] = errors
    (out/f"{device}.json").write_text(json.dumps(row,indent=2))
    print(device,{k:row[k] for k in ('calls','triangles','motion','reducedIdleDraws','errors')},flush=True)
    ctx.close()
    assert not errors,errors
    assert row["reducedIdleDraws"] == 0
    assert row["ribbonGpuMs"] == [] or row["ribbonGpuMs"][int(len(row["ribbonGpuMs"])*.95)] < .4

if __name__ == "__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("url")
    cli.add_argument("output",type=Path)
    cli.add_argument("--chromium")
    cli.add_argument("--no-vsync", action="store_true", help="Measure throughput independently of the display refresh.")
    args=cli.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,args=['--use-angle=d3d11','--ignore-gpu-blocklist'] + (["--disable-frame-rate-limit","--disable-gpu-vsync"] if args.no_vsync else []))
        for touch in (False,True):
            check(browser,args.url,args.output,touch)
        browser.close()
