import React from 'react';
import {elbowRange, shoulderHeight, shoulderRange} from '../kinematics.js';
import {armPoints, checkRoute, clearance, directRoute, linkRadius, obstacle, planGrid, routePosition, viaRoute} from './path-model.js';
import {arm, ball, ink, path, rod} from '../overlay3d.js';
import {Split, Stage3D} from '../stage3d.jsx';
import {palette} from './path-visual.jsx';

const progress = {key: 'progress', label: '경로 진행률', initial: 50, min: 0, max: 100, step: 1, unit: '%'};
const motion = {key: 'progress', from: 0, to: 100, seconds: 8};
const degrees = angles => `(${angles.map(value => value.toFixed(1)).join(', ')})°`;
const millimeters = margin => `${(margin * 1000).toFixed(1)} mm`;
const [shoulderMin, shoulderMax] = shoulderRange;
const [elbowMin, elbowMax] = elbowRange;
const convertX = q => 72 + 374 * (q - shoulderMin) / (shoulderMax - shoulderMin);
const convertY = q => 313 - 284 * (q - elbowMin) / (elbowMax - elbowMin);
const point = ([x, y]) => `${convertX(x)},${convertY(y)}`;

function collisionCells() {
  const size = 3;
  const positive = [];
  const overlapping = [];
  const close = [];
  for (let q1 = shoulderMin; q1 < shoulderMax; q1 += size) {
    for (let q2 = elbowMin; q2 < elbowMax; q2 += size) {
      const {margin} = clearance([q1 + size / 2, q2 + size / 2]);
      const bucket = margin < -0.03 ? overlapping : margin <= 0 ? close : margin <= 0.03 ? positive : null;
      if (bucket) {
        const x = convertX(q1);
        const y = convertY(q2 + size);
        const width = convertX(q1 + size) - x;
        const height = convertY(q2) - y;
        bucket.push(`M${x.toFixed(2)} ${y.toFixed(2)}h${(width + 0.02).toFixed(2)}v${(height + 0.02).toFixed(2)}h-${(width + 0.02).toFixed(2)}z`);
      }
    }
  }
  return [
    {color: '#393835', path: positive.join('')},
    {color: '#82544c', path: close.join('')},
    {color: '#ae625a', path: overlapping.join('')},
  ];
}

const cells = collisionCells();
const shoulderTicks = [-120, -60, 0, 60, 120];
const elbowTicks = [-150, -90, -30, 0, 30, 90, 150];

function ConfigurationSpace({angles, routes, visited, label}) {
  return <svg viewBox="8 6 452 404" role="img" aria-label={label} style={{width: '100%', height: '100%'}}>
    <g>{cells.map(cell => <path key={cell.color} d={cell.path} fill={cell.color}/>)}</g>
    <g fill={palette.muted} fontSize="13.5">
      {shoulderTicks.map(q => <g key={q}>
        <line x1={convertX(q)} x2={convertX(q)} y1={convertY(elbowMax)} y2={convertY(elbowMin)} stroke={palette.grid}/>
        <text textAnchor="middle" x={convertX(q)} y="334">{q}</text>
      </g>)}
      {elbowTicks.map(q => <g key={q}>
        <line x1={convertX(shoulderMin)} x2={convertX(shoulderMax)} y1={convertY(q)} y2={convertY(q)} stroke={palette.grid}/>
        <text textAnchor="end" x="62" y={convertY(q) + 5}>{q}</text>
      </g>)}
      <text x="259" y="357" textAnchor="middle">어깨각 (°)</text>
      <text transform="translate(22 172) rotate(-90)" textAnchor="middle">팔꿈치각 (°)</text>
    </g>
    {visited && <g fill={palette.blue} opacity="0.55">
      {visited.map(([x, y]) => <circle key={`${x}/${y}`} cx={convertX(x)} cy={convertY(y)} r="1.65"/>)}
    </g>}
    {routes.map(({route, color, dash, label: name}) =>
      <polyline key={name} points={route.map(point).join(' ')} stroke={color}
        fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash}/>)}
    <g fontSize="13.5" fill={palette.white} textAnchor="middle">
      {directRoute.map(([q1, q2], index) => <g key={q1}>
        <circle cx={convertX(q1)} cy={convertY(q2)} r="4.5" fill="#141413" stroke={palette.white} strokeWidth="1.8"/>
        <text x={convertX(q1)} y={convertY(q2) + 24}>{index === 0 ? '출발' : '목표'}</text>
      </g>)}
    </g>
    {angles && <circle cx={convertX(angles[0])} cy={convertY(angles[1])} r="6"
      fill={clearance(angles).margin <= 0 ? palette.hot : palette.green} stroke={palette.white} strokeWidth="1.4"/>}
    <g fontSize="14" fill={palette.muted}>{[['충돌 자세', '#ae625a', 'box'], ['여유 30 mm 이내', '#555451', 'box'], ...routes.map(r => [r.label, r.color, r.dash]), ...(visited ? [['방문한 자세', palette.blue, 'dot']] : [])]
      .map(([name, color, mark], i) => <g key={name} transform={`translate(${72 + i % 3 * 132} ${382 + Math.floor(i / 3) * 22})`}>
        {mark === 'box' ? <rect y="-11" width="16" height="12" fill={color}/> : mark === 'dot' ? <circle cx="8" cy="-5" r="4" fill={color}/>
          : <path d="M0 -5H18" stroke={color} strokeWidth="3" strokeDasharray={mark}/>}
        <text x="24">{name}</text></g>)}</g>
  </svg>;
}

const armView = {target: [.14, 0, .47], from: [.5, -2, .5], width: 1.2, height: 1.12};
const up = ([x, z]) => [x, 0, z + shoulderHeight];
const [ox, oz] = obstacle.center;
// The model is planar: capsules of the collision radius and a round bar running straight into the page.
function planarArm(angles, options) {
  return arm(armPoints(angles).map(up), {radii: [linkRadius], axes: [[0, 1, 0], [0, 1, 0]], ...options});
}
function PostureStage({angles, route, caption}) {
  const result = angles && clearance(angles);
  const tint = !result ? palette.green : result.margin <= 0 ? palette.hot : palette.green;
  const items = [rod([0, 0, 0], [0, 0, .035], .1, ink.dark), rod([0, 0, .035], [0, 0, shoulderHeight - .02], .045, ink.shell),
    rod([ox, -.16, oz + shoulderHeight], [ox, .16, oz + shoulderHeight], obstacle.radius, '#cf8264', {opacity: .8}),
    ...(route ? path(Array.from({length: 81}, (_, i) => up(armPoints(routePosition(route, i / 80))[2])), palette.rust, {r: .0025, opacity: .75}) : []),
    ...(angles ? planarArm(angles, result.margin <= 0 ? {color: '#e3807a'} : {}) : []),
    ...(result ? [ball([...up(result.closest)].with(1, -.17), .011, tint, {flat: true, top: true}), ball([ox, -.17, oz + shoulderHeight], .009, palette.rust, {flat: true, top: true}),
      ...path([[ox, -.17, oz + shoulderHeight], [...up(result.closest)].with(1, -.17)], tint, {r: .004, top: true})] : [])];
  return <Stage3D items={items} view={armView} caption={caption} label="장애물 옆을 지나는 팔의 현재 자세"
    labels={[{at: [ox, -.16, oz + shoulderHeight + obstacle.radius], text: '장애물', color: palette.rust, dy: -1.4, anchor: 'middle', dx: 0},
      result && {at: [...up(result.closest)].with(1, -.17), text: result.margin <= 0 ? '충돌' : `여유 ${(result.margin * 1000).toFixed(0)} mm`, color: tint, dx: -7, dy: .7}]}/>;
}
function ObstacleView({data}) {
  return <PostureStage angles={data.angles} caption="초록·분홍 선 · 장애물 중심에서 가장 가까운 링크 중심선까지"/>;
}

const routeInfo = {
  direct: {route: directRoute, color: palette.rust, dash: '8 4', label: '직접 보간'},
  via: {route: viaRoute, color: palette.green, label: '경유 보간'},
};
const routeChecks = Object.fromEntries(Object.entries(routeInfo).map(([name, info]) =>
  [name, checkRoute(info.route, 0.25)]));

function RouteView({values, data}) {
  const alternate = values.route === 'direct' ? 'via' : 'direct';
  return <Split ratio="1fr 1.05fr"><PostureStage angles={data.angles} route={routeInfo[values.route].route} caption="가는 선 · 이 경로에서 팔 끝이 지나는 길"/>
    <ConfigurationSpace angles={data.angles} routes={[routeInfo[alternate], routeInfo[values.route]]}
      label="관절 공간의 충돌 자세와 직접 및 경유 보간 경로"/></Split>;
}

const gridPitches = ['5', '30', '60'];
const gridPlans = Object.fromEntries(gridPitches.map(pitch => {
  const plan = planGrid(Number(pitch));
  return [pitch, {...plan, validation: plan.route.length ? checkRoute(plan.route, 0.25) : null}];
}));

function GridView({data}) {
  return <Split ratio="1fr 1.05fr"><PostureStage angles={data.angles} route={data.plan.route.length ? data.plan.route : null} caption="가는 선 · 찾은 경로에서 팔 끝이 지나는 길"/>
    <ConfigurationSpace angles={data.angles} visited={data.plan.visited}
    routes={[routeInfo.direct, {route: data.plan.route, color: palette.green, label: 'A* 경로'}]}
    label="관절 격자에서 탐색한 자세와 A* 경로"/></Split>;
}

export default [
  {
    id: 'link-obstacle-clearance', title: '어느 링크가 장애물과 닿을까',
    purpose: '손끝이 비켜 가도 위팔이나 아래팔이 부딪힐 수 있습니다. 링크마다 간격을 잽니다.',
    lead: '재생해 보세요. 장애물에 먼저 닿는 링크는 어느 쪽인가요?',
    figure: '2R 팔의 캡슐과 원형 장애물',
    reading: 'a, b는 링크의 양 끝, c는 장애물 중심입니다. 가장 가까운 거리에서 두 반지름을 뺍니다.',
    field: 'MoveIt은 FCL로 이 검사를 합니다. 케이블과 공구도 모델에 넣으세요.',
    math: String.raw`\begin{aligned}
      d_i&=\min_{0\le u\le 1}\|c-[a_i+u(b_i-a_i)]\|\\
      m&=\min_i(d_i-r_{\rm link}-r_{\rm obs})
    \end{aligned}`,
    code: 'ab = b - a\nu = np.clip((c - a) @ ab / (ab @ ab), 0, 1)\nclosest = a + u * ab\nmargin = np.linalg.norm(c - closest) - 0.095',
    controls: [progress],
    motion,
    compute: ({progress}) => {
      const angles = routePosition(directRoute, progress / 100);
      const result = clearance(angles);
      return {
        angles, result,
        metrics: [
          ['어깨각', `${angles[0].toFixed(1)}°`],
          ['여유가 가장 작은 링크', result.link === 1 ? '1번 · 위팔' : '2번 · 아래팔'],
          ['부호 있는 여유', millimeters(result.margin)],
        ],
        note: result.margin <= 0
          ? '여유가 0 이하면 닿았거나 파고든 자세입니다.'
          : '두 반지름을 뺀 값이 양수라 아직 틈이 있습니다.',
      };
    },
    Visual: ObstacleView,
  },
  {
    id: 'configuration-space-obstacle', title: '충돌하는 자세를 관절 공간에 그리기',
    purpose: '부딪히는 관절각을 지도로 그리면, 돌아갈 길이 있는지 한눈에 보입니다.',
    lead: '경로를 바꿔 재생해 보세요. 왼쪽 팔은 붉은 영역에서 어떤 모습인가요?',
    figure: '관절 공간의 충돌 영역과 두 후보 경로',
    reading: 'm(q)는 자세 q의 가장 좁은 간격입니다. 0 이하면 충돌입니다.',
    field: '6축은 6차원이라 그릴 수 없습니다. 그래서 표본을 뽑아 길을 찾습니다.',
    math: String.raw`\begin{aligned}
      \mathcal{C}_{\rm obs}&=\{q\mid m(q)\le 0\}\\
      m_{\rm sample}&=\min_k m(q_k)
    \end{aligned}`,
    code: 'for qa, qb in zip(route[:-1], route[1:]):\n    n = int(np.ceil(np.linalg.norm(qb-qa)/0.25))\n    for q in np.linspace(qa, qb, n + 1):\n        minimum = min(minimum, clearance(q))',
    controls: [
      {key: 'route', label: '재생 경로', initial: 'direct', options: [['direct', '직접 보간'], ['via', '경유 보간']]},
      progress,
    ],
    motion,
    compute: values => {
      const angles = routePosition(routeInfo[values.route].route, values.progress / 100);
      const sample = routeChecks[values.route];
      return {
        angles,
        metrics: [
          ['현재 자세 (어깨, 팔꿈치)', degrees(angles)],
          ['현재 자세의 여유', millimeters(clearance(angles).margin)],
          ['전 경로 표본의 최소 여유', millimeters(sample.minimum)],
        ],
        note: `${sample.clear ? '팔꿈치를 접고 돌아가면 부딪히지 않습니다.' : '출발과 목표는 안전하지만 중간에 부딪힙니다.'} 0.25° 간격으로 ${sample.count.toLocaleString('ko-KR')}개 자세를 검사했습니다.`,
      };
    },
    Visual: RouteView,
  },
  {
    id: 'grid-path-search', title: '격자에서 우회 경로 찾기',
    purpose: '길을 자동으로 찾을 때, 격자가 촘촘하면 오래 걸리고 성기면 길을 놓칩니다.',
    lead: '격자를 5°, 30°, 60°로 바꿔 보세요. 방문 수와 여유는 어떻게 달라지나요?',
    figure: '관절 격자 탐색과 선택된 우회 경로',
    reading: 'g는 지나온 거리입니다. 목표까지 남은 직선거리를 더해 가까운 쪽부터 살핍니다.',
    field: '6축에서는 OMPL의 RRT-Connect 같은 표본 기반 방법을 씁니다.',
    math: String.raw`\begin{aligned}
      f(q)&=g(q)+\|q-q_{\rm goal}\|_2\\
      (q_i,q_j)\text{ 허용}&\iff\min_k m(q_k)>0
    \end{aligned}`,
    code: 'for q_next in neighbors(q):\n    if min(map(clearance, edge(q, q_next))) > 0:\n        g_next = g[q] + np.linalg.norm(q_next-q)\n        relax(q_next, g_next, parent=q)',
    controls: [
      {key: 'pitch', label: '격자 간격', initial: '30', options: gridPitches.map(pitch => [pitch, `${pitch}°`])},
      progress,
    ],
    motion,
    compute: values => {
      const plan = gridPlans[values.pitch];
      const angles = plan.route.length ? routePosition(plan.route, values.progress / 100) : null;
      return {
        plan, angles,
        metrics: [
          ['방문 / 전체 격자 자세', `${plan.visited.length.toLocaleString('ko-KR')} / ${plan.count.toLocaleString('ko-KR')}`],
          ['경로의 연결 구간', plan.route.length ? `${plan.route.length - 1}개` : '경로 없음'],
          ['재검사 표본의 최소 여유', plan.validation ? millimeters(plan.validation.minimum) : '—'],
        ],
        note: `성긴 격자의 길은 장애물에 바짝 붙기도 합니다. 찾은 길은 0.25° 간격으로 다시 검사했습니다.`,
      };
    },
    Visual: GridView,
  },
];
