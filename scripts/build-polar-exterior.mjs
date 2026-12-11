/** Rebuild the North Texas sky, snow textures and winter reflection map. Run from the project root. */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { FloatType } from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

await import("./build-texas-sky.mjs");

const cache = "art/sources/polar-exterior";
const target = "public/textures";
const host = "https://dl.polyhaven.org/file/ph-assets";
await mkdir(cache, { recursive: true });

async function source(path, sha256) {
  const name = path.split("/").at(-1);
  const destination = join(cache, name);
  let bytes = await readFile(destination).catch(() => null);
  if (!bytes) {
    const result = await fetch(host + "/" + path);
    if (!result.ok) throw new Error(`HTTP ${result.status} downloading ${name}`);
    bytes = Buffer.from(await result.arrayBuffer());
  }
  if (createHash("sha256").update(bytes).digest("hex") !== sha256) {
    throw new Error(`Unexpected photographic source for ${name}`);
  }
  await writeFile(destination, bytes);
  return bytes;
}

const [hdr, diffuse, normal] = await Promise.all([
  source("HDRIs/hdr/1k/winter_lake_01_1k.hdr",
    "e16596357dc6db475181d227109e2deb505e180d381ab5ca38c05fcf872102d5"),
  source("Textures/jpg/1k/snow_02/snow_02_diff_1k.jpg",
    "523a4e69c90b96d787dd69b897f29a2b3761a017024405c60aa630d1e8e9009a"),
  source("Textures/jpg/1k/snow_02/snow_02_nor_gl_1k.jpg",
    "9495ec680616b8340e2cbecbd151bff84c690cfad4209e90cc98d2d0ba81f810"),
]);

// Feather the two ends of the authored panorama into a continuous longitude.
const {data:output,info:{width,height}} = await sharp('art/north-texas-winter-source.webp')
  .removeAlpha().raw().toBuffer({resolveWithObject:true});
const feather = Math.round(width*.034);
for(let y=0; y<height; y++){
  for(let x=0; x<feather; x++){
    const t=x/feather, weight=.5*(1-t*t*(3-2*t));
    const left=3*(y*width+x), right=3*((y+1)*width-1-x);
    for(let c=0;c<3;c++){
      const delta=(output[right+c]-output[left+c])*weight;
      output[left+c]=Math.round(output[left+c]+delta);
      output[right+c]=Math.round(output[right+c]-delta);
    }
  }
}

// Combine three orientations of the 2 m scan across a seamless 6 m patch.
// Rotate the normal vectors with their source UVs. The low-frequency drift
// masks break up the recurring scuffs in the photograph.
const tile = 768;
const decoded = await Promise.all([diffuse,normal].map(bytes =>
  sharp(bytes).resize(512,512).removeAlpha().raw().toBuffer()
));
const snowColor = Buffer.alloc(tile * tile * 3), snowNormal = Buffer.alloc(tile * tile * 3);
const wrap = n => ((Math.floor(n*512) % 512) + 512) % 512;
const tau = Math.PI * 2;
for (let y=0; y<tile; y++) {
  for (let x=0; x<tile; x++) {
    const u = x/tile, v = y/tile;
    const a = 3*u + .095*Math.sin(tau*(u+v)) + .06*Math.sin(tau*(2*v-u));
    const b = 3*v + .085*Math.cos(tau*(v-u)) + .06*Math.sin(tau*(u+2*v));
    const coordinates = [[a,b], [b+.32,-a+.19], [-a+.64,-b+.51]];
    const frost = .5 + .28*Math.cos(tau*(u-2*v)) + .19*Math.sin(tau*(u+3*v));
    const drift = .5 + .32*Math.sin(tau*(2*u+v)) + .15*Math.cos(tau*(u-3*v));
    const weights = [(1-frost)*(1-drift), frost*(1-drift), drift];
    let luminance = 0, nx = 0, ny = 0;
    for (let k=0; k<3; k++) {
      const i = 3*(wrap(coordinates[k][1])*512 + wrap(coordinates[k][0]));
      const w = weights[k];
      luminance += w * (.30*decoded[0][i] + .59*decoded[0][i+1] + .11*decoded[0][i+2]);
      const sx = decoded[1][i]/127.5-1, sy = decoded[1][i+1]/127.5-1;
      nx += w * [sx,-sy,-sx][k];
      ny += w * [sy,sx,-sy][k];
    }
    const i = 3*(y*tile+x);
    // Keep a hint of the scan's granular albedo. Most of the outdoor variation
    // comes from the surface normal changing under dusk or night illumination.
    const pale = 145 + .44*luminance;
    snowColor[i] = pale; snowColor[i+1] = pale+1; snowColor[i+2] = pale+2;
    snowNormal[i] = Math.round(127.5*(1+nx)); snowNormal[i+1] = Math.round(127.5*(1+ny));
    snowNormal[i+2] = Math.round(127.5*(1+Math.sqrt(Math.max(0,1-nx*nx-ny*ny))));
  }
}
// The sky's photographed radiance stays linear through resizing. Keep the
// true strength of the sun for angled glass and metal highlights.
const radiance = new HDRLoader().setDataType(FloatType).parse(hdr.buffer.slice(hdr.byteOffset,hdr.byteOffset+hdr.byteLength));
function reflectionMap(w) {
  const h = w/2, bytes = Buffer.alloc(w*h*4);
  for (let y=0; y<h; y++) {
    for (let x=0; x<w; x++) {
      const rgb = [0,0,0];
      for (let j=0; j<4; j++) for (let i=0; i<4; i++) {
        const v = (y+(j+.5)/4)/h;
        const py = Math.floor(radiance.height*(v<.5 ? v*.91 : .455+(v-.5)*1.09));
        const px = Math.floor(radiance.width*((x+(i+.5)/4)/w+.265))%radiance.width;
        const src = 4*(py*radiance.width+px);
        for(let c=0;c<3;c++) rgb[c]+=radiance.data[src+c]/16;
      }
      const exponent = Math.floor(Math.log2(Math.max(...rgb)))+1;
      const k = 4*(y*w+x);
      for(let c=0;c<3;c++) bytes[k+c]=Math.min(255,Math.round(rgb[c]*256/2**exponent));
      bytes[k+3] = 128+exponent;
    }
  }
  return Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`),bytes]);
}

for (const [path, panoramaWidth, snowWidth, hdrWidth] of [["",width,768,192],["half/",1024,384,128]]) {
  const dir = join(target,path);
  await mkdir(dir,{recursive:true});
  await Promise.all([
    writeFile(join(dir,"traverse-light.hdr"),reflectionMap(hdrWidth)),
    sharp(output,{raw:{width,height,channels:3}}).resize(panoramaWidth).webp({quality:path ? 64 : 69,effort:6}).toFile(join(dir,"north-texas.webp")),
    sharp(snowColor,{raw:{width:tile,height:tile,channels:3}}).resize(snowWidth).webp({quality:79,effort:6}).toFile(join(dir,"pack-snow.webp")),
    sharp(snowNormal,{raw:{width:tile,height:tile,channels:3}}).resize(snowWidth).webp({quality:82,effort:6}).toFile(join(dir,"pack-snow-normal.webp")),
  ]);
}
