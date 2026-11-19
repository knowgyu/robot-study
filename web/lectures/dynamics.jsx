import React, {useId} from 'react';
import {format, forward, lower, radians, shoulderHeight, upper} from '../kinematics.js';
import {multiply} from './inverse-model.js';
import {inertiaCoefficients, initialShoulder, linkMasses, massMatrix, payloadGravity, payloadMass, velocityTerms} from './dynamics-model.js';

const blue = '#9ac5ff';
const green = '#8be9cb';
const rust = '#ffc19f';
const muted = '#a8b7cb';
const white = '#eff5ff';
const axis = '#536681';
const background = '#141d2b';
const pointsFor = (shoulder, elbow) => forward([0, shoulder, elbow]).points
  .map(([r, , z]) => [168 + r * 213, 175 - (z - shoulderHeight) * 213]);
const signed = (n, digits = 2) => {
  const value = Number(format(n, digits));
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;
};
const torque = n => `${signed(n)} N·m`;
const amount = (key, label, initial, min, max, unit, step = 1) => ({key, label, initial, min, max, step, unit});
const elbowAngle = initial => amount('elbow', '팔꿈치각 q₂', initial, -150, 150, '°');
const neutralMasses = `균일 링크 ${linkMasses[0].toFixed(2)} / ${linkMasses[1].toFixed(2)} kg · 추 ${payloadMass.toFixed(2)} kg`;

function Label({x, y, fill = muted, children, ...props}) {
  return <text x={x} y={y} fill={fill} fontSize="15" {...props}>{children}</text>;
}

function Segment({from, to, ...props}) {
  return <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} {...props}/>;
}

function Legend({x, y, color, dash, children}) {
  return <g>
    <Segment from={[x, y - 5]} to={[x + 22, y - 5]} stroke={color} strokeWidth="2.5" strokeDasharray={dash}/>
    <Label x={x + 31} y={y}>{children}</Label>
  </g>;
}

function MechanicsFigure({description, children}) {
  return <svg viewBox="0 0 780 354" width="100%" height="100%" role="img" aria-label={description}
    style={{display: 'block', fontVariantNumeric: 'tabular-nums'}}>
    <line x1="374" x2="374" y1="15" y2="339" stroke={axis} opacity=".6"/>
    {children}
  </svg>;
}

function ArmAxes() {
  return <g>
    <path d="M 32 175 H 337 m -6 -4 l 6 4 -6 4 M 168 310 V 51 m -4 6 l 4 -6 4 6" fill="none" stroke={axis}/>
    <Label x={335} y={202} textAnchor="end">r (m)</Label>
    <Label x={303} y={55}>z − h (m)</Label>
  </g>;
}

function Arm({points, reference = false, mass, tipColor = white}) {
  return <g>
    <polyline points={points.map(p => p.join(',')).join(' ')} stroke={reference ? muted : blue}
      strokeWidth={reference ? 3 : 6} strokeDasharray={reference ? '6 5' : undefined}
      opacity={reference ? .68 : 1} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    {!reference && <>
      {points.slice(0, 2).map(([x, y], i) => <g key={i}>
        <circle cx={x} cy={y} r="10" stroke={blue} strokeWidth="1.5" fill={background}/>
        <Label x={x} y={y + 4} fill={white} fontSize="12" textAnchor="middle">{i + 1}</Label>
      </g>)}
      <circle cx={points[2][0]} cy={points[2][1]} r={mass ? 5 + 4 * Math.sqrt(mass) : 4}
        fill={mass ? tipColor : background} stroke={tipColor} strokeWidth="1.5"/>
    </>}
  </g>;
}

function ArrowHead({id, color}) {
  return <marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
    <path d="M 0 0 L 10 5 L 0 10 Z" fill={color}/>
  </marker>;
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
  const arrowId = useId();
  const points = pointsFor(values.shoulder, values.elbow);
  const [r, z] = points[2];
  return <MechanicsFigure description="수직 평면 로봇팔, 추의 중력 작용선과 두 관절의 보상 토크">
    <defs><ArrowHead id={arrowId} color={rust}/></defs>
    <Label x={25} y={29} fill={white} fontWeight="600">q₁은 +r, q₂는 위팔 연장선에서 측정</Label>
    <ArmAxes/>
    {!!values.mass && <>
      <line x1={r} x2={r} y1="49" y2="313" stroke={rust} strokeDasharray="3 5" opacity=".63"/>
      {points.slice(0, 2).map(([x, y], i) => <Segment key={i} from={[x, y]} to={[r, y]}
        stroke={i === 0 ? blue : green} strokeWidth="1.7" strokeDasharray="3 4"/>)}
    </>}
    <Arm points={points} mass={values.mass} tipColor={rust}/>
    {!!values.mass && <Segment from={[r, z + 10]} to={[r, z + 20 + 17 * values.mass]}
      stroke={rust} strokeWidth="2.6" markerEnd={`url(#${arrowId})`}/>}
    <Legend x={25} y={344} color={rust} dash="3 5">중력 작용선</Legend>
    <Label x={340} y={344} fill={rust} textAnchor="end">추 무게 {format(data.weight, 2)} N</Label>
    <Label x={401} y={29} fill={white} fontWeight="600">추를 버티는 데 더 필요한 모터 토크</Label>
    <SignedRows ticks={[-6, -3, 0, 3, 6]} unit="토크 (N·m)" top={67} axisY={270} rowY={[117, 208]}
      rows={data.compensation.map((value, i) => ({value, color: i === 0 ? blue : green,
        label: `${i === 0 ? '어깨' : '팔꿈치'} · 모멘트 암 ${signed(data.arms[i], 3)} m`}))}/>
    <Label x={401} y={326}>모멘트 암은 각 관절에서 중력 작용선까지의</Label>
    <Label x={401} y={345}>부호 있는 수평 거리입니다.</Label>
  </MechanicsFigure>;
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
  return <MechanicsFigure description="현재와 기준 자세, 관성행렬의 원소와 팔꿈치 가속에 따른 관절별 토크">
    <Label x={25} y={29} fill={white} fontWeight="600">어깨 q₁ = {initialShoulder}° · 출발 순간</Label>
    <ArmAxes/>
    <Arm points={pointsFor(initialShoulder, 0)} reference/>
    <Arm points={pointsFor(initialShoulder, values.elbow)} mass={payloadMass}/>
    <Legend x={25} y={320} color={blue}>현재 자세</Legend>
    <Legend x={167} y={320} color={muted} dash="6 5">편 기준 (q₂ = 0°)</Legend>
    <Label x={25} y={345}>{neutralMasses}</Label>
    <Label x={401} y={27} fill={white} fontWeight="600">관성행렬과 가속에 필요한 추가 토크</Label>
    <MatrixReadout matrix={data.matrix}/>
    <SignedRows ticks={[-1, -.5, 0, .5, 1]} unit="토크 (N·m)" top={133} axisY={298} rowY={[167, 243]}
      rows={data.inertia.map((value, i) => ({label: i === 0 ? '어깨 Δτ₁' : '팔꿈치 Δτ₂', value,
        baseline: data.baseline[i], color: i === 0 ? blue : green}))}/>
    <Label x={401} y={345}>▲ 편 기준에서 같은 가속도</Label>
  </MechanicsFigure>;
}

function SpinArrow({point: [x, y], angle, speed, color, radius, id}) {
  if (speed === 0) return null;
  const start = (angle + Math.sign(speed) * 16) * radians;
  const end = start + speed * 22 * radians;
  const from = [x + radius * Math.cos(start), y - radius * Math.sin(start)];
  const to = [x + radius * Math.cos(end), y - radius * Math.sin(end)];
  return <path d={`M ${from.join(' ')} A ${radius} ${radius} 0 0 ${speed < 0 ? 1 : 0} ${to.join(' ')}`}
    fill="none" stroke={color} strokeWidth="2.5" markerEnd={`url(#${id})`}/>;
}

function VelocityVisual({values, data}) {
  const markerId = useId();
  const points = pointsFor(initialShoulder, values.elbow);
  return <MechanicsFigure description="관절의 회전 방향과 코리올리·원심 토크, 속도항이 하는 일률과 운동에너지 변화율">
    <defs><ArrowHead id={`${markerId}-1`} color={blue}/><ArrowHead id={`${markerId}-2`} color={green}/></defs>
    <Label x={25} y={29} fill={white} fontWeight="600">어깨 q₁ = {initialShoulder}° · 각가속도 0</Label>
    <ArmAxes/>
    <Arm points={points} mass={payloadMass}/>
    <SpinArrow point={points[0]} angle={initialShoulder} speed={values.w1} color={blue} radius={34} id={`${markerId}-1`}/>
    <SpinArrow point={points[1]} angle={initialShoulder + values.elbow} speed={values.w2} color={green} radius={28} id={`${markerId}-2`}/>
    <Legend x={25} y={320} color={blue}>어깨 회전</Legend>
    <Legend x={167} y={320} color={green}>팔꿈치 상대 회전</Legend>
    <Label x={25} y={345}>{neutralMasses}</Label>
    <Label x={401} y={29} fill={white} fontWeight="600">속도를 유지하는 데 필요한 추가 토크</Label>
    <SignedRows ticks={[-2, -1, 0, 1, 2]} unit="토크 (N·m)" top={61} axisY={247} rowY={[107, 182]}
      rows={data.torque.map((value, i) => ({label: i === 0 ? '어깨 h₁' : '팔꿈치 h₂', value, color: i === 0 ? blue : green}))}/>
    <line x1="401" x2="747" y1="292" y2="292" stroke={axis} opacity=".75"/>
    <Label x={401} y={317}>속도항의 일률</Label>
    <Label x={747} y={317} textAnchor="end" fill={white}>{signed(data.power, 3)} W</Label>
    <Label x={401} y={341}>운동에너지 변화율</Label>
    <Label x={747} y={341} textAnchor="end" fill={white}>{signed(data.energyRate, 3)} W</Label>
  </MechanicsFigure>;
}

const gravityPage = {
  id: 'dynamics-payload-gravity',
  title: '자코비안 전치와 추의 중력 토크',
  lead: '오른쪽이 +r, 위가 +z이며 관절의 양의 회전은 반시계 방향입니다. 어깨를 35°에 두고 팔꿈치각을 55° 너머로 올리면, 추를 버티는 팔꿈치 토크는 어느 쪽을 향하나요?',
  figure: `위팔 ${upper} m · 아래팔 ${lower} m · 말단의 점질량`,
  reading: "Jᵥ는 관절의 미소 회전을 말단 변위로 옮깁니다. 이 식에서 τg는 추의 무게를 버티려고 모터가 더하는 토크입니다.",
  math: String.raw`\begin{aligned}\delta\mathbf p &= J_v\,\delta\mathbf q,\quad \mathbf F_g=(0,-mg)^\mathsf T \\ \boldsymbol\tau_g &=-J_v^\mathsf T\mathbf F_g\end{aligned}`,
  code: 'force = np.array([0.0, -mass * 9.81])\nJv = jacobian(q)  # 행은 r, z 순서. q의 단위는 rad\ntau_hold = -(Jv.T @ force)',
  controls: [amount('shoulder', '어깨각 q₁', initialShoulder, -90, 90, '°'), elbowAngle(20),
    amount('mass', '말단의 추', payloadMass, 0, 1, 'kg', .05)],
  motion: {key: 'elbow', from: 20, to: 100, seconds: 5},
  compute({shoulder, elbow, mass}) {
    const result = payloadGravity(shoulder, elbow, mass);
    const elbowArm = result.arms[1];
    let note = '가상일 δW = Fg·δp를 관절 변위로 바꾸면 JᵥᵀFg가 중력 토크가 됩니다. 모터는 추의 중력 토크에 반대 방향으로 토크를 냅니다.';
    if (mass === 0) note = '추의 질량이 0이라 추로 인한 추가 토크가 없습니다. 링크 자체의 무게는 이 계산에서 제외합니다.';
    else if (Math.abs(elbowArm) < 1e-9) note = '중력 작용선이 팔꿈치 축을 지나 추로 인한 팔꿈치 토크가 0입니다. 추로 인한 어깨 토크는 어깨에서 작용선까지의 거리에 따라 달라집니다.';
    return {...result, metrics: [['어깨 보상 τg,₁', torque(result.compensation[0])],
      ['팔꿈치 보상 τg,₂', torque(result.compensation[1])]], note};
  },
  Visual: GravityVisual,
};

const inertiaPage = {
  id: 'dynamics-inertia-coupling',
  title: '관성행렬과 두 관절의 가속 결합',
  lead: '정지해 있던 팔에서 어깨는 그대로 두고 팔꿈치에만 각가속도를 줍니다. 자세를 접으면서 어깨 모터에 필요한 추가 토크를 편 자세와 비교해 보세요.',
  figure: '정지 상태에서 같은 팔꿈치 가속도를 주는 두 자세',
  reading: "M의 j번째 열은 j번째 관절에 단위 각가속도를 줄 때 필요한 관절 토크입니다. M₁₂의 부호를 두 자세에서 비교해 보세요.",
  math: String.raw`\begin{aligned}M(q_2) &= \begin{bmatrix} a+2b\cos q_2 & d+b\cos q_2\\ d+b\cos q_2 & d\end{bmatrix}\\ \boldsymbol\tau &= \boldsymbol\tau_g+M\ddot{\mathbf q}\quad(\dot{\mathbf q}=0)\end{aligned}`,
  code: 'c = b * np.cos(q2)  # q2 in radians\nM = np.array([[a + 2*c, d + c], [d + c, d]])\ndelta_tau = M @ np.array([0.0, elbow_accel])\ntau = gravity_hold + delta_tau',
  controls: [elbowAngle(70), amount('accel', '팔꿈치 각가속도 q̈₂', 8, -8, 8, 'rad/s²', .5)],
  motion: {key: 'elbow', from: 0, to: 150, seconds: 5},
  compute({elbow, accel}) {
    const matrix = massMatrix(elbow);
    const inertia = multiply(matrix, [0, accel]);
    const baseline = multiply(massMatrix(0), [0, accel]);
    let note = 'M₁₂가 팔꿈치 각가속도를 어깨 토크로 옮깁니다. 이 토크를 균일 링크와 추를 함께 버티는 중력 보상에 더합니다.';
    if (accel === 0) note = '두 관절의 각가속도가 모두 0이라 관성 토크가 0입니다. 이 자세에서는 링크와 추의 중력을 버티는 토크가 필요합니다.';
    else if (matrix[0][1] < 0) note = '팔을 크게 접으면 M₁₂가 음수가 되어 어깨의 추가 토크가 편 자세와 반대 방향을 향합니다. 팔꿈치의 M₂₂는 일정합니다.';
    return {matrix, inertia, baseline, metrics: [['결합 관성 M₁₂', `${signed(matrix[0][1], 4)} kg·m²`],
      ['어깨 추가 Δτ₁', torque(inertia[0])], ['팔꿈치 추가 Δτ₂', torque(inertia[1])]], note};
  },
  Visual: InertiaVisual,
};

const velocityPage = {
  id: 'dynamics-speed-coupling',
  title: '등속 회전의 코리올리·원심 토크',
  lead: '각가속도가 0인 순간을 봅니다. 팔꿈치 속도를 0으로 두고 어깨 속도의 부호를 바꿔 보세요. 상대 회전이 멈춘 팔꿈치에도 토크가 필요할까요?',
  figure: '중력을 보상한 상태에서 관절속도만으로 생기는 토크',
  reading: "운동방정식 τ = Mq̈ + h + τg에서 h만 남겨 봅니다. b는 링크 길이와 질량으로 정해지는 상수이고 T는 운동에너지입니다.",
  math: String.raw`\begin{aligned}\mathbf h &= b\sin q_2\begin{bmatrix}-\dot q_2(2\dot q_1+\dot q_2)\\ \dot q_1^2\end{bmatrix} \\ \dot T &= \dot{\mathbf q}^{\mathsf T}\mathbf h\quad(\ddot{\mathbf q}=0)\end{aligned}`,
  code: 'b = (m2 / 2 + mass_tip) * l1 * l2\na = b * np.sin(q2)  # q2 in radians\nh = a * np.array([-w2 * (2*w1 + w2), w1*w1])\npower = qdot @ h',
  controls: [elbowAngle(60), amount('w1', '어깨 각속도 q̇₁', 2, -3, 3, 'rad/s', .25),
    amount('w2', '팔꿈치 각속도 q̇₂', 1, -3, 3, 'rad/s', .25)],
  motion: {key: 'w1', from: 3, to: -3, seconds: 6},
  compute({elbow, w1, w2}) {
    const result = velocityTerms(elbow, [w1, w2]);
    let note = 'q₂가 변하면 관성행렬도 바뀝니다. 각속도가 일정할 때 속도항의 일률은 운동에너지의 시간 변화율과 같습니다.';
    if (elbow === 0 || (w1 === 0 && w2 === 0)) note = '이 순간에는 속도항이 0입니다. 속도항은 팔꿈치각의 sin q₂와 관절속도의 곱에 비례합니다.';
    else if (w2 === 0) note = '팔꿈치가 상대 회전하지 않아도 어깨 회전의 원심항이 팔꿈치 모터에 걸립니다. 팔꿈치 속도가 0이라 이 토크의 일률은 0입니다.';
    return {...result, metrics: [['어깨 속도항 h₁', torque(result.torque[0])],
      ['팔꿈치 속도항 h₂', torque(result.torque[1])]], note};
  },
  Visual: VelocityVisual,
};

export default [gravityPage, inertiaPage, velocityPage];
