import React from 'react'
import { data, frameAt } from './delay-model.js'

const blue = '#9ac5ff', green = '#8be9cb', rust = '#ffc19f', muted = '#a8b7cb'
const white = '#eff5ff', grid = '#46566b'
const box = '#192536'
const font = { fontFamily: 'system-ui, sans-serif', fontVariantNumeric: 'tabular-nums' }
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
      <text x={zoomX(brakeTimes[d]) - 6} y={y - 5} fill={color} textAnchor="end" fontSize="12">{brakeTimes[d]} ms</text>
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
    lead: '어깨가 올라가는 도중에 시간을 멈췄습니다. 엔코더 표본이 10 ms 늦게 도착하면 제어기는 어느 시점의 각도로 지금의 토크를 정할까요?',
    figure: '엔코더 캡처에서 버퍼를 거쳐 모터 토크까지',
    reading: 'k는 현재 제어 시점, j는 도착한 최신 표본의 시점입니다. 2 ms마다 읽으므로 10 ms 지연이면 다섯 주기 전에 찍은 표본과 그 직전 표본으로 속도를 구합니다.',
    math: String.raw`\begin{aligned}j&=k-d,\quad d=T_d/T_s\\ \dot{\hat q}_k&=(\textcolor{#8be9cb}{q_j}-\textcolor{#ffc19f}{q_{j-1}})/T_s\end{aligned}`,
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
        note: '엔코더는 2 ms마다 각도를 0.05° 단위로 반올림합니다. 버퍼의 연속 두 표본으로 각속도를 추정하며, 0 ms 이전 표본은 초기 정지각 0°로 채웁니다.',
      }
    },
    Visual: EncoderFlow,
  },
  {
    id: 'delay-loop-response',
    title: '지연이 바꾸는 어깨 제어 응답',
    lead: '100 ms에 목표각을 30°로 올립니다. 10 ms와 40 ms 지연에서 어깨가 목표를 얼마나 지나치고 언제 역토크가 걸리는지 비교해 보세요.',
    figure: '같은 PD 제어기에서 센서 지연에 따른 각도와 토크',
    reading: '비례항은 목표각과 도착한 각도의 차이로, 감쇠항은 그 표본에서 구한 속도로 토크를 정합니다. 모터에 실제로 들어가는 토크의 범위는 ±2 N·m입니다.',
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
        note: '100 g 추를 단 1축 팔입니다. 확대도에서 모터 토크가 처음 음수가 된 시각을 짚어 보세요. 아래 표는 목표를 바꾼 100 ms부터 그때까지 걸린 시간을 보여 줍니다.',
      }
    },
    Visual: LoopResponse,
  },
]
