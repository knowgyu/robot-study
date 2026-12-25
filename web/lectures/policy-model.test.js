import test from 'node:test';
import assert from 'node:assert/strict';
import {chunkStream, compareRates, horizon, sampleChunk, taskTicks, tickMs, trialsNeeded, wilson} from './policy-model.js';

test('a chunk passes through every value it is conditioned on', () => {
  const free = sampleChunk(3, 10, [20]);
  const fixed = sampleChunk(4, 10, free.slice(0, 11));
  assert.equal(fixed.length, horizon);
  for (let i = 0; i <= 10; i++) assert.ok(Math.abs(fixed[i] - free[i]) < .05);
  assert.ok(Math.abs(fixed.at(-1) - free.at(-1)) > .2);
});
test('waiting costs time, swapping costs continuity, and conditioning costs neither', () => {
  for (const latency of [100, 200, 300, 400]) {
    const [wait, swap, rtc] = ['wait', 'swap', 'rtc'].map(m => chunkStream(m, latency));
    assert.equal(wait.samples.length, taskTicks + 5 * latency / tickMs);
    assert.equal(swap.samples.length, taskTicks);
    assert.equal(rtc.samples.length, taskTicks);
    assert.ok(swap.maxSeam > 2.5 * rtc.maxSeam && wait.maxSeam < 1.5);
    for (const run of [wait, swap, rtc]) assert.ok(run.samples.every(s => Number.isFinite(s.value)));
  }
  assert.throws(() => chunkStream('rtc', 500), RangeError);
});
test('success intervals agree with published reference values', () => {
  // Newcombe (1998), 56/70 against 48/80: 0.0524 to 0.3339.
  const a = wilson(56, 70), b = wilson(48, 80);
  const low = a.p - b.p - Math.hypot(a.p - a.low, b.high - b.p), high = a.p - b.p + Math.hypot(a.high - a.p, b.p - b.low);
  assert.ok(Math.abs(low - .0524) < 5e-4 && Math.abs(high - .3339) < 5e-4);
  assert.equal(wilson(0, 10).low, 0);
  assert.ok(Math.abs(wilson(10, 10).high - 1) < 1e-12);
  const ten = compareRates(8, 6, 10);
  assert.ok(ten.low < 0 && ten.high > 0);
  const n = trialsNeeded(.8, .6);
  assert.ok(compareRates(Math.round(.8 * n), Math.round(.6 * n), n).low > 0);
});
