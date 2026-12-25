import React from 'react'
import { data, frameAt } from './delay-model.js'

const blue = '#7fb8ff', green = '#5fdcb0', rust = '#ff9f6b', muted = '#b6b5b2'
const white = '#f5f4f1', grid = '#555451'
const box = '#222220'
const font = { fontFamily: 'var(--body-font)', fontVariantNumeric: 'tabular-nums' }
const signed = (n, digits) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`
const labelAngle = (n, digits = 2) => `${signed(n, digits)}°`
const labelTorque = (n) => `${signed(n, 2)} N·m`
const duration = data.durationMs
const sampleTime = (initial) => ({ key: 'time', label: '재생 시각', initial, min: 0, max: duration, step: data.sampleMs, unit: 'ms' })
const play = { key: 'time', from: 0, to: duration, seconds: 5 }
const brakeTimes = Object.fromEntries(Object.entries(data.traces)
  .map(([delay, trace]) => [delay, data.stepMs + trace.reverseAfterStepMs]))

function EncoderFlow({ data: { frame, delay } }) {
  const slots = 23
  const slotX = (i) => 46 + i * (668 / (slots - 1))
  const slotsFrom = frame.k - slots + 1
  const selected = frame.j - slotsFrom
  const xRead = slotX(selected)
  const xNow = slotX(slots - 1)
  const arm = (angle, color, dash, width) => <line x1="596" x2="697" y1="275" y2="275" stroke={color}
    strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" transform={`rotate(${-angle} 596 275)`}/>
  return <svg viewBox="0 0 760 321" width="100%" height="100%" style={font} role="img" aria-label={
    `${frame.timeMs} ms 실제각 ${labelAngle(frame.actual)}. ${frame.readTimeMs} ms 표본 ${labelAngle(frame.measured)}로 계산한 모터 토크 ${labelTorque(frame.torque)}.`}>
    <defs><marker id="delay-flow-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
      <path d="M0 0L6 3L0 6z" fill={muted}/>
    </marker></defs>
    <g fontSize="15">
      <rect x="20" y="15" width="216" height="76" rx="6" fill={box}/>
      <text x="34" y="42" fill={blue}>엔코더 · {frame.timeMs} ms</text>
      <text x="34" y="68" fill={white}>새 표본 {labelAngle(frame.captured)}</text>
      <line x1="237" y1="53" x2="267" y2="53" stroke={muted} markerEnd="url(#delay-flow-arrow)"/>
      <rect x="270" y="15" width="217" height="76" rx="6" fill={box}/>
      <text x="284" y="42" fill={green}>버퍼 · {frame.readTimeMs} ms 표본 읽기</text>
      <text x="284" y="68" fill={white}>읽은 각도 {labelAngle(frame.measured)}</text>
      <line x1="488" y1="53" x2="518" y2="53" stroke={muted} markerEnd="url(#delay-flow-arrow)"/>
      <rect x="521" y="15" width="217" height="76" rx="6" fill={box}/>
      <text x="535" y="42" fill={rust}>제어기 · {frame.timeMs} ms</text>
      <text x="535" y="68" fill={white}>모터 토크 {labelTorque(frame.torque)}</text>
    </g>
    <text x="20" y="120" fill={muted} fontSize="14">엔코더 버퍼 · 한 칸 {data.sampleMs} ms</text>
    <line x1={slotX(0)} y1="156" x2={xNow} y2="156" stroke={grid} strokeWidth="2"/>
    {Array.from({length: slots}, (_, i) => <g key={i}>
      <circle cx={slotX(i)} cy="156" r="5.5" stroke={i + slotsFrom < 0 ? muted : grid}
        strokeDasharray={i + slotsFrom < 0 ? '2 2' : undefined} fill={i + slotsFrom < 0 ? box : grid}/>
    </g>)}
    <circle cx={xNow} cy="156" r="11" fill="none" stroke={blue} strokeWidth="2"/>
    <rect x={slotX(selected - 1) - 5} y="151" width="10" height="10" fill={rust}/>
    <circle cx={xRead} cy="156" r="6.5" fill={green}/>
    <text x="22" y="190" fill={green} fontSize="14">● 읽은 표본 {frame.readTimeMs} ms</text>
    <text x="251" y="190" fill={rust} fontSize="14">■ 바로 전 {frame.readTimeMs - data.sampleMs} ms</text>
    <text x="555" y="190" fill={blue} fontSize="14">○ 방금 캡처 {frame.timeMs} ms</text>
    <line x1="20" y1="208" x2="738" y2="208" stroke={grid}/>
    <text x="22" y="238" fontSize="16" fill={blue}>실제각 {labelAngle(frame.actual)}</text>
    <text x="22" y="266" fontSize="16" fill={green}>읽은 각도 {labelAngle(frame.measured)} · {delay} ms 전</text>
    <text x="22" y="294" fontSize="16" fill={rust}>각속도 추정 {signed(frame.velocity, 0)} °/s</text>
    <line x1="558" x2="718" y1="275" y2="275" stroke={grid}/>
    <text x="721" y="280" fill={muted} fontSize="13">0°</text>
    {arm(frame.actual, blue, undefined, 6)}
    {arm(frame.measured, green, '6 5', 3)}
    <circle cx="596" cy="275" r="6" fill={box} stroke={white}/>
  </svg>
}

const plotX = (time) => 58 + time / duration * 492
const plotSeries = Object.fromEntries(Object.entries(data.traces).map(([delay, trace]) => {
  const lines = [0, 2].map((column) => {
    const [lo, hi, top, bottom] = column === 0 ? [-5, 45, 55, 145] : [-2, 2, 186, 275]
    const yAt = (n) => bottom - (n - lo) / (hi - lo) * (bottom - top)
    const path = trace.samples.map((sample, i) => {
      const x = plotX(i * data.sampleMs).toFixed(2)
      const y = yAt(sample[column]).toFixed(2)
      if (!i) return `M${x} ${y}`
      return column === 0 ? `L${x} ${y}` : `H${x}V${y}`
    }).join(' ')
    return { yAt, path, top, bottom }
  })
  return [delay, lines]
}))

function LoopResponse({ data: { baseline, delayed, delay } }) {
  const x = plotX(delayed.timeMs)
  const a = plotSeries['0']
  const b = plotSeries[delay]
  const zoomStart = Math.floor((Math.min(...Object.values(brakeTimes)) - 8) / 10) * 10
  const zoomEnd = Math.ceil((Math.max(...Object.values(brakeTimes)) + 8) / 10) * 10
  const zoomX = t => 584 + 150 * (t - zoomStart) / (zoomEnd - zoomStart)
  return <svg viewBox="0 0 760 321" width="100%" height="100%" style={font} role="img" aria-label={
    `${delayed.timeMs} ms, 지연 0 ms에서 ${labelAngle(baseline.actual)}, ${labelTorque(baseline.torque)}. 지연 ${delay} ms에서 ${labelAngle(delayed.actual)}, ${labelTorque(delayed.torque)}.`}>
    <g fontSize="14">
      <path d="M60 17h21" fill="none" stroke={muted} strokeDasharray="2 4" strokeWidth="2"/><text x="88" y="22" fill={muted}>목표</text>
      <path d="M148 17h21" fill="none" stroke={blue} strokeWidth="2.5"/><text x="176" y="22" fill={blue}>0 ms</text>
      <path d="M244 17h21" fill="none" stroke={green} strokeDasharray="7 4" strokeWidth="2.5"/><text x="272" y="22" fill={green}>{delay} ms</text>
    </g>
    {a.map(({ yAt, path, top, bottom }, i) => {
      const angle = i === 0
      const ticks = angle ? [0, 15, 30, 45] : [-2, -1, 0, 1, 2]
      const values = angle ? [baseline.actual, delayed.actual] : [baseline.torque, delayed.torque]
      return <g key={i}>
        <text x="15" y={top - 14} fill={muted} fontSize="15">{angle ? '각도 (°)' : '모터 토크 (N·m)'}</text>
        {ticks.map((tick) => <g key={tick}>
          <line x1={plotX(0)} x2={plotX(duration)} y1={yAt(tick)} y2={yAt(tick)} stroke={grid} opacity={tick === 0 ? 1 : .55}/>
          <text x="48" y={yAt(tick) + 4} fill={muted} textAnchor="end" fontSize="12.5">{tick}</text>
        </g>)}
        {[0, 400, 800, 1200, 1600].map((t) => <g key={t}>
          <line x1={plotX(t)} x2={plotX(t)} y1={top} y2={bottom} stroke={grid} opacity=".55"/>
          {!angle && <text x={plotX(t)} y={bottom + 19} fill={muted} textAnchor="middle" fontSize="12.5">{t}</text>}
        </g>)}
        {angle && <path d={`M${plotX(0)} ${yAt(0)}H${plotX(data.stepMs)}V${yAt(data.targetDeg)}H${plotX(duration)}`}
          fill="none" stroke={muted} strokeWidth="2" strokeDasharray="2 4"/>}
        <path d={path} fill="none" stroke={blue} strokeWidth="2.4"/>
        <path d={b[i].path} fill="none" stroke={green} strokeDasharray="7 4" strokeWidth="2.4"/>
        <line x1={x} x2={x} y1={top} y2={bottom} stroke={white} opacity=".8"/>
        <circle cx={x} cy={yAt(values[0])} r="5" fill={blue}/>
        <circle cx={x} cy={yAt(values[1])} r="3" fill={green}/>
      </g>
    })}
    <text x="550" y="314" fill={muted} fontSize="14" textAnchor="end">시간 (ms)</text>
    <line x1="568" y1="20" x2="568" y2="296" stroke={grid}/>
    <g fontSize="15">
      <text x="583" y="45" fill={white}>{delayed.timeMs} ms · 목표 {delayed.target}°</text>
      <text x="583" y="89" fill={blue}>0 ms 지연</text>
      <text x="583" y="113" fill={white}>{labelAngle(baseline.actual)} · {labelTorque(baseline.torque)}</text>
      <text x="583" y="155" fill={green}>{delay} ms 지연</text>
      <text x="583" y="179" fill={white}>{labelAngle(delayed.actual)} · {labelTorque(delayed.torque)}</text>
    </g>
    <text x="583" y="211" fill={white} fontSize="14">첫 음의 토크 · 시간축 확대</text>
    {[[0, 236, blue], [delay, 265, green]].map(([d, y, color]) => <g key={d}>
      <line x1={zoomX(zoomStart)} x2={zoomX(zoomEnd)} y1={y} y2={y} stroke={grid} />
      <circle cx={zoomX(brakeTimes[d])} cy={y} r="4" fill={color} />
      <text x={zoomX(brakeTimes[d]) + (brakeTimes[d] < (zoomStart + zoomEnd) / 2 ? 7 : -6)} y={y - 5} fill={color} textAnchor={brakeTimes[d] < (zoomStart + zoomEnd) / 2 ? 'start' : 'end'} fontSize="12">{brakeTimes[d]} ms</text>
    </g>)}
    {delayed.timeMs >= zoomStart && delayed.timeMs <= zoomEnd && <line
      x1={zoomX(delayed.timeMs)} x2={zoomX(delayed.timeMs)} y1="216" y2="273" stroke={white} strokeDasharray="2 4" />}
    <text x={zoomX(zoomStart)} y="292" fill={muted} fontSize="12">{zoomStart} ms</text>
    <text x={zoomX(zoomEnd)} y="292" fill={muted} textAnchor="end" fontSize="12">{zoomEnd} ms</text>
  </svg>
}

const candidates = Object.keys(data.traces).map((delay) => [delay, `${delay} ms`])

export default [
  {
    id: 'delay-encoder-buffer',
    title: '제어기가 읽는 과거의 각도',
    purpose: '제어기가 읽은 각도는 이미 지난 각도입니다. 언제 잰 값인지부터 맞춥니다.',
    lead: '지연을 40 ms로 바꿔 보세요. 읽은 각도와 실제각은 얼마나 벌어지나요?',
    figure: '엔코더 캡처에서 버퍼를 거쳐 모터 토크까지',
    reading: 'k는 지금, j는 도착한 표본의 번호입니다. 10 ms 지연이면 5표본 전입니다.',
    field: '로그에는 받은 시각이 아니라 잰 시각을 남깁니다.',
    math: String.raw`\begin{aligned}j&=k-d,\quad d=T_d/T_s\\ \dot{\hat q}_k&=(\textcolor{#5fdcb0}{q_j}-\textcolor{#ff9f6b}{q_{j-1}})/T_s\end{aligned}`,
    code: 'j = k - delay_samples\nq = encoder_rad(j)\nspeed = (q - encoder_rad(j - 1)) / dt',
    controls: [{ key: 'delay', label: '센서 지연', initial: '10', options: candidates }, sampleTime(320)],
    motion: play,
    compute(values) {
      const delay = Number(values.delay)
      const frame = frameAt(delay, values.time)
      return {
        frame, delay,
        metrics: [['센서 지연', `${delay} ms · ${frame.k - frame.j}개 표본`],
          ['실제각 − 읽은 각도', labelAngle(frame.actual - frame.measured)], ['엔코더 양자화 간격', '0.05°']],
        note: '제어기가 아는 각도는 늘 실제보다 뒤처집니다. 움직일 때만 차이가 납니다.',
      }
    },
    Visual: EncoderFlow,
  },
  {
    id: 'delay-loop-response',
    title: '지연이 바꾸는 어깨 제어 응답',
    purpose: '통신이 느려진 뒤 팔이 목표를 지나친다면, 첫 제동이 얼마나 늦었는지 봅니다.',
    lead: '40 ms로 바꿔 보세요. 제동은 몇 ms 늦고, 팔은 몇 도 더 지나치나요?',
    figure: '같은 PD 제어기에서 센서 지연에 따른 각도와 토크',
    reading: '지난 각도 qⱼ로 토크를 정합니다. 모터는 ±2 N·m까지만 냅니다.',
    field: '그래서 관절 제어는 1 kHz 안팎의 실시간 루프에 따로 둡니다.',
    math: String.raw`\begin{aligned}\tau_c &= \tau_{g,0}\cos q_j+K_p(q_d-q_j)-K_d\dot{\hat q}_k\\ \tau_a &= \operatorname{clip}(\tau_c,-2,2)\end{aligned}`,
    code: 'bias = bias_at_zero * np.cos(q)\ncommand = bias + kp * (goal - q) - kd * speed\ntorque = np.clip(command, -2.0, 2.0)',
    controls: [{ key: 'delay', label: '0 ms와 비교할 지연', initial: '10', options: candidates.slice(1) }, {
      ...sampleTime(brakeTimes[0]),
      stops: [{ value: data.stepMs, label: '목표 변경' }, ...Object.entries(brakeTimes)
        .map(([delay, value]) => ({ value, label: delay + ' ms 첫 역토크' }))],
    }],
    motion: play,
    compute(values) {
      const delay = Number(values.delay)
      const baseline = frameAt(0, values.time)
      const delayed = frameAt(delay, values.time)
      const before = data.traces[0]
      const after = data.traces[delay]
      return {
        baseline, delayed, delay,
        metrics: [['최대 초과각 · 0 ms / 선택', `${before.overshootDeg.toFixed(2)} / ${after.overshootDeg.toFixed(2)}°`],
          ['목표 변경 → 첫 역토크 · 0 ms / 선택', `${before.reverseAfterStepMs} / ${after.reverseAfterStepMs} ms`],
          ['Kₚ / Kd', '12 N·m/rad / 0.4 N·m·s/rad']],
        note: '늦게 안 만큼 늦게 제동합니다. 시간은 목표를 바꾼 100 ms부터 잽니다.',
      }
    },
    Visual: LoopResponse,
  },
]
