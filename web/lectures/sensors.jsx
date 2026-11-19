import React from 'react';
import { LineChart } from '../lecture-ui.jsx';
import { kalmanInk, KalmanUpdateVisual } from './kalman-visual.jsx';
import {
  angleUpdate, backlashTrace, captureKalmanSample, decodeCount, DROPOUT_START, DURATION,
  encodeAngle, ENCODER, filterVelocity, KALMAN_ENCODER, kalmanTrace, rmse, sampleEncoder,
} from './sensors-model.js';

const blue = '#9ac5ff';
const rust = '#ffc19f';
const green = '#8be9cb';
const gray = '#a8b7cb';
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

const calibration = {
  id: 'encoder-calibration',
  title: '엔코더 카운트를 관절각으로 바꾸기',
  lead: '모터축에 붙은 모의 엔코더는 한 바퀴에 1024카운트를 읽습니다. 지그의 0°에서 영점을 맞춘 뒤 양쪽 자세를 움직여 부호와 감속비를 확인하세요.',
  figure: '지그 기준각과 엔코더 환산각',
  reading: "C는 모터 한 바퀴의 카운트 수, G는 감속비입니다. 영점 n₀를 빼고 축 방향 s를 맞추면 출력축 각도를 얻습니다.",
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
      note: '지그 0°의 원시 카운트로 영점을 정합니다. 양쪽에서 잰 기울기의 부호는 축 방향, 크기는 감속비를 검증하는 데 씁니다.',
    };
  },
  Visual: CalibrationPlot,
};

const backlash = {
  id: 'encoder-backlash',
  title: '방향을 바꿀 때 출력축이 멈추는 이유',
  lead: '모터축의 회전각을 감속비로 나눠 출력축 기준으로 표시했습니다. 2초에서 방향을 바꿀 때 유격을 늘려 보세요. 모터와 출력축은 언제 다시 함께 움직일까요?',
  figure: '회전 방향 전환 전후의 모터축과 출력축',
  reading: "u는 모터각을 출력축으로 환산한 값입니다. 직전 출력각 θ가 유격 범위 안에 있으면 출력축은 그 자리에 머뭅니다.",
  math: String.raw`\theta_k=\operatorname{clip}\!\left(\theta_{k-1},u_k-\tfrac{b}{2},u_k+\tfrac{b}{2}\right)`,
  code: 'u = motor_deg / gear\nlo, hi = u - width / 2, u + width / 2\noutput = np.clip(previous_output, lo, hi)',
  controls: [timeControl(2.44), number('width', '맞물림 양쪽 사이 유격 b', 5, 0, 14, 0.5, '°')],
  motion: timeMotion,
  compute({ time, width }) {
    const samples = backlashTrace(width);
    const now = nearest(samples, time);
    return {
      yLabel: '출력축 기준 각도 (°)',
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
      note: '반대쪽 기어 이가 닿기까지 모터 환산각은 유격 b만큼 변합니다. 같은 모터 환산각에서도 앞서 움직인 방향에 따라 출력각이 달라집니다.',
    };
  },
  Visual: TimePlot,
};

const velocity = {
  id: 'encoder-velocity',
  title: '엔코더 차분과 속도 필터',
  lead: '사인파를 따라 움직이는 관절에서 모의 엔코더의 표본 두 개로 속도를 구합니다. 분해능이나 측정 잡음을 바꾼 뒤 필터 차단주파수를 내려 봉우리의 높이와 시각을 비교하세요.',
  figure: '실제 각속도, 후진 차분과 저역통과 결과',
  reading: "zₖ는 지금 읽은 각도입니다. 각도 변화량을 표본 간격 Δt로 나눈 dₖ를 직전 추정값과 섞고, 차단주파수 fc로 그 비율을 정합니다.",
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
      note: '차분은 각도 오차도 표본 간격으로 나눕니다. 차단주파수를 낮추면 빠른 변동이 줄고 실제 속도 0.5 Hz 성분의 위상이 늦어집니다.',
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
  lead: '25 Hz로 읽는 모의 엔코더가 2초부터 잠시 끊깁니다. 마지막으로 추정한 속도로 각도를 예측할 때, 누락 구간을 늘리면 사인파의 어느 부분에서 오차가 커질까요?',
  figure: '각도 표본 누락과 등속 모델의 예측',
  reading: "상태 x에 각도와 속도를 함께 넣습니다. 위첨자 −는 측정 전 예측값, +는 측정을 반영한 값입니다.",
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
        ? '이번 표본에서는 예측 단계만 수행합니다. 실제각은 사인파로 계속 움직이지만 필터는 누락 직전의 추정 속도를 유지합니다.'
        : '엔코더 표본이 들어오면 측정각과 예측각의 차이로 각도와 속도를 함께 보정합니다. 실제각은 모의 실험에서 오차를 계산하는 기준입니다.',
    };
  },
  Visual: TimePlot,
};

const covariance = {
  id: 'encoder-kalman-covariance',
  title: '칼만 필터의 공분산과 측정 가중치',
  lead: '2초의 누락 구간과 측정 재개 시점을 넘겨 보세요. 가속도 잡음 세기 q와 입력한 측정 분산 R을 바꿔 각도 불확실성과 측정 가중치가 어떻게 달라지는지 비교하세요.',
  figure: '표본마다 예측과 보정 후의 각도 표준편차',
  reading: "P의 첫 대각 성분은 각도 추정 오차의 분산입니다. 같은 예측에서 측정 분산 R을 키우면 새 표본에 주는 가중치가 줄어듭니다.",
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
      note: 'q를 키우면 다음 상태의 예측 분산이 커집니다. 같은 예측 분산에서 R을 키우면 측정 가중치가 작아집니다. 모의 엔코더의 각도 잡음은 표준편차 0.6°를 고정했습니다.',
    };
  },
  Visual: TimePlot,
};

const capturedSample = captureKalmanSample();
const updateLesson = {
  id: 'encoder-kalman-update',
  title: '칼만 보정 한 번을 분포로 읽기',
  lead: '측정이 계속 들어온 모의 실험에서 2.00초 표본을 꺼냈습니다. 측정 분산 R을 바꿔 보정된 각도가 어느 쪽에 가까워지고 분포 폭이 얼마나 줄어드는지 살펴보세요.',
  figure: '표본 하나로 각도 추정이 바뀌는 과정',
  reading: '예측과 측정각을 고정하고 이 표본의 R만 바꿉니다. 조작 단계는 같은 표본에서 계산을 펼쳐 보이는 순서입니다. 곡선은 전체 상태에서 각도 성분만 보여 줍니다.',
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
      ? '파란 곡선의 중심은 예측각입니다. 폭은 다음 측정값을 받기 직전 각도 추정의 불확실성을 나타냅니다.'
      : phase <= 1.20
        ? '측정 우도는 가정한 각도에서 이 측정값이 나올 가능성을 나타냅니다. 주황색 화살표가 예측각에서 측정각까지의 잔차입니다.'
        : '초록색 화살표는 잔차에 가중치 Kθ를 곱한 보정량입니다. 예측 분포에 측정 우도를 곱하고 면적을 1로 맞추면 보정 후 분포가 됩니다.';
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
