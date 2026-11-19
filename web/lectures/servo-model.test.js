import assert from 'node:assert/strict'
import test from 'node:test'
import { duration, recordings, scrub } from './servo-model.js'

const { hold, feedback, pid, samplePeriod, targets, tuning } = recordings

test('all control combinations record coherent samples and applied motor limits', () => {
  const groups = [...Object.values(hold), ...Object.values(feedback), pid, tuning]
  for (const group of groups) {
    for (const { samples } of Object.values(group)) {
      assert.equal(samples.length, duration / samplePeriod + 1)
      for (const [angle, applied, command] of samples) {
        assert.ok(Number.isFinite(angle))
        assert.equal(applied, Math.max(-2, Math.min(2, command)))
      }
    }
  }
  for (const schedule of Object.values(targets)) {
    for (const [time] of schedule) {
      assert.ok(Math.abs(time / samplePeriod - Math.round(time / samplePeriod)) < 1e-9)
    }
  }
})

test('sample scrubbing follows the torque and target at the same time boundary', () => {
  const [changeTime, newTarget] = targets.pid.at(-1)
  const before = scrub(changeTime - samplePeriod, 'pid', pid.plain, pid.guarded)
  const change = scrub(changeTime, 'pid', pid.plain, pid.guarded)
  assert.equal(before.target, 55)
  assert.equal(change.target, newTarget)
  assert.equal(change.time, changeTime)
  assert.equal(change.current[0][1], 2)
  assert.ok(change.current[0][2] > 2)
  assert.ok(change.current[1][1] < 0)
  assert.equal(pid.guarded.metrics.brakingDelay, 0)
  assert.ok(pid.plain.metrics.brakingDelay > 0)
  assert.equal(scrub(-1, 'pid', pid.plain, pid.guarded).time, 0)
  assert.equal(scrub(duration + 1, 'pid', pid.plain, pid.guarded).time, duration)
})

test('gravity compensation holds each load and PD damps overshoot', () => {
  for (const { constant, gravity } of Object.values(hold)) {
    assert.ok(gravity.samples.every(([angle]) => angle === 35))
    assert.ok(Math.abs(constant.metrics.finalError) > 10)
  }
  assert.ok(hold['0'].constant.metrics.finalError < 0)
  assert.ok(hold['200'].constant.metrics.finalError > 0)
  assert.ok(feedback.on.pd.metrics.overshoot < feedback.on.p.metrics.overshoot)
  assert.ok(feedback.off.pd.metrics.finalError > 10)
  assert.deepEqual(feedback.on.pd, tuning['4/0.5'])
})

test('gain combinations report settling time and overshoot relative to the step', () => {
  const [stepTime, target] = targets.step.at(-1)
  assert.equal(Object.keys(tuning).length, 16)
  for (const { samples, metrics } of Object.values(tuning)) {
    const start = Math.round(stepTime / samplePeriod)
    const angles = samples.slice(start).map(([angle]) => angle)
    const firstSettledSample = angles.findLastIndex((angle) => Math.abs(angle - target) > 1) + 1
    assert.ok(Math.abs(firstSettledSample * samplePeriod - metrics.settlingTime) <= samplePeriod + 0.001)
    const sampledOvershoot = Math.max(0, Math.max(...angles) - target)
    assert.ok(sampledOvershoot <= metrics.overshoot + 0.001)
    assert.ok(metrics.overshoot - sampledOvershoot < 0.1)
  }
})
