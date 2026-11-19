import assert from 'node:assert/strict'
import test from 'node:test'
import { createWorkbook, renderGradingHtml } from './workbook.js'

const labs = [{
  key: 'lab" onload="alert(1)',
  title: '바닥 <기준>',
  objective: '좌표 & 단위',
  equipment: ['로봇 팔', '30° 기준자'],
  chapterNumber: 1,
  chapterTitle: '기구학',
  steps: ['베이스를 90° 돌린다.'],
  record: { caption: '관찰량', columns: ['좌표'], rows: [['&x'], ['<y>']], note: '자세를 기록한다.' },
  questions: [
    { id: 'q" onmouseover="x', prompt: '왜 x < y인가요?', focus: '부호', criteria: [{ points: 2, check: '부호를 짚음' }] },
    { id: 'q2', prompt: '높이는?', criteria: [{ points: 1, check: '높이를 비교함' }] },
  ],
}]
const labKey = labs[0].key
const firstQuestion = labs[0].questions[0].id

function makeStorage() {
  const contents = new Map()
  return {
    contents,
    getItem: key => contents.get(key) ?? null,
    setItem: (key, value) => contents.set(key, value),
  }
}

test('saves answers verbatim and records distinct valid rows immediately', () => {
  const storage = makeStorage()
  const workbook = createWorkbook(labs, storage)
  const initial = workbook.getSnapshot()
  let emissions = 0
  const unsubscribe = workbook.subscribe(() => { emissions += 1 })
  workbook.refresh()
  workbook.writeAnswer(labKey, 'missing', 'unknown')
  workbook.writeAnswer(labKey, firstQuestion, undefined)
  assert.equal(workbook.getSnapshot(), initial)
  workbook.writeAnswer(labKey, firstQuestion, ' 첫 줄\n둘째 줄 ')
  workbook.observeRows(labKey, [1, -1, 2, 1, 0.5, '0', 0])
  const saved = workbook.getSnapshot()
  workbook.observeRows(labKey, [1])
  assert.equal(workbook.getSnapshot(), saved)
  assert.equal(emissions, 2)
  assert.deepEqual(createWorkbook(labs, storage).getSnapshot(), saved)
  assert.deepEqual(saved.observed[labKey], [0, 1])
  assert.equal(saved.answers[labKey][firstQuestion], ' 첫 줄\n둘째 줄 ')
  assert.equal(saved.persistent, true)
  unsubscribe()
  workbook.writeAnswer(labKey, firstQuestion, '')
  assert.equal(emissions, 2)
  assert.equal(createWorkbook(labs, storage).getSnapshot().answers[labKey][firstQuestion], '')
})

test('tabs can save distinct answers and observation rows before receiving events', () => {
  const storage = makeStorage()
  const first = createWorkbook(labs, storage)
  const second = createWorkbook(labs, storage)
  first.writeAnswer(labKey, firstQuestion, '첫째')
  second.writeAnswer(labKey, 'q2', '둘째')
  first.observeRows(labKey, [0])
  second.observeRows(labKey, [1])
  const [answerKey] = storage.contents.keys()
  assert.equal(first.refresh().answers[labKey].q2, '둘째')
  const event = { key: answerKey, storageArea: storage }
  first.syncStorageEvent(event)
  second.syncStorageEvent(event)
  assert.deepEqual(first.getSnapshot(), second.getSnapshot())
  assert.deepEqual(first.getSnapshot().answers[labKey], { [firstQuestion]: '첫째', q2: '둘째' })
  assert.deepEqual(second.getSnapshot().observed[labKey], [0, 1])
  storage.contents.clear()
  first.syncStorageEvent({ key: null, storageArea: makeStorage() })
  assert.equal(first.getSnapshot().answers[labKey].q2, '둘째')
  first.syncStorageEvent({ key: null, storageArea: storage })
  assert.equal(first.getSnapshot().answers[labKey].q2, '')
  assert.deepEqual(first.getSnapshot().observed[labKey], [])
})

test('read and quota failures keep local values and recovery merges other fields', () => {
  const storage = makeStorage()
  const offline = createWorkbook(labs, null)
  offline.writeAnswer(labKey, firstQuestion, '브라우저 메모리')
  offline.observeRows(labKey, [1])
  assert.equal(offline.getSnapshot().answers[labKey][firstQuestion], '브라우저 메모리')
  assert.deepEqual(offline.getSnapshot().observed[labKey], [1])
  assert.equal(offline.getSnapshot().persistent, false)

  let readable = false
  let writable = false
  const restricted = {
    getItem(key) {
      if (!readable) throw new Error('blocked')
      return storage.getItem(key)
    },
    setItem(key, value) {
      if (!writable) throw new Error('quota')
      storage.setItem(key, value)
    },
  }
  const first = createWorkbook(labs, restricted)
  first.writeAnswer(labKey, firstQuestion, '기록')
  first.observeRows(labKey, [0])
  const second = createWorkbook(labs, storage)
  second.writeAnswer(labKey, 'q2', '다른 탭')
  second.observeRows(labKey, [1])
  readable = true
  assert.equal(first.refresh().persistent, false)
  assert.deepEqual(first.getSnapshot().observed[labKey], [0, 1])
  assert.deepEqual(first.getSnapshot().answers[labKey], { [firstQuestion]: '기록', q2: '다른 탭' })
  writable = true
  assert.equal(first.refresh().persistent, true)
  assert.deepEqual(first.getSnapshot(), createWorkbook(labs, storage).getSnapshot())
  readable = false
  assert.equal(first.refresh().persistent, false)
  assert.equal(first.getSnapshot().answers[labKey].q2, '다른 탭')
})

test('static Korean grading HTML safely preserves answers and shows partial coverage', () => {
  const workbook = createWorkbook(labs, null)
  workbook.writeAnswer(labKey, firstQuestion, '  <script>alert("x")</script>\n& \'둘째\'')
  workbook.writeAnswer(labKey, 'q2', '\n  ')
  workbook.observeRows(labKey, [0])
  const html = renderGradingHtml(labs, workbook.getSnapshot(), '2026-11-20T00:00:00Z" onclick="x')
  assert.match(html, /<html lang="ko">/)
  assert.match(html, /robot-study-fieldwork-schema" content="1"/)
  assert.match(html, /1\/2문항 응답.*미응답 1문항/)
  assert.match(html, /응답 문항 만점 2점 · 전체 문항 만점 3점/)
  assert.match(html, /datetime="2026-11-20T00:00:00Z&quot; onclick=&quot;x"/)
  assert.match(html, /data-lab-key="lab&quot; onload=&quot;alert\(1\)"/)
  assert.match(html, /data-question-id="q&quot; onmouseover=&quot;x" data-status="answered"/)
  assert.match(html, /data-status="unanswered"/)
  assert.match(html, /작성한 답변이 없습니다/)
  assert.match(html, /<div class="response">  &lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;\n&amp; &#39;둘째&#39;<\/div>/)
  assert.match(html, /white-space: pre-wrap/)
  assert.match(html, /<h2[^>]*>바닥 &lt;기준&gt;<\/h2>/)
  assert.match(html, /좌표 &amp; 단위/)
  assert.match(html, /1장 · 기구학/)
  assert.match(html, /<li>로봇 팔<\/li>/)
  assert.match(html, /<li>베이스를 90° 돌린다.<\/li>/)
  assert.match(html, /<caption>관찰량<\/caption>/)
  assert.match(html, /data-observed="true".*&amp;x.*관찰 기록됨/)
  assert.match(html, /data-observed="false".*&lt;y&gt;.*미관찰/)
  assert.match(html, /왜 x &lt; y인가요\?/)
  assert.match(html, /<strong>2점<\/strong> · 부호를 짚음/)
  assert.match(html, /문항 2 · 미응답 · 1점/)
  assert.doesNotMatch(html, /높이를 비교함/)
  assert.doesNotMatch(html, /<script|<iframe|<link|<img|\bsrc=/)
})

test('partial export links to answered chapters and keeps unattempted criteria hidden', () => {
  const laterLab = {
    ...labs[0],
    key: 'calibration',
    chapterNumber: 12,
    chapterTitle: '좌표 맞추기',
    title: '카메라 보정',
    reviewTitle: '독립 <기준점>',
    questions: [{ id: 'fixture', prompt: '기준점을 어디에 놓을까요?', criteria: [{ points: 4, check: '작업 영역에 분산한다.' }] }],
  }
  const fullCourse = [...labs, laterLab]
  const workbook = createWorkbook(fullCourse, null)
  assert.doesNotMatch(renderGradingHtml(fullCourse, workbook.getSnapshot(), ''), /<nav class="answered-index"/)
  workbook.writeAnswer(laterLab.key, 'fixture', '  끝에서 잰다.\r\n  한 번 더 잰다.  ')
  const html = renderGradingHtml(fullCourse, workbook.getSnapshot(), '2026-11-20T00:00:00Z')
  assert.match(html, /1\/3문항 응답.*미응답 2문항/)
  assert.match(html, /<nav class="answered-index"[\s\S]*?<a href="#lab-2">12장 · 좌표 맞추기<\/a> · 1\/1문항 응답[\s\S]*?<\/nav>/)
  assert.doesNotMatch(html, /href="#lab-1"/)
  assert.match(html, /<h2 id="lab-2">카메라 보정<\/h2>/)
  assert.match(html, /다시 볼 강의 · 독립 &lt;기준점&gt;/)
  assert.match(html, /학습자의 강점.*다음 측정 한 가지/)
  assert.match(html, /<div class="response">  끝에서 잰다\.&#13;\n  한 번 더 잰다\.  <\/div>/)
  assert.match(html, /<strong>4점<\/strong> · 작업 영역에 분산한다\./)
  assert.match(html, /왜 x &lt; y인가요\?/)
  assert.doesNotMatch(html, /부호를 짚음|높이를 비교함/)
})
