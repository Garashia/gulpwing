import * as T from 'three'
import {SoftwareRenderer} from './software.js'
import {scenery} from './scenery.js'
import {hero,foe} from './actors.js'
import {sky} from './sky.js'
import {clamp} from './levels.js'
import {RADIUS} from './run.js'
const {max,min,abs,sin,cos,sqrt,PI,exp,hypot}=Math
const tint=hex=>new T.MeshBasicMaterial({color:hex})
const circle=new T.CircleGeometry(1,24).rotateX(-PI/2)
const groundShade=new T.MeshBasicMaterial({transparent:true,opacity:.34,color:0x101346,depthWrite:false})
const gem=new T.OctahedronGeometry(.315),ring=new T.TorusGeometry(1.38,.129,7,28)
const gold=new T.MeshPhongMaterial({color:0xffbe04,emissive:0x8d3a00,flatShading:true,shininess:6,specular:0xfff5a4})
const outer=new T.TorusGeometry(1.38,.04,4,28).translate(0,0,.108)
const light=tint(0xffffb5),cube=new T.BoxGeometry(1,1,1)
const haloTexture=(()=>{
  const a=document.createElement('canvas')
  a.width=a.height=64
  const c=a.getContext('2d'),brush=c.createRadialGradient(32,32,0,32,32,32)
  for(const [p,o] of [[0,1],[.27,.56],[.48,.22],[1,0]])brush.addColorStop(p,'rgba(255,255,255,'+o+')')
  c.fillStyle=brush;c.fillRect(0,0,64,64)
  return new T.CanvasTexture(a)
})()
const gleam=new T.SpriteMaterial({map:haloTexture,color:0xffad2a,blending:T.AdditiveBlending,depthWrite:false,opacity:.68})
const cursor=new T.Vector3()
const materialCache=new Map()
function color(c){
  if(!materialCache.has(c))materialCache.set(c,tint(c))
  return materialCache.get(c)
}
export class View{
  constructor(){
    this.bg=sky(document.querySelector('#sea'))
    this.canvas=document.querySelector('#playfield')
    const gl=this.canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'high-performance'})
    this.renderer=gl ? new T.WebGLRenderer({canvas:this.canvas,context:gl,alpha:true}) : new SoftwareRenderer(this.canvas)
    this.camera=new T.OrthographicCamera(-10,10,6,-6,.1,155)
    this.scene=new T.Scene()
    this.subject=hero()
    this.root=new T.Group()
    this.scene.add(this.root,this.subject.root)
    this.sun=new T.DirectionalLight(0xfff2d5,2.37)
    this.sun.position.set(-7,13,5)
    this.sky=new T.HemisphereLight(0xffffff,0xbbcfff,1.52)
    this.scene.add(this.sun,this.sky)
    this.reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
    this.size()
  }
  size(){
    this.w=innerWidth;this.h=innerHeight
    this.aspect=this.w/this.h
    const scale=min(1.35,530/min(this.w,this.h),1120/max(this.w,this.h))
    this.renderer.setSize(Math.round(this.w*scale),Math.round(this.h*scale),false)
  }
  mesh(geo,mat){
    const m=new T.Mesh(geo,mat)
    this.root.add(m)
    return m
  }
  load(run){
    this.root.children.forEach(m=>{if(m.userData.disposable)m.geometry.dispose();if(m.userData.ownMaterial)m.material.dispose()})
    this.root.clear()
    this.x=0;this.s=0;this.y=0;this.snap=true
    this.bits=[];this.foes=[];this.items=[];this.shots=[];this.trail=0
    const {level:L,flying,world}=run
    this.sky.color.setHex([0xf6feff,0xffe1e0,0xb3bdff][world])
    this.sun.color.setHex([0xfff5df,0xffe1ba,0xefd4ff][world])
    this.decor=scenery(this.root,world,flying,L)
    this.shadow=this.mesh(circle,groundShade)
    for(const e of L.enemies){
      const actor=foe(e.kind)
      this.root.add(actor.root)
      this.foes.push({e,actor,shadow:this.mesh(circle,groundShade)})
    }
    for(const g of flying?L.rings:L.gems){
      const body=this.mesh(flying?ring:gem,gold)
      let glow
      if(flying){
        glow=this.mesh(outer,light)
        glow.position.set(g.x,g.y,-g.s)
      }else{
        body.scale.y=1.38
        glow=this.mesh(cube,light)
      }
      body.position.set(g.x,g.y,-g.s)
      const halo=new T.Sprite(gleam)
      halo.scale.setScalar(flying?1.52:1.57)
      this.root.add(halo)
      this.items.push({g,body,glow,halo,shade:this.mesh(circle,groundShade)})
    }
  }
  spark(c,point,n=11,force=1){
    for(let i=0;i<n;i++){
      let particle=this.bits.find(t=>t.life<=0)
      if(!particle){
        if(this.bits.length>115)return
        particle={m:this.mesh(cube,color(c))}
        this.bits.push(particle)
      }
      const angle=i*2.4+Math.random(),v=force*(1.3+Math.random()*2.9)
      const m=particle.m
      m.visible=true;m.position.set(point.x,point.y,-point.s)
      m.material=color(i%4?c:0xffffff)
      m.rotation.set(angle,angle,angle)
      Object.assign(particle,{life:n<4?.23:.46,dx:cos(angle)*v,dz:sin(angle)*v,dy:force*(1+Math.random()*3),size:.24+Math.random()*.24})
    }
  }
  screen({x,y,s}){
    cursor.set(x,y,-s).project(this.camera)
    return [(cursor.x+1)*this.w/2,(1-cursor.y)*this.h/2,this.w/(this.camera.right*2)]
  }
  shade(m,x,s,h,r,k=0){
    m.visible=h>-50
    m.position.set(x,h+.054,-s)
    m.rotation.x=Math.atan(k)
    m.scale.set(r,1,r)
  }
  draw(run,dt){
    if(this.w!==innerWidth||this.h!==innerHeight)this.size()
    const {camera:cam,aspect:a}=this
    const {level:L,p,world,flying,time:t,air,phase,local}=run
    let y=flying?1.85:p.on?p.y-RADIUS:clamp(p.y-1,this.y-.5,this.y+.7)
    if(phase==='reset')y=this.y
    const dx=1-exp(-dt*9),dz=1-exp(-dt*11)
    const x=p.x+(flying?-p.x*.76:p.vx*.16)
    const s=p.s+(flying?4.92:1.2+p.vs*.17)
    this.x+=(x-this.x)*(this.snap?1:dx)
    this.s+=(s-this.s)*(this.snap?1:dz)
    this.y+=(y-this.y)*(this.snap?1:1-exp(-dt*5))
    this.snap=false
    const shock=this.reduced?0:run.shake*.76
    const yaw=flying?min(.45,a*.46):.52,pitch=flying?.515:.719
    const size=flying?max(15.6,18.8/a):max(11.8,11.6/a)
    const zoom=phase==='launch'?1-.24*sin(min(local/1.77,1)*PI):1
    const height=size*zoom
    cam.left=-height*a*.5;cam.right=-cam.left;cam.top=height*.5;cam.bottom=-cam.top
    cam.updateProjectionMatrix()
    const lead=flying?min(1.72,a*1.5):.46
    const tx=this.x+shock*sin(t*131)-lead*cos(yaw),ty=this.y+.52+shock*sin(t*97),tz=-this.s+lead*sin(yaw)
    cam.position.set(tx+sin(yaw)*cos(pitch)*50,ty+sin(pitch)*50,tz+cos(yaw)*cos(pitch)*50)
    cam.lookAt(tx,ty,tz);cam.updateMatrixWorld()
    this.bg(world,t,this.x,this.s,flying)
    this.decor(t,p.s,phase==='launch'?.5-.5*cos(PI*clamp(local/.48)):0)
    for(const {g,body,glow,halo,shade} of this.items){
      const visible=!g.gone&&abs(g.s-this.s)<(flying?31:24)
      body.visible=glow.visible=halo.visible=shade.visible=visible&&(!flying||g.s>p.s-1.6)
      if(!body.visible)continue
      if(!flying){
        body.rotation.y=t*2.6+g.s*.3+g.x
        body.position.y=g.y+.096*sin(t*3.7+g.s+g.x)
        glow.position.set(g.x-.085,body.position.y+.148,-g.s+.16)
        glow.scale.setScalar(.047+.032*sin(g.x+g.s+t*8))
        halo.position.copy(body.position)
        this.shade(shade,g.x,g.s,g.y-.68,.175,L.cell(g.x,g.s).slope)
      }else{
        halo.position.set(g.x+1.38*cos(t*3),g.y+1.38*sin(t*3),-g.s+.15)
        glow.scale.setScalar(1+.014*sin(t*7+g.s))
        this.shade(shade,g.x,g.s,0,1.28);shade.scale.z=.16
      }
    }
    for(const {e,actor,shadow} of this.foes){
      const root=actor.root
      root.visible=shadow.visible=!e.gone&&abs(e.s-this.s)<(flying?30:24)
      if(!root.visible)continue
      const f=e.swirl||0
      root.position.set(e.x+(p.x-e.x)*f+sin(f*PI*2)*.39,e.y+(p.y-e.y)*f+1.34*sin(f*PI)+(flying?0:.79*f*run.gulp),-e.s-(p.s-e.s)*f)
      root.scale.setScalar(max(.01,1-f**2))
      root.rotation.z=f*PI*2
      actor.animate(t+e.phase*.17)
      this.shade(shadow,e.x,e.s,flying?0:L.floor(e.x,e.s),.41*(1-f),L.cell?.(e.x,e.s)?.slope)
    }
    const root=this.subject.root
    root.visible=phase!=='reset'&&(!run.inv||run.gulp>0||Math.floor(t*13)%3!==0)
    const speed=min(1,hypot(p.vx,p.vs)/7)
    this.subject.animate({time:t,dt,air,vx:p.vx,vy:p.vy,speed,gulp:run.gulp,orientation:run.orientation})
    const land=run.squash*.89*cos((.32-run.squash)*22)
    let squash=1-land+sin(t*4)*.02*(1-speed)+(flying?0:clamp(p.vy*.02,-.09,.19))
    if(phase==='launch')squash-=.31*sin(clamp(local/.31)*PI)
    const chomp=1+.42*run.gulp
    const wake=flying?.052*sin(t*5):0
    root.scale.set(chomp/sqrt(squash),squash*chomp,chomp/sqrt(squash))
    root.position.set(p.x,p.y+wake+(squash*chomp-1)*.44,-p.s)
    this.shade(this.shadow,p.x,p.s,flying?0:L.floor(p.x,p.s),flying?1.02:.53,L.cell?.(p.x,p.s)?.slope)
    if(phase==='reset')this.shadow.visible=false
    this.trail+=dt
    if(speed>.43&&this.trail>.043&&phase==='play'){
      this.trail=0
      if(flying){
        for(const d of [-1,1])this.spark(0x74eeff,{x:p.x+d*.85,s:p.s-.57,y:p.y-.04},1,.2)
      }else if(p.on)this.spark(run.speedPad?0x2cffff:0xffffdd,{x:p.x-p.vx*.064,s:p.s-p.vs*.064,y:p.y-.36},2,.42)
    }
    for(const k of this.bits){
      if(k.life<=0)continue
      k.life-=dt;k.dy-=dt*10
      k.m.visible=k.life>0
      k.m.position.x+=k.dx*dt;k.m.position.y+=k.dy*dt;k.m.position.z+=k.dz*dt
      k.m.rotation.z+=dt*8
      k.m.scale.setScalar(max(0,k.life*k.size))
    }
    while(this.shots.length<run.bullets.length){
      const m=this.mesh(cube,color(0xfffb85))
      m.scale.set(.15,.15,.89)
      this.shots.push(m)
    }
    this.shots.forEach((m,i)=>{
      const b=run.bullets[i]
      m.visible=!!b
      if(b)m.position.set(b.x,b.y,-b.s)
    })
    this.renderer.render(this.scene,cam)
    const fade=phase==='launch'?clamp((local-1.47)/.3):phase==='arrive'?clamp((local-.86)/.3):clamp(1-local/.38)
    document.getElementById('flash').style.opacity=this.reduced?0:fade
  }
}
