import React from 'react';

export const color = {blue: '#7fb8ff', green: '#5fdcb0', orange: '#ff9f6b', lilac: '#c9a5ff', ink: '#f5f4f1', soft: '#d5d4d1',
  muted: '#b6b5b2', grid: '#393835', axis: '#555451', plate: '#222220', ground: '#141413'};
export const minus = text => String(text).replace('-', '−');
export const signed = (n, digits = 1) => {
  const size = Math.abs(n).toFixed(digits);
  return (Number(size) === 0 ? '' : n > 0 ? '+' : '−') + size;
};
export const line = points => points.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join('');

export function Sheet({label, children, height = 440}) {
  return <svg viewBox={'0 0 900 ' + height} width="100%" height="100%" role="img" aria-label={label}
    style={{fontFamily: 'var(--body-font)', fontVariantNumeric: 'tabular-nums'}}>{children}</svg>;
}
export function T({x, y, children, fill = color.muted, size = 14, anchor, weight}) {
  return <text x={x} y={y} fill={fill} fontSize={size} textAnchor={anchor} fontWeight={weight}>{children}</text>;
}
export function Arrow({from, to, stroke = color.muted, width = 2, dash}) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const n = Math.hypot(dx, dy);
  if (n < 1) return null;
  const [u, v] = [dx / n, dy / n], head = Math.min(10, n * .6);
  return <g>
    <path d={line([from, [to[0] - u * head * .8, to[1] - v * head * .8]])} stroke={stroke} strokeWidth={width} strokeDasharray={dash} fill="none"/>
    <path d={line([to, [to[0] - head * u + head * .45 * v, to[1] - head * v - head * .45 * u],
      [to[0] - head * u - head * .45 * v, to[1] - head * v + head * .45 * u]]) + 'Z'} fill={stroke}/>
  </g>;
}
export function Axes({box: [left, top, right, bottom], x, y, xTicks, yTicks, xLabel, yLabel, xFormat = String, yFormat = String}) {
  return <g>
    {yTicks.map(v => <g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={v === 0 ? color.axis : color.grid}/>
      <T x={left - 9} y={y(v) + 5} anchor="end" size={13}>{minus(yFormat(v))}</T></g>)}
    {xTicks.map(v => <T key={v} x={x(v)} y={bottom + 20} anchor="middle" size={13}>{minus(xFormat(v))}</T>)}
    <T x={left} y={top - 12} fill={color.soft}>{yLabel}</T>
    <T x={right} y={bottom + 40} anchor="end" fill={color.soft}>{xLabel}</T>
  </g>;
}
