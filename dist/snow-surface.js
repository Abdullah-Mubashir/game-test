'use strict';

window.createSnowSurface = function createSnowSurface(THREE, scene, map, unit, material) {
  const {width,height,snowDepthAt}=map;
  const reliefWidth=384, reliefHeight=216;
  const reliefBytes=new Uint8Array(reliefWidth*reliefHeight*4);
  for(let row=0;row<reliefHeight;row++) {
    for(let col=0;col<reliefWidth;col++) {
      const depth=snowDepthAt(col/(reliefWidth-1)*width,(1-row/(reliefHeight-1))*height);
      const offset=(row*reliefWidth+col)*4;
      const encoded=Math.round(depth/1.05*65535);
      reliefBytes[offset]=encoded>>8;
      reliefBytes[offset+1]=encoded&255;
      reliefBytes[offset+3]=255;
    }
  }
  const relief=new THREE.DataTexture(reliefBytes,reliefWidth,reliefHeight);
  relief.minFilter=relief.magFilter=THREE.LinearFilter;
  relief.needsUpdate=true;

  const compaction=document.createElement('canvas');
  compaction.width=1024;
  compaction.height=576;
  const stamp=compaction.getContext('2d',{alpha:false});
  const trailTexture=new THREE.CanvasTexture(compaction);
  trailTexture.generateMipmaps=false;
  trailTexture.minFilter=THREE.LinearFilter;
  const size=new THREE.Vector2(width*unit,height*unit);

  const heightShader=`
    uniform sampler2D snowRelief;
    uniform sampler2D snowTrail;
    uniform vec2 snowSize;
    varying vec2 vSnowUv;
    float readBaseSnow(vec2 st) {
      return dot(texture2D(snowRelief, st).rg, vec2(256.0, 1.0)) * (1.05 / 257.0);
    }
    float readSnowHeight(vec2 st, vec2 mark) {
      float base = readBaseSnow(st);
      float snow = smoothstep(0.012, 0.15, base);
      return max(0.0, base - mark.r * min(0.59, base * 0.97)
        + mark.g * snow * min(0.14, base * 0.31));
    }
  `;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      snowRelief:{value:relief},
      snowTrail:{value:trailTexture},
      snowSize:{value:size}
    });
    shader.vertexShader=heightShader+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        vSnowUv = uv;
        vec2 snowSample = vec2(0.103) / snowSize;
        vec2 sx = vec2(snowSample.x, 0.0);
        vec2 sy = vec2(0.0, snowSample.y);
        float gradientX = readSnowHeight(uv + sx, texture2D(snowTrail, uv + sx).rg)
          - readSnowHeight(uv - sx, texture2D(snowTrail, uv - sx).rg);
        float gradientY = readSnowHeight(uv + sy, texture2D(snowTrail, uv + sy).rg)
          - readSnowHeight(uv - sy, texture2D(snowTrail, uv - sy).rg);
        objectNormal = normalize(vec3(-gradientX, -gradientY, 0.206));
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        transformed.z += readSnowHeight(uv, texture2D(snowTrail, uv).rg);
      `);
    shader.fragmentShader=heightShader+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float snowBase = readBaseSnow(vSnowUv);
        vec2 snowMark = texture2D(snowTrail, vSnowUv).rg;
        vec2 snowPosition = vSnowUv * snowSize;
        float extent = max(length(dFdx(snowPosition)), length(dFdy(snowPosition)));
        float fine = sin(dot(snowPosition, vec2(235.0, 93.0)))
          * sin(dot(snowPosition, vec2(-71.0, 269.0))) * (1.0 - smoothstep(0.008, 0.037, extent));
        float windswept = sin(snowPosition.y * 26.0 + snowPosition.x * 9.0
          + sin(snowPosition.x * 1.8) * 2.5);
        float grain = 1.0 + 0.026 * fine + 0.018 * windswept * (1.0 - smoothstep(0.02, 0.13, extent));
        float compacted = smoothstep(0.11, 0.97, snowMark.r) * smoothstep(0.018, 0.21, snowBase);
        vec3 crystal = mix(vec3(0.63, 0.74, 0.82), vec3(0.88, 0.93, 0.96),
          smoothstep(0.045, 0.34, snowBase));
        crystal = mix(crystal, vec3(0.28, 0.41, 0.53), compacted * 0.72);
        crystal *= grain * (1.0 + snowMark.g * 0.13);
        float coverage = smoothstep(0.018, 0.134, snowBase);
        diffuseColor.rgb = mix(diffuseColor.rgb, crystal, coverage);
      `);
  };

  const capacity=180;
  const particles=[];
  const positions=new Float32Array(capacity*3);
  const pointSizes=new Float32Array(capacity);
  const opacity=new Float32Array(capacity);
  const powderGeometry=new THREE.BufferGeometry();
  for(const [name,values,size] of [['position',positions,3],['powderSize',pointSizes,1],['powderOpacity',opacity,1]]) {
    powderGeometry.setAttribute(name,new THREE.BufferAttribute(values,size).setUsage(THREE.DynamicDrawUsage));
  }
  powderGeometry.setDrawRange(0,0);
  const powderMaterial=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{pointScale:{value:520}},
    vertexShader:`
      attribute float powderSize;
      attribute float powderOpacity;
      uniform float pointScale;
      varying float vOpacity;
      void main() {
        vec4 point = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * point;
        gl_PointSize = clamp(powderSize * pointScale / max(0.1, -point.z), 1.0, 88.0);
        vOpacity = powderOpacity;
      }
    `,
    fragmentShader:`
      varying float vOpacity;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float body = 1.0 - smoothstep(0.07, 0.49, length(p));
        float detail = 0.85 + 0.15 * sin(p.x * 26.0) * cos(p.y * 21.0);
        gl_FragColor = vec4(0.76, 0.87, 0.94, vOpacity * body * body * detail);
        #include <colorspace_fragment>
      }
    `
  });
  const powder=new THREE.Points(powderGeometry,powderMaterial);
  powder.frustumCulled=false;
  scene.add(powder);

  let lastTextureTime=-Infinity, lastPrint=null, stampedCount=-1, stampedNumber=0;

  function reset() {
    lastTextureTime=-Infinity;
    lastPrint=null;
    stampedCount=-1;
    stampedNumber=0;
    particles.length=0;
    powderGeometry.setDrawRange(0,0);
  }

  function drawTrack(print, fade, depth) {
    stamp.save();
    stamp.globalAlpha=fade;
    stamp.translate(print.x,print.y);
    stamp.rotate(print.a);
    stamp.scale(depth>.23?7:5.5,depth>.23?4.5:3.7);
    const footprint=stamp.createRadialGradient(.03,0,.07,0,0,1);
    footprint.addColorStop(0,'rgb(230,0,0)');
    footprint.addColorStop(.48,'rgb(193,4,0)');
    footprint.addColorStop(.72,'rgb(57,117,0)');
    footprint.addColorStop(1,'rgb(0,0,0)');
    stamp.fillStyle=footprint;
    stamp.fillRect(-1,-1,2,2);
    stamp.fillStyle='rgba(35,0,0,.6)';
    for(const offset of [-.37,0,.37]) stamp.fillRect(offset,-.34,.105,.68);
    stamp.restore();
  }

  function updateTexture(tracks) {
    stamp.setTransform(1,0,0,1,0,0);
    stamp.globalCompositeOperation='source-over';
    stamp.fillStyle='#000';
    stamp.fillRect(0,0,compaction.width,compaction.height);
    stamp.setTransform(compaction.width/width,0,0,compaction.height/height,0,0);
    stamp.globalCompositeOperation='lighter';
    let previous=null;
    for(const print of tracks) {
      const depth=snowDepthAt(print.x,print.y);
      if(depth<.024) {
        previous=null;
        continue;
      }
      const fade=Math.min(1,print.life/4);
      if(depth>.23&&previous&&previous.depth>.23&&print.number===previous.print.number+1&&
        Math.hypot(print.x-previous.print.x,print.y-previous.print.y)<30) {
        stamp.lineCap='round';
        stamp.lineJoin='round';
        stamp.lineWidth=9;
        stamp.strokeStyle='rgba(94,23,0,'+Math.min(fade,previous.fade)*.84+')';
        stamp.beginPath();
        stamp.moveTo(previous.print.x,previous.print.y);
        stamp.lineTo(print.x,print.y);
        stamp.stroke();
      }
      drawTrack(print,fade,depth);
      previous={print,fade,depth};
    }
    trailTexture.needsUpdate=true;
  }

  function kickPowder(print,depth,sprint) {
    const count=depth>.24?(sprint?17:12):5;
    const fx=Math.cos(print.a), fz=Math.sin(print.a);
    for(let i=0;i<count&&particles.length<capacity;i++) {
      const fine=i%3!==0;
      const side=(Math.random()-.5)*(fine?1.35:2.2);
      const back=.4+Math.random()*(sprint?2.6:1.5);
      const duration=(fine?.65:.4)+Math.random()*.32;
      particles.push({
        x:print.x*unit+(Math.random()-.5)*.22,
        y:depth+.022+Math.random()*.055,
        z:print.y*unit+(Math.random()-.5)*.21,
        dx:-fx*back-fz*side,dz:-fz*back+fx*side,
        dy:.34+Math.random()*(fine?.97:1.38),
        life:duration,duration,size:fine?.19+Math.random()*.25:.036+Math.random()*.061,fine
      });
    }
  }

  function update(dt,time,tracks,player,wind,pointScale) {
    const newest=tracks.at(-1)?.number??0;
    const changed=tracks.length!==stampedCount||newest!==stampedNumber;
    if(changed||(time-lastTextureTime>=.105&&tracks.some(print=>print.life<4))) {
      updateTexture(tracks);
      lastTextureTime=time;
      stampedCount=tracks.length;
      stampedNumber=newest;
    }
    if(lastPrint!==null&&dt>0) {
      for(const print of tracks) if(print.number>lastPrint&&Math.hypot(print.x-player.x,print.y-player.y)<37) {
        const depth=snowDepthAt(print.x,print.y);
        if(depth>.04) kickPowder(print,depth,player.sprinting);
      }
    }
    lastPrint=Math.max(lastPrint??0,newest);
    let live=0;
    for(const p of particles) {
      p.life-=dt;
      if(p.life<=0) continue;
      p.dy-=dt*(p.fine?1.55:3.9);
      p.x+=(p.dx+wind*.9)*dt;
      p.y+=p.dy*dt;
      p.z+=(p.dz+wind*.28)*dt;
      const ground=snowDepthAt(p.x/unit,p.z/unit);
      if(p.y<ground) {
        p.y=ground+.016;
        p.dy=Math.max(0,-p.dy*.20);
        p.dx*=.88;
        p.dz*=.88;
        if(!p.fine) p.life=Math.min(p.life,.13);
      }
      const progress=1-p.life/p.duration;
      positions[live*3]=p.x;
      positions[live*3+1]=p.y;
      positions[live*3+2]=p.z;
      pointSizes[live]=p.size*(1+progress*(p.fine?1.65:.26));
      opacity[live]=(p.fine?.41:.86)*Math.min(p.life*6,1)*(p.fine?Math.min(.36+progress*7,1):1);
      particles[live++]=p;
    }
    particles.length=live;
    powderGeometry.setDrawRange(0,live);
    if(live) for(const attribute of Object.values(powderGeometry.attributes)) attribute.needsUpdate=true;
    powderMaterial.uniforms.pointScale.value=pointScale;
  }

  return {reset,update};
};
