import { Box3, CanvasTexture, Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Scene, SpotLight } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { deskFurniture } from './room';
import { art, profile } from './content';
import { addProps } from './props';
import { featuredDisks, loadModel } from './desk';

const rackItems = new Set('rack crt switch nas c64 patchleads server thinkpad macbook picluster drawers spool soldering ups drives powerstrip'.split(' '));

export async function workstation(loader: GLTFLoader, redraw: () => void) {
  const computer = await loadModel(()=>{});
  if (!computer) throw new Error('Could not load the Apple II');
  const work = new Scene();
  computer.root.name='computer';
  // The portfolio normally sits behind transparent CRT glass in the DOM.
  // Put its actual boot artwork on the measured screen for this static camera study.
  const display=document.createElement('canvas');display.width=640;display.height=480;
  const ctx=display.getContext('2d')!;
  ctx.fillStyle='#0b100d';ctx.fillRect(0,0,640,480);
  const lines=art;
  const font=Math.min(12,Math.floor(600/(Math.max(...lines.map(l=>l.length))*.61)));
  ctx.font=font+'px monospace';ctx.fillStyle='#b9c9ba';
  lines.forEach((line,i)=>ctx.fillText(line,18,24+(i+1)*Math.min(font+1,280/lines.length)));
  ctx.font='15px monospace';ctx.fillText(profile.name+'  |  Portfolio',18,354);
  ctx.fillText('christen@imagination ~ $ ls',18,392);
  const tex=new CanvasTexture(display);tex.colorSpace=SRGBColorSpace;
  computer.tube.material=new MeshBasicMaterial({color:0x101510});
  const {screen}=computer;
  const panel=new Mesh(new PlaneGeometry(screen.width,screen.height),new MeshBasicMaterial({map:tex,toneMapped:false}));
  panel.position.copy(screen.center).addScaledVector(screen.normal,.001);
  panel.quaternion.setFromRotationMatrix(panel.matrix.makeBasis(screen.up.clone().cross(screen.normal),screen.up,screen.normal));
  computer.root.add(panel);
  work.add(computer.root);
  const bounds=new Box3().setFromObject(computer.root);
  const {deskBox,furniture}=deskFurniture(bounds);
  furniture.name='Oak desk';
  work.add(furniture);
  const {min,max}=deskBox;
  const room={desk:{minX:min.x,maxX:max.x,backZ:min.z,frontZ:max.z},
    floorY:min.y,wallZ:min.z-.03,window:{x0:0,x1:0,y0:0,y1:0}};
  const props=new Map<string,Object3D>();
  const fittings=await addProps(work,loader,bounds,room,new SpotLight(),props,
    async()=>{},redraw,featuredDisks(),()=>{});
  if (!fittings || !props.has('rack')) throw new Error('Could not load the workstation');
  await fittings();

  // The rack equipment is registered individually in the desk scene. Turn the
  // complete loaded assembly about its own centre, preserving every shelf height.
  const rack=new Group();
  rack.name='Loaded rack';
  for(const name of rackItems) {
    const item=props.get(name);
    if(item) rack.add(item);
  }
  const chair=props.get('chair')!;
  chair.removeFromParent();
  // Shadows in the opening scene include oversized horizontal contact decals.
  // The study casts real shadows and measures only the physical furniture.
  for(const group of [work,rack,chair]) group.traverse(o=>{
    if(o instanceof Mesh && o.geometry.type==='PlaneGeometry' &&
      o.material.transparent && o.rotation.x===-Math.PI/2) o.visible=false;
  });
  const trial=new Group(), desktop=new Group();
  desktop.name='Work surface';
  desktop.add(...[...work.children]);
  desktop.position.set(-1.44-(min.x-.02),-min.y,-1.898-(min.z-.015));
  trial.add(desktop);
  const carrier=new Group();carrier.add(rack);
  rack.rotation.y=Math.PI/2-props.get('rack')!.rotation.y;
  const extent=new Box3();
  rack.updateMatrixWorld(true);
  rack.traverseVisible(o=>{if(o instanceof Mesh) extent.expandByObject(o,true);});
  carrier.position.set(.65-extent.min.x,-min.y,-.78-extent.max.z);
  trial.add(carrier);
  // Position the actual chair under the keyboard along the gap between pedestals.
  chair.rotation.y=Math.PI;
  chair.position.set(desktop.position.x+.04,0,-.78);
  trial.add(chair);
  return trial;
}
