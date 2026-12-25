import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping,
} from "three";

// The surfaces the field suit is cut from. Each is one layer of a single small array texture made
// here in code, so the whole outfit costs one bind and two fetches, and nothing is downloaded.
export const SURFACES = { canvas: 0, leather: 1, knit: 2, smooth: 3 } as const;
export type ClothSurface = keyof typeof SURFACES;

/** One repeat of the pattern, in the millimetres the suit is sewn in. */
export const TILE_MM = 64;
const SIZE = 256;

function weave() {
  const count = Object.keys(SURFACES).length;
  const texels = new Uint8Array(SIZE * SIZE * 4 * count);
  let seed = 1958;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const speckle = Float32Array.from({ length: SIZE * SIZE }, random);

  // 44 yarns to the tile. Slubs make some of them stand a little proud.
  const YARNS = 44;
  const warp = Array.from({ length: YARNS }, () => .74 + .26 * random());
  const weft = Array.from({ length: YARNS }, () => .74 + .26 * random());
  function canvas(x: number, y: number) {
    const u = x / SIZE * YARNS, v = y / SIZE * YARNS;
    const i = Math.floor(u), j = Math.floor(v);
    const across = Math.sin(Math.PI * (u - i)), along = Math.sin(Math.PI * (v - j));
    const over = (i + j) % 2 === 0;
    return (over ? warp[i] * across * (.55 + .45 * along) : weft[j] * along * (.55 + .45 * across)) * .92 + .04;
  }

  // Pebbled hide: distance to the borders of a jittered cell grid that wraps with the tile.
  const CELLS = 30;
  const pebbles = Array.from({ length: CELLS * CELLS }, () => [random(), random(), random()]);
  function leather(x: number, y: number) {
    const u = x / SIZE * CELLS, v = y / SIZE * CELLS;
    const i = Math.floor(u), j = Math.floor(v);
    let near = 9, next = 9, dome = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const cell = pebbles[(j + b + CELLS) % CELLS * CELLS + (i + a + CELLS) % CELLS];
      const d = Math.hypot(i + a + cell[0] - u, j + b + cell[1] - v);
      if (d < near) { next = near; near = d; dome = cell[2]; }
      else if (d < next) next = d;
    }
    const crease = Math.min(1, (next - near) * 2.1);
    return .2 + crease * (2 - crease) * (.4 + .36 * dome);
  }

  // Two-by-two rib. The stitches lean alternately along each wale.
  function knit(x: number, y: number) {
    const wale = Math.abs(Math.sin(Math.PI * 16 * x / SIZE));
    const stitch = .5 + .5 * Math.sin(2 * Math.PI * (22 * y / SIZE + .32 * Math.cos(2 * Math.PI * 16 * x / SIZE)));
    return .08 + wale * (.5 + .36 * stitch);
  }

  // Smooth rubber and brass. Its shade is soft tiling noise, which also serves
  // at a larger scale as the fading and handling wear on every other surface.
  const patches = Float32Array.from({ length: 64 }, random);
  function smooth(x: number, y: number) {
    let sum = 0;
    for (const cells of [4, 8]) {
      const u = x / SIZE * cells, v = y / SIZE * cells, i = Math.floor(u), j = Math.floor(v);
      const a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
      const at = (m: number, n: number) => patches[(n % cells * 8 + m % cells) % 64];
      sum += ((at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q) * 2.6 / cells;
    }
    return sum;
  }

  const kinds = [
    { height: canvas, fuzz: .2, relief: 1.1, shade: .62, rough: .9, polish: .1 },
    { height: leather, fuzz: .1, relief: 1.15, shade: .5, rough: .7, polish: .34 },
    { height: knit, fuzz: .2, relief: 1.7, shade: .8, rough: .96, polish: .03 },
    { height: smooth, fuzz: .05, relief: .8, shade: 1, rough: .58, polish: .06 },
  ];
  const height = new Float32Array(SIZE * SIZE);
  kinds.forEach((kind, layer) => {
    let mean = 0;
    for (let i = 0; i < height.length; i++) {
      mean += height[i] = kind.height(i % SIZE + .5, Math.floor(i / SIZE) + .5) + kind.fuzz * (speckle[i] - .5);
    }
    mean /= height.length;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const at = y * SIZE + x;
      const dx = height[y * SIZE + (x + 1) % SIZE] - height[y * SIZE + (x + SIZE - 1) % SIZE];
      const dy = height[(y + 1) % SIZE * SIZE + x] - height[(y + SIZE - 1) % SIZE * SIZE + x];
      // A slope pair, the relief centred so a mip never shifts the dye, and the roughness.
      const o = (layer * SIZE * SIZE + at) * 4;
      texels[o] = 127.5 - 127 * Math.max(-1, Math.min(1, dx * kind.relief));
      texels[o + 1] = 127.5 - 127 * Math.max(-1, Math.min(1, dy * kind.relief));
      texels[o + 2] = 255 * Math.max(0, Math.min(1, .5 + kind.shade * (height[at] - mean)));
      texels[o + 3] = 255 * Math.max(0, Math.min(1, kind.rough - kind.polish * (height[at] - mean)));
    }
  });
  const map = new DataArrayTexture(texels, SIZE, SIZE, count);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

let shared: DataArrayTexture | undefined;
/** The one fabric swatch both the boarding glove and the suit are cut from. */
export const fabric = () => shared ??= weave();

/** Vertex-dyed cloth. `cloth` carries the pattern position in tiles and the surface layer. */
export function clothMaterial() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .84 });
  material.onBeforeCompile = shader => {
    shader.uniforms.fabric = { value: fabric() };
    shader.vertexShader = "attribute vec3 cloth;\nvarying vec3 vCloth;\n" + shader.vertexShader
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n vCloth = cloth;");
    shader.fragmentShader = "uniform highp sampler2DArray fabric;\nvarying vec3 vCloth;\n" + shader.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        float bolt = floor(vCloth.z + .5);
        vec4 thread = texture(fabric, vec3(vCloth.xy, bolt));
        float worn = texture(fabric, vec3(vCloth.yx * .23, ${SURFACES.smooth}.)).b - .5;
        diffuseColor.rgb *= (.46 + 1.08 * thread.b) * (1. + .5 * worn);`)
      .replace("#include <roughnessmap_fragment>", `
        float roughnessFactor = clamp(thread.a - .2 * worn, .3, 1.);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 alongX = dFdx(-vViewPosition), alongY = dFdy(-vViewPosition);
        vec2 clothX = dFdx(vCloth.xy), clothY = dFdy(vCloth.xy);
        vec3 acrossY = cross(alongY, normal), acrossX = cross(normal, alongX);
        vec3 weft = acrossY * clothX.x + acrossX * clothY.x;
        vec3 warp = acrossY * clothX.y + acrossX * clothY.y;
        float bias = max(dot(weft, weft), dot(warp, warp));
        vec2 slope = thread.xy * 2. - 1.;
        if (bias > 0.) normal = normalize(normal + (weft * slope.x + warp * slope.y) * inversesqrt(bias));`);
  };
  return material;
}
