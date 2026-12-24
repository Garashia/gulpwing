import * as T from 'three'
import {prop} from './props.js'
import {drawMachines} from './machines.js'
import {courses} from './levels.js'
const {abs,sin,cos,PI,min,max}=Math
const cache=new Map()
const white=0xfffae1,red=0xff3d4b, yellow=0xffd635,ink=0x163967
const staticMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
const palettes=[
 [0xfff3cd,0x63dfc0,0x168fa0,0x246197,0x113970,0x48edf6,0x87e463,0x349d71],
 [0xffefcc,0xffaa94,0xb74971,0x783a83,0x4d275b,0xffce47,0xffb468,0xc85a67],
 [0x969ee9,0x5561bc,0x554498,0x372d71,0x211747,0x59fff5,0x6bd5ef,0x385095]
]
function paint(hex){
  if(!cache.has(hex))cache.set(hex,new T.Color(hex))
  return cache.get(hex)
}
// Batch all flat scenery with baked, palette-specific face lighting.
class Shapes{
  constructor(){this.vertices=[];this.colors=[];this.indices=[]}
  face(c,a,b,d,e,f=1){
    const n=this.vertices.length/3, {r,g,b:blue}=paint(c)
    for(const point of e?[a,b,d,e]:[a,b,d]){
      this.vertices.push(...point)
      this.colors.push(r*f,g*f,blue*(.2+.8*f))
    }
    this.indices.push(n,n+1,n+2)
    if(e)this.indices.push(n+2,n+3,n)
  }
  box(c,x,y,s,w,h,d,slope=0){
    const L=x-w/2,R=x+w/2,F=-s+d/2,B=-s-d/2
    const bottom=y-h/2,top=y+h/2,lift=slope*d/2
    const a=[L,top-lift,F],b=[R,top-lift,F],m=[R,top+lift,B],n=[L,top+lift,B]
    const A=[L,bottom-lift,F],C=[R,bottom-lift,F],M=[R,bottom+lift,B],N=[L,bottom+lift,B]
    this.face(c,a,b,m,n)
    if(h<=0)return
    this.face(c,a,b,C,A,.76)
    this.face(c,b,m,M,C,.49)
    this.face(c,m,n,N,M,.53)
    this.face(c,n,a,A,N,.88)
    this.face(c,A,C,M,N,.32)
  }
  arrow(c,x,y,s,dx,ds,size,slope=0){
    const point=(a,b)=>[x+size*(ds*a+dx*b),y+slope*size*(ds*b-dx*a),-s-size*(ds*b-dx*a)]
    for(const dir of [-1,1])this.face(c,point(0,.62),point(dir*.86,.04),point(dir*.86,-.45),point(0,.13))
  }
  build(root){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setIndex(this.indices)
    const m=new T.Mesh(g,staticMat);m.userData.disposable=true;root.add(m)
    return m
  }
}
const edge=[[1,0],[0,1],[-1,0],[0,-1]]
// Split long routes into independently culled meshes. During the approach,
// build the nearest floor first, then spread the rest over subsequent frames.
function* pavement(root,L,P){
  const blocks=new Map()
  for(const c of L.cells.values()){
    const key=Math.floor(c.x/12)+','+Math.floor(c.s/12)
    if(!blocks.has(key))blocks.set(key,[])
    blocks.get(key).push(c)
  }
  for(const cells of blocks.values()){
    const batch=new Shapes()
    for(const c of cells){
      const {x,h,s,slope:k}=c
      batch.box(P[2],x,h-.25,s,1,.42,1,k)
      const tiles=c.shortcut?[0xffe183,0xffb33e]:P
      batch.box(tiles[abs(x+s)%2],x,h-.052,s,.987,.104,.987,k)
      batch.box(0xfff9df,x,h-.013-.454*k,s-.454,.945,.029,.034,k)
      for(const [dx,ds] of edge){
        if(L.cell(x+dx,s+ds))continue
        const rim=(c,out,off,y,w,height,len)=>{
          const sx=x+dx*out-ds*off,ss=s+ds*out+dx*off
          batch.box(c,sx,h+y+(ss-s)*k,ss,dx?w:len,height,dx?len:w,k)
        }
        rim(P[4],.365,0,-.73,.25,.86,1)
        rim(P[3],.453,0,-.6,.16,.59,.95)
        rim(P[2],.47,0,-.28,.2,.16,1)
        rim(P[5],.483,0,-.41,.124,.066,.94)
        rim(P[2],.42,0,-1.08,.21,.103,.79)
        rim(abs(x+s)%2?white:red,.455,0,-.069,.22,.205,1)
        rim(white,.54,0,-.683,.033,.097,.106)
      }
    }
    batch.build(root)
    yield
  }
}
function ground(batch,L,P,add,root){
  for(const r of L.rails){
    const {dx,ds,x,s,h}=r
    for(let j=-4;j<=4;j++){
      const a=x+j*.54*ds,b=s-j*.54*dx
      if(!(j%2))batch.box(ink,a,h+.22,b,.18,.44,.18)
      batch.box(j%2?red:white,a,h+.38,b,dx?.21:.54,.21,dx?.54:.21)
      if(abs(j)===4)batch.box(yellow,a,h+.535,b,.21,.11,.21)
    }
  }
  for(const q of L.pads){
    const {x,s,y,dx,ds,r,spring}=q,k=L.cell(x,s).slope
    const tint=spring?0xff4771:0x038acf
    const stripe=(c,w,d,h)=>batch.box(c,x,y+h,s,dx?d:w,0,dx?w:d,k)
    stripe(ink,2*r+1,1.01,.013)
    stripe(tint,2*r+.89,.83,.022)
    for(let j=-r;j<=r;j++){
      batch.arrow(spring?0xffef46:0x86fffb,x+ds*j,y+.033,s-dx*j,dx,ds,.48,k)
    }
  }
  for(const q of L.turns){
    const {x,s,h,dx,ds}=q
    for(let i=0;i<2;i++){
      const a=x+dx*(i*.61+.57),b=s+ds*(i*.61+.57)
      batch.arrow(P[4],a,h+.022,b,dx,ds,.81)
      batch.arrow(q.shortcut?yellow:0xfffbec,a,h+.03,b,dx,ds,.61)
    }
  }
  for(const q of L.checks){
    const {x,s,h}=q
    for(const dir of [-1,1]){
      add('buoy',x+2.24*dir,h,s-2.25,.83)
      add('buoy',x+2.24*dir,h,s+2.25,.83)
    }
    for(const [dx,ds] of edge)batch.box(0x35faff,x+dx*2.25,h+.016,s+ds*2.25,dx?.125:4.5,0,dx?4.5:.125)
  }
  for(const d of [-1,1]){
    add('flag',d*2.17,0,1.45,1.05)
    add('buoy',d*2.14,0,-1.81)
  }
  const {x,s,h}=L.goal
  for(let i=-4;i<=4;i++)for(let j=0;j<2;j++)batch.box((i+j)%2?ink:white,x+i*.51,h+.015,s-1.1+j*.51,.51,0,.51)
  for(const a of [-1,1]){
    const X=x+2.09*a
    for(let j=0;j<7;j++)batch.box(j%2?red:white,X,h+.19+j*.39,s,.36,.39,.36)
    batch.box(ink,X,h+.25,s,.57,.5,.59)
    batch.box(yellow,X,h+3,s,.51,.56,.51)
    add('flag',X,h+3.28,s,.71)
  }
  // Split the gantry and hinge it clear before the wings deploy.
  L.doors=[-1,1].map(dir=>{
    const door=new Shapes()
    door.box(ink,-dir*1.02,0,0,2.04,.52,.39)
    for(let j=0;j<4;j++)door.box(0x42fff9,-dir*(j*.47+.35),0,-.215,.35,.19,.06)
    const m=door.build(root)
    m.position.set(x+dir*2.04,h+2.75,-s)
    return m
  })
}
function* tarmac(root,L,P){
  let b=new Shapes()
  // Inlaid guide stripes and regularly spaced lamps give the eye a height reference.
  for(let s=-2;s<L.length+6;s+=2){
    const j=s/2
    b.box(P[4],0,-.32,s,13.6,.54,2)
    for(let i=-3;i<=3;i++){
      const c=i===0?0x5779a6:i%2?0x39608d:0x335584
      b.box(c,i*1.82,-.03,s,1.79,.06,1.96)
    }
    if(!(j%3))b.box(white,0,.023,s,.16,.01,1.6)
    if(!(j%6))b.arrow(0x80eaff,0,.046,s,0,1,1)
    for(const d of [-1,1]){
      b.box(P[5],d*6.18,.022,s,.14,.02,2)
      b.box(j%2?red:white,d*6.58,.05,s,.38,.29,2)
      b.box(P[3],d*6.7,-.45,s,.3,.79,2)
      b.box(ink,d*3.66,.016,s,.09,0,2)
      if(!(j%5)){
        b.box(P[2],d*6.64,.25,s,.58,.5,.65)
        b.box(yellow,d*6.64,.61,s,.4,.24,.4)
      }
    }
    if(j%10===8||s+2>=L.length+6){
      b.build(root)
      yield
      b=new Shapes()
    }
  }
}
function runway(b,L,P,add,root){
  for(const w of L.walls){
    const b=new Shapes()
    const {s,kind,k}=w
    b.box(0xff435a,0,.045,s,13,.04,.24)
    if(kind==='high'){
      for(const a of [-1,1]){
        b.box(ink,a*6.49,3.55,s,.4,7,.65)
        for(let i=0;i<7;i++)b.box(red,a*6.49,.7+i,s,.44,.35,.69)
        b.box(white,a*6.49,k,s,.82,.6,.82)
      }
      for(let j=k;j<7;j+=.56){
        b.box(0xff154c,0,j,s,13,.183,.14)
        b.box(0xffdb92,0,j,s-.09,13,.066,.05)
      }
    }else{
      const height=kind==='low'?k:6.7, width=kind==='low'?13:6.5,cx=kind==='low'?0:k*3.25
      b.box(P[4],cx,height/2,s,width,height,.85)
      const n=kind==='low'?10:5
      for(let j=0;j<n;j++){
        const x=cx-width/2+(j+.5)*1.3
        b.box(P[2],x,height*.48,s-.415,1.18,height*.83,.12)
        b.box(P[3],x,height*.48,s-.49,1,height*.69,.05)
        b.box(yellow,x,height*.75,s-.55,.37,.11,.06)
        b.box(j%2?white:red,x,height-.14,s,1.3,.31,1.07)
      }
    }
    w.mesh=b.build(root)
    w.mesh.material=staticMat.clone()
    w.mesh.material.transparent=true
    w.mesh.userData.ownMaterial=true
  }
  for(let i=0;i<24;i++){
    b.box(i%2?white:ink,(i-11.5)*.54,.032,L.length,.54,.025,1.12)
  }
  for(const d of [-1,1])add('flag',d*6,.25,L.length,2)
}
export function scenery(root,world,flying,L){
  const theme=courses[world].theme??world
  const b=new Shapes(),P=palettes[theme].slice(),rotors=[],floaters=[]
  // Keep the course markings consistent while varying the stone in each port.
  const paving=[null,null,null,[0xecfafa,0x55b7e0],[0xffedb2,0xfa977c],[0xbdd5fc,0x7971cd],
    [0xe3ffd8,0x8ad883],[0xffefd9,0xef89ad],[0xc4eaff,0x6082bc],
    [0xcaf9f0,0x42c6c9],[0xffe58f,0xf58658],[0xc4baff,0x7160b7]][world]
  if(paving)[P[0],P[1]]=paving
  let seed=world*2813+812
  const rand=()=>((seed=Math.imul(seed,48271)>>>0)/4294967296)
  function add(kind,x,y,s,scale=1){
    const node=prop(kind,theme,Math.floor(rand()*4))
    node.scale.setScalar(scale)
    node.position.set(x,y,-s)
    root.add(node)
    // Pixel-shaped patches of shade at the bases of plants and towers.
    if(['palm','bush','lighthouse','windmill','crystal'].includes(kind)){
      const radius=scale*({palm:.54,bush:.33,lighthouse:.95,windmill:.72,crystal:.5})[kind]
      for(let j=-2;j<=2;j++){
        b.box(P[7],x+radius*(.42+j*.13),y+.009,s+j*radius*.27,
          radius*(2-.22*j*j),0,radius*.27)
      }
    }
    if(kind==='windmill')rotors.push(node.getObjectByName('rotor'))
    if(kind==='balloon')floaters.push({node,y})
    return node
  }
  function island(x,h,s,r,type){
    if(!flying){
      const reach=Math.ceil(1.2*r+.5)
      for(let a=-reach;a<=reach;a++)for(let b=-reach;b<=reach;b++)
        if(L.cell(x+a,s+b))return
    }
    const size=r*.5
    for(let i=-2;i<=2;i++){
      const d=(abs(i)===2?2.9:abs(i)===1?4.15:4.75)*size,H=(i%2?2.5:2.1)*size
      b.box(P[4],x,h-H*.65-.35,s+i*size,d*.88,H*1.26,size*.9)
      b.box(P[3],x,h-H*.53,s+i*size,d*.95,H,size*.989)
      b.box(0xffd497,x,h-.39,s+i*size,d,.46,size)
      b.box(P[7],x,h-.24,s+i*size,d,.32,size*1.012)
      b.box(P[6],x,h-.055,s+i*size,d*.99,.11,size)
    }
    add(type,x-.36*size,h,s+.3*size,size)
    for(let j=0;j<16;j++){
      const i=Math.floor(rand()*5)-2, l=(rand()-.5)*(abs(i)===2?2.62:3.74)
      b.box(j%3?P[7]:white,x+l*size,h+.022,s+(i+rand()*.56-.28)*size,(.08+rand()*.12)*size,0,.079*size)
    }
    if(type!=='palm')add('palm',x+size,h,s-.59*size,.78*size)
    for(let j=0;j<3;j++)add(theme===2&&j===1?'crystal':'bush',x+(j-1)*.96*size,h,s-(1.4-rand()*.47)*size,(.68+.32*rand())*size)
  }
  if(flying)runway(b,L,P,add,root)
  else ground(b,L,P,add,root)
  const moveMachines=!flying&&drawMachines(root,L,Shapes)
  if(!flying){
    island(-7.2,-1.5,1.55,2.07,'lighthouse')
    island(7.2,-1.5,1.5,2.15,'palm')
    add('balloon',-7.1,1,12,1)
    for(let j=1;j<L.turns.length;j++){
      const pt=L.turns[j]
      if(pt.shortcut)continue
      const left=pt.x<1?-1:1
      island(pt.x+left*(6.6+rand()),pt.h-2.16,pt.s+1,1.7+rand()*.62,j%2?'windmill':'lighthouse')
      if(j%2===0&&!L.cell(pt.x+left*9,pt.s+3.2))add('balloon',pt.x+left*9,pt.h+2,pt.s+3.2,1)
    }
    island(L.goal.x-6.7,L.goal.h-1,L.goal.s-1.5,2.16,'palm')
  }else{
    for(let i=0;i<L.length;i+=17){
      const side=i%2?1:-1
      island(side*(10+rand()*3),-1,i+6,2.48,i%3?'windmill':'lighthouse')
      add('balloon',-side*(10+rand()*4),1.2+rand()*2,i+7,.98+rand()*.5)
    }
  }
  b.build(root)
  const tiles=flying?tarmac(root,L,P):pavement(root,L,P)
  function animate(t,s,open){
    if(moveMachines)moveMachines(t)
    if(L.doors)L.doors.forEach((door,i)=>{door.rotation.z=(i?1:-1)*open*1.34})
    for(const w of L.walls||[]){
      const d=w.s-s
      w.mesh.visible=d>-7&&d<34
      w.mesh.material.opacity=d>-.1?1:max(.11,1+(d+.1)*1.8)
      w.mesh.material.depthWrite=d>-.1
    }
    for(const r of rotors)if(r)r.rotation.z=t*1.27
    floaters.forEach(({node,y},i)=>{node.position.y=y+.29*sin(i+1.6*t);node.rotation.z=.066*cos(i+t)})
  }
  return {tiles,animate}
}
