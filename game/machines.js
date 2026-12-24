// The local x axis runs across the lane. Positive s follows the arrows.
// Every independently animated part has its own disposable, batched mesh.
import {pulse,piston} from './gimmicks.js'
const ink=0x192252, white=0xfff5dd, gold=0xffca2b, rose=0xff385e, mint=0x73ffae
const {sin,cos,PI,sign}=Math

function drum(b,c,r,y,h,x=0,slope=0){
  const point=(a,z)=>[x+r*cos(a),z-slope*r*sin(a),r*sin(a)]
  for(let i=0;i<12;i++){
    const a=i*PI/6,k=a+PI/6
    b.face(c,[x,y+h,0],point(k,y+h),point(a,y+h))
    if(h)b.face(c,point(a,y),point(a,y+h),point(k,y+h),point(k,y),.68+.21*sin(a))
  }
}

export function drawMachines(root,L,Shapes){
  const animate=[]
  for(const m of L.machines){
    const {x,s,dx,ds,width:w,kind,offset}=m
    const base=new Shapes()
    const height=v=>L.floor(x+dx*v,s+ds*v)
    const slope=v=>L.cell(x+dx*v,s+ds*v).slope*ds
    const yaw=Math.atan2(-dx,ds)
    function position(mesh,u,v,h){
      mesh.position.set(x+u*ds+v*dx,h,-s+u*dx-v*ds)
    }
    function part(b,u=0,v=0,h=0){
      const mesh=b.build(root)
      mesh.rotation.y=yaw
      position(mesh,u,v,h)
      return mesh
    }
    const stripe=(c,u,v,width,len,lift)=>base.box(c,u,height(v)+lift,v,width,0,len,slope(v))
    function tile(c,v){
      stripe(ink,0,v,w-.06,1,.012)
      stripe(c,0,v,w-.2,.925,.021)
    }
    if(kind==='bumper'||kind==='piston'){
      const pin=kind==='bumper', side=sign(offset), cap=pin?rose:0xff7819
      const head=new Shapes()
      drum(head,ink,.42,0,.14)
      drum(head,cap,.37,.14,.43)
      drum(head,white,.39,.33,.08)
      drum(head,ink,.38,.57,.09)
      drum(head,cap,.31,.66,.06)
      drum(head,white,.18,.72,0)
      if(!pin){
        const end=side*w/2
        base.box(ink,end,m.y+.31,0,.31,.62,1)
        for(const v of [-.36,0,.36])base.box(gold,end,m.y+.64,v,.35,.06,.15)
        head.box(ink,side*.47,.28,0,.76,.25,.28)
        head.box(gold,side*.47,.28,0,.76,.12,.31)
        stripe(ink,offset-side*.28,0,1.2,.39,.015)
      }
      const mesh=part(head,offset,0,m.y)
      animate.push(t=>{
        if(!pin)position(mesh,piston(m,t),0,m.y)
        mesh.scale.y=1-.35*sin(PI*m.cool/.26)
      })
    }else if(kind==='key'){
      tile(0x215cb4,0)
      for(let u=-(w-1)/2;u<w/2;u++){
        for(const d of [-1,1])base.arrow(0x66fffc,u,m.y+.038+.09*d*slope(0),.09*d,0,d,.39,slope(0))
      }
    }else if(kind==='lock'||kind==='door'){
      // Green pressure plate and the matching row of lamps on the gate.
      const v=m.key?0:1.6,h=height(v),accent=m.key?0x66fffc:mint
      stripe(ink,0,v,w-.05,1.08,.013)
      if(!m.key){
        stripe(ink,0,-v,w-.05,1.08,.013)
        stripe(0x12ab65,0,-v,w-.2,.91,.024)
        for(let u=-(w-1)/2;u<w/2;u++)base.arrow(mint,u,height(-v)+.037,-v,0,1,.46,slope(-v))
      }
      const gate=new Shapes(),lamps=new Shapes()
      for(const side of [-1,1]){
        const u=side*(w/2+.12)
        base.box(ink,u,h+.59,v,.27,1.19,.6)
        base.box(gold,u,h+1.22,v,.28,.15,.59)
        lamps.box(accent,u,h+1.23,v,.31,.18,.61)
        if(!m.key)for(let i=0;i<5;i++)stripe(mint,side*(w/2-.24),(i-2)*.44,.14,.26,.027)
      }
      gate.box(ink,0,.51,0,w,1.02,.28)
      for(let i=0;i<2*w;i++){
        const u=(i+.5-w)*.5
        const color=m.key?(i%2?accent:0x215cb4):(i%2?gold:0xfc624b)
        gate.box(color,u,.57,0,.47,.76,.315)
        gate.box(white,u,.89,0,.33,.095,.32)
      }
      const shutter=part(gate,0,v,h),green=part(lamps)
      const timer=new Shapes()
      timer.box(accent,0,.035,0,w-.27,0,.26,slope(v))
      const bar=part(timer,0,v,h)
      animate.push(()=>{
        shutter.scale.y=1-m.open
        shutter.visible=m.open<1
        green.visible=m.open===1
        bar.visible=m.hold>0
        bar.scale.x=m.hold/(m.key?4:1.6)
      })
    }else if(kind==='pulse'){
      tile(0x7028bc,0)
      const drumhead=new Shapes()
      for(let u=-(w-1)/2;u<w/2;u++){
        drum(drumhead,0xf644ab,.45,.025,.07,u,slope(0))
        drum(drumhead,white,.33,.1,0,u,slope(0))
        drum(drumhead,0xf644ab,.22,.106,0,u,slope(0))
      }
      const pads=part(drumhead,0,0,m.y)
      animate.push(t=>{
        const beat=t%1.6
        pads.position.y=m.y+(pulse(t)?.05+.09*sin(PI*beat/.52):0)
      })
    }else{
      const tint={ice:0x49cefa,belt:0x374882,wind:0x06ac94,magnet:0x6339aa}[kind]
      for(const v of [-1,0,1]){
        tile(tint,v)
        const k=slope(v),h=height(v)
        if(kind==='ice'){
          for(let u=-(w-1)/2;u<w/2;u++){
            const p=(x,s)=>[u+x,h+.032+s*k,-v-s]
            base.face(0xb5f8ff,p(-.46,-.44),p(.18,.44),p(.45,.44),p(-.19,-.44))
            base.face(white,p(.05,-.44),p(.46,.14),p(.46,.28),p(-.04,-.44))
          }
        }else if(kind==='magnet'){
          stripe(white,0,v,.1,.93,.033)
          for(const side of [-1,1]){
            stripe(side>0?rose:0x1bdfff,side*(w/2-.25),v,.23,.94,.031)
            for(let u=.57;u<w/2-.28;u++)base.arrow(white,u*side,h+.035,v,-side,0,.39,k)
          }
        }else if(kind==='wind'){
          for(let u=-(w-1)/2;u<w/2;u++)base.arrow(white,u,h+.033,v,-1,0,.44,k)
        }else{
          for(const side of [-1,1]){
            stripe(gold,side*(w/2-.15),v,.12,.92,.034)
          }
          const tread=new Shapes()
          for(let u=-(w-1)/2;u<w/2;u++)tread.arrow(gold,u,0,0,0,1,.36,k)
          const row=part(tread)
          animate.push(t=>{
            const offset=(t*2)%1-.5
            position(row,0,v+offset,h+.038+k*offset)
          })
        }
      }
      if(kind==='wind'){
        const u=w/2+.06
        base.box(ink,u,m.y+.22,0,.35,.44,1.18)
        const fan=new Shapes()
        fan.box(ink,0,0,0,.22,.36,.36)
        for(const d of [-1,1]){
          fan.box(gold,0,0,d*.33,.13,.17,.48)
          fan.box(gold,0,d*.33,0,.13,.48,.17)
        }
        fan.box(rose,0,0,0,.25,.17,.17)
        const prop=part(fan,u,0,m.y+.75)
        prop.rotation.order='YXZ'
        animate.push(t=>{prop.rotation.x=t*9})
      }
    }
    if(base.vertices.length)part(base)
  }
  return t=>{for(const move of animate)move(t)}
}
