// Anything that rolls: the marble and the black rivals share these contacts.
import {VOID} from './terrain.js'
export const RADIUS=.55
const {abs,sign,max}=Math

// Move for one step. Walls stop each axis on its own, so a marble pushed into
// a corner slides along the free side. Returns the hardest impact speed.
export function travel(L,p,dt){
  const foot=p.y-RADIUS,climb=p.on?.45:.15
  // A ramp ahead may rise by its own slope, a kerb only by the climb height.
  const blocked=(a,b)=>{
    const ground=L.probe(p.x+a,p.s+b,p.y)
    return ground.h-foot>climb+max(0,ground.kx*a+ground.slope*b)
  }
  let shock=0
  const dx=p.vx*dt,ds=p.vs*dt
  if(dx&&blocked(dx+sign(dx)*.36,0)){shock=abs(p.vx);p.vx*=-.32}
  else p.x+=dx
  if(ds&&blocked(0,ds+sign(ds)*.36)){shock=max(shock,abs(p.vs));p.vs*=-.32}
  else p.s+=ds
  for(const rail of L.rails){
    const a=(p.x-rail.x)*rail.dx+(p.s-rail.s)*rail.ds
    const b=(p.x-rail.x)*rail.ds-(p.s-rail.s)*rail.dx
    if(abs(b)>rail.r+.1||a<-.52||a>.51||p.y>rail.h+.98||p.y<rail.h)continue
    const v=p.vx*rail.dx+p.vs*rail.ds
    p.x-=rail.dx*(a+.52);p.s-=rail.ds*(a+.52)
    if(v>0){p.vx-=rail.dx*v*1.24;p.vs-=rail.ds*v*1.24}
    shock=max(shock,v)
  }
  return shock
}

// Fall, land or stay on the ground. Returns the speed of a landing.
export function settle(L,p,dt){
  const old=p.y,ground=L.probe(p.x,p.s,old),h=ground.h+RADIUS
  p.vy-=24*dt;p.y+=dt*p.vy
  let landing=0
  if(ground.h!==VOID&&((p.on&&abs(h-old)<.46)||(p.y<=h&&old>=h-.22&&p.vy<0))){
    landing=p.on?0:-p.vy
    p.y=h;p.on=true;p.vy=0;p.lift=ground.lift;p.ground=ground.h
  }else{p.on=false;p.lift=null}
  return landing
}
