import frames from './lectures/frames.jsx';
import inverse from './lectures/inverse.jsx';
import dynamics from './lectures/dynamics.jsx';
import servo from './lectures/servo.jsx';
import sensors from './lectures/sensors.jsx';
import pose from './lectures/pose.jsx';
import paths from './lectures/paths.jsx';
import planning from './lectures/planning.jsx';
import capstone from './lectures/capstone.jsx';

export const chapters = [
  {title: '순기구학', subject: '좌표계와 링크 변환', pages: frames},
  {title: '역기구학', subject: '두 해와 특이점', pages: inverse},
  {title: '관절 동역학', subject: '하중과 관성', pages: dynamics},
  {title: '토크 제어', subject: '중력 보상과 피드백', pages: servo},
  {title: '센서와 상태 추정', subject: '엔코더와 칼만 필터', pages: sensors},
  {title: '6축 자세', subject: '회전 오차와 자코비안', pages: pose},
  {title: '궤적 생성', subject: '공간 경로와 이동 시간', pages: paths},
  {title: '충돌과 경로 계획', subject: '링크 간격과 격자 탐색', pages: planning},
  {title: '6축 픽앤플레이스', subject: '우회 경로와 운반 검증', pages: capstone},
];

export const lessons = chapters.flatMap((chapter, chapterIndex) =>
  chapter.pages.map((lesson, pageIndex) => ({...lesson, chapter, chapterIndex, pageIndex})));
export const hrefFor = lesson => '#lesson/' + lesson.id;
export const pad = number => String(number).padStart(2, '0');
