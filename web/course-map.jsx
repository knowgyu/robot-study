import React, {useEffect, useState} from 'react';
import {chapters, hrefFor, lessons} from './course-index.js';
import {RobotScene} from './robot-scene.jsx';
import './course-map.css';

const stages = [
  {name: '보기', signal: '물체의 좌표', keys: ['camera']},
  {name: '경로 정하기', signal: '공구 경로', keys: ['trajectory', 'planning', 'pick-place']},
  {name: '관절로 바꾸기', signal: '관절 목표각', keys: ['fk', 'ik', 'pose']},
  {name: '힘 내기', signal: '모터 토크', keys: ['dynamics', 'servo', 'payload', 'contact']},
  {name: '재기', signal: '엔코더 각도', keys: ['sensors', 'delay']},
];
const learned = ['imitation', 'vla'];
const numberOf = key => chapters.findIndex(c => c.key === key) + 1;
const chapterOf = key => chapters.find(c => c.key === key);

// One slow reach, repeated: turn, lower to the part, lift, return.
const poses = [[-32, 62, -78], [-32, 34, -92], [-32, 62, -78], [38, 66, -74], [38, 38, -90], [38, 66, -74]];
const ease = u => u * u * (3 - 2 * u);
function useReach() {
  const [q, setQ] = useState(poses[0]);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame, last = 0;
    const tick = now => {
      if (now - last > 32) {
        last = now;
        const phase = now / 1700, i = Math.floor(phase) % poses.length, u = ease(Math.min(1, (phase % 1) / .82));
        setQ(poses[i].map((a, k) => a + (poses[(i + 1) % poses.length][k] - a) * u));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return q;
}

function Chapter({id}) {
  const chapter = chapterOf(id);
  return <a className="map-chapter" href={hrefFor(chapter.pages[0])} title={chapter.subject}>
    <b>{numberOf(id)}</b><span>{chapter.title}</span></a>;
}

export default function CourseMap({resume, headingRef, onContents}) {
  const q = useReach();
  const lectureCount = lessons.length - chapters.length;
  return <main className="course-map">
    <section className="map-hero">
      <div className="map-intro">
        <h1 ref={headingRef} tabIndex="-1">로봇팔이 상자를 집어 옮기기까지</h1>
        <p>관절 하나의 각도에서 시작해 여섯 축과 카메라를 거쳐, 말로 한 지시를 따르는 정책까지 직접 움직여 보며 배웁니다. 단원 {chapters.length}개, 강의 {lectureCount}장, 실습 {chapters.length}개입니다.</p>
        <div className="map-actions">
          {resume ? <><a className="move-link next" href={hrefFor(resume)}>이어서 보기</a><p>{resume.chapterIndex + 1}단원 · {resume.title}</p></>
            : <a className="move-link next" href={hrefFor(lessons[0])}>1단원부터 시작</a>}
          <button className="course-tool" onClick={onContents}>전체 목차</button>
        </div>
      </div>
      <div className="map-robot"><RobotScene q={q} lesson="map" step={0} view="side"/></div>
    </section>
    <section className="map-flow" aria-labelledby="map-flow-heading">
      <h2 id="map-flow-heading">명령이 지나가는 길</h2>
      <div className="map-grid">
        <p className="map-row-name">식으로 세운 제어</p>
        {stages.map((stage, i) => <div key={stage.name} className={'map-stage' + (i === stages.length - 1 ? ' last' : '')} style={{gridColumn: i + 2}}>
          <h3>{stage.name}</h3>{stage.keys.map(key => <Chapter key={key} id={key}/>)}
          <p className="map-signal">{stage.signal}</p></div>)}
        <p className="map-return">잰 각도는 다시 힘을 정하는 데 쓰입니다</p>
        <p className="map-row-name learned">데이터로 배운 정책</p>
        <div className="map-learned"><p>카메라 영상에서 관절 목표각까지를 모델 하나가 대신합니다</p>
          <div>{learned.map(key => <Chapter key={key} id={key}/>)}</div></div>
      </div>
    </section>
  </main>;
}
