// Joystick input is relative to the current camera, with a radial dead zone.
function kickFromPad(engine,button,power){
  if(!['AIMING','IN_FLIGHT'].includes(engine.state))return;
  const incoming=engine.state==='IN_FLIGHT', player=(incoming&&engine.receiver)||engine.attackers[engine.activeCarrierIdx];
  if(!player)return;
  const origin=incoming&&engine.meet?engine.meet:engine.physics.pos,aim=origin.clone();
  const pad=engine.pad,angle=player.rig.group.rotation.y;
  aim.set(pad.amount?pad.dx:Math.sin(angle),0,pad.amount?pad.dz:Math.cos(angle));
  const target=origin.clone().addScaledVector(aim,7+power*24);
  const shot=button==='Shoot',through=button==='Through',lob=button==='Lob';
  if(shot){
    const netX=pad.amount?clamp(origin.x+aim.x*(52.5-origin.z)/Math.max(.3,aim.z),-4.4,4.4):0;
    target.set(netX,.65+1.7*power,52.5);
  }else if(engine.gesture.assistance!=='Manual'){
    let best=null,score=-Infinity;
    for(const q of engine.attackers){
      if(q===player)continue;
      const ray=q.pos.clone().sub(origin);ray.y=0;
      const gap=ray.length(),alignment=ray.normalize().dot(aim);
      if(alignment<(pad.amount?.49:-.45))continue;
      const rank=alignment*14-Math.abs(gap-(9+power*21))*.24;
      if(rank>score){score=rank;best=q;}
    }
    if(best){
      const lead=best.pos.clone().addScaledVector(best.vel,through?.8:.24);
      if(through)lead.addScaledVector(aim,3+power*4);
      target.lerp(lead,engine.gesture.assistance==='Assisted'||!pad.amount?1:.78);
    }
  }
  const dir=target.clone().sub(origin);dir.y=0;
  const distance=dir.length(),speed=shot?22+15*power:clamp((lob?10:4)+distance*.40+power*7,4,33);
  const velocity=dir.normalize().multiplyScalar(speed);
  if(shot||lob){
    const time=clamp(distance/speed,.16,2.8);
    velocity.y=clamp((target.y-origin.y)/time+4.905*time,.2,lob?13:10);
  }
  engine._handleKickAction({intent:shot?'shot':lob?'cross':'pass',technique:shot?'Shoot':lob?'Early cross':through?'Through':power>.75?'Driven':'Ground',target,initVel:velocity,spin:aim.clone().set(0,0,0),powerRatio:power,curveRatio:0,speedKmh:Math.round(velocity.length()*3.6)});
}
function createMatchPad(app){
  const root=document.createElement('div');root.className='match-pad';
  root.innerHTML='<div class="move-pad" aria-label="Movement joystick"><span></span></div><div class="kick-pad">'+['Lob','Shoot','Through','Pass','Sprint'].map(n=>'<button type="button" data-action="'+n+'">'+n+'</button>').join('')+'</div>';
  document.body.append(root);
  const stick=root.querySelector('.move-pad'),knob=stick.firstElementChild;
  const held=new Map();
  let stickId=null;
  const state={amount:0,dx:0,dz:1,sprint:false,reset};
  function center(){stickId=null;state.amount=0;knob.style.transform='';}
  function reset(){center();state.sprint=false;held.clear();root.querySelectorAll('.held').forEach(b=>b.classList.remove('held'));}
  function point(event){
    if(event.pointerId!==stickId)return;
    const rect=stick.getBoundingClientRect(),radius=rect.width*.39;
    const x=(event.clientX-rect.left-rect.width/2)/radius,y=(event.clientY-rect.top-rect.height/2)/radius;
    const mag=Math.hypot(x,y),lim=Math.max(1,mag);
    knob.style.transform='translate('+x/lim*radius+'px,'+y/lim*radius+'px)';
    state.amount=clamp((mag-.12)/.88,0,1);
    if(!state.amount)return;
    const forward=app.engine.camera.getWorldDirection(app.engine.physics.pos.clone());forward.y=0;forward.normalize();
    state.dx=(-forward.z*x-forward.x*y)/mag;state.dz=(forward.x*x-forward.z*y)/mag;
  }
  stick.onpointerdown=e=>{if(stickId!==null)return;e.preventDefault();stickId=e.pointerId;stick.setPointerCapture(stickId);point(e);};
  stick.onpointermove=point;
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(e.pointerId===stickId)center();};
  for(const button of root.querySelectorAll('button')){
    const action=button.dataset.action;
    button.onpointerdown=e=>{
      if([...held.values()].some(h=>h.action===action))return;
      e.preventDefault();button.setPointerCapture(e.pointerId);held.set(e.pointerId,{action,start:performance.now()});
      button.classList.add('held');if(action==='Sprint')state.sprint=true;
    };
    function end(e,fire){
      const press=held.get(e.pointerId);if(!press)return;
      held.delete(e.pointerId);button.classList.remove('held');
      if(action==='Sprint')state.sprint=false;
      else if(fire)kickFromPad(app.engine,action,clamp(.22+(performance.now()-press.start)/810,.22,1));
    }
    button.onpointerup=e=>end(e,true);
    button.onlostpointercapture=button.onpointercancel=e=>end(e,false);
    button.onclick=e=>{if(e.detail===0&&action!=='Sprint')kickFromPad(app.engine,action,.4);};
  }
  window.addEventListener('blur',reset);document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
  return {root,state};
}
