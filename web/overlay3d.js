import * as THREE from 'three';

// Figures describe a 3D scene as a flat list of rods, cones, balls, boxes and faces.
// The painter reuses one pool of meshes, so dragging a slider never allocates geometry.
const Y = new THREE.Vector3(0, 1, 0);
export const V = p => p.isVector3 ? p.clone() : new THREE.Vector3(...p);
export const quat = ([w, x, y, z]) => new THREE.Quaternion(x, y, z, w).normalize();
export const ink = {blue: '#7fb8ff', green: '#5fdcb0', orange: '#ff9f6b', lilac: '#c9a5ff', white: '#f5f4f1', muted: '#b6b5b2',
  shell: '#dddcd8', dark: '#4a4946', cargo: '#e9b765', plate: '#5b5a56', x: '#ff8983', y: '#84e6b6', z: '#8eb9ff'};

export const rod = (from, to, r, color, more) => ({shape: 'rod', from: V(from), to: V(to), r, color, ...more});
export const ball = (at, r, color, more) => ({shape: 'ball', at: V(at), r, color, ...more});
export const box = (at, size, color, more) => ({shape: 'box', at: V(at), size, color, ...more});
export const face = (corners, color, more) => ({shape: 'face', corners: corners.map(V), color, flat: true, ...more});
export const cone = (tip, base, r, color, more) => ({shape: 'cone', from: V(base), to: V(tip), r, color, ...more});

export function arrow(from, to, color, {r = .006, ...more} = {}) {
  const a = V(from), b = V(to), length = a.distanceTo(b);
  if (length < .004) return [];
  const neck = b.clone().lerp(a, Math.min(.55, r * 5.5 / length));
  const style = {flat: true, top: true, ...more};
  return [rod(a, neck, r, color, style), cone(b, neck, r * 2.5, color, style)];
}
export function path(points, color, {r = .004, ...more} = {}) {
  const p = points.map(V);
  return p.slice(1).filter((b, i) => b.distanceTo(p[i]) > 1e-6).map((b, i) => rod(p[i], b, r, color, {flat: true, ...more}));
}
export function dashed(points, color, {r = .0035, dash = .02, gap = .015, ...more} = {}) {
  const p = points.map(V), out = [];
  let phase = 0;
  for (let i = 1; i < p.length; i++) {
    const length = p[i].distanceTo(p[i - 1]);
    for (let s = -phase; s < length; s += dash + gap) {
      const from = Math.max(0, s), to = Math.min(length, s + dash);
      if (to - from > 1e-4) out.push(rod(p[i - 1].clone().lerp(p[i], from / length), p[i - 1].clone().lerp(p[i], to / length), r, color, {flat: true, ...more}));
    }
    phase = (length + phase) % (dash + gap);
  }
  return out;
}
export function arcPoints(center, axis, start, angle, count = 40) {
  const c = V(center), n = V(axis).normalize(), s = V(start);
  return Array.from({length: count + 1}, (_, i) => s.clone().applyAxisAngle(n, angle * i / count).add(c));
}
export function arc(center, axis, start, angle, color, {r = .005, head = true, ...more} = {}) {
  const radius = V(start).length(), swept = Math.abs(angle) * radius;
  if (swept < .004) return [];
  const points = arcPoints(center, axis, start, angle);
  const style = {flat: true, top: true, ...more};
  if (!head) return path(points, color, {r, ...style});
  const cut = Math.max(1, Math.round(40 * (1 - Math.min(.5, r * 6 / swept))));
  return [...path(points.slice(0, cut + 1), color, {r, ...style}), cone(points[40], points[cut], r * 2.6, color, style)];
}
export function triad(origin, rotation, size, {r = .0045, color, ...more} = {}) {
  return [[1, 0, 0], [0, 1, 0], [0, 0, 1]].flatMap((axis, i) =>
    arrow(origin, V(axis).applyQuaternion(rotation).multiplyScalar(size).add(V(origin)), color ?? [ink.x, ink.y, ink.z][i], {r, ...more}));
}
// Tool frame: +Z is the approach direction and the jaws open along Y.
export function gripper(tcp, rotation, {opening = .06, scale = 1, color = ink.shell, dark = ink.dark, opacity = 1} = {}) {
  const at = (x, y, z) => new THREE.Vector3(x, y, z).multiplyScalar(scale).applyQuaternion(rotation).add(V(tcp));
  const part = (x, y, z, size, paint) => box(at(x, y, z), size.map(v => v * scale), paint, {quat: rotation, opacity});
  return [rod(at(0, 0, -.175), at(0, 0, -.115), .026 * scale, dark, {opacity}),
    part(0, 0, -.095, [.05, .13, .042], color),
    ...[-1, 1].flatMap(side => [part(0, side * (opening / 2 + .009), -.04, [.026, .018, .08], dark),
      part(0, side * (opening / 2 + .004), -.008, [.03, .009, .03], color)])];
}
export function arm(points, {radii = [.034, .032, .027, .02], axes = [], opacity = 1, color = ink.shell, joint = ink.dark, caps = [ink.blue, ink.blue, ink.blue, ink.orange, ink.orange, ink.orange]} = {}) {
  const p = points.map(V), out = [];
  for (let i = 1; i < p.length; i++) {
    const r = radii[Math.min(i - 1, radii.length - 1)];
    if (p[i].distanceTo(p[i - 1]) > 1e-4) out.push(rod(p[i - 1], p[i], r, color, {opacity}));
    out.push(ball(p[i - 1], r * 1.02, i === 1 ? joint : color, {opacity}));
    const axis = axes[i - 1];
    if (axis) {
      const n = V(axis).normalize();
      out.push(rod(p[i - 1].clone().addScaledVector(n, -r * 1.45), p[i - 1].clone().addScaledVector(n, r * 1.45), r * 1.2, joint, {opacity}));
      for (const s of [-1, 1]) out.push(rod(p[i - 1].clone().addScaledVector(n, s * r * 1.45), p[i - 1].clone().addScaledVector(n, s * r * 1.62), r * .95, caps[Math.min(i - 1, 5)], {opacity}));
    }
  }
  return out;
}
export const pedestal = (top, r = .07) => [rod([0, 0, 0], [0, 0, .03], r * 1.35, ink.dark), rod([0, 0, .03], [0, 0, top], r * .72, ink.shell)];

const geometries = {
  rod: () => new THREE.CylinderGeometry(1, 1, 1, 24), cone: () => new THREE.ConeGeometry(1, 1, 24),
  ball: () => new THREE.SphereGeometry(1, 24, 16), box: () => new THREE.BoxGeometry(1, 1, 1),
};

export function createOverlay(scene, host) {
  const pools = new Map(), shared = {}, resources = new Set();
  const layer = document.createElement('div');
  layer.className = 'scene-labels';
  host.append(layer);
  let labels = [];

  function take(shape, flat, used) {
    const key = shape + (flat ? '-flat' : '');
    const pool = pools.get(key) ?? pools.set(key, []).get(key);
    const index = used.get(key) ?? 0;
    used.set(key, index + 1);
    if (pool[index]) return pool[index];
    const geometry = shape === 'face' ? new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3))
      : (shared[shape] ??= geometries[shape]());
    const material = flat ? new THREE.MeshBasicMaterial({side: shape === 'face' ? THREE.DoubleSide : THREE.FrontSide})
      : new THREE.MeshStandardMaterial({roughness: .4, metalness: .2});
    resources.add(geometry); resources.add(material);
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    pool.push(mesh);
    return mesh;
  }

  return {
    update(items = [], nextLabels = []) {
      const used = new Map();
      for (const item of items) {
        const mesh = take(item.shape, Boolean(item.flat), used);
        const {material} = mesh, opacity = item.opacity ?? 1;
        mesh.visible = true;
        material.color.set(item.color);
        material.opacity = opacity;
        material.transparent = opacity < 1 || Boolean(item.top);
        material.depthTest = !item.top;
        material.depthWrite = opacity === 1 && !item.top;
        mesh.renderOrder = item.top ? 6 : opacity < 1 ? 3 : 0;
        mesh.castShadow = opacity === 1 && !item.flat;
        mesh.receiveShadow = !item.flat;
        if (item.shape === 'ball') { mesh.position.copy(item.at); mesh.scale.setScalar(item.r); }
        else if (item.shape === 'box') {
          mesh.position.copy(item.at); mesh.scale.set(...item.size);
          mesh.quaternion.copy(item.quat ?? new THREE.Quaternion());
        } else if (item.shape === 'face') {
          const position = mesh.geometry.getAttribute('position'), c = item.corners;
          [c[0], c[1], c[2], c[0], c[2], c[3] ?? c[2]].forEach((p, i) => position.setXYZ(i, p.x, p.y, p.z));
          position.needsUpdate = true;
          mesh.geometry.computeBoundingSphere();
        } else {
          const delta = item.to.clone().sub(item.from), length = delta.length();
          mesh.visible = length > 1e-6;
          mesh.position.copy(item.from).lerp(item.to, .5);
          mesh.quaternion.setFromUnitVectors(Y, delta.normalize());
          mesh.scale.set(item.r, length, item.r);
        }
      }
      for (const [key, pool] of pools) for (let i = used.get(key) ?? 0; i < pool.length; i++) pool[i].visible = false;
      labels = nextLabels.filter(Boolean);
      while (layer.childElementCount < labels.length) layer.append(document.createElement('span'));
      [...layer.children].forEach((node, i) => {
        const label = labels[i];
        node.hidden = !label;
        if (label) { node.textContent = label.text; node.style.color = label.color ?? ink.white; }
      });
    },
    place(camera) {
      const {clientWidth: width, clientHeight: height} = host;
      labels.forEach((label, i) => {
        const p = V(label.at).project(camera), node = layer.children[i];
        node.style.transform = `translate(${((p.x + 1) / 2 * width).toFixed(1)}px,${((1 - p.y) / 2 * height).toFixed(1)}px) translate(${label.dx ?? .6}rem,${label.dy ?? -.75}rem)`
          + (label.anchor === 'end' ? ' translateX(-100%)' : label.anchor === 'middle' ? ' translateX(-50%)' : '');
      });
    },
    dispose() {
      for (const resource of resources) resource.dispose();
      layer.remove();
    },
  };
}
// Fit a box of the given width and height around the target, whatever shape the panel has.
export function frameView(camera, controls, {target, from, width, height}) {
  const slope = Math.tan(camera.fov * Math.PI / 360);
  const distance = Math.max(height / 2 / slope, width / 2 / slope / camera.aspect);
  controls.target.copy(V(target));
  camera.position.copy(controls.target).addScaledVector(V(from).normalize(), distance);
  controls.update();
}
