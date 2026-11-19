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
import mechanicsLabs from './fieldwork/mechanics.js';
import motionLabs from './fieldwork/motion.js';
import appliedLabs from './fieldwork/applied.js';

const syllabus = [
  {key: 'fk', title: '순기구학', subject: '좌표계와 링크 변환', pages: frames},
  {key: 'ik', title: '역기구학', subject: '두 해와 특이점', pages: inverse},
  {key: 'dynamics', title: '관절 동역학', subject: '하중과 관성', pages: dynamics},
  {key: 'servo', title: '토크 제어', subject: '중력 보상과 피드백', pages: servo},
  {key: 'sensors', title: '센서와 상태 추정', subject: '엔코더와 칼만 필터', pages: sensors},
  {key: 'pose', title: '6축 자세', subject: '회전 오차와 자코비안', pages: pose},
  {key: 'trajectory', title: '궤적 생성', subject: '공간 경로와 이동 시간', pages: paths},
  {key: 'planning', title: '충돌과 경로 계획', subject: '링크 간격과 격자 탐색', pages: planning},
  {key: 'pick-place', title: '6축 픽앤플레이스', subject: '우회 경로와 운반 검증', pages: capstone},
  {key: 'payload', title: '운반물의 동역학', subject: '같은 경로, 다른 질량과 무게중심', pages: payload},
  {key: 'camera', title: '카메라와 로봇 좌표 보정', subject: '픽셀에서 장애물 간격까지', pages: camera},
  {key: 'delay', title: '지연이 있는 피드백 제어', subject: '엔코더 표본과 제동 시각', pages: delay},
];

const labsByKey = new Map([...mechanicsLabs, ...motionLabs, ...appliedLabs].map(lab => [lab.key, lab]));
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
