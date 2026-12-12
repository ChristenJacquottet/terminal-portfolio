import { CatmullRomCurve3, Euler, Vector3, type PerspectiveCamera } from "three";
import { STANDING_EYE, walkingFov } from "../cabin-walk";
import { SILL } from "../boarding-hatch";

// Positions are measured on the cabin deck. Keep the horizon level during the
// long turn across the aisle by keying pitch and unwrapped yaw independently.
type Key = [seconds: number, value: number];
const stops = ["Radio desk", "Galley", "Mess map", "Aft hatch", "Frozen Dallas prairie"];
function sample(t: number, keys: Key[]) {
  for (let i = 1; i < keys.length; i++) {
    const [end, b] = keys[i];
    if (t > end) continue;
    const [start, a] = keys[i - 1];
    const u = Math.max(0, (t - start) / (end - start));
    return a + (b - a) * u * u * (3 - 2 * u);
  }
  return keys[keys.length - 1][1];
}

export function cabinTour(camera: PerspectiveCamera, deck: Vector3, beside: Vector3, setFov: (fov: number) => void) {
  const start = new Euler().setFromQuaternion(camera.quaternion, "YXZ");
  const initialFov = camera.fov;
  const local = (v: Vector3) => v.clone().sub(deck);
  const eye = STANDING_EYE;
  const desk = local(camera.position);
  const chair = local(beside);
  const galley = new Vector3(1.47, 1.49, -.81);
  const aisle = new Vector3(1.64, eye, -.115);
  const map = new Vector3(1.74, 1.31, 1.19);
  const hatch = new Vector3(3.37, eye, 1);
  const sill = new Vector3(SILL.x, eye, SILL.z);
  const v = (x: number, z: number) => new Vector3(x, eye, z);
  // The open galley leaf blocks the straight line between the stove and the
  // route table. Back around its port edge, then slide over the bench.
  const paths: [number, number, Vector3[]][] = [
    [0, 2.7, [desk, new Vector3(desk.x, 1.36, desk.z + .09), v(desk.x, desk.z), chair]],
    [2.7, 5.8, [chair, v(.08, -.4), v(.57, -.53), v(.76, -.76), galley]],
    [6.7, 9.4, [galley, v(.79, -.76), v(.6, -.5), v(.74, -.22), aisle]],
    [9.4, 11.1, [aisle, v(1.625, .8), v(1.625, 1.14), new Vector3(1.84, 1.36, 1.16), map]],
    [12, 13.45, [map, new Vector3(1.84, 1.36, 1.16), v(1.625, 1.14), v(1.625, .6), aisle]],
    [13.45, 15.9, [aisle, v(2.26, -.22), v(2.7, -.22), v(3.12, -.08), v(3.23, .48), hatch]],
    [18.35, 20.5, [hatch, new Vector3(3.37, eye + .035, 1.65), sill]],
  ];
  const moves = paths.map(([from, to, points]) => ({ from, to, curve: new CatmullRomCurve3(points) }));
  const yaw: Key[] = [[0, start.y], [2.25, -.75], [3.7, -1.48], [5.7, -.14], [6.7, .12],
    [9.4, 2.73], [11, 1.63], [12, 1.51], [13.4, 2.77], [14.3, 4.53], [15.95, Math.PI + .03],
    [18, Math.PI + .03], [20.5, Math.PI + .19]];
  const pitch: Key[] = [[0, start.x], [2.35, -.28], [3.5, -.09], [5.85, -.58], [6.7, -.61],
    [8.15, -.14], [9.4, -.46], [10.65, -.88], [11.25, -.735], [12, -.735], [13.6, -.15],
    [14.45, -.09], [15.98, -.49], [17.5, -.49], [20.5, SILL.pitchOut]];
  return (t: number, reduced: boolean) => {
    // Reduced motion uses static compositions with time to read each one.
    const shot = t < 2.7 ? 0 : t < 7.1 ? 1 : t < 12.5 ? 2 : t < 18.35 ? 3 : 4;
    if (reduced) t = [0, 6, 11.5, 16, 20.5][shot];
    const move = moves.find(m => t <= m.to) ?? moves[moves.length - 1];
    move.curve.getPointAt(sample(t, [[move.from, 0], [move.to, 1]]), camera.position).add(deck);
    camera.rotation.set(sample(t, pitch), sample(t, yaw), 0, "YXZ");
    const walk = walkingFov(camera.aspect);
    const chart = Math.max(43, Math.atan(.594 / camera.aspect) * 360 / Math.PI);
    setFov(sample(t, [[0, initialFov], [2.7, walk], [9.6, walk], [11.15, chart], [12, chart],
      [13.2, walk], [15, walk], [16, walk - 7], [17.7, walk - 7], [20.5, walk]]));
    return {
      label: stops[shot],
      nextBay: shot === 1 ? "mess" as const : shot === 2 ? "service" as const : null,
      chair: t < 2.25,
      bench: t > 9.65 && t < 13.2,
      turn: Math.min(1, Math.max(0, (t - 16) / 1.32)),
      swing: sample(t, [[17.32, 0], [18.35, 1]]),
    };
  };
}
