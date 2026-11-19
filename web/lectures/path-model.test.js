import assert from 'node:assert/strict';
import test from 'node:test';
import {
  accelerationLimit, checkRoute, clearance, collisionGoal, collisionStart, directRoute,
  mix, pathEnd, pathStart, planGrid, pointSegmentDistance, quintic, quinticPeaks,
  routePosition, shortestDuration, trajectoryAt, velocityLimit, viaAt, viaRoute,
} from './path-model.js';

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
}

test('joint and Cartesian interpolation share endpoints but have different FK traces', () => {
  const start = trajectoryAt(0);
  const end = trajectoryAt(1);
  assert.deepEqual(start.joint, pathStart);
  assert.deepEqual(end.joint, pathEnd);
  for (const data of [start, end]) {
    data.jointTip.forEach((value, index) => near(value, data.cartesianTip[index]));
    data.joint.forEach((value, index) => near(value, data.cartesian[index]));
  }
  for (let index = 0; index <= 100; index++) {
    const fraction = index / 100;
    const straight = mix(start.jointTip, end.jointTip, fraction);
    trajectoryAt(fraction).cartesianTip.forEach((value, axis) => near(value, straight[axis]));
  }
  const mid = trajectoryAt(0.5);
  near(Math.hypot(...mid.jointTip.map((value, index) => value - mid.cartesianTip[index])), 0.09230914181811097);
});

test('quintic endpoints, analytical peaks and time limits', () => {
  assert.deepEqual(quintic(0, 2), {position: 0, velocity: 0, acceleration: 0});
  near(quintic(1, 2).position, 90);
  near(quintic(1, 2).velocity, 0);
  near(quintic(1, 2).acceleration, 0);
  near(quintic(0.5, 2).velocity, quinticPeaks(2).velocity);
  near(quintic((3 - Math.sqrt(3)) / 6, 2).acceleration, quinticPeaks(2).acceleration);
  near(quinticPeaks(2).velocity / quinticPeaks(4).velocity, 2);
  near(quinticPeaks(2).acceleration / quinticPeaks(4).acceleration, 4);
  near(quinticPeaks(shortestDuration).velocity, velocityLimit);
  assert.ok(quinticPeaks(shortestDuration).acceleration <= accelerationLimit);
});

test('same via angle with different one-sided slopes', () => {
  near(viaAt(2 - 1e-10, 'linear').position, 35, 1e-8);
  near(viaAt(2, 'linear').position, 35);
  near(viaAt(2 - 1e-10, 'linear').velocity, 17.5);
  near(viaAt(2, 'linear').velocity, 27.5);
  const left = viaAt(2 - 1e-10, 'stop');
  const right = viaAt(2, 'stop');
  for (const sample of [left, right]) {
    near(sample.position, 35);
    near(sample.velocity, 0);
    near(sample.acceleration, 0, 1e-7);
  }
});

test('capsule clearance respects the segment end, surface contact and responsible link', () => {
  assert.deepEqual(pointSegmentDistance([2, 0], [0, 0], [1, 0]), {distance: 1, closest: [1, 0]});
  assert.deepEqual(pointSegmentDistance([2, 1], [1, 1], [1, 1]), {distance: 1, closest: [1, 1]});
  const contact = Math.asin(0.095 / 0.44) * 180 / Math.PI;
  near(clearance([contact, 0]).margin, 0);
  assert.equal(clearance([0, 0]).link, 2);
  near(clearance([0, 0]).margin, -0.095);
  assert.equal(clearance(collisionStart).link, 1);
  near(clearance(collisionStart).margin, 0.26542689948715636);
  near(clearance(collisionStart).margin, clearance(collisionGoal).margin);
});

test('both routes share safe endpoints but only the via route clears all audit samples', () => {
  const direct = checkRoute(directRoute, 0.25);
  const via = checkRoute(viaRoute, 0.25);
  assert.equal(direct.clear, false);
  assert.equal(via.clear, true);
  near(direct.minimum, -0.095);
  near(via.minimum, 0.025);
  for (const route of [directRoute, viaRoute]) {
    assert.deepEqual(routePosition(route, 0), collisionStart);
    assert.deepEqual(routePosition(route, 1), collisionGoal);
  }
  assert.equal(checkRoute(directRoute, 110).clear, true);
});

test('grid planning is deterministic and all exposed grid paths pass finer validation', () => {
  const plans = [5, 30, 60].map(planGrid);
  assert.deepEqual(planGrid(30), plans[1]);
  for (const plan of plans) {
    assert.deepEqual(plan.route[0], collisionStart);
    assert.deepEqual(plan.route.at(-1), collisionGoal);
    assert.ok(checkRoute(plan.route, 0.25).clear);
    assert.ok(plan.visited.length < plan.count);
  }
  assert.ok(plans[0].visited.length > plans[2].visited.length);
  assert.ok(plans[0].route.length > plans[2].route.length);
});
