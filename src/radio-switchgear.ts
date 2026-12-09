import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  type Texture,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three';
export const radioCardUrl = '/textures/notes/dusk-radio.webp';
export function radioSwitchgear(cardTexture: Texture) {
  const hardware = new Group();
  hardware.name = 'Radio switch and mountings';

  const steel = new MeshStandardMaterial({ color: 0x69716b, roughness: 0.54, metalness: 0.48 });
  const rubber = new MeshStandardMaterial({ color: 0x302e27, roughness: 0.81 });
  const enamel = new MeshStandardMaterial({ color: 0x627267, roughness: 0.57, metalness: 0.22 });
  const block = (w: number, h: number, d: number, x: number, y: number, z: number, m: MeshStandardMaterial) => {
    const part = new Mesh(new BoxGeometry(w, h, d), m);
    part.position.set(x, y, z);
    hardware.add(part);
    return part;
  };
  // Two sleeved pegs catch the top hoop. Their mounting feet sit on the partition.
  for (const z of [-1.032, -0.948]) {
    block(0.006, 0.05, 0.026, 0.2745, 1.548, z, steel);
    block(0.062, 0.012, 0.012, 0.243, 1.552, z, rubber);
    block(0.012, 0.027, 0.012, 0.218, 1.56, z, rubber);
  }
  // A latching isolator with a labelled faceplate and a strain-relieved feed.
  const isolator = block(0.126, 0.108, 0.044, -1.027, 1.055, -1.896, enamel);
  const handle = block(0.026, 0.05, 0.02, -1.027, 1.049, -1.861, rubber);
  const action = { kind: 'powerstrip', label: 'Air-gap breaker', hint: 'throw the isolation switch' };
  isolator.userData.hotspot = handle.userData.hotspot = action;
  handle.name = 'isolation-handle';
  handle.rotation.x = -0.28;
  const points = [
    [-1.027, 0.999, -1.895],
    [-1.025, 0.974, -1.897],
    [-0.98, 0.958, -1.902],
    [-0.73, 0.958, -1.902],
    [-0.42, 0.948, -1.902],
    [-0.27, 0.946, -1.902],
    [-0.226, 0.917, -1.888],
    [-0.225, 0.78, -1.864],
    [-0.189, 0.74, -1.81],
    [-0.161, 0.756, -1.741],
    [-0.149, 0.919, -1.655],
    [-0.113, 0.954, -1.572],
    [-0.094, 0.954, -1.54],
  ];
  const wire = new Mesh(
    new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 56, 0.004, 6, false),
    rubber,
  );
  hardware.add(wire);
  for (const [x, y] of [
    [-0.93, 0.958],
    [-0.61, 0.954],
    [-0.32, 0.947],
  ]) {
    block(0.014, 0.024, 0.022, x, y, -1.907, steel);
  }

  const label = document.createElement('canvas');
  label.width = 256;
  label.height = 124;
  const ctx = label.getContext('2d')!;
  ctx.fillStyle = '#dedbc9';
  ctx.fillRect(0, 0, 256, 124);
  ctx.fillStyle = '#343a33';
  ctx.font = 'bold 35px monospace';
  ctx.fillText('AIR-GAP', 12, 47);
  ctx.font = 'bold 27px monospace';
  ctx.fillText('RACK ISOLATION', 6, 93);
  const badge = new CanvasTexture(label);
  badge.colorSpace = cardTexture.colorSpace = SRGBColorSpace;
  badge.anisotropy = cardTexture.anisotropy = 4;
  const plate = new Mesh(new PlaneGeometry(.111,.034), new MeshStandardMaterial({map: badge, roughness: .82}));
  plate.position.set(-1.027,1.087,-1.872);
  plate.userData.hotspot = {kind: 'cabinPlate', label: 'Rack isolation plate', hint: 'inspect plate'};
  const card = new Mesh(new PlaneGeometry(.194,.112),
    new MeshStandardMaterial({map: cardTexture, roughness: .94, alphaTest: .44}));
  card.position.set(-1.236,1.075,-1.916);
  card.rotation.z = -.025;
  card.userData.hotspot = {kind: 'cabinPlate', label: 'Dusk RF frequency card', hint: 'read the card'};
  hardware.add(plate,card);
  return hardware;
}

/** The salvage receiver on the porthole ledge. Its dial is legible in a close view. */
export function shortwaveReceiver() {
  const set = new Group();
  const caseMat = new MeshStandardMaterial({color: 0x424a44, roughness: .63, metalness: .28}), bakelite = new MeshStandardMaterial({color: 0x292b27, roughness: .48});
  set.add(new Mesh(new BoxGeometry(0.315, 0.137, 0.14), caseMat));
  const face = document.createElement("canvas"); face.width = 640; face.height = 232;
  const g = face.getContext("2d")!;
  g.fillStyle = "#52594d"; g.fillRect(0, 0, 640, 232);
  g.fillStyle = "#282e2a"; g.fillRect(20, 16, 352, 103);
  g.fillStyle = "#c4a775"; g.fillRect(26, 23, 340, 88);
  g.fillStyle = "#4c4738"; g.font = "19px monospace";
  for (let i = 0; i <= 40; i++) {
    const x = 35 + i * 8; g.fillRect(x, 32, 2, i % 5 ? 10 : 22);
    if (i % 5 === 0) g.fillText(String(4 + i / 5), x - 7, 84);
  }
  g.fillStyle = "#ad3b25"; g.fillRect(176, 24, 3, 83);
  g.fillStyle = "#242b27";
  for (let i = 0; i < 12; i++) g.fillRect(405, 22 + 9 * i, 215, 4);
  g.font = "bold 22px monospace"; g.fillStyle = "#d8d0b9"; g.fillText("КВ   /   RX–23", 228, 194);
  const map = new CanvasTexture(face); map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
  const panel = new Mesh(new PlaneGeometry(.308,.127), new MeshStandardMaterial({ map, roughness: .69 }));
  panel.position.z = .071; set.add(panel);
  for (const x of [-.124, -.081, .12]) {
    const knob = new Mesh(new CylinderGeometry(.015,.016,.019,16), bakelite);
    knob.rotation.x = Math.PI / 2; knob.position.set(x, -.037, .076); set.add(knob);
  }
  set.name = "shortwave-receiver";
  set.userData.hotspot = { kind: "radioLog", nav: true, label: "shortwave receiver", hint: "read the last transmission" };
  return set;
}
