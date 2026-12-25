// Small learned policies that can be recomputed in the browser. Lengths are in mm.
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function gaussian(uniform) {
  return Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
}
const smooth = u => { const s = Math.max(0, Math.min(1, u)); return s * s * (3 - 2 * s); };

// 1. Behaviour cloning along a path. State (x, y), action = lateral move per step.
export const stride = 8;
export const steps = 50;
export const expertGain = .25;
export const guide = x => 60 * smooth(x / (stride * steps));
export const expertAction = (x, y) => guide(x + stride) - guide(x) + expertGain * (guide(x) - y);

function buildDemos() {
  const uniform = random(11);
  const normal = [];
  for (let n = 0; n < 16; n++) {
    let y = guide(0) + 3 * gaussian(uniform);
    const path = [];
    for (let k = 0; k <= steps; k++) {
      const x = k * stride;
      const action = expertAction(x, y);
      path.push([x, y, action]);
      y += action + 1.1 * gaussian(uniform);
    }
    normal.push(path);
  }
  const recovery = [];
  for (let x0 = 0; x0 <= stride * (steps - 5); x0 += 40) {
    for (const offset of [-48, -34, -20, 20, 34, 48]) {
      let y = guide(x0) + offset;
      const path = [];
      for (let k = 0; k <= 5; k++) {
        const x = x0 + k * stride;
        const action = expertAction(x, y);
        path.push([x, y, action]);
        y += action;
      }
      recovery.push(path);
    }
  }
  return {normal, recovery};
}
export const demos = buildDemos();
const table = {normal: demos.normal.flat(), recovery: [...demos.normal, ...demos.recovery].flat()};

// Kernel regression: outside the data the closest demonstration decides the action.
export function clonedAction(data, x, y) {
  const samples = table[data];
  let nearest = Infinity;
  const squared = samples.map(([sx, sy]) => {
    const d = ((sx - x) / 6) ** 2 + ((sy - y) / 2.5) ** 2;
    nearest = Math.min(nearest, d);
    return d;
  });
  let sum = 0, weight = 0;
  samples.forEach(([, , action], i) => {
    const w = Math.exp(-.5 * (squared[i] - nearest));
    sum += w * action; weight += w;
  });
  return sum / weight;
}
const distanceToDemo = (data, x, y) => Math.min(...table[data].map(([sx, sy]) => Math.hypot(sx - x, sy - y)));

export function cloneRollout(data, push) {
  const path = [];
  let y = guide(0);
  for (let k = 0; k <= steps; k++) {
    const x = k * stride;
    path.push({k, x, y, deviation: y - guide(x), nearest: distanceToDemo(data, x, y), action: clonedAction(data, x, y),
      expert: expertAction(x, y)});
    y += path[k].action + push;
  }
  return path;
}

// 2. Two ways around an obstacle. The action is the lateral waypoint beside it.
export const bypass = 70;
export const spread = 8;
export const obstacle = {x: 200, radius: 45};
export const bump = x => smooth((x - 10) / 170) * smooth((390 - x) / 170);
export const detour = (waypoint, x) => waypoint * bump(x);
export const clearanceOf = waypoint => {
  let best = Infinity;
  for (let x = 0; x <= 400; x += 2) best = Math.min(best, Math.hypot(x - obstacle.x, detour(waypoint, x)));
  return best - obstacle.radius;
};
export function regression(leftShare) {
  const mean = bypass * (2 * leftShare - 1);
  const variance = 4 * leftShare * (1 - leftShare) * bypass ** 2 + spread ** 2;
  // Always answering "left" is the comparison a person would make.
  const leftError = spread ** 2 + (1 - leftShare) * (2 * bypass) ** 2;
  return {mean, meanError: variance, leftError, clearance: clearanceOf(mean)};
}
export const demoWaypoints = (() => {
  const uniform = random(5);
  return Array.from({length: 20}, () => spread * gaussian(uniform));
})();

// 3. Exact flow-matching velocity for the two-mode action distribution. tau = 0 is noise.
const mode = 1, sigma = spread / bypass;
export function velocity(a, tau, leftShare = .5) {
  const s2 = (tau * sigma) ** 2 + (1 - tau) ** 2;
  const parts = [[mode, leftShare], [-mode, 1 - leftShare]].map(([mu, share]) => {
    const r = a - tau * mu;
    return {log: share > 0 ? Math.log(share) - r * r / (2 * s2) : -Infinity,
      value: mu + (tau * sigma ** 2 - (1 - tau)) * r / s2};
  });
  const top = Math.max(...parts.map(p => p.log));
  const weights = parts.map(p => Math.exp(p.log - top));
  return parts.reduce((sum, p, i) => sum + weights[i] * p.value, 0) / (weights[0] + weights[1]);
}
export function integrate(noise, count, leftShare = .5) {
  const path = [[0, noise]];
  let a = noise;
  for (let i = 0; i < count; i++) {
    a += velocity(a, i / count, leftShare) / count;
    path.push([(i + 1) / count, a]);
  }
  return path;
}

// 4. Replanning interval. A policy picks a side at every inference and runs k actions open loop.
export const chunkLengths = [1, 2, 4, 8, 16, 32, 50];
const ambiguity = 24;      // lateral blur in what the policy can tell from one camera frame
const disturbance = 2.4;
export function chunkRollout(length, seed) {
  const uniform = random(seed * 7919 + 17);
  const path = [];
  let y = 0, side = 0, planned = 0, switches = 0;
  for (let k = 0; k <= steps; k++) {
    const x = k * stride;
    if (k % length === 0) {
      const gap = 2 * y * bypass * bump(x) / ambiguity ** 2;
      const left = 1 / (1 + Math.exp(-gap));
      const next = uniform() < left ? 1 : -1;
      if (side && next !== side) switches++;
      side = next;
      planned = y;
    }
    path.push({k, x, y, side, replanned: k % length === 0});
    const track = detour(side * bypass, x);
    const move = detour(side * bypass, x + stride) - track + .3 * (track - planned);
    planned += move;
    y += move + disturbance * gaussian(uniform);
  }
  const clearance = Math.min(...path.map(p => Math.hypot(p.x - obstacle.x, p.y))) - obstacle.radius;
  const endError = Math.abs(path[steps].y);
  return {path, switches, clearance, endError, success: clearance > 0 && endError <= 12};
}
export const trialCount = 400;
export const chunkStudy = Object.fromEntries(chunkLengths.map(length => {
  const runs = Array.from({length: trialCount}, (_, seed) => chunkRollout(length, seed));
  const share = test => 100 * runs.filter(test).length / trialCount;
  return [length, {success: share(r => r.success), collision: share(r => r.clearance <= 0),
    miss: share(r => r.clearance > 0 && r.endError > 12), switches: runs.reduce((n, r) => n + r.switches, 0) / trialCount}];
}));
