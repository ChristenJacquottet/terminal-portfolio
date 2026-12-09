"""Audition the production Web Audio graph and exercise the playable hatch, power and stride controls."""

import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

BEDS = ["hull-wind", "prairie-wind", "utility-pump", "grow-ballast"]
HITS = [
    "hatch-open",
    "hatch-seal",
    "shortwave-carrier",
    "rack-breaker",
    "deck-step",
    "snow-step",
]

# Observe Web Audio at its real source nodes. This probe is never bundled into the site.
PROBE = """() => {
  const files=new WeakMap(), edges=new WeakMap();
  const read=Response.prototype.arrayBuffer, decode=BaseAudioContext.prototype.decodeAudioData;
  Response.prototype.arrayBuffer=async function(){const b=await read.call(this); files.set(b,this.url);return b};
  BaseAudioContext.prototype.decodeAudioData=async function(b,...args){
    const url=files.get(b), buf=await decode.call(this,b,...args); if(url)files.set(buf,url);return buf};
  const connect=AudioNode.prototype.connect, start=AudioBufferSourceNode.prototype.start;
  window.downstream=n=>edges.get(n);
  window.starts=[]; window.ramps=[];
  const thisTime=()=>window.monitor?.context.currentTime ?? 0;
  const ramp=AudioParam.prototype.linearRampToValueAtTime;
  AudioParam.prototype.linearRampToValueAtTime=function(v,t){ramps.push([this,v,t,thisTime()]);return ramp.call(this,v,t)};
  AudioNode.prototype.connect=function(dst,...args){
    if(!edges.has(this))edges.set(this,dst);
    if(dst===this.context.destination&&!window.monitor){
      window.monitor=this.context.createAnalyser();connect.call(this,monitor);
    }
    return connect.call(this,dst,...args)};
  AudioBufferSourceNode.prototype.start=function(...args){
    const url=files.get(this.buffer);if(url){
      const pan=edges.get(this), level=edges.get(pan);
      const event={id:url.split('/').pop().replace('.mp3',''),s:this,pan,level,
        time:this.context.currentTime,rate:this.playbackRate.value,ended:false};
      starts.push(event);this.addEventListener('ended',()=>event.ended=true);
    }
    return start.apply(this,args)};
  window.bedGain=id=>starts.findLast(e=>e.id===id&&!e.ended)?.level.gain.value ?? 0;
  window.peak=()=>{const v=new Float32Array(monitor.fftSize);monitor.getFloatTimeDomainData(v);
    return Math.max(...v.map(Math.abs))};
}"""


def verify(browser, url, touch):
    ctx = browser.new_context(
        viewport={"width": 390 if touch else 1280, "height": 844},
        has_touch=touch,
        is_mobile=touch,
        reduced_motion="reduce",
    )
    ctx.add_init_script("(" + PROBE + ")()")
    ctx.add_init_script(path=Path(__file__).with_name("benchmark-cabin-init.js"))
    page = ctx.new_page()
    errors, downloads = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "request",
        lambda r: (
            downloads.append(r.url)
            if "/audio/" in r.url or "/audio-engine-" in r.url
            else None
        ),
    )
    page.set_default_timeout(25000)
    page.goto(url + "/?soundtest", wait_until="domcontentloaded")
    panel = page.locator(".soundtest")
    panel.wait_for()
    page.wait_for_timeout(500)
    assert not downloads, downloads
    for id in BEDS:
        btn = panel.locator(f'[data-field-bed="{id}"]')
        btn.tap() if touch else btn.click()
        page.wait_for_function("id=>bedGain(id)>.1", arg=id)
        assert page.evaluate("starts.filter(e=>e.s.loop&&!e.ended).length") == 1
    panel.locator('[data-field-bed="grow-ballast"]').click()
    for id in HITS:
        panel.locator(f'[data-cue="{id}"]').click()
        page.wait_for_function("id=>starts.some(e=>e.id===id)", arg=id)
    downloads.clear()
    page.goto(url + "/#exit", wait_until="domcontentloaded")
    menu = page.get_by_label("Explore cabin")
    menu.wait_for()
    assert not downloads, downloads
    (page.touchscreen.tap if touch else page.mouse.click)(12, 110)
    page.wait_for_function("bedGain('hull-wind')>.14 && peak()>.00001")
    page.locator(".sound-toggle").click()
    page.wait_for_timeout(200)
    assert page.evaluate("peak()") == 0
    page.locator(".sound-toggle").click()
    page.wait_for_function("bedGain('hull-wind')>.14")

    def station(key):
        menu.select_option(key)
        page.wait_for_function(
            "!document.querySelector('[aria-label=\"Explore cabin\"]').disabled"
        )
        page.wait_for_timeout(320)

    def count(id):
        return page.evaluate("id=>starts.filter(e=>e.id===id).length", id)

    def project_click(name):
        x, y = page.evaluate(
            """name=>{
          const c=probe.camera,o=probe.scene.getObjectByName(name);
          const p=o.getWorldPosition(c.position.clone()).project(c);
          return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2]}""",
            name,
        )
        (page.touchscreen.tap if touch else page.mouse.click)(x, y)

    page.get_by_role("button", name="Walk", exact=True).click()
    page.wait_for_timeout(600)

    def walk(key, seconds):
        if touch and key in ("w", "s"):
            label = "Move forward" if key == "w" else "Move back"
            pad = page.get_by_role("button", name=label)
            box = pad.last.bounding_box() if pad.count() else None
            if box:  # Orbit has no walking pad.
                finger = ctx.new_cdp_session(page)
                finger.send(
                    "Input.dispatchTouchEvent",
                    {
                        "type": "touchStart",
                        "touchPoints": [
                            {
                                "x": box["x"] + box["width"] / 2,
                                "y": box["y"] + box["height"] / 2,
                            }
                        ],
                    },
                )
                page.wait_for_timeout(seconds * 1000)
                finger.send(
                    "Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}
                )
                finger.detach()
                return
        page.keyboard.down(key)
        page.wait_for_timeout(seconds * 1000)
        page.keyboard.up(key)

    for key in ("w", "s"):
        walk(key, 0.8)
    assert count("deck-step") >= 1
    steps = count("deck-step")
    walk("ArrowLeft", 0.6)
    assert count("deck-step") == steps
    page.get_by_role("button", name="Back to desk").click()
    station("garden")
    near = page.evaluate("bedGain('grow-ballast')")
    station("utility")
    assert near > page.evaluate("bedGain('grow-ballast')") * 2
    assert page.evaluate("bedGain('utility-pump')>bedGain('grow-ballast')*2")
    station("service")
    project_click("aft hatch wheel")
    dialog = page.locator(".crawler-exterior[open]")
    dialog.wait_for()
    page.wait_for_function("bedGain('prairie-wind')>.34 && bedGain('hull-wind')<.001")
    assert count("hatch-open") == 1
    assert page.evaluate("bedGain('grow-ballast')===0 && bedGain('utility-pump')===0")
    page.wait_for_function(
        "!document.querySelector('.crawler-bar button:nth-last-child(2)').disabled"
    )
    walk("w", 1.7)
    assert count("snow-step") >= 2
    assert (
        len(set(page.evaluate("starts.filter(e=>e.id==='snow-step').map(e=>e.rate)")))
        > 1
    )
    assert page.evaluate("""()=>{const gain=starts.findLast(e=>e.id==='prairie-wind').level.gain;
        return ramps.some(([p,v,t,start])=>p===gain && v>.3 && Math.abs(t-start-.45)<.015)}""")
    dialog.locator(".sound-toggle").click()
    before = count("snow-step")
    walk("s", 0.8)
    assert page.evaluate("peak()") == 0 and before == count("snow-step")
    dialog.locator(".sound-toggle").click()
    before = count("snow-step")
    dialog.get_by_role("button", name="Orbit view").click()
    walk("w", 0.6)
    assert count("snow-step") == before
    dialog.get_by_role("button", name="Back inside").click()
    page.wait_for_function("bedGain('prairie-wind')<.001 && bedGain('hull-wind')>.14")
    assert count("hatch-seal") == 1

    # Aim a close-up at the installed hardware and click through the production raycaster.
    def inspect(name):
        page.evaluate(
            """name=>{
          const c=probe.camera, obj=probe.scene.getObjectByName(name);
          const target=obj.getWorldPosition(c.position.clone());
          const eye=target.clone();eye.z+=.24;eye.y+=.015;
          const orig=c.updateMatrixWorld;
          c.updateMatrixWorld=function(force){
            this.position.copy(eye);this.lookAt(target);orig.call(this,force);
          };
          window.releaseEye=()=>{c.updateMatrixWorld=orig;dispatchEvent(new Event('resize'))};
          dispatchEvent(new Event('resize'));
        }""",
            name,
        )
        page.wait_for_timeout(250)
        project_click(name)
        page.evaluate("releaseEye()")

    inspect("isolation-handle")
    page.wait_for_function(
        "starts.some(e=>e.id==='rack-breaker') && bedGain('utility-pump')===0 && bedGain('grow-ballast')===0"
    )
    assert page.evaluate("bedGain('hull-wind')>.14")
    page.get_by_role("button", name="Switch power on").click()
    page.wait_for_function("bedGain('utility-pump')>0 && bedGain('grow-ballast')>0")
    page.wait_for_timeout(2300)
    page.get_by_role("button", name="Back to desk").click()
    page.wait_for_timeout(900)
    inspect("shortwave-receiver")
    page.wait_for_function("starts.some(e=>e.id==='shortwave-carrier')")
    page.get_by_role("button", name="Enter terminal", exact=False).click()
    page.wait_for_function("document.querySelector('#desk').hidden")
    page.wait_for_timeout(650)
    assert page.evaluate("""()=>{const e=starts.findLast(e=>e.id==='hull-wind');return e &&
      downstream(e.level).frequency.value<1300 && downstream(downstream(e.level)).gain.value<.4}""")
    for setting in ("off", "on"):
        page.locator("#input").fill("sound " + setting)
        page.locator("#input").press("Enter")
        page.wait_for_function("s=>localStorage.getItem('cjsh.sound')===s", arg=setting)
        page.wait_for_timeout(250)
        if setting == "off":
            assert page.evaluate("peak()") == 0
        else:
            page.wait_for_function("peak()>.00001")
    assert not errors, errors
    print(
        "touch" if touch else "desktop",
        "sound test, unlock, digital mute, directional beds, hatch and travel passed",
        flush=True,
    )
    ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--chromium")
    args = parser.parse_args()
    with sync_playwright() as runner:
        browser = runner.chromium.launch(
            executable_path=args.chromium, args=["--ignore-gpu-blocklist"]
        )
        for touch in (False, True):
            verify(browser, args.url.rstrip("/"), touch)
        browser.close()
