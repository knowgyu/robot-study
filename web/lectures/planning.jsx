import React from 'react';
import {elbowRange, shoulderRange} from '../kinematics.js';
import {checkRoute, clearance, directRoute, obstacle, planGrid, routePosition, viaRoute} from './path-model.js';
import {CollisionArm, palette, Plane, PlaneLegend} from './path-visual.jsx';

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
    {color: '#223d45', path: positive.join('')},
    {color: '#82544c', path: close.join('')},
    {color: '#ae625a', path: overlapping.join('')},
  ];
}

const cells = collisionCells();
const shoulderTicks = [-120, -60, 0, 60, 120];
const elbowTicks = [-150, -90, -30, 0, 30, 90, 150];

function ConfigurationSpace({angles, routes, visited, label}) {
  return <svg viewBox="0 0 670 380" role="img" aria-label={label} style={{width: '100%', height: '100%'}}>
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
        <circle cx={convertX(q1)} cy={convertY(q2)} r="4.5" fill="#141d2b" stroke={palette.white} strokeWidth="1.8"/>
        <text x={convertX(q1)} y={convertY(q2) + 24}>{index === 0 ? '출발' : '목표'}</text>
      </g>)}
    </g>
    {angles && <circle cx={convertX(angles[0])} cy={convertY(angles[1])} r="6"
      fill={clearance(angles).margin <= 0 ? palette.hot : palette.green} stroke={palette.white} strokeWidth="1.4"/>}
    <PlaneLegend x={474} y={80} title="관절 공간" entries={[
      {label: '충돌 자세 (여유 ≤ 0)', color: '#ae625a'},
      {label: '여유 0–30 mm', color: '#365c60'},
      ...(visited ? [{label: 'A* 방문 자세', color: palette.blue, dot: true}] : []),
      ...routes,
      {label: '현재 자세', color: palette.white, dot: true},
    ]}/>
  </svg>;
}

function ObstacleView({data}) {
  return <Plane label="원형 장애물과 가장 가까운 링크 중심선 지점">
    <CollisionArm angles={data.angles} result={data.result}/>
    <PlaneLegend title="링크와 장애물" entries={[
      {label: '링크 (반지름 30 mm)', color: palette.blue, dash: '5 3'},
      {label: `장애물 (반지름 ${obstacle.radius * 1000} mm)`, color: palette.rust, dot: true},
      {label: '가장 가까운 중심선 지점', color: data.result.margin <= 0 ? palette.hot : palette.green, dot: true},
    ]}/>
  </Plane>;
}

const routeInfo = {
  direct: {route: directRoute, color: palette.rust, dash: '8 4', label: '직접 보간'},
  via: {route: viaRoute, color: palette.green, label: '경유 보간'},
};
const routeChecks = Object.fromEntries(Object.entries(routeInfo).map(([name, info]) =>
  [name, checkRoute(info.route, 0.25)]));

function RouteView({values, data}) {
  const alternate = values.route === 'direct' ? 'via' : 'direct';
  return <ConfigurationSpace angles={data.angles} routes={[routeInfo[alternate], routeInfo[values.route]]}
    label="관절 공간의 충돌 자세와 직접 및 경유 보간 경로"/>;
}

const gridPitches = ['5', '30', '60'];
const gridPlans = Object.fromEntries(gridPitches.map(pitch => {
  const plan = planGrid(Number(pitch));
  return [pitch, {...plan, validation: plan.route.length ? checkRoute(plan.route, 0.25) : null}];
}));

function GridView({data}) {
  return <ConfigurationSpace angles={data.angles} visited={data.plan.visited}
    routes={[routeInfo.direct, {route: data.plan.route, color: palette.green, label: 'A* 경로'}]}
    label="관절 격자에서 탐색한 자세와 A* 경로"/>;
}

export default [
  {
    id: 'link-obstacle-clearance', title: '어느 링크가 장애물과 닿을까',
    lead: '어깨 기준 (0.44, 0) m에 원형 장애물을 놓았습니다. 팔꿈치를 편 채 어깨를 돌리면서 가장 가까운 링크와 여유 거리의 부호를 보세요.',
    figure: '2R 팔의 캡슐과 원형 장애물',
    reading: "aᵢ, bᵢ는 링크 중심선의 두 끝점이고 c는 장애물 중심입니다. 가장 가까운 중심선 점은 u를 0과 1 사이로 제한해 찾습니다.",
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
          ? '여유가 0이면 접촉이고, 음수이면 캡슐과 원이 겹칩니다. 원 중심과 링크 중심선의 거리가 두 반지름의 합보다 작은지 보세요.'
          : '표시한 점은 원 중심에서 가장 가까운 링크 중심선 위의 점입니다. 두 반지름을 뺀 값이 양수이면 형상 사이에 틈이 있습니다.',
      };
    },
    Visual: ObstacleView,
  },
  {
    id: 'configuration-space-obstacle', title: '충돌하는 자세를 관절 공간에 그리기',
    lead: '그림의 점 하나는 어깨각과 팔꿈치각 한 쌍입니다. 양 끝을 이은 선과 팔꿈치를 접고 돌아가는 우회선을 비교하세요.',
    figure: '관절 공간의 충돌 영역과 두 후보 경로',
    reading: "m(q)는 자세 q에서 가장 좁은 간격입니다. m이 0 이하인 자세를 모으면 관절 공간에서 피해야 할 영역이 됩니다.",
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
        note: `관절 공간 거리 기준 최대 0.25° 간격으로 ${sample.count.toLocaleString('ko-KR')}개 자세를 검사했습니다. ${sample.clear ? '우회 경로의 표본은 모두 양수입니다.' : '출발과 목표는 양수지만 중간에 충돌하는 자세를 지납니다.'}`,
      };
    },
    Visual: RouteView,
  },
  {
    id: 'grid-path-search', title: '격자에서 우회 경로 찾기',
    lead: 'A*가 충돌 없는 이웃을 따라 목표를 찾습니다. 격자 간격을 바꾸고 방문한 자세 수와 경로가 장애물 경계에 얼마나 가까운지 비교하세요.',
    figure: '관절 격자 탐색과 선택된 우회 경로',
    reading: "g는 출발점부터 쓴 관절 공간 거리입니다. A*는 여기에 목표까지의 직선거리를 더해 다음 탐색 순서를 정합니다.",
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
        note: `연결은 최대 ${plan.edgeStep}° 간격으로 검사하고, 찾은 경로는 0.25° 간격으로 다시 검사합니다. 자세 표본 사이의 충돌은 놓칠 수 있습니다.`,
      };
    },
    Visual: GridView,
  },
];
