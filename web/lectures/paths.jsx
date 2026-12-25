import React from 'react';
import {LineChart} from '../lecture-ui.jsx';
import {
  accelerationLimit, armPoints, quintic, quinticPeaks, shortestDuration,
  trajectoryAt, velocityLimit, viaAt,
} from './path-model.js';
import {palette, Plane, PlaneLegend, PlaneMark, PlaneTrace, samples} from './path-visual.jsx';

const progress = {key: 'progress', label: '경로 진행률', initial: 50, min: 0, max: 100, step: 1, unit: '%'};
const motion = {key: 'progress', from: 0, to: 100, seconds: 7};
const metric = (value, unit, digits = 1) => `${value.toFixed(digits)} ${unit}`;
const jointTrace = samples(100, fraction => trajectoryAt(fraction).jointTip);
const cartesianTrace = samples(100, fraction => trajectoryAt(fraction).cartesianTip);

function Interpolation({values, data}) {
  const byJoint = values.method === 'joint';
  const color = byJoint ? palette.blue : palette.green;
  const points = armPoints(byJoint ? data.joint : data.cartesian);
  return <Plane label="관절 보간과 직교 보간으로 움직인 팔 끝의 경로">
    <PlaneTrace points={jointTrace} color={palette.blue} width={3}/>
    <PlaneTrace points={cartesianTrace} color={palette.green} width={3} dash="7 4"/>
    <PlaneTrace points={points} color={color} width={9} opacity={0.38}/>
    {points.map((point, index) => <PlaneMark key={index} point={point}
      radius={index === 2 ? 6 : 4.5} fill={color}/>)}
    {[jointTrace[0], jointTrace.at(-1)].map((point, index) =>
      <PlaneMark key={index} point={point} radius={5} fill="none" stroke={palette.white} strokeWidth="1.5"/>)}
    <PlaneMark point={byJoint ? data.cartesianTip : data.jointTip} radius={6}
      fill={byJoint ? palette.green : palette.blue} stroke={palette.white} strokeWidth="1.3"/>
    <PlaneLegend title="팔 끝이 지나온 자리" entries={[
      {label: '관절각을 보간한 FK', color: palette.blue},
      {label: '직선을 따라가는 IK', color: palette.green, dash: '7 4'},
      {label: '현재 팔 끝 두 위치', color: palette.white, dot: true},
    ]}/>
  </Plane>;
}

const signals = {
  position: {label: '어깨각 (°)', color: palette.blue, domain: [0, 100]},
  velocity: {label: '어깨 속도 (°/s)', color: palette.green, limit: velocityLimit, domain: [0, 150]},
  acceleration: {label: '어깨 가속도 (°/s²)', color: palette.rust, limit: accelerationLimit, domain: [-365, 365]},
};

function TimeScaling({values}) {
  const signal = signals[values.signal];
  const duration = values.duration;
  const series = [{
    name: '계획 궤적', color: signal.color,
    points: samples(120, u => [u * duration, quintic(u, duration)[values.signal]]),
  }];
  if (signal.limit) {
    series.push({
      name: '허용 상한', color: palette.muted, dash: true,
      points: [[0, signal.limit], [duration, signal.limit]],
    });
    if (values.signal === 'acceleration') series.push({
      name: '허용 하한', color: palette.hot, dash: true,
      points: [[0, -signal.limit], [duration, -signal.limit]],
    });
  }
  return <LineChart series={series} xLabel="시간 (s)" yLabel={signal.label}
    cursor={values.progress * duration / 100} xDomain={[0, duration]} yDomain={signal.domain}/>;
}

function ViaContinuity({values}) {
  const signal = signals[values.signal];
  const series = values.signal === 'velocity' ? [
    {name: '선형 연결', points: [[0, 17.5], [2, 17.5], null, [2, 27.5], [4, 27.5]], color: palette.blue, dash: true},
    {name: '경유점에서 정지', points: samples(160, u => [4 * u, viaAt(4 * u, 'stop').velocity]), color: palette.green},
  ] : [
    {name: '선형 연결', points: [[0, 0], [2, 35], [4, 90]], color: palette.blue, dash: true},
    {name: '경유점에서 정지', points: samples(160, u => [4 * u, viaAt(4 * u, 'stop').position]), color: palette.green},
  ];
  series.push({
    name: '경유 시각', color: palette.rust, dash: true,
    points: [[2, 0], [2, values.signal === 'position' ? 100 : 60]],
  });
  return <LineChart series={series} xLabel="시간 (s)" yLabel={signal.label} cursor={values.progress * 4 / 100}
    xDomain={[0, 4]} yDomain={values.signal === 'position' ? [0, 100] : [0, 60]}/>;
}

export default [
  {
    id: 'joint-cartesian-path', title: '관절의 직선과 공구의 직선',
    purpose: '좁은 홈에서 공구를 곧게 빼려면 도착점뿐 아니라 중간 길도 정해야 합니다.',
    lead: '절반에서 멈춰 보세요. 두 팔 끝은 얼마나 떨어져 있나요?',
    figure: '어깨 기준 작업 평면의 팔 끝 경로',
    reading: 's는 진행률, q는 관절각, p는 팔 끝 위치입니다.',
    field: '로봇 언어의 MoveJ와 MoveL, MoveIt Pilz 플래너의 PTP와 LIN이 이 둘입니다.',
    math: String.raw`\begin{aligned}q_J(s)&=(1-s)q_A+s q_B\\p_J(s)&=\operatorname{FK}(q_J(s))\\p_C(s)&=(1-s)p_A+s p_B\end{aligned}`,
    code: 'q_joint = (1 - s) * q_start + s * q_end\np_joint = fk(q_joint)\np_cart = (1 - s) * p_start + s * p_end\nq_cart = ik(p_cart, elbow_sign=1)',
    controls: [
      {key: 'method', label: '움직이는 팔', initial: 'joint', options: [['joint', '관절 보간'], ['cartesian', '직교 보간']]},
      progress,
    ],
    motion,
    compute: values => {
      const data = trajectoryAt(values.progress / 100);
      const difference = Math.hypot(...data.jointTip.map((value, index) => value - data.cartesianTip[index]));
      return {
        ...data,
        metrics: [
          ['관절 보간 (어깨, 팔꿈치)', `(${data.joint.map(value => value.toFixed(1)).join(', ')})°`],
          ['직교 보간 (어깨, 팔꿈치)', `(${data.cartesian.map(value => value.toFixed(1)).join(', ')})°`],
          ['현재 팔 끝 사이 거리', metric(difference * 1000, 'mm')],
        ],
        note: difference < 1e-8
          ? '양 끝에서는 두 방법이 같은 자세입니다. 가운데를 보세요.'
          : '관절을 고르게 움직이면 팔 끝은 휘어집니다. 곧게 가려면 매 순간 IK를 풉니다.',
      };
    },
    Visual: Interpolation,
  },
  {
    id: 'quintic-time-scaling', title: '같은 회전에 다른 이동 시간',
    purpose: '같은 동작을 몇 초까지 줄일 수 있는지는 관절의 속도와 가속도 한계가 정합니다.',
    lead: '이동 시간을 줄여 보세요. 속도와 가속도 중 무엇이 먼저 넘나요?',
    figure: '5차 시간 스케일링과 관절 한계',
    reading: 'T는 이동 시간입니다. 양 끝에서 속도와 가속도가 모두 0인 식입니다.',
    field: 'Ruckig과 TOPP-RA가 한계 안에서 가장 빠른 시간을 계산해 줍니다.',
    math: String.raw`\begin{aligned}u&=t/T,\quad s(u)=10u^3-15u^4+6u^5\\\dot q&=\Delta q\,s'(u)/T,\quad \ddot q=\Delta q\,s''(u)/T^2\end{aligned}`,
    code: 'u = t / T\nq = dq * (10*u**3 - 15*u**4 + 6*u**5)\nqd = dq * 30*u**2 * (1-u)**2 / T\nqdd = dq * 60*u*(1-u)*(1-2*u) / T**2',
    controls: [
      {key: 'duration', label: '이동 시간', initial: 2, min: 1.2, max: 5, step: 0.05, unit: 's'},
      {key: 'signal', label: '그래프', initial: 'velocity', options: [['position', '각도'], ['velocity', '속도'], ['acceleration', '가속도']]},
      {...progress, label: '이동 시간 비율'},
    ],
    motion,
    compute: ({duration}) => {
      const peaks = quinticPeaks(duration);
      const speedOK = peaks.velocity <= velocityLimit;
      const accelerationOK = peaks.acceleration <= accelerationLimit;
      return {
        metrics: [
          ['최대 속도 / 한계', `${peaks.velocity.toFixed(1)} / ${velocityLimit} °/s`],
          ['최대 가속도 크기 / 한계', `${peaks.acceleration.toFixed(1)} / ${accelerationLimit} °/s²`],
          ['계획 판정', speedOK && accelerationOK ? '두 한계 충족' : speedOK ? '가속도 초과' : accelerationOK ? '속도 초과' : '속도·가속도 초과'],
        ],
        note: `한계를 지키는 가장 짧은 시간은 ${shortestDuration.toFixed(2)}초입니다. 시간을 반으로 줄이면 가속도는 네 배가 됩니다.`,
      };
    },
    Visual: TimeScaling,
  },
  {
    id: 'via-point-continuity', title: '경유점 앞뒤의 속도',
    purpose: '경유점에서 속도가 갑자기 바뀌면 모터가 튑니다. 앞뒤 구간의 속도를 맞춥니다.',
    lead: '속도 그래프의 2초를 보세요. 어느 방식이 끊기나요?',
    figure: '같은 경유각을 지나는 두 시간 배치',
    reading: '2⁻와 2⁺는 경유점 직전과 직후입니다. 두 속도가 같아야 이어집니다.',
    field: '멈추지 않고 지나가려면 블렌드 반경(zone)을 줍니다.',
    math: String.raw`\begin{aligned}\dot q_{\rm lin}(2^-)&=17.5\ ^\circ/\mathrm{s},\quad \dot q_{\rm lin}(2^+)=27.5\ ^\circ/\mathrm{s}\\\dot q_{\rm quintic}(2^-)&=\dot q_{\rm quintic}(2^+)=0\end{aligned}`,
    code: 'q0, dq, t0 = (0, 35, 0) if t < 2 else (35, 55, 2)\nu = (t - t0) / 2\nq_lin = q0 + dq * u\nq_stop = q0 + dq * (10*u**3 - 15*u**4 + 6*u**5)',
    controls: [
      {key: 'signal', label: '그래프', initial: 'velocity', options: [['position', '각도'], ['velocity', '속도']]},
      {...progress, label: '이동 시간 비율'},
    ],
    motion,
    compute: values => {
      const time = 4 * values.progress / 100;
      const linear = viaAt(time, 'linear');
      const stop = viaAt(time, 'stop');
      return {
        metrics: [
          ['현재 시각', metric(time, 's', 2)],
          ['선형 연결', time === 2 && values.signal === 'velocity' ? '17.5 → 27.5 °/s'
            : values.signal === 'velocity' ? metric(linear.velocity, '°/s') : metric(linear.position, '°')],
          ['경유점에서 정지', values.signal === 'velocity' ? metric(stop.velocity, '°/s') : metric(stop.position, '°')],
        ],
        note: '선형 연결은 2초에서 속도가 뜁니다. 5차식은 멈췄다 가므로 이어집니다.',
      };
    },
    Visual: ViaContinuity,
  },
];
