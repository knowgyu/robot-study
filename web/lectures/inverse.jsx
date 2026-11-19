import React from 'react';
import {elbowRange, format, forward, inverse, lower, radians, shoulderHeight, shoulderRange, upper} from '../kinematics.js';
import {
  iterationLimit, multiply, planarJacobian, solveDamped, spatialInverse, velocityEllipse,
} from './inverse-model.js';

const blue = '#9ac5ff';
const rust = '#ffc19f';
const green = '#8be9cb';
const muted = '#a8b7cb';
const axis = '#52647e';
const background = '#141d2b';
const svgStyle = {width: '100%', height: '100%', display: 'block'};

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

function GeometryVisual({values, data}) {
  const map = plane(307, 180, 225);
  const target = map(values.r, values.z - shoulderHeight);
  return <svg viewBox="0 0 730 360" style={svgStyle} role="img"
    aria-label="평면 2링크 팔의 기하학적 작업영역과 팔꿈치 방향별 자세">
    <circle cx="307" cy="180" r={225 * (upper + lower)} fill="#233348" stroke={axis}/>
    <circle cx="307" cy="180" r={225 * Math.abs(upper - lower)} fill={background} stroke={axis}/>
    <Axes map={map} radius={0.72} labels={['r (m)', 'z − h (m)']}/>
    <Segment from={map(0, 0)} to={target} stroke={rust} strokeDasharray="3 5"/>
    {data.solutions.map(({angles, valid}, i) => <Arm key={i} angles={angles} map={map}
      color={i === 0 ? blue : green} dash={i === 0 ? undefined : '8 6'} opacity={valid ? 1 : 0.48}/>)}
    <Target at={target}/>
    <Label at={[528, 111]}>기하학적 거리 범위</Label>
    <Label at={[528, 138]} fill={blue}>0.05 ≤ d ≤ 0.59 m</Label>
    <Legend x={528} y={185} color={blue}>팔꿈치각 ≥ 0</Legend>
    <Legend x={528} y={213} color={green} dash="8 6">팔꿈치각 &lt; 0</Legend>
    <Legend x={528} y={241} color={rust} dash="3 5">어깨에서 목표까지</Legend>
    <Label at={[528, 269]}>흐린 자세는 관절 한계 초과</Label>
  </svg>;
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
  lead: '점선은 어깨에서 목표까지의 거리입니다. 목표를 어깨 쪽으로 당기면서 두 자세가 언제 관절 한계를 넘고 언제 사라지는지 확인하세요.',
  figure: '기하학적 작업영역과 팔꿈치 해',
  reading: "d는 어깨에서 목표까지의 거리, h는 어깨 높이입니다. 두 링크와 d가 만드는 삼각형에서 팔꿈치각 q₂를 먼저 구합니다.",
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
      reachable: solutions.length === 1 ? '완전히 편 자세에서는 두 팔꿈치 해가 한 자세에서 만납니다.' : '목표는 같아도 팔꿈치각의 부호가 달라지면 관절 자세가 달라집니다.',
      limited: `링크로 삼각형을 만들 수 있습니다. 어깨 ${shoulderRange.join('° ~ ')}°, 팔꿈치 ${elbowRange.join('° ~ ')}° 범위를 동시에 만족하는 자세가 없습니다.`,
      near: '두 링크의 길이 차이보다 목표가 어깨에 가까워 삼각형을 만들 수 없습니다.',
      far: '링크를 일직선으로 펴도 어깨에서 목표까지 닿을 수 없습니다.',
    }[status];
    return {metrics: [['어깨에서 목표까지', `${format(distance)} m`],
      ['기하 해 · 허용 해', `${solutions.length}개 · ${valid}개`], ['판정', goalStatus[status]]], note, solutions};
  },
  Visual: GeometryVisual,
};

function SpatialVisual({values, data}) {
  const top = plane(175, 189, 171);
  const side = plane(536, 189, 171);
  const yaw = data.plane.yaw * radians;
  const reach = 0.68;
  return <svg viewBox="0 0 730 360" style={svgStyle} role="img" aria-label="수평 투영과 선택된 베이스각에서의 수직 단면">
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
    <Target at={top(values.x, values.y)}/>
    <Target at={side(data.plane.r, values.z - shoulderHeight)}/>
    <Legend x={110} y={348} color={blue} dash="7 5">베이스 정면</Legend>
    <Legend x={402} y={348} color={blue}>팔꿈치각 ≥ 0</Legend>
    <Legend x={554} y={348} color={green} dash="8 6">팔꿈치각 &lt; 0</Legend>
  </svg>;
}

const spatial = {
  id: 'ik-position-3d',
  title: '3축 위치 역기구학과 베이스각',
  lead: '목표의 수평 투영으로 베이스각을 정한 뒤 수직 단면에서 어깨와 팔꿈치각을 풉니다. 두 베이스 방향을 바꿔 보고, 목표를 회전축 위로 옮겨 보세요.',
  figure: '수평 투영으로 정한 베이스 방향과 팔의 수직 단면',
  reading: "φ는 목표점의 방위각입니다. 베이스각 ψ를 반 바퀴 돌려도 r의 부호를 바꾸면 같은 점을 가리킵니다.",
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
      near: '목표가 어깨에서 너무 가깝습니다. 수직 단면에서 링크 길이 차이만큼 떨어져야 합니다.',
      far: '목표가 어깨에서 너무 멉니다. 수직 단면에서 두 링크 길이의 합까지 닿습니다.',
      limited: totalValid ? '선택한 방향의 관절각이 한계를 넘습니다. 다른 베이스 방향에는 허용 해가 있습니다.'
        : '두 링크로 목표에 닿는 자세는 있지만 관절 한계를 만족하는 자세가 없습니다.',
      reachable: direction === 'away' ? '베이스를 목표 반대쪽으로 돌렸으므로 같은 목표의 단면 좌표 r은 음수입니다.'
        : '베이스 정면을 목표 쪽으로 돌렸으므로 단면 좌표 r은 양수입니다.',
    };
    const note = onAxis
      ? `목표가 회전축 위에 있어 베이스각과 관계없이 같은 단면 계산을 합니다. 그림은 베이스각 0°에서의 단면입니다.`
      : notes[plane.status];
    return {plane, onAxis, metrics: [['베이스각', onAxis ? '임의' : degrees(plane.yaw)],
      ['단면 수평 좌표', `${format(plane.r)} m`], ['선택 방향 판정', goalStatus[plane.status]]], note};
  },
  Visual: SpatialVisual,
};

function VelocityVisual({values, data}) {
  const input = plane(330, 163, 81);
  const output = plane(625, 163, 164);
  const arm = plane(105, 163, 146);
  const pose = forward([0, values.shoulder, values.elbow]).points.map(([x,,z]) => arm(x, z - shoulderHeight));
  const tool = pose[pose.length - 1];
  const toolArrow = [tool[0] + 52 * data.velocity[0], tool[1] - 52 * data.velocity[1]];
  const angle = values.shoulder * radians;
  const normal = [-Math.sin(angle), -Math.cos(angle)];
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
  return <svg viewBox="0 0 800 324" style={svgStyle} role="img"
    aria-label={'2관절 팔, 관절속도 단위원과 그 상. 현재 가능한 독립 속도 방향 '+data.ellipse.rank+'개.'}>
    <defs>{[blue,green,rust].map(color => <marker key={color} id={'jac-arrow-'+color.slice(1)}
      viewBox="0 0 8 8" refX="7" refY="4" markerWidth="4" markerHeight="4" orient="auto">
      <path d="M0 0 8 4 0 8 2 4Z" fill={color}/></marker>)}</defs>
    <path d="M211 16v258 M453 16v134 M453 199v75 M23 280h754" stroke="#334356" fill="none"/>
    {[[105,'팔의 자세'],[330,'관절속도 (rad/s)'],[625,'팔 끝 속도 (m/s)']].map(([x,s]) =>
      <Label key={s} at={[x,32]} textAnchor="middle" fill="#e5effa" fontWeight="650" fontSize="17">{s}</Label>)}
    <path d="M27 163h157 M105 240V87" stroke={axis} strokeDasharray="3 4" fill="none"/>
    {pose.slice(1).map((p,i) => <Segment key={i} from={pose[i]} to={p} stroke={i ? green : blue}
      strokeWidth="8" strokeLinecap="round"/>)}
    {pose.map(([cx,cy],i) => <circle key={i} cx={cx} cy={cy} r={i===2?5:6}
      fill={i===2?rust:background} stroke={i===1?green:blue} strokeWidth="2"/>)}
    {data.ellipse.rank===1 && <Segment
      from={[tool[0] - 28*normal[0], tool[1] - 28*normal[1]]}
      to={[tool[0] + 28*normal[0], tool[1] + 28*normal[1]]}
      stroke={rust} strokeDasharray="2 4" strokeWidth="1.3"/>}
    {arrow(tool, toolArrow, rust)}
    <Label at={[105,260]} textAnchor="middle">{'팔꿈치 '+values.elbow+'°'}</Label>

    {axes(330,163,101,'q̇₁','q̇₂')}
    <circle cx="330" cy="163" r="81" stroke="#647a90" strokeDasharray="3 4" fill="none"/>
    <polyline points={path(input,null,values.alpha)} fill="none" stroke={rust} strokeWidth="2.7"/>
    {arrow(input(0,0), input(data.qdot[0],0), blue)}
    {arrow(input(data.qdot[0],0), tip, green, '6 3')}
    <Segment from={input(0,0)} to={tip} stroke={rust} strokeWidth="1.9"/>
    <circle cx={tip[0]} cy={tip[1]} r="5" fill={rust} stroke={background} strokeWidth="1.8"/>
    <Label at={[453,169]} fill="#d8e6f5" textAnchor="middle">J</Label>
    <path d="M438 179h32m-6-5 6 5-6 5" stroke="#93a7bd" fill="none"/>

    {axes(625,163,110,'ṙ','ż')}
    <polyline points={path(output,data.J,360)} fill="none" stroke="#778699" strokeDasharray="3 4" strokeWidth="1.4"/>
    <polyline points={path(output,data.J,values.alpha)} fill="none" stroke={rust} strokeWidth="2.8"/>
    {arrow(output(0,0),jointOne,blue)}
    {arrow(jointOne,sum,green,'6 3')}
    <Segment from={output(0,0)} to={sum} stroke={rust} strokeWidth="1.6" strokeDasharray="2 4"/>
    <circle cx={sum[0]} cy={sum[1]} r="5" fill={rust} stroke={background} strokeWidth="1.8"/>
    <Label at={[105,307]} textAnchor="middle">{data.ellipse.rank===1?'두 링크가 일직선':'굽힌 두 링크'}</Label>
    <Label at={[330,307]} textAnchor="middle">{'입력 방향 α = '+values.alpha+'°'}</Label>
    <Legend x={478} y={308} color={blue}>어깨 성분</Legend>
    <Legend x={596} y={308} color={green} dash="6 3">팔꿈치 성분</Legend>
    <circle cx="735" cy="303" r="4" fill={rust}/><Label at={[747,308]}>합</Label>
  </svg>;
}

const differential = {
  id: 'ik-velocity-jacobian',
  title: '자코비안은 속도 원을 어떻게 바꿀까?',
  lead: '‘원 따라가기’를 누르면 한 쌍의 관절속도가 원을 돌고, 팔 끝의 속도는 타원을 그립니다. ‘팔 펴기’로 팔꿈치를 0°에 두면 팔 끝의 주황 화살표는 어느 방향으로만 움직일까요?',
  figure: '관절속도 한 바퀴가 만드는 팔 끝 속도의 자취',
  reading: 'J의 첫째 열은 어깨만, 둘째 열은 팔꿈치만 1 rad/s로 돌릴 때의 팔 끝 속도입니다. 각 열에 해당 관절속도를 곱해 화살표를 머리와 꼬리로 잇습니다.',
  math: String.raw`\begin{aligned}\dot{\mathbf p}
    &=\textcolor{#9ac5ff}{J_1\dot q_1}+\textcolor{#8be9cb}{J_2\dot q_2}\\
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
    {key:'alpha',from:0,to:360,seconds:6,label:'원 따라가기'},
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
        ? '팔을 펴면 두 관절 모두 팔 길이에 수직인 속도를 만듭니다. 입력이 원을 한 바퀴 도는 동안 팔 끝 속도는 한 선분 위를 오갑니다.'
        : '입력의 크기는 1 rad/s로 일정합니다. 한 바퀴 중 가장 빠른 팔 끝 속도와 가장 느린 속도가 타원의 긴 반지름과 짧은 반지름입니다.'};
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
  return <svg viewBox="0 0 730 360" style={svgStyle} role="img" aria-label="반복에 따른 팔 끝 이동과 위치 오차의 로그 그래프">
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
}

const damped = {
  id: 'ik-damped-iteration',
  title: '감쇠 최소제곱으로 푸는 역기구학',
  lead: '반복 눈금을 움직여 팔이 목표에 접근하는 과정을 보세요. 거의 편 초기 자세에서 감쇠를 높이면 첫 관절 갱신량과 남은 위치 오차가 어떻게 달라지나요?',
  figure: '초기 자세에서 시작한 팔 끝 궤적과 반복 오차',
  reading: "현재점 p에서 목표 위치 쪽으로 한 번 이동할 관절각 Δq를 풉니다. 감쇠 λ가 클수록 작은 특이값 방향의 갱신을 줄입니다.",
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
  motion: {key: 'iteration', from: 0, to: iterationLimit, seconds: 8},
  compute({goal, seed, lambda, iteration}) {
    const target = goals[goal];
    const history = solveDamped(target, seeds[seed], lambda);
    const k = Math.min(Math.round(iteration), history.length - 1);
    const state = history[k];
    const notes = {
      converged: '위치 오차가 허용값 0.5 mm 이내여서 반복을 마쳤습니다.',
      stationary: '남은 오차가 자코비안 열벡터와 거의 수직이라 자세가 더는 움직이지 않습니다.',
      limit: '30회 안에 허용 오차에 들어오지 못했습니다. 도달 범위와 초기 자세도 결과에 영향을 줍니다.',
      running: '감쇠를 키우면 작은 특이값 방향의 갱신이 억제되어 자세 변화가 작아지고 잔차가 느리게 줄 수 있습니다.',
    };
    const status = {converged: '허용 오차 도달', stationary: '정체', limit: '반복 한도', running: '진행 중'};
    return {goal: target, history, k, state, metrics: [
      ['위치 오차', `${format(state.norm * 1000, 2)} mm`],
      ['첫 갱신량 ‖Δq₀‖', `${format(history[0].stepNorm, 3)} rad`],
      ['반복 · 판정', `${k}회 · ${status[state.status]}`],
    ], note: `${notes[state.status]} 이 반복에는 관절 한계를 적용하지 않습니다.`};
  },
  Visual: DampedVisual,
};

export default [geometry, spatial, differential, damped];
