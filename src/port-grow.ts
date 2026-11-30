import { CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, SRGBColorSpace } from 'three';
import { plantTrays } from './grow-trays';

/** Fit the three-tray salvage rack to the footprint of the period cot standards. */
export function portGrow(rack:Group){
  const frame=new Group();
  frame.name='Port grow rack';
  plantTrays(rack,frame);
  frame.add(rack);
  rack.traverse(part=>{
    if(part instanceof Mesh && part.material.name==='Tube glass'){
      part.material.emissive.setHex(0xffcf85);
      part.material.emissiveIntensity=1.1;
    }
  });
  for(const y of [1.08,1.73]){
    const pool=new PointLight(0xffd395,.21,.87,2);
    pool.position.set(1.06,y,3.055);
    frame.add(pool);
  }
  // A single transparent-cut tape sheet, including the irregular torn ends.
  const tape=document.createElement('canvas');tape.width=768;tape.height=384;
  const g=tape.getContext('2d')!;
  const rows=['CHARD  /  cut 14d','CRESS  /  save seed','lamps off 22:00–05:00','RETURN  /  check level'];
  for(const [i,line] of rows.entries()){
    const y=i*96;
    g.fillStyle=i===2?'#dbc9a2':'#e1d4ae';
    g.beginPath();g.moveTo(11,y+6);g.lineTo(758,y+3);g.lineTo(750,y+28);
    g.lineTo(762,y+51);g.lineTo(752,y+89);g.lineTo(6,y+92);g.lineTo(13,y+64);
    g.lineTo(4,y+43);g.closePath();g.fill();
    g.save();g.translate(28,y+66);g.rotate(-.013);g.fillStyle='#34362d';
    g.font='bold italic 54px "Segoe Print", cursive';g.fillText(line,0,0,709);g.restore();
  }
  const texture=new CanvasTexture(tape);texture.colorSpace=SRGBColorSpace;texture.anisotropy=4;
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
