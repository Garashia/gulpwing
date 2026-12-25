import {island,airway,clamp,courses} from './levels.js'
import {installMachines,stepMachines,resetMachines,grip} from './gimmicks.js'
import {hitsWall} from './altitude.js'
import {smooth} from './terrain.js'
import {RADIUS,travel,settle} from './body.js'
import {boardRide,stepRide} from './rides.js'
import {stepFortress,squadLoss,returnMissile} from './fortress.js'
import {Quaternion,Vector3} from 'three'
export {RADIUS}
export const START_YAW=.524
const up=new Vector3(0,1,0)
const {abs,hypot,sin,cos,max,min,PI}=Math
const distance=(a,b)=>hypot(a.x-b.x,a.s-b.s,a.y-b.y)
const ease=(a,b,k,d)=>b+(a-b)*Math.exp(-k*d)
const mix=(a,b,t)=>a+(b-a)*t
export const TAKEOFF=1.77, APPROACH=1.16, LANDING=.75
// Unused seconds travel on to the next island, up to a full clock.
export const CLOCK=99, EXTRA=30
function makeLevel(world,flying){
  if(flying)return airway(world)
  const level=island(world)
  installMachines(level,courses[world].machines)
  return level
}
export class Run{
  constructor(emit,start){
    this.emit=emit
    this.time=this.score=this.eaten=this.collected=this.resets=this.charge=this.runTime=this.clock=this.medals=0
    this.fuel=100
    this.hp=4
    this.orientation=new Quaternion()
    this.angularVelocity=new Vector3()
    this.normal=new Vector3()
    this.distance=new Vector3()
    this.spinStep=new Quaternion()
    this.practice=!!start&&!start.saved
    // A saved campaign continues with everything it had at the last crossing.
    if(start?.saved)Object.assign(this,start.saved)
    this.load(start?.world??0,start?.flying??false)
    if(start?.saved)this.hp=start.saved.hp
  }
  snapshot(){
    const {world,flying,score,eaten,collected,resets,charge,runTime,hp,medals}=this
    // Loading the island adds its own allowance again.
    const clock=flying?this.clock:max(0,this.clock-courses[world].time)
    return {world,flying,saved:{score,eaten,collected,resets,charge,runTime,hp,medals,clock}}
  }
  // The destination has an origin in the current map. Render it ahead of the
  // player, then rebase the camera and player together at the crossing.
  prepareNext(){
    if(this.next)return this.next
    const world=this.world+Number(this.flying),flying=!this.flying
    if(world>=courses.length)return null
    const g=this.level.goal
    const origin=flying?{x:g.x,y:g.h,s:g.s+8}:{x:0,y:0,s:g.s+12}
    return this.next={world,flying,origin,level:makeLevel(world,flying)}
  }
  load(world,flying,entry){
    this.world=world
    this.flying=flying
    this.level=entry?.level??makeLevel(world,flying)
    this.next=null
    this.shift=entry?.origin
    this.level.enemies.forEach(e=>{e.ox=e.x;e.os=e.s;e.oy=e.y})
    this.ride=null;this.lost=this.furthest=0
    this.stats={items:0,total:(this.level.gems??this.level.rings).filter(g=>!g.bonus&&!g.time).length,
      hurt:0,targets:0,foes:0,boss:false,since:this.runTime,allowance:courses[world].time}
    if(flying)this.fuel=100
    else this.clock=min(CLOCK,this.clock+courses[world].time)
    this.orientation.identity()
    this.angularVelocity.set(0,0,0)
    this.p={x:0,s:0,y:flying?3:RADIUS,vx:0,vs:0,vy:0,on:!flying,ground:0}
    this.check={x:0,s:0,h:0}
    this.local=this.shotTimer=this.cool=this.hopBuffer=this.coyote=this.inv=this.speedPad=this.toss=this.shake=this.squash=this.progress=0
    this.air=+flying
    this.clearBite();this.target=null;this.bullets=[]
    this.phase=entry&&!flying?'land':'play'
    if(this.phase==='land'){this.p.y=4;this.air=1;this.p.on=false}
    if(entry&&flying)this.p.vs=this.flightSpeed
    this.hp=min(4,this.hp+1)
    this.signal('load')
    this.signal('banner',flying?'FLY!　↑ 上昇　↓ 下降':'ROLL!　'+courses[world].name)
  }
  get flightSpeed(){return 8.4+min(this.world,2)*1.24}
  signal(type,value,point=this.p){this.emit(type,value,point,this)}
  fx(name){this.signal('audio',name)}
  sparks(color,pos=this.p){this.signal('spark',color,pos)}
  add(value,pos=this.p){this.score+=value;this.signal('points','+'+value,pos)}
  fill(n){
    if(this.charge<100){
      this.charge=min(100,this.charge+n)
      if(this.charge===100){
        this.fx('ready');this.signal('toast','GULP READY!')
      }
    }
  }
  refuel(n){if(this.flying)this.fuel=min(100,this.fuel+n)}
  clearBite(){
    const e=this.bite
    if(e){
      e.caught=false;e.swirl=0
      e.startRotation=e.aim=null
    }
    this.bite=null;this.biteTime=this.gulp=0
  }
  hit(fall=false){
    if(!fall && (this.inv>0||this.bite))return
    this.fx(fall?'fall':'hurt');this.shake=.32
    this.signal('hurt');this.stats.hurt++
    this.hp--;this.inv=1.8;this.sparks(0xff4937)
    if(this.hp===0||fall){
      const out=this.hp===0
      // Charge was spent on capture. Release the foe before the first reset frame.
      this.clearBite();this.target=null;this.ride=null
      if(!this.flying)resetMachines(this.level)
      this.phase='reset';this.local=0;this.resets++
      if(out){this.hp=4;this.score=max(0,this.score-800)}
      this.signal('toast',out?'再出発！  −800 PTS':'チェックポイントへ')
    }else if(!this.flying){
      this.p.vx*=-.4;this.p.vs*=-.4;this.p.vy=3.7;this.p.on=false
    }
  }
  step(dt,input){
    const p=this.p,L=this.level
    this.time+=dt;this.local+=dt
    L.tick?.(this.time)
    this.next?.level.tick?.(this.time)
    for(const k of ['shake','inv','shotTimer','hopBuffer','coyote','speedPad','squash','toss','cool'])this[k]=max(0,this[k]-dt)
    if(this.phase==='reset'){
      p.y-=dt*5
      if(this.local>.61){
        const c=this.check
        if(this.flying){
          for(const wall of L.walls)if(wall.s>c.s)wall.hit=false
          this.fuel=max(this.fuel,60);L.shots=[]
          for(const e of L.enemies)if(e.kind===5)e.gone=true
        }
        Object.assign(p,{x:c.x,s:c.s,y:this.flying?3:c.h+1.65,vx:0,vs:0,vy:0,on:false,lift:null,ground:c.h})
        this.orientation.identity()
        this.angularVelocity.set(0,0,0)
        this.phase='play';this.inv=2.25;this.toss=this.speedPad=this.coyote=0
        this.signal('spawn')
      }
      return
    }
    if(this.phase==='launch'){
      const t=this.local,g=L.goal,a=this.departure
      const u=clamp((t-.48)/(TAKEOFF-.48))
      const dock=smooth(t/.48)
      p.x=mix(a.x,g.x,dock)
      // Cubic trajectory ends at the actual forward speed of this airway.
      const k=this.flightSpeed*(TAKEOFF-.48)/8
      p.s=mix(a.s,g.s,dock)+8*u*u*((3-k)+(k-2)*u)
      this.air=smooth((t-.35)/.76)
      p.y=mix(a.y,g.h+RADIUS,dock)-.18*sin(clamp(t/.32)*PI)+(3-RADIUS)*smooth((t-.31)/.76)+.36*sin(clamp((t-.3)/1.23)*PI)
      if(!this.ignited&&t>.52){this.ignited=true;this.fx('launch');this.sparks(0x66faff)}
      if(t>=TAKEOFF)this.load(this.world,true,this.prepareNext())
      return
    }
    if(this.phase==='arrive'){
      const u=clamp(this.local/APPROACH),a=this.departure
      p.x=mix(a.x,0,smooth(u));p.y=mix(a.y,4,smooth(u))
      p.s=mix(a.s,L.goal.s+12,smooth(u))+this.flightSpeed*APPROACH*u*(1-u)**2
      if(this.local>=APPROACH){
        if(this.world===courses.length-1){
          const bonus=this.practice?0:Math.ceil(this.clock)*100+this.hp*250
          this.score+=bonus;this.bonus=bonus
          this.phase='win';this.fx('win');this.signal('win')
        }else this.load(this.world+1,false,this.prepareNext())
      }
      return
    }
    if(this.phase==='land'){
      this.air=1-smooth(this.local/LANDING)
      p.y=4-(4-RADIUS)*clamp(this.local/LANDING)**2
      if(this.local>=LANDING){this.phase='play';p.on=true;this.fx('land');this.squash=.32;this.sparks(0xffffff)}
      return
    }
    if(this.phase!=='play')return
    this.runTime+=dt
    if(!this.flying){
      const before=Math.ceil(this.clock)
      this.clock=max(0,this.clock-dt)
      if(this.clock<10&&Math.ceil(this.clock)<before)this.fx('tock')
      if(!this.clock){
        // Out of time is a fall: one heart, and enough seconds to try again.
        this.clock=EXTRA
        this.hit(true)
        this.signal('toast','TIME UP!　+'+EXTRA+'秒で再挑戦')
        return
      }
    }
    if(input.hop)this.hopBuffer=.14
    this.flying?this.fly(dt,input):this.roll(dt,input)
    if(this.phase!=='play')return
    this.critters(dt,input)
    if(this.phase!=='play')return
    // Spend the last fraction of a second finishing a catch before changing maps.
    if(this.bite)return
    const g=L.goal
    if(!this.flying&&abs(p.x-g.x)<2.36&&p.s>g.s-1.08&&p.y>g.h-.4){
      this.departure={...p}
      this.phase='launch';this.ignited=false;this.local=0;p.vx=p.vs=p.vy=0
      this.add(1000);this.fx('goal');this.sparks(0xffdf31);this.signal('banner','TAKE OFF!')
      this.progress=1
      this.finish()
    }else if(this.flying&&p.s>=g.s){
      this.departure={...p}
      this.phase='arrive';this.local=0;this.add(1500);this.fx('goal');this.sparks(0x5cffff)
      this.finish()
    }
  }
  // Three medals per stage: thorough, unhurt and quick (or destructive in the air).
  finish(){
    const s=this.stats,L=this.level,seconds=this.runTime-s.since
    const share=s.total?s.items/s.total:1
    const medals=[share>=.8,!s.hurt,this.flying?(L.boss?s.boss:s.targets>=.6*L.targets.length):seconds<=s.allowance*.6]
    const time=this.flying?0:Math.ceil(this.clock)*20
    this.score+=time
    this.medals+=medals.filter(Boolean).length
    this.signal('clear',{world:this.world,flying:this.flying,seconds,items:s.items,total:s.total,
      hurt:s.hurt,targets:s.targets,installations:L.targets?.length||0,boss:L.boss?s.boss:null,time,clock:this.clock,medals})
  }
  spin(dx,dy,ds,grounded,dt){
    // With +s along -Z, y = slope*s gives the floor normal (0,1,slope).
    // Use actual travel after rail collisions, in the fixed physics step.
    const omega=this.angularVelocity
    if(grounded){
      const {x,s,y}=this.p,g=this.level.probe(x,s,y)
      const slope=!g.kx&&abs(ds)>1e-8?dy/ds:g.slope
      const normal=this.normal.set(-g.kx,1,slope).normalize()
      omega.crossVectors(normal,this.distance.set(dx,dy,-ds)).multiplyScalar(1/(RADIUS*dt))
    }
    // With no contact torque in a jump, retain the launch angular velocity.
    const speed=omega.length()
    if(speed>1e-9){
      const axis=this.normal.copy(omega).multiplyScalar(1/speed)
      this.orientation.premultiply(this.spinStep.setFromAxisAngle(axis,speed*dt)).normalize()
    }
  }
  roll(dt,input){
    const p=this.p,L=this.level
    if(this.ride){stepRide(this,dt);this.pickUp();return}
    if(p.lift){p.x+=p.lift.dx;p.s+=p.lift.ds}
    if(p.on)this.coyote=.115
    if(this.hopBuffer&&this.coyote&&!this.toss){
      this.hopBuffer=this.coyote=0;p.on=false;p.vy=7.9;this.squash=.16;this.fx('jump');this.sparks(0xf6fcff)
    }
    let {x,y,brake}=input
    const ground=L.probe(p.x,p.s,p.y),{kx,slope}=ground,mud=p.on&&ground.cell?.mud
    const speed=(brake?2.25:this.speedPad?10.4:6.9)*(mud?.48:1)
    const response=this.toss?.36:!p.on?2.9:brake?18:hypot(x,y)>.09?5:5.9
    const friction=grip(L,p)
    p.vx=ease(p.vx,x*speed,response*friction,dt);p.vs=ease(p.vs,y*speed,response*friction,dt)
    if(p.on){
      // On the upside-down island the hills push the marble towards the top.
      const pull=(courses[this.world].reverse?-13:19)*dt
      p.vx-=kx*pull;p.vs-=slope*pull
    }
    stepMachines(this,dt)
    if(this.phase!=='play')return
    const oldX=p.x,oldY=p.y,oldS=p.s,wasOn=p.on
    const shock=travel(L,p,dt)
    if(shock>3.3){this.fx('bump');this.squash=.17;this.sparks(0xffffff)}
    const landing=settle(L,p,dt)
    if(landing>4.2){this.squash=.32;this.fx('land');this.sparks(0xffffed)}
    this.spin(p.x-oldX,p.y-oldY,p.s-oldS,wasOn&&p.on,dt)
    // Nothing below, or far below everything: do not make anyone watch it.
    if(p.y<L.low-4.5||p.y<p.ground-5.1&&L.floor(p.x,p.s,p.y)<-50){this.hit(true);return}
    if(p.on){
      for(const q of L.pads){
        const cross=(p.x-q.x)*q.ds-(p.s-q.s)*q.dx
        const d=(p.x-q.x)*q.dx+(p.s-q.s)*q.ds
        if(abs(cross)>q.r+.5||abs(d)>.54||abs(p.y-RADIUS-q.y)>.8||(q.spring?this.cool:this.speedPad>.45)||p.vs*q.ds+p.vx*q.dx<.25)continue
        this.fx('boost');this.sparks(q.spring?0xf54877:0x4dffff)
        if(q.spring){
          this.cool=.6;this.toss=.72;p.vy=q.vy;p.vx=8.4*q.dx;p.vs=8.4*q.ds;p.on=false;this.coyote=0
        }else{this.speedPad=.65;p.vx=11*q.dx;p.vs=11*q.ds}
      }
      for(const c of L.checks){
        if(!c.active&&abs(p.y-c.h)<2&&max(abs(c.x-p.x),abs(c.s-p.s))<c.r+.3){
          this.check=c;c.active=true;this.fx('check');this.signal('toast','CHECKPOINT');this.sparks(0x57ffff);this.add(250)
        }
      }
      boardRide(this)
    }
    this.pickUp()
    let shortest=Infinity,progress=this.progress
    for(const a of L.segments){
      const d=clamp((p.x-a.x)*a.dx+(p.s-a.s)*a.ds,0,a.len)
      const dist=hypot(p.x-a.x-a.dx*d,p.s-a.s-a.ds*d,(p.y-RADIUS-a.h-a.rise*d)*.6)
      if(dist<shortest){shortest=dist;progress=(a.offset+d*a.scale)/L.total}
    }
    // Several idle or backward seconds bring up the arrow to the next corner.
    this.lost=progress>this.furthest+.004?0:this.lost+dt
    this.furthest=this.lost?max(this.furthest,progress):progress
    this.progress=progress
  }
  pickUp(){
    const p=this.p
    for(const g of this.level.gems)if(!g.gone&&distance(p,g)<.97){
      g.gone=true
      if(g.time){
        this.clock=min(CLOCK,this.clock+g.time);this.fx('clock');this.sparks(0x7dffd9,g)
        this.signal('points','+'+g.time+'秒',g)
        continue
      }
      this.collected++;this.stats.items++;this.sparks(0xffec4a,g);this.add(100,g);this.fill(20);this.fx('gem')
    }
  }
  fly(dt,input){
    const p=this.p,L=this.level
    p.vx=ease(p.vx,input.x*8.5,9,dt)
    p.vy=ease(p.vy,input.y*6.9,10,dt)
    p.x=clamp(p.x+p.vx*dt,-5.45,5.45);p.y=clamp(p.y+p.vy*dt,.8,5.9)
    p.vs=this.flightSpeed;p.s+=dt*p.vs
    this.progress=clamp(p.s/L.length)
    // A route costs up to 1.6 tanks: rings and ground tanks cover the rest.
    // The robot is a duel of its own, so the gauge rests from there on.
    if(!(p.s>L.boss?.from))this.fuel-=min(160,124+4*this.world)*dt*this.flightSpeed/(L.boss?.from??L.length)
    if(this.fuel<=0){
      this.fuel=40;this.inv=0
      this.hit()
      this.signal('toast','燃料切れ！　緑のタンクを撃とう')
      if(this.phase!=='play')return
    }
    if(input.fire&&!this.shotTimer&&!this.bite){
      this.bullets.push({x:p.x,y:p.y,s:p.s+1})
      this.shotTimer=.14;this.fx('shoot')
    }
    for(const b of this.bullets){
      const from=b.s
      b.s+=dt*32
      // Shots splash against the walls: a quick way to find the opening.
      for(const w of L.walls)if(w.s>from&&w.s<=b.s&&hitsWall(b,w,this.time)){
        b.dead=true;this.sparks(0xffe3a1,{x:b.x,y:b.y,s:w.s-.6})
      }
    }
    this.bullets=this.bullets.filter(b=>!b.dead&&b.s-p.s<28)
    for(const g of L.rings)if(!g.gone&&abs(p.s-g.s)<.65&&hypot(p.x-g.x,p.y-g.y)<1.52){
      g.gone=true;this.collected++;if(!g.bonus)this.stats.items++
      this.fx('ring');this.add(200);this.fill(25);this.refuel(4);this.sparks(0xffcf1c)
    }
    for(const w of L.walls){
      if(abs(w.s-p.s)>.61||w.hit)continue
      if(hitsWall(p,w,this.time)){
        w.hit=true;this.hit()
      }else if(w.s<=p.s&&!w.passed){
        w.passed=true
        if(this.phase==='play')this.check={x:0,s:w.s+1,h:2.5}
      }
    }
    if(this.phase==='play')stepFortress(this,dt)
  }
  critters(dt,input){
    const p=this.p
    let nearest=this.flying?8.5:5.8
    this.target=null
    for(const e of this.level.enemies){
      if(e.gone||e.caught)continue
      if(e.move)e.move(this,e,dt)
      else{
        const offset=sin(this.time*(1.59+min(this.world,2)*.22)+e.phase)*e.amp
        e.x=e.ox+(e.along?0:offset);e.s=e.os+(e.along?offset:0)
        e.y=e.oy+sin(this.time*4+e.phase)*.09
      }
      if(e.gone||e.friendly)continue
      const d=distance(e,p)
      if(d<nearest&&(!this.flying||e.s>=p.s-1.2)){
        nearest=d;this.target=e
      }
    }
    if(input.bite&&this.charge===100&&!this.bite&&!this.ride){
      if(!this.target)this.signal('toast','近くに敵がいない！')
      else{
        this.bite=this.target;this.bite.caught=true;this.target=null
        if(!this.flying){
          const yaw=Math.atan2(this.bite.x-p.x,p.s-this.bite.s)
          this.bite.startRotation=this.orientation.clone()
          this.bite.aim=new Quaternion().setFromAxisAngle(up,yaw-START_YAW)
        }
        this.charge=0;this.fx('chomp')
      }
    }else if(input.bite&&!this.bite)this.signal('toast','金色のアイテムを集めよう')
    if(this.bite){
      this.biteTime+=dt
      const t=this.biteTime/.55,e=this.bite
      // Briefly turn into the catch, then roll on from that pose as the jaw closes.
      if(!this.flying&&t<.72)this.orientation.copy(e.startRotation).slerp(e.aim,smooth(t/.24))
      this.gulp=smooth(t/.24)*(1-smooth((t-.72)/.27))
      e.swirl=smooth((t-.14)/.68)
      if(t>=1){
        e.gone=true;this.clearBite()
        this.inv=max(.85,this.inv);this.fx('gulp');this.shake=.12;this.hp=min(4,this.hp+1)
        this.eaten++;this.add(750);this.sparks(0xffdf43);this.squash=.36
        squadLoss(this,e)
        this.signal('toast','まるのみ！　+750')
        if(e.kind===5&&this.level.boss?.on)returnMissile(this,p)
      }
    }
    for(const e of this.level.enemies){
      if(e.gone||e.caught||e.friendly)continue
      for(const b of this.bullets){
        if(!b.dead&&distance(b,e)<.89){
          b.dead=true;e.gone=true;this.sparks(0xff8634,e);this.add(300,e);this.fill(10);this.fx('boom')
          this.stats.foes++;squadLoss(this,e)
          if(e.kind===5)this.refuel(5)
          if(this.target===e)this.target=null
          break
        }
      }
      if(!e.gone&&e.kind!==3&&!this.ride&&distance(p,e)<(this.flying?1.03:.91))this.hit()
    }
  }
}
