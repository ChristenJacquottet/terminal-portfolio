// Fetch the two CC0 Poly Haven originals into an offline cache, close the meter
// case for travel, and pack the outfitted service rack in metres (Y up).
// node scripts/build-service-cargo.mjs <source-cache>
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
import { copyToDocument, dedup, flatten, join, meshopt, prune, simplify, unpartition, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { encodeWebp } from "./props-budget.mjs";

const cache = process.argv[2];
if (!cache) throw new Error("Supply a directory for original Poly Haven assets.");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const cargo = new Document();
const rack = cargo.createScene("Relay Six handover rack");
const phoneMaps = new Map();

async function acquire(id) {
  const dir = path.join(cache, id);
  const options = { headers: { "User-Agent": "Relay 23 service cargo build" } };
  const response = await fetch("https://api.polyhaven.com/files/" + id, options);
  if (!response.ok) throw new Error("Missing Poly Haven manifest: " + id);
  const manifest = (await response.json()).gltf["1k"].gltf;
  const files = { [id + ".gltf"]: manifest, ...manifest.include };
  for (const [name, file] of Object.entries(files)) {
    const dest = path.join(dir, name);
    const hash = bytes => createHash("md5").update(bytes).digest("hex");
    const saved = await fs.readFile(dest).catch(() => null);
    if (saved && hash(saved) === file.md5) continue;
    const data = await fetch(file.url, options);
    if (!data.ok) throw new Error("Failed to download " + name);
    const bytes = Buffer.from(await data.arrayBuffer());
    if (hash(bytes) !== file.md5) throw new Error("Checksum mismatch: " + name);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, bytes);
  }
  return io.read(path.join(dir, id + ".gltf"));
}

for (const id of ["metal_jerrycan", "metal_toolbox"]) {
  const doc = await acquire(id);
  const root = doc.getRoot();
  if (id === "metal_toolbox") {
    // Source ships with its lid open and a removable insert resting high.
    root.listNodes().find(n => n.getName() === "metal_toolbox_lid").setRotation([0, 0, 0, 1]);
    root.listNodes().find(n => n.getName() === "metal_toolbox_tray").dispose();
  }
  // At the case and can's native size the error limit is about 1.1 mm.
  await doc.transform(flatten(), join(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.22, error: 0.0025 }), dedup(), prune());
  for (const tex of root.listTextures()) {
    const isColor = root.listMaterials().some(m => m.getBaseColorTexture() === tex);
    const isResponse = root.listMaterials().some(m => m.getMetallicRoughnessTexture() === tex);
    const original = tex.getImage();
    const name = id + (isColor ? "-color" : isResponse ? "-response" : "-normal");
    phoneMaps.set(name, await encodeWebp(original, 256, isColor ? 83 : 86));
    tex.setName(name).setURI("").setImage(await encodeWebp(original, isResponse ? 256 : 512, isColor ? 84 : 88)).setMimeType("image/webp");
  }
  const children = root.listScenes()[0].listChildren();
  const copied = copyToDocument(cargo, doc, children);
  const prop = cargo.createNode(id);
  for (const child of children) prop.addChild(copied.get(child));
  rack.addChild(prop);
  if (id === "metal_jerrycan") {
    prop.setTranslation([3.971, 0.154, 2.244]);
    const second = cargo.createNode("Second can, filler outboard").setTranslation([3.973, 0.154, 2.465]).setRotation([0, 1, 0, 0]);
    for (const node of prop.listChildren()) {
      second.addChild(cargo.createNode().setMesh(node.getMesh()).setMatrix(node.getMatrix()));
    }
    rack.addChild(second);
  } else {
    const q = Math.sqrt(0.5);
    prop.setTranslation([4.015, 0.669, 2.36]).setRotation([0, -q, 0, q]);
  }
}
cargo.createExtension(EXTTextureWebP).setRequired(true);
await cargo.transform(unpartition(), dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
await io.write("public/models/relay-cargo.glb", cargo);
for (const texture of cargo.getRoot().listTextures()) texture.setImage(phoneMaps.get(texture.getName()));
await io.write("public/models/relay-cargo-small.glb", cargo);
