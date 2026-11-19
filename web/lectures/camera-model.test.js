import assert from 'node:assert/strict';
import test from 'node:test';
import { calibrationData, cameraK, cameraPoint, clearanceBound, fitCameraFrame, transformPoint } from './camera-model.js';
import { vec } from './pose-model.js';

test('back projection recovers any supported pixel at the selected axial depth', () => {
  for (const u of [160, 320, 480]) for (const v of [120, 240, 360]) {
    const p = cameraPoint(u, v, 0.81);
    assert.equal(p.z, 0.81);
    assert.ok(Math.abs((p.x / p.z) * cameraK.fx + cameraK.cx - u) < 1e-12);
    assert.ok(Math.abs((p.y / p.z) * cameraK.fy + cameraK.cy - v) < 1e-12);
  }
});

test('three metric fiducials recover a proper rigid rotation and predict an independent point', () => {
  const points = [vec(0, 0, 0.6), vec(0.42, 0, 0.5), vec(0.27, 0.34, 0.81)];
  const fit = fitCameraFrame(points, points.map(p => transformPoint(p)));
  assert.ok(Math.abs(fit.rotation.determinant() - 1) < 1e-12);
  const d = vec(-0.14, 0.21, 0.8);
  assert.ok(d.clone().applyMatrix4(fit.rotation).add(fit.translation).distanceTo(transformPoint(d)) < 1e-12);
});

test('calibration refuses either collinear frame and exposes amplification at holdout', () => {
  assert.equal(calibrationData(0.24, 0, 0.003).predicted, null);
  const camera = [vec(), vec(1), vec(0, 1)];
  assert.equal(fitCameraFrame(camera, [vec(), vec(1), vec(2)]), null);
  const normal = calibrationData(0.24, 0.15, 0.003);
  const short = calibrationData(0.04, 0.15, 0.003);
  const narrow = calibrationData(0.24, 0.005, 0.003);
  assert.ok(normal.distances[0] < 1e-12);
  assert.ok(short.distances[3] > 4 * normal.distances[3]);
  assert.ok(narrow.distances[3] > 20 * normal.distances[3]);
});

test('conservative clearance reduces by the unprojected translation and rotation chord', () => {
  assert.equal(clearanceBound(31.4618, 2, 0, 0.85).lowerMm.toFixed(4), '29.4618');
  const close = clearanceBound(31.4618, 0, 0.3, 0.5);
  const far = clearanceBound(31.4618, 0, 0.3, 1.5);
  assert.ok(Math.abs(far.angularMm - 3 * close.angularMm) < 1e-12);
  assert.ok(far.lowerMm < close.lowerMm);
});
