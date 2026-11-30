// Metres, with the radio bench top at y=0. +x runs along the vehicle, +z into the aisle.
import {
  BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, BufferGeometry, Matrix4, Quaternion, Vector3, Group,
  InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Path, PlaneGeometry, PointLight,
  RepeatWrapping, RingGeometry, Shape, ShapeGeometry, SRGBColorSpace, TorusGeometry,
  type Scene, type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { mapSurface, type Surface } from "./cabin-surfaces";

import { aftDoorX, cabinX, hull, noseX, rearX, width } from "./hull-layout";
const ports = hull.ports.map(cabinX);
const radius = hull.portRadius;
const metal = (color: string, roughness = 0.65) => new MeshStandardMaterial({ color, roughness, metalness: 0.24 });

/** Repeatable enamel panel with folded edges, rivet heads and rubbed paint. */
function skin(atlas: Texture | null) {
  const c = document.createElement("canvas");
  c.width = 384; c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#819086"; g.fillRect(0, 0, 384, 512);
  const image = atlas?.image as HTMLImageElement | undefined;
  if (image?.naturalWidth) {
    // Use the loaded top-left enamel swatch beneath the seams. No second hull image request.
    const inset = image.naturalWidth / 128;
    const tile = image.naturalWidth / 2 - 2*inset;
    g.save();
    g.globalCompositeOperation = "multiply";
    g.globalAlpha = .6;
    g.drawImage(image, inset, inset, tile, tile, 0, 0, c.width, c.height);
    g.restore();
  }
  let seed = 21;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = i % 2 ? "rgba(28,40,32,.09)" : "rgba(224,222,197,.12)";
    g.fillRect(rand() * 384, rand() * 512, rand() * 3 + 1, 1);
  }
  g.fillStyle = "#45564e"; g.fillRect(0, 0, 3, 512);
  g.fillStyle = "#9fa99b"; g.fillRect(3, 0, 2, 512);
  // Oxidation follows the panel joins and the water running down from individual fasteners.
  const join = g.createLinearGradient(0,0,36,0);
  join.addColorStop(0,"rgba(47,39,30,.25)"); join.addColorStop(1,"rgba(57,52,39,0)");
  g.fillStyle = join; g.fillRect(0,0,36,512);
  for (const x of [11, 372]) for (let y = 16; y < 512; y += 80) {
    const streak = g.createLinearGradient(0,y,0,y+33);
    streak.addColorStop(0,"rgba(90,60,40,.32)"); streak.addColorStop(1,"rgba(90,60,40,0)");
    g.fillStyle = streak; g.fillRect(x-1,y,3,33);
    g.fillStyle = "#5e6c61"; g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#b2b9aa"; g.fillRect(x - 1, y - 2, 2, 1);
  }
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(1 / 0.62, 1 / 0.83);
  texture.anisotropy = 4;
  return texture;
}

/** Bolted sheets of salvaged anti-slip rubber in the aisle. */
function deckMat() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#555b50"; g.fillRect(0, 0, 128, 256);
  g.lineWidth = 2;
  for (let row = -1; row < 32; row++) {
    for (let col = -1; col < 16; col++) {
      const x = col * 10 + (row % 2) * 5, y = row * 9;
      const tilt = col % 2 ? -2 : 2;
      g.strokeStyle = "#41483f";
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + tilt); g.stroke();
      g.strokeStyle = "#64695c";
      g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x + 4, y + tilt + 1); g.stroke();
    }
  }
  for (const x of [5,123]) for (const y of [6,250]) {
    g.fillStyle="#878778"; g.beginPath(); g.arc(x,y,2,0,Math.PI*2); g.fill();
  }
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  return new MeshStandardMaterial({ map, roughness: .94 });
}

/** A painted maker's plate. The radio log can also be read from the terminal. */
function radioPlate() {
  const c = document.createElement("canvas"); c.width = 896; c.height = 196;
  const g = c.getContext("2d")!;
  g.fillStyle = "#873d2a"; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#e6d8af"; g.fillRect(22, 20, 6, 156);
  g.font = "bold 66px sans-serif"; g.fillText("ХАРЬКОВЧАНКА", 50, 89);
  g.font = "bold 39px monospace"; g.fillText("23  /  RADIO WATCH LOG", 52, 156);
  for (const x of [12, 882]) for (const y of [12, 183]) {
    g.fillStyle = "#a99881"; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
  }
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
  const plate = new Group();
  plate.add(new Mesh(new PlaneGeometry(0.58, 0.127), new MeshStandardMaterial({ map, roughness: 0.61 })));
  plate.name = "watch-log";
  plate.userData.hotspot = { kind: "radioLog", nav: true, label: "No. 23 · radio watch", hint: "read the log" };
  return plate;
}

/** Nika kept the allocation slip so the next watch could see who corrected the machine. */
function dispatchSlip() {
  const paper = document.createElement("canvas");
  paper.width = 448; paper.height = 456;
  const g = paper.getContext("2d")!;
  g.fillStyle = "#aa976e"; g.fillRect(0, 0, 448, 456);
  const stock = g.createLinearGradient(0, 0, 415, 456);
  stock.addColorStop(0, "#e6dcc0"); stock.addColorStop(.52, "#d9caab"); stock.addColorStop(1, "#bcaa86");
  g.fillStyle = stock; g.fillRect(5, 6, 433, 443);
  g.fillStyle = "#454c47"; g.font = "bold 28px monospace";
  g.fillText("TRAVERSE CONTROL", 26, 68);
  g.fillRect(27, 84, 376, 4); g.font = "19px monospace";
  g.fillText("ALLOCATION COPY    06 / 23", 27, 115);
  g.font = "bold 31px monospace"; g.fillText("RELAY SIX", 27, 175);
  g.font = "22px monospace"; g.fillText("METER OFFLINE", 27, 219);
  g.fillText("OCCUPANTS      0", 27, 254);
  g.strokeStyle = "#993b30"; g.lineWidth = 5;
  g.beginPath(); g.moveTo(20,256); g.lineTo(263,237); g.stroke();
  g.save(); g.translate(36, 306); g.rotate(-.056);
  g.fillStyle = "#66392e"; g.font = "italic bold 38px serif"; g.fillText("11 by voice.", 0, 0);
  g.font = "italic 26px serif"; g.fillText("Irena · 04:17   /   N.", 12, 44); g.restore();
  g.strokeStyle = "#968e77"; g.lineWidth = 2; g.setLineDash([6,4]);
  g.beginPath(); g.moveTo(18,389); g.lineTo(421,389); g.stroke();
  g.fillStyle = "#555b50"; g.font = "18px monospace"; g.fillText("NEXT CALL AT FIRST LIGHT",27,422);
  g.fillStyle = "#b09369"; g.fillRect(157, 3, 117, 20);
  const map = new CanvasTexture(paper);
  map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  const slip = new Mesh(new PlaneGeometry(.252, .257), new MeshStandardMaterial({ map, roughness: .95 }));
  slip.name = "corrected dispatch slip";
  slip.userData.hotspot = { kind: "cabinPlate", label: "Relay Six · allocation copy", hint: "inspect the correction" };
  return slip;
}

/** The salvage receiver on the porthole ledge. Its dial is legible in a close view. */
function receiver() {
  const set = new Group();
  const caseMat = metal("#424a44"), bakelite = metal("#292b27");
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

export function buildCabin(scene: Scene, floorY: number, wallZ: number, polarView: Texture | null, atlas: Texture | null) {
  const shell = new Group();
  shell.name = "Kharkivchanka No. 23";
  shell.position.z = wallZ;
  scene.add(shell);
  const enamel = new MeshStandardMaterial({ map: skin(atlas), roughness: 0.65, metalness: 0.18, side: DoubleSide, shadowSide: DoubleSide });
  const steel = metal("#414e4c"), alloy = metal("#a9afa5", 0.42), vermilion = metal("#984d36");
  const swatches = new Map<MeshStandardMaterial, Surface>();
  function clad(mat: MeshStandardMaterial, tile: Surface) {
    swatches.set(mat, tile);
    mat.map = atlas;
    return mat;
  }
  clad(steel, "enamel");
  const panels = new Map<MeshStandardMaterial, BufferGeometry[]>();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: MeshStandardMaterial) => {
    const parts = panels.get(mat) ?? [];
    const geometry = new BoxGeometry(w, h, d);
    const tile = swatches.get(mat);
    if (tile) mapSurface(geometry, tile);
    parts.push(geometry.translate(x, y, z));
    panels.set(mat, parts);
  };
  function fit(geometry: BufferGeometry, material: MeshStandardMaterial) {
    const parts = panels.get(material) ?? [];
    parts.push(geometry);
    panels.set(material, parts);
  }
  const height = hull.headroom, roof = floorY + height;
  const portY = floorY + hull.portHeight - hull.deck;
  const bow = noseX(hull.deck), brow = noseX(hull.deck + height);
  const length = rearX - bow, middle = (bow + rearX) / 2;
  const cornerY = floorY + hull.elbowHeight - hull.deck;
  const deck = metal("#48504b");
  box(length, .035, width, middle, floorY - .018, width / 2, deck);
  box(rearX-brow, .045, width, (brow+rearX)/2, roof+.022, width/2, metal("#aaa994"));
  box(.05, height, width, rearX+.025, floorY+height/2, width/2, steel);

  const side = new Shape().moveTo(bow, floorY).lineTo(rearX, floorY)
    .lineTo(rearX, roof).lineTo(brow, roof).lineTo(bow, cornerY).closePath();
  for (const x of ports) {
    const hole = new Path();
    hole.absarc(x, portY, radius, 0, 2*Math.PI, true);
    side.holes.push(hole);
  }
  const quarterCorners = [[-3.78,1.12],[-3.32,1.12],[-3.32,1.88],[-3.50,1.88]] as const;
  const quarterLight = new Path();
  for (const [index,[x,h]] of quarterCorners.entries()) {
    if (index === 0) quarterLight.moveTo(cabinX(x),floorY+h);
    else quarterLight.lineTo(cabinX(x),floorY+h);
  }
  quarterLight.closePath();
  side.holes.push(quarterLight);
  const wall = new ShapeGeometry(side, 28);
  shell.add(new Mesh(wall, enamel));
  const opposite = new Mesh(wall, enamel);
  opposite.position.z = width;
  shell.add(opposite);

  // Work in transverse distance and altitude to cut all four panes on the measured rake.
  const low = hull.elbowHeight, high = hull.deck + height;
  const gasket = metal("#32342d");
  const nose = new Shape().moveTo(-width/2,low).lineTo(width/2,low)
    .lineTo(width/2,high).lineTo(-width/2,high).closePath();
  for (const z of hull.windshields) {
    const cut = new Path();
    const w = .408, h = .446, y = hull.windshieldHeight;
    cut.moveTo(z-w,y-h).lineTo(z-w,y+h).lineTo(z+w,y+h).lineTo(z+w,y-h).closePath();
    nose.holes.push(cut);
  }
  const rake = new Matrix4().set(0,.40008,-1,cabinX(-5.1873+.050), 0,1,0,floorY-hull.deck,
    1,0,0,width/2, 0,0,0,1);
  shell.add(new Mesh(new ShapeGeometry(nose).applyMatrix4(rake),enamel));
  // Rolled rubber returns over the pinchweld, with the metal lip set behind the bead.
  const slant = Math.atan(.40008);
  const glassPoint = (alt: number, z: number) => new Vector3(noseX(alt),floorY+alt-hull.deck,z+width/2);
  for (const z of hull.windshields) {
    for (const sign of [-1,1]) {
      const along = glassPoint(hull.windshieldHeight, z + sign*.409);
      fit(new BoxGeometry(.018,.903/Math.cos(slant),.018).rotateZ(-slant)
        .translate(along.x+.003,along.y,along.z),gasket);
      const cross = glassPoint(hull.windshieldHeight + sign*.446,z);
      fit(new BoxGeometry(.024,.022,.836).rotateZ(-slant)
        .translate(cross.x+.005,cross.y,cross.z),gasket);
    }
  }
  function rod(a: Vector3, b: Vector3, radius: number, material: MeshStandardMaterial) {
    const direction = b.clone().sub(a);
    const tube = new CylinderGeometry(radius, radius, direction.length(), 8);
    tube.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),direction.normalize()));
    const mid = a.clone().lerp(b,.5);
    fit(tube.translate(mid.x,mid.y,mid.z),material);
  }
  for (const z of [.011,width-.011]) {
    for (const [i,[x,y]] of quarterCorners.entries()) {
      const [nextX,nextY] = quarterCorners[(i+1)%quarterCorners.length];
      rod(new Vector3(cabinX(x),floorY+y,z),new Vector3(cabinX(nextX),floorY+nextY,z),.016,gasket);
    }
  }
  // These two arms park on the outer face at the same pivots as the exterior detail kit.
  function wiper(a: Vector3,b: Vector3,radius: number) {
    a.x -= .032; b.x -= .032;
    rod(a,b,radius,gasket);
  }
  for (const z of [-.91,1.045]) {
    wiper(glassPoint(3.028,z),glassPoint(3.35,z+.416),.009);
    wiper(glassPoint(3.30,z+.18),glassPoint(3.40,z+.65),.012);
  }
  box(.06, low-hull.deck, width, bow-.026, (floorY+cornerY)/2, width/2, steel);

  for (const z of [.012,width-.012]) {
    box(length,.11,.016,middle,floorY+.66,z,vermilion);
    box(length,.012,.018,middle,floorY+.725,z,alloy);
  }
  for (let x=brow+.28; x<rearX; x+=.82) box(.036,.052,width,x,roof-.026,width/2,steel);
  // Pipes on saddles along the starboard shoulder. Both end below the roof, clear of the glass.
  const pipeLength = rearX - brow - .14;
  for (const y of [roof-.10, roof-.15]) {
    const pipe = new Mesh(new CylinderGeometry(.014,.014,pipeLength,10),alloy);
    pipe.rotation.z = Math.PI/2; pipe.position.set((brow+rearX)/2,y,.044); shell.add(pipe);
  }
  for (let x=brow+.2;x<rearX;x+=.65) box(.022,.10,.06,x,roof-.127,.025,steel);

  // Both original access leaves still show below and beside their forward portholes.
  for (const sign of [-1,1]) {
    const wallZ = sign === 1 ? 0 : width;
    const z = wallZ + .018*sign;
    for (const dx of [-.466,.466]) box(.015,1.78,.009,ports[0]+dx,floorY+.96,z,gasket);
    for (const h of [.07,1.85]) box(.946,.017,.009,ports[0],floorY+h,z,gasket);
    for (const h of [.41,1.68]) {
      box(.094,.067,.021,ports[0]-.467,floorY+h,z+.009*sign,steel);
      box(.025,.108,.034,ports[0]-.462,floorY+h,z+.019*sign,alloy);
    }
  }
  const frame = new Group(); frame.name = "window";
  frame.userData.hotspot = { kind: "time", label: "the porthole" };
  shell.add(frame);

  const rims: BufferGeometry[] = [], seals: BufferGeometry[] = [], panes: BufferGeometry[] = [];
  const studs = new InstancedMesh(new CylinderGeometry(.007,.007,.009,6),alloy,2*ports.length*10);
  const pose = new Object3D(); pose.rotation.x=Math.PI/2;
  let pin=0;
  for (const portSide of [false,true]) {
    const z = portSide ? width : 0, normal = portSide ? -1 : 1;
    for (const x of ports) {
      const rim = new RingGeometry(radius-.006,radius+.027,48);
      const glass = new CircleGeometry(radius,48);
      if (portSide) { rim.rotateY(Math.PI); glass.rotateY(Math.PI); }
      rims.push(rim.translate(x,portY,z+normal*.010));
      seals.push(new TorusGeometry(radius-.006,.012,6,48).translate(x,portY,z+normal*.014));
      panes.push(glass.translate(x,portY,z-normal*.008));
      for (let i=0;i<10;i++) {
        const angle=i*Math.PI/5;
        pose.position.set(x+(radius+.015)*Math.cos(angle),portY+(radius+.015)*Math.sin(angle),z+normal*.015);
        pose.updateMatrix(); studs.setMatrixAt(pin++,pose.matrix);
      }
    }
  }
  const glazing = new MeshBasicMaterial({color:"#c6d9db", transparent:true, opacity:.055, depthWrite:false});
  for (const [parts,mat] of [[rims,alloy],[seals,gasket],[panes,glazing]] as const) {
    frame.add(new Mesh(mergeGeometries(parts),mat));
    parts.forEach(geometry => geometry.dispose());
  }
  frame.add(studs);
  const plate = radioPlate(); plate.position.set(-0.965, 1.008, 0.027); shell.add(plate);
  // A bolted ledge for the operator's keepsakes below the main porthole.
  box(1.22, 0.025, 0.19, -1.08, 0.188, 0.09, steel);
  const radio = receiver(); radio.position.set(-0.73, 0.269, 0.086); shell.add(radio);
  const slip = dispatchSlip();
  slip.position.set(-1.413, .55, .035); slip.rotation.z = -.045; shell.add(slip);
  const shade = metal("#b9ad89");
  shade.emissive.set("#ffe4ae"); shade.emissiveIntensity = 0.9;
  shade.userData.standbyIntensity = .16;
  box(0.28, 0.067, 0.056, -0.965, 1.129, 0.045, steel);
  box(0.255, 0.042, 0.049, -0.965, 1.129, 0.083, shade);
  for (let i = -2; i <= 2; i++) box(0.006, 0.056, 0.052, -0.965 + i * 0.051, 1.129, 0.084, steel);
  const watchLight = new PointLight("#ffe3ae", 0.56, 1.9, 1.45);
  watchLight.position.set(-0.965, 1.07, 0.23); shell.add(watchLight);
  // Ribbed deck plates down the passage, kick panels, cable trunk and guarded overhead lamps.
  const casePaint = clad(metal("#78816c"), "enamel"), tread = deckMat();
  const veneer = clad(metal("#b99d79", .79), "birch");
  for (let x=bow+.31; x<rearX-.25; x+=.62) {
    box(.609,.014,1.20,x,floorY+.008,1.92,tread);
    for (const z of [1.39,2.45]) box(.57,.003,.012,x,floorY+.017,z,alloy);
    // Keep full sheets between doors and trim the last board against each jamb.
    for (const [start,end] of [[bow,ports[0]-.48],[ports[0]+.48,aftDoorX-.47],[aftDoorX+.47,rearX]]) {
      const left = Math.max(start,x-.304), right = Math.min(end,x+.304);
      if (right > left) box(right-left,.86,.022,(left+right)/2,floorY+.44,width-.014,veneer);
    }
  }

  // Surviving cross partitions. The central opening through both frames stays on the aisle.
  // The radio side jamb was cut back to admit the new bench; its reinforcing channel remains.
  function partition(x: number, from: number, to: number) {
    const span = to-from, center = (from+to)/2;
    box(.050,height,span,x,floorY+height/2,center,casePaint);
    for (const face of [-.028,.028]) box(.009,.87,span-.032,x+face,floorY+.46,center,veneer);
    for (const edge of [from+.013,to-.013]) box(.075,height,.034,x,floorY+height/2,edge,steel);
    for (const face of [-.039,.039]) box(.014,.019,span,x+face,floorY+.907,center,alloy);
  }
  partition(-1.85,0,1.11);
  partition(-.46,3.00,width);
  partition(4.10,0,1.20);
  partition(3.60,2.62,width);
  box(.076,.16,width,4.10,roof-.08,width/2,casePaint);
  box(.086,height-.16,.036,4.10,floorY+(height-.16)/2,1.22,alloy);
  // The insulated inner door slides along its starboard rail into a pocket behind the return.
  box(.067,1.86,1.19,4.16,floorY+.965,.65,steel);
  box(.030,1.78,1.12,4.204,floorY+.965,.65,casePaint);
  box(.034,.19,.040,4.236,floorY+1.08,1.17,alloy);
  box(.12,.046,2.70,4.14,roof-.16,1.37,steel);
  // The sanitary cubicle opens off the repair lobby. The short near return
  // and back jamb leave a 0.81 m opening without a door swinging into the vise.
  for (const [x,span] of [[4.15,.16],[5.12,.10]]) {
    box(span,height,.046,x,floorY+height/2,1.23,casePaint);
    box(span,.13,.052,x,floorY+.07,1.23,steel);
  }
  box(1.08,.14,.056,4.63,roof-.07,1.23,steel);
  // A boot lobby keeps snow off the repair bench. Its pocket opening sits
  // on the route from the boarding wheel to the warm cabin.
  for (const [left,right] of [[3.60,3.84],[4.76,rearX]]) {
    box(right-left,height,.042,(left+right)/2,floorY+height/2,2.60,casePaint);
    box(right-left,.16,.048,(left+right)/2,floorY+.09,2.60,alloy);
  }
  box(rearX-3.60,.12,.065,(3.60+rearX)/2,roof-.06,2.60,steel);
  // Crew-cut port boarding leaf. The original hull liner and its porthole remain
  // visible through the pressed frame, directly inside the exterior ladder.
  for (const x of [aftDoorX-.455,aftDoorX+.455])
    box(.026,1.86,.033,x,floorY+.98,width-.030,gasket);
  for (const h of [.055,1.91]) box(.935,.025,.033,aftDoorX,floorY+h,width-.030,gasket);
  box(.74,.31,.022,aftDoorX,floorY+.34,width-.043,alloy);
  for (const x of [ports[0]-.32,ports[0]+.32]) {
    for (const z of [.047,width-.047]) box(.125,.035,.062,x,floorY+1.06,z,steel);
  }
  // The old radio partition carries the physical break between the outside relay and the bench.
  box(.062,.31,.43,-1.782,floorY+1.35,.62,steel);
  box(.016,.289,.410,-1.744,floorY+1.35,.62,casePaint);
  for (const z of [.48,.63]) {
    fit(new CylinderGeometry(.030,.030,.028,12).rotateZ(-Math.PI/2)
      .translate(-1.727,floorY+1.32,z),alloy);
    fit(new CylinderGeometry(.020,.020,.030,12).rotateZ(-Math.PI/2)
      .translate(-1.717,floorY+1.32,z),gasket);
  }
  box(.052,.036,.108,-1.707,floorY+1.31,.75,vermilion);
  const tag = document.createElement("canvas"); tag.width=384; tag.height=112;
  const pen = tag.getContext("2d")!;
  pen.fillStyle="#d1c5a3"; pen.fillRect(0,0,384,112);
  pen.fillStyle="#354948"; pen.font="bold 30px monospace"; pen.fillText("HF IN  /  LOCAL",15,43);
  pen.font="24px monospace"; pen.fillText("NO AUTO DISPATCH",15,88);
  const labelMap = new CanvasTexture(tag); labelMap.colorSpace=SRGBColorSpace;
  const isolator = new Mesh(new PlaneGeometry(.32,.091),new MeshStandardMaterial({map:labelMap,roughness:.82}));
  isolator.rotation.y=Math.PI/2; isolator.position.set(-1.733,floorY+1.44,.62);
  isolator.userData.hotspot={ kind:"cabinPlate", label:"Radio isolation panel", hint:"inspect panel" };
  shell.add(isolator);
  // Filled cleat holes and the remaining ceiling channel mark the shortened workroom wall.
  box(.068,.045,1.22,.64,roof-.056,width-.61,casePaint);
  for (const y of [.31,.75,1.06,1.78]) box(.045,.036,.012,.64,floorY+y,width-.022,alloy);
  for (const x of [-2.22,-.24,1.75,3.79,4.76]) {
    box(.48,.065,.16,x,roof-.06,2.29,steel);
    box(.43,.036,.12,x,roof-.103,2.29,shade);
    for (const dx of [-.16,0,.16]) box(.012,.043,.134,x+dx,roof-.105,2.29,steel);
  }
  for (const [x, hue] of [[-2.35,"#ffdab1"],[2.14,"#eef1d1"]] as const) {
    const light = new PointLight(hue, 4.1, 5.5, 1.65);
    light.userData.standbyIntensity = .75;
    light.position.set(x,roof-.16,2.29); shell.add(light);
  }
  // Structural members share materials and stay fixed. Batch them without merging the hotspots.
  for (const [material, parts] of panels) {
    const mesh = new Mesh(mergeGeometries(parts), material);
    mesh.userData.deck = material === deck || material === tread;
    shell.add(mesh);
    for (const part of parts) part.dispose();
  }
  const landscape = new MeshBasicMaterial({ map: polarView, color: polarView ? "#ffffff" : "#a9c4d1", toneMapped: false });
  const view = new Mesh(new PlaneGeometry(14,5.0),landscape);
  view.position.set(middle,.70,-1.2); shell.add(view);
  view.userData.backdrop=true;
  const farView = view.clone();
  farView.rotation.y=Math.PI; farView.position.z=width+1.2; shell.add(farView);
  const windscreen = new Mesh(new PlaneGeometry(8.0,3.8),landscape);
  windscreen.rotation.y=Math.PI/2; windscreen.position.set(bow-.40,floorY+1.46,width/2);
  windscreen.userData.backdrop=true; shell.add(windscreen);
  const dusk = new Color(polarView ? "#ffffff" : "#a9c4d1"), night = new Color("#536e98");
  return {
    frame, x: ports[0], y: portY, radius,
    blend(k: number) { landscape.color.copy(dusk).lerp(night, k); },
  };
}
