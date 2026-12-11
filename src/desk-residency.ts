import {
  Box3,
  CompressedTexture,
  Frustum,
  Matrix4,
  Mesh,
  Texture,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import { behindPanel, type Envelope } from "./period-sightlines";

// Layer 1 keeps wall-hidden desk cast shadows available when a light moves.
export const deskShadowLayer = 1;
export function deskResidency(origin: Vector3) {
  const frustum = new Frustum(),
    matrix = new Matrix4(),
    eye = new Vector3();
  const objects = new Map<
    Object3D,
    { box: Box3; deck: Envelope; meshes: Mesh[]; visible: boolean }
  >();
  const owners = new Map<Texture, Set<Object3D>>();
  const released = new Set<Texture>();
  let culled = false;
  function register(root: Object3D, computer = false) {
    if (objects.has(root)) return;
    const box = new Box3().setFromObject(root).expandByScalar(0.05);
    if (box.isEmpty()) return;
    const meshes: Mesh[] = [];
    root.traverse((mesh) => {
      if (!(mesh instanceof Mesh) || !mesh.layers.isEnabled(0)) return;
      meshes.push(mesh);
      for (const material of Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]) {
        for (const key of [
          "map",
          "normalMap",
          "metalnessMap",
          "roughnessMap",
          "emissiveMap",
          "aoMap",
          "alphaMap",
        ] as const) {
          const texture = material[key];
          if (
            !(
              texture instanceof CompressedTexture ||
              (texture instanceof Texture && (computer || texture.userData.deskOwned))
            )
          )
            continue;
          if (!owners.has(texture)) owners.set(texture, new Set());
          owners.get(texture)!.add(root);
        }
      }
    });
    const local = box.clone().translate(origin.clone().negate());
    objects.set(root, {
      box,
      deck: [...local.min.toArray(), ...local.max.toArray()] as Envelope,
      meshes,
      visible: true,
    });
  }
  function update(
    camera: PerspectiveCamera,
    exploring: boolean,
    exterior = false,
  ) {
    if (!exploring && !exterior && !culled) return;
    if (exploring && !culled) {
      // A cassette may have moved into the player, or a floppy into the drive,
      // since the last walk. Measure after those interactions settle.
      for (const [root, entry] of objects) {
        entry.box.setFromObject(root).expandByScalar(0.05);
        const { min, max } = entry.box;
        entry.deck = [
          min.x - origin.x,
          min.y - origin.y,
          min.z - origin.z,
          max.x - origin.x,
          max.y - origin.y,
          max.z - origin.z,
        ];
      }
    }
    culled = exploring || exterior;
    camera.updateMatrixWorld();
    eye.copy(camera.position).sub(origin);
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    for (const entry of objects.values()) {
      const visible =
        !exterior &&
        (!exploring ||
          (frustum.intersectsBox(entry.box) &&
            !behindPanel(entry.deck, eye, true)));
      if (visible === entry.visible) continue;
      entry.visible = visible;
      for (const mesh of entry.meshes) {
        if (visible) {
          mesh.layers.enable(0);
          mesh.layers.disable(deskShadowLayer);
        } else {
          mesh.layers.disable(0);
          mesh.layers.enable(deskShadowLayer);
        }
      }
    }
    for (const [map, users] of owners) {
      let visible = false;
      for (const root of users)
        if (objects.get(root)!.visible) {
          visible = true;
          break;
        }
      if (visible) released.delete(map);
      else if (!released.has(map)) {
        map.dispose();
        released.add(map);
      }
    }
  }
  return { register, update };
}
