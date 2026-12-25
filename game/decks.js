// Moving ground: swells, vanishing tiles, lifts, pipes and catapults. Each
// part samples the same functions as the physics, so nothing drifts apart.
import * as T from 'three'
import {solid,fading,swell} from './terrain.js'
import {alongPipe} from './rides.js'
import {RADIUS} from './body.js'
const {abs,sin,cos,PI,max,min,floor}=Math
const ink=0x192252,white=0xfff9e4,gold=0xffca2b,mint=0x73ffae,aqua=0x66fffc,rose=0xff385e,orange=0xff8a2a

export function drawDecks(root,L,P,Shapes){
  const moves=[]
  const spawn=(shape,x=0,y=0,z=0)=>{
    const m=shape.build(root)
    m.position.set(x,y,z)
    return m
  }
  for(const w of L.waves){
    const s0=Math.round(w.s0+.5),s1=Math.round(w.s1-.5),cx=(w.x0+w.x1)/2,width=w.x1-w.x0+1
    for(let s=s0;s<=s1;s++){
      const row=new Shapes(),foam=new Shapes()
      row.box(P[3],0,-1.05,0,width,2,1)
      for(let x=w.x0;x<=w.x1;x++)row.box(abs(x+s)%2?0x9be9ff:0x2f9bea,x-cx,-.04,0,.985,.1,.985)
      for(const d of [-1,1])row.box(abs(s)%2?white:rose,d*(width/2-.04),.06,0,.2,.2,1)
      foam.box(white,0,.03,.1,width-.5,.04,.3)
      foam.box(0xc9fbff,0,.02,-.25,width-.9,.03,.16)
      const m=spawn(row,cx,w.h,-s),crest=foam.build(m)
      moves.push(t=>{
        const y=swell(w,s,t),k=(swell(w,s+.1,t)-swell(w,s-.1,t))*5
        m.position.y=w.h+y;m.rotation.x=Math.atan(k)
        crest.visible=y>.5*w.amp
      })
    }
  }
  // Vanishing tiles leave a glowing outline, so the rhythm can be read ahead.
  const sets=new Map()
  for(const c of L.tiles())if(c.blink!==undefined){
    const id=c.blink+','+floor(c.x/12)+','+floor(c.s/12)
    if(!sets.has(id))sets.set(id,[])
    sets.get(id).push(c)
  }
  for(const cells of sets.values()){
    const phase=cells[0].blink,tone=phase?0xff7be0:0x8dff7a,deep=phase?0xb52b9c:0x259e4b
    const body=new Shapes(),frame=new Shapes()
    for(const {x,s,h} of cells){
      body.box(deep,x,h-.16,s,.96,.28,.96)
      body.box(tone,x,h-.03,s,.9,.06,.9)
      body.box(white,x,h+.006,s,.42,.02,.42)
      for(const d of [-1,1]){
        frame.box(tone,x+d*.45,h-.05,s,.05,.05,.95);frame.box(tone,x,h-.05,s+d*.45,.95,.05,.05)
      }
    }
    const m=spawn(body);spawn(frame)
    moves.push(t=>{m.visible=solid(phase,t)&&(!fading(phase,t)||floor(t*11)%3!==0)})
  }
  for(const l of L.lifts){
    const deck=new Shapes(),n=l.half*2,line=new Shapes()
    deck.box(ink,0,-.3,0,n,.5,n)
    deck.box(P[5],0,-.3,0,n+.06,.1,n+.06)
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)deck.box((i+j)%2?0xffe98a:0xffc93a,i-l.half+.5,-.03,j-l.half+.5,.97,.06,.97)
    for(const a of [-1,1])for(const b of [-1,1])deck.box(rose,a*(l.half-.14),.05,b*(l.half-.14),.26,.16,.26)
    deck.box(aqua,0,-.68,0,1.1,.26,1.1)
    const [x0,s0,h0]=l.from,[x1,s1,h1]=l.to,d=Math.hypot(x1-x0,s1-s0,h1-h0)
    for(let i=0;i<=d;i+=.8){
      const u=i/d
      line.box(gold,x0+(x1-x0)*u,h0+(h1-h0)*u-.95,s0+(s1-s0)*u,.14,.14,.14)
    }
    spawn(line)
    const m=spawn(deck)
    moves.push(()=>{m.position.set(l.x,l.h,-l.s)})
  }
  for(const pipe of L.pipes){
    alongPipe(pipe,0)
    const {total}=pipe.shape
    class Bend extends T.Curve{
      getPoint(u,out=new T.Vector3()){
        const q=alongPipe(pipe,u*total)
        return out.set(q.x,q.y+RADIUS,-q.s)
      }
    }
    const curve=new Bend(),tube=new T.Mesh(new T.TubeGeometry(curve,Math.ceil(total*1.3),.8,10),
      new T.MeshBasicMaterial({color:0x7dffe0,transparent:true,opacity:.3,side:T.DoubleSide,depthWrite:false}))
    tube.userData.disposable=tube.userData.ownMaterial=true
    root.add(tube)
    const hoop=new T.TorusGeometry(.84,.075,5,16),steel=new T.MeshBasicMaterial({color:0xfff3c0}),brass=new T.MeshBasicMaterial({color:gold})
    const n=Math.ceil(total/2.2),dir=new T.Vector3()
    for(let i=0;i<=n;i++){
      const u=i/n,m=new T.Mesh(hoop,i&&i<n?steel:brass)
      curve.getPoint(u,m.position)
      curve.getTangent(clampEnds(u),dir)
      m.lookAt(dir.add(m.position))
      m.scale.setScalar(i&&i<n?1:1.18)
      m.userData.disposable=true
      root.add(m)
    }
    const a=pipe.points[0],b=pipe.points[1],len=Math.hypot(b.x-a.x,b.s-a.s),dx=(b.x-a.x)/len,ds=(b.s-a.s)/len
    const mark=new Shapes()
    mark.box(ink,a.x,a.y+.02,a.s,1.5,.02,1.5)
    mark.arrow(mint,a.x,a.y+.05,a.s,dx,ds,.9)
    spawn(mark)
  }
  for(const pad of L.cannons){
    const {x,s,y,to}=pad,len=Math.hypot(to.x-x,to.s-s),dx=(to.x-x)/len,ds=(to.s-s)/len
    const base=new Shapes(),plate=new Shapes(),goal=new Shapes()
    base.box(ink,x,y+.03,s,1.8,.06,1.8)
    for(const a of [-1,1])for(const b of [-1,1])base.box(gold,x+a*.78,y+.12,s+b*.78,.24,.22,.24)
    plate.box(orange,0,.02,0,1.36,.12,1.36)
    plate.box(white,0,.085,0,1.1,.02,1.1)
    plate.arrow(rose,0,.12,0,dx,ds,.86)
    for(const [r,c] of [[1.5,rose],[1.1,white],[.7,rose],[.3,white]])for(let i=-3;i<=3;i++){
      const h=r*2/7
      goal.box(c,0,.02+(1.6-r)*.012,i*h,2*r*Math.sqrt(max(0,1-(i/3.6)**2)),.012,h)
    }
    spawn(base)
    const m=spawn(plate,x,y+.08,-s),mark=spawn(goal,to.x,to.y+.02,-to.s)
    moves.push((t,s,ride)=>{
      const on=ride?.pad===pad
      m.position.y=y+.08+(on&&ride.fired?.7*max(0,1-(ride.t-.55)*3):on?-.05:.04*sin(t*6))
      mark.scale.setScalar(.92+.08*sin(t*5))
    })
  }
  return (t,s,ride)=>{for(const move of moves)move(t,s,ride)}
}
const clampEnds=u=>min(.999,max(.001,u))
