"""Observe the exit display and request order on a cold, throttled Chromium connection."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

OBSERVE = r"""
window.wakeSamples = [];
window.deferred = [];
const nativeFetch = window.fetch;
window.fetch = function(input, init) {
  const path = new URL(input.url || input, location.href).pathname;
  if (/\/models\/playable\/(?!liner\.glb)|fittings\.glb/.test(path)) {
    const rail = document.querySelector('.hud-rail');
    const walk = rail?.querySelector('.hud-seg button:not(:disabled)');
    deferred.push({path, interactive: !!rail && !rail.hidden && !!walk});
  }
  return nativeFetch.call(this,input,init);
};
new MutationObserver(()=>{
  const line = document.querySelector('#output > .line:last-child');
  if (!line || line.previousElementSibling?.textContent !== 'logout') return;
  const match = /^\[([█░]{20})\]\s+(\d+)%\s+([a-z ]+)$/.exec(line.textContent);
  if (!match || !line.querySelector('.c-accent') || !line.querySelector('.c-dim')) return;
  const value = Number(match[2]), stage = match[3];
  if (match[1] !== '█'.repeat(Math.floor(value/5)) + '░'.repeat(20-Math.floor(value/5))) return;
  const last = wakeSamples.at(-1);
  if (!last || last.value !== value || last.stage !== stage)
    wakeSamples.push({value,stage,t:performance.now()});
}).observe(document,{subtree:true,childList:true,attributes:true,characterData:true});
"""

# Observe actual main-camera draws, including the first frame of late visible props.
REVEAL = r"""
window.fittingsAudit = {opening:{},seen:{}};
const openingProps = ['clock','pixelart','ivy','kiev','chair','suitcase','rugby','skateboard','monstera'];
const observer = new MutationObserver(() => {
  const scene = window.probe?.scene;
  const rail = document.querySelector('.hud-rail');
  const walk = rail?.querySelector('.hud-seg button:not(:disabled)');
  if (!scene || !rail || rail.hidden || !walk) return;
  for (const name of openingProps) fittingsAudit.opening[name] = !!scene.getObjectByName(name);
  fittingsAudit.clockPosition = scene.getObjectByName('clock')?.position.toArray().join(',');
  const renderer = probe.renderer, draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function(camera, scene, geometry, material, object, group) {
    if (!this.getRenderTarget() && camera.isPerspectiveCamera && material.visible) {
      let root = object;
      while (root && root.parent !== scene) root = root.parent;
      if (root && openingProps.includes(root.name) && !fittingsAudit.opening[root.name]) {
        const samples = fittingsAudit.seen[root.name] ??= [];
        if (!samples.includes(material.opacity)) samples.push(material.opacity);
      }
    }
    return draw.apply(this,arguments);
  };
  observer.disconnect();
});
observer.observe(document,{subtree:true,attributes:true,childList:true});
"""

def check(browser, args, device):
    touch = device == "touch"
    ctx = browser.new_context(viewport={"width":390 if touch else 1152,"height":844 if touch else 720},
                              is_mobile=touch, has_touch=touch, reduced_motion="reduce")
    page = ctx.new_page()
    page.set_default_timeout(90000)
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    theme = args.theme
    page.add_init_script(f"localStorage.setItem('cjsh.theme', {json.dumps(theme)});")
    page.add_init_script(OBSERVE)
    page.add_init_script(path=Path(__file__).with_name("benchmark-cabin-init.js"))
    page.add_init_script(REVEAL)
    cdp = ctx.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.setCacheDisabled",{"cacheDisabled":True})
    cdp.send("Network.emulateNetworkConditions",{"offline":False,"latency":40,
             "downloadThroughput":1_250_000,"uploadThroughput":625_000})
    page.goto(args.url.rstrip("/")+"/#exit",wait_until="domcontentloaded")
    page.keyboard.press("Space")
    page.wait_for_function("wakeSamples.at(-1)?.value >= 24")
    page.screenshot(path=args.output/f"{theme}-{device}-wake.png")
    page.wait_for_function("wakeSamples.at(-1)?.value===100 && deferred.some(x=>x.path.endsWith('sightlines.glb'))")
    page.wait_for_function("deferred.some(x=>x.path.endsWith('fittings.glb'))")
    # The seated gaze is square to the keyboard. Turn toward the upper shelf
    # before the throttled fittings arrive so we still exercise both shelf fades.
    w, h = page.viewport_size["width"], page.viewport_size["height"]
    page.mouse.move(w * .74, h * .42)
    page.mouse.down()
    page.mouse.move(w * .30, h * .66)
    page.mouse.up()
    assert page.evaluate("""()=>['basis_transcoder.wasm','basis_transcoder.js','bench.glb','apple-ii.glb'].every(file=>
      performance.getEntriesByType('resource').filter(r=>r.name.endsWith('/'+file)).length===1)""")
    samples=page.evaluate("wakeSamples")
    deferred=page.evaluate("window.deferred")
    values=[s["value"] for s in samples]
    assert values[0]==0 and values==sorted(values) and len(set(values))>=30,values
    assert all(x["interactive"] for x in deferred),deferred
    stages = [s["stage"] for s in samples]
    assert stages[0] == "mounting apple ii" and stages[-1] == "display ready", stages
    assert {"compiling shaders", "warming cabin"} <= set(stages)
    assert set(stages) <= {"mounting apple ii","loading desk","warming cabin","compiling shaders",
                           "unlatching display","display ready"}
    assert page.locator(".cabin-wake, #output progress").count() == 0
    page.wait_for_function("window.probe?.scene?.getObjectByName('watch-recorder')")
    page.wait_for_function("Object.values(fittingsAudit.seen).some(s => s.includes(1))")
    audit = page.evaluate("window.fittingsAudit")
    assert audit["opening"]["pixelart"] and audit["opening"]["clock"], audit
    assert all(not audit["opening"][name] for name in ("chair","suitcase","rugby","skateboard","monstera")), audit
    assert page.evaluate("Object.keys(fittingsAudit.opening).every(n=>probe.scene.getObjectByName(n))")
    assert page.evaluate("fittingsAudit.clockPosition === probe.scene.getObjectByName('clock').position.toArray().join(',')")
    assert {"ivy","kiev"} <= set(audit["seen"]), audit
    assert page.evaluate("['longhorn','card'].every(n=>!probe.scene.getObjectByName(n))")
    for name, opacities in audit["seen"].items():
        assert opacities[0] == 0 and any(0 < v < 1 for v in opacities) and 1 in opacities, (name, opacities)
    assert not errors,errors
    report={"percentages":len(set(values)), "screenUpdates":len(samples),
            "gateSeconds":round((samples[-1]["t"]-samples[0]["t"])/1000,2),
            "deferred":deferred, "samples":samples, "audit":audit}
    (args.output/f"{theme}-{device}-wake.json").write_text(json.dumps(report,indent=2))
    print(theme, device, report["percentages"], "percentages,", report["gateSeconds"], "seconds", flush=True)
    ctx.close()

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("url")
    cli.add_argument("output",type=Path)
    cli.add_argument("--chromium")
    cli.add_argument("--theme", choices=("github","amber"), default="github")
    args=cli.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as runner:
        browser=runner.chromium.launch(executable_path=args.chromium,args=["--ignore-gpu-blocklist"])
        for device in ("desktop","touch"):
            check(browser,args,device)
        browser.close()
