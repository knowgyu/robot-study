import React, {useId} from 'react';
import {LineChart} from '../lecture-ui.jsx';
import payloadStudy from './data/payload.json';

const {cases,reference,obstacle,payload,validation}=payloadStudy;
const empty=cases.find(item=>item.id==='empty');
const loaded=cases.filter(item=>item!==empty);
const center=loaded.find(item=>item.id==='light-center');
const heavy=loaded.find(item=>item.id==='heavy-center');
const green='#8be9cb';
const blue='#9ac5ff';
const violet='#d6b6fa';
const rust='#ffc19f';
const ink='#e4edf8';
const muted='#a8b7cb';
const grid='#34465d';
const dot=(a,b)=>a.reduce((total,value,i)=>total+value*b[i],0);
const subtract=(a,b)=>a.map((value,i)=>value-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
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

function Segment({from,to,...attributes}) {
  return <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} {...attributes}/>;
}

function GravityVisual({data}) {
  const {frame,load,snapshot}=data;
  const {shoulderOriginM:origin,shoulderAxis:axis}=snapshot;
  const radial=cross(axis,[0,0,1]);
  const project=point=>{
    const delta=subtract(point,origin);
    return [184+572*dot(delta,radial),201-572*delta[2]];
  };
  const gravity=frame.gravity;
  const joints=snapshot.pointsM.map(project);
  const root=joints[1];
  const tcp=joints.at(-1);
  const com=project(gravity.comWorldM);
  const diagramId=useId();
  const armPath=joints.map(p=>p.join(',')).join(' ');
  const rail=306;
  const weightN=load.massKg*Math.abs(validation.gravityMps2[2]);
  const weightTo=[com[0],com[1]+weightN*5.9];
  const horizontalProjection=[com[0],root[1]];

  return <svg viewBox="0 0 760 350" role="img" aria-label="J2 축에 수직인 평면에 투영한 중력, 위치 벡터와 부호 있는 모멘트 팔"
    style={{fontFamily:'var(--body-font, sans-serif)',fontSize:14,color:ink}}>
    <defs>
      {[['weight',rust],['radius',violet],['lever',blue]].map(([name,color])=>
        <marker key={name} id={diagramId+name} viewBox="0 0 10 10" refX="9" refY="5"
          markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10z" fill={color}/>
        </marker>
      )}
    </defs>
    <rect x="28" y="18" width="704" height="310" rx="10" fill="#111a27"/>
    <text x="49" y="48" fill={muted}>J2 회전면에 투영</text>
    <text x="710" y="48" fill={muted} textAnchor="end">{sec(snapshot.tS)}</text>
    <line x1="74" x2="683" y1={root[1]} y2={root[1]} stroke={grid} strokeDasharray="3 6"/>
    <line x1={root[0]} x2={root[0]} y1={root[1]} y2={rail} stroke={blue} strokeDasharray="4 5" opacity=".65"/>
    <line x1={com[0]} x2={com[0]} y1={com[1]+4} y2={rail} stroke={blue} strokeDasharray="4 5" opacity=".65"/>
    <polyline points={armPath} fill="none" stroke="#314963" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round"/>
    <polyline points={armPath} fill="none" stroke="#a5bcd2" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round"/>
    {[joints[2],joints[3]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="9" fill="#273e55" stroke="#728dab" strokeWidth="2"/>)}
    <Segment from={tcp} to={com} stroke="#ffd482" opacity=".53" strokeWidth="1.6" strokeDasharray="3 4"/>
    <circle cx={tcp[0]} cy={tcp[1]} r="6" fill={green}/>
    <Segment from={root} to={com} stroke={violet} strokeWidth="2.6" markerEnd={'url(#'+diagramId+'radius)'}/>
    <text x={(root[0]+com[0])/2-6} y={(root[1]+com[1])/2-12} fill={violet} fontWeight="680">r</text>
    <Segment from={com} to={weightTo} stroke={rust} strokeWidth="3.1" markerEnd={'url(#'+diagramId+'weight)'}/>
    <text x={com[0]+13} y={com[1]+33} fill={rust} fontWeight="680">mg</text>
    <circle cx={com[0]} cy={com[1]} r="6" fill="#ffd482" stroke="#111a27" strokeWidth="1.8"/>
    <text x={com[0]+14} y={com[1]-9} fill="#ffd482">무게중심</text>
    <circle cx={horizontalProjection[0]} cy={horizontalProjection[1]} r="3.5" fill={blue}/>
    <Segment from={[root[0],rail]} to={[com[0],rail]} stroke={blue} strokeWidth="2.1"
      markerEnd={'url(#'+diagramId+'lever)'} markerStart={'url(#'+diagramId+'lever)'}/>
    <text x={(root[0]+com[0])/2} y={rail-10} fill={blue} textAnchor="middle" fontWeight="680">dₛ</text>
    <circle cx={root[0]} cy={root[1]} r="12" fill="#111a27" stroke={blue} strokeWidth="2"/>
    <path d={'M'+(root[0]-4)+' '+(root[1]-4)+'l8 8m-8 0l8 -8'} stroke={blue} strokeWidth="1.8"/>
    <text x={root[0]-17} y={root[1]-13} fill={ink} textAnchor="end">J2 양의 축</text>
    <text x={root[0]-17} y={root[1]+6} fill={muted} textAnchor="end">화면 안쪽</text>
  </svg>;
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
    <text x={left} y={top-13} fill={ink} fontWeight="660">{label}</text>
    {timeTicks.map(t=><g key={t}>
      <line x1={x(t)} x2={x(t)} y1={top} y2={bottom} stroke={grid}/>
      {showTimes && <text x={x(t)} y={bottom+19} fill={muted} textAnchor="middle">{t}</text>}
    </g>)}
    {valueTicks.map(tick=><g key={tick}>
      <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke={zero && tick===0 ? "#7689a4" : grid}/>
      <text x={left-8} y={y(tick)+4} fill={muted} textAnchor="end">{tick}</text>
    </g>)}
    <path d={curve(loadSeries)} fill="none" stroke={green} strokeWidth="2.7"/>
    <path d={curve(emptySeries)} fill="none" stroke={blue} strokeWidth="2" strokeDasharray="6 5"/>
    <line x1={x(times[cursor])} x2={x(times[cursor])} y1={top} y2={bottom} stroke={ink} opacity=".78"/>
    {[[loadSeries,green,4.6],[emptySeries,blue,2.4]].map(([values,color,r])=>
      <circle key={color} cx={x(times[cursor])} cy={y(values[cursor])} r={r} fill={color} stroke="#111a27" strokeWidth="1"/>)}
  </g>;
}

const times=reference.map(frame=>frame.tS);
const projection=([x,y,z])=>[126+240*(.76*x+.63*y),244+279*(.24*x-.35*y-.83*z)];
const polyline=points=>points.map(point=>projection(point).join(',')).join(' ');
const projectedGoalPath=polyline(reference.map(frame=>frame.positionM));
const actualSeries=Object.fromEntries(cases.map(item=>[
  item.id,{
    torque:Object.fromEntries(jointControl.options.map(([joint])=>[
      joint,item.frames.map(frame=>frame.appliedTorqueNm[joint]),
    ])),
    error:item.frames.map(frame=>frame.positionErrorM*1000),
  },
]));

function projectedBox(center,halfSize,color,orientation=[1,0,0,0]) {
  const [w,...q]=orientation;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([x,y])=>[-1,1].map(z=>{
    const point=[x,y,z].map((sign,i)=>sign*halfSize[i]);
    const twiceCross=cross(q,point).map(value=>2*value);
    const rotated=cross(q,twiceCross);
    return point.map((value,i)=>center[i]+value+w*twiceCross[i]+rotated[i]);
  }));
  return [[1,3,5,7],[0,2,3,1],[2,4,5,3]].map((face,i)=>
    <polygon key={i} points={polyline(face.map(index=>corners[index]))}
      fill={color} fillOpacity={.35+i*.15} stroke={color} strokeWidth="1.2"/>
  );
}

function DynamicVisual({values,data}) {
  const {frame,load,index}=data;
  const limits=jointPlots[values.joint];
  const currentSeries=actualSeries[load.id];
  const emptySeries=actualSeries[empty.id];
  const points=frame.pointsM;
  const path=polyline(points);
  const [tcpX,tcpY]=projection(frame.positionM);
  const [goalX,goalY]=projection(reference[index].positionM);
  const [massX,massY]=projection(frame.cargoCenterM);
  const activeJoint=Math.min(3,Number(values.joint));
  const jointName=jointControl.options.find(([key])=>key===values.joint)[1];

  return <svg viewBox="0 0 760 350" role="img"
    aria-label="선택한 하중의 실제 로봇 자세와 빈 팔 대비 모터 토크 및 TCP 위치 오차"
    style={{fontFamily:'var(--body-font, sans-serif)',fontSize:13}}>
    <rect x="24" y="24" width="296" height="302" rx="10" fill="#111a27"/>
    <text x="43" y="50" fill={ink} fontWeight="660">하중을 단 실제 자세</text>
    <text x="301" y="50" fill={muted} textAnchor="end">{sec(frame.tS)}</text>
    {Array.from({length:7},(_,i)=>{
      const offset=i*.12;
      return <g key={i} stroke={grid} strokeWidth=".8">
        <polyline points={polyline([[offset,-.36,0],[offset,.36,0]])}/>
        <polyline points={polyline([[0,offset-.36,0],[.72,offset-.36,0]])}/>
      </g>;
    })}
    {projectedBox(obstacle.centerM,obstacle.halfSizeM,'#ce9179')}
    <polyline points={projectedGoalPath} fill="none" stroke={blue} strokeDasharray="4 5" opacity=".8"/>
    <polyline points={path} fill="none" stroke="#293d52" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round"/>
    <polyline points={path} fill="none" stroke="#a5bcd2" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
    {points.slice(0,4).map((point,i)=>{
      const [x,y]=projection(point);
      return <circle key={i} cx={x} cy={y} r={i===activeJoint ? 8 : 6}
        fill="#293d52" stroke={i===activeJoint ? green : '#88a2bf'} strokeWidth="2"/>;
    })}
    <Segment from={[tcpX,tcpY]} to={[massX,massY]} stroke="#e5b66e" strokeWidth="2" strokeDasharray="3 2"/>
    {projectedBox(frame.cargoCenterM,payload.halfSizeM,'#e5b66e',frame.quatWxyz)}
    <circle cx={massX} cy={massY} r="3.5" fill="#fff1a8" stroke="#48331d"/>
    <circle cx={goalX} cy={goalY} r="5" fill={blue}/>
    <circle cx={tcpX} cy={tcpY} r="3.2" fill={green}/>
    <line x1="44" x2="66" y1="301" y2="301" stroke={blue} strokeDasharray="4 5"/>
    <text x="73" y="305" fill={muted}>목표 TCP 경로</text>
    <circle cx="215" cy="301" r="3.5" fill="#fff1a8"/>
    <text x="224" y="305" fill={muted}>무게중심</text>
    <line x1="386" x2="407" y1="34" y2="34" stroke={green} strokeWidth="2.5"/>
    <text x="414" y="38" fill={ink}>하중 {kg(load.massKg)}</text>
    <line x1="531" x2="552" y1="34" y2="34" stroke={blue} strokeWidth="2" strokeDasharray="5 4"/>
    <text x="559" y="38" fill={ink}>빈 팔</text>
    <Signal height={87} top={77} times={times} cursor={index} domain={[-limits,limits]}
      label={jointName+' 인가 토크 (N·m)'} emptySeries={emptySeries.torque[values.joint]}
      loadSeries={currentSeries.torque[values.joint]} zero/>
    <Signal height={91} top={209} times={times} cursor={index} domain={[0,errorDomain]}
      label="TCP 위치 오차 (mm)" emptySeries={emptySeries.error}
      loadSeries={currentSeries.error} showTimes/>
    <text x="733" y="334" fill={muted} textAnchor="end">시간 (s)</text>
  </svg>;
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
    lead:'시간과 질량을 고정한 채 무게중심을 옆으로 옮겨 보세요. 어깨의 양의 축을 기준으로 중력 토크가 얼마나 달라지나요?',
    figure:'같은 자세에서 비교한 J2 중력 모멘트',
    reading:'보라색 r은 어깨 축 위의 점에서 무게중심까지, 주황색 mg는 아래로 작용하는 중력입니다. 파란 dₛ는 작용선까지 잰 부호 있는 모멘트 팔입니다.',
    math:String.raw`\begin{aligned}\tau_{g,2}&=\hat a_2\cdot\bigl(\textcolor{#d6b6fa}{\boldsymbol r}\times\textcolor{#ffc19f}{m\boldsymbol g}\bigr)\\&=mg\,\textcolor{#9ac5ff}{d_s},\quad \tau_{\mathrm{hold},2}=-\tau_{g,2}\end{aligned}`,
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
      ],note:'물체에 작용하는 중력과 정지에 필요한 추가 모터 토크는 부호가 반대입니다. 무게중심을 고정하고 질량을 바꾸면 모멘트 팔은 그대로이고 두 토크의 크기는 질량에 비례합니다.'};
    },
    Visual:GravityVisual,
  },
  {
    id:'payload-inertia',
    title:'움직일 때는 중력 보상 외에 토크가 더해집니다',
    lead:'질량과 무게중심을 고정하고 상승 가속과 감속을 번갈아 누르세요. 파란 중력 보상분에 주황색 운동항을 더하면 J2 토크가 어떻게 바뀌나요?',
    figure:'같은 기준 운동에서 하중이 더하는 J2 토크',
    reading:'같은 기준 관절 위치·속도·가속도를 두 모델에 넣어 역동역학을 계산합니다. 하중 모델에서 빈 팔을 뺀 뒤 중력 보상분을 빼면 속도·가속도 항이 남습니다.',
    math:String.raw`\begin{aligned}\Delta\tau_2&=\bigl[\tau_L(q,\dot q,\ddot q)-\tau_0(q,\dot q,\ddot q)\bigr]_2\\&=\textcolor{#9ac5ff}{\Delta\tau_{g,2}}+\textcolor{#ffc19f}{\Delta\tau_{v,a,2}}\end{aligned}`,
    code:'state = (q_ref, qd_ref, qdd_ref)\nadded = inverse(loaded, *state)[1]\nadded -= inverse(empty, *state)[1]\nmotion_only = added - gravity_added',
    controls:[{...massControl,initial:'heavy'},{...comControl,initial:'offset'},inertiaTime],
    motion,
    compute(values) {
      const data=pickSample(values);
      const {tS,gravity}=data.frame;
      let note='기준 샘플에 필요한 역동역학 토크입니다. 다음 실습에서는 피드백 제어기가 실제로 인가한 토크를 봅니다.';
      if(tS===0 || tS===endTime) {
        note='경로 양 끝에서 기준 속도와 가속도는 0입니다. 그래서 이 샘플의 하중 증가분에는 중력 보상만 남습니다.';
      } else if(Math.abs(gravity.shoulderDynamicAddedNm)<.005) {
        note='이 샘플에서 J2 속도·가속도 항의 크기는 0.005 N·m 미만입니다. 위아래로 가속하는 구간에서 이 항의 크기와 부호를 비교하세요.';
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
    lead:'같은 우회 목표를 재생하고 빈 팔과 하중을 단 팔의 토크를 비교하세요. 질량이나 무게중심을 바꿔도 두 팔이 받는 목표는 같습니다.',
    figure:'실제 자세, 관절 인가 토크, TCP 추종 오차',
    reading:'두 경우 모두 같은 관절 PD, 빈 팔 바이어스 b₀, 점성 감쇠 보상 Dq̇를 씁니다. 물체의 중력과 관성은 MuJoCo의 실제 동역학에 들어갑니다.',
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
      ],note:'물체는 질량 없는 지그로 공구에 고정합니다. 집게 마찰은 계산 범위 밖입니다. 경로 전체의 최대 TCP 위치 오차는 하중 '+mm(load.metrics.maxPositionErrorM)+', 빈 팔 '+mm(empty.metrics.maxPositionErrorM)+'입니다.'};
    },
    Visual:DynamicVisual,
  },
];
