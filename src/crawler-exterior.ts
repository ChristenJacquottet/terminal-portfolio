import { northTexasSky } from "./north-texas-sky";
import { compactTouch } from "./device";
import { loadPrairieReflections } from "./post";
// The visitor steps onto the ice. The cabin keeps its camera and shares its WebGL renderer.
import {
  Box3, CanvasTexture, Color, DirectionalLight, EquirectangularReflectionMapping, Float32BufferAttribute, Fog, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, RepeatWrapping, Scene, SRGBColorSpace, Texture, TextureLoader, Vector3,
  type Material, type WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { hull as dimensions } from "./hull-layout";
const viewpoint = new Vector3(.36, .225, 1).normalize();

function canvasMap(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function bindPackedSnow(scene: Scene, ground: MeshStandardMaterial) {
  const packed = scene.getObjectByName("Packed_track");
  if (!(packed instanceof Mesh) || !(packed.material instanceof MeshStandardMaterial)) return;
  packed.material.color.copy(ground.color);
  packed.material.map = ground.map;
  packed.material.normalMap = ground.normalMap;
  packed.material.normalScale.copy(ground.normalScale);
  packed.material.onBeforeCompile = ground.onBeforeCompile;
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

function snowfield(scene: Scene, night: boolean) {
  const field = new PlaneGeometry(72, 72, 32, 32);
  const pos = field.attributes.position;
  const rgba: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const distance = Math.hypot(pos.getX(i), pos.getY(i));
    const t = Math.min(1, Math.max(0, (distance-9)/25));
    rgba.push(1, 1, 1, 1 - t*t*(3-2*t));
  }
  field.setAttribute("color", new Float32BufferAttribute(rgba,4));
  const ground = new Mesh(field, new MeshStandardMaterial({
    color: night ? "#94a6bb" : "#d4e0eb", roughness: .94, vertexColors:true, transparent:true, depthWrite:false,
  }));
  ground.renderOrder = -2;
  // Shade the horizontal field and its raised pack in the same position. A flat
  // shadow decal clips through the top of a berm and leaves a hard white outline.
  ground.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      varying vec2 vFootprint;`).replace("#include <project_vertex>", `#include <project_vertex>
      vFootprint = (modelMatrix * vec4(transformed,1.0)).xz / vec2(5.5,2.55);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec2 vFootprint;`).replace("#include <opaque_fragment>", `
      float radius = length(vFootprint);
      float shade = (.71 + .19*(1.0-smoothstep(.10,.65,radius))) * (1.0-smoothstep(.68,1.05,radius));
      outgoingLight *= mix(vec3(1.0),vec3(.045,.071,.105),shade);
      #include <opaque_fragment>`);
  };
  ground.rotation.x = -Math.PI/2;
  scene.add(ground);

  // A shallow, wind-softened tread trail fades out behind the stationary crawler.
  const trail = canvasMap(768, 64, g => {
    const data = g.createImageData(768, 64);
    for (let x = 0; x < 768; x++) {
      const fade = (1 - x / 768) ** 1.35;
      const wander = 1.8 * Math.sin(x * .038) + 1.2 * Math.sin(x * .089);
      for (let y = 0; y < 64; y++) {
        const edge = Math.max(0, 1 - ((y - 32 - wander) / 29) ** 4);
        const distance = (x + 1.15 * Math.cos(y * .12) + .8 * Math.sin(x * .06)) / 11.6;
        const bars = Math.max(0, Math.cos(2 * Math.PI * distance)) ** 2;
        const worn = .6 + .23 * Math.sin(x * .16 + y * .06) + .16 * Math.sin(x * .07 - y * .13);
        const i = 4 * (y * 768 + x);
        data.data[i] = 95; data.data[i+1] = 111; data.data[i+2] = 127;
        data.data[i+3] = 255 * fade * edge * (.035 + .30 * bars * worn);
      }
    }
    g.putImageData(data, 0, 0);
  });
  const trailMat = new MeshBasicMaterial({ map: trail, transparent: true, depthWrite: false });
  for (const side of [-1,1]) {
    const rut = new Mesh(new PlaneGeometry(17, .69), trailMat);
    rut.rotation.x = -Math.PI/2;
    rut.position.set(10.65,.009,side*1.54);
    scene.add(rut);
  }
  return ground.material;
}

// The original export splits its paint, raw steel and tyres on one shared surface.
// A small repeatable deposit of dry snow leaves the blade edges readable on a snow floor.
function addTrackDust(hull: Group) {
  hull.traverse(part => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
    part.material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
        varying vec3 vTrackRoom;`).replace("#include <project_vertex>", `#include <project_vertex>
        vTrackRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vTrackRoom;`).replace("#include <map_fragment>", `#include <map_fragment>
        float skirt = 1.0 - smoothstep(0.29, 1.19, vTrackRoom.y);
        float ledge = smoothstep(.06, .72, normalize(cross(dFdx(vTrackRoom), dFdy(vTrackRoom))).y);
        float crust = .50 + .25*sin(21.*vTrackRoom.x + 9.*vTrackRoom.z) + .18*cos(33.*vTrackRoom.z);
        float dust = skirt * (.16 + .76 * ledge * crust);
        vec3 powderedSurface = vec3(.52,.57,.60);
        diffuseColor.rgb = mix(diffuseColor.rgb, powderedSurface, dust);`).replace("#include <metalness_fragment>", `#include <metalness_fragment>
        metalnessFactor *= (1.0 - dust);`);
    };
  });
}

function release(root: Scene | Group, shared: Texture | null) {
  const environment = root instanceof Scene ? root.environment : null;
  const textures = new Set<Texture>(), materials = new Set<Material>();
  root.traverse(o => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof Texture && value !== shared && value !== environment) textures.add(value);
    material.dispose();
  }
  textures.forEach(t => t.dispose());
}

export function crawlerExterior(renderer: WebGLRenderer, horizon: Texture | null, request: () => void, restoreFocus: () => void) {
  const dialog = document.createElement("dialog");
  dialog.className = "crawler-exterior";
  dialog.setAttribute("aria-label", "Kharkovchanka on the frozen North Texas prairie");
  dialog.innerHTML = `<div class="crawler-orbit" tabindex="0" aria-label="Rotate the exterior using the arrow keys, or drag. Use plus or minus to zoom."></div>
    <p class="crawler-credit"><a href="/period.html" target="_blank" rel="noopener">Expedition cutaway</a> · <a href="https://sketchfab.com/3d-models/kharkovchanka-dc183abfd28048f5839d1edb43f660e3" target="_blank" rel="noreferrer">Kharkovchanka by Snupp</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
    <div class="crawler-bar"><span role="status"></span><button type="button" hidden>Retry</button><button type="button">Back inside</button></div>`;
  document.body.append(dialog);
  const surface = dialog.querySelector<HTMLElement>(".crawler-orbit")!;
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const [retry, back] = dialog.querySelectorAll("button");
  const camera = new PerspectiveCamera(38, 1, .1, 240);
  let controls: OrbitControls | undefined, world: Scene | undefined;
  let weatherReady: Promise<void> | undefined;
  let readyToDraw = false;
  let snowMaterial: MeshStandardMaterial | undefined;
  let oldAspect = 0;
  let session = 0;

  function fit() {
    if (!controls) return;
    const aspect = renderer.domElement.clientWidth / Math.max(1,renderer.domElement.clientHeight);
    if (aspect === oldAspect) return;
    // Preserve orbit and zoom across rotations, adjusting for the narrower viewing dimension.
    const distanceScale = (a: number) => 1/Math.min(1,a/1.29);
    const offset = camera.position.clone().sub(controls.target);
    offset.multiplyScalar(oldAspect ? distanceScale(aspect)/distanceScale(oldAspect) : distanceScale(aspect));
    camera.position.copy(controls.target).add(offset);
    camera.aspect = oldAspect = aspect;
    camera.updateProjectionMatrix();
    controls.update();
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
      addTrackDust(hull);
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
      await renderer.compileAsync(scene, camera);
      if (!dialog.open || id !== session) return;
      readyToDraw = true;
      status.textContent = "Drag to orbit · scroll or pinch to zoom";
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
    dialog.close();
    controls?.dispose();
    controls = undefined;
    if (world) {
      release(world, horizon);
      world.environment?.dispose();
    }
    world = undefined;
    snowMaterial = undefined;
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
    if (!controls || e.target !== surface) return;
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
    open(night: boolean) {
      if (dialog.open) return;
      world = new Scene();
      const air = new Color(night ? "#434f68" : "#a5b1c0");
      world.background = air;
      const sky = northTexasSky(horizon);
      sky.blend(night ? 1 : 0);
      world.add(sky.mesh);
      world.fog = new Fog(air, 14, 83);
      world.add(new HemisphereLight(night ? "#adc3e2" : "#e6efff", "#a5b2c3", night ? 1.02 : 1.47));
      const sun = new DirectionalLight(night ? "#c2d5ff" : "#ffe0c4", night ? .95 : 2.15);
      sun.position.set(-5,6,3); world.add(sun);
      snowMaterial = snowfield(world, night);
      weatherReady = loadWeather(world, snowMaterial, night);
      dialog.showModal();
      surface.focus({preventScroll:true});
      controls = new OrbitControls(camera,surface);
      controls.enablePan = false;
      controls.minDistance = 6; controls.maxDistance = 46;
      controls.maxPolarAngle = Math.PI*.487;
      controls.target.set(0,2.15,0);
      camera.position.copy(viewpoint).multiplyScalar(12.3).add(controls.target);
      oldAspect = 0; fit();
      controls.addEventListener("change", request);
      void load();
      request();
    },
    draw() {
      if (!world || !readyToDraw) return;
      fit();
      renderer.render(world,camera);
    },
  };
}
