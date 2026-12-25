import React, {useEffect, useId, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {chapters, lessons, hrefFor, pad} from './course-index.js';
import {Equation} from './lesson-controls.jsx';
import Fieldwork from './fieldwork/fieldwork.jsx';
import CourseMap from './course-map.jsx';

const LAST_LESSON = 'robot-study:last-lesson';
function readLastLesson() {
  try { return lessons.find(page => page.id === localStorage.getItem(LAST_LESSON)); } catch { return undefined; }
}

// Long equations shrink to the column instead of running under the experiment.
function FittedEquation({tex}) {
  const frame = useRef(null);
  useLayoutEffect(() => {
    const node = frame.current;
    const fit = () => {
      node.style.setProperty('--fit', 1);
      const formula = node.querySelector('.katex-html');
      const width = Math.max(...[...formula.querySelectorAll(':scope > .base')].map(part => part.getBoundingClientRect().right)) - node.getBoundingClientRect().left;
      if (width > node.clientWidth) node.style.setProperty('--fit', (.985 * node.clientWidth / width).toFixed(3));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    document.fonts?.ready.then(fit);
    return () => observer.disconnect();
  }, [tex]);
  return <div className="fitted-equation" ref={frame}><Equation tex={tex}/></div>;
}

function Icon({name}) {
  const shapes = {
    contents: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m3-10h6m-6 4h6"/></>,
    full: <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>,
    exit: <path d="M9 4v5H4m11-5v5h5m0 6h-5v5m-6 0v-5H4"/>,
    prev: <path d="m13 6-6 6 6 6m-6-6h13"/>,
    next: <path d="m11 6 6 6-6 6m6-6H4"/>,
    play: <path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>,
    pause: <path d="M8 5v14m8-14v14" strokeWidth="3.5"/>,
    reset: <><path d="M4 10a8 8 0 1 1 1.5 7M4 4v6h6"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    notebook: <><rect x="5" y="3.5" width="15" height="17" rx="2"/><path d="M8.5 3.5v17m3-11h5m-5 4h3"/></>,
    arm: <><path d="M3 20h12M7 19l2-8 6-6 5 3m-2 0 2 3 2-3"/><circle cx="9" cy="11" r="2.4"/><circle cx="15" cy="5" r="2.1"/></>,
  };
  return <svg className="course-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;
}

function ChapterContents({lesson, onClose}) {
  const [selected, setSelected] = useState(lesson.chapterIndex);
  const dialog = useRef(null);
  const tabs = useRef([]);
  const chapter = chapters[selected];
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, []);
  function switchTab(event, index) {
    const {key} = event;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    const count = chapters.length;
    const next = key === 'Home' ? 0 : key === 'End' ? count - 1 :
      (index + (key === 'ArrowDown' ? 1 : -1) + count) % count;
    setSelected(next);
    tabs.current[next].focus();
  }
  return <dialog className="course-contents" ref={dialog} aria-labelledby="contents-heading"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div className="contents-inner">
      <header className="contents-head"><div><h2 id="contents-heading">강의 목차</h2>
        <p>{chapters.length}개 단원 <span>·</span> 강의 {lessons.length - chapters.length}개 <span>·</span> 단원 실습 {chapters.length}개</p></div>
        <button className="course-tool icon-only" onClick={onClose} aria-label="목차 닫기"><Icon name="close"/></button></header>
      <div className="contents-columns">
        <div className="chapter-tabs" role="tablist" aria-orientation="vertical" aria-label="단원">
          {chapters.map((item, index) => <button key={item.title} role="tab" id={'tab-chapter-' + index}
            aria-controls="chapter-pages" aria-selected={index === selected} tabIndex={index === selected ? 0 : -1}
            ref={node => { tabs.current[index] = node; }}
            onClick={() => setSelected(index)} onKeyDown={event => switchTab(event, index)}>
            <span>{pad(index + 1)}</span>{item.title}</button>)}
        </div>
        <section className="chapter-pages" role="tabpanel" id="chapter-pages" aria-labelledby={'tab-chapter-' + selected}>
          <p className="chapter-number">제 {selected + 1} 단원</p>
          <h3>{chapter.title}</h3><p className="chapter-subject">{chapter.subject}</p>
          <ol>{chapter.pages.map((page, index) => <li key={page.id} className={page.lab ? 'contents-lab' : undefined}>
            <a href={hrefFor(page)} onClick={onClose} aria-current={page.id === lesson.id ? 'page' : undefined}>
              <span>{page.lab ? <Icon name="notebook"/> : pad(index + 1)}</span>
              <strong>{page.lab ? '단원 실습 · ' : ''}{page.title}</strong><Icon name="next"/></a></li>)}</ol>
        </section>
      </div>
    </div>
  </dialog>;
}

function Control({spec, value, onChange}) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const {key, label, options, min, max, step, unit} = spec;
  if (options) return <div className="course-field choice-field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={event => onChange(key, options.find(([v]) => String(v) === event.target.value)[0])}>
      {options.map(([v, caption]) => <option key={v} value={v}>{caption}</option>)}
    </select>
  </div>;

  const fixed = min === max;
  function commit() {
    if (draft !== null && draft.trim() && Number.isFinite(Number(draft))) {
      onChange(key, snapToStep(Number(draft), spec));
    }
    setDraft(null);
  }
  return <div className="course-field range-field">
    <div className="field-heading"><label htmlFor={id}>{label}</label>
      <div className="value-field"><input type="number" min={min} max={max} step={step} disabled={fixed}
        aria-label={label + ' 직접 입력'} value={draft ?? value}
        onChange={event => setDraft(event.target.value)} onBlur={commit}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>
        {unit && <span>{unit}</span>}</div></div>
    <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={fixed}
      aria-valuetext={String(value) + (unit || '')}
      style={{'--fill': (fixed ? 0 : 100 * (value - min) / (max - min)) + '%'}}
      onChange={event => { setDraft(null); onChange(key, Number(event.target.value)); }}/>
    {spec.stops && <div className="timeline-stops" role="group" aria-label={spec.stopsLabel ?? label+' 선택'}>
      {spec.stops.map(stop => <button key={stop.value} type="button" title={stop.label+' · '+stop.value+(unit ?? '')}
        aria-current={value === stop.value ? 'step' : undefined}
        onClick={() => { setDraft(null); onChange(key, stop.value); }}>{stop.label}</button>)}
    </div>}
  </div>;
}

function snapToStep(number, {min, max, step}) {
  const stepped = min + Math.round((number - min) / step) * step;
  return Number(Math.min(max, Math.max(min, stepped)).toFixed(8));
}

function Code({code}) {
  const lines = code.split('\n');
  return <pre className="course-code"><code>{lines.map((line, index) => {
    const tokens = line.split(/(#[^\n]*|'[^'\n]*'|"[^"\n]*"|\b(?:if|else|elif|and|or|not|for|in|def|from|import|return|None|True|False|lambda)\b|\b\d+(?:\.\d+)?\b)/g);
    return <span className="code-row" key={index}>{tokens.map((token, i) => {
      if (!(i % 2)) return token;
      const kind = token[0] === '#' ? 'comment' : /^['"]/.test(token) ? 'str' : /^\d/.test(token) ? 'num' : 'kw';
      return <span key={i} className={'token-' + kind}>{token}</span>;
    })}{index + 1 < lines.length ? '\n' : ''}</span>;
  })}</code></pre>;
}

function Lecture({lesson, saved, onSave, headingRef}) {
  const defaults = useMemo(() => Object.fromEntries(lesson.controls.map(c => [c.key, c.initial])), [lesson]);
  const [values, setValues] = useState(saved ?? defaults);
  const [play, setPlay] = useState(null);
  const {Visual} = lesson;
  const motions = lesson.motions ?? (lesson.motion ? [lesson.motion] : []);
  const data = useMemo(() => lesson.compute(values), [lesson, values]);
  const motionLimits = new Map(motions.filter(motion => motion.endAt).map(motion => [motion.key, motion.endAt(data)]));
  useEffect(() => { onSave.current[lesson.id] = values; }, [lesson.id, values, onSave]);

  useEffect(() => {
    if (!play || play.paused) return;
    const {motion} = play;
    let frame;
    let started;
    let lastPaint = -Infinity;
    const component = lesson.controls.find(c => c.key === motion.key);
    const tick = now => {
      started ??= now;
      const fraction = Math.min(1, (now - started) / play.duration);
      if (fraction === 1 || now - lastPaint >= 32) {
        lastPaint = now;
        const value = snapToStep(play.from + (play.to - play.from) * fraction, component);
        setValues(previous => previous[motion.key] === value ? previous : {...previous, [motion.key]: value});
      }
      if (fraction >= 1) setPlay(null);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [play, lesson]);

  function change(key, value) {
    setPlay(null);
    setValues(previous => ({...previous, [key]: value}));
  }
  function togglePlay(motion, end) {
    const sameMotion = play?.motion === motion;
    if (sameMotion && !play.paused) { setPlay({...play, paused: true}); return; }
    const current = values[motion.key];
    const fraction = (current - motion.from) / (end - motion.from);
    const inRange = fraction >= 0 && fraction < 1;
    const restart = motion.startFromBeginning && !sameMotion;
    const start = !restart && current !== end && (inRange || motion.startAtCurrent) ? current : motion.from;
    // Playback is requested explicitly and its intermediate steps are part of the lesson.
    setPlay({motion, from: start, to: end,
      duration: Math.abs((end - start) / (motion.to - motion.from)) * motion.seconds * 1000});
  }
  function reset() { setPlay(null); setValues(defaults); }

  return <main className="course-main lecture-main" data-lesson={lesson.id}>
      <div className="lesson-calculation">
        <div className="lesson-intro">
          <div className="chapter-tag"><span>{lesson.chapterIndex + 1}단원</span>{lesson.chapter.title}</div>
          <h1 ref={headingRef} tabIndex="-1">{lesson.title}</h1>
          {lesson.pageIndex === 0 && <p className="lesson-bridge">{lesson.chapter.bridge}</p>}
          {lesson.purpose && <p className="lesson-purpose">{lesson.purpose}</p>}
        </div>
        <section className="math-block"><h2>관계식</h2><FittedEquation tex={data.math ?? lesson.math}/>
          <p className="math-reading">{data.reading ?? lesson.reading}</p></section>
        <section className="code-block"><h2>계산 코드 <span>Python</span></h2><Code code={data.code ?? lesson.code}/></section>
        <section className="lesson-observation"><h2>결과 읽기</h2><p>{data.note}</p></section>
        {lesson.field && <section className="lesson-field"><h2>현장에서는</h2><p>{lesson.field}</p></section>}
        {lesson.sources && <p className="lesson-sources">출처 {lesson.sources.map(([name, url]) =>
          <a key={url} href={url} target="_blank" rel="noreferrer">{name}</a>)}</p>}
      </div>
      <section className="lecture-experiment" aria-labelledby="diagram-heading">
        <header className="experiment-head"><h2 id="diagram-heading">{lesson.figure}</h2>
          <div className="experiment-actions">{motions.map(motion => {
            const active = play?.motion === motion && !play.paused;
            const end = motionLimits.get(motion.key) ?? motion.to;
            return <button key={motion.key} className={'course-tool play-control' + (active ? ' playing' : '')}
              aria-label={active && motions.length > 1 ? motion.label+' 일시정지' : undefined}
              onClick={() => togglePlay(motion, end)} disabled={end === motion.from}
              aria-pressed={active}><Icon name={active ? 'pause' : 'play'}/>
              {active ? '일시정지' : motion.label ?? '재생'}</button>;
          })}
            <button className="course-tool icon-only" title="입력 초기화" aria-label="입력 초기화" onClick={reset}><Icon name="reset"/></button>
          </div>
        </header>
        <p className="experiment-prompt">{lesson.lead}</p>
        <div className="lecture-figure"><Visual values={values} data={data} onChange={change}/></div>
        <dl className="lecture-metrics" style={{'--count': data.metrics.length}}>{data.metrics.map(([name, value]) =>
          <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
        <div className={'lecture-controls controls-' + lesson.controls.length}>
          {lesson.controls.map(spec => {
            const limit = motionLimits.get(spec.key);
            return <Control key={spec.key} spec={limit === undefined ? spec : {...spec, max: limit}}
              value={limit === undefined ? values[spec.key] : Math.min(values[spec.key], limit)} onChange={change}/>;
          })}
        </div>
      </section>
  </main>;
}

export default function Course({hash}) {
  const found = lessons.findIndex(page => hrefFor(page) === hash);
  const onMap = found < 0;
  const [resume, setResume] = useState(readLastLesson);
  const index = onMap ? Math.max(0, lessons.indexOf(resume)) : found;
  const lesson = lessons[index];
  const [contentsOpen, setContentsOpen] = useState(hash === '#contents');
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement));
  const values = useRef({});
  const heading = useRef(null);
  const pageId = onMap ? 'map' : lesson.id;
  const previousId = useRef(pageId);
  const contentsTrigger = useRef(null);

  useLayoutEffect(() => {
    const style = document.documentElement.style;
    let resolution;
    function syncPixelRatio() {
      resolution?.removeEventListener('change', syncPixelRatio);
      const ratio = window.devicePixelRatio || 1;
      style.setProperty('--course-pixel-ratio', String(ratio));
      resolution = window.matchMedia('(resolution: ' + ratio + 'dppx)');
      resolution.addEventListener('change', syncPixelRatio);
    }
    syncPixelRatio();
    return () => {
      resolution.removeEventListener('change', syncPixelRatio);
      style.removeProperty('--course-pixel-ratio');
    };
  }, []);

  useEffect(() => {
    document.title = (onMap ? '강의 지도' : lesson.title) + ' · 매니퓰레이터 공학';
    if (!onMap) {
      setResume(lesson);
      try { localStorage.setItem(LAST_LESSON, lesson.id); } catch { /* The map then starts from chapter 1. */ }
    }
    if (pageId !== previousId.current) {
      previousId.current = pageId;
      setContentsOpen(false);
      heading.current?.focus({preventScroll: true});
    }
  }, [lesson, onMap, pageId]);
  useEffect(() => {
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => document.removeEventListener('fullscreenchange', onFullscreen);
  }, []);
  useEffect(() => {
    function byKey(event) {
      if (contentsOpen || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.target.closest?.('input, select, textarea, [contenteditable="true"]')) return;
      const next = event.key === 'ArrowLeft' ? (onMap ? -1 : index - 1) : event.key === 'ArrowRight' ? (onMap ? index : index + 1) : -1;
      if (!lessons[next]) return;
      event.preventDefault();
      window.location.hash = hrefFor(lessons[next]);
    }
    window.addEventListener('keydown', byKey);
    return () => window.removeEventListener('keydown', byKey);
  }, [index, onMap, contentsOpen]);

  function close() {
    setContentsOpen(false);
    contentsTrigger.current?.focus({preventScroll: true});
  }
  const chapter = lesson.chapter;
  return <div className="course-app">
    <header className="course-header"><div className="course-bar">
      <a className="course-brand" href="#map" aria-label="매니퓰레이터 공학 강의 지도">
        <span className="course-emblem"><Icon name="arm"/></span>매니퓰레이터 공학</a>
      <nav aria-label="강의 도구" className="course-tools">
        {!onMap && !lesson.lab && <a className="course-tool" href={hrefFor(chapter.practical)}><Icon name="notebook"/>단원 실습</a>}
        <button className="course-tool" ref={contentsTrigger}
        aria-haspopup="dialog" onClick={() => setContentsOpen(true)}><Icon name="contents"/>강의 목차</button>
        {document.fullscreenEnabled && <button className="course-tool icon-only" aria-label={fullscreen ? '전체 화면 종료' : '전체 화면'}
          title={fullscreen ? '전체 화면 종료' : '전체 화면'} onClick={async () => {
            try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
            catch { setFullscreen(Boolean(document.fullscreenElement)); }
          }}><Icon name={fullscreen ? 'exit' : 'full'}/></button>}</nav>
    </div></header>
    {onMap ? <CourseMap resume={resume} headingRef={heading} onContents={() => setContentsOpen(true)}/>
      : lesson.lab ? <Fieldwork key={lesson.id} lesson={lesson} headingRef={heading}/>
      : <Lecture key={lesson.id} lesson={lesson} saved={values.current[lesson.id]} onSave={values} headingRef={heading}/>}
    {!onMap && <footer className="course-footer"><nav className="course-bar slide-navigation" aria-label="강의 이동">
      {index > 0 ? <a className="move-link previous" href={hrefFor(lessons[index-1])}><Icon name="prev"/>이전</a>
        : <a className="move-link previous" href="#map"><Icon name="prev"/>강의 지도</a>}
      <div className="chapter-progress"><span>{chapter.title}</span>
        <div className="progress-steps">{chapter.pages.map((page, i) => <a
          key={page.id} className={i <= lesson.pageIndex ? 'visited' : undefined} href={hrefFor(page)}
          aria-label={page.title} title={page.title} aria-current={i === lesson.pageIndex ? 'step' : undefined}/>)}</div>
        <span className="progress-count">{pad(lesson.pageIndex+1)} <span>/</span> {pad(chapter.pages.length)}</span></div>
      <div className="next-step">{index + 1 < lessons.length && <span>{lessons[index+1].chapter !== chapter ? lessons[index+1].chapter.title : lessons[index+1].title}</span>}
      {index + 1 < lessons.length ? <a className="move-link next" href={hrefFor(lessons[index+1])}>
        {lessons[index+1].lab ? '단원 실습으로' : lessons[index+1].chapter !== chapter ? '다음 단원' : '다음'}<Icon name="next"/></a>
        : <button className="move-link next" onClick={() => setContentsOpen(true)}>목차로<Icon name="contents"/></button>}</div>
    </nav></footer>}
    {contentsOpen && <ChapterContents lesson={lesson} onClose={close}/>}
  </div>;
}
