import * as T from 'three'
import {SoftwareRenderer} from './software.js'
import {scenery} from './scenery.js'
import {hero,foe,installation,robot} from './actors.js'
import {exposed} from './fortress.js'
import {settings} from './settings.js'
import {sky} from './sky.js'
import {clamp,courses} from './levels.js'
import {RADIUS,TAKEOFF,APPROACH} from './run.js'
const {max,min,abs,sin,cos,sqrt,PI,exp,hypot}=Math
const flipped=v=>new T.CylinderGeometry(...v).rotateX(PI/2)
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
// Extra seconds: a little stopwatch that always faces the camera.
const watch=[[flipped([.44,.44,.16,22]),0x18a68c],[flipped([.35,.35,.19,22]),0xf4fff5],
  [new T.BoxGeometry(.06,.27,.03).translate(0,.1,.11),0x192252],[new T.BoxGeometry(.2,.06,.03).translate(.08,0,.11),0xff385e],
  [new T.BoxGeometry(.16,.16,.14).translate(0,.5,0),0x18a68c]].map(([g,c])=>[g,tint(c)])
const mintGleam=gleam.clone();mintGleam.color.set(0x45ffc4)
// Drawn only where scenery covers the marble, so it is never lost from sight.
const veil=c=>new T.MeshBasicMaterial({color:c,depthFunc:T.GreaterDepth,depthWrite:false})
const veils=[veil(0x192252),veil(0xffd45e)],ball=new T.SphereGeometry(1,20,14)
const plasma=new T.SphereGeometry(.24,10,8)
const skylight=[0xf6feff,0xffe1e0,0xb3bdff].map(c=>new T.Color(c))
const daylight=[0xfff5df,0xffe1ba,0xefd4ff].map(c=>new T.Color(c))
const materialCache=new Map()
function color(c){
  if(!materialCache.has(c))materialCache.set(c,tint(c))
  return materialCache.get(c)
}
export class View{
  constructor(){
    const sea=document.querySelector('#sea')
    this.horizon=document.createElement('canvas')
    sea.after(this.horizon)
    this.surface=sky(sea)
    this.airspace=sky(this.horizon)
    this.canvas=document.querySelector('#playfield')
    const gl=this.canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'high-performance'})
    this.renderer=gl ? new T.WebGLRenderer({canvas:this.canvas,context:gl,alpha:true}) : new SoftwareRenderer(this.canvas)
    this.camera=new T.OrthographicCamera(-10,10,6,-6,.1,155)
    this.scene=new T.Scene()
    this.subject=hero()
    this.root=new T.Group()
    this.scene.add(this.root,this.subject.root)
    this.ghosts=veils.map((m,i)=>{
      const ghost=new T.Mesh(ball,m)
      ghost.renderOrder=1+i*.1
      ghost.scale.setScalar(i?.42:RADIUS)
      this.scene.add(ghost)
      return ghost
    })
    this.subject.root.traverse(m=>{m.renderOrder=2})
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
  buildSector({level:L,world,flying}){
    const root=new T.Group(),foes=[],items=[]
    const mesh=(geo,mat)=>{
      const m=new T.Mesh(geo,mat)
      root.add(m)
      return m
    }
    const decor=scenery(root,world,flying,L)
    for(const e of L.enemies){
      const actor=foe(e.kind)
      root.add(actor.root)
      foes.push({e,actor,shadow:mesh(circle,groundShade)})
    }
    const works=(L.targets||[]).map(q=>{
      const model=installation(q.kind)
      model.root.position.set(q.x,0,-q.s)
      root.add(model.root)
      return {q,model}
    })
    const guard=L.boss&&robot()
    if(guard)root.add(guard.root)
    for(const g of flying?L.rings:L.gems){
      if(g.time){
        const body=new T.Group(),halo=new T.Sprite(mintGleam)
        for(const [geo,mat] of watch)body.add(new T.Mesh(geo,mat))
        body.rotation.set(-.6,.5,0,'YXZ')
        halo.scale.setScalar(2.3)
        body.position.set(g.x,g.y,-g.s)
        root.add(body,halo)
        items.push({g,body,glow:body,halo,shade:mesh(circle,groundShade)})
        continue
      }
      const body=mesh(flying?ring:gem,gold)
      let glow
      if(flying){
        glow=mesh(outer,light)
        glow.position.set(g.x,g.y,-g.s)
      }else{
        body.scale.y=1.38
        glow=mesh(cube,light)
      }
      body.position.set(g.x,g.y,-g.s)
      const halo=new T.Sprite(gleam)
      halo.scale.setScalar(flying?1.52:1.57)
      root.add(halo)
      items.push({g,body,glow,halo,shade:mesh(circle,groundShade)})
    }
    this.scene.add(root)
    return {root,level:L,decor,foes,works,guard,items,flying,theme:courses[world].theme??world}
  }
  // Missiles join while a stage is running. Spent ones lend their model.
  spawn(e){
    const {foes,root}=this.current,spent=foes.find(f=>f.e.kind===e.kind&&f.e.gone)
    if(spent){spent.e=e;return}
    const actor=foe(e.kind),shadow=new T.Mesh(circle,groundShade)
    root.add(actor.root,shadow)
    foes.push({e,actor,shadow})
  }
  discard(sector){
    if(!sector)return
    this.scene.remove(sector.root)
    sector.root.traverse(m=>{
      if(m.userData.disposable)m.geometry.dispose()
      if(m.userData.ownMaterial)m.material.dispose()
    })
  }
  // Forget every sector on screen before a jump to somewhere unrelated.
  reset(){
    for(const s of [this.previous,this.current,this.preview])this.discard(s)
    this.previous=this.current=this.preview=null
  }
  load(run){
    this.discard(this.previous)
    this.previous=null
    // Move both maps by the same offset as the pilot. The old map stays in
    // view behind us until its last edge has passed out of the camera.
    if(run.shift&&this.current){
      const {x,y,s}=run.shift
      this.previous=this.current
      this.previous.root.position.set(-x,-y,s)
      this.x-=x;this.y-=y;this.s-=s
      this.scrollX+=x;this.scrollS+=s
    }else{
      this.discard(this.current)
      this.x=this.y=this.s=this.scrollX=this.scrollS=0
      this.snap=true
    }
    if(this.preview?.level!==run.level){
      this.discard(this.preview)
      this.preview=this.buildSector(run)
    }
    this.current=this.preview
    // A direct start (or very few frames before landing) may skip preloading.
    const {tiles}=this.current.decor
    while(!tiles.next().done){}
    this.current.root.position.set(0,0,0)
    this.preview=null
    this.root.clear()
    this.bits=[];this.shots=[];this.flak=[];this.trail=0
    this.shadow=this.mesh(circle,groundShade)
  }
  lookAhead(run){
    const next=run.prepareNext()
    if(!next)return
    const {x,y,s}=next.origin
    this.preview=this.buildSector(next)
    this.preview.root.position.set(x,y,-s)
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
  shade(m,x,s,h,r,{slope=0,kx=0}={}){
    m.visible=h>-50
    m.position.set(x,h+.054,-s)
    m.rotation.set(Math.atan(slope),0,Math.atan(kx))
    m.scale.set(r,1,r)
  }
  drawSector(sector,run,open){
    const {root,level:L,flying}=sector
    const {p,time:t}=run
    const cameraS=this.s+root.position.z, pilotS=p.s+root.position.z
    sector.decor.animate(t,{x:p.x-root.position.x,y:p.y-root.position.y,s:pilotS},open,run.ride)
    const over=s=>flying&&L.open.some(([a,b])=>s>a&&s<b)
    for(const {g,body,glow,halo,shade} of sector.items){
      const visible=!g.gone&&abs(g.s-cameraS)<(flying?31:24)
      body.visible=glow.visible=halo.visible=shade.visible=visible&&(!flying||g.s>pilotS-1.6)
      if(!body.visible)continue
      if(!flying){
        const y=g.y+.096*sin(t*3.7+g.s+g.x)
        body.position.y=y
        if(g.time){
          body.position.y=y+.22
          body.rotation.z=.16*sin(t*3)
        }else{
          body.rotation.y=t*2.6+g.s*.3+g.x
          glow.position.set(g.x-.085,y+.148,-g.s+.16)
          glow.scale.setScalar(.047+.032*sin(g.x+g.s+t*8))
        }
        halo.position.copy(body.position)
        const f=L.probe(g.x,g.s,g.y)
        this.shade(shade,g.x,g.s,f.h,g.time?.3:.175,f)
      }else{
        halo.position.set(g.x+1.38*cos(t*3),g.y+1.38*sin(t*3),-g.s+.15)
        glow.scale.setScalar(1+.014*sin(t*7+g.s))
        this.shade(shade,g.x,g.s,over(g.s)?-99:0,1.28);shade.scale.z=.16
      }
    }
    for(const {e,actor,shadow} of sector.foes){
      const root=actor.root
      root.visible=shadow.visible=!e.gone&&abs(e.s-cameraS)<(flying?30:24)
      if(!root.visible)continue
      const f=e.swirl||0
      root.position.set(e.x+(p.x-e.x)*f+sin(f*PI*2)*.39,e.y+(p.y-e.y)*f+1.34*sin(f*PI)+(flying?0:.79*f*run.gulp),-e.s-(p.s-e.s)*f)
      root.scale.setScalar(max(.01,1-f**2))
      root.rotation.z=f*PI*2
      actor.animate(t+e.phase*.17,e)
      const ground=flying?null:L.probe(e.x,e.s,e.y+.3)
      this.shade(shadow,e.x,e.s,ground?ground.h:over(e.s)?-99:0,(e.kind===3?.52:.41)*(1-f),ground||undefined)
    }
    for(const {q,model} of sector.works){
      model.root.visible=abs(q.s-cameraS)<31
      if(model.root.visible)model.animate(t+q.phase,q,p)
    }
    if(sector.guard){
      const b=L.boss,{root}=sector.guard
      root.visible=b.on||b.gone&&t-b.since<.7||!!b.left&&b.s-pilotS<34
      if(root.visible){
        if(b.left)b.s+=.5
        root.position.set(b.x,0,-b.s)
        this.hatch=(this.hatch||0)+((exposed(b)?1:0)-(this.hatch||0))*.2
        sector.guard.animate(t,b,this.hatch)
      }
    }
  }
  draw(run,dt){
    if(this.w!==innerWidth||this.h!==innerHeight)this.size()
    const {camera:cam,aspect:a}=this
    const {level:L,p,flying,time:t,air,phase,local}=run
    if(this.previous&&p.s>32){
      this.discard(this.previous)
      this.previous=null
    }
    // Prepare geometry before the crossing, outside the transformation.
    if(!this.preview && L.goal.s-p.s<42 && (flying||run.progress>.52||phase==='launch'))this.lookAhead(run)
    this.preview?.decor.tiles.next()
    const approach=phase==='arrive'&&this.preview?T.MathUtils.smoothstep(local,0,APPROACH):0
    const flight=phase==='launch'?T.MathUtils.smoothstep(local,.22,TAKEOFF):
      phase==='land'?air*.55:flying?1-.45*approach:0
    const mix=(a,b)=>a+(b-a)*flight
    let y=mix(p.on||run.ride?p.y-RADIUS:clamp(p.y-1,this.y-.5,this.y+.7),1.85+(this.preview?.root.position.y||0))
    if(phase==='reset')y=this.y
    const dx=1-exp(-dt*9),dz=1-exp(-dt*11)
    const x=mix(p.x+p.vx*.16,p.x*.24)+(phase==='launch'?L.goal.x*.76*flight:0)
    const s=p.s+mix(1.2+p.vs*.17,4.92)
    this.x+=(x-this.x)*(this.snap?1:dx)
    this.s+=(s-this.s)*(this.snap?1:dz)
    this.y+=(y-this.y)*(this.snap?1:1-exp(-dt*5))
    this.snap=false
    const shock=this.reduced||!settings.shake?0:run.shake*.76
    const yaw=mix(.52,min(.45,a*.46)),pitch=mix(.719,.515)
    const size=mix(max(12.9,12/a),max(15.6,18.8/a))
    const zoom=!this.reduced&&phase==='launch'?1-.18*sin(clamp(local/TAKEOFF)*PI):1
    const height=size*zoom
    cam.left=-height*a*.5;cam.right=-cam.left;cam.top=height*.5;cam.bottom=-cam.top
    cam.updateProjectionMatrix()
    const lead=mix(.46,min(1.72,a*1.5))
    const tx=this.x+shock*sin(t*131)-lead*cos(yaw),ty=this.y+.52+shock*sin(t*97),tz=-this.s+lead*sin(yaw)
    cam.position.set(tx+sin(yaw)*cos(pitch)*50,ty+sin(pitch)*50,tz+cos(yaw)*cos(pitch)*50)
    cam.lookAt(tx,ty,tz);cam.updateMatrixWorld()
    const landTheme=(phase==='arrive'?this.preview:this.current)?.theme??this.current.theme
    const airTheme=(phase==='land'?this.previous:this.current)?.theme??this.current.theme
    this.sky.color.lerpColors(skylight[landTheme],skylight[airTheme],flight)
    this.sun.color.lerpColors(daylight[landTheme],daylight[airTheme],flight)
    const bx=this.x+this.scrollX,bs=this.s+this.scrollS
    if(flight<1)this.surface(landTheme,t,bx,bs,false)
    if(flight>0)this.airspace(airTheme,t,bx,bs,true)
    this.horizon.style.opacity=flight
    if(this.previous)this.drawSector(this.previous,run,1)
    if(this.preview)this.drawSector(this.preview,run,0)
    this.drawSector(this.current,run,phase==='launch'?.5-.5*cos(PI*clamp(local/.48)):0)
    const root=this.subject.root
    root.visible=phase!=='reset'&&(phase!=='play'||!run.inv||run.gulp>0||Math.floor(t*13)%3!==0)
    const speed=min(1,hypot(p.vx,p.vs)/7)
    this.subject.animate({time:t,dt,air,vx:p.vx,vy:p.vy,speed,gulp:run.gulp,orientation:run.orientation})
    const land=run.squash*.89*cos((.32-run.squash)*22)
    let squash=1-land+sin(t*4)*.02*(1-speed)+(flying?0:clamp(p.vy*.02,-.09,.19))
    if(phase==='launch')squash-=.31*sin(clamp(local/.31)*PI)
    const chomp=1+.42*run.gulp
    const wake=flying?.052*sin(t*5):0
    root.scale.set(chomp/sqrt(squash),squash*chomp,chomp/sqrt(squash))
    root.position.set(p.x,p.y+wake+(squash*chomp-1)*.44,-p.s)
    // Cast onto the actual tiles beneath us, including the preview map.
    const under=flying?null:L.probe(p.x,p.s,p.y)
    let floor=!flying?under.h:L.open.some(([a,b])=>p.s>a&&p.s<b)?-99:0
    if(phase==='launch'&&p.s>=L.goal.s+5)floor=L.goal.h
    if(phase==='arrive'&&p.s>L.length+5){
      floor=this.preview?.level.floor(p.x,p.s+this.preview.root.position.z)??-99
    }
    this.shade(this.shadow,p.x,p.s,floor,.53+.49*air,under&&phase!=='launch'?under:undefined)
    if(phase==='reset')this.shadow.visible=false
    for(const ghost of this.ghosts){
      ghost.visible=root.visible&&!flying&&phase==='play'
      ghost.position.copy(root.position)
    }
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
    const hostile=L.shots||[]
    while(this.flak.length<hostile.length){
      const m=this.mesh(plasma,color(0xff3d6e))
      const core=new T.Mesh(plasma,color(0xffffff))
      core.scale.setScalar(.6);core.position.set(-.06,.1,.12)
      m.add(core)
      this.flak.push(m)
    }
    this.flak.forEach((m,i)=>{
      const q=hostile[i]
      m.visible=!!q
      if(q){m.position.set(q.x,q.y,-q.s);m.scale.setScalar(1+.18*sin(t*30))}
    })
    this.renderer.render(this.scene,cam)
  }
}
