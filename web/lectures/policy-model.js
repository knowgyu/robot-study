import {gaussian, random} from './imitation-model.js';

export const tickMs = 20;       // 50 Hz commands
export const horizon = 50;      // actions in one chunk
export const taskTicks = 150;
const amplitude = 2.6, length = 11;
export const plan = p => 24 + 20 * Math.sin(2 * Math.PI * p / taskTicks - .6);
const kernel = (i, j) => amplitude ** 2 * Math.exp(-((i - j) ** 2) / (2 * length ** 2));

function solve(matrix, rhs) {
  const a = matrix.map((row, i) => [...row, rhs[i]]);
  const n = a.length;
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[pivot][c])) pivot = r;
    [a[c], a[pivot]] = [a[pivot], a[c]];
    for (let r = c + 1; r < n; r++) {
      const f = a[r][c] / a[c][c];
      for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k];
    }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) x[r] = (a[r][n] - a[r].slice(r + 1, n).reduce((s, v, k) => s + v * x[r + 1 + k], 0)) / a[r][r];
  return x;
}

// One generated chunk: the task plan plus a smooth sample, conditioned on the values it must pass through.
export function sampleChunk(seed, start, fixedValues) {
  const uniform = random(seed * 104729 + 3);
  const waves = Array.from({length: 24}, () => [gaussian(uniform) / length, 2 * Math.PI * uniform()]);
  const prior = i => amplitude * Math.sqrt(2 / waves.length) * waves.reduce((s, [w, b]) => s + Math.cos(w * i + b), 0);
  const residual = fixedValues.map((value, i) => value - plan(start + i) - prior(i));
  const weights = solve(residual.map((_, i) => residual.map((__, j) => kernel(i, j) + (i === j ? 1e-3 : 0))), residual);
  return Array.from({length: horizon}, (_, i) =>
    plan(start + i) + prior(i) + weights.reduce((s, w, j) => s + w * kernel(i, j), 0));
}

export const methods = {wait: '멈추고 기다리기', swap: '도착하면 바로 교체', rtc: '앞 청크에 맞춰 생성'};
export function chunkStream(method, latencyMs, execute = 25) {
  const delay = Math.round(latencyMs / tickMs);
  if (delay + 1 + execute > horizon) throw new RangeError('The next chunk arrives after the current one has run out');
  const samples = [];      // one command per tick
  const chunks = [];
  let done = 0, seed = 1;
  let current = sampleChunk(seed, 0, [plan(0)]);
  let origin = 0;          // task position of current[0]
  chunks.push({at: 0, origin: 0, values: current, observedAt: 0});
  while (done < taskTicks) {
    const stop = Math.min(taskTicks, done + execute);
    for (; done < stop; done++) samples.push({value: current[done - origin], waiting: false, chunk: chunks.length - 1});
    if (done >= taskTicks) break;
    seed++;
    if (method === 'wait') {
      const held = samples.at(-1).value;
      for (let i = 0; i < delay; i++) samples.push({value: held, waiting: true, chunk: chunks.length - 1});
      current = sampleChunk(seed, done - 1, [held]);
      origin = done - 1;
      chunks.push({at: samples.length, origin, values: current, observedAt: samples.length - delay, skipped: 1});
    } else {
      const seenFrom = done - 1 - delay;
      const previous = Array.from({length: delay + 1}, (_, i) => current[seenFrom + i - origin]);
      current = sampleChunk(seed, seenFrom, method === 'rtc' ? previous : previous.slice(0, 1));
      origin = seenFrom;
      chunks.push({at: samples.length, origin, values: current, observedAt: samples.length - 1 - delay, skipped: delay + 1});
    }
  }
  const seams = chunks.slice(1).map(({at}) => {
    const change = samples[at].value - samples[at - 1].value;
    return {at, change};
  });
  return {samples, chunks, seams, delay,
    maxStep: Math.max(...samples.slice(1).map((s, i) => Math.abs(s.value - samples[i].value))),
    maxSeam: Math.max(...seams.map(s => Math.abs(s.change))),
    waitingMs: samples.filter(s => s.waiting).length * tickMs, durationMs: samples.length * tickMs};
}

// Wilson score interval and Newcombe's interval for the difference of two success rates.
const z = 1.959964;
export function wilson(successes, n) {
  const p = successes / n, denominator = 1 + z * z / n;
  const centre = (p + z * z / (2 * n)) / denominator;
  const half = z / denominator * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return {p, low: Math.max(0, centre - half), high: Math.min(1, centre + half)};
}
export function compareRates(a, b, n) {
  const A = wilson(a, n), B = wilson(b, n), difference = A.p - B.p;
  return {A, B, difference,
    low: difference - Math.hypot(A.p - A.low, B.high - B.p),
    high: difference + Math.hypot(A.high - A.p, B.p - B.low)};
}
export function trialsNeeded(pa, pb) {
  for (let n = 5; n <= 5000; n += 5) {
    const a = Math.round(pa * n), b = Math.round(pb * n);
    const {low, high} = compareRates(a, b, n);
    if (low > 0 || high < 0) return n;
  }
  return Infinity;
}
