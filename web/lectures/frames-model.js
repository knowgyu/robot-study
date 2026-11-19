import {radians} from '../kinematics.js';

export function rotate2([x, y], angle) {
  const cos = Math.cos(angle * radians);
  const sin = Math.sin(angle * radians);
  return [cos * x - sin * y, sin * x + cos * y];
}

export function add2([x, y], [dx, dy]) {
  return [x + dx, y + dy];
}

export function mapPoint(local, angle, origin) {
  return add2(rotate2(local, angle), origin);
}

export function compareOrders(local, angle, translation, progress = 1) {
  const first = Math.max(0, Math.min(1, 2 * progress));
  const second = Math.max(0, Math.min(1, 2 * progress - 1));
  const trAngle = angle * first;
  const rtAngle = angle * second;
  const trOrigin = translation.map(v => v * second);
  const rtOrigin = rotate2(translation.map(v => v * first), rtAngle);
  const tr = mapPoint(local, trAngle, trOrigin);
  const rt = mapPoint(local, rtAngle, rtOrigin);
  return {tr, rt, trOrigin, rtOrigin, trAngle, rtAngle, distance: Math.hypot(tr[0] - rt[0], tr[1] - rt[1])};
}
// MuJoCo 3.13.0: ARM XML in 04_three_joint_ik.py; set qpos in radians,
// call mj_forward, and read data.site("tip").xpos in metres.
export const engineCases = {
  home: {angles:[0,0,0], reference:[0.5900000000000001,0,0.45]},
  oblique: {angles:[45,25,-65], reference:[0.3513263517711719,0.3513263517711719,0.4116851891416582]},
  negativeYaw: {angles:[-90,-35,70], reference:[0,-0.4832997061305052,0.42132117818244774]},
  behind: {angles:[135,110,50], reference:[0.25679534063229426,-0.25679534063229437,0.8430470773494212]},
};
