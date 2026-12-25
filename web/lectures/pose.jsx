import React from 'react';
import {arc, arcPoints, arm, arrow, ball, dashed, gripper, ink, path, pedestal, rod, triad} from '../overlay3d.js';
import {Readout, Split, Stage3D} from '../stage3d.jsx';
import {
  axes, attitudeError, composeAttitude, deg, exampleJoints, jacobianColumn,
  maxSteps, rad, spatialFK, toolOffset, tracePoseIK, turn, vec,
} from './pose-model.js';

const {blue, green, orange: rust, muted} = ink;
const distance = (value, places = 1) => (value * 1000).toFixed(places);
const tuple = (v, factor = 1, decimals = 2) =>
  v.toArray().map(value => (value * factor).toFixed(decimals).replace(/^-0(?=\.0+$)/, '0')).join(', ');
// The drawn gripper approaches along +Z. This turn makes it approach along the frame's +X.
const forwardJaw = turn(1, Math.PI / 2);

const attitudeView = {target: [0, 0, .02], from: [.3, -2, 1.05], width: 1.75, height: .86};
function CompositionVisual({ data }) {
  const stations = [
    {at: vec(-.44, 0, 0), rotation: data.intrinsic, axis: data.localAxis, name: '이동축 · 공구의 y₁', result: '오른쪽에 곱함'},
    {at: vec(.44, 0, 0), rotation: data.extrinsic, axis: axes[1], name: '고정축 · 베이스 y₀', result: '왼쪽에 곱함'},
  ];
  const items = [], labels = [];
  for (const {at, rotation, axis, name, result} of stations) {
    const along = s => axis.clone().multiplyScalar(s).add(at);
    items.push(...gripper(at, data.first.clone().multiply(forwardJaw), {opacity: .3, scale: 1.6}),
      ...gripper(at, rotation.clone().multiply(forwardJaw), {scale: 1.6}),
      ...dashed([along(-.34), along(.34)], green, {r: .005, top: true}),
      ...triad(at, rotation, .2, {r: .0055}));
    labels.push({at: at.clone().add(vec(0, 0, .37)), text: name, color: green, anchor: 'middle', dx: 0},
      {at: at.clone().add(vec(0, 0, -.33)), text: result, color: muted, anchor: 'middle', dx: 0},
      ...axes.map((a, i) => ({at: a.clone().applyQuaternion(rotation).multiplyScalar(.215).add(at), text: 'xyz'[i] + '₂', color: [ink.x, ink.y, ink.z][i], dx: .25})));
  }
  return <Stage3D items={items} labels={labels} view={attitudeView} floor={-.3} caption="흐린 집게 · 첫 회전 뒤　점선 · 두 번째 회전축"
    label="같은 두 각도를 공구 축과 베이스 축에 적용한 두 집게의 자세"/>;
}

const headingView = {target: [0, 0, 0], from: [.12, -1.25, 1.9], width: 1.15, height: .8};
function HeadingVisual({ values, data }) {
  const at = (angle, r) => vec(r * Math.cos(rad(angle)), r * Math.sin(rad(angle)), 0);
  const jaw = angle => turn(2, rad(angle)).multiply(forwardJaw);
  const items = [
    ...path(arcPoints([0, 0, -.01], [0, 0, 1], at(0, .37), 2 * Math.PI, 72), '#4b4a47', {r: .002}),
    ...dashed([at(180, .4), at(0, .4)], '#5b5a56', {r: .0015}), ...dashed([at(-90, .32), at(90, .32)], '#5b5a56', {r: .0015}),
    rod([0, 0, -.1], [0, 0, .012], .03, ink.dark), rod([0, 0, 0], at(values.current, .12), .02, ink.shell),
    ...gripper(at(values.target, .3), jaw(values.target), {color: rust, dark: rust, opacity: .38}),
    ...gripper(at(values.current, .3), jaw(values.current)),
    ...arc([0, 0, .035], [0, 0, 1], at(values.current, .235), rad(data.rawAngle), rust, {r: .004}),
    ...arc([0, 0, .035], [0, 0, 1], at(values.current, .37), rad(data.shortAngle), green, {r: .007}),
  ];
  return <Split ratio="1.7fr 1fr">
    <Stage3D items={items} view={headingView} floor={-.1} label="베이스 z축 둘레의 현재 방향과 목표 방향, 두 회전 호"
      labels={[{at: at(0, .44), text: '+x · 0°', color: muted, dx: 0}, {at: at(values.current, .33), text: '현재', color: blue, dy: -2.3, dx: -1}]}/>
    <Readout title="손목이 돌게 될 각도" rows={[
      {label: '표기 각도를 그냥 뺀 값', value: data.rawAngle.toFixed(0) + '°', color: rust},
      {label: '상대회전으로 구한 값', value: data.shortAngle.toFixed(0) + '°', color: green}]}/>
  </Split>;
}

const armPoints = pose => [...pose.origins.slice(0, 3), pose.wrist, pose.position];
const armAxes = pose => [pose.directions[0], pose.directions[1], pose.directions[2], pose.directions[4]];
function teachingArm(pose, options) {
  const tool = pose.position.distanceTo(pose.wrist);
  return [...arm(armPoints(pose), {axes: armAxes(pose), ...options}),
    ...(tool > .1 ? gripper(pose.position, pose.rotation, {scale: .72, opening: .07, ...options}) : [])];
}
const teachingView = {target: [.27, .12, .27], from: [1.05, -2, .85], width: .98, height: .72};

function JacobianVisual({ values, data }) {
  const { pose, column, origin } = data;
  const tip = pose.position.clone().addScaledVector(column.linear, .5);
  const axisEnd = origin.clone().addScaledVector(column.angular, .24);
  const items = [...pedestal(.05), ...teachingArm(pose), ...triad([0, 0, 0], turn(0, 0), .16, {r: .003}),
    ...arrow(origin.clone().addScaledVector(column.angular, -.16), axisEnd, blue, {r: .006}),
    ...dashed([origin, pose.position], ink.white, {r: .004, top: true}),
    ...arrow(pose.position, tip, rust, {r: .008}), ball(pose.position, .012, green, {flat: true, top: true})];
  return <Split ratio="1.7fr 1fr">
    <Stage3D items={items} view={{...teachingView, target: [.42, .16, .36], from: [1.9, -1.35, .8], width: .72, height: .56}} label="선택한 관절의 축과 TCP까지의 벡터, TCP가 움직이는 방향"
      labels={[{at: axisEnd, text: `J${values.joint} 축 a`, color: blue}, {at: tip, text: 'a × r', color: rust, anchor: 'end', dx: -.6, dy: .2},
        {at: pose.position, text: 'TCP', color: green, dy: -1.9, dx: .3}]}/>
    <Readout title={`J${values.joint} 열 · 베이스 성분`} rows={[
      {label: '관절축 a', value: `(${tuple(column.angular)})`, color: blue},
      {label: '축에서 TCP까지 r', value: `(${tuple(column.arm)}) m`, color: ink.white, dash: true},
      {label: 'TCP 속도 a × r', value: `(${tuple(column.linear)}) m/rad`, color: rust}]}/>
  </Split>;
}

const residualY = (value) => 53 + 35 * (3 - Math.log10(Math.max(0.001, value)));
function IKVisual({ values, data }) {
  const xAt = iteration => 468 + 260 * iteration / maxSteps;
  const { target, sample, history } = data;
  const cursorX = xAt(Math.round(values.iteration));
  const series = [
    { color: blue, label: '위치', error: item => item.errorP.length() * 1000 },
    { color: rust, label: '자세 × ℓ', error: item => item.errorR.length() * values.length * 1000 },
  ];
  const trail = history.slice(0, Math.round(values.iteration) + 1).map(item => item.pose.position);
  const items = [...pedestal(.05), ...teachingArm(target, {opacity: .38, color: rust, dark: rust, joint: rust, caps: [rust]}),
    ...teachingArm(sample.pose), ...path(trail, green, {r: .003, top: true}),
    ...triad(target.position, target.rotation, .12, {r: .003, color: rust}), ...triad(sample.pose.position, sample.pose.rotation, .1, {r: .004})];
  return <Split ratio="1.25fr 1fr">
    <Stage3D items={items} view={teachingView} caption="주황 · 목표 자세　초록 · TCP가 지나온 길" label="현재 6축 자세와 목표 자세"/>
    <svg viewBox="425 6 322 346" width="100%" height="100%" role="img" aria-label="반복별 위치 및 자세 오차" fontSize="15" fill={muted}>
      <text x="441" y="28" fill={ink.white}>오차 (mm 환산 · 로그 눈금)</text>
      {[1000, 10, 0.1, 0.001].map(value => <g key={value}>
        <text x="462" y={residualY(value) + 5} textAnchor="end" fontSize="13">{value}</text>
        <line x1="468" x2="728" y1={residualY(value)} y2={residualY(value)} stroke="#454441"/></g>)}
      {[0, 8, 16, 24, 32].map(value => <text key={value} x={xAt(value)} y="285" textAnchor="middle" fontSize="13">{value}</text>)}
      <text x="728" y="306" textAnchor="end" fontSize="14">반복 횟수</text>
      <line x1={cursorX} x2={cursorX} y1="53" y2="263" stroke={ink.white} strokeDasharray="3 5"/>
      {series.map(({ color, label, error }, i) => <g key={label}>
        <polyline fill="none" stroke={color} strokeWidth="2.8" strokeDasharray={i ? '6 5' : undefined}
          points={history.map((item, j) => `${xAt(j)},${residualY(error(item))}`).join(' ')}/>
        <circle cx={cursorX} cy={residualY(error(sample))} r={i ? 6 : 4} fill={i ? 'none' : color} stroke={color} strokeWidth="2"/>
        <line x1={468 + i * 110} x2={494 + i * 110} y1="333" y2="333" stroke={color} strokeWidth="2.8" strokeDasharray={i ? '6 5' : undefined}/>
        <text x={502 + i * 110} y="338" fill={ink.white}>{label}</text>
      </g>)}
    </svg>
  </Split>;
}

export default [
  {
    id: 'rotation-composition',
    title: '고정축 회전과 이동축 회전',
    purpose: '그리퍼를 두 번 돌릴 때, 작업대 축과 공구 축 중 무엇을 기준으로 했는지에 따라 방향이 달라집니다.',
    lead: '두 번째 회전을 재생해 보세요. 두 집게는 어느 점선을 축으로 도나요?',
    figure: '두 프레임의 두 번째 회전축',
    reading: 'R의 세 열은 베이스에서 본 공구의 x, y, z축입니다.',
    field: '로봇 제조사마다 오일러각 순서가 다릅니다. 값을 옮기기 전에 확인하세요.',
    math: String.raw`\begin{aligned}R_{\rm local}&=R_z(\alpha)R_y(\beta)\\R_{\rm fixed}&=R_y(\beta)R_z(\alpha)\end{aligned}`,
    code: 'R1 = Rz(yaw)\nR_local = R1 @ Ry(pitch)\nR_fixed = Ry(pitch) @ R1',
    controls: [
      { key: 'yaw', label: '첫 회전 α · z₀', initial: 52, min: -90, max: 90, step: 1, unit: '°' },
      { key: 'pitch', label: '두 번째 회전 β', initial: 38, min: -75, max: 75, step: 1, unit: '°' },
    ],
    motion: { key: 'pitch', from: 0, to: 75, seconds: 4, label: '두 번째 회전' },
    compute({ yaw, pitch }) {
      const data = composeAttitude(yaw, pitch);
      const separation = deg(attitudeError(data.intrinsic, data.extrinsic).length());
      return {
        ...data,
        metrics: [['이동 y축 · 베이스 성분', `(${tuple(data.localAxis)})`], ['두 최종 자세의 상대각', `${separation.toFixed(1)}°`]],
        note: separation < 1e-6
          ? '한쪽이 0°이면 두 결과가 같습니다.'
          : '공구 축으로 돌리면 오른쪽에, 베이스 축으로 돌리면 왼쪽에 곱합니다.',
      };
    },
    Visual: CompositionVisual,
  },
  {
    id: 'relative-rotation',
    title: '상대회전에서 자세 오차 구하기',
    purpose: '+179°에서 −179°로 갈 때 필요한 회전은 2°입니다. 각도를 그냥 빼면 손목이 한 바퀴 돕니다.',
    lead: '목표를 90°로 바꿔 보세요. 두 값은 언제 같아지나요?',
    figure: '각도 표기 경계와 최단 회전',
    reading: 'Rᵀ로 현재 회전을 되돌립니다. eᵣ의 방향은 회전축, 길이는 회전각입니다.',
    field: '자세는 오일러각 대신 쿼터니언이나 회전행렬로 빼고 보간합니다.',
    math: String.raw`R_e=R_dR^\mathsf{T},\quad e_R=\operatorname{Log}(R_e)^\vee`,
    code: 'from scipy.spatial.transform import Rotation\nRe = Rd @ R.T\ne_R = Rotation.from_matrix(Re).as_rotvec()',
    controls: [
      { key: 'current', label: '현재 방향 · 베이스 z축', initial: 179, min: -180, max: 180, step: 1, unit: '°' },
      { key: 'target', label: '목표 방향 · 베이스 z축', initial: -179, min: -180, max: 180, step: 1, unit: '°' },
    ],
    compute({ current, target }) {
      const error = attitudeError(turn(2, rad(target)), turn(2, rad(current)));
      const shortAngle = Math.round(deg(error.z)) || 0;
      return {
        rawAngle: target - current,
        shortAngle,
        metrics: [['자세 오차 eᵣ · 베이스 성분', `(${tuple(error, 1, 3)}) rad`], ['오차 크기', `${Math.abs(shortAngle)}°`]],
        note: Math.abs(shortAngle) === 180
          ? '정확히 180°이면 어느 쪽으로 돌아도 같은 거리입니다.'
          : '그냥 뺀 값은 표기에 따라 바뀌지만, 상대회전은 늘 짧은 쪽을 줍니다.',
      };
    },
    Visual: HeadingVisual,
  },
  {
    id: 'spatial-jacobian',
    title: 'TCP 기하 자코비안의 한 열 읽기',
    purpose: '긴 공구를 달면 손목만 돌려도 공구 끝이 크게 움직입니다. 관절마다 그 몫을 구합니다.',
    lead: '공구 길이를 0으로 줄여 보세요. J6은 여전히 TCP를 움직이나요?',
    figure: '관절 축과 레버암이 만드는 TCP 속도',
    reading: 'a는 관절축, r은 축에서 TCP까지의 벡터입니다. 둘을 외적하면 TCP 속도입니다.',
    field: 'Pinocchio의 computeFrameJacobian이 6행 전체를 줍니다. 기준 프레임을 꼭 지정하세요.',
    math: String.raw`r_i=p_{\rm TCP}-o_i,\quad J_i=\begin{bmatrix}a_i\times r_i\\a_i\end{bmatrix}`,
    code: 'r = p_tcp - o_i\nJ_i = np.r_[np.cross(a_i, r), a_i]',
    controls: [
      { key: 'joint', label: '회전 관절', initial: '6', options: Array.from({ length: 6 }, (_, i) => [String(i + 1), `J${i + 1}`]) },
      { key: 'offset', label: '손목 중심 → TCP · 공구 z축', initial: toolOffset * 1000, min: 0, max: 220, step: 5, unit: 'mm' },
    ],
    compute({ joint, offset }) {
      const pose = spatialFK(exampleJoints, offset / 1000);
      const i = Number(joint) - 1;
      const column = jacobianColumn(pose, i);
      return {
        pose, column, origin: pose.origins[i],
        metrics: [['선속도 열 크기', `${distance(column.linear.length())} mm/rad`], ['각속도 열 크기', '1 rad/rad']],
        note: i >= 3 && offset === 0
          ? '손목 세 축이 만나는 점에 TCP가 있으면 J4–J6은 방향만 바꿉니다.'
          : '화살표 a × r이 길수록 그 관절이 TCP를 많이 움직입니다.',
      };
    },
    Visual: JacobianVisual,
  },
  {
    id: 'six-axis-pose-ik',
    title: '감쇠 최소제곱으로 6축 자세 맞추기',
    purpose: '부품을 끼우려면 위치와 방향이 동시에 맞아야 합니다. 이를 만족하는 여섯 관절각을 찾습니다.',
    lead: '초기 자세를 바꿔 재생해 보세요. 같은 목표에 다른 팔꿈치로 닿나요?',
    figure: '초기 관절각에서 목표 TCP까지의 반복',
    reading: 'ℓ은 회전 오차를 길이로 바꾸는 값입니다. 클수록 방향 오차를 무겁게 봅니다.',
    field: '초깃값은 직전 해로 줍니다. 그래야 팔이 갑자기 뒤집히지 않습니다.',
    math: String.raw`\begin{aligned}
      \tilde e&=[e_p;\,\ell e_R],\quad \tilde J=[J_v;\,\ell J_\omega]\\
      (\tilde J^\mathsf{T}\tilde J+\lambda^2I)\Delta q&=\tilde J^\mathsf{T}\tilde e
      \end{aligned}`,
    code: 'A = np.vstack((Jv, ell * Jw))\nb = np.r_[pd - p, ell * e_R]\ndq = np.linalg.solve(\n    A.T @ A + lam**2 * np.eye(6), A.T @ b)',
    controls: [
      { key: 'seed', label: '초기 자세', initial: 'raised', options: [['raised', 'J3 양수'], ['lowered', 'J3 음수'], ['straight', '팔·손목 펼침']] },
      { key: 'iteration', label: '반복', initial: 0, min: 0, max: maxSteps, step: 1, unit: '회' },
      { key: 'length', label: '자세 환산 길이 ℓ', initial: 0.2, min: 0.06, max: 0.5, step: 0.01, unit: 'm/rad' },
      { key: 'damping', label: '감쇠 λ', initial: 0.025, min: 0.005, max: 0.16, step: 0.005, unit: 'm/rad' },
    ],
    motion: { key: 'iteration', from: 0, to: maxSteps, seconds: 8 },
    compute(values) {
      const { history, target } = tracePoseIK(values);
      const sample = history[Math.round(values.iteration)];
      return {
        target, sample, history,
        metrics: [
          ['위치 오차', `${distance(sample.errorP.length(), 3)} mm`],
          ['자세 오차', `${deg(sample.errorR.length()).toFixed(3)}°`],
          ['현재 팔꿈치각 J3', `${deg(sample.q[2]).toFixed(1)}°`],
        ],
        note: values.seed === 'straight' && values.iteration === 0
          ? 'J4와 J6이 한 줄로 놓인 특이 자세입니다. 감쇠 덕분에 여기서도 풀립니다.'
          : '위치와 방향 오차가 함께 줄어듭니다. 한 번에 20°까지만 움직입니다.',
      };
    },
    Visual: IKVisual,
  },
];
