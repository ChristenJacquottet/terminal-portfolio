import {
  AdditiveBlending,
  DoubleSide,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from "three";
import { airShader, type PrairieAtmos } from "./prairie-atmos";

// A bounded optical halo around each bright source. All quads share one additive draw.
export function prairieGlow(air: PrairieAtmos, spire: Vector3) {
  const positions: number[] = [],
    corners: number[] = [],
    kind: number[] = [],
    faces: number[] = [];
  function source(x: number, y: number, z: number, type: number) {
    const start = kind.length;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      positions.push(x, y, z);
      corners.push(u, v);
      kind.push(type);
    }
    faces.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  source(spire.x, spire.y, spire.z, 0);
  for (const z of [-1.54, 1.54]) source(-4.25, 2.25, z, 1);
  source(-1.985, 3.51, -2.014, 2);
  source(1.585, 3.51, 2.014, 2);
  const geo = new BufferGeometry();
  geo.setIndex(faces);
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("corner", new Float32BufferAttribute(corners, 2));
  geo.setAttribute("kind", new Float32BufferAttribute(kind, 1));
  const outside = { value: 0 };
  const mat = new ShaderMaterial({
    uniforms: { ...air.uniforms, outside },
    side: DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader:
      airShader +
      `
      attribute vec2 corner; attribute float kind; uniform float outside;
      varying vec2 uvHalo; varying float power, sourceType;
      void main() {
        vec3 center=(modelMatrix*vec4(position,1.)).xyz;
        vec3 ray=normalize(cameraPosition-center);
        vec2 size=kind<.5 ? vec2(12.,125.) : vec2(kind<1.5?.64:.42);
        float facing=kind<.5 ? 1. : outside*smoothstep(.03,.40,kind<1.5 ? -ray.x : ray.z*sign(position.z));
        vec3 offset=kind>1.5 ? vec3(corner.x*size.x,corner.y*size.y,0.) :
                    vec3(0.,corner.y*size.y,corner.x*size.x);
        vec4 mv=modelViewMatrix*vec4(position+(kind>.5?offset:vec3(0.)),1.);
        if(kind<.5) mv.xy+=corner*size;
        gl_Position=projectionMatrix*mv;
        uvHalo=corner; sourceType=kind;
        power=facing*max(kind<.5 ? .46 : 0.,transmittance(cameraPosition,center));
      }`,
    fragmentShader: `
      uniform float uNight;
      varying vec2 uvHalo; varying float power, sourceType;
      void main(){
        float r2=dot(uvHalo,uvHalo);
        float halo=exp(-5.*r2)*(1.-smoothstep(.6,1.,r2));
        float core=sourceType<.5 ? exp(-120.*uvHalo.x*uvHalo.x)*exp(-2.*uvHalo.y*uvHalo.y) : exp(-70.*r2);
        vec3 hdr=sourceType<1.5 ? vec3(1.,.80,.58) : vec3(1.,.332,.069);
        gl_FragColor=vec4(hdr*(sourceType>1.5 ? .023*halo : .18*halo+2.8*core)*power*mix(.55,1.,uNight),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = "Prairie light scatter";
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, outside };
}
