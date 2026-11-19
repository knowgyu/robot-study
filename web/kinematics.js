// Link lengths and shoulder height in 04_three_joint_ik.py.
export const upper = 0.32;
export const lower = 0.27;
export const shoulderHeight = 0.45;
export const radians = Math.PI / 180;
export const shoulderRange = [-120, 120];
export const elbowRange = [-150, 150];
export const targetRange = {r: [-0.72, 0.72], z: [-0.2, 1.1]};

export function forward([yaw, shoulder, elbow]) {
  const a = yaw * radians;
  const b = shoulder * radians;
  const c = elbow * radians;
  const r1 = upper * Math.cos(b);
  const r = r1 + lower * Math.cos(b + c);
  const z1 = shoulderHeight + upper * Math.sin(b);
  const z = z1 + lower * Math.sin(b + c);
  return {
    r, z,
    points: [
      [0, 0, shoulderHeight],
      [r1 * Math.cos(a), r1 * Math.sin(a), z1],
      [r * Math.cos(a), r * Math.sin(a), z],
    ],
  };
}

export function inverse({r, z}) {
  const rise = z - shoulderHeight;
  const distance = Math.hypot(r, rise);
  if (distance > upper + lower + 1e-10) return {distance, status: 'far', solutions: []};
  if (distance < Math.abs(upper - lower) - 1e-10) return {distance, status: 'near', solutions: []};

  const cosine = (distance ** 2 - upper ** 2 - lower ** 2) / (2 * upper * lower);
  // Roundoff at full extension or folding must not create a second branch.
  const bend = cosine >= 1 - 1e-14 ? 0
    : cosine <= -1 + 1e-14 ? Math.PI : Math.acos(cosine);
  const branches = bend === 0 || bend === Math.PI ? [bend] : [bend, -bend];
  const solutions = branches.map(c => {
    const b = Math.atan2(rise, r) - Math.atan2(lower * Math.sin(c), upper + lower * Math.cos(c));
    const shoulder = ((b / radians + 540) % 360) - 180;
    const elbow = c / radians;
    const valid = shoulder >= shoulderRange[0] - 1e-8 && shoulder <= shoulderRange[1] + 1e-8 &&
      elbow >= elbowRange[0] - 1e-8 && elbow <= elbowRange[1] + 1e-8;
    return {angles: [0, shoulder, elbow], valid};
  });
  return {distance, status: solutions.some(s => s.valid) ? 'reachable' : 'limited', solutions};
}

export function format(value, digits = 3) {
  return (Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value).toFixed(digits);
}
