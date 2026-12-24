// One clearance calculation drives both collision detection and the flight HUD.
// A zero margin means the pilot is exactly at the passable edge.
function edge(w){
  return w.kind==='low'?w.k+.18:w.k-.19
}
function margin(p,w){
  if(w.kind==='side')return -.34-p.x*w.k
  return w.kind==='low'?p.y-edge(w):edge(w)-p.y
}
export function hitsWall(p,w){return margin(p,w)<0}

export function guidance(p,w){
  const lateral=w.kind==='side', rise=w.kind==='low'
  const safe=!hitsWall(p,w)
  // Round *towards* the safe zone. An unsafe position never reads “0.0 to go”.
  const delta=safe?0:Math.max(.1,Math.ceil((-margin(p,w)-1e-9)*10)/10)
  const direction=lateral?(w.k>0?'←':'→'):rise?'↑':'↓'
  return {
    safe,delta,direction,
    bottom:rise?edge(w):0, top:w.kind==='high'?edge(w):6
  }
}

export function flightHUD($,write){
  const alt=$('alt'),mark=$('flightMark'),needle=$('altNeedle')
  const safe=$('safe'),alert=$('alert')
  return (run,view)=>{
    const active=run.flying&&run.phase==='play'
    alt.hidden=mark.hidden=!active
    if(!active)return
    const {p,level}=run
    const value=p.y.toFixed(1)
    write('altValue',value)
    write('altLabel',value)
    needle.style.bottom=p.y/6*100+'%'

    // Project the two ends independently so the distance to the shadow stays
    // correct as the camera pitches or zooms. +Y is always vertical on screen.
    const [x,y,unit]=view.screen(p)
    const [,floor]=view.screen({x:p.x,y:0,s:p.s})
    mark.style.transform='translate('+x+'px,'+y+'px)'
    mark.style.height=Math.max(0,floor-y)+'px'
    mark.style.setProperty('--unit',unit+'px')

    const next=level.walls.find(w=>!w.hit&&w.s>=p.s-.61)
    if(!next||next.s-p.s>Math.max(17,p.vs*2.2)){
      alert.hidden=safe.hidden=true
      return
    }
    const g=guidance(p,next),side=next.kind==='side'
    safe.hidden=side
    if(!side){
      safe.style.bottom=g.bottom/6*100+'%'
      safe.style.height=(g.top-g.bottom)/6*100+'%'
    }
    alert.hidden=false
    alert.classList.toggle('ok',g.safe)
    const sign=side?'':next.kind==='low'?'+':'−'
    write('alert',g.safe?(side?'位置 OK':'高度 OK'):g.direction+' '+sign+g.delta.toFixed(1))
  }
}
