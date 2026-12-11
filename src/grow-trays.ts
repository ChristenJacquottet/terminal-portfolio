import { Group, InstancedMesh, Mesh, Object3D } from "three";

/** Populate the original Blender trays while the rack is at its authored origin. */
export function plantTrays(rack:Group,group:Group){
  rack.updateMatrixWorld(true);
  const plant = new Object3D();
  for (const species of ["Chard", "Cress"]) {
    const template = rack.getObjectByName(species) as Mesh;
    const positions: [number,number,number][] = [];
    for (const [tier, y] of [.57, 1.22].entries()) {
      for (const [tray, x] of [.52, 1.06, 1.60].entries()) {
        if ((tray === 1) !== (species === "Cress")) continue;
        for (let cell = 0; cell < 6; cell++) {
          // Two harvested cells expose the medium under the upper leaves.
          if (tier && tray === 2 && cell < 2) continue;
          positions.push([x + ((cell % 3) - 1) * .146 + .014 * Math.sin(cell + tier),
            y + .135, 3.13 + (cell < 3 ? -.091 : .086) + .012 * Math.cos(cell + tray)]);
        }
      }
    }
    const crop = new InstancedMesh(template.geometry, template.material, positions.length);
    positions.forEach((p, i) => {
      plant.position.set(...p);
      plant.rotation.set(.14 * Math.sin(i * 1.9), i * 2.399, .11 * Math.cos(i), "YXZ");
      const growth = .69 + .46 * (.5 + .5 * Math.sin(i * 5.23 + .7));
      plant.scale.set(growth, growth * (1 + .12 * Math.cos(i)), growth);
      plant.updateMatrix();
      crop.setMatrixAt(i, plant.matrix.clone().multiply(template.matrixWorld));
    });
    template.removeFromParent();
    crop.computeBoundingSphere();
    group.add(crop);
  }
}
