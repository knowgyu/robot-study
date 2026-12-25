import React, {useId, useMemo} from 'react';

const palette = ['#5fdcb0', '#ff9f6b', '#7fb8ff', '#c9a5ff'];

function extent(series, axis, provided) {
  if (provided) return provided;
  let low = Infinity;
  let high = -Infinity;
  for (const line of series) {
    for (const point of line.points) {
      if (!point || !Number.isFinite(point[axis])) continue;
      low = Math.min(low, point[axis]);
      high = Math.max(high, point[axis]);
    }
  }
  if (!Number.isFinite(low)) return [0, 1];
  const padding = high === low ? (Math.abs(low) * .1 || 1) : (axis === 1 ? (high - low) * .07 : 0);
  return [low - padding, high + padding];
}

function ticks(lo, hi, count) {
  const rough = (hi - lo) / count;
  if (!(rough > 0)) return [lo];
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find(factor => factor * magnitude >= rough) ?? 10) * magnitude;
  const result = [];
  for (let i = Math.ceil(lo / step - 1e-9); i <= Math.floor(hi / step + 1e-9); i++) {
    result.push(Number((i * step).toPrecision(7)));
  }
  return result;
}

export function LineChart({series, xLabel, yLabel, cursor, xDomain, yDomain, narrow}) {
  const clip = useId().replaceAll(':', '');
  const [xmin, xmax] = extent(series, 0, xDomain);
  const [ymin, ymax] = extent(series, 1, yDomain);
  // `narrow` suits a chart beside a 3D view: the same type size on a squarer plot.
  const width = narrow ? 460 : 750, height = narrow ? 380 : 304;
  const left = 62, right = width - 18, top = 36, bottom = height - 49;
  const px = x => left + (right - left) * (x - xmin) / (xmax - xmin || 1);
  const py = y => bottom - (bottom - top) * (y - ymin) / (ymax - ymin || 1);
  const lines = useMemo(() => series.map(entry => {
    let path = '';
    let start = true;
    let singlePoint = null;
    const dots = [];
    for (const point of entry.points) {
      if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
        if (singlePoint) dots.push(singlePoint);
        start = true; singlePoint = null; continue;
      }
      const xy = [px(point[0]).toFixed(2), py(point[1]).toFixed(2)];
      singlePoint = start ? xy : null;
      path += (start ? 'M' : 'L') + xy.join(' ');
      start = false;
    }
    if (singlePoint) dots.push(singlePoint);
    return {path, dots};
  }), [series, xmin, xmax, ymin, ymax]);

  return <figure className="signal-chart">
    <figcaption>{series.map((s, i) => <span key={s.name}><b aria-hidden="true" style={{borderColor:s.color || palette[i % palette.length], borderTopStyle:s.dash ? 'dashed' : 'solid'}}/>{s.name}</span>)}</figcaption>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={yLabel + ' / ' + xLabel + ' · ' + series.map(s => s.name).join(', ')}>
      <defs><clipPath id={clip}><rect x={left} y={top-1} width={right-left} height={bottom-top+2}/></clipPath></defs>
      <text className="signal-axis-label" x={left} y="20">{yLabel}</text>
      {ticks(ymin,ymax,5).map(v => <g key={v}><line x1={left} x2={right} y1={py(v)} y2={py(v)} className="signal-grid"/>
        <text x={left-10} y={py(v)+4} textAnchor="end">{v}</text></g>)}
      {ticks(xmin,xmax,narrow ? 5 : 8).map(v => <g key={v}><line x1={px(v)} x2={px(v)} y1={top} y2={bottom} className="signal-grid"/>
        <text x={px(v)} y={bottom+20} textAnchor="middle">{v}</text></g>)}
      <text className="signal-axis-label" x={(left+right)/2} y={height-5} textAnchor="middle">{xLabel}</text>
      <g clipPath={'url(#'+clip+')'}>{series.map((s,i) => <g key={s.name} stroke={s.color || palette[i % palette.length]}>
        <path d={lines[i].path} fill="none" strokeWidth="2.6" strokeDasharray={s.dash ? '7 4' : undefined} strokeLinejoin="round"/>
        {lines[i].dots.map(([x,y],j) => <circle key={j} cx={x} cy={y} r="2" fill={s.color || palette[i % palette.length]}/>)}
      </g>)}</g>
      {Number.isFinite(cursor) && cursor >= xmin && cursor <= xmax && <g stroke="#f5f4f1" strokeWidth="1.6">
        <line x1={px(cursor)} x2={px(cursor)} y1={top} y2={bottom} strokeDasharray="3 4"/>
        <path d={'M '+(px(cursor)-4)+' '+(top-4)+'h8l-4 6z'} fill="#f5f4f1"/>
      </g>}
    </svg>
  </figure>;
}
