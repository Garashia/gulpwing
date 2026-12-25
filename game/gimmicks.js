// A placement uses the course's own coordinates: [kind, segment, distance,
// lateral offset]. Local +u points right, +v follows the route, even on a U-turn.
// A door also names the seconds its key keeps it open.
// Rooms have no legs: [kind, [x, s, dx, ds, width], 0, offset] works anywhere.
import {wrap,smooth} from './terrain.js'
const {abs, min, max, sin, hypot, sign, PI}=Math

export function installMachines(level, defs=[]){
  level.machines=defs.map(([kind,index,distance=0,offset=0,seconds=1.6])=>{
    const free=Array.isArray(index)
    const {x,s,dx,ds,width}=free?{x:index[0],s:index[1],dx:index[2],ds:index[3],width:index[4]}:level.segments[index]
    const X=x+dx*distance,S=s+ds*distance
    const lane=level.segments[index],hint=lane?lane.h+lane.rise*distance+1.2:undefined
    const lateral=sign(offset)*min(abs(offset),width/2-.34)
    return {kind,x:X,s:S,dx,ds,width,offset:lateral,phase:offset,seconds,y:level.floor(X,S,hint)}
  })
  const key=level.machines.find(m=>m.kind==='key')
  if(key)level.machines.find(m=>m.kind==='door').key=key
  resetMachines(level)
}

export function resetMachines(level){
  for(const m of level.machines){
    m.cool=m.open=m.hold=0
  }
}

function onPanel(m,p,halfLength=1.5){
  const x=p.x-m.x,s=p.s-m.s
  return abs(p.y-m.y)<1.8 && abs(x*m.dx+s*m.ds)<=halfLength && abs(x*m.ds-s*m.dx)<=m.width/2
}

// Ice weakens steering and braking together. It has no effect in mid-air.
export function grip(level,p){
  if(!p.on)return 1
  if(level.cell(p.x,p.s,p.y)?.ice)return .18
  for(const m of level.machines)if(m.kind==='ice'&&onPanel(m,p))return .18
  return 1
}

// Both collision detection and drawing sample the same clock.
export const pulse=t=>(t%1.6)<.52
export const piston=(m,t)=>m.offset-sign(m.offset)*(.5+.5*sin(t*3.2))*.55
// The hood breathes in for 1.8 of every 3.4 seconds.
export const suction=(m,t)=>{
  const u=wrap(t+m.x*.37,3.4)
  return u<1.8?min(1,u*4,(1.8-u)*4):0
}
// Clearance under the stamp. It shivers, slams and rests before rising again.
export const PRESS=2.8
export function press(m,t){
  const u=wrap(t+m.phase*PRESS,PRESS)
  if(u<1.6)return 2.3
  if(u<1.72)return 2.3*(1-((u-1.6)/.12)**2)
  if(u<2.15)return 0
  return 2.3*smooth((u-2.15)/.65)
}
export const shiver=(m,t)=>{
  const u=wrap(t+m.phase*PRESS,PRESS)
  return u>1.2&&u<1.6?.05*sin(t*90):0
}
// The puddle sweeps across the lane while drifting along it.
export function slimeAt(m,t){
  return [max(0,m.width/2-.95)*sin(t*1.25+m.x),m.phase*sin(t*.7+m.s)]
}

function kick(run,m,color,sound){
  if(m.cool>0)return
  m.cool=.26
  run.fx(sound)
  run.sparks(color)
  run.squash=.16
}

function gate(run,m,u,v,dt){
  const p=run.p
  const distance=m.key?0:1.6
  const inside=abs(u)<=m.width/2
  const trigger=p.on&&(m.key?onPanel(m.key,p,.58):inside&&abs(v+distance)<.58)
  if(trigger&&m.hold<=0){
    run.fx('tick')
    run.sparks(0x77ff62)
    if(m.key)run.signal('toast','近道の扉 OPEN!　あと'+m.seconds+'秒')
  }
  const before=m.hold
  m.hold=trigger?m.seconds:max(0,m.hold-dt)
  // The door is out of sight, so its last seconds can be heard.
  if(m.key&&m.hold<5&&Math.ceil(m.hold)<Math.ceil(before))run.fx('tock')
  // Never close a gate around a marble while crossing its threshold.
  const clear=m.hold>0||m.open===1&&inside&&abs(v-distance)<.8
  m.open=max(0,min(1,m.open+(clear?6:-4)*dt))
  if(!inside||m.open===1||abs(v-distance)>1)return
  const ground=run.level.floor(m.x+m.dx*distance,m.s+m.ds*distance,m.y+1.2)
  if(p.y>ground+.55+1.05*(1-m.open)||p.y<ground)return
  const speed=p.vx*m.dx+p.vs*m.ds
  if((v-distance)*speed>=0||abs(v-distance+dt*speed)>.67)return
  // Stop at the post without changing the travel used to calculate spin.
  p.vx-=m.dx*speed
  p.vs-=m.ds*speed
  if(abs(speed)>2)kick(run,m,0xffba36,'bump')
}

export function stepMachines(run,dt){
  const {level,p,time}=run
  for(const m of level.machines){
    m.cool=max(0,m.cool-dt)
    // Remember the clearance of the previous step to tell a slam from a rest.
    if(m.kind==='press'){
      const gap=press(m,time)
      m.open=gap<m.gap?1:max(0,(m.open||0)-dt*8)
      if(gap===0&&m.gap>0&&hypot(p.x-m.x,p.s-m.s)<9)run.fx('stamp')
      m.gap=gap
    }
    const {dx,ds,kind}=m
    const u=(p.x-m.x)*ds-(p.s-m.s)*dx
    const v=(p.x-m.x)*dx+(p.s-m.s)*ds
    if(kind==='lock'||kind==='door'){
      gate(run,m,u,v,dt)
      continue
    }
    if(p.y<m.y-1.6||p.y>m.y+4)continue
    if(kind==='bumper'||kind==='piston'){
      const side=u-(kind==='bumper'?m.offset:piston(m,time))
      const d=hypot(side,v)
      if(d>.87||p.y<m.y||p.y>m.y+1.19)continue
      const nx=d?(side*ds+v*dx)/d:-sign(m.offset)*ds
      const ns=d?(v*ds-side*dx)/d:sign(m.offset)*dx
      const speed=p.vx*nx+p.vs*ns
      if(speed<0||d<.75){
        const rebound=(kind==='bumper'?5.2:3.4)-speed
        p.vx+=nx*rebound
        p.vs+=ns*rebound
        kick(run,m,0xffa417,'bump')
      }
      continue
    }
    if(kind==='press'){
      const gap=press(m,time)
      if(abs(u)>m.width/2+.3||abs(v)>.97||p.y+.5<m.y+gap||p.y>m.y+gap+1)continue
      const side=v<0?-1:1,speed=p.vx*dx+p.vs*ds
      // Caught beneath the falling stamp, or merely leaning against it?
      if(abs(v)<.6&&m.open>.4)run.hit()
      p.x+=dx*(side*.98-v);p.s+=ds*(side*.98-v)
      if(speed*side<0){p.vx-=dx*speed;p.vs-=ds*speed}
      continue
    }
    if(kind==='vacuum'){
      const pull=suction(m,time)*(p.on?15:8)
      if(pull&&abs(v)<1.7&&abs(u)<m.width/2+.6){
        const side=sign(m.offset)
        p.vx+=ds*side*pull*dt;p.vs-=dx*side*pull*dt
      }
      continue
    }
    if(kind==='slime'){
      const [a,b]=slimeAt(m,time)
      if(p.on&&hypot(u-a,v-b)<.95)run.hit()
      continue
    }
    if(!p.on||abs(u)>m.width/2)continue
    if(kind==='pulse'&&abs(v)<=.55&&pulse(time)&&!m.cool){
      p.vy=6.6;p.on=false
      run.coyote=0
      kick(run,m,0xfc54eb,'jump')
    }
    if(abs(v)>1.5)continue
    if(kind==='belt'){
      p.vx+=dx*14*dt;p.vs+=ds*14*dt
    }else if(kind==='wind'||kind==='magnet'){
      const force=kind==='wind'?-10:-u*30
      p.vx+=ds*force*dt;p.vs-=dx*force*dt
    }
  }
}
