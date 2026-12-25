import React from 'react';
import {elbowRange, format, forward, inverse, lower, radians, shoulderHeight, shoulderRange, upper} from '../kinematics.js';
import {RobotScene} from '../robot-scene.jsx';
import {
  iterationLimit, multiply, planarJacobian, solveDamped, spatialInverse, velocityEllipse,
} from './inverse-model.js';

const blue = '#7fb8ff';
const rust = '#ff9f6b';
const green = '#5fdcb0';
const muted = '#b6b5b2';
const axis = '#63625f';
const background = '#141413';

function plane(cx, cy, scale) {
  return (x, y) => [cx + x * scale, cy - y * scale];
}

function Segment({from, to, ...props}) {
  return <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} {...props}/>;
}

function Label({at, children, fill = muted, ...props}) {
  return <text x={at[0]} y={at[1]} fill={fill} fontSize="15" {...props}>{children}</text>;
}

function Axes({map, radius, labels}) {
  return <g>
    <Segment from={map(-radius, 0)} to={map(radius, 0)} stroke={axis}/>
    <Segment from={map(0, -radius)} to={map(0, radius)} stroke={axis}/>
    <Label at={map(radius * 0.86, -radius * 0.13)}>{labels[0]}</Label>
    <Label at={map(radius * 0.07, radius * 0.91)}>{labels[1]}</Label>
  </g>;
}

function Target({at}) {
  return <g transform={`translate(${at.join(' ')})`} stroke={rust} fill={background} strokeWidth="2">
    <circle r="7"/><path d="M -11 0 H 11 M 0 -11 V 11"/>
  </g>;
}

function Arm({angles, map, color = blue, dash, opacity = 1}) {
  const points = forward([0, angles[1], angles[2]]).points.map(([r, , z]) => map(r, z - shoulderHeight));
  return <g opacity={opacity} stroke={color}>
    <polyline points={points.map(p => p.join(',')).join(' ')} fill="none" strokeWidth="5"
      strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dash}/>
    {points.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={i === 2 ? 4 : 6}
      fill={background} strokeWidth="2"/>)}
  </g>;
}

function Legend({x, y, color, dash, children}) {
  return <g>
    <Segment from={[x, y - 5]} to={[x + 24, y - 5]} stroke={color} strokeWidth="3" strokeDasharray={dash}/>
    <Label at={[x + 35, y]}>{children}</Label>
  </g>;
}

function RobotAndPlot({children, label, ...scene}) {
  return <div className="ik-visual">
    <div className="ik-robot">
      <RobotScene {...scene}/>
      <p className="ik-robot-label">{label}</p>
    </div>
    {children}
  </div>;
}

function SolutionVisual({solutions, target, yaw = 0, children}) {
  const [primary, alternate] = solutions;
  const label = alternate ? '고리 · 목표점　점선 · 두 번째 해' : primary ? '고리 · 목표점' : '고리 · 해가 없는 목표점';
  return <RobotAndPlot q={primary?.angles ?? [yaw, 0, 0]} showArm={Boolean(primary)}
    alternative={alternate?.angles} target={target} label={label}>{children}</RobotAndPlot>;
}

function GeometryVisual({values, data}) {
  const map = plane(175, 154, 180);
  const target = map(values.r, values.z - shoulderHeight);
  const plot = <svg viewBox="0 0 350 390" role="img"
    aria-label="평면 2링크 팔의 기하학적 작업영역과 팔꿈치 방향별 자세">
    <circle cx="175" cy="154" r={180 * (upper + lower)} fill="#32312e" stroke={axis}/>
    <circle cx="175" cy="154" r={180 * Math.abs(upper - lower)} fill={background} stroke={axis}/>
    <Axes map={map} radius={0.72} labels={['r (m)', 'z − h (m)']}/>
    <Segment from={map(0, 0)} to={target} stroke={rust} strokeDasharray="3 5"/>
    {data.solutions.map(({angles, valid}, i) => <Arm key={i} angles={angles} map={map}
      color={i === 0 ? blue : green} dash={i === 0 ? undefined : '8 6'} opacity={valid ? 1 : 0.48}/>)}
    <Target at={target}/>
    <Label at={[175, 311]} fill={blue} textAnchor="middle">기하학적 거리 범위 · 0.05 ≤ d ≤ 0.59 m</Label>
    <Legend x={18} y={339} color={blue}>팔꿈치각 ≥ 0</Legend>
    <Legend x={185} y={339} color={green} dash="8 6">팔꿈치각 &lt; 0</Legend>
    <Legend x={18} y={366} color={rust} dash="3 5">목표 거리 d</Legend>
    <Label at={[185, 366]}>흐린 선 · 관절 한계 초과</Label>
  </svg>;
  return <SolutionVisual solutions={data.solutions} target={{x: values.r, y: 0, z: values.z}}>{plot}</SolutionVisual>;
}

const goalSlider = (key, label, initial, min = -0.68, max = 0.68) => ({
  key, label, initial, min, max, step: 0.01, unit: 'm',
});
const goalStatus = {
  reachable: '도달 가능', limited: '관절 한계 초과', near: '최소 거리 미만', far: '최대 거리 초과',
};
const degrees = angle => `${format(angle, 1)}°`;

const geometry = {
  id: 'ik-two-branches',
  title: '평면 역기구학과 두 팔꿈치 해',
  purpose: '같은 부품도 팔꿈치를 위로 또는 아래로 굽혀 집습니다. 관절 한계 안에 드는 쪽을 고릅니다.',
  lead: '목표를 어깨 쪽으로 당겨 보세요. 두 자세는 언제 사라지나요?',
  figure: '기하학적 작업영역과 팔꿈치 해',
  reading: 'd는 어깨에서 목표까지, h는 어깨 높이입니다. 삼각형에서 q₂를 먼저 구합니다.',
    field: '로봇마다 팔꿈치 위·아래를 고르는 configuration 설정이 따로 있습니다.',
  math: String.raw`\begin{aligned}q_2 &= \pm\arccos\frac{d^2-l_1^2-l_2^2}{2l_1l_2}\\ q_1 &= \operatorname{atan2}(z-h,r)-\operatorname{atan2}(l_2\sin q_2,l_1+l_2\cos q_2)\end{aligned}`,
  code: [
    'd = np.hypot(r, z - h)',
    'c = (d*d - l1*l1 - l2*l2) / (2*l1*l2)',
    'if -1 <= c <= 1:',
    '    q2 = np.array([1, -1]) * np.arccos(c)',
  ].join('\n'),
  controls: [goalSlider('r', '목표 수평 좌표', 0.37), goalSlider('z', '목표 높이', 0.45, -0.19, 1.09)],
  motion: {key: 'r', from: 0.63, to: 0, seconds: 5},
  compute({r, z}) {
    const {distance, status, solutions} = inverse({r, z});
    const valid = solutions.filter(solution => solution.valid).length;
    const note = {
      reachable: solutions.length === 1 ? '팔을 완전히 펴면 두 자세가 하나로 겹칩니다.' : '같은 목표에 닿는 자세가 두 가지입니다.',
      limited: `길이는 닿지만 관절 한계에 걸려 두 자세 모두 쓸 수 없습니다.`,
      near: '목표가 어깨에 너무 가까워 팔을 그만큼 접을 수 없습니다.',
      far: '팔을 다 펴도 닿지 않습니다.',
    }[status];
    return {metrics: [['어깨에서 목표까지', `${format(distance)} m`],
      ['기하 해 · 허용 해', `${solutions.length}개 · ${valid}개`], ['판정', goalStatus[status]]], note, solutions};
  },
  Visual: GeometryVisual,
};

function SpatialVisual({values, data}) {
  const {x, y, z} = values;
  const top = plane(175, 189, 171);
  const side = plane(536, 189, 171);
  const yaw = data.plane.yaw * radians;
  const reach = 0.68;
  const plot = <svg viewBox="0 0 730 360" role="img" aria-label="수평 투영과 선택된 베이스각에서의 수직 단면">
    <Label at={[175, 26]} fill={blue} textAnchor="middle">위에서 본 수평 투영</Label>
    <Label at={[536, 26]} fill={blue} textAnchor="middle">선택한 베이스각의 수직 단면</Label>
    <Segment from={[355, 34]} to={[355, 322]} stroke={axis}/>
    <Axes map={top} radius={0.79} labels={['x (m)', 'y (m)']}/>
    <Axes map={side} radius={0.79} labels={['r (m)', 'z − h (m)']}/>
    {!data.onAxis && <Segment from={top(0, 0)} to={top(reach * Math.cos(yaw), reach * Math.sin(yaw))}
      stroke={blue} strokeWidth="2" strokeDasharray="7 5" markerEnd="url(#yaw-direction)"/>}
    <defs>
      <marker id="yaw-direction" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 Z" fill={blue}/>
      </marker>
    </defs>
    {data.plane.solutions.map(({angles, valid}, i) => <Arm key={i} angles={angles} map={side}
      color={i === 0 ? blue : green} dash={i === 0 ? undefined : '8 6'} opacity={valid ? 1 : 0.48}/>)}
    <Target at={top(x, y)}/>
    <Target at={side(data.plane.r, z - shoulderHeight)}/>
    <Legend x={110} y={348} color={blue} dash="7 5">베이스 정면</Legend>
    <Legend x={402} y={348} color={blue}>팔꿈치각 ≥ 0</Legend>
    <Legend x={554} y={348} color={green} dash="8 6">팔꿈치각 &lt; 0</Legend>
  </svg>;
  return <SolutionVisual solutions={data.plane.solutions} yaw={data.plane.yaw} target={{x, y, z}}>{plot}</SolutionVisual>;
}

const spatial = {
  id: 'ik-position-3d',
  title: '3축 위치 역기구학과 베이스각',
  purpose: '카메라가 준 위치를 베이스, 어깨, 팔꿈치의 목표각 셋으로 바꿉니다.',
  lead: '베이스 정면을 반대 방향으로 바꿔 보세요. 같은 점에 닿나요?',
  figure: '수평 투영으로 정한 베이스 방향과 팔의 수직 단면',
  reading: 'φ는 목표의 방위각입니다. 베이스를 반 바퀴 돌리고 r의 부호를 바꿔도 같은 점입니다.',
    field: '해가 여럿이면 지금 자세에서 가장 덜 움직이는 해를 고릅니다.',
  math: String.raw`\begin{aligned}\rho&=\sqrt{x^2+y^2},\quad \phi=\operatorname{atan2}(y,x)\quad(\rho>0)\\ (\psi,r)&=(\phi,\rho)\quad\text{or}\quad(\phi+\pi,-\rho)\end{aligned}`,
  code: [
    'rho = np.hypot(x, y)',
    'phi = np.arctan2(y, x) if rho > 0 else 0',
    'planes = [(phi, rho)]',
    'if rho > 0: planes.append((phi + np.pi, -rho))',
  ].join('\n'),
  controls: [
    goalSlider('x', '목표 x', 0.35, -0.55, 0.55), goalSlider('y', '목표 y', 0.20, -0.55, 0.55),
    goalSlider('z', '목표 높이', 0.55, -0.19, 1.09),
    {key: 'direction', label: '베이스 정면', initial: 'toward', options: [['toward', '목표 방향'], ['away', '반대 방향']]},
  ],
  compute({x, y, z, direction}) {
    const {planes, onAxis} = spatialInverse(x, y, z);
    const plane = planes[direction === 'away' && !onAxis ? 1 : 0];
    const totalValid = planes.flatMap(item => item.solutions).filter(solution => solution.valid).length;
    const notes = {
      near: '목표가 어깨에 너무 가까워 팔을 그만큼 접을 수 없습니다.',
      far: '팔을 다 펴도 닿지 않습니다.',
      limited: totalValid ? '이 방향은 관절 한계를 넘습니다. 반대 방향으로는 닿습니다.'
        : '길이는 닿지만 관절 한계를 만족하는 자세가 없습니다.',
      reachable: direction === 'away' ? '베이스가 반대를 봐서 r이 음수입니다. 팔을 뒤로 젖혀 닿습니다.'
        : '베이스가 목표를 봐서 r이 양수입니다.',
    };
    const note = onAxis
      ? `목표가 회전축 위에 있어 베이스각은 아무 값이나 됩니다.`
      : notes[plane.status];
    return {plane, onAxis, metrics: [['베이스각', onAxis ? '임의' : degrees(plane.yaw)],
      ['단면 수평 좌표', `${format(plane.r)} m`], ['선택 방향 판정', goalStatus[plane.status]]], note};
  },
  Visual: SpatialVisual,
};

function VelocityVisual({values, data}) {
  const input = plane(330, 163, 81);
  const output = plane(625, 163, 164);
  const [radial, vertical] = data.velocity;
  const direction = angle => [Math.cos(angle * radians), Math.sin(angle * radians)];
  const tip = input(...data.qdot);
  const sum = output(...data.velocity);
  const jointOne = output(...data.first);
  const path = (map, matrix, end) => {
    const n = Math.max(1, Math.ceil(end / 3));
    return Array.from({length:n + 1}, (_, i) => {
      const v = direction(end * i / n);
      return map(...(matrix ? multiply(matrix, v) : v)).join(',');
    }).join(' ');
  };
  function arrow(from, to, color, dash) {
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 1) return null;
    return <Segment from={from} to={to} stroke={color} strokeWidth="2.8" strokeDasharray={dash}
      markerEnd={'url(#jac-arrow-' + color.slice(1) + ')'}/>;
  }
  function axes(x, y, reach, xLabel, yLabel) {
    return <g stroke={axis}>
      <path d={'M '+(x-reach)+' '+y+'h'+reach*2+' M '+x+' '+(y+reach)+'v'+(-2*reach)} fill="none"/>
      <Label at={[x+reach-2,y+17]} stroke="none" textAnchor="end">{xLabel}</Label>
      <Label at={[x+6,y-reach+9]} stroke="none">{yLabel}</Label>
    </g>;
  }
  const plot = <svg viewBox="215 0 585 324" role="img"
    aria-label={'관절속도 단위원과 팔 끝 속도 타원. 현재 가능한 독립 속도 방향 '+data.ellipse.rank+'개.'}>
    <defs>{[blue,green,rust].map(color => <marker key={color} id={'jac-arrow-'+color.slice(1)}
      viewBox="0 0 8 8" refX="7" refY="4" markerWidth="4" markerHeight="4" orient="auto">
      <path d="M0 0 8 4 0 8 2 4Z" fill={color}/></marker>)}</defs>
    <path d="M453 16v134 M453 199v75 M228 280h549" stroke="#42413e" fill="none"/>
    {[[330,'관절속도 (rad/s)'],[625,'팔 끝 속도 (m/s)']].map(([x,s]) =>
      <Label key={s} at={[x,32]} textAnchor="middle" fill="#efeeeb" fontWeight="650" fontSize="17">{s}</Label>)}

    {axes(330,163,101,'q̇₁','q̇₂')}
    <circle cx="330" cy="163" r="81" stroke="#787774" strokeDasharray="3 4" fill="none"/>
    <polyline points={path(input,null,values.alpha)} fill="none" stroke={rust} strokeWidth="2.7"/>
    {arrow(input(0,0), input(data.qdot[0],0), blue)}
    {arrow(input(data.qdot[0],0), tip, green, '6 3')}
    <Segment from={input(0,0)} to={tip} stroke={rust} strokeWidth="1.9"/>
    <circle cx={tip[0]} cy={tip[1]} r="5" fill={rust} stroke={background} strokeWidth="1.8"/>
    <Label at={[453,169]} fill="#e5e4e1" textAnchor="middle">J</Label>
    <path d="M438 179h32m-6-5 6 5-6 5" stroke="#a5a4a1" fill="none"/>

    {axes(625,163,110,'ṙ','ż')}
    <polyline points={path(output,data.J,360)} fill="none" stroke="#858481" strokeDasharray="3 4" strokeWidth="1.4"/>
    <polyline points={path(output,data.J,values.alpha)} fill="none" stroke={rust} strokeWidth="2.8"/>
    {arrow(output(0,0),jointOne,blue)}
    {arrow(jointOne,sum,green,'6 3')}
    <Segment from={output(0,0)} to={sum} stroke={rust} strokeWidth="1.6" strokeDasharray="2 4"/>
    <circle cx={sum[0]} cy={sum[1]} r="5" fill={rust} stroke={background} strokeWidth="1.8"/>
    <Label at={[330,307]} textAnchor="middle">{'입력 방향 α = '+values.alpha+'°'}</Label>
    <Legend x={478} y={308} color={blue}>어깨 성분</Legend>
    <Legend x={596} y={308} color={green} dash="6 3">팔꿈치 성분</Legend>
    <circle cx="735" cy="303" r="4" fill={rust}/><Label at={[747,308]}>합</Label>
  </svg>;
  return <RobotAndPlot q={[0, values.shoulder, values.elbow]} velocity={[radial, 0, vertical]}
    label="주황 화살표 · 팔 끝 속도">
    {plot}
  </RobotAndPlot>;
}

const differential = {
  id: 'ik-velocity-jacobian',
  title: '자코비안은 속도 원을 어떻게 바꿀까?',
  purpose: '공구를 일정한 속도로 밀 때, 지금 자세에서 낼 수 있는 속도의 방향과 크기를 봅니다.',
  lead: '‘팔 펴기’를 눌러 보세요. 타원이 선이 되면 어느 방향으로 못 움직이나요?',
  figure: '관절속도 한 바퀴가 만드는 팔 끝 속도의 자취',
  reading: 'J의 열 하나는 그 관절만 1 rad/s로 돌릴 때의 팔 끝 속도입니다.',
    field: 'MoveIt Servo는 특이점에 가까워지면 속도를 줄이거나 멈춥니다.',
  math: String.raw`\begin{aligned}\dot{\mathbf p}
    &=\textcolor{#7fb8ff}{J_1\dot q_1}+\textcolor{#5fdcb0}{J_2\dot q_2}\\
    \sigma_i(J)&=\sqrt{\lambda_i(JJ^{\mathsf T})}\end{aligned}`,
  code: ['qdot = np.array([np.cos(alpha), np.sin(alpha)])',
    'v1, v2 = J[:, 0] * qdot[0], J[:, 1] * qdot[1]',
    'v_tip = v1 + v2', 'sigma = np.linalg.svd(J, compute_uv=False)'].join('\n'),
  controls: [
    {key:'alpha',label:'관절속도 벡터 방향 α',initial:48,min:0,max:360,step:1,unit:'°'},
    {key:'elbow',label:'팔꿈치각',initial:-90,min:-150,max:150,step:1,unit:'°'},
    {key:'shoulder',label:'어깨각',initial:32,min:-120,max:120,step:1,unit:'°'},
  ],
  motions: [
    {key:'alpha',from:0,to:360,seconds:6,label:'원 따라가기',startFromBeginning:true},
    {key:'elbow',from:-90,to:0,seconds:3.5,label:'팔 펴기',startAtCurrent:true},
  ],
  compute({shoulder, elbow, alpha}) {
    const J = planarJacobian(shoulder, elbow);
    const ellipse = velocityEllipse(J);
    const qdot = [Math.cos(alpha*radians), Math.sin(alpha*radians)];
    const first = multiply(J,[qdot[0],0]);
    const velocity = multiply(J,qdot);
    return {J, qdot, first, velocity, ellipse,
      metrics:[['큰 특이값 σ₁',format(ellipse.major)+' m/rad'],
        ['작은 특이값 σ₂',format(ellipse.minor,4)+' m/rad'],['독립적인 속도 방향',ellipse.rank+'개']],
      note:ellipse.rank===1
        ? '팔을 펴면 두 관절이 같은 방향으로만 끝을 움직입니다. 팔 길이 방향은 막힙니다.'
        : '관절속도의 크기는 같은데, 팔 끝은 방향에 따라 빠르기가 다릅니다.'};
  },
  Visual: VelocityVisual,
};

const goals = {near: [0.585, 0.45], regular: [0.34, 0.62], far: [0.64, 0.45]};
const seeds = {bent: [40, -90], straight: [0, 0], shallow: [1, -2]};

function DampedVisual({data}) {
  const map = plane(167, 181, 191);
  const error = value => Math.log10(Math.max(value * 1000, 0.1));
  const trace = (k, logMm) => [422 + k * 8.9, 292 - (logMm + 1) * 48];
  const threshold = error(0.0005);
  const tipPath = data.history.slice(0, data.k + 1).map(({tip}) => map(tip[0], tip[1] - shoulderHeight).join(',')).join(' ');
  const errorPath = data.history.map(({norm}, k) => trace(k, error(norm)).join(',')).join(' ');
  const current = trace(data.k, error(data.state.norm));
  const plot = <svg viewBox="0 0 730 360" role="img" aria-label="반복에 따른 팔 끝 이동과 위치 오차의 로그 그래프">
    <Axes map={map} radius={0.76} labels={['r (m)', 'z − h (m)']}/>
    <Arm angles={[0, ...data.history[0].angles]} map={map} color={muted} opacity={0.6} dash="6 6"/>
    <Arm angles={[0, ...data.state.angles]} map={map}/>
    <polyline points={tipPath} fill="none" stroke={green} strokeWidth="2" strokeDasharray="2 4"/>
    <Target at={map(data.goal[0], data.goal[1] - shoulderHeight)}/>
    <Legend x={28} y={326} color={muted} dash="6 6">초기 자세</Legend>
    <Legend x={180} y={326} color={green} dash="2 4">말단 궤적</Legend>
    <Label at={[422, 34]}>위치 오차 (mm, 로그 눈금)</Label>
    {[-1, 0, 1, 2, 3, 4].map(tick => <g key={tick}>
      <Segment from={trace(0, tick)} to={trace(30, tick)} stroke={axis} opacity="0.52"/>
      <Label at={[412, trace(0, tick)[1] + 5]} textAnchor="end">{tick === -1 ? '≤ 0.1' : 10 ** tick}</Label>
    </g>)}
    {[0, 10, 20, 30].map(tick => <Label key={tick} at={[trace(tick, -1)[0], 313]} textAnchor="middle">{tick}</Label>)}
    <Label at={[556, 341]} textAnchor="middle">반복 횟수</Label>
    <Segment from={trace(0, threshold)} to={trace(30, threshold)} stroke={rust} strokeDasharray="4 4"/>
    <Label at={[682, trace(30, threshold)[1] - 7]} fill={rust} textAnchor="end">허용 오차</Label>
    <polyline points={errorPath} fill="none" stroke={blue} strokeWidth="2.5"/>
    <circle cx={current[0]} cy={current[1]} r="5" fill={blue} stroke={background} strokeWidth="2"/>
  </svg>;
  return <RobotAndPlot q={[0, ...data.state.angles]} alternative={data.k ? [0, ...data.history[0].angles] : undefined}
    target={{x: data.goal[0], y: 0, z: data.goal[1]}} label="고리 · 목표점　점선 · 초기 자세">
    {plot}
  </RobotAndPlot>;
}

const damped = {
  id: 'ik-damped-iteration',
  title: '감쇠 최소제곱으로 푸는 역기구학',
  purpose: '거의 편 팔에서는 작은 위치 오차에도 관절각이 크게 튑니다. 감쇠로 이를 누릅니다.',
  lead: '감쇠를 키워 보세요. 첫 갱신량과 남는 오차는 어떻게 바뀌나요?',
  figure: '초기 자세에서 시작한 팔 끝 궤적과 반복 오차',
  reading: 'Δq는 이번에 움직일 관절각입니다. λ가 클수록 어려운 방향의 움직임을 줄입니다.',
    field: 'MoveIt의 기본 풀이인 KDL도 이렇게 반복해서 해를 찾습니다.',
  math: String.raw`\begin{aligned}\Delta\mathbf q&=J^{\mathsf T}(JJ^{\mathsf T}+\lambda^2I)^{-1}(\mathbf p_d-\mathbf p)\\\mathbf q_{k+1}&=\mathbf q_k+\Delta\mathbf q\end{aligned}`,
  code: [
    'J = jacobian(q)',
    'e = target - fk(q)',
    'A = J @ J.T + lam**2 * np.eye(2)',
    'q = q + J.T @ np.linalg.solve(A, e)',
  ].join('\n'),
  controls: [
    {key: 'goal', label: '목표', initial: 'near', options: [['near', '최대 도달 거리 근처'], ['regular', '중간 거리'], ['far', '도달 범위 밖']]},
    {key: 'seed', label: '초기 자세', initial: 'shallow', options: [['shallow', '거의 편 자세'], ['bent', '굽힌 자세'], ['straight', '완전히 편 자세']]},
    {key: 'lambda', label: '감쇠 계수 λ', initial: 0.04, min: 0.005, max: 0.35, step: 0.005, unit: 'm/rad'},
    {key: 'iteration', label: '반복', initial: 1, min: 0, max: iterationLimit, step: 1, unit: '회'},
  ],
  motion: {key: 'iteration', from: 0, to: iterationLimit, seconds: 8, endAt: data => data.history.length - 1},
  compute({goal, seed, lambda, iteration}) {
    const target = goals[goal];
    const history = solveDamped(target, seeds[seed], lambda);
    const k = Math.min(Math.round(iteration), history.length - 1);
    const state = history[k];
    const notes = {
      converged: '위치 오차가 허용값 0.5 mm 이내여서 반복을 마쳤습니다.',
      stationary: '더 움직여도 오차가 줄지 않는 자세에 멈췄습니다.',
      limit: '30회 안에 풀지 못했습니다. 닿는 거리인지, 초기 자세는 어떤지 보세요.',
      running: '감쇠가 크면 덜 튀지만 오차가 천천히 줍니다.',
    };
    const status = {converged: '허용 오차 도달', stationary: '정체', limit: '반복 한도', running: '진행 중'};
    return {goal: target, history, k, state, metrics: [
      ['위치 오차', `${format(state.norm * 1000, 2)} mm`],
      ['첫 갱신량 ‖Δq₀‖', `${format(history[0].stepNorm, 3)} rad`],
      ['반복 · 판정', `${k}회 · ${status[state.status]}`],
    ], note: `${notes[state.status]} 관절 한계는 넣지 않은 계산입니다.`};
  },
  Visual: DampedVisual,
};

export default [geometry, spatial, differential, damped];
