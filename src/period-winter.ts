import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The mask uses measured hull coordinates. Applying it to the underlying deck
// material lets the salt cross the rib tops and the grooves without floating.
export function trackedDeck(base:T.MeshStandardMaterial, mask:T.Texture, origin=new T.Vector3(0,2.04,0)) {
  const mat=base.clone();
  mat.onBeforeCompile=shader=>{
    shader.uniforms.trackMask={value:mask};
    shader.uniforms.fieldOrigin={value:origin};
    shader.vertexShader='uniform vec3 fieldOrigin; varying vec2 vDeckXZ;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvDeckXZ=(modelMatrix*vec4(transformed,1.)).xz-fieldOrigin.xz;');
    shader.fragmentShader='uniform sampler2D trackMask; varying vec2 vDeckXZ;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec3 traffic=texture2D(trackMask,(vDeckXZ+vec2(4.,1.92))/vec2(8.15,3.84)).rgb;
        diffuseColor.rgb *= 1.0-.26*traffic.b;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.29,.245,.172),min(.83,traffic.r*1.24));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.025,.014,.008),min(.88,traffic.g*1.5));`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.42,traffic.b);
        roughnessFactor=mix(roughnessFactor,.9,traffic.r);
        roughnessFactor=mix(roughnessFactor,.27,traffic.g);`);
  };
  return mat;
}

type XYZ=[number,number,number];
export async function winterMarks(skipAftDoor = false) {
  const folder=matchMedia('(max-width: 650px), (pointer: coarse)').matches?'/textures/half/':'/textures/';
  const loader=new T.TextureLoader();
  const [deck,atlas]=await Promise.all([loader.loadAsync(folder+'winter-deck.webp'),loader.loadAsync(folder+'winter-marks.webp')]);
  deck.flipY=false;atlas.colorSpace=T.SRGBColorSpace;
  const group=new T.Group();
  group.name='Six-month field marks';
  // Each group shares one draw and follows its supporting surface in cutaways.
  const batches=new Map<string,T.BufferGeometry[]>();
  const material=new T.MeshStandardMaterial({map:atlas,transparent:true,depthWrite:false,roughness:.68,
    metalness:.13,polygonOffset:true,polygonOffsetFactor:-1});
  function patch(batch:string,cell:number,at:XYZ,width:number,height:number,rot:XYZ,shade:number) {
    const geom=new T.PlaneGeometry(width,height);
    const uv=geom.getAttribute('uv'), colors:number[]=[];
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,(cell%3+(2+188*uv.getX(i))/192)/3,1-(Math.floor(cell/3)+(126-124*uv.getY(i))/128)/3);
      colors.push(1,1,1,shade);
    }
    geom.setAttribute('color',new T.Float32BufferAttribute(colors,4));
    geom.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at),new T.Quaternion().setFromEuler(new T.Euler(...rot)),new T.Vector3(1,1,1)));
    const pieces=batches.get(batch)??[];pieces.push(geom);batches.set(batch,pieces);
  }
  const pi=Math.PI;
  for(const [side,sign] of [['port',1],['starboard',-1]] as const){
    const turn=sign===1?pi:0, face=sign*1.918;
    // Short oxidized tails originate below the lowest gasket screws.
    for(const [x,length,dx] of [[3.395,.246,.08],[1.585,.177,-.10],[-1.985,.204,.074],[-.14,.125,-.13]]){
      if (skipAftDoor && sign === 1 && x === 3.395) continue;
      const y=1.47-Math.sqrt(.257**2-dx**2);
      patch(side,0,[x+dx,y-length/2,face],.058,length,[0,turn,.021*sign],.50);
      patch(side,2,[x-dx,y-.073,face],.105,.137,[0,turn,-.033],.34);
    }
    patch(side,1,[sign===1?3.858:-1.532,1.814,sign*1.895],.208,.063,[0,turn,.076],.84);
    patch(side,1,[sign===1?.736:2.453,1.974,sign*1.896],.268,.058,[0,turn,-.043],.78);
  }
  patch('roof',1,[3.238,2.049,1.39],.095,.272,[pi/2,0,.036],.91);
  patch('roof',1,[-.66,2.049,1.09],.088,.188,[pi/2,0,-.066],.81);
  const tapeMaterial=material.clone();
  tapeMaterial.metalness=0;tapeMaterial.roughness=.87;
  // Coordinates are deck metres on the actual retained or streamed supports.
  patch('stores-airlock',3,[2.716,.572,1.0603],.119,.041,[0,pi/2+.070,.023],1);
  patch('stores-mess',5,[1.1315,.130,.8452],.156,.046,[0,pi-.070,-.027],1);
  patch('stores-wash',4,[3.9316,.185,-1.686],.135,.040,[0,.087,.021],1);
  // Freight paint lives on intact boards. The lower slats remain legible through the cords.
  patch('stores-airlock',6,[2.567,.537,.897],.137,.030,[0,pi+.070,0],.9);
  patch('stores-mess',7,[.915,.119,.980],.079,.032,[0,-pi/2-.070,0],.88);
  patch('stores-mess',8,[1.215,.210,.856],.043,.029,[0,pi-.070,0],.85);
  material.vertexColors=true;tapeMaterial.vertexColors=true;
  for(const [name,pieces] of batches){
    const mesh=new T.Mesh(mergeGeometries(pieces),name.startsWith('stores-')?tapeMaterial:material);
    mesh.name='Winter mark '+name;mesh.receiveShadow=true;group.add(mesh);
    pieces.forEach(piece=>piece.dispose());
  }
  return {deck,group};
}
