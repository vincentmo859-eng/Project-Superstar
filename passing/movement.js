function movePlayer(p,x,z,speed,dt,Vec,face) {
  const dx=x-p.pos.x,dz=z-p.pos.z,dist=Math.hypot(dx,dz);
  const desired=new Vec(dx,0,dz).multiplyScalar(dist?Math.min(speed,dist*5)/dist:0);
  const accel=desired.sub(p.vel).clampLength(0,16*dt);
  p.vel.add(accel);p.pos.addScaledVector(p.vel,dt);
  p.pos.x=clamp(p.pos.x,-33.7,33.7);p.pos.z=clamp(p.pos.z,-52.2,52.2);
  const angle=face??(p.vel.lengthSq()>.15?Math.atan2(p.vel.x,p.vel.z):p.rig.group.rotation.y);
  const delta=angle-p.rig.group.rotation.y;
  p.rig.group.rotation.y+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-6*dt,6*dt);
}
function spacing(point,players,except){
  return players.reduce((min,p)=>p===except?min:Math.min(min,Math.hypot(p.pos.x-point.x,p.pos.z-point.z)),30);
}
function laneClear(from,to,defenders){
  const dx=to.x-from.x,dz=to.z-from.z,length=dx*dx+dz*dz||1;
  return defenders.reduce((gap,d)=>{
    const t=clamp(((d.pos.x-from.x)*dx+(d.pos.z-from.z)*dz)/length,0,1);
    return Math.min(gap,Math.hypot(d.pos.x-from.x-dx*t,d.pos.z-from.z-dz*t));
  },12);
}
function readPlay(e,Vec){
  const ball=e.physics, origin=ball.pos, flight=e.state==='IN_FLIGHT';
  // Earliest reachable sample selects a runner, including on underhit passes.
  let receiver=null,best=Infinity;
  const canChase=e.attackers.filter((p,i)=>flight && (i!==e.activeCarrierIdx||e.stateTimer>.42));
  for(const p of canChase){
    for(let t=.08;t<2.45;t+=.12){
      const drag=1/(1+.012*ball.vel.length()*t);
      const x=clamp(origin.x+ball.vel.x*t*drag,-33,33),z=clamp(origin.z+ball.vel.z*t*drag,-52,52);
      if(origin.y+ball.vel.y*t-4.905*t*t>1.9)continue;
      const lateness=Math.max(0,Math.hypot(x-p.pos.x,z-p.pos.z)/6.7-t);
      const score=t+lateness*2.2;
      if(score<best){best=score;receiver=p;e.meet=new Vec(x,0,z);}
      if(lateness===0)break;
    }
  }
  e.receiver=receiver;
  const line=Math.max(origin.z,...e.defenders.filter(d=>d.role!=='wall').map(d=>d.pos.z));
  for(const [i,p] of e.attackers.entries()){
    if(p===receiver){p.goal=e.meet;continue;}
    if(!flight && i===e.activeCarrierIdx)continue;
    const side=Math.sign(p.home.x||i%2-.5);
    const wide=Math.abs(origin.x)>13, same=origin.x*side>0;
    const wing=p.role==='winger'||p.role==='fb';
    const opts=[
      [side*26,origin.z+(same?7:4),wing?3:0], // overlap or far-side switch
      [side*12,Math.min(line+3,origin.z+11),wide&&same?3:1], // underlap
      [origin.x-side*6,origin.z-4,p.role==='mid'?3:1],
      [side*5,clamp(line+2,origin.z+3,50),p===e.returnRunner?6:p.role==='striker'?2:0],
      [side*4,origin.z+4,p.role==='striker'&&spacing(origin,e.defenders)<5?4:0],
      [p.home.x,p.home.z,1]
    ];
    let high=-Infinity;
    for(const [x,z,bias] of opts){
      const q=new Vec(clamp(x,-31,31),0,clamp(z,-49,49));
      const score=bias+Math.min(6,spacing(q,e.defenders))*.55+Math.min(8,spacing(q,e.attackers,p))*.48+laneClear(origin,q,e.defenders)*.38-p.pos.distanceTo(q)*.17;
      if(score>high){high=score;p.goal=q;}
    }
  }
  const press=[...e.defenders].sort((a,b)=>a.pos.distanceToSquared(origin)-b.pos.distanceToSquared(origin))[0];
  for(const d of e.defenders){
    if(d.role==='wall'){d.goal=d.homePos;continue;}
    if(d===press){d.goal=origin.clone().addScaledVector(ball.vel,flight?.18:.1);continue;}
    const mark=e.attackers.reduce((a,p)=>!a||p.pos.distanceToSquared(d.homePos)<a.pos.distanceToSquared(d.homePos)?p:a,null);
    d.goal=mark?mark.pos.clone().lerp(origin,.22).lerp(d.homePos,.32):d.homePos;
    d.goal.z+=1;
  }
}
