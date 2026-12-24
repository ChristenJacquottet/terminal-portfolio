import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3,
  type PerspectiveCamera, type Scene, type WebGLRenderer,
} from "three";
import { fabric } from "./pov-cloth";
import { glove, parka, pattern } from "./pov-hands";

// The same millimetre patterns as the boarding glove. Local -Z points
// towards the toes. The ankle is 95 mm above the tread contact at y = 0.
function winterBoot() {
  const { cloth, sew, cord, cut } = pattern();
  const rubber = 0x252322, welt = 0x9b7548, hide = 0x644330;
  cloth("smooth");
  // Stacked sole, raised toe bumper, heel and oiled leather vamp.
  sew(rubber, [[0, 23, -234, 8, 2], [0, 22, -229, 43, 12], [0, 19, -212, 59, 18],
    [0, 19, -169, 65, 19], [0, 19, -92, 60, 19], [0, 19, -36, 51, 19],
    [0, 19, 64, 53, 19], [0, 20, 79, 45, 16], [0, 21, 81, 5, 2]], 20, .36);
  sew(welt, [[0, 35, -229, 26, 2], [0, 35, -212, 59, 5], [0, 35, -156, 65, 5],
    [0, 35, -49, 54, 5], [0, 35, 62, 53, 5], [0, 35, 77, 30, 4]], 16, .4);
  cloth("leather");
  sew(hide, [[0, 45, -222, 27, 7], [0, 53, -203, 54, 22], [0, 58, -161, 61, 27],
    [0, 61, -118, 58, 32], [0, 67, -75, 53, 46], [0, 70, -40, 50, 64],
    [0, 69, 51, 49, 49], [0, 57, 76, 32, 21]], 20, .75);
  sew(0x302b26, [[0, 45, -233, 14, 2], [0, 50, -221, 49, 16],
    [0, 57, -193, 59, 23], [0, 58, -175, 62, 28], [0, 58, -169, 61, 27]], 20);
  sew(hide, [[0, 54, 0, 46, 66], [0, 99, 0, 52, 72], [0, 152, 0, 55, 67],
    [0, 192, 0, 59, 71], [0, 207, 0, 52, 64]]);
  cloth("knit");
  sew(rubber, [[0, 177, 0, 55, 69], [0, 184, 0, 62, 74], [0, 202, 0, 64, 74],
    [0, 212, 0, 60, 69], [0, 214, 0, 38, 48]]);
  cloth("leather");
  sew(0x392e27, [[0, 84, -157, 25, 5], [0, 92, -125, 31, 7], [0, 108, -89, 33, 8],
    [0, 132, -69, 32, 9], [0, 189, -65, 36, 7]]);
  cloth("smooth");
  const rows = [[90, -149], [97, -126], [105, -104], [117, -86], [136, -73], [159, -71], [181, -72]];
  for (const side of [-1, 1]) {
    for (let i = 0; i < rows.length; i++) {
      const [y, z] = rows[i], x = side * 31;
      sew(0xbd985b, [[x, y - 3, z - 5, 4, 3], [x, y, z, 6, 6], [x, y - 2, z + 5, 4, 3]], 8);
      if (!i) continue;
      const [py, pz] = rows[i - 1];
      const centre = [0, (py + y) / 2 + 8 + side * 2, (pz + z) / 2 - 8];
      cord(0xd6a867, 2.6, [-x, py, pz], centre);
      cord(0xd6a867, 2.6, centre, [x, y, z]);
    }
  }
  return cut();
}

// Tailored from the ankle/knee upwards along local +Z. The dark knee
// gusset rounds the joint through the full bend, including seated flexion.
function trousers(thigh: boolean) {
  const { sew, cut } = pattern();
  const shell = 0x505651, lining = 0x2c3231, canvas = 0x414744;
  if (thigh) {
    sew(shell, [[0, 0, -79, 1, 1], [0, 0, -72, 36, 35], [0, 0, -55, 63, 58],
      [0, 0, -19, 78, 74], [0, 0, 24, 81, 77], [0, 0, 71, 77, 73],
      [0, 0, 88, 82, 79], [0, 0, 101, 77, 75], [0, 0, 123, 87, 83],
      [0, 1, 213, 93, 87], [0, 0, 247, 92, 86], [0, 1, 268, 96, 89],
      [0, 0, 308, 94, 88], [0, 0, 360, 100, 90], [0, 0, 455, 101, 90],
      [0, 0, 486, 83, 71], [0, 0, 504, 51, 47], [0, 0, 512, 1, 1]], 20);
    sew(lining, [[0, 15, -74, 12, 10], [0, 38, -53, 51, 25], [0, 53, -21, 65, 27],
      [0, 57, 13, 67, 26], [0, 50, 55, 59, 28], [0, 48, 68, 51, 23]], 16, .64);
    sew(canvas, [[0, 66, -45, 35, 2], [0, 74, -23, 49, 9], [0, 77, 15, 53, 10],
      [0, 72, 43, 48, 10], [0, 68, 54, 37, 5]]);
    // Bellows pocket, bound flap and a webbing tab on the outward seam.
    sew(canvas, [[48, 63, 135, 30, 5], [48, 68, 143, 35, 14],
      [48, 71, 244, 37, 17], [48, 66, 259, 31, 12]], 12, .44);
    sew(0x59605b, [[48, 83, 224, 30, 3], [48, 84, 231, 36, 9],
      [48, 82, 261, 38, 10], [48, 72, 271, 31, 5]], 12, .48);
    sew(lining, [[56, 88, 204, 9, 3], [56, 90, 234, 10, 5]], 8, .36);
    sew(0xad6732, [[56, 91, 206, 8, 2], [56, 92, 214, 8, 2]], 8, .4);
  } else {
    sew(canvas, [[0, 0, 17, 42, 47], [0, 0, 97, 56, 60], [0, 0, 118, 68, 71],
      [0, 0, 131, 69, 72], [0, 1, 143, 63, 71], [0, 0, 161, 72, 75],
      [0, 0, 189, 68, 69], [0, 0, 226, 73, 76], [0, 0, 278, 71, 76],
      [0, 0, 312, 69, 70], [0, 0, 331, 75, 73], [0, 0, 355, 72, 70],
      [0, 0, 400, 76, 77], [0, 0, 431, 70, 69], [0, 0, 451, 42, 39]], 16);
    sew(lining, [[0, 0, 113, 65, 69], [0, 0, 116, 70, 74], [0, 0, 129, 71, 74], [0, 0, 134, 63, 70]]);
  }
  return cut();
}

function jacket() {
  const { cloth, sew, cut } = pattern();
  // Quilted bib joins the trouser legs inside the storm hem.
  sew(0x434945, [[0, -140, -52, 121, 49], [0, -103, -52, 183, 88],
    [0, -58, -52, 195, 94], [0, 10, -52, 176, 75], [0, 42, -52, 82, 36],
    [0, 43, -52, 1, 1]], 24);
  sew(0x863819, [[0, -74, 0, 140, 74], [0, -64, 0, 204, 115], [0, -35, 0, 205, 124],
    [0, 35, 0, 185, 115], [0, 93, 0, 194, 122], [0, 110, 0, 190, 119],
    [0, 193, 0, 213, 131], [0, 220, 0, 209, 123], [0, 302, 0, 208, 119],
    [0, 391, 0, 192, 98], [0, 411, 0, 117, 60], [0, 412, 0, 1, 1]], 24);
  sew(0x372923, [[0, -51, -121, 12, 7], [0, 60, -118, 14, 8],
    [0, 188, -130, 14, 9], [0, 296, -118, 15, 9], [0, 390, -93, 14, 6]]);
  cloth("smooth");
  for (let i = 0; i < 13; i++) {
    const y = i * 22 + 43;
    const z = -126 - 11 * Math.sin((y - 43) * Math.PI / 264);
    sew(0x9d7752, [[0, y - 2, z, 5, 3], [0, y + 2, z, 5, 3]], 8, .38);
  }
  return cut();
}

// Elbow to shoulder along local +Z. Both ends are balls, so the elbow stays
// round through its bend and the shoulder sinks into the jacket yoke.
const FOREARM = .285, UPPER_ARM = .3;
function upperSleeve() {
  const { sew, cut } = pattern();
  sew(0xb34d26, [[0, 0, -78, 1, 1], [0, 0, -72, 38, 35], [0, 0, -50, 66, 61], [0, 0, -16, 81, 75],
    [0, 0, 14, 85, 78], [0, 0, 28, 78, 72], [0, 0, 46, 86, 80], [0, 0, 138, 87, 81],
    [0, 0, 158, 82, 76], [0, 0, 178, 89, 83], [0, 0, 262, 92, 86], [0, 0, 300, 88, 82],
    [0, 0, 330, 66, 62], [0, 0, 346, 36, 34], [0, 0, 352, 1, 1]], 24, .94);
  return cut();
}

/** The soft dark patch where a sole meets the floor. No texture and no shadow map. */
function footing() {
  const positions = [0, 0, 0], shade = [0, 0, 0, .58], indices: number[] = [];
  const steps = 24;
  for (const [radius, alpha] of [[.52, .46], [.78, .16], [1, 0]]) {
    const first = positions.length / 3;
    for (let i = 0; i < steps; i++) {
      const angle = 2 * Math.PI * i / steps, l = first + i, r = first + (i + 1) % steps;
      positions.push(radius * Math.cos(angle), 0, -radius * Math.sin(angle));
      shade.push(0, 0, 0, alpha);
      if (first === 1) indices.push(0, l, r);
      else indices.push(l - steps, l, r, l - steps, r, r - steps);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(shade, 4));
  geometry.setIndex(indices);
  const patch = new Mesh(geometry, new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  }));
  patch.raycast = () => {};
  return patch;
}

export interface LadderContact {
  sole: Vector3;
  grip: Vector3;
  rail: number;
  turn: number;
  release: number;
}
export interface Climb {
  contacts: LadderContact[];
  hold: number;
}

type Stance = "desk" | "mess" | "walk";
type Ground = (x: number, z: number) => number;
const forward = new Vector3(0, 0, -1), yAxis = new Vector3(0, 1, 0), zAxis = new Vector3(0, 0, 1);
const clamp = (k: number) => Math.max(0, Math.min(1, k));
const ease = (k: number) => k * k * (3 - 2 * k);

function outfit() {
  const root = new Group();
  root.name = "Winter field suit";
  const coat = jacket();
  root.add(coat);
  // Reuse both geometry and material on the opposite side. Keep the default
  // frustum test, bypass picking, and never put these in a shadow map.
  const fist = glove(false), relaxed = glove(false, true).geometry.attributes;
  fist.geometry.morphAttributes = { position: [relaxed.position], normal: [relaxed.normal] };
  fist.updateMorphTargets();
  const right = [winterBoot(), trousers(false), trousers(true), fist, parka(FOREARM), upperSleeve(), footing()];
  const limbs = [1, -1].map(side => {
    const [boot, shin, thigh, hand, sleeve, upper, contact] = right.map(original => {
      const part = side === 1 ? original : original.clone();
      part.scale.x = side;
      part.raycast = () => {};
      root.add(part);
      return part;
    });
    return { side, boot, shin, thigh, hand, sleeve, upper, contact };
  });
  return { root, coat, limbs };
}

// The cabin and the prairie never draw in the same frame, so they share one suit.
let suit: ReturnType<typeof outfit> | undefined;

/** One first-person rig for the two render scenes. The eyes look around
 * independently of seated hips. On foot the body follows horizontal yaw
 * only, so looking down never swings the boots off their support. */
export function povBody() {
  let home: Scene | undefined;
  const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3();
  const shoulder = new Vector3(), elbow = new Vector3(), wrist = new Vector3(), axis = new Vector3(), target = new Vector3();
  const previous = new Vector3(), stride = new Vector3(), offset = new Vector3();
  const twist = new Quaternion(), aim = new Quaternion();
  let last = 0, distance = 0, weight = 0;
  function segment(part: Mesh, a: Vector3, b: Vector3, length: number) {
    part.position.copy(a);
    axis.subVectors(b, a);
    part.scale.z = axis.length() / length;
    part.quaternion.setFromUnitVectors(zAxis, axis.normalize());
  }
  function hide() {
    // Leave the suit alone once the other scene is wearing it.
    if (home && suit?.root.parent === home) suit.root.removeFromParent();
    home = undefined;
    last = weight = 0;
    return false;
  }

  /** Sews the suit and links its shaders for `scene`'s lights, so the first look down doesn't stall. */
  function prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    suit ??= outfit();
    renderer.initTexture(fabric());
    return renderer.compileAsync(suit.root, camera, scene);
  }

  function pose(scene: Scene, camera: PerspectiveCamera, eye: Vector3, floor: number,
    yaw: number, stance: Stance, now: number, ground?: Ground, climb?: Climb) {
    const sitting = stance !== "walk";
    const pitch = Math.asin(clamp(-axis.copy(forward).applyQuaternion(camera.quaternion).y));
    // Exclude forward views before building any geometry or sampling terrain. The
    // lower edge of the frame decides, so a tall lens never sees the suit arrive.
    if (!climb && pitch + camera.fov * Math.PI / 360 < (sitting ? 1 : .99)) return hide();
    const { root, coat, limbs } = suit ??= outfit();
    if (root.parent !== scene) scene.add(root);
    home = scene;
    // The middle bench cushion sits inboard of the chart centre.
    const bench = stance === "mess";
    root.position.set(eye.x, floor, eye.z - (bench ? .084 : 0));
    root.rotation.y = yaw;
    const elapsed = last ? Math.min(200, now - last) : 0;
    offset.subVectors(eye, previous).setY(0);
    const moved = last && !sitting && !climb ? offset.length() : 0;
    previous.copy(eye);
    last = now;
    // Measure accepted movement (after collision resolution) in metres.
    // Each planted half-cycle cancels the advance of the hips. Ease the
    // last lifted boot home on release, then stop requesting frames.
    if (moved > .00001 && moved < .5) {
      distance += moved;
      stride.copy(offset).normalize();
      weight = clamp(weight + moved / .18);
    } else weight = Math.max(0, weight - elapsed / 155);
    const settling = weight > 0 && moved < .00001;
    offset.copy(stride).applyQuaternion(twist.copy(root.quaternion).invert());
    const seat = bench ? .495 : .481;
    const hipY = sitting ? seat + .096 : .927;
    coat.position.set(0, hipY + (sitting ? .153 : .03), sitting ? .151 : .225);
    coat.scale.z = sitting ? .59 : 1;
    for (const [i, { side, boot, shin, thigh, hand, sleeve, upper, contact: print }] of limbs.entries()) {
      const contact = climb?.contacts[i];
      const half = (distance / .68 + i) % 2;
      const t = half % 1, swing = half >= 1;
      const travel = (.5 - t + (swing ? 2 * ease(t) - 1 : 0)) * .68 * weight;
      const lift = swing ? Math.sin(Math.PI * t) ** 2 * weight : 0;
      const sole = boot.position;
      let slope = 0;
      if (sitting) {
        // The raised deck strips under the oak are 10 mm high. Tuck
        // the feet back from the stores under the mess table.
        sole.set(side * .081, bench ? .0019 : .01, bench ? -.15 : -.356);
        boot.rotation.set(0, -side * .086, 0);
      } else {
        sole.set(side * .138, .09 * lift, -.08);
        // Narrow lateral steps keep the boots on their own side when strafing.
        sole.x += offset.x * travel * .26;
        sole.z += offset.z * travel;
        boot.rotation.set(-.16 * lift, -side * .105, 0);
        if (ground) {
          target.copy(sole).applyQuaternion(root.quaternion).add(root.position);
          const y = ground(target.x, target.z);
          axis.copy(forward).applyQuaternion(boot.quaternion).applyQuaternion(root.quaternion);
          const toe = ground(target.x + axis.x * .2, target.z + axis.z * .2);
          sole.y += y - floor;
          slope = Math.atan2(toe - y, .2);
          boot.rotation.x += slope;
        }
        if (contact && climb) {
          target.copy(contact.sole).sub(root.position).applyQuaternion(twist.copy(root.quaternion).invert());
          sole.lerp(target, climb.hold);
          boot.rotation.set(boot.rotation.x * (1 - climb.hold), boot.rotation.y * (1 - climb.hold) - yaw * climb.hold, 0);
        }
      }

      // The patch stays on the floor and spreads as the boot leaves it.
      print.visible = !climb;
      print.position.set(0, .004 - .09 * lift, -.076).applyQuaternion(twist.setFromAxisAngle(yAxis, boot.rotation.y)).add(sole);
      print.rotation.set(slope, boot.rotation.y, 0);
      print.scale.set(.118 + .05 * lift, 1, .212 + .05 * lift);

      ankle.set(0, .095, 0).applyQuaternion(boot.quaternion).add(sole);
      hip.set(side * .097, hipY, bench ? .142 : .094);
      if (sitting) {
        knee.set(side * .151, seat + .086, bench ? -.268 : -.332);
      } else {
        // Equal-length two-link solve in a forward pole plane. Splay the
        // knee to the outside of a high step instead of through the rung.
        axis.subVectors(ankle, hip);
        const span = axis.length();
        axis.normalize();
        const bend = Math.sqrt(Math.max(.0004, .427 ** 2 - span ** 2 / 4));
        target.set(side * (climb ? .95 : .16), 0, -1);
        target.addScaledVector(axis, -target.dot(axis)).normalize();
        knee.lerpVectors(ankle, hip, .5).addScaledVector(target, bend);
      }
      segment(shin, ankle, knee, .41);
      segment(thigh, knee, hip, .43);

      // Relaxed gloves at the sides, or supported on the lap. Move the
      // opposite arm forward as the leg advances.
      hand.morphTargetInfluences![0] = climb && contact ? 1 - climb.hold * (1 - contact.release) : 1;
      if (sitting) {
        hand.position.set(.153 * side, seat + .205, -.154 + side * .013);
        hand.rotation.set(-.16, side * .38, -side * .18, "YXZ");
      } else {
        hand.position.set(.247 * side, .839 + .04 * lift, -.104 - offset.z * travel * .39);
        hand.rotation.set(-1.29, 0, -side * 1.32, "YXZ");
        if (contact && climb) {
          target.copy(contact.grip).sub(root.position).applyQuaternion(twist.copy(root.quaternion).invert());
          hand.position.lerp(target, climb.hold);
          aim.setFromAxisAngle(yAxis, contact.turn - yaw)
            .multiply(twist.setFromAxisAngle(zAxis, -side * contact.rail * Math.PI / 2));
          hand.quaternion.slerp(aim, climb.hold);
        }
      }
      wrist.set(0, .003, .132).applyQuaternion(hand.quaternion).add(hand.position);
      // The same two-link solve for the arm, elbow back and a little out. Leaning
      // in to the ladder brings the shoulders under the eyes; a long reach
      // shares any stretch between both halves of the sleeve.
      shoulder.set(side * .196, coat.position.y + .33, sitting ? .135 : .2 - .1 * (climb?.hold ?? 0));
      axis.subVectors(shoulder, wrist);
      const reach = axis.length(), stretch = Math.max(1, reach / (FOREARM + UPPER_ARM - .004));
      const fore = FOREARM * stretch, bicep = UPPER_ARM * stretch;
      const along = (fore * fore - bicep * bicep + reach * reach) / (2 * reach);
      axis.normalize();
      target.set(side * (bench ? .3 : .42), -.35, 1);
      target.addScaledVector(axis, -target.dot(axis)).normalize();
      elbow.copy(wrist).addScaledVector(axis, along)
        .addScaledVector(target, Math.sqrt(Math.max(0, fore * fore - along * along)));
      segment(sleeve, wrist, elbow, FOREARM);
      segment(upper, elbow, shoulder, UPPER_ARM);
    }
    return settling;
  }
  return { pose, hide, prepare };
}
