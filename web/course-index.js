import frames from './lectures/frames.jsx';
import inverse from './lectures/inverse.jsx';
import dynamics from './lectures/dynamics.jsx';
import servo from './lectures/servo.jsx';
import sensors from './lectures/sensors.jsx';
import pose from './lectures/pose.jsx';
import paths from './lectures/paths.jsx';
import planning from './lectures/planning.jsx';
import capstone from './lectures/capstone.jsx';
import payload from './lectures/payload.jsx';
import camera from './lectures/camera.jsx';
import delay from './lectures/delay.jsx';
import contact from './lectures/contact.jsx';
import imitation from './lectures/imitation.jsx';
import policy from './lectures/policy.jsx';
import mechanicsLabs from './fieldwork/mechanics.js';
import motionLabs from './fieldwork/motion.js';
import appliedLabs from './fieldwork/applied.js';
import learningLabs from './fieldwork/learning.js';

const syllabus = [
  {key: 'fk', title: '순기구학', bridge: '로봇에게 위치를 시키려면 먼저 지금 손끝이 어디 있는지 계산할 수 있어야 합니다.', subject: '관절각으로 공구 끝의 위치를 구해 작업대에서 잰 위치와 대조합니다.', pages: frames},
  {key: 'ik', title: '역기구학', bridge: '1단원은 관절각에서 위치를 구했습니다. 이제 위치에서 관절각을 거꾸로 구합니다.', subject: '집을 위치를 관절 목표각으로 바꾸고, 그 자리에서 다음 동작까지 이어갈 수 있는 자세를 고릅니다.', pages: inverse},
  {key: 'dynamics', title: '관절 동역학', bridge: '목표각을 구했으니, 그 각도까지 가고 버티는 데 필요한 힘을 구합니다.', subject: '물체를 들고 멈출 때와 팔을 가속할 때, 각 모터와 감속기에 필요한 토크를 구합니다.', pages: dynamics},
  {key: 'servo', title: '토크 제어', bridge: '필요한 토크를 알았으니, 어긋난 만큼 고쳐 가며 목표각에 세웁니다.', subject: '목표각에 도착해 멈추도록 하중을 버티는 토크와 오차를 줄이는 토크를 조합합니다.', pages: servo},
  {key: 'sensors', title: '센서와 상태 추정', bridge: '4단원의 제어는 각도와 속도를 안다고 가정했습니다. 그 값을 어떻게 얻는지 봅니다.', subject: '엔코더값에서 제어에 쓸 관절각과 속도를 얻고, 측정이 끊기거나 유격이 생겼을 때의 오차를 추정합니다.', pages: sensors},
  {key: 'pose', title: '6축 자세', bridge: '지금까지는 손끝의 위치만 맞췄습니다. 손목 세 축을 더해 방향까지 맞춥니다.', subject: '조립할 부품의 위치와 삽입 방향을 함께 지정해 여섯 관절의 자세를 구합니다.', pages: pose},
  {key: 'trajectory', title: '궤적 생성', bridge: '도착할 자세를 정했으니, 그 사이를 어떤 길로 몇 초에 갈지 정합니다.', subject: '두 작업점 사이에서 공구가 지날 경로와 관절 속도 한계를 만족하는 이동 시간을 정합니다.', pages: paths},
  {key: 'planning', title: '충돌과 경로 계획', bridge: '7단원의 길에는 장애물이 없었습니다. 이제 부딪히지 않는 길을 찾습니다.', subject: '로봇팔이 기둥 같은 장애물에 닿지 않도록 작업점 사이의 우회 경로를 찾습니다.', pages: planning},
  {key: 'pick-place', title: '6축 픽앤플레이스', bridge: '자세, 궤적, 충돌 검사를 한 번의 운반 작업으로 묶습니다.', subject: '공구 방향과 운반물의 크기를 고려해 집기부터 내려놓기까지 한 번의 운반 동작을 검증합니다.', pages: capstone},
  {key: 'payload', title: '운반물의 동역학', bridge: '9단원의 상자는 가벼웠습니다. 무거운 부품을 들면 무엇이 달라지는지 봅니다.', subject: '들고 가는 부품이 바뀌었을 때 같은 운반 경로에 필요한 모터 토크와 위치 오차를 비교합니다.', pages: payload},
  {key: 'camera', title: '카메라와 로봇 좌표 보정', bridge: '지금까지 상자의 위치는 주어져 있었습니다. 이제 카메라로 직접 찾습니다.', subject: '카메라가 본 물체를 로봇의 작업 좌표로 옮기고, 보정 오차까지 고려해 통과 간격을 정합니다.', pages: camera},
  {key: 'delay', title: '지연이 있는 피드백 제어', bridge: '카메라와 통신이 붙으면 값이 늦게 옵니다. 늦은 값이 제어를 어떻게 흔드는지 봅니다.', subject: '센서 표본이 늦게 들어오는 축에서 모터가 제때 제동하는지 확인합니다.', pages: delay},
  {key: 'contact', title: '접촉과 힘 제어', bridge: '여기까지는 닿지 않게 움직였습니다. 이제 일부러 닿고, 누르고, 끼웁니다.', subject: '부품을 놓치지 않게 쥐고, 표면을 누르고, 구멍에 끼울 때 힘을 다룹니다.', pages: contact},
  {key: 'imitation', title: '시연으로 배우는 정책', bridge: '13단원까지는 사람이 식을 세웠습니다. 식으로 쓰기 어려운 동작은 시연에서 배웁니다.', subject: '사람이 조종한 기록에서 행동을 배우고, 시연에 없던 자세와 여러 정답 앞에서 정책이 어떻게 움직이는지 봅니다.', pages: imitation},
  {key: 'vla', title: 'VLA와 월드-액션 모델', bridge: '14단원의 정책은 한 가지 일만 합니다. 말로 시키면 여러 일을 하는 큰 모델로 넓힙니다.', subject: '카메라와 지시에서 행동을 만드는 큰 모델을 관절 제어기에 잇고, 추론 지연과 성공률을 평가합니다.', pages: policy},
];

const labsByKey = new Map([...mechanicsLabs, ...motionLabs, ...appliedLabs, ...learningLabs].map(lab => [lab.key, lab]));
export const chapters = syllabus.map((chapter, index) => {
  const content = labsByKey.get(chapter.key);
  const review = chapter.pages.find(lesson => lesson.id === content.reviewId);
  const lab = {...content, chapterNumber: index + 1, chapterTitle: chapter.title, reviewTitle: review.title};
  const practical = {id: 'lab-' + chapter.key, lab, title: lab.title};
  return {...chapter, practical, pages: [...chapter.pages, practical]};
});
export const fieldLabs = chapters.map(chapter => chapter.practical.lab);
export const lessons = chapters.flatMap((chapter, chapterIndex) =>
  chapter.pages.map((lesson, pageIndex) => ({...lesson, chapter, chapterIndex, pageIndex})));
export const hrefFor = lesson => '#lesson/' + lesson.id;
export const pad = number => String(number).padStart(2, '0');
