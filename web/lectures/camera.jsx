import React from 'react';
import { Quaternion } from 'three';
import task from './data/six-task.json';
import { rad, vec } from './pose-model.js';
import { calibrationData, cameraK, cameraPoint, clearanceBound, transformPoint, trueRotation, trueTranslation } from './camera-model.js';

const blue = '#9ac5ff';
const green = '#8be9cb';
const rust = '#ffc19f';
const pale = '#e6efff';
const muted = '#a8b7cb';
const grid = '#44556d';
const nominal = 1000 * task.scenarios.pickPlace.metrics.minCargoClearanceM;
const required = 30;

const mm = (metres, digits = 2) => (metres * 1000).toFixed(digits);
const formatPoint = point => point.toArray().map(v => v.toFixed(3).replace(/^-0\.000$/, '0.000')).join(', ');
const unitProgress = value => Math.max(0, Math.min(1, value));

function Frame({ label, children }) {
  return <svg viewBox="0 0 780 360" width="100%" height="100%" role="img" aria-label={label}
    style={{ display: 'block', fontFamily: 'inherit', fontVariantNumeric: 'tabular-nums' }}>
    {children}
  </svg>;
}

function Text({ x, y, children, color = muted, size = 16, anchor = 'start' }) {
  return <text x={x} y={y} fill={color} fontSize={size} textAnchor={anchor}>{children}</text>;
}

function Line({ a, b, color, width = 2, dash, arrow = false }) {
  const [x, y] = b;
  const length = Math.hypot(x - a[0], y - a[1]);
  const dx = (x - a[0]) / (length || 1);
  const dy = (y - a[1]) / (length || 1);
  return <g>
    <line x1={a[0]} y1={a[1]} x2={x} y2={y} stroke={color} strokeWidth={width}
      strokeDasharray={dash} strokeLinecap="round" />
    {arrow && length > 8 && <path fill={color} d={`M ${x} ${y} l ${-8 * dx + 4 * dy} ${-8 * dy - 4 * dx}
      l ${-8 * dy} ${8 * dx} Z`} />}
  </g>;
}

function Dot({ at: [cx, cy], color, r = 5 }) {
  return <circle cx={cx} cy={cy} r={r} fill={color} />;
}

function Split({ x }) {
  return <line x1={x} y1={31} x2={x} y2={328} stroke={grid} strokeOpacity={0.75} />;
}

const cameraView = p => [287 + 152 * (0.7 * p.x + 0.82 * p.z), 212 + 152 * (0.92 * p.y - 0.27 * p.z)];
const baseView = p => [626 + 91 * (0.69 * p.x - 0.62 * p.y), 207 + 91 * (0.30 * p.x + 0.17 * p.y - 0.79 * p.z)];

function ProjectionVisual({ values, data }) {
  const pixel = [35 + values.u * 0.29, 108 + values.v * 0.29];
  const first = unitProgress(values.stage);
  const second = unitProgress(values.stage - 1);
  const third = unitProgress(values.stage - 2);
  const rotated = data.camera.clone().applyQuaternion(new Quaternion().slerp(trueRotation, second));
  const moving = rotated.clone().addScaledVector(trueTranslation, third);
  const currentTip = baseView(moving);
  const cameraOrigin = baseView(trueTranslation);
  const baseOrigin = baseView(vec());
  return <Frame label="픽셀에서 카메라 광선을 복원하고 베이스 좌표로 변환">
    <Split x={241} />
    <Split x={497} />
    <Text x={36} y={52} color={blue} size={20}>영상 좌표</Text>
    <Text x={268} y={52} color={green} size={20}>카메라 좌표 { '{C}' }</Text>
    <Text x={524} y={52} color={rust} size={20}>베이스 좌표 { '{B}' }</Text>

    <rect x={35} y={108} width={185.6} height={139.2} rx={4} fill="#18283a" stroke={grid} />
    <Line a={[128, 108]} b={[128, 247]} color={grid} dash="3 5" />
    <Line a={[35, 177.6]} b={[220, 177.6]} color={grid} dash="3 5" />
    <Line a={[35, pixel[1]]} b={pixel} color={blue} dash="3 5" />
    <Line a={[pixel[0], 108]} b={pixel} color={blue} dash="3 5" />
    <Dot at={pixel} color={blue} r={6} />
    <Line a={[35, 95]} b={[84, 95]} color={muted} arrow />
    <Text x={92} y={100} size={14}>u</Text>
    <Line a={[24, 108]} b={[24, 148]} color={muted} arrow />
    <Text x={20} y={166} size={14}>v</Text>
    <Text x={36} y={274}>보정 영상 640 × 480 px</Text>
    <Text x={36} y={302} color={blue} size={18}>({values.u}, {values.v}) px</Text>
    <Text x={36} y={329} size={13}>주점 ({cameraK.cx}, {cameraK.cy}) px</Text>

    <Line a={cameraView(vec())} b={cameraView(vec(0, 0, 1.25))} color={grid} arrow />
    <Text x={451} y={164} size={14}>z꜀</Text>
    <Line a={cameraView(vec())} b={cameraView(vec(0.3, 0, 0))} color={grid} arrow />
    <Line a={cameraView(vec())} b={cameraView(vec(0, 0.31, 0))} color={grid} arrow />
    <Text x={329} y={229} size={14}>x꜀</Text>
    <Text x={281} y={278} size={14}>y꜀</Text>
    <Dot at={cameraView(vec())} color={muted} r={3} />
    <Line a={cameraView(vec())} b={cameraView(data.camera)} color={grid} dash="3 5" />
    <Line a={cameraView(vec())} b={cameraView(data.camera.clone().multiplyScalar(first))} color={green} width={3} arrow />
    {first > 0 && <Dot at={cameraView(data.camera.clone().multiplyScalar(first))} color={green} />}
    {first === 1 && <Line a={cameraView(vec(0, 0, data.camera.z))} b={cameraView(data.camera)} color={green} dash="3 4" />}
    <Text x={266} y={303} color={green} size={17}>광축 깊이 Z = {values.depth.toFixed(2)} m</Text>

    <Line a={baseOrigin} b={cameraOrigin} color={muted} dash="4 4" arrow />
    <Text x={649} y={173} size={14}>t</Text>
    <Dot at={cameraOrigin} color={muted} r={3} />
    <Dot at={baseOrigin} color={muted} r={3} />
    <Text x={632} y={229} size={14}>Oᵦ</Text>
    <Text x={659} y={130} size={14}>O꜀</Text>
    {first === 1 && <g>
      <Line a={baseView(trueTranslation.clone().multiplyScalar(third))} b={currentTip}
        color={second === 1 ? rust : green} width={3} arrow />
      <Dot at={currentTip} color={second === 1 ? rust : green} />
    </g>}
    <Text x={524} y={303} color={rust} size={17}>회전 R → 평행이동 t</Text>
    <Text x={524} y={329} size={13}>Oᵦ에서 O꜀까지의 벡터가 t</Text>
  </Frame>;
}

function CalibrationVisual({ values, data }) {
  const left = p => [150 + 500 * (p.x + 0.28 * p.y), 208 - 300 * p.y - 125 * (p.z - 0.7)];
  // An orthographic view approximately facing the fiducial board in the base frame.
  const cameraInverse = trueRotation.clone().invert();
  const right = p => {
    const xy = left(p.clone().sub(trueTranslation).applyQuaternion(cameraInverse));
    return [xy[0] + 395, xy[1]];
  };
  const sides = [
    { title: '카메라 측정점', points: data.camera, view: left, x: 42, color: blue },
    { title: '베이스 측정점과 변환 결과', points: data.base, view: right, x: 431, color: rust },
  ];
  const opacity = index => values.stage >= index ? 1 : 0.38;
  return <Frame label="기준점 세 쌍과 독립 검증점 한 쌍으로 카메라 외부 파라미터 확인">
    <Split x={393} />
    {sides.map(({ title, points, view, x, color }) => {
      const axisAB = points[1].clone().sub(points[0]).normalize();
      const foot = points[0].clone().addScaledVector(axisAB, points[2].clone().sub(points[0]).dot(axisAB));
      return <g key={title}>
        <Text x={x} y={49} color={color} size={20}>{title}</Text>
        <g opacity={opacity(0)}>
          <Line a={view(points[0])} b={view(points[1])} color={color} arrow />
        </g>
        <g opacity={opacity(1)}>
          <Line a={view(points[0])} b={view(points[2])} color={color} dash="5 4" />
          <Line a={view(points[1])} b={view(points[2])} color={color} dash="5 4" />
          {values.stage >= 1 && <Line a={view(foot)} b={view(points[2])} color={green} width={2.8} arrow />}
        </g>
        {points.map((p, i) => {
          const pos = view(p);
          const [u, v] = pos;
          const offsets = [[-19, 22], [9, 22], [-6, -13], [10, -10]];
          return <g key={i} opacity={i === 3 ? opacity(3) : i === 2 ? opacity(1) : 1}>
            <Dot at={pos} color={color} />
            <Text x={u + offsets[i][0]} y={v + offsets[i][1]} size={16} color={color}>{'ABCD'[i]}</Text>
          </g>;
        })}
      </g>;
    })}
    {data.predicted && values.stage >= 2 && data.predicted.map((p, i) => {
      if (i === 3 && values.stage < 3) return null;
      const predicted = right(p);
      return <g key={i}>
        <Line a={right(data.base[i])} b={predicted} color={green} />
        <circle cx={predicted[0]} cy={predicted[1]} r={8} fill="none" stroke={green} strokeWidth={1.5} />
      </g>;
    })}
    <Text x={42} y={286} size={15}>A → B가 첫 축, 초록색 높이 방향이 둘째 축</Text>
    <Text x={42} y={314} size={15}>D는 추정에 사용하지 않는 검증점</Text>
    {!data.predicted && <Text x={431} y={278} size={18} color={rust}>일직선에서는 둘째 축을 만들 수 없습니다</Text>}
    {data.predicted && values.stage >= 2 && <g>
      <Dot at={[441, 332]} color={rust} />
      <Text x={456} y={337}>베이스 실측값</Text>
      <circle cx={586} cy={332} r={7} fill="none" stroke={green} strokeWidth={1.5} />
      <Text x={599} y={337}>카메라 → 베이스 추정값</Text>
    </g>}
  </Frame>;
}

function ClearanceVisual({ values, data }) {
  const origin = [58, 180];
  const radius = 192 * values.range;
  const angle = rad(values.rotation * 38);
  const nominalPoint = [origin[0] + radius, origin[1]];
  const rotated = [origin[0] + radius * Math.cos(angle), origin[1] - radius * Math.sin(angle)];
  const cargoX = 453;
  const x = gap => cargoX + 8.6 * gap;
  const faceX = x(nominal);
  const nearX = x(data.lowerMm);
  function dimension(gap, y, color, label) {
    const end = x(gap);
    return <g>
      <Line a={[cargoX, y]} b={[end, y]} color={color} />
      <Line a={[cargoX, y - 5]} b={[cargoX, y + 5]} color={color} />
      <Line a={[end, y - 5]} b={[end, y + 5]} color={color} />
      <Text x={(cargoX + end) / 2} y={y - 9} anchor="middle" color={color} size={15}>{label}</Text>
    </g>;
  }
  return <Frame label="같은 화물 경로에서 카메라 보정 오차가 장애물 표면을 화물 쪽으로 옮길 때의 최소 간격">
    <Split x={372} />
    <Text x={32} y={47} color={blue} size={20}>회전 보정 오차가 옮기는 점</Text>
    <Line a={origin} b={nominalPoint} color={blue} width={2.5} arrow />
    {values.rotation > 0 && <g>
      <Line a={origin} b={rotated} color={rust} dash="6 4" arrow />
      <Line a={nominalPoint} b={rotated} color={green} width={3} />
      <Dot at={rotated} color={rust} r={4} />
    </g>}
    <Dot at={origin} color={muted} r={4} />
    <Dot at={nominalPoint} color={blue} r={4} />
    <Text x={34} y={221} size={15}>카메라 원점</Text>
    <Text x={origin[0] + radius / 2} y={201} anchor="middle" size={16}>r</Text>
    <Text x={32} y={277} color={green} size={17}>회전으로 생기는 변위 ≤ {data.angularMm.toFixed(2)} mm</Text>
    <Text x={32} y={306} size={14}>회전각을 38배로 그렸습니다.</Text>

    <Text x={396} y={47} color={pale} size={20}>최소 간격을 잰 단면</Text>
    <Text x={395} y={102} color={muted} size={15}>화물 표면</Text>
    <Text x={751} y={102} color={blue} size={15} anchor="end">장애물 표면</Text>
    <path d={`M 396 110 Q ${cargoX} 110 ${cargoX} 148 Q ${cargoX} 186 396 186 Z`}
      fill="#25394a" stroke={muted} strokeWidth={1.8} />
    <rect x={faceX} y={111} width={754 - faceX} height={75} fill="#263d57" />
    <rect x={nearX} y={111} width={faceX - nearX} height={75} fill={rust} fillOpacity={0.24} />
    <Line a={[faceX, 110]} b={[faceX, 186]} color={blue} width={2.4} />
    {data.allowanceMm > 0 && <Line a={[nearX, 110]} b={[nearX, 186]} color={rust} width={2.4} dash="7 4" />}
    <Line a={[x(required), 112]} b={[x(required), 183]} color={green} dash="2 5" />
    <Dot at={[cargoX, 148]} color={pale} r={4} />
    <Line a={[cargoX, 148]} b={[cargoX, 307]} color={grid} dash="3 5" />
    {dimension(nominal, 209, blue, `명목 ${nominal.toFixed(2)} mm`)}
    {dimension(data.lowerMm, 255, rust, `하한 ${data.lowerMm.toFixed(2)} mm`)}
    {dimension(required, 301, green, '요구 30.00 mm')}
  </Frame>;
}

export default [
  {
    id: 'camera-depth-to-base',
    title: '픽셀과 깊이로 물체의 베이스 좌표 구하기',
    lead: '베이스에 대해 고정된 RGB-D 카메라가 물체 중심을 봅니다. 픽셀과 광축 깊이를 바꾸고, 카메라에서 본 점이 어떤 순서로 베이스 좌표가 되는지 재생해 보세요.',
    figure: '영상 픽셀에서 베이스 기준 3D 점까지',
    math: String.raw`\begin{aligned}p_C &= ZK^{-1}[u,v,1]^\mathsf T\\ p_B &= R_{BC}p_C+t_{BC}\end{aligned}`,
    reading: 'K⁻¹은 픽셀을 카메라 좌표의 광선 (x, y, 1)로 바꿉니다. Z를 곱하면 그 광선에서 광축 깊이가 Z인 점에 닿습니다.',
    code: 'uv1 = np.array([u, v, 1.0])\np_c = depth * np.linalg.solve(K, uv1)\np_b = R_bc @ p_c + t_bc',
    controls: [
      { key: 'u', label: '픽셀 u · 오른쪽', initial: 410, min: 160, max: 480, step: 1, unit: 'px' },
      { key: 'v', label: '픽셀 v · 아래', initial: 280, min: 120, max: 360, step: 1, unit: 'px' },
      { key: 'depth', label: '광축 방향 깊이 Z', initial: 0.78, min: 0.48, max: 1.08, step: 0.01, unit: 'm' },
      { key: 'stage', label: '픽셀을 베이스로 옮기는 순서', initial: 3, min: 0, max: 3, step: 0.05, unit: '',
        stops: [{ value: 1, label: '광선' }, { value: 2, label: '회전' }, { value: 3, label: '이동' }] },
    ],
    motion: { key: 'stage', from: 0, to: 3, seconds: 7 },
    compute(values) {
      const camera = cameraPoint(values.u, values.v, values.depth);
      const base = transformPoint(camera);
      const note = values.stage < 1
        ? '렌즈 왜곡을 보정한 픽셀을 K⁻¹로 역투영합니다. Z는 카메라 광축 방향으로 잰 깊이입니다.'
        : values.stage < 2
          ? '오른쪽 그림에서 화살표 방향이 바뀝니다. R은 같은 방향 벡터의 성분을 카메라 축에서 베이스 축으로 옮깁니다.'
          : '회전한 벡터의 시작점을 카메라 원점 O꜀으로 옮기면 끝점이 물체의 베이스 좌표입니다. 이 점을 집기 위치에 쓰려면 접근 방향과 공구 오프셋을 별도로 정합니다.';
      return {
        camera, base,
        metrics: [['카메라 내부 파라미터', `fₓ = fᵧ = ${cameraK.fx} px`],
          ['카메라 좌표 p꜀', `(${formatPoint(camera)}) m`], ['베이스 좌표 pᵦ', `(${formatPoint(base)}) m`]],
        note,
      };
    },
    Visual: ProjectionVisual,
  },
  {
    id: 'camera-extrinsic-calibration',
    title: '대응점 세 쌍으로 카메라 외부 파라미터 추정',
    lead: 'A, B, C는 카메라와 베이스에서 잰 같은 표식입니다. 세 점의 간격을 좁히거나 C를 AB 직선에 가깝게 옮기면, 추정에 쓰지 않은 D의 오차가 어떻게 달라질까요?',
    figure: '기준점 A–B–C의 직교 프레임과 검증점 D',
    math: String.raw`\begin{aligned}\hat R_{BC}&=F_BF_C^\mathsf T\\\hat t_{BC}&=a_B-\hat R_{BC}a_C\end{aligned}`,
    reading: 'F의 열은 AB 방향, 평면 위의 직교 방향, 평면 법선입니다. 각 프레임의 열은 카메라 또는 베이스에서 표현합니다.',
    code: 'Fc = basis(a_c, b_c, c_c)\nFb = basis(a_b, b_b, c_b)\nR = Fb @ Fc.T\nt = a_b - R @ a_c',
    controls: [
      { key: 'baseline', label: '기준선 AB', initial: 240, min: 40, max: 320, step: 5, unit: 'mm' },
      { key: 'height', label: 'C에서 AB 직선까지 높이', initial: 150, min: 0, max: 240, step: 5, unit: 'mm',
        stops: [{ value: 150, label: '150 mm' }, { value: 5, label: '5 mm' }, { value: 0, label: '일직선' }] },
      { key: 'noise', label: 'B·C의 베이스 측정 오차 규모', initial: 3, min: 0, max: 10, step: 0.5, unit: 'mm' },
      { key: 'stage', label: '추정 진행 · AB → C → 정합 → D', initial: 3, min: 0, max: 3, step: 1, unit: '' },
    ],
    motion: { key: 'stage', from: 0, to: 3, seconds: 8 },
    compute(values) {
      const data = calibrationData(values.baseline / 1000, values.height / 1000, values.noise / 1000);
      const fit = data.predicted && values.stage >= 2;
      const residual = fit && values.stage >= 3;
      let note = 'A를 원점, AB의 단위방향을 첫 축으로 둡니다. C가 정하는 평면의 단위 법선과 외적으로 둘째 축을 구해 프레임 F를 만듭니다.';
      if (!data.predicted) note = '카메라 측 A, B, C가 일직선이면 평면 법선을 구할 수 없습니다. C의 높이를 늘려 추정을 다시 해 보세요.';
      else if (values.stage >= 3) note = 'A는 이동량 계산에 썼으므로 잔차가 0입니다. 이 예제는 독립점 D를 정확히 측정했다고 가정하고 B·C에 정해진 방향의 오차를 넣습니다.';
      else if (fit) note = '두 프레임의 대응 축을 맞추는 회전을 구하고 A가 겹치도록 원점을 이동합니다. B·C의 측정 오차 때문에 세 점이 모두 정확히 겹치지는 않습니다.';
      return {
        ...data,
        metrics: [
          ['삼각형 면적 · 카메라 측', `${(values.baseline * values.height / 200).toFixed(1)} cm²`],
          ['A·B·C 위치 잔차 RMS', fit ? `${mm(Math.hypot(...data.distances.slice(0, 3)) / Math.sqrt(3))} mm` : '—'],
          ['검증점 D 위치 오차', residual ? `${mm(data.distances[3])} mm` : '—'],
        ],
        note,
      };
    },
    Visual: CalibrationVisual,
  },
  {
    id: 'camera-clearance-margin',
    title: '카메라 보정 오차를 간격 여유에 반영하기',
    lead: '화물을 같은 경로로 옮깁니다. 카메라로 잰 장애물 위치에 2 mm 오차를 허용하면, 가장 좁은 구간에서도 30 mm를 확보할 수 있을까요?',
    figure: '보정 오차가 장애물 경계를 옮기는 범위',
    math: String.raw`\begin{aligned}\varepsilon &= \|\delta t\| + \textcolor{#8be9cb}{2r\sin(\theta/2)}\\ \textcolor{#ffc19f}{d_{\rm lower}}&=\textcolor{#9ac5ff}{d_{\rm nom}}-\varepsilon\end{aligned}`,
    reading: 'r은 카메라에서 장애물 표면의 가장 먼 점까지의 거리 상한입니다. 회전으로 움직일 수 있는 거리(현의 길이)에 평행이동 오차를 더합니다.',
    code: 'angular = 2 * r * np.sin(theta / 2)\nallowance = delta_t + angular\nd_lower = d_nom - allowance',
    controls: [
      { key: 'translation', label: '평행이동 오차 상한', initial: 0, min: 0, max: 5, step: 0.1, unit: 'mm',
        stops: [{ value: 0, label: '0 mm' }, { value: 2, label: '2 mm' }] },
      { key: 'rotation', label: '회전 오차 상한 θ', initial: 0, min: 0, max: 0.35, step: 0.01, unit: '°' },
      { key: 'range', label: '카메라에서 장애물까지 최대 거리 r', initial: 0.85, min: 0.3, max: 1.5, step: 0.05, unit: 'm' },
    ],
    motion: { key: 'translation', from: 0, to: 2, seconds: 3.5, label: '2 mm 오차 넣기' },
    compute({ translation, rotation, range }) {
      const data = clearanceBound(nominal, translation, rotation, range);
      return {
        ...data,
        metrics: [['명목 화물 최소 간격', `${nominal.toFixed(4)} mm`], ['장애물 표면 변위 상한', `${data.allowanceMm.toFixed(2)} mm`],
          ['30 mm 요구 · 간격 하한', `${data.lowerMm.toFixed(2)} mm`]],
        note: data.lowerMm < required
          ? '장애물 표면이 화물 쪽으로 가장 많이 움직이면 하한이 30 mm 아래로 내려갑니다. 이 오차 범위로는 요구 간격을 보장할 수 없습니다.'
          : '화물의 경로와 크기를 고정했습니다. 장애물 표면이 허용 범위 안에서 화물에 가장 가까워져도 간격 하한이 30 mm 이상입니다.',
      };
    },
    Visual: ClearanceVisual,
  },
];
