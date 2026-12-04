// Rebuild the sky-only plate from the CC0 Poly Haven winter_lake_01 photograph.
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { FloatType } from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
const filename = "winter_lake_01_4k.hdr";
const cache = "art/sources/polar-exterior/" + filename;
const bytes = await fs.readFile(cache).catch(async () => {
  const res = await fetch(
    "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/" + filename,
  );
  if (!res.ok) throw new Error("Sky source unavailable: " + res.status);
  return Buffer.from(await res.arrayBuffer());
});
if (
  createHash("sha256").update(bytes).digest("hex") !==
  "60728398cc2f5fd33b43ffdf38d1094abafdd6af794bc50daa49277b60d87037"
)
  throw new Error("Sky source changed");
const { width, height, data } = new HDRLoader()
  .setDataType(FloatType)
  .parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
const pixels = Buffer.alloc(width * height * 3);
for (let y = 0; y < height; y++) {
  const v = y / height,
    row = Math.min(Math.floor(height * 0.418), Math.floor(y * 0.84));
  const t = Math.min(1, Math.max(0, (0.505 - v) / 0.042)),
    weight = t * t * (3 - 2 * t);
  for (let x = 0; x < width; x++) {
    const j = 4 * (row * width + x);
    for (let c = 0; c < 3; c++) {
      const radiance = Math.max(0, data[j + c]);
      const cloud =
        255 *
        Math.pow(radiance / (0.63 + radiance), 1 / 2.1) *
        [0.88, 0.89, 0.96][c];
      pixels[3 * (y * width + x) + c] = Math.round(
        weight * cloud + (1 - weight) * [163, 176, 193][c],
      );
    }
  }
}
const image = sharp(pixels, { raw: { width, height, channels: 3 } });
await image
  .clone()
  .webp({ quality: 86 })
  .toFile("public/textures/prairie-sky.webp");
const dir = await fs.mkdtemp(path.join(tmpdir(), "prairie-sky-"));
try {
  const png = path.join(dir, "sky.png");
  // The lower 992 rows are identical haze. Crop them before the GPU upload
  // without resampling a single sky texel. Flip after extracting (Sharp applies
  // its orientation transforms before extracts in a shared pipeline).
  const upper = await image
    .clone()
    .extract({ left: 0, top: 0, width, height: 1056 })
    .png()
    .toBuffer();
  await sharp(upper).flip().png().toFile(png);
  execFileSync(
    process.env.BASISU || "basisu",
    [
      "-ktx2",
      "-q",
      "195",
      "-mipmap",
      "-file",
      png,
      "-output_file",
      "public/cabin-gpu/prairie-sky.ktx2",
    ],
    { stdio: "pipe" },
  );
} finally {
  await fs.rm(dir, { recursive: true, force: true });
}
