// Build playable-only assets with the Basis Universal encoder (basisu 1.16.3).
// Set BASISU to the executable path. Original GLBs remain the editing and fallback sources.
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

const work = await fs.mkdtemp(path.join(tmpdir(), "crawler-basis-"));
const out = "public/cabin-gpu";
const hullOnly = process.argv.includes("--hull-only");
await fs.mkdir(out, { recursive: true });
const memo = new Map();
async function encode(bytes, srgb, detailed, maxSize = 4096) {
  const key = createHash("sha256")
    .update(bytes)
    .update(String(srgb) + detailed + maxSize)
    .digest("hex");
  if (memo.has(key)) return memo.get(key);
  const input = path.join(work, "image.png"),
    output = path.join(work, "image.ktx2");
  await sharp(bytes).resize({width:maxSize,height:maxSize,fit:"inside",withoutEnlargement:true}).png().toFile(input);
  execFileSync(
    process.env.BASISU || "basisu",
    [
      "-ktx2",
      "-mipmap",
      "-max_threads",
      "4",
      ...(srgb ? [] : ["-linear", "-mip_linear"]),
      ...(detailed
        ? ["-uastc", "-uastc_level", "2", "-uastc_rdo_l", "2.5"]
        : ["-q", "135", "-comp_level", "3"]),
      "-file",
      input,
      "-output_file",
      output,
    ],
    { stdio: "pipe" },
  );
  const result = await fs.readFile(output);
  memo.set(key, result);
  return result;
}

async function pack(name, limited = false) {
  const glb = await fs.readFile("public/models/" + name + ".glb");
  const jsonEnd = 20 + glb.readUInt32LE(12);
  const doc = JSON.parse(glb.subarray(20, jsonEnd)),
    bin = glb.subarray(jsonEnd + 8);
  const usedMaterials = new Set();
  function visit(index) {
    const node = doc.nodes[index];
    for (const primitive of doc.meshes[node.mesh]?.primitives ?? [])
      usedMaterials.add(primitive.material);
    node.children?.forEach(visit);
  }
  for (const scene of doc.scenes) scene.nodes?.forEach(visit);
  const sampled = new Set(),
    color = new Set(),
    normal = new Set();
  for (const index of usedMaterials) {
    const m = doc.materials[index];
    for (const texture of [
      m.normalTexture,
      m.emissiveTexture,
      m.occlusionTexture,
      m.pbrMetallicRoughness?.baseColorTexture,
      m.pbrMetallicRoughness?.metallicRoughnessTexture,
    ]) {
      if (texture) sampled.add(texture.index);
    }
    for (const entry of [
      m.pbrMetallicRoughness?.baseColorTexture,
      m.emissiveTexture,
    ])
      if (entry) color.add(entry.index);
    if (m.normalTexture) normal.add(m.normalTexture.index);
  }
  const candidates = [];
  const replacements = [];
  for (const [i, img] of doc.images.entries()) {
    const view = doc.bufferViews[img.bufferView],
      start = view.byteOffset || 0;
    const bytes = bin.subarray(start, start + view.byteLength);
    const { width, height } = await sharp(bytes).metadata();
    // Tiny masks cost more to transcode than they save; the meter edits its dial with Canvas2D.
    if (
      width * height < (name.endsWith("galley-phone") ? 128 : 512) ** 2 ||
      width % 4 ||
      height % 4 ||
      /retro_multimeter_baseColor/i.test(img.name)
    )
      continue;
    const slots = doc.textures
      .map((t, k) =>
        (t.extensions?.EXT_texture_webp?.source ?? t.source) === i ? k : -1,
      )
      .filter((k) => k >= 0);
    if (!slots.some((k) => sampled.has(k))) continue;
    const hero = /walkman|apple.?ii|oak[_ -]/i.test(img.name);
    const hullPaint = name === "boarding-hull" && slots.some(k => color.has(k));
    const resolution = hullPaint ? (limited ? 1024 : 2048)
      : hero ? 1024 : slots.some(k => normal.has(k)) ? (limited ? 256 : 384) : limited ? 512 : 1024;
    const data = await encode(
      bytes,
      slots.some((k) => color.has(k)),
      hero || slots.some((k) => normal.has(k)),
      resolution,
    );
    candidates.push({
      i,
      slots,
      img,
      view,
      start,
      data,
    });
  }
  // Both tiers stay GPU compressed. Only sampling density changes on a handset.
  for (const { i, slots, img, view, start, data } of candidates) {
    for (const k of slots) {
      const t = doc.textures[k];
      t.extensions ??= {};
      delete t.extensions.EXT_texture_webp;
      delete t.source;
      t.extensions.KHR_texture_basisu = { source: i };
    }
    replacements.push({ start, end: start + view.byteLength, data });
    img.mimeType = "image/ktx2";
    view.byteLength = data.length;
  }
  if (!replacements.length) return;
  // Keep the original meshopt streams byte-for-byte, relocating their offsets along with ordinary views.
  replacements.sort((a, b) => a.start - b.start);
  const chunks = [];
  let cursor = 0,
    delta = 0;
  for (const r of replacements) {
    chunks.push(bin.subarray(cursor, r.start), r.data);
    const padding = (r.end - r.start - r.data.length) % 4;
    const pad = (padding + 4) % 4;
    chunks.push(Buffer.alloc(pad));
    delta += r.data.length + pad - (r.end - r.start);
    r.shift = delta;
    cursor = r.end;
  }
  chunks.push(bin.subarray(cursor));
  function relocate(v) {
    if (!v || v.buffer !== 0) return;
    const offset = v.byteOffset ?? 0;
    const last = replacements.findLast((r) => r.end <= offset);
    if (last) v.byteOffset = offset + last.shift;
  }
  for (const v of doc.bufferViews) {
    relocate(v);
    relocate(v.extensions?.EXT_meshopt_compression);
  }
  doc.buffers[0].byteLength += delta;
  for (const k of ["extensionsUsed", "extensionsRequired"])
    doc[k] = [...new Set([...(doc[k] ?? []), "KHR_texture_basisu"])];
  const json = Buffer.from(JSON.stringify(doc));
  const jsonSize = (json.length + 3) & ~3;
  const binary = Buffer.concat(chunks);
  const head = Buffer.alloc(20);
  glb.copy(head, 0, 0, 20);
  head.writeUInt32LE(28 + jsonSize + binary.length, 8);
  head.writeUInt32LE(jsonSize, 12);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(binary.length);
  binHead.write("BIN\0", 4);
  await fs.writeFile(
    path.join(out, limited ? "lite" : "", path.basename(name) + ".glb"),
    Buffer.concat([
      head,
      json,
      Buffer.alloc(jsonSize - json.length, 32),
      binHead,
      binary,
    ]),
  );
  console.log(name, replacements.length, "compressed images");
}
try {
  await fs.mkdir(path.join(out, "lite"), { recursive: true });
  for (const name of ["bench", "fittings", "realism/galley", "boarding-hull"]) {
    if(hullOnly && name !== "boarding-hull") continue;
    if(process.argv.includes("--galley-only") && name!=="realism/galley")continue;
    await pack(name);
    await pack(name === "realism/galley" ? "realism/galley-phone" : name, true);
  }
  if (!hullOnly && !process.argv.includes("--models-only")) for (const dir of ["", "half/", "realism/", "realism/half/"]) {
    await fs.mkdir(out + "/" + dir, { recursive: true });
    for (const f of await fs.readdir("public/textures/" + dir)) {
      if (
        !/^(cabin-enamel|field-(canvas|rubber|steel|timber)|hide|paper)-(color|response|normal)\.webp$/.test(
          f,
        )
      )
        continue;
      const bytes = await fs.readFile("public/textures/" + dir + f);
      await fs.writeFile(
        out + "/" + dir + f.replace(".webp", ".ktx2"),
        await encode(
          bytes,
          f.endsWith("color.webp"),
          f.endsWith("normal.webp"),
        ),
      );
    }
  }
  for (const f of ["basis_transcoder.js", "basis_transcoder.wasm", "README.md"])
    await fs.copyFile(
      "node_modules/three/examples/jsm/libs/basis/" + f,
      out + "/" + f,
    );
} finally {
  await fs.rm(work, { recursive: true, force: true });
}
