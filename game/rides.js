// Pipes and catapults carry the marble along a fixed path. Input is ignored
// until the exit, but the clock keeps running.
import {RADIUS} from './body.js'
import {clamp,smooth} from './terrain.js'
const {hypot,sin,PI,min}=Math
export const CHARGE=.55
const SPEED=11.5

function measure(points){
  let total=0
  const legs=points.slice(1).map((b,i)=>{
    const a=points[i],len=hypot(b.x-a.x,b.s-a.s,b.y-a.y),from=total
    total+=len
    return {a,b,len,from}
  })
  return {legs,total}
}
export function alongPipe(pipe,d){
  const {legs}=pipe.shape??=measure(pipe.points)
  const leg=legs.find(l=>d<=l.from+l.len)??legs.at(-1),u=clamp((d-leg.from)/leg.len)
  const mix=k=>leg.a[k]+(leg.b[k]-leg.a[k])*u
  return {x:mix('x'),s:mix('s'),y:mix('y')}
}
export function boardRide(run){
  const {p,level:L}=run
  if(!p.on||run.cool||run.bite)return false
  for(const pipe of L.pipes){
    const a=pipe.points[0]
    if(hypot(p.x-a.x,p.s-a.s)>.8||Math.abs(p.y-RADIUS-a.y)>.6)continue
    pipe.shape??=measure(pipe.points)
    run.ride={kind:'pipe',pipe,time:pipe.shape.total/SPEED+.25,t:0,from:{x:p.x,s:p.s,y:p.y}}
    run.fx('pipe');run.sparks(0x7dffd9)
    return true
  }
  for(const pad of L.cannons){
    if(hypot(p.x-pad.x,p.s-pad.s)>.8||Math.abs(p.y-RADIUS-pad.y)>.6)continue
    const far=hypot(pad.to.x-pad.x,pad.to.s-pad.s)
    run.ride={kind:'cannon',pad,time:CHARGE+.72+.036*far,t:0,from:{x:p.x,s:p.s,y:p.y}}
    run.fx('charge')
    return true
  }
  return false
}
export function stepRide(run,dt){
  const {p,ride}=run,{x,s,y}=p
  ride.t+=dt
  const done=ride.t>=ride.time
  if(ride.kind==='pipe'){
    const {pipe,from}=ride,lead=clamp(ride.t/.25)
    const q=alongPipe(pipe,(ride.t-.25)*SPEED)
    p.x=from.x+(q.x-from.x)*lead;p.s=from.s+(q.s-from.s)*lead
    p.y=from.y+(q.y+RADIUS-from.y)*lead
    if(done){
      const {a,b,len}=pipe.shape.legs.at(-1)
      p.vx=(b.x-a.x)/len*7;p.vs=(b.s-a.s)/len*7
    }
  }else{
    const {pad,from}=ride
    if(ride.t<CHARGE){
      const k=smooth(ride.t/.2)
      p.x=from.x+(pad.x-from.x)*k;p.s=from.s+(pad.s-from.s)*k
      p.y=pad.y+RADIUS-.16*sin(min(1,ride.t/CHARGE)*PI)
      run.squash=.24*ride.t/CHARGE
    }else{
      if(!ride.fired){ride.fired=true;run.fx('launch');run.sparks(0xffc93c);run.shake=.16}
      const u=clamp((ride.t-CHARGE)/(ride.time-CHARGE)),rise=3+.09*hypot(pad.to.x-pad.x,pad.to.s-pad.s)
      p.x=pad.x+(pad.to.x-pad.x)*u;p.s=pad.s+(pad.to.s-pad.s)*u
      p.y=pad.y+RADIUS+(pad.to.y-pad.y)*u+4*rise*u*(1-u)
    }
    if(done){p.vx=p.vs=0}
  }
  run.spin(p.x-x,p.y-y,p.s-s,ride.kind==='pipe'||ride.fired,dt)
  p.on=false;p.vy=-2
  if(done){
    if(ride.kind==='cannon'){run.squash=.32;run.fx('land');run.sparks(0xffffff)}
    p.y+=.04
    run.ride=null;run.cool=.7;run.inv=Math.max(run.inv,.5)
  }
}
