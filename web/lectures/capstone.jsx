import React from 'react';
import {LineChart} from '../lecture-ui.jsx';
import {SixScene} from './six-scene.jsx';
import task from './data/six-task.json';

const {direct,detour,pickPlace}=task.scenarios;
const {validation}=task;
const phases={
  open:'그리퍼 열기', approach:'물체 접근', close:'그리퍼 닫기', attach:'강체 부착',
  lift:'들어 올리기', transfer:'장애물 위 이동', lower:'놓을 위치로 하강',
  release:'부착 해제', retreat:'TCP 후퇴',
};
const trajectory=(scenario,kind,name,mode='desired')=>({
  kind,name,points:scenario.frames.map(frame=>frame[mode].positionM),
});
const detourPlan=trajectory(detour,'plan','우회 계획');
const directPlan=trajectory(direct,'direct','직선 계획');
const detourActual=trajectory(detour,'actual','MuJoCo 실제','actual');
const pickPlan=trajectory(pickPlace,'plan','TCP 계획');
const pickActual=trajectory(pickPlace,'actual','MuJoCo 실제','actual');
const routes={direct,detour};
const names={direct:'직선',detour:'우회'};
const common={
  obstacle:task.obstacle,
  cargo:task.cargo,
  gripper:task.model.gripper,
  linkRadii:task.model.geomRadiiM,
  jointIndices:[0,1,2,3,4,5],
  armEnvelope:[direct,detour,pickPlace].flatMap(scenario=>scenario.frames.flatMap(frame=>frame.desired.pointsM)),
};
const mm=value=>value == null ? '—' : `${(value*1000).toFixed(1)} mm`;
const deg=value=>value == null ? '—' : `${(value*180/Math.PI).toFixed(2)}°`;
const time=value=>`${value.toFixed(2)} s`;
const signedMM=value=>value == null ? '—' : `${value<0 ? '−' : '+'}${Math.abs(value*1000).toFixed(1)} mm`;

function sample(scenario, timeS) {
  const {frames}=scenario;
  let low=0;
  let high=frames.length-1;
  while (low<high) {
    const middle=Math.ceil((low+high)/2);
    if (frames[middle].tS<=timeS+1e-8) low=middle;
    else high=middle-1;
  }
  return {frame:frames[low],index:low};
}

function timeline(...scenarios) {
  // A route pair shares one normalized scrubber even when physical durations differ.
  const end = scenarios.length===1 ? scenarios[0].frames.at(-1).tS : 100;
  return {
    control:{key:'t',label:scenarios.length===1 ? '시간' : '경로 진행률',initial:0,
      min:0,max:end,step:scenarios.length===1 ? .01 : 1,unit:scenarios.length===1 ? 's' : '%'},
    motion:{key:'t',from:0,to:end,seconds:scenarios.length===1 ? end : 4},
  };
}

const orientationTime=timeline(detour);
const planningTime=timeline(direct,detour);
const trackingTime=timeline(detour);
const pickTime=timeline(pickPlace);
pickTime.control.stops = ['approach', 'attach', 'transfer', 'release', 'retreat'].map(phase => {
  const frame = pickPlace.frames.find(sample => sample.phase === phase);
  return {label:phases[phase], value:frame.tS};
});

function OrientationVisual({data}) {
  return <SixScene {...common} frame={data.frame} paths={orientationPaths}
    label="고정 자세 추종 · IK" reference={data.frame.desired.quatWxyz}/>;
}

const orientationPaths=[detourPlan];
const routePaths=[directPlan,detourPlan];
const trackingPaths=[detourPlan,detourActual];
const pickPaths=[pickPlan,pickActual];

function RouteVisual({data}) {
  return <SixScene {...common} frame={data.frame} paths={routePaths}
    label={`${names[data.route]} 계획 자세`} highlight={data.clearance<=0} />;
}

const trackingSeries = {
  clearance:{
    yLabel:'장애물 간격 (mm)',
    series:[
      {name:'계획 팔·그리퍼',color:'#9ac5ff',dash:true,
        points:detour.frames.map(frame=>[frame.tS,frame.planClearanceM*1000])},
      {name:'실제 팔·그리퍼',color:'#8be9cb',
        points:detour.frames.map(frame=>[frame.tS,frame.actualArmClearanceM*1000])},
    ],
  },
  position:{
    yLabel:'TCP 위치 오차 (mm)',
    series:[{name:'계획–실제 위치 오차',color:'#8be9cb',
      points:detour.frames.map(frame=>[frame.tS,frame.positionErrorM*1000])}],
  },
  orientation:{
    yLabel:'TCP 회전 오차 (°)',
    series:[{name:'계획–실제 회전 오차',color:'#8be9cb',
      points:detour.frames.map(frame=>[frame.tS,frame.orientationErrorRad*180/Math.PI])}],
  },
};

function TrackingVisual({values,data}) {
  if(values.view==='scene') return <SixScene {...common} frame={data.frame} paths={trackingPaths}
    label="MuJoCo 실제 자세" showActual trajectoryProgress={data.index+1} highlight={data.clearance<=0}/>;
  return <LineChart {...trackingSeries[values.view]} xLabel="시간 (s)" cursor={data.frame.tS}/>;
}

function PickVisual({data}) {
  return <SixScene {...common} frame={data.frame} paths={pickPaths} showActual showCargo
    label={`${data.phase} · ${time(data.frame.tS)}`}
    trajectoryProgress={data.index+1} highlight={data.clearance<=0}/>;
}

const planClearance=frame=>frame.planClearanceM;
const actualClearance=frame=>frame.actualArmClearanceM;
const cargoClearance=frame=>frame.cargoClearanceM;
const taskChecks=[
  ['계획 팔·그리퍼 최소 간격','minPlanClearanceM',signedMM],
  ['실제 팔·그리퍼 최소 간격','minActualArmClearanceM',signedMM],
  ['계획 운반물 최소 간격','minPlanCargoClearanceM',signedMM],
  ['실제 운반물 최소 간격','minCargoClearanceM',signedMM],
  ['최대 TCP 위치 오차','maxPositionErrorM',mm],
  ['최대 TCP 회전 오차','maxOrientationErrorRad',deg],
  ['물체 배치 오차','cargoPlacementErrorM',mm],
];

const modelChecks=[
  ['계획 비인접 부품 간격','minPlanSelfClearanceM',signedMM],
  ['실제 비인접 부품 간격','minActualSelfClearanceM',signedMM],
  ['계획 바닥 간격','minPlanFloorClearanceM',signedMM],
  ['실제 바닥 간격','minActualFloorClearanceM',signedMM],
  ['관절 한계까지 최소 각도','minJointMarginRad',deg],
  ['실제 최대 모터 토크','maxAppliedTorqueNm',value=>value == null ? '—' : value.toFixed(2)+' N·m'],
];

function CheckVisual({values}) {
  const comparisons=values.report==='task' ? taskChecks : modelChecks;
  return <div className="six-checks">
    <table aria-label="직선, 우회, 운반에서 기록한 검증 지표">
      <thead><tr><th scope="col">검증 지표</th><th scope="col">직선</th><th scope="col">우회</th><th scope="col">운반</th></tr></thead>
      <tbody>{comparisons.map(([label,metric,format])=>
        <tr key={label}><th scope="row">{label}</th>
          {[direct,detour,pickPlace].map((scenario,i)=>{
            const value=scenario.metrics[metric];
            return <td key={i} className={value<0?'negative':undefined}>{format(value)}</td>;
          })}</tr>)}
      </tbody>
    </table>
  </div>;
}

export default [
  {
    id:'six-fixed-tool',
    title:'공구 방향을 유지하는 6축 경로',
    lead:'TCP의 세 축을 따라가 보세요. 장애물 위로 올라가는 중간 자세에서도 빨간 X축은 어디를 향하나요?',
    figure:'우회 경로를 따라 움직이는 TCP 좌표계',
    reading: "이 실습은 집게가 달린 MuJoCo 6축 팔을 씁니다. 변환행렬의 오른쪽 열 p(t)는 움직이고 왼쪽 위 회전행렬은 일정합니다.",
    math:String.raw`{}^{0}T_{\mathrm{TCP}}(t)=\begin{bmatrix}R_y(\pi/2)&p(t)\\0&1\end{bmatrix}`,
    code:'for p in waypoints:\n    T[:3, 3] = p\n    q_seed = solve_ik(T, q_seed)',
    controls:[orientationTime.control],
    motion:orientationTime.motion,
    compute(values) {
      const {frame}=sample(detour,values.t);
      return {
        frame,
        metrics:[
          ['TCP 목표 높이',mm(frame.desired.positionM[2])],
          ['IK 위치 잔차',mm(frame.desired.ikPositionErrorM)],
          ['IK 회전 잔차',deg(frame.desired.ikOrientationErrorRad)],
        ],
        note:'목표 회전은 월드 Y축 기준 +90°입니다. TCP의 +X가 아래를 향하도록 경로의 각 점에서 IK를 풉니다.',
      };
    },
    Visual:OrientationVisual,
  },
  {
    id:'six-direct-detour',
    title:'같은 시작점과 끝점, 다른 충돌 결과',
    lead:'직선을 재생해 장애물에서 멈춰 보세요. 시작·끝 자세가 같은 우회 경로로 바꾸면 로봇팔과 장애물 사이에 얼마나 여유가 생기나요?',
    figure:'직선 경로와 상부 우회 경로의 겹쳐 보기',
    reading: "s가 0이면 출발점, 1이면 목표점입니다. 두 경로 모두 같은 공구 방향으로 같은 양 끝 자세를 잇습니다.",
    math:String.raw`p_{\mathrm{line}}(s)=(1-s)p_s+sp_g,\quad 0\le s\le1`,
    code:'p_line = (1 - s) * start + s * goal\nq = solve_ik(pose(p_line, R_fixed), q_seed)\nclearance = min(link_distance(q, obstacle))',
    controls:[
      {key:'route',label:'경로',initial:'direct',options:[['direct','직선'],['detour','상부 우회']]},
      planningTime.control,
    ],
    motion:planningTime.motion,
    compute(values) {
      const scenario=routes[values.route];
      const {frame}=sample(scenario,scenario.frames.at(-1).tS*values.t/100);
      const clearance=planClearance(frame);
      return {
        frame,route:values.route,clearance,
        metrics:[
          ['샘플 시각',time(frame.tS)],
          ['현재 계획 간격',signedMM(clearance)],
          ['경로 최소 간격',signedMM(scenario.metrics.minPlanClearanceM)],
        ],
        note:clearance<=0
          ? '직선 경로에서 가장 먼저 닿는 부품은 왼쪽 집게입니다. 2 ms 간격으로 검사했을 때 첫 접촉은 '+direct.metrics.firstPlanCollision.timeS.toFixed(3)+'초였습니다.'
          : '간격은 로봇팔 형상과 장애물 사이에서 잽니다. 현재 자세가 통과해도 전체 경로의 최소 간격을 확인하세요.',
      };
    },
    Visual:RouteVisual,
  },
  {
    id:'six-mujoco-tracking',
    title:'우회 도중의 TCP 추종 오차',
    lead:'우회 계획을 관절 목표로 주고 MuJoCo에서 실행했습니다. 3D에서 두 TCP를 비교하고 오차 그래프에서 차이가 큰 시각을 찾아보세요.',
    figure:'동일 샘플의 로봇 자세와 추종 오차',
    reading: "식의 두 q는 실제·계획 방향의 단위 쿼터니언입니다. 내적의 절댓값을 쓰면 q와 −q가 같은 회전을 가리키는 성질을 반영합니다.",
    math:String.raw`\begin{aligned}e_p&=\lVert p_a-p_d\rVert_2\\e_R&=2\cos^{-1}(|q_a^\top q_d|)\end{aligned}`,
    code:'e_p = np.linalg.norm(p_actual - p_plan)\ndot = abs(np.dot(q_actual, q_plan))\ne_R = 2 * np.arccos(np.clip(dot, 0, 1))',
    controls:[
      trackingTime.control,
      {key:'view',label:'보기',initial:'scene',options:[['scene','3D 경로'],['position','위치 오차'],['orientation','회전 오차'],['clearance','장애물 간격']]},
    ],
    motion:trackingTime.motion,
    compute(values) {
      const {frame,index}=sample(detour,values.t);
      const clearance=actualClearance(frame);
      return {
        frame,index,clearance,
        metrics:[
          ['TCP 위치 오차',mm(frame.positionErrorM)],
          ['TCP 회전 오차',deg(frame.orientationErrorRad)],
          ['실제 팔 간격',signedMM(clearance)],
        ],
        note:'점선은 계획 TCP 경로입니다. 실선은 선택한 시각까지 실제 TCP가 지나간 경로이고, 간격은 실제 관절 자세로 계산합니다.',
      };
    },
    Visual:TrackingVisual,
  },
  {
    id:'six-pick-place',
    title:'물체를 집고 옮긴 뒤 놓는 순서',
    lead:'접근부터 후퇴까지 재생하세요. 그리퍼를 닫은 뒤 물체가 팔과 함께 움직이기 시작하는 시각과, 풀어 준 뒤 물체가 남는 위치를 보세요.',
    figure:'6축 집게와 운반물의 이동 경로',
    reading: "집는 순간에 TCP 기준 물체 자세를 저장합니다. 운반 중에는 실제 TCP 변환에 이 상대변환을 곱합니다.",
    math:String.raw`{}^0T_{\mathrm{obj}}(t)={}^0T_{\mathrm{TCP}}(t)\,{}^{\mathrm{TCP}}T_{\mathrm{obj}}`,
    code:'if just_attached:\n    T_rel = np.linalg.inv(T_tcp) @ T_obj\nif attached:\n    T_obj = T_tcp @ T_rel',
    controls:[pickTime.control],
    motion:pickTime.motion,
    compute(values) {
      const {frame,index}=sample(pickPlace,values.t);
      const phase=phases[frame.phase] ?? frame.phase;
      const clearance=frame.clearanceM;
      return {
        frame,index,phase,clearance,
        metrics:[
          ['작업 단계',phase],
          ['그리퍼 개구 폭',mm(frame.gripperOpeningM)],
          ['운반물 간격',signedMM(cargoClearance(frame))],
        ],
        note:frame.cargo.attached
          ? '표의 간격은 상자 전체를 감싸는 구에서 장애물까지 잰 거리입니다. 집게가 물체를 미끄러짐 없이 잡고 있다고 가정합니다.'
          : ['release','retreat'].includes(frame.phase)
            ? '해제한 물체는 그 순간의 월드 자세를 유지합니다. TCP가 후퇴해도 상자 중심은 목표에서 '+(pickPlace.metrics.cargoPlacementErrorM*1000).toFixed(2)+' mm 떨어진 자리에 남습니다.'
            : '파란 원 위에 놓인 상자가 집을 물체입니다. 집게를 닫고 물체를 부착하는 순간부터 운반물 간격을 잽니다.',
      };
    },
    Visual:PickVisual,
  },
  {
    id:'six-clearance-check',
    title:'운반물을 포함한 통과 판정',
    lead:'직선·우회·운반의 최소 간격을 비교하세요. 실제 팔이 통과해도 들고 있는 물체가 모서리에 걸릴 수 있습니다.',
    figure:'전체 재생 기록에서 추린 간격과 추종 오차',
    reading: "요구 간격은 장애물 표면부터 잽니다. 여기에 운반물의 크기를 포함하면 빈 팔로 통과한 경로도 판정이 달라질 수 있습니다.",
    math:String.raw`\begin{aligned}d_{\min}&=\min_i\{d_{\mathrm{arm}}(t_i),d_{\mathrm{cargo}}(t_i)\}\\ d_{\min}&>d_{\mathrm{margin}}\end{aligned}`,
    code:'gap_ok = min(arm_min, cargo_min) > margin\ntrack_ok = pos_max <= pos_tol and rot_max <= rot_tol\nmodel_ok = min(self_min, floor_min) > 0 and limits_ok\npassed = all([gap_ok, track_ok, model_ok, placed])',
    controls:[{key:'report',label:'검사 항목',initial:'task',options:[['task','장애물과 작업 오차'],['model','자체 충돌·바닥·관절 한계']]},
      {key:'margin',label:'장애물에 요구할 간격',initial:10,min:0,max:60,step:1,unit:'mm'}],
    compute(values) {
      const minimumGap=pickPlace.metrics.minActualClearanceM;
      const {maxPositionErrorM,maxOrientationErrorRad,cargoPlacementErrorM}=pickPlace.metrics;
      const trackingPass=maxPositionErrorM<=validation.trackingPositionBoundM
        && maxOrientationErrorRad<=validation.trackingOrientationBoundRad;
      const placementPass=cargoPlacementErrorM<=validation.cargoPlacementBoundM;
      const m=pickPlace.metrics;
      const modelPass=m.minActualSelfClearanceM>0 && m.minActualFloorClearanceM>0
        && m.minJointMarginRad>=validation.minimumJointMarginRad && m.maxAppliedTorqueNm<=30;
      const passes=minimumGap*1000>values.margin && trackingPass && placementPass && modelPass;
      return {
        metrics:[
          ['운반 최소 간격',signedMM(minimumGap)],
          ['허용 TCP 오차',`${mm(validation.trackingPositionBoundM)} / ${deg(validation.trackingOrientationBoundRad)}`],
          ['운반 판정',passes ? '충족' : '미달'],
        ],
        note:values.report==='model'
          ? '2 ms마다 비인접 부품 14쌍과 바닥을 검사했습니다. 운반 중에는 물체의 외접구도 바닥 검사에 포함합니다. 관절 여유 기준은 '+deg(validation.minimumJointMarginRad)+', 모터 한계는 30 N·m입니다.'
          : '직선은 계획에서 충돌해 실행 기록이 없습니다. 운반에서는 2 ms마다 간격과 TCP 오차를 검사하고 놓은 위치의 오차를 '+mm(validation.cargoPlacementBoundM)+'까지 허용합니다.',
      };
    },
    Visual:CheckVisual,
  },
];
