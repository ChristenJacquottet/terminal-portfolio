// Camera and sight-line bounds in metres from the starboard wall and the deck.
import { Box3, Frustum, Group, Matrix4, Vector3, type PerspectiveCamera, type Scene, type Texture } from "three";
import type { builders } from "./quarters";

import { fittingPlacement } from "./hull-layout";

type Station = keyof typeof builders;
type XYZ = [number, number, number];
type View = { label: string; eye: XYZ; at: XYZ; portrait?: { eye: XYZ; at: XYZ }; min: XYZ; max: XYZ };
export const stations: Record<Station, View> = {
  wheelhouse: {
    label: "Wheelhouse",
    eye: [-.83,1.57,2.10], at: [-2.44,1.04,1.99],
    portrait: { eye: [-.78,1.57,2.06], at: [-2.39,1.05,2.02] },
    min: [-2.79,0,.16], max: [-1.10,1.62,3.51],
  },
  berths: {
    label: "Crew bunks",
    eye: [.42,1.40,1.92], at: [-.39,1.02,3.44],
    min: [-1.24,0,2.84], max: [.60,1.96,3.84],
  },
  galley: {
    label: "Galley",
    eye: [2.57,1.53,1.69], at: [3.26,1.13,.32],
    portrait: { eye: [3.45,1.53,2.15], at: [2.91,1.14,.31] },
    min: [2.06,0,0], max: [4.09,1.94,.76],
  },
  garden: {
    label: "Grow rack & mess",
    eye: [1.24,1.48,1.71], at: [1.77,1.02,3.46],
    min: [.67,0,2.78], max: [3.50,2.04,3.84],
  },
  service: {
    label: "Aft vestibule",
    eye: [3.79,1.46,2.05], at: [4.96,1.08,2.37],
    portrait: { eye: [3.67,1.46,1.95], at: [5.04,1.08,1.96] },
    min: [3.63,0,0], max: [5.17,2.09,3.84],
  },
};
export type CabinStation = Station;

export function cabinStations(scene: Scene, floorY: number, wallZ: number, atlas: Texture | null, request: () => void, hasPower: () => boolean) {
  const base = new Vector3(0, floorY, wallZ);
  const group = new Group();
  group.position.copy(base);
  scene.add(group);
  const names = Object.keys(stations) as Station[];
  const bounds = new Map(
    names.map((k) => [
      k,
      new Box3(new Vector3(...stations[k].min), new Vector3(...stations[k].max)).translate(base),
    ]),
  );
  const pending = new Map<Station, Promise<void>>();
  const retryAfter = new Map<Station, number>();
  const frustum = new Frustum(),
    projection = new Matrix4();
  function load(k: Station) {
    const cached = pending.get(k);
    if (cached) return cached;
    const job = import("./quarters")
      .then(async ({ buildBay }) => {
        const fittings = await buildBay(k, atlas, hasPower);
        const placement = fittingPlacement[k];
        fittings.position.set(placement.x, 0, placement.z);
        fittings.rotation.y = placement.turn ? Math.PI : 0;
        group.add(fittings);
        retryAfter.delete(k);
        request();
      })
      .catch((err) => {
        pending.delete(k);
        retryAfter.set(k, performance.now() + 15_000);
        throw err;
      });
    pending.set(k, job);
    return job;
  }
  return {
    pose(k: Station) {
      const view = matchMedia("(orientation: portrait)").matches ? stations[k].portrait ?? stations[k] : stations[k];
      return {
        position: new Vector3(...view.eye).add(base),
        target: new Vector3(...view.at).add(base),
      };
    },
    load,
    visible(camera: PerspectiveCamera) {
      if (pending.size === names.length) return;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(
        projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      const now = performance.now();
      for (const k of names)
        if (!pending.has(k) && now >= (retryAfter.get(k) ?? 0) && frustum.intersectsBox(bounds.get(k)!)) {
          void load(k).catch((err) => console.warn("Cabin bay could not load", err));
        }
    },
  };
}
