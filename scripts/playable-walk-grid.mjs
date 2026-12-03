// Project the packed furniture between ankle and head height. Include narrow jambs
// and angled leaves, then sweep the player's horizontal radius over that footprint.
import fs from 'node:fs/promises';
import { Vector3, Matrix4 } from 'three';
export async function writeWalkGrid(packs) {
  const step = 0.025,
    xmin = -4.15,
    zmin = -1.95,
    cols = 336,
    rows = 156;
  const solid = new Uint8Array(rows * cols);
  function stamp(poly) {
    const points = poly.map((p) => [(p.x - xmin) / step, (p.z - zmin) / step]);
    // A crossed edge occupies a cell even for a vertical face with zero projected area.
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i],
        [xx, zz] = points[(i + 1) % points.length];
      const n = Math.max(1, Math.ceil(Math.hypot(xx - x, zz - z) * 2));
      for (let k = 0; k <= n; k++) {
        const col = Math.floor(x + ((xx - x) * k) / n),
          row = Math.floor(z + ((zz - z) * k) / n);
        if (col >= 0 && col < cols && row >= 0 && row < rows) solid[row * cols + col] = 1;
      }
    }
    const y0 = Math.max(0, Math.floor(Math.min(...points.map((p) => p[1])))),
      y1 = Math.min(rows - 1, Math.ceil(Math.max(...points.map((p) => p[1]))));
    for (let row = y0; row <= y1; row++) {
      const intersections = [];
      for (let i = 0; i < points.length; i++) {
        const [x, z] = points[i],
          [xx, zz] = points[(i + 1) % points.length];
        if (z > row + 0.5 !== zz > row + 0.5) intersections.push(x + ((xx - x) * (row + 0.5 - z)) / (zz - z));
      }
      if (intersections.length < 2) continue;
      const left = Math.max(0, Math.floor(Math.min(...intersections))),
        right = Math.min(cols - 1, Math.floor(Math.max(...intersections)));
      solid.fill(1, row * cols + left, row * cols + right + 1);
    }
  }
  function slice(poly, y, above) {
    const out = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length],
        keep = above ? a.y >= y : a.y <= y;
      if (keep) out.push(a);
      if (keep !== (above ? b.y >= y : b.y <= y)) out.push(a.clone().lerp(b, (y - a.y) / (b.y - a.y)));
    });
    return out;
  }
  for (const doc of packs.values())
    for (const node of doc.getRoot().listNodes()) {
      if (/^(deck|roof|before-|repair-wiring|repair-port|repair-starboard|six-mounts)/.test(node.getName())) continue;
      const matrix = new Matrix4().fromArray(node.getWorldMatrix());
      for (const prim of node.getMesh()?.listPrimitives() ?? []) {
        const pos = prim.getAttribute('POSITION');
        const coords = [];
        for (let i = 0; i < pos.getCount(); i++)
          coords.push(new Vector3().fromArray(pos.getElement(i, [])).applyMatrix4(matrix));
        const indices = prim.getIndices()?.getArray() ?? coords.map((_, i) => i);
        for (let i = 0; i < indices.length; i += 3) {
          const face = [coords[indices[i]], coords[indices[i + 1]], coords[indices[i + 2]]];
          const poly = slice(slice(face, 0.075, true), 1.74, false);
          if (poly.length >= 3) stamp(poly);
        }
      }
    }
  function box(x0, x1, z0, z1) {
    stamp(
      [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ].map(([x, z]) => new Vector3(x, 0, z)),
    );
  }
  box(-2.52, -0.48, -1.89, -0.912); // Oak desktop and both pedestals.
  box(-0.44, 0.247, -1.86, -1.2); // Loaded radio rack.
  box(-1.81, -1.36, -1.15, -0.76); // Chair tucked under keyboard.
  box(-1.36, 0.19, 1.29, 1.85); // Two-tier grow rack.
  const bits = Buffer.alloc((rows * cols) / 8),
    r = 0.17 / step;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      let hit = i < r || j < r || cols - i <= r || rows - j <= r;
      for (let dz = -Math.ceil(r); !hit && dz <= r; dz++) {
        const span = Math.floor(Math.sqrt(r * r - dz * dz));
        if (!Number.isFinite(span)) continue;
        for (let dx = -span; dx <= span; dx++)
          if (solid[(j + dz) * cols + i + dx]) {
            hit = true;
            break;
          }
      }
      if (hit) {
        const k = j * cols + i;
        bits[k >> 3] |= 1 << k % 8;
      }
    }
  await fs.writeFile(
    'src/playable-walk-grid.json',
    JSON.stringify({ xmin, zmin, step, cols, rows, bits: bits.toString('base64') }) + '\n',
  );
}
