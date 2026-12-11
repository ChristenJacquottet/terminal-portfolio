import {
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
} from "three";
import { compactTouch } from "./device";
import { airShader, type PrairieAtmos } from "./prairie-atmos";

const wind = /* glsl */ `
  attribute vec4 seed;
  uniform float time, uWindOff;
  const vec2 flow = vec2(.8192,.5736);
  vec2 wrapField(vec2 uv, vec2 eye, vec2 displacement, float width) {
    return eye + mod(uv*width + displacement-eye + width*.5,width)-width*.5;
  }
  bool sheltered(vec3 head, vec3 tail) {
    return all(greaterThan(max(head,tail),vec3(-4.35,-.5,-2.05))) &&
           all(lessThan(min(head,tail),vec3(4.35,4.3,2.05)));
  }
`;

// Two triangles per seed. Corners and indices are shared, the instance attributes never change.
function field(count: number, random: () => number) {
  const geo = new InstancedBufferGeometry();
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geo.setAttribute(
    "seed",
    new InstancedBufferAttribute(
      Float32Array.from({ length: count * 4 }, random),
      4,
    ),
  );
  geo.instanceCount = count;
  return geo;
}

const flakeVertex = /* glsl */ `
  uniform vec2 viewport;
  uniform float uMinPx, indoors;
  varying vec2 shape;
  varying float coverage, cap;
  varying vec3 tint;
  float cone(vec3 p, float side) {
    vec3 ray = p - vec3(-4.25,2.25,side*1.54);
    float reach = max(0.,-ray.x);
    float spread = .19 + reach*.13;
    vec2 off = ray.yz + vec2(reach*.06,-side*.035*reach);
    return smoothstep(0.,.28,reach)*exp(-dot(off,off)/(spread*spread)-reach*.09);
  }
  float portGlow(vec3 p, vec3 center) {
    vec3 d=p-center;
    return max(0.,dot(d,normalize(vec3(center.x < -3.?-1.:0.,0.,center.z)))) /
      (1.+dot(d,d)*dot(d,d));
  }
  void main() {
    vec3 origin = modelMatrix[3].xyz, eye = cameraPosition-origin;
    bool farLayer = indoors < .5 && gl_InstanceID%10 >= 7;
    float width = farLayer ? 54. : mix(18.,11.,indoors), height = farLayer ? 24. : mix(9.,6.,indoors);
    float flutter = seed.w*6.283+time*(1.3+seed.x);
    vec2 eddy = vec2(-flow.y,flow.x)*sin(flutter)*(.1+.32*uGust);
    vec2 xz = wrapField(seed.xz,eye.xz,flow*uWindOff + eddy,width);
    float fall = .85 + seed.w*.65;
    float y = mod(seed.y*height - time*fall,height);
    vec3 p = vec3(xz.x,y,xz.y);
    vec4 mv = modelViewMatrix*vec4(p,1.);
    float dist = length(p-eye);
    float edge = max(abs(xz.x-eye.x),abs(xz.y-eye.z));
    coverage = farLayer ? smoothstep(10.,16.,dist)*(1.-smoothstep(23.,27.,edge)) :
                          1.-smoothstep(width*.43,width*.5,edge);
    coverage *= smoothstep(.04,.35,y)*(1.-smoothstep(height-.6,height,y));

    vec2 heading = flow*(5.+3.*uGust)+vec2(-flow.y,flow.x)*cos(flutter)*(.3+uGust);
    vec3 velocity = vec3(heading.x,-fall,heading.y);
    if (sheltered(p,p-velocity*.015) || mv.z > -.18 || coverage < .001) {
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    vec4 clip = projectionMatrix*mv;
    vec4 trail = projectionMatrix*(mv-modelViewMatrix*vec4(velocity*.015,0.));
    vec2 delta = (clip.xy/clip.w-trail.xy/max(.08,trail.w))*.5*viewport;
    float len = min(14.,length(delta));
    vec2 dir = length(delta)>.001 ? normalize(delta) : vec2(0.,1.);
    float jitter=(seed.w-.5)*.1745;
    dir=normalize(dir+vec2(-dir.y,dir.x)*jitter);
    float footprint = (.0016+.0034*seed.y)*viewport.y*projectionMatrix[1][1]/clip.w;
    float blur = 5.*(1.-smoothstep(.18,1.2,dist));
    float diameter = max(uMinPx,footprint+blur);
    float radius = diameter*.5;
    cap = len/diameter;
    shape = vec2(position.x*(1.+cap),position.y);
    vec2 offset = dir*(shape.x*radius-len*.5) + vec2(-dir.y,dir.x)*shape.y*radius;
    gl_Position=clip;
    gl_Position.xy+=offset*(2./viewport)*clip.w;
    coverage*=min(1.,max(.13,footprint)/diameter)*mix(.42,.78,seed.z);
    float head = cone(p,-1.)+cone(p,1.);
    float spill = portGlow(p,vec3(-1.985,3.51,-2.02))+portGlow(p,vec3(1.585,3.51,2.02))
                + portGlow(p,vec3(-3.82,3.53,.15));
    vec3 viewDir = normalize(p-eye);
    float glint = .45+.55*pow(max(0.,-viewDir.x),4.);
    tint = mix(vec3(.72,.81,.92),vec3(.23,.32,.46),uNight)
          + uSunColor*.042*hg(.65,dot(viewDir,uSunDir))
          + vec3(1.,.67,.31)*(head*2.8*glint+spill*2.);
    coverage*=transmittance(cameraPosition,origin+p);
  }
`;
const flakeFragment = /* glsl */ `
  varying vec2 shape;
  varying float coverage, cap;
  varying vec3 tint;
  void main(){
    vec2 q=vec2(max(0.,abs(shape.x)-cap),shape.y);
    float a=coverage*exp(-2.1*dot(q,q))*(1.-smoothstep(.68,1.,dot(q,q)))*
            mix(.4,1.,smoothstep(-1.-cap,1.+cap,shape.x));
    if(a<.007) discard;
    gl_FragColor=vec4(tint,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Sloped, wind-aligned curtains hug the same prairie relief as the walk camera.
const driftVertex = /* glsl */ `
  varying vec2 uvw;
  varying vec3 local;
  varying float strength, phase;
  float ground(vec2 p) {
    float ridge=.5+.5*sin(dot(p,vec2(.78,1.38))+.8*sin(p.x*.17));
    float relief=.085*pow(ridge,4.)+.12*sin(dot(p,vec2(.12,.19)));
    return -.045+relief+.43*exp(-pow(abs(abs(p.y)-2.26),2.)/.44-pow(abs(p.x/4.7),4.));
  }
  void main(){
    vec3 eye = cameraPosition-modelMatrix[3].xyz;
    vec2 center=wrapField(seed.xz,eye.xz,flow*(uWindOff*.57),42.);
    float halfLength=mix(1.15,2.8,seed.y);
    vec2 xz=center+flow*(position.x*halfLength);
    float bank=sin(seed.w*29.+time*.87+position.x*1.3)*.5+.5;
    float thickness=(.085+.18*seed.w)*(.8+.4*uGust);
    float y=ground(xz)+.035+bank*.10 + position.y*thickness;
    local=vec3(xz.x,y,xz.y);
    uvw=position.xy;
    phase=seed.z*89.+time*1.7;
    strength=transmittance(cameraPosition,modelMatrix[3].xyz+local)
            *(1.-smoothstep(16.,20.8,max(abs(center.x-eye.x),abs(center.y-eye.z))))
            *mix(.13,.25,uGust)*(.55+.45*seed.x);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);
  }
`;
const driftFragment = /* glsl */ `
  uniform float uNight;
  varying vec2 uvw;
  varying vec3 local;
  varying float strength, phase;
  void main(){
    if(abs(local.x)<4.35 && abs(local.z)<2.05) discard;
    float filament=.55+.23*sin(uvw.x*8.+uvw.y*3.-phase)+.16*sin(uvw.x*15.-uvw.y*7.-phase*.71);
    float a=strength*filament*max(0.,1.-uvw.x*uvw.x)*exp(-3.6*uvw.y*uvw.y)*(1.-smoothstep(.65,1.,abs(uvw.y)));
    if(a<.008) discard;
    gl_FragColor=vec4(mix(vec3(.59,.70,.84),vec3(.18,.26,.39),uNight),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function blizzard(air: PrairieAtmos, random: () => number) {
  const group = new Group(),
    touch = compactTouch();
  const indoors = { value: 1 };
  const viewport = { value: new Vector2() };
  function layer(
    name: string,
    count: number,
    vertex: string,
    fragment: string,
  ) {
    const mat = new ShaderMaterial({
      uniforms: { ...air.uniforms, indoors, viewport, uMinPx: { value: 1.6 } },
      vertexShader: airShader + wind + vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
    });
    const mesh = new Mesh(field(count, random), mat);
    mesh.name = name;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  }
  const flakes = layer(
    "Flurries and blowing snow",
    touch ? 600 : 1500,
    flakeVertex,
    flakeFragment,
  );
  flakes.onBeforeRender = (r) => {
    r.getDrawingBufferSize(viewport.value);
  };
  const drift = layer("Ground spindrift", touch ? 25 : 60, driftVertex, driftFragment);
  function setOutside(outside: boolean) {
    indoors.value = outside ? 0 : 1;
    flakes.geometry.instanceCount = outside ? (touch ? 600 : 1500) : 500;
    drift.visible = outside;
  }
  setOutside(false);
  return { group, flakes, setOutside };
}
