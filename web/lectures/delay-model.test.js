import assert from 'node:assert/strict'
import test from 'node:test'
import { data, frameAt } from './delay-model.js'

test('10 ms reads exactly five 2 ms samples behind the controller', () => {
  const { sampleMs, encoderStepDeg, traces } = data
  assert.equal(sampleMs, 2)
  const samples = traces[10].samples
  const frame = frameAt(10, 320)
  assert.equal(frame.k - frame.j, 5)
  assert.equal(frame.readTimeMs, 310)
  assert.equal(frame.measured, samples[155][1] * encoderStepDeg)
  assert.equal(frame.velocity, (samples[155][1] - samples[154][1]) * encoderStepDeg / (sampleMs / 1000))
  assert.notEqual(frame.measured, frame.captured)
})

test('startup uses the stationary 0° prehistory for both delayed measurements', () => {
  for (const delay of [0, 10, 40]) {
    const start = frameAt(delay, 0)
    assert.equal(start.readTimeMs, -delay || 0)
    assert.equal(start.measured, 0)
    assert.equal(start.velocity, 0)
    assert.equal(start.actual, 0)
    assert.ok(Math.abs(start.torque - data.gravityBiasAtZero) < 0.0000051)
  }
  assert.equal(frameAt(40, 38).velocity, 0)
})

test('all commands follow delayed quantized encoder measurements and the current target', () => {
  const { sampleMs, durationMs, traces, gravityBiasAtZero, kp, kd, encoderStepDeg } = data
  for (const [delay, trace] of Object.entries(traces)) {
    assert.equal(trace.samples.length, durationMs / sampleMs + 1)
    for (let t = 0; t <= durationMs; t += sampleMs) {
      const { measured, velocity, target, torque, actual, captured } = frameAt(Number(delay), t)
      const rad = Math.PI / 180
      const command = gravityBiasAtZero * Math.cos(measured * rad) + (kp * (target - measured) - kd * velocity) * rad
      const expected = Math.max(-2, Math.min(2, command))
      assert.ok(Math.abs(expected - torque) < 0.0000051)
      assert.ok(Math.abs(actual - captured) <= encoderStepDeg / 2 + 0.00005)
    }
  }
})

test('delayed loops begin at the same target step but change the plant response', () => {
  const { traces, stepMs, sampleMs, targetDeg } = data
  const step = stepMs / sampleMs
  assert.deepEqual(traces[0].samples.slice(0, step + 1), traces[40].samples.slice(0, step + 1))
  assert.equal(frameAt(10, stepMs - sampleMs).target, 0)
  assert.equal(frameAt(10, stepMs).target, targetDeg)
  assert.equal(frameAt(10, stepMs).torque, 2)
  assert.notEqual(frameAt(0, 320).torque, frameAt(10, 320).torque)
  assert.notEqual(frameAt(0, 380).actual, frameAt(10, 380).actual)
  for (const { samples, overshootDeg, reverseAfterStepMs } of Object.values(traces)) {
    const motion = samples.slice(step)
    assert.ok(Math.abs(Math.max(...motion.map(([angle]) => angle)) - targetDeg - overshootDeg) < 0.00011)
    assert.equal(motion.findIndex(([, , torque]) => torque < 0) * sampleMs, reverseAfterStepMs)
  }
  assert.ok(traces[40].overshootDeg > traces[10].overshootDeg)
  assert.ok(traces[10].overshootDeg > traces[0].overshootDeg)
})
