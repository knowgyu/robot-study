import assert from 'node:assert/strict';
import test from 'node:test';
import {chamferLimit, contact, gripState, impedanceContact, pegState, pressForce} from './contact-model.js';

test('grip force reproduces the catalogue rule and the friction cone', () => {
  // SCHUNK sizing: μ = 0.1, S = 2, 5 kg workpiece at 1 g needs m g S / (2 μ) on two jaws.
  const state = gripState({mass: 5, mu: .1, accel: 0, force: 5 * 9.81 * 2 / .2});
  assert.ok(Math.abs(state.margin - 2) < 1e-12);
  const edge = gripState({mass: 1.2, mu: .4, accel: 3, force: gripState({mass: 1.2, mu: .4, accel: 3, force: 1}).needed});
  assert.ok(edge.holds && Math.abs(edge.coneDeg - edge.forceDeg) < 1e-9);
});

test('a soft arm limits the pressing force and a rigid arm leaves it to the part', () => {
  assert.ok(Math.abs(pressForce(1e9, 40, 2).force - 80) < 1e-4);
  assert.ok(pressForce(.5, 1000, 1).force < .5);
  assert.equal(pressForce(10, 100, -1).force, 0);
});

test('the impedance simulation settles on the series-spring force and speed raises the peak', () => {
  for (const stiffness of [200, 1000, 3000]) {
    const run = impedanceContact({stiffness, zeta: 1, speed: .05});
    assert.ok(Math.abs(run.samples.at(-1).force - run.steady) < .02 * run.steady + .02, `K=${stiffness}: ${run.samples.at(-1).force} vs ${run.steady}`);
  }
  assert.ok(impedanceContact({stiffness: 1000, zeta: 1, speed: .2}).peak > impedanceContact({stiffness: 1000, zeta: 1, speed: .05}).peak);
  assert.ok(contact.depth > 0);
});

test('the 45° chamfer limit balances forces along and across the face', () => {
  const push = 20, mu = .2, limit = chamferLimit(push, mu), s = Math.SQRT1_2;
  const normal = push / (s + mu * s);
  assert.ok(Math.abs(normal * s - mu * normal * s - limit) < 1e-12);
  assert.equal(pegState({stiffness: 1, offset: 1, push}).enters, true);
  assert.equal(pegState({stiffness: 30, offset: 1, push}).enters, false);
});
