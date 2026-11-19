import React, {useEffect, useRef, useState} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {ArmDiagram, CoordinatePlot} from './diagrams.jsx';
import {AngleField, Choice, Equation} from './lesson-controls.jsx';
import {elbowRange, format, forward, lower, radians, shoulderHeight, shoulderRange, upper} from './kinematics.js';
import {RobotScene} from './robot-scene.jsx';
import './base-turn.css';

const views = [['3d', '3D'], ['side', '옆면'], ['top', '위에서']];
const predictions = ['높아진다', '그대로다', '낮아진다'];
const endYaw = 90;
const durationMs = 2400;

export function TopTrace({start, tip, yaw, reference = '출발'}) {
  // Keep the same scale throughout each rotation, including poses that reach behind the base.
  const r = start[0];
  const scale = 48 / Math.max(0.05, Math.abs(r));
  const origin = 65;
  const startX = origin + r * scale;
  const x = origin + tip[0] * scale;
  const y = origin - tip[1] * scale;
  const radius = Math.abs(r) * scale;
  const arc = 'M ' + startX + ' ' + origin + ' A ' + radius + ' ' + radius +
    ' 0 0 ' + (yaw > 0 ? 0 : 1) + ' ' + x + ' ' + y;

  return <figure className="top-trace">
    <figcaption>위에서 본 팔 끝</figcaption>
    <svg viewBox="0 0 130 130" role="img" aria-label={'베이스 각도 ' + yaw + '도에서 본 팔 끝의 수평 위치'}>
      <path className="trace-axis" d="M 6 65 H 123 M 65 124 V 7 M 120 62 L 123 65 L 120 68 M 62 10 L 65 7 L 68 10" />
      <text x="118" y="57">x</text><text x="72" y="15">y</text>
      <circle className="trace-origin" cx={origin} cy={origin} r="2.8" />
      <path className="trace-radius" d={'M 65 65 L ' + x + ' ' + y} />
      {yaw !== 0 && radius > 0.01 && <path className="trace-path" d={arc} />}
      <circle className="trace-start" cx={startX} cy={origin} r="5" />
      <circle className="trace-tip" cx={x} cy={y} r="3.5" />
    </svg>
    <div className="trace-key"><span>{reference}</span><span>현재</span></div>
  </figure>;
}

function Coordinates({start, tip, yaw, finished}) {
  return <section className="turn-coordinates" aria-labelledby="coordinates-heading">
    <h2 id="coordinates-heading">팔 끝 좌표 <small>단위 m</small></h2>
    <table aria-labelledby="coordinates-heading">
      <thead><tr><th scope="col">좌표</th><th scope="col">출발 · 0°</th><th scope="col">현재 · {yaw}°</th></tr></thead>
      <tbody>
        {['x', 'y', 'z'].map((axis, i) => <tr key={axis} className={finished && axis === 'z' ? 'height-result' : ''}>
          <th scope="row"><i>{axis}</i>{axis === 'z' && ' 높이'}</th>
          <td>{format(start[i])}</td><td>{format(tip[i])}</td>
        </tr>)}
      </tbody>
    </table>
  </section>;
}

function Calculation({pose}) {
  const [, shoulder, elbow] = pose;
  const {r, z} = forward(pose);
  const rise1 = upper * Math.sin(shoulder * radians);
  const rise2 = lower * Math.sin((shoulder + elbow) * radians);
  const signed = value => (value < -0.0005 ? ' − ' : ' + ') + format(Math.abs(value));
  return <div className="turn-derivation">
      <h3>바닥에서 팔 끝까지</h3>
      <p>어깨 높이에 위팔과 아래팔의 높이 변화를 더합니다. 어깨각 {shoulder}°와 팔꿈치각 {elbow}°를 더하면 아래팔은 수평에서 {shoulder + elbow}°를 향합니다.</p>
      <Equation tex={String.raw`z = z_0 + L_1 \sin q_2 + L_2 \sin(q_2+q_3)`} />
      <p className="substitution">z = {format(shoulderHeight)}{signed(rise1)}{signed(rise2)} ≈ {format(z)} m</p>
      <p><i>z₀</i>는 어깨 높이, <i>L₁</i>과 <i>L₂</i>는 위팔과 아래팔 길이입니다. <i>q₂</i>는 어깨각, <i>q₃</i>는 팔꿈치각입니다.</p>
      <h3>위에서 본 팔 끝</h3>
      <p>팔을 옆에서 봤을 때 어깨에서 팔 끝까지의 앞뒤 좌표를 <i>r</i>이라 둡니다. 현재 <i>r</i>은 {format(r)} m입니다.</p>
      <Equation tex={String.raw`r = L_1 \cos q_2 + L_2 \cos(q_2 + q_3)`} />
      <Equation tex={String.raw`x = r \cos q_1,\qquad y = r \sin q_1`} />
      <p>베이스 각도 <i>q₁</i>은 x와 y를 구할 때 씁니다. 아래 코드는 지금 화면의 관절각을 라디안으로 바꿔 팔 끝 좌표를 계산합니다.</p>
      <pre><code>{[
        'from math import cos, radians, sin',
        '',
        'base, shoulder, elbow = map(radians, (' + pose.join(', ') + '))',
        'r = ' + upper + ' * cos(shoulder) + ' + lower + ' * cos(shoulder + elbow)',
        'z = ' + shoulderHeight + ' + ' + upper + ' * sin(shoulder) + ' + lower + ' * sin(shoulder + elbow)',
        'x, y = r * cos(base), r * sin(base)',
        'print(round(x, 3), round(y, 3), round(z, 3))',
      ].join('\n')}</code></pre>
  </div>;
}

function LessonNote({title, children}) {
  const [open, setOpen] = useState(false);
  return <details className="turn-details" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{title}</summary>
    {open && children}
  </details>;
}

export function BaseTurn({initialPose, headingRef}) {
  const [pose, setPose] = useState(initialPose);
  const [prediction, setPrediction] = useState('');
  const [phase, setPhase] = useState('ready');
  const [view, setView] = useState('3d');
  const frame = useRef(null);
  const [yaw, shoulder, elbow] = pose;
  const startPose = [0, shoulder, elbow];
  const start = forward(startPose).points[2];
  const tip = forward(pose).points[2];
  const finished = phase === 'finished';
  const playing = phase === 'playing';

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function setYaw(angle) {
    setPose(previous => previous[0] === angle ? previous : [angle, previous[1], previous[2]]);
  }

  function rotate() {
    cancelAnimationFrame(frame.current);
    if (playing) {
      setPhase('paused');
      return;
    }
    const from = phase === 'paused' ? yaw : 0;
    if (from === endYaw || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setYaw(endYaw);
      setPhase('finished');
      return;
    }
    const duration = durationMs * (endYaw - from) / endYaw;
    const startTime = performance.now();
    setYaw(from);
    setPhase('playing');
    function tick(now) {
      const progress = Math.max(0, Math.min(1, (now - startTime) / duration));
      const eased = progress * progress * (3 - 2 * progress);
      setYaw(Math.round(from + (endYaw - from) * eased));
      if (progress < 1) frame.current = requestAnimationFrame(tick);
      else setPhase('finished');
    }
    frame.current = requestAnimationFrame(tick);
  }

  function selectPrediction(value) {
    cancelAnimationFrame(frame.current);
    setPrediction(value);
    setYaw(0);
    setPhase('ready');
  }

  function editAngle(index, value) {
    cancelAnimationFrame(frame.current);
    if (index === 0) {
      setYaw(value);
      setPhase(value === endYaw ? 'finished' : value === 0 ? 'ready' : 'manual');
    } else {
      setPose(index === 1 ? [0, value, elbow] : [0, shoulder, value]);
      setPhase('ready');
      setPrediction('');
    }
  }

  function reset() {
    cancelAnimationFrame(frame.current);
    setPose(initialPose);
    setPrediction('');
    setPhase('ready');
  }

  const action = {ready: '90° 돌려 보기', playing: '잠깐 멈추기', paused: '이어서 돌리기',
    finished: '다시 돌려 보기', manual: '0°부터 돌려 보기'}[phase];
  const Scene = view === '3d' ? RobotScene : ArmDiagram;

  return <div className="turn-lesson">
    <section className="turn-prompt" aria-labelledby="step-heading">
      <div className="turn-progress" aria-label="순기구학 3단계 중 3단계">
        <span>순기구학</span><span>3 / 3</span>
      </div>
      <h1 id="step-heading" ref={headingRef} tabIndex={-1}>베이스를 돌리면 <br/>팔 끝 높이도 바뀔까요?</h1>
      <p className="turn-intro">어깨는 {shoulder}°, 팔꿈치는 {elbow}°로 고정하고 베이스만 90° 돌립니다.</p>
      <fieldset className="prediction" disabled={playing}>
        <legend>내 예상</legend>
        <div className="prediction-options">
          {predictions.map(answer => <label key={answer}>
            <input type="radio" name="height-prediction" value={answer} checked={prediction === answer}
              onChange={() => selectPrediction(answer)} />
            <span>{answer}</span>
          </label>)}
        </div>
      </fieldset>
      <div className="turn-actions">
        <button type="button" className="turn-play" onClick={rotate}>
          <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
            {playing ? <path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z"/> : <path d="M5 3.5 16 10 5 16.5z"/>}
          </svg>{action}
        </button>
        {(phase !== 'ready' || prediction || shoulder !== initialPose[1] || elbow !== initialPose[2]) &&
          <Button label="처음부터" variant="ghost" onClick={reset} />}
      </div>
    </section>
    <section className="turn-stage workbench" aria-label="로봇팔 실습">
      <div className="bench-head">
        <h2>로봇팔</h2>
        <Choice label="로봇 시점" value={view} options={views} onChange={setView}/>
      </div>
      <div className="turn-visual">
        <Scene q={pose} sweepStart={startPose} lesson="fk" step={2} view={view}/>
        {view === '3d' && <TopTrace start={start} tip={tip} yaw={yaw}/>}
      </div>
      <div className="turn-instruments">
        <AngleField label="베이스 각도" value={yaw} range={[-180, 180]} onChange={value => editAngle(0, value)} />
        <details className="turn-joints"><summary>어깨·팔꿈치 각도 바꾸기</summary>
          <div className="turn-joint-fields">
            <AngleField label="어깨각" value={shoulder} range={shoulderRange} onChange={value => editAngle(1, value)}/>
            <AngleField label="팔꿈치각" value={elbow} range={elbowRange} onChange={value => editAngle(2, value)}/>
          </div>
        </details>
      </div>
    </section>
    <div className="turn-observation">
      <Coordinates start={start} tip={tip} yaw={yaw} finished={finished}/>
      <div className="turn-feedback" role="status" aria-atomic="true">
        {finished && <><strong>{prediction === '그대로다' ? '예상대로 높이가 같습니다.' : '돌리기 전과 높이가 같습니다.'}</strong>
          <p>베이스가 수직축을 중심으로 돌아도 위팔과 아래팔의 기울기는 그대로입니다.</p></>}
      </div>
    </div>
    <div className="turn-notes">
      <LessonNote title="수식과 Python 코드"><Calculation pose={pose}/></LessonNote>
      <LessonNote title="베이스 각도와 좌표 그래프">
        <div className="chart-key"><span>x (m)</span><span>y (m)</span><span>z (m)</span></div>
        <CoordinatePlot q={pose}/>
      </LessonNote>
    </div>
  </div>;
}
