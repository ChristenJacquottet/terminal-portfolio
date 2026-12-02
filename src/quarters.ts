import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  TorusGeometry,
  Vector3,
  type Object3D,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cabinLoader } from './cabin';
import type { CabinStation } from './cabin-stations';
import { applySurfaces } from './expedition-surfaces';
import { portGrow } from './port-grow';
import { salvageFittings, pantryShift } from './period-salvage';
import { realismSurfaces } from './period-realism';
import { weatherCabin } from './period-weathering';
import { winterMarks } from './period-winter';

function boardingWheel() {
  const group = new Group();
  const rim = new TorusGeometry(0.115, 0.012, 8, 36);
  const spokes = [0, Math.PI / 3, (2 * Math.PI) / 3].map((a) => new BoxGeometry(0.22, 0.014, 0.019).rotateZ(a));
  const wheel = new Mesh(
    mergeGeometries([rim, ...spokes]),
    new MeshStandardMaterial({ color: 0x986548, metalness: 0.48, roughness: 0.53 }),
  );
  wheel.position.set(3.395, 1.06, 1.85);
  wheel.rotation.y = Math.PI;
  wheel.name = 'aft hatch wheel';
  wheel.userData.hotspot = { kind: 'exterior', label: 'Aft boarding wheel', hint: 'step outside' };
  const base = new Mesh(
    new BoxGeometry(0.12, 0.12, 0.064),
    new MeshStandardMaterial({ color: 0x535849, metalness: 0.48 }),
  );
  base.position.set(3.395, 1.06, 1.888);
  group.add(wheel, base);
  return group;
}

export function playableQuarters(
  deck: Group,
  liner: Group,
  tiles: Record<string, Texture>,
  request: () => void,
) {
  const overlay = new Group();
  overlay.name = 'Solo field fittings';
  deck.add(overlay);

  let galley: Group | undefined,
    galleyReady = false;
  function fitRack() {
    galley?.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const room = o.name.split('__')[0];
      if (['galley-rack', 'repair-galley-rack', 'repair-proxy-ration'].includes(room)) {
        o.userData.rackZ ??= o.position.z;
        o.position.z = o.userData.rackZ + (galleyReady ? pantryShift : 0);
      }
      if (['galley-canisters', 'galley-kettle'].includes(room) || o.name === 'galley-rack__paint')
        o.visible = !galleyReady;
    });
  }
  let weather: Awaited<ReturnType<typeof weatherCabin>> | undefined;
  let snow: Texture | undefined;
  const cargoLabels: { mark: Object3D; name: string; support?: Object3D }[] = [];
  const detailed = realismSurfaces([liner], overlay, request, deck.position);
  const worn = weatherCabin([liner], overlay, 4, deck.position)
    .then((result) => {
      weather = result;
      result.apply(true, snow);
      request();
      return result;
    })
    .catch((e) => {
      console.warn('Field surface unavailable', e);
      return undefined;
    });
  void winterMarks()
    .then((result) => {
      overlay.add(result.group);
      for (const mark of result.group.children) {
        if (mark.name.startsWith('Winter mark stores-')) {
          cargoLabels.push({ mark, name: mark.name.replace('Winter mark ', 'Salvaged ') });
          mark.visible = false;
        }
      }
      snow = result.deck;
      weather?.apply(true, snow);
      request();
    })
    .catch((e) => console.warn('Winter surface unavailable', e));
  const salvage = salvageFittings(
    overlay,
    cabinLoader,
    request,
    (root) => weather?.dress(root),
    () => galley,
    () => {
      galleyReady = true;
      fitRack();
    },
    true,
  );
  // Fixed pools at the two actual fittings. The gooseneck travels with the
  // robotics mesh. No exploration light allocates a shadow map.
  function practical(name: string, position: [number, number, number], color: number, power: number, reach: number) {
    const light = new PointLight(color, power, reach, 2);
    light.name = name;
    light.position.set(...position);
    overlay.add(light);
    return light;
  }
  practical('Mess clamp lamp', [0.97, 1.14, 1.48], 0xffce8a, 0.46, 1.65);
  practical('Grow strips', [-0.56, 1.42, 1.46], 0xffdfac, 0.56, 1.48);
  const emergency = practical('Aft threshold pilot', [3.18, 1.65, 0.62], 0xc3d5ea, 0.25, 2.7);
  emergency.userData.standbyIntensity = 0.14;
  const eye = new Vector3();
  const plates = (root: Group) => {
    root.traverse((o) => {
      if (o.name.startsWith('repair-log__')) {
        o.userData.hotspot = { kind: 'radioLog', nav: true, label: 'Dusk watch', hint: 'read the watch log' };
      }
      if (o.name.startsWith('airlock-checklist__') || o.name.startsWith('repair-galley-note__') || o.name.startsWith('core-charge-note__')) {
        const galley = o.name.startsWith('repair-galley-note__');
        o.userData.plateDirection = galley ? new Vector3(0,0,1) : new Vector3(-1,0,0);
        const label = galley ? 'Irving pantry note' : o.name.startsWith('core-') ? 'Cold battery reminder' : 'Hatch reminder';
        o.userData.hotspot = { kind: 'cabinPlate', label, hint: 'read the note' };
      }
      if (o.name.startsWith('route-sheet__'))
        o.userData.hotspot = { kind: 'routeChart', label: 'North Texas route chart', hint: 'read the map' };
    });
  };

  return {
    async load(key: CabinStation) {
      const [file, nursery] = await Promise.all([
        cabinLoader.loadAsync('/models/playable/' + key + '.glb'),
        key === 'garden' ? cabinLoader.loadAsync('/models/nursery.glb') : undefined,
      ]);
      const root = file.scene;
      root.name = 'Solo ' + key;
      applySurfaces(root, tiles);
      if (nursery) {
        const plants = portGrow(nursery.scene,request);
        plants.traverse((o) => {
          if (o instanceof PointLight) o.visible = false;
        });
        root.add(plants);
      }
      if (key === 'service') root.add(boardingWheel());
      if (key === 'galley') {
        galley = root;
        fitRack();
      }
      root.traverse((o) => {
        if (o instanceof Mesh) o.castShadow = false;
      });
      plates(root);
      overlay.add(root);
      salvage.register(root);
      detailed.register(root);
      void worn
        .then(async (result) => {
          if (result) {
            await result.extend(root);
            result.apply(true, snow);
            request();
          }
        })
        .catch((e) => console.warn('Room surface unavailable', key, e));
      return root;
    },
    update(camera: PerspectiveCamera, stream: boolean) {
      eye.copy(camera.position).sub(deck.position);
      // The desk power circuit controls lamp intensities throughout a blackout.
      if (stream) salvage(camera, true, true, true, true, true);
      for (const label of cargoLabels) {
        label.support ??= overlay.children.find((child) => child.name === label.name);
        label.mark.visible = !!label.support?.visible;
      }
      if (weather) detailed.update(true, eye, true, false);
    },
  };
}
