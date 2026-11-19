import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forward} from '../kinematics.js';
import {compareOrders, engineCases, mapPoint} from './frames-model.js';

const withinRoundoff = (actual, expected) => {
  assert.ok(Math.hypot(...actual.map((value, index) => value - expected[index])) < 1e-12);
};

test('link-local point rotates about the link origin before shifting to base', () => {
  withinRoundoff(mapPoint([.32, 0], 90, [.28, .45]), [.28, .77]);
});

test('reverse homogeneous transform order rotates the translation too', () => {
  const {tr, rt} = compareOrders([.32,0], 90, [.24,0]);
  withinRoundoff(tr, [.24,.32]);
  withinRoundoff(rt, [0,.56]);
  assert.equal(compareOrders([.32,0], 0, [.24,0]).distance, 0);
  assert.equal(compareOrders([.32,0], 90, [0,0]).distance, 0);
});

test('Web FK agrees with independent MuJoCo tip site samples', () => {
  for (const {angles, reference} of Object.values(engineCases)) {
    withinRoundoff(forward(angles).points[2], reference);
  }
  assert.ok(forward(engineCases.behind.angles).r < 0);
});
