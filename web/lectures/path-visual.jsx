import React from 'react';
import {clearance, linkRadius, obstacle} from './path-model.js';

export const palette = {
  blue: '#7fb8ff', rust: '#ff9f6b', green: '#5fdcb0',
  muted: '#b6b5b2', grid: '#403f3c', white: '#f5f4f1', hot: '#ff9b9b',
};

export const samples = (count, transform) =>
  Array.from({length: count + 1}, (_, index) => transform(index / count));

const plane = {x: 166, y: 186, scale: 260};
const screenX = x => plane.x + x * plane.scale;
const screenY = y => plane.y - y * plane.scale;
const pointString = ([x, y]) => `${screenX(x)},${screenY(y)}`;

export function PlaneMark({point: [x, z], radius = 5, ...props}) {
  return <circle cx={screenX(x)} cy={screenY(z)} r={radius} {...props}/>;
}

export function PlaneTrace({points, color, width = 2.5, dash, opacity}) {
  return <polyline points={points.map(pointString).join(' ')} fill="none"
    stroke={color} strokeWidth={width} strokeDasharray={dash} strokeOpacity={opacity}
    strokeLinecap="round" strokeLinejoin="round"/>;
}

export function PlaneLegend({x = 447, y = 96, title, entries}) {
  return <g transform={`translate(${x} ${y})`}>
    {title && <text fill={palette.white} fontSize="16" fontWeight="700">{title}</text>}
    {entries.map(({label, color, dash, dot}, index) =>
      <g key={label} transform={`translate(0 ${(title ? 31 : 0) + index * 31})`}>
        {dot
          ? <circle cx="12" cy="-5" r="5" fill={color}/>
          : <path d="M0 -5H27" stroke={color} strokeWidth="3" strokeDasharray={dash}/>}
        <text x="37" fill={palette.muted} fontSize="15">{label}</text>
      </g>
    )}
  </g>;
}

export function Plane({label, children}) {
  const xTicks = [-0.4, -0.2, 0, 0.2, 0.4, 0.6];
  const zTicks = [-0.4, -0.2, 0, 0.2, 0.4];
  return <svg role="img" aria-label={label} viewBox="0 0 670 380" style={{width: '100%', height: '100%'}}>
    <g fontSize="14" fill={palette.muted}>
      {xTicks.map(x => <g key={x}>
        <line x1={screenX(x)} x2={screenX(x)} y1={screenY(0.58)} y2={screenY(-0.58)}
          stroke={x === 0 ? palette.muted : palette.grid}/>
        <text x={screenX(x)} y="358" textAnchor="middle">{x}</text>
      </g>)}
      {zTicks.map(z => <g key={z}>
        <line x1={screenX(-0.47)} x2={screenX(0.73)} y1={screenY(z)} y2={screenY(z)}
          stroke={z === 0 ? palette.muted : palette.grid}/>
        <text x="35" y={screenY(z) + 5} textAnchor="end">{z}</text>
      </g>)}
      <text x="36" y="26">z (m)</text>
      <text x="358" y="358">x (m)</text>
    </g>
    {children}
  </svg>;
}

export function CollisionArm({angles, result = clearance(angles)}) {
  const hit = result.margin <= 0;
  const active = hit ? palette.hot : palette.green;
  return <>
    <PlaneMark point={obstacle.center} radius={obstacle.radius * plane.scale}
      fill="#804e46" stroke={palette.rust} strokeWidth="1.6"/>
    {result.links.map(({link, margin}) => {
      const segment = result.points.slice(link - 1, link + 1);
      const color = margin <= 0 ? palette.hot : palette.blue;
      return <g key={link}>
        <PlaneTrace points={segment} color={color} width={2 * linkRadius * plane.scale} opacity={0.38}/>
        <PlaneTrace points={segment} color={color} width={2} dash="5 3"/>
      </g>;
    })}
    {result.points.map((point, index) =>
      <PlaneMark key={index} point={point} radius={4.5} fill={palette.white}/>)}
    <PlaneTrace points={[obstacle.center, result.closest]} color={active} width={2.5}/>
    <PlaneMark point={obstacle.center} radius={3} fill={palette.rust}/>
    <PlaneMark point={result.closest} radius={4.5} fill={active}/>
  </>;
}
