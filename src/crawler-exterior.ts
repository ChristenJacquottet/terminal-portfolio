import { audio } from "./audio";
import { setFieldOutside } from "./cabin-acoustics";
import { cabinWalk } from "./cabin-walk";
import { snowHeight, type texasPrairie } from "./texas-prairie";
import { compactTouch } from "./device";
import { loadPrairieReflections } from "./post";
// The visitor steps onto the ice. The cabin keeps its camera and shares its WebGL renderer.
import {
  Box3, DirectionalLight, EquirectangularReflectionMapping, Group,
  HemisphereLight, Mesh, Points, MeshStandardMaterial, PerspectiveCamera,
  RepeatWrapping, Scene, SRGBColorSpace, Texture, TextureLoader, Vector3,
  type Material, type WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { hull as dimensions } from "./hull-layout";
const viewpoint = new Vector3(.36, .225, 1).normalize();

function bindPackedSnow(scene: Scene, ground: MeshStandardMaterial) {
  const packed = scene.getObjectByName("Packed_track");
  if (!(packed instanceof Mesh) || !(packed.material instanceof MeshStandardMaterial)) return;
  packed.material.color.copy(ground.color);
  packed.material.map = ground.map;
  packed.material.normalMap = ground.normalMap;
  packed.material.normalScale.copy(ground.normalScale);
  packed.material.needsUpdate = true;
}

function bindWindshield(scene: Scene) {
  const glass = scene.getObjectByName("Standing_glass");
  if (scene.environment && glass instanceof Mesh && glass.material instanceof MeshStandardMaterial) {
    glass.material.envMap = scene.environment;
    glass.material.envMapIntensity = scene.environmentIntensity * 2.8;
    glass.material.needsUpdate = true;
  }
}

// The original export splits its paint, raw steel and tyres on one shared surface.
// A small repeatable deposit of dry snow leaves the blade edges readable on a snow floor.
function addTrackDust(hull: Group, night: boolean) {
  hull.traverse(part => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
    part.material.onBeforeCompile = shader => {
      shader.uniforms.cabinGlow = {value:night ? 1. : .42};
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
        varying vec3 vTrackRoom;`).replace("#include <project_vertex>", `#include <project_vertex>
        vTrackRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
        uniform float cabinGlow; varying vec3 vTrackRoom;`).replace("#include <map_fragment>", `#include <map_fragment>
        float skirt = 1.0 - smoothstep(0.29, 1.19, vTrackRoom.y);
        float ledge = smoothstep(.06, .72, normalize(cross(dFdx(vTrackRoom), dFdy(vTrackRoom))).y);
        float crust = .50 + .25*sin(21.*vTrackRoom.x + 9.*vTrackRoom.z) + .18*cos(33.*vTrackRoom.z);
        float dust = skirt * (.16 + .76 * ledge * crust);
        vec3 powderedSurface = vec3(.52,.57,.60);
        diffuseColor.rgb = mix(diffuseColor.rgb, powderedSurface, dust);`).replace("#include <metalness_fragment>", `#include <metalness_fragment>
        metalnessFactor *= (1.0 - dust);`).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float cx=vTrackRoom.z<0. ? -1.985 : 1.585;
        float port=length(vTrackRoom.xy-vec2(cx,3.51));
        float lit=(1.-smoothstep(.165,.21,port))*smoothstep(1.83,1.9,abs(vTrackRoom.z));
        totalEmissiveRadiance += cabinGlow*lit*(.09+.07*cos(10.*port)+.022*sin(31.*vTrackRoom.y))*
          (.7+.3*smoothstep(-.12,.12,vTrackRoom.x-cx))*vec3(1.,.50,.24);
      `);
    };
  });
}

function release(root: Scene | Group, shared: Texture | null) {
  const environment = root instanceof Scene ? root.environment : null;
  const textures = new Set<Texture>(), materials = new Set<Material>();
  root.traverse(o => {
    if (!(o instanceof Mesh || o instanceof Points)) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof Texture && value !== shared && value !== environment) textures.add(value);
    material.dispose();
  }
  textures.forEach(t => t.dispose());
}

export function crawlerExterior(renderer: WebGLRenderer, field: ReturnType<typeof texasPrairie>, request: () => void, restoreFocus: () => void) {
  const prairie=field.root;
  const interior=prairie.parent!, deckOffset=prairie.position.clone();
  const dialog = document.createElement("dialog");
  dialog.className = "crawler-exterior";
  dialog.setAttribute("aria-label", "Kharkovchanka on the frozen North Texas prairie");
  dialog.innerHTML = `<div class="crawler-orbit" tabindex="0" aria-label="Rotate the exterior using the arrow keys, or drag. Use plus or minus to zoom."></div>
    <p class="crawler-credit"><a href="/period.html" target="_blank" rel="noopener">Expedition cutaway</a> · <a href="https://sketchfab.com/3d-models/kharkovchanka-dc183abfd28048f5839d1edb43f660e3" target="_blank" rel="noreferrer">Kharkovchanka by Snupp</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
    <div class="crawler-bar"><span role="status"></span><button type="button" hidden>Retry</button><button type="button">Walk outside</button><button type="button">Back inside</button></div>`;
  document.body.append(dialog);
  const surface = dialog.querySelector<HTMLElement>(".crawler-orbit")!;
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const [retry, toggle, back] = dialog.querySelectorAll("button");
  // Move the desk's existing mute control into the modal top layer while outdoors.
  const soundButton = document.querySelector<HTMLButtonElement>("#desk .sound-toggle");
  const soundParent = soundButton?.parentElement;
  const camera = new PerspectiveCamera(38, 1, .08, 14000);
  let controls: OrbitControls | undefined, world: Scene | undefined;
  let weatherReady: Promise<void> | undefined;
  let readyToDraw = false;
  let snowMaterial: MeshStandardMaterial | undefined;
  let oldAspect = 0;
  let session = 0;

  let walking = false, yaw = 0, pitch = 0;
  const feet = new Vector3(), orbitEye = new Vector3();
  const canStand = (x:number,z:number) => Math.hypot(x,z) <= 21 &&
    (Math.abs(x) >= dimensions.length/2+.32 || Math.abs(z) >= dimensions.innerHalfWidth+.52);
  const walk = cabinWalk(()=>dialog.open && readyToDraw && walking, request, canStand, dialog, "snow-step");
  dialog.append(walk.pad);
  let pointer:number|undefined, lastX=0, lastY=0;
  function face(){
    camera.position.copy(feet); camera.position.y=snowHeight(feet.x,feet.z)+1.66;
    camera.rotation.set(pitch,yaw,0,'YXZ');
  }
  function mode(onFoot:boolean){
    if(!controls)return;
    walking=onFoot;controls.enabled=!walking;walk.clear();walk.pad.hidden=!walking;
    if(walking){orbitEye.copy(camera.position);face();}
    else{camera.position.copy(orbitEye);controls.update();}
    toggle.textContent=walking?'Orbit view':'Walk outside';
    surface.setAttribute('aria-label',walking?'Walk on the prairie. Drag to look around.':'Orbit the crawler. Drag to rotate.');
    if(readyToDraw)status.textContent=walking?'WASD or arrows to walk ? drag to look':'Drag to orbit ? scroll or pinch to zoom';
    surface.focus({preventScroll:true});request();
  }
  toggle.onclick=()=>mode(!walking);
  surface.addEventListener('pointerdown',e=>{
    if(!walking || pointer!==undefined)return;
    pointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;surface.setPointerCapture(e.pointerId);
  });
  surface.addEventListener('pointermove',e=>{
    if(!walking || e.pointerId!==pointer)return;
    yaw-=(e.clientX-lastX)*.004;
    pitch=Math.max(-1.25,Math.min(1.25,pitch-(e.clientY-lastY)*.004));
    lastX=e.clientX;lastY=e.clientY;face();request();
  });
  surface.addEventListener('lostpointercapture',()=>{pointer=undefined;});
  function fit() {
    if (!controls) return;
    const aspect = renderer.domElement.clientWidth / Math.max(1,renderer.domElement.clientHeight);
    if (aspect === oldAspect) return;
    // Preserve orbit and zoom across rotations, adjusting for the narrower viewing dimension.
    const distanceScale = (a: number) => 1/Math.min(1,a/1.29);
    const offset = camera.position.clone().sub(controls.target);
    offset.multiplyScalar(oldAspect ? distanceScale(aspect)/distanceScale(oldAspect) : distanceScale(aspect));
    if (!walking) camera.position.copy(controls.target).add(offset);
    else if(oldAspect) orbitEye.sub(controls.target).multiplyScalar(distanceScale(aspect)/distanceScale(oldAspect)).add(controls.target);
    camera.aspect = oldAspect = aspect;
    camera.updateProjectionMatrix();
    if(!walking)controls.update();
  }

  async function load() {
    const id = ++session;
    const scene = world;
    if (!scene) return;
    status.textContent = "Loading exterior…";
    retry.hidden = true;
    try {
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const [crawler, modeledKit, aftHatch] = await Promise.allSettled([
        loader.loadAsync("/models/kharkovchanka.glb"),
        loader.loadAsync("/models/field-kit.glb"),
        loader.loadAsync("/models/aft-hatch.glb"),
      ]);
      const obsolete = !dialog.open || id !== session;
      if (obsolete || crawler.status === 'rejected') {
        for (const part of [crawler, modeledKit, aftHatch]) {
          if (part.status === 'fulfilled') release(part.value.scene, null);
        }
        if (!obsolete) throw new Error("Exterior mesh unavailable");
        return;
      }
      const hull = crawler.value.scene;
      hull.rotation.y = -Math.PI/2; // Forward glazing faces the cabin's negative X end.
      const box = new Box3().setFromObject(hull, true);
      hull.scale.setScalar(dimensions.length/(box.max.x-box.min.x));
      box.setFromObject(hull, true);
      const center = box.getCenter(new Vector3());
      hull.position.set(-center.x,-box.min.y,-center.z);
      addTrackDust(hull, field.air.uniforms.uNight.value > .5);
      scene.add(hull);
      if (aftHatch.status === "fulfilled") {
        scene.add(aftHatch.value.scene);
      }
      if (modeledKit.status === 'fulfilled') {
        const kit = modeledKit.value.scene;
        scene.add(kit);
        if (snowMaterial) bindPackedSnow(scene, snowMaterial);
        bindWindshield(scene);
      }
      // Compile the final snow, windshield and hull together. Drawing intermediate
      // versions before their lighting arrives forces a synchronous link on each.
      await weatherReady;
      if (!dialog.open || id !== session) return;
      for (const part of scene.children) {
        if (part === prairie) continue;
        part.traverse(mesh => {
          if (mesh instanceof Mesh) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material])
            field.air.patch(m);
        });
      }
      await renderer.compileAsync(scene, camera);
      if (!dialog.open || id !== session) return;
      readyToDraw = true;
      toggle.disabled=false;
      status.textContent = walking ? "WASD or arrows to walk ? drag to look" : "Drag to orbit ? scroll or pinch to zoom";
      request();
    } catch {
      if (!dialog.open || id !== session) return;
      status.textContent = "The exterior could not load.";
      retry.hidden = false;
    }
  }

  async function loadWeather(scene: Scene, ground: MeshStandardMaterial, night: boolean) {
    const compact = compactTouch();
    const base = compact ? "/textures/half/" : "/textures/";
    const loader = new TextureLoader();
    const paths = ["pack-snow.webp", "pack-snow-normal.webp"];
    const [[snow, normal], light] = await Promise.all([
      Promise.all(paths.map(path => loader.loadAsync(base + path).catch(() => null))),
      loadPrairieReflections(base).catch(async () => {
        const { HDRLoader } = await import("three/examples/jsm/loaders/HDRLoader.js");
        const original = await new HDRLoader().loadAsync(base + "traverse-light.hdr");
        original.mapping = EquirectangularReflectionMapping;
        return original;
      }).catch(() => null),
    ]);
    if (scene !== world) {
      for (const image of [snow, normal, light]) image?.dispose();
      return;
    }
    if (light) {
      scene.environment = light;
      scene.environmentIntensity = night ? .105 : .35;
      bindWindshield(scene);
    }
    for (const map of [snow, normal]) {
      if (!map) continue;
      map.wrapS = map.wrapT = RepeatWrapping;
      map.repeat.set(12, 12);
      map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    }
    if (snow) snow.colorSpace = SRGBColorSpace;
    prairie.userData.snowPrint(snow);
    ground.map = snow;
    ground.normalMap = normal;
    ground.normalScale.set(.59,.59);
    ground.needsUpdate = true;
    bindPackedSnow(scene, ground);
    request();
  }

  function close() {
    if (!dialog.open) return;
    session++;
    walk.clear(); pointer=undefined; walking=false; walk.pad.hidden=true;
    dialog.close();
    if (soundButton) soundParent?.append(soundButton);
    setFieldOutside(false);
    audio.play("hatch-seal", {pan: -.16});
    controls?.dispose();
    controls = undefined;
    if (world) {
      prairie.userData.snowPrint(null);
      field.setOutside(false);
      interior.add(prairie); prairie.position.copy(deckOffset);
      release(world, null);
      world.environment?.dispose();
    }
    world = undefined;
    snowMaterial?.map?.dispose(); snowMaterial?.normalMap?.dispose();
    snowMaterial?.dispose(); snowMaterial = undefined;
    weatherReady = undefined;
    readyToDraw = false;
    restoreFocus();
    request();
  }
  back.onclick = close;
  retry.onclick = () => void load();
  dialog.addEventListener("cancel", e => { e.preventDefault(); close(); });
  dialog.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (!controls || walking || e.target !== surface) return;
    const delta = camera.position.clone().sub(controls.target);
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") delta.applyAxisAngle(camera.up, e.key === "ArrowLeft" ? -.15 : .15);
    else if (["+", "=", "-", "ArrowUp", "ArrowDown"].includes(e.key)) {
      delta.multiplyScalar(["+", "=", "ArrowUp"].includes(e.key) ? .88 : 1/.88);
      delta.clampLength(controls.minDistance, controls.maxDistance);
    } else return;
    e.preventDefault(); camera.position.copy(controls.target).add(delta); controls.update();
  });

  return {
    get active() { return dialog.open; },
    open(night: boolean, onFoot=false) {
      if (dialog.open) return;
      world = new Scene();
      world.background = field.air.uniforms.uFogScatter.value;
      world.add(prairie);prairie.visible=true;prairie.position.set(0,0,0);
      field.setOutside(true);
      field.blend(night ? 1 : 0);
      field.air.update(0);
      world.add(new HemisphereLight(night ? "#adc3e2" : "#e6efff", "#a5b2c3", night ? .43 : .95));
      const sun = new DirectionalLight(night ? "#c2d5ff" : "#ffe0c4", night ? .47 : 1.40);
      sun.position.set(-5,6,3); world.add(sun);
      snowMaterial = new MeshStandardMaterial({color:night?"#526580":"#afbbca",roughness:.93});
      weatherReady = loadWeather(world, snowMaterial, night);
      if (soundButton) dialog.append(soundButton);
      dialog.showModal();
      setFieldOutside(true);
      surface.focus({preventScroll:true});
      controls = new OrbitControls(camera,surface);
      controls.enablePan = false;
      controls.minDistance = 6; controls.maxDistance = 46;
      controls.maxPolarAngle = Math.PI*.487;
      controls.target.set(0,2.15,0);
      camera.position.copy(viewpoint).multiplyScalar(12.3).add(controls.target);
      oldAspect = 0; fit();
      // Step clear of the boarding ladder, looking forward along the port flank.
      feet.set(3.55,0,4.15);yaw=1.09;pitch=.04;
      orbitEye.copy(camera.position);toggle.disabled=true;mode(onFoot);
      controls.addEventListener("change", request);
      void load();
      request();
    },
    draw(now:number) {
      if (!world || !readyToDraw) return false;
      const moving=walk.step(now,feet,0,yaw,delta=>{yaw+=delta;});
      if(walking)face();
      fit();
      field.air.update(0,now);
      renderer.render(world,camera);
      return moving;
    },
  };
}
