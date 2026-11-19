import React from 'react';
import { gaussianDensity } from './sensors-model.js';

export const kalmanInk = { prior: '#9ac5ff', measure: '#ffc19f', posterior: '#8be9cb' };
const axisInk = '#a8b7cb';
const x = (angle) => 174 + (angle + 8) * 38;
const y = (density) => 194 - density * 180;
const fadeIn = (phase, start) => Math.min(1, Math.max(0, (phase - start) / 0.34));

function Density({ mean, variance, color, dash, opacity = 1, filled = false }) {
  const curve = Array.from({ length: 181 }, (_, index) => {
    const angle = -8 + index * 14 / 180;
    return `${x(angle).toFixed(2)} ${y(gaussianDensity(angle, mean, variance)).toFixed(2)}`;
  }).join(' L');
  return (
    <g opacity={opacity}>
      {filled && <path d={`M${curve} L${x(6)} 194 H${x(-8)} Z`} fill={color} fillOpacity=".17" />}
      <path d={`M${curve}`} fill="none" stroke={color} strokeWidth="2.6" strokeDasharray={dash} />
      <line x1={x(mean)} y1={y(gaussianDensity(mean, mean, variance))}
        x2={x(mean)} y2="194" stroke={color} strokeOpacity=".65" strokeDasharray="3 4" />
    </g>
  );
}

function Marker({ angle, type, color, opacity = 1 }) {
  return (
    <g transform={`translate(${x(angle)} 194)`} fill="#141d2b" stroke={color}
      strokeWidth="2" opacity={opacity}>
      {type === 'prior' && <circle r="4.5" />}
      {type === 'measure' && <rect x="-4" y="-4" width="8" height="8" />}
      {type === 'posterior' && <path d="M0 -5L5 0L0 5L-5 0Z" fill={color} />}
    </g>
  );
}

function Shift({ row, from, to, color, opacity, label }) {
  const head = Math.sign(to - from) * Math.min(6, Math.abs(x(to) - x(from)) * .5);
  return (
    <g opacity={opacity}>
      <text x="18" y={row + 5} fill={color}>{label}</text>
      <path d={`M${x(from)} ${row - 5}v10 M${x(from)} ${row}H${x(to)}
        m${-head} -4l${head} 4l${-head} 4`} fill="none" stroke={color} strokeWidth="1.8" />
    </g>
  );
}

export function KalmanUpdateVisual({ data, values }) {
  const { sample, update } = data;
  const { prior, measure, posterior } = kalmanInk;
  const likelihood = fadeIn(values.phase, .24);
  const result = fadeIn(values.phase, 1.20);
  const label = (value) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}°`;
  return (
    <svg viewBox="0 0 740 300" role="img" fontSize="15"
      aria-label="한 각도 표본의 사전분포와 측정 우도, 사후분포. 잔차와 보정량을 같은 각도 축에서 비교합니다.">
      <text x="18" y="32" fill={axisInk}>밀도 (1/°)</text>
      <text x="18" y="65" fill={prior}>○ 예측 분포</text>
      <text x="18" y="91" fill={measure} opacity={likelihood}>□ 측정 우도*</text>
      <text x="18" y="117" fill={posterior} opacity={result}>◆ 보정 후 분포</text>
      <text x="18" y="154" fill={axisInk} fontSize="12" opacity={likelihood}>* 면적 1로 표시</text>
      {[0, .2, .4, .6, .8].map((tick) => (
        <g key={tick}>
          <line x1={x(-8)} x2={x(6)} y1={y(tick)} y2={y(tick)}
            stroke={axisInk} strokeOpacity={tick ? .15 : .65} />
          <text x="164" y={y(tick) + 5} textAnchor="end" fill={axisInk} fontSize="12">{tick}</text>
        </g>
      ))}
      <Density mean={sample.priorAngle} variance={sample.priorVariance} color={prior} />
      <Density mean={sample.measured} variance={values.r} color={measure} dash="7 5" opacity={likelihood} />
      <Density mean={update.angle} variance={update.variance} color={posterior} opacity={result} filled />
      <Marker angle={sample.priorAngle} type="prior" color={prior} />
      <Marker angle={sample.measured} type="measure" color={measure} opacity={likelihood} />
      <Marker angle={update.angle} type="posterior" color={posterior} opacity={result} />
      {[-8, -6, -4, -2, 0, 2, 4, 6].map((tick) => (
        <text key={tick} x={x(tick)} y="215" textAnchor="middle" fill={axisInk} fontSize="13">{tick}</text>
      ))}
      <text x={x(6)} y="241" textAnchor="end" fill={axisInk}>관절각 (°)</text>
      <Shift row={252} from={sample.priorAngle} to={sample.measured} color={measure}
        opacity={likelihood} label={`측정 잔차  ${label(update.innovation)}`} />
      <Shift row={276} from={sample.priorAngle} to={update.angle} color={posterior}
        opacity={result} label={`각도 보정  ${label(update.correction)}`} />
      <text x={x(6)} y="281" textAnchor="end" fill={posterior} opacity={result}>
        Kθ = {update.gain.toFixed(3)}
      </text>
    </svg>
  );
}
