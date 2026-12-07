// Headless integration regression using the shipped player rigs, simulation loop and gesture analyzer.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
let code=fs.readFileSync('release-2.0/Superstar-3D-2.0.html','utf8').split('<script type="module">')[1].split('</script>')[0];
code=code.replace(';Gu.init(),document.addEventListener', ';globalThis.test={Vec:W,Ball:Lu,Engine:Bu,Rig:Iu,Gesture:zu,pitch:Z,Group:gr,Sound:Q};/*').concat('*/');
const ctx=new Proxy({},{get(t,k){return k==='createLinearGradient'?()=>({addColorStop(){}}):()=>{}},set(){return true}});
const doc={getElementById(){return {addEventListener(){}}},createElement(){return {relList:{supports:()=>true},getContext:()=>ctx}},addEventListener(){}};
global.document=doc;global.window=global;global.self=global;global.addEventListener=()=>{};global.requestAnimationFrame=()=>{};
vm.runInThisContext(code);
const {Vec,Ball,Engine,Rig,Gesture,pitch,Sound}=test;
Sound.enabled=false;const v=(x=0,y=0,z=0)=>new Vec(x,y,z);
const ball=(x,z)=>{let b=new Ball();b.reset(x,z);return b};
let b=ball(0,0);b.launch(v(12,0,0),v());let prev=b.vel.length();for(let i=0;i<500;i++){b.step(1/120);assert(b.vel.length()<=prev+.000001);prev=b.vel.length()}
const frame=ball(3.66,50);frame.pos.y=1;frame.launch(v(0,0,80),v());for(let i=0;i<8;i++)frame.step(1/120);assert(frame.hitPost && frame.vel.z<0);
function actor(x,z){
 const rig=new Rig({});rig.group.position.set(x,0,z);
 return {pos:rig.group.position,rig,home:v(x,0,z),homePos:v(x,0,z),vel:v(),foot:1,skill:.82,role:'mid'};
}
function sim(hz,tech='Ground',oneTouch=false,dribble=false){
 const e=Object.create(Engine.prototype);
 const p=actor(0,-1),runner=actor(0,9);
 Object.assign(e,{running:true,accumulator:0,simTime:0,lastTime:0,aiClock:0,stateTimer:0,mode:'training',state:'AIMING',physics:ball(0,0),attackers:[p,runner],defenders:[],activeCarrierIdx:0,stagesUsed:0,scenario:{type:'open-play'},gesture:{ballPos:v()},gk:actor(0,51),callbacks:{},renderer:{render(){}},stadium:{update(){}},replayFrames:[],_recordReplayFrame(){},_syncBallMesh(){},_updateCamera(){},_enterAimingState(){this.state='AIMING';this.gesture.incoming=false},_finishOutcome(flag,reason){throw Error(reason)}});
 const input={intent:'pass',technique:tech,target:v(0,0,10),initVel:v(0,0,9),spin:v(),powerRatio:.5};
 if(dribble){
   e.pad={dx:0,dz:1,amount:.85,sprint:false};
   for(let i=0;i<hz*2;i++)e._loop(e.lastTime+1000/hz);
   assert(e.state==='AIMING','lost ball while dribbling');
   assert(e.physics.pos.z>4,'joystick failed to carry ball');
   e.pad.amount=0;
   return e.physics.pos.z;
 }
 e._handleKickAction(input);
 let peak=0,receipt=false,maxJump=0;
 for(let i=0;i<hz*3;i++){let pos=e.physics.pos.clone();e._loop((i+1)*1000/hz);if(oneTouch && e.state==='IN_FLIGHT' && e.stagesUsed===1 && !e.queued){
    e._handleKickAction({...input,technique:'First-time layoff',target:v(12,0,8),initVel:v(7,0,1)});
  }
  peak=Math.max(peak,e.physics.vel.length());maxJump=Math.max(maxJump,pos.distanceTo(e.physics.pos));if(e.activeCarrierIdx===1)receipt=true;}
 assert(peak>5,'no foot contact '+JSON.stringify([e.state,e.windup,p.pos,e.physics.pos]));assert(maxJump<12/hz,'ball jumped');return {z:e.physics.pos.z,receipt,peak,kicks:e.stagesUsed};
}
let base=sim(60);console.log('Live pass',base);assert(base.receipt,'receiver did not control');
for(const rate of [30,120]){const s=sim(rate);assert(Math.abs(s.z-base.z)<1e-7);console.log('frame rate',rate,s.z);}
let gest=Object.create(Gesture.prototype);Object.assign(gest,{canvas:{clientHeight:800,getBoundingClientRect:()=>({height:800})},ballPos:v(0,.11,10),playerStats:{curve:80,power:80},mode:'open-play',teammates:[{pos:v(3,0,20),vel:v()}],assistance:'Manual',points:[{sx:100,sy:600,t:0,ground:v(0,0,10)},{sx:150,sy:500,t:180,ground:v(2,0,14)},{sx:190,sy:300,t:300,ground:v(5,0,20),goal:v(1,2,52.5)}]});
for(const type of ['Ground','Driven','Through','Lofted through','Diagonal switch','Curved','Outside foot','Early cross','Cutback','Low cross','Backheel','First-time layoff','One-two','Shoot']){
 gest.technique=type;let a=gest._analyzeGesture();assert(Number.isFinite(a.initVel.length()));console.log(type,a.speedKmh,a.initVel.y.toFixed(2));if(type!=='Shoot')assert(a.target.x===5);
}

assert(sim(60,'One-two',true).kicks===2,'queued first-time combination');
function launch(spin,wet=false){
 const b=ball(0,20);b.isRain=wet;b.launch(v(0,5,15),v(0,spin,0));
 for(let i=0;i<75;i++)b.step(1/120);return b;
}
assert(launch(22).pos.x>0 && launch(-22).pos.x<0,'opposite sidespin');
function bounce(wet){
 const b=ball(0,15);b.isRain=wet;b.pos.y=1;b.launch(v(4,-8,0),v());
 for(let i=0;i<24;i++)b.step(1/120);return b.vel.y;
}
assert(bounce(false)>bounce(true),'surface rebound');
let goal=ball(0,51),count=0;goal.launch(v(0,1,23),v());
for(let i=0;i<36;i++)goal.step(1/120,{onGoal(){count++}});
assert.equal(count,1);
console.log('Passed one-touch, sidespin, surface and goal-line checks.');

assert(Math.abs(sim(30,'Ground',false,true)-sim(120,'Ground',false,true))<1e-6);
console.log('Verified controlled joystick dribbling across render rates.');
