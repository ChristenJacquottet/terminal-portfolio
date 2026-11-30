import { Camera, Frustum, Group, Matrix4, Mesh, Sphere, Vector3 } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { gearFittings } from './period-gear';
import { stowageFittings } from './period-stowage';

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
export function salvageFittings(parent:Group, loader:GLTFLoader, redraw:()=>void, dress:(root:Group)=>void) {
  const frustum = new Frustum(), matrix = new Matrix4(), sphere = new Sphere();
  const eyeLocal = new Vector3();
  const folder = matchMedia('(max-width: 650px), (pointer: coarse)').matches ? 'salvage/half' : 'salvage';
  const slots = [...fittings,...sixMonthFittings].map(([key,x,y,z,radius])=>{
    const six=sixMonthFittings.some(([name])=>name===key);
    const proxy=key==='jacket'?'parka':key;
    const proxies:Mesh[] = [];
    parent.traverse(o=>{
      if (o instanceof Mesh && [`proxy-${proxy}`,`repair-proxy-${proxy}`,`six-proxy-${proxy}`].includes(o.name.split('__')[0])) proxies.push(o);
    });
    return {key, six, center:new Vector3(x,y,z), radius, proxies,
      model:undefined as Group|undefined, pending:false, failed:false};
  });
  return (camera:Camera, scavenged:boolean, winter:boolean, repairs:boolean, interior:boolean)=>{
    camera.updateWorldMatrix(true,false);
    parent.updateWorldMatrix(true,false);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    parent.worldToLocal(eyeLocal.copy(camera.position));
    for (const slot of slots) {
      const enabled=slot.six?winter:scavenged;
      // All parts of this long batch lie aft of the wall and outboard of the
      // jamb. Its enclosing sphere also covers empty space in the next room.
      const behindJamb=slot.key==='stores-airlock' && eyeLocal.x<2.38 && eyeLocal.z>.125;
      const blocked=interior && (behindJamb || behindVestibuleWall(eyeLocal,slot.center,slot.radius) || hiddenUnderTable(eyeLocal,slot.key));
      if(slot.model)slot.model.visible=enabled && !blocked;
      for(const mesh of slot.proxies)
        mesh.visible=!blocked && (!mesh.name.startsWith('repair-') || repairs) && !(enabled && slot.model);
      sphere.center.copy(slot.center).applyMatrix4(parent.matrixWorld);
      sphere.radius=slot.radius;
      const inRange = !interior || (!blocked && eyeLocal.distanceTo(slot.center)<2.65);
      const wanted=enabled && inRange && frustum.intersectsSphere(sphere);
      if (!wanted) { slot.failed=false; continue; }
      if (slot.pending || slot.model || slot.failed)continue;
      slot.pending=true;
      const batch=slot.key.startsWith('stores-');
      loader.loadAsync(`/models/${batch?'salvage':folder}/${slot.key}.glb`).then(({scene})=>{
        if(batch)dress(scene);
        scene.name='Salvaged '+slot.key;
        scene.traverse(o=>{if(o instanceof Mesh){o.castShadow=true;o.receiveShadow=true;}});
        scene.visible=false;
        parent.add(scene);slot.model=scene;
        redraw();
      }).catch(error=>{slot.failed=true;console.warn('Unable to load salvage',slot.key,error);})
        .finally(()=>{slot.pending=false;});
    }
  };
}
