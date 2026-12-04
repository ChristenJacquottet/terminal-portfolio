// Bake deck-space silhouettes from the same shipped meshes used up close.
// A preview has one draw per fitting, vertex colour, and no texture uploads.
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt } from "@gltf-transform/functions";
import {
  MeshoptDecoder,
  MeshoptEncoder,
  MeshoptSimplifier,
} from "meshoptimizer";
import { Matrix4, Vector3 } from "three";
import fs from "node:fs/promises";
import sharp from "sharp";

await Promise.all([
  MeshoptDecoder.ready,
  MeshoptEncoder.ready,
  MeshoptSimplifier.ready,
]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });
const out = new Document(),
  root = out.createScene(),
  buffer = out.createBuffer();
const finish = out
  .createMaterial("Distant fittings")
  .setDoubleSided(true)
  .setRoughnessFactor(0.8);
const base = "public/models/";
async function preview(key, path) {
  const input = await io.read(base + path);
  const xyz = [],
    rgb = [],
    indices = [],
    samples = new Map();
  for (const mat of input.getRoot().listMaterials()) {
    const tex = mat.getBaseColorTexture();
    if (tex && !samples.has(tex))
      samples.set(
        tex,
        await sharp(tex.getImage())
          .resize(96, 96, { fit: "fill" })
          .removeAlpha()
          .toColourspace("srgb")
          .raw()
          .toBuffer(),
      );
  }
  for (const node of input.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const name = node.getName(),
      bay = key.startsWith("bay-");
    if (
      bay &&
      (name.includes("proxy-") ||
        /^(galley-canisters|galley-kettle|galley-folded)__/.test(name) ||
        name === "galley-rack__paint")
    )
      continue;
    const matrix = new Matrix4().fromArray(node.getWorldMatrix());
    if (bay && /^(galley-rack|repair-galley-rack)__/.test(name))
      matrix.elements[14] += 0.175;
    if (key === "lod-ration") matrix.elements[14] += 0.175;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION"),
        col = prim.getAttribute("COLOR_0");
      if (!pos || prim.getMode() !== 4) continue;
      const paint = prim.getMaterial()?.getBaseColorFactor() ?? [1, 1, 1];
      const tex = samples.get(prim.getMaterial()?.getBaseColorTexture());
      const uv = prim.getAttribute("TEXCOORD_0");
      const points = new Float32Array(pos.getCount() * 3),
        v = new Vector3(),
        a = [];
      for (let i = 0; i < pos.getCount(); i++)
        v.fromArray(pos.getElement(i, a))
          .applyMatrix4(matrix)
          .toArray(points, 3 * i);
      const source = Uint32Array.from(
        prim.getIndices()?.getArray() ??
          Array.from({ length: pos.getCount() }, (_, i) => i),
      );
      const weld = MeshoptSimplifier.generatePositionRemap(points, 3);
      const [simple] = MeshoptSimplifier.simplify(
        source.map((i) => weld[i]),
        points,
        3,
        Math.max(3, Math.floor((source.length * 0.1) / 3) * 3),
        0.065,
        ["Prune", "Permissive"],
      );
      const remap = new Map();
      for (const i of simple) {
        if (!remap.has(i)) {
          remap.set(i, xyz.length / 3);
          xyz.push(points[3 * i], points[3 * i + 1], points[3 * i + 2]);
          const c = col ? col.getElement(i, []) : [1, 1, 1];
          const [u, v] = uv ? uv.getElement(i, []) : [0, 0];
          const pixel =
            3 *
            (Math.floor((v - Math.floor(v)) * 96) * 96 +
              Math.floor((u - Math.floor(u)) * 96));
          for (let k = 0; k < 3; k++) {
            const channel = tex ? (tex[pixel + k] / 255) ** 2.2 : 1;
            rgb.push(Math.round(255 * Math.min(1, channel * c[k] * paint[k])));
          }
        }
        indices.push(remap.get(i));
      }
    }
  }
  if (!indices.length) return;
  const attr = (type, array) =>
    out.createAccessor().setBuffer(buffer).setType(type).setArray(array);
  const prim = out
    .createPrimitive()
    .setAttribute("POSITION", attr("VEC3", new Float32Array(xyz)))
    .setAttribute(
      "COLOR_0",
      attr("VEC3", new Uint8Array(rgb)).setNormalized(true),
    )
    .setIndices(attr("SCALAR", new Uint32Array(indices)))
    .setMaterial(finish);
  root.addChild(
    out.createNode(key).setMesh(out.createMesh(key).addPrimitive(prim)),
  );
}
for (const f of await fs.readdir(base + "playable"))
  if (!["liner.glb", "sightlines.glb"].includes(f))
    await preview("bay-" + f.slice(0, -4), "playable/" + f);
const kits = new Map();
for (const dir of ["salvage/half", "realism/half"])
  for (const file of await fs.readdir(base + dir)) {
    const key = file.slice(0, -4).replace("cot-holster", "holster");
    if (key !== "recorder") kits.set(key, dir + "/" + file);
  }
for (const key of [
  "stores-airlock",
  "stores-bunk",
  "stores-mess",
  "stores-wash",
])
  kits.set(key, "salvage/" + key + ".glb");
kits.set("galley-kit", "realism/galley-phone.glb");
kits.set("signal-kit", "realism/signal-kit.glb");
for (const [key, path] of kits) await preview("lod-" + key, path);
await out.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(base + "playable/sightlines.glb", out);
