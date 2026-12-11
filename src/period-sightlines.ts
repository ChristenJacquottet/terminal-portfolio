import { Box3, Camera, Frustum, Matrix4, Vector3 } from 'three';
import { hull } from './hull-layout';

export type Envelope=[number,number,number,number,number,number];
// Bounds of the shipped game meshes in finished-deck metres. The serving
// ledge and kitchen are discrete pieces with open space between them.
const extents:Record<string,Envelope[]>={
  boots:[[3.70,.02,1.52,4.03,.32,1.82]], diesel:[[2.43,.01,1.66,2.84,.43,1.89]],
  cardboard:[[-2.01,1.70,.29,-1.73,1.88,.66]], holster:[[-1.67,.82,1.36,-1.56,1.07,1.55]],
  'cot-sleeping-bag':[[-2.15,.50,.07,-1.58,.76,1.44]], bedroll:[[-2.10,1.31,.95,-1.63,1.53,1.18]],
  'galley-kit':[[.39,.84,-1.92,2.29,1.82,-1.35],[2.13,.39,-1.30,2.36,1.83,-.66],[.96,.44,-.46,1.67,.93,-.195]],
  'hard-case':[[3.74,.009,-1.90,4.11,.111,-1.63]],jacket:[[3.62,.89,.77,4.06,1.73,.95]],
  radio:[[-.102,.89,.61,-.066,.99,.87]],robotics:[[-.284,.281,.187,.221,1.375,1.202]],
  'signal-kit':[[2.398,1.599,1.242,2.491,1.809,1.548]],
  ruck:[[2.43,.75,.89,2.67,1.30,1.23]],skillet:[[.96,.90,-1.74,1.31,.97,-1.50]],
  tin:[[2.44,.55,1.46,2.63,.73,1.78]],toolbox:[[.92,.24,.89,1.32,.38,1.23]],
  'tossed-layer':[[1.71,.62,1.43,2.08,.88,1.79]],
  'utility-batteries':[[3.80,.37,-.64,4.07,.61,.46]],'utility-gloves':[[3.81,1.37,.25,3.90,1.60,.52]],
  vise:[[-.311,.81,.40,.021,1.04,.52]],'mess-hide':[[1.68,.38,.26,2.28,1.15,1.87]],
  'cab-hide':[[-3.17,.45,1.14,-2.49,1.19,1.70],[-3.17,.45,-1.70,-2.49,1.19,-1.14]],
  'pantry-cartons':[[.36,.40,.30,.68,.90,1.73]],
  'stove-marks':[[.39,.86,-1.77,1.21,.87,-1.46]],
  'wash-marks':[[2.9,.62,-1.92,4.04,2.06,-1.15]],
};
const frustum=new Frustum(), matrix=new Matrix4(), translation=new Matrix4(), box=new Box3(),local=new Vector3();
// Open doorways are gaps. The pass-through blocks rays only below its sill.
type Panel = [axis: 0 | 2, plane: number, left: number, right: number, bottom?: number, top?: number];
const panels: Panel[] = [
  [0,-1.52,0,1.94], [0,2.38,.125,1.94], [0,2.38,-1.94,-.685],
  [2,.71,2.38,2.766], [2,.71,3.54,4.15], [2,-.82,2.38,2.855], [2,-.82,3.59,4.15],
];
const refitPanels: Panel[] = [
  ...panels, [0,.30,-1.92,-.81], [2,-.48,.89,2.38,0,.89],
  [0,2.38,-.68,.12,1.86], [2,.71,2.766,3.54,1.86], [2,-.82,2.855,3.59,1.86],
];
export function behindPanel(e: Envelope, eye: Vector3, refit = false) {
  return (refit ? refitPanels : panels).some(([axis, wall, min, max, bottom = 0, top = 2.08]) => {
    const side = axis === 0 ? 2 : 0;
    const a = eye.getComponent(axis), b = eye.getComponent(side);
    if ((a - wall) * (e[axis] - wall) >= 0 || (a - wall) * (e[axis+3] - wall) >= 0) return false;
    // A perspective projection of a convex box is convex. If both ends at both depths
    // fit horizontally and vertically, the solid panel covers the entire silhouette.
    for (let i = 0; i <= 3; i += 3) {
      const t = (wall - a) / (e[axis+i] - a);
      if (b + t*(e[side]-b) < min || b + t*(e[side+3]-b) > max ||
          eye.y + t*(e[1]-eye.y) < bottom || eye.y + t*(e[4]-eye.y) > top) return false;
    }
    return true;
  });
}
export function setSightlineCamera(camera:Camera,origin=new Vector3(0,hull.deck,0)) {
  camera.updateWorldMatrix(true,false);
  matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(translation.makeTranslation(origin.x,origin.y,origin.z));
  frustum.setFromProjectionMatrix(matrix);
  local.copy(camera.position).sub(origin);
}
export function nearFitting(key: string, eye: Vector3, metres: number) {
  return extents[key]?.some(([x,y,z,X,Y,Z]) =>
    Math.hypot(Math.max(x-eye.x,0,eye.x-X), Math.max(y-eye.y,0,eye.y-Y),
      Math.max(z-eye.z,0,eye.z-Z)) <= metres);
}
export function inSight(key:string,interior:boolean,refit=false){
  const candidates=extents[key];
  if(!candidates)return true;
  return candidates.some(e=>{
    box.min.set(e[0],e[1],e[2]);box.max.set(e[3],e[4],e[5]);
    return frustum.intersectsBox(box) && (!interior || !behindPanel(e,local,refit));
  });
}
