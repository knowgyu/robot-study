import React from 'react';
import { Quaternion } from 'three';
import { LineChart } from '../lecture-ui.jsx';
import { board, cameraOnHand, compose, handEyeSpread, handEyeTrial } from './handeye-model.js';
import { arrow, ball, box, dashed, face, gripper, ink, path, rod, triad } from '../overlay3d.js';
import { Split, Stage3D } from '../stage3d.jsx';
import task from './data/six-task.json';
import { rad, vec } from './pose-model.js';
import { calibrationData, cameraK, cameraPoint, clearanceBound, transformPoint, trueRotation, trueTranslation } from './camera-model.js';

const blue = '#7fb8ff';
const green = '#5fdcb0';
const rust = '#ff9f6b';
const pale = '#efeeeb';
const muted = '#b6b5b2';
const grid = '#545350';
const nominal = 1000 * task.scenarios.pickPlace.metrics.minCargoClearanceM;
const required = 30;

const mm = (metres, digits = 2) => (metres * 1000).toFixed(digits);
const formatPoint = point => point.toArray().map(v => v.toFixed(3).replace(/^-0\.000$/, '0.000')).join(', ');
const unitProgress = value => Math.max(0, Math.min(1, value));

function Frame({ label, children }) {
  return <svg viewBox="0 0 780 360" width="100%" height="100%" role="img" aria-label={label}
    style={{ display: 'block', fontFamily: 'inherit', fontVariantNumeric: 'tabular-nums' }}>
    {children}
  </svg>;
}

function Text({ x, y, children, color = muted, size = 16, anchor = 'start' }) {
  return <text x={x} y={y} fill={color} fontSize={size} textAnchor={anchor}>{children}</text>;
}

function Line({ a, b, color, width = 2, dash, arrow = false }) {
  const [x, y] = b;
  const length = Math.hypot(x - a[0], y - a[1]);
  const dx = (x - a[0]) / (length || 1);
  const dy = (y - a[1]) / (length || 1);
  return <g>
    <line x1={a[0]} y1={a[1]} x2={x} y2={y} stroke={color} strokeWidth={width}
      strokeDasharray={dash} strokeLinecap="round" />
    {arrow && length > 8 && <path fill={color} d={`M ${x} ${y} l ${-8 * dx + 4 * dy} ${-8 * dy - 4 * dx}
      l ${-8 * dy} ${8 * dx} Z`} />}
  </g>;
}

function Dot({ at: [cx, cy], color, r = 5 }) {
  return <circle cx={cx} cy={cy} r={r} fill={color} />;
}

function Divider({ x }) {
  return <line x1={x} y1={31} x2={x} y2={328} stroke={grid} strokeOpacity={0.75} />;
}

const base = vec();
const imageCorners = [[0, 0], [640, 0], [640, 480], [0, 480]];
const toBase = point => transformPoint(point);
function cameraBody(depth, tint = '#6d6c68') {
  const center = trueTranslation, at = z => toBase(vec(0, 0, z));
  const corners = imageCorners.map(([u, v]) => toBase(cameraPoint(u, v, depth)));
  return [box(at(-.035), [.13, .06, .05], ink.dark, {quat: trueRotation}), rod(at(-.012), at(.018), .022, ink.shell),
    ...corners.flatMap((corner, i) => [...path([center, corner], tint, {r: .0014}), ...path([corner, corners[(i + 1) % 4]], tint, {r: .0014})])];
}
const cameraScene = {target: [.2, -.27, .52], from: [-1, -1.75, .55], width: 1.2, height: 1.28};

function ProjectionVisual({ values, data }) {
  const first = unitProgress(values.stage), second = unitProgress(values.stage - 1), third = unitProgress(values.stage - 2);
  const turned = data.camera.clone().applyQuaternion(new Quaternion().slerp(trueRotation, second));
  const start = trueTranslation.clone().multiplyScalar(third), tip = turned.clone().add(start);
  const film = .26, onFilm = toBase(cameraPoint(values.u, values.v, film));
  const items = [rod([0, 0, 0], [0, 0, .04], .085, ink.dark), rod([0, 0, .04], [0, 0, .12], .05, ink.shell),
    ...triad(base, new Quaternion(), .22, {r: .005}), ...cameraBody(film), ...triad(trueTranslation, trueRotation, .13, {r: .0035}),
    face(imageCorners.map(([u, v]) => toBase(cameraPoint(u, v, film))), blue, {opacity: .16}), ball(onFilm, .009, blue, {flat: true, top: true}),
    box(data.base, [.06, .06, .06], ink.cargo), ...dashed([trueTranslation, toBase(vec(0, 0, 1.15))], '#7c7b77', {r: .002}),
    ...arrow(trueTranslation, trueTranslation.clone().lerp(data.base, first), green, {r: .005}),
    ...(values.stage > 1 ? [...arrow(start, tip, rust, {r: .0065}), ...dashed([base, trueTranslation], ink.white, {r: .003, top: true})] : []),
    ...(values.stage >= 3 ? arrow(base, data.base, ink.lilac, {r: .0055}) : [])];
  return <Split ratio="1.75fr 1fr">
    <Stage3D items={items} view={cameraScene} label="카메라 광선이 물체에 닿고 그 점을 베이스 좌표로 옮기는 과정"
      labels={[{at: trueTranslation, text: '카메라 {C}', color: green, dy: -2.2}, {at: base, text: '베이스 {B}', color: muted, dy: .6},
        {at: data.base, text: values.stage >= 3 ? 'p_B 도착' : '물체', color: ink.cargo, dy: .4, dx: 1.1},
        values.stage > 1 && {at: base.clone().lerp(trueTranslation, .55), text: 't', color: ink.white},
        values.stage > 1 && values.stage < 3 && {at: tip, text: 'R p_C', color: rust}]}/>
    <svg viewBox="0 0 330 330" width="100%" height="100%" role="img" aria-label="영상에서 고른 픽셀" fontSize="15" fill={muted}>
      <text x="25" y="46" fill={pale} fontSize="17" fontWeight="650">카메라가 본 영상</text>
      <rect x="25" y="76" width="280" height="210" rx="5" fill="#22211f" stroke={grid}/>
      <path d="M165 76V286M25 181H305" stroke={grid} strokeDasharray="4 6"/>
      <rect x={25 + values.u * .4375 - 12} y={76 + values.v * .4375 - 12} width="24" height="24" rx="3" fill={ink.cargo} opacity=".85"/>
      <path d={`M25 ${76 + values.v * .4375}H${25 + values.u * .4375}V76`} fill="none" stroke={blue} strokeWidth="2" strokeDasharray="4 5"/>
      <circle cx={25 + values.u * .4375} cy={76 + values.v * .4375} r="5" fill={blue} stroke="#141413"/>
      <text x="27" y="69">u →</text><text x="6" y="92">v</text><text x="6" y="110">↓</text>
      <text x="25" y="312" fill={blue} fontSize="17">({values.u}, {values.v}) px</text>
      <text x="305" y="312" textAnchor="end">640 × 480</text>
    </svg>
  </Split>;
}

const boardView = {target: [.29, -.33, .33], from: [-.75, -1.75, 1.05], width: .98, height: .8};
function CalibrationVisual({ values, data }) {
  const shown = index => values.stage >= index;
  const [a, b, c, d] = data.base;
  const along = b.clone().sub(a).normalize();
  const foot = a.clone().addScaledVector(along, c.clone().sub(a).dot(along));
  // Millimetre errors are invisible at this scale, so the figure magnifies them and says by how much.
  const largest = data.predicted ? Math.max(...data.predicted.map((p, i) => p.distanceTo(data.base[i]))) : 0;
  const gain = largest ? Math.max(1, Math.min(15, Math.round(.16 / largest))) : 1;
  const estimate = data.predicted?.map((p, i) => p.clone().sub(data.base[i]).multiplyScalar(gain).add(data.base[i]));
  const items = [rod([0, 0, 0], [0, 0, .04], .085, ink.dark), rod([0, 0, .04], [0, 0, .12], .05, ink.shell),
    ...triad(base, new Quaternion(), .18, {r: .0045}), ...cameraBody(.2), ...triad(trueTranslation, trueRotation, .12, {r: .0035}),
    face([a, b, c], blue, {opacity: shown(1) ? .22 : .06}), ...arrow(a, b, blue, {r: .004}),
    ...(shown(1) ? [...dashed([a, c], blue, {r: .0025}), ...dashed([b, c], blue, {r: .0025}), ...arrow(foot, c, green, {r: .004})] : []),
    ...data.base.map((p, i) => ball(p, .013, i === 3 && !shown(3) ? '#7a5a48' : rust, {flat: true})),
    ...data.base.flatMap(p => dashed([trueTranslation, p], '#6d6c68', {r: .0012})),
    ...(estimate && shown(2) ? estimate.flatMap((p, i) => i === 3 && !shown(3) ? [] :
      [ball(p, .017, green, {flat: true, opacity: .5}), ...path([data.base[i], p], green, {r: .003, top: true})]) : [])];
  return <Stage3D items={items} view={boardView} label="카메라와 베이스가 함께 본 표식 네 개와 보정 결과"
    caption={data.predicted ? `주황 · 베이스에서 잰 점　초록 · 보정으로 옮긴 점 (차이 ${gain}배 확대)` : 'A·B·C가 한 직선에 있어 보정할 수 없습니다'}
    labels={[...data.base.map((p, i) => ({at: p, text: ['A', 'B', 'C', 'D · 검증용'][i], color: i === 3 ? ink.lilac : pale})),
      {at: base, text: '베이스 {B}', color: muted, dy: .6}]}/>;
}

function ClearanceVisual({ values, data }) {
  const origin = [58, 180];
  const radius = 192 * values.range;
  const angle = rad(values.rotation * 38);
  const nominalPoint = [origin[0] + radius, origin[1]];
  const rotated = [origin[0] + radius * Math.cos(angle), origin[1] - radius * Math.sin(angle)];
  const cargoX = 453;
  const x = gap => cargoX + 8.6 * gap;
  const faceX = x(nominal);
  const nearX = x(data.lowerMm);
  function dimension(gap, y, color, label) {
    const end = x(gap);
    return <g>
      <Line a={[cargoX, y]} b={[end, y]} color={color} />
      <Line a={[cargoX, y - 5]} b={[cargoX, y + 5]} color={color} />
      <Line a={[end, y - 5]} b={[end, y + 5]} color={color} />
      <Text x={(cargoX + end) / 2} y={y - 9} anchor="middle" color={color} size={15}>{label}</Text>
    </g>;
  }
  return <Frame label="같은 화물 경로에서 카메라 보정 오차가 장애물 표면을 화물 쪽으로 옮길 때의 최소 간격">
    <Divider x={372} />
    <Text x={32} y={47} color={blue} size={20}>회전 보정 오차가 옮기는 점</Text>
    <Line a={origin} b={nominalPoint} color={blue} width={2.5} arrow />
    {values.rotation > 0 && <g>
      <Line a={origin} b={rotated} color={rust} dash="6 4" arrow />
      <Line a={nominalPoint} b={rotated} color={green} width={3} />
      <Dot at={rotated} color={rust} r={4} />
    </g>}
    <Dot at={origin} color={muted} r={4} />
    <Dot at={nominalPoint} color={blue} r={4} />
    <Text x={34} y={221} size={15}>카메라 원점</Text>
    <Text x={origin[0] + radius / 2} y={201} anchor="middle" size={16}>r</Text>
    <Text x={32} y={277} color={green} size={17}>회전으로 생기는 변위 ≤ {data.angularMm.toFixed(2)} mm</Text>
    <Text x={32} y={306} size={14}>회전각을 38배로 그렸습니다.</Text>

    <Text x={396} y={47} color={pale} size={20}>최소 간격을 잰 단면</Text>
    <Text x={395} y={102} color={muted} size={15}>화물 표면</Text>
    <Text x={751} y={102} color={blue} size={15} anchor="end">장애물 표면</Text>
    <path d={`M 396 110 Q ${cargoX} 110 ${cargoX} 148 Q ${cargoX} 186 396 186 Z`}
      fill="#373633" stroke={muted} strokeWidth={1.8} />
    <rect x={faceX} y={111} width={754 - faceX} height={75} fill="#3b3a37" />
    <rect x={nearX} y={111} width={faceX - nearX} height={75} fill={rust} fillOpacity={0.24} />
    <Line a={[faceX, 110]} b={[faceX, 186]} color={blue} width={2.4} />
    {data.allowanceMm > 0 && <Line a={[nearX, 110]} b={[nearX, 186]} color={rust} width={2.4} dash="7 4" />}
    <Line a={[x(required), 112]} b={[x(required), 183]} color={green} dash="2 5" />
    <Dot at={[cargoX, 148]} color={pale} r={4} />
    <Line a={[cargoX, 148]} b={[cargoX, 307]} color={grid} dash="3 5" />
    {dimension(nominal, 209, blue, `명목 ${nominal.toFixed(2)} mm`)}
    {dimension(data.lowerMm, 255, rust, `하한 ${data.lowerMm.toFixed(2)} mm`)}
    {dimension(required, 301, green, '요구 30.00 mm')}
  </Frame>;
}

const mount = {translation: vec(), rotation: new Quaternion()};
const tilts = [5, 10, 15, 20, 25, 30, 35];
const handView = {target: [.36, .02, .23], from: [1.1, -1.7, .7], width: .95, height: .76};
function eyeOnHand(hand, options = {}) {
  const eye = compose(hand, cameraOnHand), at = p => p.clone().applyQuaternion(eye.rotation).add(eye.translation);
  return [...gripper(hand.translation, hand.rotation, { scale: .75, ...options }),
    box(at(vec(0, 0, -.018)), [.075, .028, .03], options.color ?? '#3f6ea3', { quat: eye.rotation, opacity: options.opacity }),
    rod(at(vec(0, 0, -.004)), at(vec(0, 0, .012)), .011, options.color ?? ink.dark, { opacity: options.opacity })];
}
function HandEyeVisual({ values, data }) {
  const { hands, found, index, gain, curve } = data;
  const hand = hands[index], eye = compose(hand, cameraOnHand);
  const guess = compose(hand, { rotation: cameraOnHand.rotation, translation: found.translation.clone().sub(cameraOnHand.translation).multiplyScalar(gain).add(cameraOnHand.translation) });
  const squares = Array.from({ length: 24 }, (_, i) => [i % 6, Math.floor(i / 6)]).filter(([a, b]) => (a + b) % 2 === 0);
  const onBoard = (x, y) => vec(x, y, .003).applyQuaternion(board.rotation).add(board.translation);
  const items = [rod([0, 0, 0], [0, 0, .04], .07, ink.dark), rod([0, 0, .04], [0, 0, .1], .042, ink.shell), ...triad(mount.translation, mount.rotation, .13, { r: .004 }),
    box(board.translation.clone().add(vec(0, 0, -.006)), [.2, .14, .01], '#e8e6e0', { quat: board.rotation }),
    ...squares.map(([a, b]) => face([[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => onBoard(-.09 + (a + x) * .03, -.06 + (b + y) * .03)), '#2a2926')),
    ...hands.flatMap((other, i) => i === index ? [] : [ball(compose(other, cameraOnHand).translation, .008, '#5f7fa6', { flat: true }), ...dashed([compose(other, cameraOnHand).translation, board.translation], '#4a5a6e', { r: .001 })]),
    ...eyeOnHand(hand), ...arrow([0, 0, .1], hand.translation, ink.white, { r: .003 }), ...arrow(eye.translation, board.translation, blue, { r: .0035 }),
    ...arrow(hand.translation, eye.translation, ink.lilac, { r: .005 }), ball(guess.translation, .013, green, { flat: true, top: true, opacity: .75 })];
  return <Split ratio="1.45fr 1fr">
    <Stage3D items={items} view={handView} caption={`초록 점 · 보정으로 찾은 카메라 위치${gain > 1 ? ` (오차 ${gain}배 확대)` : ''}`}
      label="손목 카메라로 여러 자세에서 같은 보정판을 보는 로봇"
      labels={[{ at: hand.translation.clone().multiplyScalar(.5).add(vec(0, 0, .05)), text: 'A · 로봇이 앎', color: ink.white, anchor: 'end', dx: -.5 },
        { at: eye.translation.clone().lerp(board.translation, .5), text: 'B · 카메라가 잼', color: blue }, { at: eye.translation, text: 'X · 구할 값', color: ink.lilac, dy: -2 }]} />
    <LineChart narrow series={[{ name: '여러 축으로 기울임', color: green, points: curve }]} xDomain={[5, 35]} yDomain={[0, Math.max(6, Math.ceil(curve[0][1] / 5) * 5)]}
      xLabel="손목을 기울인 각도 (°)" yLabel="카메라 위치 오차 (mm)" cursor={values.variety === 'yaw' ? undefined : values.tilt} />
  </Split>;
}

export default [
  {
    id: 'camera-depth-to-base',
    title: '픽셀과 깊이로 물체의 베이스 좌표 구하기',
    purpose: '카메라가 본 픽셀과 깊이를, 로봇이 갈 수 있는 베이스 좌표로 바꿉니다.',
    lead: '순서대로 재생해 보세요. 카메라에서 본 화살표는 어떻게 베이스 좌표가 되나요?',
    figure: '영상 픽셀에서 베이스 기준 3D 점까지',
    math: String.raw`\begin{aligned}p_C &= ZK^{-1}[u,v,1]^\mathsf T\\ p_B &= R_{BC}p_C+t_{BC}\end{aligned}`,
    reading: 'K⁻¹는 픽셀을 광선으로 바꿉니다. 깊이 Z를 곱하면 물체에 닿습니다.',
    field: '깊이는 카메라 축 방향 거리입니다. 렌즈 왜곡부터 보정하세요.',
    code: 'uv1 = np.array([u, v, 1.0])\np_c = depth * np.linalg.solve(K, uv1)\np_b = R_bc @ p_c + t_bc',
    controls: [
      { key: 'u', label: '픽셀 u · 오른쪽', initial: 410, min: 160, max: 480, step: 1, unit: 'px' },
      { key: 'v', label: '픽셀 v · 아래', initial: 280, min: 120, max: 360, step: 1, unit: 'px' },
      { key: 'depth', label: '광축 방향 깊이 Z', initial: 0.78, min: 0.48, max: 1.08, step: 0.01, unit: 'm' },
      { key: 'stage', label: '픽셀을 베이스로 옮기는 순서', initial: 3, min: 0, max: 3, step: 0.05, unit: '',
        stops: [{ value: 1, label: '광선' }, { value: 2, label: '회전' }, { value: 3, label: '이동' }] },
    ],
    motion: { key: 'stage', from: 0, to: 3, seconds: 7 },
    compute(values) {
      const camera = cameraPoint(values.u, values.v, values.depth);
      const base = transformPoint(camera);
      const note = values.stage < 1
        ? '픽셀 하나는 카메라에서 뻗은 광선 하나입니다. 깊이가 있어야 점이 됩니다.'
        : values.stage < 2
          ? 'R이 카메라 축으로 적은 화살표를 베이스 축으로 다시 적습니다.'
          : '화살표를 카메라 위치만큼 옮기면 끝이 물체에 닿습니다.';
      return {
        camera, base,
        metrics: [['카메라 내부 파라미터', `fₓ = fᵧ = ${cameraK.fx} px`],
          ['카메라 좌표 p꜀', `(${formatPoint(camera)}) m`], ['베이스 좌표 pᵦ', `(${formatPoint(base)}) m`]],
        note,
      };
    },
    Visual: ProjectionVisual,
  },
  {
    id: 'camera-extrinsic-calibration',
    title: '대응점 세 쌍으로 카메라 외부 파라미터 추정',
    purpose: '카메라를 새로 달면, 로봇과 카메라가 함께 본 점들로 설치 자세를 구합니다.',
    lead: 'C의 높이를 5 mm로 줄여 보세요. 검증점 D의 오차는 얼마나 커지나요?',
    figure: '기준점 A–B–C의 직교 프레임과 검증점 D',
    math: String.raw`\begin{aligned}\hat R_{BC}&=F_BF_C^\mathsf T\\\hat t_{BC}&=a_B-\hat R_{BC}a_C\end{aligned}`,
    reading: 'F는 세 점으로 만든 좌표축입니다. 두 F를 겹치면 회전이 나옵니다.',
    field: '실제로는 점을 많이 쓰고 OpenCV의 solvePnP로 풉니다.',
    code: 'Fc = basis(a_c, b_c, c_c)\nFb = basis(a_b, b_b, c_b)\nR = Fb @ Fc.T\nt = a_b - R @ a_c',
    controls: [
      { key: 'baseline', label: '기준선 AB', initial: 240, min: 40, max: 320, step: 5, unit: 'mm' },
      { key: 'height', label: 'C에서 AB 직선까지 높이', initial: 150, min: 0, max: 240, step: 5, unit: 'mm',
        stops: [{ value: 150, label: '150 mm' }, { value: 5, label: '5 mm' }, { value: 0, label: '일직선' }] },
      { key: 'noise', label: 'B·C의 베이스 측정 오차 규모', initial: 3, min: 0, max: 10, step: 0.5, unit: 'mm' },
      { key: 'stage', label: '추정 진행 · AB → C → 정합 → D', initial: 3, min: 0, max: 3, step: 1, unit: '' },
    ],
    motion: { key: 'stage', from: 0, to: 3, seconds: 8 },
    compute(values) {
      const data = calibrationData(values.baseline / 1000, values.height / 1000, values.noise / 1000);
      const fit = data.predicted && values.stage >= 2;
      const residual = fit && values.stage >= 3;
      let note = 'A에서 B로 첫 축을 잡고, C로 평면을 정합니다.';
      if (!data.predicted) note = '세 점이 한 직선이면 그 둘레로 도는 각도를 알 수 없습니다.';
      else if (values.stage >= 3) note = '보정에 쓴 점의 오차가 작아도, 쓰지 않은 D는 더 어긋날 수 있습니다.';
      else if (fit) note = 'A를 겹치고 축을 맞췄습니다. B와 C에는 측정 오차가 남습니다.';
      return {
        ...data,
        metrics: [
          ['삼각형 면적 · 카메라 측', `${(values.baseline * values.height / 200).toFixed(1)} cm²`],
          ['A·B·C 위치 잔차 RMS', fit ? `${mm(Math.hypot(...data.distances.slice(0, 3)) / Math.sqrt(3))} mm` : '—'],
          ['검증점 D 위치 오차', residual ? `${mm(data.distances[3])} mm` : '—'],
        ],
        note,
      };
    },
    Visual: CalibrationVisual,
  },
  {
    id: 'camera-hand-eye',
    title: '손목에 단 카메라의 위치 찾기',
    purpose: '카메라를 손목에 달면, 손끝에서 카메라까지의 변환 X를 한 번 구해야 합니다.',
    lead: '손목을 한 축으로만 돌려 보세요. 어느 방향의 위치를 끝내 알 수 없을까요?',
    figure: '여러 자세에서 같은 보정판 보기',
    math: String.raw`\begin{aligned}A_iX&=XB_i\\ (R_{A}-I)\,t_X&=R_Xt_{B}-t_{A}\end{aligned}`,
    reading: 'A는 두 자세 사이 손의 이동, B는 그동안 카메라가 본 판의 이동입니다.',
    code: 'R, t = cv2.calibrateHandEye(\n    R_gripper2base, t_gripper2base,\n    R_target2cam, t_target2cam)',
    field: '판을 고정하고 손목을 여러 축으로 기울여 찍습니다. 최소 3자세지만 넉넉히 모으세요.',
    controls: [
      { key: 'variety', label: '손목 움직임', initial: 'tilt', options: [['tilt', '여러 축으로 기울임'], ['yaw', '수직축으로만 돌림']] },
      { key: 'tilt', label: '기울인 각도', initial: 25, min: 5, max: 35, step: 5, unit: '°' },
      { key: 'count', label: '찍은 자세 수', initial: 12, min: 3, max: 20, step: 1, unit: '개' },
      { key: 'pose', label: '보고 있는 자세', initial: 2, min: 1, max: 20, step: 1, unit: '번' },
    ],
    motion: { key: 'pose', from: 1, to: 20, seconds: 9, label: '자세 돌아보기' },
    compute({ variety, tilt, count, pose }) {
      const trial = handEyeTrial({ count, tilt, variety, noise: 1 });
      const spread = handEyeSpread(count, tilt, variety);
      const gain = Math.max(1, Math.min(15, Math.round(.045 / trial.positionErrorM)));
      return { ...trial, gain, index: (Math.round(pose) - 1) % count, curve: tilts.map(t => [t, handEyeSpread(count, t, 'tilt').positionMm]),
        metrics: [['카메라 위치 오차 (12번 반복)', variety === 'yaw' ? '정해지지 않음' : `${spread.positionMm.toFixed(1)} mm`], ['카메라 방향 오차', variety === 'yaw' ? '이 풀이로는 못 구함' : `${spread.rotationDeg.toFixed(2)}°`], ['비교한 자세 쌍', `${count * (count - 1) / 2}개`]],
        note: variety === 'yaw' ? '한 축으로만 돌리면 그 축 방향의 위치는 어떤 값이든 식을 만족합니다. 자세를 늘려도 풀리지 않습니다.'
          : tilt <= 10 ? '조금만 기울이면 영상 잡음이 위치 오차로 크게 번집니다.' : '충분히 기울인 자세가 자세 수보다 먼저입니다.' };
    },
    Visual: HandEyeVisual,
  },
  {
    id: 'camera-clearance-margin',
    title: '카메라 보정 오차를 간격 여유에 반영하기',
    purpose: '카메라 좌표에는 오차가 있습니다. 오차를 빼고도 남는 간격으로 통과를 정합니다.',
    lead: '2 mm 오차를 넣어 보세요. 30 mm 요구를 지키나요?',
    figure: '보정 오차가 장애물 경계를 옮기는 범위',
    math: String.raw`\begin{aligned}\varepsilon &= \|\delta t\| + \textcolor{#5fdcb0}{2r\sin(\theta/2)}\\ \textcolor{#ff9f6b}{d_{\rm lower}}&=\textcolor{#7fb8ff}{d_{\rm nom}}-\varepsilon\end{aligned}`,
    reading: 'r은 카메라에서 장애물까지의 거리입니다. 멀수록 같은 각도 오차가 크게 번집니다.',
    field: '0.1° 오차도 1 m 앞에서는 1.7 mm입니다.',
    code: 'angular = 2 * r * np.sin(theta / 2)\nallowance = delta_t + angular\nd_lower = d_nom - allowance',
    controls: [
      { key: 'translation', label: '평행이동 오차 상한', initial: 0, min: 0, max: 5, step: 0.1, unit: 'mm',
        stops: [{ value: 0, label: '0 mm' }, { value: 2, label: '2 mm' }] },
      { key: 'rotation', label: '회전 오차 상한 θ', initial: 0, min: 0, max: 0.35, step: 0.01, unit: '°' },
      { key: 'range', label: '카메라에서 장애물까지 최대 거리 r', initial: 0.85, min: 0.3, max: 1.5, step: 0.05, unit: 'm' },
    ],
    motion: { key: 'translation', from: 0, to: 2, seconds: 3.5, label: '2 mm 오차 넣기' },
    compute({ translation, rotation, range }) {
      const data = clearanceBound(nominal, translation, rotation, range);
      return {
        ...data,
        metrics: [['명목 화물 최소 간격', `${nominal.toFixed(4)} mm`], ['장애물 표면 변위 상한', `${data.allowanceMm.toFixed(2)} mm`],
          ['30 mm 요구 · 간격 하한', `${data.lowerMm.toFixed(2)} mm`]],
        note: data.lowerMm < required
          ? '가장 나쁜 경우 30 mm 아래입니다. 보정을 다시 하거나 경로를 넓히세요.'
          : '가장 나쁜 경우에도 30 mm가 남습니다.',
      };
    },
    Visual: ClearanceVisual,
  },
];
