import { loadFieldMap } from './cabin-compression';
import * as T from 'three';
import { FIELD_PBR, type FieldFinish } from './field-pbr';
import { trackedDeck } from './period-winter';

const hullPaint = new Set(['side-port', 'side-starboard', 'stern', 'nose', 'roof', 'partitions',
  'wet-door', 'wash-door', 'sealed-door', 'galley-infill']);

function finishFor(room: string, surface: string): FieldFinish | undefined {
  if (room.startsWith('before-')) return;
  if (room === 'deck') return 'rubber';
  if (surface === 'timber') return 'timber';
  if (surface === 'textile') return 'canvas';
  if (surface === 'field-coat' || surface === 'paint' && hullPaint.has(room)) return 'enamel';
  if (surface === 'alloy') return 'steel';
}

// Concentrate chipped paint at cold glazing beads, kicked panels and bolted seams.
// The room batches have different quantization transforms, so measure in hull metres.
function weatherLiner(mat: T.MeshStandardMaterial, origin:T.Vector3) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.fieldOrigin={value:origin};
    shader.vertexShader = 'uniform vec3 fieldOrigin; varying vec3 vHullPoint;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\nvHullPoint = (modelMatrix * vec4(transformed, 1.0)).xyz-fieldOrigin;');
    shader.fragmentShader = 'varying vec3 vHullPoint;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        float x = vHullPoint.x;
        float h = vHullPoint.y;
        float px = min(min(abs(x+1.985),abs(x+.14)),min(abs(x-1.585),abs(x-3.395)));
        float rim = (1.-smoothstep(.025,.16,abs(length(vec2(px,h-1.47))-.257)))
                    * smoothstep(1.75,1.90,abs(vHullPoint.z));
        float seam = min(min(abs(x+1.52),abs(x-.30)),min(abs(x-2.38),abs(x-4.05)));
        float contact = max(rim,max(.65*(1.-smoothstep(.012,.12,seam)),
                                    .58*(1.-smoothstep(.10,.48,h))));
        float wear = .14 + .82*contact;
        vec3 coat = texture2D(map, vMapUv).rgb;
        diffuseColor.rgb *= mix(vec3(.66),coat,wear);
      `)
      .replace('#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor *= wear;')
      .replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(.61,roughnessFactor,wear);');
  };
}

// Each quadrant is cropped to the painted area of the generated transparent atlas.
// Width and height below are the dimensions of the actual mark in deck metres.
function placeMarks(atlas: T.Texture, root: T.Group) {
  const uvBoxes = {
    foil: [20, 153, 604, 482], stencil: [645, 157, 1253, 500],
    smear: [15, 633, 614, 1199], oil: [641, 660, 1246, 1188]
  };
  function mark(crop: keyof typeof uvBoxes, name: string, position: [number, number, number],
                size: [number, number], rotation: [number, number, number], opacity = 1) {
    const geometry = new T.PlaneGeometry(...size);
    const uv = geometry.getAttribute('uv');
    const [l, t, r, b] = uvBoxes[crop];
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (l + uv.getX(i) * (r - l)) / 1254, 1 - (b + uv.getY(i) * (t - b)) / 1254);
    }
    const oil = crop === 'smear' || crop === 'oil';
    const material = new T.MeshStandardMaterial({
      map: atlas, transparent: true, opacity, depthWrite: false,
      color: oil ? 0x70513a : 0xe5e0d4, roughness: oil ? 0.48 : 0.79,
      metalness: crop === 'foil' ? 0.37 : 0, polygonOffset: true, polygonOffsetFactor: -1
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  // Backed by the plated hull seams, the upper case end and the timber itself.
  mark('foil', 'repair-port__foil-mark', [.76, 1.808, 1.882], [.255, .18], [0, Math.PI, -.034]);
  mark('foil', 'repair-starboard__foil-mark', [2.48, 1.70, -1.882], [.214, .169], [0, 0, .074]);
  mark('stencil', 'repair-mark__cot-stencil', [-2.103, 1.471, .475], [.307, .127], [0, -Math.PI / 2, -.018], .89);
  mark('smear', 'repair-mark__vise-wipe', [-.166, .8846, .493], [.19, .294], [-Math.PI / 2, 0, .19], .65);
  mark('oil', 'repair-mark__spool-ring', [-.113, .8847, 1.038], [.168, .171], [-Math.PI / 2, 0, -.38], .67);
}

// The operator sees the sealed starboard door before a room is streamed.
// Share its three PBR maps with the later room batches on this page.
const enamelJobs = new Map<string, Promise<T.Texture[]>>();
function enamelMaps(directory:string, anisotropy:number){
  const key=directory+anisotropy;
  const existing=enamelJobs.get(key);
  if(existing)return existing;
  const loader=new T.TextureLoader(), spec=FIELD_PBR.enamel;
  const job=Promise.all(['color','normal','response'].map(async (suffix,index)=>{
    const tile=await loadFieldMap(loader, directory+spec.prefix+'-'+suffix+'.webp');
    tile.colorSpace=index===0?T.SRGBColorSpace:T.NoColorSpace;
    tile.flipY=false;tile.wrapS=tile.wrapT=T.RepeatWrapping;
    tile.repeat.setScalar(10/spec.repeatMeters);tile.offset.setScalar(-5/spec.repeatMeters);
    tile.anisotropy=anisotropy;return tile;
  })).catch(error=>{enamelJobs.delete(key);throw error;});
  enamelJobs.set(key,job);return job;
}

function surfaceDirectory(){
  return matchMedia('(max-width: 650px), (pointer: coarse)').matches ? '/textures/half/' : '/textures/';
}

export async function finishRadioLiner(liner:T.Group,origin:T.Vector3){
  const [map,normal,response]=await enamelMaps(surfaceDirectory(),4);
  liner.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const [room,surface]=o.name.split('__');
    if(!hullPaint.has(room)||surface!=='paint')return;
    const mat=o.material as T.MeshStandardMaterial;
    mat.map=map;mat.bumpMap=null;mat.normalMap=normal;
    const strength=FIELD_PBR.enamel.normalStrength*.56;
    mat.normalScale.set(strength,o.geometry.hasAttribute('tangent')?strength:-strength);
    mat.roughness=mat.metalness=1;mat.roughnessMap=mat.metalnessMap=response;
    weatherLiner(mat,origin);mat.userData.finishedLiner=true;mat.needsUpdate=true;
  });
}

export async function weatherCabin(roots: T.Group[], overlay: T.Group, anisotropy: number, origin=new T.Vector3(0,2.04,0), warm?: (group: T.Group) => Promise<void>, snow?: Promise<T.Texture | undefined>) {
  const directory = surfaceDirectory();
  const loader = new T.TextureLoader();
  const materials = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>();
  const assignments: { mesh: T.Mesh; base: T.MeshStandardMaterial; worn: T.MeshStandardMaterial }[] = [];
  const families = new Map<FieldFinish, Promise<T.Texture[]>>();
  const loaded: T.Texture[] = [];
  async function map(file: string, color: boolean) {
    const texture = await loadFieldMap(loader, directory + file + '.webp');
    loaded.push(texture);
    texture.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
    texture.anisotropy = anisotropy;
    return texture;
  }
  function maps(finish: FieldFinish) {
    if(finish==='enamel')return enamelMaps(directory,anisotropy);
    let job = families.get(finish);
    if (!job) {
      const spec = FIELD_PBR[finish];
      job = Promise.allSettled(['color', 'normal', 'response'].map(async (suffix) => {
        const tile = await map(spec.prefix + '-' + suffix, suffix === 'color');
        tile.flipY = false;
        tile.wrapS = tile.wrapT = T.RepeatWrapping;
        // The exported GLB encodes ten metres in one UV interval; V is inverted by glTF.
        tile.repeat.setScalar(10 / spec.repeatMeters);
        tile.offset.setScalar(-5 / spec.repeatMeters);
        return tile;
      })).then(results => results.map(result => {
        if (result.status === 'rejected') throw result.reason;
        return result.value;
      }));
      families.set(finish, job);
    }
    return job;
  }
  const finishSamples=new Map<string,T.MeshStandardMaterial>();
  function collect(roots:T.Group[],jobs:Promise<void>[]) {
    for (const root of roots) root.traverse(object => {
      if (!(object instanceof T.Mesh)) return;
      const [room, surface] = object.name.split('__');
      const finish = finishFor(room, surface ?? '');
      if (!finish) return;
      const base = object.material as T.MeshStandardMaterial;
      if(base.userData.finishedLiner)return;
      let worn = materials.get(base);
      if (!worn) {
        const mat = base.clone();
        const spec = FIELD_PBR[finish];
        jobs.push(maps(finish).then(([color, normal, response]) => {
          mat.map = color;
          mat.bumpMap = null;
          mat.normalMap = normal;
          // Match GLTFLoader's derivative tangent convention on meshes without TANGENT.
          mat.normalScale.set(spec.normalStrength, object.geometry.hasAttribute('tangent') ? spec.normalStrength : -spec.normalStrength);
          mat.roughness = 1;
          mat.roughnessMap = response;
          mat.metalness = spec.metalness;
          mat.metalnessMap = spec.metalnessMap ? response : null;
          if (finish === 'enamel' && hullPaint.has(room)) {
            weatherLiner(mat,origin);
            mat.normalScale.multiplyScalar(.56);
          }
          // Alloy batches contain oxidized steel as well as bright contact surfaces.
          if (finish === 'steel') mat.metalness = .72;
          if (finish === 'timber') mat.color.multiplyScalar(.78);
        }));
        materials.set(base, mat);
        worn = mat;
      }
      if (['alloy','textile','timber'].includes(surface) && (room==='repair-bench' || !finishSamples.has(surface))) finishSamples.set(surface,worn);
      assignments.push({ mesh: object, base, worn });
    });
  }
  const jobs:Promise<void>[]=[];
  collect(roots,jobs);
  const marks = new T.Group();
  marks.name = 'Field wear marks';
  jobs.push(map('field-marks', true).then(atlas => placeMarks(atlas, marks)));
  const results = await Promise.allSettled(jobs);
  if (results.some(result => result.status === 'rejected')) {
    // Keep the complete base finish available if an individual tile fails in transit.
    loaded.forEach(texture => texture.dispose());
    materials.forEach(material => material.dispose());
    marks.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
    throw new Error('Could not load the field surfaces.');
  }
  const tracked=new Map<T.Material,T.Material>();
  function surface(mesh: T.Mesh, worn: T.MeshStandardMaterial, deck?: T.Texture) {
    if (!deck || !mesh.name.startsWith('deck__')) return worn;
    if (!tracked.has(worn)) tracked.set(worn,trackedDeck(worn,deck,origin));
    return tracked.get(worn)!;
  }
  if (warm) {
    const samples = new T.Group();
    const deck = await snow;
    for (const { mesh, worn } of assignments) {
      samples.add(new T.Mesh(mesh.geometry, surface(mesh, worn, deck)));
    }
    samples.add(marks);
    await warm(samples);
  }
  overlay.add(marks);
  return {
    async extend(root:T.Group){
      const jobs:Promise<void>[]=[];
      collect([root],jobs);
      await Promise.all(jobs);
    },
    dress(root:T.Object3D){
      root.traverse(o=>{
        if(!(o instanceof T.Mesh))return;
        const sample=finishSamples.get(o.name.split('__')[1]);
        if(sample) o.material=sample;
      });
    },
    apply(enabled:boolean,deck?:T.Texture){
      marks.visible=enabled;
      for(const {mesh,base,worn} of assignments){
        mesh.material=enabled?surface(mesh,worn,deck):base;
      }
    }
  };
}
