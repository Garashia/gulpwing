// A placement uses the course's own coordinates: [kind, segment, distance,
// lateral offset]. Local +u points right, +v follows the route, even on a U-turn.
const {abs, min, max, sin, hypot, sign}=Math

export function installMachines(level, defs=[]){
  level.machines=defs.map(([kind,index,distance,offset=0])=>{
    const {x,s,dx,ds,width}=level.segments[index]
    const X=x+dx*distance,S=s+ds*distance
    const lateral=sign(offset)*min(abs(offset),width/2-.34)
    return {kind,x:X,s:S,dx,ds,width,offset:lateral,y:level.floor(X,S)}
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
  return abs(x*m.dx+s*m.ds)<=halfLength && abs(x*m.ds-s*m.dx)<=m.width/2
}

// Ice weakens steering and braking together. It has no effect in mid-air.
export function grip(level,p){
  if(p.on)for(const m of level.machines)if(m.kind==='ice'&&onPanel(m,p))return .18
  return 1
}

// Both collision detection and drawing sample the same clock.
export const pulse=t=>(t%1.6)<.52
export const piston=(m,t)=>m.offset-sign(m.offset)*(.5+.5*sin(t*3.2))*.55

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
    if(m.key)run.signal('toast','近道 OPEN!　4秒')
  }
  if(trigger)m.hold=m.key?4:1.6
  else m.hold=max(0,m.hold-dt)
  // Never close a gate around a marble while crossing its threshold.
  const clear=m.hold>0||m.open===1&&inside&&abs(v-distance)<.8
  m.open=max(0,min(1,m.open+(clear?6:-4)*dt))
  if(!inside||m.open===1||abs(v-distance)>1)return
  const ground=run.level.floor(m.x+m.dx*distance,m.s+m.ds*distance)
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
    const {dx,ds,kind}=m
    const u=(p.x-m.x)*ds-(p.s-m.s)*dx
    const v=(p.x-m.x)*dx+(p.s-m.s)*ds
    if(kind==='lock'||kind==='door'){
      gate(run,m,u,v,dt)
      continue
    }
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
