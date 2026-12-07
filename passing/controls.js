function installControls(app) {
  const render=app.render.bind(app);
  let assistance='Semi-assisted',technique='Auto';
  try{assistance=localStorage.getItem('superstar.passing.assist')||assistance;}catch{}
  let pad;
  app.render=function(){
    render();
    const gesture=this.engine.gesture;
    gesture.assistance=assistance;gesture.technique=technique;
    const host=this.uiRoot.querySelector('.hud-hint');
    if(!pad)pad=createMatchPad(this);
    this.engine.pad=pad.state;
    const visible=host && this.screen==='match' && gesture.mode!=='keeper-dive' && ['AIMING','WINDUP','IN_FLIGHT'].includes(this.engine.state);
    pad.root.hidden=!visible;
    if(!visible){pad.state.reset();return;}
    host.classList.add('pad-options');
    host.classList.add('interactive');
    host.style.cssText+=';display:flex;align-items:center;flex-wrap:wrap;gap:.5em;max-width:38vw;font-size:12px';
    host.replaceChildren();
    function picker(label,items,value,change){
      const wrap=document.createElement('label'),select=document.createElement('select');
      wrap.append(label+' '); select.setAttribute('aria-label',label);
      select.style.cssText='font:inherit;color:white;background:#16232c;border:1px solid #48606a;padding:5px;border-radius:5px';
      for(const name of items)select.add(new Option(name,name,false,name===value));
      select.onchange=()=>change(select.value);
      wrap.append(select);host.append(wrap);
    }
    picker('Technique',techniques,technique,v=>{technique=v;gesture.technique=v;});
    picker('Passing',['Assisted','Semi-assisted','Manual'],assistance,v=>{
      assistance=v;gesture.assistance=v;try{localStorage.setItem('superstar.passing.assist',v);}catch{}
    });
  };
  const tap=app.canvas;
  let start=null;
  tap.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY,e.pointerId];});
  tap.addEventListener('pointercancel',()=>{start=null;});
  tap.addEventListener('pointerup',e=>{
    const engine=app.engine;
    if(app.screen==='match' && start?.[2]===e.pointerId && Math.hypot(e.clientX-start[0],e.clientY-start[1])<12){
      const target=engine.gesture._extractPoint(e).ground;
      if(target && ['AIMING','IN_FLIGHT'].includes(engine.state))engine.touchTarget=target;
    }
    start=null;
  });
}
