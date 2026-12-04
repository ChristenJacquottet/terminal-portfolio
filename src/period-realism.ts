import { loadFieldMap } from './cabin-compression';
import * as T from 'three';
import {inSight} from './period-sightlines';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Triple=[number,number,number];
type Finish='hide'|'paper'|'tape'|'china'|'water';
const recipes:Record<string,Finish>={
  'mess__hide':'hide','cab__hide':'hide','pantry-cartons__paint':'paper','pantry-tape__paint':'tape',
  'wash__paint':'china','core-water__alloy':'water','core-water__paint':'water'
};
const tileNames=['color','normal','response'] as const;

export function realismSurfaces(roots:T.Group[], overlay:T.Group, redraw:()=>void, origin=new T.Vector3(0,2.04,0), warm?: (group:T.Group)=>Promise<void>) {
  const mobile=matchMedia('(max-width:650px), (pointer:coarse)').matches;
  const directory='/textures/realism/';
  const loader=new T.TextureLoader(),group=new T.Group();
  group.name='Workshop refit surface marks'; group.visible=false;overlay.add(group);
  const targets:{mesh:T.Mesh,finish:Finish,applied?:T.MeshStandardMaterial,original?:T.MeshStandardMaterial,compiling?:boolean}[]=[];
  function register(root:T.Group){root.traverse(o=>{
    if(o instanceof T.Mesh && recipes[o.name])targets.push({mesh:o,finish:recipes[o.name]});
  });
  }
  roots.forEach(register);
  const tiles=new Map<string,T.Texture[]>();
  const failed=new Set<string>();
  const jobs=new Set<string>();
  let atlas:T.Texture|undefined;
  function loadTile(kind:'hide'|'paper',compact:boolean) {
    const key=(compact?'half/':'')+kind;
    if(jobs.has(key)||tiles.has(key))return;
    jobs.add(key);
    Promise.all(tileNames.map(s=>loadFieldMap(loader, directory+key+'-'+s+'.webp'))).then(maps=>{
      for(const [i,tile] of maps.entries()){
        tile.colorSpace=i===0?T.SRGBColorSpace:T.NoColorSpace;
        tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.flipY=false;
        const repeat=kind==='hide'?.37:.36;
        tile.repeat.setScalar(10/repeat);tile.offset.setScalar(-5/repeat);tile.anisotropy=4;
      }
      tiles.set(key,maps);redraw();
    }).catch(error=>{failed.add(key);console.warn('Could not load cabin finish',kind,error);});
  }
  function createMarks(tex:T.Texture) {
    const batches=new Map<string,T.BufferGeometry[]>();
    // Fractions of the source mark sheet, measured after generation.
    function patch(bay:string,rect:number[],pos:Triple,w:number,h:number,rot:Triple){
      const geom=new T.PlaneGeometry(w,h), uv=geom.getAttribute('uv');
      for(let i=0;i<uv.count;i++)uv.setXY(i,rect[0]+uv.getX(i)*(rect[2]-rect[0]),1-rect[3]+uv.getY(i)*(rect[3]-rect[1]));
      geom.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...pos),new T.Quaternion().setFromEuler(new T.Euler(...rot)),new T.Vector3(1,1,1)));
      const pieces=batches.get(bay)??[];pieces.push(geom);batches.set(bay,pieces);
    }
    const soot=[.04,.01,.46,.56],runs=[.55,.017,.93,.57],tape=[.023,.665,.473,.912];
    patch('hob',soot,[.53,.863,-1.623],.265,.243,[-Math.PI/2,0,.36]);
    patch('hob',soot,[.803,.863,-1.60],.263,.253,[-Math.PI/2,0,2.56]);
    patch('hob',soot,[1.069,.863,-1.617],.250,.234,[-Math.PI/2,0,-1.23]);
    patch('wash-wall',runs,[3.243,1.17,-1.916],.189,.363,[0,0,.022]);
    patch('wash-wall',runs,[3.809,1.835,-1.916],.185,.334,[0,0,-.014]);
    patch('wash-roof',runs,[3.252,2.047,-1.61],.110,.367,[Math.PI/2,0,.012]);
    patch('wash-roof',runs,[4.025,2.047,-1.19],.108,.31,[Math.PI/2,0,-.044]);
    for(const [y,z,h,yaw] of [[.665,.477,.225,.07],[.404,.477,.204,-.1],[.665,1.19,.217,-.055],[.665,.833,.186,.11]]){
      patch('cartons',tape,[.52,y+h+.0028,z+.039],.276,.051,[-Math.PI/2,0,yaw]);
      patch('cartons',tape,[.369,y+h-.030,z+.03],.135,.042,[0,-Math.PI/2,.16]);
    }
    for(const [bay,g] of batches){
      const material=new T.MeshStandardMaterial({map:tex,transparent:true,depthWrite:false,roughness:bay==='cartons'?.31:.56,
        opacity:bay==='hob'?.85:bay==='cartons'?.78:.67,polygonOffset:true,polygonOffsetFactor:-1});
      const mesh=new T.Mesh(mergeGeometries(g),material);mesh.name=bay;mesh.receiveShadow=true;group.add(mesh);
      g.forEach(v=>v.dispose());
    }
  }
  function loadMarks(){
    if(jobs.has('atlas'))return;
    jobs.add('atlas');
    loader.loadAsync(directory+(mobile?'half/':'')+'field-details.webp').then(tex=>{
      tex.colorSpace=T.SRGBColorSpace;atlas=tex;createMarks(tex);redraw();
    }).catch(error=>{failed.add('atlas');console.warn('Could not load field details',error);});
  }
  // Worn seat edges are in deck coordinates, so the crack does not repeat with the grain.
  function seatWear(mat:T.MeshStandardMaterial,tex:T.Texture) {
    mat.onBeforeCompile=shader=>{
      shader.uniforms.detailAtlas={value:tex};
      shader.uniforms.fieldOrigin={value:origin};
      shader.vertexShader='uniform vec3 fieldOrigin; varying vec3 vSeat;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvSeat=(modelMatrix*vec4(transformed,1.)).xyz-fieldOrigin;');
      shader.fragmentShader='uniform sampler2D detailAtlas; varying vec3 vSeat;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        bool cab=vSeat.x<0.;
        float seat=cab ? (vSeat.z>0.?1.42:-1.43) : (.52+clamp(floor((vSeat.z-.25)/.545),0.,2.)*.545);
        bool back=vSeat.y>(cab?.57:.545);
        float along=back ? (vSeat.y-(cab?.86:.83)) : (vSeat.x-(cab?-3.02:1.78));
        vec2 region=vec2((vSeat.z-seat+.06)/.255+.5,along/(back?.15:.12)+.5);
        vec2 uv=mix(vec2(.512,.071),vec2(.977,.355),clamp(region,0.,1.));
        vec4 worn=texture2D(detailAtlas,uv);
        float edge=step(0.,min(region.x,region.y))*step(max(region.x,region.y),1.);
        float cracks=smoothstep(.072,.52,dot(worn.rgb,vec3(.30,.59,.11)))*worn.a*edge;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.41,.30,.18),cracks*.88);`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          float polish=exp(-5.*dot(region-.5,region-.5));
          roughnessFactor=mix(roughnessFactor,.28,.42*polish*(1.-cracks));`);
    };
  }
  // A torn corner exposes the flutes beneath the printed liner of each carton.
  function exposedFlutes(mat:T.MeshStandardMaterial){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.fieldOrigin={value:origin};
      shader.vertexShader='uniform vec3 fieldOrigin; varying vec3 vCarton;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvCarton=(modelMatrix*vec4(transformed,1.)).xyz-fieldOrigin;');
      shader.fragmentShader='varying vec3 vCarton;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        float item=clamp(floor((vCarton.z-.300)/.356),0.,3.);
        float tier=step(.66,vCarton.y);
        int shape=int(mod(item+tier,4.));
        float top=mix(.404,.665,tier)+vec4(.204,.225,.186,.217)[shape];
        float along=vCarton.z-(.477+.356*item);
        float fray=.003*sin(along*145.)+.0017*sin(along*577.+item);
        float peel=(1.-smoothstep(.002,.005,abs(vCarton.x-.369)))
          *smoothstep(.040,.082,along)*smoothstep(-.016+fray,-.011+fray,vCarton.y-top);
        float ripple=cos(along*895.)*exp(-pow(fwidth(along)*360.,2.));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.245,.135)*(.69+.28*ripple),peel);`);
    };
  }
  function wetFinish(mat:T.MeshStandardMaterial){
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 vWet;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvWet=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader='varying vec3 vWet;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        vec2 p=vec2(vWet.x+vWet.z*.89, vWet.y)*vec2(117.,83.);
        vec2 cell=floor(p); float rand=fract(sin(dot(cell,vec2(41.7,113.3)))*18734.1);
        vec2 local=fract(p)-vec2(.26+.45*rand,.32+.34*fract(rand*8.4));
        float bead=(1.-smoothstep(.10,.23,length(local*vec2(1.3,.85))))*step(.47,rand);
        float run=.5+.5*sin((vWet.z+vWet.x)*93.+1.3*sin(vWet.y*4.));
        roughnessFactor=mix(clamp(roughnessFactor,.16,.54),.105,min(.94,.19*run+bead));`);
    };
  }
  function restore() {
    for(const t of targets)if(t.applied && t.mesh.material===t.applied)t.mesh.material=t.original!;
    group.visible=false;
  }
  const parked = new Set<string>();
  function releaseUnused(visible: Set<string>) {
    for (const [key, maps] of tiles) {
      if (visible.has(key)) { parked.delete(key); continue; }
      if (parked.has(key)) continue;
      maps.forEach(map => map.dispose());
      parked.add(key);
    }
  }
  return {register, restore, park: () => releaseUnused(new Set()), update(enabled:boolean,eye:T.Vector3,interior:boolean,starboardOpen:boolean,playable=false){
    if(!enabled){
      restore();
      for(const key of failed)jobs.delete(key);
      failed.clear();return;
    }
    if(['mess-hide','cab-hide','pantry-cartons','stove-marks','wash-marks'].some(k=>inSight(k,interior)))loadMarks();
    group.visible=true;
    group.children.forEach(m=>{m.visible=m.name==='wash-roof'?interior:m.name==='wash-wall'?interior||!starboardOpen:true;});
    const visible = new Set<string>();
    let samples: T.Group | undefined;
    const preparing: typeof targets = [];
    for(const t of targets){
      const kind=t.finish;
      let chosen:T.Texture[]|undefined;
      if(kind==='hide'||kind==='paper'){
        const name=t.mesh.name.startsWith('cab__')?'cab-hide':kind==='hide'?'mess-hide':'pantry-cartons';
        const x=name==='cab-hide'?-2.88:kind==='hide'?1.94:.522;
        const z=name==='cab-hide'?(eye.z<0?-1.43:1.43):1.02;
        const close=interior && Math.hypot(eye.x-x,eye.z-z)<2.5;
        const visibleHere = inSight(name,interior,playable);
        const holdFull = playable && visibleHere && !!t.applied?.map && t.applied.map === tiles.get(kind)?.[0];
        const compact = mobile || (!close && !holdFull);
        if(visibleHere)loadTile(kind,compact);
        const preferred=compact?'half/'+kind:kind;
        const key=tiles.has(preferred)?preferred:tiles.has(kind)?kind:'half/'+kind;
        if (playable && inSight(name,interior,true)) visible.add(key);
        const maps=chosen=tiles.get(key);
        if(!maps||(kind==='hide'&&!atlas))continue;
        if(t.applied && t.applied.map!==maps[0]){
          [t.applied.map,t.applied.normalMap,t.applied.roughnessMap]=maps;
        }
      }
      if(!t.applied){
        const base=t.mesh.material as T.MeshStandardMaterial,mat=base.clone();
        t.original=base;t.applied=mat;mat.bumpMap=null;
        if(kind==='hide'||kind==='paper'){
          const maps=chosen!;
          mat.map=maps[0];mat.normalMap=maps[1];mat.roughnessMap=maps[2];
          mat.normalScale.set(.72,t.mesh.geometry.hasAttribute('tangent')?.72:-.72);
          mat.metalness=0;mat.roughness=kind==='hide'?.64:1;
          if(kind==='hide')seatWear(mat,atlas!);else exposedFlutes(mat);
          mat.envMapIntensity=1.25;
        }else if(kind==='china'){
          mat.map=null;mat.normalMap=null;mat.roughnessMap=null;mat.metalness=0;mat.roughness=.155;
          mat.color.setRGB(1.1,1.13,1.15);mat.envMapIntensity=2.3;
        }else if(kind==='tape'){
          mat.map=null;mat.roughness=.29;mat.metalness=0;mat.color.setHex(0xd5bc90);
        }else {
          if(t.mesh.name.endsWith('__alloy')){mat.metalness=.83;mat.roughness=.62;}
          else {mat.metalness=0;mat.roughness=.43;}
          mat.envMapIntensity=1.6;wetFinish(mat);
        }
        if (warm) {
          t.compiling = true;
          preparing.push(t);
          (samples ??= new T.Group()).add(new T.Mesh(t.mesh.geometry, mat));
        }
      }
      if (t.compiling) continue;
      t.applied.clippingPlanes=t.original!.clippingPlanes;
      t.mesh.material=t.applied;
    }
    if (samples && warm) {
      void warm(samples).catch(error => console.warn('Material precompile unavailable', error)).finally(() => {
        for (const target of preparing) target.compiling = false;
        redraw();
      });
    }
    if (playable) releaseUnused(visible);
  }};
}
