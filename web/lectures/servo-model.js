import recordings from './data/servo.json' with { type: 'json' }

export { recordings }

export const duration = 4

export function scrub(time, experiment, first, second) {
  const index = Math.max(0, Math.min(
    first.samples.length - 1, Math.round(time / recordings.samplePeriod),
  ))
  const sampleTime = Number((index * recordings.samplePeriod).toFixed(2))
  const targets = recordings.targets[experiment]
  const [, target] = targets.findLast(([changeTime]) => changeTime <= sampleTime)
  return { time: sampleTime, targets, target, current: [first.samples[index], second.samples[index]] }
}
