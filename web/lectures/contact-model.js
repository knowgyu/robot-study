export const g = 9.81;

// Two flat jaws share the load through Coulomb friction on both contact faces.
export function gripState({mass, mu, accel, force}) {
  const load = mass * (g + accel);
  const tangential = load / 2;
  const needed = load / (2 * mu);
  return {load, tangential, needed, margin: force / needed, holds: force >= needed,
    coneDeg: Math.atan(mu) * 180 / Math.PI, forceDeg: Math.atan2(tangential, force) * 180 / Math.PI};
}

// Arm and part act as springs in series when the commanded point lies inside the part.
export function pressForce(armStiffness, partStiffness, depthMm) {
  const combined = armStiffness * partStiffness / (armStiffness + partStiffness);
  return {combined, force: combined * Math.max(0, depthMm)};
}

export const contact = Object.freeze({mass: 2, partStiffness: 20000, partDamping: 60, start: .02, depth: .01});
// One Cartesian axis: M a + D v + K (x − x_d) = −F. The part starts at x = 0.
export function impedanceContact({stiffness, zeta, speed}) {
  const {mass, partStiffness, partDamping, start, depth} = contact;
  const damping = 2 * zeta * Math.sqrt(stiffness * mass), dt = .00005, end = start / speed + 1.4;
  let x = -start, v = speed, peak = 0, samples = [];
  const steps = Math.round(end / dt), every = Math.round(.002 / dt);
  for (let i = 0; i <= steps; i++) {
    const t = i * dt, goal = Math.min(depth, -start + speed * t), goalSpeed = goal < depth ? speed : 0;
    const force = x > 0 ? Math.max(0, partStiffness * x + partDamping * v) : 0;
    peak = Math.max(peak, force);
    if (i % every === 0) samples.push({t, x, goal, force});
    v += dt * (stiffness * (goal - x) + damping * (goalSpeed - v) - force) / mass;
    x += dt * v;
  }
  const steady = pressForce(stiffness, partStiffness, depth).force;
  // Counting local force maxima above the settled value tells bouncing from a single press.
  const bounces = samples.filter((s, i) => i > 1 && s.force === 0 && samples[i - 1].force > 0).length;
  return {samples, peak, steady, damping, bounces, end};
}

export const chamferMu = .2;
// Quasi-static contact on a 45° chamfer: pushing with Fz can produce at most this lateral force.
export function chamferLimit(push, mu = chamferMu) { return push * (1 - mu) / (1 + mu); }
export function pegState({stiffness, offset, push}) {
  const lateral = stiffness * offset, limit = chamferLimit(push);
  // The chamfer slides the peg sideways until the spring force reaches that limit.
  const slid = Math.min(offset, limit / stiffness);
  return {lateral, limit, slid, force: stiffness * slid, enters: lateral <= limit, largestStiffness: offset ? limit / offset : Infinity};
}
