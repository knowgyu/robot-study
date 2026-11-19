import assert from 'node:assert/strict';
import test from 'node:test';
import {
  backlashTrace, decodeCount, encodeAngle, ENCODER, filterVelocity, kalmanTrace, sampleEncoder,
} from './sensors-model.js';

test('calibration converts signed counts across both sides of the zero pose', () => {
  assert.equal(encodeAngle(0), ENCODER.zero);
  assert.ok(encodeAngle(12) < encodeAngle(-12));
  const halfStep = 180 / (ENCODER.gear * ENCODER.countsPerRev);
  for (const pose of [-36, -13.2, 0, 17.3, 36]) {
    const count = encodeAngle(pose);
    const decoded = decodeCount(count);
    assert.ok(Math.abs(decoded - pose) <= halfStep);
    assert.equal(decodeCount(count, { ...ENCODER, sign: 1 }), -decoded || 0);
    assert.equal(decodeCount(count, { ...ENCODER, gear: 3 }), 2 * decoded);
  }
});

test('backlash holds the output across reversal until the motor travels the full clearance', () => {
  const samples = backlashTrace(8);
  assert.equal(samples[100].output, 20);
  assert.equal(samples[120].output, 20);
  assert.ok(samples[135].output < 20);
  assert.ok(samples.every(({ motor, output }) => Math.abs(motor - output) <= 4 + 1e-12));
  assert.ok(backlashTrace(0).every(({ motor, output }) => motor === output));
});

test('velocity filter follows the exact one-step response and resets after sample loss', () => {
  const samples = [0, 1, 1, null, 3, 4].map((measured) => ({ measured }));
  const trace = filterVelocity(samples, 10, 1);
  assert.equal(trace[0].difference, null);
  assert.equal(trace[1].filtered, 10);
  assert.ok(Math.abs(trace[2].filtered - 10 * Math.exp(-Math.PI / 5)) < 1e-12);
  assert.equal(trace[3].filtered, null);
  assert.equal(trace[4].filtered, null);
  assert.equal(trace[5].filtered, 10);
});

test('deterministic encoder samples preserve both outage boundaries', () => {
  const config = { rate: 25, sigma: 0.6, countsPerRev: 128, outage: 1 };
  const samples = sampleEncoder(config);
  assert.deepEqual(samples, sampleEncoder(config));
  assert.notEqual(samples[49].measured, null);
  assert.equal(samples[50].time, 2);
  assert.equal(samples[50].measured, null);
  assert.equal(samples[74].measured, null);
  assert.notEqual(samples[75].measured, null);
});

test('Kalman outage keeps the prediction, grows uncertainty and resumes correction', () => {
  const samples = sampleEncoder({ rate: 25, sigma: 0.6, countsPerRev: 128, outage: 1 });
  const trace = kalmanTrace(samples, 25, 2500, 1);
  for (let index = 50; index < 75; index++) {
    const now = trace[index];
    const previous = trace[index - 1];
    assert.equal(now.gain, null);
    assert.equal(now.estimated, now.priorAngle);
    assert.equal(now.estimatedVelocity, previous.estimatedVelocity);
    assert.equal(now.p00, now.priorVariance);
    assert.ok(now.p00 > previous.p00);
  }
  assert.ok(trace[75].gain > trace[49].gain);
  assert.ok(trace[75].p00 < trace[75].priorVariance);
});

test('Kalman covariance stays positive semidefinite at parameter extremes', () => {
  const samples = sampleEncoder({ rate: 25, sigma: 0.6, countsPerRev: 128, outage: 1.6 });
  for (const q of [0, 10000]) {
    for (const r of [0.04, 9]) {
      for (const { p00, p01, p11, estimated } of kalmanTrace(samples, 25, q, r)) {
        assert.ok(Number.isFinite(estimated));
        assert.ok(p00 > 0 && p11 > 0 && p00 * p11 - p01 ** 2 >= 0);
      }
    }
  }
});
