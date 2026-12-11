import { Color, Vector3, type Material } from "three";

// Camera height and fog base are in the same world coordinates, both inside and on foot.
export const airShader = /* glsl */ `
  uniform float uFogSigma, uFogFalloff, uFogBase, uFogStart, uGust, uNight;
  uniform vec3 uFogScatter, uSunDir, uSunColor;
  float transmittance(vec3 eye, vec3 end) {
    vec3 ray = end - eye;
    float dist = length(ray);
    float path = max(0., dist - uFogStart);
    float y0 = max(0., eye.y + ray.y * min(1., uFogStart / max(dist,.001)) - uFogBase);
    float y1 = max(0., end.y - uFogBase);
    float a = (y1-y0) * uFogFalloff;
    float rho0 = exp(-y0*uFogFalloff);
    float column = abs(a) < .002 ? rho0*(1.-.5*a) : (rho0-exp(-y1*uFogFalloff))/a;
    return exp(-uFogSigma * path * column);
  }
  float hg(float g, float mu) {
    float d = 1.+g*g-2.*g*mu;
    return (1.-g*g) * inversesqrt(d)/d;
  }
  vec3 airlight(vec3 dir) {
    float mu = clamp(dot(dir,uSunDir),-1.,1.);
    float lobe = .035*hg(.68,mu) + .017*hg(-.32,mu);
    return uFogScatter + uSunColor*lobe;
  }
`;

const duskAir = new Color("#7a8799"),
  nightAir = new Color("#243146");
const duskSun = new Color("#d88a52"),
  moon = new Color("#64789a");

export function gustAt(seconds: number) {
  const wave = 0.5 - 0.5 * Math.cos((seconds * Math.PI) / 12);
  return wave * wave * (3 - 2 * wave);
}

export function prairieAtmos() {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const uniforms = {
    uFogSigma: { value: 0 },
    uFogFalloff: { value: 0.16 },
    uFogBase: { value: 0 },
    uFogStart: { value: 3 },
    uFogScatter: { value: duskAir.clone() },
    uSunDir: { value: new Vector3(-0.57, 0.07, -0.82).normalize() },
    uSunColor: { value: duskSun.clone() },
    uGust: { value: 0.45 },
    uNight: { value: 0 },
    time: { value: 0 },
    uWindOff: { value: 0 },
  };
  let last = 0,
    seconds = 0,
    wind = 0;
  function update(base: number, now = performance.now()) {
    const dt = last ? Math.min(0.1, Math.max(0, (now - last) / 1000)) : 0;
    last = now;
    if (!reduce.matches) {
      wind += (5 + 3 * gustAt(seconds + dt * 0.5)) * dt;
      seconds += dt;
    }
    const gust = reduce.matches ? 0.45 : gustAt(seconds);
    uniforms.uGust.value = gust;
    uniforms.uFogSigma.value = 3 / (900 - 250 * gust);
    uniforms.uFogBase.value = base;
    uniforms.time.value = reduce.matches ? 0 : seconds;
    uniforms.uWindOff.value = reduce.matches ? 3.7 : wind;
  }
  update(0);
  // Preserve existing paint, contact and cloud shaders as well as their cache identity.
  const patched = new WeakSet<Material>();
  function patch(mat: Material, mode: "surface" | "sky" | "skyline" = "surface") {
    if (patched.has(mat)) return;
    patched.add(mat);
    const original = mat.onBeforeCompile,
      key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + "/prairie/" + mode;
    mat.onBeforeCompile = function (shader, renderer) {
      original.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      const point =
        mode === "sky"
          ? "mat3(modelMatrix)*position"
          : "(modelMatrix*vec4(transformed,1.)).xyz";
      shader.vertexShader =
        "varying vec3 prairiePoint;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>\n prairiePoint = ${point};`,
        );
      let shade = `float tr = transmittance(cameraPosition,prairiePoint);
        ${mode === "skyline" ? "tr=max(tr,mix(.33,.64,smoothstep(2.,120.,prairiePoint.y-uFogBase)));" : ""}
        gl_FragColor.rgb = mix(airlight(normalize(prairiePoint-cameraPosition)),gl_FragColor.rgb,tr);`;
      if (mode === "sky")
        shade = `
        vec3 dir = normalize(prairiePoint);
        float altitude = smoothstep(0.,.58,max(dir.y,0.));
        vec3 zenith = mix(vec3(.058,.084,.133),vec3(.007,.012,.025),uNight);
        float cloud = clamp(dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722)),0.,1.);
        gl_FragColor.rgb = mix(airlight(dir),zenith*(.48+cloud*1.1),altitude);
      `;
      shader.fragmentShader =
        airShader +
        "\nvarying vec3 prairiePoint;\n" +
        shader.fragmentShader.replace(
          "#include <tonemapping_fragment>",
          shade + "\n#include <tonemapping_fragment>",
        );
    };
    mat.needsUpdate = true;
  }
  function blend(k: number) {
    uniforms.uNight.value = k;
    uniforms.uFogScatter.value.copy(duskAir).lerp(nightAir, k);
    uniforms.uSunColor.value.copy(duskSun).lerp(moon, k);
  }
  return { uniforms, update, blend, patch };
}

export type PrairieAtmos = ReturnType<typeof prairieAtmos>;
