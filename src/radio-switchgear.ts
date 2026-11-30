import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three';
export function radioSwitchgear() {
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
  block(0.126, 0.108, 0.044, -1.027, 1.055, -1.896, enamel);
  const handle = block(0.026, 0.05, 0.02, -1.027, 1.049, -1.861, rubber);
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
  label.width = 768;
  label.height = 256;
  const ctx = label.getContext('2d')!;
  ctx.fillStyle = '#e3d5aa';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#b3b0a0';
  ctx.lineWidth = 2;
  for (let y = 73; y < 240; y += 51) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(496, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#3d4948';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('RADIO  /  DUSK', 19, 51);
  ctx.font = 'italic 27px Georgia';
  ctx.fillText('142�168 MHz   �   avoid sweep', 17, 112);
  ctx.fillText('analog watch   /   listen first', 17, 163);
  ctx.fillText('last call   �   no reply', 17, 215);
  ctx.fillStyle = '#dedbc9';
  ctx.fillRect(516, 0, 252, 124);
  ctx.fillStyle = '#343a33';
  ctx.font = 'bold 35px monospace';
  ctx.fillText('AIR-GAP', 528, 47);
  ctx.font = 'bold 27px monospace';
  ctx.fillText('RACK ISOLATION', 522, 93);
  const tex = new CanvasTexture(label);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  const paper = new MeshStandardMaterial({ map: tex, roughness: 0.93 });
  function slip(
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
  ) {
    const plane = new PlaneGeometry(w, h),
      uv = plane.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    const piece = new Mesh(plane, paper);
    piece.position.set(x, y, z);
    hardware.add(piece);
    piece.userData.hotspot = {
      kind: 'cabinPlate',
      label: u0 === 0 ? 'Dusk RF frequency card' : 'Rack isolation plate',
      hint: 'inspect note',
    };
  }
  slip(0.171, 0.089, -1.236, 1.075, -1.917, 0, 0, 512 / 768, 1);
  slip(0.111, 0.034, -1.027, 1.087, -1.872, 518 / 768, 0.52, 1, 0.99);
  const pin = new Mesh(new CylinderGeometry(0.003, 0.003, 0.004, 8), steel);
  pin.rotation.x = Math.PI / 2;
  pin.position.set(-1.233, 1.115, -1.914);
  hardware.add(pin);
  return hardware;
}
