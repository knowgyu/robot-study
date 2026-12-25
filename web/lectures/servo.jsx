import React from 'react'
import { duration, recordings, scrub } from './servo-model.js'

const blue = '#7fb8ff'
const green = '#5fdcb0'
const muted = '#b6b5b2'
const axis = '#555451'
const colors = [blue, green]
const dashes = [undefined, '7 4']
const xAt = (t) => 59 + t * 124
const fw = { fontFamily: 'var(--body-font)', fontVariantNumeric: 'tabular-nums' }
const fixed = (value, digits = 1) => value.toFixed(digits)
const compare = (a, b, unit, digits = 1) => `${fixed(a, digits)} / ${fixed(b, digits)} ${unit}`
const timed = (initial) => ({ key: 'time', label: '재생 시각', initial, min: 0, max: duration, step: 0.02, unit: 's' })
const motion = { key: 'time', from: 0, to: duration, seconds: duration }

function tracePath(samples, column, yAt, changes) {
  return samples.map((sample, i) => {
    const t = i * recordings.samplePeriod
    const x = xAt(t).toFixed(2)
    const y = yAt(sample[column]).toFixed(2)
    if (i === 0) return `M${x} ${y}`
    if (column > 0 && changes.some(([change]) => Math.abs(change - t) < 1e-9)) return `H${x} V${y}`
    return `L${x} ${y}`
  }).join(' ')
}

function targetPath(targets, yAt) {
  const [[start, firstAngle], ...changes] = targets
  return `M${xAt(start)} ${yAt(firstAngle)} ${changes.map(([time, angle]) => `H${xAt(time)} V${yAt(angle)}`).join(' ')} H${xAt(duration)}`
}

function Plot({ data, ticks, top, bottom, torque = false }) {
  const min = ticks[0]
  const max = ticks.at(-1)
  const yAt = (value) => bottom - ((value - min) / (max - min)) * (bottom - top)
  const column = torque ? 1 : 0
  const x = xAt(data.time)
  return <g>
    <text x="15" y={top - 13} fill={muted} fontSize="15">
      {torque ? (data.showCommand ? '토크 (N·m)' : '모터 토크 (N·m)') : '각도 (°)'}
    </text>
    {ticks.map((tick) => <g key={tick}>
      <line x1={xAt(0)} x2={xAt(duration)} y1={yAt(tick)} y2={yAt(tick)} stroke={axis} opacity={tick === 0 ? 0.9 : 0.5} />
      <text x="50" y={yAt(tick) + 4.5} textAnchor="end" fill={muted} fontSize="13">{tick}</text>
    </g>)}
    {[0, 1, 2, 3, 4].map((time) => <g key={time}>
      <line x1={xAt(time)} x2={xAt(time)} y1={top} y2={bottom} stroke={axis} opacity=".5" />
      {torque && <text x={xAt(time)} y={bottom + 20} textAnchor="middle" fill={muted} fontSize="13">{time}</text>}
    </g>)}
    {!torque && <path d={targetPath(data.targets, yAt)} fill="none" stroke={muted} strokeWidth="2" strokeDasharray="2 4" />}
    {torque && data.showCommand && data.traces.map((trace, i) => <path key={trace.name}
      d={tracePath(trace.samples, 2, yAt, data.targets)} fill="none" stroke={colors[i]} strokeWidth="1.5" strokeDasharray="2 3" opacity=".75" />)}
    {data.traces.map((trace, i) => <path key={trace.name}
      d={tracePath(trace.samples, column, yAt, data.targets)} fill="none" stroke={colors[i]} strokeWidth="2.5" strokeDasharray={dashes[i]} />)}
    <line x1={x} x2={x} y1={top} y2={bottom} stroke="#f5f4f1" opacity=".8" />
    {!torque && <circle cx={x} cy={yAt(data.target)} r="4" fill={muted} />}
    {data.current.map((sample, i) => <circle key={i} cx={x} cy={yAt(sample[column])} r={i === 0 ? 5 : 3.3} fill={colors[i]} />)}
    {torque && <text x={xAt(4) - 2} y={bottom + 40} textAnchor="end" fill={muted} fontSize="14">시간 (s)</text>}
  </g>
}

function Pose({ data }) {
  const pivotX = 670
  const pivotY = 131
  const arm = (angle, color, dash, width, key) => <line key={key}
    x1={pivotX} y1={pivotY} x2={pivotX + 60} y2={pivotY}
    transform={`rotate(${-angle} ${pivotX} ${pivotY})`} stroke={color}
    strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />
  return <g>
    <text x="584" y="25" fill="#f5f4f1" fontSize="16" fontWeight="600">{fixed(data.time, 2)} s · 어깨 관절</text>
    <line x1={pivotX - 48} y1={pivotY} x2={pivotX + 73} y2={pivotY} stroke={axis} />
    <text x={pivotX + 76} y={pivotY + 4} fill={muted} fontSize="13">0°</text>
    <line x1={pivotX} y1={pivotY} x2={pivotX} y2={pivotY + 58} stroke={axis} strokeWidth="5" />
    {arm(data.target, muted, '2 4', 2, 'target')}
    {data.current.map(([angle], i) => arm(angle, colors[i], dashes[i], i ? 3 : 5, i))}
    <circle cx={pivotX} cy={pivotY} r="6" stroke="#f5f4f1" strokeWidth="2" fill="#141413" />
    <text x="584" y="221" fill={muted} fontSize="14">목표각 {fixed(data.target)}°</text>
    {data.traces.map(({ name }, i) => {
      const [angle, torque, command] = data.current[i]
      const y = 245 + 49 * i
      return <g key={name}>
        <text x="584" y={y} fill={colors[i]} fontSize="15" fontWeight="600">{name}</text>
        <text x="584" y={y + 19} fill="#f5f4f1" fontSize="14">{fixed(angle)}° · {fixed(torque, 2)} N·m</text>
        {data.showCommand && <text x="584" y={y + 34} fill={muted} fontSize="12">요구 {fixed(command, 2)} N·m</text>}
      </g>
    })}
  </g>
}

function ServoFigure({ data }) {
  return <svg width="100%" height="100%" viewBox="0 0 780 337" role="img" aria-label={data.description} style={fw}>
    <g fontSize="14">
      <line x1="60" x2="82" y1="16" y2="16" stroke={muted} strokeWidth="2" strokeDasharray="2 4" />
      <text x="88" y="21" fill={muted}>목표각</text>
      {data.traces.map(({ name }, i) => <g key={name} transform={`translate(${158 + i * 130} 0)`}>
        <line x1="0" x2="22" y1="16" y2="16" stroke={colors[i]} strokeWidth="2.5" strokeDasharray={dashes[i]} />
        <text x="28" y="21" fill={colors[i]}>{name}</text>
      </g>)}
      {data.showCommand && <text x="426" y="21" fill={muted}>토크 점선 = 요구값</text>}
    </g>
    <Plot data={data} ticks={data.angleTicks} top={52} bottom={149} />
    <Plot data={data} ticks={data.torqueTicks} top={188} bottom={283} torque />
    <line x1="571" x2="571" y1="10" y2="323" stroke={axis} opacity=".6" />
    <Pose data={data} />
  </svg>
}

function experiment(values, schedule, firstName, first, secondName, second,
    metrics, note, angleTicks, torqueTicks = [-2, -1, 0, 1, 2], showCommand = false) {
  const frame = scrub(values.time, schedule, first, second)
  const [a, b] = frame.current
  return {
    ...frame, metrics, note, angleTicks, torqueTicks, showCommand,
    traces: [{ name: firstName, samples: first.samples }, { name: secondName, samples: second.samples }],
    description: `${fixed(frame.time, 2)}초, 목표각 ${frame.target}도. ${firstName} ${fixed(a[0])}도, ${fixed(a[1], 2)} 뉴턴미터. ${secondName} ${fixed(b[0])}도, ${fixed(b[1], 2)} 뉴턴미터.`,
  }
}

export default [
  {
    id: 'servo-gravity',
    title: '중력을 버티는 토크',
    purpose: '추를 단 팔이 제자리에 있으려면 자세와 무게에 맞는 토크를 미리 걸어 줘야 합니다.',
    lead: '추를 200 g으로 바꿔 재생해 보세요. 고정 토크로 버티던 팔은 어디로 가나요?',
    figure: '고정 토크와 자세별 중력 보상의 비교',
    reading: 'rℓ은 링크 무게중심, L은 추까지의 거리입니다. 들수록 모멘트 팔이 cos q로 줄어듭니다.',
    field: '공구를 바꾸면 컨트롤러의 하중 설정부터 고칩니다.',
    math: String.raw`\tau_g(q)=g(m_\ell r_\ell+m_p L)\cos q`,
    code: 'mujoco.mj_step1(model, data)\ndata.ctrl[0] = data.qfrc_bias[0]\nmujoco.mj_step2(model, data)',
    controls: [
      { key: 'load', label: '링크 끝의 추', initial: '100', options: [['0', '0 g'], ['100', '100 g'], ['200', '200 g']] },
      timed(0.68),
    ],
    motion,
    compute(values) {
      const { constant, gravity } = recordings.hold[values.load]
      const held = gravity.samples[0][1]
      const nominal = recordings.nominalTorque
      const note = `35°를 버티는 데 ${fixed(held, 2)} N·m가 필요합니다. 고정한 ${fixed(nominal, 2)} N·m는 ${nominal > held ? '남아서 팔이 올라갑니다.' : '모자라 팔이 내려갑니다.'}`
      return experiment(values, 'hold', '고정 토크', constant, '중력 보상', gravity,
        [['4 s 목표각 − 실제각 · 고정 / 보상', compare(constant.metrics.finalError, gravity.metrics.finalError, '°')],
          ['시뮬레이션 적분 간격', '2 ms'], ['어깨 관절 한계', '±85°']],
        note, [-90, -45, 0, 45, 90], [0, 0.5, 1, 1.5, 2])
    },
    Visual: ServoFigure,
  },
  {
    id: 'servo-feedback',
    title: 'P 제어에 감쇠 더하기',
    purpose: '각도 오차만 보고 밀면 목표를 지나칩니다. 속도까지 읽어 미리 제동합니다.',
    lead: '중력 보상을 꺼 보세요. P와 PD 모두 어디에서 멈추나요?',
    figure: '같은 비례 이득에서 P와 PD의 응답',
    reading: 'τff는 중력 보상, Kₚ항은 각도 오차, Kd항은 지금 속도에 비례합니다.',
    field: '산업용 서보는 전류, 속도, 위치 루프를 겹쳐 같은 일을 합니다.',
    math: String.raw`\tau_c=\tau_{\mathrm{ff}}+K_p(q_d-q)-K_d\dot q`,
    code: 'error = q_goal - q\ntau_ff = bias if gravity_on else 0.0\ncmd = tau_ff + 4.0 * error - kd * speed\ntau = np.clip(cmd, -2.0, 2.0)',
    controls: [
      { key: 'gravity', label: '두 제어기의 중력 보상', initial: 'on', options: [['off', '끄기'], ['on', '켜기']] },
      timed(0.76),
    ],
    motion,
    compute(values) {
      const { p, pd } = recordings.feedback[values.gravity]
      const note = values.gravity === 'on'
        ? 'PD는 빨라질수록 반대로 당겨 덜 지나칩니다.'
        : '중력 보상이 없으면 오차가 남아야 팔을 버틸 수 있습니다.'
      return experiment(values, 'step', 'P', p, 'PD', pd,
        [['최대각 · P / PD', compare(p.metrics.peakAngle, pd.metrics.peakAngle, '°')],
          ['4 s 목표각 − 실제각 · P / PD', compare(p.metrics.finalError, pd.metrics.finalError, '°')],
          ['Kₚ / PD의 Kd', '4 N·m/rad / 0.5 N·m·s/rad']],
        note, [-30, -10, 10, 30, 50])
    },
    Visual: ServoFigure,
  },
  {
    id: 'servo-saturation',
    title: '토크 포화와 적분 누적',
    purpose: '모터가 한계 토크를 내는 동안 쌓인 적분은 목표가 바뀐 뒤에도 팔을 밀어냅니다.',
    lead: '0.72초 직후를 천천히 보세요. 두 모터는 언제 제동을 시작하나요?',
    figure: '적분 제한 유무에 따른 각도와 모터 토크',
    reading: 'I는 쌓인 각도 오차입니다. 요구 토크 τc가 한계를 넘으면 실제 토크는 τa에 머뭅니다.',
    field: 'ros2_control의 PID에도 적분 한계와 anti-windup 설정이 있습니다.',
    math: String.raw`\begin{aligned}\tau_c &= \tau_g+K_pe-K_d\dot q+K_i I\\ \tau_a&=\operatorname{clip}(\tau_c,-2,2)\end{aligned}`,
    code: 'saturated = (cmd >= 2 and e > 0)\nsaturated |= (cmd <= -2 and e < 0)\nif not saturated:\n    integral += e * dt',
    controls: [
      { key: 'command', label: '요구 토크 표시', initial: 'yes', options: [['no', '숨기기'], ['yes', '보이기']] },
      timed(0.72),
    ],
    motion,
    compute(values) {
      const { plain, guarded } = recordings.pid
      return experiment(values, 'pid', '기본 PID', plain, '적분 제한', guarded,
        [['하강 후 토크 ≤ 0까지 · 기본 / 제한', compare(plain.metrics.brakingDelay, guarded.metrics.brakingDelay, 's', 3)],
          ['이득 Kₚ / Kd / Kᵢ (rad 기준)', '6 / 0.3 / 16'], ['최대각 · 기본 / 제한', compare(plain.metrics.peakAngle, guarded.metrics.peakAngle, '°')]],
        '한계에 닿은 동안 적분을 멈추면, 목표가 바뀌자마자 제동합니다.',
        [-10, 0, 15, 30, 45, 60], values.command === 'yes' ? [-2, 0, 2, 4, 6, 8] : undefined,
        values.command === 'yes')
    },
    Visual: ServoFigure,
  },
  {
    id: 'servo-tuning',
    title: '정착 시간과 오버슈트 조율',
    purpose: '집기를 시작할 시각은 팔이 허용 범위에 들어와 머무는 때입니다. 그 기준으로 이득을 고릅니다.',
    lead: 'Kd를 0.1에서 0.8로 올려 보세요. 오버슈트와 정착 시간이 함께 줄어드나요?',
    figure: '선택한 PD 이득과 기준 이득의 계단 응답',
    reading: '오버슈트는 목표각을 넘어선 최대 각도입니다.',
    field: '조율할 때는 실제 하중을 단 채로 가장 무거운 자세부터 봅니다.',
    math: String.raw`\max_{t\ge t_0}\bigl(0,q(t)-q_d\bigr),\quad t_0=0.40\,\mathrm{s}`,
    code: 'error = goal_deg - angle_deg[step:]\novershoot = max(0.0, -error.min())\noutside = np.flatnonzero(abs(error) > 1)',
    controls: [
      { key: 'kp', label: 'Kₚ (N·m/rad)', initial: '8', options: ['2', '4', '6', '8'].map((n) => [n, n]) },
      { key: 'kd', label: 'Kd (N·m·s/rad)', initial: '0.1', options: ['0.1', '0.25', '0.5', '0.8'].map((n) => [n, n]) },
      timed(0.8),
    ],
    motion,
    compute(values) {
      const selected = recordings.tuning[`${values.kp}/${values.kd}`]
      const reference = recordings.tuning['4/0.5']
      const a = selected.metrics
      const b = reference.metrics
      return experiment(values, 'step', '선택 이득', selected, '기준 이득', reference,
        [['±1° 정착 · 선택 / 기준', compare(a.settlingTime, b.settlingTime, 's', 3)],
          ['오버슈트 · 선택 / 기준', compare(a.overshoot, b.overshoot, '°', 2)],
          ['포화 시간 합 · 선택 / 기준', compare(a.clippedTime, b.clippedTime, 's', 3)]],
        '초록 점선은 Kₚ = 4, Kd = 0.5입니다. 4초까지 ±1° 안에 머문 시각을 잽니다.',
        [-10, 5, 20, 35, 50])
    },
    Visual: ServoFigure,
  },
]
