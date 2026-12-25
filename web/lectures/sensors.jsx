import React from 'react';
import { LineChart } from '../lecture-ui.jsx';
import { Split } from '../stage3d.jsx';
import { kalmanInk, KalmanUpdateVisual } from './kalman-visual.jsx';
import {
  angleUpdate, backlashTrace, captureKalmanSample, decodeCount, DROPOUT_START, DURATION,
  encodeAngle, ENCODER, filterVelocity, KALMAN_ENCODER, kalmanTrace, rmse, sampleEncoder,
} from './sensors-model.js';

const blue = '#7fb8ff';
const rust = '#ff9f6b';
const green = '#5fdcb0';
const gray = '#b6b5b2';
const degrees = (value, digits = 2) => `${value.toFixed(digits)}°`;
const sigmaText = (value) => degrees(Math.sqrt(value), 3);
const number = (key, label, initial, min, max, step, unit) => ({
  key, label, initial, min, max, step, unit,
});
const timeControl = (initial) => number('time', '관찰 시각', initial, 0, DURATION, 0.02, 's');
const timeMotion = { key: 'time', from: 0, to: DURATION, seconds: DURATION };
const nearest = (samples, time) => samples.reduce((best, sample) =>
  Math.abs(sample.time - time) < Math.abs(best.time - time) ? sample : best
);

function trace(samples, name, key, color, dash = false, xKey = 'time') {
  return {
    name, color, dash,
    points: samples.map((sample) => [sample[xKey], sample[key]]),
  };
}

function TimePlot({ data, values }) {
  return (
    <LineChart series={data.series} xLabel="시간 (s)" yLabel={data.yLabel}
      cursor={data.sampleTime ?? values.time} />
  );
}

function CalibrationPlot({ data, values }) {
  return (
    <LineChart series={data.series} xLabel="기준 지그의 관절각 (°)"
      yLabel="관절각 (°)" cursor={values.pose} />
  );
}

// The two parts are drawn at true angle: one motor-side tooth inside a slot of the output wheel.
function BacklashVisual({ data, values }) {
  const { now, width } = data, cx = 170, cy = 262;
  const at = (angle, r) => { const a = (90 - angle) * Math.PI / 180; return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
  const sector = (from, to, inner, outer) => {
    const [a, b, c, d] = [at(from, outer), at(to, outer), at(to, inner), at(from, inner)];
    return `M${a}A${outer} ${outer} 0 0 1 ${b}L${c}A${inner} ${inner} 0 0 0 ${d}Z`;
  };
  const tooth = 5, slot = tooth + width / 2;
  const touch = now.motor - now.output >= width / 2 - 1e-6 ? 1 : now.motor - now.output <= -width / 2 + 1e-6 ? -1 : 0;
  return <Split ratio="1fr 1.7fr">
    <svg viewBox="-48 0 436 336" width="100%" height="100%" role="img" aria-label="모터 쪽 이가 출력축 홈 안에서 움직이는 모습" fontSize="15">
      <text x="18" y="30" fill="#f5f4f1" fontWeight="650" fontSize="16">{touch ? '이가 닿아 함께 돕니다' : '틈을 지나는 중 · 출력축 정지'}</text>
      <path d={sector(now.output - 48, now.output - slot, 128, 196)} fill="#8a4f33" stroke={rust}/>
      <path d={sector(now.output + slot, now.output + 48, 128, 196)} fill="#8a4f33" stroke={rust}/>
      <path d={sector(now.output - 48, now.output + 48, 196, 214)} fill="#8a4f33" stroke={rust}/>
      <path d={sector(now.motor - tooth, now.motor + tooth, 60, 188)} fill="#3d5f88" stroke={blue} strokeWidth="1.5"/>
      <circle cx={cx} cy={cy} r="62" fill="#3d5f88" stroke={blue}/><circle cx={cx} cy={cy} r="12" fill="#141413" stroke={blue}/>
      {touch !== 0 && width > 0 && <path d={`M${at(now.motor + touch * tooth, 132)}L${at(now.motor + touch * tooth, 186)}`} stroke="#f5f4f1" strokeWidth="5" strokeLinecap="round"/>}
      <text x={cx} y={cy + 46} fill="#d7e6f8" textAnchor="middle">모터 쪽</text>
      <text x="18" y="322" fill={rust}>출력축</text><text x="322" y="322" fill="#b6b5b2" textAnchor="end">흰 선 · 닿은 면</text>
    </svg>
    <TimePlot data={data} values={values}/>
  </Split>;
}

const calibration = {
  id: 'encoder-calibration',
  title: '엔코더 카운트를 관절각으로 바꾸기',
  purpose: '엔코더는 숫자만 셉니다. 영점, 부호, 감속비를 알아야 관절각이 됩니다.',
  lead: '영점을 230으로 맞춰 보세요. 두 선이 겹치나요?',
  figure: '지그 기준각과 엔코더 환산각',
  reading: 'C는 모터 한 바퀴의 카운트, G는 감속비, s는 축 방향입니다.',
    field: '절대 엔코더도 모터나 감속기를 교체하면 영점을 다시 잡습니다.',
  math: String.raw`\theta = \frac{360^\circ\,s(n-n_0)}{C G},\quad G=\left|\frac{\omega_\mathrm{motor}}{\omega_\mathrm{joint}}\right|`,
  code: 'def joint_deg(n, n0, sign, cpr, gear):\n    return 360 * sign * (n - n0) / (cpr * gear)',
  controls: [
    number('pose', '지그 기준각', 18, -36, 36, 1, '°'),
    number('zero', '입력한 영점 카운트', 180, 0, 400, 1, 'ct'),
    number('gear', '입력한 감속비', 6, 3, 10, 1, ':1'),
    { key: 'direction', label: '입력한 카운트 부호', initial: 'negative', options: [
      ['negative', '역방향 (−1)'], ['positive', '정방향 (+1)'],
    ] },
  ],
  compute({ pose, zero, gear, direction }) {
    const config = { ...ENCODER, zero, gear, sign: direction === 'negative' ? -1 : 1 };
    const decode = (angle) => decodeCount(encodeAngle(angle), config);
    const count = encodeAngle(pose);
    const indicated = decodeCount(count, config);
    const samples = Array.from({ length: 73 }, (_, index) => {
      const actual = index - 36;
      return { actual, indicated: decode(actual) };
    });
    return {
      series: [
        trace(samples, '지그 기준각', 'actual', gray, true, 'actual'),
        trace(samples, '엔코더 환산각', 'indicated', blue, false, 'actual'),
      ],
      metrics: [
        ['모의 원시 카운트', `${count} ct`],
        ['환산각', degrees(indicated)],
        ['기준각 대비 잔차', degrees(indicated - pose)],
      ],
      note: '영점이 틀리면 선이 나란히 밀리고, 감속비가 틀리면 기울기가 달라집니다.',
    };
  },
  Visual: CalibrationPlot,
};

const backlash = {
  id: 'encoder-backlash',
  title: '방향을 바꿀 때 출력축이 멈추는 이유',
  purpose: '엔코더값은 같은데 공구가 다른 곳에 멈춘다면 감속기 유격을 의심합니다.',
  lead: '유격을 늘려 재생해 보세요. 2초에서 방향을 바꾼 뒤 출력축은 언제 따라오나요?',
  figure: '회전 방향 전환 전후의 모터축과 출력축',
  reading: 'u는 모터각을 출력축으로 환산한 값, b는 유격입니다. 틈 안에서는 θ가 그대로입니다.',
    field: '늘 같은 방향에서 접근하거나 출력축에도 엔코더를 답니다.',
  math: String.raw`\theta_k=\operatorname{clip}\!\left(\theta_{k-1},u_k-\tfrac{b}{2},u_k+\tfrac{b}{2}\right)`,
  code: 'u = motor_deg / gear\nlo, hi = u - width / 2, u + width / 2\noutput = np.clip(previous_output, lo, hi)',
  controls: [timeControl(2.44), number('width', '맞물림 양쪽 사이 유격 b', 5, 0, 14, 0.5, '°')],
  motion: timeMotion,
  compute({ time, width }) {
    const samples = backlashTrace(width);
    const now = nearest(samples, time);
    return {
      now, width, yLabel: '출력축 기준 각도 (°)',
      sampleTime: now.time,
      series: [
        trace(samples, '모터축 환산 실제각 u', 'motor', gray, true),
        trace(samples, '모터 엔코더 환산각', 'measured', blue, true),
        trace(samples, '출력축 실제각 θ', 'output', rust),
      ],
      metrics: [
        ['모터 엔코더 환산각', degrees(now.measured)],
        ['출력축 실제각', degrees(now.output)],
        ['환산각 − 출력각', degrees(now.measured - now.output)],
      ],
      note: '모터가 유격 b만큼 되돌아야 반대쪽 이가 닿습니다.',
    };
  },
  Visual: BacklashVisual,
};

const velocity = {
  id: 'encoder-velocity',
  title: '엔코더 차분과 속도 필터',
  purpose: '엔코더에는 속도가 없습니다. 각도 차이로 구하면 잡음이 커지고, 거르면 늦어집니다.',
  lead: '차단주파수를 내려 보세요. 잡음이 줄 때 봉우리는 얼마나 늦어지나요?',
  figure: '실제 각속도, 후진 차분과 저역통과 결과',
  reading: 'dₖ는 두 표본의 각도 차를 Δt로 나눈 값입니다. fc가 낮을수록 천천히 따라갑니다.',
    field: '제동이 늦으면 속도 필터의 차단주파수부터 확인합니다.',
  math: String.raw`\begin{aligned}
    d_k &= (z_k-z_{k-1})/\Delta t \\
    \hat{\omega}_k &= \hat{\omega}_{k-1}+
    (1-e^{-2\pi f_c \Delta t})(d_k-\hat{\omega}_{k-1})
  \end{aligned}`,
  code: 'w = np.diff(angle_deg) * rate\na = -np.expm1(-2 * np.pi * fc / rate)\nfor k in range(1, len(w)):\n    w[k] = (1-a)*w[k-1] + a*w[k]',
  controls: [
    timeControl(1.34),
    number('rate', '표본화 주파수', 25, 10, 50, 5, 'Hz'),
    number('countsPerRev', '모터 1회전당 카운트', 128, 16, 1024, 16, 'ct'),
    number('sigma', '각도 잡음 표준편차', 0.25, 0, 1.5, 0.05, '°'),
    number('cutoff', '연속계 기준 차단주파수', 2, 0.25, 4, 0.25, 'Hz'),
  ],
  motion: timeMotion,
  compute({ time, rate, sigma, countsPerRev, cutoff }) {
    const samples = filterVelocity(sampleEncoder({ rate, sigma, countsPerRev }), rate, cutoff);
    const now = nearest(samples, time);
    const filtered = now.filtered === null ? '차분 대기' : `${now.filtered.toFixed(1)} °/s`;
    return {
      yLabel: '각속도 (°/s)',
      sampleTime: now.time,
      series: [
        trace(samples, '실제 각속도', 'velocity', gray, true),
        trace(samples, '엔코더 차분', 'difference', rust, true),
        trace(samples, '저역통과 추정', 'filtered', green),
      ],
      metrics: [
        ['관절각 1카운트', degrees(360 / (countsPerRev * ENCODER.gear), 3)],
        ['현재 필터 추정', filtered],
        ['필터 추정 RMSE (1–6 s)', `${rmse(samples, 'filtered', 'velocity', 1).toFixed(1)} °/s`],
      ],
      note: '각도 잡음을 짧은 시간으로 나누니 속도에서는 크게 보입니다.',
    };
  },
  Visual: TimePlot,
};

const kalmanRate = KALMAN_ENCODER.rate;
const kalmanControls = [
  timeControl(2.68),
  number('outage', '2초부터 측정 누락', 1, 0, 1.6, 0.04, 's'),
  number('q', '가속도 백색잡음 세기 q', 2500, 0, 10000, 100, '°²/s³'),
  number('r', '필터에 입력한 측정 분산 R', 1, 0.04, 9, 0.04, '°²'),
];

function kalmanExperiment({ time, outage, q, r }) {
  const samples = kalmanTrace(
    sampleEncoder({ ...KALMAN_ENCODER, outage }),
    kalmanRate, q, r,
  );
  return { samples, now: nearest(samples, time) };
}

const prediction = {
  id: 'encoder-kalman-prediction',
  title: '측정이 끊긴 동안 각도 예측하기',
  purpose: '엔코더가 잠깐 끊겨도 제어기는 각도가 필요합니다. 마지막 속도로 이어서 예측합니다.',
  lead: '누락 구간을 늘려 보세요. 사인파의 어디에서 오차가 가장 커지나요?',
  figure: '각도 표본 누락과 등속 모델의 예측',
  reading: 'x에는 각도와 속도가 함께 있습니다. −는 측정 전, +는 측정을 반영한 뒤입니다.',
    field: '누락이 길어지면 예측에 기대지 말고 멈추게 합니다.',
  math: String.raw`\begin{aligned}
    x_k^- &= A x_{k-1}^+,\quad
    x=[\theta,\omega]^\mathsf T \\
    A &= \begin{bmatrix}1&\Delta t\\0&1\end{bmatrix},\quad H=[1\;0]
  \end{aligned}`,
  code: 'x = A @ x\nif z is not None:\n    x += K * (z - (H @ x).item())',
  controls: kalmanControls,
  motion: timeMotion,
  compute(values) {
    const { samples, now } = kalmanExperiment(values);
    return {
      yLabel: '관절각 (°)',
      sampleTime: now.time,
      series: [
        trace(samples, '모의 실제각', 'angle', gray, true),
        trace(samples, '모의 엔코더 측정각', 'measured', rust, true),
        trace(samples, '칼만 추정각', 'estimated', green),
      ],
      metrics: [
        ['현재 모의 엔코더', now.measured === null ? '측정 누락' : degrees(now.measured)],
        ['현재 칼만 추정각', degrees(now.estimated)],
        ['추정각 − 실제각', degrees(now.estimated - now.angle)],
      ],
      note: now.measured === null
        ? '측정이 없어 마지막 속도로만 갑니다. 실제각은 그사이 방향을 바꿉니다.'
        : '측정이 들어오면 예측과의 차이로 각도와 속도를 함께 고칩니다.',
    };
  },
  Visual: TimePlot,
};

const covariance = {
  id: 'encoder-kalman-covariance',
  title: '칼만 필터의 공분산과 측정 가중치',
  purpose: '센서가 돌아왔을 때 예측과 측정 중 어느 쪽을 더 믿을지 불확실성으로 정합니다.',
  lead: 'R을 키워 보세요. 측정이 돌아온 순간의 가중치는 어떻게 바뀌나요?',
  figure: '표본마다 예측과 보정 후의 각도 표준편차',
  reading: 'P는 추정 오차의 분산, R은 측정 분산, K는 새 측정에 주는 가중치입니다.',
    field: 'R은 멈춘 상태의 로그에서 재고, Q는 움직이며 맞춥니다.',
  math: String.raw`\begin{aligned}
    P^-&=APA^\mathsf T+Q,\quad
    Q=q\begin{bmatrix}\Delta t^3/3&\Delta t^2/2\\\Delta t^2/2&\Delta t\end{bmatrix} \\
    K&=\frac{P^-H^\mathsf T}{HP^-H^\mathsf T+R},\quad P^+=(I-KH)P^-
  \end{aligned}`,
  code: 'P = A @ P @ A.T + Q\nif z is not None:\n    K = P @ H.T / (H @ P @ H.T + R)\n    P = (np.eye(2) - K @ H) @ P',
  controls: kalmanControls,
  motion: timeMotion,
  compute(values) {
    const { samples, now } = kalmanExperiment(values);
    const stds = samples.map((sample) => ({
      ...sample, priorSigma: Math.sqrt(sample.priorVariance), posteriorSigma: Math.sqrt(sample.p00),
    }));
    return {
      yLabel: '각도 표준편차 (°)',
      sampleTime: now.time,
      series: [
        trace(stds, '예측 σθ⁻', 'priorSigma', rust, true),
        trace(stds, '표본 처리 후 σθ⁺', 'posteriorSigma', green),
      ],
      metrics: [
        ['예측 각도 표준편차', sigmaText(now.priorVariance)],
        ['표본 처리 후 각도 표준편차', sigmaText(now.p00)],
        ['각도 보정 가중치 Kθ', now.gain === null ? '보정 생략' : now.gain.toFixed(3)],
      ],
      note: 'q가 크면 예측을 덜 믿고, R이 크면 측정을 덜 믿습니다.',
    };
  },
  Visual: TimePlot,
};

const capturedSample = captureKalmanSample();
const updateLesson = {
  id: 'encoder-kalman-update',
  title: '칼만 보정 한 번을 분포로 읽기',
  purpose: '측정 하나가 들어온 순간, 각도와 확신이 어떻게 바뀌는지 봅니다.',
  lead: 'R을 줄여 보세요. 보정한 각도는 어느 쪽으로 다가가나요?',
  figure: '표본 하나로 각도 추정이 바뀌는 과정',
  reading: '같은 표본에서 R만 바꿉니다. 초록 분포가 둘을 합친 결과입니다.',
    field: 'robot_localization 같은 융합 패키지도 이 식을 상태 여러 개에 적용합니다.',
  math: String.raw`\begin{aligned}
    K_\theta &= \frac{{\color{${kalmanInk.prior}}P_{\theta\theta}^-}}
       {{\color{${kalmanInk.prior}}P_{\theta\theta}^-}+{\color{${kalmanInk.measure}}R}} \\
    {\color{${kalmanInk.posterior}}\hat\theta^+}
      &= {\color{${kalmanInk.prior}}\hat\theta^-}
      + K_\theta\,{\color{${kalmanInk.measure}}(z-\hat\theta^-)} \\
    {\color{${kalmanInk.posterior}}P_{\theta\theta}^+}
      &= (1-K_\theta){\color{${kalmanInk.prior}}P_{\theta\theta}^-}
  \end{aligned}`,
  code: 'gain = prior_var / (prior_var + R)\nresidual = measured - prior_mean\nmean = prior_mean + gain * residual\nvariance = (1 - gain) * prior_var',
  controls: [
    {
      ...number('phase', '보정 과정 펼치기', 1, 0, 2, 0.02),
      stopsLabel: '보정 단계 선택',
      stops: [
        { value: 0, label: '예측' },
        { value: 1, label: '측정' },
        { value: 2, label: '보정' },
      ],
    },
    number('r', '이 표본의 측정 분산 R', 1, 0.36, 4, 0.04, '°²'),
  ],
  motion: { key: 'phase', from: 0, to: 2, seconds: 4.4 },
  compute({ phase, r }) {
    const sample = capturedSample;
    const update = angleUpdate(sample.priorAngle, sample.priorVariance, sample.measured, r);
    const note = phase < .24
      ? '파란 분포는 측정 전의 예측입니다. 넓을수록 확신이 적습니다.'
      : phase <= 1.20
        ? '주황 화살표가 예측과 측정의 차이입니다.'
        : '차이의 일부만 따라갑니다. 합친 분포는 둘보다 좁습니다.';
    return {
      sample, update, note,
      metrics: [
        ['예측각 · 표준편차', `${degrees(sample.priorAngle)} · ${sigmaText(sample.priorVariance)}`],
        ['측정각 · 표준편차', phase > .24 ? `${degrees(sample.measured)} · ${sigmaText(r)}` : '측정 단계에서 표시'],
        ['보정각 · 표준편차', phase > 1.20 ? `${degrees(update.angle)} · ${sigmaText(update.variance)}` : '보정 단계에서 표시'],
      ],
    };
  },
  Visual: KalmanUpdateVisual,
};

export default [calibration, backlash, velocity, prediction, covariance, updateLesson];
