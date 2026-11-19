import {forward, inverse, lower, radians, upper} from '../kinematics.js';

export function spatialInverse(x, y, z) {
  const rho = Math.hypot(x, y);
  const onAxis = rho === 0;
  const azimuth = onAxis ? 0 : Math.atan2(y, x) / radians;
  const reversed = ((azimuth + 360) % 360) - 180;
  const directions = onAxis ? [[azimuth, 0]] : [[azimuth, rho], [reversed, -rho]];
  const planes = directions.map(([yaw, r]) => {
    const result = inverse({r, z});
    return {
      ...result,
      yaw,
      r,
      solutions: result.solutions.map(({angles, valid}) => ({
        angles: [yaw, ...angles.slice(1)],
        valid,
      })),
    };
  });
  return {rho, onAxis, planes};
}

export function planarJacobian(shoulder, elbow) {
  const b = shoulder * radians;
  const bc = (shoulder + elbow) * radians;
  return [
    [-upper * Math.sin(b) - lower * Math.sin(bc), -lower * Math.sin(bc)],
    [upper * Math.cos(b) + lower * Math.cos(bc), lower * Math.cos(bc)],
  ];
}

export function multiply(matrix, vector) {
  return matrix.map(([a, b]) => a * vector[0] + b * vector[1]);
}

function taskGram([[a, b], [c, d]]) {
  return [a * a + b * b, a * c + b * d, c * c + d * d];
}

export function velocityEllipse(matrix) {
  const [a, b, d] = taskGram(matrix);
  const [[j11, j12], [j21, j22]] = matrix;
  const det = j11 * j22 - j12 * j21;
  const major = Math.sqrt((a + d + Math.hypot(a - d, 2 * b)) / 2);
  const minor = Math.abs(det) / major;
  const angle = Math.atan2(2 * b, a - d) / 2;
  return {major, minor, angle, rank: minor < 1e-10 ? 1 : 2};
}

export const positionTolerance = 0.0005;
export const iterationLimit = 30;

export function solveDamped(target, seed, lambda) {
  const history = [];
  let angles = [...seed];
  for (let k = 0; k <= iterationLimit; k += 1) {
    const {r, z} = forward([0, ...angles]);
    const error = [target[0] - r, target[1] - z];
    const norm = Math.hypot(...error);
    const J = planarJacobian(...angles);
    const [a, b, d] = taskGram(J);
    const dampedA = a + lambda ** 2;
    const dampedD = d + lambda ** 2;
    const determinant = dampedA * dampedD - b * b;
    const u = (dampedD * error[0] - b * error[1]) / determinant;
    const v = (dampedA * error[1] - b * error[0]) / determinant;
    const step = [J[0][0] * u + J[1][0] * v, J[0][1] * u + J[1][1] * v];
    const stepNorm = Math.hypot(...step);
    const status = norm <= positionTolerance ? 'converged'
      : stepNorm < 1e-9 ? 'stationary'
      : k === iterationLimit ? 'limit'
      : 'running';
    history.push({angles, tip: [r, z], norm, stepNorm, status});
    if (status !== 'running') break;
    angles = angles.map((angle, i) => angle + step[i] / radians);
  }
  return history;
}
