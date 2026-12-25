import React from 'react';
import {chunkStream, compareRates, horizon, methods, tickMs, trialsNeeded} from './policy-model.js';
import {Arrow, color, line, Sheet, signed, T} from './figure-kit.jsx';

const {blue, green, orange, lilac, ink, soft, muted, grid, axis, plate, ground} = color;
const src = {
  pi0: ['π0, 2024', 'https://arxiv.org/abs/2410.24164'], rtc: ['실시간 청킹, 2025', 'https://arxiv.org/abs/2506.07339'],
  fast: ['Fast-WAM, 2026', 'https://arxiv.org/abs/2603.16666'], nvidia: ['NVIDIA 기술 블로그, 2026', 'https://developer.nvidia.com/blog/pretrained-to-imagine-fine-tuned-to-act-the-rise-of-world-action-models/'],
  survey: ['WAM 서베이, 2026', 'https://arxiv.org/abs/2609.16074'], pi1: ['π1, 2026', 'https://www.pi.website/blog/pi1'],
};

// 1 ---------------------------------------------------------------------------------------------
function Block({x, y, w, h, title, detail, active, stroke = axis}) {
  return <g opacity={active ? 1 : .38}><rect x={x} y={y} width={w} height={h} rx="5" fill={plate} stroke={stroke} strokeWidth={active ? 2 : 1}/>
    <T x={x + 14} y={y + 27} fill={ink} size={16} weight={650}>{title}</T>
    {detail.map((d, i) => <T key={i} x={x + 14} y={y + 50 + i * 21} fill={soft}>{d}</T>)}</g>;
}
function LoopVisual({values, data}) {
  const s = values.stage, on = n => s >= n - .001;
  const chunkX = i => 552 + i * (308 / horizon);
  const played = Math.floor(Math.max(0, Math.min(1, s - 3)) * horizon);
  return <Sheet label={`카메라 ${values.cameras}대의 이미지 토큰 ${data.imageTokens}개로 ${horizon}×${values.dof} 행동 청크를 만듭니다.`}>
    {Array.from({length: values.cameras}, (_, i) => <g key={i} transform={`translate(${30 + i * 9} ${34 + i * 9})`}>
      <rect width="112" height="84" rx="4" fill="#2b3a4a" stroke={blue}/><path d="M0 64L112 64" stroke={blue} opacity=".5"/>
      <path d="M22 64V38l22-16 22 10" stroke={ink} strokeWidth="6" fill="none" strokeLinejoin="round"/><rect x="74" y="50" width="16" height="14" fill="#ffd17c"/></g>)}
    <T x={30} y={160} fill={blue}>카메라 {values.cameras}대 · 224×224</T>
    <rect x="30" y="184" width="138" height="42" rx="4" fill={plate} stroke={lilac}/><T x={42} y={210} fill={lilac}>“상자를 넣어 줘”</T>
    <T x={30} y={246} fill={lilac}>작업 지시</T>
    <rect x="30" y="284" width="138" height="42" rx="4" fill={plate} stroke={green}/><T x={42} y={310} fill={green}>q₁ … q{values.dof === 7 ? '₇' : '₁₄'}</T>
    <T x={30} y={275} fill={green}>관절각과 그리퍼</T>
    <Arrow from={[176, 100]} to={[214, 150]} stroke={on(1) ? blue : axis}/><Arrow from={[174, 205]} to={[214, 190]} stroke={on(1) ? lilac : axis}/>
    <path d="M174 305H352V262" stroke={on(2) ? green : axis} strokeWidth="2" fill="none"/><Arrow from={[352, 270]} to={[352, 250]} stroke={on(2) ? green : axis}/>
    <Block x={220} y={108} w={132} h={136} title="시각·언어 모델" detail={['30억 파라미터', data.imageTokens + '개', '이미지 토큰']} active={on(1)} stroke={blue}/>
    <Arrow from={[356, 176]} to={[380, 176]} stroke={on(2) ? soft : axis}/>
    <Block x={384} y={108} w={132} h={136} title="행동 전문가" detail={['3억 파라미터', '플로 매칭', '10스텝 적분']} active={on(2)} stroke={orange}/>
    <Arrow from={[520, 176]} to={[544, 176]} stroke={on(3) ? orange : axis}/>
    <g opacity={on(3) ? 1 : .38}><T x={552} y={46} fill={orange} size={16} weight={650}>행동 청크 {horizon} × {values.dof}</T>
      <T x={552} y={70} fill={soft}>세로 한 칸이 관절 하나, 가로 한 칸이 {data.stepMs} ms</T>
      {Array.from({length: horizon}, (_, i) => Array.from({length: values.dof}, (_, j) => {
        const v = Math.sin(i * .11 + j * 1.7) * .5 + .5;
        return <rect key={i + '-' + j} x={chunkX(i)} y={86 + j * (156 / values.dof)} width={308 / horizon - .8} height={156 / values.dof - 1}
          fill={orange} opacity={(i < played ? .3 : .16) + v * (i < played ? .7 : .22)}/>;
      }))}
      {played > 0 && <line x1={chunkX(played)} x2={chunkX(played)} y1="80" y2="248" stroke={ink} strokeWidth="2"/>}</g>
    <path d="M706 254V282" stroke={on(3) ? orange : axis} strokeWidth="2"/><Arrow from={[706, 270]} to={[706, 292]} stroke={on(3) ? orange : axis}/>
    <Block x={552} y={298} w={308} h={62} title={`관절 제어기 · ${values.rate} Hz로 목표각을 받음`} detail={['2 ms마다 엔코더를 읽어 토크 계산 (4단원)']} active={on(3)}/>
    <path d="M552 346H99V342" stroke={on(3) ? green : axis} strokeWidth="1.5" strokeDasharray="4 5" fill="none"/>
    <Arrow from={[99, 344]} to={[99, 329]} stroke={on(3) ? green : axis} width={1.5}/><T x={220} y={338} size={13} fill={on(3) ? green : axis}>엔코더로 잰 각도</T>
    <T x={220} y={388} fill={muted}>청크 하나로 움직이는 시간</T><T x={220} y={414} fill={ink} size={19} weight={650}>{data.coverMs} ms</T>
    <T x={430} y={388} fill={muted}>그동안 도는 토크 제어</T><T x={430} y={414} fill={ink} size={19} weight={650}>{data.coverMs / 2}주기</T>
  </Sheet>;
}

// 2 ---------------------------------------------------------------------------------------------
const seamX = tick => 58 + tick * 3.62;
const seamY = v => 292 - v * 4.7;
function SeamVisual({values, data}) {
  const {stream, tick} = data, now = stream.samples[tick];
  const shown = stream.samples.slice(0, tick + 1);
  const active = stream.chunks[now.chunk];
  const offset = active.skipped ?? 0;
  const future = active.values.slice(offset).map((v, i) => [active.at + i, v]).filter(([t]) => t >= tick);
  const zoom = data.focus, zx = t => 700 + (t - zoom.at + 5) * 17, centre = stream.samples[zoom.at].value, zy = v => 140 - (v - centre) * 9;
  const local = stream.samples.slice(zoom.at - 5, zoom.at + 6);
  return <Sheet label={`${(tick * tickMs)} ms에서 명령각 ${now.value.toFixed(1)}°. 이음매 최대 점프 ${stream.maxSeam.toFixed(1)}°.`}>
    <T x={58} y={30} fill={soft}>관절 명령각 (°)</T>
    <g><path d="M210 25h24" stroke={orange} strokeWidth="4"/><T x={242} y={30} fill={orange}>보낸 명령</T>
      <path d="M332 25h24" stroke={blue} strokeWidth="2" strokeDasharray="5 4"/><T x={364} y={30} fill={blue}>실행 중인 청크의 나머지</T></g>
    {[0, 10, 20, 30, 40, 50].map(v => <g key={v}><line x1={seamX(0)} x2={650} y1={seamY(v)} y2={seamY(v)} stroke={grid}/><T x={50} y={seamY(v) + 5} anchor="end" size={13}>{v}</T></g>)}
    <path d={line(stream.samples.map((s, i) => [seamX(i * data.squeeze), seamY(s.value)]))} stroke={orange} strokeWidth="1.3" opacity=".32" fill="none"/>
    <path d={line(future.map(([t, v]) => [seamX(t * data.squeeze), seamY(v)]).filter(([x]) => x < 650))} stroke={blue} strokeWidth="2" strokeDasharray="5 4" fill="none"/>
    <path d={line(shown.map((s, i) => [seamX(i * data.squeeze), seamY(s.value)]))} stroke={orange} strokeWidth="3.6" fill="none" strokeLinejoin="round"/>
    <circle cx={seamX(tick * data.squeeze)} cy={seamY(now.value)} r="6" fill={ink}/>
    <T x={58} y={334} fill={soft}>실행</T><T x={58} y={386} fill={soft}>추론</T>
    {stream.chunks.map((c, i) => { const end = stream.chunks[i + 1]?.at ?? stream.samples.length;
      const wait = values.method === 'wait' && i < stream.chunks.length - 1 ? stream.delay : 0;
      const s = data.squeeze;
      return <g key={i}><rect x={seamX(c.at * s)} y="342" width={(end - wait - c.at) * 3.62 * s - 2} height="18" fill={i % 2 ? '#a8552c' : orange}/>
        {i > 0 && stream.delay > 0 && <rect x={seamX((c.at - stream.delay) * s)} y="394" width={stream.delay * 3.62 * s} height="18" fill={blue}/>}</g>; })}
    <line x1={seamX(tick * data.squeeze)} x2={seamX(tick * data.squeeze)} y1="50" y2="416" stroke={ink} strokeDasharray="3 5"/>
    <line x1="672" x2="672" y1="22" y2="416" stroke={grid}/>
    <T x={694} y={30} fill={soft}>가장 큰 이음매</T>
    <path d={line(local.map((s, i) => [zx(zoom.at - 5 + i), zy(s.value)]))} stroke={orange} strokeWidth="3" fill="none"/>
    {local.map((s, i) => <circle key={i} cx={zx(zoom.at - 5 + i)} cy={zy(s.value)} r="4.5" fill={i < 5 ? orange : ground} stroke={orange} strokeWidth="2"/>)}
    <T x={694} y={252} fill={ink} size={20} weight={650}>{signed(zoom.change)}° / {tickMs} ms</T>
    <T x={694} y={278} fill={soft}>= {Math.abs(zoom.change / tickMs * 1000).toFixed(0)}°/s로 움직이라는 명령</T>
    <T x={694} y={344} fill={soft}>끝날 때까지</T><T x={694} y={372} fill={ink} size={20} weight={650}>{(stream.durationMs / 1000).toFixed(2)} s</T>
    <T x={694} y={398} fill={soft}>멈춘 시간 {(stream.waitingMs / 1000).toFixed(2)} s</T>
  </Sheet>;
}

// 3 ---------------------------------------------------------------------------------------------
const families = {
  vla: {name: 'VLA', full: '시각·언어 모델에서 출발', latency: 190, trained: '이미지·글 이해', video: false, predict: 'p(a | o, ℓ)', note: 'π0.5 기준'},
  joint: {name: 'WAM · 영상도 함께 생성', full: '영상 생성 모델에서 출발', latency: 800, trained: '다음 장면 예측', video: true, predict: 'p(o′, a | o, ℓ)', note: '590–800 ms의 위쪽 값'},
  fast: {name: 'WAM · 학습 때만 영상', full: '영상 생성 모델에서 출발', latency: 190, trained: '다음 장면 예측', video: false, predict: 'p(a | o, ℓ)', note: 'Fast-WAM 초록의 값'},
};
function Scene({x, y, step, ghost}) {
  return <g transform={`translate(${x} ${y})`} opacity={ghost ? .5 : 1}><rect width="86" height="66" rx="3" fill="#2b3a4a" stroke={ghost ? green : blue} strokeDasharray={ghost ? '4 4' : undefined}/>
    <path d="M0 54H86" stroke={blue} opacity=".5"/><path d={`M14 54V30l${16 + step * 5} -14 ${12 + step * 3} ${12 - step * 2}`} stroke={ink} strokeWidth="5" fill="none" strokeLinejoin="round"/>
    <rect x={46 + step * 7} y={42 - step * 7} width="11" height="11" fill="#ffd17c"/></g>;
}
function FamilyVisual({values, data}) {
  const f = data.family, scale = 760 / Math.max(1400, data.coverMs * 1.05), tx = ms => 70 + ms * scale;
  const wam = values.family !== 'vla';
  return <Sheet label={`${f.name}. 추론 ${f.latency} ms 동안 ${data.delay}스텝이 지나가고 청크는 ${data.coverMs} ms를 덮습니다.`}>
    <Scene x={34} y={64} step={0}/><T x={34} y={154} fill={blue}>지금 장면 o</T><T x={34} y={182} fill={lilac}>작업 지시 ℓ</T>
    <Arrow from={[130, 100]} to={[172, 100]}/>
    <rect x="180" y="46" width="220" height="146" rx="5" fill={plate} stroke={wam ? green : blue} strokeWidth="2"/>
    <T x={198} y={78} fill={ink} size={18} weight={650}>{wam ? '영상 모델' : '시각·언어 모델'}</T>
    <T x={198} y={106} fill={soft}>미리 배운 것</T><T x={198} y={128} fill={wam ? green : blue}>{f.trained}</T>
    <T x={198} y={166} fill={muted} size={15}>{f.predict}</T>
    <Arrow from={[406, 74]} to={[448, 74]} stroke={f.video ? green : axis} dash={values.family === 'fast' ? '4 5' : undefined}/>
    <Arrow from={[406, 164]} to={[448, 164]} stroke={orange}/>
    {wam ? <>{[1, 2, 3].map(i => <Scene key={i} x={364 + i * 96} y={36} step={i} ghost={!f.video}/>)}
      <T x={756} y={64} fill={f.video ? green : muted}>{f.video ? '앞으로의 장면' : '학습 때만 예측'}</T><T x={756} y={86} fill={f.video ? green : muted}>{f.video ? '매번 생성' : '실행 때는 생략'}</T></>
      : <T x={460} y={79} fill={muted}>앞으로의 장면은 예측하지 않음</T>}
    {Array.from({length: 26}, (_, i) => <rect key={i} x={460 + i * 10.8} y={150 - 16 * Math.sin(i * .25)} width="8" height="26" fill={orange}/>)}
    <T x={756} y={168} fill={orange}>행동 청크</T>
    <line x1="34" x2="866" y1="222" y2="222" stroke={grid}/>
    <T x={34} y={252} fill={soft}>청크 하나가 버텨 주는 시간과 추론 시간 (ms)</T>
    <rect x={tx(0)} y="272" width={data.coverMs * scale} height="26" fill={orange} opacity=".35"/><T x={tx(0) + 10} y={290} fill="#ffe3d3">청크 {horizonLabel(values)}</T>
    <rect x={tx(0)} y="272" width={Math.max(0, data.deadline) * scale} height="26" fill="none" stroke={orange} strokeWidth="2"/>
    <rect x={tx(0)} y="318" width={f.latency * scale} height="26" fill={data.fits ? blue : '#ff7458'}/>
    <T x={tx(f.latency) + 10} y={336} fill={ink}>추론 {f.latency} ms <tspan fill={muted}>({f.note})</tspan></T>
    <line x1={tx(data.deadline)} x2={tx(data.deadline)} y1="262" y2="364" stroke={ink} strokeWidth="2" strokeDasharray="4 4"/>
    <T x={tx(data.deadline)} y={384} anchor="middle" fill={ink}>마감 {data.deadline} ms</T>
    {[0, 500, 1000, 1500, 2000, 2500].filter(v => tx(v) < 860).map(v => <T key={v} x={tx(v)} y={420} anchor="middle" size={13}>{v}</T>)}
  </Sheet>;
}
const horizonLabel = values => `${values.horizon}스텝`;

// 4 ---------------------------------------------------------------------------------------------
function RatesVisual({values, data}) {
  const x = p => 128 + p * 420, {A, B} = data.result;
  const dx = d => 720 + d * 190;
  const dots = (rate, y, fill) => { const wins = Math.round(rate * data.n); const perRow = Math.max(10, Math.ceil(data.n / 4)), size = Math.min(18, 420 / perRow);
    return Array.from({length: data.n}, (_, i) => <circle key={i} cx={x(0) + size / 2 + (i % perRow) * size} cy={y + Math.floor(i / perRow) * Math.min(18, size + 2)} r={size * .36}
      fill={i < wins ? fill : 'none'} stroke={i < wins ? fill : axis} strokeWidth="1.3"/>); };
  return <Sheet label={`A 성공률 구간 ${(A.low * 100).toFixed(0)}~${(A.high * 100).toFixed(0)}%, B ${(B.low * 100).toFixed(0)}~${(B.high * 100).toFixed(0)}%.`}>
    <T x={128} y={30} fill={soft}>시행 결과 (채운 점이 성공)</T>
    {[['정책 A', A, 46, blue, data.a], ['정책 B', B, 136, orange, data.b]].map(([name, r, y, fill, wins]) => <g key={name}>
      <T x={34} y={y + 18} fill={fill} size={17} weight={650}>{name}</T><T x={34} y={y + 42} fill={soft}>{wins} / {data.n}</T>{dots(r.p, y + 8, fill)}</g>)}
    <T x={128} y={246} fill={soft}>참 성공률이 있을 법한 범위 (95% 신뢰구간)</T>
    {[0, .25, .5, .75, 1].map(v => <g key={v}><line x1={x(v)} x2={x(v)} y1="262" y2="378" stroke={grid}/><T x={x(v)} y={400} anchor="middle" size={13}>{v * 100}%</T></g>)}
    {[[A, 296, blue], [B, 344, orange]].map(([r, y, fill]) => <g key={y}><rect x={x(r.low)} y={y - 9} width={x(r.high) - x(r.low)} height="18" fill={fill} opacity=".38"/>
      <line x1={x(r.p)} x2={x(r.p)} y1={y - 15} y2={y + 15} stroke={fill} strokeWidth="4"/>
      <T x={34} y={y + 5} fill={fill}>{(r.low * 100).toFixed(0)}–{(r.high * 100).toFixed(0)}%</T></g>)}
    <line x1="590" x2="590" y1="22" y2="410" stroke={grid}/>
    <T x={612} y={30} fill={soft}>A − B, 성공률 차이의 구간</T>
    <line x1={dx(0)} x2={dx(0)} y1="70" y2="180" stroke={ink} strokeDasharray="4 4"/><T x={dx(0)} y={60} anchor="middle" fill={ink}>차이 없음</T>
    <rect x={dx(data.result.low)} y="112" width={dx(data.result.high) - dx(data.result.low)} height="24" fill={data.clear ? green : axis}/>
    <line x1={dx(data.result.difference)} x2={dx(data.result.difference)} y1="102" y2="146" stroke={ink} strokeWidth="4"/>
    {[-.5, 0, .5].map(v => <T key={v} x={dx(v)} y={204} anchor="middle" size={13}>{signed(v * 100, 0)}%p</T>)}
    <T x={612} y={262} fill={ink} size={20} weight={650}>{data.clear ? data.leader + '가 낫다고 말할 수 있음' : '아직 우열을 말할 수 없음'}</T>
    <T x={612} y={292} fill={soft}>관측된 비율이 이대로 유지된다면</T>
    <T x={612} y={316} fill={soft}>정책마다 <tspan fill={ink} fontWeight="650">{Number.isFinite(data.needed) ? data.needed + '회' : '5,000회 이상'}</tspan>부터 구간이</T><T x={612} y={340} fill={soft}>0을 벗어납니다.</T>
  </Sheet>;
}

// 5 ---------------------------------------------------------------------------------------------
const events = [
  {id: 'act', when: '2023.04', t: 0.31, name: 'ACT', kind: 'policy', link: '14단원', what: '행동을 묶음으로 내는 정책. 과제당 10분 분량의 시연으로 양팔 조작을 학습.', source: ['ACT', 'https://arxiv.org/abs/2304.13705']},
  {id: 'rt2', when: '2023.07', t: .57, name: 'RT-2', kind: 'vla', link: '15단원 1장', what: '웹 이미지·글로 배운 모델이 로봇 행동을 토큰으로 출력. VLA라는 이름이 자리 잡음.', source: ['RT-2', 'https://arxiv.org/abs/2307.15818']},
  {id: 'openvla', when: '2024.06', t: 1.45, name: 'OpenVLA', kind: 'vla', link: '15단원 1장', what: '실제 로봇 시연 97만 건으로 학습한 70억 파라미터 공개 모델.', source: ['OpenVLA', 'https://arxiv.org/abs/2406.09246']},
  {id: 'pi0', when: '2024.10', t: 1.83, name: 'π0', kind: 'vla', link: '14단원 3장', what: '시각·언어 모델에 플로 매칭 행동 전문가를 붙여 최대 50 Hz로 제어.', source: ['π0', 'https://arxiv.org/abs/2410.24164']},
  {id: 'rtc', when: '2025.06', t: 2.44, name: '실시간 청킹', kind: 'policy', link: '15단원 2장', what: '움직이는 동안 다음 청크를 앞 청크에 맞춰 생성. 다시 학습하지 않고 적용.', source: ['실시간 청킹', 'https://arxiv.org/abs/2506.07339']},
  {id: 'dreamzero', when: '2026.02', t: 3.13, name: 'DreamZero', kind: 'wam', link: '15단원 3장', what: '140억 파라미터 영상 모델이 장면과 행동을 함께 예측. 7 Hz로 폐루프 제어.', source: ['DreamZero', 'https://arxiv.org/abs/2602.15922']},
  {id: 'fastwam', when: '2026.03', t: 3.21, name: 'Fast-WAM', kind: 'wam', link: '15단원 3장', what: '영상 예측은 학습에만 쓰고 실행 때는 생략. 추론 190 ms.', source: ['Fast-WAM', 'https://arxiv.org/abs/2603.16666']},
  {id: 'pi1', when: '2026.12', t: 3.96, name: 'π1', kind: 'both', link: '15단원 4장', what: '행동·영상·언어를 사전학습부터 함께 넣고, 추론과 강화학습을 결합. 가중치 공개는 발표되지 않음.', source: ['π1', 'https://www.pi.website/blog/pi1']},
];
const kinds = {policy: ['정책과 실행 방법', soft], vla: ['VLA', blue], wam: ['월드-액션 모델', green], both: ['둘을 합친 모델', '#ffd42e']};
const horizons = [['π0.5', 8, '8초'], ['π0.7', 39, '39초'], ['π1', 413, '7분 직전']];
function MapVisual({values, data, onChange}) {
  const x = t => 50 + t * 201;
  const rows = {act: 116, rt2: 72, openvla: 72, pi0: 116, rtc: 116, dreamzero: 72, fastwam: 116, pi1: 72};
  return <Sheet label={`${data.event.when} ${data.event.name}. ${data.event.what}`}>
    <line x1="50" x2="862" y1="162" y2="162" stroke={axis} strokeWidth="2"/>
    {[2023, 2024, 2025, 2026, 2027].map((year, i) => <g key={year}><line x1={x(i)} x2={x(i)} y1="156" y2="168" stroke={soft}/><T x={x(i)} y={188} anchor={i === 4 ? 'end' : 'middle'} size={13}>{year}</T></g>)}
    {events.map(e => { const active = e.id === values.event, fill = kinds[e.kind][1], y = rows[e.id], end = e.id === 'pi1' || e.id === 'dreamzero'; return <g key={e.id} role="button" tabIndex="0" aria-label={e.name} style={{cursor: 'pointer'}}
      onClick={() => onChange('event', e.id)} onKeyDown={k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); onChange('event', e.id); } }}>
      <rect x={end ? x(e.t) - 84 : x(e.t) - 4} y={y - 20} width={end ? 88 : e.name.length > 4 ? 92 : 46} height="28" fill="transparent"/>
      <rect x={x(e.t) - 7} y={y} width="14" height={174 - y} fill="transparent"/>
      <line x1={x(e.t)} x2={x(e.t)} y1={y - 12} y2="162" stroke={fill} strokeWidth={active ? 3 : 1.2} opacity={active ? 1 : .6}/>
      <circle cx={x(e.t)} cy="162" r={active ? 8 : 5} fill={fill}/>
      <T x={end ? x(e.t) - 7 : x(e.t) + 7} y={y} anchor={end ? 'end' : undefined} fill={active ? ink : fill} size={active ? 17 : 15} weight={active ? 700 : 500}>{e.name}</T></g>; })}
    {Object.values(kinds).map(([name, fill], i) => <g key={name}><circle cx={56 + i * 150} cy="26" r="5" fill={fill}/><T x={67 + i * 150} y={31} fill={soft}>{name}</T></g>)}
    <line x1="50" x2="862" y1="214" y2="214" stroke={grid}/>
    <T x={50} y={248} fill={muted}>{data.event.when} · {data.event.link}에서 다룬 내용</T>
    <T x={50} y={284} fill={ink} size={25} weight={700}>{data.event.name}</T>
    {wrap(data.event.what, 25).map((row, i) => <T key={i} x={50} y={316 + i * 25} fill={soft} size={16}>{row}</T>)}
    <line x1="470" x2="470" y1="232" y2="416" stroke={grid}/>
    <T x={492} y={248} fill={soft}>과제 진행률이 50%가 되는 과제 길이</T>
    {horizons.map(([name, seconds, label], i) => <g key={name}><T x={492} y={288 + i * 40} fill={ink}>{name}</T>
      <rect x="548" y={274 + i * 40} width={Math.max(3, seconds / 413 * 214)} height="20" fill={name === 'π1' ? '#ffd42e' : axis}/>
      <T x={556 + Math.max(3, seconds / 413 * 214)} y={289 + i * 40} fill={ink}>{label}</T></g>)}
    <T x={492} y={410} size={13}>길이는 숙련자가 원격 조종으로 걸린 시간. 개발사 자체 평가</T>
  </Sheet>;
}
function wrap(text, limit) {
  const rows = [''];
  for (const word of text.split(' ')) { if ((rows.at(-1) + ' ' + word).trim().length > limit) rows.push(word); else rows[rows.length - 1] = (rows.at(-1) + ' ' + word).trim(); }
  return rows;
}

export default [
  {
    id: 'vla-policy-loop',
    title: 'VLA가 관절 제어기에 넘기는 것',
    purpose: '공개 VLA를 내 로봇에 붙일 때, 카메라 수와 관절 수, 명령 주기를 맞춥니다.',
    lead: '재생해 보세요. 모델이 내는 것은 토크인가요, 목표각인가요?',
    figure: '이미지와 지시에서 관절 목표각까지',
    math: String.raw`\begin{aligned}A_t&=\pi_\theta(I_t^{1:c},\ \ell,\ q_t)\in\mathbb R^{H\times n}\\ T_{\text{chunk}}&=H/f_{\text{cmd}}\end{aligned}`,
    reading: 'I는 카메라 영상, ℓ은 지시, q는 관절각입니다. H스텝짜리 행동을 한 번에 냅니다.',
    field: 'openpi와 LeRobot이 공개 구현입니다. 내 로봇 시연으로 미세조정합니다.',
    code: 'chunk = vla(images, "상자를 넣어 줘", q)  # (50, n)\nfor target in chunk[:execute]:\n    joints.set_target(target)   # 토크는 제어기가 계산',
    controls: [
      {key: 'cameras', label: '카메라 수', initial: 3, options: [[1, '1대'], [2, '2대'], [3, '3대']]},
      {key: 'dof', label: '행동 차원', initial: 7, options: [[7, '한 팔 · 관절 6 + 그리퍼 1'], [14, '두 팔 · 14']]},
      {key: 'rate', label: '명령 주기', initial: 50, options: [[20, '20 Hz'], [50, '50 Hz']]},
      {key: 'stage', label: '신호의 위치', initial: 4, min: 0, max: 4, step: .02},
    ],
    motion: {key: 'stage', from: 0, to: 4, seconds: 7},
    sources: [src.pi0],
    compute(values) {
      const coverMs = horizon / values.rate * 1000;
      return {imageTokens: values.cameras * 256, coverMs, stepMs: 1000 / values.rate,
        metrics: [['이미지 토큰', values.cameras * 256 + '개'], ['청크 크기', horizon + ' × ' + values.dof], ['청크가 덮는 시간', (coverMs / 1000).toFixed(1) + ' s']],
        note: '목표각만 냅니다. 중력 보상과 제동은 4단원의 관절 제어기가 맡습니다.'};
    },
    Visual: LoopVisual,
  },
  {
    id: 'chunk-seam-latency',
    title: '추론하는 동안에도 팔은 움직입니다',
    purpose: '팔이 주기적으로 멈칫하거나 튄다면, 모델보다 추론 지연과 교체 방식을 먼저 봅니다.',
    lead: '세 가지 교체 방식을 차례로 재생해 보세요. 이음매와 끝나는 시각이 어떻게 다른가요?',
    figure: '청크가 바뀌는 순간의 관절 명령',
    math: String.raw`\begin{aligned}d&=\lfloor T_{\text{추론}}/\Delta t\rfloor,\qquad d\le H-s\\ \tilde A_{0:d}&=A^{\text{prev}}_{s-d:s}\end{aligned}`,
    reading: 'd는 추론 중 지나간 스텝, s는 청크마다 실행하는 스텝입니다. 겹치는 앞부분을 고정합니다.',
    field: 'LeRobot에 실시간 청킹 구현이 있습니다. 지연부터 재고 d를 정하세요.',
    code: 'obs = observe()             # 지금 관측\nprefix = old[s - d : s]     # 추론 중 실행될 값\nnew = policy.sample(obs, prefix=prefix)\nqueue.replace(new[d:])',
    controls: [
      {key: 'method', label: '교체 방식', initial: 'swap', options: Object.entries(methods)},
      {key: 'latency', label: '추론 시간', initial: 200, min: 0, max: 400, step: 20, unit: 'ms'},
      {key: 'progress', label: '재생 위치', initial: 60, min: 0, max: 100, step: .5, unit: '%'},
    ],
    motion: {key: 'progress', from: 0, to: 100, seconds: 6},
    sources: [src.rtc, ['LeRobot 구현', 'https://huggingface.co/docs/lerobot/rtc']],
    compute(values) {
      const stream = chunkStream(values.method, values.latency);
      const tick = Math.round(values.progress / 100 * (stream.samples.length - 1));
      const focus = stream.seams.reduce((best, s) => Math.abs(s.change) > Math.abs(best.change) ? s : best);
      return {stream, tick, focus, squeeze: Math.min(1, 162 / stream.samples.length),
        metrics: [['추론 중 지나가는 스텝 d', stream.delay + '개'], ['이음매 최대 점프', stream.maxSeam.toFixed(1) + '°'], ['전체 시간', (stream.durationMs / 1000).toFixed(2) + ' s']],
        note: {wait: '부드럽지만 추론할 때마다 멈춥니다.',
          swap: '새 청크는 옛 자세에서 출발해, 바꾸는 순간 명령이 튑니다.',
          rtc: '겹치는 구간을 고정해 이어집니다. 논문은 플로 매칭 속도장을 유도해 같은 일을 합니다.'}[values.method]};
    },
    Visual: SeamVisual,
  },
  {
    id: 'vla-or-world-action',
    title: '행동만 예측할까, 장면까지 예측할까',
    purpose: '다음 장면까지 예측하는 모델은 느립니다. 내 로봇의 명령 주기 안에 드는지 따집니다.',
    lead: '계열을 바꿔 보세요. 추론 막대가 마감선을 넘나요?',
    figure: '모델 계열별 출력과 추론 마감',
    math: String.raw`\begin{aligned}\text{VLA}&:\ \hat a_{t:t+H}=f(o_{\le t},\ell)\\ \text{WAM}&:\ (\hat o_{t:t+H},\hat a_{t:t+H})=f(o_{\le t},\ell)\\ T_{\text{추론}}&\le (H-s)\,\Delta t\end{aligned}`,
    reading: 'ô는 예측한 장면입니다. 마지막 식은 청크를 다 쓰기 전에 추론을 끝낼 조건입니다.',
    field: '발표된 추론 시간은 GPU마다 다릅니다. 내 장비에서 다시 재세요.',
    code: 'deadline_ms = (H - H // 2) * 1000 / rate\nok = latency_ms <= deadline_ms',
    controls: [
      {key: 'family', label: '모델 계열', initial: 'joint', options: [['vla', 'VLA'], ['joint', '월드-액션 모델 · 영상도 생성'], ['fast', '월드-액션 모델 · 학습 때만 영상']]},
      {key: 'rate', label: '명령 주기', initial: 50, options: [[10, '10 Hz'], [20, '20 Hz'], [50, '50 Hz']]},
      {key: 'horizon', label: '청크 길이 H', initial: 50, min: 10, max: 80, step: 2, unit: '스텝'},
    ],
    sources: [src.survey, src.nvidia, src.fast],
    compute(values) {
      const family = families[values.family], dt = 1000 / values.rate;
      const deadline = Math.ceil(values.horizon / 2) * dt, fits = family.latency <= deadline;
      return {family, coverMs: values.horizon * dt, deadline, fits, delay: Math.floor(family.latency / dt),
        metrics: [['추론 시간', family.latency + ' ms'], ['다음 청크 마감', deadline + ' ms'], ['판정', fits ? (deadline - family.latency) + ' ms 여유' : (family.latency - deadline) + ' ms 초과']],
        note: {vla: '행동만 내서 빠릅니다. 장면이 어떻게 변할지는 드러나지 않습니다.',
          joint: '장면을 그리느라 느립니다. 청크를 늘리면 맞지만 오래된 영상으로 움직입니다.',
          fast: '학습 때만 영상을 예측하면 VLA만큼 빠릅니다. 어느 계열이 나은지는 아직 정해지지 않았습니다.'}[values.family]};
    },
    Visual: FamilyVisual,
  },
  {
    id: 'policy-success-interval',
    title: '10번 중 8번 성공은 몇 퍼센트인가',
    purpose: '새 정책이 더 나은지 말하려면 몇 번 시험해야 하는지 계산합니다.',
    lead: '시행 횟수를 늘려 보세요. 차이의 구간은 언제 0을 벗어나나요?',
    figure: '두 정책의 성공 횟수와 신뢰구간',
    math: String.raw`\frac{\hat p+\frac{z^2}{2n}\pm z\sqrt{\frac{\hat p(1-\hat p)}{n}+\frac{z^2}{4n^2}}}{1+\frac{z^2}{n}},\qquad z=1.96`,
    reading: 'p̂은 관측 성공률, n은 시행 횟수입니다. 매번 배치를 새로 섞는다고 봅니다.',
    field: '시험 전에 물체 위치, 조명, 횟수를 정해 두고 두 정책을 번갈아 돌립니다.',
    code: "from statsmodels.stats.proportion import (\n    proportion_confint)\nlow, high = proportion_confint(\n    wins, n, method='wilson')",
    controls: [
      {key: 'n', label: '정책마다 시행 횟수', initial: 10, min: 10, max: 200, step: 10, unit: '회'},
      {key: 'a', label: 'A의 관측 성공률', initial: 80, min: 0, max: 100, step: 10, unit: '%'},
      {key: 'b', label: 'B의 관측 성공률', initial: 60, min: 0, max: 100, step: 10, unit: '%'},
    ],
    motion: {key: 'n', from: 10, to: 200, seconds: 6, label: '횟수 늘리기'},
    sources: [['Newcombe, 1998', 'https://doi.org/10.1002/(SICI)1097-0258(19980430)17:8%3C873::AID-SIM779%3E3.0.CO;2-I']],
    compute(values) {
      const n = values.n, a = Math.round(values.a / 100 * n), b = Math.round(values.b / 100 * n), result = compareRates(a, b, n);
      const clear = result.low > 0 || result.high < 0;
      const percent = r => (r.low * 100).toFixed(0) + '–' + (r.high * 100).toFixed(0) + '%';
      return {n, a, b, result, clear, leader: result.difference >= 0 ? 'A' : 'B', needed: values.a === values.b ? Infinity : trialsNeeded(values.a / 100, values.b / 100),
        metrics: [['A의 95% 구간', percent(result.A)], ['B의 95% 구간', percent(result.B)], ['차이의 95% 구간', signed(result.low * 100, 0) + ' ~ ' + signed(result.high * 100, 0) + '%p']],
        note: clear ? '차이가 뚜렷합니다. 이제 물체와 조명을 바꿔도 같은지 보세요.'
          : `차이의 구간에 0이 있습니다. ${n}번으로는 순위를 정할 수 없습니다.`};
    },
    Visual: RatesVisual,
  },
  {
    id: 'policy-landscape-2026',
    title: '2026년 12월, 로봇 정책은 어디까지 왔나',
    purpose: '새 모델 소식을 앞에서 배운 말로 읽습니다. 무엇을 넣고, 무엇을 내고, 어떻게 쟀나요?',
    lead: '이름을 누르면 무엇이 새로웠는지 나옵니다.',
    figure: '시연 학습에서 π1까지',
    math: String.raw`h_{50}=\{\,L:\ \hat g(L)=0.5\,\},\qquad g=\frac{\text{끝낸 단계 수}}{\text{전체 단계 수}}`,
    reading: 'L은 숙련자가 원격 조종으로 걸린 시간입니다. 진행률이 50%가 되는 L이 과제 지평 h₅₀입니다.',
    field: '도입할 때는 가중치 공개 여부, 내 로봇 지원, 라이선스를 먼저 봅니다.',
    code: 'g = steps_done / steps_total\ncurve = fit(np.log(teleop_seconds), g)\nh50 = np.exp(curve.solve(0.5))',
    controls: [{key: 'event', label: '모델', initial: 'pi1', options: events.map(e => [e.id, e.when + ' · ' + e.name])}],
    sources: [src.pi1, src.nvidia],
    compute(values) {
      const event = events.find(e => e.id === values.event);
      return {event, metrics: [['발표', event.when], ['π1의 과제 지평', '7분 직전'], ['π0.7 대비', '약 10배']],
        note: '50% 진행이 기준이라, 7분짜리 과제를 끝낸다는 뜻이 아닙니다. 처음 보는 환경에서 지시문 300여 개로 잰 값입니다.'};
    },
    Visual: MapVisual,
  },
];
