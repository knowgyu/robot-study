import { Matrix4 } from 'three';
import { rad, turn, vec } from './pose-model.js';

export const cameraK = { fx: 600, fy: 600, cx: 320, cy: 240 };
export const trueRotation = turn(2, rad(28)).multiply(turn(0, rad(150)));
export const trueTranslation = vec(0.16, -0.24, 0.98);

export function cameraPoint(u, v, depth) {
  const { fx, fy, cx, cy } = cameraK;
  return vec((u - cx) / fx, (v - cy) / fy, 1).multiplyScalar(depth);
}

export function transformPoint(point, rotation = trueRotation, translation = trueTranslation) {
  return point.clone().applyQuaternion(rotation).add(translation);
}

function basis([a, b, c]) {
  const x = b.clone().sub(a);
  const ac = c.clone().sub(a);
  const baseline = x.length();
  if (baseline < 1e-9) return null;
  x.divideScalar(baseline);
  const z = vec().crossVectors(x, ac);
  const height = z.length();
  if (height < 1e-9) return null;
  z.divideScalar(height);
  return new Matrix4().makeBasis(x, vec().crossVectors(z, x), z);
}

export function fitCameraFrame(camera, base) {
  const cameraBasis = basis(camera);
  const baseBasis = basis(base);
  if (!cameraBasis || !baseBasis) return null;
  const rotation = baseBasis.multiply(cameraBasis.transpose());
  const translation = base[0].clone().sub(camera[0].clone().applyMatrix4(rotation));
  return { rotation, translation };
}

export function calibrationData(baseline, height, noise) {
  const a = vec(-0.14, -0.08, 0.70);
  const camera = [a, a.clone().add(vec(baseline, 0, 0)),
    a.clone().add(vec(0.45 * baseline, height, 0)), vec(0.25, 0.20, 0.88)];
  const exact = camera.map(p => transformPoint(p));
  const base = exact.map(p => p.clone());
  base[1].addScaledVector(vec(0.2, 0.7, 0.45), noise);
  base[2].addScaledVector(vec(-0.5, 0.3, -0.75), noise);
  const fit = fitCameraFrame(camera.slice(0, 3), base.slice(0, 3));
  const predicted = fit ? camera.map(p => p.clone().applyMatrix4(fit.rotation).add(fit.translation)) : null;
  return {
    camera, base, predicted,
    distances: predicted?.map((p, i) => p.distanceTo(base[i])),
  };
}

export function clearanceBound(nominalMm, translationMm, rotationDeg, distanceM) {
  const angularMm = 2000 * distanceM * Math.sin(rad(rotationDeg) / 2);
  const allowanceMm = translationMm + angularMm;
  return { angularMm, allowanceMm, lowerMm: nominalMm - allowanceMm };
}
