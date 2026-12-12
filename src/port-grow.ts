import { TextureLoader, Group, InstancedMesh, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, SRGBColorSpace } from 'three';
import { plantTrays } from './grow-trays';

const tubeGlow=1.1, poolPower=.21;
/** The rack's lamps as one circuit: the tube glass, the two light pools and the crops under them. */
export type GrowLights={
  tubes:Mesh[]; pools:PointLight[]; crops:InstancedMesh[];
  /** 0 is dark and 1 is the working level. */
  level:number; set(level:number):void;
};
export const growLights=(frame:Group)=>frame.userData.growLights as GrowLights|undefined;

/** Fit the three-tray salvage rack to the footprint of the period cot standards. */
export function portGrow(rack:Group, redraw:()=>void){
  const frame=new Group();
  frame.name='Port grow rack';
  plantTrays(rack,frame);
  frame.add(rack);
  const tubes:Mesh[]=[], pools:PointLight[]=[];
  rack.traverse(part=>{
    if(part instanceof Mesh && part.material.name==='Tube glass'){
      part.material.emissive.setHex(0xffcf85);
      part.material.emissiveIntensity=tubeGlow;
      tubes.push(part);
    }
  });
  for(const y of [1.08,1.73]){
    const pool=new PointLight(0xffd395,poolPower,.87,2);
    pool.position.set(1.06,y,3.055);
    frame.add(pool);
    pools.push(pool);
  }
  const lights:GrowLights={
    tubes, pools, crops:frame.children.filter((o):o is InstancedMesh=>o instanceof InstancedMesh), level:1,
    set(level){
      lights.level=level;
      for(const tube of tubes)(tube.material as MeshStandardMaterial).emissiveIntensity=tubeGlow*level;
      for(const pool of pools)pool.intensity=poolPower*level;
    },
  };
  frame.userData.growLights=lights;
  // A single transparent-cut tape sheet, including the irregular torn ends.
  const texture=new TextureLoader().load('/textures/notes/grow-tape.webp',redraw);
  texture.colorSpace=SRGBColorSpace;texture.anisotropy=4;
  const material=new MeshStandardMaterial({map:texture,roughness:.96,alphaTest:.5});
  function strip(row:number,x:number,y:number,z:number,w:number,h:number,tilt:number){
    const geometry=new PlaneGeometry(w,h);
    const uv=geometry.getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setY(i,(3-row+uv.getY(i))/4);
    const tag=new Mesh(geometry,material);
    tag.rotation.set(0,Math.PI,tilt);tag.position.set(x,y,z);
    frame.add(tag);
  }
  strip(0,.52,.65,2.9,.32,.067,.017);
  strip(1,1.06,.65,2.9,.35,.067,-.015);
  strip(2,1.06,1.914,2.875,.60,.045,.003);
  strip(3,1.62,.23,2.910,.31,.068,-.019);
  frame.scale.setScalar(.92);
  frame.position.set(-1.54,0,-1.34);
  return frame;
}
