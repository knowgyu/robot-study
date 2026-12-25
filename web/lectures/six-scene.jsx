import React, {useLayoutEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import './six-scene.css';

const up = new THREE.Vector3(0, 0, 1);
const jointColors = [0x7fb8ff, 0x7fb8ff, 0x7fb8ff, 0xff9f6b, 0xff9f6b, 0xff9f6b];
const pathColors = {direct:'#ff9f6b', plan:'#7fb8ff', actual:'#5fdcb0'};
const axes = [
  {vector:[1,0,0],color:'#ff8983'},
  {vector:[0,1,0],color:'#84e6b6'},
  {vector:[0,0,1],color:'#8eb9ff'},
];

function quaternion(wxyz) {
  const [w,x,y,z] = wxyz;
  return new THREE.Quaternion(x,y,z,w).normalize();
}

function triadEnd(pose, direction) {
  return new THREE.Vector3(...direction).applyQuaternion(quaternion(pose.quatWxyz))
    .multiplyScalar(.095).add(new THREE.Vector3(...pose.positionM)).toArray();
}

function bounds({paths, armEnvelope, obstacle, cargo}) {
  const box = new THREE.Box3();
  for (const point of [
    [0,0,0],
    ...paths.flatMap(path=>path.points),
    ...armEnvelope,
  ]) box.expandByPoint(new THREE.Vector3(...point));
  for (const [center, halfSize] of [
    [obstacle.centerM, obstacle.halfSizeM],
    [cargo.startCenterM, cargo.halfSizeM],
    [cargo.goalCenterM, cargo.halfSizeM],
  ]) {
    box.expandByPoint(new THREE.Vector3(...center).sub(new THREE.Vector3(...halfSize)));
    box.expandByPoint(new THREE.Vector3(...center).add(new THREE.Vector3(...halfSize)));
  }
  return box;
}

function buildScene(host, props) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141413');
  const renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.domElement.dataset.renderer = 'three';
  host.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(37, 1, .025, 50);
  camera.up.copy(up);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enablePan = false;
  orbit.minDistance = .5;
  orbit.maxDistance = 8;
  orbit.maxPolarAngle = Math.PI * .50;

  const hemisphere = new THREE.HemisphereLight(0xefeeeb, 0x595855, 2.2);
  const key = new THREE.DirectionalLight('#fff1de', 2.25);
  key.position.set(2,-3,5);
  const fill = new THREE.DirectionalLight('#7fb8ff', 1.1);
  fill.position.set(-2,3,2);
  scene.add(hemisphere,key,fill);

  const materials = new Set();
  const geometries = new Set();
  const cylinder = new THREE.CylinderGeometry(1,1,1,24);
  const sphere = new THREE.SphereGeometry(1,20,14);
  const unitBox = new THREE.BoxGeometry(1,1,1);
  function material(color, options) {
    const result = new THREE.MeshStandardMaterial({color, roughness:.38, metalness:.24, ...options});
    materials.add(result);
    return result;
  }
  function mesh(geometry, finish, parent=scene) {
    const result = new THREE.Mesh(geometry, finish);
    geometries.add(geometry);
    parent.add(result);
    return result;
  }
  function cuboid(center, halfSize, finish, parent=scene) {
    const result = mesh(unitBox,finish,parent);
    result.position.set(...center);
    result.scale.set(...halfSize.map(value=>value*2));
    return result;
  }

  const shell = material('#d8d7d4');
  const dark = material('#474643');
  const wrist = material('#d0a88e');
  const payloadMaterial = material('#ffd17c', {metalness:.03,roughness:.68});
  const grid = new THREE.GridHelper(4,40,0x647e9e,0x43423f);
  grid.rotateX(Math.PI/2);
  grid.position.z=-.006;
  grid.material.transparent=true;
  grid.material.opacity=.56;
  geometries.add(grid.geometry);
  materials.add(grid.material);
  scene.add(grid);

  const base = mesh(cylinder,dark);
  base.position.z=.027;
  base.rotation.x=Math.PI/2;
  base.scale.set(.084,.054,.084);
  const baseCollar=mesh(cylinder,shell);
  baseCollar.position.z=.069;
  baseCollar.rotation.x=Math.PI/2;
  baseCollar.scale.set(.051,.045,.051);

  const obstacleMaterial = material('#cf8264',{transparent:true,opacity:.43,depthWrite:false});
  const barrier = cuboid(props.obstacle.centerM,props.obstacle.halfSizeM,obstacleMaterial);
  barrier.renderOrder=2;
  const outlineGeometry = new THREE.EdgesGeometry(unitBox);
  const outlineMaterial = new THREE.LineBasicMaterial({color:0xffbd9b});
  materials.add(outlineMaterial);
  geometries.add(outlineGeometry);
  const obstacleOutline = new THREE.LineSegments(outlineGeometry,outlineMaterial);
  // A separate world-aligned outline inherits the exact box dimensions.
  obstacleOutline.position.copy(barrier.position);
  obstacleOutline.scale.copy(barrier.scale);
  obstacleOutline.renderOrder=3;
  scene.add(obstacleOutline);

  const payload = cuboid([0,0,0],props.cargo.halfSizeM,payloadMaterial);
  const marker = material('#5fdcb0',{emissive:'#3a3936'});
  const ghost = material('#7fb8ff',{transparent:true,opacity:.45});
  const supports=[];
  for (const center of [props.cargo.startCenterM,props.cargo.goalCenterM]) {
    const indicator = mesh(cylinder,ghost);
    indicator.position.set(center[0],center[1],Math.max(.009,center[2]-props.cargo.halfSizeM[2]+.003));
    indicator.rotation.x=Math.PI/2;
    indicator.scale.set(.041,.004,.041);
    supports.push(indicator);
  }

  const pointCount = props.frame.desired.pointsM.length;
  const links = Array.from({length:pointCount-1},(_,i)=>mesh(cylinder,i>2 ? wrist : shell));
  const collars = Array.from({length:pointCount-1},(_,i)=>mesh(cylinder,i>2 ? dark : shell));
  const joints = Array.from({length:6},(_,i)=>({
    hub:mesh(cylinder,dark),
    cap:mesh(cylinder,material(jointColors[i])),
  }));
  const tool = new THREE.Group();
  scene.add(tool);
  const {fingerStartXFromTcpM:x0,fingerEndXFromTcpM:x1,fingerRadiusM:jawRadius}=props.gripper;
  const flange=cuboid([-.017,0,0],[.011,.031,.015],wrist,tool);
  const fingers = [-1,1].map(()=>cuboid([0,0,0],[(x1-x0)/2,jawRadius,jawRadius],dark,tool));

  const overlayPlan = mesh(sphere,ghost);
  overlayPlan.scale.setScalar(.013);
  const tcp = mesh(sphere,marker);
  tcp.scale.setScalar(.011);
  const referenceAxes = [];
  const liveAxes = [];

  for (const {vector,color} of axes) {
    const axis = new THREE.ArrowHelper(new THREE.Vector3(...vector),new THREE.Vector3(),.095,color,.024,.013);
    for (const child of axis.children) {
      child.material=child.material.clone();
      child.material.depthTest=false;
      child.renderOrder=6;
      materials.add(child.material);

    }
    liveAxes.push(axis);
    scene.add(axis);
    const referenceGeometry = new THREE.BufferGeometry();
    const referenceMaterial = new THREE.LineDashedMaterial({color,dashSize:.009,gapSize:.007,depthTest:false});
    const reference = new THREE.Line(referenceGeometry,referenceMaterial);
    reference.renderOrder=5;
    materials.add(referenceMaterial);
    geometries.add(referenceGeometry);
    referenceAxes.push(reference);
    scene.add(reference);
  }

  const pathObjects = props.paths.map(({kind,points})=>{
    const geometry=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p)));
    const options={color:pathColors[kind],transparent:true,opacity:kind==='direct' ? .87 : .95,depthTest:false};
    const finish=kind==='actual'
      ? new THREE.LineBasicMaterial(options)
      : new THREE.LineDashedMaterial({...options,dashSize:.024,gapSize:.014});
    const line=new THREE.Line(geometry,finish);
    line.computeLineDistances();
    line.renderOrder=4;
    scene.add(line);
    geometries.add(geometry);
    materials.add(finish);
    return line;
  });

  const box = bounds(props);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const yAxis = new THREE.Vector3(0,1,0);

  function placeCylinder(part, from, to, radius, lengthScale=1) {
    const delta=new THREE.Vector3().subVectors(to,from);
    const length=delta.length();
    part.visible=length>.0005;
    if (!part.visible) return;
    part.position.copy(from).lerp(to,.5);
    part.quaternion.setFromUnitVectors(yAxis,delta.normalize());
    part.scale.set(radius,length*lengthScale,radius);
  }

  let pending = 0;
  function draw() {
    if (pending) return;
    pending=requestAnimationFrame(()=>{
      pending=0;
      renderer.render(scene,camera);
    });
  }

  function home() {
    orbit.target.copy(center);
    const distance = Math.max(.75, size.length()*1.38 / Math.min(camera.aspect,1));
    camera.position.copy(center).addScaledVector(new THREE.Vector3(1.95,-2.1,1.52).normalize(),distance);
    orbit.update();
    draw();
  }

  let initialSize = true;
  const observer=new ResizeObserver(()=>{
    const {clientWidth:width,clientHeight:height}=host;
    if (!width || !height) return;
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    if (initialSize) {
      home();
      initialSize=false;
    }
    draw();
  });

  observer.observe(host);
  orbit.addEventListener('change',draw);

  return {
    home,
    update({frame, showActual, showCargo, reference, trajectoryProgress, highlight}) {
      const pose = visiblePose(frame,showActual);
      const points=pose.pointsM.map(point=>new THREE.Vector3(...point));
      const toolRotation=quaternion(pose.quatWxyz);
      const jointIndices=props.jointIndices;

      links.forEach((link,i)=>{
        const radius = props.linkRadii[i];
        placeCylinder(link,points[i],points[i+1],radius);
        placeCylinder(collars[i],points[i],points[i+1],radius*1.17,.26);
      });

      joints.forEach(({hub,cap},i)=>{
        const point=points[jointIndices[i]];
        if (!point) { hub.visible=cap.visible=false; return; }
        const coLocatedIndex=jointIndices.slice(0,i).filter(index=>points[index].distanceTo(point)<.0005).length;
        const axis=new THREE.Vector3(...(pose.axesM?.[i] ?? axes[(i+2)%3].vector)).normalize();
        const radius=i<3 ? .044 : .034-coLocatedIndex*.004;
        hub.visible=cap.visible=true;
        hub.position.copy(point);
        hub.quaternion.setFromUnitVectors(yAxis,axis);
        hub.scale.set(radius,.039+coLocatedIndex*.012,radius);
        cap.position.copy(point).addScaledVector(axis,.022+coLocatedIndex*.006);
        cap.quaternion.copy(hub.quaternion);
        cap.scale.set(radius*.78,.008,radius*.78);
      });

      tool.position.set(...pose.positionM);
      tool.quaternion.copy(toolRotation);
      const opening=showActual ? frame.gripperOpeningM : frame.desiredGripperOpeningM;
      flange.scale.y=opening+.022;
      fingers.forEach((finger,i)=>{
        finger.position.set((x0+x1)/2,(i*2-1)*(opening/2+jawRadius),0);
      });
      supports.forEach(pad=>{pad.visible=showCargo});

      tcp.position.set(...pose.positionM);
      overlayPlan.visible=Boolean(showActual && frame.actual);
      overlayPlan.position.set(...frame.desired.positionM);
      axes.forEach(({vector},i)=>{
        liveAxes[i].position.copy(tcp.position);
        liveAxes[i].setDirection(new THREE.Vector3(...vector).applyQuaternion(toolRotation));
        referenceAxes[i].visible=Boolean(reference);
        if (reference) {
          const referencePose={positionM:pose.positionM,quatWxyz:reference};
          const points=[pose.positionM,triadEnd(referencePose,vector)];
          referenceAxes[i].geometry.setFromPoints(points.map(p=>new THREE.Vector3(...p)));
          referenceAxes[i].geometry.computeBoundingSphere();
          referenceAxes[i].computeLineDistances();
        }
      });

      payload.visible=showCargo && Boolean(frame.cargo);
      if (payload.visible) {
        payload.position.set(...frame.cargo.centerM);
        payload.quaternion.copy(quaternion(frame.cargo.quatWxyz));
        payloadMaterial.emissive.set(frame.cargo.attached ? 0x422700 : 0x010000);
      }

      pathObjects.forEach((line,i)=>{
        const count = props.paths[i].points.length;
        const position = trajectoryProgress && props.paths[i].kind==='actual' ? trajectoryProgress : count;
        line.geometry.setDrawRange(0,Math.min(count,position));
      });

      obstacleMaterial.color.set(highlight ? '#ff7458' : '#cf8264');
      obstacleMaterial.opacity=highlight ? .66 : .43;
      draw();
    },
    dispose() {
      cancelAnimationFrame(pending);
      observer.disconnect();
      orbit.dispose();
      geometries.forEach(geometry=>geometry.dispose());
      materials.forEach(finish=>finish.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

function visiblePose(frame,showActual) {
  if (showActual && frame.actual) return frame.actual;
  return {...frame.desired,positionM:frame.desired.ikPositionM,quatWxyz:frame.desired.ikQuatWxyz};
}

function fallbackProjection(props) {
  const visibleBox=bounds(props);
  const center=visibleBox.getCenter(new THREE.Vector3());
  const size=visibleBox.getSize(new THREE.Vector3());
  const scale=340/size.length();
  return ([x,y,z])=>[
    320+scale*((x-center.x)*.84+(y-center.y)*.54),
    155+scale*((x-center.x)*.33-(y-center.y)*.51-(z-center.z)*.80),
  ];
}

function Projection({frame,paths,showActual,showCargo,trajectoryProgress,highlight,reference,...props}) {
  const {cargo,obstacle}=props;
  const project=fallbackProjection({...props,frame,paths});
  const pose=visiblePose(frame,showActual);
  const points=pose.pointsM.map(project);
  const tcp=project(pose.positionM);
  const positions=(worldPoints)=>worldPoints.map(p=>project(p).join(',')).join(' ');

  function box(center,halfSize,fill,stroke,orientation) {
    const rotate=orientation ? quaternion(orientation) : new THREE.Quaternion();
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([x,y])=>[-1,1].map(z=>
      new THREE.Vector3(x*halfSize[0],y*halfSize[1],z*halfSize[2]).applyQuaternion(rotate)
        .add(new THREE.Vector3(...center)).toArray()
    ));
    return [[0,2,3,1],[2,4,5,3],[1,3,5,7]].map((face,i)=>
      <polygon key={i} points={positions(face.map(index=>corners[index]))} fill={fill}
        fillOpacity={.37+i*.13} stroke={stroke} strokeWidth="1.5" />);
  }

  return <svg className="six-projection" viewBox="0 0 640 300" role="img" aria-label="6축 로봇팔과 TCP 궤적의 등각 투영">
    {Array.from({length:21},(_,i)=>{
      const offset=(i-10)*.10;
      return <g key={i} stroke="#43423f" strokeWidth=".8">
        <polyline points={positions([[-.7,offset,0],[1.2,offset,0]])}/>
        <polyline points={positions([[offset,-1,0],[offset,1,0]])}/>
      </g>;
    })}
    {showCargo && [cargo.startCenterM,cargo.goalCenterM].map(([x,y,z],i)=>
      <g key={i}>{box([x,y,z-cargo.halfSizeM[2]],[.034,.034,.002],'#55718e','#6b86a2')}</g>
    )}
    {box(obstacle.centerM,obstacle.halfSizeM,highlight?'#ff7458':'#a26050','#ff9f6b')}
    {paths.map(({kind,points})=><polyline key={kind} points={positions(kind==='actual' && trajectoryProgress ? points.slice(0,trajectoryProgress) : points)}
      fill="none" stroke={pathColors[kind]} strokeWidth="2" strokeDasharray={kind==='actual' ? undefined : '5 4'} />)}
    <polyline points={points.map(p=>p.join(',')).join(' ')} fill="none" stroke="#33322f" strokeWidth="16" strokeLinejoin="round" strokeLinecap="round"/>
    <polyline points={points.map(p=>p.join(',')).join(' ')} fill="none" stroke="#d3d2cf" strokeWidth="10" strokeLinejoin="round" strokeLinecap="round"/>
    {points.slice(0,-1).map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i<3?8:5.5} fill="#474643"
      stroke={i<3?'#7fb8ff':'#ff9f6b'} strokeWidth="2"/>)}
    {[-1,1].map(sign=>{
      const opening=showActual ? frame.gripperOpeningM : frame.desiredGripperOpeningM;
      const y=sign*(opening/2+props.gripper.fingerRadiusM);
      const tips=[props.gripper.fingerStartXFromTcpM,props.gripper.fingerEndXFromTcpM].map(x=>
        new THREE.Vector3(x,y,0).applyQuaternion(quaternion(pose.quatWxyz))
          .add(new THREE.Vector3(...pose.positionM)).toArray()
      );
      return <polyline key={sign} points={positions(tips)} fill="none" stroke="#c4c3c0" strokeWidth="3" />;
    })}
    {showCargo && frame.cargo && box(frame.cargo.centerM,cargo.halfSizeM,'#e5a340','#ffd17c',frame.cargo.quatWxyz)}
    {showActual && frame.actual && <circle cx={project(frame.desired.positionM)[0]} cy={project(frame.desired.positionM)[1]} r="4" fill="#7fb8ff" />}
    <circle cx={tcp[0]} cy={tcp[1]} r="4" fill="#5fdcb0" />
    {axes.map(({vector,color})=>{
      const [x,y]=project(triadEnd(pose,vector));
      const [rx,ry]=reference ? project(triadEnd({positionM:pose.positionM,quatWxyz:reference},vector)) : tcp;
      return <g key={color}>
        {reference && <line x1={tcp[0]} y1={tcp[1]} x2={rx} y2={ry} stroke={color} strokeDasharray="2 2"/>}
        <line x1={tcp[0]} y1={tcp[1]} x2={x} y2={y} stroke={color} strokeWidth="2.1"/>
        <circle cx={x} cy={y} r="2" fill={color}/>
      </g>;
    })}
  </svg>;
}

export function SixScene(props) {
  const {paths, label}=props;
  const host=useRef(null);
  const scene=useRef(null);
  const [fallback,setFallback]=useState(false);

  useLayoutEffect(()=>{
    try {
      scene.current=buildScene(host.current,props);
    } catch {
      setFallback(true);
      return;
    }
    const element=host.current.querySelector('canvas');
    function loseContext(event) {
      event.preventDefault();
      setFallback(true);
    }
    element?.addEventListener('webglcontextlost',loseContext);
    return ()=>{
      element?.removeEventListener('webglcontextlost',loseContext);
      scene.current?.dispose();
      scene.current=null;
    };
  },[]);

  useLayoutEffect(()=>{
    scene.current?.update(props);
  },[props]);

  return <div className="six-scene">
    <div className="six-viewport" ref={host} hidden={fallback} role="img" aria-label="회전 가능한 6축 로봇팔과 TCP 궤적" />
    {fallback && <Projection {...props}/>}
    <div className="six-stage">
      {label && <strong>{label}</strong>}
      <span className="six-axes"><b>TCP</b>{axes.map(({color},i)=><span key={color} style={{color}}>{'XYZ'[i]}</span>)}</span>
    </div>
    <div className="six-scene-footer">
      <div className="six-legend">{paths.map(({kind,name})=><span key={kind} style={{'--trace':pathColors[kind]}}><i className={kind==='actual' ? 'solid' : ''}/>{name}</span>)}</div>
      {fallback ? <span className="six-fallback" role="status">등각 투영</span> : <button type="button" title="드래그로 회전 · 휠로 확대" onClick={()=>scene.current?.home()}>시점 초기화</button>}
    </div>
  </div>;
}
