import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Points,
  ShaderMaterial,
  Vector3,
  type Texture,
  type ColorRepresentation,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Metres from the ground at the centre of the tracks, bow facing negative X.
export function snowHeight(x: number, z: number) {
  const phase = x * 0.78 + z * 1.38 + 0.8 * Math.sin(x * 0.17);
  const wind =
    0.085 * Math.pow(0.5 + 0.5 * Math.sin(phase), 4) +
    0.12 * Math.sin(x * 0.12 + z * 0.19);
  const bank =
    0.43 * Math.exp(-((Math.abs(z) - 2.26) ** 2) / 0.44 - (x / 4.7) ** 4);
  const rut =
    x > 3.5
      ? 0.13 *
        Math.exp(-((Math.abs(z) - 1.52) ** 2) / 0.09) *
        Math.max(0, 1 - (x - 3.5) / 21)
      : 0;
  const clearance = Math.min(
    1,
    Math.max(0, Math.max(Math.abs(x) - 4.1, Math.abs(z) - 1.85) / 0.65),
  );
  return -0.045 + clearance * wind + bank - rut;
}

function seeded(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function texasPrairie() {
  const root = new Group(),
    random = seeded(19582032);
  root.name = "Trinity snow prairie";
  const horizon = new Color("#a3b0c1"),
    snow = new Color("#cad7df"),
    shadow = new Color("#8599ae");
  const pos: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  // Non-uniform grid preserves track-scale relief at the hatch and covers the
  // full horizon without tessellating kilometres of almost flat ground.
  const axis = (i: number) => {
    const a = Math.abs(i);
    return (
      Math.sign(i) *
      (a <= 35 ? a * 0.32 : 11.2 + Math.expm1((a - 35) * 0.245) * 3.8)
    );
  };
  const side = 135,
    tint = new Color();
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const x = axis(i - 67),
        z = axis(j - 67),
        r = Math.hypot(x, z),
        h = snowHeight(x, z);
      pos.push(x, h, z);
      const slope = (snowHeight(x + 0.15, z + 0.12) - h) / 0.19;
      const shelter = Math.exp(-((x / 4.9) ** 4 + (z / 2.35) ** 4));
      const tracks =
        x > 3 && x < 25
          ? Math.exp(-((Math.abs(z) - 1.52) ** 2) / 0.1) * (1 - (x - 3) / 22)
          : 0;
      const light =
        0.75 +
        slope * 0.75 +
        0.075 * Math.sin(x * 0.37 + z * 0.11) -
        shelter * 0.65 -
        tracks * (0.2 + 0.16 * Math.cos(x * 20));
      tint
        .copy(shadow)
        .lerp(snow, Math.min(1, Math.max(0, light)))
        .lerp(horizon, 1 - Math.exp(-r / 620));
      rgb.push(tint.r, tint.g, tint.b);
      if (i && j) {
        const d = j * side + i;
        indices.push(d - side - 1, d - 1, d, d - side - 1, d, d - side);
      }
    }
  const terrain = new BufferGeometry();
  terrain.setAttribute("position", new Float32BufferAttribute(pos, 3));
  terrain.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  terrain.setIndex(indices);
  const groundMat = new MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
    fog: false,
  });
  // Fine wind ripples band-limit themselves as they recede to the horizon.
  const snowPrint = { value: null as Texture | null },
    hasPrint = { value: 0 };
  groundMat.onBeforeCompile = (s) => {
    s.uniforms.snowPrint = snowPrint;
    s.uniforms.hasPrint = hasPrint;
    s.vertexShader =
      "varying vec2 field;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n field=position.xz;",
      );
    s.fragmentShader =
      "uniform sampler2D snowPrint; uniform float hasPrint; varying vec2 field;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      if(hasPrint>.5){
        vec3 grain=texture2D(snowPrint,field/6.).rgb;
        float detail=dot(grain,vec3(.25,.5,.25));
        diffuseColor.rgb*=mix(.74,1.23,clamp(detail*1.42,0.,1.));
      }
      float wave=field.x*13.+field.y*26.+sin(field.x*1.9)+sin(field.y*.7);
      diffuseColor.rgb*=1.+.018*cos(wave)*(1.-smoothstep(.4,2.5,fwidth(wave)));
    `,
      );
  };
  root.add(new Mesh(terrain, groundMat));
  const pieces: BufferGeometry[] = [];
  const cube = new BoxGeometry(),
    unitTube = new CylinderGeometry(1, 1, 1, 7);
  function shape(
    base: BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: ColorRepresentation,
    yaw = 0,
    lean = 0,
  ) {
    const g = base
      .clone()
      .scale(w, h, d)
      .rotateZ(lean)
      .rotateY(yaw)
      .translate(x, y, z);
    if (g.index) {
      const flat = g.toNonIndexed();
      g.dispose();
      paint(flat, color);
    } else paint(g, color);
  }
  function paint(g: BufferGeometry, color: ColorRepresentation) {
    const n = g.attributes.normal,
      a = [];
    tint.set(color);
    for (let i = 0; i < n.count; i++) {
      const k = 0.84 + 0.13 * n.getY(i) - 0.075 * n.getX(i) + 0.055 * n.getZ(i);
      a.push(k * tint.r, k * tint.g, k * tint.b);
    }
    g.deleteAttribute("uv");
    g.deleteAttribute("normal");
    g.setAttribute("color", new Float32BufferAttribute(a, 3));
    pieces.push(g);
  }
  function rod(a: Vector3, b: Vector3, width: number, color: string) {
    const v = b.clone().sub(a),
      mid = a.clone().add(b).multiplyScalar(0.5);
    const g = unitTube.clone().scale(width, v.length(), width);
    g.applyMatrix4(
      new Matrix4().makeRotationAxis(
        new Vector3(v.z, 0, -v.x).normalize(),
        Math.acos(v.y / v.length()),
      ),
    ).translate(mid.x, mid.y, mid.z);
    paint(g.toNonIndexed(), color);
    g.dispose();
  }
  // A leaning fence follows the old field boundary; snow buries parts of the wire.
  let previous: Vector3 | undefined;
  for (let i = -14; i <= 15; i++) {
    const x = i * 4.8,
      z = 13 + x * 0.34 + 0.28 * Math.sin(i * 0.63),
      y = snowHeight(x, z),
      h = 1.05 + 0.34 * random();
    shape(
      cube,
      x,
      y + h / 2,
      z,
      0.122,
      h,
      0.15,
      "#756f68",
      random() * 0.4,
      (random() - 0.5) * 0.19,
    );
    shape(cube, x, y + h, z, 0.15, 0.055, 0.17, "#bbc6d0");
    const post = new Vector3(x, y + h * 0.71, z);
    if (previous && i !== 4) {
      const sag = post.clone().lerp(previous, 0.5);
      sag.y -= 0.22;
      rod(previous, sag, 0.012, "#807f7a");
      rod(sag, post, 0.012, "#807f7a");
    }
    previous = post;
  }
  for (let i = 0; i < 125; i++) {
    const x = (random() - 0.5) * 150,
      z = (random() - 0.5) * 140;
    if (Math.abs(x) < 6 && Math.abs(z) < 4) continue;
    const h = 0.13 + 0.63 * random(),
      y = snowHeight(x, z);
    for (let k = 0; k < 4; k++) {
      const ang = random() * 6.28,
        len = h * (0.4 + random() * 0.6);
      const base = new Vector3(x, y - 0.07, z),
        tip = new Vector3(
          x + Math.cos(ang) * len * 0.7,
          y + len,
          z + Math.sin(ang) * len * 0.65,
        );
      rod(base, tip, 0.011 + 0.008 * random(), "#827b70");
      const fork = base.clone().lerp(tip, 0.55);
      rod(
        fork,
        new Vector3(fork.x + 0.16, fork.y + len * 0.31, fork.z - 0.1),
        0.007,
        "#978a79",
      );
    }
  }
  function batch(name: string) {
    const material = new MeshBasicMaterial({
      vertexColors: true,
      toneMapped: false,
      fog: false,
    });
    const mesh = new Mesh(mergeGeometries(pieces), material);
    mesh.name = name;
    root.add(mesh);
    pieces.forEach((g) => g.dispose());
    pieces.length = 0;
    return material;
  }
  // An abandoned frontage-road viaduct and a dead transmission line sit
  // between the field and downtown. All positions share the terrain metre grid.
  const bridgeZ = -115;
  const height = 5.6;
  // Packed fill slopes from the shoulders down into the snow at each abutment.
  for (const [end, direction] of [[-1.5,-1],[117.5,1]]) {
    const far = end + 62*direction;
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute([
      end,height+.32,bridgeZ-4, end,height+.32,bridgeZ+4,
      end,-.25,bridgeZ-13, end,-.25,bridgeZ+13,
      far,.06,bridgeZ-4, far,.06,bridgeZ+4,
      far,-.25,bridgeZ-5, far,-.25,bridgeZ+5,
    ],3));
    const indices=[0,1,5,0,5,4,2,0,4,2,4,6,1,3,7,1,7,5,0,2,3,0,3,1];
    if(direction<0) indices.reverse();
    g.setIndex(indices);
    const slope=g.toNonIndexed(); slope.computeVertexNormals();
    paint(slope,"#c7ced2"); g.dispose();
  }
  for (let span = 0; span < 7; span++) {
    const x = 7 + span * 17;

    shape(cube, x, height, bridgeZ, 16.94, .74, 8, "#717a81");
    for (const side of [-1,1]) {
      shape(cube, x, height-.58, bridgeZ+side*2.6, 16.9,.55,.23,"#666c70");
      shape(cube, x, height+.64, bridgeZ+side*3.84, 16.94,.56,.32,"#a5acb1");
      shape(cube, x, height+.96, bridgeZ+side*3.84, 17,.09,.38,"#c6ccd0");
      shape(unitTube,x-8,height/2-.2,bridgeZ+2.4*side,.64,height,.64,"#79828a");
    }
    shape(cube,x-8,height-.65,bridgeZ,1.4,.75,7.45,"#7d868d");
  }
  let lastArms: Vector3[] = [];
  for (let tower = 0; tower < 4; tower++) {
    const x = -112+tower*76, z = -167+tower*12;
    const point = (dx:number,y:number,dz:number) => new Vector3(x+dx,y,z+dz);
    const steel = "#5a6975";
    for (const sx of [-1,1]) for (const sz of [-1,1]) {
      const foot = point(sx*2.5,0,sz*2.5), top = point(sx*.5,22,sz*.5);
      rod(foot,top,.19,steel);
      for(let level=0; level<4; level++) {
        const from = foot.clone().lerp(top,level/4);
        const end = foot.clone().lerp(top,(level+1)/4);
        rod(from,point(x-end.x,end.y,end.z-z),.095,steel);
        rod(from,point(end.x-x,end.y,z-end.z),.095,steel);
      }
    }
    const arms: Vector3[] = [];
    for(const h of [16,21]) for(const side of [-1,1]) {
      const arm = point(0,h,side*(h===16?6:4.6));
      rod(point(0,h,0),arm,.19,steel);
      rod(point(0,h-2.3,0),arm,.14,steel);
      const tip=arm.clone(); tip.y-=.8;
      rod(arm,tip,.16,"#697775");
      const prev=lastArms[arms.length];
      if(prev) {
        let start=prev;
        for(let i=1;i<=6;i++) {
          const t=i/6, end=prev.clone().lerp(tip,t);
          end.y-=10*t*(1-t);
          rod(start,end,.065,steel);
          start=end;
        }
      }
      arms.push(tip);
    }
    lastArms=arms;
  }
  const fieldMat = batch("Fence line and winter scrub");
  fieldMat.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec3 wood;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n wood=position;",
      );
    s.fragmentShader =
      "varying vec3 wood;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      float grain=dot(wood.xz,vec2(130.,177.))+1.8*sin(4.*wood.y+wood.z);
      diffuseColor.rgb*=1.+.12*cos(grain)*(1.-smoothstep(.4,2.8,fwidth(grain)));
    `,
      );
  };
  // Build downtown on a tangent to the viewing bearing. Widths and heights
  // are in metres; foreground fences and windows have independent parallax.
  const bearing = -0.49,
    depth = 3600;
  function city(
    localX: number,
    y: number,
    back: number,
    w: number,
    h: number,
    d: number,
    c: string,
    geo: BufferGeometry = cube,
  ) {
    const z = -depth - back;
    shape(
      geo,
      localX * Math.cos(bearing) - z * Math.sin(bearing),
      y,
      localX * Math.sin(bearing) + z * Math.cos(bearing),
      w,
      h,
      d,
      c,
      -bearing,
    );
  }
  for (let i = 0; i < 74; i++) {
    const x = (random() - 0.5) * 1360,
      back = random() * 440,
      w = 18 + random() * 51;
    const h = 18 + random() * 70 + 65 * Math.exp(-((x / 380) ** 2)) * random();
    city(
      x,
      h * 0.5,
      back,
      w,
      h,
      20 + random() * 50,
      random() > 0.5 ? "#8593a5" : "#8e9bae",
    );
  }
  // Stepped bank tower, chamfered tower, and Reunion's observation sphere.
  for (const [base, w, h] of [
    [0, 85, 207],
    [207, 68, 45],
    [252, 42, 29],
  ])
    city(32, base + h / 2, 10, w, h, 52, "#798b9f");
  const crown = new BoxGeometry();
  const tip = crown.attributes.position;
  for (let i = 0; i < tip.count; i++)
    if (tip.getY(i) > 0) {
      tip.setY(
        i,
        0.5 - 0.29 * (tip.getX(i) + 0.5) - 0.12 * (tip.getZ(i) + 0.5),
      );
    }
  crown.computeVertexNormals();
  city(-143, 106, 4, 68, 212, 54, "#8090a2", crown);
  for (const dx of [-5, 4])
    city(-430 + dx, 72, -40, 4.5, 144, 4.5, "#8291a2", unitTube);
  const ball = new IcosahedronGeometry(1, 2);
  city(-431, 152, -40, 19, 19, 19, "#75889c", ball);
  city(482, 174, 420, 11, 348, 12, "#93a2b3");
  const cityMat = batch("Dallas skyline and Reunion Tower");
  cityMat.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying float cityHeight;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n cityHeight=position.y;",
      );
    s.fragmentShader =
      "varying float cityHeight;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      diffuseColor.rgb=mix(diffuse*vec3(.37,.435,.533),diffuseColor.rgb,.36+.64*smoothstep(0.,74.,cityHeight));
    `,
      );
  };
  city(478, 224, 412, 2.4, 249, 3, "#dfd4ba");
  const spireMat = batch("Distant Spire light");
  for (const g of [cube, unitTube, crown, ball]) g.dispose();

  const weather = snowWeather(random);
  root.add(weather);
  root.traverse((o) => {
    o.userData.backdrop = true;
    o.raycast = () => {};
  });
  const night = new Color("#596e91"),
    day = new Color("#ffffff");
  root.userData.snowPrint = (map: Texture | null) => {
    snowPrint.value = map;
    hasPrint.value = map ? 1 : 0;
  };
  return {
    root,
    blend(k: number) {
      groundMat.color.copy(day).lerp(night, k);
      fieldMat.color.copy(groundMat.color);
      cityMat.color.copy(groundMat.color);
      spireMat.color.copy(day).lerp(new Color("#acb3bb"), k);
      weather.material.uniforms.night.value = k;
    },
  };
}

function snowWeather(random: () => number) {
  const geometry = new BufferGeometry(),
    seeds = [];
  for (let i = 0; i < 1350; i++) seeds.push(random(), random(), random());
  geometry.setAttribute("position", new Float32BufferAttribute(seeds, 3));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const material = new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      night: { value: 0 },
      height: { value: 720 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float time,height; varying float ground,fade,seed;
      void main(){
        seed=position.y; ground=step(.69,seed);
        float gust=.5+.5*sin(time*.38+position.z*2.3);
        float wind=time*1.55-1.9*cos(time*.38+position.z*2.3);
        vec3 p=vec3(mod(position.x*52.+wind*mix(1.,1.55,ground),52.)-26.,
          mix(mod(position.y*22.-time*.58,8.),.08+.26*position.x,ground),
          mod(position.z*50.+time*.35,50.)-25.);
        float clearHull=max(abs(p.x)-4.52,abs(p.z)-2.18);
        fade=mix(.58,1.,gust)*smoothstep(0.,.42,clearHull)*(1.-smoothstep(19.,25.,max(abs(p.x),abs(p.z))));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(height*mix(.015,.46,ground)/max(.4,-mv.z),1.,110.);
      }`,
    fragmentShader: `uniform float night; varying float ground,fade,seed;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float snow=1.-smoothstep(.07,.32,length(vec2(p.x*.7+p.y,p.y*.61-p.x*.42)*vec2(1.,2.5)));
        float drift=exp(-9.*p.x*p.x-105.*p.y*p.y)*(1.-smoothstep(.32,.50,abs(p.x)));
        float alpha=fade*mix(.46*snow,.11*drift,ground);
        if(alpha<.008) discard;
        gl_FragColor=vec4(mix(vec3(.87,.92,.97),vec3(.56,.64,.75),night),alpha);
        #include <colorspace_fragment>
      }`,
  });
  const snow = new Points(geometry, material);
  snow.name = "Flurries and blowing snow";
  snow.frustumCulled = false;
  snow.onBeforeRender = (r) => {
    material.uniforms.time.value = reduce.matches
      ? 0
      : performance.now() * 0.001;
    material.uniforms.height.value = r.domElement.height;
  };
  return snow;
}
