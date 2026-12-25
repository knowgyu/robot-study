import React from 'react';
import {arc, arrow, ball, dashed, ink} from '../overlay3d.js';
import {Split} from '../stage3d.jsx';
import {RobotScene} from '../robot-scene.jsx';
import {format, forward, lower, upper} from '../kinematics.js';
import {multiply} from './inverse-model.js';
import {inertiaCoefficients, initialShoulder, linkMasses, massMatrix, payloadGravity, payloadMass, velocityTerms} from './dynamics-model.js';

const blue = '#7fb8ff';
const green = '#5fdcb0';
const rust = '#ff9f6b';
const muted = '#b6b5b2';
const white = '#f5f4f1';
const axis = '#656461';
const background = '#141413';
const signed = (n, digits = 2) => {
  const value = Number(format(n, digits));
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;
};
const torque = n => `${signed(n)} N·m`;
const amount = (key, label, initial, min, max, unit, step = 1) => ({key, label, initial, min, max, step, unit});
const elbowAngle = initial => amount('elbow', '팔꿈치각 q₂', initial, -150, 150, '°');

function Label({x, y, fill = muted, children, ...props}) {
  return <text x={x} y={y} fill={fill} fontSize="15" {...props}>{children}</text>;
}

const sideView = {target: [.1, 0, .47], from: [.34, -2, .42], width: 1.36, height: 1.16};
// Positive joint rotation turns +r toward +z, which is a right-handed turn about −y.
const turnAxis = [0, -1, 0];
const inFront = ([x, , z]) => [x, -.115, z];
function turnArrow(center, amount, color, radius) {
  const swept = Math.sign(amount) * Math.min(4.4, .35 + Math.abs(amount));
  return Math.abs(amount) < 1e-3 ? [] : arc(inFront(center), turnAxis, [-radius * .5, 0, -radius * .87], swept, color, {r: .0065});
}
function Bench({shoulder, elbow, items, labels, label, caption, mass = 0, children}) {
  const [a, b, tip] = forward([0, shoulder, elbow]).points;
  const load = mass ? [ball([tip[0], 0, tip[2]], .028 + .03 * Math.cbrt(mass), ink.cargo)] : [];
  return <Split ratio="1.25fr 1fr">
    <div className="stage3d"><RobotScene q={[0, shoulder, elbow]} framing={sideView} items={[...load, ...items(a, b, tip)]} labels={labels(a, b, tip)}/>
      <p className="stage-caption">{caption}</p></div>
    <svg viewBox="384 8 380 346" width="100%" height="100%" role="img" aria-label={label} style={{fontVariantNumeric: 'tabular-nums'}}>{children}</svg>
  </Split>;
}

function SignedRows({unit, ticks, rows, top, axisY, rowY}) {
  const left = 401, right = 747;
  const limit = ticks.at(-1);
  const x = value => left + (right - left) * (value + limit) / (2 * limit);
  return <g>
    {ticks.map(tick => <g key={tick}>
      <line x1={x(tick)} x2={x(tick)} y1={top} y2={axisY - 13} stroke={axis}
        opacity={tick === 0 ? 1 : .5} strokeDasharray={tick === 0 ? undefined : '2 4'}/>
      <Label x={x(tick)} y={axisY + 5} textAnchor="middle" fontSize="14">{tick}</Label>
    </g>)}
    <Label x={right} y={axisY + 27} textAnchor="end">{unit}</Label>
    {rows.map(({label, value, color, baseline}, i) => {
      const y = rowY[i];
      return <g key={label}>
        <rect x={left - 3} y={y - 39} width={right - left + 6} height="26" fill={background}/>
        <Label x={left} y={y - 20} fill={white}>{label}</Label>
        <Label x={right} y={y - 20} fill={color} fontWeight="600" textAnchor="end">{signed(value)}</Label>
        <line x1={left} x2={right} y1={y} y2={y} stroke={axis} opacity=".7"/>
        <rect x={Math.min(x(0), x(value))} y={y - 7} width={Math.abs(x(value) - x(0))} height="14" rx="2" fill={color}/>
        <circle cx={x(value)} cy={y} r="3.5" fill={color}/>
        {baseline !== undefined && <path d={`M ${x(baseline)} ${y + 17} l -5 7 h 10 Z`} fill={muted}/>}
      </g>;
    })}
  </g>;
}

function GravityVisual({values, data}) {
  return <Bench shoulder={values.shoulder} elbow={values.elbow} mass={values.mass} label="추를 버티는 두 관절의 보상 토크"
    caption="주황 점선 · 중력이 지나는 선"
    items={(a, b, tip) => values.mass ? [
      ...dashed([[tip[0], -.11, 1], [tip[0], -.11, .02]], rust, {r: .003, top: true}),
      ...arrow(inFront(a), [tip[0], -.115, a[2]], blue, {r: .005}), ...arrow(inFront(b), [tip[0], -.115, b[2]], green, {r: .005}),
      ...arrow(inFront(tip), [tip[0], -.115, tip[2] - .06 - .013 * data.weight], rust, {r: .009}),
      ...turnArrow(a, data.compensation[0], blue, .15), ...turnArrow(b, data.compensation[1], green, .12)] : []}
    labels={(a, b, tip) => values.mass ? [{at: inFront(a), text: '어깨', color: blue, dx: -4.2, dy: .6}, {at: inFront(b), text: '팔꿈치', color: green, dx: -5, dy: -1.6},
      {at: [tip[0], -.115, tip[2] - .06 - .013 * data.weight], text: `무게 ${format(data.weight, 1)} N`, color: rust}] : []}>
    <Label x={401} y={40} fill={white} fontWeight="600" fontSize="16">추를 버티는 모터 토크</Label>
    <SignedRows ticks={[-6, -3, 0, 3, 6]} unit="토크 (N·m)" top={77} axisY={290} rowY={[127, 223]}
      rows={data.compensation.map((value, i) => ({value, color: i === 0 ? blue : green,
        label: `${i === 0 ? '어깨' : '팔꿈치'} · 모멘트 팔 ${signed(data.arms[i], 3)} m`}))}/>
  </Bench>;
}

function MatrixReadout({matrix}) {
  const {a, b, d} = inertiaCoefficients;
  return <g>
    <Label x={401} y={70} fill={white}>M(q₂)</Label>
    <Label x={401} y={92} fontSize="14">kg·m²</Label>
    <path d="M 483 43 h -7 v 64 h 7 M 682 43 h 7 v 64 h -7" fill="none" stroke={muted} strokeWidth="1.4"/>
    {matrix.map((row, i) => row.map((value, j) => <Label key={`${i}-${j}`}
      x={524 + 108 * j} y={66 + 28 * i} fill={i === j ? white : blue} textAnchor="middle" fontSize="18">
      {format(value, 4)}
    </Label>))}
    <Label x={401} y={122} fontSize="14">a = {format(a, 4)} b = {format(b, 4)} d = {format(d, 4)} kg·m²</Label>
  </g>;
}

function InertiaVisual({values, data}) {
  const straight = forward([0, initialShoulder, 0]).points.map(inFront);
  return <Bench shoulder={initialShoulder} elbow={values.elbow} mass={payloadMass} label="관성행렬의 원소와 팔꿈치 가속에 따른 관절별 토크"
    caption="점선 · 팔을 편 기준 자세"
    items={(a, b) => [...dashed([straight[1], straight[2]], muted, {r: .004, top: true}),
      ...turnArrow(b, values.accel / 3, ink.white, .17),
      ...turnArrow(a, data.inertia[0] * 3, blue, .15), ...turnArrow(b, data.inertia[1] * 3, green, .115)]}
    labels={(a, b) => [values.accel !== 0 && {at: inFront(b), text: '팔꿈치 가속', color: ink.white, dx: -8, dy: -3.6}, {at: inFront(a), text: '어깨 추가 토크', color: blue, dx: -9.2, dy: .6}]}>
    <Label x={401} y={27} fill={white} fontWeight="600" fontSize="16">관성행렬과 가속 토크</Label>
    <MatrixReadout matrix={data.matrix}/>
    <SignedRows ticks={[-1, -.5, 0, .5, 1]} unit="토크 (N·m)" top={133} axisY={298} rowY={[167, 243]}
      rows={data.inertia.map((value, i) => ({label: i === 0 ? '어깨 Δτ₁' : '팔꿈치 Δτ₂', value,
        baseline: data.baseline[i], color: i === 0 ? blue : green}))}/>
    <Label x={401} y={345}>▲ 편 자세의 토크</Label>
  </Bench>;
}

function VelocityVisual({values, data}) {
  return <Bench shoulder={initialShoulder} elbow={values.elbow} mass={payloadMass} label="속도항 토크와 일률"
    caption="흰 호 · 관절이 도는 방향　색 호 · 속도항 토크"
    items={(a, b) => [...turnArrow(a, values.w1 * .7, ink.white, .185), ...turnArrow(b, values.w2 * .7, ink.white, .15),
      ...turnArrow(a, data.torque[0] * 3, blue, .135), ...turnArrow(b, data.torque[1] * 3, green, .1)]}
    labels={(a, b) => [{at: inFront(a), text: 'h₁', color: blue, dx: -2.4, dy: 1.4}, {at: inFront(b), text: 'h₂', color: green, dx: -2.4, dy: 1}]}>
    <Label x={401} y={34} fill={white} fontWeight="600" fontSize="16">속도 때문에 더 필요한 토크</Label>
    <SignedRows ticks={[-2, -1, 0, 1, 2]} unit="토크 (N·m)" top={66} axisY={252} rowY={[112, 187]}
      rows={data.torque.map((value, i) => ({label: i === 0 ? '어깨 h₁' : '팔꿈치 h₂', value, color: i === 0 ? blue : green}))}/>
    <line x1="401" x2="747" y1="297" y2="297" stroke={axis} opacity=".75"/>
    <Label x={401} y={320}>속도항의 일률</Label>
    <Label x={747} y={320} textAnchor="end" fill={white}>{signed(data.power, 3)} W</Label>
    <Label x={401} y={344}>운동에너지 변화율</Label>
    <Label x={747} y={344} textAnchor="end" fill={white}>{signed(data.energyRate, 3)} W</Label>
  </Bench>;
}

const gravityPage = {
  id: 'dynamics-payload-gravity',
  title: '자코비안 전치와 추의 중력 토크',
  purpose: '새 추를 달아도 팔이 처지지 않으려면 관절마다 토크가 얼마나 더 필요한지 구합니다.',
  lead: '팔꿈치를 55° 너머로 올려 보세요. 팔꿈치 토크의 방향이 바뀌나요?',
  figure: `위팔 ${upper} m · 아래팔 ${lower} m · 말단의 점질량`,
  reading: 'Jᵥ는 관절의 작은 회전을 끝점의 이동으로 바꿉니다. τg는 모터가 더할 토크입니다.',
    field: 'Pinocchio의 computeGeneralizedGravity가 로봇 전체의 중력 토크를 줍니다.',
  math: String.raw`\begin{aligned}\delta\mathbf p &= J_v\,\delta\mathbf q,\quad \mathbf F_g=(0,-mg)^\mathsf T \\ \boldsymbol\tau_g &=-J_v^\mathsf T\mathbf F_g\end{aligned}`,
  code: 'force = np.array([0.0, -mass * 9.81])\nJv = jacobian(q)  # 행은 r, z 순서. q의 단위는 rad\ntau_hold = -(Jv.T @ force)',
  controls: [amount('shoulder', '어깨각 q₁', initialShoulder, -90, 90, '°'), elbowAngle(20),
    amount('mass', '말단의 추', payloadMass, 0, 1, 'kg', .05)],
  motion: {key: 'elbow', from: 20, to: 100, seconds: 5},
  compute({shoulder, elbow, mass}) {
    const result = payloadGravity(shoulder, elbow, mass);
    const elbowArm = result.arms[1];
    let note = '토크는 관절에서 중력이 지나는 선까지의 수평 거리에 비례합니다.';
    if (mass === 0) note = '추가 없으면 더할 토크도 없습니다. 링크 무게는 뺀 계산입니다.';
    else if (Math.abs(elbowArm) < 1e-9) note = '추가 팔꿈치 바로 위에 있어 팔꿈치 토크는 0입니다. 어깨에는 여전히 걸립니다.';
    return {...result, metrics: [['어깨 보상 τg,₁', torque(result.compensation[0])],
      ['팔꿈치 보상 τg,₂', torque(result.compensation[1])]], note};
  },
  Visual: GravityVisual,
};

const inertiaPage = {
  id: 'dynamics-inertia-coupling',
  title: '관성행렬과 두 관절의 가속 결합',
  purpose: '팔꿈치만 가속해도 어깨 모터가 함께 버텨야 합니다. 두 축이 감당할 가속도를 정합니다.',
  lead: '팔꿈치를 접어 보세요. 어깨 토크는 편 자세보다 줄어드나요?',
  figure: '정지 상태에서 같은 팔꿈치 가속도를 주는 두 자세',
  reading: 'M의 j열은 j번 관절만 가속할 때 모든 관절에 필요한 토크입니다.',
    field: 'Pinocchio에서는 crba가 이 행렬을 계산합니다.',
  math: String.raw`\begin{aligned}M(q_2) &= \begin{bmatrix} a+2b\cos q_2 & d+b\cos q_2\\ d+b\cos q_2 & d\end{bmatrix}\\ \boldsymbol\tau &= \boldsymbol\tau_g+M\ddot{\mathbf q}\quad(\dot{\mathbf q}=0)\end{aligned}`,
  code: 'c = b * np.cos(q2)  # q2 in radians\nM = np.array([[a + 2*c, d + c], [d + c, d]])\ndelta_tau = M @ np.array([0.0, elbow_accel])\ntau = gravity_hold + delta_tau',
  controls: [elbowAngle(70), amount('accel', '팔꿈치 각가속도 q̈₂', 8, -8, 8, 'rad/s²', .5)],
  motion: {key: 'elbow', from: 0, to: 150, seconds: 5},
  compute({elbow, accel}) {
    const matrix = massMatrix(elbow);
    const inertia = multiply(matrix, [0, accel]);
    const baseline = multiply(massMatrix(0), [0, accel]);
    let note = '팔꿈치만 가속해도 M₁₂ 때문에 어깨가 함께 버팁니다.';
    if (accel === 0) note = '가속하지 않으면 관성 토크는 0입니다. 중력을 버티는 토크만 남습니다.';
    else if (matrix[0][1] < 0) note = '크게 접으면 M₁₂가 음수가 되어 어깨가 반대로 버팁니다.';
    return {matrix, inertia, baseline, metrics: [['결합 관성 M₁₂', `${signed(matrix[0][1], 4)} kg·m²`],
      ['어깨 추가 Δτ₁', torque(inertia[0])], ['팔꿈치 추가 Δτ₂', torque(inertia[1])]], note};
  },
  Visual: InertiaVisual,
};

const velocityPage = {
  id: 'dynamics-speed-coupling',
  title: '등속 회전의 코리올리·원심 토크',
  purpose: '같은 자세라도 빨리 움직이면 토크가 더 듭니다. 제어기가 이 항을 미리 더합니다.',
  lead: '팔꿈치 속도를 0으로 두세요. 그래도 팔꿈치에 토크가 걸리나요?',
  figure: '중력을 보상한 상태에서 관절속도만으로 생기는 토크',
  reading: 'h는 속도 때문에 생기는 토크, b는 길이와 질량으로 정해지는 상수입니다.',
    field: 'MuJoCo의 qfrc_bias에는 이 항과 중력이 함께 들어 있습니다.',
  math: String.raw`\begin{aligned}\mathbf h &= b\sin q_2\begin{bmatrix}-\dot q_2(2\dot q_1+\dot q_2)\\ \dot q_1^2\end{bmatrix} \\ \dot T &= \dot{\mathbf q}^{\mathsf T}\mathbf h\quad(\ddot{\mathbf q}=0)\end{aligned}`,
  code: 'b = (m2 / 2 + mass_tip) * l1 * l2\na = b * np.sin(q2)  # q2 in radians\nh = a * np.array([-w2 * (2*w1 + w2), w1*w1])\npower = qdot @ h',
  controls: [elbowAngle(60), amount('w1', '어깨 각속도 q̇₁', 2, -3, 3, 'rad/s', .25),
    amount('w2', '팔꿈치 각속도 q̇₂', 1, -3, 3, 'rad/s', .25)],
  motion: {key: 'w1', from: 3, to: -3, seconds: 6},
  compute({elbow, w1, w2}) {
    const result = velocityTerms(elbow, [w1, w2]);
    let note = '속도를 두 배로 하면 이 토크는 네 배가 됩니다.';
    if (elbow === 0 || (w1 === 0 && w2 === 0)) note = '팔을 펴거나 멈추면 이 토크는 사라집니다.';
    else if (w2 === 0) note = '어깨만 돌아도 원심력이 팔꿈치를 펴려 합니다. 팔꿈치 모터가 이를 버팁니다.';
    return {...result, metrics: [['어깨 속도항 h₁', torque(result.torque[0])],
      ['팔꿈치 속도항 h₂', torque(result.torque[1])]], note};
  },
  Visual: VelocityVisual,
};

export default [gravityPage, inertiaPage, velocityPage];
