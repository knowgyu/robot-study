export const ENCODER = Object.freeze({ countsPerRev: 1024, gear: 6, sign: -1, zero: 230 });
export const DURATION = 6;
export const DROPOUT_START = 2;
export const KALMAN_ENCODER = Object.freeze({ rate: 25, sigma: 0.6, countsPerRev: 128 });

export function encodeAngle(angle, { countsPerRev, gear, sign, zero } = ENCODER) {
  return Math.round(zero + sign * gear * countsPerRev * angle / 360);
}

export function decodeCount(count, { countsPerRev, gear, sign, zero } = ENCODER) {
  return count === zero ? 0 : sign * (count - zero) * 360 / (gear * countsPerRev);
}

function sampleTimes(rate) {
  return Array.from({ length: DURATION * rate + 1 }, (_, index) => index / rate);
}

export function backlashTrace(width, rate = 50) {
  let output = -24;
  return sampleTimes(rate).map((time) => {
    const motor = -24 * Math.cos(Math.PI * time / 2);
    output = Math.max(motor - width / 2, Math.min(motor + width / 2, output));
    return { time, motor, output, measured: decodeCount(encodeAngle(motor)) };
  });
}

// Fixed-seed pseudorandom sequence. Box–Muller produces standard-normal samples.
function normalSamples(seed) {
  let state = seed;
  const uniform = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

export function sampleEncoder({ rate, sigma, countsPerRev, outage = 0 }) {
  const noise = normalSamples(2026);
  const config = { ...ENCODER, countsPerRev };
  const omega = Math.PI;
  return sampleTimes(rate).map((time) => {
    const angle = 18 * Math.sin(omega * time);
    const velocity = 18 * omega * Math.cos(omega * time);
    const measured = decodeCount(encodeAngle(angle + sigma * noise(), config), config);
    const missing = time >= DROPOUT_START && time < DROPOUT_START + outage;
    return { time, angle, velocity, measured: missing ? null : measured };
  });
}

export function filterVelocity(samples, rate, cutoff) {
  const alpha = 1 - Math.exp(-2 * Math.PI * cutoff / rate);
  let filtered = null;
  return samples.map((sample, index) => {
    const previous = samples[index - 1];
    if (!previous || previous.measured === null || sample.measured === null) {
      filtered = null;
      return { ...sample, difference: null, filtered };
    }
    const difference = (sample.measured - previous.measured) * rate;
    filtered = filtered === null ? difference : filtered + alpha * (difference - filtered);
    return { ...sample, difference, filtered };
  });
}

export function angleUpdate(priorAngle, priorVariance, measured, r) {
  const innovation = measured - priorAngle;
  const gain = priorVariance / (priorVariance + r);
  const correction = gain * innovation;
  return {
    innovation, gain, correction,
    angle: priorAngle + correction,
    variance: priorVariance * (r / (priorVariance + r)),
  };
}

export function gaussianDensity(angle, mean, variance) {
  return Math.exp(-((angle - mean) ** 2) / (2 * variance)) / Math.sqrt(2 * Math.PI * variance);
}

// P is symmetric. Store its angle, cross and velocity terms explicitly.
export function kalmanTrace(samples, rate, q, r) {
  const dt = 1 / rate;
  let angle = 0;
  let velocity = 0;
  let p00 = 25;
  let p01 = 0;
  let p11 = 400;
  return samples.map((sample, index) => {
    if (index > 0) {
      angle += dt * velocity;
      p00 += 2 * dt * p01 + dt ** 2 * p11 + q * dt ** 3 / 3;
      p01 += dt * p11 + q * dt ** 2 / 2;
      p11 += q * dt;
    }
    const priorAngle = angle;
    const priorVariance = p00;
    let gain = null;
    if (sample.measured !== null) {
      const innovationVariance = p00 + r;
      const update = angleUpdate(angle, p00, sample.measured, r);
      gain = update.gain;
      angle = update.angle;
      velocity += p01 / innovationVariance * update.innovation;
      p11 -= p01 ** 2 / innovationVariance;
      p01 *= r / innovationVariance;
      p00 = update.variance;
    }
    return {
      ...sample, estimated: angle, estimatedVelocity: velocity,
      priorAngle, priorVariance, p00, p01, p11, gain,
    };
  });
}

export function captureKalmanSample() {
  const samples = sampleEncoder(KALMAN_ENCODER);
  return kalmanTrace(samples, KALMAN_ENCODER.rate, 2500, 1)[2 * KALMAN_ENCODER.rate];
}

export function rmse(samples, measured, actual, fromTime = 0) {
  const errors = samples.filter((sample) => sample.time >= fromTime && sample[measured] !== null);
  return Math.sqrt(errors.reduce(
    (sum, sample) => sum + (sample[measured] - sample[actual]) ** 2, 0,
  ) / errors.length);
}
