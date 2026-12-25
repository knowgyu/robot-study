import {Matrix4, Quaternion} from 'three';
import {attitudeError, rad, solve, turn, vec} from './pose-model.js';

export const cameraOnHand = {rotation: turn(2, rad(12)).multiply(turn(0, rad(-16))), translation: vec(.02, -.075, -.055)};
export const board = {rotation: turn(2, rad(-20)), translation: vec(.44, .02, .02)};
const lookDown = turn(0, Math.PI);

function seeded(seed) {
  let state = seed;
  const uniform = () => { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return (state + .5) / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}
export const compose = (a, b) => ({rotation: a.rotation.clone().multiply(b.rotation), translation: b.translation.clone().applyQuaternion(a.rotation).add(a.translation)});
export const invert = a => { const rotation = a.rotation.clone().invert(); return {rotation, translation: a.translation.clone().applyQuaternion(rotation).negate()}; };

// Hand poses above the board. `axes` = 1 only turns the wrist about vertical; 3 also tilts it.
export function handPoses(count, tiltDeg, variety) {
  return Array.from({length: count}, (_, i) => {
    const phase = 2 * Math.PI * i / count, tilt = rad(tiltDeg);
    const wrist = variety === 'yaw' ? turn(2, tilt * 2 * (i / Math.max(1, count - 1) - .5))
      : turn(0, tilt * Math.cos(phase)).multiply(turn(1, tilt * Math.sin(phase))).multiply(turn(2, tilt * Math.sin(2 * phase + .6)));
    return {rotation: wrist.multiply(lookDown), translation: board.translation.clone().add(vec(.13 * Math.cos(phase), .13 * Math.sin(phase), .36 + .04 * Math.cos(2 * phase)))};
  });
}
// Board poses as the camera would report them, with pixel noise turned into pose noise.
export function boardViews(hands, noise, seed = 77) {
  const normal = seeded(seed);
  return hands.map(hand => {
    const seen = compose(invert(compose(hand, cameraOnHand)), board);
    const wobble = vec(normal(), normal(), normal()).multiplyScalar(rad(.12) * noise);
    const angle = wobble.length();
    return {rotation: new Quaternion().setFromAxisAngle(angle ? wobble.clone().normalize() : vec(1), angle).multiply(seen.rotation),
      translation: seen.translation.clone().add(vec(normal(), normal(), normal()).multiplyScalar(.0006 * noise))};
  });
}
// Largest eigenvector of a symmetric 4×4 matrix, by shifted power iteration.
function dominant(m) {
  let v = [1, .1, .2, .3];
  const shift = Math.max(...m.map(row => row.reduce((s, x) => s + Math.abs(x), 0)));
  for (let i = 0; i < 4000; i++) {
    const w = m.map((row, r) => row.reduce((s, x, c) => s + x * v[c], shift * v[r]));
    const n = Math.hypot(...w);
    const next = w.map(x => x / n), change = Math.max(...next.map((x, k) => Math.abs(x - v[k])));
    v = next;
    if (change < 1e-13) break;
  }
  return v;
}
// AX = XB in two steps: rotation axes give R (Horn's quaternion fit), then t is linear least squares.
export function solveHandEye(hands, views) {
  const pairs = [];
  for (let i = 0; i < hands.length; i++) for (let j = i + 1; j < hands.length; j++) {
    pairs.push({A: compose(invert(hands[j]), hands[i]), B: compose(views[j], invert(views[i]))});
  }
  const zero = new Quaternion();
  const S = [0, 1, 2].map(() => [0, 0, 0]);
  for (const {A, B} of pairs) {
    const a = attitudeError(A.rotation, zero).toArray(), b = attitudeError(B.rotation, zero).toArray();
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r][c] += b[r] * a[c];
  }
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const [w, x, y, z] = dominant([[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, yy - xx - zz, yz + zy], [xy - yx, zx + xz, yz + zy, zz - xx - yy]]);
  const rotation = new Quaternion(x, y, z, w).normalize();
  const normal = [0, 1, 2].map(() => [0, 0, 0]), rhs = [0, 0, 0];
  for (const {A, B} of pairs) {
    const e = new Matrix4().makeRotationFromQuaternion(A.rotation).elements;
    const M = [0, 1, 2].map(r => [0, 1, 2].map(c => e[c * 4 + r] - (r === c ? 1 : 0)));
    const d = B.translation.clone().applyQuaternion(rotation).sub(A.translation).toArray();
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { rhs[c] += M[r][c] * d[r]; for (let k = 0; k < 3; k++) normal[c][k] += M[r][c] * M[r][k]; }
  }
  // The smallest pivot shows how well the hand motions pin the camera position down.
  for (let i = 0; i < 3; i++) normal[i][i] += 1e-7;
  return {rotation, translation: vec(...solve(normal, rhs))};
}
export function handEyeTrial({count, tilt, variety, noise, seed}) {
  const hands = handPoses(count, tilt, variety), views = boardViews(hands, noise, seed);
  const found = solveHandEye(hands, views);
  return {hands, views, found, positionErrorM: found.translation.distanceTo(cameraOnHand.translation),
    rotationErrorDeg: attitudeError(found.rotation, cameraOnHand.rotation).length() * 180 / Math.PI};
}
// One noisy calibration can be lucky, so the lesson reports the RMS over repeated ones.
const spreads = new Map();
export function handEyeSpread(count, tilt, variety, trials = 12) {
  const key = [count, tilt, variety].join('/');
  if (!spreads.has(key)) {
    const runs = Array.from({length: trials}, (_, i) => handEyeTrial({count, tilt, variety, noise: 1, seed: 101 + 37 * i}));
    const rms = pick => Math.sqrt(runs.reduce((sum, run) => sum + pick(run) ** 2, 0) / trials);
    spreads.set(key, {positionMm: 1000 * rms(run => run.positionErrorM), rotationDeg: rms(run => run.rotationErrorDeg)});
  }
  return spreads.get(key);
}
