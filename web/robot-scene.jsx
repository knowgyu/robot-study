import React, {useLayoutEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {ArmDiagram} from './diagrams.jsx';
import {createOverlay, frameView} from './overlay3d.js';
import {forward, lower, radians, shoulderHeight, targetRange, upper} from './kinematics.js';

const up = new THREE.Vector3(0, 0, 1);
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const floor = 0x141413;
const blue = 0x4f93f0;
const orange = 0xf0793a;
const mint = 0x5fdcb0;
const clamp = (value,[min,max]) => Math.min(max, Math.max(min,value));

function buildScene(host) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(floor);
  const camera = new THREE.PerspectiveCamera(38, 1, .03, 12);
  camera.up.copy(up);
  const renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.domElement.dataset.renderer = 'three';
  renderer.domElement.setAttribute('aria-hidden','true');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.append(renderer.domElement);

  const controls = new OrbitControls(camera,renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 1.05;
  controls.maxDistance = 5;
  controls.maxPolarAngle = Math.PI * .54;
  controls.minPolarAngle = .14;
  let showingReach = false;
  let closeUp = false;
  let view = null;

  function home() {
    if(view)return frameView(camera,controls,view);
    controls.target.set(.10,0,showingReach ? .52 : .45);
    if(closeUp)controls.target.set(.05,0,.43);
    const distance = Math.max(closeUp ? 1.52 : showingReach ? 2.05 : 1.82, 1.73 / camera.aspect);
    camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(1.2,-1.95,1.05).normalize(),distance);
    controls.update();
  }

  const hemi = new THREE.HemisphereLight(0xeef2f7,0x4a4a4c,1.65);
  const key = new THREE.DirectionalLight(0xffeee0,2.2);
  key.position.set(1.7,-2.2,3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-1.1,right:1.1,top:1.15,bottom:-1.15,near:.1,far:7});
  key.shadow.bias = -.0002;
  key.shadow.normalBias = .015;
  const fill = new THREE.DirectionalLight(0xc9d6e6,1.15);
  fill.position.set(-1.3,1.5,1.2);
  scene.add(hemi,key,fill);

  const track = new Set();
  function standard(color,roughness=.3,metalness=.28) {
    const material = new THREE.MeshStandardMaterial({color,roughness,metalness});
    track.add(material);
    return material;
  }
  const shell = standard(0xe8e7e4,.35,.22);
  const graphite = standard(0x42413e,.39,.24);
  const dark = standard(0x1b1a17,.53,.16);
  const silver = standard(0xc8c7c4,.32,.48);
  const shoulderPaint = standard(blue,.34,.25);
  const elbowPaint = standard(orange,.35,.22);
  const endpoint = new THREE.MeshBasicMaterial({color:mint});
  track.add(endpoint);
  function mesh(geometry,material,parent,position=[0,0,0]) {
    const object = new THREE.Mesh(geometry,material);
    object.position.fromArray(position);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    track.add(geometry);
    return object;
  }
  function cylinder(parent, radius, thickness, material, position, axis, topRadius=radius) {
    const part = mesh(new THREE.CylinderGeometry(topRadius,radius,thickness,36),material,parent,position);
    if(axis==='z')part.rotation.x=Math.PI/2;
    if(axis==='x')part.rotation.z=-Math.PI/2;
    return part;
  }
  function box(parent,size,radius,material,position) {
    return mesh(new RoundedBoxGeometry(...size,3,radius),material,parent,position);
  }

  const ground = mesh(new THREE.PlaneGeometry(30,30),new THREE.ShadowMaterial({opacity:.42}),scene,[0,0,-.012]);
  track.add(ground.material);
  ground.castShadow = false;
  const grid = new THREE.GridHelper(4,40,0x45617d,0x43423f);
  grid.rotateX(Math.PI/2);
  grid.position.z=-.010;
  grid.material.transparent=true;
  grid.material.opacity=.53;
  scene.add(grid);
  track.add(grid.geometry);
  track.add(grid.material);

  cylinder(scene,.158,.042,graphite,[0,0,.022],'z');
  cylinder(scene,.139,.025,silver,[0,0,.055],'z');
  cylinder(scene,.126,.064,dark,[0,0,.098],'z');
  for(let i=0;i<4;i++){
    const a=(i+.5)*Math.PI/2;
    cylinder(scene,.010,.006,dark,[.135*Math.cos(a),.135*Math.sin(a),.045],'z');
  }
  const tower = new THREE.Group();
  scene.add(tower);
  cylinder(tower,.105,.028,shoulderPaint,[0,0,.143],'z');
  box(tower,[.148,.154,.264],.033,shell,[0,0,.283]);
  box(tower,[.055,.160,.095],.012,graphite,[.046,0,.231]);
  for(let i=0;i<4;i++)box(tower,[.031,.010,.009],.003,dark,[.079,0,.211+.016*i]);

  function joint(radius,width,accent) {
    const j = new THREE.Group();
    scene.add(j);
    cylinder(j,radius,width,graphite,[0,0,0],'y');
    for(const sign of [-1,1]){
      cylinder(j,radius*.90,.012,accent,[0,sign*(width/2+.004),0],'y');
      cylinder(j,radius*.52,.010,silver,[0,sign*(width/2+.014),0],'y');
      cylinder(j,radius*.22,.007,dark,[0,sign*(width/2+.021),0],'y');
    }
    return j;
  }
  const shoulder = joint(.079,.183,shoulderPaint);
  const elbow = joint(.058,.132,elbowPaint);

  function link(length,width,accent) {
    const group = new THREE.Group();
    scene.add(group);
    box(group,[length-.065,width,width*.89],.032,shell,[length/2,0,0]);
    box(group,[length-.103,.012,width*.50],.012,accent,[length/2,-width/2,0]);
    box(group,[length-.103,.012,width*.50],.012,accent,[length/2,width/2,0]);
    return group;
  }
  const upperLink = link(upper,.105,shoulderPaint);
  const lowerLink = link(lower,.080,elbowPaint);
  cylinder(lowerLink,.041,.042,graphite,[lower-.039,0,0],'x');
  cylinder(lowerLink,.033,.019,silver,[lower-.012,0,0],'x');
  const tcp = mesh(new THREE.SphereGeometry(.012,18,12),endpoint,scene);
  tcp.castShadow=false;

  const sweep = new THREE.Group();
  sweep.visible=false;
  scene.add(sweep);
  const sweepMaterial = new THREE.MeshBasicMaterial({color:0x56ba9d});
  track.add(sweepMaterial);
  const sweepThickness = .0055;
  const sweepArc = mesh(new THREE.TorusGeometry(1,sweepThickness,8,40),sweepMaterial,sweep);
  const sweepOrigin = mesh(new THREE.TorusGeometry(.015,.0028,8,24),sweepMaterial,sweep);
  for(const part of [sweepArc,sweepOrigin]) {
    part.castShadow=false;
    part.receiveShadow=false;
  }
  const sweepPositions=sweepArc.geometry.getAttribute('position');
  sweepPositions.setUsage(THREE.DynamicDrawUsage);
  // The torus UVs give each vertex's progress along the arc and around the tube.
  const sweepCoordinates=sweepArc.geometry.getAttribute('uv');

  function updateSweep(start,q,yaw) {
    sweep.visible=Boolean(start && start[0]!==q[0] && start[1]===q[1] && start[2]===q[2]);
    if(!sweep.visible)return;

    const {r,z,points}=forward(start);
    const radius=Math.abs(r);
    sweep.visible=radius>1e-9;
    if(!sweep.visible)return;
    sweep.position.z=z;
    sweepOrigin.position.set(points[2][0],points[2][1],0);
    const thickness=Math.min(sweepThickness,radius/2);
    const startYaw=start[0]*radians;
    const firstAngle=Math.min(startYaw,yaw)+(r<0 ? Math.PI : 0);
    const span=Math.abs(yaw-startYaw);
    for(let i=0;i<sweepPositions.count;i++) {
      const angle=firstAngle+span*sweepCoordinates.getX(i);
      const section=2*Math.PI*sweepCoordinates.getY(i);
      const distance=radius+thickness*Math.cos(section);
      sweepPositions.setXYZ(i,distance*Math.cos(angle),distance*Math.sin(angle),thickness*Math.sin(section));
    }
    sweepPositions.needsUpdate=true;
    sweepArc.geometry.computeBoundingSphere();
  }

  const target = new THREE.Group();
  scene.add(target);
  const goalMaterial = new THREE.MeshBasicMaterial({color:mint});
  track.add(goalMaterial);
  const ring = mesh(new THREE.TorusGeometry(.028,.0035,10,48),goalMaterial,target);
  ring.rotation.x=Math.PI/2;
  ring.castShadow=false;
  const mark = mesh(new THREE.SphereGeometry(.006,12,8),goalMaterial,target);
  mark.castShadow=false;

  const velocityArrow = new THREE.ArrowHelper(up, new THREE.Vector3(), .1, 0xff9f6b);
  const velocityDirection = new THREE.Vector3();
  scene.add(velocityArrow);

  function guides(points,material) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    track.add(geometry);
    track.add(material);
    const object = new THREE.Line(geometry,material);
    scene.add(object);
    if(material.isLineDashedMaterial)object.computeLineDistances();
    return object;
  }
  const other = guides([new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],
    new THREE.LineDashedMaterial({color:0x9db9dd,dashSize:.018,gapSize:.013}));
  const elbowBase = guides([new THREE.Vector3(),new THREE.Vector3()],
    new THREE.LineDashedMaterial({color:0xff9f6b,dashSize:.018,gapSize:.012}));
  const elbowArc = guides(Array.from({length:33},()=>new THREE.Vector3()),
    new THREE.LineBasicMaterial({color:0xffbd8d}));
  elbowBase.material.depthTest=false;
  elbowArc.material.depthTest=false;
  const reach = new THREE.Group();
  scene.add(reach);
  const innerRadius = Math.abs(upper-lower);
  for (const radius of [innerRadius, upper+lower]) {
    const points = Array.from({length:81},(_,i)=>{
      const a=i/80*2*Math.PI;
      return new THREE.Vector3(radius*Math.cos(a),.002,shoulderHeight+radius*Math.sin(a));
    });
    const outline=guides(points,new THREE.LineBasicMaterial({color:0x88accb,transparent:true,opacity:.85,depthTest:radius!==innerRadius}));
    reach.add(outline);
  }
  const planeLines=[];
  for(let i=-7;i<=7;i++){
    const x=i*.1;
    planeLines.push(x,.003,-.2,x,.003,1.1);
  }
  for(let i=-2;i<=11;i++)planeLines.push(-.72,.003,i*.1,.72,.003,i*.1);
  const planeGeometry=new THREE.BufferGeometry();
  planeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(planeLines,3));
  const planeMaterial=new THREE.LineBasicMaterial({color:0x7296bc,transparent:true,opacity:.24});
  const workPlane=new THREE.LineSegments(planeGeometry,planeMaterial);
  scene.add(workPlane);
  track.add(planeGeometry);
  track.add(planeMaterial);

  function placeLink(group,start,yaw,pitch) {
    group.position.copy(start);
    group.rotation.set(0,-pitch,yaw,'ZYX');
  }
  const ray = new THREE.Raycaster();
  const overlay = createOverlay(scene,host);

  let frame = 0;
  function draw() {
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      renderer.render(scene,camera);
      overlay.place(camera);
    });
  }
  function resize() {
    const {clientWidth:width,clientHeight:height}=host;
    if(!width||!height)return;
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    if(view)home();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  controls.addEventListener('change',draw);
  resize();
  home();

  return {
    home,
    update({q,alternative,target:goal,lesson,step,sweepStart,showArm=true,velocity,items,labels,framing}) {
      if(JSON.stringify(framing ?? null)!==JSON.stringify(view)) {
        view=framing ?? null;
        home();
      }
      overlay.update(items,labels);
      const [a,b,c]=forward(q).points.map(v=>new THREE.Vector3(...v));
      const [yaw,lift,bend]=q.map(angle=>angle*radians);
      tower.rotation.z=yaw;
      shoulder.position.copy(a);
      shoulder.rotation.z=yaw;
      elbow.position.copy(b);
      elbow.rotation.z=yaw;
      placeLink(upperLink,a,yaw,lift);
      placeLink(lowerLink,b,yaw,lift+bend);
      tcp.position.copy(c);
      shoulder.visible=elbow.visible=upperLink.visible=lowerLink.visible=tcp.visible=showArm;
      const cartesianGoal=goal?.x!==undefined;
      const belowGround=Math.min(goal?.z ?? 0,showArm ? b.z : 0,showArm ? c.z : 0)<0;
      ground.visible=!(belowGround && (cartesianGoal || velocity));
      updateSweep(sweepStart,q,yaw);
      target.visible=Boolean(goal);
      if(goal) {
        target.position.set(goal.x ?? goal.r,goal.y ?? -.008,goal.z);
        target.rotation.z=cartesianGoal ? yaw : 0;
        goalMaterial.color.setHex(cartesianGoal ? 0xff9f6b : mint);
      }
      const speed=velocity ? velocityDirection.fromArray(velocity).length() : 0;
      velocityArrow.visible=speed>1e-8;
      if(velocityArrow.visible) {
        const length=speed*.44;
        const head=Math.min(.045,length*.4);
        velocityArrow.position.copy(c);
        velocityArrow.setDirection(velocityDirection.divideScalar(speed));
        velocityArrow.setLength(length,head,head*.65);
      }
      workPlane.visible=lesson==='ik';
      reach.visible=lesson==='ik' && step===2;
      if(reach.visible!==showingReach || closeUp!==(lesson==='map')) {
        showingReach=reach.visible;
        closeUp=lesson==='map';
        home();
      }
      other.visible=Boolean(alternative);
      if(alternative) {
        const attribute=other.geometry.getAttribute('position');
        forward(alternative).points.forEach(([x,y,z],index)=>attribute.setXYZ(index,x,y-.013,z));
        attribute.needsUpdate=true;
        other.geometry.computeBoundingSphere();
        other.computeLineDistances();
      }
      elbowBase.visible=elbowArc.visible=lesson==='fk' && step===1;
      if(elbowBase.visible) {
        const origin=b.clone().add(new THREE.Vector3(Math.sin(yaw),-Math.cos(yaw),0).multiplyScalar(.09));
        const point=(a,r)=>origin.clone().add(new THREE.Vector3(Math.cos(a)*Math.cos(yaw),Math.cos(a)*Math.sin(yaw),Math.sin(a)).multiplyScalar(r));
        elbowBase.geometry.setFromPoints([origin,point(lift,.16)]);
        elbowBase.geometry.computeBoundingSphere();
        elbowBase.computeLineDistances();
        elbowArc.geometry.setFromPoints(Array.from({length:33},(_,i)=>point(lift+bend*i/32,.096)));
        elbowArc.geometry.computeBoundingSphere();
      }
      draw();
    },
    pick(event) {
      const rect=host.getBoundingClientRect();
      ray.setFromCamera({
        x:(event.clientX-rect.left)/rect.width*2-1,
        y:1-(event.clientY-rect.top)/rect.height*2,
      },camera);
      const point=ray.ray.intersectPlane(plane,new THREE.Vector3());
      if(!point || Math.abs(ray.ray.direction.y)<.15)return null;
      return {
        r:clamp(Math.round(point.x*100)/100,targetRange.r),
        z:clamp(Math.round(point.z*100)/100,targetRange.z),
      };
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      key.shadow.dispose();
      velocityArrow.dispose();
      overlay.dispose();
      for(const resource of track)resource.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    }
  };
}

export function RobotScene(props) {
  const host=useRef(null), scene=useRef(null), pointer=useRef(null);
  const [failed,setFailed]=useState(false);
  useLayoutEffect(()=>{
    let instance;
    try { instance=buildScene(host.current); }
    catch { setFailed(true);return; }
    scene.current=instance;
    return ()=>{
      scene.current=null;
      instance.dispose();
    };
  },[]);
  useLayoutEffect(()=>{
    scene.current?.update(props);
  },[props]);
  function end(event) {
    const start=pointer.current;
    pointer.current=null;
    if(!props.onTarget || !start || event.button!==0 || Math.hypot(event.clientX-start[0],event.clientY-start[1])>5)return;
    const point=scene.current?.pick(event);
    if(point)props.onTarget(point);
  }
  if(failed)return <>
    <p className="scene-fallback" role="status">3D를 불러올 수 없어 {props.sweepStart ? '위에서 본 모습' : '옆면'}을 표시합니다.</p>
    <ArmDiagram {...props} view={props.sweepStart ? 'top' : 'side'} />
  </>;
  return <div className="scene3d">
    <div ref={host} className="arm-canvas orbit-canvas" role="img" aria-label="회전 가능한 3D 로봇팔"
      onPointerDown={event=>{pointer.current=[event.clientX,event.clientY];}} onPointerUp={end}
      onPointerCancel={()=>{pointer.current=null;}} />
    <div className="scene-actions">
      <span>{!props.framing && '드래그로 회전 · 휠로 확대'}</span>
      <button type="button" title="드래그로 회전 · 휠로 확대" onClick={()=>scene.current?.home()}>시점 초기화</button>
    </div>
  </div>;
}
