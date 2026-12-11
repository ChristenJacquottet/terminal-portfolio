// Cut the playable boarding aperture without changing the historical exhibit mesh.
// Clip crossing triangles in their authored vertex space, interpolating UVs, normals and AO.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { compactPrimitive, getBounds, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { Matrix4, Vector3 } from "three";

function cutPrimitive(prim, matrix, planes) {
  const position = prim.getAttribute("POSITION");
  const pts = Array.from({ length: position.getCount() }, (_, i) =>
    new Vector3().fromArray(position.getElement(i, [])).applyMatrix4(matrix).toArray(),
  );
  const indices = prim.getIndices().getArray(),
    output = [],
    splits = [];
  const intersect = (a, b, t) => {
    const v = pts[a].map((x, i) => x + t * (pts[b][i] - x));
    splits.push([a, b, t]);
    return pts.push(v) - 1;
  };
  const emit = (polygon) => {
    for (let i = 1; i + 1 < polygon.length; i++) output.push(polygon[0], polygon[i], polygon[i + 1]);
  };
  let changed = false;
  for (let i = 0; i < indices.length; i += 3) {
    let poly = Array.from(indices.subarray(i, i + 3));
    if (planes.some(([axis, edge, sign]) => poly.every((j) => (pts[j][axis] - edge) * sign < 0))) {
      output.push(...poly);
      continue;
    }
    changed = true;
    for (const [axis, edge, sign] of planes) {
      if (!poly.length) break;
      const outside = [],
        inside = [];
      let a = poly.at(-1),
        da = (pts[a][axis] - edge) * sign;
      for (const b of poly) {
        const db = (pts[b][axis] - edge) * sign;
        if (da * db < 0) {
          const j = intersect(a, b, da / (da - db));
          inside.push(j);
          outside.push(j);
        }
        if (db >= 0) inside.push(b);
        if (db <= 0) outside.push(b);
        a = b;
        da = db;
      }
      if (outside.length && poly.some((j) => (pts[j][axis] - edge) * sign < 0)) emit(outside);
      poly = inside;
    }
  }
  if (!changed) return;
  for (const name of prim.listSemantics()) {
    const attr = prim.getAttribute(name),
      raw = attr.getArray(),
      n = attr.getElementSize();
    const data = new raw.constructor(raw.length + splits.length * n);
    data.set(raw);
    const copy = attr.clone().setArray(data);
    splits.forEach(([a, b, t], i) => {
      const from = copy.getElement(a, []),
        to = copy.getElement(b, []);
      copy.setElement(
        attr.getCount() + i,
        from.map((x, j) => x + t * (to[j] - x)),
      );
    });
    prim.setAttribute(name, copy);
  }
  prim.setIndices(prim.getIndices().clone().setArray(new Uint32Array(output)));
  compactPrimitive(prim);
}

export function boardingAperture(doc, exterior = false) {
  const frame = new Matrix4();
  let floor = 0;
  if (exterior) {
    // Identical registration to crawler-exterior: rotate, scale to 8.50 m, ground and center.
    const { min, max } = getBounds(doc.getRoot().listScenes()[0]);
    const scale = 8.5 / (max[2] - min[2]);
    frame
      .makeTranslation((scale * (min[2] + max[2])) / 2, -scale * min[1], (-scale * (min[0] + max[0])) / 2)
      .multiply(new Matrix4().makeScale(scale, scale, scale))
      .multiply(new Matrix4().makeRotationY(-Math.PI / 2));
    floor = 2.04;
  }
  const planes = [
    [2, 1.78, 1],
    [0, 2.943, 1],
    [0, 3.847, -1],
    [1, floor + 0.041, 1],
    [1, floor + 1.857, -1],
  ];
  for (const node of doc.getRoot().listNodes()) {
    if (!exterior && !node.getName().startsWith("side-port__")) continue;
    const matrix = frame.clone().multiply(new Matrix4().fromArray(node.getWorldMatrix()));
    for (const prim of node.getMesh()?.listPrimitives() ?? []) cutPrimitive(prim, matrix, planes);
  }
}

export async function buildBoardingHull() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });
  const doc = await io.read("public/models/kharkovchanka.glb");
  boardingAperture(doc, true);
  await doc.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: "high" }));
  await io.write("public/models/boarding-hull.glb", doc);
}
