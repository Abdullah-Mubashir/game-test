'use strict';

const canvas = document.querySelector('#field');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
const keys = new Set();
const inputBindings=window.lionControls;
const gamepad=inputBindings.createGamepad(window.navigator);
let inputDevice='pc', padState=null, padSprint=false, padAimRange=172;
const pointer = { x: 320, y: 350, inside: false };
const playerMaxHealth = 60;
const pistolCapacity = 8;
const pistolReserve = 24;
const upper = [[0,165],[110,198],[184,170],[300,210],[416,251],[514,209],[633,194],[740,242],[835,216],[948,155],[1050,151],[1200,188]];
const lower = [[0,503],[118,529],[210,478],[327,499],[446,448],[550,483],[663,474],[765,507],[851,475],[974,513],[1078,492],[1200,526]];
const stops = [{x:335,y:285,name:'WEST RELAY',diversion:true},{x:794,y:325,name:'EVAC UPLINK'}];
const powerCache={x:312,y:390,name:'POWER CELL'};
const cacheApproach={x:362,y:428};
const drifts = [
  {x:153,y:430,rx:64,ry:31},{x:372,y:416,rx:33,ry:19},{x:431,y:279,rx:50,ry:18},
  {x:684,y:294,rx:53,ry:30},{x:921,y:325,rx:52,ry:23},
  {x:236,y:265,rx:50,ry:28},{x:254,y:414,rx:40,ry:19},
  {x:733,y:419,rx:54,ry:22},{x:959,y:243,rx:66,ry:30},
  {x:1094,y:324,rx:31,ry:26},{x:550,y:310,rx:61,ry:19},
  {x:487,y:268,rx:22,ry:35},{x:1049,y:390,rx:35,ry:29}
];
const sentries = [
  {x:462,y:312,facing:2.57},
  {x:756,y:367,facing:3.08},
  {x:1020,y:424,facing:-2.64}
];
const turretRange=310;
const turretArc=.61;
const mastSites=[{x:565,y:411,heading:3.08,phase:.25},{x:1031,y:282,heading:2.28,phase:2.8}];
const sweepRange=185;
const sweepArc=.25;
const hideLimit=13;
const hideRecovery=8;
const snowJamTime=6;
const windFlow={x:104,y:31};
const serviceRoute=[[135,348],[312,325],[470,371],[620,354],[800,369],[995,355]];
const roadLine=[[0,346],...serviceRoute,[1200,391]];
const snowBanks=[
  ...drifts.map((drift,index)=>({...drift,height:.68+(index%4)*.08})),
  {x:142,y:353,rx:38,ry:19,height:.36},{x:192,y:374,rx:49,ry:25,height:.42},
  {x:316,y:304,rx:47,ry:24,height:.34},{x:566,y:365,rx:54,ry:23,height:.36},
  {x:662,y:385,rx:50,ry:22,height:.37},{x:872,y:366,rx:46,ry:24,height:.38},
  {x:1140,y:411,rx:50,ry:30,height:.47}
];
const shoreRoute=[[154,454],[316,454],[387,433],[446,422],[555,446],[652,453],[804,454],[930,455],[1054,450]];
const windGap={x:475,y:416};
const onScouredIce=(x,y)=>Math.abs(x-windGap.x-.14*(y-windGap.y))<21&&y>352&&y<coast(lower,x);
const scouring=(x,y)=>onScouredIce(x,y)&&windAt(x,y)>.59;
const driftAt = p=>drifts.some(d=>((p.x-d.x)/d.rx)**2+((p.y-d.y)/d.ry)**2<1);
const evac = { x: 1080, y: 433, name:'EVAC' };
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const near = (a,b) => dist(a,b) < 43;
const laneWind=()=>windAt(player.x,player.y);
const visualRange=()=>241-116*laneWind();
function windCell(x,y) {
  let n=Math.imul(x,374761393)+Math.imul(y,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967295;
}
function windAt(x,y,t=elapsed) {
  // Sample a drifting field. The same gust reaches downwind positions later.
  const u=(x-windFlow.x*t+159)/275;
  const v=(y-windFlow.y*t-96)/220;
  const i=Math.floor(u),j=Math.floor(v);
  const f=u-i,g=v-j;
  const a=f*f*(3-2*f),b=g*g*(3-2*g);
  const north=windCell(i,j)*(1-a)+windCell(i+1,j)*a;
  const south=windCell(i,j+1)*(1-a)+windCell(i+1,j+1)*a;
  return clamp(.13+1.04*(north*(1-b)+south*b),0,1);
}
let seed = 371;
function random() {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function coast(points,x) {
  const i = points.findIndex(([end]) => end >= x);
  if (i <= 0) return points[i === 0 ? 0 : points.length-1][1];
  const [ax,ay] = points[i-1], [bx,by] = points[i];
  return ay + (by-ay)*(x-ax)/(bx-ax);
}
function snowDepthAt(x,y) {
  const edge=Math.min(y-coast(upper,x),coast(lower,x)-y);
  if(x<0||x>W||edge<=0) return 0;
  const road=Math.abs(y-coast(roadLine,x));
  const crust=.018+.076*clamp((road-18)/32,0,1);
  let bank=0;
  for(const {x:cx,y:cy,rx,ry,height} of snowBanks) {
    const u=(x-cx)/rx, v=(y-cy)/ry;
    const extent=u*u+(v+.15*u)*(v+.15*u);
    const falloff=clamp(1-extent*.78,0,1);
    bank=Math.max(bank,height*falloff*falloff*(1+.19*u));
  }
  const ripples=.009*Math.sin(.31*x+.64*y+.65*Math.sin(y*.11))+.021*Math.sin(x*.09-y*.038);
  const drift=clamp(crust+bank+ripples*(.55+.65*bank),0,1.05);
  return drift*clamp(edge/11,0,1)*(onScouredIce(x,y)?.24:1);
}
function passable(x,y,r,land=true) {
  if (x < r || x > W-r || y < r || y > H-r) return false;
  if (!land) return true;
  return y > coast(upper,x)+r && y < coast(lower,x)-r;
}
let mode = 'briefing';
let player, relays, enemies, bullets, sparks, rings, elapsed, kills, nextWave, flash, message, messageTime, timeFrame, tracks, lure, scan, scanCool, scraps, trackNumber;
let masts, sweepExposure, alarmCooldown, sweepSource, alarmCount, lastHit, runTrail, trailTime;
let gunfire;
let wrecks;
let useLearnedTracker;
let echoReady;
let squadContact, squadReadyAt, squadLastPlan;
let thirdPerson=null, thirdPersonActive=false, orbitPointer=null, orbitX=0, orbitY=0;
const searchLabels={local:'SEARCHING',forward:'SWEEPING AHEAD',drift:'CHECKING DRIFT',hold:'WATCHING GAP'};
const memoryKey='lion-in-the-snow-enemy-memory-v1';
const routeMarkers=[408,645,855];
const lanes=['north drifts','service road','shoreline'];
const laneFractions=[.23,.5,.8];
const wreckResponseWaves=[
  [[28,345,0,'drone'],[28,485,2,'walker'],[1172,980,0,'walker'],[1172,855,2,'drone']],
  [[28,565,0,'walker'],[28,395,1,'drone'],[1172,745,1,'walker'],[1172,965,2,'drone']],
  [[28,620,1,'walker'],[28,425,2,'drone'],[1172,870,0,'drone'],[1172,690,2,'walker']]
];
let wreckAlert;
const playStyles=['combat','emp','bait','snow','rush','walk'];
const adaptationNotes={
  combat:'Assault units recover their dodge sooner, and support drones ready repairs faster.',
  emp:'Patrol partners leave more space between them when they respond to a sighting.',
  bait:'The tracker can stop short of bait and watch the surrounding gap.',
  snow:'The tracker pays more attention to nearby drifts and checks suspected snow cover sooner.',
  rush:'The tracker favors sweeping ahead when it loses a fresh trail.',
  walk:'The tracker checks for faint tracks farther from the last clear clue.'
};
let enemyMemory=readEnemyMemory();
let behavior;

function readEnemyMemory() {
  let saved;
  try { saved=JSON.parse(localStorage.getItem(memoryKey)); } catch {}
  const failedRuns=Number.isSafeInteger(saved?.failedRuns)?Math.max(0,saved.failedRuns):0;
  const scores=Object.fromEntries(playStyles.map(style=>[
    style,Number.isFinite(saved?.scores?.[style])?clamp(saved.scores[style],0,1):0
  ]));
  const completed=Number.isSafeInteger(saved?.completed)?Math.max(failedRuns,saved.completed):failedRuns;
  const routeHeat=routeMarkers.map((_,i)=>lanes.map((_,j)=>{
    const weight=saved?.routeHeat?.[i]?.[j];
    return Number.isFinite(weight)?clamp(weight,0,1):0;
  }));
  return {completed,failedRuns,scores,routeHeat};
}
function memoryScore(style) {
  return useLearnedTracker?enemyMemory.scores[style]:0;
}
function laneAt(x,y) {
  const top=coast(upper,x),bottom=coast(lower,x);
  return clamp(Math.floor(3*(y-top)/(bottom-top)),0,2);
}
function preferredLane(x,enabled=useLearnedTracker) {
  if(!enabled) return -1;
  const index=routeMarkers.reduce((best,gate,i)=>Math.abs(x-gate)<Math.abs(x-routeMarkers[best])?i:best,0);
  const weights=enemyMemory.routeHeat[index];
  const strongest=Math.max(...weights);
  return strongest>=.3?weights.indexOf(strongest):-1;
}
function laneY(x,lane) {
  const top=coast(upper,x),bottom=coast(lower,x);
  return top+(bottom-top)*laneFractions[lane];
}
function recordRun(result) {
  const accuracy=behavior.hits/Math.max(1,behavior.shots);
  const unhurtTime=clamp((behavior.firstHitAt??elapsed)/Math.max(1,elapsed),0,1);
  const damageTempo=clamp(1-behavior.damage/(45*Math.max(2,elapsed)),0,1);
  const avoidedEarlyDamage=.65*unhurtTime+.35*damageTempo;
  const signals={
    combat:clamp(behavior.shots/5,0,1)*(.55+.45*accuracy),
    emp:clamp(behavior.emp*.85,0,1),
    bait:clamp(behavior.lures*.6,0,1),
    snow:clamp(behavior.snow/Math.max(1,elapsed)*2.3,0,1)*(.65+.35*avoidedEarlyDamage),
    rush:clamp(behavior.rush/Math.max(1,behavior.moving),0,1)*clamp(behavior.moving/1.2,0,1),
    walk:clamp(behavior.walk/Math.max(1,behavior.moving),0,1)*
      clamp(behavior.moving/2,0,1)*(.45+.55*avoidedEarlyDamage)
  };
  if(!Object.values(signals).some(value=>value>0)) signals.snow=.4;
  for(const style of playStyles) enemyMemory.scores[style]=.62*enemyMemory.scores[style]+.38*signals[style];
  enemyMemory.completed++;
  if(result==='lost') enemyMemory.failedRuns++;
  behavior.routes.forEach((lane,sector)=>{
    if(lane===null) return;
    enemyMemory.routeHeat[sector]=enemyMemory.routeHeat[sector].map((weight,i)=>.62*weight+(i===lane?.38:0));
  });
  try { localStorage.setItem(memoryKey,JSON.stringify(enemyMemory)); } catch {}
}
function writeMemory() {
  const {completed,scores}=enemyMemory;
  const trained=ui['learned-tracker'].checked;
  const focus=playStyles.reduce((best,style)=>scores[style]>scores[best]?style:best);
  const learnedLane=[645,408,855].map(x=>preferredLane(x,trained)).find(lane=>lane>=0)??-1;
  const routeNote=learnedLane>=0?' They expect the '+lanes[learnedLane]+'.':'';
  ui['memory-detail'].textContent=completed?
    (trained?'Learned from '+completed+(completed===1?' run. ':' runs. ')+adaptationNotes[focus]+routeNote:'Enemy adaptation paused for this run.'):
    'Trained enemies adapt after completed runs.';
  ui['reset-memory'].hidden=!completed;
}

function enemy(x,y,type,phase=0) {
  const hp=type==='walker'?6:3;
  return {x,y,homeX:x,homeY:y,type,phase,hp,maxHp:hp,ammo:type==='walker'?18:13,
    stun:0,windup:0,cool:.7,hunt:null,mark:0,state:'patrol',angle:Math.PI};
}
function reset() {
  padAimRange=172;
  player = {x:92,y:357,a:0,hp:playerMaxHealth,ammo:pistolCapacity,reload:0,emp:0,shot:0,crouch:false,step:0,foot:1};
  player.stamina=100;
  player.sprinting=false;
  player.exhausted=false;
  player.hideTime=hideLimit;
  player.hideCooldown=0;
  player.reveal=0;
  player.reserve=pistolReserve;
  player.pickup=0;
  player.snowPack=0;
  player.jammed=false;
  player.clearJam=0;
  gunfire=null;
  wrecks=[];
  wreckAlert=null;
  player.wreck=null;
  echoReady=true;
  squadContact=null;
  squadReadyAt=0;
  squadLastPlan=null;
  useLearnedTracker=ui['learned-tracker'].checked;
  behavior={moving:0,rush:0,walk:0,snow:0,lures:0,shots:0,hits:0,emp:0,damage:0,firstHitAt:null,crossfire:0,
    routes:routeMarkers.map(()=>null),squadOrders:0};
  masts=mastSites.map(site=>({...site,offline:0}));
  sweepExposure=0;
  sweepSource=null;
  alarmCooldown=0;
  alarmCount=0;
  lastHit=null;
  runTrail=[{x:player.x,y:player.y}];
  trailTime=0;
  relays = stops.map(stop=>({...stop,charge:0,active:false,checked:false}));
  player.powerCell=false;
  player.cacheMark=0;
  enemies = [enemy(368,382,'drone'),enemy(523,344,'walker'),enemy(646,369,'drone',2),enemy(849,374,'walker',1),enemy(1030,335,'drone',3)];
  enemies[1]={...enemy(427,409,'walker'),trailReader:true,angle:Math.PI};
  enemies[1].homeY+=Math.round(24*memoryScore('rush'));
  enemies[3].assault=true;
  enemies[4].repair=true;
  enemies[4].repairAmmo=4;
  for(const bot of enemies) {
    const lane=preferredLane(bot.x);
    if(lane>=0) bot.homeY+=clamp(laneY(bot.x,lane)-bot.homeY,-48,48);
  }
  for(const {x,y,facing} of sentries) {
    const turret={...enemy(x,y,'turret'),facing,angle:facing,hp:14,maxHp:14,ammo:22,burst:0,cool:0};
    const lane=preferredLane(x);
    if(lane>=0) {
      const padY=y+clamp(laneY(x,lane)-y,-40,40);
      if(passable(x,padY,19)) turret.pad={x,y:padY};
      const ahead=x-125;
      turret.facing=Math.atan2(laneY(ahead,lane)-padY,-125);
    }
    enemies.push(turret);
  }
  bullets = []; sparks = []; rings = [];
  elapsed = 0; timeFrame = 0; kills = 0; nextWave = 85; flash = 0; message = ''; messageTime = 0;
  tracks=[]; lure=null; scan=0; scanCool=0; scraps=3; trackNumber=0;
  clearInput();
}
function clearInput() {
  keys.clear();
  gamepad.releaseActions();
  padSprint=false;
}
function move(entity,dx,dy,r,land=true) {
  if (passable(entity.x+dx,entity.y,r,land)) entity.x += dx;
  if (passable(entity.x,entity.y+dy,r,land)) entity.y += dy;
}
function announce(text) { message=text; messageTime=2.7; }
function particles(x,y,color,n=7) {
  for(let i=0;i<n;i++) {
    const a=random()*Math.PI*2, speed=22+random()*100;
    sparks.push({x,y,dx:Math.cos(a)*speed,dy:Math.sin(a)*speed,color,life:.18+random()*.32});
  }
}
function reload() {
  if(player.jammed) {
    if(driftAt(player)) announce('Get out of deep snow to clear the jam.');
    else if(!player.clearJam) player.clearJam=1.25;
    return;
  }
  if(!player.reload && player.ammo<pistolCapacity && player.reserve>0) player.reload=1;
}
function firePistol() {
  if(player.wreck || player.reload || player.shot || player.jammed) return;
  if(!player.ammo) {
    reload();
    return;
  }
  if(player.snowPack>=snowJamTime) {
    player.jammed=true;
    announce('Pistol jammed. Leave deep snow and reload.');
    return;
  }
  const sheltered=shelteredInSnow();
  player.ammo--;
  behavior.shots++;
  player.shot=.22;
  player.reveal=sheltered?.12:.2;
  gunfire={x:player.x,y:player.y,radius:sheltered?85:driftAt(player)?150:240,until:elapsed+.33};
  fire(player,player.a,true,750);
  particles(player.x+Math.cos(player.a)*15,player.y+Math.sin(player.a)*15,'#ffe1a3',3);
}
function updateStamina(dt,moving) {
  player.stamina=clamp(player.stamina+dt*(player.sprinting?-29:moving?11:19),0,100);
  if(!player.stamina) player.exhausted=true;
  else if(player.stamina>=25) player.exhausted=false;
}
function activateEMP() {
  if (player.emp>0) return;
  behavior.emp++;
  player.emp=10;
  rings.push({x:player.x,y:player.y,life:.55});
  for(const mast of masts) {
    if(dist(mast,player)<=145) {
      mast.offline=6;
      particles(mast.x,mast.y,'#a6fff3');
    }
  }
  for(const bot of enemies) {
    if(dist(bot,player)>145) continue;
    bot.stun=2.5;
    bot.windup=0;
    bot.probe=null;
    bot.repairTarget=null;
    bot.evade=null;
    if(bot.type==='turret') {
      bot.burst=0;
      bot.state='patrol';
    }
    particles(bot.x,bot.y,'#a6fff3');
  }
  bullets=bullets.filter(b=>b.friendly||dist(b,player)>145);
}
function fire(actor,angle,friendly,speed) {
  if(!friendly) {
    if(actor.ammo<=0) return;
    actor.ammo--;
  }
  bullets.push({x:actor.x+Math.cos(angle)*15,y:actor.y+Math.sin(angle)*15,
    dx:Math.cos(angle)*speed,dy:Math.sin(angle)*speed,friendly,life:friendly?.64:1.85,
    owner:actor,source:actor.type,originX:actor.x,originY:actor.y,
    damage:actor.type==='turret'?22:actor.type==='walker'?19:10});
}
function allyInLane(actor,angle,range) {
  const dx=Math.cos(angle),dy=Math.sin(angle);
  return enemies.some(ally=>{
    if(ally===actor || ally.hp<=0) return false;
    const x=ally.x-actor.x,y=ally.y-actor.y;
    const along=x*dx+y*dy;
    return along>8&&along<range&&Math.abs(x*dy-y*dx)<(ally.type==='drone'?21:25);
  });
}
function queueSnowProbe(bot,clue) {
  if(!bot.trailReader || !useLearnedTracker || !bot.ammo || elapsed<(bot.nextProbe||0) || bot.probe) return false;
  const forward=Number.isFinite(clue.a)?29:0;
  const guess={x:clue.x+Math.cos(clue.a||0)*forward,y:clue.y+Math.sin(clue.a||0)*forward};
  const drift=drifts.filter(d=>dist(d,guess)<Math.max(d.rx,d.ry)*.55+25+16*memoryScore('snow'))
    .sort((a,b)=>dist(a,guess)-dist(b,guess))[0];
  if(!drift || dist(bot,drift)>220 || dist(bot,drift)<34) return false;
  const target={x:(guess.x+drift.x)/2,y:(guess.y+drift.y)/2};
  const angle=Math.atan2(target.y-bot.y,target.x-bot.x);
  if(allyInLane(bot,angle,dist(bot,target)+20)) return false;
  bot.probe={...target,angle,until:elapsed+.88};
  bot.nextProbe=elapsed+9-2*memoryScore('snow');
  bot.windup=0;
  return true;
}
function shareSighting(bot,point) {
  if(elapsed<(bot.nextSignal||0)) return;
  const ally=enemies.find(partner=>partner!==bot && partner.hp>0 && partner.type!=='turret' &&
    !partner.stun&&!partner.repairTarget&&['patrol','lost'].includes(partner.state)&&dist(partner,bot)<225);
  if(!ally) return;
  const angle=Math.atan2(point.y-bot.y,point.x-bot.x)+Math.PI/2;
  const separation=44+50*memoryScore('emp');
  const offset={x:point.x+Math.cos(angle)*separation,y:point.y+Math.sin(angle)*separation};
  const ahead=Math.min(W-30,point.x+72);
  const lane=preferredLane(ahead);
  const routePoint=lane>=0?{x:ahead,y:laneY(ahead,lane)}:offset;
  const target=passable(routePoint.x,routePoint.y,16)?routePoint:point;
  ally.hunt={x:target.x,y:target.y,until:elapsed+4.5};
  ally.state='assist';
  bot.nextSignal=elapsed+8;
}
function reportContact(bot,point) {
  if(!useLearnedTracker) {
    if(bot.state!=='alert') shareSighting(bot,point);
    return;
  }
  if(squadContact && elapsed-squadContact.at<.45) return;
  const previous=squadContact;
  const continuous=previous&&elapsed-previous.at<1.15;
  const shift=previous&&elapsed-previous.at<2?point.x-previous.x:0;
  squadContact={x:point.x,y:point.y,at:elapsed,source:bot,
    firstAt:continuous?previous.firstAt:elapsed,
    confirmed:Boolean(continuous&&(previous.confirmed||previous.source!==bot)),
    direction:Math.abs(shift)>8?Math.sign(shift):continuous?previous.direction:1};
}
function groundPoint(x,y) {
  x=clamp(x,22,W-22);
  return {x,y:clamp(y,coast(upper,x)+24,coast(lower,x)-24)};
}
function planSquad() {
  const clue=squadContact;
  if(!clue || elapsed>=clue.at+4.5 || elapsed<squadReadyAt) return;
  if(squadLastPlan&&elapsed<squadLastPlan.at+7&&dist(clue,squadLastPlan)<95) return;
  squadReadyAt=elapsed+4;
  const gap=45+44*memoryScore('emp');
  const approachX=clamp(clue.x+clue.direction*109,22,W-22);
  const lane=preferredLane(approachX);
  const routeY=lane>=0?laneY(approachX,lane):clue.y;
  const approach=groundPoint(approachX,routeY);
  const check=groundPoint(clue.x+clue.direction*16,clue.y+(clue.y>H/2?-1:1)*gap);
  const available=enemies.filter(bot=>bot!==clue.source&&bot.hp>0&&!bot.stun&&bot.type!=='turret'&&
    !bot.trailReader&&!bot.intercept&&!bot.repairTarget&&dist(bot,clue)<260&&
    ['patrol','lost','assist','watch'].includes(bot.state));
  const confirmed=clue.confirmed||clue.at-clue.firstAt>=1.25;
  const jobs=[{target:check,role:'assist',cost:bot=>bot.type==='drone'?0:27}];
  if(confirmed) jobs.push({target:approach,role:'watch',cost:bot=>!bot.ammo?120:bot.repair?38:0});
  const orderCount=behavior.squadOrders;
  for(const job of jobs) {
    if(!available.length) break;
    const score=bot=>dist(bot,job.target)+job.cost(bot);
    const bot=available.reduce((best,unit)=>score(unit)<score(best)?unit:best);
    available.splice(available.indexOf(bot),1);
    bot.hunt={...job.target,until:clue.at+4.5,lookX:clue.x,lookY:clue.y};
    bot.state=job.role;
    behavior.squadOrders++;
  }
  const turret=confirmed&&enemies.find(bot=>bot.type==='turret'&&bot.ammo&&!bot.stun&&!bot.burst&&!bot.pad&&
    bot.state!=='alert'&&elapsed>=(bot.squadReadyAt||0)&&dist(bot,approach)<205);
  if(turret) {
    const pad=groundPoint(turret.x,turret.y+clamp(approach.y-turret.y,-31,31));
    turret.facing=Math.atan2(approach.y-pad.y,approach.x-pad.x);
    turret.pad=pad;
    turret.squadReadyAt=elapsed+8;
    behavior.squadOrders++;
  }
  if(behavior.squadOrders>orderCount) squadLastPlan={x:clue.x,y:clue.y,at:elapsed};
}
function movement() {
  const keyboardX=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  const keyboardY=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
  const [x,y]=keyboardX||keyboardY?[keyboardX,keyboardY]:inputDevice!=='pc'&&padState?padState.move:[0,0];
  return thirdPersonActive?thirdPerson.movement(x,y):[x,y];
}
const inSnow = ()=>player.crouch && driftAt(player);
const shelteredInSnow=()=>inSnow() && player.hideCooldown===0;
const concealed=()=>shelteredInSnow() && player.reveal===0;
function updateSnowCover(dt) {
  if(player.hideCooldown>0) {
    player.hideCooldown=Math.max(0,player.hideCooldown-dt);
    if(!player.hideCooldown) player.hideTime=hideLimit;
    return;
  }
  if(!inSnow()) {
    if(player.hideTime<hideLimit) player.hideCooldown=hideRecovery;
    return;
  }
  player.hideTime=Math.max(0,player.hideTime-dt);
  if(player.hideTime>0) return;
  player.crouch=false;
  player.hideCooldown=hideRecovery;
  announce('Surface for air. Snow cover recharging.');
}
function scanField() {
  if(scanCool>0) return;
  scan=1.3;
  scanCool=5;
  for(const bot of enemies) if(dist(bot,player)<475) bot.mark=6;
  if(!relays[1].active && !player.powerCell && dist(powerCache,player)<475) {
    player.cacheMark=6;
    announce('Scan found a spare power cell at the west cache.');
  } else announce('Scan marks nearby machines for six seconds.');
}
function throwLure(echo=false) {
  if(!echo && player.wreck) {
    throwWreck();
    return;
  }
  if(echo?!echoReady:!scraps) {announce(echo?'Echo already used.':'No scrap left.');return;}
  const distance=clamp(dist(player,pointer),45,265);
  const angle=pointer.inside?Math.atan2(pointer.y-player.y,pointer.x-player.x):player.a;
  const duration=echo?5.8:3.8;
  lure={x:clamp(player.x+Math.cos(angle)*distance,28,W-28),y:clamp(player.y+Math.sin(angle)*distance,20,H-20),
    startX:player.x,startY:player.y,air:.38,life:duration,duration,echo};
  lure.y=clamp(lure.y,coast(upper,lure.x)+20,coast(lower,lure.x)-20);
  if(echo) {
    echoReady=false;
    announce('Echo bait broadcasts a false movement signal.');
  } else scraps--;
  behavior.lures++;
}
function leaveWreck(bot) {
  if(bot.type==='turret') return;
  const point=groundPoint(bot.x,bot.y);
  wrecks.push({...point,a:bot.angle,type:bot.type,charge:true,hidden:false,found:false,thrown:false});
}
function nearbyWreck() {
  return wrecks.reduce((closest,wreck)=>{
    if(wreck.hidden || wreck.flight || wreck===player.wreck || dist(player,wreck)>=34) return closest;
    return !closest || dist(player,wreck)<dist(player,closest)?wreck:closest;
  },null);
}
function handleWreck() {
  const wreck=player.wreck;
  if(wreck) {
    Object.assign(wreck,{x:player.x,y:player.y,a:player.a,hidden:driftAt(player)});
    player.wreck=null;
    announce(wreck.hidden?'Wreck buried in snow.':'Wreck dropped.');
    return;
  }
  const target=nearbyWreck();
  if(!target) return;
  player.wreck=target;
  announce('Wreck in hand. Aim to throw it.');
}
function salvageWreck() {
  const wreck=player.wreck||nearbyWreck();
  if(!wreck) return;
  if(!wreck.charge) {announce('Salvage already used.');return;}
  if(player.hp>=playerMaxHealth) {announce('Suit integrity is full.');return;}
  const amount=Math.min(playerMaxHealth-player.hp,5);
  player.hp+=amount;
  wreck.charge=false;
  announce('Suit integrity restored · +'+amount+' HP');
}
function throwWreck() {
  const wreck=player.wreck;
  if(wreck.thrown) {announce('Wreck is too damaged to throw again.');return;}
  const angle=pointer.inside?Math.atan2(pointer.y-player.y,pointer.x-player.x):player.a;
  const distance=pointer.inside?clamp(dist(player,pointer),32,152):120;
  const target=groundPoint(player.x+Math.cos(angle)*distance,player.y+Math.sin(angle)*distance);
  Object.assign(wreck,{x:player.x,y:player.y,a:angle,thrown:true,
    flight:{...target,startX:player.x,startY:player.y,time:.4}});
  player.wreck=null;
  announce('Wreck thrown.');
}
function updateWrecks(dt) {
  for(const wreck of wrecks) {
    const flight=wreck.flight;
    if(!flight) continue;
    flight.time=Math.max(0,flight.time-dt);
    const progress=1-flight.time/.4;
    wreck.x=flight.startX+(flight.x-flight.startX)*progress;
    wreck.y=flight.startY+(flight.y-flight.startY)*progress;
    if(flight.time>0) continue;
    wreck.flight=null;
    lure={x:wreck.x,y:wreck.y,startX:wreck.x,startY:wreck.y,air:0,life:4.2,duration:4.2,echo:false,wreck};
    behavior.lures++;
    particles(wreck.x,wreck.y,'#c9dce4',7);
    announce('Wreck impact. Nearby patrols may investigate.');
  }
}
function visibleWreck(bot) {
  if(bot.state==='lure' && bot.lastLure?.wreck) {
    const wreck=bot.lastLure.wreck;
    if(!wreck.hidden && !wreck.found && !wreck.flight && wreck!==player.wreck && dist(bot,wreck)<24) return wreck;
  }
  if(!['patrol','tracks','search','lost','cache'].includes(bot.state)) return null;
  return wrecks.find(wreck=>{
    if(wreck.hidden || wreck.found || wreck.flight || wreck===player.wreck) return false;
    const range=dist(wreck,bot);
    const angle=Math.atan2(wreck.y-bot.y,wreck.x-bot.x);
    return range<22 || (range<105-52*windAt(bot.x,bot.y) && Math.cos(angle-bot.angle)>.5);
  });
}
function reportWreck(wreck) {
  wreck.found=true;
  if(wreckAlert) return;
  wreckAlert={wave:0,next:elapsed+5};
  announce('Wreck reported. Reinforcements inbound from both ends.');
}
function deployWreckResponse() {
  if(!wreckAlert || wreckAlert.wave>=wreckResponseWaves.length || elapsed<wreckAlert.next) return;
  for(const [entryX,homeX,lane,type] of wreckResponseWaves[wreckAlert.wave]) {
    const bot=enemy(entryX,laneY(entryX,lane),type,lane);
    bot.homeX=homeX;
    bot.homeY=laneY(homeX,lane);
    enemies.push(bot);
  }
  wreckAlert.wave++;
  wreckAlert.next+=8;
  announce('Search wave '+wreckAlert.wave+'/'+wreckResponseWaves.length+' entering from both ends.');
}
function takedownTarget() {
  if(!player.crouch) return;
  return enemies.find(bot=>bot.hp>0 && bot.type!=='turret' && dist(player,bot)<36 &&
    (bot.state!=='alert' || bot.stun>0) &&
    Math.cos(Math.atan2(player.y-bot.y,player.x-bot.x)-bot.angle)<-.45);
}
function interact() {
  const panel=relays[1];
  if(near(evac,player)) {
    return;
  }
  if(!panel.active && !player.powerCell && near(powerCache,player)) {
    player.powerCell=true;
    player.cacheMark=0;
    const walker=enemies.find(bot=>bot.trailReader&&bot.hp>0);
    if(walker) {
      walker.cacheCheckUntil=elapsed+7;
      walker.cacheTarget=cacheApproach;
      if(walker.state!=='alert') {
        walker.print=null;
        walker.search=null;
        walker.hunt=null;
        walker.state='cache';
      }
      announce('Spare cell recovered. The rack clanged.');
    } else announce('Spare cell recovered. Bring it to the evacuation uplink.');
    return;
  }
  if(!panel.active && !player.powerCell && near(panel,player)) {
    panel.checked=true;
    announce('The evacuation beacon has no power. A spare cell is in the west cache.');
    return;
  }
  const bot=takedownTarget();
  if(bot) {
    bot.hp=0;
    kills++;
    leaveWreck(bot);
    particles(bot.x,bot.y,'#8ce2d6',12);
    announce('Silent takedown.');
  }
}
function updatePlayer(dt) {
  player.shot=Math.max(0,player.shot-dt);
  player.reveal=Math.max(0,player.reveal-dt);
  player.emp=Math.max(0,player.emp-dt);
  if (player.reload>0) {
    player.reload=Math.max(0,player.reload-dt);
    if (!player.reload) {
      const rounds=Math.min(pistolCapacity-player.ammo,player.reserve);
      player.ammo+=rounds;
      player.reserve-=rounds;
    }
  }
  if(pointer.inside && inputDevice==='pc') player.a=Math.atan2(pointer.y-player.y,pointer.x-player.x);
  const [x,y]=movement();
  const oldX=player.x,oldY=player.y;
  const moving=Boolean(x||y);
  const wind=laneWind();
  const canSprint=moving&&!player.wreck&&!player.crouch&&!player.exhausted;
  if(!canSprint) padSprint=false;
  player.sprinting=canSprint&&(padSprint||keys.has('ShiftLeft')||keys.has('ShiftRight'));
  const shore=player.y>coast(lower,player.x)-47;
  const footing=shore?.79:1;
  const heading=Math.max(0,-(x+.3*y)/Math.max(1,Math.hypot(x,y)));
  const snowDrag=clamp((snowDepthAt(player.x,player.y)-.07)/.74,0,1);
  const strideSpeed=player.crouch?108:player.sprinting?253:193;
  const baseSpeed=strideSpeed*(1-snowDrag*(player.crouch?.39:.44));
  const carrySpeed=player.wreck ? .72 : 1;
  const speed=baseSpeed*carrySpeed*footing*(1-.12*wind*heading)/Math.max(1,Math.hypot(x,y));
  move(player,x*dt*speed,y*dt*speed,12);
  if(inputDevice!=='pc') syncControllerAim(0);
  player.step+=Math.hypot(player.x-oldX,player.y-oldY);
  const drift=driftAt(player);
  updateStamina(dt,moving);
  routeMarkers.forEach((gate,index)=>{
    if(behavior.routes[index]===null && oldX<gate && player.x>=gate) behavior.routes[index]=laneAt(gate,player.y);
  });
  if(Math.hypot(player.x-oldX,player.y-oldY)>.1) {
    behavior.moving+=dt;
    if(!player.crouch) behavior.rush+=dt;
    else behavior.walk+=dt;
  }
  if(concealed()) behavior.snow+=dt;
  if(!player.jammed) {
    const snowRate=drift?(inSnow()?1:.5):-2;
    player.snowPack=clamp(player.snowPack+dt*snowRate,0,snowJamTime);
  } else if(player.clearJam>0) {
    if(drift) player.clearJam=0;
    else {
      player.clearJam=Math.max(0,player.clearJam-dt);
      if(!player.clearJam) {
        player.jammed=false;
        player.snowPack=0;
      }
    }
  }
  if(player.step>(player.crouch?23:14)) {
    player.step=0;
    const angle=Math.atan2(player.y-oldY,player.x-oldX);
    player.foot*=-1;
    const x=oldX-Math.sin(angle)*4*player.foot,y=oldY+Math.cos(angle)*4*player.foot;
    const burdened=Boolean(player.wreck);
    trackNumber++;
    if(!scouring(x,y)) tracks.push({number:trackNumber,x,y,a:angle,
      life:burdened?19:player.crouch?7:drift?24:15,deep:drift||burdened,quiet:player.crouch&&!burdened});
  }
}
function updateTurret(bot,dt) {
  if(bot.pad) {
    const pad=bot.pad;
    const distance=dist(bot,pad);
    if(distance<=2) {
      bot.pad=null;
      bot.angle=bot.facing;
      bot.cool=.38;
    } else {
      const step=Math.min(58*dt,distance);
      move(bot,(pad.x-bot.x)*step/distance,(pad.y-bot.y)*step/distance,19);
      return;
    }
  }
  if(!bot.ammo) return;
  bot.cool-=dt;
  const angle=Math.atan2(player.y-bot.y,player.x-bot.x);
  const range=dist(bot,player);
  const reach=(player.crouch && !player.reveal?117:turretRange)*(1-.36*laneWind());
  const detects=range<reach &&
    Math.cos(angle-bot.facing)>Math.cos(turretArc) && !concealed();
  if(detects&&useLearnedTracker) reportContact(bot,player);
  if(bot.burst>0) {
    if(bot.cool>0) return;
    if(detects) {
      bot.angle=angle;
      bot.fireRange=range+22;
    }
    if(!allyInLane(bot,bot.angle,bot.fireRange)) fire(bot,bot.angle,false,470);
    bot.burst--;
    bot.cool=bot.burst?.105:.7;
    return;
  }
  if(!detects) {
    bot.windup=0;
    bot.state='patrol';
    bot.angle=bot.facing;
    return;
  }
  bot.state='alert';
  bot.angle=angle;
  bot.fireRange=range+22;
  if(bot.cool>0) return;
  if(bot.windup<=0) bot.windup=.31;
  bot.windup-=dt;
  if(bot.windup<=0) bot.burst=4;
}
function searchLocation(action,point,drift,bot) {
  if(action==='drift') {
    const angle=Math.atan2(point.y-drift.y,point.x-drift.x);
    return {x:drift.x+Math.cos(angle)*drift.rx*.85,y:drift.y+Math.sin(angle)*drift.ry*.85};
  }
  if(action==='forward') return {x:point.x+48*Math.cos(point.a),y:point.y+48*Math.sin(point.a)};
  if(action==='hold') {
    const bearing=point.a??Math.atan2(point.y-bot.y,point.x-bot.x);
    return {x:point.x+42*Math.sin(bearing),y:point.y-42*Math.cos(bearing)};
  }
  return point;
}
function startTrailSearch(bot,{x,y,a,life},phase=0,tried=[]) {
  const point={x,y,a,life};
  const drift=drifts.filter(d=>dist(d,point)<=81).sort((a,b)=>dist(a,point)-dist(b,point))[0];
  const hasBearing=Number.isFinite(point.a);
  const state=Number(windAt(point.x,point.y)>.59)+2*Number(Boolean(drift))+
    4*Number(hasBearing)+8*Number(hasBearing&&point.life>3)+16*Number(phase>0);
  const searchBias={forward:memoryScore('rush'),drift:memoryScore('snow'),hold:memoryScore('bait'),local:0};
  const choices=useLearnedTracker?learnedTrackerChoices[state]
    .map((action,index)=>({action,score:searchBias[action]-index*.25}))
    .sort((a,b)=>b.score-a.score).map(option=>option.action):['local'];
  let destination=point;
  let action='local';
  for(const candidate of choices) {
    if(tried.includes(candidate)) continue;
    const location=searchLocation(candidate,point,drift,bot);
    if(!passable(location.x,location.y,16) || dist(location,point)>64) continue;
    destination=location;
    action=candidate;
    break;
  }
  bot.state='search';
  bot.search={x:destination.x,y:destination.y,until:elapsed+3.2,action,point,phase,tried:[...tried,action]};
  bot.print=null;
  bot.hunt=null;
  if(!phase) queueSnowProbe(bot,point);
}
function walkToward(bot,point,dt,speed) {
  const dx=point.x-bot.x,dy=point.y-bot.y;
  const distance=Math.hypot(dx,dy);
  if(distance<=9) return true;
  bot.angle=Math.atan2(dy,dx);
  const step=Math.min(speed*dt,distance);
  move(bot,dx*step/distance,dy*step/distance,16);
  return false;
}
function followFootprints(bot,dt,quietRange=22+16*memoryScore('walk')) {
  if(bot.state==='lost' && elapsed<bot.lostUntil) return true;
  const newClue=bot.search&&tracks.find(track=>track.number>(bot.lastTrack||0) &&
    track.life>1.5 && dist(bot,track)<(track.quiet?quietRange:32));
  if(newClue) bot.search=null;
  if(bot.search) {
    if(elapsed>=bot.search.until) {
      const {point,phase,tried}=bot.search;
      if(useLearnedTracker&&phase<2) startTrailSearch(bot,point,phase+1,tried);
      else {
        bot.search=null;
        bot.state='lost';
        bot.lostUntil=elapsed+1.4;
      }
    } else if(walkToward(bot,bot.search,dt,68)) {
      const {action,point}=bot.search;
      if(action==='hold') bot.angle=Math.atan2(point.y-bot.y,point.x-bot.x);
      else bot.angle+=1.9*dt;
    }
    return true;
  }
  if(!bot.print) {
    const first=newClue||tracks.find(track=>track.number>(bot.lastTrack||0) && track.life>1.5 &&
      dist(bot,track)<(track.quiet?quietRange:track.deep?97:75));
    if(first) {
      bot.print=first;
      bot.lastTrack=first.number;
      bot.printUntil=elapsed+1.7;
      bot.state='tracks';
      bot.hunt=null;
    } else if(bot.state==='alert' && bot.hunt) {
      startTrailSearch(bot,bot.hunt);
      return true;
    } else return false;
  }
  if(!walkToward(bot,bot.print,dt,78)) {
    if(elapsed>=bot.printUntil) startTrailSearch(bot,bot);
    return true;
  }
  const next=tracks.find(track=>track.number===bot.print.number+1 && track.life>1 &&
    dist(bot.print,track)<34);
  if(next) {
    bot.print=next;
    bot.lastTrack=next.number;
    bot.printUntil=elapsed+1.7;
  } else startTrailSearch(bot,bot.print);
  return true;
}
function chargeRepair(bot,dt) {
  if(!bot.repair || !bot.repairAmmo) return false;
  if(bot.repairTarget) {
    const target=bot.repairTarget;
    if(target.hp<=0 || dist(bot,target)>235) {
      bot.repairTarget=null;
      bot.repairReadyAt=elapsed+.6;
      return false;
    }
    bot.repairCharge-=dt;
    if(bot.repairCharge<=0) {
      bullets.push({x:bot.x,y:bot.y,dx:0,dy:0,life:1.45,repairTarget:target});
      bot.repairAmmo--;
      bot.repairTarget=null;
      bot.repairReadyAt=elapsed+5-memoryScore('combat');
    }
    return true;
  }
  if((bot.repairReadyAt||0)>elapsed) return false;
  const target=enemies.find(ally=>ally!==bot && ally.type!=='turret' &&
    ally.hp>0 && ally.hp<ally.maxHp && dist(ally,bot)<=210);
  if(!target) return false;
  bot.angle=Math.atan2(target.y-bot.y,target.x-bot.x);
  bot.repairTarget=target;
  bot.repairCharge=.45;
  bot.windup=0;
  return true;
}
function dodgeShot(bot,shot) {
  const speed=Math.hypot(shot.dx,shot.dy);
  let x=-shot.dy/speed,y=shot.dx/speed;
  if(!passable(bot.x+x*49,bot.y+y*49,16)) { x=-x; y=-y; }
  bot.evade={x:x*310,y:y*310,time:.17};
  bot.dodgeReadyAt=elapsed+5-1.25*memoryScore('combat');
  bot.windup=0;
  particles(bot.x,bot.y,'#9fe8ff',13);
}
function updateEnemies(dt) {
  for (const bot of enemies) {
    if(bot.hp<=0) continue;
    bot.mark=Math.max(0,bot.mark-dt);
    if (bot.stun>0) { bot.stun-=dt; continue; }
    if (bot.type==='turret') { updateTurret(bot,dt); continue; }
    if(bot.evade) {
      move(bot,bot.evade.x*dt,bot.evade.y*dt,16);
      bot.evade.time-=dt;
      if(bot.evade.time<=0) bot.evade=null;
      continue;
    }
    if(chargeRepair(bot,dt)) continue;
    const walker=bot.type==='walker';
    const range=dist(bot,player);
    const angleToPlayer=Math.atan2(player.y-bot.y,player.x-bot.x);
    const inCone=Math.cos(angleToPlayer-bot.angle)>(bot.state==='alert'?-.22:.35);
    const heard=player.sprinting?range<118:driftAt(player)&&!player.crouch&&movement().some(Boolean)&&range<84;
    const sightRange=(player.crouch?120:walker?275:228)*(1-.5*laneWind());
    const sighted=(range<(player.crouch?12:22) || (!concealed() && ((!player.crouch && range<48) ||
      (inCone && range<sightRange))));
    const visible=sighted||heard;
    const angle=Math.atan2(player.y-bot.y,player.x-bot.x);
    if(bot.probe) {
      if(visible) bot.probe=null;
      else {
        const probe=bot.probe;
        bot.angle=probe.angle;
        if(elapsed>=probe.until) {
          for(const offset of [-.11,0,.11]) {
            if(!allyInLane(bot,probe.angle+offset,dist(bot,probe)+20)) fire(bot,probe.angle+offset,false,257);
          }
          bot.probe=null;
          bot.cool=1.35;
        }
        continue;
      }
    }
    if(!visible && bot.state==='alert' && bot.hunt && queueSnowProbe(bot,bot.hunt)) continue;
    if(bot.trailReader && !visible) bot.windup=0;
    if (bot.windup>0) {
      bot.windup-=dt;
      if(bot.windup<=0) {
        const laneRange=(bot.hunt?dist(bot,bot.hunt):220)+22;
        for(const offset of walker?[-.16,0,.16]:[0]) {
          if(!allyInLane(bot,bot.angle+offset,laneRange)) fire(bot,bot.angle+offset,false,walker?257:323);
        }
        bot.cool=walker?1.35:1.05;
      }
      continue;
    }
    bot.cool-=dt;
    if (visible) {
      if(sighted) reportContact(bot,player);
      const last=bot.state==='alert'?bot.hunt:null;
      bot.state='alert';
      bot.hunt={x:player.x,y:player.y,until:elapsed+6,
        a:last&&dist(last,player)>.6?Math.atan2(player.y-last.y,player.x-last.x):last?.a};
      bot.print=null;
      bot.search=null;
      bot.angle=angle;
      const motion=range>(walker?136:125)?angle:angle+Math.PI*.53;
      const speed=walker?60:102;
      move(bot,Math.cos(motion)*speed*dt,Math.sin(motion)*speed*dt,walker?16:11,walker);
      if(bot.ammo && bot.cool<=0 && range<(walker?248:205)) bot.windup=walker?.77:.45;
    } else {
      const freshTrack=!bot.trailReader&&tracks.findLast(t=>t.life>1.5 && !t.quiet &&
        dist(t,bot)<(t.deep?143:88) && t.number>(bot.lastTrack||0));
      const wreck=visibleWreck(bot);
      if(lure && lure.air<=0 && dist(lure,bot)<(lure.echo?318:250) && bot.lastLure!==lure) {
        bot.lastLure=lure;
        bot.cacheCheckUntil=0;
        bot.print=null;
        bot.search=null;
        bot.hunt={x:lure.x,y:lure.y,until:elapsed+(lure.echo?5.8:4)};
        bot.state=lure.echo?'bait':'lure';
      } else if(gunfire && bot.lastShotHeard!==gunfire && dist(bot,gunfire)<=gunfire.radius) {
        bot.lastShotHeard=gunfire;
        bot.cacheCheckUntil=0;
        bot.print=null;
        bot.search=null;
        bot.hunt={x:gunfire.x,y:gunfire.y,until:elapsed+3.5};
        bot.state='gunfire';
      } else if(wreck) {
        reportWreck(wreck);
        bot.cacheCheckUntil=0;
        bot.print=null;
        bot.search=null;
        bot.hunt={x:wreck.x,y:wreck.y,until:elapsed+4};
        bot.state='wreck';
      } else if(freshTrack && !['lure','bait','sensor','gunfire','assist','watch','wreck'].includes(bot.state)) {
        bot.lastTrack=freshTrack.number;
        bot.hunt={x:freshTrack.x,y:freshTrack.y,until:elapsed+3};
        bot.state='tracks';
      }
      if(bot.cacheCheckUntil>elapsed && bot.state!=='sensor') {
        bot.state='cache';
        bot.hunt=null;
        if(walkToward(bot,bot.cacheTarget,dt,86)) {
          if(followFootprints(bot,dt,42)) bot.cacheCheckUntil=0;
          else if(bot.cacheTarget===cacheApproach) bot.cacheTarget=powerCache;
          else {
            bot.cacheCheckUntil=0;
            startTrailSearch(bot,powerCache);
          }
        }
        continue;
      }
      if(bot.hunt && bot.hunt.until>elapsed) {
        if(bot.trailReader && bot.state==='alert' && followFootprints(bot,dt)) continue;
        const target=bot.hunt;
        const investigatesBait=bot.trailReader && ['bait','lure'].includes(bot.state);
        const standOff=13+(investigatesBait?35*memoryScore('bait'):0);
        if(dist(bot,target)>standOff) {
          bot.angle=Math.atan2(target.y-bot.y,target.x-bot.x);
          const speed=walker?66:90;
          move(bot,Math.cos(bot.angle)*dt*speed,Math.sin(bot.angle)*dt*speed,walker?16:11,walker);
        } else if(bot.state==='watch') {
          bot.angle=Math.atan2(target.lookY-bot.y,target.lookX-bot.x);
        } else if(investigatesBait && useLearnedTracker && (bot.state==='bait'||memoryScore('bait')>.25)) {
          startTrailSearch(bot,target,1);
        }
        continue;
      }
      bot.hunt=null;
      if(bot.intercept) {
        bot.state='intercept';
        if(walkToward(bot,bot.intercept,dt,72)) bot.angle=Math.PI;
        continue;
      }
      if(bot.trailReader && followFootprints(bot,dt)) continue;
      bot.state='patrol';
      const phase=elapsed*.68+bot.phase;
      const patrol={x:bot.homeX+Math.cos(phase)*(bot.trailReader?20:walker?25:55),
        y:bot.homeY+Math.sin(phase)*(bot.trailReader?29:walker?16:35)};
      if(dist(bot,patrol)>6) {
        bot.angle=Math.atan2(patrol.y-bot.y,patrol.x-bot.x);
        const speed=bot.trailReader?42:walker?28:59;
        move(bot,Math.cos(bot.angle)*dt*speed,Math.sin(bot.angle)*dt*speed,walker?16:11,walker);
      }
    }
  }
}
function sweepAngle(mast) {
  return mast.heading+Math.sin(elapsed*.86+mast.phase)*1.24;
}
function updateSensors(dt) {
  alarmCooldown=Math.max(0,alarmCooldown-dt);
  for(const mast of masts) mast.offline=Math.max(0,mast.offline-dt);
  const mast=!concealed() && masts.find(mast=>mast.offline===0 &&
    dist(player,mast)<sweepRange*(1-.52*laneWind()) &&
    Math.cos(Math.atan2(player.y-mast.y,player.x-mast.x)-sweepAngle(mast))>Math.cos(sweepArc));
  sweepSource=mast||null;
  sweepExposure=clamp(sweepExposure+(mast?dt:-dt*1.8),0,.63);
  if(sweepExposure<.63 || alarmCooldown>0) return;
  alarmCooldown=9;
  alarmCount++;
  nextWave=Math.min(nextWave,Math.max(elapsed+10,nextWave-20));
  for(const bot of enemies) {
    if(bot.type==='turret' || bot.state==='alert' || dist(bot,player)>340) continue;
    bot.cacheCheckUntil=0;
    bot.print=null;
    bot.search=null;
    bot.hunt={x:player.x,y:player.y,until:elapsed+4};
    bot.state='sensor';
  }
  announce('Sensor lock. Patrols checking your last position.');
}
function updateShots(dt) {
  for(const shot of bullets) {
    shot.life-=dt;
    if(shot.life<=0) continue;
    if(shot.repairTarget) {
      const target=shot.repairTarget;
      const gap=dist(target,shot);
      if(target.hp<=0 || gap<=14+320*dt) {
        shot.life=0;
        if(target.hp>0) {
          target.hp=Math.min(target.maxHp,target.hp+2);
          particles(target.x,target.y,'#94f3d3',14);
        }
      } else {
        shot.dx=320*(target.x-shot.x)/gap;
        shot.dy=320*(target.y-shot.y)/gap;
        shot.x+=shot.dx*dt;
        shot.y+=shot.dy*dt;
      }
      continue;
    }
    const steps=Math.ceil(Math.hypot(shot.dx,shot.dy)*dt/7);
    for(let i=0;i<steps && shot.life>0;i++) {
      shot.x+=shot.dx*dt/steps;
      shot.y+=shot.dy*dt/steps;
      if (shot.x<0 || shot.x>W || shot.y<0 || shot.y>H) {
        shot.life=0;
        particles(shot.x,shot.y,'#ffcb95',3);
      } else {
        const bot=enemies.find(target=>target!==shot.owner && target.hp>0 && dist(shot,target)<(target.type==='drone'?16:20));
        if(bot) {
          shot.life=0;
          bot.hp--;
          if(shot.friendly) {
            behavior.hits++;
            if(!bot.hp) kills++;
            else if(bot.assault&&!bot.evade&&bot.stun<=0&&elapsed>=(bot.dodgeReadyAt||0)) dodgeShot(bot,shot);
          } else behavior.crossfire++;
          particles(shot.x,shot.y,shot.friendly?'#fff1c4':'#ff986f',4);
          if(!bot.hp) {
            leaveWreck(bot);
            particles(bot.x,bot.y,'#ffa45f',18);
          }
        } else if(!shot.friendly && dist(shot,player)<13) {
          shot.life=0;
          const damage=Math.min(player.hp,shot.damage);
          behavior.damage+=damage;
          behavior.firstHitAt??=elapsed;
          player.hp-=damage;
          lastHit={type:shot.source,x:shot.originX,y:shot.originY,at:elapsed};
          flash=.24;
          particles(player.x,player.y,'#ff976f',8);
        }
      }
    }
  }
  bullets=bullets.filter(shot=>shot.life>0);
  enemies=enemies.filter(bot=>bot.hp>0);
}
function activateWestRelay(relay) {
  masts[0].offline=Math.max(masts[0].offline,12);
  const patrol=enemies.filter(bot=>bot.type!=='turret' && bot.state!=='alert' && bot.hp>0)
    .sort((a,b)=>dist(a,relay)-dist(b,relay))[0];
  if(patrol) {
    patrol.cacheCheckUntil=0;
    patrol.print=null;
    patrol.search=null;
    patrol.hunt={x:relay.x,y:relay.y,until:elapsed+5};
    patrol.state='lure';
  }
  announce('West sensor offline for 12 seconds.');
}
function respondToBeacon() {
  const lane=preferredLane(evac.x);
  const responder=enemies.filter(bot=>bot.hp>0&&bot.type!=='turret'&&dist(bot,evac)<385)
    .sort((a,b)=>dist(a,evac)-dist(b,evac))[0];
  if(!responder) return;
  const x=evac.x-36;
  const y=evac.y+(lane===2?16:lane===0?-16:0);
  responder.intercept={x,y};
  if(responder.state!=='alert') responder.hunt=null;
  announce('Evac beacon online. A patrol is moving to the pickup.');
}
function pickupContested() {
  return enemies.some(bot=>bot.hp>0&&!bot.stun&&bot.intercept&&dist(bot,evac)<57);
}
function updateMission(dt) {
  for(const relay of relays) {
    if (relay.active) continue;
    const canPower=relay.diversion || player.powerCell;
    if (canPower && near(relay,player) && interactionHeld() && !player.sprinting) {
      relay.charge=Math.min(1,relay.charge+dt/1.35);
    }
    else relay.charge=0;
    if(relay.charge===1) {
      relay.active=true;
      if(relay.diversion) activateWestRelay(relay);
      else {
        player.powerCell=false;
        announce('Evac beacon online. Head to the pickup point.');
        respondToBeacon();
      }
      particles(relay.x,relay.y,'#a8ffed',18);
    }
  }
  if(elapsed>=nextWave) {
    nextWave+=14;
    const west=player.x>600;
    const x=west?45:1155;
    enemies.push(enemy(x,340,'drone',1),enemy(x,413,'drone',2),enemy(x,385,'walker'));
    for(const bot of enemies.slice(-3)) {
      bot.homeX=west?400:840;
      const lane=preferredLane(bot.homeX);
      bot.homeY=lane>=0?laneY(bot.homeX,lane):bot.type==='walker'?372:325;
    }
    announce('Reinforcements entering the causeway.');
  }
  deployWreckResponse();
  if(!player.hp) finish('lost');
  else if(relays[1].active&&near(evac,player)&&interactionHeld()&&!player.sprinting&&!pickupContested()) {
    player.pickup=Math.min(1,player.pickup+dt/1.2);
    if(player.pickup===1) finish('won');
  } else player.pickup=0;
}
function update(dt) {
  elapsed+=dt;
  if(gunfire && elapsed>=gunfire.until) gunfire=null;
  flash=Math.max(0,flash-dt);
  messageTime=Math.max(0,messageTime-dt);
  scan=Math.max(0,scan-dt);
  scanCool=Math.max(0,scanCool-dt);
  player.cacheMark=Math.max(0,player.cacheMark-dt);
  for(const t of tracks) t.life-=dt*(scouring(t.x,t.y)?16:.66+.92*windAt(t.x,t.y));
  tracks=tracks.filter(t=>t.life>0);
  if(lure) {
    lure.air-=dt;
    if(lure.air<=0) lure.life-=dt;
    if(lure.life<=0) lure=null;
  }
  updatePlayer(dt);
  updateWrecks(dt);
  trailTime+=dt;
  if(trailTime>=.16) {
    const previous=runTrail.at(-1);
    if(dist(player,previous)>5) runTrail.push({x:player.x,y:player.y});
    trailTime=0;
  }
  updateSnowCover(dt);
  updateSensors(dt);
  updateEnemies(dt);
  planSquad();
  updateShots(dt);
  updateMission(dt);
  for(const p of sparks) {p.life-=dt;p.x+=p.dx*dt;p.y+=p.dy*dt;}
  sparks=sparks.filter(p=>p.life>0);
  for(const r of rings) r.life-=dt;
  rings=rings.filter(r=>r.life>0);
}

function line(c,points,color,width=1) {
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;
  c.lineWidth=width;
  c.stroke();
}
function ellipse(c,x,y,rx,ry,color,angle=0) {
  c.beginPath(); c.ellipse(x,y,rx,ry,angle,0,Math.PI*2); c.fillStyle=color; c.fill();
}
function circle(x,y,r,color,width=1) {
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
function mapLabel(c,text,x,y,color='#b4cbc9',size=11,align='center') {
  c.font='700 '+size+'px ui-monospace, monospace';
  c.textAlign=align;
  c.fillStyle=color;
  c.fillText(text,x,y);
}
function makeTerrain(worldView=false) {
  const terrain=document.createElement('canvas');terrain.width=W;terrain.height=H;
  const c=terrain.getContext('2d');
  const ice=c.createLinearGradient(0,0,0,H);
  ice.addColorStop(0,'#182c37');ice.addColorStop(.5,'#2d4754');ice.addColorStop(1,'#142531');
  c.fillStyle=ice;c.fillRect(0,0,W,H);
  for(let i=0;i<400;i++) {
    const x=random()*W,y=random()*H;
    ellipse(c,x,y,8+random()*110,1+random()*9,i%3?'#99ced009':'#0a182238',-.12);
  }
  for(let i=0;i<27;i++) {
    const x=random()*W,y=random()*H,s=35+random()*115;
    line(c,[[x,y],[x+s*.38,y+4],[x+s*.6,y-5],[x+s,y-2]],'#a0c0c139',1);
    line(c,[[x+s*.6,y-6],[x+s*.7,y-17],[x+s*.93,y-27]],'#7d9eaa34',1);
  }
  c.beginPath();
  const land=[...upper,...lower.slice().reverse()];
  land.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.strokeStyle='#101f29';c.lineWidth=22;c.stroke();
  c.strokeStyle='#9cb0b6';c.lineWidth=11;c.stroke();
  const ground=c.createLinearGradient(100,210,1150,500);
  ground.addColorStop(0,'#80939b');ground.addColorStop(.5,'#a6b7ba');ground.addColorStop(1,'#6c838e');
  c.fillStyle=ground;c.fill();
  c.save();c.clip();
  line(c,roadLine,'#485d67',80);
  line(c,roadLine,'#617582',65);
  line(c,roadLine,'#536972',49);
  c.setLineDash([19,13]);line(c,roadLine,'#cdd6bf77',1.5);c.setLineDash([]);
  line(c,shoreRoute,'#4f76868d',18);
  line(c,shoreRoute,'#8eb2bfb0',10);
  c.beginPath();
  c.moveTo(445,352);c.lineTo(480,352);c.lineTo(509,480);c.lineTo(460,480);
  c.closePath();c.fillStyle='#608795';c.fill();c.strokeStyle='#a2d0d880';c.stroke();
  for(let y=365;y<468;y+=9) {
    const x=windGap.x+.14*(y-windGap.y);
    line(c,[[x-16,y],[x+13,y+8]],'#b8dce27d',1.5);
  }
  for(let i=0;i<3600;i++) {
    const x=random()*W,y=155+random()*375;
    c.fillStyle=i%5?'#efffff19':'#273c4531';
    c.fillRect(x,y,1+random()*8,1+random()*2);
  }
  if(!worldView) {
    for(const d of drifts) {
      ellipse(c,d.x+3,d.y+6,d.rx,d.ry*.93,'#4f7481aa',-.09);
      ellipse(c,d.x,d.y,d.rx,d.ry,'#c8dae1',-.09);
      ellipse(c,d.x-7,d.y-7,d.rx*.85,d.ry*.61,'#e7eeee9b',-.09);
      for(let i=0;i<16;i++){
        const j=(random()-.5)*1.5;
        const x=d.x+d.rx*j,y=d.y+(random()-.5)*d.ry*.78;
        line(c,[[x,y],[x+8,y-1],[x+15,y-1]],'#f8ffff82');
      }
    }
  }
  for(let i=0;i<63;i++) {
    const x=random()*W, y=(i%2?coast(upper,x)+11:coast(lower,x)-14)+(random()-.5)*21;
    const r=3+random()*11;
    ellipse(c,x+5,y+4,r+4,r*.58,'#24374387',.4);
    ellipse(c,x,y,r,r*.65,'#425861',.4);
    ellipse(c,x-3,y-3,r*.74,r*.36,'#d3e1e4',.4);
  }
  c.restore();
  for(let i=0;i<23;i++) {
    const x=13+i*53,y=coast(i%2?upper:lower,x)+(i%2?9:-11);
    c.fillStyle='#1f343d';c.fillRect(x-2,y-3,6,8);
    c.fillStyle=i%3===0?'#ffbb77':'#cfdddf';c.fillRect(x-1,y-4,4,3);
  }
  if(!worldView) {
    mapLabel(c,'ARCTIC OCEAN  /  SHELF ICE',805,116,'#a7bbc088',13);
    mapLabel(c,'WEST APPROACH',113,470,'#e0e9ec',10);
    mapLabel(c,'NORTH DRIFTS',954,246,'#d9e3e8',10);
    mapLabel(c,'SOUTH BASIN',419,552,'#a7bbc088',12);
  }
  return terrain;
}
const terrain=makeTerrain();
const snow=Array.from({length:640},()=>({x:random()*W,y:random()*H,s:.8+random()*1.9,r:.45+random()*1.6}));

function drawBeacon(marker,color,large=false) {
  const {x,y}=marker;
  const r=large?25:13;
  circle(x,y,r+6+Math.sin(timeFrame*3)*3,color+'62');
  circle(x,y,r,color,1.5);
  ctx.fillStyle=color+'40';ctx.fillRect(x-7,y-7,14,14);
  ctx.fillStyle='#14272d';ctx.fillRect(x-4,y-4,8,8);
  ctx.fillStyle=color;ctx.fillRect(x-2,y-2,4,4);
  const labelWidth=Math.max(large?62:90,marker.name.length*7+14);
  ctx.fillStyle='#101d26e8';ctx.fillRect(x-labelWidth/2,y+r+9,labelWidth,19);
  mapLabel(ctx,marker.name,x,y+r+22,color);
}
function drawNavigation() {
  for(const [x,y] of serviceRoute) {
    ctx.fillStyle='#ffc987';ctx.fillRect(x-2,y-4,4,8);
  }
  for(const [x,y] of shoreRoute) {
    line(ctx,[[x-4,y+4],[x,y-6],[x+4,y+4]],'#b3ebf4',2);
  }
  for(const [label,x,y,color] of [
    ['SERVICE ROAD',145,330,'#ffc987'],['SHORELINE',192,477,'#b3ebf4'],
    ['WIND GAP',467,468,'#b3ebf4'],['DRIFT LINE',548,250,'#c0e8dc']
  ]) {
    ctx.fillStyle='#12222bcd';ctx.fillRect(x-52,y-13,104,18);
    mapLabel(ctx,label,x,y,color,10);
  }
}
function missionTarget() {
  const panel=relays[1];
  if(panel.active) return evac;
  if(panel.checked&&!player.powerCell) return powerCache;
  return panel;
}
function evacHint() {
  const panel=relays[1];
  if(panel.active || dist(player,evac)>80) return '';
  const angle=Math.atan2(panel.y-player.y,panel.x-player.x);
  const directions=['E','SE','S','SW','W','NW','N','NE'];
  const heading=directions[(Math.round(angle/(Math.PI/4))+8)%8];
  return (player.powerCell?'CELL READY':'BEACON OFFLINE')+' · UPLINK '+heading;
}
function activeThreat() {
  const probing=enemies.find(bot=>bot.probe&&dist(bot.probe,player)<125);
  if(probing) return {actor:probing,kind:'probe'};
  const turret=enemies.find(bot=>bot.type==='turret' && (bot.windup>0 || bot.burst>0));
  if(turret) return {actor:turret,kind:'turret'};
  if(sweepSource && !alarmCooldown) return {actor:sweepSource,kind:'sensor'};
  const walker=enemies.find(bot=>bot.type==='walker' && bot.windup>0 && dist(bot,player)<255);
  if(walker) return {actor:walker,kind:'walker'};
  if(lastHit && elapsed-lastHit.at<.65) return {actor:lastHit,kind:'hit'};
}
function drawThreat(threat) {
  const {actor,kind}=threat;
  const angle=Math.atan2(actor.y-player.y,actor.x-player.x);
  const x=player.x+Math.cos(angle)*35,y=player.y+Math.sin(angle)*35;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.fillStyle=kind==='sensor'?'#b9f1ff':'#ff9b7c';
  ctx.strokeStyle='#111a23';ctx.lineWidth=2;
  ctx.beginPath();
  if(kind==='sensor') {
    ctx.moveTo(9,0);ctx.lineTo(0,7);ctx.lineTo(-9,0);ctx.lineTo(0,-7);
  } else {
    ctx.moveTo(10,0);ctx.lineTo(-6,8);ctx.lineTo(-6,-8);
  }
  ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
}

function drawSweep(mast) {
  const color=mast.offline?'#72949e':alarmCooldown>0?'#ff9b87':'#aee9f5';
  if(!mast.offline) {
    const a=sweepAngle(mast);
    ctx.beginPath();
    ctx.moveTo(mast.x,mast.y);
    ctx.arc(mast.x,mast.y,sweepRange,a-sweepArc,a+sweepArc);
    ctx.closePath();
    ctx.fillStyle=color+'28';ctx.fill();
    ctx.strokeStyle=color+'a0';ctx.lineWidth=1;ctx.stroke();
  }
  circle(mast.x,mast.y,12,color,2);
  ellipse(ctx,mast.x,mast.y,6,6,'#142832');
  ellipse(ctx,mast.x,mast.y,3,3,color);
}

function drawTurret(bot) {
  const active=bot.state==='alert';
  const disabled=bot.stun>0;
  const color=disabled?'#8cf4ed':active?'#ff7767':'#ffcb83';
  if(!disabled && !bot.pad && bot.ammo) {
    ctx.beginPath();
    ctx.moveTo(bot.x,bot.y);
    ctx.arc(bot.x,bot.y,turretRange,bot.facing-turretArc,bot.facing+turretArc);
    ctx.closePath();
    ctx.fillStyle=color+(active?'33':'20');
    ctx.fill();
    ctx.strokeStyle=color+'85';
    ctx.lineWidth=1.4;
    ctx.setLineDash([5,5]);ctx.stroke();ctx.setLineDash([]);
    if(active) {
      const ray=Math.min(turretRange,dist(bot,player));
      line(ctx,[[bot.x,bot.y],[bot.x+Math.cos(bot.angle)*ray,bot.y+Math.sin(bot.angle)*ray]],color+'ba',1.8);
    }
  }
  ellipse(ctx,bot.x+5,bot.y+7,22,16,'#152129a5');
  ctx.save();ctx.translate(bot.x,bot.y);ctx.rotate(bot.angle);
  ctx.fillStyle='#202e38';ctx.fillRect(-16,-15,32,30);
  ctx.fillStyle='#708286';ctx.fillRect(-13,-12,25,24);
  ctx.fillStyle='#273a46';ctx.fillRect(-8,-9,18,18);
  ctx.fillStyle='#192931';ctx.fillRect(7,-7,20,5);ctx.fillRect(7,2,20,5);
  ctx.fillStyle=color;ctx.fillRect(13,-8,3,16);
  ctx.restore();
  ctx.fillStyle='#111d24e8';ctx.fillRect(bot.x-30,bot.y+20,60,15);
  mapLabel(ctx,disabled?'EMP':bot.pad?'MOVING':!bot.ammo?'DRY':active?'LOCKED':'TURRET',bot.x,bot.y+31,color,10);
}
function drawBot(bot) {
  const walker=bot.type==='walker';
  const color=bot.stun>0?'#8cf4ed':['lure','bait','gunfire'].includes(bot.state)?'#d1bcff':
    ['tracks','search','cache','wreck'].includes(bot.state)?'#ffcc83':['sensor','lost','assist','watch'].includes(bot.state)?'#aee9f5':'#ff8664';
  if(bot.repairTarget) {
    ctx.setLineDash([3,6]);
    line(ctx,[[bot.x,bot.y],[bot.repairTarget.x,bot.repairTarget.y]],'#94f3d3a0',1.5);
    ctx.setLineDash([]);
  }
  if(bot.evade) line(ctx,[[bot.x-bot.evade.x*.12,bot.y-bot.evade.y*.12],[bot.x,bot.y]],'#9fe8ff',4);
  if(bot.windup>0) {
    ctx.setLineDash([4,6]);
    for(const offset of walker?[-.16,0,.16]:[0]) {
      const a=bot.angle+offset;
      const range=walker?255:215;
      line(ctx,[[bot.x,bot.y],[bot.x+Math.cos(a)*range,bot.y+Math.sin(a)*range]],'#ff9675c9',1.3);
    }
    ctx.setLineDash([]);
  }
  if(bot.mark>0 || bot.state==='alert') {
    ctx.beginPath();ctx.moveTo(bot.x,bot.y);
    ctx.arc(bot.x,bot.y,walker?147:116,bot.angle-1.21,bot.angle+1.21);
    ctx.closePath();ctx.fillStyle=color+'19';ctx.fill();
  }
  ellipse(ctx,bot.x+5,bot.y+7,walker?22:17,walker?13:9,'#1521299a');
  ctx.save();ctx.translate(bot.x,bot.y);ctx.rotate(bot.angle);
  if(walker) {
    for(const y of [-1,1]) for(const x of [-9,9]){
      line(ctx,[[x,y*5],[x-3,y*17],[x+3,y*20]],'#29363d',5);
      line(ctx,[[x-2,y*17],[x+2,y*19]],'#9aabae',2);
    }
    ctx.fillStyle='#455159';ctx.fillRect(-13,-10,26,20);
    ctx.fillStyle='#7c8787';ctx.fillRect(-10,-7,18,14);
    ctx.fillStyle='#222d34';ctx.fillRect(4,-4,19,8);
    ctx.fillStyle=color;ctx.fillRect(10,-5,3,10);
  } else {
    for(const y of [-1,1]){
      ellipse(ctx,-2,y*11,9,4,'#263942');
      ellipse(ctx,-2,y*11,6,2,color+'a3');
    }
    ellipse(ctx,0,0,13,8,'#38474e');
    ellipse(ctx,5,0,8,4,'#9aa5a4');
    ellipse(ctx,10,0,3,2,color);
  }
  ctx.restore();
  if(bot.mark>0 || bot.state!=='patrol' || bot.repairTarget || bot.evade || bot.probe || !bot.ammo) {
    circle(bot.x,bot.y,walker?26:21,color+'a1');
    const text=bot.stun>0?'EMP':bot.repairTarget?'REPAIRING':bot.evade?'DODGING':bot.probe?'CHECKING SNOW':
      bot.search?searchLabels[bot.search.action]:
      !bot.ammo?'DRY':
      {alert:'ALERT',tracks:'TRACKING',lure:'NOISE',bait:'ECHO CHASE',gunfire:'SHOT HEARD',sensor:'SEARCHING',cache:'CACHE CHECK',
        assist:'CHECKING CONTACT',watch:'WATCHING ROUTE',intercept:'BLOCKING EVAC',wreck:'WRECK FOUND',
        search:'SEARCHING',lost:'TRAIL LOST',patrol:bot.repair?'SUPPORT':bot.assault?'ASSAULT':walker?'WALKER':'DRONE'}[bot.state];
    const labelWidth=Math.max(62,text.length*6+8);
    ctx.fillStyle='#111d24dc';ctx.fillRect(bot.x-labelWidth/2,bot.y-36,labelWidth,13);
    mapLabel(ctx,text,bot.x,bot.y-26,color,9);
  }
}
function drawWreck(wreck) {
  const carrying=wreck===player.wreck;
  const x=carrying?player.x+Math.cos(player.a)*15:wreck.x;
  const y=carrying?player.y+Math.sin(player.a)*15:wreck.y;
  const lift=wreck.flight?Math.sin(Math.PI*(1-wreck.flight.time/.4))*24:0;
  const large=wreck.type==='walker';
  ellipse(ctx,x,y+3,large?15:11,6,'#26384173');
  ctx.save();
  ctx.translate(x,y-lift);
  ctx.rotate(carrying?player.a:wreck.a);
  ellipse(ctx,0,0,large?13:9,6,'#273840');
  ellipse(ctx,0,0,large?9:6,4,'#778b91');
  if(wreck.charge) ellipse(ctx,2,0,3,2,'#b6fbd5');
  ctx.restore();
}
function drawPlayer() {
  const {x,y,a}=player;
  ellipse(ctx,x+4,y+6,15,11,'#192831a5');
  circle(x,y,player.crouch?15:18,concealed()?'#b2ffee9c':'#e6ffff5d');
  ctx.save();ctx.translate(x,y);ctx.rotate(a);
  const k=player.crouch?.79:1;ctx.scale(k,k);
  ellipse(ctx,-4,0,10,12,'#25383e');
  ellipse(ctx,0,0,10,11,'#6d8386');
  ellipse(ctx,2,0,6,7,'#c6d9d5');
  ctx.fillStyle='#17272d';ctx.fillRect(6,5,10,4);
  ctx.fillRect(7,8,4,4);
  ctx.fillStyle='#9cf0df';ctx.fillRect(5,-5,3,10);ctx.restore();
}
function paint() {
  ctx.drawImage(terrain,0,0);
  const briefing=mode==='briefing';
  const range=visualRange();
  const canSee=(actor,margin=0)=>briefing || dist(actor,player)<range+margin;
  for(const t of tracks) ellipse(ctx,t.x,t.y,t.deep?5:3.6,2.3,
    'rgba(41,64,74,'+Math.min(.65,t.life*.12)+')',t.a);
  for(const wreck of wrecks) if(!wreck.hidden && wreck!==player.wreck && canSee(wreck)) drawWreck(wreck);
  for(const relay of relays) {
    const color=relay.active?'#a6ffdf':'#ffd094';
    drawBeacon(relay,color);
    if(relay.charge && !relay.active) {
      ctx.beginPath();ctx.arc(relay.x,relay.y,20,-Math.PI/2,Math.PI*(2*relay.charge-.5));
      ctx.strokeStyle='#bdffe8';ctx.lineWidth=3;ctx.stroke();
    }
  }
  if(!relays[1].active&&!player.powerCell&&canSee(powerCache,60)) drawBeacon(powerCache,'#ffd094');
  drawBeacon(relays[1].active?evac:{...evac,name:'BEACON OFFLINE'},relays[1].active?'#a6ffdf':'#a5b0b7',true);
  if(mode==='briefing') {
    const beacon=ctx.createRadialGradient(933,319,9,933,319,155);
    beacon.addColorStop(0,'#ffd09aa1');beacon.addColorStop(.3,'#e3904759');beacon.addColorStop(1,'#e3904700');
    ctx.fillStyle=beacon;ctx.fillRect(760,145,340,340);
  }
  if(scan>0) circle(player.x,player.y,(1-scan/1.3)*475,'rgba(156,255,232,'+scan*.52+')',2);
  if(lure) {
    const t=clamp(1-lure.air/.38,0,1);
    const x=lure.startX+(lure.x-lure.startX)*t,y=lure.startY+(lure.y-lure.startY)*t;
    ellipse(ctx,x,y-Math.sin(t*Math.PI)*31,4,3,'#fff4d6');
    if(lure.air<=0) {
      const progress=1-lure.life/lure.duration;
      circle(lure.x,lure.y,18+progress*47,lure.echo?'#a7ddff':'#d9bcffe0',1.5);
      if(lure.echo) circle(lure.x,lure.y,10+progress*29,'#a7ddff9c');
    }
  }
  for(const r of rings) circle(r.x,r.y,Math.max(1,(1-r.life/.55)*145),'rgba(150,242,255,'+r.life*1.4+')',3);
  for(const mast of masts) if(canSee(mast,100)) drawSweep(mast);
  if(wreckAlert && wreckAlert.wave<wreckResponseWaves.length) {
    for(const x of [52,1148]) {
      const y=laneY(x,1);
      circle(x,y,14,'#ff9b72',2);
      mapLabel(ctx,x<600?'WEST INBOUND':'EAST INBOUND',x,y-22,'#ffd2b6',10);
    }
  }
  for(const bot of enemies) if(bot.hp>0 && canSee(bot,bot.type==='turret'?74:0)) {
    if(bot.type==='turret') drawTurret(bot);
    else drawBot(bot);
  }
  const target=takedownTarget();
  if(target) circle(target.x,target.y,24,'#b7ffdf',2);
  drawPlayer();
  if(player.wreck) drawWreck(player.wreck);
  for(const s of bullets) if(canSee(s,45)) {
    const color=s.repairTarget?'#94f3d3':s.friendly?'#ffedb4':'#ff9571';
    line(ctx,[[s.x-s.dx*.021,s.y-s.dy*.021],[s.x,s.y]],color,2.5);
  }
  for(const p of sparks) if(canSee(p,22)) ellipse(ctx,p.x,p.y,p.life*3.6+1,1.4,p.color);
  const wind=laneWind();
  if(!briefing) {
    const veil=ctx.createRadialGradient(player.x,player.y,range*.42,player.x,player.y,range+70);
    veil.addColorStop(0,'#a6b5c100');
    veil.addColorStop(.45,'rgba(161,181,195,'+(.17+wind*.17)+')');
    veil.addColorStop(1,'rgba(71,94,112,'+(.73+wind*.23)+')');
    ctx.fillStyle=veil;ctx.fillRect(0,0,W,H);
  }
  for(const f of snow) {
    const x=(f.x+timeFrame*windFlow.x*f.s)%W,y=(f.y+timeFrame*windFlow.y*f.s)%H;
    const gust=windAt(x,y);
    const tail=f.s*(3+gust*23);
    line(ctx,[[x-tail,y-tail*(windFlow.y/windFlow.x)],[x,y]],f.r>1.2?'#e5f5f690':'#e5f5f63a',f.r);
  }
  drawNavigation();
  for(const bot of enemies) if(bot.probe && canSee(bot.probe,60)) {
    const {x,y}=bot.probe;
    ctx.setLineDash([5,5]);
    circle(x,y,26,'#ffa17e',2);
    ctx.setLineDash([]);
    mapLabel(ctx,'SNOW CHECK',x,y-32,'#ffc19f',11);
  }
  if(gunfire) {
    const opacity=clamp((gunfire.until-elapsed)/.33,0,1)*.58;
    ctx.setLineDash([4,7]);
    circle(gunfire.x,gunfire.y,gunfire.radius,'rgba(255,197,133,'+opacity+')',1.5);
    ctx.setLineDash([]);
  }
  for(const bot of enemies) if(bot.mark>0 && !canSee(bot)) {
    circle(bot.x,bot.y,11,'#b2eff2',1.5);
    const trailLabel=bot.search?searchLabels[bot.search.action]:
      {tracks:'TRACKING',bait:'ECHO CHASE',lost:'TRAIL LOST',cache:'CACHE CHECK',watch:'WATCHING ROUTE',assist:'CHECKING CONTACT',
        wreck:'WRECK FOUND'}[bot.state];
    mapLabel(ctx,trailLabel||(bot.repair?'SUPPORT':bot.assault?'ASSAULT':bot.type.toUpperCase()),
      bot.x,bot.y-17,'#b2eff2',10);
  }
  const objective=missionTarget();
  if(!canSee(objective)) mapLabel(ctx,'◆ '+objective.name,objective.x,objective.y,
    objective===evac?'#a6ffdf':'#ffd094',12);
  if(player.cacheMark>0 && objective!==powerCache && !canSee(powerCache)) {
    mapLabel(ctx,'◆ '+powerCache.name,powerCache.x,powerCache.y,'#ffd094',12);
  }
  const beaconHint=evacHint();
  if(beaconHint && !canSee(relays[1]) && objective!==relays[1]) {
    mapLabel(ctx,'◆ '+relays[1].name,relays[1].x,relays[1].y,'#ffd094',12);
  }
  const shade=ctx.createRadialGradient(W*.5,H*.52,165,W*.5,H*.5,690);
  shade.addColorStop(0,'#0a192300');shade.addColorStop(1,'#08131ccc');
  ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
  if(flash>0) {
    ctx.strokeStyle='rgba(255,92,62,'+flash*2+')';ctx.lineWidth=20;ctx.strokeRect(0,0,W,H);
  }
  if(mode==='won'||mode==='lost') {
    line(ctx,[...runTrail,player].map(p=>[p.x,p.y]),'#a4fadf',2.5);
    if(lastHit) circle(lastHit.x,lastHit.y,12,'#ff9b7c',3);
  }
  const threat=mode==='playing' && activeThreat();
  if(threat) drawThreat(threat);
  if(mode==='playing' && pointer.inside) {
    circle(pointer.x,pointer.y,6,'#edfdf9dd');
    line(ctx,[[pointer.x-9,pointer.y],[pointer.x+9,pointer.y]],'#edfdf9bb');
    line(ctx,[[pointer.x,pointer.y-9],[pointer.x,pointer.y+9]],'#edfdf9bb');
  }
}

function controlLabel(action) {
  return inputBindings.label(action,inputDevice,true);
}

function updateControlGuide() {
  const rows=inputBindings.actions.filter(action=>
    (!['look','zoom','outfit'].includes(action)||thirdPersonActive)&&(action!=='aim'||!thirdPersonActive)&&(action!=='view'||thirdPerson));
  ui['control-list'].replaceChildren(...rows.map(action=>{
    const item=document.createElement('span');
    const key=document.createElement('kbd');
    key.textContent=inputBindings.label(action,inputDevice);
    item.append(key,' '+inputBindings.bindings[action].title);
    return item;
  }));
  ui['gamepad-menu'].hidden=inputDevice==='pc';
  ui['gamepad-menu'].textContent='D-pad or left stick to navigate · '+controlLabel('interact')+' to select';
  ui['emp-control'].textContent=controlLabel('emp')+' · PULSE';
}

function updateInputDevice(device) {
  if(device!==inputDevice) {
    inputDevice=device;
    if(device==='pc') {
      padSprint=false;
      if(!thirdPersonActive) pointer.inside=false;
    }
    else orbitPointer=null;
    updateControlGuide();
  }
  const connected=padState?.connected;
  const status=device==='xbox'?'Xbox controls':device==='playstation'?'PlayStation controls':
    device==='standard'?'Gamepad controls':connected?'Keyboard & mouse · Controller connected':'Keyboard & mouse';
  if(ui['input-status'].textContent!==status) ui['input-status'].textContent=status;
}

function interactionHeld() {
  return keys.has(inputBindings.bindings.interact.key) ||
    (inputDevice!=='pc'&&gamepad.held(inputBindings.bindings.interact.button));
}

function setMode(next) {
  mode=next;
  ui.hud.hidden=next!=='playing';
  ui.overlay.hidden=next==='playing';
  ui.overlay.classList.toggle('result',next!=='briefing');
  ui.overlay.classList.toggle('debrief',next==='won'||next==='lost');
  ui['run-stats'].hidden=next!=='won'&&next!=='lost';
  ui.intel.hidden=next!=='briefing';
  ui['tracker-option'].hidden=next==='paused';
  ui['sight-3d'].hidden=!thirdPersonActive||next!=='playing';
}
function finish(result) {
  if(mode!=='playing') return;
  recordRun(result);
  setMode(result);
  clearInput();
  ui.headline.textContent=result==='won'?'EXTRACTED.':'SIGNAL LOST.';
  const sector=lastHit?.x<460?'west':lastHit?.x<820?'central':'east';
  const downedBy=lastHit?('Downed by a '+lastHit.type+' in the '+sector+' sector. '):'The machines held the causeway. ';
  ui.brief.textContent=(result==='won'?'You made it off the causeway. ':downedBy)+
    Math.ceil(elapsed)+'s in the field · '+player.hp+'/'+playerMaxHealth+' HP · '+alarmCount+' sensor '+(alarmCount===1?'lock':'locks')+
    ' · '+kills+' disabled.';
  ui['run-stats'].textContent=behavior.hits+'/'+behavior.shots+' shots hit · '+behavior.emp+' EMP · '+
    Math.round(behavior.rush)+'s upright · '+Math.round(behavior.walk)+'s crouch-walking · '+Math.round(behavior.snow)+'s hidden · '+
    behavior.damage+' damage taken · '+
    behavior.crossfire+(behavior.crossfire===1?' crossfire hit':' crossfire hits')+
    (behavior.squadOrders?' · '+behavior.squadOrders+(behavior.squadOrders===1?' squad order':' squad orders'):'');
  ui.action.textContent='Retry same storm';
  writeMemory();
  ui.action.focus();
}
function togglePause() {
  if(mode==='playing') {
    clearInput();setMode('paused');
    ui.headline.textContent='PAUSED.';
    ui.brief.textContent='Restore the evacuation uplink with the spare cell, then call pickup. Sprinting uses stamina. Crouch in snowdrifts to hide.';
    ui.action.textContent='Resume';ui.action.focus();
  } else if(mode==='paused') {
    clearInput();
    setMode('playing');ui.action.blur();
  }
}
function writeHUD() {
  const reloadKey=controlLabel('reload');
  const interactKey=controlLabel('interact');
  const scrapKey=controlLabel('scrap');
  const wreckKey=controlLabel('wreck');
  const incoming=wreckAlert && wreckAlert.wave<wreckResponseWaves.length;
  const seconds=Math.max(0,Math.ceil(Math.min(nextWave,incoming?wreckAlert.next:Infinity)-elapsed));
  ui.time.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  const label=incoming && wreckAlert.next<=nextWave?'WRECK ALERT · WAVE '+(wreckAlert.wave+1)+'/'+wreckResponseWaves.length:
    wreckAlert && !incoming?'SWEEP ACTIVE · NEXT PATROL':'REINFORCEMENTS';
  if(ui['wave-label'].textContent!==label) ui['wave-label'].textContent=label;
  ui.clock.classList.toggle('urgent',Boolean(wreckAlert)||seconds<15);
  ui.health.textContent=player.hp+' / '+playerMaxHealth;
  ui['health-bar'].style.width=(player.hp/playerMaxHealth*100)+'%';
  ui.ammo.textContent=player.ammo+' / '+pistolCapacity;
  ui['ammo-reserve'].textContent=player.reserve+' SPARE';
  ui['weapon-status'].classList.toggle('urgent',player.jammed || player.snowPack>=3);
  ui['ammo-state'].textContent=player.wreck?'HANDS FULL':player.clearJam?'CLEARING JAM':player.jammed?
    (driftAt(player)?'JAMMED · LEAVE SNOW':'JAMMED · '+reloadKey+' TO CLEAR'):
    player.reload?'RELOADING':!player.ammo&&!player.reserve?'OUT OF AMMO':player.snowPack>=snowJamTime?'PACKED · WILL JAM':
    player.snowPack>=3?'SNOW BUILDUP · '+Math.ceil(player.snowPack/snowJamTime*100)+'%':
    shelteredInSnow()?'DRIFT · QUIET SHOTS':driftAt(player)?'SNOW · DAMPENED':reloadKey+' · RELOAD';
  ui.emp.textContent=player.emp?Math.ceil(player.emp)+'s':'READY';
  ui.stealth.textContent=player.hideCooldown?'REST '+Math.ceil(player.hideCooldown)+'s':
    inSnow()?Math.ceil(player.hideTime)+'s':player.crouch?'CROUCHED':'READY';
  ui['snow-status'].classList.toggle('urgent',player.hideCooldown>0 || inSnow() && player.hideTime<=3);
  ui['field-condition'].classList.toggle('urgent',player.exhausted);
  ui.stamina.textContent=player.exhausted?'EXHAUSTED':Math.floor(player.stamina)+'%';
  ui.weather.textContent=controlLabel('scan')+' '+(scanCool?Math.ceil(scanCool)+'s':'READY')+
    ' · '+scrapKey+' '+(player.wreck?'WRECK':scraps)+' · '+controlLabel('echo')+' '+Number(echoReady);
  const panel=relays[1];
  const objective=missionTarget();
  ui.task.textContent=objective===evac?'Reach the evacuation point':
    objective===powerCache?'Recover the west cache power cell':
    player.powerCell?'Install the cell at the evacuation uplink':'Inspect the evacuation uplink';
  ui['task-detail'].textContent=objective===evac?'Evac beacon online':
    player.powerCell?'Power cell in hand':masts[0].offline?'West sensor offline':'Evac beacon offline';
  const relay=relays.find(r=>!r.active&&near(r,player));
  const threat=activeThreat();
  const nearGap=dist(player,windGap)<99;
  const gapScouring=scouring(windGap.x,windGap.y);
  ui.wind.textContent=nearGap?(gapScouring?'GUST · PRINTS ERASE':'LULL · PRINTS HOLD'):
    (laneWind()>.62?'WHITEOUT':'BLOWING SNOW')+' · WNW';
  const wreck=player.wreck||nearbyWreck();
  const wreckPrompt=wreck?[
    wreckKey+(player.wreck?(driftAt(player)?' · BURY':' · DROP'):' · PICK UP WRECK'),
    player.wreck&&!wreck.thrown?scrapKey+' · THROW':'',
    wreck.charge&&player.hp<playerMaxHealth?controlLabel('repair')+' · REPAIR':''
  ].filter(Boolean).join('  /  '):'';
  const prompt=threat?.kind==='probe'?'▲ SNOW CHECK · LEAVE MARKED AREA':
    threat?.kind==='turret'?'▲ TURRET LOCK · FIND SNOW COVER':threat?.kind==='sensor'?'◆ SENSOR SWEEP · MOVE':
    threat?.kind==='walker'?'▲ WALKER WINDUP · MOVE':
    panel.active&&near(evac,player)?(pickupContested()?'PICKUP CONTESTED · BREAK PATROL CONTACT':
      'HOLD '+interactKey+' · CALL PICKUP'+(player.pickup?' · '+Math.round(player.pickup*100)+'%':'')):
    !panel.active&&!player.powerCell&&near(powerCache,player)?interactKey+' · PICK UP POWER CELL':
    relay===panel&&!player.powerCell?interactKey+' · CHECK EVAC UPLINK':
    takedownTarget()?interactKey+' · SILENT TAKEDOWN':relay?('HOLD '+interactKey+' · '+(relay===panel?'INSTALL POWER CELL':relay.name))+
    (relay.charge?' · '+Math.round(relay.charge*100)+'%':''):
    evacHint() || (messageTime?message:wreckPrompt ||
    (concealed()?'HIDDEN · '+Math.ceil(player.hideTime)+'s':''));
  ui.prompt.hidden=!prompt;
  ui.prompt.textContent=prompt;
}
ui.action.addEventListener('click',()=>{
  if(mode==='paused') return togglePause();
  reset();
  if(thirdPersonActive) {
    thirdPerson.reset(player);
    thirdPerson.aim(player,pointer);
  }
  setMode('playing');writeHUD();ui.action.blur();
});
ui.pause.addEventListener('click',togglePause);
ui['learned-tracker'].addEventListener('change',writeMemory);
ui['reset-memory'].addEventListener('click',()=>{
  try { localStorage.removeItem(memoryKey); } catch {}
  enemyMemory={completed:0,failedRuns:0,scores:Object.fromEntries(playStyles.map(style=>[style,0])),
    routeHeat:routeMarkers.map(()=>lanes.map(()=>0))};
  writeMemory();
  ui.action.focus();
});
const gameplayActions={
  crouch:()=>{player.crouch=!player.crouch;},
  interact,
  scrap:()=>throwLure(),
  echo:()=>throwLure(true),
  scan:scanField,
  reload,
  repair:salvageWreck,
  wreck:handleWreck,
  emp:activateEMP,
  fire:firePistol,
  sprint:()=>{padSprint=!padSprint;}
};

window.addEventListener('keydown',e=>{
  if(e.code==='Tab'||e.code==='Enter') updateInputDevice('pc');
  if(!inputBindings.keyCodes.has(e.code)) return;
  updateInputDevice('pc');
  if(e.code==='Space' && e.target instanceof HTMLButtonElement) return;
  const action=inputBindings.keyboard.get(e.code);
  if(action==='view'||action==='outfit') {
    e.preventDefault();
    if(!e.repeat) {
      if(action==='view') toggleView();
      else toggleOutfit();
    }
    return;
  }
  if(mode==='briefing'||mode==='won'||mode==='lost') return;
  e.preventDefault();
  if(e.repeat) return;
  if(action==='pause') {togglePause();return;}
  if(mode!=='playing') return;
  keys.add(e.code);
  gameplayActions[action]?.();
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('pointerdown',()=>updateInputDevice('pc'),true);
window.addEventListener('blur',()=>{
  if(mode==='playing') togglePause();
  else clearInput();
});
function aim(e) {
  const rect=canvas.getBoundingClientRect();
  const scale=Math.min(rect.width/W,rect.height/H);
  pointer.x=(e.clientX-rect.left-(rect.width-W*scale)/2)/scale;
  pointer.y=(e.clientY-rect.top-(rect.height-H*scale)/2)/scale;
}
canvas.addEventListener('pointermove',e=>{
  if(mode!=='playing') return;
  updateInputDevice('pc');
  aim(e);pointer.inside=true;
});
canvas.addEventListener('pointerleave',()=>{if(inputDevice==='pc') pointer.inside=false;});
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0 || mode!=='playing') return;
  aim(e);pointer.inside=true;
  player.a=Math.atan2(pointer.y-player.y,pointer.x-player.x);
  firePistol();
});

function setView(use3D) {
  thirdPersonActive=use3D;
  orbitPointer=null;
  pointer.inside=false;
  canvas.hidden=use3D;
  ui['field-3d'].hidden=!use3D;
  ui['sight-3d'].hidden=!use3D||mode!=='playing';
  ui['direction-3d'].hidden=!use3D;
  ui['outfit-toggle'].hidden=!use3D;
  ui['view-toggle'].textContent=use3D?'Switch to 2D':'Switch to 3D';
  if(use3D) {
    thirdPerson.reset(player);
    thirdPerson.aim(player,pointer);
    updateOutfitLabel(thirdPerson.getOutfit());
  }
  updateControlGuide();
}

function toggleView() {
  if(thirdPerson?.isAvailable()) setView(!thirdPersonActive);
}

function updateOutfitLabel(outfit) {
  ui['outfit-toggle'].textContent=outfit==='field'?'Outfit · Field':'Outfit · Arctic';
}

function toggleOutfit() {
  if(thirdPersonActive) updateOutfitLabel(thirdPerson.toggleOutfit());
}

function initThirdPerson() {
  if(!window.THREE || !window.createThirdPersonView) return;
  const field=ui['field-3d'];
  try {
    const terrainSeed=seed;
    const surfaceTexture=makeTerrain(true);
    seed=terrainSeed;
    thirdPerson=window.createThirdPersonView(window.THREE,field,{
      terrain:surfaceTexture,width:W,height:H,upper,lower,snowDepthAt,stops,cache:powerCache,evac,masts:mastSites
    });
  } catch(error) {
    console.warn('Third-person view unavailable.',error);
    return;
  }
  ui['view-toggle'].hidden=false;
  ui['view-toggle'].addEventListener('click',()=>{
    toggleView();
    ui['view-toggle'].blur();
  });
  ui['outfit-toggle'].addEventListener('click',()=>{
    toggleOutfit();
    ui['outfit-toggle'].blur();
  });
  field.addEventListener('webglcontextlost',()=>{
    setView(false);
    ui['view-toggle'].hidden=true;
  });
  field.addEventListener('webglcontextrestored',()=>{ui['view-toggle'].hidden=false;});
  field.addEventListener('contextmenu',e=>e.preventDefault());
  field.addEventListener('pointerdown',e=>{
    if(!thirdPersonActive||mode!=='playing') return;
    if(e.button===2) {
      orbitPointer=e.pointerId;
      orbitX=e.clientX;
      orbitY=e.clientY;
      field.setPointerCapture(e.pointerId);
    } else if(e.button===0) {
      thirdPerson.aim(player,pointer);
      firePistol();
    }
  });
  field.addEventListener('pointermove',e=>{
    if(e.pointerId!==orbitPointer||!thirdPersonActive||mode!=='playing') return;
    thirdPerson.turn(e.clientX-orbitX,e.clientY-orbitY);
    orbitX=e.clientX;
    orbitY=e.clientY;
    thirdPerson.aim(player,pointer);
  });
  field.addEventListener('lostpointercapture',e=>{
    if(e.pointerId===orbitPointer) orbitPointer=null;
  });
  field.addEventListener('wheel',e=>{
    if(!thirdPersonActive||mode!=='playing') return;
    e.preventDefault();
    const unit=e.deltaMode===1?.15:e.deltaMode===2?1:.0035;
    thirdPerson.zoom(clamp(e.deltaY*unit,-.65,.65));
  },{passive:false});
  setView(true);
}

function paintThirdPerson(dt) {
  const {sight,distance,bearing}=thirdPerson.render(dt,{
    player,time:timeFrame,wind:laneWind(),visualRange:visualRange(),relays,masts,enemies,wrecks,bullets,tracks,
    scan,lure,ring:rings.at(-1),target:missionTarget(),sweepAngle
  });
  const reticle=ui['sight-3d'];
  reticle.style.left=(50+sight.x*50)+'%';
  reticle.style.top=(50-sight.y*50)+'%';
  reticle.style.visibility=Math.abs(sight.x)<.98&&Math.abs(sight.y)<.98&&Math.abs(sight.z)<1?'':'hidden';
  const direction=Math.abs(bearing)>2.45?'↓':Math.abs(bearing)<.3?'↑':bearing<0?'←':'→';
  ui['direction-3d'].textContent=direction+' '+Math.ceil(distance)+' m';
}

function syncControllerAim(dt) {
  if(thirdPersonActive) {
    const [x,y]=padState.look;
    if(gamepad.held(inputBindings.bindings.zoom.button)) thirdPerson.zoom(y*dt*2.7);
    else thirdPerson.turn(x*Math.abs(x)*dt*370,y*Math.abs(y)*dt*255);
    thirdPerson.aim(player,pointer);
    return;
  }
  const [x,y]=padState.look;
  if(x||y) {
    player.a=Math.atan2(y,x);
    padAimRange=45+220*Math.hypot(x,y);
  }
  pointer.x=player.x+Math.cos(player.a)*padAimRange;
  pointer.y=player.y+Math.sin(player.a)*padAimRange;
  pointer.inside=true;
}

function handleControllerMenu(pad) {
  const {wreck,repair,interact,crouch}=inputBindings.bindings;
  const options=[ui.action,ui['learned-tracker'],ui['reset-memory'],ui['view-toggle']]
    .filter(option=>!option.closest('[hidden]'));
  const focus=options.indexOf(document.activeElement);
  const direction=Number(pad.pressed(repair.button))-Number(pad.pressed(wreck.button))||pad.menuStep;
  if(direction&&options.length) {
    const next=focus<0?(direction>0?0:options.length-1):(focus+direction+options.length)%options.length;
    options[next].focus();
  }
  if(pad.pressed(crouch.button)&&mode==='paused') {
    togglePause();
  } else if(pad.pressed(interact.button)) {
    const selected=options.includes(document.activeElement)?document.activeElement:ui.action;
    if(selected===ui['view-toggle']) toggleView();
    else selected.click();
  }
}

function updateGamepad(dt) {
  if(document.hidden||!document.hasFocus()) return;
  padState=gamepad.read();
  if(padState.disconnected&&inputDevice!=='pc') {
    updateInputDevice('pc');
    if(mode==='playing') {
      togglePause();
      ui.brief.textContent='Controller disconnected. Reconnect it or resume with keyboard and mouse.';
    }
    gamepad.releaseActions();
    return;
  }
  const {pause,view,outfit}=inputBindings.bindings;
  if(padState.joined&&mode==='playing') gamepad.releaseActions();
  if(!padState.active) {
    if(inputDevice==='pc') updateInputDevice('pc');
    return;
  }
  updateInputDevice(padState.family);
  if(padState.pressed(view.button)) toggleView();
  if(padState.pressed(outfit.button)) toggleOutfit();
  if(padState.pressed(pause.button)) {
    if(mode==='playing'||mode==='paused') togglePause();
    return;
  }
  if(mode!=='playing') {
    handleControllerMenu(padState);
    return;
  }
  syncControllerAim(dt);
  for(const action of Object.keys(gameplayActions)) {
    if(padState.pressed(inputBindings.bindings[action].button)) gameplayActions[action]();
  }
}

let last=0;
function frame(now) {
  const dt=Math.min(.04,(now-(last||now))/1000);
  last=now;
  if(mode!=='paused') timeFrame+=dt;
  updateGamepad(dt);
  if(mode==='playing') {
    if(thirdPersonActive) {
      const turn=Number(keys.has('KeyL'))-Number(keys.has('KeyJ'));
      const pitch=Number(keys.has('KeyK'))-Number(keys.has('KeyI'));
      if(turn||pitch) {
        thirdPerson.turn(turn*dt*280,pitch*dt*220);
        thirdPerson.aim(player,pointer);
      }
    }
    update(dt);
    writeHUD();
  }
  if(thirdPersonActive) paintThirdPerson(mode==='paused'?0:dt);
  else paint();
  requestAnimationFrame(frame);
}
reset();writeMemory();timeFrame=0;
initThirdPerson();
updateControlGuide();
requestAnimationFrame(frame);
