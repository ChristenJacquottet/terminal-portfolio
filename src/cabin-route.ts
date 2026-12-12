// The way across the cabin on foot, for camera moves that should walk the aisle rather than cut
// through a bulkhead (sitting back down from the far end, crossing to the aft hatch). It reads the
// same mask the walking controls collide with (cabin-walk.ts), so a route is always walkable.
import { clearToStand } from "./cabin-walk";

/** A point on the deck: world x, and z measured from the desk wall (what `clearToStand` takes). */
export type Spot = { x: number; z: number };

const STEP = 0.05;
const REACH = 9; // metres each way from the start: the whole hull
const GRID_SIZE = Math.ceil((2 * REACH) / STEP);
const cameBuf = new Int32Array(GRID_SIZE * GRID_SIZE);
const queueBuf = new Int32Array(GRID_SIZE * GRID_SIZE);

const sight = (a: Spot, b: Spot) => {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.02));
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    if (!clearToStand(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k)) return false;
  }
  return true;
};

/** The nearest standable spot to `p` (itself, usually), or null if there is none within arm's reach. */
function nearest(p: Spot): Spot | null {
  if (clearToStand(p.x, p.z)) return p;
  for (let r = STEP; r <= 0.8; r += STEP) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const q = { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r };
      if (clearToStand(q.x, q.z)) return q;
    }
  }
  return null;
}

/**
 * Corner points from `from` to `to` over the walkable deck, both ends included, or null when the
 * two are not connected. Breadth-first over a 5 cm lattice, then pulled taut and its corners eased.
 */
export function cabinRoute(from: Spot, to: Spot): Spot[] | null {
  const a = nearest(from);
  const b = nearest(to);
  if (!a || !b) return null;
  if (sight(a, b)) return [a, b];

  const size = GRID_SIZE;
  const cell = (p: Spot) => Math.round((p.z - a.z) / STEP + size / 2) * size + Math.round((p.x - a.x) / STEP + size / 2);
  const spot = (i: number): Spot => ({ x: a.x + ((i % size) - size / 2) * STEP, z: a.z + (Math.floor(i / size) - size / 2) * STEP });
  const start = cell(a);
  const goal = cell(b);
  const came = cameBuf.fill(-1);
  const queue = queueBuf;
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  came[start] = start;
  while (head < tail && came[goal] < 0) {
    const i = queue[head++];
    const col = i % size;
    for (const next of [i - 1, i + 1, i - size, i + size]) {
      if (next < 0 || next >= came.length || came[next] >= 0) continue;
      if (Math.abs((next % size) - col) > 1) continue; // wrapped off the row
      const p = spot(next);
      if (next !== goal && !clearToStand(p.x, p.z)) continue;
      came[next] = i;
      queue[tail++] = next;
    }
  }
  if (came[goal] < 0) return null;

  const cells: Spot[] = [b];
  for (let i = came[goal]; i !== start; i = came[i]) cells.push(spot(i));
  cells.push(a);
  cells.reverse();

  // Pull it taut: from each corner, straight to the furthest point still in sight.
  const taut: Spot[] = [cells[0]];
  for (let i = 0; i < cells.length - 1; ) {
    let j = cells.length - 1;
    while (j > i + 1 && !sight(cells[i], cells[j])) j--;
    taut.push(cells[j]);
    i = j;
  }
  // Ease the corners (the mask already keeps a body's width off every fitting).
  let path = taut;
  for (let pass = 0; pass < 2 && path.length > 2; pass++) {
    const eased: Spot[] = [path[0]];
    for (let i = 1; i < path.length - 1; i++) {
      const [p, q, r] = [path[i - 1], path[i], path[i + 1]];
      // a quarter of each leg, and never more than a forearm: a long leg must not cut the corner
      const cut = (n: Spot) => {
        const k = Math.min(0.25, 0.28 / Math.max(1e-6, Math.hypot(n.x - q.x, n.z - q.z)));
        return { x: q.x + (n.x - q.x) * k, z: q.z + (n.z - q.z) * k };
      };
      const ca = cut(p);
      const cb = cut(r);
      if (sight(ca, cb)) eased.push(ca, cb);
      else eased.push(q);
    }
    eased.push(path[path.length - 1]);
    path = eased;
  }
  return path;
}
