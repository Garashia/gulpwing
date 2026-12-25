// The airborne half of the game: ground installations, fuel, fighter squads
// and the walking robot. Everything is placed ahead of time by the course data.
import {clamp,wrap} from './terrain.js'
const {abs,max,min,sin,hypot,exp,PI}=Math

// Formations of ground targets around a centre line: [kind, across, along].
const patterns={
  tank:[['tank',0,0]],
  tanks:[['tank',-1.7,0],['tank',0,0],['tank',1.7,0]],
  depot:[['tank',0,-2],['tank',0,0],['tank',0,2]],
  guns:[['turret',-1.9,0],['turret',1.9,0]],
  battery:[['turret',-2.1,0],['tank',0,1],['turret',2.1,0]],
  silos:[['silo',-2.4,0],['silo',0,1.5],['silo',2.4,3]],
  silo:[['silo',0,0]],
  radar:[['radar',0,0]],
  base:[['turret',-2.2,-1.5],['radar',0,0],['turret',2.2,-1.5],['tank',0,2.4]]
}
const stats={
  tank:{height:1.55,r:.98,points:300},turret:{height:1.45,r:.95,points:500},
  silo:{height:1.1,r:.95,points:200},radar:{height:2,r:1,points:1000}
}
export const BOSS_GAP=12.5
export const OPEN=2.4,SHUT=1.3
export const exposed=b=>wrap(b.t,OPEN+SHUT)<OPEN

export function fortify(air,level,world){
  air.targets=[];air.shots=[]
  for(const [s,name,x=0] of level.base||[])for(const [kind,across,along] of patterns[name]){
    air.targets.push({kind,x:clamp(x+across,-5.3,5.3),y:.8,s:s+along,phase:s*.7+across,...stats[kind]})
  }
  for(const [s,kind,x,y,count=5] of level.squads||[]){
    const squad={left:count,size:count}
    for(let i=0;i<count;i++){
      const wing=(i%2?1:-1)*((i+1)>>1)
      air.enemies.push({x:x+wing*1.35,y:clamp(y+(i%2?.3:-.3)*(i>2),1,5.7),s:s+abs(wing)*1.5,amp:0,along:0,
        kind,phase:i*.8,squad,home:x+wing*1.35,move:swoop})
    }
  }
  if(level.boss){
    const [from,hp]=level.boss
    for(let s=from+30;s<air.length-10;s+=9)air.rings.push({x:3.2*sin(s*.11),y:3+1.6*sin(s*.07),s,bonus:true,gone:true})
    air.rings.sort((a,b)=>a.s-b.s)
    air.boss={from,hp,max:hp,x:0,y:0,s:from+30,t:0,cool:2.6,flash:0,world}
  }
}

// Squads wait at the horizon, then close in on a weaving line.
function swoop(run,e,dt){
  const {p}=run
  if(!e.awake){
    if(e.s-p.s>27)return
    e.awake=true;e.since=run.time
  }
  const t=run.time-e.since
  e.s-=4.6*dt
  e.x=clamp(e.home+1.5*sin(t*1.7+e.phase*.3),-5.4,5.4)
  e.y=clamp(e.oy+.55*sin(t*2.1+e.phase),.9,5.8)
}
function homing(run,e,dt){
  const {p}=run
  e.life-=dt
  if(e.back){
    // A swallowed missile returns to its sender.
    const b=run.level.boss
    e.s+=24*dt;e.x+=(b.x-e.x)*dt*7;e.y+=(2.7-e.y)*dt*7
    if(b.gone||e.s>b.s-.8){e.gone=true;if(!b.gone)strike(run,b,6)}
    return
  }
  e.s+=(run.flightSpeed-7.4)*dt
  if(e.s>p.s+1.2){
    e.x+=clamp(p.x-e.x,-1,1)*2.5*dt;e.y+=clamp(p.y-e.y,-1,1)*2.3*dt
  }
  if(e.s<p.s-4||e.life<0)e.gone=true
}
function rocket(run,e,dt){
  e.y+=5.4*dt
  if(e.y>7)e.gone=true
}
function launchMissile(run,at,move,extra){
  const e={kind:5,phase:0,amp:0,along:0,ox:at.x,oy:at.y,os:at.s,...at,move,life:6,...extra}
  run.level.enemies.push(e)
  run.signal('spawnFoe',e)
  return e
}
export function returnMissile(run,at){
  launchMissile(run,{x:at.x,y:at.y,s:at.s+1},homing,{back:true,friendly:true})
  run.signal('toast','はねかえし！')
}
function fire(run,from,speed,spread=0){
  const {p,level}=run
  // Aim where the pilot will be, a little short, so moving on is an answer.
  const gap=from.s-p.s,time=max(.35,gap/(speed+run.flightSpeed))
  level.shots.push({x:from.x,y:from.y,s:from.s,vx:clamp((p.x+spread-from.x)/time,-6,6),vy:(p.y-from.y)/time,vs:-speed})
  run.fx('enemyShot')
}
function destroy(run,t){
  t.gone=true
  run.stats.targets++
  run.sparks(t.kind==='tank'?0x6dff7b:0xff8634,t)
  run.fx('boom')
  run.add(t.points,t)
  run.fill(10)
  if(t.kind==='tank'){run.refuel(20);run.fx('fuel')}
}
function strike(run,b,power){
  b.hp=max(0,b.hp-power);b.flash=.16
  run.sparks(0xffe25a,{x:b.x,y:2.8,s:b.s-1})
  run.fx(power>1?'boom':'clang')
  if(b.hp)return
  b.gone=true;b.since=run.time
  run.stats.boss=true
  run.shake=.5;run.fx('boom');run.fx('goal')
  run.add(5000,{x:b.x,y:3,s:b.s})
  run.signal('banner','要塞ロボ 撃破！')
  for(const m of run.level.enemies)if(m.kind===5)m.gone=true
  // A victory lane fills the rest of the runway.
  for(const g of run.level.rings)if(g.bonus&&g.s>run.p.s+14)g.gone=false
}
function boss(run,b,dt){
  const {p,level}=run
  b.on=p.s>b.from&&!b.gone&&!b.left
  if(!b.on)return
  if(!b.t){run.signal('banner','WARNING!　要塞ロボ 接近');run.fx('alarm');b.s=p.s+34}
  b.t+=dt;b.flash=max(0,b.flash-dt)
  if(p.s>level.length-16){
    b.left=true
    run.signal('toast','ロボに逃げられた…')
    return
  }
  b.s+=run.flightSpeed*dt;b.s+=(p.s+BOSS_GAP-b.s)*(1-exp(-2.2*dt))
  b.x=3.3*sin(b.t*.72)
  b.cool-=dt
  if(b.t>2&&b.cool<0){
    const angry=b.hp<b.max/2
    b.cool=angry?1.7:2.4
    b.turn=(b.turn||0)+1
    if(b.turn%3&&level.enemies.filter(e=>e.kind===5&&!e.gone).length<2)
      launchMissile(run,{x:b.x+(b.turn%2?1.7:-1.7),y:3.4,s:b.s-1.2},homing)
    else for(const spread of b.world>4?[-2.2,0,2.2]:[-1.2,1.2])fire(run,{x:b.x,y:2.8,s:b.s-1},7,spread)
  }
  for(const q of run.bullets){
    if(q.dead||abs(q.s-b.s+.6)>.8||abs(q.x-b.x)>1.75||q.y>4.9)continue
    q.dead=true
    if(exposed(b)&&abs(q.x-b.x)<1.4&&abs(q.y-2.8)<.85)strike(run,b,1)
    else run.fx('clang')
  }
}

export function stepFortress(run,dt){
  const {p,level}=run
  for(const t of level.targets){
    if(t.gone)continue
    const d=t.s-p.s
    if(d>32||d<-3)continue
    if(t.kind==='turret'&&d<23&&d>8){
      t.cool=(t.cool??.5+wrap(t.phase,1))-dt
      if(t.cool<0){t.cool=max(1.5,2.7-run.world*.1);fire(run,{x:t.x,y:1.3,s:t.s-.6},5)}
    }
    if(t.kind==='silo'&&!t.fired&&d<13+wrap(t.phase,1)*3){
      t.fired=true
      launchMissile(run,{x:t.x,y:1,s:t.s},rocket)
      run.fx('missile')
    }
    for(const b of run.bullets)if(!b.dead&&abs(b.s-t.s)<.8&&abs(b.x-t.x)<t.r&&b.y<t.height+.12){
      b.dead=true;destroy(run,t)
      break
    }
    if(!t.gone&&abs(d)<.72&&abs(p.x-t.x)<.92&&p.y<t.height-.05)run.hit()
  }
  if(level.boss)boss(run,level.boss,dt)
  for(const q of level.shots){
    q.x+=q.vx*dt;q.y+=q.vy*dt;q.s+=q.vs*dt
    if(q.s<p.s-3||q.y<0||q.y>8)q.dead=true
    else if(hypot(q.x-p.x,q.y-p.y,q.s-p.s)<.58){q.dead=true;run.hit()}
  }
  level.shots=level.shots.filter(q=>!q.dead)
}
// Losing the last fighter of a formation pays for the whole squad.
export function squadLoss(run,e){
  if(!e.squad||--e.squad.left)return
  run.add(1000,{x:e.x,y:e.y+.8,s:e.s})
  run.signal('toast','編隊 全滅！　+1000')
  run.refuel(8)
}
