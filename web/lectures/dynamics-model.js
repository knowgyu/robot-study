import {lower, radians, upper} from '../kinematics.js';
import {planarJacobian} from './inverse-model.js';

export const gravity = 9.81;
export const linkMasses = [0.8, 0.6];
export const payloadMass = 0.5;
export const initialShoulder = 35;

const [m1, m2] = linkMasses;
const elbowInertia = (m2 / 3 + payloadMass) * lower ** 2;
const shoulderInertia = (m1 / 3 + m2 + payloadMass) * upper ** 2;
const coupling = (m2 / 2 + payloadMass) * upper * lower;
export const inertiaCoefficients = {a: shoulderInertia + elbowInertia, b: coupling, d: elbowInertia};

// For a vertical force, the z row of the tip Jacobian also gives the
// signed horizontal lever arms about the two joints.
export function payloadGravity(shoulder, elbow, mass) {
  const [, arms] = planarJacobian(shoulder, elbow);
  const weight = mass * gravity;
  return {arms, weight, compensation: arms.map(arm => weight * arm)};
}

// Two uniform slender rods with centered joints at their ends, and a
// point mass at the tip. Angles are displayed in degrees, their rates in SI.
export function massMatrix(elbow) {
  const cross = coupling * Math.cos(elbow * radians);
  return [[inertiaCoefficients.a + 2 * cross, elbowInertia + cross],
    [elbowInertia + cross, elbowInertia]];
}

export function velocityTerms(elbow, [w1, w2]) {
  const a = coupling * Math.sin(elbow * radians);
  const torque = [-a * w2 * (2 * w1 + w2), a * w1 ** 2];
  const power = w1 * torque[0] + w2 * torque[1];
  const massRate = [[-2 * a * w2, -a * w2], [-a * w2, 0]];
  const energyRate = (w1 * (massRate[0][0] * w1 + massRate[0][1] * w2)
    + w2 * massRate[1][0] * w1) / 2;
  return {torque, power, energyRate};
}
