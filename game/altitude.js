// Every gate is a wall with one rectangular opening. The same rectangle drives
// collision detection, the altitude bands and the front view on the HUD.
// A zero margin means the pilot is exactly at the passable edge.
const {max,min,abs,ceil,sin,PI}=Math
const SIDE=.34,BELLY=.18,CANOPY=.19
// [left, right, bottom, top] of the hole as drawn.
export function hole(w,t=0){
  const {kind,k}=w,far=Infinity
  const box=kind==='low'?[-far,far,k,far]:kind==='high'?[-far,far,-far,k]:
    kind==='side'?(k>0?[-far,0,-far,far]:[0,far,-far,far]):
    kind==='gap'?[-far,far,k[0],k[1]]:
    kind==='slot'?[k[0]-k[1],k[0]+k[1],-far,far]:
    [k[0]-k[1],k[0]+k[1],k[2],k[3]]
  if(w.move){
    const [axis,reach,period]=w.move,d=reach*sin(2*PI*t/period+w.s),i=axis==='x'?0:2
    box[i]+=d;box[i+1]+=d
  }
  return box
}
// The same hole, shrunk by the size of the aircraft.
export function opening(w,t){
  const [l,r,b,h]=hole(w,t)
  return {left:l+SIDE,right:r-SIDE,bottom:b+BELLY,top:h-CANOPY}
}
const away=(v,lo,hi)=>v<lo?lo-v:v>hi?hi-v:0
export function hitsWall(p,w,t){
  const o=opening(w,t)
  return away(p.y??3,o.bottom,o.top)!==0||away(p.x??0,o.left,o.right)!==0
}
// Round *towards* the safe zone. An unsafe position never reads “0.0 to go”.
const digits=d=>d?max(.1,ceil((abs(d)-1e-9)*10)/10):0
export function guidance(p,w,t){
  const o=opening(w,t)
  const dy=away(p.y??3,o.bottom,o.top),dx=away(p.x??0,o.left,o.right)
  const rise=dy>0||!dy&&w.kind==='low',lateral=!dy&&(dx!==0||w.kind==='side')
  return {
    safe:!dx&&!dy,lateral,delta:digits(dy||dx),
    direction:lateral?(dx>0||!dx&&w.k<0?'→':'←'):rise?'↑':'↓',
    dx:digits(dx),dy:digits(dy),
    bottom:max(0,o.bottom),top:min(6,o.top),level:o.bottom>0||o.top<6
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
    const g=guidance(p,next,run.time)
    safe.hidden=!g.level
    if(g.level){
      safe.style.bottom=g.bottom/6*100+'%'
      safe.style.height=(g.top-g.bottom)/6*100+'%'
    }
    alert.hidden=false
    alert.classList.toggle('ok',g.safe)
    const vertical=g.dy?(g.direction==='↑'?'↑ +':'↓ −')+g.dy.toFixed(1):''
    const across=g.dx?(g.lateral?g.direction:guidance({x:p.x,y:(g.bottom+g.top)/2},next,run.time).direction)+' '+g.dx.toFixed(1):''
    write('alert',g.safe?(next.kind==='side'||next.kind==='slot'?'位置 OK':next.k.length===4?'そのまま！':'高度 OK'):[vertical,across].filter(Boolean).join('  '))
  }
}
