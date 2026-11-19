import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import {Button} from '@astryxdesign/core/Button';
import {Slider} from '@astryxdesign/core/Slider';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {renderToString} from 'katex';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import 'katex/dist/katex.min.css';
import './style.css';
import {ArmDiagram, CoordinatePlot} from './diagrams.jsx';
import {RobotScene} from './robot-scene.jsx';
import {elbowRange, format, forward, inverse, shoulderRange, targetRange} from './kinematics.js';

const courses = {
  fk: {
    heading: '관절각으로 팔 끝 찾기',
    lead: '관절각과 링크 길이를 알면 팔 끝이 어디에 있는지 계산할 수 있습니다. 이 계산을 순기구학(FK)이라고 합니다.',
    steps: [
      {
        title: '어깨각부터 재 봅시다',
        body: '파란 띠가 있는 위팔이 수평이면 어깨각은 0°입니다. 어깨를 30°로 올리면 주황색 띠가 있는 아래팔도 함께 움직입니다. 이때 팔꿈치각은 여전히 90°입니다.',
        pose: [0,0,90],
        task: '어깨각에 30을 입력하고 Enter를 누르세요.',
      },
      {
        title: '팔꿈치각의 기준은 위팔입니다',
        body: '그림의 점선은 위팔을 앞으로 연장한 선입니다. 팔꿈치각은 이 선에서 아래팔까지 잰 각도입니다. 위팔이 수평에서 30° 올라가 있고 팔꿈치각이 90°라면, 아래팔은 수평에서 120°를 향합니다.',
        pose: [0,30,90],
        task: '팔꿈치각만 60°로 바꾸면 아래팔이 수직으로 섭니다.',
      },
      {
        title: '팔 끝은 바닥에서 얼마나 높을까요?',
        body: '위팔은 수평에서 30°, 아래팔은 수평에서 120°를 향합니다. 이 자세에서 위팔은 0.160 m, 아래팔은 0.234 m만큼 위로 뻗습니다. 어깨 높이 0.450 m를 포함하면 팔 끝은 바닥에서 0.844 m에 있습니다.',
        pose: [0,30,90],
        task: '베이스만 90° 돌려 보세요. x와 y는 바뀌지만 높이 z는 같습니다.',
      },
    ],
  },
  ik: {
    heading: '목표점에서 관절각 찾기',
    lead: '팔 끝이 닿을 점을 정하고 그 자세에 필요한 관절각을 구하는 계산을 역기구학(IK)이라고 합니다.',
    steps: [
      {
        title: '팔 끝이 닿을 점을 정합니다',
        body: '목표를 앞으로 0.320 m, 바닥에서 0.720 m 높이에 놓았습니다. 어깨를 수평으로 두고 팔꿈치를 90° 굽히면 팔 끝이 이 점에 닿습니다. 목표를 옮기면 필요한 각도도 바뀝니다.',
        target: {r:.32,z:.72},
        task: '그림을 클릭하거나 목표 좌표를 입력해 보세요.',
      },
      {
        title: '같은 점에 닿는 두 자세',
        body: '팔꿈치가 아래에 있는 자세와 위에 있는 자세가 같은 점에 닿습니다. 점선은 지금 선택하지 않은 자세입니다. 목표점에 따라 관절 범위 안에 드는 자세가 하나뿐일 수도 있습니다.',
        target: {r:.32,z:.72},
        task: '두 해를 번갈아 선택하고 어깨각과 팔꿈치각을 비교하세요.',
      },
      {
        title: '팔을 다 펴도 닿지 않는 점',
        body: '위팔은 0.32 m, 아래팔은 0.27 m입니다. 두 링크를 일직선으로 펴면 어깨에서 0.59 m까지 닿습니다. 그림에서 두 원 사이가 링크 길이로 닿을 수 있는 범위입니다. 그 안에서도 관절을 충분히 돌릴 수 있어야 합니다.',
        target: {r:.66,z:.45},
        task: '먼 목표를 원 안으로 옮겨 해가 생기는지 확인하세요.',
      },
    ],
  },
};

const initialGoal = courses.ik.steps[0].target;
const planarViews = [['3d','3D'],['side','옆면 도식']];
const spatialViews = [...planarViews,['top','위에서']];
const captions = {side:'팔이 움직이는 평면', '3d':'로봇팔',top:'위에서 본 로봇팔'};
const statuses = {
  far:'어깨에서 너무 멉니다. 목표를 어깨 쪽으로 옮겨 보세요.',
  near:'어깨에 너무 가깝습니다. 두 링크의 길이가 달라 완전히 접어도 닿지 않습니다.',
  limited:'링크 길이로는 닿을 수 있지만, 가능한 자세가 모두 관절 범위를 벗어납니다.',
};

function Choice({label, value, options, onChange}) {
  return <SegmentedControl label={label} value={value} onChange={onChange}>
    {options.map(([id,name]) => <SegmentedControlItem key={id} value={id} label={name} />)}
  </SegmentedControl>;
}

function AngleField({label, value, range, onChange}) {
  const [min,max] = range;
  return <div className="angle-field">
    <Slider label={label} value={value} onChange={onChange} min={min} max={max} step={1} valueDisplay="none" />
    <NumberInput label={label+' 직접 입력'} isLabelHidden value={value} onChange={onChange} min={min} max={max}
      width="5rem" units="°" isIntegerOnly isWheelEnabled={false} />
  </div>;
}

function Metric({label, value}) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

function Equation({tex}) {
  return <div className="formula" dangerouslySetInnerHTML={{__html:renderToString(tex,{displayMode:true})}} />;
}

function FkFormula() {
  return <div className="equations" aria-label="순기구학 수식">
    <p><i>L</i><sub>1</sub>과 <i>L</i><sub>2</sub>는 링크 길이입니다. <i>q</i><sub>1</sub>은 베이스 각도, <i>q</i><sub>2</sub>는 어깨각, <i>q</i><sub>3</sub>는 팔꿈치각입니다.</p>
    <Equation tex={String.raw`r = L_1 \cos q_2 + L_2 \cos(q_2 + q_3)`} />
    <Equation tex={String.raw`z = z_0 + L_1 \sin q_2 + L_2 \sin(q_2 + q_3)`} />
    <p><i>r</i>은 팔이 움직이는 평면의 앞뒤 좌표입니다. 베이스를 돌리면 이 값이 <i>x</i> 방향과 <i>y</i> 방향으로 나뉩니다. 높이 <i>z</i>를 구하는 식에는 베이스 각도가 없습니다.</p>
    <Equation tex={String.raw`x = r \cos q_1,\qquad y = r \sin q_1`} />
  </div>;
}

function IkFormula() {
  return <div className="equations" aria-label="역기구학 수식">
    <p>어깨, 팔꿈치, 목표점을 이으면 삼각형이 됩니다. 어깨에서 목표까지 잰 거리 <i>d</i>와 링크 길이로 팔꿈치각의 크기를 구합니다.</p>
    <Equation tex={String.raw`\cos q_3 = \frac{d^2-L_1^2-L_2^2}{2L_1L_2}`} />
    <p>코사인 값은 각도의 부호가 바뀌어도 같습니다. 가능한 두 팔꿈치각 각각에 대해 어깨각을 구한 뒤, 관절 범위를 확인합니다.</p>
  </div>;
}

function LessonMath({fk,step,q}) {
  if(fk && step===0)return null;
  if(fk && step===1)return <div className="equations">
    <p>수평에서 잰 아래팔의 방향은 어깨각과 팔꿈치각의 합입니다.</p>
    <Equation tex={`q_2+q_3 = (${q[1]}^\\circ)+(${q[2]}^\\circ)=${q[1]+q[2]}^\\circ`} />
  </div>;
  if(!fk && step===0)return <div className="equations">
    <p>어깨에서 목표점까지의 거리 <i>d</i>를 구합니다. <i>r</i>은 앞뒤 거리이고, <i>z</i> − <i>z</i><sub>0</sub>는 어깨에서 목표까지의 높이 차이입니다.</p>
    <Equation tex={String.raw`d = \sqrt{r^2 + (z-z_0)^2}`} />
  </div>;
  if(!fk && step===2)return <div className="equations">
    <p>어깨에서 목표까지의 거리 <i>d</i>가 아래 범위에 들어야 합니다.</p>
    <Equation tex={String.raw`|L_1-L_2| \le d \le L_1+L_2`} />
  </div>;
  const code=fk
    ? 'r = L1 * cos(shoulder) + L2 * cos(shoulder + elbow)\nz = z0 + L1 * sin(shoulder) + L2 * sin(shoulder + elbow)\nx, y = r * cos(yaw), r * sin(yaw)'
    : 'bend = acos(cos_elbow)\nshoulder = atan2(rise, r) - atan2(L2*sin(bend), L1 + L2*cos(bend))';
  return <>
    {fk?<FkFormula/>:<IkFormula/>}
    <details className="lesson-details">
      <summary>Python 코드 보기</summary>
      <pre><code>{code}</code></pre>
    </details>
  </>;
}

function App() {
  const [lesson,setLesson] = useState('fk');
  const [step,setStep] = useState(0);
  const [fkPose,setFkPose] = useState(courses.fk.steps[0].pose);
  const [target,setTarget] = useState(initialGoal);
  const [branch,setBranch] = useState(0);
  const [view,setView] = useState('3d');
  const [playing,setPlaying] = useState(false);
  const frame = useRef(null), heading = useRef(null), focusOnChange = useRef(false);

  const fk = lesson === 'fk';
  const course = courses[lesson], page = course.steps[step];
  const result = fk ? null : inverse(target);
  const chosen = result?.solutions[branch]?.valid ? branch : result?.solutions.findIndex(item => item.valid);
  const solution = result?.solutions[chosen];
  const other = chosen >= 0 ? result?.solutions.find((item,i) => i !== chosen && item.valid) : null;
  const comparison = result?.solutions.length === 2 && result.solutions.every(item=>item.valid)
    ? result.solutions.map(item=>forward(item.angles).points[1][2]) : null;
  const branchOptions = comparison && (Math.abs(comparison[0]-comparison[1]) < 1e-8
    ? [['0','해 1'],['1','해 2']]
    : comparison.map((height,index)=>[String(index),height<comparison[1-index]?'팔꿈치 아래':'팔꿈치 위']));
  const q = fk ? fkPose : solution?.angles ?? courses.fk.steps[0].pose;
  const {points} = forward(q);
  const [x,y,z] = points[2];

  useEffect(()=>{
    if(focusOnChange.current) {
      heading.current?.focus({preventScroll:true});
      focusOnChange.current=false;
    }
  },[lesson,step]);
  useEffect(()=>()=>cancelAnimationFrame(frame.current),[]);

  function stop() {
    cancelAnimationFrame(frame.current);
    frame.current=null;
    setPlaying(false);
  }

  function go(which,index) {
    if (which===lesson && index===step) return;
    stop();
    const example=courses[which].steps[index];
    focusOnChange.current=true;
    setLesson(which);
    setStep(index);
    setView('3d');
    setBranch(0);
    if(which==='fk')setFkPose(example.pose);
    else setTarget(example.target);
    window.scrollTo({top:0,behavior:'instant'});
  }

  function reset() {
    stop();
    if(fk)setFkPose(page.pose);
    else {
      setBranch(0);
      setTarget(page.target);
    }
  }

  function setAngle(index,value) {
    stop();
    setFkPose(old=>old.map((angle,i)=>i===index?value:angle));
  }

  function rotate() {
    if (playing) {
      stop();
      return;
    }
    const initial=fkPose[0], goal=initial===90?0:90;
    setView('3d');
    if(matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAngle(0,goal);
      return;
    }
    const start=performance.now();
    setPlaying(true);
    function tick(now) {
      const t=Math.min(1,(now-start)/950), eased=t*t*(3-2*t);
      setFkPose(old=>[Math.round(initial+(goal-initial)*eased),old[1],old[2]]);
      if(t<1)frame.current=requestAnimationFrame(tick);
      else stop();
    }
    frame.current=requestAnimationFrame(tick);
  }

  const next = step<2 ? '다음 단계' : fk ? '다음 단원 · 역기구학' : null;
  return <>
    <header className="site-head">
      <div className="head-wrap">
        <div className="wordmark"><span className="brand-mark" aria-hidden="true">∿</span> 로봇 실습</div>
        <nav aria-label="단원 선택">
          <Choice label="단원" value={lesson} options={ [['fk','01 순기구학'],['ik','02 역기구학']] } onChange={value=>go(value,0)} />
        </nav>
      </div>
    </header>
    <main className="page">
      <div className="page-title">
        <h1>{course.heading}</h1>
        <p>{course.lead}</p>
      </div>
      <div className="workspace">
        <article className="lesson-text" aria-labelledby="step-heading">
          <div className="step-number" aria-label={`전체 3단계 중 ${step+1}단계`}>{step+1} <span>/ 3</span></div>
          <h2 id="step-heading" ref={heading} tabIndex={-1}>{page.title}</h2>
          <p className="explanation">{page.body}</p>
          <p className="instruction">{page.task}</p>
          <LessonMath fk={fk} step={step} q={q} />
        </article>
        <section className="workbench" aria-label="로봇팔 실습">
          <div className="bench-head">
            <h3>{fk?captions[view]:'목표점과 로봇팔'}</h3>
            <Choice label="로봇 시점" value={view} options={fk && step===2?spatialViews:planarViews} onChange={setView} />
          </div>
          {React.createElement(view==='3d'?RobotScene:ArmDiagram,{
            q, alternative:!fk && step!==0 && other?.angles, target:!fk && target,
            step, lesson, view, onTarget:fk?undefined:setTarget
          })}
          <div className="bench-controls">
            {fk ? <>
              {step===0 && <p className="scene-units fixed-angle">팔꿈치각 90° 고정</p>}
              <div className="angles">
                <AngleField label="어깨각" value={q[1]} onChange={value=>setAngle(1,value)} range={shoulderRange} />
                {step>=1 && <AngleField label="팔꿈치각" value={q[2]} onChange={value=>setAngle(2,value)} range={elbowRange} />}
                {step===2 && <AngleField label="베이스 각도" value={q[0]} onChange={value=>setAngle(0,value)} range={[-180,180]} />}
              </div>
              {step===2 && <dl className="metrics" aria-label="팔 끝 좌표 (m)">
                <Metric label="x (m)" value={format(x)} /><Metric label="y (m)" value={format(y)} /><Metric label="z (m)" value={format(z)} />
              </dl>}
            </> : <>
              <div className="target-fields">
                <NumberInput label="목표 앞뒤 좌표 r" value={target.r} onChange={r=>setTarget(old=>({...old,r}))}
                  min={targetRange.r[0]} max={targetRange.r[1]} step={.01} units="m" width="100%" isWheelEnabled={false} />
                <NumberInput label="목표 높이 z" value={target.z} onChange={z=>setTarget(old=>({...old,z}))}
                  min={targetRange.z[0]} max={targetRange.z[1]} step={.01} units="m" width="100%" isWheelEnabled={false} />
              </div>
              {result.status==='reachable' ? <>
                {step!==0 && branchOptions && <div className="branch-choice">
                  <Choice label="팔꿈치 자세" value={String(chosen)} options={branchOptions} onChange={value=>setBranch(Number(value))} />
                </div>}
                <dl className="metrics ik-metrics" aria-label="역기구학 결과">
                  <Metric label="어깨각" value={format(q[1],1)+'°'} /><Metric label="팔꿈치각" value={format(q[2],1)+'°'} />
                  <Metric label="어깨에서 목표까지" value={format(result.distance)+' m'} />
                </dl>
              </> : <p className="unreachable" role="status">{statuses[result.status]} 그림에는 기준 자세를 표시합니다.</p>}
            </>}
            <div className="bench-actions">
              {fk && step===2 && <Button label={playing?'회전 멈추기':q[0]===90?'베이스를 0°로':'베이스를 90°로'} variant="secondary" onClick={rotate} />}
              <Button label="예제 자세로 돌아가기" variant="ghost" onClick={reset} />
            </div>
            {fk && step===2 && <details className="plot-details">
              <summary>베이스 각도와 좌표 그래프</summary>
              <div className="chart-key"><span>x (m)</span><span>y (m)</span><span>z (m)</span></div>
              <CoordinatePlot q={q} />
            </details>}
          </div>
        </section>
      </div>
      <nav className="lesson-nav" aria-label="강의 단계">
        <Button label={step===0&&lesson==='ik'?'이전 단원 · 순기구학':'이전 단계'} variant="secondary" size="lg"
          isDisabled={step===0&&lesson==='fk'} onClick={()=>step===0?go('fk',2):go(lesson,step-1)} />
        {next ? <Button label={next} variant="primary" size="lg" onClick={()=>step<2?go(lesson,step+1):go('ik',0)} />
          : <span className="complete">순기구학 · 역기구학 실습 끝</span>}
      </nav>
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<Theme theme={neutralTheme} mode="dark"><App/></Theme>);
