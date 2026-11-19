import React from 'react';
import {
  axes, attitudeError, composeAttitude, deg, exampleJoints, jacobianColumn,
  maxSteps, rad, spatialFK, toolOffset, tracePoseIK, turn, vec,
} from './pose-model.js';

const blue = '#9ac5ff';
const rust = '#ffc19f';
const green = '#8be9cb';
const muted = '#a8b7cb';
const faint = '#44556d';
const axisColors = [rust, green, blue];

const distance = (value, places = 1) => (value * 1000).toFixed(places);
const tuple = (v, factor = 1, decimals = 2) =>
  v.toArray().map(value => (value * factor).toFixed(decimals).replace(/^-0(?=\.0+$)/, '0')).join(', ');

const projection = (originX, originY, scale) => (v) => [
  originX + scale * (0.82 * v.x - 0.57 * v.y),
  originY + scale * (0.23 * v.x + 0.34 * v.y - 0.91 * v.z),
];

function Canvas({ label, children }) {
  return <svg viewBox="0 0 780 365" width="100%" height="100%" role="img" aria-label={label}
    style={{ display: 'block', fontFamily: 'inherit', fontVariantNumeric: 'tabular-nums' }}>
    {children}
  </svg>;
}

function Text({ x, y, color = muted, size = 16, anchor = 'start', children }) {
  return <text x={x} y={y} fill={color} textAnchor={anchor} fontSize={size}>{children}</text>;
}

function Segment({ start, end, color, width = 2, dash, arrow = false }) {
  const [x, y] = end;
  const dx = x - start[0];
  const dy = y - start[1];
  const length = Math.hypot(dx, dy);
  const ux = dx / (length || 1);
  const uy = dy / (length || 1);
  return <g>
    <line x1={start[0]} y1={start[1]} x2={x} y2={y} stroke={color} strokeWidth={width}
      strokeDasharray={dash} strokeLinecap="round" />
    {arrow && length > 8 && <path fill={color} d={`M ${x} ${y}
      l ${-9 * ux + 4 * uy} ${-9 * uy - 4 * ux}
      l ${-8 * uy} ${8 * ux} Z`} />}
  </g>;
}

function Triad({ rotation, origin, project, size, labels = [], dashed = false, color }) {
  return <g>
    {axes.map((axis, i) => {
      const start = project(origin);
      const end = project(axis.clone().applyQuaternion(rotation).multiplyScalar(size).add(origin));
      return <g key={i}>
        <Segment start={start} end={end} color={color ?? axisColors[i]} width={dashed ? 2 : 3}
          dash={dashed ? '3 5' : undefined} arrow />
        {labels[i] && <Text x={end[0] + (end[0] > start[0] ? 11 : -11)} y={end[1] - 7}
          color={color ?? axisColors[i]} size={15} anchor={end[0] > start[0] ? 'start' : 'end'}>{labels[i]}</Text>}
      </g>;
    })}
  </g>;
}

function Divider({ x }) {
  return <line x1={x} x2={x} y1={34} y2={331} stroke={faint} strokeOpacity={0.7} />;
}

function CompositionVisual({ data }) {
  return <Canvas label="이동 y축과 고정 y축을 적용한 두 자세">
    <Divider x={390} />
    {[
      { title: '이동축 회전', subtitle: '두 번째 회전축 · 첫 회전 뒤의 y₁', rotation: data.intrinsic, x: 195, axis: data.localAxis },
      { title: '고정축 회전', subtitle: '두 번째 회전축 · 베이스 y₀', rotation: data.extrinsic, x: 585, axis: axes[1] },
    ].map(({ title, subtitle, rotation, x, axis }) => {
      const project = projection(x, 199, 112);
      return <g key={title}>
        <Text x={x} y={51} anchor="middle" color={blue} size={21}>{title}</Text>
        <Text x={x} y={79} anchor="middle">{subtitle}</Text>
        <Segment start={project(axis.clone().multiplyScalar(-1.15))}
          end={project(axis.clone().multiplyScalar(1.15))} color="#64b8ac" width={2.5} dash="8 5" />
        <Triad rotation={data.first} origin={vec()} project={project} size={0.72} dashed color="#74869d" />
        <Triad rotation={rotation} origin={vec()} project={project} size={1} labels={['x₂', 'y₂', 'z₂']} />
        <circle cx={x} cy={199} r={4} fill="#e5efff" />
      </g>;
    })}
    <Segment start={[191, 321]} end={[228, 321]} color="#74869d" dash="3 5" />
    <Text x={240} y={326}>첫 회전 뒤</Text>
    <Segment start={[352, 321]} end={[389, 321]} color="#64b8ac" dash="8 5" />
    <Text x={401} y={326}>두 번째 회전축</Text>
    <Segment start={[544, 321]} end={[581, 321]} color={blue} arrow />
    <Text x={593} y={326}>최종 자세</Text>
  </Canvas>;
}

const polar = (heading, radius) => [210 + radius * Math.cos(rad(heading)), 179 - radius * Math.sin(rad(heading))];

function HeadingVisual({ values, data }) {
  const startAngle = values.current;
  const targetAngle = values.target;
  const [x, y] = polar(startAngle, 85);
  const [u, v] = polar(startAngle + data.shortAngle, 85);
  const arc = `M ${x} ${y} A 85 85 0 0 ${data.shortAngle < 0 ? 1 : 0} ${u} ${v}`;
  return <Canvas label="베이스 XY 평면의 두 방향, 최단 회전 호와 각도 비교">
    <Divider x={400} />
    <Text x={210} y={39} anchor="middle" size={17}>베이스 XY 평면 · +z 방향에서 봄</Text>
    <circle cx={210} cy={179} r={105} fill="none" stroke={faint} />
    <Segment start={[88, 179]} end={[334, 179]} color={faint} arrow />
    <Segment start={[210, 300]} end={[210, 57]} color={faint} arrow />
    <Text x={342} y={184}>+x</Text>
    <Text x={222} y={65}>+y</Text>
    {Math.abs(data.shortAngle) > 0.01 && <path d={arc} fill="none" stroke={green} strokeWidth={6} />}
    <Segment start={[210, 179]} end={polar(targetAngle, 98)} color={rust} dash="5 4" arrow />
    <Segment start={[210, 179]} end={polar(startAngle, 116)} color={blue} arrow />
    <circle cx={210} cy={179} r={4} fill="#e5efff" />
    <Segment start={[74, 319]} end={[99, 319]} color={blue} arrow />
    <Text x={110} y={324}>현재</Text>
    <Segment start={[164, 319]} end={[189, 319]} color={rust} dash="4 3" />
    <Text x={200} y={324}>목표</Text>
    <Segment start={[254, 319]} end={[279, 319]} color={green} width={5} />
    <Text x={290} y={324}>최단 호</Text>
    {[
      { name: '표기 각도를 뺀 값', value: data.rawAngle, color: rust, y: 119 },
      { name: '상대회전의 회전벡터 z 성분', value: data.shortAngle, color: green, y: 213 },
    ].map(({ name, value, color, y: row }) => <g key={name}>
      <Text x={446} y={row - 20} size={17}>{name}</Text>
      <Text x={729} y={row - 20} color={color} anchor="end" size={21}>{value.toFixed(0)}°</Text>
      <rect x={446} y={row} width={283} height={9} rx={4.5} fill="#253247" />
      <rect x={446} y={row} width={Math.abs(value) / 360 * 283} height={9} rx={4.5} fill={color} />
    </g>)}
    <Text x={446} y={260} size={14}>막대 길이는 절댓값 · 최대 360°</Text>
  </Canvas>;
}

function Arm({ pose, project, ghost = false }) {
  const points = [...pose.origins.slice(0, 3), pose.wrist, pose.position].map(project);
  return <g>
    {points.slice(1).map((p, i) => <Segment key={i} start={points[i]} end={p}
      color={ghost ? '#d7a688' : i === 3 ? green : '#72849b'} width={ghost ? 2.5 : 10}
      dash={ghost ? '4 6' : undefined} />)}
    {points.slice(0, -1).map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy}
      r={ghost ? 3 : 6} fill={ghost ? rust : '#d7e8ff'} />)}
    <circle cx={points[4][0]} cy={points[4][1]} r={ghost ? 5 : 5.5} fill={ghost ? 'none' : green}
      stroke={ghost ? rust : '#d2fff3'} strokeWidth={2} />
  </g>;
}

function JacobianVisual({ values, data }) {
  const project = projection(131, 273, 304);
  const { pose, column, origin } = data;
  const tip = project(pose.position);
  return <Canvas label="선택 관절의 축, TCP까지의 팔 벡터와 TCP 선속도">
    <Divider x={414} />
    <Text x={45} y={46} size={17}>6R 교육용 모델 · Z–Y–Y–X–Y–X</Text>
    <Text x={45} y={320} size={13}>J1–J6 = (28, −32, 57, 31, −36, 18)°</Text>
    <Text x={45} y={343} size={13}>베이스 높이 240 mm · 링크 360, 300 mm</Text>
    <Arm pose={pose} project={project} />
    <Triad rotation={turn(0, 0)} origin={vec()} project={project} size={0.18} labels={['x₀', 'y₀', 'z₀']} />
    <Segment start={project(origin)} end={tip} color={muted} dash="4 5" arrow />
    <Segment start={project(origin.clone().addScaledVector(column.angular, -0.13))}
      end={project(origin.clone().addScaledVector(column.angular, 0.20))} color={blue} width={3} arrow />
    <Segment start={tip} end={project(pose.position.clone().addScaledVector(column.linear, 0.33))}
      color={rust} width={3} arrow />
    <circle cx={project(origin)[0]} cy={project(origin)[1]} r={4} fill={blue} />
    <Text x={tip[0] + 13} y={tip[1] - 13} color={green}>TCP</Text>
    <Text x={439} y={59} size={20} color="#e5efff">J{values.joint} 열 · 베이스 성분 (x, y, z)</Text>
    {[
      { y: 105, color: blue, label: '관절축 aᵢ · 단위 벡터', value: `(${tuple(column.angular)})` },
      { y: 182, color: muted, label: '축 위의 점에서 TCP까지 rᵢ', value: `(${tuple(column.arm)}) m`, dash: '3 4' },
      { y: 259, color: rust, label: 'TCP 선속도 열 aᵢ × rᵢ', value: `(${tuple(column.linear)}) m/rad` },
    ].map(({ y, color, label, value, dash }) => <g key={label}>
      <Segment start={[440, y - 5]} end={[468, y - 5]} color={color} dash={dash} arrow />
      <Text x={479} y={y} color={color}>{label}</Text>
      <Text x={479} y={y + 29} color="#e5efff" size={20}>{value}</Text>
    </g>)}
  </Canvas>;
}

const residualY = (value) => 53 + 35 * (3 - Math.log10(Math.max(0.001, value)));

function IKVisual({ values, data }) {
  const project = projection(150, 270, 296);
  const xAt = iteration => 468 + 260 * iteration / maxSteps;
  const { target, sample, history } = data;
  const cursorX = xAt(Math.round(values.iteration));
  const series = [
    { color: blue, label: '위치', x: 464, error: item => item.errorP.length() * 1000 },
    { color: rust, label: '자세 × ℓ', x: 564, error: item => item.errorR.length() * values.length * 1000 },
  ];
  return <Canvas label="현재 6축 자세와 목표 자세, 반복별 위치 및 자세 오차">
    <Divider x={412} />
    <Text x={48} y={44}>베이스 기준 · TCP 좌표축 표시</Text>
    <Arm pose={target} project={project} ghost />
    <Arm pose={sample.pose} project={project} />
    <Triad rotation={target.rotation} origin={target.position} project={project} size={0.13} dashed color={rust} />
    <Triad rotation={sample.pose.rotation} origin={sample.pose.position} project={project} size={0.11} />
    <Segment start={[50, 322]} end={[78, 322]} color="#72849b" width={5} />
    <Text x={89} y={327}>현재</Text>
    <Segment start={[149, 322]} end={[177, 322]} color={rust} dash="4 5" />
    <Text x={188} y={327}>목표 링크·축</Text>
    <Text x={441} y={28}>오차 (mm 환산 · 로그 눈금)</Text>
    {[1000, 10, 0.1, 0.001].map(value => {
      const y = residualY(value);
      return <g key={value}>
        <Text x={458} y={y + 5} anchor="end" size={13}>{value}</Text>
        <line x1={468} x2={728} y1={y} y2={y} stroke={faint} />
      </g>;
    })}
    {[0, 8, 16, 24, 32].map(value => <Text key={value} x={xAt(value)} y={285} anchor="middle" size={13}>{value}</Text>)}
    <Text x={728} y={310} anchor="end" size={14}>반복</Text>
    <line x1={cursorX} x2={cursorX} y1={53} y2={263} stroke={muted} strokeDasharray="3 5" />
    {series.map(({ color, label, x, error }, i) => <g key={label}>
      <polyline fill="none" stroke={color} strokeWidth={2.5} strokeDasharray={i ? '5 4' : undefined}
        points={history.map((sample, j) => `${xAt(j)},${residualY(error(sample))}`).join(' ')} />
      <circle cx={cursorX} cy={residualY(error(sample))} r={i ? 5 : 3} fill={i ? 'none' : color} stroke={color} strokeWidth={2} />
      <Segment start={[x, 330]} end={[x + 25, 330]} color={color} dash={i ? '4 4' : undefined} />
      <Text x={x + 34} y={335} size={14}>{label}</Text>
    </g>)}
    <Text x={699} y={335} size={13} anchor="middle">표시 하한 0.001</Text>
  </Canvas>;
}

export default [
  {
    id: 'rotation-composition',
    title: '고정축 회전과 이동축 회전',
    lead: '처음에는 두 프레임을 베이스 z축으로 돌립니다. 같은 각도로 두 번째 회전을 가했을 때, 첫 회전 뒤의 y축과 베이스 y축 중 어느 축을 쓰는지 그림에서 비교해 보세요.',
    figure: '두 프레임의 두 번째 회전축',
    reading: "회전행렬의 세 열은 베이스에서 본 로컬 x, y, z축입니다. 두 번째 회전행렬을 곱하는 순서에 따라 회전축이 달라집니다.",
    math: String.raw`\begin{aligned}R_{\rm local}&=R_z(\alpha)R_y(\beta)\\R_{\rm fixed}&=R_y(\beta)R_z(\alpha)\end{aligned}`,
    code: 'R1 = Rz(yaw)\nR_local = R1 @ Ry(pitch)\nR_fixed = Ry(pitch) @ R1',
    controls: [
      { key: 'yaw', label: '첫 회전 α · z₀', initial: 52, min: -90, max: 90, step: 1, unit: '°' },
      { key: 'pitch', label: '두 번째 회전 β', initial: 38, min: -75, max: 75, step: 1, unit: '°' },
    ],
    compute({ yaw, pitch }) {
      const data = composeAttitude(yaw, pitch);
      const separation = deg(attitudeError(data.intrinsic, data.extrinsic).length());
      return {
        ...data,
        metrics: [['이동 y축 · 베이스 성분', `(${tuple(data.localAxis)})`], ['두 최종 자세의 상대각', `${separation.toFixed(1)}°`]],
        note: separation < 1e-6
          ? '두 회전 중 하나가 0°이면 최종 자세가 같습니다. 두 각도를 모두 바꾸고 다시 비교해 보세요.'
          : '회전행렬은 로컬 좌표를 베이스 좌표로 옮깁니다. 이동축 회전은 기존 행렬 오른쪽에, 고정축 회전은 왼쪽에 곱합니다.',
      };
    },
    Visual: CompositionVisual,
  },
  {
    id: 'relative-rotation',
    title: '상대회전에서 자세 오차 구하기',
    lead: '현재 +179°, 목표 −179°는 그림에서 거의 겹칩니다. 목표각을 바꾸면서 각도 표기의 차와 TCP가 실제로 돌아야 하는 각도를 비교해 보세요.',
    figure: '각도 표기 경계와 최단 회전',
    reading: "R의 전치는 현재 회전을 되돌립니다. Log와 ∨를 적용한 회전벡터의 방향은 회전축, 길이는 회전각(rad)입니다.",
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
          ? '180°에서는 같은 목표를 향하는 두 반회전이 있습니다. 이 지점에서 최단 회전벡터의 부호는 유일하지 않습니다.'
          : '회전벡터는 단위 회전축에 최단 회전각(rad)을 곱한 값입니다. R에 왼쪽에서 상대회전을 곱하므로 회전축은 베이스 좌표로 표현합니다.',
      };
    },
    Visual: HeadingVisual,
  },
  {
    id: 'spatial-jacobian',
    title: 'TCP 기하 자코비안의 한 열 읽기',
    lead: '관절 하나만 1 rad/s로 돌리면 TCP는 순간적으로 어느 방향으로 움직일까요? J6을 고르고 손목 중심부터 공구 끝점(TCP)까지의 거리를 바꿔 보세요.',
    figure: '관절 축과 레버암이 만드는 TCP 속도',
    reading: "aᵢ는 베이스에서 본 관절축의 단위벡터입니다. 축 위의 점 oᵢ에서 TCP까지 그은 rᵢ와 외적하면 선속도 항이 나옵니다.",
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
          ? '이 모델에서 J4–J6의 축은 손목 중심에서 만납니다. TCP가 그 점에 있으면 세 관절 모두 TCP 위치를 바꾸지 않고 자세만 바꿉니다.'
          : '이 자코비안의 위 세 행은 TCP 선속도, 아래 세 행은 각속도입니다. 각 열에 그 관절의 속도(rad/s)를 곱하고 합하면 베이스 기준 TCP 속도가 나옵니다.',
      };
    },
    Visual: JacobianVisual,
  },
  {
    id: 'six-axis-pose-ik',
    title: '감쇠 최소제곱으로 6축 자세 맞추기',
    lead: '앞 장의 6R 모델로 같은 목표 자세를 맞춥니다. 반복을 끝까지 옮긴 뒤 초기 자세를 바꾸고, TCP 오차와 팔꿈치각 J3를 비교해 보세요.',
    figure: '초기 관절각에서 목표 TCP까지의 반복',
    reading: "위치 오차(m)와 회전 오차(rad)를 함께 줄이기 위해 환산 길이 ℓ을 씁니다. ℓ을 키우면 같은 회전 오차가 목적함수에서 더 큰 비중을 차지합니다.",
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
          ? '펼친 자세에서는 J4와 J6의 회전축이 일치합니다. 감쇠항을 더하면 이 시작점에서도 연립방정식을 풀 수 있습니다.'
          : '위치 오차 eₚ는 목표점에서 현재 TCP를 뺀 벡터입니다. ℓ으로 자세 오차를 길이로 환산하고, 매 반복 관절각 증가량의 벡터 크기를 20°로 제한합니다.',
      };
    },
    Visual: IKVisual,
  },
];
