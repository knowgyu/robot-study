import React from 'react';
import {LineChart} from '../lecture-ui.jsx';
import {SixScene} from './six-scene.jsx';
import {Split} from '../stage3d.jsx';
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
      {name:'계획 팔·그리퍼',color:'#7fb8ff',dash:true,
        points:detour.frames.map(frame=>[frame.tS,frame.planClearanceM*1000])},
      {name:'실제 팔·그리퍼',color:'#5fdcb0',
        points:detour.frames.map(frame=>[frame.tS,frame.actualArmClearanceM*1000])},
    ],
  },
  position:{
    yLabel:'TCP 위치 오차 (mm)',
    series:[{name:'계획–실제 위치 오차',color:'#5fdcb0',
      points:detour.frames.map(frame=>[frame.tS,frame.positionErrorM*1000])}],
  },
  orientation:{
    yLabel:'TCP 회전 오차 (°)',
    series:[{name:'계획–실제 회전 오차',color:'#5fdcb0',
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
const modelChecks=[
  ['계획 비인접 부품 간격','minPlanSelfClearanceM',signedMM],
  ['실제 비인접 부품 간격','minActualSelfClearanceM',signedMM],
  ['계획 바닥 간격','minPlanFloorClearanceM',signedMM],
  ['실제 바닥 간격','minActualFloorClearanceM',signedMM],
  ['관절 한계까지 최소 각도','minJointMarginRad',deg],
  ['실제 최대 모터 토크','maxAppliedTorqueNm',value=>value == null ? '—' : value.toFixed(2)+' N·m'],
];

const tightest=pickPlace.frames.filter(frame=>frame.cargoClearanceM!=null)
  .reduce((best,frame)=>frame.cargoClearanceM<best.cargoClearanceM ? frame : best);
const gaps=[['직선 · 팔',direct.metrics.minPlanClearanceM],['우회 · 팔',detour.metrics.minActualArmClearanceM],
  ['운반 · 팔',pickPlace.metrics.minActualArmClearanceM],['운반 · 상자',pickPlace.metrics.minCargoClearanceM]];

function GapBars({margin}) {
  const x=value=>118+1.5*(value+80);
  const limits=[['위치 오차',pickPlace.metrics.maxPositionErrorM*1000,validation.trackingPositionBoundM*1000,'mm'],
    ['회전 오차',deg(pickPlace.metrics.maxOrientationErrorRad),deg(validation.trackingOrientationBoundRad)],
    ['놓은 위치',pickPlace.metrics.cargoPlacementErrorM*1000,validation.cargoPlacementBoundM*1000,'mm']];
  return <svg viewBox="0 0 470 380" width="100%" height="100%" role="img" aria-label="경로별 최소 간격과 요구 간격" fontSize="15" fill="#b6b5b2">
    <text x="16" y="34" fill="#f5f4f1" fontWeight="650" fontSize="16">장애물까지 최소 간격 (mm)</text>
    <line x1={x(0)} x2={x(0)} y1="52" y2="232" stroke="#73726f"/>
    {gaps.map(([name,value],i)=>{
      const amount=value*1000,ok=amount>margin,y=62+43*i;
      return <g key={name}><text x="16" y={y+18} fill="#e2e1de">{name}</text>
        <rect x={Math.min(x(0),x(amount))} y={y} width={Math.abs(x(amount)-x(0))} height="25" rx="3" fill={ok ? '#5fdcb0' : '#ff9f6b'} opacity=".85"/>
        <text x={amount<0 ? x(0)-8 : x(amount)+9} y={y+18} textAnchor={amount<0 ? 'end' : undefined} fill={amount<0 ? '#1a1916' : ok ? '#5fdcb0' : '#ff9f6b'} fontWeight="650">{signedMM(value)}</text></g>;
    })}
    <line x1={x(margin)} x2={x(margin)} y1="48" y2="238" stroke="#f5f4f1" strokeWidth="2" strokeDasharray="5 4"/>
    <text x={x(margin)} y="256" fill="#f5f4f1" textAnchor="middle">요구 {margin} mm</text>
    <line x1="16" x2="454" y1="277" y2="277" stroke="#41403d"/>
    {limits.map(([name,value,bound,unit],i)=><g key={name}><text x="16" y={305+27*i} fill="#e2e1de">{name}</text>
      <text x="200" y={305+27*i} fill="#5fdcb0" fontWeight="650">{unit ? value.toFixed(1)+' '+unit : value}</text>
      <text x="454" y={305+27*i} textAnchor="end">허용 {unit ? bound.toFixed(1)+' '+unit : bound}</text></g>)}
  </svg>;
}

function CheckVisual({values}) {
  if(values.report==='task') return <Split ratio="1.1fr 1fr">
    <SixScene {...common} frame={tightest} paths={pickPaths} showActual showCargo highlight={tightest.cargoClearanceM*1000<=values.margin}
      label={`상자가 가장 가까운 순간 · ${time(tightest.tS)}`}/><GapBars margin={values.margin}/></Split>;
  return <div className="six-checks">
    <table aria-label="직선, 우회, 운반에서 기록한 검증 지표">
      <thead><tr><th scope="col">검증 지표</th><th scope="col">직선</th><th scope="col">우회</th><th scope="col">운반</th></tr></thead>
      <tbody>{modelChecks.map(([label,metric,format])=>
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
    purpose: '컵을 든 팔처럼, 옮기는 내내 공구 방향을 지켜야 하는 작업이 있습니다.',
    lead:'재생하며 빨간 X축을 따라가 보세요. 방향이 바뀌나요?',
    figure:'우회 경로를 따라 움직이는 TCP 좌표계',
    reading: '오른쪽 열 p(t)만 움직이고, 회전 부분은 그대로입니다.',
    field: 'MoveIt에서는 자세 제약(orientation constraint)으로 줍니다.',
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
        note:'경로의 모든 점에서 같은 방향으로 IK를 풉니다.',
      };
    },
    Visual:OrientationVisual,
  },
  {
    id:'six-direct-detour',
    title:'같은 시작점과 끝점, 다른 충돌 결과',
    purpose: '출발과 도착이 안전해도 중간에서 부딪힐 수 있습니다. 경로 전체를 검사합니다.',
    lead:'직선을 재생해 장애물에서 멈춰 보세요. 우회하면 여유가 얼마나 생기나요?',
    figure:'직선 경로와 상부 우회 경로의 겹쳐 보기',
    reading: 's가 0이면 출발, 1이면 도착입니다. 두 경로의 공구 방향은 같습니다.',
    field: '검사 간격이 넓으면 얇은 장애물을 건너뜁니다.',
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
          ? '왼쪽 집게가 '+direct.metrics.firstPlanCollision.timeS.toFixed(2)+'초에 가장 먼저 닿습니다.'
          : '지금 괜찮아도 경로의 최소 간격으로 판정하세요.',
      };
    },
    Visual:RouteVisual,
  },
  {
    id:'six-mujoco-tracking',
    title:'우회 도중의 TCP 추종 오차',
    purpose: '계획이 안전해도 모터가 못 따라가면 부딪힙니다. 계획과 실제를 같은 시각에 비교합니다.',
    lead:'보기를 위치 오차로 바꿔 보세요. 어느 구간에서 커지나요?',
    figure:'동일 샘플의 로봇 자세와 추종 오차',
    reading: 'pₐ, qₐ는 실제, p_d, q_d는 계획의 위치와 방향입니다.',
    field: '실제 로봇에서는 추종 오차가 한계를 넘으면 정지하게 둡니다.',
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
        note:'점선은 계획, 실선은 실제로 지나온 길입니다.',
      };
    },
    Visual:TrackingVisual,
  },
  {
    id:'six-pick-place',
    title:'물체를 집고 옮긴 뒤 놓는 순서',
    purpose: '집고, 옮기고, 놓는 명령은 순서가 어긋나면 물체를 떨어뜨립니다.',
    lead:'재생해 보세요. 물체는 언제부터 팔과 함께 움직이나요?',
    figure:'6축 집게와 운반물의 이동 경로',
    reading: '집는 순간 공구에서 본 물체의 자세를 저장하고, 옮기는 동안 그대로 곱합니다.',
    field: '집은 뒤에는 폭이나 전류로 실제로 잡았는지 확인하고 출발합니다.',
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
          ? '간격은 상자를 감싸는 구에서 잽니다. 집게는 미끄러지지 않는다고 가정합니다.'
          : ['release','retreat'].includes(frame.phase)
            ? '놓은 상자는 그 자리에 남습니다. 목표에서 '+(pickPlace.metrics.cargoPlacementErrorM*1000).toFixed(2)+' mm 떨어졌습니다.'
            : '파란 원 위의 상자를 집습니다. 부착한 뒤부터 상자 간격을 잽니다.',
      };
    },
    Visual:PickVisual,
  },
  {
    id:'six-clearance-check',
    title:'운반물을 포함한 통과 판정',
    purpose: '빈 팔로 통과한 길도 상자를 들면 걸릴 수 있습니다. 가장 좁은 순간으로 판정합니다.',
    lead:'요구 간격을 올려 보세요. 가장 먼저 탈락하는 것은 무엇인가요?',
    figure:'전체 재생 기록에서 추린 간격과 추종 오차',
    reading: '팔과 상자의 간격을 모두 재고, 그중 가장 작은 값을 요구 간격과 비교합니다.',
    field: 'MoveIt에서는 집은 물체를 attached object로 등록해야 검사에 들어갑니다.',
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
          ? '2 ms마다 자기 몸과 바닥도 검사했습니다. 관절 여유 '+deg(validation.minimumJointMarginRad)+', 모터 30 N·m가 한계입니다.'
          : '상자가 팔보다 먼저 장애물에 가까워집니다. 통과 높이는 상자가 정합니다.',
      };
    },
    Visual:CheckVisual,
  },
];
