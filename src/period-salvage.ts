import { Camera, Frustum, Group, Matrix4, Mesh, Sphere, Vector3 } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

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
    if(z-t*radius<.73 || z+t*radius>1.90)return false;
  }
  return true;
}

export function salvageFittings(parent:Group, loader:GLTFLoader, redraw:()=>void) {
  const frustum = new Frustum(), matrix = new Matrix4(), sphere = new Sphere();
  const eyeLocal = new Vector3();
  const folder = matchMedia('(max-width: 650px), (pointer: coarse)').matches ? 'salvage/half' : 'salvage';
  const slots = fittings.map(([key,x,y,z,radius])=>{
    const proxies:Mesh[] = [];
    parent.traverse(o=>{
      if (o instanceof Mesh && [`proxy-${key}`,`repair-proxy-${key}`].includes(o.name.split('__')[0])) proxies.push(o);
    });
    return {key, center:new Vector3(x,y,z), radius, proxies,
      model:undefined as Group|undefined, pending:false, failed:false};
  });
  return (camera:Camera, enabled:boolean, repairs:boolean, interior:boolean)=>{
    camera.updateWorldMatrix(true,false);
    parent.updateWorldMatrix(true,false);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    parent.worldToLocal(eyeLocal.copy(camera.position));
    for (const slot of slots) {
      const blocked=interior && behindVestibuleWall(eyeLocal,slot.center,slot.radius);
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
      loader.loadAsync(`/models/${folder}/${slot.key}.glb`).then(({scene})=>{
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
