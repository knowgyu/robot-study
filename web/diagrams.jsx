import React, {useLayoutEffect, useRef} from 'react';
import {forward, lower, radians, shoulderHeight, targetRange, upper} from './kinematics.js';

const ink = '#ebeae7', muted = '#b6b5b2', grid = '#393835', axisColor = '#7d7c79';
const jointFill = '#2d2c29', armA = '#86b6ff', armB = '#f4aa82', tip = '#7ae4bd';

function line(ctx, from, to, color, width = 1, dash = []) {
  ctx.beginPath();
  ctx.setLineDash(dash);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.moveTo(...from);
  ctx.lineTo(...to);
  ctx.stroke();
  ctx.setLineDash([]);
}

function circle(ctx, [x, y], radius, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function text(ctx, label, [x,y], color = muted, align = 'left') {
  ctx.fillStyle = color;
  const size = Math.max(13, Math.min(22, ctx.canvas.clientHeight / 32));
  ctx.font = `600 ${size}px Pretendard, "Noto Sans KR", "Malgun Gothic", system-ui`;
  ctx.textAlign = align;
  ctx.fillText(label, x, y);
}

function angle(ctx, point, start, delta, label, color) {
  if (Math.abs(delta) < 0.1) return;
  const from = -start * radians;
  const to = -(start + delta) * radians;
  const mid = (from + to) / 2;
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.arc(...point, 31, from, to, delta > 0);
  ctx.stroke();
  text(ctx, label, [point[0] + 49 * Math.cos(mid), point[1] + 49 * Math.sin(mid)], color, 'center');
}

function useCanvas(draw) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    function render() {
      const {width, height} = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const density = Math.min(devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * density), pixelHeight = Math.round(height * density);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(density, 0, 0, density, 0, 0);
      ctx.clearRect(0, 0, width, height);
      draw(ctx, width, height);
    }
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [draw]);
  return ref;
}

function projection(w, h, view, yaw) {
  const scale = Math.min((w - 48) / 1.5, (h - 28) / 1.32);
  const center = [w / 2, h * 0.52];
  const c = Math.cos(yaw * radians), s = Math.sin(yaw * radians);
  const point = ([x, y, z]) => {
    if (view === 'top') return [center[0] + x * scale, center[1] - y * scale];
    return [center[0] + (x*c + y*s) * scale, center[1] - (z-shoulderHeight)*scale];
  };
  return {scale, center, point, c, s};
}

export function ArmDiagram({q, alternative, target, step, lesson, view, onTarget, sweepStart, showArm = true, velocity}) {
  const canvas = useCanvas((ctx, w, h) => {
    const {scale, center, point, c, s} = projection(w, h, view, q[0]);
    const weight = Math.max(1, Math.min(1.75, h / 490));
    const side = view === 'side';
    const top = view === 'top';
    const waist = (r,z) => point([r*c, r*s, z]);
    if (side) {
      for (let i=-7; i<=7; i++) {
        const x = i/10;
        line(ctx, waist(x, shoulderHeight-.6), waist(x, shoulderHeight+.6), grid);
        if (Math.abs(i)<=6) line(ctx, waist(-.72, shoulderHeight+x), waist(.72, shoulderHeight+x), grid);
      }
      line(ctx, waist(-.73, shoulderHeight), waist(.73, shoulderHeight), axisColor);
      line(ctx, waist(0, -.14), waist(0, 1.07), axisColor);
      const floorY = waist(0, 0)[1];
      line(ctx, [20,floorY], [w-20,floorY], axisColor, 1, [5,5]);
      text(ctx, '바닥', [25, floorY-7]);
      text(ctx, 'r', [Math.min(w-14, waist(.73, shoulderHeight)[0]+7), center[1]-8]);
      text(ctx, 'z', [center[0]+8, Math.max(15, waist(0,1.07)[1]-5)]);
    } else {
      const floor = top ? shoulderHeight : 0;
      for (let i=-6; i<=6; i++) {
        const d = i/10;
        line(ctx, point([d,-.6,floor]), point([d,.6,floor]), grid);
        line(ctx, point([-.6,d,floor]), point([.6,d,floor]), grid);
      }
      const origin = point([0,0,floor]);
      for (const [name, axis] of [['x',[.64,0,floor]], ['y',[0,.64,floor]], ['z',[0,0,floor+.62]]]) {
        if (top && name === 'z') continue;
        const p = point(axis);
        line(ctx, origin, p, axisColor);
        text(ctx, name, [p[0]+6, p[1]-5]);
      }
    }

    if (!top) line(ctx, point([0,0,0]), point([0,0,shoulderHeight]), '#7a90ad', 17*weight);
    if (lesson === 'ik' && step === 2 && side) {
      const maxReach = upper+lower;
      const minReach = Math.abs(upper-lower);
      circle(ctx, center, maxReach*scale, '#304d7040', '#87a8d5', 1.5);
      circle(ctx, center, minReach*scale, '#141413', '#87a8d5', 1.5);
    }
    if (alternative) {
      const [origin, joint, end] = forward(alternative).points.map(point);
      line(ctx, origin, joint, muted, 3, [5,6]);
      line(ctx, joint, end, muted, 3, [5,6]);
      circle(ctx, joint, 5, jointFill, muted, 2);
    }
    const pose = forward(q).points;
    const [base, joint, end] = pose.map(point);
    if (lesson === 'fk' && step === 2 && side) {
      const drop = [end[0],base[1]];
      line(ctx, end, drop, tip, 2, [5,5]);
      line(ctx, base, drop, tip, 2, [5,5]);
    }
    if (showArm) {
      line(ctx, base, joint, armA, 16*weight);
      line(ctx, joint, end, armB, 13*weight);
    }
    if (top && sweepStart && sweepStart[0] !== q[0]) {
      const start = point(forward(sweepStart).points[2]);
      const radius = Math.hypot(start[0] - base[0], start[1] - base[1]);
      const startAngle = Math.atan2(start[1] - base[1], start[0] - base[0]);
      const turn = (q[0] - sweepStart[0]) * radians;
      ctx.beginPath();
      ctx.strokeStyle = tip;
      ctx.lineWidth = 2.5;
      ctx.arc(...base, radius, startAngle, startAngle - turn, turn > 0);
      ctx.stroke();
      circle(ctx, start, 5 * weight, jointFill, ink, 1.5);
    }
    if (lesson === 'fk' && side) {
      if (step !== 1) angle(ctx, base, 0, q[1], 'q₂', armA);
      if (step !== 0) {
        const a = q[1] * radians;
        line(ctx, joint, [joint[0]+55*Math.cos(a), joint[1]-55*Math.sin(a)], armB, 1.7, [5,4]);
        angle(ctx, joint, q[1], q[2], 'q₃', armB);
      }
    }
    if (showArm) {
      circle(ctx, base, 9*weight, jointFill, ink, 2);
      circle(ctx, joint, 8*weight, jointFill, ink, 2);
      circle(ctx, end, 7*weight, tip, jointFill, 2);
      if (!target) text(ctx, '팔 끝', [Math.min(end[0]+14*weight,w-55), Math.max(25,end[1]-12)], tip);
    }
    if (velocity) {
      const arrow = point(pose[2].map((coordinate, i) => coordinate + velocity[i] * .44));
      const [dx, dy] = arrow.map((coordinate, i) => coordinate - end[i]);
      const length = Math.hypot(dx, dy);
      if (length > 1) {
        const head = Math.min(9, length * .42);
        const ux = dx / length, uy = dy / length;
        line(ctx, end, arrow, armB, 2);
        line(ctx, arrow, [arrow[0] - head*(ux + .45*uy), arrow[1] - head*(uy - .45*ux)], armB, 2);
        line(ctx, arrow, [arrow[0] - head*(ux - .45*uy), arrow[1] - head*(uy + .45*ux)], armB, 2);
      }
    }
    if (target) {
      const p = target.x === undefined ? waist(target.r, target.z) : point([target.x, target.y, target.z]);
      const color = target.x === undefined ? tip : armB;
      circle(ctx, p, 12*weight, null, color, 2);
      text(ctx, '목표', [Math.min(p[0]+16*weight,w-52),Math.max(25,p[1]-12)], color);
    }
  });

  function pick(event) {
    if (!onTarget || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const {center, scale} = projection(rect.width, rect.height, view, q[0]);
    const clamp = (val, [min,max]) => Math.min(max,Math.max(min,Math.round(val*100)/100));
    onTarget({
      r: clamp((event.clientX-rect.left-center[0])/scale, targetRange.r),
      z: clamp(shoulderHeight+(center[1]-event.clientY+rect.top)/scale,targetRange.z),
    });
  }

  const label = velocity ? '팔 끝의 속도와 로봇팔 자세'
    : lesson === 'fk' ? '관절각과 팔 끝 위치를 표시한 로봇팔'
    : showArm ? '목표점과 로봇팔 자세' : '팔이 닿을 수 없는 목표점';
  return <canvas className={onTarget ? 'arm-canvas pickable' : 'arm-canvas'} ref={canvas} onClick={pick}
    role="img" aria-label={label} />;
}

export function CoordinatePlot({q}) {
  const canvas = useCanvas((ctx,w,h) => {
    const left=37, right=w-18, top=12, bottom=h-25;
    const x = a => left+(a+180)/360*(right-left);
    const y = value => bottom-(value+.65)/1.72*(bottom-top);
    for (const n of [-0.5,0,0.5,1]) {
      line(ctx,[left,y(n)],[right,y(n)],grid);
      text(ctx,String(n),[left-6,y(n)+4],muted,'right');
    }
    for (const deg of [-180,-90,0,90,180]) text(ctx,deg+'°',[x(deg),h-6],muted,'center');
    line(ctx,[x(q[0]),top],[x(q[0]),bottom],'#8a8986',1,[4,4]);
    [armA,armB,tip].forEach((color,index)=>{
      ctx.beginPath();
      ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash(index===2?[6,4]:[]);
      for(let a=-180; a<=180; a+=3) {
        const value=forward([a,q[1],q[2]]).points[2][index];
        if(a===-180)ctx.moveTo(x(a),y(value));else ctx.lineTo(x(a),y(value));
      }
      ctx.stroke();ctx.setLineDash([]);
      circle(ctx,[x(q[0]),y(forward(q).points[2][index])],4,color,'#fff');
    });
  });
  return <canvas ref={canvas} className="coordinate-plot" role="img" aria-label="베이스를 돌릴 때 바뀌는 x, y와 일정한 높이 z" />;
}
