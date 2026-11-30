import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, Group, Mesh,
  MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, TubeGeometry, Vector3
} from 'three';
import { books, hang, personalMap, place, prepareReunionFrame, racquet } from './props';
import { mergeStaticLeaves } from './desk';

// Deck-relative metres. The liner is at z = -1.92 and the galley bulkhead
// faces the operator at x = +0.2775. Both portholes open through this liner.
export function forwardKeepsakes(frame:Group|undefined, skull:Group|undefined, redraw:()=>void){
  const group=new Group();
  group.name='Radio keepsakes';
  const map=personalMap(redraw);
  map.name='Travel map and postcards';
  map.position.set(-1.004,1.754,-1.916);
  group.add(map);
  if(frame){
    prepareReunionFrame(frame);
    frame.name='Réunion print';
    group.add(hang(frame,-.745,1.077,-1.92,.24));
  }
  if(skull){
    skull.rotation.set(Math.PI/2,0,-Math.PI/2,'ZYX');
    skull.name='Dallas steer skull';
    group.add(hang(skull,-.14,1.88,-1.92,.20));
  }
  const volumes=books(9);
  mergeStaticLeaves('books',volumes);
  const shelfBooks=place(volumes,-1.238,-1.8,{width:.24,y:1.3705,shadow:false});
  shelfBooks.name='Radio shelf books';
  group.add(shelfBooks);
  const bat=racquet();
  bat.rotation.x=Math.PI/2;
  const holder=hang(bat,0,0,0,.66);
  holder.name='Taylor racquet';
  holder.rotation.y=-Math.PI/2;
  holder.position.set(.266,1.26,-.99);
  group.add(holder);
  const hardware=new Group();
  hardware.name='Radio switch and mountings';
  group.add(hardware);

  const steel=new MeshStandardMaterial({color:0x69716b,roughness:.54,metalness:.48});
  const rubber=new MeshStandardMaterial({color:0x302e27,roughness:.81});
  const enamel=new MeshStandardMaterial({color:0x627267,roughness:.57,metalness:.22});
  const block=(w:number,h:number,d:number,x:number,y:number,z:number,m:MeshStandardMaterial)=>{
    const part=new Mesh(new BoxGeometry(w,h,d),m);
    part.position.set(x,y,z); hardware.add(part); return part;
  };
  // Two sleeved pegs catch the top hoop. Their mounting feet sit on the partition.
  for(const z of [-1.032,-.948]){
    block(.006,.05,.026,.2745,1.548,z,steel);
    block(.062,.012,.012,.243,1.552,z,rubber);
    block(.012,.027,.012,.218,1.56,z,rubber);
  }
  // A latching isolator with a labelled faceplate and a strain-relieved feed.
  block(.126,.108,.044,-1.027,1.055,-1.896,enamel);
  const handle=block(.026,.050,.020,-1.027,1.049,-1.861,rubber);
  handle.rotation.x=-.28;
  const points=[[-1.027,.999,-1.895],[-1.025,.974,-1.897],[-.98,.958,-1.902],
    [-.73,.958,-1.902],[-.42,.948,-1.902],[-.27,.946,-1.902],[-.226,.917,-1.888],
    [-.225,.78,-1.864],[-.189,.74,-1.81],[-.161,.756,-1.741],
    [-.149,.919,-1.655],[-.113,.954,-1.572],[-.094,.954,-1.54]];
  const wire=new Mesh(new TubeGeometry(new CatmullRomCurve3(points.map(p=>new Vector3(...p))),56,.004,6,false),rubber);
  hardware.add(wire);
  for(const [x,y] of [[-.93,.958],[-.61,.954],[-.32,.947]]){
    block(.014,.024,.022,x,y,-1.907,steel);
  }

  const label=document.createElement('canvas');label.width=768;label.height=256;
  const ctx=label.getContext('2d')!;
  ctx.fillStyle='#e3d5aa';ctx.fillRect(0,0,512,256);
  ctx.strokeStyle='#b3b0a0';ctx.lineWidth=2;
  for(let y=73;y<240;y+=51){ctx.beginPath();ctx.moveTo(16,y);ctx.lineTo(496,y);ctx.stroke();}
  ctx.fillStyle='#3d4948';ctx.font='bold 34px monospace';ctx.fillText('RADIO  /  DUSK',19,51);
  ctx.font='italic 27px Georgia';ctx.fillText('142–168 MHz   ·   avoid sweep',17,112);
  ctx.fillText('analog watch   /   listen first',17,163);
  ctx.fillText('last call   —   no reply',17,215);
  ctx.fillStyle='#dedbc9';ctx.fillRect(516,0,252,124);
  ctx.fillStyle='#343a33';ctx.font='bold 35px monospace';ctx.fillText('AIR-GAP',528,47);
  ctx.font='bold 27px monospace';ctx.fillText('RACK ISOLATION',522,93);
  const tex=new CanvasTexture(label);tex.colorSpace=SRGBColorSpace;tex.anisotropy=4;
  const paper=new MeshStandardMaterial({map:tex,roughness:.93});
  function slip(w:number,h:number,x:number,y:number,z:number,u0:number,v0:number,u1:number,v1:number){
    const plane=new PlaneGeometry(w,h),uv=plane.getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setXY(i,u0+uv.getX(i)*(u1-u0),v0+uv.getY(i)*(v1-v0));
    const piece=new Mesh(plane,paper);piece.position.set(x,y,z);hardware.add(piece);
  }
  slip(.171,.089,-1.236,1.075,-1.917,0,0,512/768,1);
  slip(.111,.034,-1.027,1.087,-1.872,518/768,.52,1,.99);
  const pin=new Mesh(new CylinderGeometry(.003,.003,.004,8),steel);
  pin.rotation.x=Math.PI/2;pin.position.set(-1.233,1.115,-1.914);hardware.add(pin);
  for(const part of group.children)mergeStaticLeaves(part.name,part);
  return group;
}
