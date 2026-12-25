import { CircleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, type Object3D } from "three";

// The two cameras meet here, with the same line of sight in either direction.
export const SILL = { x: 3.36, z: 2.245, pitchOut: -.12, pitchIn: -.09 } as const;
/** How far the leaf opens, in radians. Gives the climber's right shoulder room. */
export const SWING = 2.16;

// Coordinates are in metres above the snow, shared by both sides of the threshold.
export function boardingHatch(model: Group) {
  function pivot(parent: Object3D, x: number, y: number, z: number, ...parts: Object3D[]) {
    const joint = new Group();
    joint.position.set(x, y, z);
    model.add(joint);
    for (const part of parts) joint.attach(part);
    parent.attach(joint);
    return joint;
  }
  const part = (name: string) => {
    const mesh = model.getObjectByName(name);
    if (!mesh) throw new Error("Missing hatch part " + name);
    return mesh;
  };
  const pane = new Mesh(
    new CircleGeometry(0.238, 48),
    new MeshBasicMaterial({
      color: 0xcaddde,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  pane.userData.hotspot = { kind: "time", label: "The porthole" };
  pane.position.set(3.395, 3.51, 1.968);
  model.add(pane);
  const hinge = pivot(model, 3.828, 2.04, 2.107, part("Boarding_leaf"), pane);
  const wheel = pivot(hinge, 3.395, 3.1, 1.853, part("Inside_wheel"));
  wheel.name = "aft hatch wheel";
  wheel.userData.hotspot = { kind: "exterior", label: "Aft boarding wheel", hint: "step outside", nav: true };
  const outerWheel = pivot(hinge, 3.395, 3.1, 2.087, part("Outside_wheel"));
  const dogs = [
    pivot(hinge, 3.063, 2.64, 1.9, part("Lower_dog")),
    pivot(hinge, 3.063, 3.48, 1.9, part("Upper_dog")),
  ];
  hinge.traverse((o) => {
    o.userData.lazyShadow = true;
  });
  hinge.name = "Aft boarding door hinge";
  return {
    wheel,
    hinge,
    swing(k: number) {
      hinge.rotation.y = k * SWING;
    },
    unlock(k: number) {
      wheel.rotation.z = outerWheel.rotation.z = -1.5 * Math.PI * k;
      dogs.forEach((dog, i) => {
        dog.rotation.z = (i ? 1 : -1) * 1.33 * k;
      });
    },
  };
}
