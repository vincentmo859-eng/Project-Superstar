// Metres, seconds and radians. Each static or moving collider is a capsule.
function sweepCapsule(origin, velocity, duration, a, b, radius) {
  const axis = b.clone().sub(a);
  const length = axis.length();
  if (length) axis.divideScalar(length);
  const offset = origin.clone().sub(a);
  const along = offset.dot(axis), rate = velocity.dot(axis);
  const radial = offset.clone().addScaledVector(axis, -along);
  const sideways = velocity.clone().addScaledVector(axis, -rate);
  let first = null;
  function root(p, v, valid) {
    const aa = v.lengthSq(), bb = p.dot(v), cc = p.lengthSq() - radius * radius;
    if (aa < 1e-12 || bb >= 0) return;
    const disc = bb * bb - aa * cc;
    if (disc < 0) return;
    const t = Math.max(0, (-bb - Math.sqrt(disc)) / aa);
    if (t <= duration && (!first || t < first.t) && valid(t)) {
      const normal = p.clone().addScaledVector(v, t).normalize();
      first = {t, normal};
    }
  }
  if (length) root(radial, sideways, t => along + rate*t >= 0 && along + rate*t <= length);
  root(offset, velocity, t => along + rate*t <= 0);
  if (length) root(origin.clone().sub(b), velocity, t => along + rate*t >= length);
  return first;
}

function installPhysics(Ball, Vec, pitch) {
  const radius = pitch.BALL_RADIUS, line = pitch.HALF_L, width = pitch.GOAL_HALF_W;
  const v = (x,y,z) => new Vec(x,y,z);
  const frame = [
    [v(-width,0,line),v(-width,pitch.GOAL_H,line)],
    [v(width,0,line),v(width,pitch.GOAL_H,line)],
    [v(-width,pitch.GOAL_H,line),v(width,pitch.GOAL_H,line)]
  ].map(([a,b]) => ({a,b,r:.06,frame:true}));
  Ball.prototype.step = function(dt, events = {}) {
    if (!this.active) return;
    // The trajectory preview also uses the live integrator.
    if (dt > 1/120 + 1e-8) {
      const count = Math.ceil(dt*120 - 1e-9);
      for(let i=0;i<count;i++) this.step(dt/count,events);
      return;
    }
    const p=this.pos, u=this.vel, speed=u.length();
    const grounded=p.y<=radius+.001 && u.y<=0;
    const spinForce=this.spin.clone().cross(u).multiplyScalar(grounded?.004:.012);
    u.addScaledVector(spinForce,dt).multiplyScalar(1/(1+.005*speed*dt));
    if (grounded) {
      u.y=0;
      const roll=Math.max(0,1-(this.isRain?.95:1.38)*dt/(Math.hypot(u.x,u.z)||1));
      u.x*=roll; u.z*=roll;
    } else {u.y-=9.81*dt; u.x+=(this.wind||0)*.12*dt;}
    this.spin.multiplyScalar(Math.exp(-(grounded?.9:.22)*dt));
    let remaining=dt;
    for(let iteration=0; iteration<5 && remaining>1e-7; iteration++) {
      let hit=null;
      const candidates=this.scored?[]:frame.concat(this.bodies||[]);
      for(const body of candidates) {
        if(body.skip?.()) continue;
        const relative=body.vel?u.clone().sub(body.vel):u;
        const shift=body.vel?.clone().multiplyScalar(dt-remaining);
        const h=sweepCapsule(p,relative,remaining,shift?body.a.clone().add(shift):body.a,shift?body.b.clone().add(shift):body.b,radius+body.r);
        if(h && (!hit||h.t<hit.t)) hit={...h,body};
      }
      if(u.y<0) {
        const t=Math.max(0,(radius-p.y)/u.y);
        if(t<=remaining && (!hit||t<hit.t)) hit={t,ground:true};
      }
      const step=hit?hit.t:remaining, oldZ=p.z;
      p.addScaledVector(u,step); remaining-=step;
      if(!this.scored && oldZ<line+radius && p.z>=line+radius){
        const back=(p.z-line-radius)/u.z;
        if(Math.abs(p.x-u.x*back)<width-radius && p.y-u.y*back<pitch.GOAL_H-radius){
          this.scored=true; events.onGoal?.(p.clone(),u.length());
        }
      }
      if(!hit) break;
      if(hit.ground){
        const impact=-u.y;
        p.y=radius; u.y=impact<.7?0:impact*(this.isRain?.37:.53);
        const tangent=Math.hypot(u.x,u.z)||1;
        const friction=Math.min(.3,(this.isRain?.16:.26)*impact/tangent);
        u.x*=1-friction;u.z*=1-friction;
      } else {
        const {body,normal}=hit;
        p.addScaledVector(normal,.0002);
        if(!body.touch?.(normal)){
          const inward=u.clone().sub(body.vel||v(0,0,0)).dot(normal);
          if(inward<0) u.addScaledVector(normal,-(body.frame?1.77:1.43)*inward);
          if(body.frame){this.hitPost=true;events.onPostHit?.(p.clone(),Math.abs(inward));}
        }
      }
    }
    if(this.scored && p.z>=line+pitch.GOAL_DEPTH-radius){
      p.z=line+pitch.GOAL_DEPTH-radius; u.z=-Math.abs(u.z)*.16;
      if(!this.netTriggered){this.netTriggered=true;events.onNetHit?.(p.clone(),u.length());}
    }
  };
}
