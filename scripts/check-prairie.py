"""Check the shipped cabin LOD handoff, weather, and boarding wheel using Playwright."""
import argparse
import json
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

SIGHTS = [
    ("desk to pantry", [-1.10, 1.40, -.63], [2.24, 1.51, -.71], "galley-kit"),
    ("midship to pantry", [-.65, 1.49, -.12], [2.24, 1.50, -.73], "galley-kit"),
    ("mess", [-1.4, 1.5, -.30], [1.1, .8, .97], "bay-mess"),
    ("workshop", [1.70, 1.50, -.15], [.02, 1.01, .65], "robotics"),
    ("cab", [1.80, 1.46, -.22], [-3.1, 1.1, -.87], "bay-wheelhouse"),
    ("airlock doorway", [1.65, 1.48, -.43], [3.83, 1.28, .88], "jacket"),
    ("cab to aft utility", [-2.73, 1.56, -.25], [3.89, .52, -.15], "utility-batteries"),
]

def check(browser, url, touch):
    ctx = browser.new_context(viewport={"width":390 if touch else 1152, "height":844 if touch else 720},
                              has_touch=touch, is_mobile=touch, reduced_motion="reduce")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.add_init_script(path=Path(__file__).with_name("benchmark-cabin-init.js"))
    page.goto(url.rstrip("/") + "/#exit", wait_until="domcontentloaded")
    page.keyboard.press("Space")
    menu = page.get_by_label("Explore cabin")
    menu.wait_for()
    menu.select_option("garden")
    page.wait_for_function("probe.scene.getObjectByName('Solo garden') && !document.querySelector('select[aria-label=\"Explore cabin\"]').disabled")
    # Use the normal streamer and renderer, with repeatable camera positions in deck metres.
    page.evaluate("""()=>{
      const c=probe.camera, origin=probe.scene.getObjectByName('Solo winter cabin').position;
      const original=c.updateMatrixWorld;
      window.survey=(e,t)=>{
        c.updateMatrixWorld=function(force){
          this.position.fromArray(e).add(origin);
          this.lookAt(this.position.clone().fromArray(t).add(origin));
          original.call(this,force);
        };
        dispatchEvent(new Event('resize'));
      };
      window.endSurvey=()=>{c.updateMatrixWorld=original;dispatchEvent(new Event('resize'));};
      window.submissions=key=>{
        const names=key.startsWith('bay-')?[key,'Solo '+key.slice(4)]:['lod-'+key,'Refit '+key,'Salvaged '+key];
        const seen=new Set(), undo=[];
        probe.scene.traverseVisible(root=>{
          if(!names.includes(root.name))return;
          root.traverseVisible(o=>{
            if(!o.isMesh)return;
            const previous=o.onBeforeRender;
            undo.push(()=>o.onBeforeRender=previous);
            o.onBeforeRender=function(...args){seen.add(root.name);previous.apply(this,args);};
          });
        });
        probe.renderer.render(probe.scene,c);undo.forEach(f=>f());
        return [...seen];
      };
    }""")
    results = {}
    for label, eye, target, key in SIGHTS:
        page.evaluate("([e,t])=>survey(e,t)", [eye,target])
        page.wait_for_timeout(200)
        drawn = page.evaluate("key=>submissions(key)", key)
        assert drawn, label
        results[label] = drawn
    # Step through the original disappearing-food boundary on the open aisle.
    for x in [-1.18, -1.03, -.80, -.58, -.37, -.18, -.37, -.58, -.80, -1.03, -1.18]:
        page.evaluate("x=>survey([x,1.4,-.63],[2.24,1.51,-.71])", x)
        page.wait_for_timeout(40)
        assert page.evaluate("submissions('galley-kit').length"), x
    # A continuously visible fitting must keep its actual draw mesh and maps,
    # including while the eye crosses the 2.5 m streaming threshold.
    page.evaluate("""()=> {
      window.thermosDraw = () => {
        const ids = [], undo = [];
        probe.scene.traverseVisible(root => {
          if (!['lod-thermos','Salvaged thermos'].includes(root.name)) return;
          root.traverseVisible(o => {
            if (!o.isMesh) return;
            const before = o.onBeforeRender;
            o.onBeforeRender = function(...args) {
              ids.push([root.name,o.uuid,o.material.map?.uuid]);
              before.apply(this,args);
            };
            undo.push(()=>o.onBeforeRender=before);
          });
        });
        probe.renderer.render(probe.scene,probe.camera);
        undo.forEach(fn=>fn());
        return ids;
      };
      window.thermosPixels = () => {
        const r=probe.renderer, gl=r.getContext(), obj=probe.scene.getObjectByName('Salvaged thermos');
        const size=Math.min(144,gl.drawingBufferWidth,gl.drawingBufferHeight);
        const read=()=>{
          r.render(probe.scene,probe.camera);
          const pixels=new Uint8Array(size*size*4);
          gl.readPixels((gl.drawingBufferWidth-size)>>1,(gl.drawingBufferHeight-size)>>1,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          return pixels;
        };
        const withProp=read();
        obj.visible=false;
        let without;
        try { without=read(); } finally { obj.visible=true; }
        let changed=0;
        for(let i=0;i<withProp.length;i+=4)
          if(Math.abs(withProp[i]-without[i])+Math.abs(withProp[i+1]-without[i+1])+Math.abs(withProp[i+2]-without[i+2])>12) changed++;
        return changed;
      };
      survey([.85,1.43,-.07],[1.372,.920,.650]);
    }""")
    page.wait_for_function("thermosDraw().some(row=>row[0]==='Salvaged thermos')")
    initial = page.evaluate("thermosDraw()")
    visible_pixels=[]
    for x in [.6,.3,0,-.3,-.6,-.9,-1.2,-1.5,-1.7,-2.0]:
        page.evaluate("x=>survey([x,1.54,-.36 + x*.20],[1.372,.920,.650])", x)
        page.wait_for_timeout(70)
        assert page.evaluate("thermosDraw()")==initial, ("thermos changed", x)
        visible_pixels.append(page.evaluate("thermosPixels()"))
    assert min(visible_pixels)>10, visible_pixels
    results["recedingThermos"] = {"poses":11,"sameSubmittedMeshes":len(initial),"minVisiblePixels":min(visible_pixels),"endDistanceM":round(math.dist([-2,1.54,-.76],[1.372,.920,.650]),2)}
    page.evaluate("""()=>{window.released=false;
      probe.scene.getObjectByName('Salvaged thermos').traverse(o=>o.material?.map?.addEventListener('dispose',()=>window.released=true));
      survey([-2,1.43,-.19],[-3,1.43,-.3]);}""")
    page.wait_for_function("!thermosDraw().length && window.released")
    page.evaluate("endSurvey()")
    menu.select_option("service")
    page.wait_for_function("""!document.querySelector('select[aria-label="Explore cabin"]').disabled""")
    page.wait_for_timeout(400)

    def pose():
        return page.evaluate("[...probe.camera.position.toArray(),...probe.camera.quaternion.toArray()]")
    inside = pose()
    wheel = page.evaluate("""()=>{const c=probe.camera,w=probe.scene.getObjectByName('aft hatch wheel');
      const p=w.getWorldPosition(c.position.clone()).project(c);
      return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];}""")
    (page.touchscreen.tap if touch else page.mouse.click)(*wheel)
    dialog = page.locator(".crawler-exterior[open]")
    dialog.wait_for()
    page.wait_for_function("probe.scene.getObjectByName('Packed_track') && probe.scene.environment")
    page.wait_for_timeout(200)
    time = "()=>probe.scene.getObjectByName('Flurries and blowing snow').material.uniforms.time.value"
    assert page.evaluate(time) == 0
    # Changing the preference while already outside resumes the GPU weather clock.
    page.emulate_media(reduced_motion="no-preference")
    dialog.locator(".crawler-orbit").focus()
    page.wait_for_function("probe.scene.getObjectByName('Flurries and blowing snow').material.uniforms.time.value > 0")
    t = page.evaluate(time)
    page.wait_for_function("t=>probe.scene.getObjectByName('Flurries and blowing snow').material.uniforms.time.value > t+.1",arg=t)
    start = pose()
    page.evaluate("beginMotion()")
    if touch:
        box = dialog.get_by_role("button",name="Move forward").bounding_box()
        finger = ctx.new_cdp_session(page)
        finger.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":box["x"]+18,"y":box["y"]+18}]})
        page.wait_for_timeout(1550)
        finger.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
        finger.detach()
    else:
        page.keyboard.down("w")
        page.wait_for_timeout(1550)
        page.keyboard.up("w")
    results["walkingWeatherPacing"]=page.evaluate("endMotion()")
    page.wait_for_timeout(100)
    feet = pose()
    assert math.dist(start[:3], feet[:3]) > .1
    dialog.get_by_role("button",name="Orbit view").click()
    page.wait_for_timeout(180)
    assert math.dist(feet,pose()) > 1
    dialog.get_by_role("button",name="Walk outside").click()
    page.wait_for_timeout(180)
    assert math.dist(feet,pose()) < 1e-5
    dialog.get_by_role("button",name="Back inside").click()
    page.wait_for_timeout(350)
    assert math.dist(inside,pose()) < 1e-5
    assert not errors, errors
    ctx.close()
    return results

if __name__ == "__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("url")
    cli.add_argument("--chromium")
    args=cli.parse_args()
    with sync_playwright() as runner:
        browser=runner.chromium.launch(executable_path=args.chromium,args=["--ignore-gpu-blocklist"])
        for touch in (False, True):
            print("touch" if touch else "desktop",json.dumps(check(browser,args.url,touch)),flush=True)
        browser.close()
