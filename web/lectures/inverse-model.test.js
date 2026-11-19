import assert from 'node:assert/strict';
import test from 'node:test';
import {forward, radians} from '../kinematics.js';
import {multiply, planarJacobian, positionTolerance, solveDamped, spatialInverse, velocityEllipse} from './inverse-model.js';

test('position IK round-trips both signs of the radial coordinate', () => {
  for (const [x, y, z] of [[0.35, 0.20, 0.55], [-0.3, 0.15, 0.4], [-0.3, -0.15, 0.4], [0.3, 0, 0.4]]) {
    const {planes, rho, onAxis} = spatialInverse(x, y, z);
    assert.equal(onAxis, false);
    assert.deepEqual(planes.map(plane => plane.r), [rho, -rho]);
    for (const plane of planes) {
      assert.ok(plane.yaw >= -180 && plane.yaw <= 180);
      assert.equal(plane.solutions.length, 2);
      for (const {angles} of plane.solutions) {
        const [actualX, actualY, actualZ] = forward(angles).points[2];
        assert.ok(Math.hypot(actualX - x, actualY - y, actualZ - z) < 1e-12);
      }
    }
  }
});

test('axis has a free yaw even when joint limits forbid all planar solutions', () => {
  const reachable = spatialInverse(0, 0, 0.82);
  assert.equal(reachable.onAxis, true);
  assert.equal(reachable.planes.length, 1);
  assert.equal(reachable.planes[0].status, 'reachable');
  const {angles} = reachable.planes[0].solutions.find(solution => solution.valid);
  assert.ok(Math.hypot(...forward([73, ...angles.slice(1)]).points[2].map((coordinate, i) => coordinate - [0, 0, 0.82][i])) < 1e-12);
  assert.equal(spatialInverse(0, 0, 0.53).planes[0].status, 'limited');
  assert.equal(spatialInverse(0, 0, 0.45).planes[0].status, 'near');
  assert.equal(spatialInverse(0.55, 0.55, 0.45).planes[0].status, 'far');
});

test('Jacobian columns match central differences with radian perturbations', () => {
  const angles = [32, -90];
  const J = planarJacobian(...angles);
  const step = 1e-5;
  for (const [i, vector] of [[0, [1, 0]], [1, [0, 1]]]) {
    const samples = [-1, 1].map(sign => forward([0, ...angles.map((angle, j) => angle + (i === j ? sign * step / radians : 0))]));
    const [dr, dz] = multiply(J, vector);
    assert.ok(Math.abs(dr - (samples[1].r - samples[0].r) / (2 * step)) < 1e-9);
    assert.ok(Math.abs(dz - (samples[1].z - samples[0].z) / (2 * step)) < 1e-9);
  }
});

test('velocity ellipse loses the minor axis at full extension', () => {
  const straight = velocityEllipse(planarJacobian(32, 0));
  const bent = velocityEllipse(planarJacobian(32, -90));
  assert.equal(straight.rank, 1);
  assert.ok(straight.minor < 1e-12);
  assert.ok(Math.abs(straight.major - Math.hypot(0.59, 0.27)) < 1e-12);
  assert.equal(bent.rank, 2);
  assert.ok(Math.abs(bent.major * bent.minor - 0.32 * 0.27) < 1e-12);
});

test('damping reduces the first update near singularity and can leave a residual', () => {
  const undampedLike = solveDamped([0.585, 0.45], [1, -2], 0.005);
  const heavilyDamped = solveDamped([0.585, 0.45], [1, -2], 0.35);
  assert.ok(undampedLike[0].stepNorm > heavilyDamped[0].stepNorm * 10);
  assert.equal(undampedLike.at(-1).status, 'converged');
  assert.ok(undampedLike.at(-1).norm <= positionTolerance);
  assert.equal(heavilyDamped.at(-1).status, 'limit');
  assert.ok(heavilyDamped.at(-1).norm > positionTolerance);
});

test('a singular seed can stall for an otherwise reachable target', () => {
  const [state] = solveDamped([0.585, 0.45], [0, 0], 0.04);
  assert.equal(state.status, 'stationary');
  assert.ok(Math.abs(state.norm - 0.005) < 1e-12);
  assert.equal(state.stepNorm, 0);
});
