import assert from 'node:assert/strict';
import test from 'node:test';
import {forward, inverse} from './kinematics.js';

test('turning the base sweeps a level arc, including poses that reach behind the shoulder', () => {
  for (const [shoulder, elbow] of [[30, 90], [0, 0], [-120, 0], [90, 0]]) {
    const [startX, , startZ] = forward([0, shoulder, elbow]).points[2];
    for (const yaw of [-180, -90, 0, 30, 45, 90, 180]) {
      const [x, y, z] = forward([yaw, shoulder, elbow]).points[2];
      assert.equal(z, startZ);
      assert.ok(Math.abs(Math.hypot(x, y) - Math.abs(startX)) < 1e-12);
      if (yaw === 90) {
        assert.ok(Math.abs(x) < 1e-12);
        assert.ok(Math.abs(y - startX) < 1e-12);
      }
    }
  }
});

test('both elbow positions reach the lesson target', () => {
  const goal = {r: 0.32, z: 0.72};
  const {solutions} = inverse(goal);
  assert.equal(solutions.length, 2);
  for (const solution of solutions) {
    assert.ok(solution.valid);
    const {r, z} = forward(solution.angles);
    assert.ok(Math.hypot(r - goal.r, z - goal.z) < 1e-10);
  }
});

test('distance, joint limits and straight-arm singularity give distinct results', () => {
  assert.equal(inverse({r: 0.66, z: 0.45}).status, 'far');
  assert.equal(inverse({r: 0, z: 0.45}).status, 'near');
  assert.equal(inverse({r: -0.59, z: 0.45}).status, 'limited');
  assert.equal(inverse({r: 0.59, z: 0.45}).solutions.length, 1);
  const {r, z} = forward([0, -120, 0]);
  assert.ok(inverse({r, z}).solutions[0].valid);
});

test('FK–IK round trip including joint limits and full extension', () => {
  for (let shoulder = -120; shoulder <= 120; shoulder += 10) {
    for (let elbow = -150; elbow <= 150; elbow += 10) {
      const {r, z} = forward([0, shoulder, elbow]);
      assert.ok(inverse({r, z}).solutions.some(({angles, valid}) => {
        const pose = forward(angles);
        return valid && Math.hypot(pose.r - r, pose.z - z) < 1e-10;
      }), `shoulder=${shoulder} elbow=${elbow}`);
    }
  }
});
