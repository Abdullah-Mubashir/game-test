'use strict';

function surfaceDetail(THREE,fabric) {
  const size=64;
  const pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const index=(y*size+x)*4;
    const grain=(Math.imul(x+31,149)^Math.imul(y+61,101))&31;
    const threads=18*Math.sin(x*Math.PI/2)*Math.sin(y*Math.PI/2)+12*Math.cos((x+y)*Math.PI/4);
    pixels[index]=128+(fabric?threads:grain-16);
    pixels[index+1]=(fabric?225:187)+grain;
    pixels[index+3]=255;
  }
  const texture=new THREE.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(2,2);
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

function roundedBox(THREE) {
  const geometry=new THREE.BoxGeometry(1,1,1,6,6,6);
  const {position,normal}=geometry.attributes;
  const point=new THREE.Vector3(), center=new THREE.Vector3();
  const low=new THREE.Vector3(-.395,-.395,-.395);
  const high=new THREE.Vector3(.395,.395,.395);
  for(let i=0;i<position.count;i++) {
    point.fromBufferAttribute(position,i);
    center.copy(point).clamp(low,high);
    point.sub(center).normalize();
    normal.setXYZ(i,point.x,point.y,point.z);
    point.multiplyScalar(.105).add(center);
    position.setXYZ(i,point.x,point.y,point.z);
  }
  return geometry;
}

function addSnowDust(material,snowAmount) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.operatorSnow=snowAmount;
    const varying='varying vec3 vSuitRest; varying float vSuitUp;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vSuitRest = position;
      vSuitUp = inverseTransformDirection(transformedNormal, viewMatrix).y;
    `);
    shader.fragmentShader='uniform float operatorSnow;\n'+varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float frostGrain = sin(dot(vSuitRest, vec3(51.0, 22.0, 43.0)))
        * cos(dot(vSuitRest, vec3(17.0, 67.0, 31.0)));
      float dust = smoothstep(0.03, 0.85, vSuitUp + frostGrain * 0.26)
        * smoothstep(-0.54, 0.78, frostGrain);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.74, 0.81), dust * operatorSnow * 0.48);
    `);
  };
}

window.createSnowOperator = function createSnowOperator(THREE, anisotropy=1) {
  const model = new THREE.Group();
  const weave = surfaceDetail(THREE,true);
  const grain = surfaceDetail(THREE,false);
  const uniform = new THREE.MeshStandardMaterial({color:0x839ba0,roughness:.98,roughnessMap:weave,bumpMap:weave,bumpScale:.005});
  const cordura = new THREE.MeshStandardMaterial({color:0x465455,roughness:1,roughnessMap:weave,bumpMap:weave,bumpScale:.004});
  const panels = new THREE.MeshStandardMaterial({color:0x3c4953,roughness:.74,roughnessMap:grain,bumpMap:grain,bumpScale:.003});
  const frost = new THREE.MeshStandardMaterial({color:0xb7cac7,roughness:.73,roughnessMap:grain,bumpMap:grain,bumpScale:.002});
  const visor = new THREE.MeshPhysicalMaterial({
    color:0x112d3c,metalness:.27,roughness:.24,clearcoat:.8,clearcoatRoughness:.19
  });
  const strap = cordura;
  const beacon = new THREE.MeshStandardMaterial({color:0x74d5cb, emissive:0x258d81, emissiveIntensity:.65});
  const hardware = new THREE.MeshStandardMaterial({color:0x829292,metalness:.57,roughness:.52});
  const patch = new THREE.MeshStandardMaterial({color:0xb26335,roughness:.83});
  const snowAmount={value:0};
  const materials=[uniform,cordura,panels,frost];
  const outfits={
    arctic:{source:window.arcticOperatorAtlas,tints:[0xd3e0e5,0xe8efef,0xc3d1d9,0xd4e3e6],gear:[],maps:[]},
    field:{source:window.fieldOperatorAtlas,tints:[0xf1ece2,0xe6ded0,0xddd1b9,0xe8e1cb],gear:[],maps:[]}
  };
  let outfit=outfits.field.source?'field':'arctic';
  for(const material of materials) addSnowDust(material,snowAmount);
  for(const [name,data] of Object.entries(outfits)) {
    if(!data.source) continue;
    new THREE.TextureLoader().load(data.source,atlas=>{
      atlas.colorSpace=THREE.SRGBColorSpace;
      atlas.anisotropy=anisotropy;
      data.maps=[[0,1],[1,1],[0,0],[1,0]].map(([x,y])=>{
        const map=atlas.clone();
        map.offset.set(x*.5+.018,y*.5+.018);
        map.repeat.set(.464,.464);
        return map;
      });
      if(outfit===name) setOutfit(name);
    });
  }

  function setOutfit(name) {
    if(!outfits[name]?.source) return outfit;
    outfit=name;
    const data=outfits[name];
    materials.forEach((material,i)=>{
      material.map=data.maps[i]||null;
      material.color.setHex(data.tints[i]);
      material.needsUpdate=true;
    });
    for(const [kit,{gear}] of Object.entries(outfits)) {
      for(const piece of gear) piece.visible=kit===name;
    }
    visor.color.setHex(name==='field'?0x302d27:0x112d3c);
    hardware.color.setHex(name==='field'?0x777251:0x829292);
    patch.color.setHex(name==='field'?0x91816a:0xb26335);
    return outfit;
  }

  function joint(name, parent, x, y, z) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x,y,z);
    parent.add(bone);
    return bone;
  }

  const pelvis = joint('pelvis',model,0,.91,0);
  const spine = joint('spine',pelvis,0,.14,0);
  const chest = joint('chest',spine,0,.27,0);
  const neck = joint('neck',chest,0,.23,0);
  const head = joint('head',neck,0,.10,0);

  function part(parent, geometry, material, x, y, z, sx=1, sy=1, sz=1) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    parent.add(mesh);
    return mesh;
  }

  const sphere = new THREE.SphereGeometry(1,16,12);
  const box = new THREE.BoxGeometry(1,1,1);
  const shell = roundedBox(THREE);
  function gear(kit,bone,mesh,material,x,y,z,sx,sy,sz) {
    const piece=part(bone,mesh,material,x,y,z,sx,sy,sz);
    outfits[kit].gear.push(piece);
    return piece;
  }
  const arctic=(...args)=>gear('arctic',...args);
  const field=(...args)=>gear('field',...args);
  part(pelvis,sphere,uniform,0,.013,0,.239,.137,.155);
  part(spine,shell,strap,0,-.037,.005,.452,.057,.341);
  part(spine,shell,hardware,0,-.037,.181,.084,.047,.026);
  arctic(chest,shell,cordura,0,.016,-.232,.399,.456,.22);
  arctic(chest,shell,panels,0,.052,-.349,.333,.324,.072);
  arctic(chest,shell,cordura,0,-.103,-.387,.294,.158,.054);
  const roll=arctic(chest,sphere,cordura,0,.247,-.216,.205,.062,.089);
  roll.rotation.y=.06;
  for(const side of [-1,1]) {
    arctic(chest,shell,strap,side*.178,.056,-.358,.032,.394,.024);
    part(chest,shell,strap,side*.154,.043,.169,.048,.345,.027).rotation.z=side*.12;
    arctic(chest,shell,cordura,side*.213,-.048,-.244,.081,.208,.14);
    arctic(chest,shell,hardware,side*.172,.118,-.379,.041,.04,.022);
    arctic(chest,shell,cordura,side*.117,-.07,.183,.116,.125,.069);
  }
  for(const y of [-.159,-.117,-.075]) arctic(chest,box,strap,0,y,-.419,.266,.016,.013);
  arctic(chest,shell,panels,0,.137,-.396,.132,.072,.027);
  arctic(chest,box,beacon,0,.139,-.413,.091,.026,.009);
  arctic(chest,box,patch,-.126,.063,-.391,.058,.027,.008);
  // Soft rucksack, plate carrier and stacked webbing modeled from the reference silhouettes.
  field(chest,shell,uniform,0,.046,-.272,.385,.472,.247).rotation.x=-.07;
  field(chest,shell,uniform,0,.222,-.273,.4,.112,.254).rotation.x=-.12;
  field(chest,shell,uniform,0,-.068,-.408,.313,.207,.086);
  field(chest,shell,cordura,0,-.215,-.259,.38,.069,.24);
  field(chest,shell,cordura,0,.021,.148,.374,.353,.104).rotation.x=.04;
  field(chest,shell,cordura,0,-.145,.105,.386,.11,.183);
  for(const x of [-.108,0,.108]) {
    field(chest,shell,uniform,x,-.073,.212,.094,.144,.093);
    field(chest,shell,uniform,x,-.022,.263,.099,.053,.029);
    field(chest,box,strap,x,-.063,.282,.019,.048,.009);
  }
  for(const y of [-.145,-.10,-.052,.096]) {
    field(chest,shell,strap,0,y,-.455,.304,.021,.015);
  }
  for(const y of [.026,.072,.119]) field(chest,shell,strap,0,y,.209,.301,.020,.018);
  for(const side of [-1,1]) {
    field(chest,shell,uniform,side*.196,-.105,-.248,.092,.186,.165).rotation.z=side*.09;
    field(chest,shell,strap,side*.135,.017,-.444,.028,.414,.02);
    field(chest,shell,hardware,side*.135,.132,-.457,.04,.04,.019);
  }
  field(chest,shell,patch,0,.152,-.411,.086,.034,.021);
  part(neck,sphere,cordura,0,-.018,0,.143,.103,.135);
  arctic(head,sphere,panels,0,.06,0,.142,.145,.148);
  part(head,sphere,frost,0,.103,-.009,.149,.142,.151);
  arctic(head,sphere,panels,0,.044,.108,.126,.071,.075);
  arctic(head,sphere,visor,0,.054,.128,.116,.049,.066);
  arctic(head,shell,panels,0,.096,-.146,.091,.07,.039);
  arctic(head,box,patch,0,.093,-.168,.051,.014,.008);
  field(head,sphere,cordura,0,.005,.012,.121,.111,.139);
  field(head,sphere,cordura,0,.029,.075,.117,.058,.09);
  field(head,sphere,panels,0,.094,.085,.148,.039,.132);
  field(head,sphere,visor,0,.069,.121,.118,.039,.091).rotation.x=-.09;
  field(head,shell,frost,0,.128,.133,.073,.058,.048);
  field(head,shell,strap,0,.123,-.15,.106,.043,.018);
  for(const side of [-1,1]) {
    arctic(head,shell,panels,side*.141,.08,-.006,.038,.125,.108);
    arctic(head,shell,hardware,side*.158,.051,-.008,.02,.045,.068);
    field(head,shell,frost,side*.14,.089,-.03,.038,.054,.139);
    field(head,shell,panels,side*.157,.092,-.031,.014,.028,.105);
    field(head,shell,strap,side*.113,.002,.012,.021,.105,.021).rotation.x=.27;
  }

  const limbs = [-1,1].map(side => {
    const suffix = side<0?'L':'R';
    const shoulder = joint('shoulder.'+suffix,chest,side*.275,.061,0);
    const elbow = joint('elbow.'+suffix,shoulder,0,-.285,0);
    const wrist = joint('wrist.'+suffix,elbow,0,-.254,0);
    const hip = joint('hip.'+suffix,pelvis,side*.128,0,0);
    const knee = joint('knee.'+suffix,hip,0,-.405,0);
    const ankle = joint('ankle.'+suffix,knee,0,-.39,0);
    part(shoulder,sphere,uniform,0,-.031,0,.113,.131,.111);
    arctic(shoulder,shell,panels,side*.079,-.064,-.013,.066,.147,.163).rotation.z=-side*.17;
    field(shoulder,shell,uniform,side*.084,-.088,.001,.055,.125,.132).rotation.z=-side*.12;
    field(shoulder,shell,strap,side*.114,-.069,.012,.013,.057,.08).rotation.z=-side*.12;
    arctic(wrist,sphere,panels,0,-.035,0,.073,.099,.065);
    field(wrist,sphere,cordura,0,-.042,0,.071,.101,.063);
    field(wrist,shell,panels,side*.024,-.041,-.05,.083,.072,.027);
    part(wrist,shell,strap,0,.022,0,.122,.055,.119);
    part(hip,sphere,uniform,0,-.036,0,.127,.119,.133);
    arctic(ankle,shell,cordura,0,-.029,.02,.167,.139,.211);
    arctic(ankle,shell,panels,0,-.061,.069,.177,.117,.269);
    arctic(ankle,shell,strap,0,-.103,.055,.184,.035,.281);
    field(ankle,shell,cordura,0,.024,.011,.151,.178,.171);
    field(ankle,shell,frost,0,-.052,.061,.164,.115,.25);
    field(ankle,shell,panels,0,-.103,.057,.171,.031,.262);
    for(const z of [.047,.074,.10]) field(ankle,box,strap,0,.005,z,.086,.008,.009).rotation.y=.34;
    return {side,shoulder,elbow,wrist,hip,knee,ankle};
  });

  model.updateMatrixWorld(true);
  const origin = new THREE.Vector3();

  // Rings on either side of each joint share weights so the padded cloth bends with the skeleton.
  function skinLimb(top, middle, end, rings, material) {
    top.getWorldPosition(origin);
    const segments = 24;
    const columns=segments+1;
    const height=rings.at(-1)[0]-rings[0][0];
    const positions = [], indices = [], skinIndices = [], skinWeights = [], uv=[];
    for(const [drop,rx,rz,bone,weight] of rings) {
      for(let side=0;side<=segments;side++) {
        const u=side/segments;
        const angle=u*Math.PI*2;
        const bend=Math.sin(Math.PI*(drop-rings[0][0])/height);
        const fold=1+bend*(.052*Math.sin(3*angle+drop*30)+.021*Math.cos(5*angle-drop*47));
        positions.push(origin.x+Math.cos(angle)*rx*fold,
          origin.y-drop+bend*.006*Math.sin(2*angle+drop*25),origin.z+Math.sin(angle)*rz*fold);
        uv.push(u,1-(drop-rings[0][0])/height);
        skinIndices.push(bone,Math.min(bone+1,2),0,0);
        skinWeights.push(weight,1-weight,0,0);
      }
    }
    for(let row=0;row<rings.length-1;row++) {
      for(let side=0;side<segments;side++) {
        const a=row*columns+side;
        const b=a+1;
        indices.push(a,b,a+columns,b,b+columns,a+columns);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndices,4));
    geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeights,4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const normals=geometry.attributes.normal;
    const seam=new THREE.Vector3();
    for(let offset=0;offset<normals.count;offset+=columns) {
      const end=offset+segments;
      seam.set(normals.getX(offset)+normals.getX(end),normals.getY(offset)+normals.getY(end),
        normals.getZ(offset)+normals.getZ(end)).normalize();
      normals.setXYZ(offset,seam.x,seam.y,seam.z);
      normals.setXYZ(end,seam.x,seam.y,seam.z);
    }
    const mesh = new THREE.SkinnedMesh(geometry,material);
    model.add(mesh);
    mesh.bind(new THREE.Skeleton([top,middle,end]));
    mesh.frustumCulled=false;
  }

  skinLimb(chest,spine,pelvis,[
    [-.196,.128,.113,0,1],[-.123,.213,.151,0,1],[-.025,.291,.172,0,1],
    [.09,.265,.173,0,.84],[.194,.234,.166,1,.88],[.303,.226,.161,1,.55],
    [.385,.217,.151,1,.12]
  ],uniform);
  for(const {shoulder,elbow,wrist,hip,knee,ankle} of limbs) {
    skinLimb(shoulder,elbow,wrist,[
      [.005,.08,.085,0,1],[.12,.092,.095,0,1],[.185,.082,.085,0,.97],[.235,.077,.08,0,.82],
      [.257,.083,.085,0,.72],[.285,.079,.077,0,.5],[.306,.081,.087,1,.68],[.331,.076,.082,1,.8],
      [.455,.066,.064,1,1],[.492,.058,.06,1,.79],[.522,.063,.061,1,.47],[.545,.052,.05,1,.25]
    ],uniform);
    skinLimb(hip,knee,ankle,[
      [0,.123,.135,0,1],[.20,.115,.115,0,1],[.302,.104,.113,0,.96],[.346,.097,.104,0,.85],
      [.375,.103,.11,0,.69],[.408,.096,.11,0,.5],[.432,.101,.113,1,.65],[.47,.09,.104,1,.85],
      [.625,.084,.096,1,1],[.704,.078,.079,1,.74],[.737,.084,.086,1,.56],[.79,.07,.071,1,.25]
    ],uniform);
    const side=Math.sign(hip.position.x);
    arctic(hip,shell,cordura,side*.096,-.162,-.016,.084,.157,.137);
    field(hip,shell,uniform,side*.097,-.153,.009,.069,.145,.169);
    field(hip,shell,uniform,side*.128,-.111,.009,.022,.046,.164);
    arctic(knee,shell,panels,0,-.014,.086,.170,.176,.087);
    arctic(knee,box,strap,0,-.014,.132,.131,.027,.015);
    field(knee,shell,uniform,0,.009,.087,.148,.143,.048);
  }

  const pistol = new THREE.Group();
  limbs[0].wrist.add(pistol);
  pistol.position.set(0,-.071,.015);
  pistol.rotation.x=1.5;
  part(pistol,box,panels,0,.014,.075,.073,.077,.251);
  part(pistol,box,visor,0,-.04,.029,.064,.13,.082);
  part(pistol,box,frost,0,.063,.132,.051,.018,.07);

  const clips=window.lionLocomotion;
  const stand=[clips.idle,clips.walk,clips.back,clips.strafe];
  const run=[clips.idle,clips.run,clips.runBack,clips.runStrafe];
  const low=[clips.lowIdle,clips.lowWalk,clips.lowBack,clips.lowStrafe];
  const captured=new Float32Array(24);
  let phase=0, idleTime=0, stride=0, pace=0, crouch=0, facing=0, fall=0;

  function addSample(clip, cycle, weight, mirror=false) {
    const frames=clip.frames;
    const frame=(cycle%1)*frames.length;
    const index=Math.floor(frame);
    const a=frames[index], b=frames[(index+1)%frames.length];
    for(let channel=0;channel<captured.length;channel++) {
      const source=mirror&&channel>=6?(channel<15?channel+9:channel-9):channel;
      const reflected=mirror&&(channel===2||channel===4||channel===5||channel>=6&&channel%3!==0);
      captured[channel]+=THREE.MathUtils.lerp(a[source],b[source],frame-index)*weight*(reflected?-1:1);
    }
  }

  function reset(heading) {
    phase=idleTime=stride=pace=crouch=fall=0;
    snowAmount.value=0;
    facing=Math.PI/2-heading;
    model.rotation.set(0,facing,0);
  }

  function pose(dt, state) {
    const blend=1-Math.exp(-dt*13);
    stride+=(Math.min(1,state.speed/.65)-stride)*blend;
    pace+=((state.sprinting?1:0)-pace)*blend;
    crouch+=((state.crouch?1:0)-crouch)*blend;
    fall+=((state.dead?1:0)-fall)*blend;
    const snowTarget=Math.min(1,(state.snowDepth||0)*1.25);
    snowAmount.value+=(snowTarget-snowAmount.value)*(1-Math.exp(-dt*(snowTarget>snowAmount.value?1.4:.32)));
    const heading=Math.PI/2-state.heading;
    facing+=Math.atan2(Math.sin(heading-facing),Math.cos(heading-facing))*blend;
    const [idle,walk,back,strafe]=state.crouch?low:state.sprinting?run:stand;
    const longitudinal=state.forward<0?back:walk;
    const lateralShare=Math.abs(state.sideways)/(Math.abs(state.forward)+Math.abs(state.sideways)||1);
    const seconds=THREE.MathUtils.lerp(longitudinal.seconds,strafe.seconds,lateralShare);
    const cruiseSpeed=state.crouch?4.3:state.sprinting?10:7.2;
    phase+=dt/seconds*Math.min(1.18,state.speed/cruiseSpeed);
    idleTime+=dt;
    captured.fill(0);
    addSample(idle,idleTime/idle.seconds,1-stride);
    addSample(longitudinal,phase,stride*(1-lateralShare));
    addSample(strafe,phase,stride*lateralShare,state.sideways>0);
    const recoil=Math.min(1,state.shot/.22);
    const reload=state.reload>0?Math.sin(Math.PI*state.reload):0;

    model.rotation.set(0,facing,fall*1.46,'YXZ');
    model.position.y=fall*.09;
    pelvis.position.y=THREE.MathUtils.lerp(pelvis.position.y,captured[0],blend);
    pelvis.rotation.x=THREE.MathUtils.lerp(pelvis.rotation.x,captured[1],blend);
    pelvis.rotation.z=THREE.MathUtils.lerp(pelvis.rotation.z,captured[2],blend);
    dampJoint(spine,3,blend);
    head.rotation.x=-spine.rotation.x*.66-(state.lookPitch||0)*.27;

    for(const [i,limb] of limbs.entries()) {
      const index=6+i*9;
      const lift=Math.max(0,captured[index+3]-.30)*Math.min(1,state.snowDepth||0)*stride;
      captured[index]-=lift*.38;
      captured[index+3]+=lift*.38;
      dampJoint(limb.hip,index,blend);
      dampJoint(limb.knee,index+3,blend);
      dampJoint(limb.ankle,index+6,blend);
      const swing=-(limb.hip.rotation.x+.52*crouch)*.77;
      const right=limb.side<0;
      const carrying=state.carrying ? 1 : 0;
      const aim=(1-pace)*(1-carrying);
      limb.shoulder.rotation.x=right?
        -.17-1.13*aim-swing*pace*.7+.67*reload-.62*carrying-.19*recoil:
        -.24+swing*.72-.49*reload-.65*carrying;
      limb.shoulder.rotation.z=limb.side*(.085+.05*pace)-limb.side*reload*.09;
      limb.elbow.rotation.x=right?-.2-.7*reload-.38*carrying:-.38-.52*pace-.56*reload-.42*carrying;
    }
    pistol.visible=!state.carrying;
  }

  function dampJoint(bone,index,blend) {
    const {x,y,z}=bone.rotation;
    bone.rotation.set(THREE.MathUtils.lerp(x,captured[index],blend),
      THREE.MathUtils.lerp(y,captured[index+1],blend),THREE.MathUtils.lerp(z,captured[index+2],blend),'YXZ');
  }

  setOutfit(outfit);
  return {model,pose,reset,setOutfit,
    toggleOutfit:()=>setOutfit(outfit==='field'?'arctic':'field'),
    getOutfit:()=>outfit
  };
};
