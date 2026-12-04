import { Camera, Frustum, Group, Matrix4, Mesh, Sphere, SpotLight, Texture, Vector3 } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { gearFittings } from './period-gear';
import { stowageFittings } from './period-stowage';

import { behindPanel, type Envelope, inSight, nearFitting, setSightlineCamera } from './period-sightlines';

export const pantryShift=.175; // deck z, towards the galley entrance

// Bounds in cabin deck metres, including the handles. The files are already
// fitted in Blender, so the downloaded shapes and their fallback mounts coincide.
const fittings = [
  ['radio', -.084,.94,.74,.15], ['vise', -.145,.93,.46,.22],
  ['service-tin', -.106,.37,.413,.13], ['skillet', 1.133,.94,-1.62,.22],
  ['ration', 2.247,1.61,-1.126,.12], ['bedroll', -1.865,1.42,1.065,.28],
  ['ruck', 2.548,1.03,1.056,.35], ['crowbar', 2.477,1.06,1.299,.38],
  ['tin', 2.538,.64,1.62,.21], ['cutters', 2.487,1.127,1.448,.29],
  ['crate',2.577,.147,1.075,.35], ['trowel',.193,1.199,.804,.15],
] as const;

// The full-height forward wall of the wet vestibule is solid across the port
// side. Cull a fitting only if its entire silhouette lies behind that wall.
function behindVestibuleWall(eye:Vector3, center:Vector3, radius:number) {
  const wall=2.38;
  if ((eye.x>wall)===(center.x>wall) || eye.y<0 || eye.y>2.04)return false;
  for (const edge of [-radius,radius]) {
    // All wet-room fittings are on the aft face, even when their bounding
    // sphere extends through the wall. The other fittings are forward of it.
    const x=center.x>wall?Math.max(wall+.001,center.x+edge):Math.min(wall-.001,center.x+edge);
    const t=(wall-eye.x)/(x-eye.x);
    const z=eye.z+t*(center.z-eye.z);
    // The panel meets the port hull. Its inboard jamb is at z=+.12.
    if(z-t*radius<.125)return false;
  }
  return true;
}

// Measured cargo extents below the two opaque tabletops. A convex rectangle
// hides the entire box only when every corner projects onto its top.
const underTable: Record<string,number[]> = {
  'milk-crate':[.924,1.298,.001,.298,.367,.741],
  toolbox:[.924,1.312,.241,.373,.893,1.227],
  'stores-mess':[.897,1.337,.001,.380,.367,1.270],
};
function hiddenUnderTable(eye:Vector3, key:string) {
  const box=underTable[key];
  if(!box)return false;
  return [[.77,.735,1.465,.23,1.85],[.86,-.267,.269,.21,1.206]].some(([height,xMin,xMax,zMin,zMax])=>{
    if(eye.y<=height)return false;
    for(const x of [box[0],box[1]])for(const y of [box[2],box[3]])for(const z of [box[4],box[5]]){
      const t=(height-eye.y)/(y-eye.y);
      const px=eye.x+t*(x-eye.x),pz=eye.z+t*(z-eye.z);
      if(px<xMin||px>xMax||pz<zMin||pz>zMax)return false;
    }
    return true;
  });
}

const sixMonthFittings=[
  ...gearFittings, ...stowageFittings, ['hatchet',4.105,.813,1.714,.215],
  ['stores-airlock',3.28,1.17,1.26,1.24], ['stores-bunk',-1.88,1.58,.48,.48],
  ['stores-mess',1.116,.19,.82,.55], ['stores-wash',3.925,.18,-1.76,.17],
] as const;
const shopFittings=[
  ['robotics',-.03,.83,.70,.80], ['galley-kit',1.35,1.02,-1.12,1.49],
  ['signal-kit',2.451,1.70,1.395,.19],
  ['utility-gloves',3.86,1.49,.39,.21], ['utility-batteries',3.89,.54,-.16,.54],
  ['cot-sleeping-bag',-1.88,.69,.98,.97],
] as const;
const sourceFinish=new Set(['vise','radio','skillet','ruck','tin','diesel','boots','cardboard','toolbox',
  'hard-case','tossed-layer','bedroll','jacket','holster']);
const replaced:Record<string,string>={'utility-gloves':'core-proxy-gloves','utility-batteries':'core-proxy-batteries',
  'cot-sleeping-bag':'repair-proxy-sleeping-bag','galley-kit':'galley-folded'};

export function salvageFittings(parent:Group, loader:GLTFLoader, redraw:()=>void, dress:(root:Group)=>void,
  forward:()=>Group|undefined, onGalleyReady:()=>void, playable=false, warm?: (group:Group)=>Promise<void>) {
  const frustum = new Frustum(), matrix = new Matrix4(), sphere = new Sphere();
  const eyeLocal = new Vector3(), projected = new Vector3();
  const folder = matchMedia('(max-width: 650px), (pointer: coarse)').matches ? 'salvage/half' : 'salvage';
  const slots = [...fittings,...sixMonthFittings,...shopFittings]
    .filter(([key]) => !(playable && key === 'recorder'))
    .map(([key,x,y,z,radius])=>{
    const six=sixMonthFittings.some(([name])=>name===key);
    const proxies:Mesh[] = [];
    const shop=shopFittings.some(([name])=>name===key);
    const bounds: Envelope = [x-radius,y-radius,z-radius,x+radius,y+radius,z+radius];
    return {key,six,shop,bounds,center:new Vector3(x,y,z),z,radius,proxies,
      models:new Map<string,Group>(),pending:new Set<string>(),failed:new Set<string>()};
  });
  const origin=new Vector3();
  const benchLight = playable ? parent.parent?.getObjectByName('Bench task lamp') as SpotLight : undefined;
  const sourceMaps=new WeakMap<Group,Set<Texture>>();
  const resident=new WeakSet<Group>();
  const update=(camera:Camera, scavenged:boolean, winter:boolean, repairs:boolean, interior:boolean, realism:boolean, stream=true)=>{
    const galley=slots.find(slot=>slot.key==='galley-kit')!;
    if(!galley.proxies.length)forward()?.traverse(o=>{
      if(o instanceof Mesh && o.name.startsWith('galley-folded__'))galley.proxies.push(o);
    });
    setSightlineCamera(camera,parent.getWorldPosition(origin));
    parent.updateWorldMatrix(true,false);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    parent.worldToLocal(eyeLocal.copy(camera.position));
    const rackOffset=realism && galley.models.size?pantryShift:0;
    for (const slot of slots) {
      if(slot.key==='ration')slot.center.z=slot.z+rackOffset;
      const enabled=slot.shop?realism:slot.six?winter:scavenged;
      const rich=realism && (slot.shop || sourceFinish.has(slot.key));
      const batch=slot.key.startsWith('stores-');
      const overview=!interior && 'zoom' in camera && Number(camera.zoom)<3;
      projected.copy(slot.center).applyMatrix4(parent.matrixWorld).project(camera);
      const peripheral=Math.abs(projected.x)>.85 || Math.abs(projected.y)>1.1;
      const acrossVestibule=slot.key==='jacket' && eyeLocal.z<.71;
      const closeDetail = rich && interior && nearFitting(slot.key, eyeLocal, .9);
      const reduced=folder.endsWith('/half') || overview || interior && (acrossVestibule || !closeDetail && (peripheral || eyeLocal.distanceTo(slot.center)>1.85));
      const oneSize=slot.key==='signal-kit';
      const tier=rich ? (reduced&&!oneSize?'realism/half':'realism') : batch?'salvage':folder;
      const model=slot.models.get(tier);
      const fallback=rich?(slot.models.get('realism/half')??slot.models.get('realism')??slot.models.get(folder)):undefined;
      const active=model??fallback;
      // All parts of this long batch lie aft of the wall and outboard of the
      // jamb. Its enclosing sphere also covers empty space in the next room.
      const behindJamb=slot.key==='stores-airlock' && eyeLocal.x<2.38 && eyeLocal.z>.125;
      const blocked=interior && (playable && behindPanel(slot.bounds,eyeLocal,true) || behindJamb || behindVestibuleWall(eyeLocal,slot.center,slot.radius) || hiddenUnderTable(eyeLocal,slot.key));
      const distance=eyeLocal.distanceTo(slot.center);
      for(const cached of slot.models.values()){
        cached.visible=enabled && !blocked && cached===active;
        if(slot.key==='ration')cached.position.z=rackOffset;
      }
      for(const mesh of slot.proxies){
        // The folded fittings belong to the forward structure in every earlier trial.
        mesh.visible=(!blocked || slot.shop) && (!mesh.name.startsWith('repair-') || repairs) && !(enabled && active);
      }
      sphere.center.copy(slot.center).applyMatrix4(parent.matrixWorld);
      sphere.radius=slot.radius;
      // From the front of the workshop the range is behind its partition.
      // A glimpse of the far end of the serving rail does not need the full kitchen kit.
      const distantGalley=slot.key==='galley-kit' && eyeLocal.x<.32 && eyeLocal.z>-.46;
      const inRange = !interior || (!blocked && !distantGalley && eyeLocal.distanceTo(slot.center)<2.65);
      const wanted=enabled && inRange && frustum.intersectsSphere(sphere) && (!rich || inSight(slot.key,interior,playable));
      if(playable && active){
        active.visible=distance<=3.25 && enabled && !blocked && frustum.intersectsSphere(sphere) && (!rich || inSight(slot.key,interior,playable));
        if (slot.key === 'robotics' && benchLight) benchLight.distance = active.visible ? .56 : .001;
        if(active.visible)resident.add(active);
        else if(distance>3.25 && !blocked)for(const mesh of slot.proxies)mesh.visible=true;
      }
      if (playable) for (const cached of slot.models.values()) {
        if (cached.visible || !resident.delete(cached)) continue;
        // Only release maps owned by this glTF. The shared hull atlases stay resident.
        sourceMaps.get(cached)?.forEach(map => map.dispose());
      }
      if (!wanted || !stream) { slot.failed.clear(); continue; }
      if (slot.pending.has(tier) || model || slot.failed.has(tier))continue;
      slot.pending.add(tier);
      const file=rich && slot.key==='holster'?'cot-holster':slot.key;
      const path=slot.key==='galley-kit'?
        `/models/realism/galley${reduced?'-phone':''}.glb`:`/models/${tier}/${file}.glb`;
      const load=loader.loadAsync(path).then(gltf=>gltf.scene);
      load.then(async scene=>{
        if(playable && !batch && slot.key!=='signal-kit'){
          const maps=new Set<Texture>();
          scene.traverse(o=>{
            if(!(o instanceof Mesh))return;
            for(const m of Array.isArray(o.material)?o.material:[o.material])
              for(const value of Object.values(m))if(value instanceof Texture)maps.add(value);
          });
          sourceMaps.set(scene,maps);
        }
        if(batch||slot.key==='signal-kit')dress(scene);
        if(slot.key==='robotics' && !playable){
          const light=new SpotLight(0xffd8af,.18,.56,.98,.72);
          light.name='Bench task lamp';
          light.position.set(-.010,1.148,.568);
          light.target.position.set(.004,1.012,.567);
          scene.add(light,light.target);
        }
        scene.name=(rich?'Refit ':'Salvaged ')+slot.key;
        scene.traverse(o=>{if(o instanceof Mesh){o.castShadow=!playable;o.receiveShadow=true;}});
        if (warm) await warm(scene);
        scene.visible=false;
        parent.add(scene);slot.models.set(tier,scene);
        if(slot.key==='galley-kit')onGalleyReady();
        redraw();
      }).catch(error=>{slot.failed.add(tier);console.warn('Unable to load salvage',slot.key,error);})
        .finally(()=>{slot.pending.delete(tier);});
    }
  };
  function register(root:Group){
    root.traverse(o=>{
      if(!(o instanceof Mesh))return;
      const room=o.name.split('__')[0];
      for(const slot of slots){
        const proxy=slot.key==='jacket'?'parka':slot.key;
        if([`proxy-${proxy}`,`repair-proxy-${proxy}`,`six-proxy-${proxy}`,replaced[slot.key]].includes(room))slot.proxies.push(o);
      }
    });
  }
  register(parent);
  function park() {
    for (const slot of slots) for (const model of slot.models.values()) {
      model.visible = false;
      if (resident.delete(model)) sourceMaps.get(model)?.forEach(map => map.dispose());
    }
  }
  return Object.assign(update,{register, park});
}
