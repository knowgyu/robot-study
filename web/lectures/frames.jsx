import React from 'react';
import {format, forward, lower, shoulderHeight, upper} from '../kinematics.js';
import {add2, compareOrders, engineCases, mapPoint, rotate2} from './frames-model.js';
import {RobotScene} from '../robot-scene.jsx';
import {TopTrace} from '../base-turn.jsx';
import {Quaternion} from 'three';
import {ball, dashed, triad} from '../overlay3d.js';
import {Split} from '../stage3d.jsx';

const blue = '#7fb8ff';
const rust = '#ff9f6b';
const green = '#5fdcb0';
const muted = '#b6b5b2';
const light = '#f1f0ed';
const ink = '#141413';
const localTip = [upper, 0];
const coord = (point, precision = 3) => '(' + point.map(value => format(value, precision)).join(', ') + ')';
const meters = point => coord(point) + ' m';
const angleLabel = angle => angle + '°';
const shoulder = [0, shoulderHeight];
const radControls = [
  {key:'lift', label:'어깨각 q₁', initial:35, min:-120, max:120, step:1, unit:'°'},
  {key:'bend', label:'팔꿈치 상대각 q₂', initial:-65, min:-150, max:150, step:1, unit:'°'},
];

function Drawing({label, children}) {
  return <svg viewBox="0 0 760 360" width="100%" height="100%" role="img" aria-label={label} style={{display:'block',fontFamily:'inherit'}}>
    {children}
  </svg>;
}

function Caption({x, y, fill = muted, size = 17, children, ...rest}) {
  return <text x={x} y={y} fill={fill} fontSize={size} {...rest}>{children}</text>;
}

function Panel({x, width, title, children}) {
  return <g>
    <Caption x={x + 23} y={44} fill={light} size={21} fontWeight="700">{title}</Caption>
    {children}
  </g>;
}

const project = (x, y, scale) => ([first, second]) => [x + first * scale, y - second * scale];

function Segment({from:[x1, y1], to:[x2, y2], color = muted, width = 2, dash, opacity = 1}) {
  return <line x1={x1} x2={x2} y1={y1} y2={y2} stroke={color} strokeWidth={width}
    strokeDasharray={dash} opacity={opacity} strokeLinecap="round"/>;
}

function Arrow({from, to, color, width = 2.3, dash}) {
  const [x, y] = to;
  const a = Math.atan2(y - from[1], x - from[0]);
  const back = [x - 9 * Math.cos(a), y - 9 * Math.sin(a)];
  const wing = [4 * Math.sin(a), -4 * Math.cos(a)];
  return <g>
    <Segment from={from} to={to} color={color} width={width} dash={dash}/>
    <path d={'M' + add2(back, wing).join(' ') + 'L' + to.join(' ') + 'L' + back.map((v,i) => v - wing[i]).join(' ')}
      fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"/>
  </g>;
}

function Dot({at:[cx, cy], color, radius = 5, ghost = false}) {
  return <circle cx={cx} cy={cy} r={radius} fill={ghost ? ink : color} stroke={ghost ? color : ink} strokeWidth="2"/>;
}

function Link({from, to, color}) {
  return <g>
    <Segment from={from} to={to} color={ink} width={23}/>
    <Segment from={from} to={to} color={color} width={15} opacity={.65}/>
    <Segment from={from} to={to} color={color} width={2}/>
  </g>;
}

function Axes({origin, angle = 0, length = 49, color, names, size = 16}) {
  const xAxis = rotate2([length, 0], -angle);
  const yAxis = rotate2([0, -length], -angle);
  const label = (axis, name) => {
    const screen = add2(origin, axis.map(value => value * 1.24));
    return <Caption x={screen[0]} y={screen[1] + 5} fill={color} size={size} textAnchor="middle"
      style={{paintOrder:'stroke',stroke:'#242320',strokeWidth:4}}>{name}</Caption>;
  };
  return <g>
    <Arrow from={origin} to={add2(origin, xAxis)} color={color}/>
    <Arrow from={origin} to={add2(origin, yAxis)} color={color}/>
    {label(xAxis, names[0])}
    {label(yAxis, names[1])}
  </g>;
}

function AngleArc({origin, radius, start = 0, sweep, color, dash}) {
  if (!sweep) return null;
  const points = Array.from({length:25}, (_, i) => add2(origin, rotate2([radius, 0], -start - sweep * i / 24)));
  return <g>
    <polyline points={points.map(point => point.join(',')).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeDasharray={dash}/>
    <Arrow from={points.at(-3)} to={points.at(-1)} color={color} width={1.5}/>
  </g>;
}

function SingleLink({values, data}) {
  const local = project(112, 223, 245);
  const base = project(444, 255, 245);
  const localZero = local([0, 0]);
  const localPoint = local(localTip);
  const baseZero = base([0, 0]);
  const baseOrigin = base(data.origin);
  const tip = base(data.tip);
  const baselineTip = base(add2(data.origin, localTip));
  const tipLabel = add2(tip, [data.tip[0] > .53 ? -15 : 16, values.angle > 50 ? 7 : -13]);

  return <Drawing label={'링크 좌표 ¹p ' + meters(localTip) + '를 베이스 좌표 ⁰p ' + meters(data.tip) + '로 변환'}>
    <Panel x={12} width={336} title="링크 프레임 {1}">
      <Link from={localZero} to={localPoint} color={blue}/>
      <Axes origin={localZero} length={43} color={blue} names={['x₁','z₁']}/>
      <Dot at={localZero} color={blue} radius={8}/>
      <Dot at={localPoint} color={green} radius={8}/>
      <Caption x={localZero[0]} y={localZero[1] + 29} fill={blue}>O₁</Caption>
      <Caption x={localPoint[0] + 6} y={localPoint[1] - 13} fill={green}>¹p</Caption>
      <Segment from={[localZero[0],121]} to={[localPoint[0],121]} color={muted} opacity={.65}/>
      <Segment from={[localZero[0],116]} to={[localZero[0],126]} color={muted} opacity={.65}/>
      <Segment from={[localPoint[0],116]} to={[localPoint[0],126]} color={muted} opacity={.65}/>
      <Caption x={(localZero[0] + localPoint[0])/2} y={104} textAnchor="middle" size={16}>0.32 m</Caption>
      <Caption x={35} y={308} fill={green} size={20} fontWeight="700">{'¹p = ' + meters(localTip)}</Caption>
    </Panel>
    <Arrow from={[360, 180]} to={[393, 180]} color={muted}/>
    <Panel x={407} width={341} title="베이스 프레임 {0}">
      <Axes origin={baseZero} length={50} color={muted} names={['x₀','z₀']}/>
      <Arrow from={baseZero} to={baseOrigin} color={rust} dash="5 5"/>
      <Segment from={baseOrigin} to={baselineTip} color={muted} dash="5 6"/>
      <Dot at={baselineTip} color={muted} radius={6} ghost/>
      <Link from={baseOrigin} to={tip} color={blue}/>
      <AngleArc origin={baseOrigin} radius={24} sweep={values.angle} color={rust}/>
      <Axes origin={baseOrigin} angle={values.angle} length={35} color={blue} names={['x₁','z₁']} size={14}/>
      <Dot at={baseZero} color={muted} radius={4}/>
      <Dot at={baseOrigin} color={rust} radius={6}/>
      <Dot at={tip} color={green} radius={8}/>
      <Caption x={baseZero[0]} y={baseZero[1] + 24}>O₀</Caption>
      <Caption x={baseOrigin[0] - 10} y={baseOrigin[1] + 22} fill={rust}>O₁</Caption>
      <Caption x={tipLabel[0]} y={tipLabel[1]} fill={green} textAnchor={data.tip[0] > .53 ? 'end' : 'start'}>⁰p</Caption>
      <Dot at={[638,73]} color={muted} ghost/>
      <Caption x={651} y={79} size={14}>회전 전</Caption>
      <Caption x={430} y={308} fill={green} size={20} fontWeight="700">{'⁰p = ' + meters(data.tip)}</Caption>
    </Panel>
  </Drawing>;
}

function PlanarChain({values, data}) {
  const pos = project(296, 273, 203);
  const base = pos([0, 0]);
  const a = pos(shoulder);
  const b = pos(data.elbow);
  const c = pos(data.tip);
  const alt = pos(data.alternative);
  return <Drawing label={'팔꿈치 상대각 적용 말단 ' + meters(data.tip) + ', 절대각으로 해석한 말단 ' + meters(data.alternative)}>
    <Panel x={12} width={736} title="옆면 · 베이스 기준 x–z 평면 (m)">
      <Segment from={[45,base[1]]} to={[481,base[1]]} color={muted} dash="4 6" opacity={.6}/>
      <Axes origin={base} length={48} color={muted} names={['x₀','z₀']}/>
      <Segment from={base} to={a} color={muted} dash="5 5"/>
      <Segment from={a} to={pos([.44, shoulderHeight])} color={blue} dash="4 6" opacity={.5}/>
      <Link from={a} to={b} color={blue}/>
      <Segment from={b} to={pos(add2(data.elbow, rotate2([.17,0], values.lift)))} color={blue} dash="4 5"/>
      <AngleArc origin={a} radius={31} sweep={values.lift} color={blue}/>
      <Segment from={b} to={alt} color={muted} dash="5 5" width={4}/>
      <Link from={b} to={c} color={rust}/>
      <AngleArc origin={b} radius={29} start={values.lift} sweep={values.bend} color={rust}/>
      <Dot at={alt} color={muted} ghost radius={7}/>
      <Dot at={c} color={green} radius={7}/>
      <Dot at={a} color={blue} radius={7}/>
      <Dot at={b} color={rust} radius={7}/>
      <Segment from={[500,75]} to={[500,309]} color="#454441"/>
      <Segment from={[522,105]} to={[553,105]} color={blue} width={6}/>
      <Caption x={568} y={111} fill={blue}>{'어깨 ' + angleLabel(values.lift)}</Caption>
      <Segment from={[522,145]} to={[553,145]} color={rust} width={6}/>
      <Caption x={568} y={151} fill={rust}>{'팔꿈치 ' + angleLabel(values.bend)}</Caption>
      <Dot at={[538,203]} color={green} radius={8}/>
      <Caption x={557} y={207} fill={light}>상대각 적용</Caption>
      <Caption x={557} y={231} fill={green} size={15}>{meters(data.tip)}</Caption>
      <Dot at={[538,267]} color={muted} ghost radius={8}/>
      <Caption x={557} y={271} fill={light}>절대각으로 입력</Caption>
      <Caption x={557} y={295} size={15}>{meters(data.alternative)}</Caption>
    </Panel>
  </Drawing>;
}

function OrderPanel({x, rotateFirst, data, progress}) {
  const pos = project(x + 138, 218, 209);
  const tip = rotateFirst ? data.tr : data.rt;
  const localOrigin = rotateFirst ? data.trOrigin : data.rtOrigin;
  const angle = rotateFirst ? data.trAngle : data.rtAngle;
  const center = pos(localOrigin);
  const base = pos([0,0]);
  const rotating = progress <= 50 ? rotateFirst : !rotateFirst;
  const rotationLabel = rotateFirst ? 'TRp · 회전 → 이동' : 'RTp · 이동 → 회전';
  return <Panel x={x} width={360} title={rotationLabel}>
    <Caption x={x+23} y={72} size={16} fill={rotating ? blue : rust}>
      {progress===0 ? '출발 · 같은 점 p' : progress===100 ? '두 변환 완료' :
        (progress<=50 ? '첫 변환 · ' : '둘째 변환 · ')+(rotating ? '원점 주위로 회전' : '가로로 평행이동')}
    </Caption>
    <Segment from={pos([-.48,0])} to={pos([.82,0])} color="#5f5e5b"/>
    <Segment from={pos([0,-.21])} to={pos([0,.58])} color="#5f5e5b"/>
    <Caption x={pos([.82,0])[0]} y={base[1]+17} size={14}>x</Caption>
    <Caption x={base[0]-13} y={pos([0,.58])[1]} size={14}>z</Caption>
    <g transform={'translate('+center.join(' ')+') rotate('+(-angle)+')'}>
      <rect x="-16" y="-26" width="99" height="49" rx="2" fill="#7fb8ff" fillOpacity=".08" stroke="#57799c"/>
      {[-5,13,31,49,67].map(v => <line key={v} x1={v} x2={v} y1="-26" y2="23" stroke="#545350"/>)}
      {[-13,5].map(v => <line key={v} x1="-16" x2="83" y1={v} y2={v} stroke="#545350"/>)}
      <path d="M0 0h66" fill="none" stroke={blue} strokeWidth="2"/>
    </g>
    {data.trace.map((part,i) => <polyline key={i}
      points={part.map(sample => pos(rotateFirst ? sample.tr : sample.rt).join(',')).join(' ')}
      fill="none" stroke={rotateFirst === (i===0) ? blue : rust} strokeWidth="3.2"
      strokeDasharray={i===0?'5 3':undefined} strokeLinejoin="round"/>)}
    {Math.hypot(...localOrigin)>.002 && <Arrow from={base} to={center} color={rust} width={1.7} dash="3 4"/>}
    <Dot at={base} color={muted} radius={4}/>
    <Dot at={pos(localTip)} color={muted} radius={5} ghost/>
    <Dot at={center} color={rust} radius={4}/>
    <Dot at={pos(tip)} color={green} radius={6}/>
    <Segment from={[x+23,295]} to={[x+337,295]} color="#454441"/>
    <Caption x={x+23} y={322} size={16} fill={muted}>격자 원점</Caption>
    <Caption x={x+335} y={322} size={18} textAnchor="end" fill={rust}>{meters(localOrigin)}</Caption>
  </Panel>;
}

function OrderComparison({values, data}) {
  return <Drawing label={'진행 '+values.progress+'%, 회전 후 이동 '+meters(data.tr)+', 이동 후 회전 '+meters(data.rt)}>
    <OrderPanel x={12} rotateFirst data={data} progress={values.progress}/>
    <OrderPanel x={388} rotateFirst={false} data={data} progress={values.progress}/>
  </Drawing>;
}


function YawViews({values, data}) {
  if (values.view === '3d') {
    const {yaw, lift, bend} = values;
    return <div className="yaw-scene">
      <RobotScene q={[yaw,lift,bend]} sweepStart={[0,lift,bend]} lesson="fk" step={2}/>
      <TopTrace start={[data.r,0,data.z]} tip={data.point} yaw={yaw} reference="0° 기준"/>
    </div>;
  }
  const side = project(178, 269, 186);
  const top = project(568, 180, 165);
  const base = side([0,0]);
  const a = side(shoulder);
  const b = side(data.elbow);
  const c = side([data.r, data.z]);
  const center = top([0,0]);
  const tool = top(data.point.slice(0,2));
  const heading = top(rotate2([.75, 0], values.yaw));
  return <Drawing label={'베이스 회전각 ' + angleLabel(values.yaw) + ', 베이스 좌표계 말단 ' + meters(data.point)}>
    <Panel x={12} width={360} title="팔과 함께 도는 옆면">
      <Axes origin={base} length={42} color={muted} names={['r','z₀']}/>
      <Segment from={base} to={a} color={muted} dash="4 5"/>
      <Segment from={[51, base[1]]} to={[315, base[1]]} color={muted} opacity={.5}/>
      <Segment from={c} to={[c[0],base[1]]} color={green} dash="4 5" opacity={.65}/>
      <Link from={a} to={b} color={blue}/>
      <Link from={b} to={c} color={rust}/>
      <Dot at={a} color={blue} radius={7}/>
      <Dot at={b} color={rust} radius={7}/>
      <Dot at={c} color={green} radius={8}/>
      <Caption x={35} y={315} fill={green} size={19} fontWeight="700">{'(r, z₀) = ' + meters([data.r, data.z])}</Caption>
    </Panel>
    <Panel x={388} width={360} title="베이스에 고정한 윗면">
      <circle cx={center[0]} cy={center[1]} r={Math.abs(data.r)*165} fill="none" stroke={muted} strokeDasharray="4 5" opacity=".5"/>
      <Axes origin={center} length={109} color={muted} names={['x₀','y₀']}/>
      <Arrow from={center} to={heading} color={blue} dash="4 5"/>
      <AngleArc origin={center} radius={30} sweep={values.yaw} color={blue}/>
      <Segment from={center} to={tool} color={green} width={4}/>
      <Dot at={center} color={light} radius={4}/>
      <Dot at={tool} color={green} radius={8}/>
      <Caption x={413} y={305} fill={green} size={17} fontWeight="700">{'(x₀, y₀) = ' + meters(data.point.slice(0,2))}</Caption>
      <Caption x={413} y={329} fill={blue} size={15}>파란 화살표 · 팔 평면의 +r 방향</Caption>
    </Panel>
  </Drawing>;
}

const checkView = {target: [.02, .06, .44], from: [1.3, -1.75, .7], width: 1.35, height: 1.14};
function EngineComparison({data}) {
  const cells = point => point.map((value, i) => <td key={i}>{format(value, 6)}</td>);
  return <Split ratio="1fr 1.05fr">
    <RobotScene q={data.angles} framing={checkView}
      items={[...triad([0, 0, .002], new Quaternion(), .26, {r: .005}), ball(data.reference, .02, blue, {flat: true, opacity: .55}), ...dashed([[data.point[0], data.point[1], .004], data.point], muted, {r: .0025})]}
      labels={[{at: data.point, text: '두 결과가 겹침', color: green, anchor: 'end', dx: -.4, dy: -2.6}, {at: [.26, 0, 0], text: 'x₀', color: '#ff8983'}, {at: [0, .26, 0], text: 'y₀', color: '#84e6b6'}]}/>
    <div className="readout"><h3>팔 끝 좌표 (m)</h3>
      <table className="compare-table"><thead><tr><th/><th>x₀</th><th>y₀</th><th>z₀</th></tr></thead>
        <tbody><tr style={{color: green}}><th>기하학 FK</th>{cells(data.point)}</tr>
          <tr style={{color: blue}}><th>MuJoCo tip</th>{cells(data.reference)}</tr></tbody></table>
      <p>두 점 사이 거리 ≤ {data.errorBound} m</p></div>
  </Split>;
}

export default [
  {
    id:'link-to-base',
    title:'링크에서 잰 좌표를 베이스로 옮기기',
    purpose:'공구 끝은 손목 기준으로 재고, 목표는 베이스 기준으로 줍니다. 둘을 한 좌표계로 모읍니다.',
    lead:'θ를 0°로 두고 원점만 옮겨 보세요. ¹p와 ⁰p 중 어느 쪽이 바뀌나요?',
    figure:'동일한 끝점 p를 두 프레임에서 표현',
    reading: '왼쪽 위 숫자는 좌표를 읽는 프레임입니다. R로 돌린 뒤 링크 원점 ⁰t₁을 더합니다.',
    field: 'ROS 2에서는 tf2가 이 변환을 모아 시각별로 찾아 줍니다.',
    math:String.raw`\begin{aligned}
     {}^{0}\mathbf p&={}^{0}R_1\,{}^{1}\mathbf p+{}^{0}\mathbf t_1\\
     {}^{0}R_1&=\begin{bmatrix}\cos\theta&-\sin\theta\\
      \sin\theta&\cos\theta\end{bmatrix}
    \end{aligned}`,
    code:"a = np.deg2rad(angle_deg)\nc, s = np.cos(a), np.sin(a)\nR = np.array([[c, -s], [s, c]])\np_base = R @ p_link + origin",
    controls:[
      {key:'angle', label:'링크 회전각 θ', initial:36, min:-65, max:95, step:1, unit:'°'},
      {key:'shift', label:'링크 원점 x₀', initial:.28, min:.20, max:.54, step:.01, unit:'m'},
    ],
    motion:{key:'angle', from:-65, to:95, seconds:7},
    compute({angle, shift}) {
      const origin = [shift, shoulderHeight];
      const tip = mapPoint(localTip, angle, origin);
      return {
        origin, tip,
        metrics:[['회전된 링크 벡터 R ¹p', meters(rotate2(localTip, angle))], ['더할 원점 위치 ⁰t₁', meters(origin)]],
        note:'링크의 원점은 베이스보다 0.450 m 위에 있습니다. 주황 화살표가 그 위치입니다.',
      };
    },
    Visual:SingleLink,
  },
  {
    id:'chain-relative',
    title:'팔꿈치 상대각으로 두 변환 잇기',
    purpose:'팔꿈치 엔코더는 위팔을 기준으로 각도를 잽니다. 손끝을 구하려면 어깨부터 차례로 잇습니다.',
    lead:'어깨만 들어 보세요. 두 끝점은 언제 겹치고 언제 벌어지나요?',
    figure:'같은 q₂를 상대각과 절대각으로 넣었을 때의 차이',
    reading: 'T는 회전과 이동을 함께 담은 행렬입니다. 점에는 마지막 성분 1을 붙입니다.',
    field: 'URDF의 joint 값도 부모 링크 기준의 상대각입니다.',
    math:String.raw`\begin{aligned}
      {}^{0}\bar{\mathbf p}&={}^{0}T_1\,{}^{1}T_2\,{}^{2}\bar{\mathbf p}\\
      \phi_{\text{아래팔}}&=q_1+q_2
    \end{aligned}`,
    code:"q1, q2 = np.deg2rad([lift_deg, elbow_deg])\ne = lambda a: np.array([np.cos(a), np.sin(a)])\np_elbow = np.array([0, .45]) + .32 * e(q1)\np_tip = p_elbow + .27 * e(q1 + q2)",
    controls:radControls,
    motion:{key:'lift', from:-120, to:120, seconds:8},
    compute({lift, bend}) {
      const elbow = mapPoint([upper,0], lift, shoulder);
      const tip = mapPoint([lower,0], lift + bend, elbow);
      const alternative = mapPoint([lower,0], bend, elbow);
      return {
        elbow, tip, alternative,
        metrics:[['아래팔 방향 q₁ + q₂', angleLabel(lift+bend)], ['말단 위치 차이', format(Math.hypot(tip[0]-alternative[0],tip[1]-alternative[1])) + ' m']],
        note:lift === 0 ? '어깨각이 0°이면 상대각과 절대각이 같아 두 결과가 겹칩니다.' :
          'q₂를 절대각으로 넣으면 어깨가 돈 만큼이 빠져 끝점이 어긋납니다.',
      };
    },
    Visual:PlanarChain,
  },
  {
    id:'homogeneous-order',
    title:'동차변환의 곱 순서 바꾸기',
    purpose:'그리퍼를 10 mm 밀 때 공구축으로 갈지 작업대축으로 갈지는 곱하는 순서로 정합니다.',
    lead:'순서를 재생해 보세요. 어느 쪽 격자의 원점이 원호를 그리나요?',
    figure:'두 행렬이 점과 격자를 움직이는 순서',
    reading:'오른쪽 행렬부터 작용합니다. 파란 R은 회전, 주황 T는 x축 이동입니다.',
    field: '티치펜던트의 Base/Tool 조그 전환이 바로 이 차이입니다.',
    math:String.raw`\begin{aligned}
       \textcolor{#ff9f6b}{T}\textcolor{#7fb8ff}{R}\bar p&=\begin{bmatrix}\textcolor{#7fb8ff}{R_\theta}p+\textcolor{#ff9f6b}{t}\\1\end{bmatrix}\\
       \textcolor{#7fb8ff}{R}\textcolor{#ff9f6b}{T}\bar p&=\begin{bmatrix}\textcolor{#7fb8ff}{R_\theta}p+\textcolor{#7fb8ff}{R_\theta}\textcolor{#ff9f6b}{t}\\1\end{bmatrix}
    \end{aligned}`,
    code:"R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])\nT = np.eye(3)\nT[0, 2] = dx\np_tr, p_rt = T @ R @ p_h, R @ T @ p_h",
    controls:[
      {key:'progress',label:'두 변환 진행률',initial:100,min:0,max:100,step:1,unit:'%',stopsLabel:'변환 단계로 이동',
        stops:[{label:'출발',value:0},{label:'첫 변환 완료',value:50},{label:'두 변환 완료',value:100}]},
      {key:'angle',label:'회전각 θ',initial:68,min:-25,max:115,step:1,unit:'°'},
      {key:'shift',label:'평행이동 Δx',initial:.24,min:0,max:.24,step:.01,unit:'m'},
    ],
    motion:{key:'progress',from:0,to:100,seconds:5.5,label:'순서 재생'},
    compute({angle, shift, progress}) {
      const at = u => compareOrders(localTip, angle, [shift,0], u);
      const u = progress/100;
      const state = at(u);
      const trace = [[0,.5],[.5,1]].map(([start,finish]) => {
        const end = Math.min(finish,u);
        if (end<=start) return [];
        const steps = Math.ceil(64*(end-start));
        return Array.from({length:steps+1}, (_,i) => at(start+(end-start)*i/steps));
      });
      let note = '오른쪽은 이동을 먼저 해서, 둘째 회전이 옮긴 거리까지 함께 돌립니다.';
      if (progress===0) note = '두 격자는 같은 자리에서 출발합니다.';
      else if (progress<=50) note = '왼쪽은 회전부터, 오른쪽은 이동부터 했습니다.';
      else if (progress===100 && (angle===0 || shift===0)) note = '회전이나 이동이 0이면 순서를 바꿔도 결과가 같습니다.';
      return {...state, trace, metrics:[['왼쪽 현재 점 (x, z)',meters(state.tr)],
        ['오른쪽 현재 점 (x, z)',meters(state.rt)],['현재 두 점 사이',format(state.distance)+' m']],note};
    },
    Visual:OrderComparison,
  },
  {
    id:'yaw-world-xyz',
    title:'베이스 회전과 팔 끝의 공간 좌표',
    purpose:'옆에 놓인 부품까지 닿는지 보려면 베이스가 돈 만큼 손끝 좌표를 돌려야 합니다.',
    lead:'베이스만 90° 돌려 보세요. 어떤 좌표가 그대로 남나요?',
    figure:'베이스가 돌 때 팔 끝이 그리는 궤적',
    reading: 'ψ는 베이스 회전각, r은 팔이 놓인 평면에서 잰 수평 거리입니다.',
    field: '작업대 위 좌표는 대개 베이스 기준 x, y, z로 주고받습니다.',
    math:String.raw`\begin{aligned}
     {}^{0}\mathbf p&=R_z(\psi)
       \begin{bmatrix}r\\0\\z_0\end{bmatrix}\\
     &=(r\cos\psi,\ r\sin\psi,\ z_0)^{\mathsf T}
    \end{aligned}`,
    code:"yaw = np.deg2rad(yaw_deg)\nx, y = r * np.cos(yaw), r * np.sin(yaw)\np_base = np.array([x, y, z])",
    controls:[{key:'view',label:'보기',initial:'3d',options:[['3d','3D 로봇과 윗면 궤적'],['views','옆면과 윗면 투영도']]},
      {key:'yaw',label:'베이스 회전각 ψ',initial:0,min:-180,max:180,step:1,unit:'°'},...radControls],
    motion:{key:'yaw',from:0,to:90,seconds:4},
    compute({yaw, lift, bend}) {
      const {r, z, points} = forward([yaw,lift,bend]);
      return {
        r,z,point:points[2],elbow:mapPoint([upper,0],lift,shoulder),
        metrics:[['팔 평면 (r, z₀)', meters([r,z])], ['베이스 (x₀, y₀, z₀)', meters(points[2])]],
        note:r < -1e-9 ? 'r이 음수이면 팔 끝이 베이스 정면의 반대쪽에 있습니다.' :
          '베이스가 돌면 x와 y만 바뀝니다. 높이 z는 그대로입니다.',
      };
    },
    Visual:YawViews,
  },
  {
    id:'fk-mujoco-check',
    title:'같은 관절각으로 MuJoCo의 말단 위치 검산하기',
    purpose:'직접 짠 순기구학이 시뮬레이터와 맞아야 다음 계산도 믿을 수 있습니다.',
    lead:'베이스 뒤쪽 자세를 골라 보세요. r의 부호는 어떻게 되나요?',
    figure:'MuJoCo 3.13.0의 mj_forward 결과와 웹 FK 비교',
    reading: 'eₚ는 같은 관절각을 넣었을 때 두 끝점 사이의 거리입니다.',
    field: '새 로봇을 붙이면 먼저 자세 몇 개로 URDF와 실물의 끝점을 맞춰 봅니다.',
    math:String.raw`e_p=\left\|{}^{0}\mathbf p_{\mathrm{FK}}-\mathbf p_{\mathrm{tip}}\right\|_2`,
    code:"data = mujoco.MjData(model)\ndata.qpos[:] = np.deg2rad(q_deg)\nmujoco.mj_forward(model, data)\ntip = data.site('tip').xpos.copy()",
    controls:[{key:'pose',label:'검산할 자세',initial:'oblique',options:[
      ['home','기준 자세 (0°, 0°, 0°)'],['oblique','비스듬한 자세 (45°, 25°, −65°)'],
      ['negativeYaw','음의 회전 (−90°, −35°, 70°)'],['behind','베이스 뒤쪽 (135°, 110°, 50°)'],
    ]}],
    compute({pose}) {
      const {angles, reference} = engineCases[pose];
      const {r, points} = forward(angles);
      const point = points[2];
      const error = Math.hypot(...point.map((value,i) => value-reference[i]));
      return {
        angles, reference, point, errorBound:error <= 1e-12 ? '1 × 10⁻¹²' : error.toExponential(3),
        metrics:[['팔 평면 수평 좌표 r', format(r) + ' m'], ['위치 오차 ‖Δp‖₂', error.toExponential(2) + ' m']],
        note:'두 계산이 사실상 같습니다. 남은 차이는 컴퓨터의 반올림입니다.',
      };
    },
    Visual:EngineComparison,
  },
];
