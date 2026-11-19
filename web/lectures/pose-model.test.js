import assert from 'node:assert/strict';
import test from 'node:test';
import {
  axes, attitudeError, composeAttitude, deg, exampleJoints, jacobianColumn,
  maxSteps, rad, spatialFK, tracePoseIK, turn,
} from './pose-model.js';

test('moving-axis and fixed-axis products preserve their respective rotation axes', () => {
  const { first, localAxis, intrinsic, extrinsic } = composeAttitude(52, 38);
  assert.ok(axes[1].clone().applyQuaternion(intrinsic).distanceTo(localAxis) < 1e-12);
  const fixedIncrement = extrinsic.clone().multiply(first.clone().invert());
  assert.ok(axes[1].clone().applyQuaternion(fixedIncrement).distanceTo(axes[1]) < 1e-12);
  assert.ok(attitudeError(intrinsic, extrinsic).length() > 0.1);
});

test('relative rotation takes the short route across the angle wrap', () => {
  const forward = attitudeError(turn(2, rad(-179)), turn(2, rad(179)));
  assert.ok(Math.abs(deg(forward.z) - 2) < 1e-10);
  assert.ok(Math.abs(attitudeError(turn(1, Math.PI), turn(1, 0)).length() - Math.PI) < 1e-12);
  const flipped = turn(1, 0.25);
  flipped.set(-flipped.x, -flipped.y, -flipped.z, -flipped.w);
  assert.ok(attitudeError(flipped, turn(1, 0.25)).length() < 1e-12);
});

test('TCP geometric Jacobian agrees with central differences at several offsets', () => {
  const h = 1e-6;
  for (const offset of [0, 0.16, 0.22]) {
    const pose = spatialFK(exampleJoints, offset);
    for (let i = 0; i < 6; i++) {
      const minus = exampleJoints.map((value, j) => i === j ? value - h : value);
      const plus = exampleJoints.map((value, j) => i === j ? value + h : value);
      const a = spatialFK(minus, offset);
      const b = spatialFK(plus, offset);
      const finiteV = b.position.clone().sub(a.position).multiplyScalar(1 / (2 * h));
      const finiteW = attitudeError(b.rotation, a.rotation).multiplyScalar(1 / (2 * h));
      const { angular, linear } = jacobianColumn(pose, i);
      assert.ok(finiteV.distanceTo(linear) < 1e-8);
      assert.ok(finiteW.distanceTo(angular) < 1e-8);
      if (offset === 0 && i >= 3) assert.equal(linear.length(), 0);
    }
  }
});

test('default IK reaches the same target with both elbow signs and a singular seed', () => {
  const ends = ['raised', 'lowered', 'straight'].map(seed => {
    const { history } = tracePoseIK({ seed, damping: 0.025, length: 0.2 });
    for (const sample of history) assert.ok(sample.stepSize <= rad(20) + 1e-12);
    const end = history[maxSteps];
    assert.ok(end.errorP.length() < 1e-6);
    assert.ok(end.errorR.length() < 1e-6);
    return end;
  });
  assert.ok(ends[0].q[2] > 0);
  assert.ok(ends[1].q[2] < 0);
});

test('IK trajectories remain finite at damping and orientation weight bounds', () => {
  for (const seed of ['raised', 'lowered', 'straight']) {
    for (const damping of [0.005, 0.16]) {
      for (const length of [0.06, 0.5]) {
        const { history } = tracePoseIK({ seed, damping, length });
        assert.ok(history.every(sample =>
          sample.q.every(Number.isFinite)
          && Number.isFinite(sample.errorR.length())
          && Number.isFinite(sample.errorP.length())));
      }
    }
  }
});
