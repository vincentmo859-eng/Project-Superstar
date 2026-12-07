const techniques = ['Auto','Ground','Driven','Through','Lofted through','Diagonal switch','Curved','Outside foot','Early cross','Cutback','Low cross','Backheel','First-time layoff','One-two','Shoot'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function installGestures(Gesture, Vec) {
  const original=Gesture.prototype._analyzeGesture;
  Gesture.prototype._analyzeGesture=function(){
    const action=original.call(this);
    if(!action) return null;
    const end=this.points.at(-1), start=this.points[0], origin=this.ballPos;
    const chosen=this.technique||'Auto';
    if((action.intent==='shot'&&chosen==='Auto')||chosen==='Shoot'){
      action.intent='shot';action.technique='Shoot';
      if(chosen==='Shoot' && end.goal){
        const target=end.goal.clone(); target.y=clamp(target.y,.13,6);
        const time=clamp(Math.hypot(target.x-origin.x,target.z-origin.z)/(19+18*action.powerRatio),.18,2.5);
        action.target=target;action.initVel=target.clone().sub(origin).divideScalar(time);
        action.initVel.y+=4.905*time;
      }
      action.speedKmh=Math.round(action.initVel.length()*3.6);return action;
    }
    const target=(end.ground||action.target).clone();
    target.x=clamp(target.x,-36,36);target.z=clamp(target.z,-54,54);target.y=0;
    const help={Assisted:.8,'Semi-assisted':.36,Manual:0}[this.assistance||'Semi-assisted'];
    const nearest=this.teammates.reduce((best,p)=>!best||p.pos.distanceToSquared(target)<best.pos.distanceToSquared(target)?p:best,null);
    if(nearest && help){
      const lead=nearest.pos.clone().addScaledVector(nearest.vel,.35);
      const d=target.distanceTo(lead);
      target.lerp(lead,help*clamp(1-d/5,0,1));
    }
    const dx=target.x-origin.x,dz=target.z-origin.z,dist=Math.hypot(dx,dz);
    const seconds=Math.max(.04,(end.t-start.t)/1000);
    const pace=Math.hypot(end.sx-start.sx,end.sy-start.sy)/this.canvas.clientHeight/seconds;
    const power=clamp(.12+action.powerRatio*.53+pace*.115,.15,1);
    const bend=action.curveRatio, wide=Math.abs(origin.x)>13 && Math.abs(target.x)<13;
    let kind=chosen;
    if(kind==='Auto'){
      if(this.incoming && dist<12) kind='First-time layoff';
      else if(wide && dz < -2) kind='Cutback';
      else if(wide) kind=pace>1.25?'Low cross':'Early cross';
      else if(dist>24 && dx*origin.x<0 && Math.abs(dx)>17) kind='Diagonal switch';
      else if(Math.abs(bend)>.26) kind=bend*(this.footSign||1)<0?'Outside foot':'Curved';
      else if(dz < -3 && dist<9) kind='Backheel';
      else if(!nearest||nearest.pos.distanceTo(target)>3.5) kind=seconds>.48&&dist>12?'Lofted through':'Through';
      else kind=pace>1.55?'Driven':'Ground';
    }
    // Launch speed, distance contribution, elevation angle and sidespin in rad/s.
    const profiles={
      Ground:[3.1,.32,0,0], Driven:[9,.44,.008,0], Through:[4.8,.35,.015,0],
      'Lofted through':[8,.35,.48,2], 'Diagonal switch':[12,.29,.56,5],
      Curved:[6,.36,.09,23], 'Outside foot':[7,.36,.14,-30],
      'Early cross':[8,.4,.42,18], Cutback:[4,.31,0,2], 'Low cross':[10,.42,.045,5],
      Backheel:[2.4,.26,.025,0], 'First-time layoff':[2.7,.25,.02,0], 'One-two':[4.4,.29,0,0]
    };
    const [base,gain,angle,spin]=profiles[kind];
    const speed=clamp((base+gain*dist+Math.sqrt(2*1.38*dist)*.45)*(.64+.65*power),2,38);
    const direction=new Vec(dx,0,dz).normalize();
    action.initVel=direction.multiplyScalar(speed*Math.cos(angle));action.initVel.y=speed*Math.sin(angle);
    action.spin=new Vec(0,spin*(bend===0?1:Math.sign(bend))*(.55+Math.abs(bend)),0);
    Object.assign(action,{target,intent:wide?'cross':'pass',technique:kind,powerRatio:power,speedKmh:Math.round(action.initVel.length()*3.6)});
    return action;
  };
}
