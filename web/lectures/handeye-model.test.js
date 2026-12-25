import assert from 'node:assert/strict';
import test from 'node:test';
import {cameraOnHand, compose, handEyeTrial, handPoses, invert, solveHandEye, boardViews} from './handeye-model.js';

test('noise-free views recover the camera mount exactly', () => {
  const trial = handEyeTrial({count: 8, tilt: 25, variety: 'tilt', noise: 0});
  assert.ok(trial.positionErrorM < 1e-5, String(trial.positionErrorM));
  assert.ok(trial.rotationErrorDeg < 1e-3, String(trial.rotationErrorDeg));
});

test('the recovered mount satisfies AX = XB for independent pairs', () => {
  const hands = handPoses(6, 20, 'tilt'), views = boardViews(hands, 0), X = solveHandEye(hands, views);
  const A = compose(invert(hands[4]), hands[1]), B = compose(views[4], invert(views[1]));
  const left = compose(A, X), right = compose(X, B);
  assert.ok(left.translation.distanceTo(right.translation) < 1e-5);
  assert.ok(left.rotation.angleTo(right.rotation) < 1e-5);
  assert.ok(cameraOnHand.translation.length() > .05);
});

test('turning about one axis leaves the camera height undetermined and more tilt lowers the error', () => {
  const yaw = handEyeTrial({count: 12, tilt: 25, variety: 'yaw', noise: 1});
  const small = handEyeTrial({count: 12, tilt: 5, variety: 'tilt', noise: 1});
  const wide = handEyeTrial({count: 12, tilt: 30, variety: 'tilt', noise: 1});
  assert.ok(yaw.positionErrorM > .02, String(yaw.positionErrorM));
  assert.ok(wide.positionErrorM < small.positionErrorM / 2, `${wide.positionErrorM} ${small.positionErrorM}`);
});
