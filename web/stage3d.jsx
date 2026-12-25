import React, {useLayoutEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createOverlay, frameView, V} from './overlay3d.js';

function buildStage(host, options) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x141413);
  const camera = new THREE.PerspectiveCamera(32, 1, .02, 40);
  camera.up.set(0, 0, 1);
  const renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.domElement.dataset.renderer = 'three';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.append(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = .25;
  controls.maxDistance = 9;
  const key = new THREE.DirectionalLight(0xffeee0, 2.3);
  key.position.set(1.7, -2.2, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, near: .1, far: 8});
  key.shadow.normalBias = .012;
  const fill = new THREE.DirectionalLight(0xc9d6e6, 1.2);
  fill.position.set(-1.3, 1.5, 1.2);
  scene.add(new THREE.HemisphereLight(0xeef2f7, 0x6a6966, 2.5), key, fill);
  const floorParts = [];
  if (options.floor !== false) {
    const grid = new THREE.GridHelper(4, 40, 0x45617d, 0x43423f);
    grid.rotateX(Math.PI / 2);
    grid.position.z = (options.floor ?? 0) - .002;
    Object.assign(grid.material, {transparent: true, opacity: .5});
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({opacity: .4}));
    ground.position.z = grid.position.z - .001;
    ground.receiveShadow = true;
    scene.add(grid, ground);
    floorParts.push(grid, ground);
  }
  const overlay = createOverlay(scene, host);
  let view = options.view, frame = 0, touched = false;
  function draw() {
    frame ||= requestAnimationFrame(() => { frame = 0; renderer.render(scene, camera); overlay.place(camera); });
  }
  function home() { touched = false; frameView(camera, controls, view); draw(); }
  const observer = new ResizeObserver(() => {
    const {clientWidth: width, clientHeight: height} = host;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (!touched) frameView(camera, controls, view);
    draw();
  });
  observer.observe(host);
  controls.addEventListener('change', draw);
  controls.addEventListener('start', () => { touched = true; });
  return {
    home,
    update(props) {
      const moved = JSON.stringify(props.view) !== JSON.stringify(view);
      view = props.view;
      overlay.update(props.items, props.labels);
      if (moved && !touched) home(); else draw();
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      key.shadow.dispose();
      overlay.dispose();
      for (const part of floorParts) { part.geometry.dispose(); part.material.dispose(); }
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

// The same primitives drawn as an SVG projection when WebGL is unavailable.
function FlatStage({items, labels = [], view}) {
  const camera = new THREE.PerspectiveCamera(32, 16 / 10, .02, 40);
  camera.up.set(0, 0, 1);
  frameView(camera, {target: new THREE.Vector3(), update() { camera.lookAt(this.target); }}, view);
  camera.updateMatrixWorld();
  const at = p => { const q = V(p).project(camera); return [(q.x + 1) * 400, (1 - q.y) * 250]; };
  const width = item => Math.max(1.5, item.r * 500 / Math.tan(16 * Math.PI / 180) / camera.position.distanceTo(item.at ?? item.from));
  const depth = item => camera.position.distanceTo(item.at ?? item.corners?.[0] ?? item.from) - (item.top ? 100 : 0);
  return <svg viewBox="0 0 800 500" width="100%" height="100%" fontSize="15" fontFamily="var(--body-font)">
    {[...items].sort((a, b) => depth(b) - depth(a)).map((item, i) => {
      const paint = {opacity: item.opacity ?? 1, key: i};
      if (item.shape === 'ball') { const [x, y] = at(item.at); return <circle {...paint} cx={x} cy={y} r={width(item) / 2} fill={item.color}/>; }
      if (item.shape === 'face') return <polygon {...paint} points={item.corners.map(at).join(' ')} fill={item.color}/>;
      if (item.shape === 'box') {
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, y]) => [-1, 1].map(z => new THREE.Vector3(x * item.size[0] / 2, y * item.size[1] / 2, z * item.size[2] / 2)
          .applyQuaternion(item.quat ?? new THREE.Quaternion()).add(item.at)));
        return <g {...paint}>{[[0, 2, 3, 1], [2, 4, 5, 3], [1, 3, 5, 7]].map(f => <polygon key={f} points={f.map(n => at(corners[n])).join(' ')} fill={item.color} stroke="#141413"/>)}</g>;
      }
      const [a, b] = [at(item.from), at(item.to)];
      return <line {...paint} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={item.color} strokeWidth={width(item)} strokeLinecap="round"/>;
    })}
    {labels.filter(Boolean).map(label => { const [x, y] = at(label.at); return <text key={label.text} x={x + 10} y={y - 6} fill={label.color ?? '#f5f4f1'}>{label.text}</text>; })}
  </svg>;
}

export function Stage3D({label, floor, caption, ...props}) {
  const host = useRef(null), stage = useRef(null);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    try { stage.current = buildStage(host.current, {floor, view: props.view}); }
    catch { setFailed(true); return; }
    return () => { stage.current.dispose(); stage.current = null; };
  }, [floor]);
  useLayoutEffect(() => { stage.current?.update(props); }, [props]);
  if (failed) return <div className="stage3d" role="img" aria-label={label}><FlatStage {...props}/></div>;
  return <div className="stage3d">
    <div ref={host} className="stage-canvas" role="img" aria-label={label}/>
    {caption && <p className="stage-caption">{caption}</p>}
    <button type="button" className="stage-home" title="드래그로 회전 · 휠로 확대" onClick={() => stage.current?.home()}>시점 초기화</button>
  </div>;
}

export function Split({children, ratio = '1.15fr 1fr'}) {
  return <div className="split-visual" style={{'--split': ratio.split(' ').map(part => `minmax(0,${part})`).join(' ')}}>{children}</div>;
}
export function Readout({title, rows, children}) {
  return <div className="readout">{title && <h3>{title}</h3>}
    <dl>{rows.map(({label, value, color, dash}) => <div key={label} style={{'--row': color}}>
      <dt>{color && <i className={dash ? 'dash' : undefined}/>}{label}</dt><dd>{value}</dd></div>)}</dl>{children}</div>;
}
