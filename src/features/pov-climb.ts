import { Group, Quaternion, Vector3, type Mesh, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import { STANDING_EYE } from "../cabin-walk";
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
// gusset rounds the joint through the full bend of a high step.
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

// Elbow to shoulder along local +Z. Both ends are balls, so the elbow stays
// round through its bend and the shoulder closes behind the eye.
const FOREARM = .285, UPPER_ARM = .3;
// Metres from the point under the eye, with the climber leaning back off the rungs.
const HIP = { x: .1, y: .9, z: .3 }, SHOULDER = { x: .2, y: 1.33, z: .2 };
function upperSleeve() {
  const { sew, cut } = pattern();
  sew(0xb34d26, [[0, 0, -78, 1, 1], [0, 0, -72, 38, 35], [0, 0, -50, 66, 61], [0, 0, -16, 81, 75],
    [0, 0, 14, 85, 78], [0, 0, 28, 78, 72], [0, 0, 46, 86, 80], [0, 0, 138, 87, 81],
    [0, 0, 158, 82, 76], [0, 0, 178, 89, 83], [0, 0, 262, 92, 86], [0, 0, 300, 88, 82],
    [0, 0, 330, 66, 62], [0, 0, 346, 36, 34], [0, 0, 352, 1, 1]], 24, .94);
  return cut();
}

export interface LadderContact {
  sole: Vector3;
  grip: Vector3;
  /** 0 over a rung, 1 around an upright, -1 with the palm turned out against the leaf. */
  rail: number;
  turn: number;
  release: number;
}
export interface Climb {
  contacts: LadderContact[];
  hold: number;
}

const yAxis = new Vector3(0, 1, 0), zAxis = new Vector3(0, 0, 1);

function outfit() {
  const root = new Group();
  root.name = "Winter climbing limbs";
  // Reuse both geometry and material on the opposite side. Keep the default
  // frustum test, bypass picking, and never put these in a shadow map.
  const fist = glove(false), relaxed = glove(false, true).geometry.attributes;
  fist.geometry.morphAttributes = { position: [relaxed.position], normal: [relaxed.normal] };
  fist.updateMorphTargets();
  const right = [winterBoot(), trousers(false), trousers(true), fist, parka(FOREARM), upperSleeve()];
  const limbs = [1, -1].map(side => {
    const [boot, shin, thigh, hand, sleeve, upper] = right.map(original => {
      const part = side === 1 ? original : original.clone();
      part.scale.x = side;
      part.raycast = () => {};
      root.add(part);
      return part;
    });
    return { side, boot, shin, thigh, hand, sleeve, upper };
  });
  return { root, limbs };
}

/** Boots and arms for the scripted climb between the aft hatch and the snow. There is no torso:
 * the hips and shoulders sit behind the eye, so every limb runs out past the edge of the frame. */
export function povClimb() {
  let suit: ReturnType<typeof outfit> | undefined;
  const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3();
  const shoulder = new Vector3(), elbow = new Vector3(), wrist = new Vector3(), axis = new Vector3(), target = new Vector3();
  const inverse = new Quaternion(), twist = new Quaternion(), aim = new Quaternion();
  function segment(part: Mesh, a: Vector3, b: Vector3, length: number) {
    part.position.copy(a);
    axis.subVectors(b, a);
    part.scale.z = axis.length() / length;
    part.quaternion.setFromUnitVectors(zAxis, axis.normalize());
  }
  /** Two links from `a` to `b`, bent towards `pole`. A long reach shares any stretch between them. */
  function joint(out: Vector3, a: Vector3, b: Vector3, first: number, second: number, pole: Vector3) {
    axis.subVectors(b, a);
    const reach = axis.length(), stretch = Math.max(1, reach / (first + second - .004));
    first *= stretch; second *= stretch;
    const along = (first * first - second * second + reach * reach) / (2 * reach);
    axis.normalize();
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    out.copy(a).addScaledVector(axis, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, first * first - along * along)));
  }

  return {
    /** Sews the limbs and links their shaders for `scene`'s lights before the climb starts. */
    prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
      suit ??= outfit();
      renderer.initTexture(fabric());
      return renderer.compileAsync(suit.root, camera, scene);
    },
    hide() { suit?.root.removeFromParent(); },
    pose(scene: Scene, eye: Vector3, yaw: number, { contacts, hold }: Climb) {
      const { root, limbs } = suit ??= outfit();
      if (root.parent !== scene) scene.add(root);
      root.position.set(eye.x, eye.y - STANDING_EYE, eye.z);
      root.rotation.y = yaw;
      inverse.copy(root.quaternion).invert();
      for (const [i, { side, boot, shin, thigh, hand, sleeve, upper }] of limbs.entries()) {
        const contact = contacts[i];
        // The boots belong to the steel, whatever the head is doing.
        boot.position.copy(contact.sole).sub(root.position).applyQuaternion(inverse);
        boot.rotation.set(0, -yaw, 0);
        ankle.set(0, .095, 0).applyQuaternion(boot.quaternion).add(boot.position);
        hip.set(side * HIP.x, HIP.y, HIP.z);
        // Splay the knee to the outside of a high step instead of through the rung.
        joint(knee, ankle, hip, .427, .427, target.set(side * .95, 0, -1));
        segment(shin, ankle, knee, .41);
        segment(thigh, knee, hip, .43);

        // The gloves rise from beside the hips to the first hold, and drop back after the last.
        hand.morphTargetInfluences![0] = 1 - hold * (1 - contact.release);
        hand.position.set(.247 * side, .839, -.104);
        hand.rotation.set(-1.29, 0, -side * 1.32, "YXZ");
        hand.position.lerp(target.copy(contact.grip).sub(root.position).applyQuaternion(inverse), hold);
        aim.setFromAxisAngle(yAxis, contact.turn - yaw)
          .multiply(twist.setFromAxisAngle(zAxis, -side * contact.rail * Math.PI / 2));
        hand.quaternion.slerp(aim, hold);
        wrist.set(0, .003, .132).applyQuaternion(hand.quaternion).add(hand.position);
        shoulder.set(side * SHOULDER.x, SHOULDER.y, SHOULDER.z);
        joint(elbow, wrist, shoulder, FOREARM, UPPER_ARM, target.set(side * .42, -.35, 1));
        segment(sleeve, wrist, elbow, FOREARM);
        segment(upper, elbow, shoulder, UPPER_ARM);
      }
    },
  };
}
