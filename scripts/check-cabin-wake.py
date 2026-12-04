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
    const menu = document.querySelector('select[aria-label="Explore cabin"]');
    const hint = document.querySelector('#desk-hint');
    deferred.push({path, interactive: !!menu && !menu.disabled && !!hint && !hint.hidden});
  }
  return nativeFetch.call(this,input,init);
};
new MutationObserver(()=>{
  const bar = document.querySelector('.cabin-wake progress');
  if (!bar) return;
  const log = bar.parentNode.querySelector('pre').textContent;
  const last = wakeSamples.at(-1);
  if (!last || last.value!==bar.value || log!==last.log)
    wakeSamples.push({value:bar.value,log,t:performance.now()});
}).observe(document,{subtree:true,childList:true,attributes:true,characterData:true});
"""

def check(browser, args, device):
    touch = device == "touch"
    ctx = browser.new_context(viewport={"width":390 if touch else 1152,"height":844 if touch else 720},
                              is_mobile=touch, has_touch=touch, reduced_motion="reduce")
    page = ctx.new_page()
    page.set_default_timeout(90000)
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.add_init_script(OBSERVE)
    cdp = ctx.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.setCacheDisabled",{"cacheDisabled":True})
    cdp.send("Network.emulateNetworkConditions",{"offline":False,"latency":40,
             "downloadThroughput":1_250_000,"uploadThroughput":625_000})
    page.goto(args.url.rstrip("/")+"/#exit",wait_until="domcontentloaded")
    page.keyboard.press("Space")
    page.wait_for_function("wakeSamples.some(s=>s.value>=18 && s.value<90)")
    page.screenshot(path=args.output/f"{device}-wake.png")
    page.wait_for_function("wakeSamples.at(-1)?.value===100 && deferred.some(x=>x.path.endsWith('sightlines.glb'))")
    page.wait_for_function("deferred.some(x=>x.path.endsWith('fittings.glb'))")
    assert page.evaluate("""()=>['basis_transcoder.wasm','basis_transcoder.js','bench.glb','apple-ii.glb'].every(file=>
      performance.getEntriesByType('resource').filter(r=>r.name.endsWith('/'+file)).length===1)""")
    samples=page.evaluate("wakeSamples")
    deferred=page.evaluate("window.deferred")
    values=[s["value"] for s in samples]
    assert values[0]==0 and values==sorted(values) and len(set(values))>=30,values
    assert all(x["interactive"] for x in deferred),deferred
    rows=[line for s in samples for line in s["log"].splitlines()]
    for name in ("bench.glb","basis_transcoder.wasm"):
        assert len({line for line in rows if name in line})>=3,name
    assert any("UNPACK  desk textures" in row for row in rows), "texture-completion telemetry missing"
    assert any("VIDEO  shader" in row for row in rows), "shader telemetry missing"
    assert not errors,errors
    report={"percentages":len(set(values)), "screenUpdates":len(samples),
            "gateSeconds":round((samples[-1]["t"]-samples[0]["t"])/1000,2),
            "deferred":deferred, "samples":samples}
    (args.output/f"{device}-wake.json").write_text(json.dumps(report,indent=2))
    print(device, {k:v for k,v in report.items() if k!="samples"},flush=True)
    ctx.close()

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("url")
    cli.add_argument("output",type=Path)
    cli.add_argument("--chromium")
    args=cli.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as runner:
        browser=runner.chromium.launch(executable_path=args.chromium,args=["--ignore-gpu-blocklist"])
        for device in ("desktop","touch"):
            check(browser,args,device)
        browser.close()
