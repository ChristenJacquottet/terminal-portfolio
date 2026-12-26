import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Mesh,
  Quaternion, Vector3, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer,
} from "three";
import { clothMaterial, fabric, SURFACES, TILE_MM, type ClothSurface } from "./pov-cloth";

// Sewn sections in millimetres, swept from fingertips back to the wrist.
// One indexed, vertex-coloured surface per moving part. No image downloads,
// shadow casters, extra lights, compositing pass or change to camera.near.
type Ring = [x: number, y: number, z: number, width: number, depth: number];
export function pattern() {
  const positions: number[] = [], indices: number[] = [], colours: number[] = [], weave: number[] = [];
  const seams: [number, number][] = [];
  let layer: number = SURFACES.canvas;
  /** What the next pieces are cut from. */
  function cloth(surface: ClothSurface) { layer = SURFACES[surface]; }
  function sew(hex: number, rings: Ring[], sides = 16, squareness = .82) {
    const colour = new Color(hex);
    const first = positions.length / 3, row = sides + 1;
    let along = 0;
    for (let i = 0; i < rings.length; i++) {
      const [x, y, z, w, h] = rings[i];
      const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)];
      const tilt = Math.atan2(b[1] - a[1], b[2] - a[2]);
      const rounded = (k: number) => Math.sign(k) * Math.abs(k) ** squareness;
      if (i) along += Math.hypot(x - a[0], y - a[1], z - a[2], (w + h - a[3] - a[4]) / 2);
      // Start and finish underneath, where a tailor hides the join. The cloth
      // is measured out from the top line, so its threads stay their own size.
      let around = 0;
      const start = weave.length;
      for (let j = 0; j <= sides; j++) {
        const angle = 2 * Math.PI * j / sides - Math.PI / 2;
        const across = w * rounded(Math.cos(angle)), up = h * rounded(Math.sin(angle));
        if (j) {
          const last = angle - 2 * Math.PI / sides;
          around += Math.hypot(across - w * rounded(Math.cos(last)), up - h * rounded(Math.sin(last)));
        }
        positions.push((x + across) / 1000,
          (y + up * Math.cos(tilt)) / 1000, (z - up * Math.sin(tilt)) / 1000);
        weave.push(around / TILE_MM, along / TILE_MM, layer);
        // Undersides rest on something: a rim, a tread or the snow.
        const grain = (.96 + .04 * Math.cos(17 * i + 3 * (j % sides))) * (1 - .2 * Math.max(0, -Math.sin(angle)) ** 2);
        colours.push(colour.r * grain, colour.g * grain, colour.b * grain);
        if (i && j < sides) {
          const l = first + (i - 1) * row + j, r = l + 1;
          indices.push(l, r, r + row, l, r + row, l + row);
        }
      }
      for (let j = 0; j <= sides; j++) weave[start + j * 3] -= around / TILE_MM / 2;
      seams.push([first + i * row, first + i * row + sides]);
    }
  }
  // Round cord between arbitrary eyelets. Unlike the cloth rings, its
  // cross section must stay circular even when running across the grain.
  function cord(hex: number, radius: number, from: number[], to: number[]) {
    const start = positions.length / 3;
    const span = new Vector3().fromArray(to).sub(new Vector3().fromArray(from));
    const length = span.length(), axis = span.normalize();
    const side = new Vector3(0, 1, 0).cross(axis).normalize();
    const up = new Vector3().crossVectors(axis, side);
    const colour = new Color(hex);
    for (const point of [from, to]) {
      for (let i = 0; i < 8; i++) {
        const v = new Vector3().fromArray(point)
          .addScaledVector(side, radius * Math.cos(i * Math.PI / 4))
          .addScaledVector(up, radius * Math.sin(i * Math.PI / 4));
        positions.push(v.x / 1000, v.y / 1000, v.z / 1000);
        weave.push(i * radius * Math.PI / 4 / TILE_MM, point === to ? length / TILE_MM : 0, layer);
        colours.push(colour.r, colour.g, colour.b);
        if (point === to) {
          const l = start + i, r = start + (i + 1) % 8;
          indices.push(l, r, r + 8, l, r + 8, l + 8);
        }
      }
    }
  }
  function cut() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
    geometry.setAttribute("cloth", new Float32BufferAttribute(weave, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    // Press the seams flat: both edges share one normal.
    const { normal } = geometry.attributes, a = new Vector3(), b = new Vector3();
    for (const [l, r] of seams) {
      a.fromBufferAttribute(normal, l).add(b.fromBufferAttribute(normal, r)).normalize();
      normal.setXYZ(l, a.x, a.y, a.z);
      normal.setXYZ(r, a.x, a.y, a.z);
    }
    const mesh = new Mesh(geometry, clothMaterial());
    mesh.raycast = () => {};
    return mesh;
  }
  return { cloth, sew, cord, cut };
}

export function glove(disk: false | "pinch" | "slide" | "push", relaxed = false) {
  const { cloth, sew, cut } = pattern();
  const leather = 0x604935, shell = 0x81674a, grain = 0x473728;
  cloth("leather");
  sew(leather, [[0, 14, 14, 26, 3], [0, 13, 25, 48, 18], [0, 11, 53, 51, 25],
    [0, 7, 90, 48, 25], [0, 4, 114, 42, 22], [0, 2, 143, 38, 20]]);
  // A reinforced pad over the back of the hand and three raised welts.
  sew(shell, [[0, 29, 27, 21, 2], [0, 30, 37, 42, 7], [0, 30, 62, 43, 9],
    [0, 25, 97, 38, 7], [0, 22, 109, 29, 3]]);
  for (const x of [-19, 0, 19]) {
    sew(0x8f785d, [[x, 37, 40, .3, .3], [x, 39, 53, 1.3, 1.1], [x * .72, 40, 62, 1.3, 1.1],
      [x * .67, 36, 80, 1.2, 1.1], [x * .63, 34, 92, .3, .3]], 6);
  }
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 24, z = [2, 0, 5, 14][i];
    // The floppy ends at z = -40. Two pads on the label, the ring finger
    // against the edge. Slide the pads back into line for the last push.
    let finger: Ring[];
    if (disk === "pinch" && i < 2) {
      finger = [[x, 14, -63 + z, .1, .1], [x, 14, -60 + z, 8, 8], [x, 14, -53 + z, 11, 11],
        [x, 14, -42, 11, 11], [x, 17, -32, 11, 12], [x, 20, -18, 12, 13]];
    } else if (disk) {
      const up = disk === "slide" && i < 2 ? 15 : 0, curl = i === 3 ? 9 : 0;
      finger = [[x, up, -39.8 + curl + up / 3, .1, .1], [x, up + 1, -34 + curl + up / 3, 8, 8],
        [x, up + 4, -29 + z / 2 + up / 3, 11, 10], [x, 11 + up / 2, -24 + z / 2, 11, 11],
        [x, 17 + up / 3, -20 + z / 2, 11, 12], [x, 20, -15 + z / 2, 12, 13]];
    } else finger = relaxed
      ? [[x, -8, -53 + z, .01, .01], [x, -6, -50 + z, 8, 8], [x, 0, -43 + z, 11, 11],
        [x, 9, -32 + z, 11, 12], [x, 15, -24 + z, 10.5, 11], [x, 18, -16 + z, 12, 13]]
      : [[x, -24, -4 + z, .01, .01], [x, -21, -10 + z, 8, 8], [x, -13, -18 + z, 11, 11],
        [x, 0, -23 + z, 11, 12], [x, 9, -22 + z, 10.5, 11], [x, 17, -17 + z, 12, 13]];
    sew(i % 2 ? leather : 0x69513c, [...finger, [x, 21, -6 + z, 12, 13], [x, 21, 3 + z, 11, 12],
      [x, 20, 9 + z, 12, 14], [x, 16, 28 + z, 13, 16], [x, 12, 47 + z, 10, 11]], 12);
  }
  if (disk) {
    // Oppose the index from underneath, then tuck the thumb clear of the bezel.
    const tuck = disk === "pinch" ? 0 : 30;
    sew(grain, [[-32, -12, -59 + tuck, .1, .1], [-32, -12, -55 + tuck, 10, 9],
      [-34, -13, -47 + tuck, 13, 12], [-40, -15, -33 + tuck, 14, 13], [-51, -18, -9 + tuck / 2, 14, 14],
      [-54, -12, 22, 16, 16], [-48, -8, 48, 19, 17], [-31, -1, 83, 17, 16]]);
    // A leather gusset closes the web between the thumb and palm.
    sew(leather, [[-38, 2, 0, 3, 1], [-40, 1, 10, 11, 15], [-39, -2, 32, 20, 21],
      [-34, -1, 54, 23, 22], [-28, 1, 76, 18, 16], [-26, 4, 94, 7, 8]]);
  } else {
    sew(grain, [[-31, -20, -1, .01, .01], [-40, -20, 5, 12, 12], [-50, -16, 23, 15, 14],
      [-53, -9, 45, 17, 17], [-41, -6, 67, 20, 18], [-28, -4, 88, 14, 12]]);
  }
  // Ribbed knit, leather cinch, contrasting buckle and the cuff piping.
  cloth("knit");
  sew(0x282828, [[0, 4, 97, 42, 25], [0, 4, 107, 47, 32], [0, 2, 149, 47, 35],
    [0, 2, 161, 31, 26], [0, 2, 166, 1, 1]]);
  cloth("leather");
  sew(grain, [[0, 4, 106, 46, 31], [0, 4, 109, 49, 34], [0, 3, 124, 50, 36], [0, 3, 126, 47, 34]]);
  cloth("smooth");
  sew(0xab9160, [[19, 35, 107, 11, 1], [19, 35, 109, 13, 5], [19, 36, 124, 13, 5], [19, 36, 126, 11, 1]], 12, .35);
  sew(0x242324, [[19, 39, 111, 8, 2], [19, 39, 121, 8, 2]], 8, .4);
  return cut();
}

/** The boarding reach shows one long sleeve. The climb cuts a slimmer one at a true `forearm`, in metres. */
export function parka(forearm = .5) {
  const { cloth, sew, cut } = pattern();
  const past = (z: number) => z < 125 ? z : 125 + (z - 125) * (forearm * 1000 - 125) / 375;
  const slim = (z: number) => forearm < .5 ? 1 - .13 * Math.min(1, Math.max(0, z - 80) / 200) : 1;
  const band = (colour: number, ...rings: [number, number][]) =>
    sew(colour, rings.map(([z, r]) => [0, 0, past(z), r * slim(z), r * slim(z) * .91]), 24, .94);
  cloth("knit");
  band(0x332f29, [-25, 1], [-13, 37], [-7, 48], [7, 53], [32, 56]);
  cloth("canvas");
  band(0xb34d26, [0, 51], [5, 57], [12, 61], [23, 62], [29, 59], [35, 64], [58, 70],
    [87, 71], [107, 68], [116, 62], [124, 71], [149, 79], [201, 83], [214, 74],
    [220, 73], [235, 82], [310, 91], [390, 94], [500, 97], [537, 79], [565, 46], [578, 1]);
  band(0x542d1b, [25, 60], [28, 62], [32, 62], [34, 61]);
  band(0xddd4ae, [56, 70], [58, 71], [74, 72], [76, 70]);
  // Double topstitching along the forearm.
  for (const x of [-4, 4]) {
    sew(0x85391e, ([[x, 64, 80, 1, 1], [x, 62, 106, 1, 1], [x, 57, 116, 1, 1],
      [x, 65, 124, 1, 1], [x, 72, 149, 1, 1], [x, 76, 201, 1, 1],
      [x, 67, 218, 1, 1], [x, 75, 235, 1, 1], [x, 83, 310, 1, 1],
      [x, 86, 390, 1, 1], [x, 89, 500, 1, 1]] as Ring[])
      .map(([a, y, z, w, h]) => [a, y * slim(z), past(z), w, h]), 6);
  }
  return cut();
}

const xAxis = new Vector3(1, 0, 0), yAxis = new Vector3(0, 1, 0), zAxis = new Vector3(0, 0, 1);
const ease = (t: number) => .5 - .5 * Math.cos(Math.min(1, Math.max(t, 0)) * Math.PI);

function diskGlove() {
  const hand = glove("pinch");
  const slide = glove("slide").geometry.attributes, push = glove("push").geometry.attributes;
  hand.geometry.morphAttributes = { position: [slide.position, push.position], normal: [slide.normal, push.normal] };
  hand.updateMorphTargets();
  return hand;
}

export function povHands(scene: Scene, camera: PerspectiveCamera) {
  const arm = new Group();
  arm.name = "Relay 23 · right glove";
  let sleeve: Mesh | undefined, fist: Mesh | undefined, fingers: Mesh | undefined;
  const elbow = new Vector3(), wrist = new Vector3(), local = new Vector3(), grip = new Vector3();
  const rotation = new Quaternion(), twist = new Quaternion();
  const hide = () => arm.removeFromParent();

  function reach(hand: Mesh, amount: number) {
    if (amount <= 0) return hide();
    // Both contacts are actual world positions. Carry the wrist in from
    // below the frame and aim the forearm at the operator's right elbow.
    camera.updateMatrixWorld();
    local.copy(grip).applyMatrix4(camera.matrixWorldInverse);
    const depth = -local.z;
    if (depth < camera.near + .31 || depth > 1.45) return hide();
    const half = depth * Math.tan(camera.fov * Math.PI / 360);
    const away = 1 - amount;
    if (hand === fingers) {
      // Withdraw along the slot before lowering the wrist over the desk edge.
      const lap = elbow.set(.19, -half - .125, -.39).applyMatrix4(camera.matrixWorld);
      const lift = grip.y + .026 * Math.sin(away * Math.PI);
      grip.lerp(lap, away);
      grip.y = lift + (lap.y - lift) * ease((away - .58) / .42);
      local.copy(grip).applyMatrix4(camera.matrixWorldInverse);
    } else {
      local.x += away * half * .62;
      local.y -= away * (half + local.y + .17);
      local.z += away * Math.min(.16, depth - camera.near - .31);
    }
    sleeve ??= parka();
    if (!arm.parent) {
      arm.clear().add(hand, sleeve);
      scene.add(arm);
    }
    hand.position.copy(local).applyMatrix4(camera.matrixWorld);
    hand.quaternion.copy(rotation);
    wrist.set(0, .003, .133).applyQuaternion(rotation).add(hand.position);
    if (hand === fingers) {
      elbow.set(.22, -half - .16, -.215);
    } else elbow.set(.76 * half, -half - .22, -Math.max(.21, depth * .35));
    elbow.applyMatrix4(camera.matrixWorld).sub(wrist);
    sleeve.position.copy(wrist);
    sleeve.scale.z = elbow.length() / .5;
    sleeve.quaternion.setFromUnitVectors(zAxis, elbow.normalize());
  }

  return {
    hide,
    /** Sews both gloves and links their shader, so the first reach for the wheel or a disk doesn't stall. */
    prepare(renderer: WebGLRenderer) {
      fingers ??= diskGlove();
      fist ??= glove(false);
      sleeve ??= parka();
      renderer.initTexture(fabric());
      return renderer.compileAsync(new Group().add(fingers, fist, sleeve), camera, scene);
    },
    wheel(wheel: Object3D, t: number, rotationFraction: number) {
      // Pull through a short arc, release and let the heavy rim spin home.
      const angle = -.76 + Math.min(1.96, 1.5 * Math.PI * rotationFraction);
      wheel.getWorldPosition(grip);
      grip.x -= .114 * Math.cos(angle);
      grip.y += .114 * Math.sin(angle);
      rotation.setFromAxisAngle(yAxis, Math.PI).multiply(twist.setFromAxisAngle(zAxis, angle - Math.PI / 2));
      reach(fist ??= glove(false), ease(t / .25) * ease((.9 - t) / .3));
    },
    disk(disk: Object3D, out: Vector3, t: number) {
      fingers ??= diskGlove();
      const amount = ease(t / .26) * ease((1 - t) / .28);
      const push = ease((t - .55) / .08) * ease((.87 - t) / .12);
      fingers.morphTargetInfluences![0] = ease((t - .45) / .1) * ease((.94 - t) / .14) - push;
      fingers.morphTargetInfluences![1] = push;
      rotation.setFromUnitVectors(zAxis, out).multiply(twist.setFromAxisAngle(yAxis, .16 * (1 - amount)))
        .multiply(twist.setFromAxisAngle(xAxis, -.16 - .075 * push + .18 * (1 - amount)));
      disk.getWorldPosition(grip).addScaledVector(out, .0665 * disk.scale.y);
      grip.add(local.set(.009, 0, .04).applyQuaternion(rotation));
      reach(fingers, amount);
    },
  };
}
