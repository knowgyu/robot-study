import data from './data/delay.json' with { type: 'json' }

export { data }

export function frameAt(delayMs, timeMs) {
  const { sampleMs, encoderStepDeg, traces, durationMs, stepMs, targetDeg } = data
  const samples = traces[delayMs].samples
  const k = Math.max(0, Math.min(durationMs / sampleMs, Math.round(timeMs / sampleMs)))
  const j = k - delayMs / sampleMs
  const countAt = (index) => index < 0 ? 0 : samples[index][1]
  const [actual, captured, torque] = samples[k]
  return {
    k, j, timeMs: k * sampleMs, readTimeMs: j * sampleMs, actual,
    captured: captured * encoderStepDeg, measured: countAt(j) * encoderStepDeg,
    velocity: (countAt(j) - countAt(j - 1)) * encoderStepDeg / (sampleMs / 1000),
    torque, target: k * sampleMs >= stepMs ? targetDeg : 0,
  }
}
