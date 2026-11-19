import React, {useState} from 'react';

const preferredColumn = {sensors: 2, pose: 3, 'pick-place': 2, payload: 2, camera: 2};

function numericReading(value) {
  return Number(value.replace('−', '-'));
}

function scaleFor(values) {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const roughStep = (high - low || 1) / 3;
  const power = 10 ** Math.floor(Math.log10(roughStep));
  const step = [1, 2, 5, 10].find(factor => factor * power >= roughStep) * power;
  const start = Math.floor(low / step);
  const end = Math.max(start + 1, Math.ceil(high / step));
  const ticks = Array.from({length: end - start + 1}, (_, i) => Number(((start + i) * step).toPrecision(6)));
  return {ticks, left: ticks[0], right: ticks.at(-1)};
}

export default function MeasurementChart({lab, observed}) {
  const {record} = lab;
  const channels = record.columns.map((label, i) => ({label, i})).filter(({i}) =>
    i > 0 && record.rows.every(row => Number.isFinite(numericReading(row[i]))));
  const [column, setColumn] = useState(preferredColumn[lab.key] ?? channels[0].i);
  const readings = record.rows.map(row => numericReading(row[column]));
  const {ticks, left, right} = scaleFor(readings);
  const x = n => 145 + (n - left) / (right - left) * 355;
  const y = i => 19 + 20 * i;
  const bottom = y(record.rows.length - 1) + 9;
  const label = record.columns[column];
  const description = observed.map(i => record.rows[i][0] + '에서 ' + record.rows[i][column]).join(', ');
  return <figure className="lab-meter">
    <figcaption>
      <span id="lab-channel-label">비교할 측정값</span>
      {channels.length === 1 ? <strong>{label}</strong> :
        <select aria-labelledby="lab-channel-label" value={column} onChange={e => setColumn(Number(e.target.value))}>
          {channels.map(c => <option key={c.i} value={c.i}>{c.label}</option>)}
        </select>}
      <span role="status">{observed.length ? observed.length + ' / ' + record.rows.length + '개 조건 측정' : '표에서 측정할 조건을 고르세요.'}</span>
    </figcaption>
    <svg viewBox={'0 0 526 ' + (bottom + 22)} role="img" aria-label={label + ' 조건별 비교. ' + (description || '측정 전')}>
      {ticks.map(tick => <g key={tick}>
        <line x1={x(tick)} x2={x(tick)} y1="5" y2={bottom} stroke={tick === 0 ? '#9caebf' : '#344457'}
          strokeDasharray={tick === 0 ? undefined : '2 4'} />
        <text x={x(tick)} y={bottom + 16} textAnchor="middle" fill="#b3c4d8">{tick}</text>
      </g>)}
      {record.rows.map((row, i) => <g key={row[0]}>
        <text x="125" y={y(i)+4} textAnchor="end" fill={observed.includes(i) ? '#e1ebf5' : '#9caabe'}>{row[0]}</text>
        <line x1={x(left)} x2={x(right)} y1={y(i)} y2={y(i)} stroke="#293746"/>
        {observed.includes(i) && <g className="lab-meter-reading">
          <line x1={x(0)} x2={x(readings[i])} y1={y(i)} y2={y(i)} stroke="#83bcb1" strokeWidth="2.5"/>
          <circle cx={x(readings[i])} cy={y(i)} r="4.5" fill="#a8f0d7" stroke="#1a2b29" strokeWidth="1"/>
        </g>}
      </g>)}
    </svg>
  </figure>;
}
