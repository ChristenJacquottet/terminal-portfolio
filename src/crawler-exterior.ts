import { boardingHatch, SILL } from './boarding-hatch';
import { usePackedModels } from './cabin-compression';
import { povClimb } from "./features/pov-climb";
import { audio } from "./audio";
import { hatchAir } from "./cold-air";
import { setFieldOutside } from "./cabin-acoustics";
import { cabinWalk, LOOK_DOWN, STANDING_EYE, walkingFov } from "./cabin-walk";
import { snowHeight, type texasPrairie } from "./texas-prairie";
import { compactTouch } from "./device";
import { loadPrairieReflections } from "./post";
import { propHover } from "./interact";
import { infoPopover, veil } from "./hud";
// The visitor steps onto the ice. The cabin keeps its camera and shares its WebGL renderer.
import {
  Box3, DirectionalLight, EquirectangularReflectionMapping, Group,
  Frustum, Matrix4, HemisphereLight, Mesh, Points, MeshStandardMaterial, PerspectiveCamera, Raycaster,
  RepeatWrapping, Scene, SRGBColorSpace, Texture, TextureLoader, Vector2, Vector3,
  type Material, type WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { hull as dimensions } from "./hull-layout";
const viewpoint = new Vector3(.36, .225, 1).normalize();
function loadBoardingModels() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  usePackedModels(loader);
  return Promise.allSettled([
    loader.loadAsync("/models/boarding-hull.glb"),
    loader.loadAsync("/models/field-kit.glb"),
    loader.loadAsync("/models/aft-hatch.glb"),
  ]);
}
let prepared: ReturnType<typeof loadBoardingModels> | undefined;
export function prefetchExterior() {
  prepared ??= loadBoardingModels();
}

// Stepping out: you leave the hatch at the head of the boarding ladder and come to rest clear of
// it on the snow, turned to look forward along the port flank.
const BASE = {x: 3.395, z: 3.08};
const LANDING = {x: 3.64, z: 3.75, yaw: 1.09, pitch: .015};
const STRIDE_MS = 345;
const SILL_BLEND_MS = 180;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

// Matches the welded assembly in scripts/build-vestibule.py, in snow
// coordinates. Steps 1 to 7 are the rungs, with the upper one capped by
// the sill grating. Each foot takes a final step onto the snow.
const STEPS = 9;
const railZ = (y: number) => 2.552 - (y - .34) * .22 / 1.73;

function boardingSteps() {
  const contacts = [1, -1].map(() => ({ sole: new Vector3(), grip: new Vector3(), rail: 0, turn: 0, release: 0 }));
  const pose = { contacts, hold: 0 };
  const next = new Vector3(), rim = new Vector3(), edge = new Vector3();
  let wheelTurn = 0, leafTurn = 0, narrow = false;
  function tread(v: Vector3, side: number, step: number) {
    const x = BASE.x + side * .119;
    if (step >= 8) {
      const z = BASE.z - .07;
      return v.set(x, snowHeight(x, z), z);
    }
    if (step <= 0) return v.set(x, 2.069, 2.34);
    const y = .37 + (7 - step) * .27;
    return v.set(x, step === 1 ? 2.069 : y + .023, railZ(y) + .147);
  }
  // Leave the wheel for the leaf, palm flat by its hinge edge, before the rim climbs out of
  // the frame. A portrait frame never has room for the wheel, so it starts there.
  const onLeaf = (side: number, step: number) => side > 0 && step < 4 && (narrow || step >= 2);
  const turnAt = (side: number, step: number) =>
    onLeaf(side, step) ? leafTurn : side > 0 && step < 4 ? wheelTurn : 0;
  function grip(v: Vector3, side: number, step: number) {
    if (onLeaf(side, step)) {
      v.copy(edge).setY(2.8 - .12 * step);
      return -1;
    }
    if (step < 4 && narrow) {
      // The brass rails fall outside a portrait frame at arm's length. Hold the port coaming.
      v.set(BASE.x - .425, 2.66 - .17 * step, 2.045);
      return 1;
    }
    if (step < 4) {
      // The open leaf screens the right handle. Brace against the
      // lower rim of its inside wheel for the first step.
      if (side > 0) {
        v.copy(rim);
        return 0;
      }
      v.set(BASE.x + side * .56, 2.86 - .186 * step, 2.202);
      return 1;
    }
    // Catch the upper tread, then the inclined uprights between welds.
    // A portrait frame keeps to the rungs all the way down.
    if (narrow || step === 4 || step === 8) {
      const y = step === 4 ? 2.05 : 1.99 - (step - 4) * .27;
      v.set(BASE.x + side * .185, y, step === 4 ? 2.342 : railZ(y));
      return 0;
    }
    const y = 1.585 - (step - 5) * .27;
    v.set(BASE.x + side * .31, y, railZ(y));
    return 1;
  }
  function place(phase: number, hold: number) {
    pose.hold = hold;
    for (const [i, contact] of contacts.entries()) {
      const side = i ? -1 : 1;
      // One beat in flight, one locked to steel. Clear the front edge
      // before dropping the toe past the previous rung.
      const beat = Math.max(i, i + 2 * Math.floor((phase - i) / 2));
      const u = clamp01(phase - beat);
      const sole = tread(contact.sole, side, beat - 1);
      sole.lerp(tread(next, side, beat + 1), smooth(u));
      const clear = smooth(clamp01(Math.min(u, 1 - u) * 3.8));
      sole.z += .135 * clear;
      sole.y += .031 * Math.sin(Math.PI * u) ** 2;

      // The opposite hand reaches first. Keep its mate fixed until the
      // fingers have wrapped, with a little wrist clearance in transit.
      const lead = Math.min(8, phase + .32);
      const start = Math.max(1 - i, 1 - i + 2 * Math.floor((lead - (1 - i)) / 2));
      const v = clamp01(lead - start);
      const a = grip(contact.grip, side, Math.max(0, start - 1));
      const b = grip(next, side, Math.min(8, start + 1));
      contact.grip.lerp(next, smooth(v));
      contact.turn = mix(turnAt(side, Math.max(0, start - 1)), turnAt(side, Math.min(8, start + 1)), smooth(v));
      const reach = Math.sin(Math.PI * v) ** 2;
      contact.release = .65 * reach;
      contact.grip.z += .095 * reach;
      contact.rail = mix(a, b, smooth(v));
    }
    return (contacts[0].sole.y + contacts[1].sole.y) * .5;
  }
  return {
    pose, place,
    /** Portrait frames need the first holds closer in. */
    fit(portrait: boolean) { narrow = portrait; },
    brace(hatch: ReturnType<typeof boardingHatch>) {
      hatch.wheel.getWorldPosition(rim);
      rim.y -= .115;
      wheelTurn = hatch.hinge.rotation.y - Math.PI;
      // 3 cm in from the edge of the inner face, and clear of it by the thickness of the cuff.
      edge.set(-.02, 0, -.24).applyAxisAngle(hatch.hinge.up, hatch.hinge.rotation.y).add(hatch.hinge.getWorldPosition(next));
      leafTurn = hatch.hinge.rotation.y - Math.PI / 2;
    },
  };
}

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

/**
 * The prairie outside the aft hatch. `open` is called behind the threshold veil (hud.ts) once the
 * cabin has walked you through the hatch; `aboard` is called behind it again on the way back in,
 * for the cabin to stand you in the airlock.
 */
export function crawlerExterior(renderer: WebGLRenderer, field: ReturnType<typeof texasPrairie>, request: () => void, aboard: () => Promise<void>, cabin: Group) {
  const prairie=field.root;
  const interior=prairie.parent!, deckOffset=prairie.position.clone();
  const coarse = matchMedia("(pointer: coarse)").matches;
  const dialog = document.createElement("dialog");
  dialog.className = "crawler-exterior";
  dialog.setAttribute("aria-label", "Kharkovchanka on the frozen North Texas prairie");
  dialog.innerHTML = `<div class="crawler-orbit" tabindex="0"></div>
    <div class="crawler-info" id="crawler-credit"></div>
    <div class="hud-rail">
      <p class="hud-readout"><i class="hud-led"></i><b>Outside</b><span></span></p>
      <div class="hud-console"><p class="hud-tip" role="status"></p><div class="hud-controls">
        <button type="button" class="hud-btn" hidden>Retry</button>
        <div class="hud-seg" role="group" aria-label="Outside"><button type="button">Walk</button><button type="button">Orbit<span class="hud-wide"> view</span></button></div>
        <button type="button" class="hud-btn hud-go">Step<span class="hud-wide"> back</span> inside</button>
      </div></div>
    </div>`;
  document.body.append(dialog);
  // Borrow already-resident cabin geometry for the view back through the port opening.
  // These meshes share GPU resources with the cabin and leave before exterior disposal.
  const lobby = new Group();
  lobby.position.y = dimensions.deck;
  for (const name of ["deck__alloy","deck__paint","roof__paint","stern__paint","partitions__paint","partitions__alloy",
      "wet-door__paint","wet-door__alloy","side-starboard__paint","bay-service","lod-boots","lod-crate","lod-diesel","lod-ruck"]) {
    const original = cabin.getObjectByName(name);
    if (!(original instanceof Mesh)) continue;
    original.updateWorldMatrix(true,false);
    const copy = new Mesh(original.geometry, original.material);
    copy.matrix.copy(cabin.matrixWorld).invert().multiply(original.matrixWorld);
    copy.matrixAutoUpdate = false;
    lobby.add(copy);
  }
  lobby.add(hatchAir(field.air, true).mesh);
  const surface = dialog.querySelector<HTMLElement>(".crawler-orbit")!;
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const where = dialog.querySelector<HTMLElement>(".hud-readout span")!;
  const [retry, onFootButton, orbitButton, back] = dialog.querySelectorAll<HTMLButtonElement>(".hud-console button");
  // On foot you see with your own eyes; the orbit is a long lens on the whole machine.
  const ORBIT_FOV = 38;
  function lens() {
    // Keep both gripping hands in the narrow portrait frame.
    ladder.fit(camera.aspect < 1);
    const fov = walking ? walkingFov(camera.aspect) + (camera.aspect < 1 ? 18 * ladder.pose.hold : 0) : ORBIT_FOV;
    if (camera.fov === fov) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  const a = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  infoPopover(dialog.querySelector<HTMLElement>(".crawler-info")!, "Credits", `
    <p>${a("https://sketchfab.com/3d-models/kharkovchanka-dc183abfd28048f5839d1edb43f660e3", "“Kharkovchanka”")} by Snupp · ${a("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}</p>
    <p class="hud-pop-note">The 1958 hull it began as: ${a("/period.html", "expedition cutaway")}</p>`);
  // Move the desk's existing mute control into the modal top layer while outdoors.
  const soundButton = document.querySelector<HTMLButtonElement>("#desk .sound-toggle");
  const soundParent = soundButton?.parentElement;
  const camera = new PerspectiveCamera(38, 1, .08, 14000);
  const hover = propHover(dialog,camera);
  const limbs = povClimb(), ladder = boardingSteps();
  let boarding: Group | undefined;
  function clearDoorHover() {
    hover.hideChip();
    if (hover.highlight(null,0)) request();
    surface.style.cursor = "";
  }
  let controls: OrbitControls | undefined, world: Scene | undefined;
  let weatherReady: Promise<void> | undefined;
  let readyToDraw = false;
  let snowMaterial: MeshStandardMaterial | undefined;
  let oldAspect = 0;
  let session = 0;

  let walking = false, climbing = false, yaw = 0, pitch = 0, lift = 0;
  type Passage = {
    down: boolean; start: number; steps: number; route: Vector3[]; distance: number;
    approachSteps: number; fromYaw: number; fromPitch: number; done?: () => void;
  };
  let passage: Passage | undefined;
  const feet = new Vector3(), orbitEye = new Vector3();
  const canStand = (x:number,z:number) => Math.hypot(x,z) <= 21 &&
    (Math.abs(x) >= dimensions.length/2+.32 || Math.abs(z) >= dimensions.innerHalfWidth+.52);
  const walk = cabinWalk(()=>dialog.open && readyToDraw && walking && !passage, request, canStand, dialog, "snow-step");
  dialog.append(walk.pad);
  let pointer:number|undefined, lastX=0, lastY=0, lastMoveAt=0;
  function noteMove() { lastMoveAt = performance.now(); }
  function face(){
    camera.position.copy(feet); camera.position.y=snowHeight(feet.x,feet.z)+STANDING_EYE+lift;
    camera.rotation.set(pitch,yaw,0,'YXZ');
  }
  /** The line of help beside the readout: what the controls are, in the mode you're in. */
  function tell(text?: string) {
    status.textContent = text ?? (!readyToDraw ? "the hatch is cycling…"
      : walking ? (coarse ? "pad to walk · drag to look" : "WASD or arrows to walk · drag to look")
      : (coarse ? "drag to orbit · pinch to zoom" : "drag to orbit · scroll to zoom"));
  }
  function mode(onFoot:boolean){
    if(!controls)return;
    walking=onFoot;controls.enabled=!walking;walk.clear();walk.pad.hidden=!walking;
    lens();
    if(walking){orbitEye.copy(camera.position);face();}
    else{camera.position.copy(orbitEye);controls.update();}
    onFootButton.setAttribute('aria-pressed',String(walking));
    orbitButton.setAttribute('aria-pressed',String(!walking));
    surface.setAttribute('aria-label',walking?'Walk on the prairie. Drag to look around.':'Orbit the crawler. Drag or use the arrow keys to rotate, plus or minus to zoom.');
    tell();
    surface.focus({preventScroll:true});request();
  }
  onFootButton.onclick=()=>{ if(!walking && !passage) mode(true); };
  orbitButton.onclick=()=>{ if(walking && !passage) mode(false); };

  // The hatch and its ladder, from outside: click them to climb back in.
  const door = new Box3(new Vector3(2.7,0,1.9), new Vector3(4.1,4.05,2.7));
  const apertureFrustum = new Frustum(), viewProjection = new Matrix4();
  const ray = new Raycaster(), aim = new Vector2(), hitAt = new Vector3();
  function overDoor(e: PointerEvent) {
    if (!readyToDraw || passage) return false;
    // The boarding hatch is on the port flank (+Z); reject views from the solid starboard side.
    if (camera.position.z < door.min.z - 0.1) return false;
    aim.set(e.clientX/surface.clientWidth*2-1, -(e.clientY/surface.clientHeight)*2+1);
    ray.setFromCamera(aim, camera);
    if (!ray.ray.intersectBox(door, hitAt)) return false;
    const dist = hitAt.distanceTo(camera.position);
    if (dist >= 30) return false;
    if (world) {
      const hits = ray.intersectObjects(world.children.filter(o => o.visible), true);
      if (hits.some((h) => h.object instanceof Mesh && h.object.visible && h.distance < dist - 0.15)) return false;
    }
    return true;
  }
  let pressed: { id: number; x: number; y: number } | null = null;
  surface.addEventListener('pointerdown',e=>{
    pressed={id:e.pointerId,x:e.clientX,y:e.clientY};
    clearDoorHover();
    if(!walking || passage || pointer!==undefined)return;
    pointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;
    try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic or uncapturable pointer */ }
  });
  surface.addEventListener('pointermove',e=>{
    if(pressed?.id===e.pointerId || e.pointerType==='touch' || pointer!==undefined) {
      if(!walking || passage || e.pointerId!==pointer)return;
      yaw-=(e.clientX-lastX)*.004;
      pitch=Math.max(-LOOK_DOWN,Math.min(1.25,pitch-(e.clientY-lastY)*.004));
      lastX=e.clientX;lastY=e.clientY;noteMove();face();request();
      return;
    }
    if (boarding && overDoor(e)) {
      surface.style.cursor = "pointer";
      hover.showChip({kind:"exterior",label:"Aft boarding hatch",nav:true},
        "Aft boarding hatch","step back inside",e,boarding);
      if (hover.highlight(boarding,1)) request();
    } else clearDoorHover();
  });
  surface.addEventListener('pointerup',e=>{
    if(pointer===e.pointerId) pointer=undefined;
    const click = pressed?.id===e.pointerId && Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y) < (e.pointerType==='touch'?10:6);
    pressed=null;
    if(click && overDoor(e)) void stepInside();
  });
  surface.addEventListener('pointercancel',e=>{if(pointer===e.pointerId) pointer=undefined; pressed=null;});
  surface.addEventListener('pointerleave',clearDoorHover);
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
    lens();
    if(!walking)controls.update();
  }

  async function load() {
    const id = ++session;
    const scene = world;
    if (!scene) return;
    tell();
    retry.hidden = true;
    try {
      const job = prepared ?? loadBoardingModels();
      prepared = undefined;
      const [crawler, modeledKit, aftHatch] = await job;
      const obsolete = !dialog.open || id !== session;
      if (obsolete || crawler.status === 'rejected' || aftHatch.status === 'rejected') {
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
        const rig = boardingHatch(aftHatch.value.scene);
        rig.unlock(1); rig.swing(1);
        ladder.brace(rig);
        boarding = aftHatch.value.scene;
        scene.add(boarding);
        door.setFromObject(aftHatch.value.scene).expandByScalar(.14);
        door.min.y = 0; // and the snow at the ladder's foot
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
      scene.add(lobby,hover.warm);
      await Promise.all([renderer.compileAsync(scene, camera), limbs.prepare(renderer, scene, camera)]);
      if (!dialog.open || id !== session) return;
      readyToDraw = true;
      onFootButton.disabled = orbitButton.disabled = false;
      tell();
      // Start the clock on the first exterior draw, after shader compilation.
      if (walking && !reduced()) passage = startPassage(true);
      request();
      void veil.lower(SILL_BLEND_MS);
    } catch {
      if (!dialog.open || id !== session) return;
      tell("the prairie could not load");
      retry.hidden = false;
      void veil.lower(300);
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

  let leaving = false;
  /** Back up the ladder and through the hatch: hold the final view until the airlock takes over. */
  async function stepInside() {
    if (!dialog.open || leaving) return;
    leaving = true;
    session++;
    walk.clear(); pointer=undefined; clearDoorHover();
    for (const control of [retry, onFootButton, orbitButton, back]) control.disabled = true;
    if (passage?.down && !reduced()) {
      const descent = passage;
      await new Promise<void>(resolve => { descent.done = resolve; });
    }
    if (readyToDraw && !reduced()) {
      if (!walking) mode(true);
      await new Promise<void>(resolve => {
        passage = startPassage(false,resolve);
        request();
      });
      veil.hold(renderer.domElement);
    }
    passage = undefined; walking=false; lift=0; walk.pad.hidden=true;
    dialog.close();
    veil.mount(document.body);
    if (soundButton) soundParent?.append(soundButton);
    controls?.dispose();
    controls = undefined;
    if (world) {
      prairie.userData.snowPrint(null);
      field.setOutside(false);
      interior.add(prairie); prairie.position.copy(deckOffset);
      lobby.removeFromParent();
      hover.warm.removeFromParent();
      boarding = undefined;
      limbs.hide();
      release(world, null);
      world.environment?.dispose();
    }
    world = undefined;
    snowMaterial?.map?.dispose(); snowMaterial?.normalMap?.dispose();
    snowMaterial?.dispose(); snowMaterial = undefined;
    weatherReady = undefined;
    readyToDraw = false;
    for (const control of [retry, onFootButton, orbitButton, back]) control.disabled = false;
    await aboard();
    leaving = false;
  }
  back.onclick = () => void stepInside();
  retry.onclick = () => void load();
  dialog.addEventListener("cancel", e => { e.preventDefault(); void stepInside(); });
  dialog.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); void stepInside(); return; }
    if (!controls || walking || e.target !== surface) return;
    const delta = camera.position.clone().sub(controls.target);
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") delta.applyAxisAngle(camera.up, e.key === "ArrowLeft" ? -.15 : .15);
    else if (["+", "=", "-", "ArrowUp", "ArrowDown"].includes(e.key)) {
      delta.multiplyScalar(["+", "=", "ArrowUp"].includes(e.key) ? .88 : 1/.88);
      delta.clampLength(controls.minDistance, controls.maxDistance);
    } else return;
    e.preventDefault(); camera.position.copy(controls.target).add(delta); controls.update();
  });

  // Walk around the track envelope when returning from the far flank.
  function approachRoute() {
    const route = [feet.clone()];
    const railX = dimensions.length / 2 + 0.34;
    const railZ = dimensions.innerHalfWidth + 0.54;
    const side = feet.x < 0 ? -railX : railX;
    if (feet.z < -railZ + 0.03 && Math.abs(feet.x) < railX) route.push(new Vector3(side, 0, -railZ));
    if (feet.z < railZ) route.push(new Vector3(Math.abs(feet.x) >= railX ? feet.x : side, 0, railZ));
    route.push(new Vector3(BASE.x, 0, BASE.z));
    return route;
  }
  function startPassage(down: boolean, done?: () => void): Passage {
    const route = down ? [] : approachRoute();
    const distance = route.reduce((d, p, i) => d + (i ? p.distanceTo(route[i - 1]) : 0), 0);
    ladder.pose.hold = 0;
    climbing = false;
    return { down, done, route, distance, start: 0, steps: 0, approachSteps: 0, fromYaw: yaw, fromPitch: pitch };
  }

  const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

  function tread(now: number) {
    const move = passage;
    if (!move) return false;
    // Hold the matched line of sight until the last cabin pixels are gone.
    move.start ||= now + (move.down ? SILL_BLEND_MS : 0);
    const elapsed = reduced() ? Infinity : Math.max(0, now - move.start);
    const walkMs = move.distance * 590;
    if (!move.down && elapsed < walkMs) {
      const covered = smooth(elapsed / walkMs) * move.distance;
      let d = covered;
      let heading = move.fromYaw;
      for (let i = 1; i < move.route.length; i++) {
        const a = move.route[i - 1],
          b = move.route[i],
          span = a.distanceTo(b);
        if (d > span && i < move.route.length - 1) {
          d -= span;
          continue;
        }
        feet.lerpVectors(a, b, clamp01(d / Math.max(0.001, span)));
        heading = Math.atan2(a.x - b.x, a.z - b.z);
        break;
      }
      const facing = turn(move.fromYaw, heading, smooth(clamp01(covered / 0.7)));
      yaw = turn(facing, 0, smooth(clamp01(1 - (move.distance - covered) / 0.8)));
      const stride = Math.floor(covered / 0.68);
      if (stride > move.approachSteps) {
        move.approachSteps = stride;
        audio.play("snow-step", { pan: stride % 2 ? -0.12 : 0.12, volume: 0.55 });
      }
      pitch = mix(move.fromPitch, 0.05, smooth(elapsed / walkMs));
      lift = 0;
      return true;
    }

    // Sample the same fixed world contacts backwards coming aboard.
    const headMs = 1350, climbMs = STEPS * STRIDE_MS, tailMs = 780;
    const total = headMs + climbMs + tailMs;
    const t = clamp01((elapsed - (move.down ? 0 : walkMs)) / total);
    const clock = (move.down ? t : 1 - t) * total;
    const phase = Math.max(0, Math.min(STEPS, (clock - headMs) / STRIDE_MS));
    const head = smooth(clamp01(clock / headMs));
    const tail = smooth(clamp01((clock - headMs - climbMs) / tailMs));
    const hold = smooth(clamp01((head - .45) / .55)) * (1 - smooth(clamp01(tail * 1.8)));
    const level = ladder.place(phase, hold);
    climbing = true;
    const sway = .024 * Math.sin(phase * Math.PI);
    // Boots in the lower third, and the hips below the frame. The tall portrait lens looks down less to see as far.
    // It rises a little on the way down, to keep the last holds in view.
    const pitchDown = (camera.aspect < 1 ? -1.04 : -1.27) + .08 * phase / STEPS;
    let height: number;
    if (clock < headMs) {
      feet.set(mix(SILL.x, BASE.x, head), 0, mix(SILL.z, 2.706, head));
      yaw = mix(move.down ? Math.PI : 0, 0, smooth(clamp01(head / .86)));
      pitch = mix(move.down ? SILL.pitchOut : SILL.pitchIn, pitchDown, head);
      height = mix(dimensions.deck, level, head);
    } else if (clock < headMs + climbMs) {
      const progress = phase / STEPS;
      const squat = .103 * smooth(clamp01(phase - 1)) * smooth(clamp01(STEPS - phase));
      height = level - squat;
      feet.set(BASE.x + sway, 0, mix(2.706, 2.94, progress) + .14 * smooth(clamp01(phase - 8)));
      yaw = sway * .55;
      pitch = pitchDown;
    } else {
      // The gaze lifts off the planted boots before the first step away.
      const away = move.down ? smooth(clamp01((clock - headMs - climbMs) / tailMs * 1.5 - .5)) : 0;
      feet.set(mix(BASE.x, LANDING.x, away), 0, mix(BASE.z, LANDING.z, away));
      height = mix(level, snowHeight(feet.x, feet.z), tail) - .035 * Math.sin(tail * Math.PI);
      yaw = move.down ? LANDING.yaw * tail : 0;
      pitch = mix(pitchDown, move.down ? LANDING.pitch : .05, tail);
    }
    lift = height - snowHeight(feet.x, feet.z);
    const due = Math.floor(move.down ? phase : STEPS - phase);
    if (due > move.steps) {
      move.steps = due;
      audio.play(move.down && due >= 8 ? "snow-step" : "deck-step", { pan: due % 2 ? -0.14 : 0.14, volume: 0.65 });
    }
    if (t === 1) {
      passage = undefined;
      ladder.pose.hold = 0;
      if (move.down) lift = 0;
      tell();
      move.done?.();
    }
    return true;
  }

  return {
    get active() { return dialog.open; },
    get moving() { return Boolean(passage || pointer !== undefined || performance.now() - lastMoveAt < 180); },
    /** Opens onto the prairie, on foot: the default out here. Orbit is a button away. */
    open(night: boolean) {
      if (dialog.open) return;
      leaving = false; passage = undefined; lift = 0;
      where.textContent = night ? "North Texas night" : "North Texas dusk";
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
      veil.mount(dialog); // the veil the cabin raised stays over the view until the prairie is drawn
      setFieldOutside(true);
      surface.focus({preventScroll:true});
      controls = new OrbitControls(camera,surface);
      controls.enablePan = false;
      controls.minDistance = 6; controls.maxDistance = 46;
      controls.maxPolarAngle = Math.PI*.487;
      controls.target.set(0,2.15,0);
      camera.position.copy(viewpoint).multiplyScalar(12.3).add(controls.target);
      oldAspect = 0; fit();
      // Clear of the boarding ladder, looking forward along the port flank.
      feet.set(LANDING.x,0,LANDING.z);yaw=LANDING.yaw;pitch=LANDING.pitch;
      orbitEye.copy(camera.position);onFootButton.disabled=orbitButton.disabled=true;mode(true);
      controls.addEventListener("change", () => { noteMove(); request(); });
      void load();
      request();
    },
    draw(now:number) {
      if (!world || !readyToDraw) return false;
      const treading=tread(now);
      const moving=walk.step(now,feet,0,yaw,delta=>{yaw+=delta;}) || treading;
      if (moving) noteMove();
      if(walking)face();
      fit();
      lens();
      // Boots and arms belong to the climb alone. On the snow you are only a pair of eyes.
      if (passage && climbing) limbs.pose(world, camera.position, yaw, ladder.pose);
      else limbs.hide();
      field.air.update(0,now);
      camera.updateMatrixWorld();
      apertureFrustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      lobby.visible = camera.position.z > 1.89 && apertureFrustum.intersectsBox(door);
      renderer.render(world,camera);
      hover.placeChip();
      return moving;
    },
  };
}
