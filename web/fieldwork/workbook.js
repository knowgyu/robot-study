const STORAGE_PREFIX = 'robot-study:fieldwork:v1:'

export function createWorkbook(labs, storage) {
  const fields = new Map()
  const values = new Map()
  const pending = new Map()
  const listeners = new Set()
  let snapshot
  let readAvailable = false

  const fieldKey = (labKey, kind, id) => STORAGE_PREFIX + JSON.stringify([labKey, kind, id])
  const indexField = (labKey, kind, id) => {
    const key = fieldKey(labKey, kind, id)
    fields.set(key, kind)
    return key
  }
  const indexedLabs = labs.map(lab => ({
    key: lab.key,
    answers: lab.questions.map(({ id }) => [id, indexField(lab.key, 'answer', id)]),
    rows: lab.record.rows.map((_, index) => indexField(lab.key, 'row', index)),
  }))

  function publish() {
    const answers = Object.fromEntries(indexedLabs.map(lab => [lab.key, Object.fromEntries(
      lab.answers.map(([id, key]) => [id, values.get(key) ?? '']),
    )]))
    const observed = Object.fromEntries(indexedLabs.map(lab => [lab.key,
      lab.rows.flatMap((key, index) => values.get(key) === '1' ? [index] : []),
    ]))
    const next = { answers, observed, persistent: readAvailable && pending.size === 0 }
    if (JSON.stringify(snapshot) === JSON.stringify(next)) return
    snapshot = next
    for (const listener of listeners) listener()
  }

  function flushPending() {
    if (!storage) return
    for (const [key, value] of pending) {
      try {
        storage.setItem(key, value)
        pending.delete(key)
      } catch {
        // Keep the current tab's value until a later write succeeds.
      }
    }
  }

  function refresh() {
    if (storage) {
      try {
        const stored = new Map()
        for (const [key, kind] of fields) {
          const value = storage.getItem(key)
          if (typeof value === 'string' && (kind === 'answer' || value === '1')) {
            stored.set(key, value)
          }
        }
        values.clear()
        for (const [key, value] of stored) values.set(key, value)
        for (const [key, value] of pending) values.set(key, value)
        readAvailable = true
      } catch {
        readAvailable = false
      }
      flushPending()
    }
    publish()
    return snapshot
  }

  function update(key, value) {
    if (!fields.has(key)) return
    // Save even when the visible value matches. A different tab may have changed it.
    values.set(key, value)
    pending.set(key, value)
  }

  refresh()

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    writeAnswer(labKey, qid, value) {
      if (typeof labKey !== 'string' || typeof qid !== 'string' || typeof value !== 'string') return
      update(fieldKey(labKey, 'answer', qid), value)
      flushPending()
      publish()
    },
    observeRows(labKey, indices) {
      if (typeof labKey !== 'string' || !Array.isArray(indices)) return
      for (const index of indices) {
        if (Number.isInteger(index)) update(fieldKey(labKey, 'row', index), '1')
      }
      flushPending()
      publish()
    },
    syncStorageEvent(event) {
      if (!storage || !event || (event.storageArea && event.storageArea !== storage)) return
      if (event.key === null || fields.has(event.key)) refresh()
    },
    refresh,
  }
}

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '\r': '&#13;' }
const escapeHtml = value => String(value ?? '').replace(/[&<>"'\r]/g, character => HTML_ENTITIES[character])
const maxPoints = question => question.criteria.reduce((sum, criterion) => sum + criterion.points, 0)
const answerFor = (snapshot, lab, question) => snapshot.answers?.[lab.key]?.[question.id] ?? ''

export function renderGradingHtml(labs, snapshot, exportedAtIso) {
  let totalQuestions = 0
  let answeredQuestions = 0
  let totalPoints = 0
  let answeredPoints = 0
  const answeredChapters = []

  const labsHtml = labs.map((lab, labIndex) => {
    const chapter = [lab.chapterNumber == null ? '' : `${lab.chapterNumber}장`, lab.chapterTitle].filter(Boolean).join(' · ')
    const labAnchor = `lab-${labIndex + 1}`
    const answeredBeforeLab = answeredQuestions
    const observed = new Set(snapshot.observed?.[lab.key] ?? [])
    const questions = lab.questions.map((question, questionIndex) => {
      const answer = answerFor(snapshot, lab, question)
      const answered = answer.trim().length > 0
      const points = maxPoints(question)
      totalQuestions += 1
      totalPoints += points
      if (answered) {
        answeredQuestions += 1
        answeredPoints += points
      }

      return `<section class="question" id="lab-${labIndex + 1}-question-${questionIndex + 1}" data-question-id="${escapeHtml(question.id)}" data-status="${answered ? 'answered' : 'unanswered'}">
  <h3>문항 ${questionIndex + 1} · ${answered ? '응답 완료' : '미응답'} · ${escapeHtml(points)}점</h3>
  <p class="prompt">${escapeHtml(question.prompt)}</p>
  ${question.focus ? `<p>확인할 내용 · ${escapeHtml(question.focus)}</p>` : ''}
  <h4>작성한 답변</h4>
  ${answered ? `<div class="response">${escapeHtml(answer)}</div>` : '<p class="empty">작성한 답변이 없습니다.</p>'}
  ${answered ? `<h4>채점 기준</h4>
  <ul>${question.criteria.map(criterion => `<li><strong>${escapeHtml(criterion.points)}점</strong> · ${escapeHtml(criterion.check)}</li>`).join('')}</ul>` : ''}
</section>`
    }).join('\n')

    if (answeredQuestions > answeredBeforeLab) {
      answeredChapters.push(`<li><a href="#${labAnchor}">${escapeHtml(chapter || lab.title)}</a> · ${answeredQuestions - answeredBeforeLab}/${lab.questions.length}문항 응답</li>`)
    }
    const equipment = Array.isArray(lab.equipment)
      ? `<ul>${lab.equipment.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
      : `<p>${escapeHtml(lab.equipment)}</p>`
    const rows = lab.record.rows.map((row, index) => `<tr data-observed="${observed.has(index)}"><th scope="row">${index + 1}</th>${row.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}<td>${observed.has(index) ? '관찰 기록됨' : '미관찰'}</td></tr>`).join('\n')

    return `<section class="lab" aria-labelledby="${labAnchor}" data-lab-key="${escapeHtml(lab.key)}">
  ${chapter ? `<p class="chapter">${escapeHtml(chapter)}</p>` : ''}
  <h2 id="${labAnchor}">${escapeHtml(lab.title)}</h2>
  ${lab.reviewTitle ? `<p>다시 볼 강의 · ${escapeHtml(lab.reviewTitle)}</p>` : ''}
  <h3>실습 목표</h3>
  <p>${escapeHtml(lab.objective)}</p>
  <h3>실습 장비</h3>
  ${equipment}
  <h3>실습 절차</h3>
  <ol>${lab.steps.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol>
  <div class="table-scroll"><table>
    <caption>${escapeHtml(lab.record.caption)}</caption>
    <thead><tr><th scope="col">행</th>${lab.record.columns.map(column => `<th scope="col">${escapeHtml(column)}</th>`).join('')}<th scope="col">관찰 상태</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>
  ${lab.record.note ? `<p>${escapeHtml(lab.record.note)}</p>` : ''}
  ${questions}
</section>`
  }).join('\n')

  const coverage = `${answeredQuestions}/${totalQuestions}문항 응답`
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robot-study-fieldwork-schema" content="1">
<title>로봇 실습 채점용 기록</title>
<style>
  :root { color-scheme: light; font-family: system-ui, sans-serif; line-height: 1.65; color: #1b2631; background: #f2f5f7; }
  body { max-width: 60rem; margin: 2rem auto; padding: 0 1.25rem; }
  header, .answered-index, .grading, .lab { background: #fff; border: 1px solid #d4dfe7; border-radius: .65rem; padding: 1.2rem 1.65rem; margin-block: 1rem; }
  h1, h2, h3, h4, p, ol, ul { margin-block: .35em .65em; }
  h1, h2, h3, h4 { line-height: 1.3; }
  p, li, td, th, .response { overflow-wrap: anywhere; }
  .chapter, .empty { color: #455a6b; }
  .question { border-top: 1px solid #d4dfe7; padding-top: 1rem; margin-top: 1.25rem; }
  .response { white-space: pre-wrap; background: #f4f7fa; border: 1px solid #d4dfe7; border-radius: .3rem; padding: .65rem .85rem; margin-bottom: .8rem; }
  .table-scroll { overflow-x: auto; margin-block: 1rem; }
  table { width: 100%; border-collapse: collapse; }
  caption { text-align: left; font-weight: 700; margin-bottom: .45rem; }
  th, td { padding: .45rem; border: 1px solid #d4dfe7; text-align: left; }
  thead th { background: #eaf0f6; }
  @media (max-width: 35rem) { body { margin: .75rem auto; padding: 0 .75rem; } header, .answered-index, .grading, .lab { padding: 1rem; } }
  @media print { :root { background: #fff; } body { max-width: none; margin: 0; padding: 0; } header, .answered-index, .grading, .lab { border: 0; padding: 0; } h2, h3, h4 { break-after: avoid; } thead { display: table-header-group; } tr { break-inside: avoid; } }
</style>
</head>
<body>
<header>
  <h1>로봇 실습 채점용 기록</h1>
  <p>측정 표는 강의 시뮬레이션과 교육용 모의 기록을 사용합니다. 관찰 상태는 학습자가 화면에서 확인한 조건을 나타냅니다.</p>
  <p><strong>${coverage}</strong> · 미응답 ${totalQuestions - answeredQuestions}문항</p>
  <p>응답 문항 만점 ${answeredPoints}점 · 전체 문항 만점 ${totalPoints}점</p>
  <p>내보낸 시각 <time datetime="${escapeHtml(exportedAtIso)}">${escapeHtml(exportedAtIso)}</time></p>
</header>
<main>
  ${answeredChapters.length ? `<nav class="answered-index" aria-labelledby="answered-chapters">
    <h2 id="answered-chapters">답변을 작성한 장</h2>
    <ul>${answeredChapters.join('\n')}</ul>
  </nav>` : ''}
  <section class="grading" aria-labelledby="grading">
    <h2 id="grading">채점 방법</h2>
    <ol>
      <li>문항별로 각 채점 기준에 배점을 적용하고, 설명이 일부만 충족하면 기준별 배점 안에서 부분점수를 주세요. 같은 물리적 근거를 다른 방식으로 설명해도 인정하세요.</li>
      <li>답변에서 점수를 뒷받침하는 문구를 인용하세요. 빠진 근거나 잘못된 설명이 있으면 표의 값이나 모델을 들어 올바른 추론을 써 주세요. 표에 ‘미관찰’로 표시된 행은 학습자가 관찰했다고 가정하지 마세요.</li>
      <li>미응답 문항에는 ‘미응답’으로 표시하세요. 미완료 문항 수와 별도로, 응답 문항의 획득 점수와 응답 문항 만점, 전체 문항 만점을 각각 보고하세요.</li>
      <li>답변에서 확인한 학습자의 강점을 짧게 정리하고, 보완할 부분을 확인할 수 있는 다음 측정 한 가지를 제안하세요. 관련 실습에 ‘다시 볼 강의’가 있으면 강의 이름을 피드백에 써 주세요.</li>
    </ol>
  </section>
  ${labsHtml}
</main>
</body>
</html>`
}
