import { Box3, CanvasTexture, Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Scene, SpotLight, Vector3 } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { deskFurniture } from './room';
import { art, profile } from './content';
import { addProps } from './props';
import { featuredDisks, loadModel, mergeStaticLeaves } from './desk';
import { forwardKeepsakes } from './forward-keepsakes';

const rackItems = new Set('rack crt switch nas c64 patchleads server thinkpad macbook picluster drawers spool soldering ups drives powerstrip'.split(' '));

function physicalBounds(root:Object3D) {
  const box=new Box3();
  root.updateWorldMatrix(true,true);
  root.traverseVisible(o=>{
    if (!(o instanceof Mesh) || o.geometry.type==='PlaneGeometry' && o.material.transparent) return;
    box.expandByObject(o,true);
  });
  return box;
}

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
  let frame:Group|undefined, skull:Group|undefined;
  await fittings(models=>{frame=models.frame;skull=models.longhorn;});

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
  for(const [name,prop] of props)mergeStaticLeaves(name,prop);
  mergeStaticLeaves('Oak desk',furniture);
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
  // Save both fits as rigid placements of this single loaded equipment set.
  // Take measurements before the viewer raises the whole trial to deck height.
  const top=.755, shelf=1.4605;
  const layout:Record<string,[number,number,number]>={
    computer:[-.735,top+.003,-1.575], mug:[-.30,top,-1.62],
    floppies:[-.351,top+.003,-1.372], phone:[-1.244,top,-1.626],
    cassette:[-1.263,top,-1.292], 'mix-1':[-1.098,top,-1.261],
    'mix-2':[-1.103,top+.012,-1.265], pens:[-.32,top,-1.829],
    card:[-.16,top,-1.825], ball:[-.06,top,-1.71],
    duck:[-.32,top+.003,-1.73], cube:[-.25,top,-1.258], bitcoin:[-.218,top,-1.72],
    globe:[-1.296,shelf,-1.796], super8:[-1.025,shelf,-1.801],
    camera:[-.774,shelf,-1.804], clapper:[-.544,shelf,-1.823],
    notebook:[-1.235,.597,-1.418], pencil:[-1.265,.608,-1.326],
    spectacles:[-1.255,.608,-1.488], eraser:[-1.115,.608,-1.352],
    breadboard:[-1.305,.447,-1.398], multimeter:[-1.124,.447,-1.415],
    joystick:[-1.24,.447,-1.691], headphones:[-1.245,.282,-1.409],
    answering:[-1.215,.282,-1.687],
  };
  const positions=new Map<Object3D,[Vector3,Vector3]>();
  for(const item of desktop.children){
    if(item===furniture) continue;
    const before=item.position.clone(), after=before.clone();
    if(item.name==='lamp') after.add(new Vector3(-.57,top+min.y,0));
    else {
      const target=layout[item.name] ?? (!item.name ? [-.714,top+.001,-1.55] : undefined);
      if(!target) continue;
      const box=physicalBounds(item),center=box.getCenter(new Vector3());
      after.add(new Vector3(target[0]-center.x,target[1]-box.min.y,target[2]-center.z));
    }
    positions.set(item,[before,after]);
  }
  const firstRotation=rack.rotation.y,firstCarrier=carrier.position.clone();
  carrier.position.set(0,-min.y,0);rack.rotation.y=firstRotation+Math.PI;
  const turned=physicalBounds(rack);
  const compactCarrier=new Vector3(.243-turned.max.x,-min.y,-.810-turned.max.z);
  const firstChair=chair.position.clone(), firstDesktop=desktop.position.clone();
  // Put the rack back against the galley partition, controls facing the desk.
  // Measure the loaded assembly, including the leads hanging from its side.
  const forwardRotation=firstRotation+Math.PI;
  rack.rotation.y=forwardRotation;
  const angled=physicalBounds(rack);
  const forwardCarrier=new Vector3(.247-angled.max.x,-min.y,-1.86-angled.min.z);
  const shelfItems=new Set(['super8','camera','clapper']);
  let personal:Group|undefined;
  function setFit(state:'radio-fit'|'compact-radio'|'forward-radio'){
    const compact=state==='compact-radio', forward=state==='forward-radio';
    if(forward && !personal){
      personal=forwardKeepsakes(frame,skull,redraw);
      trial.add(personal);
    }
    if(personal)personal.visible=forward;
    desktop.position.copy(firstDesktop);
    if(forward){
      desktop.position.x-=1.08;
      desktop.position.z+=.012; // Leave the oak lip clear of the old door gasket.
    }
    for(const [item,[before,after]] of positions){
      item.position.copy(compact?after:before);
      if(forward && shelfItems.has(item.name)){
        // Reuse the compact shelf arrangement on the original shelf datum.
        item.position.copy(after);
        item.position.x+=1.08+.045;item.position.y-=.09;item.position.z-=.012;
      }
    }
    furniture.visible=!compact;
    rack.rotation.y=forward?forwardRotation:firstRotation+(compact?Math.PI:0);
    carrier.position.copy(forward?forwardCarrier:compact?compactCarrier:firstCarrier);
    chair.position.copy(firstChair);
    if(compact)chair.position.set(-.68,0,-1.03);
    if(forward)chair.position.set(firstChair.x-1.08,0,-.94);
    trial.updateMatrixWorld(true);
  }
  setFit('radio-fit');
  return {group:trial,setFit};
}
