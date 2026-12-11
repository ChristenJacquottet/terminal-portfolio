import { cabinLoader } from './cabin';
import { Box3, Frustum, Group, Mesh, Matrix4, Vector3, type Object3D, type PerspectiveCamera, type Texture } from 'three';
import { behindPanel, type Envelope } from './period-sightlines';

type XYZ = [number, number, number];
type Station = { label: string; eye: XYZ; at: XYZ; min: XYZ; max: XYZ };
// Deck coordinates shared with the cutaway. Shortcut eyes stand on the navigable floor.
export const stations = {
  wheelhouse: {
    label: 'Wheelhouse',
    eye: [-2.64, 1.54, -0.27],
    at: [-3.65, 1.01, 0.64],
    min: [-4.15, 0, -1.92],
    max: [-2.45, 2.06, 1.92],
  },
  berths: {
    label: 'Solo cot',
    eye: [-2.57, 1.49, -0.25],
    at: [-1.91, 0.83, 0.91],
    min: [-2.34, 0, 0],
    max: [-1.47, 1.96, 1.92],
  },
  garden: {
    label: 'Grow rack & repair bench',
    eye: [-0.85, 1.42, 0.3],
    at: [-0.04, 1.04, 0.9],
    min: [-1.5, 0, 0.18],
    max: [0.32, 1.97, 1.92],
  },
  mess: {
    label: 'Mess & route table',
    eye: [1.52, 1.48, -0.13],
    at: [1.12, 0.92, 1.22],
    min: [0.3, 0, 0.14],
    max: [2.36, 1.95, 1.92],
  },
  galley: {
    label: 'Galley',
    eye: [1.47, 1.49, -0.81],
    at: [1.44, 0.94, -1.66],
    min: [0.3, 0, -1.92],
    max: [2.37, 2.05, -0.2],
  },
  utility: {
    label: 'Life support locker',
    eye: [2.85, 1.47, -0.3],
    at: [3.94, 1.02, -0.12],
    min: [2.4, 0, -0.83],
    max: [4.14, 2.03, 0.71],
  },
  washroom: {
    label: 'Washroom',
    eye: [3.06, 1.45, -1.12],
    at: [2.79, 1.05, -1.76],
    min: [2.4, 0, -1.92],
    max: [4.15, 2.03, -0.82],
  },
  service: {
    label: 'Aft boarding hatch',
    eye: [3.18, 1.48, 0.98],
    at: [3.39, 1.16, 1.89],
    min: [2.38, 0, 0.71],
    max: [4.15, 2.07, 1.92],
  },
} satisfies Record<string, Station>;
export type CabinStation = keyof typeof stations;
export function cabinStations(
  deck: Group,
  liner: Group,
  tiles: Record<string, Texture>,
  request: () => void,
  warm: (group: Group) => Promise<void>,
  reveal: (group: Group) => void,
) {
  const keys = Object.keys(stations) as CabinStation[];
  const volumes = keys.map((key) =>
    new Box3(new Vector3(...stations[key].min), new Vector3(...stations[key].max)).translate(deck.position),
  );
  const envelopes = keys.map((key) => [...stations[key].min, ...stations[key].max] as Envelope);
  const previews: {mesh: Object3D; bounds: Envelope}[] = [];
  let previewFlight: Promise<void> | undefined;
  function loadPreviews() {
    return previewFlight ??= cabinLoader.loadAsync('/models/playable/sightlines.glb').then(({scene}) => {
      scene.name = 'Sightline previews';
      scene.traverse(o => { o.userData.deck = true; o.raycast = () => {}; });
      deck.add(scene);
      reveal(scene);
      scene.updateWorldMatrix(true, true);
      for (const mesh of scene.children) {
        const box = new Box3().setFromObject(mesh);
        box.min.sub(deck.position);
        box.max.sub(deck.position);
        previews.push({mesh, bounds: [...box.min.toArray(), ...box.max.toArray()] as Envelope});
      }
      request();
    }).catch(err => {
      previewFlight = undefined;
      throw err;
    });
  }
  const eye = new Vector3();
  const frustum = new Frustum(),
    matrix = new Matrix4();
  let engine: ReturnType<typeof import('./quarters').playableQuarters> | undefined;
  let startup: Promise<NonNullable<typeof engine>> | undefined;
  const ready = () =>
    (startup ??= Promise.all([import('./quarters'), loadPreviews()])
      .then(([m]) => (engine = m.playableQuarters(deck, liner, tiles, request, warm)))
      .catch((err) => {
        startup = undefined;
        throw err;
      }));
  const loaded = new Map<CabinStation, Group>(),
    pending = new Map<CabinStation, Promise<void>>(),
    retry = new Map<CabinStation, number>();
  // Solid partition coverage depends on the eye position. A seated head turn
  // changes the frustum, but the same wall still blocks the same fittings.
  const occlusionEye = new Map<CabinStation, Vector3>();
  const parts = new Map<CabinStation, { mesh: Mesh; bounds: Envelope }[]>();
  function load(key: CabinStation) {
    const current = pending.get(key);
    if (current) return current;
    const job = ready()
      .then((q) => q.load(key))
      .then((group) => {
        loaded.set(key, group);
        group.updateWorldMatrix(true, true);
        const batch: { mesh: Mesh; bounds: Envelope }[] = [];
        group.traverse(mesh => {
          if (!(mesh instanceof Mesh)) return;
          const box = new Box3().setFromObject(mesh);
          box.min.sub(deck.position); box.max.sub(deck.position);
          // The pantry slides sideways when its tins arrive.
          if (mesh.name.includes('galley-rack') || mesh.name.includes('proxy-ration')) box.expandByScalar(.18);
          batch.push({mesh, bounds: [...box.min.toArray(), ...box.max.toArray()] as Envelope});
        });
        parts.set(key, batch);
        request();
      })
      .catch((err) => {
        pending.delete(key);
        retry.set(key, performance.now() + 5000);
        throw err;
      });
    pending.set(key, job);
    return job;
  }
  return {
    load, loadPreviews,
    park() { engine?.park(); },
    pose(key: CabinStation) {
      return {
        position: new Vector3(...stations[key].eye).add(deck.position),
        target: new Vector3(...stations[key].at).add(deck.position),
      };
    },
    visible(camera: PerspectiveCamera, stream: boolean) {

      camera.updateMatrixWorld();
      eye.copy(camera.position).sub(deck.position);
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      keys.forEach((key, i) => {
        const box = volumes[i],
          visible =
            frustum.intersectsBox(box) &&
            !behindPanel(envelopes[i], eye, true);
        const group = loaded.get(key);
        if (group) {
          group.visible = visible;
          if (visible && !occlusionEye.get(key)?.equals(eye)) {
            for (const {mesh, bounds} of parts.get(key)!) {
              if (behindPanel(bounds, eye, true)) mesh.layers.disable(0);
              else mesh.layers.enable(0);
            }
            if (!occlusionEye.has(key)) occlusionEye.set(key, new Vector3());
            occlusionEye.get(key)!.copy(eye);
          }
        }
        else if (stream && visible && performance.now() >= (retry.get(key) ?? 0) && !pending.has(key)) {
          void load(key).catch((e) => console.warn('Cabin fitting unavailable', key, e));
        }
      });
      engine?.update(camera, stream);
      for (const {mesh, bounds} of previews) {
        const replaced = mesh.name.startsWith('bay-') ? loaded.has(mesh.name.slice(4) as CabinStation) : mesh.userData.replaced;
        mesh.visible = !replaced && !behindPanel(bounds, eye, true);
      }
    },
  };
}
