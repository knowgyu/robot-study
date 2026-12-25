import React, {useMemo} from 'react';
import {bypass, chunkLengths, chunkRollout, chunkStudy, clearanceOf, cloneRollout, demos, demoWaypoints, detour, guide, integrate,
  obstacle, regression, steps, stride, trialCount} from './imitation-model.js';
import {Arrow, Axes, color, line, minus, Sheet, signed, T} from './figure-kit.jsx';

const {blue, green, orange, ink, soft, muted, grid, axis, ground} = color;
const actPaper = ['ACT, 2023', 'https://arxiv.org/abs/2304.13705'];

function Obstacle({x, y, scale, label = '장애물'}) {
  const r = obstacle.radius * scale;
  return <g><circle cx={x(obstacle.x)} cy={y(0)} r={r} fill="#4a2c1d" stroke={orange} strokeWidth="1.5"/>
    <T x={x(obstacle.x)} y={y(0) + r * .62} anchor="middle" fill="#ffd9c2">{label}</T></g>;
}
const Gripper = ({x, y, fill = ink}) => <g transform={`translate(${x} ${y})`}>
  <path d="M-13 -11H3M-13 11H3M-13 -15V15" stroke={fill} strokeWidth="5" fill="none" strokeLinecap="round"/><circle r="4" fill={fill}/></g>;

// 1 ---------------------------------------------------------------------------------------------
const cloneX = x => 62 + x * 2.02;
const cloneY = y => 235 - y * 1.72;
const errorY = v => 415 - v * .62;
function CloneVisual({values, data}) {
  const {path, now} = data;
  const shown = path.slice(0, now.k + 1);
  return <Sheet label={`${now.k}스텝에서 공구가 기준 경로를 ${now.deviation.toFixed(1)} mm 벗어났습니다.`}>
    <g fill="none" strokeWidth="1.4">
      {values.data === 'recovery' && demos.recovery.map((d, i) => <path key={'r' + i} d={line(d.map(([x, y]) => [cloneX(x), cloneY(y)]))} stroke={green} opacity=".42"/>)}
      {demos.normal.map((d, i) => <path key={i} d={line(d.map(([x, y]) => [cloneX(x), cloneY(y)]))} stroke={blue} opacity=".45"/>)}
    </g>
    <path d={line(path.map(p => [cloneX(p.x), cloneY(p.y)]))} stroke={orange} strokeWidth="1.5" strokeDasharray="3 5" fill="none" opacity=".55"/>
    <path d={line(shown.map(p => [cloneX(p.x), cloneY(p.y)]))} stroke={orange} strokeWidth="4" fill="none" strokeLinejoin="round"/>
    <Gripper x={cloneX(now.x)} y={cloneY(now.y)}/>
    {now.k < steps && <>
      <Arrow from={[cloneX(now.x) + 16, cloneY(now.y)]} to={[cloneX(now.x) + 64, cloneY(now.y + now.action * 4.5)]} stroke={orange} width={3}/>
      <Arrow from={[cloneX(now.x) + 16, cloneY(now.y)]} to={[cloneX(now.x) + 64, cloneY(now.y + now.expert * 4.5)]} stroke={ink} width={2} dash="5 4"/></>}
    <g><path d="M64 28h26" stroke={blue} strokeWidth="3"/><T x={98} y={33} fill={blue}>시연 16회</T>
      {values.data === 'recovery' && <><path d="M190 28h26" stroke={green} strokeWidth="3"/><T x={224} y={33} fill={green}>복구 시연</T></>}
      <path d="M322 28h26" stroke={orange} strokeWidth="4"/><T x={356} y={33} fill={orange}>정책 실행</T>
      <path d="M452 28h26" stroke={ink} strokeWidth="2" strokeDasharray="5 4"/><T x={486} y={33} fill={ink}>시연자라면 낼 행동</T></g>
    <Axes box={[62, 356, 870, 415]} x={cloneX} y={errorY} xTicks={[0, 100, 200, 300, 400]} yTicks={[0, 40, 80]}
      xLabel="" yLabel="가장 가까운 시연까지 (mm)"/>
    <T x={870} y={344} anchor="end">진행 거리 (mm)</T>
    <path d={line(shown.map(p => [cloneX(p.x), errorY(p.nearest)]))} stroke={orange} strokeWidth="2.5" fill="none"/>
  </Sheet>;
}

// 2 ---------------------------------------------------------------------------------------------
const topX = x => 40 + x * 1.32;
const topY = y => 222 - y * 1.7;
const xs = Array.from({length: 81}, (_, i) => i * 5);
const trace = waypoint => line(xs.map(x => [topX(x), topY(detour(waypoint, x))]));
function ModesVisual({values, data}) {
  const share = values.left / 100;
  const count = Math.round(share * demoWaypoints.length);
  const sampled = demoWaypoints.map((offset, i) => (i < count ? bypass : -bypass) + offset);
  const lossX = v => 650 + (v + 100) * 1.12, lossY = v => 372 - v / 30000 * 118;
  const loss = a => share * (a - bypass) ** 2 + (1 - share) * (a + bypass) ** 2 + 64;
  return <Sheet label={`왼쪽 시연 비율 ${values.left}%에서 평균 행동은 옆으로 ${data.fit.mean.toFixed(0)} mm, 장애물 간격은 ${data.fit.clearance.toFixed(0)} mm입니다.`}>
    {sampled.map((a, i) => <path key={i} d={trace(a)} stroke={blue} strokeWidth="1.6" opacity=".5" fill="none"/>)}
    <Obstacle x={topX} y={topY} scale={1.5}/>
    <path d={trace(data.fit.mean)} stroke={orange} strokeWidth="4.5" fill="none"/>
    <Gripper x={topX(0)} y={topY(0)}/>
    <circle cx={topX(400)} cy={topY(0)} r="8" fill="none" stroke={ink} strokeWidth="2"/><T x={topX(400)} y={topY(0) + 30} anchor="middle" fill={ink}>목표</T>
    <T x={44} y={36} fill={blue}>시연 20회 · 왼쪽 {count} / 오른쪽 {20 - count}</T>
    <T x={44} y={424} fill={orange}>회귀 정책의 경로</T>
    <T x={612} y={36} fill={soft}>시연에 쓴 옆 경유점의 분포</T>
    <line x1={lossX(-100)} x2={lossX(100)} y1="178" y2="178" stroke={axis}/>
    {[[bypass, share], [-bypass, 1 - share]].map(([m, w]) => <path key={m} fill={blue} opacity=".55"
      d={line(Array.from({length: 41}, (_, i) => { const d = -26 + i * 1.3; return [lossX(m + d), 178 - 118 * w * Math.exp(-d * d / 128)]; })) + 'Z'}/>)}
    <T x={612} y={236} fill={soft}>행동 하나를 고를 때의 평균 제곱 오차 (mm²)</T>
    <path d={line(Array.from({length: 51}, (_, i) => -100 + 4 * i).map(a => [lossX(a), lossY(loss(a))]))} stroke={ink} strokeWidth="2.5" fill="none"/>
    <line x1={lossX(-100)} x2={lossX(100)} y1="372" y2="372" stroke={axis}/>
    {[-70, 0, 70].map(v => <g key={v}><T x={lossX(v)} y={198} anchor="middle" size={13}>{minus(v)}</T><T x={lossX(v)} y={392} anchor="middle" size={13}>{minus(v)}</T></g>)}
    <line x1={lossX(data.fit.mean)} x2={lossX(data.fit.mean)} y1="60" y2="372" stroke={orange} strokeDasharray="4 5"/>
    <circle cx={lossX(data.fit.mean)} cy={lossY(data.fit.meanError)} r="6" fill={orange}/>
    <T x={874} y={420} anchor="end">옆 경유점 (mm, 왼쪽 +)</T>
  </Sheet>;
}

// 3 ---------------------------------------------------------------------------------------------
const flowX = tau => 66 + tau * 420;
const flowY = a => 214 - a * 78;
const streams = Array.from({length: 25}, (_, i) => integrate(-2.4 + i * .2, 60));
function FlowVisual({values, data}) {
  const until = values.tau;
  const shown = data.path.filter(([tau]) => tau <= until + 1e-9);
  const next = data.path[shown.length];
  if (next) {
    const [t0, a0] = shown.at(-1);
    if (until > t0) shown.push([until, a0 + (next[1] - a0) * (until - t0) / (next[0] - t0)]);
  }
  const [tauNow, aNow] = shown.at(-1);
  const x = v => 560 + v * .78, y = v => 214 - v * 1.15;
  return <Sheet label={`흐름 시간 ${until.toFixed(2)}에서 행동은 ${(aNow * bypass).toFixed(0)} mm입니다.`}>
    <T x={66} y={32} fill={soft}>잡음에서 행동까지의 흐름</T>
    {[-2, -1, 0, 1, 2].map(v => <g key={v}><line x1={flowX(0)} x2={flowX(1)} y1={flowY(v)} y2={flowY(v)} stroke={v ? grid : axis}/>
      <T x={56} y={flowY(v) + 5} anchor="end" size={13}>{minus(v * bypass)}</T></g>)}
    {streams.map((path, i) => <path key={i} d={line(path.map(([t, a]) => [flowX(t), flowY(a)]))} stroke={blue} opacity=".34" strokeWidth="1.5" fill="none"/>)}
    <rect x={flowX(1) + 1} y={flowY(1.2)} width="9" height={78 * .4} fill={green}/><rect x={flowX(1) + 1} y={flowY(-.8)} width="9" height={78 * .4} fill={green}/>
    <path d={line(shown.map(([t, a]) => [flowX(t), flowY(a)]))} stroke={orange} strokeWidth="4" fill="none" strokeLinejoin="round"/>
    {data.path.filter(([t]) => t <= until + 1e-9).map(([t, a]) => <circle key={t} cx={flowX(t)} cy={flowY(a)} r="4.5" fill={ground} stroke={orange} strokeWidth="2.5"/>)}
    <circle cx={flowX(tauNow)} cy={flowY(aNow)} r="7" fill={orange}/>
    <T x={flowX(0)} y={428}>잡음 (τ = 0)</T><T x={flowX(1)} y={428} anchor="end">행동 (τ = 1)</T>
    <T x={560} y={32} fill={soft}>{until < 1 ? '지금 값을 그대로 실행한다면' : '나온 행동으로 움직인 경로'}</T>
    {[bypass, -bypass].map(a => <path key={a} d={line(xs.map(v => [x(v), y(detour(a, v))]))} stroke={green} strokeWidth="12" opacity=".2" fill="none"/>)}
    <Obstacle x={x} y={y} scale={1.0}/>
    <path d={line(xs.map(v => [x(v), y(detour(aNow * bypass, v))]))} stroke={orange} strokeWidth="4" fill="none" strokeDasharray={until < 1 ? '7 5' : undefined}/>
    <Gripper x={x(0)} y={y(0)}/>
    <T x={560} y={428} fill={green}>초록 띠는 시연이 지나간 길</T>
  </Sheet>;
}

// 4 ---------------------------------------------------------------------------------------------
const runX = x => 40 + x * 1.32;
const runY = y => 200 - y * 1.5;
function ChunkVisual({values, data}) {
  const {run} = data;
  const shown = run.path.slice(0, values.step + 1), now = shown.at(-1);
  const barY = i => 78 + i * 44;
  return <Sheet label={`청크 길이 ${values.length}, ${values.step}스텝. 지금까지 ${data.switched}번 방향을 바꿨습니다.`}>
    {[bypass, -bypass].map(a => <path key={a} d={line(xs.map(v => [runX(v), runY(detour(a, v))]))} stroke={blue} strokeWidth="22" opacity=".16" fill="none"/>)}
    <Obstacle x={runX} y={runY} scale={1.4}/>
    <path d={line(run.path.map(p => [runX(p.x), runY(p.y)]))} stroke={orange} strokeWidth="1.5" strokeDasharray="3 5" fill="none" opacity=".5"/>
    <path d={line(shown.map(p => [runX(p.x), runY(p.y)]))} stroke={orange} strokeWidth="4" fill="none" strokeLinejoin="round"/>
    {shown.filter(p => p.replanned).map(p => <circle key={p.k} cx={runX(p.x)} cy={runY(p.y)} r="4.5" fill={ground} stroke={ink} strokeWidth="2"/>)}
    <Gripper x={runX(now.x)} y={runY(now.y)}/>
    <circle cx={runX(400)} cy={runY(0)} r={12 * 1.5} fill="none" stroke={green} strokeWidth="2"/>
    <T x={42} y={34} fill={ink}><tspan fill={ink}>○ 추론한 시점</tspan><tspan dx="18" fill={blue}>시연이 지나간 길</tspan><tspan dx="18" fill={green}>도착 허용 반경 12 mm</tspan></T>
    <T x={42} y={372} fill={soft}>스텝마다 고른 방향</T>
    {run.path.slice(0, steps).map(p => <rect key={p.k} x={runX(p.x)} y={p.side > 0 ? 384 : 404} width={stride * 1.32 - 1.5} height="18"
      fill={p.side > 0 ? blue : color.lilac} opacity={p.k <= values.step ? 1 : .22}/>)}
    <T x={runX(400) + 8} y={398} size={13} fill={blue}>왼쪽</T><T x={runX(400) + 8} y={418} size={13} fill={color.lilac}>오른쪽</T>
    <T x={640} y={34} fill={soft}>{trialCount}회 반복한 성공률</T>
    {chunkLengths.map((length, i) => { const s = chunkStudy[length], active = String(length) === String(values.length); return <g key={length}>
      <T x={690} y={barY(i) + 5} anchor="end" fill={active ? ink : muted} weight={active ? 700 : 400}>k = {length}</T>
      <rect x="702" y={barY(i) - 9} width="130" height="18" fill={color.plate}/>
      <rect x="702" y={barY(i) - 9} width={1.3 * s.success} height="18" fill={active ? orange : axis}/>
      <T x={840} y={barY(i) + 5} fill={active ? ink : muted}>{s.success.toFixed(0)}%</T></g>; })}
  </Sheet>;
}

export default [
  {
    id: 'bc-distribution-shift',
    title: '시연에 없던 자리로 밀려나면',
    purpose: '사람의 시연으로 배운 정책이 점점 벗어난다면, 어떤 시연을 더 모을지 정합니다.',
    lead: '당기는 양을 1 mm 위로 올리고, 시연에 복구 동작을 넣어 비교해 보세요.',
    figure: '시연을 따라 하는 정책의 실제 경로',
    math: String.raw`\begin{aligned}\hat\pi&=\arg\min_\pi\sum_i\lVert \pi(s_i)-a_i\rVert^2\\ J(\hat\pi)&\le J(\pi^\ast)+T^2\epsilon\end{aligned}`,
    reading: 'ε은 한 스텝의 실수율입니다. 틀린 뒤의 상태는 배운 적이 없어 손실이 T²까지 쌓입니다.',
    field: '시연을 모을 때 어긋난 자리에서 되돌아오는 동작을 일부러 섞습니다.',
    code: 'w = np.exp(-0.5 * dist2(state, demo_states))\naction = w @ demo_actions / w.sum()\nstate = step(state, action) + push',
    controls: [
      {key: 'data', label: '시연 구성', initial: 'normal', options: [['normal', '정상 시연만'], ['recovery', '정상 시연 + 복구 시연']]},
      {key: 'push', label: '스텝마다 당기는 양', initial: 1.5, min: 0, max: 2.5, step: .1, unit: 'mm'},
      {key: 'step', label: '실행 스텝', initial: 30, min: 0, max: steps, step: 1},
    ],
    motion: {key: 'step', from: 0, to: steps, seconds: 5},
    sources: [['DAgger, 2011', 'https://arxiv.org/abs/1011.0686'], actPaper],
    compute(values) {
      const path = cloneRollout(values.data, values.push);
      const now = path[values.step];
      return {path, now,
        metrics: [['기준 경로에서 벗어난 거리', signed(now.deviation) + ' mm'], ['정책이 낸 옆 이동', signed(now.action, 2) + ' mm'],
          ['시연자라면 낼 옆 이동', signed(now.expert, 2) + ' mm']],
        note: values.data === 'normal' ? '벗어난 자리에서는 배운 적 없는 행동을 냅니다. 흰 점선이 사람이라면 했을 행동입니다.'
          : '되돌아오는 시연이 있으면 같은 힘에도 오차가 일정하게 멈춥니다.'};
    },
    Visual: CloneVisual,
  },
  {
    id: 'bc-mode-average',
    title: '두 정답의 평균은 장애물로 갑니다',
    purpose: '시연자마다 피해 간 방향이 다르면, 평균을 배운 정책은 가운데로 갑니다.',
    lead: '왼쪽 비율을 100%에서 50%로 내려 보세요. 정책은 어디로 가나요?',
    figure: '위에서 본 시연과 회귀 정책의 경로',
    math: String.raw`\hat a=\arg\min_a\,\mathbb E\lVert a-A\rVert^2=\mathbb E[A]=p\,m_L+(1-p)\,m_R`,
    reading: 'A는 옆으로 피한 위치, p는 왼쪽 시연의 비율입니다. 제곱 오차의 답은 평균입니다.',
    field: '확산이나 플로 매칭 정책은 두 방향을 모두 배웁니다. 시연 방식도 통일하세요.',
    code: 'a_hat = demos.mean()\nmse = np.mean((demos - a_hat) ** 2)\ngap = min_distance(path(a_hat)) - radius',
    controls: [{key: 'left', label: '왼쪽으로 피한 시연의 비율', initial: 60, min: 0, max: 100, step: 5, unit: '%'}],
    motion: {key: 'left', from: 100, to: 50, seconds: 4, label: '100%에서 50%로'},
    sources: [['Diffusion Policy, 2023', 'https://arxiv.org/abs/2303.04137']],
    compute(values) {
      const fit = regression(values.left / 100);
      return {fit, metrics: [['회귀가 고른 옆 위치', signed(fit.mean, 0) + ' mm'], ['장애물까지 간격', fit.clearance > 0 ? fit.clearance.toFixed(0) + ' mm' : '충돌'],
        ['평균 제곱 오차 · 회귀 / 항상 왼쪽', fit.meanError.toFixed(0) + ' / ' + fit.leftError.toFixed(0) + ' mm²']],
        note: fit.clearance > 0 ? '한쪽이 대부분이면 평균도 그 근처입니다.'
          : '학습 손실은 가장 작은데 장애물로 갑니다. 손실만 보면 놓칩니다.'};
    },
    Visual: ModesVisual,
  },
  {
    id: 'flow-matching-action',
    title: '잡음에서 행동을 만들어 내기',
    purpose: '잡음에서 출발해 행동을 만드는 정책입니다. 적분 스텝을 몇 번까지 줄여도 되는지 봅니다.',
    lead: '스텝을 1로 재생한 뒤 10으로 늘려 보세요. 도착점이 어떻게 달라지나요?',
    figure: '속도장을 따라 잡음이 행동이 되는 과정',
    math: String.raw`\begin{aligned}a^{\tau}&=\tau A+(1-\tau)\epsilon\\ v(a,\tau)&=\mathbb E[A-\epsilon\mid a^\tau=a]\\ a^{\tau+\delta}&=a^\tau+\delta\,v(a^\tau,\tau)\end{aligned}`,
    reading: 'τ는 0에서 1로 갑니다. 실제 정책은 속도 v를 신경망으로 배웁니다.',
    field: '스텝 하나가 신경망 호출 한 번입니다. π0는 10스텝을 씁니다.',
    code: 'a = rng.normal()\nfor i in range(n):\n    a += velocity(a, i / n, obs) / n',
    controls: [
      {key: 'count', label: '적분 스텝 n', initial: 1, min: 1, max: 10, step: 1},
      {key: 'noise', label: '시작 잡음 ε', initial: .6, min: -2.4, max: 2.4, step: .1},
      {key: 'tau', label: '흐름 시간 τ', initial: 1, min: 0, max: 1, step: .01},
    ],
    motion: {key: 'tau', from: 0, to: 1, seconds: 4},
    sources: [['π0, 2024 (10스텝 사용)', 'https://arxiv.org/abs/2410.24164']],
    compute(values) {
      const path = integrate(values.noise, values.count);
      const end = path.at(-1)[1] * bypass, gap = clearanceOf(end);
      return {path, metrics: [['τ = 1에서 나온 행동', signed(end, 0) + ' mm'], ['장애물까지 간격', gap > 0 ? gap.toFixed(0) + ' mm' : '충돌'], ['속도장 계산 횟수', values.count + '회']],
        note: values.count === 1 ? '1스텝이면 어떤 잡음에서 출발해도 평균에 도착합니다.'
          : gap > 0 ? '여러 번 나눠 가면 시연이 있던 쪽으로 갈라집니다.'
          : '가운데에서 출발해 갈라지지 못했습니다. 잡음을 조금 옮겨 보세요.'};
    },
    Visual: FlowVisual,
  },
  {
    id: 'action-chunk-length',
    title: '한 번 추론해 몇 스텝을 움직일까',
    purpose: '정책은 여러 스텝의 행동을 한 번에 냅니다. 몇 스텝을 실행하고 다시 볼지 정합니다.',
    lead: 'k = 1과 k = 50을 재생해 보세요. 어느 쪽이 흔들리고, 어느 쪽이 빗나가나요?',
    figure: '청크 길이에 따른 방향 선택과 도착 위치',
    math: String.raw`\begin{aligned}(a_t,\dots,a_{t+k-1})&\sim\pi_\theta(\cdot\mid o_t)\\ N_{\text{추론}}&=\lceil T/k\rceil\end{aligned}`,
    reading: 'k는 한 번 보고 실행하는 스텝 수입니다. 그동안은 새 영상을 보지 않습니다.',
    field: 'ACT는 겹치는 청크를 평균해 흔들림을 더 줄입니다.',
    code: 'if t % k == 0:\n    chunk = policy(observe())\nrobot.command(chunk[t % k])',
    controls: [
      {key: 'length', label: '청크 길이 k', initial: 1, options: chunkLengths.map(k => [k, k + '스텝'])},
      {key: 'seed', label: '시행 번호', initial: 3, min: 0, max: 20, step: 1},
      {key: 'step', label: '실행 스텝', initial: 34, min: 0, max: steps, step: 1},
    ],
    motion: {key: 'step', from: 0, to: steps, seconds: 5},
    sources: [actPaper],
    compute(values) {
      const run = chunkRollout(values.length, values.seed), study = chunkStudy[values.length];
      const sides = run.path.slice(0, values.step + 1).map(p => p.side);
      const switched = sides.filter((s, i) => i && s !== sides[i - 1]).length;
      return {run, switched, metrics: [['이번 시행의 방향 전환', switched + '회'], ['평균 방향 전환', study.switches.toFixed(1) + '회'],
        [trialCount + '회 중 도착 실패', study.miss.toFixed(0) + '%']],
        note: 'k = 1도 도착하는 단순한 모형입니다. ACT 논문의 과제에서는 k = 1이 1%, k = 100이 44% 성공했습니다.'};
    },
    Visual: ChunkVisual,
  },
];
