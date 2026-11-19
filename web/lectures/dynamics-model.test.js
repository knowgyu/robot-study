import test from 'node:test';
import assert from 'node:assert/strict';
import {forward, lower, radians, upper} from '../kinematics.js';
import {multiply} from './inverse-model.js';
import {gravity, linkMasses, massMatrix, payloadGravity, payloadMass, velocityTerms} from './dynamics-model.js';

const dt = 1e-5;
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const shift = (q, w, t) => q.map((value, i) => value + t * w[i]);
const mid = (a, b) => a.map((value, i) => (value + b[i]) / 2);

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);
}

function centers(q) {
  const [shoulder, elbow, tip] = forward([0, ...q.map(value => value / radians)]).points;
  return [mid(shoulder, elbow), mid(elbow, tip), tip];
}

function kineticEnergy(q, w) {
  const ahead = centers(shift(q, w, dt));
  const behind = centers(shift(q, w, -dt));
  const translation = [...linkMasses, payloadMass].reduce((sum, mass, i) => {
    const velocity = ahead[i].map((x, j) => (x - behind[i][j]) / (2 * dt));
    return sum + mass * dot(velocity, velocity) / 2;
  }, 0);
  const [m1, m2] = linkMasses;
  return translation + (m1 * upper ** 2 * w[0] ** 2 + m2 * lower ** 2 * (w[0] + w[1]) ** 2) / 24;
}

test('payload compensation is the potential energy gradient in radians', () => {
  for (const angles of [[0, 0], [35, 55], [-65, -120], [90, 150]]) {
    const mass = 0.55;
    const q = angles.map(value => value * radians);
    const potential = anglesRad => mass * gravity * forward([0, ...anglesRad.map(x => x / radians)]).z;
    const {compensation} = payloadGravity(...angles, mass);
    for (const [i, axis] of [[1, 0], [0, 1]].entries()) {
      const slope = (potential(shift(q, axis, dt)) - potential(shift(q, axis, -dt))) / (2 * dt);
      near(compensation[i], slope);
    }
  }
  near(payloadGravity(35, 55, 1).compensation[1], 0);
  assert.ok(payloadGravity(35, 54, 1).compensation[1] > 0);
  assert.ok(payloadGravity(35, 56, 1).compensation[1] < 0);
  payloadGravity(35, 140, 0).compensation.forEach(value => near(value, 0));
});

test('the mass matrix is positive definite and reproduces rod and payload kinetic energy', () => {
  for (const elbow of [-150, -90, 0, 45, 150]) {
    const M = massMatrix(elbow);
    assert.equal(M[0][1], M[1][0]);
    assert.ok(M[0][0] > 0 && M[0][0] * M[1][1] - M[0][1] ** 2 > 0);
    for (const w of [[1, 0], [0, 1], [-1.2, 2]]) {
      near(dot(w, multiply(M, w)) / 2, kineticEnergy([0.61, elbow * radians], w));
    }
  }
});

test('folding can reverse shoulder torque for fixed elbow acceleration', () => {
  const extension = multiply(massMatrix(0), [0, 8]);
  const folded = multiply(massMatrix(150), [0, 8]);
  near(extension[0], 0.9612);
  near(extension[1], 0.40824);
  assert.ok(folded[0] < 0);
  assert.equal(extension[1], folded[1]);
  assert.deepEqual(multiply(massMatrix(70), [0, 0]), [0, 0]);
});

test('velocity torque follows the Lagrange equations and balances kinetic power', () => {
  const elbow = 68;
  const w = [1.7, -2.1];
  const dq = w[1] * dt / radians;
  const before = massMatrix(elbow - dq);
  const after = massMatrix(elbow + dq);
  const momentumRate = multiply(after, w).map((value, i) => (value - multiply(before, w)[i]) / (2 * dt));
  const energyGradient = dot(w, multiply(after, w).map((v, i) => v - multiply(before, w)[i])) / (4 * dt * w[1]);
  const q = [0.61, elbow * radians];
  const energyRate = (kineticEnergy(shift(q, w, dt), w) - kineticEnergy(shift(q, w, -dt), w)) / (2 * dt);
  const result = velocityTerms(elbow, w);
  near(result.torque[0], momentumRate[0]);
  near(result.torque[1], momentumRate[1] - energyGradient);
  near(result.power, result.energyRate);
  near(result.power, energyRate, 1e-6);
});

test('a locked relative elbow can require torque while doing zero work', () => {
  const positive = velocityTerms(60, [2, 0]);
  const negative = velocityTerms(60, [-2, 0]);
  assert.ok(positive.torque[1] > 0);
  near(positive.torque[0], 0);
  near(positive.torque[1], negative.torque[1]);
  near(positive.power, 0);
  near(velocityTerms(0, [2, 1]).torque[1], 0);
});
