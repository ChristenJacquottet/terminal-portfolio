// Dimensions in metres in Snupp's rendered hull, after grounding and scaling its tracks to 8.5 m.
// The desk is the interior origin. Bay heights are measured from the finished deck.
export const hull = {
  length: 8.5,
  deskOffset: 1.02,
  innerHalfWidth: 1.92,
  deck: 2.04,
  headroom: 2.09,
  rear: 4.15,
  bow: -4.01,
  elbowHeight: 2.83,
  portHeight: 3.51,
  portRadius: .245,
  ports: [-1.985, -.14, 1.585, 3.395],
  windshieldHeight: 3.526,
  windshields: [-1.5, -.5, .5, 1.5],
} as const;

export const cabinX = (x: number) => x + hull.deskOffset;
export const aftDoorX = cabinX(hull.ports[3]);
export const width = 2 * hull.innerHalfWidth;
export const noseX = (altitude: number) => cabinX(Math.max(hull.bow, .40008 * altitude - 5.1873 + .050));
export const rearX = cabinX(hull.rear);

// Rigid transforms of the original, metre-scale fixture assemblies. A half turn moves
// a fitting to the other flank while keeping the writing, hinges and handed tools intact.
export const fittingPlacement = {
  wheelhouse: { x: 1.52, z: .17, turn: false },
  berths: { x: -2.33, z: width, turn: true },
  galley: { x: 2.14, z: 3.50, turn: true },
  garden: { x: 0, z: 0, turn: false },
  service: { x: 0, z: 0, turn: false },
};
