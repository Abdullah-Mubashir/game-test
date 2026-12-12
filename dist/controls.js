'use strict';

window.lionControls = (() => {
  const bindings = {
    move: {pc:'WASD / Arrows', pad:'Left stick', title:'Move'},
    look: {pc:'Right-drag / IJKL', pad:'Right stick', title:'Look'},
    zoom: {pc:'Mouse wheel', xbox:'LT + right stick', playstation:'L2 + right stick', button:6, title:'Camera distance'},
    aim: {pc:'Mouse', pad:'Right stick', title:'Aim'},
    fire: {pc:'Left click', xbox:'RT', playstation:'R2', button:7, title:'Fire pistol'},
    sprint: {pc:'Hold Shift', pad:'L3', button:10, title:'Sprint'},
    crouch: {pc:'C', xbox:'B', playstation:'Circle', key:'KeyC', button:1, title:'Crouch'},
    interact: {pc:'E', xbox:'A', playstation:'Cross', key:'KeyE', button:0, title:'Interact / hold for objectives'},
    reload: {pc:'R', xbox:'X', playstation:'Square', key:'KeyR', button:2, title:'Reload'},
    scan: {pc:'Q', xbox:'LB', playstation:'L1', key:'KeyQ', button:4, title:'Scan'},
    emp: {pc:'Space', xbox:'RB', playstation:'R1', key:'Space', button:5, title:'EMP'},
    scrap: {pc:'F', pad:'D-pad ←', short:'←', key:'KeyF', button:14, title:'Throw scrap / wreck'},
    echo: {pc:'G', pad:'D-pad →', short:'→', key:'KeyG', button:15, title:'Echo bait'},
    wreck: {pc:'X', pad:'D-pad ↑', short:'↑', key:'KeyX', button:12, title:'Carry / drop / bury wreck'},
    repair: {pc:'V', pad:'D-pad ↓', short:'↓', key:'KeyV', button:13, title:'Salvage repair'},
    pause: {pc:'Esc', xbox:'Menu', playstation:'Options', key:'Escape', button:9, title:'Pause / resume'},
    outfit: {pc:'U', xbox:'Y', playstation:'Triangle', key:'KeyU', button:3, title:'Switch outfit'},
    view: {pc:'T', xbox:'View', playstation:'Create', key:'KeyT', button:8, title:'Switch 2D / 3D'}
  };
  const actions=Object.keys(bindings);
  const keyboard=new Map(actions.filter(action=>bindings[action].key).map(action=>[bindings[action].key,action]));
  const keyCodes=new Set([...keyboard.keys(),'KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown',
    'ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyI','KeyJ','KeyK','KeyL']);

  function label(action, device, compact=false) {
    const binding=bindings[action];
    if(device==='pc') return binding.pc;
    if(binding.pad) return compact&&binding.short?binding.short:binding.pad;
    if(device==='xbox'||device==='playstation') return binding[device];
    return binding.xbox+'/'+binding.playstation;
  }

  function family(id) {
    if(/dualsense|dualshock|playstation|054c|wireless controller.*sony|sony.*controller/i.test(id)) return 'playstation';
    if(/xbox|xinput|045e/i.test(id)) return 'xbox';
    return 'standard';
  }

  function stick(x=0,y=0) {
    const radius=Math.hypot(x,y);
    const deadzone=.2;
    if(radius<=deadzone) return [0,0];
    const scale=(Math.min(1,radius)-deadzone)/((1-deadzone)*radius);
    return [x*scale,y*scale];
  }

  function createGamepad(navigator) {
    let index=null;
    let buttons=[];
    let move=[0,0], look=[0,0];
    let blocked=new Set();
    let canPoll=typeof navigator?.getGamepads==='function';
    let menuDirection=0;

    function held(button) {
      return Boolean(buttons[button])&&!blocked.has(button);
    }

    function releaseActions() {
      blocked=new Set(buttons.flatMap((down,button)=>down?[button]:[]));
      menuDirection=Math.sign(move[1]);
    }

    function read() {
      let devices=[];
      if(canPoll) {
        try {
          devices=Array.from(navigator.getGamepads()).filter(device=>device?.connected!==false&&device?.mapping==='standard');
        } catch(error) {
          if(error.name!=='SecurityError'&&error.name!=='NotAllowedError') throw error;
          canPoll=false;
        }
      }
      const previousIndex=index;
      const device=devices.find(pad=>pad.index===index)||devices[0];
      index=device?.index??null;
      const disconnected=previousIndex!==null&&index!==previousIndex;
      const previous=disconnected?[]:buttons;
      if(disconnected) blocked.clear();
      buttons=Array.from(device?.buttons||[],button=>Boolean(button?.pressed||button?.value>=.55));
      for(const button of blocked) if(!buttons[button]) blocked.delete(button);
      move=stick(device?.axes[0],device?.axes[1]);
      look=stick(device?.axes[2],device?.axes[3]);
      const direction=Math.abs(move[1])>.55?Math.sign(move[1]):0;
      const menuStep=direction&&direction!==menuDirection?direction:0;
      menuDirection=direction;
      const pressed=button=>held(button)&&!previous[button];
      return {
        connected:Boolean(device), disconnected, joined:index!==null&&previousIndex!==index, family:family(device?.id||''),
        move,look,pressed,menuStep,
        active:buttons.some(Boolean)||move.some(Boolean)||look.some(Boolean)
      };
    }

    return {read,releaseActions,held};
  }

  return {bindings,actions,keyboard,keyCodes,label,createGamepad};
})();
