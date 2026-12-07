function installGameplay(Engine,Vec,Sound,pitch) {
  const proto=Engine.prototype, load=proto.loadScenario, aim=proto._enterAimingState, originalUpdate=proto._update;
  const h=1/120;
  proto.loadScenario=function(scenario,opts){
    this.pad?.reset();this.windup=null;this.queued=null;this.returnRunner=null;this.touchTarget=null;
    this.aiClock=0;this.accumulator=0;this.receiver=null;this.replayClock=0;this.gesture.incoming=false;
    load.call(this,scenario,opts);
    this.physics.bodies=[];
    if(this.mode!=='showcase' && this.state==='AIMING')this.physics.active=true;
    this.attackers.forEach((p,i)=>{
      p.home=p.pos.clone();p.foot=p.isStar&&this.careerPlayer?.preferredFoot==='Left'?-1:(i%3===1?-1:1);
      p.skill=clamp((p.isStar?this.careerPlayer?.stats?.passing:0)||[78,84,73,81][i%4],40,99)/100;
    });
    if(this.gk)this.gk.vel=new Vec();
    this.gesture.engine=this;
  };
  proto._enterAimingState=function(){
    aim.call(this);
    this.gesture.enabled=this.mode!=='showcase';this.gesture.incoming=false;
  };
  proto._handleKickAction=function(action){
    if(this.state==='IN_FLIGHT'){
      this.queued=action;return;
    }
    if(this.state!=='AIMING')return;
    this.attackers[this.activeCarrierIdx].kickFoot=null;this.windup={action,elapsed:0,started:false};this.touchTarget=null;
    this.state='WINDUP';this.gesture.enabled=false;
  };
  function release(e,p,action,first){
    const b=e.physics,u=action.initVel.clone(),direction=u.clone();direction.y=0;direction.normalize();
    const forward=new Vec(Math.sin(p.rig.group.rotation.y),0,Math.cos(p.rig.group.rotation.y));
    const weak=p.kickFoot!==p.foot,pressure=1-clamp(spacing(p.pos,e.defenders)/3,0,1);
    const error=(1-p.skill)*.13+(weak?.04:0)+pressure*.065+(1-Math.abs(direction.dot(forward)))*.045;
    const miss=error*Math.sin(p.pos.x*1.9+p.pos.z*.7+u.length());
    u.applyAxisAngle(new Vec(0,1,0),miss).addScaledVector(p.vel,.32);
    if(first)u.addScaledVector(b.vel,.12*(1-p.skill));
    b.launch(u,action.spin);e.stagesUsed++;e.lastActionMeta={...action,speedKmh:Math.round(u.length()*3.6)};
    e.returnRunner=action.technique==='One-two'?p:null;
    e.touchTarget=null;e.windup=null;e.queued=null;e.state='IN_FLIGHT';e.stateTimer=0;
    e.aiClock=0;e.replayClock=0;e.replayFrames=[];p.cool=.28;e.gkSaved=false;e.gkHasDived=false;
    e.attackers.forEach(q=>q.rig.setRing(false));Sound.playKick(action.powerRatio);
    if(action.intent==='shot')e.defenders.filter(q=>q.role==='wall').forEach(q=>q.rig.triggerWallJump());
    e.gesture.enabled=true;e.gesture.incoming=true;
    e.callbacks.onMatchEvent?.({type:'BALL_STRUCK',intent:action.intent,speedKmh:e.lastActionMeta.speedKmh});
  }
  function kickPose(p,ball,alpha){
    // Two-link inverse kinematics aims the animated boot at the contact point.
    const leg=p.kickFoot===-1?p.rig.leftLeg:p.rig.rightLeg;
    const local=p.rig.group.worldToLocal(ball.clone()), z=local.z-.05;
    const down=clamp(p.rig.hips.position.y-.05-local.y,.08,.78);
    const reach=clamp(Math.hypot(z,down),.04,.789);
    const knee=Math.acos(clamp((reach*reach-.38*.38-.41*.41)/(2*.38*.41),-1,1));
    const hip=-Math.atan2(z,down)-Math.atan2(.41*Math.sin(knee),.38+.41*Math.cos(knee));
    leg.hip.rotation.x+=(hip-leg.hip.rotation.x)*alpha;
    leg.knee.rotation.x+=(knee-leg.knee.rotation.x)*alpha;
    leg.hip.rotation.z=clamp(Math.atan2(local.x-leg.hip.position.x,down),-.6,.6)*alpha;
    return leg.knee.children.at(-1).getWorldPosition(ball.clone());
  }
  function arrival(e,p,normal){
    const b=e.physics, relative=b.vel.clone().sub(p.vel), speed=relative.length();
    const facing=new Vec(Math.sin(p.rig.group.rotation.y),0,Math.cos(p.rig.group.rotation.y));
    const pressure=1-clamp(spacing(p.pos,e.defenders)/3,0,1);
    const quality=clamp(.32+p.skill*.7+facing.dot(relative.clone().normalize())*-.12-speed*.013-pressure*.19-Math.max(0,b.pos.y-.7)*.09,.12,.96);
    p.cool=.16;
    if(e.queued && p===e.receiver && p.preparedTouch){
      const act=e.queued, direction=act.target.clone().sub(b.pos); direction.y=0;direction.normalize();
      const horizontal=Math.hypot(act.initVel.x,act.initVel.z);
      act.initVel.x=direction.x*horizontal;act.initVel.z=direction.z*horizontal;
      p.preparedTouch=false;p.kickFoot=p.foot;
      if(b.pos.y<.75)kickPose(p,b.pos,1);
      e.activeCarrierIdx=e.attackers.indexOf(p);release(e,p,act,true);return true;
    }
    const away=e.touchTarget?e.touchTarget.clone().sub(p.pos):p.vel.clone();
    away.y=0;if(away.lengthSq()<.1)away.copy(facing);away.normalize();
    b.vel.copy(relative).addScaledVector(normal,-1.12*Math.min(0,relative.dot(normal))).multiplyScalar(1-quality);
    b.vel.addScaledVector(p.vel,.7).addScaledVector(away,.45+speed*.035);
    if(b.pos.y>.85){b.vel.y=-Math.max(.8,b.pos.y*1.3);p.rig.torso.rotation.x=-.25;}
    if(quality>.52 && b.vel.clone().sub(p.vel).length()<5.2){
      e.activeCarrierIdx=e.attackers.indexOf(p);e.aerialArrival=b.pos.y>.72;e.queued=null;e._enterAimingState();e.aiClock=0;
    }
    return true;
  }
  function body(e,p,team){
    const b=e.physics,foot=p.rig.group.rotation.y;
    const offset=team==='attack'?.23:0;
    const a=p.pos.clone();a.x+=Math.sin(foot)*offset;a.z+=Math.cos(foot)*offset;a.y=.19;
    const top=a.clone();top.y=team==='keeper'?1.9:p.rig.animState==='wallJump'?2.13:1.64;
    return {a,b:top,vel:p.vel,r:team==='keeper'&&p.rig.animState==='dive'?.76:.29,
      skip:()=>p.cool>0,
      touch:normal=>{
        if(team==='attack')return arrival(e,p,normal);
        const speed=b.vel.clone().sub(p.vel).length();p.cool=.18;
        if(team==='keeper')e.gkSaved=true;
        if(speed<4.2 && b.pos.y<1.2){
          e._finishOutcome(false,team==='keeper'?'Keeper gathers':'Defender wins possession');
          b.vel.copy(p.vel).multiplyScalar(.25);return true;
        }
        Sound.playKick(.35);return false;
      }};
  }
  function live(e,dt){
    const b=e.physics,p=e.attackers[e.activeCarrierIdx];
    if(!p)return;
    const flight=e.state==='IN_FLIGHT',setPiece=['penalty','free-kick'].includes(e.scenario.type)&&!e.stagesUsed;
    e.stateTimer+=dt;e.aiClock-=dt;
    if(e.aiClock<=0){readPlay(e,Vec);e.aiClock=.14;}
    e.gesture.teammates=e.attackers.filter(q=>q!==p).map(q=>({pos:q.pos,vel:q.vel}));
    e.gesture.ballPos.copy(flight&&e.receiver?e.meet:b.pos);
    e.gesture.footSign=(e.receiver||p).foot;
    const all=[...e.attackers,...e.defenders,e.gk].filter(Boolean);
    all.forEach(q=>{q.cool=Math.max(0,(q.cool||0)-dt);});
    const colliders=[];
    for(const q of e.attackers){
      if(flight)colliders.push(body(e,q,'attack'));
      const steer=e.pad?.amount>0 && !setPiece && !e.windup && (flight?q===e.receiver:q===p);
      if(steer){
        const pad=e.pad, speed=(pad.sprint?7.3:4.5)*pad.amount;
        movePlayer(q,q.pos.x+pad.dx*3,q.pos.z+pad.dz*3,speed,dt,Vec);
        if(!flight){
          e.touchTarget=null;
          const gap=Math.hypot(b.pos.x-q.pos.x,b.pos.z-q.pos.z);
          if(gap<.91 && b.pos.y<.5 && !q.cool){
            const lead=pad.sprint?.62:.38;
            const vx=q.vel.x+(q.pos.x+pad.dx*lead-b.pos.x)*4;
            const vz=q.vel.z+(q.pos.z+pad.dz*lead-b.pos.z)*4;
            const impulse=new Vec(vx-b.vel.x,0,vz-b.vel.z).clampLength(0,4.5);
            b.vel.add(impulse);b.active=true;q.cool=pad.sprint?.16:.11;
          }
        }
      } else if(q!==p||flight){
        if(q.goal&&(!setPiece||flight))movePlayer(q,q.goal.x,q.goal.z,q===e.receiver?7.1:4.1,dt,Vec);
      } else {
        const w=e.windup;
        const dir=w?w.action.target.clone().sub(b.pos):e.touchTarget?e.touchTarget.clone().sub(b.pos):new Vec(Math.sin(q.rig.group.rotation.y),0,Math.cos(q.rig.group.rotation.y));
        dir.y=0;if(!dir.lengthSq())dir.z=1;dir.normalize();
        if(w?.action.technique==='Backheel')dir.multiplyScalar(-1);
        if(w && q.kickFoot==null)q.kickFoot=dir.x*Math.cos(q.rig.group.rotation.y)-dir.z*Math.sin(q.rig.group.rotation.y)>.38?-1:q.foot;
        const foot=w?q.kickFoot:q.foot;
        const x=b.pos.x-dir.x*.28+dir.z*.125*foot, z=b.pos.z-dir.z*.28-dir.x*.125*foot;
        movePlayer(q,x,z,w?5.5:4.5,dt,Vec,Math.atan2(dir.x,dir.z));
        if(!w && e.touchTarget && q.pos.distanceTo(b.pos)<.72 && !q.cool && b.pos.y<.5){
          b.vel.addScaledVector(dir,2.2);b.active=true;q.cool=.3;
          if(b.pos.distanceTo(e.touchTarget)<1)e.touchTarget=null;
        }
      }
      if(flight && q===e.receiver && e.queued){
        const gap=b.pos.clone().sub(q.pos);gap.y=0;
        const approach=-b.vel.clone().sub(q.vel).dot(gap.clone().normalize());
        const eta=(gap.length()-.48)/Math.max(.01,approach);
        if(approach>0 && eta<.245 && eta>-.08){
          if(!q.preparedTouch)q.rig.triggerKick(b.pos.y>1.5?'header':b.pos.y>.75?'volley':'kick');
          q.preparedTouch=true;q.kickFoot=q.foot;
          q.rig.kickTimer=.27+clamp(eta,0,.21);
        }
      }else q.preparedTouch=false;
      q.rig.update(dt,q.vel.length());
      if(q.preparedTouch && b.pos.y<.75)kickPose(q,b.pos,clamp((.49-q.rig.kickTimer)*5,0,1));
      q.rig.leftLeg.hip.rotation.z*=.86;q.rig.rightLeg.hip.rotation.z*=.86;
    }
    for(const q of e.defenders){
      if(!setPiece||flight)colliders.push(body(e,q,'defence'));
      if(q.goal&&(!setPiece||flight))movePlayer(q,q.goal.x,q.goal.z,q.role==='press'?4.3:3.4,dt,Vec);
      q.rig.update(dt,q.vel.length());
    }
    if(e.gk){
      const k=e.gk,t=b.vel.z>1?clamp((k.pos.z-b.pos.z)/b.vel.z,0,1):0;
      const x=clamp(b.pos.x*(flight?.85:.18)+b.vel.x*t,-3.45,3.45);
      colliders.push(body(e,k,'keeper'));
      if(flight && t>0 && t<.42 && !e.gkHasDived && Math.abs(k.pos.x-x)>.75){
        k.rig.triggerDive(-Math.sign(x-k.pos.x),clamp((b.pos.y+b.vel.y*t)/2,.2,1));e.gkHasDived=true;
      }
      movePlayer(k,x,k.pos.z,flight?4.8:2,dt,Vec,Math.PI);k.rig.update(dt,0);
    }
    b.bodies=colliders;
    if(e.windup){
      const w=e.windup;
      if(!w.started && Math.hypot(p.pos.x-b.pos.x,p.pos.z-b.pos.z)<.56){
        w.started=true;p.rig.triggerKick(b.pos.y>1.45?'header':b.pos.y>.77?'volley':'kick');
      }
      if(!w.started && b.active && p.pos.distanceTo(b.pos)>2.6 && b.vel.length()>2.5){
        e.windup=null;e.state='IN_FLIGHT';e.stateTimer=.5;e.gesture.enabled=true;e.gesture.incoming=true;
      }
      if(w.started){
        w.elapsed+=dt;
        const boot=kickPose(p,b.pos,clamp((w.elapsed-.11)/.105,0,1));
        const gap=b.pos.y>.78?p.pos.distanceTo(b.pos)-b.pos.y:boot.distanceTo(b.pos);
        if(w.elapsed>=.205 && gap<.28)release(e,p,w.action,false);
        else if(w.elapsed>.44){w.started=false;w.elapsed=0;}
      }
    }
    const before=e.state;
    if(b.active)e._stepPhysicsAndCheckSave(dt,false);
    if(e.state==='IN_FLIGHT'&&e.replayClock++%2===0)e._recordReplayFrame();
    if(e.state==='AIMING' && b.active && p.pos.distanceTo(b.pos)>1.65 && before==='AIMING'){
      e.state='IN_FLIGHT';e.gesture.incoming=true;e.stateTimer=.5;e.aiClock=0;
    }
    if(['AIMING','IN_FLIGHT','WINDUP'].includes(e.state)&&(Math.abs(b.pos.x)>34.2||Math.abs(b.pos.z)>52.8))
      e._finishOutcome(false,e.gkSaved?'Keeper turns it away':'Ball out of play');
  }
  proto._loop=function(now){
    if(!this.running)return;
    const dt=clamp((now-this.lastTime)/1000,0,.12);this.lastTime=now;
    this.accumulator=(this.accumulator||0)+dt;
    const stadiumUpdate=this.stadium.update;
    this.stadium.update=()=>{};
    while(this.accumulator+1e-10>=h){
      this.accumulator-=h;this.simTime+=h;
      if(this.mode!=='showcase'&&['AIMING','WINDUP','IN_FLIGHT'].includes(this.state))live(this,h);
      else {
        if(this.state==='CELEBRATING' && this.physics.scored){
          this.physics.bodies=[];
          this.physics.step(h,{onNetHit:(pos,speed)=>{this.stadium.triggerNetRipple(pos,speed);Sound.playNetSwish();}});
        }
        if(this.state==='KEEPER_WAIT' && this.defenders[0]){
          const taker=this.defenders[0],ball=this.physics.pos;
          if(this.stateTimer<.8)movePlayer(taker,ball.x+.125,ball.z-.28,4.5,h,Vec,0);
          if(this.stateTimer<=.22 && taker.rig.kickTimer<=0)taker.rig.triggerKick('kick');
          if(this.stateTimer<=.12){taker.kickFoot=1;kickPose(taker,ball,clamp(1-this.stateTimer/.12,0,1));}
        }
        originalUpdate.call(this,h);
      }
    }
    this.stadium.update=stadiumUpdate;
    this.stadium.update(dt,this.simTime);
    if(this.mode!=='showcase'&&['AIMING','WINDUP','IN_FLIGHT'].includes(this.state)){
      this._syncBallMesh(dt);this._updateCamera(dt);
    }
    this.renderer.render(this.scene,this.camera);requestAnimationFrame(this._loop);
  };
}
