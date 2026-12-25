// Ground opponents with a will of their own. The black marble shoves without
// hurting and can be knocked into the sea. The hopper pounces in short arcs.
import {travel,settle,RADIUS} from './body.js'
import {VOID} from './terrain.js'
const {hypot,abs,exp,sin,cos,PI,max}=Math

function steelie(run,e,dt){
  const {p,level:L}=run
  if(e.vx===undefined)Object.assign(e,{vx:0,vs:0,vy:0,on:true,stun:0,y:e.oy-.57+RADIUS})
  e.stun=max(0,e.stun-dt)
  const near=hypot(p.x-e.x,p.s-e.s)
  const inside=hypot(p.x-e.ox,p.s-e.os)<e.amp+1.5&&abs(p.y-e.y)<1.6
  const goal=inside&&!run.inv&&!run.ride?p:{x:e.ox,s:e.os}
  const far=hypot(goal.x-e.x,goal.s-e.s)
  let ax=0,as=0
  if(far>.35){ax=(goal.x-e.x)/far;as=(goal.s-e.s)/far}
  if(e.on&&!e.stun){
    // It brakes at cliffs, unless it has just been hit.
    const v=hypot(e.vx,e.vs)
    if(v>.5){
      const h=L.floor(e.x+e.vx/v*1.05,e.s+e.vs/v*1.05,e.y)
      if(h===VOID||e.y-RADIUS-h>.7){e.vx*=exp(-13*dt);e.vs*=exp(-13*dt)}
    }
    const top=goal===p?4.4:2.5,k=1-exp(-2.6*dt)
    e.vx+=(ax*top-e.vx)*k;e.vs+=(as*top-e.vs)*k
    const g=L.probe(e.x,e.s,e.y)
    e.vx-=g.kx*12*dt;e.vs-=g.slope*12*dt
  }
  travel(L,e,dt)
  settle(L,e,dt)
  if(e.y<(e.ground??e.y)-4){
    e.gone=true
    run.stats.foes++
    run.add(500,{x:e.x,s:e.s,y:p.y});run.fx('boom')
    run.signal('toast','突き落とし！　+500')
    return
  }
  if(near<1.05&&abs(p.y-e.y)<.9&&!run.ride&&!run.bite){
    const nx=near?(p.x-e.x)/near:0,ns=near?(p.s-e.s)/near:1
    const closing=(e.vx-p.vx)*nx+(e.vs-p.vs)*ns
    p.x+=nx*(1.05-near)*.5;p.s+=ns*(1.05-near)*.5
    if(closing<=0)return
    p.vx+=nx*(closing*.72+1.8);p.vs+=ns*(closing*.72+1.8)
    e.vx-=nx*(closing*1.05+1.6);e.vs-=ns*(closing*1.05+1.6)
    e.stun=.7
    run.fx('clack');run.squash=.18;run.sparks(0xe8f2ff,{x:(p.x+e.x)/2,s:(p.s+e.s)/2,y:p.y})
  }
}

const HOP=.46,REST=.42
function hopper(run,e,dt){
  const {p,level:L}=run
  if(e.t===undefined)Object.assign(e,{t:e.phase%REST,a:null,b:null,ground:e.oy-.57})
  e.t+=dt
  if(!e.b){
    e.squish=max(0,1-e.t/.16)
    e.y=e.ground+.5
    if(e.t<REST)return
    e.t=0
    const chase=hypot(p.x-e.ox,p.s-e.os)<e.amp+2.2
    const home=hypot(e.x-e.ox,e.s-e.os)
    let angle=chase?Math.atan2(p.s-e.s,p.x-e.x):home>e.amp*.6?Math.atan2(e.os-e.s,e.ox-e.x):run.time*2+e.phase
    for(let i=0;i<6;i++){
      const x=e.x+1.55*cos(angle),s=e.s+1.55*sin(angle),h=L.floor(x,s,e.y)
      if(h!==VOID&&abs(h-e.ground)<.7&&hypot(x-e.ox,s-e.os)<=e.amp+.4){
        e.a={x:e.x,s:e.s,h:e.ground};e.b={x,s,h}
        break
      }
      angle+=PI/3*(i%2?-1:1)*(i+1)
    }
    return
  }
  const u=Math.min(1,e.t/HOP),{a,b}=e
  e.x=a.x+(b.x-a.x)*u;e.s=a.s+(b.s-a.s)*u
  e.y=a.h+(b.h-a.h)*u+.5+4.2*u*(1-u)
  if(u===1){e.ground=b.h;e.b=null;e.t=0}
}
export const rival={3:steelie,4:hopper}
