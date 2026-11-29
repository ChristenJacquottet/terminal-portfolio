import { compactTouch } from "./device";
// Fixed fittings in hull coordinates, measured up from the deck. Each bay batches its hardware
// into a single coloured mesh, so bolts, crops and straps don't each cost a draw call.
import {
  BoxGeometry,
  BufferAttribute,
  Cache,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  DataTexture,
  RepeatWrapping,
  Group,
  InstancedMesh,
  LatheGeometry,
  Object3D,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  type Texture,
  TextureLoader,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { mapSurface, type Surface } from "./cabin-surfaces";
type Finish = string | { tint: string; surface: Surface };
const cloth = (tint: string): Finish => ({ tint, surface: "canvas" });

type XYZ = [number, number, number];
const steel = "#485353",
  brass = "#b9a271",
  primer = "#a35239",
  cream = "#cec7a7",
  ink = "#293137",
  olive = "#77816b",
  blue = "#52727c",
  rubber = "#353935",
  wood: Finish = { tint: "#d4b498", surface: "birch" };
const half = Math.PI / 2;
// Four scanned finishes in one atlas. Wrap labels address one strip of the lower-left tile.
type Trim = "foil" | "wool" | "panel" | 0 | 1 | 2 | 3;
function mapTrim(g: BufferGeometry, tile: Trim) {
  const uv = g.attributes.uv;
  const label = typeof tile === "number";
  const left = tile === "wool" || tile === "panel" ? .5 : 0;
  const bottom = tile === "foil" || tile === "wool" ? .5 : 0;
  for (let i = 0; i < uv.count; i++) {
    const v = label ? (3 - tile + .025 + uv.getY(i) * .95) / 4 : uv.getY(i);
    uv.setXY(i, left + (8 + uv.getX(i) * 496) / 1024, bottom + (8 + v * 496) / 1024);
  }
}

class Bay {
  constructor(private readonly material: MeshStandardMaterial, private readonly trimMaterial: MeshStandardMaterial) {}
  readonly group = new Group();
  private parts: BufferGeometry[] = [];
  private trimParts: BufferGeometry[] = [];
  shape(g: BufferGeometry, colour: Finish, p: XYZ, rotation: XYZ = [0, 0, 0], tile?: Trim) {
    if (g.index) {
      const flat = g.toNonIndexed();
      g.dispose();
      g = flat;
    }
    if (tile === undefined) mapSurface(g, typeof colour === "string" ? "enamel" : colour.surface);
    else mapTrim(g, tile);
    g.clearGroups();
    g.rotateX(rotation[0])
      .rotateY(rotation[1])
      .rotateZ(rotation[2])
      .translate(...p);
    const c = new Color(typeof colour === "string" ? colour : colour.tint),
      count = g.attributes.position.count;
    const rgb = new Uint8Array(count * 3);
    const tint = [Math.round(255*c.r), Math.round(255*c.g), Math.round(255*c.b)];
    for (let i = 0; i < count; i++) rgb.set(tint, 3*i);
    g.setAttribute("color", new BufferAttribute(rgb, 3, true));
    (tile === undefined ? this.parts : this.trimParts).push(g);
  }
  box(p: XYZ, size: XYZ, colour: Finish, radius = 0, tilt: XYZ = [0, 0, 0]) {
    this.shape(radius ? new RoundedBoxGeometry(...size, 1, radius) : new BoxGeometry(...size), colour, p, tilt);
  }
  can(p: XYZ, r: number, h: number, colour: Finish, tilt: XYZ = [0, 0, 0], rTop = r) {
    this.shape(new CylinderGeometry(rTop, r, h, r < .012 ? 8 : r < .035 ? 12 : 20), colour, p, tilt);
  }
  loop(p: XYZ, r: number, thickness: number, colour: Finish, rot: XYZ = [0, 0, 0]) {
    this.shape(new TorusGeometry(r, thickness, 5, r < .065 ? 16 : 24), colour, p, rot);
  }
  pipe(points: XYZ[], r: number, colour: Finish) {
    const path = new CatmullRomCurve3(points.map((a) => new Vector3(...a)));
    this.shape(new TubeGeometry(path, Math.max(8, points.length * 3), r, 6, false), colour, [0, 0, 0]);
  }
  soft(p: XYZ, size: XYZ, colour: Finish, tilt: XYZ = [0, 0, 0]) {
    this.shape(new SphereGeometry(1, 12, 8).scale(...size), colour, p, tilt);
  }
  finish() {
    for (const [parts, material] of [[this.parts, this.material], [this.trimParts, this.trimMaterial]] as const) {
      if (!parts.length) continue;
      const combined = mergeGeometries(parts);
      this.group.add(new Mesh(mergeVertices(combined), material));
      parts.forEach(p => p.dispose());
      combined.dispose();
    }
    return this.group;
  }
  panel(p: XYZ, w: number, h: number, yaw: number, draw: (g: CanvasRenderingContext2D) => void, pixels = 768) {
    const c = document.createElement("canvas");
    c.width = pixels;
    c.height = Math.round(pixels * 320 / 768);
    const ctx = c.getContext("2d")!;
    ctx.scale(c.width / 768, c.height / 320);
    draw(ctx);
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    const plate = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map, roughness: 0.76 }));
    plate.position.set(...p);
    plate.rotation.y = yaw;
    this.group.add(plate);
    return plate;
  }
  plate(p: XYZ, w: number, h: number, yaw: number, header: string, lines: string[], bg = cream, fg = ink) {
    const plate = this.panel(p, w, h, yaw, (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, 768, 320);
      g.strokeStyle = fg;
      g.lineWidth = 3;
      g.strokeRect(12, 12, 744, 296);
      g.fillStyle = fg;
      g.font = "bold 53px monospace";
      g.fillText(header, 33, 80, 700);
      g.fillRect(32, 101, 704, 3);
      g.font = "40px monospace";
      lines.forEach((line, i) => g.fillText(line, 33, 161 + i * 58, 700));
      for (const x of [18, 750])
        for (const y of [18, 302]) {
          g.beginPath();
          g.arc(x, y, 5, 0, 2 * Math.PI);
          g.fill();
        }
    });
    plate.userData.hotspot = { kind: "cabinPlate", label: header, hint: "inspect plate" };
  }
}

function wheelhouse(b: Bay) {
  // Narrow side-by-side seats, steering clutches, engine cover and a paper route kept at eye level.
  for (const z of [1.45, 2.48]) {
    b.box([-3.01, 0.31, z], [0.45, 0.38, 0.48], olive, 0.045);
    for (const dz of [-0.2, 0.2]) b.box([-3.09, 0.12, z + dz], [0.66, 0.07, 0.055], steel);
    b.box([-3.56, .23, z], [.17, .38, .39], olive, .025);
    for (const dz of [-0.12, 0.12]) {
      b.can([-3.56, .422, z + dz], .045, .025, rubber, [0, 0, 0], .031);
      b.pipe(
        [
          [-3.56, 0.42, z + dz],
          [-3.53, 0.66, z + dz],
          [-3.46, 0.85, z + dz],
        ],
        0.017,
        steel,
      );
      // Cast phenolic handgrips swell at both ends so mittens cannot slip off.
      const grip = [[.015,0],[.027,.009],[.027,.019],[.023,.026],[.021,.055],
        [.023,.085],[.031,.101],[.03,.111],[.022,.118],[.001,.121]];
      b.shape(new LatheGeometry(grip.map(([r,h]) => new Vector2(r,h)),16),
        "#514c40", [-3.468,.828,z+dz], [0,0,-.29]);
    }
  }
  b.box([-3.98, 0.73, 1.91], [0.43, 0.47, 2.31], olive, 0.035);
  b.box([-3.91, 1.01, 1.9], [0.56, 0.1, 2.39], steel, 0.025);
  b.plate([-3.748, 0.73, 2.5], 0.53, 0.2, half, "ROUTE / 06", ["FLAGS TO RIDGE", "LAST FIX  04:10"]);
  // Use the same millimetre-per-pixel scale for the printed faces and the turned rings.
  const instruments = [[140,150,117], [375,132,85], [600,132,85]];
  const dialFaces = b.panel([-3.749, .8, 1.49], .768, .32, half, (g) => {
    for (const [x, y, r] of instruments) {
      g.fillStyle = "#a4a48d";
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
      g.fillStyle = "#242927";
      g.beginPath();
      g.arc(x, y, r - 8, 0, 7);
      g.fill();
      g.save();
      g.translate(x, y);
      for (let i = 0; i < 27; i++) {
        let a = -2.4 + i * 0.184;
        g.save();
        g.rotate(a);
        g.fillStyle = "#e4d9b6";
        g.fillRect(-2, -r + 16, 4, i % 3 ? 10 : 18);
        g.restore();
      }
      g.fillStyle = "#dfdebf";
      g.font = "bold 20px monospace"; g.textAlign = "center";
      g.fillText(x === 140 ? "ОБ/МИН" : x === 375 ? "МАСЛО" : "ТЕМП", 0, 32);
      for (let number = 0; number <= 6; number++) {
        const a = -2.4 + number * .79;
        g.fillText(String(number), (r-38)*Math.sin(a), -(r-38)*Math.cos(a)+5);
      }
      g.rotate(x / 280 - 1.6);
      g.fillStyle = "#f4ac6c";
      g.fillRect(-3, -r + 31, 6, r - 16);
      g.fillStyle = "#978e71"; g.beginPath(); g.arc(0,0,8,0,Math.PI*2); g.fill();
      g.restore();
    }
  });
  dialFaces.material.alphaTest = .5;
  for (const [px, py, radius] of instruments) {
    const r = radius / 1000;
    const bezel = [[r+.008,-.011],[r+.010,-.006],[r+.010,.002],[r+.006,.007],
      [r+.001,.007],[r-.003,.003],[r-.003,0]];
    b.shape(new LatheGeometry(bezel.map(([rad,h]) => new Vector2(rad,h)),40),
      "#9a9e8d", [-3.749,.8+(160-py)/1000,1.49+(384-px)/1000], [0,0,-half]);
  }
  for (let i = 0; i < 6; i++)
    b.can([-3.73, 0.59, 1.21 + i * 0.13], 0.018, 0.038, i === 2 ? primer : brass, [0, 0, half]);
  b.box([-3.56, 0.37, 0.45], [0.96, 0.57, 0.58], primer, 0.035);
  for (let i = 0; i < 9; i++) b.box([-3.94 + i * 0.085, 0.66, 0.43], [0.035, 0.018, 0.4], rubber);
  for (const z of [1.45, 2.48]) {
    if (z === 2.48) continue; // Oleg hangs his map satchel on this backrest.
    b.box([-2.71, 0.87, z], [0.026, 0.21, 0.29], olive, 0.018, [0, 0, 0.1]);
    b.box([-2.69, 0.96, z], [0.012, 0.014, 0.28], brass);
  }
  // A folding sill shelf holds the repeater clear of the centre engine-cover handle.
  b.box([-3.93,1.343,1.78], [.205,.193,.39], "#65675b", .021);
  b.box([-3.82,1.343,1.78], [.027,.174,.365], ink, .009);
  b.panel([-3.803,1.360,1.754], .245,.090,half, g => {
    g.fillStyle = "#182e2d"; g.fillRect(0,0,768,320);
    g.fillStyle = "#84bbae"; g.font = "bold 87px monospace"; g.fillText("HF   /   SIX",32,111);
    for (let i=0; i<20; i++) {
      g.fillStyle = i<13 ? "#9fc7a5" : "#3d5950";
      g.fillRect(38+i*33,180-i*2,22,45+i*2);
    }
    g.fillStyle = "#d7c390"; g.font = "37px monospace"; g.fillText("VOICE WATCH",36,286);
  });
  for (const z of [1.62,1.92]) {
    b.box([-3.93,1.444,z], [.186,.012,.022], cloth("#9f8058"));
    b.can([-3.801,1.313,z],.022,.023,rubber,[0,0,half]);
    b.box([-3.786,1.324,z], [.004,.012,.004], cream);
  }
  for (const [index,z] of [1.615,1.646].entries()) {
    b.can([-3.806,1.385,z],.014,.024,brass,[0,0,half]);
    b.pipe([[-3.79,1.385,z],[-3.746,1.345,z-.012],[-3.756,1.253,z-.062],
      [-3.862,1.252,z-.107],[-3.963,1.251,z-.126]], .006, index ? rubber : primer);
  }
  // The route survives a dead dispatch terminal as a grease-pencil line on a folded chart.
  const chart = b.panel([-4.068, 1.312, 2.565], 0.65, 0.36, 0, (g) => {
    g.fillStyle = "#cabd95";
    g.fillRect(0, 0, 768, 320);
    g.strokeStyle = "#a89873";
    g.lineWidth = 2;
    for (let i = 0; i < 22; i++) {
      g.beginPath();
      for (let x = 0; x <= 768; x += 6) {
        const y = 10 * i + 43 * Math.sin(x / 116 + i * 0.11) + 16 * Math.cos(x / 43 + i * 0.15);
        if (x) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = "#49565b";
    g.setLineDash([7, 7]);
    g.strokeRect(26, 18, 715, 278);
    g.setLineDash([]);
    // The terminal plotted the dashed crossing. Oleg marked the open lead and a new flag line.
    g.setLineDash([10,6]); g.strokeStyle = "#696b61"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(189,214); g.lineTo(420,199); g.lineTo(528,143); g.stroke();
    g.setLineDash([]); g.fillStyle = "#527582";
    g.beginPath(); g.moveTo(392,157); g.lineTo(447,217); g.lineTo(420,202); g.lineTo(390,171); g.fill();
    g.font = "italic bold 29px serif"; g.fillText("open lead / O.", 428,246);
    g.strokeStyle = "#934b37";
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(40, 238);
    g.lineTo(189, 214);
    g.lineTo(344, 126);
    g.lineTo(528, 143);
    g.lineTo(666, 63);
    g.stroke();
    g.fillStyle = "#444e4c";
    g.font = "bold 27px monospace";
    g.fillText("06    /    RIDGE TRAVERSE", 38, 54);
    g.fillText("x SIX", 604, 96);
    g.fillStyle = "#8b4934";
    for (const [x,y] of [[189,214],[344,126],[528,143]]) {
      g.beginPath(); g.moveTo(x,y); g.lineTo(x,y-22); g.lineTo(x+13,y-19);
      g.lineTo(x+2,y-13); g.lineTo(x+2,y); g.fill();
    }
    g.font = "italic 22px serif";
    g.fillText("flags walked   04:31", 65, 280);
    g.fillStyle = "#eee2bf";
    g.fillRect(373, 0, 3, 320);
  });
  chart.rotation.set(-Math.PI / 9, half, 0, "YXZ");
  b.box([-3.94, 1.106, 2.94], [0.21, 0.09, 0.23], ink, 0.014);
  b.soft([-3.94, 1.157, 2.94], [0.077, 0.045, 0.077], brass);
  b.pipe(
    [
      [-3.75, 0.69, 0.95],
      [-3.62, 0.44, 0.92],
      [-3.7, 0.25, 1.01],
      [-3.89, 0.26, 1.15],
    ],
    0.013,
    rubber,
  );
}

function berths(b: Bay, bedding?: Group) {
  if (bedding) b.group.add(bedding);
  for (const deck of [.68744, 1.40744]) {
    b.box([-2.78,deck-.111,.38],[1.73,.055,.66],steel,.012);
    b.box([-2.78,deck-.039,.38],[1.68,.092,.63],cloth("#80755a"),.026);
    if (!bedding) {
      b.box([-2.96, deck + .025, .38], [1.25, .058, .63], cloth("#808b83"), .025);
      b.soft([-2.15, deck + .06, .38], [.195, .06, .26], cloth("#c9c2ab"));
    }
    // Continuous perimeter tube returns into wall shoes at both ends of the canvas sling.
    b.pipe([[-3.604, deck-.087, .08], [-3.604, deck-.087, .65],
      [-3.59, deck-.087, .707], [-3.53, deck-.087, .724]], .018, steel);
    b.can([-2.79, deck-.087, .724], .018, 1.49, steel, [0,0,half]);
    b.pipe([[-2.045, deck-.087, .724], [-1.98, deck-.087, .714],
      [-1.961, deck-.087, .67], [-1.961, deck-.087, .08]], .018, steel);
    for (const x of [-3.49,-2.79,-2.02]) {
      b.can([x, deck-.087, .724], .021, .034, "#868777", [0,0,half]);
    }
    // A pair of wall cleats carries the load underneath the canvas sling.
    for (const x of [-3.51,-2.23]) {
      b.box([x,deck-.188,.063], [.062,.205,.019], "#52635e", .005);
      b.pipe([[x,deck-.262,.075],[x,deck-.258,.114],
        [x,deck-.114,.547],[x,deck-.101,.651]], .012, "#69756b");
      b.can([x,deck-.262,.077], .008,.012, brass, [half,0,0]);
    }
  }
  for (const x of [-2.18, -1.98]) b.can([x, 0.69, 0.8], 0.018, 1.36, steel);
  for (const y of [0.26, 0.51, 0.76, 1.01, 1.26]) {
    b.can([-2.08,y,.8], .017,.206, "#847f6e", [0,0,half]);
    for (const x of [-2.166,-1.994]) b.can([x,y,.80], .022,.027, steel, [0,0,half]);
    b.can([-2.08,y,.80], .019,.114, "#696d62", [0,0,half]);
  }
  for (const x of [-3.37, -2.75]) {
    b.box([x, 0.245, 0.39], [0.54, 0.35, 0.55], olive, 0.028);
    for (const dx of [-0.17, 0.17]) b.box([x + dx, 0.245, 0.67], [0.037, 0.34, 0.016], brass);
    b.box([x, 0.29, 0.69], [0.14, 0.027, 0.03], rubber);
  }
  b.plate([-2.8, 1.05, 0.045], 0.58, 0.2, 0, "WATCH HANDOVER", ["01—07   NIKA / HF", "07—13   OLEG / ENGINE"]);
  b.pipe(
    [
      [-3.59, 1.82, 0.1],
      [-3.02, 1.73, 0.11],
      [-2.54, 1.75, 0.1],
      [-1.96, 1.82, 0.1],
    ],
    0.008,
    ink,
  );
  // A jacket on the end hook, and wet boots left toe-out under the ladder.
  const coat = cloth("#a87444");
  b.pipe(
    [
      [-3.55, 1.65, 0.1],
      [-3.55, 1.63, 0.22],
      [-3.55, 1.68, 0.24],
    ],
    0.012,
    brass,
  );
  b.box([-3.55, 1.43, 0.22], [0.24, 0.37, 0.085], coat, 0.035);
  for (const side of [-1, 1])
    b.soft([-3.55 + side * 0.144, 1.42, 0.22], [0.05, 0.19, 0.044], coat, [0, 0, side * 0.17]);
  b.box([-3.55, 1.44, 0.269], [0.009, 0.31, 0.008], ink);
  for (const x of [-2.14, -1.97]) {
    b.soft([x, 0.085, 0.87], [0.063, 0.067, 0.124], rubber);
    b.can([x, 0.155, 0.83], 0.058, 0.18, "#635544");
    b.can([x, 0.246, 0.83], 0.051, 0.004, ink);
  }
  // Two pocket volumes ride in the sling. Covers overhang the scuffed page edges.
  for (const [x,h,w,tint,roll] of [
    [-3.397, .175, .133, "#678085", -.075],
    [-3.273, .154, .097, "#ac724b", .12],
  ] as const) {
    b.box([x,1.264,.755], [w-.006,h-.005,.021], "#d0c49c", 0, [0,0,roll]);
    for (const z of [.741,.770]) b.box([x,1.264,z], [w,h,.004], cloth(tint), 0, [0,0,roll]);
    b.box([x-.5*w,1.264,.755], [.008,h,.030], cloth(tint), 0, [0,0,roll]);
    b.box([x,1.31,.774], [w*.68,.010,.002], "#cfbe8d", 0, [0,0,roll]);
  }
  b.can([-3.233,1.291,.757],.0045,.151,"#c8a465",[0,0,-.16]);

}

function galley(b: Bay) {
  // A shallow cabinet void accommodates the drop of the pressed bowl.
  b.box([-.93, .473, 3.17], [1.91, .786, .55], olive, .025);
  b.box([-.656, .907, 3.17], [1.36, .106, .55], olive, .012);
  // Four sections leave an actual opening below the rolled sink flange.
  for (const [x, z, w, d] of [
    [-.653, 3.13, 1.446, .67], [-1.89, 3.13, .08, .67],
    [-1.613, 2.874, .474, .158], [-1.613, 3.396, .474, .138],
  ]) b.box([x, 1, z], [w, .075, d], wood, .012);
  for (const [door, x] of [-1.58, -0.95, -0.32].entries()) {
    // A birch offcut replaces the door under the sink. Two strap hinges
    // distribute its weight and a folded metal shoe protects the wet end grain.
    b.box([x, 0.54, 2.88], [0.58, 0.73, 0.035], door === 0 ? wood : cream, 0.016);
    if (door === 0) {
      b.box([x, .207, 2.86], [.565, .052, .014], steel, .004);
      for (const y of [.31, .74]) {
        b.box([x - .184, y, 2.855], [.19, .027, .009], steel, .004);
        b.can([x - .273, y, 2.847], .011, .046, steel);
        b.can([x - .107, y, 2.849], .007, .006, brass, [half, 0, 0]);
      }
    } else {
      const face = new PlaneGeometry(.55, .68);
      const uv = face.attributes.uv;
      if (door === 1) {
        for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - .82*uv.getX(i), .10 + .9*uv.getY(i));
      }
      b.shape(face, door === 1 ? "#c0b99e" : "#ded6bc", [x, .54, 2.859], [0, Math.PI, 0], "panel");
      for (const y of [0.27, 0.32, 0.37]) b.box([x, y, 2.856], [0.26, 0.012, 0.008], olive);
    }
    b.box([x + (door === 0 ? .15 : 0), 0.81, 2.847], [0.16, 0.024, 0.035], steel, 0.008);
  }
  for (const [i, x] of [-1.01, -0.83].entries()) {
    const cupWall = [[0,0],[.034,0],[.042,.004],[.046,.094],[.048,.102],[.047,.106],
      [.043,.106],[.041,.099],[.037,.013],[0,.012]];
    const counterTop = 1.0375, glaze = i ? primer : cream;
    b.shape(new LatheGeometry(cupWall.map(([r,h]) => new Vector2(r,h)),32), glaze, [x,counterTop,2.99]);
    if (i) b.can([x,1.118,2.99],.0402,.002,"#49362a");
    // The two ends seat in the outside wall. Both turn outward before the bend.
    b.pipe([[x+.0445,1.119,2.99],[x+.056,1.120,2.99],[x+.074,1.116,2.99],
      [x+.080,1.104,2.99],[x+.076,1.088,2.99],[x+.057,1.069,2.99],
      [x+.0428,1.066,2.99]], .005, glaze);
  }
  // The bread card belongs to an actual meal: a cut loaf and the heel saved for next watch.
  b.box([-1.016,1.05,3.23],[.348,.023,.23],wood,.009,[0,.075,0]);
  for (const x of [-1.46, -.91, -.36]) {
    b.box([x,1.979,3.321],[.53,.203,.256], olive,.014);
    b.shape(new PlaneGeometry(.503,.174),"#c5c3ac",[x,1.979,3.186],[0,Math.PI,0],"panel");
    for (let slot = -3; slot<=3; slot++) b.box([x+slot*.031,1.951,3.182],[.016,.048,.005], steel);
    b.box([x+.168,1.986,3.172],[.045,.014,.018], brass,.003);
  }
  b.box([-0.91, 1.62, 3.31], [1.88, 0.036, 0.31], wood);
  for (let i = 0; i < 11; i++) {
    const x = -1.72 + i * 0.15;
    b.can([x, 1.729, 3.3], .061, .182, steel);
    const label = new CylinderGeometry(.062, .062, .152, 20, 1, true);
    b.shape(label, "#ffffff", [x, 1.729, 3.3], [0, 2.7 + i * .62, 0], (i % 4) as 0 | 1 | 2 | 3);
    b.can([x, 1.823, 3.3], 0.063, 0.01, steel);
  }
  b.pipe(
    [
      [-1.82, 1.636, 3.173], [-1.82, 1.729, 3.173],
      [-1.809, 1.74, 3.173], [-1.79, 1.74, 3.173],
      [-.05, 1.74, 3.173], [-.031, 1.74, 3.173],
      [-.02, 1.729, 3.173], [-.02, 1.636, 3.173],
    ],
    0.011,
    steel,
  );
  b.plate([-.963, 1.33, 3.414], 0.52, 0.21, Math.PI, "PANTRY / 2 CREW", ["OATS  18 KG", "BEANS  11 KG"]);
  b.can([-0.85, 0.82, 2.8], 0.012, 0.32, steel, [0, 0, half]);
  for (const x of [-1.009, -.691]) {
    b.can([x,.82,2.83], .008, .062, steel, [half,0,0]);
  }
  b.plate(
    [-1.5, 1.4, 3.414],
    0.34,
    0.17,
    Math.PI,
    "NIKA'S BREAD",
    ["2 CUPS  /  1 TIN", "SAVE THE HEEL"],
    "#cca776",
  );
  for (let i = 0; i < 4; i++) {
    const x = -1.7 + i * 0.39;
    b.pipe(
      [
        [x, 1.78, 3.45],
        [x, 1.83, 3.43],
        [x + 0.08, 1.84, 3.39],
      ],
      0.006,
      brass,
    );
  }
}

/** Blender supplies two complete plant meshes. The geometry and leaf map are shared by every tray. */
function garden(b: Bay, rack: Group, hasPower: () => boolean, enamel?: MeshStandardMaterial) {
  rack.traverse(part => {
    if (!(part instanceof Mesh)) return;
    const mat = part.material as MeshStandardMaterial;
    if (mat.name === "Enamel and rubber" && enamel) part.material = enamel;
    if (mat.name === "Galvanized sheet and ferrules" && enamel) {
      mat.roughnessMap = enamel.roughnessMap;
      mat.roughness = .87;
      mat.normalMap = enamel.normalMap;
      mat.normalScale.set(.17, .17);
      mat.needsUpdate = true;
    }
    if (mat.name === "Tube glass") {
      mat.emissive.setHex(0xffebbf);
      part.onBeforeRender = () => { mat.emissiveIntensity = hasPower() ? .65 : 0; };
    }
  });
  rack.updateMatrixWorld(true);
  const plant = new Object3D();
  for (const species of ["Chard", "Cress"]) {
    const template = rack.getObjectByName(species) as Mesh;
    const positions: XYZ[] = [];
    for (const [tier, y] of [.57, 1.22].entries()) {
      for (const [tray, x] of [.52, 1.06, 1.60].entries()) {
        if ((tray === 1) !== (species === "Cress")) continue;
        for (let cell = 0; cell < 6; cell++) {
          // Nika has cut the two front plants from the upper port tray for supper.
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
    b.group.add(crop);
  }
  b.group.add(rack);
  // Original workroom table. The leaf meets a wall cleat and the near edge bears on a folding leg.
  b.box([2.52,.77,3.027],[.79,.045,.86],wood,.018);
  b.box([2.52,.735,3.458],[.76,.08,.066],olive,.009);
  for (const x of [2.23,2.81]) {
    b.can([x,.778,3.42],.014,.095,brass,[0,0,half]);
    b.box([x,.74,3.41],[.076,.01,.094],steel,.004);
  }
  b.pipe([[2.23,.749,2.70],[2.23,.046,2.70],[2.25,.025,2.70],
    [2.78,.025,2.70],[2.81,.049,2.70],[2.81,.749,2.70]],.018,steel);
  for (const x of [2.23,2.81]) b.box([x,.013,2.70],[.055,.026,.054],rubber,.005);
  b.box([2.53,.46,2.60],[.38,.076,.30],blue,.028);
  for (const x of [2.39,2.67]) b.box([x,.222,2.60],[.033,.445,.22],steel);
  // Nika records seed viability on paper whenever the local inference rack is off.
  const ledger = b.panel([2.52,.795,3.00],.242,.163,0,g => {
    g.fillStyle="#d8c9a5"; g.fillRect(0,0,768,320);
    g.fillStyle="#48544b"; g.font="bold 49px monospace"; g.fillText("GERMINATION  /  23",27,67);
    g.font="37px monospace"; g.fillText("CRESS     18 / 20",28,145); g.fillText("CHARD      7 / 12",28,208);
    g.font="italic 34px Georgia"; g.fillText("Keep the last tray for Six.   N.",27,280);
  },384);
  ledger.rotation.set(-half,0,.11);

  for (const [x, note] of [[.382, "leave for seed"], [1.613, "cut  05:40"]] as const) {
    b.panel([x, 1.474, 2.958], .132, .052, Math.PI, g => {
      g.fillStyle = "#d2c6a5";
      g.fillRect(0, 0, 768, 320);
      g.strokeStyle = "#a29b80";
      g.lineWidth = 5;
      g.strokeRect(13, 13, 742, 294);
      g.translate(36, 215);
      g.rotate(-.035);
      g.fillStyle = "#414640";
      g.font = "italic 119px Georgia, serif";
      g.fillText(note, 0, 0, 692);
    }, 192);
  }
  b.plate([1.08, .25, 2.899], .46, .16, Math.PI, "RETURN / 18 L", ["TOP UP AT DUSK"]);
  for (const [i, x] of [.52, 1.06, 1.60].entries()) {
    b.plate([x, .655, 2.909], .19, .055, Math.PI, ["CHARD", "CRESS", "CHARD"][i], []);
  }
  b.plate([1.07, 1.91, 2.86], .69, .19, Math.PI, "NURSERY / 03",
    ["CHARD   ·   CRESS", "SAVE SEED FOR RELAY 6"], "#dbce9c");
}

function service(b: Bay) {
  // Opposite ends of the wet bay keep the wash closet separate from the drinking-water circuit.
  b.box([4.09,0.09,3.15], [.90, 0.11, 0.91], steel, 0.04);
  const porcelain = "#dddaca", seat = "#736d5c";
  b.box([4.320,.75,3.52], [.39,.42,.16], porcelain, .025);
  b.box([4.320,.969,3.52], [.404,.034,.174], porcelain, .014);
  b.can([4.150,.889,3.428], .018,.021,brass,[half,0,0]);
  b.box([4.177,.888,3.413], [.078,.016,.015],steel,.007);
  // A continuous vitreous profile uses the wash tray as its mounting flange.
  const profile = [[.114,0],[.128,.012],[.12,.047],[.092,.074],[.093,.137],
    [.111,.176],[.157,.220],[.187,.275],[.199,.319],[.202,.331],
    [.199,.341],[.184,.345],[.171,.334],[.162,.31],[.126,.233],[.077,.188],[.023,.16],[.001,.16]];
  const bowl = new LatheGeometry(profile.map(([r,y]) => new Vector2(r,y)), 32);
  b.shape(bowl.scale(.94,1,1.16),porcelain,[4.301,.145,3.229]);
  const seatRing = new TorusGeometry(.168,.02,8,40).rotateX(half).scale(.98,.68,1.18);
  b.shape(seatRing,seat,[4.301,.504,3.226]);
  for (const x of [4.206,4.396]) {
    b.can([x,.507,3.394],.012,.043,brass,[0,0,half]);
    b.box([x,.497,3.394],[.023,.034,.06],steel,.005);
    b.can([x,.162,3.23],.016,.012,steel);
  }
  b.pipe([[4.322,.55,3.51],[4.322,.416,3.51],[4.310,.403,3.404]],.023,porcelain);
  b.pipe(
    [
      [3.66,1.9,3.74],
      [3.66,1.9,2.77],
      [4.55,1.9,2.77],
    ],
    0.018,
    brass,
  );
  // One hanging fabric surface; the ring positions follow the peaks of the pleats.
  const curtain = new PlaneGeometry(1, 1, 48, 6);
  const cp = curtain.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const u = cp.getX(i)+.5, v = cp.getY(i)+.5, wave = Math.cos(u*16*Math.PI);
    cp.setXYZ(i, .034*wave + .013*Math.sin(v*5+u*8)*(1-v),
      1.41*v + .019*wave*(1-v), u*(.47 + .06*(1-v)));
  }
  curtain.computeVertexNormals();
  b.shape(curtain, cloth("#a19c77"), [3.665,.44,3.232]);
  for (let i=0; i<=8; i++) b.loop([3.691,1.869,3.232+.47*i/8],.035,.0045,steel);
  // Transit cradle for the two fuel cans recorded in watch.log. The meter rides above splash height.
  b.box([4.815,.142,2.858], [.394,.024,.46], steel, .006);
  for (const x of [4.65,4.97]) {
    b.box([x,.069,2.658], [.026,.135,.032],steel,.003);
    b.box([x,.012,2.658], [.058,.015,.068],steel,.003);
  }
  for (const z of [2.632,3.084]) {
    b.box([4.815,.173,z], [.393,.051,.014], steel);
    b.box([4.626,.274,z], [.022,.249,.021], steel, .005);
  }
  b.box([4.625,.367,2.858], [.016,.041,.458], cloth("#756448"));
  b.box([4.614,.367,2.994], [.012,.054,.048], brass, .003);
  b.box([4.606,.367,2.994], [.004,.028,.028], cloth("#756448"));
  b.box([4.858,.657,2.86], [.246,.024,.432], steel, .006);
  for (const z of [2.68,3.04]) {
    b.pipe([[4.766,.645,z],[4.987,.50,z],[4.987,.635,z]], .011, steel);
  }
  // Nika threads the exchange docket through the lid latch before the handover.
  const docket = b.panel([4.736,.728,2.86], .191, .087, -half, g => {
    g.fillStyle = "#d8c7a0"; g.fillRect(0,0,768,320);
    g.fillStyle = "#49483c"; g.font = "bold 52px monospace"; g.fillText("SIX  /  FIRST SLEDGE",26,72);
    g.fillRect(25,91,710,4);
    g.font = "43px monospace"; g.fillText("2 CANS + PUMP METER",26,153);
    g.fillStyle = "#344f68"; g.font = "italic 49px serif";
    g.fillText("Bring their valve back.",27,224); g.fillText("Nika   04:52",29,285);
    g.fillStyle = "#7a6c4d"; g.beginPath(); g.arc(710,37,18,0,2*Math.PI); g.fill();
    g.fillStyle = "#39382f"; g.beginPath(); g.arc(710,37,8,0,2*Math.PI); g.fill();
  });
  docket.rotateZ(-.09);
  docket.userData.hotspot = { kind: "cabinPlate", label: "Six · exchange docket", hint: "inspect docket" };
  b.pipe([[4.744,.820,2.979],[4.731,.806,2.967],[4.732,.760,2.946]], .003, cloth("#ada284"));
  // Rear insulated hatch with a dogged wheel, kick plate and rubber perimeter.
  b.box([5.17,1.0,1.92], [0.08, 1.88, 0.92], rubber, 0.035);
  b.box([5.115,1.0,1.92], [0.072, 1.79, 0.84], olive, 0.033);
  b.box([5.071,0.37,1.92], [0.014, 0.4, 0.73], steel);
  b.can([5.068,.98,1.92], .061, .023, steel, [0,0,half]);
  b.can([5.038,.98,1.92], .023, .054, brass, [0,0,half]);
  // Keep the working hatch wheel pickable without splitting the other fittings into draw calls.
  const rim = new TorusGeometry(.115,.012,5,24);
  const spokes = [0, Math.PI/3, 2*Math.PI/3].map(a => new BoxGeometry(.219,.014,.019).rotateZ(a));
  const wheel = new Mesh(mergeGeometries([rim,...spokes]), new MeshStandardMaterial({ color: primer, roughness:.68, metalness:.2 }));
  rim.dispose(); spokes.forEach(spoke => spoke.dispose());
  wheel.position.set(5.005,.98,1.92);
  wheel.rotation.y = -half;
  wheel.name = "aft hatch wheel";
  wheel.userData.hotspot = {kind:"exterior", label:"Aft hatch", hint:"step outside"};
  b.group.add(wheel);
  b.plate([5.07,1.5,1.92], 0.57, 0.21, -half, "AFT HATCH / 23", ["DOG BEFORE MOVING"]);
  for (const [i, z] of [0.41, 0.94].entries()) {
    b.can([4.89,0.68,z], 0.22, 1.04, i ? blue : olive);
    for (const y of [0.32, 0.88]) b.can([4.89,y,z], 0.225, 0.045, steel);
    b.soft([4.89,1.19,z], [0.215, 0.08, 0.215], i ? blue : olive);
    b.pipe(
      [
        [4.89,1.23,z],
        [4.89,1.47,z],
        [5.11,1.5,z],
        [5.12,1.5,z],
      ],
      0.025,
      brass,
    );
  }
  b.box([5.015,1.62,0.65], [0.28, 0.31, 0.78], cream, 0.016);
  b.plate([4.864,1.62,0.65], 0.66, 0.24, -half, "MELT / FILTER", ["BLUE  ·  POTABLE", "GREEN ·  WASH"]);
  // Diesel-fired heater under the finned exchanger. The flue exits through a bolted roof collar.
  b.box([4.40,0.52,0.37], [0.45, 0.35, 0.37], primer, 0.035);
  b.pipe(
    [
      [4.31,0.67,0.41],
      [4.22,0.87,0.37],
      [4.22,1.58,0.37],
      [4.22,2.06,0.37],
    ],
    0.049,
    steel,
  );
  for (const y of [1.09, 1.61]) b.can([4.22,y,0.37], 0.062, 0.04, brass);
  b.box([4.24,2.055,0.37], [0.20, 0.035, 0.26], steel);
  b.plate([4.39,0.53,0.511], 0.36, 0.12, 0, "HEAT / 24 V", ["PRIME BY HAND"], ink, cream);
  b.can([4.53,0.92,0.37], 0.12, 0.55, primer);
  b.loop([4.53,1.27,0.37], 0.054, 0.012, brass);
  for (let i = 0; i < 6; i++) b.box([4.41, 0.77 + i * 0.085, 0.25], [0.53, 0.035, 0.26], steel);
  for (const [i, z] of [0.41, 0.94].entries()) {
    b.plate(
      [4.665,0.74,z],
      0.28,
      0.13,
      -half,
      i ? "DRINK / 02" : "WASH / 01",
      [i ? "BOILED  05:40" : "FILTER RETURN"],
      i ? cream : "#c6af76",
    );
    b.can([4.65,0.38,z], 0.019, 0.13, brass, [0, 0, half]);
    b.loop([4.57,0.38,z], 0.053, 0.009, i ? blue : primer, [0, half, 0]);
  }
  b.pipe(
    [
      [5.05,1.75,0.2],
      [5.05,1.9,0.2],
      [5.11,1.93,0.4],
      [5.11,1.93,1.43],
    ],
    0.016,
    ink,
  );
  b.box([4.48,1.13,3.63], [0.15, 0.26, 0.32], blue, 0.023);
  b.plate([4.399,1.13,3.63], 0.22, 0.13, -half, "SOAP", []);
  b.panel([4.83,1.38,3.329], .40,.12,Math.PI, g => {
    g.fillStyle = cream; g.fillRect(0,0,768,320);
    g.fillStyle = ink; g.font = "bold 83px monospace"; g.fillText("ARMS LOCKER",47,132);
    g.font = "49px monospace"; g.fillText("SEALED  /  No. 06",49,246);
  }, 384);
}

export const builders = { wheelhouse, berths, galley, garden, service };
let materials: Promise<[MeshStandardMaterial, MeshStandardMaterial]> | undefined;
const bayLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const modelPaths: Partial<Record<keyof typeof builders, string>> = {
  garden: "/models/nursery.glb",
  berths: "/models/watch-blanket.glb",
  service: "/models/relay-cargo.glb",
  wheelhouse: "/models/wheelhouse-metalwork.glb",
  galley: "/models/galley-metalwork.glb",
};
/** Four roughness/metalness pairs use the colour atlas UVs and stay in a single GPU batch. */
function surfaceMaterial(map: Texture | null, tiles: [number, number][]) {
  const data = Uint8Array.from(tiles.flatMap(([rough, metal]) => [255, rough, metal, 255]));
  const response = new DataTexture(data, 2, 2);
  response.needsUpdate = true;
  return new MeshStandardMaterial({
    map, roughness: 1, metalness: 1, roughnessMap: response, metalnessMap: response,
    vertexColors: true, side: DoubleSide,
  });
}
async function bayMaterials(atlas: Texture | null): Promise<[MeshStandardMaterial, MeshStandardMaterial]> {
  const small = compactTouch();
  const map = await new TextureLoader().loadAsync(`/textures/${small ? "half/" : ""}cabin-trim.webp`).catch(() => null);
  if (map) {
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
  }
  // Bottom row first, matching the UV origin: birch/leather, enamel/canvas.
  const finish = surfaceMaterial(atlas, [[158, 0], [125, 0], [143, 40], [239, 0]]);
  // Paper/painted hardware, salvaged foil/wool.
  const trim = surfaceMaterial(map, [[213, 0], [141, 65], [117, 156], [248, 0]]);
  return [finish, trim];
}

const brushedStainless = new MeshStandardMaterial({ vertexColors: true, metalness: .79, roughness: .38, side: DoubleSide });

type CloseFinish = "upholstery" | "enamel";
const closeMaterials = new Map<CloseFinish, Promise<MeshStandardMaterial>>();
function closeMaterial(finish: CloseFinish) {
  const cached = closeMaterials.get(finish);
  if (cached) return cached;
  const small = compactTouch();
  const prefix = `/textures/${small ? "half/" : ""}cabin-${finish}`;
  const loader = new TextureLoader();
  const result = Promise.all(["color", "normal", "response"].map(async channel => {
    const texture = await loader.loadAsync(`${prefix}-${channel}.webp`);
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = 4;
    if (channel === "color") texture.colorSpace = SRGBColorSpace;
    return texture;
  })).then(([map, normalMap, roughnessMap]) => new MeshStandardMaterial({
    map, normalMap, roughnessMap, vertexColors: true, side: DoubleSide,
    normalScale: new Vector2(.8, .8), roughness: 1, metalness: finish === "enamel" ? 1 : 0,
    metalnessMap: finish === "enamel" ? roughnessMap : null,
  })).catch(error => {
    closeMaterials.delete(finish);
    throw error;
  });
  closeMaterials.set(finish, result);
  return result;
}

export async function buildBay(name: keyof typeof builders, atlas: Texture | null, hasPower: () => boolean) {
  materials ??= bayMaterials(atlas);
  const path = name === "service" && compactTouch()
    ? "/models/relay-cargo-small.glb" : modelPaths[name];
  const paintedBay = name === "wheelhouse" || name === "galley" || name === "garden";
  const [finishes, asset, enamel, hide, vestibule] = await Promise.all([
    materials,
    path ? bayLoader.loadAsync(path) : undefined,
    paintedBay ? closeMaterial("enamel").catch(() => undefined) : undefined,
    name === "wheelhouse" ? closeMaterial("upholstery").catch(() => undefined) : undefined,
    name === "service" ? bayLoader.loadAsync("/models/vestibule.glb") : undefined,
  ]);
  if (path) Cache.remove(`file:${path}`);
  const bay = new Bay(...finishes);
  if (name === "garden") {
    if (asset) garden(bay, asset.scene, hasPower, enamel);
  } else if (name === "berths") {
    berths(bay, asset?.scene);
  } else if (name === "service") {
    service(bay);
    if (asset) {
      asset.scene.position.set(.84,0,.50);
      bay.group.add(asset.scene);
    }
    if (vestibule) bay.group.add(vestibule.scene);
    Cache.remove("file:/models/vestibule.glb");
  } else {
    builders[name](bay);
    if (asset) {
      asset.scene.traverse(object => {
        if (!(object instanceof Mesh)) return;
        // If a surface download fails, the GLB still carries its painted vertex colours.
        if (object.name === "enamel") object.material = enamel ?? object.material;
        else if (object.name === "upholstery") object.material = hide ?? object.material;
        else if (object.name === "stainless") object.material = brushedStainless;
        else object.material = finishes[0];
      });
      bay.group.add(asset.scene);
    }
  }
  bay.group.name = name;
  return bay.finish();
}
