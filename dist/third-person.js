'use strict';

window.createThirdPersonView = function createThirdPersonView(THREE, canvas, map) {
  const unit=.052;
  const sky=0x97aebc;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(sky);
  scene.fog=new THREE.FogExp2(sky,.045);
  const camera=new THREE.PerspectiveCamera(57,1,.09,125);
  const aimPoint=new THREE.Vector3(), shoulder=new THREE.Vector3(), look=new THREE.Vector3();
  const operator=window.createSnowOperator(THREE,Math.min(8,renderer.capabilities.getMaxAnisotropy()));
  const hemisphere=new THREE.HemisphereLight(0xe9f5ff,0x546472,2.05);
  const sun=new THREE.DirectionalLight(0xffebd3,1.45);
  sun.position.set(-12,14,-8);
  scene.add(operator.model,hemisphere,sun);

  const texture=new THREE.CanvasTexture(map.terrain);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
  const snowMaterial=new THREE.MeshStandardMaterial({map:texture,roughness:.94});
  const snowSurface=window.createSnowSurface(THREE,scene,map,unit,snowMaterial);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(map.width*unit,map.height*unit,362,204),snowMaterial);
  floor.rotation.x=-Math.PI/2;
  floor.position.set(map.width*unit/2,0,map.height*unit/2);
  scene.add(floor);
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(260,260),new THREE.MeshBasicMaterial({color:0x557582}));
  sea.rotation.x=-Math.PI/2;
  sea.position.set(floor.position.x,-.05,floor.position.z);
  scene.add(sea);

  const box=new THREE.BoxGeometry(1,1,1);
  const sphere=new THREE.SphereGeometry(1,12,8);
  const ring=new THREE.RingGeometry(.94,1,40).rotateX(-Math.PI/2);
  const post=new THREE.CylinderGeometry(.025,.14,1,7);
  const dark=new THREE.MeshStandardMaterial({color:0x273941,roughness:.82});
  const metal=new THREE.MeshStandardMaterial({color:0x677a80,roughness:.55,metalness:.34});
  const light=new THREE.MeshBasicMaterial({color:0xfdc289});
  const ready=new THREE.MeshBasicMaterial({color:0x94f1d7});
  const scans=new THREE.MeshBasicMaterial({color:0x93dae2,transparent:true,opacity:.65,depthWrite:false});
  const shadow=new THREE.MeshBasicMaterial({color:0x1b3540,transparent:true,opacity:.25,depthWrite:false});

  function mesh(parent,geo,material,x,y,z,sx=1,sy=1,sz=1) {
    const child=new THREE.Mesh(geo,material);
    child.position.set(x,y,z);
    child.scale.set(sx,sy,sz);
    parent.add(child);
    return child;
  }

  function place(object,point,height=0) {
    object.position.set(point.x*unit,height,point.y*unit);
  }

  function groundMark(parent,radius,material) {
    return mesh(parent,ring,material,0,.022,0,radius,1,radius);
  }

  const contactShadow=mesh(scene,sphere,shadow,0,.015,0,.36,.011,.25);
  for(let i=0;i<map.upper.length-1;i++) {
    for(const edge of [map.upper,map.lower]) {
      const [x,z]=edge[i];
      const buoy=mesh(scene,post,metal,x*unit,.24+map.snowDepthAt(x,z),z*unit,.64,.48,.64);
      mesh(buoy,box,i%3?ready:light,0,.53,0,.13,.12,.13);
    }
  }

  function station(point,kind) {
    const group=new THREE.Group();
    scene.add(group);
    place(group,point,map.snowDepthAt(point.x,point.y)*.82);
    const baseSize=kind==='evac'?1.28:.65;
    mesh(group,box,dark,0,.14,0,baseSize,.28,baseSize);
    const mastHeight=kind==='cache'?.24:1.3;
    if(kind==='cache') mesh(group,box,metal,0,.28,0,.49,.24,.37);
    else mesh(group,post,metal,0,mastHeight/2,0,1,mastHeight,1);
    const lamp=mesh(group,box,light,0,mastHeight+.17,0,.2,.14,.26);
    groundMark(group,kind==='evac'?1.45:.79,scans);
    return {group,lamp};
  }

  const relays=map.stops.map(point=>station(point,'relay'));
  const cache=station(map.cache,'cache');
  const evac=station(map.evac,'evac');
  const mastViews=map.masts.map(point=>{
    const tower=station(point,'mast');
    const arm=mesh(tower.group,box,metal,0,1.6,0,.47,.14,.16);
    mesh(arm,box,light,.5,0,0,.24,.76,.8);
    return {...tower,arm};
  });

  const signalMaterial=new THREE.MeshBasicMaterial({color:0xffcd91,transparent:true,opacity:.77,depthWrite:false});
  const targetRing=groundMark(scene,1,signalMaterial);
  const markerGroup=new THREE.Group();
  scene.add(markerGroup);
  const diamond=mesh(markerGroup,box,signalMaterial,0,2.06,0,.24,.24,.24);
  diamond.rotation.z=Math.PI/4;

  const enemyViews=new Map();
  const wreckViews=new Map();
  const eye=new THREE.MeshBasicMaterial({color:0xffae7b});
  const alertEye=new THREE.MeshBasicMaterial({color:0xff6949});
  const tagEye=new THREE.MeshBasicMaterial({color:0xa2f3e4});
  const wreckMetal=new THREE.MeshStandardMaterial({color:0x43595b,roughness:.87});

  function makeEnemy(bot) {
    const node=new THREE.Group();
    scene.add(node);
    const drone=bot.type==='drone';
    const turret=bot.type==='turret';
    const body=mesh(node,box,metal,0,drone?.89:1,0,drone?.8:.91,drone?.28:.46,drone?.63:.57);
    const status=mesh(body,box,eye,.55,0,0,.12,.44,.74);
    const legs=[];
    for(const side of [-1,1]) {
      if(drone) {
        mesh(node,box,dark,-.04,.88,side*.54,.64,.18,.3);
        mesh(node,box,metal,-.11,.98,side*.49,.11,.055,.48);
      } else {
        const leg=new THREE.Group();
        leg.position.set(-.045,.86,side*.29);
        node.add(leg);
        mesh(leg,box,dark,0,-.28,0,.17,.68,.14);
        mesh(leg,box,metal,.11,-.69,0,.36,.15,.23);
        legs.push(leg);
      }
    }
    if(turret || bot.type==='walker') mesh(body,box,dark,.54,-.32,.36,.69,.26,.26);
    return {node,body,status,legs,phase:bot.phase};
  }

  function syncObjects(objects, views, create, update) {
    for(const [object,node] of views) {
      if(objects.includes(object)) continue;
      scene.remove(node.node);
      views.delete(object);
    }
    for(const object of objects) {
      if(!views.has(object)) views.set(object,create(object));
      update(views.get(object),object);
    }
  }

  function linePool(limit, opacity) {
    const positions=new Float32Array(limit*6);
    const colors=new Float32Array(limit*6);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3).setUsage(THREE.DynamicDrawUsage));
    const lines=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity}));
    lines.frustumCulled=false;
    scene.add(lines);
    let count=0;
    return {
      clear() {count=0;},
      add(x1,y1,z1,x2,y2,z2,color) {
        if(count===limit) return;
        const i=count++*6;
        positions[i]=x1; positions[i+1]=y1; positions[i+2]=z1;
        positions[i+3]=x2; positions[i+4]=y2; positions[i+5]=z2;
        colors[i]=colors[i+3]=color.r;
        colors[i+1]=colors[i+4]=color.g;
        colors[i+2]=colors[i+5]=color.b;
      },
      update() {
        geo.setDrawRange(0,count*2);
        geo.attributes.position.needsUpdate=true;
        geo.attributes.color.needsUpdate=true;
      }
    };
  }

  const tracerLines=linePool(260,1);
  const driftLines=linePool(230,.36);
  const playerTracer=new THREE.Color(0xffedb4);
  const enemyTracer=new THREE.Color(0xff9571);
  const repairTracer=new THREE.Color(0x94f3d3);
  const snowColor=new THREE.Color(0xe8f9ff);
  const flakes=Array.from({length:204},(_,i)=>[
    ((i*37)%101)/101,((i*61)%103)/103,((i*79)%107)/107,.52+(i%7)*.095
  ]);
  const pulse=groundMark(scene,1,scans);
  const distraction=groundMark(scene,1,new THREE.MeshBasicMaterial({color:0xdac5ff,transparent:true,opacity:.65,depthWrite:false}));
  let heading=0, pitch=-.14, distance=3.9, followHeight=1.65, armLength=distance;
  let cameraReady=false, lastX=0,lastY=0;
  let width=0,height=0;

  function reset(player) {
    heading=player.a;
    pitch=-.14;
    cameraReady=false;
    lastX=player.x;
    lastY=player.y;
    operator.reset(heading);
    snowSurface.reset();
  }

  function turn(dx,dy=0) {
    heading+=dx*.006;
    pitch=THREE.MathUtils.clamp(pitch-dy*.005,-1.03,.65);
  }

  function zoom(amount) {
    distance=THREE.MathUtils.clamp(distance+amount,2.65,5.55);
  }

  function movement(x,y) {
    return [-y*Math.cos(heading)-x*Math.sin(heading),-y*Math.sin(heading)+x*Math.cos(heading)];
  }

  function aim(player, pointer) {
    player.a=heading;
    pointer.x=player.x+Math.cos(heading)*172;
    pointer.y=player.y+Math.sin(heading)*172;
    pointer.inside=true;
  }

  function render(dt,state) {
    const {player,time,visualRange,wind}=state;
    const x=player.x*unit,z=player.y*unit;
    const depth=map.snowDepthAt(player.x,player.y);
    const footing=depth*.32;
    const fx=Math.cos(heading),fz=Math.sin(heading);
    const dx=(player.x-lastX)*unit,dz=(player.y-lastY)*unit;
    const speed=dt?Math.hypot(dx,dz)/dt:0;
    lastX=player.x;
    lastY=player.y;
    operator.model.position.x=x;
    operator.model.position.z=z;
    operator.pose(dt,{
      speed,heading,lookPitch:pitch,snowDepth:depth,sprinting:player.sprinting,crouch:player.crouch,carrying:Boolean(player.wreck),
      sideways:speed>.1?(dz*fx-dx*fz)/Math.hypot(dx,dz):0,
      forward:speed>.1?(dx*fx+dz*fz)/Math.hypot(dx,dz):0,
      shot:player.shot,reload:player.reload,dead:player.hp<=0
    });
    operator.model.position.y+=footing;
    contactShadow.visible=depth<.23;
    place(contactShadow,player,depth+.016);
    const heightTarget=(player.crouch?1.17:1.64)+footing;
    const armTarget=distance+(player.sprinting?.4:player.crouch?-.27:0);
    followHeight=cameraReady?THREE.MathUtils.damp(followHeight,heightTarget,11,dt):heightTarget;
    armLength=cameraReady?THREE.MathUtils.damp(armLength,armTarget,9,dt):armTarget;
    cameraReady=true;
    const horizontal=Math.cos(pitch);
    look.set(fx*horizontal,Math.sin(pitch),fz*horizontal);
    shoulder.set(x-fz*.74,followHeight,z+fx*.74);
    // Shorten the shoulder arm at ground level when orbiting upward.
    const safeArm=look.y>0?Math.min(armLength,(shoulder.y-.34)/look.y):armLength;
    camera.position.copy(shoulder).addScaledVector(look,-safeArm);
    const cameraSnow=map.snowDepthAt(camera.position.x/unit,camera.position.z/unit);
    camera.position.y=Math.max(camera.position.y,cameraSnow+.27);
    camera.lookAt(shoulder);
    camera.updateMatrixWorld();
    aimPoint.set(x+fx*9.2,.92+footing,z+fz*9.2);
    scene.fog.density=.027+(1-visualRange/245)*.07;

    const rect=canvas.getBoundingClientRect();
    const nextWidth=Math.max(1,Math.round(rect.width)), nextHeight=Math.max(1,Math.round(rect.height));
    if(nextWidth!==width || nextHeight!==height) {
      width=nextWidth; height=nextHeight;
      camera.aspect=width/height;
      camera.updateProjectionMatrix();
      renderer.setSize(width,height,false);
    }

    relays.forEach((view,index)=>{view.lamp.material=state.relays[index].active?ready:light;});
    cache.group.visible=!state.relays[1].active&&!player.powerCell;
    evac.lamp.material=state.relays[1].active?ready:metal;
    mastViews.forEach((view,index)=>{
      const mast=state.masts[index];
      view.arm.rotation.y=-state.sweepAngle(mast);
      view.arm.visible=!mast.offline;
      view.lamp.material=mast.offline?dark:eye;
    });
    const target=state.target;
    const targetHeight=map.snowDepthAt(target.x,target.y);
    place(targetRing,target,targetHeight+.045);
    const targetRadius=1+.21*Math.sin(time*3);
    targetRing.scale.set(targetRadius,1,targetRadius);
    place(markerGroup,target,targetHeight);
    diamond.rotation.y=time;
    diamond.position.y=2+.16*Math.sin(time*3);

    const inRange=(point,extra=0)=>Math.hypot(point.x-player.x,point.y-player.y)<visualRange+extra;
    syncObjects(state.enemies,enemyViews,makeEnemy,(view,bot)=>{
      const drone=bot.type==='drone';
      const turret=bot.type==='turret';
      view.node.visible=inRange(bot,turret?74:26)||bot.mark>0;
      const depth=map.snowDepthAt(bot.x,bot.y);
      place(view.node,bot,drone?depth+.06*Math.sin(time*6+bot.phase):depth*.41);
      view.node.rotation.y=-bot.angle;
      view.status.material=bot.stun||bot.mark>0?tagEye:bot.state==='alert'?alertEye:eye;
      if(!turret && !bot.stun) view.phase+=dt*(bot.state==='patrol'?4:7);
      view.legs.forEach((leg,i)=>{
        leg.rotation.z=turret?0:Math.sin(view.phase+i*Math.PI)*.33;
      });
    });
    syncObjects(state.wrecks,wreckViews,()=>({node:mesh(scene,box,wreckMetal,0,0,0,.6,.22,.45)}),(view,wreck)=>{
      const carrying=player.wreck===wreck;
      view.node.visible=!wreck.hidden&&(carrying||inRange(wreck,20));
      const flight=wreck.flight;
      const base=carrying?footing:map.snowDepthAt(wreck.x,wreck.y);
      place(view.node,carrying?{x:player.x+fx*12,y:player.y+fz*12}:wreck,
        base+(carrying?(player.crouch?.71:1):flight?.16+Math.sin(flight.time/.4*Math.PI)*.73:.11));
      view.node.rotation.y=-wreck.a;
    });

    pulse.visible=state.scan>0||Boolean(state.ring);
    if(pulse.visible) {
      const radius=(state.scan>0?(1-state.scan/1.3)*475:(1-state.ring.life/.55)*145)*unit;
      const point=state.scan>0?player:state.ring;
      place(pulse,point,map.snowDepthAt(point.x,point.y)+.07);
      pulse.scale.set(radius,1,radius);
    }
    distraction.visible=Boolean(state.lure);
    if(state.lure) {
      place(distraction,state.lure,map.snowDepthAt(state.lure.x,state.lure.y)+.07);
      const radius=.25+2.35*(1-state.lure.life/state.lure.duration);
      distraction.scale.set(radius,1,radius);
    }
    tracerLines.clear();
    for(const shot of state.bullets) if(inRange(shot,45)) {
      tracerLines.add((shot.x-shot.dx*.019)*unit,.92,(shot.y-shot.dy*.019)*unit,shot.x*unit,.92,shot.y*unit,
        shot.repairTarget?repairTracer:shot.friendly?playerTracer:enemyTracer);
    }
    tracerLines.update();

    driftLines.clear();
    for(const [u,v,w,rate] of flakes) {
      const px=x-9+((u*18+time*(2.15+wind*2.5)*rate)%18);
      const py=.24+((v*5-time*.19*rate)%5+5)%5;
      const pz=z-8+((w*16+time*.86*rate)%16);
      driftLines.add(px-(.10+wind*.16)*rate,py+.026,pz-.037,px,py,pz,snowColor);
    }
    driftLines.update();
    snowSurface.update(dt,time,state.tracks,player,wind,height*renderer.getPixelRatio()*.91);
    renderer.render(scene,camera);

    const sight=aimPoint.project(camera);
    const targetDistance=Math.hypot(target.x-player.x,target.y-player.y)*unit;
    const bearing=Math.atan2(target.y-player.y,target.x-player.x)-heading;
    const relative=Math.atan2(Math.sin(bearing),Math.cos(bearing));
    return {sight,distance:targetDistance,bearing:relative};
  }

  return {reset,render,turn,zoom,movement,aim,toggleOutfit:operator.toggleOutfit,getOutfit:operator.getOutfit,
    isAvailable:()=>!renderer.getContext().isContextLost()};
};
