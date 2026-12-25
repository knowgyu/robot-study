import React from 'react';
import {arm, arrow, ball, box, dashed, gripper, ink, pedestal, quat} from '../overlay3d.js';
import {Split, Stage3D} from '../stage3d.jsx';
import {LineChart} from '../lecture-ui.jsx';
import payloadStudy from './data/payload.json';

const {cases,reference,obstacle,payload,validation}=payloadStudy;
const empty=cases.find(item=>item.id==='empty');
const loaded=cases.filter(item=>item!==empty);
const center=loaded.find(item=>item.id==='light-center');
const heavy=loaded.find(item=>item.id==='heavy-center');
const green='#5fdcb0';
const blue='#7fb8ff';
const violet='#c9a5ff';
const rust='#ff9f6b';
const ink3='#edece9';
const muted='#b6b5b2';
const grid='#454441';
const dot=(a,b)=>a.reduce((total,value,i)=>total+value*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const offsetBy=(point,direction,length)=>point.map((value,i)=>value+length*direction[i]);
const mm=value=>(value*1000).toFixed(2)+' mm';
const torque=value=>{
  const magnitude=Math.abs(value).toFixed(2);
  return (magnitude==='0.00'?'':value<0?'−':'+')+magnitude+' N·m';
};
const kg=value=>Number(value.toFixed(3))+' kg';
const sec=value=>value.toFixed(2)+' s';
const endTime=reference.at(-1).tS;
const xControl={key:'t',label:'기준 경로 시간',initial:2.16,min:0,max:endTime,step:validation.replayDtS,unit:'s'};
const motion={key:'t',from:0,to:endTime,seconds:endTime};
const massControl={key:'mass',label:'운반물 질량',initial:'light',
  options:[['light',kg(center.massKg)],['heavy',kg(heavy.massKg)]]};
const comControl={key:'com',label:'TCP 기준 무게중심',initial:'center',
  options:[['center','공구 중앙'],['offset','옆으로 100 mm']]};
const jointControl={key:'joint',label:'토크를 볼 관절',initial:'1',
  options:[['1','J2 어깨'],['2','J3 팔꿈치'],['4','J5 손목']]};
const selectedCase=({mass,com})=>loaded.find(item=>item.id===mass+'-'+com);

function sampleIndex(time) {
  return Math.max(0,Math.min(reference.length-1,Math.round(time/validation.replayDtS)));
}

// This arm approaches along the TCP +X axis; the drawn gripper approaches along +Z.
const jawTurn=quat([Math.SQRT1_2,0,Math.SQRT1_2,0]);
function carryingArm(pose,axis) {
  const rotation=quat(pose.quatWxyz);
  return [...pedestal(.11,.062),...arm(pose.pointsM,{radii:[.034,.031,.026,.023,.021,.019],axes:[[0,0,1],axis,axis]}),
    ...gripper(pose.positionM,rotation.clone().multiply(jawTurn),{scale:.62,opening:.084})];
}
const carryView={target:[.2,0,.31],from:[1.35,-2,.75],width:1.02,height:.78};

function GravityVisual({data}) {
  const {frame,load,snapshot}=data;
  const {shoulderOriginM:origin,shoulderAxis:axis}=snapshot;
  const com=frame.gravity.comWorldM;
  const radial=cross(axis,[0,0,1]);
  const delta=com.map((value,i)=>value-origin[i]);
  const axisFoot=offsetBy(origin,axis,dot(delta,axis));
  const lineFoot=[com[0],com[1],origin[2]];
  const weightTip=offsetBy(com,[0,0,-1],.075+.007*load.massKg*9.81);
  const mid=(a,b)=>a.map((value,i)=>(value+b[i])/2);
  const items=[...carryingArm(snapshot,axis),
    box(com,payload.halfSizeM.map(v=>v*2),ink.cargo,{quat:quat(snapshot.quatWxyz)}),
    ...dashed([offsetBy(origin,axis,-.17),offsetBy(origin,axis,.2)],muted,{r:.003,top:true}),
    ...dashed([[com[0],com[1],Math.max(origin[2],com[2])+.04],[com[0],com[1],.02]],rust,{r:.0025}),
    ...arrow(origin,com,violet,{r:.0055}),...arrow(axisFoot,lineFoot,blue,{r:.0065}),...arrow(com,weightTip,rust,{r:.008}),
    ball(com,.011,'#fff1a8',{flat:true,top:true})];
  return <Stage3D items={items} view={carryView} label="어깨 축에서 무게중심까지의 벡터와 중력, 모멘트 팔"
    caption="회색 점선 · J2 어깨 축　주황 점선 · 중력이 지나는 선"
    labels={[{at:mid(origin,com),text:'r',color:violet,dy:-1.5},{at:mid(axisFoot,lineFoot),text:'모멘트 팔 dₛ',color:blue,dy:.7,anchor:'middle'},
      {at:weightTip,text:'mg',color:rust},{at:com,text:'무게중심',color:'#ffe3a0',dy:-1.6}]}/>;
}

const torqueDomain=joint=>{
  const bound=Math.max(...cases.flatMap(item=>item.frames.map(frame=>Math.abs(frame.appliedTorqueNm[joint]))));
  return Math.max(2,2*Math.ceil(bound/2));
};
const errorMax=Math.max(...cases.flatMap(item=>item.frames.map(frame=>frame.positionErrorM*1000)));
const errorDomain=Math.ceil(errorMax/2)*2;
const jointPlots=Object.fromEntries(jointControl.options.map(([joint])=>[joint,torqueDomain(joint)]));

function Signal({height,top,times,emptySeries,loadSeries,domain,label,cursor,showTimes=false,zero}) {
  const left=378;
  const right=733;
  const bottom=top+height;
  const [min,max]=domain;
  const x=t=>left+(right-left)*t/endTime;
  const y=value=>bottom-height*(value-min)/(max-min);
  const curve=values=>values.map((value,i)=>
    (i===0?'M':'L')+x(times[i]).toFixed(2)+' '+y(value).toFixed(2)
  ).join(' ');
  const timeTicks=[0,1,2,3,4].filter(value=>value<=endTime);
  const valueTicks=[min,(min+max)/2,max];

  return <g>
    <text x={left} y={top-13} fill={ink3} fontWeight="660">{label}</text>
    {timeTicks.map(t=><g key={t}>
      <line x1={x(t)} x2={x(t)} y1={top} y2={bottom} stroke={grid}/>
      {showTimes && <text x={x(t)} y={bottom+19} fill={muted} textAnchor="middle">{t}</text>}
    </g>)}
    {valueTicks.map(tick=><g key={tick}>
      <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke={zero && tick===0 ? "#888784" : grid}/>
      <text x={left-8} y={y(tick)+4} fill={muted} textAnchor="end">{tick}</text>
    </g>)}
    <path d={curve(loadSeries)} fill="none" stroke={green} strokeWidth="2.7"/>
    <path d={curve(emptySeries)} fill="none" stroke={blue} strokeWidth="2" strokeDasharray="6 5"/>
    <line x1={x(times[cursor])} x2={x(times[cursor])} y1={top} y2={bottom} stroke={ink3} opacity=".78"/>
    {[[loadSeries,green,4.6],[emptySeries,blue,2.4]].map(([values,color,r])=>
      <circle key={color} cx={x(times[cursor])} cy={y(values[cursor])} r={r} fill={color} stroke="#1a1916" strokeWidth="1"/>)}
  </g>;
}

const times=reference.map(frame=>frame.tS);
const goalPath=reference.map(frame=>frame.positionM);
const actualSeries=Object.fromEntries(cases.map(item=>[
  item.id,{
    torque:Object.fromEntries(jointControl.options.map(([joint])=>[
      joint,item.frames.map(frame=>frame.appliedTorqueNm[joint]),
    ])),
    error:item.frames.map(frame=>frame.positionErrorM*1000),
  },
]));

function DynamicVisual({values,data}) {
  const {frame,load,index}=data;
  const limits=jointPlots[values.joint];
  const currentSeries=actualSeries[load.id];
  const emptySeries=actualSeries[empty.id];
  const jointName=jointControl.options.find(([key])=>key===values.joint)[1];
  const items=[...carryingArm(frame,reference[index].shoulderAxis),
    box(obstacle.centerM,obstacle.halfSizeM.map(v=>v*2),'#cf8264',{opacity:.42}),
    box(frame.cargoCenterM,payload.halfSizeM.map(v=>v*2),ink.cargo,{quat:quat(frame.quatWxyz)}),
    ...dashed([frame.positionM,frame.cargoCenterM],ink.cargo,{r:.003,dash:.012,gap:.008}),
    ...dashed(goalPath,blue,{r:.003,top:true}),ball(reference[index].positionM,.012,blue,{flat:true,top:true})];
  return <Split ratio="1.1fr 1fr">
    <Stage3D items={items} view={carryView} caption="파란 점선 · 목표 TCP 경로" label="하중을 단 팔의 실제 자세"/>
    <svg viewBox="334 12 410 332" width="100%" height="100%" role="img" aria-label="선택한 하중과 빈 팔의 모터 토크 및 TCP 위치 오차" style={{fontSize:14}}>
      <line x1="386" x2="407" y1="34" y2="34" stroke={green} strokeWidth="2.5"/>
      <text x="414" y="38" fill={ink3}>하중 {kg(load.massKg)}</text>
      <line x1="531" x2="552" y1="34" y2="34" stroke={blue} strokeWidth="2" strokeDasharray="5 4"/>
      <text x="559" y="38" fill={ink3}>빈 팔</text>
      <Signal height={87} top={77} times={times} cursor={index} domain={[-limits,limits]}
        label={jointName+' 토크 (N·m)'} emptySeries={emptySeries.torque[values.joint]}
        loadSeries={currentSeries.torque[values.joint]} zero/>
      <Signal height={91} top={209} times={times} cursor={index} domain={[0,errorDomain]}
        label="TCP 위치 오차 (mm)" emptySeries={emptySeries.error} loadSeries={currentSeries.error} showTimes/>
      <text x="733" y="338" fill={muted} textAnchor="end">시간 (s)</text>
    </svg>
  </Split>;
}

const inertiaFields=[
  ['shoulderTotalAddedNm','합계',green,false],
  ['shoulderCompensationNm','중력 보상분',blue,true],
  ['shoulderDynamicAddedNm','속도·가속도 항',rust,false],
];

const inertiaSeries=Object.fromEntries(loaded.map(item=>[
  item.id,inertiaFields.map(([field,name,color,dash])=>({
    name,color,dash,points:item.frames.map(frame=>[frame.tS,frame.gravity[field]]),
  })),
]));
const inertiaBounds=[
  Math.floor(Math.min(...loaded.flatMap(item=>item.frames.map(frame=>frame.gravity.shoulderTotalAddedNm)))),
  Math.ceil(Math.max(...loaded.flatMap(item=>item.frames.map(frame=>frame.gravity.shoulderDynamicAddedNm)))),
];
const firstLiftFrames=heavy.frames.filter((frame,i)=>reference[i].phase==='lift');
const liftAcceleration=firstLiftFrames.reduce((best,frame)=>
  frame.gravity.shoulderDynamicAddedNm<best.gravity.shoulderDynamicAddedNm ? frame : best
);
const liftBraking=firstLiftFrames.reduce((best,frame)=>
  frame.gravity.shoulderDynamicAddedNm>best.gravity.shoulderDynamicAddedNm ? frame : best
);
const inertiaTime={...xControl,initial:liftAcceleration.tS,stops:[
  {value:0,label:'출발'},
  {value:liftAcceleration.tS,label:'상승 가속'},
  {value:liftBraking.tS,label:'상승 감속'},
  {value:2.16,label:'수평 이동'},
  {value:endTime,label:'도착'},
]};

function InertiaVisual({data}) {
  return <LineChart series={inertiaSeries[data.load.id]}
    xLabel="시간 (s)" yLabel="J2 하중 추가 토크 (N·m)"
    cursor={data.frame.tS} yDomain={inertiaBounds}/>;
}

function pickSample(values) {
  const index=sampleIndex(values.t);
  const load=selectedCase(values);
  return {index,load,frame:load.frames[index],snapshot:reference[index]};
}

export default [
  {
    id:'payload-gravity',
    title:'질량과 무게중심이 바꾸는 중력 토크',
    purpose: '같은 무게도 어디를 잡느냐에 따라 모터가 버틸 토크가 달라집니다.',
    lead:'무게중심을 옆으로 옮겨 보세요. 파란 화살표와 토크는 얼마나 바뀌나요?',
    figure:'같은 자세에서 비교한 J2 중력 모멘트',
    reading:'r은 어깨에서 무게중심까지, dₛ는 중력이 지나는 선까지의 수평 거리입니다.',
    field: '컨트롤러에는 질량과 함께 무게중심(CoG)도 입력합니다.',
    math:String.raw`\begin{aligned}\tau_{g,2}&=\hat a_2\cdot\bigl(\textcolor{#c9a5ff}{\boldsymbol r}\times\textcolor{#ff9f6b}{m\boldsymbol g}\bigr)\\&=mg\,\textcolor{#7fb8ff}{d_s},\quad \tau_{\mathrm{hold},2}=-\tau_{g,2}\end{aligned}`,
    code:'r = com_world - shoulder_origin\nforce = mass * gravity_world\nmoment = axis @ np.cross(r, force)\nhold_torque = -moment',
    controls:[massControl,comControl,xControl],
    motion,
    compute(values) {
      const data=pickSample(values);
      const {gravity}=data.frame;
      return {...data,metrics:[
        ['모멘트 팔 dₛ',(gravity.shoulderLeverArmM*1000).toFixed(1)+' mm'],
        ['물체의 중력 토크',torque(gravity.shoulderMomentNm)],
        ['필요한 추가 정지 토크',torque(gravity.shoulderCompensationNm)],
      ],note:'질량이 두 배면 토크도 두 배입니다. 모멘트 팔은 잡은 위치가 정합니다.'};
    },
    Visual:GravityVisual,
  },
  {
    id:'payload-inertia',
    title:'움직일 때는 중력 보상 외에 토크가 더해집니다',
    purpose: '들어 올리기 시작할 때와 내리다 멈출 때는 무게만 버틸 때보다 토크가 더 듭니다.',
    lead:'상승 가속과 감속을 번갈아 눌러 보세요. 주황 선의 부호가 바뀌나요?',
    figure:'같은 기준 운동에서 하중이 더하는 J2 토크',
    reading:'하중을 단 토크에서 빈 팔의 토크를 뺀 값입니다. 중력분과 운동분으로 나눕니다.',
    field: 'Pinocchio의 rnea가 자세, 속도, 가속도에서 이 토크를 구합니다.',
    math:String.raw`\begin{aligned}\Delta\tau_2&=\bigl[\tau_L(q,\dot q,\ddot q)-\tau_0(q,\dot q,\ddot q)\bigr]_2\\&=\textcolor{#7fb8ff}{\Delta\tau_{g,2}}+\textcolor{#ff9f6b}{\Delta\tau_{v,a,2}}\end{aligned}`,
    code:'state = (q_ref, qd_ref, qdd_ref)\nadded = inverse(loaded, *state)[1]\nadded -= inverse(empty, *state)[1]\nmotion_only = added - gravity_added',
    controls:[{...massControl,initial:'heavy'},{...comControl,initial:'offset'},inertiaTime],
    motion,
    compute(values) {
      const data=pickSample(values);
      const {tS,gravity}=data.frame;
      let note='위로 가속할 때는 토크가 더 들고, 감속할 때는 덜 듭니다.';
      if(tS===0 || tS===endTime) {
        note='양 끝에서는 멈춰 있어 중력 보상만 남습니다.';
      } else if(Math.abs(gravity.shoulderDynamicAddedNm)<.005) {
        note='옆으로 고르게 갈 때는 운동 토크가 거의 없습니다.';
      }
      return {...data,metrics:[
        ['중력 보상분',torque(gravity.shoulderCompensationNm)],
        ['속도·가속도 항',torque(gravity.shoulderDynamicAddedNm)],
        ['J2 필요 토크의 증가분',torque(gravity.shoulderTotalAddedNm)],
      ],note};
    },
    Visual:InertiaVisual,
  },
  {
    id:'payload-dynamic',
    title:'하중을 달면 토크와 추종 오차가 달라집니다',
    purpose: '빈 팔로 맞춘 동작에 무거운 부품을 달아도 되는지, 토크와 경로 오차를 함께 봅니다.',
    lead:'질량을 1.4 kg으로 바꿔 보세요. 토크와 오차 중 무엇이 더 크게 늘어나나요?',
    figure:'실제 자세, 관절 인가 토크, TCP 추종 오차',
    reading:'b₀는 빈 팔의 중력 보상입니다. 하중은 보상에 들어 있지 않습니다.',
    field: '하중을 입력하지 않으면 충돌 감지도 자주 오작동합니다.',
    math:String.raw`\begin{aligned}\tau_{\mathrm{cmd}}&=K_pe_q+K_d\dot e_q+b_0+D\dot q\\ \tau_{\mathrm{act}}&=\operatorname{clip}(\tau_{\mathrm{cmd}},-30,30)\end{aligned}`,
    code:'pd = kp * (q_ref - q) + kd * (qd_ref - qd)\nu = pd + bias_empty + damping * qd\ntau = np.clip(u, -30.0, 30.0)',
    controls:[massControl,comControl,xControl,jointControl],
    motion,
    compute(values) {
      const data=pickSample(values);
      const {index,load,frame}=data;
      const baseline=empty.frames[index];
      return {...data,metrics:[
        ['하중 관절 토크',torque(frame.appliedTorqueNm[values.joint])],
        ['빈 팔 관절 토크',torque(baseline.appliedTorqueNm[values.joint])],
        ['현재 TCP 오차 (하중 / 빈 팔)',mm(frame.positionErrorM)+' / '+mm(baseline.positionErrorM)],
      ],note:'경로 전체의 최대 오차는 하중 '+mm(load.metrics.maxPositionErrorM)+', 빈 팔 '+mm(empty.metrics.maxPositionErrorM)+'입니다.'};
    },
    Visual:DynamicVisual,
  },
];
