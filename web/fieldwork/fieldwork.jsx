import React, {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {fieldLabs, pad} from '../course-index.js';
import {createWorkbook, renderGradingHtml} from './workbook.js';
import MeasurementChart from './measurement-chart.jsx';
import './fieldwork.css';

const questionLabels = {interpret: '기록 해석', verify: '검증 설계'};
const totalQuestions = fieldLabs.reduce((count, lab) => count + lab.questions.length, 0);
let courseWorkbook;

function getWorkbook() {
  if (!courseWorkbook) {
    let storage;
    try { storage = window.localStorage; } catch { storage = null; }
    courseWorkbook = createWorkbook(fieldLabs, storage);
  }
  return courseWorkbook;
}

function downloadAnswers(workbook) {
  const now = new Date();
  const snapshot = workbook.refresh();
  const html = renderGradingHtml(fieldLabs, snapshot, now.toISOString());
  const file = new Blob([html], {type: 'text/html;charset=utf-8'});
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  const day = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-');
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(pad).join('-');
  link.href = url;
  link.download = '로봇실습-답안-' + day + '_' + time + '.html';
  document.body.append(link);
  try { link.click(); }
  finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return link.download;
}

function MeasurementLog({lab, observed, onObserve}) {
  const {record} = lab;
  const allRead = observed.length === record.rows.length;
  return <section className="lab-log" aria-labelledby="lab-log-heading">
    <header className="lab-log-header">
      <div><p className="lab-log-label">모의 측정 기록</p>
        <h2 id="lab-log-heading">{record.caption}</h2></div>
      <button type="button" className="course-tool lab-read-all" disabled={allRead}
        onClick={() => onObserve(record.rows.map((_, i) => i))}>전체 측정</button>
    </header>
    <table className="lab-table" aria-labelledby="lab-log-heading">
      <colgroup>{record.columns.map(column => <col key={column}/>)}<col className="lab-action-col"/></colgroup>
      <thead><tr>{record.columns.map(column => <th scope="col" key={column}>{column}</th>)}
        <th scope="col">기록</th></tr></thead>
      <tbody>{record.rows.map(([condition, ...measurements], i) => {
        const read = observed.includes(i);
        return <tr key={condition} data-observed={read}>
          <th scope="row">{condition}</th>
          {measurements.map((measurement, j) => <td key={j}>{read ? measurement :
            <span className="lab-unread" aria-label="측정 전">—</span>}</td>)}
          <td><button type="button" className="lab-sample" disabled={read}
            aria-label={condition + (read ? ' 측정 완료' : ' 측정')}
            onClick={() => onObserve([i])}>{read ? '완료' : '측정'}</button></td>
        </tr>;
      })}</tbody>
    </table>
    <MeasurementChart lab={lab} observed={observed}/>
    <p className="lab-record-note">{record.note}</p>
  </section>;
}

export default function Fieldwork({lesson, headingRef}) {
  const {lab} = lesson;
  const [workbook] = useState(getWorkbook);
  const snapshot = useSyncExternalStore(workbook.subscribe, workbook.getSnapshot);
  const [selected, setSelected] = useState(0);
  const [downloadNotice, setDownloadNotice] = useState('');
  const tabRefs = useRef([]);
  const question = lab.questions[selected];
  const answers = snapshot.answers[lab.key];
  const observed = snapshot.observed[lab.key];
  const filled = lab.questions.filter(q => answers[q.id].trim()).length;
  const answeredTotal = fieldLabs.reduce((count, item) =>
    count + item.questions.filter(q => snapshot.answers[item.key][q.id].trim()).length, 0);

  useEffect(() => {
    workbook.refresh();
    window.addEventListener('storage', workbook.syncStorageEvent);
    window.addEventListener('pageshow', workbook.refresh);
    return () => {
      window.removeEventListener('storage', workbook.syncStorageEvent);
      window.removeEventListener('pageshow', workbook.refresh);
    };
  }, [workbook]);

  function switchQuestion(event, index) {
    const last = lab.questions.length - 1;
    const next = {ArrowLeft: (index + last) % (last + 1), ArrowRight: (index + 1) % (last + 1),
      Home: 0, End: last}[event.key];
    if (next === undefined || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    event.stopPropagation();
    setSelected(next);
    tabRefs.current[next]?.focus();
  }

  function exportWorkbook() {
    try { setDownloadNotice(downloadAnswers(workbook) + ' 파일을 만들었습니다.'); }
    catch { setDownloadNotice('파일을 만들지 못했습니다. 채점용 HTML 받기를 다시 눌러 주세요.'); }
  }

  return <main className="course-main fieldwork-main" data-lesson={lesson.id}>
    <div className="lesson-intro">
      <div className="chapter-tag"><span>{lab.chapterNumber}단원</span>{lab.chapterTitle} 실습</div>
      <h1 ref={headingRef} tabIndex="-1">{lab.title}</h1>
      {lab.purpose && <p className="lesson-purpose">{lab.purpose}</p>}
      <p>{lab.objective}</p>
    </div>
    <div className="lab-layout">
      <div className="lab-bench">
        <section className="lab-protocol" aria-labelledby="protocol-heading">
          <div className="lab-protocol-heading"><h2 id="protocol-heading">실물에서 해 볼 실험</h2>
            <a className="lab-review" href={'#lesson/' + lab.reviewId} title={lab.reviewTitle}>관련 강의 보기</a></div>
          <p className="lab-equipment"><b>준비물</b>{lab.equipment}</p>
          <ol>{lab.steps.map(step => <li key={step}>{step}</li>)}</ol>
        </section>
        <MeasurementLog lab={lab} observed={observed} onObserve={indices => workbook.observeRows(lab.key, indices)}/>
      </div>
      <section className="lab-answer" aria-labelledby="answer-heading">
        <header className="lab-answer-head"><h2 id="answer-heading">서술형 답안</h2>
          <span>이 단원 {filled} / {lab.questions.length} 작성</span></header>
        <div className="lab-tabs" role="tablist" aria-label="서술형 문항">
          {lab.questions.map((q, i) => <button key={q.id} id={'question-' + q.id} ref={node => { tabRefs.current[i] = node; }}
            type="button" role="tab" aria-controls="lab-question-panel" aria-selected={selected === i}
            tabIndex={selected === i ? 0 : -1} onClick={() => setSelected(i)} onKeyDown={e => switchQuestion(e, i)}>
            {i + 1}. {questionLabels[q.id]}{answers[q.id].trim() && <span className="lab-written-mark">작성됨</span>}
          </button>)}
        </div>
        <div className="lab-question" role="tabpanel" id="lab-question-panel" aria-labelledby={'question-' + question.id}>
          <h3 id="lab-prompt"><label htmlFor="lab-response">{question.prompt}</label></h3>
          <p id="lab-question-focus" className="lab-focus"><b>평가 요소</b>{question.focus}
            <span> · {question.criteria.reduce((sum, c) => sum + c.points, 0)}점</span></p>
          <textarea key={question.id} id="lab-response" aria-describedby="lab-question-focus" spellCheck={false}
            placeholder={question.id === 'interpret' ? '기록에서 읽은 수치와 단위, 그렇게 판단한 이유를 적으세요.' :
              '바꿀 조건, 잴 값, 결과를 판별할 기준을 적으세요.'}
            value={answers[question.id]} onChange={e => {
              workbook.writeAnswer(lab.key, question.id, e.target.value);
              setDownloadNotice('');
            }}/>
          <div className={'lab-saving' + (snapshot.persistent ? '' : ' lab-temporary')} role="status">
            {snapshot.persistent ? '이 브라우저에 자동 저장' : '이 탭에 임시 저장 중 · 닫기 전에 답안 HTML을 받으세요.'}
          </div>
        </div>
        <div className="lab-export">
          <div><p className="lab-answer-count">전체 {answeredTotal} / {totalQuestions}문항 작성</p>
            <p className="lab-export-help">내려받은 HTML을 채팅에 첨부하고 “채점해줘”라고 하세요.</p></div>
          <button type="button" className="course-tool lab-download" onClick={exportWorkbook}>채점용 HTML 받기</button>
        </div>
        {downloadNotice && <p role="status" className="lab-download-notice">{downloadNotice}</p>}
      </section>
    </div>
  </main>;
}
