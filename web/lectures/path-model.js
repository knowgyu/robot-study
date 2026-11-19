import {elbowRange, forward, inverse, shoulderHeight, shoulderRange} from '../kinematics.js';

export const mix = (start, end, fraction) =>
  start.map((value, index) => value + fraction * (end[index] - value));

export const pathStart = [-25, 65];
export const pathEnd = [52, 45];

export function armPoints(angles) {
  return forward([0, ...angles]).points.map(([x, , z]) => [x, z - shoulderHeight]);
}

const tip = angles => armPoints(angles)[2];
const tipStart = tip(pathStart);
const tipEnd = tip(pathEnd);

export function trajectoryAt(fraction) {
  const joint = mix(pathStart, pathEnd, fraction);
  const target = mix(tipStart, tipEnd, fraction);
  const cartesian = inverse({r: target[0], z: target[1] + shoulderHeight})
    .solutions.find(solution => solution.valid && solution.angles[2] >= 0)
    ?.angles.slice(1);
  return {joint, cartesian, target, jointTip: tip(joint), cartesianTip: tip(cartesian)};
}

export function quintic(fraction, duration, displacement = 90) {
  const u = fraction;
  return {
    position: displacement * u ** 3 * (10 + u * (-15 + 6 * u)),
    velocity: displacement * 30 * u ** 2 * (1 - u) ** 2 / duration,
    acceleration: displacement * 60 * u * (1 - u) * (1 - 2 * u) / duration ** 2,
  };
}

export const velocityLimit = 60;
export const accelerationLimit = 100;

export function quinticPeaks(duration, displacement = 90) {
  return {
    velocity: 15 / 8 * Math.abs(displacement) / duration,
    acceleration: 10 / Math.sqrt(3) * Math.abs(displacement) / duration ** 2,
  };
}

export const shortestDuration = Math.max(
  quinticPeaks(1).velocity / velocityLimit,
  Math.sqrt(quinticPeaks(1).acceleration / accelerationLimit),
);

export function viaAt(time, profile) {
  const firstSegment = time < 2;
  const offset = firstSegment ? 0 : 35;
  const displacement = firstSegment ? 35 : 55;
  const fraction = (time - (firstSegment ? 0 : 2)) / 2;
  const sample = profile === 'stop' ? quintic(fraction, 2, displacement) : {
    position: fraction * displacement,
    velocity: displacement / 2,
    acceleration: 0,
  };
  return {...sample, position: offset + sample.position};
}

export const obstacle = {center: [0.44, 0], radius: 0.065};
export const linkRadius = 0.03;
export const collisionStart = [-55, 0];
export const collisionGoal = [55, 0];
export const directRoute = [collisionStart, collisionGoal];
export const viaRoute = [collisionStart, [-85, 0], [-85, 115], [85, 115], [85, 0], collisionGoal];

export function pointSegmentDistance(point, start, end) {
  const delta = end.map((value, index) => value - start[index]);
  const lengthSquared = delta[0] ** 2 + delta[1] ** 2;
  const projection = lengthSquared
    ? ((point[0] - start[0]) * delta[0] + (point[1] - start[1]) * delta[1]) / lengthSquared
    : 0;
  const closest = mix(start, end, Math.min(1, Math.max(0, projection)));
  return {distance: Math.hypot(point[0] - closest[0], point[1] - closest[1]), closest};
}

export function clearance(angles) {
  const points = armPoints(angles);
  const links = [0, 1].map(index => {
    const {distance, closest} = pointSegmentDistance(obstacle.center, points[index], points[index + 1]);
    return {link: index + 1, closest, margin: distance - obstacle.radius - linkRadius};
  });
  return {...links.reduce((nearest, link) => link.margin < nearest.margin ? link : nearest), links, points};
}

function jointDistance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function checkRoute(route, maximumStep) {
  let minimum = route.length ? clearance(route[0]).margin : -Infinity;
  let count = route.length ? 1 : 0;
  for (let index = 1; index < route.length; index++) {
    const start = route[index - 1];
    const end = route[index];
    const intervals = Math.max(1, Math.ceil(jointDistance(start, end) / maximumStep));
    for (let sample = 1; sample <= intervals; sample++) {
      minimum = Math.min(minimum, clearance(mix(start, end, sample / intervals)).margin);
      count++;
    }
  }
  return {minimum, count, clear: minimum > 0};
}

export function routePosition(route, fraction) {
  const lengths = route.slice(1).map((point, index) => jointDistance(point, route[index]));
  let remaining = fraction * lengths.reduce((sum, length) => sum + length, 0);
  for (const [index, length] of lengths.entries()) {
    if (remaining <= length && length > 0) return mix(route[index], route[index + 1], remaining / length);
    remaining -= length;
  }
  return route.at(-1);
}

function gridAxis([minimum, maximum], pitch, anchors) {
  const knots = new Set([maximum, ...anchors]);
  for (let coordinate = minimum; coordinate < maximum; coordinate += pitch) knots.add(coordinate);
  return [...knots].sort((a, b) => a - b);
}

export function planGrid(pitch) {
  const shoulders = gridAxis(shoulderRange, pitch, [collisionStart[0], collisionGoal[0]]);
  const elbows = gridAxis(elbowRange, pitch, [0]);
  const width = shoulders.length;
  const count = width * elbows.length;
  const pose = id => [shoulders[id % width], elbows[Math.floor(id / width)]];
  const start = elbows.indexOf(0) * width + shoulders.indexOf(collisionStart[0]);
  const goal = elbows.indexOf(0) * width + shoulders.indexOf(collisionGoal[0]);
  const adjacent = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const costs = Array(count).fill(Infinity);
  const parents = Array(count).fill(-1);
  const open = new Set([start]);
  const visited = new Set();
  const edgeStep = 2;
  costs[start] = 0;
  while (open.size) {
    let current;
    let best = Infinity;
    for (const candidate of open) {
      const score = costs[candidate] + jointDistance(pose(candidate), collisionGoal);
      if (score < best) {
        current = candidate;
        best = score;
      }
    }
    open.delete(current);
    visited.add(current);
    if (current === goal) {
      const route = [];
      for (let id = goal; id !== -1; id = parents[id]) route.push(pose(id));
      return {route: route.reverse(), visited: [...visited].map(pose), count, edgeStep};
    }

    const column = current % width;
    const row = Math.floor(current / width);
    for (const [dx, dy] of adjacent) {
      const x = column + dx;
      const y = row + dy;
      if (x < 0 || x >= width || y < 0 || y >= elbows.length) continue;
      const neighbor = y * width + x;
      if (visited.has(neighbor)) continue;
      const segment = [pose(current), pose(neighbor)];
      const cost = costs[current] + jointDistance(...segment);
      if (cost >= costs[neighbor] || !checkRoute(segment, edgeStep).clear) continue;
      costs[neighbor] = cost;
      parents[neighbor] = current;
      open.add(neighbor);
    }
  }
  return {route: [], visited: [...visited].map(pose), count, edgeStep};
}
