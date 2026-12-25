import { Quaternion, Vector3 } from 'three';

export const rad = degrees => degrees * Math.PI / 180;
export const deg = radians => radians * 180 / Math.PI;
export const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const axes = [vec(1, 0, 0), vec(0, 1, 0), vec(0, 0, 1)];
export const turn = (axis, angle) => new Quaternion().setFromAxisAngle(axes[axis], angle);

export function composeAttitude(yaw, pitch) {
  const first = turn(2, rad(yaw));
  const second = turn(1, rad(pitch));
  return {
    first,
    localAxis: axes[1].clone().applyQuaternion(first),
    intrinsic: first.clone().multiply(second),
    extrinsic: second.clone().multiply(first),
  };
}

export function attitudeError(target, current) {
  const relative = target.clone().multiply(current.clone().invert()).normalize();
  const sign = relative.w < 0 ? -1 : 1;
  const axis = vec(relative.x, relative.y, relative.z).multiplyScalar(sign);
  const sine = axis.length();
  return axis.multiplyScalar(sine < 1e-12 ? 2 : 2 * Math.atan2(sine, Math.abs(relative.w)) / sine);
}

// Teaching arm: local axes Z–Y–Y–X–Y–X, with an intersecting wrist.
const rotations = [2, 1, 1, 0, 1, 0];
const offsets = [vec(0, 0, 0.24), vec(0.36), vec(0.30)];
export const exampleJoints = [28, -32, 57, 31, -36, 18].map(rad);
export const toolOffset = 0.16;

export function spatialFK(q, offset = toolOffset) {
  const position = vec();
  const rotation = new Quaternion();
  const origins = [];
  const directions = [];
  for (const [i, axis] of rotations.entries()) {
    origins.push(position.clone());
    directions.push(axes[axis].clone().applyQuaternion(rotation));
    rotation.multiply(turn(axis, q[i]));
    if (offsets[i]) position.add(offsets[i].clone().applyQuaternion(rotation));
  }
  const wrist = position.clone();
  position.add(vec(0, 0, offset).applyQuaternion(rotation));
  return { position, rotation, origins, directions, wrist };
}

export function jacobianColumn(pose, index) {
  const angular = pose.directions[index];
  const arm = pose.position.clone().sub(pose.origins[index]);
  return { angular, arm, linear: vec().crossVectors(angular, arm) };
}

const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);

export function solve(matrix, rhs) {
  const rows = matrix.map((row, i) => [...row, rhs[i]]);
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      if (Math.abs(rows[j][i]) > Math.abs(rows[i][i])) {
        [rows[j], rows[i]] = [rows[i], rows[j]];
      }
    }
    const pivot = rows[i][i];
    rows[i] = rows[i].map(value => value / pivot);
    for (let j = 0; j < rows.length; j++) {
      if (j === i) continue;
      const factor = rows[j][i];
      rows[j] = rows[j].map((value, k) => value - factor * rows[i][k]);
    }
  }
  return rows.map(row => row.at(-1));
}

const seeds = {
  raised: [10, -48, 72, 0, -25, 0],
  lowered: [10, 25, -60, 0, 25, 0],
  straight: [28, 0, 0, 0, 0, 0],
};

export const maxSteps = 32;

export function tracePoseIK({ seed, damping, length }) {
  const target = spatialFK(exampleJoints);
  let q = seeds[seed].map(rad);
  const history = [];
  for (let iteration = 0; iteration <= maxSteps; iteration++) {
    const pose = spatialFK(q);
    const errorP = target.position.clone().sub(pose.position);
    const errorR = attitudeError(target.rotation, pose.rotation);
    const error = [...errorP.toArray(), ...errorR.clone().multiplyScalar(length).toArray()];
    const columns = q.map((_, i) => {
      const { angular, linear } = jacobianColumn(pose, i);
      return [...linear.toArray(), ...angular.clone().multiplyScalar(length).toArray()];
    });
    const normal = columns.map((a, i) => columns.map((b, j) =>
      dot(a, b) + (i === j ? damping ** 2 : 0)));
    const step = solve(normal, columns.map(column => dot(column, error)));
    const scale = Math.min(1, rad(20) / Math.hypot(...step));
    history.push({ pose, q, errorP, errorR, stepSize: Math.hypot(...step) * scale });
    q = q.map((angle, i) => angle + scale * step[i]);
  }
  return { target, history };
}
