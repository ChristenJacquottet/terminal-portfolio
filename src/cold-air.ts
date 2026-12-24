import {
  AddEquation, BufferGeometry, Color, CustomBlending, Float32BufferAttribute, Mesh, OneFactor, ShaderMaterial,
  ZeroFactor,
} from "three";
import { hull } from "./hull-layout";
import type { PrairieAtmos } from "./prairie-atmos";

// Light caught in the cold air: a short shaft off each porthole, and the spill through the aft hatch
// while it stands open. Each is a few soft cards parallel to the hull side, one additive draw with no
// texture and no extra pass. They write no alpha, so the live terminal behind the CRT glass is
// untouched, and nothing here asks for a frame: the slow curl moves only when one is drawn anyway.
type Card = [x: number, y: number, z: number, halfWidth: number, halfHeight: number, strength: number];

// Added after the tone map, so these are display values rather than lit colours.
const COLD = { dusk: new Color(.68, .82, .95), night: new Color(.32, .47, .8) };
const WARM = { dusk: new Color(1, .68, .4), night: new Color(1, .6, .3) };

function haze(air: PrairieAtmos, cards: Card[], round: boolean, tint: typeof COLD) {
  const positions: number[] = [], corners: number[] = [], sizes: number[] = [], faces: number[] = [];
  for (const [x, y, z, w, h, strength] of cards) {
    const start = positions.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      positions.push(x, y, z);
      corners.push(u, v);
      sizes.push(w, h, strength);
    }
    faces.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(faces);
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("corner", new Float32BufferAttribute(corners, 2));
  geometry.setAttribute("size", new Float32BufferAttribute(sizes, 3));
  const amount = { value: 1 };
  const material = new ShaderMaterial({
    uniforms: {
      uNight: air.uniforms.uNight, time: air.uniforms.time, amount,
      dusk: { value: tint.dusk }, night: { value: tint.night }, round: { value: round ? 1 : 0 },
    },
    transparent: true, depthWrite: false, side: 2, forceSinglePass: true, toneMapped: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
    blendEquationAlpha: AddEquation, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    vertexShader: /* glsl */ `
      attribute vec2 corner; attribute vec3 size;
      varying vec2 at, drift; varying float strength, depth;
      void main() {
        vec4 centre = modelViewMatrix * vec4(position, 1.);
        vec4 mv = modelViewMatrix * vec4(position + vec3(corner * size.xy, 0.), 1.);
        gl_Position = projectionMatrix * mv;
        at = corner;
        drift = position.xy + corner * size.xy + position.z * 1.7;
        depth = -mv.z;
        // A card seen edge on would show as a line. Let the others carry the volume.
        strength = size.z * smoothstep(.08, .5, abs(dot(normalize(centre.xyz), normalMatrix * vec3(0., 0., 1.))));
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight, time, amount, round;
      uniform vec3 dusk, night;
      varying vec2 at, drift; varying float strength, depth;
      void main() {
        float disc = 1. - smoothstep(0., 1., length(at));
        vec2 edge = 1. - smoothstep(.2, 1., abs(at));
        float shape = mix(edge.x * edge.y * (.72 - .4 * at.y), disc * disc, round);
        // The bleed gathers around the opening and leaves the view through it clear.
        shape *= mix(.45, 1.25, smoothstep(.1, .62, length(at)));
        float curl = .84 + .16 * sin(drift.x * 6. + .19 * time + 2.2 * sin(drift.y * 4.3 - .13 * time));
        // Thin out before the eye passes through.
        float glow = strength * shape * curl * smoothstep(.1, .8, depth) * amount;
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
        gl_FragColor = vec4(max(mix(dusk, night, uNight) * glow + grain * min(glow, 1. / 255.), 0.), 0.);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.raycast = () => {};
  return { mesh, amount };
}

/** A shaft leaning in and down from every porthole. The hatch keeps its own glass. */
export function portholeAir(air: PrairieAtmos) {
  const y = hull.portHeight - hull.deck, cards: Card[] = [];
  for (const x of hull.ports) for (const side of [-1, 1]) {
    if (x === hull.ports[3] && side === 1) continue;
    for (const [into, spread, strength] of [[.03, 1.7, .08], [.12, 1.75, .065], [.22, 1.85, .05], [.34, 2, .035]]) {
      const radius = hull.portRadius * spread;
      cards.push([x + .22 * into, y - .8 * into, side * (hull.innerHalfWidth - into), radius, radius, strength]);
    }
  }
  const { mesh } = haze(air, cards, true, COLD);
  mesh.name = "Porthole cold light";
  return mesh;
}

/** The open aft hatch: prairie air rolling in over the sill, or from outside the cabin's warm light. */
export function hatchAir(air: PrairieAtmos, outside = false) {
  const x = hull.ports[3];
  // Outside, every card fades out just short of the open leaf, so none of them cuts a line across it.
  const cards: Card[] = outside
    ? [[x - .135, 1.02, 2.06, .46, 1.1, .17], [x - .15, .96, 2.24, .585, 1.16, .13], [x - .165, .88, 2.5, .77, 1.2, .1], [x - .18, .78, 2.84, 1.015, 1.24, .065]]
    : [[x, .92, 1.9, .86, 1.24, .1], [x, .82, 1.72, .98, 1.18, .09], [x, .68, 1.5, 1.1, 1.08, .08], [x, .5, 1.24, 1.2, .94, .07], [x, .32, .94, 1.25, .78, .06]];
  const { mesh, amount } = haze(air, cards, false, outside ? WARM : COLD);
  mesh.name = outside ? "Hatch lamplight" : "Hatch cold air";
  return {
    mesh,
    /** Follows the leaf. Shut, it isn't drawn at all. */
    open(k: number) {
      mesh.visible = k > .001;
      amount.value = Math.min(1, Math.max(0, k));
    },
  };
}
