import React from 'react';
import {inverse} from '../kinematics.js';
import {LineChart} from '../lecture-ui.jsx';
import {arrow, ball, box, cone, dashed, face, gripper, ink, path, rod} from '../overlay3d.js';
import {RobotScene} from '../robot-scene.jsx';
import {Split, Stage3D} from '../stage3d.jsx';
import {chamferMu, contact, gripState, impedanceContact, pegState, pressForce} from './contact-model.js';
import {turn, vec} from './pose-model.js';

const {blue, green, orange, lilac, white, muted} = ink;
const hot = '#ff8f88';
const down = turn(0, Math.PI);
const newton = (n, digits = 1) => n.toFixed(digits) + ' N';
const slider = (key, label, initial, min, max, step, unit) => ({key, label, initial, min, max, step, unit});

function Bars({title, rows, max, children}) {
  const x = value => 24 + 300 * Math.min(1, value / max);
  return <svg viewBox="0 0 360 340" width="100%" height="100%" role="img" aria-label={title} fontSize="15" fill={muted}>
    <text x="24" y="42" fill={white} fontSize="16" fontWeight="650">{title}</text>
    {rows.map(({name, value, color, text}, i) => <g key={name} transform={`translate(0 ${70 + 68 * i})`}>
      <text x="24" y="16" fill={muted}>{name}</text><text x="336" y="16" textAnchor="end" fill={color} fontWeight="650" fontSize="17">{text}</text>
      <rect x="24" y="26" width="312" height="14" rx="3" fill="#2c2b28"/><rect x="24" y="26" width={x(value) - 24} height="14" rx="3" fill={color}/></g>)}
    {children}
  </svg>;
}

const gripView = {target: [0, 0, .012], from: [1.9, -.42, .42], width: .5, height: .36};
function GripVisual({values, data}) {
  const half = .04, drop = data.holds ? 0 : -.035, length = .085;
  const items = [box([0, 0, drop], [.07, half * 2, .075], data.holds ? ink.cargo : '#c9655c'),
    ...gripper([0, 0, -.005], down, {opening: half * 2 + .008, scale: 1.05, opacity: .55})], labels = [];
  for (const side of [-1, 1]) {
    const at = vec(0, side * half, 0);
    // Force on the part: inward grip plus upward friction. Its tail lies inside the cone while the grip holds.
    const pull = vec(0, -side * values.force, data.tangential).normalize();
    items.push(cone(at, at.clone().add(vec(0, side * length, 0)), length * values.mu, green, {opacity: .3, flat: true, top: true}),
      ...arrow(at.clone().addScaledVector(pull, -length * 1.05), at, data.holds ? white : hot, {r: .0024}));
  }
  const weight = .035 + .0016 * data.load;
  items.push(...arrow([.036, 0, drop], [.036, 0, drop - Math.min(.12, weight)], orange, {r: .003}));
  labels.push({at: [0, half + length * .75, length * values.mu + .004], text: '마찰 원뿔', color: green, anchor: 'middle', dx: 0, dy: -1.6},
    {at: [.036, 0, drop - Math.min(.12, weight)], text: `m(g + a) = ${newton(data.load)}`, color: orange, dy: -.2},
    {at: [0, -half - length * .8, -.03], text: '손가락이 미는 힘', color: data.holds ? white : hot, anchor: 'middle', dx: 0, dy: .3});
  return <Split ratio="1.6fr 1fr">
    <Stage3D items={items} labels={labels} view={gripView} floor={-.17} label="두 손가락 사이의 상자와 마찰 원뿔, 접촉력의 방향"/>
    <Bars title="손가락 하나가 미는 힘" max={Math.max(120, values.force, data.needed * 2)} rows={[
      {name: '지금 쥐는 힘', value: values.force, text: newton(values.force, 0), color: data.holds ? green : hot},
      {name: '미끄러지지 않을 최소', value: data.needed, text: newton(data.needed), color: orange},
      {name: '안전율 2를 곱한 값', value: data.needed * 2, text: newton(data.needed * 2), color: muted}]}/>
  </Split>;
}

const surface = {r: .44, z: .24};
const pressPose = inverse(surface).solutions.find(s => s.angles[2] < 0 && s.valid).angles;
const pressView = {target: [.24, 0, .33], from: [.75, -2, .5], width: 1.02, height: .84};
const allowed = 30;
const armKinds = [['0.5', '임피던스 제어 · 0.5 N/mm'], ['5', '중간 · 5 N/mm'], ['50', '위치 제어 · 50 N/mm']];
const partKinds = [['10', '고무 패드 · 10 N/mm'], ['200', '플라스틱 · 200 N/mm'], ['2000', '금속 지그 · 2000 N/mm']];
function PressVisual({values, data}) {
  const over = data.force > allowed, tint = over ? hot : green;
  const goal = [surface.r, 0, surface.z - .035 * values.depth], shown = .05 + .0018 * Math.min(100, data.force);
  const curve = stiffness => Array.from({length: 31}, (_, i) => [i / 10, pressForce(Number(stiffness), Number(values.part), i / 10).force]);
  return <Split ratio="1.15fr 1fr">
    <div className="stage3d"><RobotScene q={pressPose} framing={pressView}
      items={[box([surface.r, 0, surface.z / 2 - .008], [.24, .26, surface.z - .016], '#8b7f73', {opacity: .55}),
        ...dashed([[surface.r, 0, surface.z], goal], blue, {r: .003, top: true}), ball(goal, .014, blue, {flat: true, top: true, opacity: .8}),
        ...arrow([surface.r + .05, -.02, surface.z], [surface.r + .05, -.02, surface.z + shown], tint, {r: .007})]}
      labels={[{at: goal, text: `명령 위치 · ${values.depth.toFixed(1)} mm 안쪽`, color: blue, dy: .3, dx: 1}, {at: [surface.r + .05, -.02, surface.z + shown], text: newton(data.force), color: tint}]}/>
      <p className="stage-caption">파란 점 · 명령 깊이를 35배로 그림</p></div>
    <LineChart narrow series={[...armKinds.map(([k, name]) => ({name: name.split(' ·')[0], points: curve(k), color: k === values.arm ? (over ? hot : green) : '#73726f', dash: k !== values.arm})),
      {name: `부품 한계 ${allowed} N`, color: orange, dash: true, points: [[0, allowed], [3, allowed]]}]}
      xDomain={[0, 3]} yDomain={[0, 100]} xLabel="표면보다 깊이 들어간 명령 (mm)" yLabel="누르는 힘 (N)" cursor={values.depth}/>
  </Split>;
}

const springView = {target: [0, 0, .02], from: [.6, -2, .55], width: .52, height: .42};
const helix = (top, bottom) => Array.from({length: 97}, (_, i) => [.05 + .013 * Math.cos(i * .52), .013 * Math.sin(i * .52), top + (bottom - top) * i / 96]);
function ImpedanceVisual({values, data}) {
  const {now, contactTime} = data, size = 4;
  const tool = -now.x * size, goal = -now.goal * size;
  const items = [box([0, 0, -.045], [.34, .22, .09], '#8b7f73', {opacity: .72}),
    rod([0, 0, tool], [0, 0, tool + .1], .016, ink.shell), ball([0, 0, tool], .016, ink.shell), rod([0, 0, tool + .1], [0, 0, tool + .125], .034, ink.dark),
    box([.05, 0, tool + .115], [.05, .03, .008], ink.dark), box([.05, 0, goal + .012], [.05, .03, .006], blue, {top: true, flat: true}),
    ...path(helix(tool + .111, goal + .014), lilac, {r: .0022, top: true}),
    ...(now.force > .05 ? arrow([-.05, 0, 0], [-.05, 0, .02 + .0028 * Math.min(50, now.force)], orange, {r: .004}) : [])];
  return <Split ratio="1fr 1.25fr">
    <Stage3D items={items} view={springView} floor={-.09} caption="위치 차이를 4배로 그림" label="가상 스프링으로 명령 위치에 묶인 공구가 표면을 누르는 모습"
      labels={[{at: [.075, 0, goal + .012], text: '명령 x_d', color: blue}, {at: [.066, 0, (tool + goal) / 2 + .065], text: '가상 스프링 K, D', color: lilac},
        now.force > .05 && {at: [-.05, 0, .02 + .0028 * Math.min(50, now.force)], text: newton(now.force), color: orange, anchor: 'end', dx: -.4}]}/>
    <LineChart narrow series={[{name: '접촉력', color: orange, points: data.samples.map(s => [s.t - contactTime, s.force])},
      {name: '멈춘 뒤의 힘', color: muted, dash: true, points: [[-.1, data.steady], [.8, data.steady]]}]}
      xDomain={[-.1, .8]} yDomain={[0, Math.max(20, Math.ceil(data.peak / 10) * 10)]} xLabel="표면에 닿은 뒤 시간 (s)" yLabel="접촉력 (N)" cursor={values.time}/>
  </Split>;
}

const hole = {half: .045, chamfer: .042, deep: .13};
const pegView = {target: [0, 0, .1], from: [.35, -2, .95], width: .56, height: .6};
function PegVisual({values, data}) {
  const spread = .0135, start = values.offset * spread, rest = (values.offset - data.slid) * spread;
  const {half, chamfer, deep} = hole, u = values.progress / 100;
  const touch = start - chamfer, stop = rest - chamfer;
  let side = start, z = .06 + (touch - .06) * Math.min(1, u / .4);
  if (u > .4) { const s = Math.min(1, (u - .4) / .3); side = start + (rest - start) * s; z = touch + (stop - touch) * s; }
  if (u > .7 && data.enters) z = -chamfer + (chamfer - deep + .01) * (u - .7) / .3;
  const wall = .075, block = '#8b8a86', outer = half + chamfer;
  const slab = (x, y, w, d) => box([x, y, -deep / 2 - chamfer / 2], [w, d, deep - chamfer], block);
  const slope = [[1, 0], [-1, 0], [0, 1]].map(([a, b]) => {
    const t = [-b, a], p = (r, s, h) => [a * r + t[0] * s, b * r + t[1] * s, h];
    return face([p(half, -half, -chamfer), p(half, half, -chamfer), p(outer, outer, 0), p(outer, -outer, 0)], '#b9b7b1');
  });
  const tint = data.enters ? green : hot, touching = u > .4 && u < (data.enters ? .7 : 1.01);
  const items = [slab(-half - (chamfer + wall) / 2, .02, chamfer + wall, .3), slab(half + (chamfer + wall) / 2, .02, chamfer + wall, .3), slab(0, half + .06, half * 2, .12), ...slope,
    ...[-1, 1].map(s => box([s * (outer + wall / 2), .02, -chamfer / 2], [wall, .3, chamfer], block)), box([0, outer + .039, -chamfer / 2], [outer * 2, .078, chamfer], block),
    box([side, 0, z + .08], [half * 2 - .006, half * 2 - .006, .16], '#d8d6d0'), ...gripper([side, 0, z + .12], down, {scale: 1, opening: half * 2}),
    ...dashed([[0, -.05, .17], [0, -.05, -deep]], muted, {r: .0015, top: true}),
    ...arrow([side, -.05, z + .3], [side, -.05, z + .235], blue, {r: .0045}),
    ...(touching && start ? arrow([side + half + .1, -.05, z + .02], [side + half + .1 - .03 - .0032 * data.force, -.05, z + .02], tint, {r: .0045}) : [])];
  return <Split ratio="1.3fr 1fr">
    <Stage3D items={items} view={pegView} floor={-deep} caption="앞벽을 떼어 낸 모습 · 어긋난 거리를 13배로 그림" label="모따기한 구멍에 어긋난 사각 막대를 끼우는 집게"
      labels={[{at: [side, -.05, z + .3], text: `누르는 힘 ${values.push} N`, color: blue}, touching && start > 0 && {at: [side + half + .1, -.05, z + .02], text: '모따기가 미는 힘', color: tint, dy: -1.8},
        u >= .999 && {at: [0, -.1, -.02], text: data.enters ? '끼워짐' : '걸림', color: tint, anchor: 'middle', dx: 0, dy: 2}]}/>
    <Bars title="옆으로 정렬할 수 있을까" max={Math.max(30, data.limit, Math.min(data.lateral, 80))} rows={[
      {name: '정렬에 필요한 힘 k·e', value: data.lateral, text: newton(data.lateral), color: tint},
      {name: '모따기가 낼 수 있는 힘', value: data.limit, text: newton(data.limit), color: blue}]}>
      <text x="24" y="246" fill={white} fontSize="18" fontWeight="650">{data.enters ? '옆으로 밀려 들어갑니다' : '중간에 걸립니다'}</text>
      <text x="24" y="274">{data.enters ? `어긋난 ${values.offset.toFixed(1)} mm를 모두 따라감` : `${data.slid.toFixed(2)} mm만 밀리고 멈춤`}</text></Bars>
  </Split>;
}

export default [
  {
    id: 'grip-friction-cone',
    title: '미끄러지지 않게 쥐는 힘',
    purpose: '부품 무게만 보고 집게를 고르면 힘이 모자랍니다. 마찰계수와 가속도를 함께 넣습니다.',
    lead: '가속도를 올려 보세요. 힘 화살표가 초록 원뿔을 벗어나는 순간 어떻게 되나요?',
    figure: '마찰 원뿔 안에 있어야 잡힙니다',
    math: String.raw`F\ \ge\ \frac{m(g+a)}{2\mu}\,S`,
    reading: 'μ는 마찰계수, a는 위로 드는 가속도, S는 안전율입니다. 2는 손가락 수입니다.',
    code: 'load = mass * (9.81 + accel)\nneeded = load / (2 * mu)\nsetpoint = needed * safety',
    field: '집게 카탈로그는 μ = 0.1, S = 2로 잡기도 합니다. 실제 재질로 재세요.',
    sources: [['SCHUNK PUB 8295', 'https://schunk.com/se/en/grijpsystemen/parallelgrijper/c/PUB_8295']],
    controls: [slider('force', '쥐는 힘', 40, 5, 150, 1, 'N'), slider('mu', '마찰계수 μ', .3, .1, .8, .05, ''), slider('mass', '부품 질량', 1, .1, 3, .1, 'kg'), slider('accel', '위로 드는 가속도', 0, 0, 20, .5, 'm/s²')],
    motion: {key: 'accel', from: 0, to: 20, seconds: 5, label: '가속 올리기'},
    compute(values) {
      const data = gripState(values);
      return {...data, metrics: [['최소 쥐는 힘', newton(data.needed)], ['지금의 안전율', data.margin.toFixed(2)], ['판정', data.holds ? (data.margin >= 2 ? '여유 있음' : '잡히지만 여유 부족') : '미끄러짐']],
        note: data.holds ? 'μ가 절반이면 필요한 힘은 두 배입니다. 기름 묻은 부품에서 먼저 떨어지는 이유입니다.' : '힘이 원뿔 밖으로 나가 부품이 미끄러집니다. 더 세게 쥐거나 천천히 드세요.'};
    },
    Visual: GripVisual,
  },
  {
    id: 'contact-stiffness',
    title: '1 mm 오차가 만드는 힘',
    purpose: '위치 제어로 표면을 누르면, 작은 위치 오차가 부품을 깨는 힘이 될 수 있습니다.',
    lead: '팔을 위치 제어에서 임피던스 제어로 바꿔 보세요. 같은 1 mm에서 힘이 얼마나 줄어드나요?',
    figure: '표면 안쪽을 목표로 준 팔',
    math: String.raw`F=\frac{k_{\rm arm}\,k_{\rm part}}{k_{\rm arm}+k_{\rm part}}\,\delta`,
    reading: 'δ는 표면보다 깊이 들어간 명령입니다. 팔과 부품은 이어진 두 스프링처럼 눌립니다.',
    code: 'k = k_arm * k_part / (k_arm + k_part)\nforce = k * max(0.0, depth)',
    field: '접촉 작업은 토크 제어 팔이나 손목 힘 센서를 씁니다. ros2_control의 admittance_controller가 한 예입니다.',
    controls: [{key: 'arm', label: '팔이 버티는 강성', initial: '50', options: armKinds}, {key: 'part', label: '부품 강성 (가정값)', initial: '200', options: partKinds}, slider('depth', '표면보다 깊은 명령 δ', 1, 0, 3, .1, 'mm')],
    motion: {key: 'depth', from: 0, to: 3, seconds: 5, label: '깊이 누르기'},
    compute(values) {
      const data = pressForce(Number(values.arm), Number(values.part), values.depth);
      return {...data, metrics: [['누르는 힘', newton(data.force)], ['합친 강성', data.combined.toFixed(2) + ' N/mm'], [`부품 한계 ${allowed} N (가정)`, data.force > allowed ? '초과' : '이내']],
        note: Number(values.arm) > 10 ? '둘 다 단단하면 카메라 오차 1 mm도 큰 힘이 됩니다. 오차를 없애기보다 팔을 무르게 하는 편이 쉽습니다.' : '팔이 무르면 부품이 아무리 단단해도 힘은 팔 강성 × 깊이를 넘지 않습니다.'};
    },
    Visual: PressVisual,
  },
  {
    id: 'impedance-contact',
    title: '팔을 스프링처럼 움직이기',
    purpose: '임피던스 제어는 팔 끝을 명령 위치에 묶인 스프링과 댐퍼처럼 움직이게 합니다.',
    lead: '강성을 낮춘 뒤 접근 속도를 올려 보세요. 처음 닿는 충격도 줄어드나요?',
    figure: '표면에 닿는 순간의 힘',
    math: String.raw`\begin{aligned}M\ddot x+D(\dot x-\dot x_d)+K(x-x_d)&=-F\\ D&=2\zeta\sqrt{KM}\end{aligned}`,
    reading: 'K는 가상 스프링, D는 가상 댐퍼입니다. ζ가 1이면 허공에서 목표를 지나치지 않습니다.',
    code: 'F = K @ (x_d - x) + D @ (v_d - v)\ntau = J.T @ F + gravity(q)\ntau = np.clip(tau, -tau_max, tau_max)',
    field: 'libfranka에 직교 임피던스 예제가 있습니다. 낮은 K에서 시작해 올리세요.',
    controls: [slider('stiffness', '가상 강성 K', 1000, 200, 3000, 100, 'N/m'), slider('zeta', '감쇠비 ζ', 1, .2, 1.2, .1, ''), slider('speed', '접근 속도', .05, .02, .2, .01, 'm/s'), slider('time', '닿은 뒤 시간', .1, -.1, .8, .005, 's')],
    motion: {key: 'time', from: -.1, to: .8, seconds: 6, label: '천천히 재생'},
    compute(values) {
      const run = impedanceContact(values), contactTime = contact.start / values.speed;
      const now = run.samples.reduce((best, s) => Math.abs(s.t - contactTime - values.time) < Math.abs(best.t - contactTime - values.time) ? s : best);
      const hit = run.peak > run.steady * 1.5;
      return {...run, contactTime, now, metrics: [['가장 큰 접촉력', newton(run.peak)], ['멈춘 뒤의 힘', newton(run.steady)], ['필요한 감쇠 D', run.damping.toFixed(0) + ' N·s/m']],
        note: hit ? '첫 충격은 속도와 팔의 질량이 정합니다. K를 낮춰도 거의 줄지 않으니 닿기 전에 속도를 늦추세요.' : '멈춘 뒤의 힘은 K에 비례합니다. 누르는 힘은 K와 명령 깊이로 맞춥니다.'};
    },
    Visual: ImpedanceVisual,
  },
  {
    id: 'peg-chamfer-compliance',
    title: '어긋난 구멍에 끼우기',
    purpose: '구멍이 1 mm 어긋나 있어도, 옆으로 무른 팔은 모따기를 타고 스스로 맞춰집니다.',
    lead: '옆 강성을 2에서 50 N/mm로 바꿔 재생해 보세요. 어디에서 걸리나요?',
    figure: '모따기를 따라 정렬되는 막대',
    math: String.raw`k_{x}\,e\ \le\ F_z\,\frac{1-\mu}{1+\mu},\quad K=\operatorname{diag}(k_x,k_y,k_z)`,
    reading: `e는 옆으로 어긋난 거리, Fz는 누르는 힘입니다. 45° 모따기, μ = ${chamferMu}로 계산합니다.`,
    code: 'K = np.diag([soft, soft, stiff])\nlateral = K[0, 0] * offset\nenters = lateral <= push * (1 - mu) / (1 + mu)',
    field: '누르는 축은 단단하게, 옆 두 축은 무르게 둡니다. 안 들어가면 나선으로 더듬습니다.',
    controls: [{key: 'stiffness', label: '옆 방향 강성', initial: '2', options: [['2', '2 N/mm'], ['10', '10 N/mm'], ['20', '20 N/mm'], ['50', '50 N/mm']]}, slider('offset', '옆으로 어긋난 거리 e', 1, 0, 3, .1, 'mm'), slider('push', '누르는 힘', 20, 5, 60, 1, 'N'), slider('progress', '끼우기 진행', 100, 0, 100, 1, '%')],
    motion: {key: 'progress', from: 0, to: 100, seconds: 6},
    compute(values) {
      const data = pegState({stiffness: Number(values.stiffness), offset: values.offset, push: values.push});
      return {...data, metrics: [['정렬에 필요한 힘', newton(data.lateral)], ['낼 수 있는 힘', newton(data.limit)], ['들어가는 최대 강성', Number.isFinite(data.largestStiffness) ? data.largestStiffness.toFixed(1) + ' N/mm' : '제한 없음']],
        note: data.enters ? '부품이 팔을 옆으로 밀어 정렬했습니다. 정밀한 팔보다 무른 팔이 유리한 작업입니다.' : '더 세게 누르면 들어가기도 하지만 부품이 긁힙니다. 먼저 옆 강성을 낮추세요.'};
    },
    Visual: PegVisual,
  },
];
